import {activityEntries,isManual} from './records.mjs?v=0.10.2';
export const ACTIVITY_MODEL_VERSION='activity-role-gaussian-1';
export const ROLES={auto:'Detect automatically',easy:'Easy',long:'Long / endurance',quality:'Hard / quality session',strength:'Strength',recovery:'Recovery',other:'Other'};
const ANALYSIS_ROLE={interval:'quality',tempo:'quality',long:'long',easy:'easy'};
// Max heart rate comes only from the profile: a value inferred from past easy runs would be too low and mislabel them as tempo.
export function hrMaxFor(state){const v=Number(state.profile?.maxHr);return Number.isFinite(v)&&v>=120&&v<=230?v:null;}
export function suggestedRunKind(analysis){return analysis&&ANALYSIS_ROLE[analysis.kind]&&!(analysis.kind==='easy'&&analysis.confidence==='low')?analysis.kind:null;}
export const SPORTS={run:'Road run',trail:'Trail run',treadmill:'Treadmill run',strength:'Calisthenics / strength',isometric:'Isometric',walk:'Walk',hike:'Hiking',ride:'Ride',recovery:'Recovery',other:'Other'};
const days=(a,b)=>(Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000;
export function referenceLong(state,date){const w=Math.max(0,Math.min((state.program?.weeks?.length||16)-1,Math.floor(days(state.start,date)/7)));return state.program?.weeks[w]?.longMinutes||45;}
function sportOf(log){return log.sport|| (log.type==='run'?'run':log.type==='strength'?'strength':'recovery');}
function features(state,entry){const l=entry.log;return [l.minutes/referenceLong(state,entry.date),l.rpe/10,Math.log1p((l.elevationGain||0)/Math.max(1,l.distance||l.minutes/10))/5,l.averageHr&&state.profile.zone2HrMax?l.averageHr/state.profile.zone2HrMax:1,sportOf(l)==='trail'?1:0];}
export function classifyActivity(state,entry){
 const l=entry.log;if(!isManual(l))return {role:null,method:'excluded',reason:'Strava API data is excluded from models and training-load reconciliation.'};
 const sport=sportOf(l),longMinutes=referenceLong(state,entry.date);
 if(l.actualRole&&l.actualRole!=='auto'&&ROLES[l.actualRole])return {role:l.actualRole,method:'User confirmed',reason:'Uses the role you confirmed for the actual activity.'};
 if(l.type==='strength')return {role:'strength',method:'Activity type',reason:'Recorded strength activity.'};
 if(l.type!=='run')return {role:l.type==='recovery'?'recovery':'other',method:'Activity type',reason:'Cycling and walking are not automatically credited as a running long session.'};
 const an=l.importedActivity?.analysis;
 if(suggestedRunKind(an)&&!(an.kind==='easy'&&l.rpe>=7))return {role:ANALYSIS_ROLE[an.kind],method:'Track analysis · speed, cadence and heart rate',reason:an.why};
 const training=activityEntries(state).filter(x=>x.date<entry.date&&isManual(x.log)&&x.log.type==='run'&&['easy','long','quality'].includes(x.log.actualRole));
 const labels=[...new Set(training.map(x=>x.log.actualRole))];
 if(training.length>=12&&labels.length>=2){
  const query=features(state,entry);let best=null,bestScore=-Infinity;
  for(const role of labels){const rows=training.filter(x=>x.log.actualRole===role).map(x=>features(state,x));let score=Math.log(rows.length/training.length);
   for(let i=0;i<query.length;i++){const mean=rows.reduce((n,x)=>n+x[i],0)/rows.length,variance=Math.max(.02,rows.reduce((n,x)=>n+(x[i]-mean)**2,0)/rows.length);score-=.5*Math.log(variance)+(query[i]-mean)**2/(2*variance);}
   if(score>bestScore){bestScore=score;best=role;}
  }
  return {role:best,method:'Gaussian Naive Bayes · learned from confirmed roles',samples:training.length,reason:'Classified from duration, RPE, elevation and heart rate when a Zone 2 threshold is available; you can correct the role.'};
 }
 const role=l.minutes>=Math.max(20,longMinutes*.85)?'long':l.rpe>=7&&l.minutes>=15?'quality':'easy';
 return {role,method:'Initial rules',samples:training.length,reason:role==='long'?`The ${l.minutes}-minute duration meets the ${longMinutes}-minute long-session reference.`:role==='quality'?'High effort sustained for a substantial duration.':'Not enough evidence to classify this as a long or quality session.'};
}
export const VERTICAL_LOAD=Object.freeze({elevationMetres:300,minutes:40,rpe:5});
export const detectedRole=analysis=>ANALYSIS_ROLE[analysis?.kind]??null;
export function detectionAgreement(state){
 const rows=activityEntries(state).filter(({log})=>isManual(log)&&log.actualRole&&log.actualRole!=='auto'&&detectedRole(log.importedActivity?.analysis));
 return {matched:rows.filter(({log})=>detectedRole(log.importedActivity.analysis)===log.actualRole).length,total:rows.length};
}
export function activityImpact(state,entry){
 const c=classifyActivity(state,entry),l=entry.log;if(!c.role)return {...c,load:0,heavy:false,days:0};
 const longMinutes=referenceLong(state,entry.date),load=l.minutes*l.rpe,referenceLoad=longMinutes*4;
 const vertical=['trail','hike'].includes(sportOf(l))&&((l.elevationGain||0)>=VERTICAL_LOAD.elevationMetres||(l.elevationLoss||0)>=VERTICAL_LOAD.elevationMetres)&&l.minutes>=VERTICAL_LOAD.minutes&&l.rpe>=VERTICAL_LOAD.rpe;
 const heavy=l.rpe>=7&&l.minutes>=15||load>=referenceLoad*1.25||vertical;
 const target=l.session?.targetRpe??(l.type==='strength'?6:4),unexpected=!!l.actualChange||['trail','hike','ride'].includes(sportOf(l))||l.session?.plannedType&&l.session.plannedType!==l.type||l.session?.minutes&&l.minutes>l.session.minutes*1.15||l.rpe>target+1;
 return {...c,load,referenceLoad,heavy,unexpected,days:heavy?(l.minutes>=longMinutes*2?3:2):0,roleLabel:ROLES[c.role],sport:sportOf(l),reason:[c.reason,heavy?`Load: ${Math.round(load)} minute × RPE units, compared with ${Math.round(referenceLoad)} for the easy-long reference.${vertical?' Additional elevation was recorded.':''}`:'A trail run is not automatically treated as harder than a long run.'].join(' ')};
}
export function reconcileActivity(state,date,s){
 if(s.done||!['run','strength','cross'].includes(s.type))return s;
 const validTime=time=>typeof time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time);
 const earlier=x=>x.date<date||x.date===date&&validTime(x.log.session?.time)&&validTime(s.time)&&x.log.session.time<s.time&&(x.log.session?.sessionKey||'main')!==(s.sessionKey||'main');
 const recent=activityEntries(state).filter(x=>x.date<=date&&days(x.date,date)<=6&&isManual(x.log)&&earlier(x)).map(x=>({...x,impact:activityImpact(state,x)}));
 const hard=recent.filter(x=>x.impact.heavy&&x.impact.unexpected&&days(x.date,date)<=x.impact.days).sort((a,b)=>b.impact.load-a.impact.load)[0];
 const long=recent.filter(x=>x.log.type==='run'&&x.impact.role==='long'&&(x.impact.unexpected||x.log.actualRole==='long'||x.log.session?.runKind==='long')).sort((a,b)=>b.date.localeCompare(a.date))[0];
 if(hard){
  const factor=days(hard.date,date)<=1?.7:.85;
  const when=hard.date===date?`${hard.date} at ${hard.log.session.time} (earlier today)`:hard.date;
  const reason=`${SPORTS[hard.impact.sport]||hard.log.type} on ${when}: ${hard.log.minutes} minutes at RPE ${hard.log.rpe}; included in actual load. This session is reduced within a ${hard.impact.days}-day recovery window. Avoid stacking missed work.`;
  return {...s,minutes:Math.min(s.minutes,Math.max(10,Math.round((s.original?.minutes||s.minutes)*factor))),runKind:s.type==='run'?'easy':s.runKind,title:s.type==='run'?'Easy · after a hard activity':s.title,reduced:true,activityAdjusted:true,activitySource:hard.id,activityReason:reason,reason};
 }
 if(long&&days(long.date,date)<=4&&s.type==='run'&&s.runKind==='long'){const reason=`A long session was recorded on ${long.date} within the last 4 days; avoid another long session too soon.`;return {...s,runKind:'easy',minutes:Math.min(s.minutes,Math.max(12,Math.round(s.minutes*.7))),title:'Easy · long session already completed',reduced:true,activityAdjusted:true,activitySource:long.id,activityReason:reason,reason};}
 return s;
}
