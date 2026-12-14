import {isTrailGoal,TRAIL_FORECAST_UNAVAILABLE} from './foundation.mjs?v=0.12.0';
import {raceEvidence} from './race-snapshots.mjs?v=0.12.0';
import {activityEntries} from './records.mjs?v=0.12.0';
import {empiricalRacePrediction,RACE_MODEL_VERSION} from './race-population.mjs?v=0.12.0';

// Daniels–Gilbert performance equations use metres per minute for speed and minutes for duration.
export const VDOT_VERSION='daniels-gilbert-1 + race-volume-residual-2 + personal-residual-1';
export const GOAL_DISTANCES={'5k':5,'10k':10,hm:21.0975,fm:42.195};
export const oxygenCost=v=>-4.60+.182258*v+.000104*v*v;
export const sustainableFraction=t=>.8+.1894393*Math.exp(-.012778*t)+.2989558*Math.exp(-.1932605*t);
const finite=n=>Number.isFinite(n);
const clamp=(n,low,high)=>Math.max(low,Math.min(high,n));
const mean=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:0;
const dayDifference=(a,b)=>(Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000;
const validDate=d=>{if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d))return false;const date=new Date(d+'T12:00:00Z');return finite(+date)&&date.toISOString().slice(0,10)===d;};

export function vdotFromRace(distanceKm,timeMinutes){
 if(!finite(distanceKm)||!finite(timeMinutes)||distanceKm<1.5||distanceKm>42.195||timeMinutes<=2||timeMinutes>720)return null;
 const score=oxygenCost(distanceKm*1000/timeMinutes)/sustainableFraction(timeMinutes);
 return finite(score)&&score>=5&&score<=100?score:null;
}
export function timeForDistance(vdot,distanceKm){
 if(!finite(vdot)||vdot<5||vdot>100||!finite(distanceKm)||distanceKm<1.5||distanceKm>42.195)return null;
 let lo=distanceKm*1.5,hi=distanceKm*40;
 for(let i=0;i<90;i++){const mid=(lo+hi)/2,score=oxygenCost(distanceKm*1000/mid)/sustainableFraction(mid);if(score>vdot)lo=mid;else hi=mid;}
 return (lo+hi)/2;
}
function paceAtOxygen(cost){const v=(-.182258+Math.sqrt(.182258**2+4*.000104*(cost+4.60)))/(2*.000104);return 1000/v;}
const range=(min,max)=>({min,max});
const around=(pace,width=.015)=>range(pace*(1-width),pace*(1+width));

function benchmarkRows(state,date){
 const rows=[];
 const race=state.profile?.plan?.race;
 if(race&&validDate(race.date)&&race.date<=date&&vdotFromRace(race.distanceKm,race.timeMinutes)!=null)rows.push({id:'profile-race',date:race.date,distanceKm:race.distanceKm,timeMinutes:race.timeMinutes,source:'Profile race / time trial'});
 for(const {id,date:day,log} of activityEntries(state)){
  if(day>date||log.type!=='run'||log.benchmark!==true||log.origin==='strava'||log.origin==='strava_api'||log.provenance?.source==='strava_api'||log.sport==='trail'||log.benchmarkConditions==='not-comparable'||log.pain>0)continue;
  // Elapsed race time, including stops, is required. Never silently substitute moving time.
  const time=log.benchmarkTimeMinutes??log.elapsedMinutes??(log.origin==='user_file'?null:log.minutes);
  if(vdotFromRace(log.distance,time)==null)continue;
  const recorded = Date.parse(log.savedAt);
  const availableDate = finite(recorded)?new Date(recorded+7*3600000).toISOString().slice(0,10):day;
  rows.push({id,date:day,availableDate,distanceKm:log.distance,timeMinutes:time,source:log.origin==='user_file'?'Confirmed file race / time trial':'Confirmed race / time trial'});
 }
 rows.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
 // A profile entry and an imported copy of the same result count once.
 const deduplicated=rows.filter((r,i)=>!rows.slice(0,i).some(p=>p.date===r.date&&Math.abs(p.distanceKm-r.distanceKm)<.01&&Math.abs(p.timeMinutes-r.timeMinutes)<.05));
 // Do not multiply a day's fitness evidence by splitting or reimporting activities.
 return deduplicated.filter((r,i)=>!deduplicated.slice(i+1).some(next=>next.date===r.date));
}
function conversionSamples(rows){
 const samples=[];
 for(let i=1;i<rows.length;i++){
  const current=rows[i],prior=rows.slice(0,i).filter(r=>r.date<current.date&&dayDifference(r.date,current.date)<=28&&Math.abs(Math.log(current.distanceKm/r.distanceKm))>=Math.log(1.25)).at(-1);
  if(!prior)continue;
  const predicted=timeForDistance(vdotFromRace(prior.distanceKm,prior.timeMinutes),current.distanceKm),x=Math.log(current.distanceKm/prior.distanceKm),y=Math.log(current.timeMinutes/predicted);
  samples.push({date:current.date,x,y,predicted,actual:current.timeMinutes});
 }
 return samples;
}
function fitConversion(samples){
 // Bound the training influence of an extreme result. Evaluation uses its full error.
 const limit=Math.log(1.25);
 return clamp(samples.reduce((n,s)=>n+s.x*clamp(s.y,-limit,limit),0)/(samples.reduce((n,s)=>n+s.x*s.x,0)+.5),-.08,.08);
}
function conversionCalibration(rows){
 const samples=conversionSamples(rows),checks=[];
 for(let i=3;i<samples.length;i++){
  const row=samples[i],past=samples.slice(0,i).filter(s=>s.date<row.date);if(past.length<3)continue;
  const beta=fitConversion(past),prediction=row.predicted*Math.exp(beta*row.x);
  checks.push({date:row.date,predicted:prediction,actual:row.actual,error:Math.abs(prediction-row.actual),baselineError:Math.abs(row.predicted-row.actual)});
 }
 const mae=checks.length?mean(checks.map(c=>c.error)):null,baselineMae=checks.length?mean(checks.map(c=>c.baselineError)):null;
 const enabled=samples.length>=6&&checks.length>=3&&baselineMae>.01&&mae<baselineMae*.95;
 return {samples:samples.length,checks:checks.length,enabled,beta:enabled?fitConversion(samples):0,candidateBeta:fitConversion(samples),maeMinutes:mae,baselineMaeMinutes:baselineMae,history:checks,method:'Chronological distance-conversion residual fit',reason:enabled?'Personal distance conversion passed a chronological comparison with unadjusted race equivalence.':'This retrospective diagnostic needs six comparable cross-distance pairs and three earlier-only checks. Live selection uses separate saved-forecast evidence.'};
}
export function fitnessFor(state,date){
 const rows=benchmarkRows(state,date),benchmark=rows.at(-1)||null,calibration=conversionCalibration(rows),ageDays=benchmark?dayDifference(benchmark.date,date):null;
 if(benchmark){const provisional=ageDays>90;return {vdot:vdotFromRace(benchmark.distanceKm,benchmark.timeMinutes),paceAnchorVdot:null,source:benchmark.source,confidence:provisional?'Low — benchmark older than 90 days':'Race-based estimate',provisional,benchmark,ageDays,calibration,reason:provisional?'The benchmark is old. Repeat a comparable race or time trial before treating these paces as current.':'Race-derived running performance index, not a measured laboratory VO2max. Equivalent performance assumes comparable road conditions and distance preparation.'};}
 const easy=state.profile?.pace;
 const anchor=finite(easy)&&easy>=3&&easy<=20?clamp(oxygenCost(1000/easy)/.69,5,100):null;
 return {vdot:null,paceAnchorVdot:anchor,source:'Easy-pace assumption',confidence:'Low — no confirmed race / time trial',provisional:true,benchmark:null,ageDays:null,calibration,reason:anchor?'Easy pace does not establish VDOT. These provisional estimates assume an easy effort oxygen fraction of 0.69; enter a recent race or time trial to replace that assumption.':'Enter an easy pace or a recent race / time trial to estimate training paces.'};
}
function feedbackAdjustment(state,date){
 const rows=activityEntries(state).filter(x=>x.date<date&&dayDifference(x.date,date)<=84&&x.log.origin!=='strava'&&x.log.origin!=='strava_api'&&x.log.provenance?.source!=='strava_api'&&x.log.type==='run'&&x.log.sport!=='trail'&&x.log.pain===0&&x.log.paceReview?.comparable===true);
 const byZone={};
 for(const {date:day,log} of rows){
  const p=log.paceReview,zone=p.zone;
  if(!['easy','marathon','threshold','interval','repetition'].includes(zone)||!finite(p.targetMin)||!finite(p.targetMax)||!finite(p.actualPace)||p.targetMin<=0||p.targetMax<p.targetMin||!finite(log.rpe))continue;
  const expected={easy:4,marathon:6,threshold:7,interval:8,repetition:8}[zone],mid=(p.targetMin+p.targetMax)/2,ratio=p.actualPace/mid;
  if(ratio<.75||ratio>1.3)continue;
  // Feedback only changes pace tolerance. It never creates a race result or fitness gain.
  const tooHard=['hard','too_hard','heavy'].includes(log.assessment)||log.rpe>expected+1,tooEasy=['easy','too_easy','light'].includes(log.assessment)||log.rpe<expected-1;
  const signal=tooHard?clamp(Math.max(.01,ratio-1),.01,.04):tooEasy&&ratio<=1.02?-.01:0;
  const list=byZone[zone]??=[];
  // Multiple recordings on one date are one learning sample per zone.
  const previous=list.find(x=>x.date===day);if(previous)previous.signal=Math.max(previous.signal,signal);else list.push({date:day,signal});
 }
 const zones={};
 for(const zone of ['easy','marathon','threshold','interval','repetition']){const rows=byZone[zone]||[],enabled=rows.length>=4,factor=enabled?clamp(1+mean(rows.map(r=>r.signal)),.98,1.04):1;zones[zone]={samples:rows.length,enabled,factor};}
 return {zones,method:'Bounded per-zone feedback tolerance',reason:'At least 4 earlier dates with comparable pace, RPE and zero pain are required per zone. Adjustments are limited to -2% / +4%, and do not change VDOT or equivalent race times.'};
}
export function runningVolumeFor(state,date){
 const weeks = Array.from({length:12},()=>({days:new Set(),km:0,incomplete:false}));
 const blocked = log => ['strava','strava_api'].includes(log?.origin)||log?.provenance?.source==='strava_api';
 const index = day => Math.floor((dayDifference(day,date)-1)/7);
 for (const {date:day,log} of activityEntries(state)) {
  const week = weeks[index(day)];
  if (!week) continue;
  if (blocked(log) || (log.type==='run' && (!finite(log.distance)||log.distance<0))) {
   week.incomplete = true;
   continue;
  }
  week.days.add(day);
  if (log.type==='run') week.km += log.distance;
 }
 for(let i=1;i<=84;i++){
  const time = Date.parse(date+'T12:00:00Z')-i*86400000;
  const day = new Date(time).toISOString().slice(0,10), next = new Date(time+86400000).toISOString().slice(0,10);
  const checkin = state.checkins?.[next];
  if (state.restDays?.[day]===true || checkin?.previousActivity==='rest'&&!blocked(checkin)) weeks[index(day)].days.add(day);
 }
 const complete = weeks.filter(week=>!week.incomplete && week.days.size===7).map(week=>week.km).sort((a,b)=>a-b);
 const count = complete.length;
 if (count>=8) return {weeklyKm:(complete[Math.floor((count-1)/2)]+complete[Math.floor(count/2)])/2,
  source:`Median of ${count} complete weeks in the last 12 weeks`,days:count*7};
 return {weeklyKm:finite(state.profile?.weeklyKm)?state.profile.weeklyKm:null,
  source:'Typical weekly volume entered in your profile',days:count*7};
}
function raceEstimate(state,date,fitness,goal){
 const distance=GOAL_DISTANCES[goal],score=fitness.vdot??fitness.paceAnchorVdot,raw=timeForDistance(score,distance),volume=runningVolumeFor(state,date),empirical=empiricalRacePrediction({goal,sourceKm:fitness.benchmark?.distanceKm,sourceMinutes:fitness.benchmark?.timeMinutes,weeklyKm:volume.weeklyKm,rawMinutes:raw,provisional:fitness.provisional});
 const baselineMethod=empirical.applied?empirical.version:'vdot';
 const baselineMinutes=raw*empirical.factor;
 const evidence=fitness.benchmark&&!fitness.provisional&&state.raceSnapshots?.length
  ? raceEvidence(state.raceSnapshots,benchmarkRows(state,date),{date,goal,baselineMethod}) : null;
 const personal=!!evidence?.races&&Math.abs(evidence.factor-1)>1e-12;
 const correction=empirical.factor*(personal?evidence.factor:1);
 const baselineLabel=empirical.applied?(empirical.method==='volume'?'Race + weekly-volume forecast':'Population fallback forecast'):'Current equivalent performance';
 return {raw,timeMinutes:raw*correction,correction,volume,empirical:{...empirical,used:empirical.applied},personal,
  baselineMethod,baselineVariant:empirical.applied?empirical.method:null,baselineMinutes,personalMinutes:personal?raw*correction:null,evidence,
  method:personal?baselineLabel+' with personal adjustment':baselineLabel};
}

export function trainingPaces(state,date){
 const fitness=fitnessFor(state,date),score=fitness.vdot??fitness.paceAnchorVdot,adjustment=feedbackAdjustment(state,date);
 if(score==null)return {...fitness,easy:null,marathon:null,threshold:null,interval:null,repetition:null,adjustment,method:VDOT_VERSION};
 const marathon=raceEstimate(state,date,fitness,'fm');
 const zones={easy:range(paceAtOxygen(score*.74),paceAtOxygen(score*.59)),marathon:{...around(marathon.timeMinutes/42.195),method:marathon.method,reason:marathon.empirical.used?marathon.empirical.reason:fitness.reason},threshold:around(paceAtOxygen(score*.88)),interval:around(paceAtOxygen(score*.98)),repetition:around(timeForDistance(score,1.609344)/1.609344)};
 if(fitness.vdot==null){const easy=state.profile.pace;zones.easy=range(easy*.95,easy*1.1);}
 for(const [zone,band] of Object.entries(zones)){const factor=adjustment.zones[zone].factor;band.baseMin=band.min;band.baseMax=band.max;band.min*=factor;band.max*=factor;band.adjustmentFactor=factor;}
 return {...fitness,...zones,adjustment,method:VDOT_VERSION,paceUnits:'min/km',zoneMethod:'Equation-based approximation: E 59–74%, T 88%, I 98% oxygen cost; M equivalent marathon, R equivalent mile; non-E tolerance ±1.5%.'};
}
export function forecastFor(state,date){
 const goal=state.profile?.plan?.goal||'general';
 if(isTrailGoal(goal))return {goal,eligible:false,timeMinutes:null,rangeMinutes:null,pace:null,distanceKm:null,reason:TRAIL_FORECAST_UNAVAILABLE};
 const distanceKm=GOAL_DISTANCES[goal]||null,fitness=fitnessFor(state,date),score=fitness.vdot??fitness.paceAnchorVdot;
 if(!distanceKm)return {...fitness,goal,distanceKm:null,timeMinutes:null,rangeMinutes:null,pace:null,eligible:false,reason:goal==='strength'?'Strength progression is measured by exercise level, sets and repetitions; no finish time applies.':'Choose a race-distance goal to display an equivalent finish-time estimate.'};
 if(score==null)return {...fitness,goal,distanceKm,timeMinutes:null,rangeMinutes:null,pace:null,eligible:false};
 const estimate=raceEstimate(state,date,fitness,goal),raw=estimate.raw,correction=estimate.correction,timeMinutes=estimate.timeMinutes;
 const suppressed = goal==='hm' && estimate.empirical.used && estimate.volume.weeklyKm>=100;
 const calibratedRange = estimate.empirical.used && !estimate.personal ? estimate.empirical.rangeMinutes : null;
 const spread=fitness.vdot==null?.25:fitness.provisional?.20:goal==='fm'?.12:goal==='hm'?.08:.05;
 return {...fitness,goal,distanceKm,timeMinutes,rangeMinutes:suppressed?null:calibratedRange?calibratedRange:[timeMinutes*(1-spread),timeMinutes*(1+spread)],pace:timeMinutes/distanceKm,eligible:!fitness.provisional,rawTimeMinutes:raw,correctionFactor:correction,baselineMethod:estimate.baselineMethod,baselineVariant:estimate.baselineVariant,baselineMinutes:estimate.baselineMinutes,personalMinutes:estimate.personalMinutes,personalEvidence:estimate.evidence,rangeLabel:suppressed?'Range unavailable at 100 km/week or more':calibratedRange?'Survey-calibrated range; individual results may vary':'Illustrative planning range, not a statistical confidence interval',forecastType:estimate.method,empirical:estimate.empirical,volume:estimate.volume,modelVersion:RACE_MODEL_VERSION,reason:(fitness.vdot==null?'Provisional scenario from easy pace, not a race-based prediction. ':fitness.reason+' ')+(estimate.empirical.used?(estimate.empirical.reason+' '+(estimate.empirical.method==='volume'?`Source: ${estimate.volume.source}. `:'')):!estimate.personal&&['hm','fm'].includes(goal)?estimate.empirical.reason+' ':'')+(estimate.personal?`Personal adjustment: ${((estimate.evidence.factor-1)*100).toFixed(1)}% from ${estimate.evidence.races} recorded race result(s). `:'')+'This is current equivalent performance, not a promised result after completing the plan. The plan length does not manufacture a fitness improvement; training history and future benchmark results update the estimate.'};
}
export function formatDuration(minutes){if(!finite(minutes))return '—';const total=Math.round(minutes*60),hours=Math.floor(total/3600),mins=Math.floor((total%3600)/60),seconds=total%60;return hours?`${hours}:${String(mins).padStart(2,'0')}:${String(seconds).padStart(2,'0')}`:`${mins}:${String(seconds).padStart(2,'0')}`;}

export function captureRaceForecast(state, today, raceDate) {
 const horizon=validDate(raceDate)?dayDifference(today,raceDate):0;
 if(horizon<1)return {error:'Choose a future race date.'};
 const forecast=forecastFor(state,today);
 if(isTrailGoal(forecast.goal))return {error:forecast.reason};
 if(!forecast.timeMinutes)return {error:'Choose a race goal and enter your current pace or a benchmark.'};
 if((state.raceSnapshots||[]).length>=500)return {error:'The journal already has 500 saved forecasts.'};
 if(state.raceSnapshots?.some(row=>row.raceDate===raceDate&&row.goal===forecast.goal&&row.horizon===horizon))return {error:'A forecast for this race was already saved today.'};
 return {snapshot:{createdDate:today,raceDate,horizon,goal:forecast.goal,distanceKm:forecast.distanceKm,
  version:VDOT_VERSION,baselineMethod:forecast.baselineMethod,baselineVariant:forecast.baselineVariant,baselineMinutes:forecast.baselineMinutes,
  personalMinutes:forecast.personalMinutes,timeMinutes:forecast.timeMinutes,rangeMinutes:forecast.rangeMinutes,
  comparable:!forecast.provisional,volume:forecast.volume,benchmark:forecast.benchmark,
  reason:forecast.reason,method:forecast.method}};
}

export function raceForecastHistory(state, date) {
 const results=benchmarkRows(state,date);
 return (state.raceSnapshots||[]).map(row=>({
  ...row, actualMinutes:results.find(result=>result.date===row.raceDate&&Math.abs(result.distanceKm-row.distanceKm)<.01)?.timeMinutes??null
 }));
}
