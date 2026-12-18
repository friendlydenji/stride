import {isRunningActivity} from './activity-scope.mjs?v=0.12.0';
import {classifyActivity} from './activity-role.mjs?v=0.12.0';
import {comparableActivities,comparableSummary,enoughComparables} from './activity-trends.mjs?v=0.12.0';
import {RECOVERY_RULES} from './recovery-context.mjs?v=0.12.0';
import {activitySplits} from './splits.mjs?v=0.12.0';
import {AET_RULES,ANT_WINDOW_DAYS,ADS_RULES,aerobicProfile,aetReading,antReading,adsStatus} from './aerobic-profile.mjs?v=0.12.0';
import {ANT_RULES} from './anaerobic-test.mjs?v=0.12.0';

export const EVALUATION_RULES=Object.freeze({below:.9,above:1.1,easyZoneShare:.2,pacingShift:.05});
export const EVALUATION_BUDGET=2048;
const finite=Number.isFinite;
const round=(value,digits=1)=>+value.toFixed(digits);
const clock=sec=>`${Math.floor(sec/60)}:${String(Math.round(sec%60)).padStart(2,'0')}`;

function halfPaces(splits) {
  const total=splits.reduce((sum,s)=>sum+s.km,0);
  if(splits.length<2||!total)return null;
  let covered=0,first=0,last=0;
  for(const {km,movingSec} of splits) {
    if(!(km>0)||!(movingSec>0))return null;
    const before=Math.max(0,Math.min(km,total/2-covered));
    first+=movingSec*before/km;
    last+=movingSec*(km-before)/km;
    covered+=km;
  }
  return [first/(total/2),last/(total/2)];
}

export function evaluateActivity(state,entry) {
  const {log}=entry;
  if(!isRunningActivity(log))return null;
  const an=log.importedActivity?.analysis,e=an?.effort,c=log.comparison,trail=log.sport==='trail';
  const role=classifyActivity(state,entry).role;
  const sections=[],notAssessed=[];
  function section(id) {
    const statements=[];
    return {
      add:(text,inputs)=>statements.push({text,inputs}),
      close:reason=>statements.length?sections.push({id,statements}):reason!=null&&notAssessed.push({id,reason})
    };
  }
  const execution=section('execution');
  for(const [label,ratio] of [['Duration',c?.durationRatio],['Distance',trail?null:c?.distanceRatio]]) {
    if(finite(ratio))execution.add(`${label}: ${Math.round(ratio*100)}% of target.`,{[label.toLowerCase()+'Ratio']:round(ratio,2),
      band:ratio<EVALUATION_RULES.below?'below':ratio>EVALUATION_RULES.above?'above':'within'});
  }
  if(!trail&&typeof c?.paceInRange==='boolean')execution.add(c.paceInRange?'Steady pace was within target.':'Steady pace was outside target.',{paceInRange:c.paceInRange});
  if(trail&&finite(log.rpe))execution.add(`Trail effort: RPE ${log.rpe}/10. Road pace targets are inapplicable.`,{rpe:log.rpe});
  execution.close('No matched workout target.');

  const intensity=section('intensity'),zones=e?.zones;
  if(['easy','recovery'].includes(role)&&zones?.minutes?.length===5) {
    const total=zones.minutes.reduce((sum,n)=>sum+n,zones.belowMin||0);
    const share=zones.minutes.slice(2).reduce((sum,n)=>sum+n,0)/total;
    if(finite(share))intensity.add(`${Math.round(share*100)}% of measured HR time was in Z3–Z5${share>EVALUATION_RULES.easyZoneShare?' · drifted above easy':''}.`,
      {role,zone3PlusShare:round(share,2)});
  } else if(role==='quality'&&an?.reps?.length) {
    const targetMatches=c?.lapComparison?.filter(l=>l.role==='work'&&l.paceInRange===true).length;
    intensity.add(`${an.reps.length} fast repetitions detected.`,{role,reps:an.reps.length,...(targetMatches!=null?{targetMatches}:{})});
  } else if(role==='quality'&&an?.kind==='tempo'&&finite(an.tempoHrMin)) {
    intensity.add(`Sustained high HR for ${an.tempoHrMin} minutes.`,{role,highHrMinutes:an.tempoHrMin});
  }
  intensity.close(role==='quality'?'Needs recorded repetitions or a sustained tempo segment.':'Needs measured zones for an easy or recovery role.');

  const pacing=section('pacing'),halves=!trail&&halfPaces(activitySplits(an));
  if(halves) {
    const change=halves[1]/halves[0]-1;
    const pattern=change>EVALUATION_RULES.pacingShift?'fade':change< -EVALUATION_RULES.pacingShift?'negative split':'even';
    pacing.add(`Moving pace by distance half: ${pattern} (${round(change*100)}% second-half pace change).`,
      {firstSecPerKm:round(halves[0]),secondSecPerKm:round(halves[1]),changePct:round(change*100)});
  }
  pacing.close(trail?'Terrain changes limit the comparison of raw trail pace.':'Needs kilometre splits with moving time in both halves.');

  const cardio=section('cardio'),eff=e?.efficiency;
  if(!trail&&finite(eff?.driftPct))cardio.add(`Cardiac drift: ${eff.driftPct}%.`,{driftPct:eff.driftPct});
  if(!trail&&finite(eff?.ef)) {
    const read=row=>row.log.importedActivity?.analysis?.effort?.efficiency?.ef;
    const comparables=comparableActivities(state,entry).filter(row=>finite(read(row)));
    const values=comparables.map(read);
    const comparison=enoughComparables(comparables)?comparableSummary(values,eff.ef):null;
    cardio.add(`Efficiency factor: ${eff.ef}${comparison?` vs comparable median ${comparison.typical}`:''}.`,
      {ef:eff.ef,...(comparison?{median:comparison.typical,samples:values.length}:{})});
  }
  cardio.close(trail?'Cardiac drift and road efficiency are withheld on trail.':'Needs enough steady running with valid heart-rate data.');

  // Thresholds: AeT from the drift of a steady run, AnT from a 30-minute test, and the 10% rule between them.
  const threshold=section('threshold'),ads=section('ads');
  let found=false;
  if(!trail) {
    const reading=aetReading(log,role),test=antReading(log,role),anT=an?.anT;
    if(reading?.eligible) {
      found=true;
      const {driftPct:d,minutes:m,hr}=reading,head=`Drift ${d}% over ${m} min`;
      threshold.add(reading.kind==='above'?`${head}: the starting heart rate of ${hr} bpm was above your aerobic threshold (AeT).`:
        reading.kind==='exact'?`${head}: your aerobic threshold (AeT) is about ${hr} bpm, the starting heart rate.`:
        `${head}: heart rate stayed coupled to pace, so your aerobic threshold (AeT) is at least ${hr} bpm.`,
        {driftPct:d,minutes:m,startHr:hr,aet:reading.kind});
    } else if(reading) {
      threshold.add(reading.reason,{driftPct:reading.driftPct,minutes:reading.minutes,eligible:false});
    }
    if(test) {
      found=true;
      threshold.add(`AnT test: average heart rate ${test.hr} bpm over 30 min (last 20 min ${test.last20Hr} bpm), pace ${clock(test.paceSecPerKm)}/km.`,
        {antHr:test.hr,last20Hr:test.last20Hr,paceSecPerKm:test.paceSecPerKm});
      if(test.paceChangePct>ANT_RULES.paceShift*100)
        threshold.add(`Second-half pace was ${test.paceChangePct}% slower than the first half. The start was probably too fast, so treat this AnT with caution.`,{paceChangePct:test.paceChangePct});
    }
    if(role==='quality'&&anT?.valid===false)threshold.close(anT.reason);
    else threshold.close(null);
    if(found) {
      const profile=aerobicProfile(state,entry.date,entry),verdict=profile.ads;
      if(verdict&&['exact','atLeast'].includes(profile.aet?.kind)) {
        const {gapPct:gap,state:verdictState}=verdict,limit=ADS_RULES.gapPct,aetHr=profile.aet.hr,antHr=profile.ant.hr;
        const who=profile.aet.kind==='exact'?`AeT is about ${aetHr} bpm and AnT is ${antHr} bpm`:`AeT is at least ${aetHr} bpm and AnT is ${antHr} bpm`;
        const advice='This points to aerobic deficiency (ADS): build more easy volume below AeT.';
        ads.add(verdictState==='check'?`AeT (${aetHr} bpm) is not below AnT (${antHr} bpm), so one reading is off. Repeat the AnT test with a steady hard effort.`:
          verdictState==='within'?`${who}: the gap is ${gap}% of AnT heart rate, within the ${limit}% limit.`:
          verdictState==='deficient'?`${who}: the gap is ${gap}% of AnT heart rate, above the ${limit}% limit. ${advice}`:
          `${who}: the gap is up to ${gap}% of AnT heart rate. AeT is not pinned down yet, so aerobic deficiency cannot be confirmed.`,
          {aetHr,antHr,gapPct:gap,state:verdictState});
        ads.close(null);
      } else if(profile.aet?.kind==='below'&&profile.ant) ads.close(`The 10% check needs an AeT reading. Your latest steady run started at ${profile.aet.ceilingHr} bpm, above AeT. Repeat it at a lower heart rate.`);
      else if(!profile.ant) ads.close(`The 10% check needs an AnT test from the last ${ANT_WINDOW_DAYS} days: 30 minutes of the hardest steady effort you can hold, flat, without walking breaks.`);
      else ads.close(`The 10% check needs an AeT reading from the last ${AET_RULES.windowDays} days: a steady easy run of about 50 minutes with no walking breaks.`);
    }
  }

  const recovery=section('recovery'),r=log.recovery;
  if(finite(r?.rhrDelta))recovery.add(`Morning RHR ${r.rhrDelta>=0?'+':''}${r.rhrDelta} bpm vs baseline${r.rhrDelta>=RECOVERY_RULES.rhrAbove?' · elevated':''}.`,{rhrDelta:r.rhrDelta});
  if(finite(r?.hrvRatio))recovery.add(`Morning HRV ${Math.round(r.hrvRatio*100)}% of baseline${r.hrvRatio<RECOVERY_RULES.hrvBelow?' · below the recovery band':''}.`,{hrvRatio:r.hrvRatio});
  recovery.close('Needs morning readings and matching baselines.');

  if(trail) {
    const terrain=section('terrain'),t=an?.terrain;
    if(t) {
      const total=t.climbMin+t.flatMin+t.descentMin+t.unknownMin;
      if(total>0)terrain.add(`Moving time: ${Math.round(t.climbMin/total*100)}% climb, ${Math.round(t.flatMin/total*100)}% flat, ${Math.round(t.descentMin/total*100)}% descent. Power hiking: ${Math.round(t.hikeMin/total*100)}%.`,{climbMin:t.climbMin,flatMin:t.flatMin,descentMin:t.descentMin,unknownMin:t.unknownMin,hikeMin:t.hikeMin});
      if(finite(t.climbHr)&&finite(t.flatHr))terrain.add(`Climb HR ${t.climbHr} bpm · flat HR ${t.flatHr} bpm.`,{climbHr:t.climbHr,flatHr:t.flatHr});
      if(finite(t.vam))terrain.add(`Sustained-climb VAM: ${t.vam} m/h.`,{vam:t.vam});
    }
    const gain=log.elevationGain,loss=log.elevationLoss;
    if(finite(gain)||finite(loss))terrain.add(`Recorded gain ${gain??'unknown'} m · descent ${loss??'unknown'} m.`,{gain:gain??null,loss:loss??null});
    terrain.close('Detailed terrain needs time, distance and elevation from a recording.');
    if(!t&&notAssessed.every(item=>item.id!=='terrain'))notAssessed.push({id:'terrain-detail',reason:'Detailed terrain needs time, distance and elevation from a recording.'});
  }
  const evaluation={version:'activity-1',sections,notAssessed};
  // Keep a small receipt even when every optional observation is available.
  while(new TextEncoder().encode(JSON.stringify(evaluation)).length>EVALUATION_BUDGET){
    const optional=sections.find(item=>item.statements.length>1);
    if(!optional)break;
    optional.statements.pop();
  }
  return evaluation;
}
