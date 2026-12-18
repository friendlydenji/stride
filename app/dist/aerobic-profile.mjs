// AeT, AnT and the aerobic-deficiency (ADS) check, read from analysed running activities.
// Method: Uphill Athlete / "Training for the Uphill Athlete" (House, Johnston, Jornet).
//   AeT  Heart Rate Drift Test: hold a steady aerobic pace for 40-60 min after warm-up; compare the two halves.
//        Drift under 5% means the starting heart rate was below AeT; 3.5-5% means it is AeT; over 5% means above it.
//   AnT  30-minute hardest sustainable flat effort; its average heart rate is AnT.
//   ADS  AeT more than 10% below AnT heart rate: (AnT - AeT) / AnT > 10%.
// Informational only: nothing here feeds pace targets, VDOT, forecasts or plan changes.
import {activityEntries} from './records.mjs?v=0.12.0';
import {classifyActivity} from './activity-role.mjs?v=0.12.0';
import {isRunningActivity} from './activity-scope.mjs?v=0.12.0';

export const AET_RULES=Object.freeze({
  passDriftPct:5,        // drift above this: the starting heart rate was above AeT
  exactDriftPct:3.5,     // 3.5-5%: the starting heart rate is AeT; lower: AeT is at least that
  minMinutes:40,         // minutes of steady running after warm-up; the source advises against shorter tests
  maxMinutes:70,         // a longer run measures endurance more than AeT
  maxBreakSec:15,        // a walking break of this length or more ends the steady effort
  maxHrFrac:.92,         // a starting heart rate above this share of max means the max heart rate or the data is off
  windowDays:42,         // AeT moves over 4-6 weeks, so older readings are not combined
  roles:Object.freeze(['easy','recovery','long'])
});
export const ANT_WINDOW_DAYS=120;
export const ADS_RULES=Object.freeze({gapPct:10});

const finite=Number.isFinite;
const round=(n,d=0)=>Math.round(n*10**d)/10**d;
const DAY=86400000;
const dayIndex=date=>Math.floor(Date.parse(date+'T00:00:00Z')/DAY);
const analysisOf=log=>log?.importedActivity?.analysis;

// One steady-run drift reading. Returns null when the record has no drift at all.
export function aetReading(log,role) {
  if(!AET_RULES.roles.includes(role))return null;
  const an=analysisOf(log),eff=an?.effort?.efficiency,d=eff?.drift;
  if(!an||!finite(eff?.driftPct)||!d||!finite(d.startHr)||!finite(d.minutes))return null;
  const base={driftPct:eff.driftPct,startHr:round(d.startHr),minutes:round(d.minutes),
    paceSecPerKm:d.startSpeed>0?Math.round(1000/d.startSpeed):null};
  const hrMax=an.effort?.hrMax;
  if(finite(d.breakSec)&&d.breakSec>=AET_RULES.maxBreakSec)
    return {...base,eligible:false,reason:`Drift ${base.driftPct}% over ${base.minutes} min, but a walking break of ${Math.round(d.breakSec)} s interrupted the steady running, so it does not set AeT.`};
  if(base.minutes<AET_RULES.minMinutes)
    return {...base,eligible:false,reason:`Drift ${base.driftPct}% over ${base.minutes} min of steady running. An AeT reading needs at least ${AET_RULES.minMinutes} min after warm-up.`};
  if(base.minutes>AET_RULES.maxMinutes)
    return {...base,eligible:false,endurance:true,reason:eff.driftPct>AET_RULES.passDriftPct
      ?`Drift ${base.driftPct}% over ${base.minutes} min: heart rate rose against pace. A run this long shows endurance, not AeT.`
      :`Drift ${base.driftPct}% over ${base.minutes} min: heart rate stayed coupled to pace for the whole run, a sign of good endurance. A run this long does not set AeT.`};
  if(finite(hrMax)&&base.startHr>hrMax*AET_RULES.maxHrFrac)
    return {...base,eligible:false,reason:`Starting heart rate ${base.startHr} bpm is above ${Math.round(AET_RULES.maxHrFrac*100)}% of your max heart rate. Check the max heart rate in Profile before using this for AeT.`};
  const kind=eff.driftPct>AET_RULES.passDriftPct?'above':eff.driftPct>=AET_RULES.exactDriftPct?'exact':'atLeast';
  return {...base,eligible:true,kind,hr:base.startHr};
}

// The AnT test found in the recording, when it matches the protocol.
export function antReading(log,role) {
  const t=analysisOf(log)?.anT;
  if(role!=='quality'||!t?.valid||!finite(t.avgHr))return null;
  return {hr:t.avgHr,last20Hr:t.last20Hr,paceSecPerKm:t.paceSecPerKm,paceChangePct:t.paceChangePct,startMin:t.startMin};
}

// Gap between AeT and AnT as a share of AnT heart rate, and what it can say given how well AeT is known.
export function adsStatus(aet,ant) {
  if(!ant||!aet||!finite(aet.hr)||!finite(ant.hr)||!(ant.hr>0))return null;
  if(aet.hr>=ant.hr)return {state:'check',gapPct:round((ant.hr-aet.hr)/ant.hr*100,1),gapMinPct:null};
  const gap=hr=>round((ant.hr-hr)/ant.hr*100,1),worst=gap(aet.hr);
  const best=aet.kind==='exact'?worst:finite(aet.ceilingHr)&&aet.ceilingHr<ant.hr?gap(aet.ceilingHr):null;
  const state=worst<=ADS_RULES.gapPct?'within':best!=null&&best>ADS_RULES.gapPct?'deficient':'unclear';
  return {state,gapPct:worst,gapMinPct:best};
}

// Readings from all manual running activities up to `asOf`. `extra` is an activity that is not saved yet.
export function aerobicProfile(state,asOf,extra=null) {
  const entries=activityEntries(state).filter(e=>!extra||e.id!==extra.id);
  if(extra)entries.push(extra);
  const aetAll=[],antAll=[];
  for(const entry of entries){
    // Only analysed runs inside the longest window can matter; classifying every old activity is the expensive part.
    if(entry.date>asOf||dayIndex(asOf)-dayIndex(entry.date)>ANT_WINDOW_DAYS||!analysisOf(entry.log)||!isRunningActivity(entry.log))continue;
    const role=classifyActivity(state,entry).role,base={id:entry.id,date:entry.date};
    const a=aetReading(entry.log,role);
    if(a?.eligible)aetAll.push({...base,...a});
    const t=antReading(entry.log,role);
    if(t)antAll.push({...base,...t});
  }
  const age=r=>dayIndex(asOf)-dayIndex(r.date);
  const aetRecent=aetAll.filter(r=>age(r)<=AET_RULES.windowDays),antRecent=antAll.filter(r=>age(r)<=ANT_WINDOW_DAYS);
  const passing=aetRecent.filter(r=>r.kind!=='above'),failing=aetRecent.filter(r=>r.kind==='above');
  let aet=null;
  if(passing.length){
    const top=passing.reduce((x,y)=>y.hr>x.hr||y.hr===x.hr&&y.date>=x.date?y:x);
    const ceiling=failing.map(r=>r.hr).filter(hr=>hr>top.hr).sort((x,y)=>x-y)[0]??null;
    aet={hr:top.hr,kind:top.kind==='exact'?'exact':'atLeast',ceilingHr:ceiling,date:top.date,driftPct:top.driftPct,
      paceSecPerKm:top.paceSecPerKm,readings:passing.length};
  }else if(failing.length){
    aet={hr:null,kind:'below',ceilingHr:Math.min(...failing.map(r=>r.hr)),date:failing.map(r=>r.date).sort().at(-1),readings:failing.length};
  }
  const ant=antRecent.length?antRecent.reduce((x,y)=>y.date>=x.date?y:x):null;
  const newest=rows=>[...rows].sort((x,y)=>y.date.localeCompare(x.date)||String(y.id).localeCompare(String(x.id)));
  return {asOf,aet,ant,ads:adsStatus(aet,ant),aetReadings:newest(aetRecent).slice(0,6),antTests:newest(antRecent).slice(0,3)};
}
