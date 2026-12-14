import {activityEntries,activitiesOn,isManual} from './records.mjs?v=0.12.0';
// Individual, supervised load-response regression. Associations, not causal or medical claims.
// No population data, simulated training data, API calls or learned text labels enter this model.
export const RESPONSE_VERSION='personal-response-ridge-2';
export const MIN_RESPONSE_ROWS=24;
export const VALIDATION_ROWS=8;
export const FEATURES=[
 ['runDose','Planned running dose'],['strengthDose','Planned strength dose'],
 ['run3','Running load over the previous 3 days'],['strength3','Strength load over the previous 3 days'],
 ['load7','Actual load over the previous 7 days'],['fatigue','Morning fatigue'],
 ['soreness','Morning muscle soreness'],['sleep','Sleep'],
 ['rhr','Resting heart rate versus same-source baseline'],['hrv','HRV versus same-source baseline'],
 ['feedback','Recent session feedback and RPE'],['coverage','Days with recorded activity'],
 ['runDay','Running on the day'],['strengthDay','Strength on the day'],
 ['crossDose','Planned cross-training dose'],['cross3','Cross-training load over the previous 3 days'],['crossDay','Cross-training on the day']
];
export const TARGETS={
 effort:{name:'Session RPE / daily average',unit:'/10',min:1,max:10,maxError:1.25,sign:1},
 fatigue:{name:'Next-morning fatigue',unit:'/5',min:1,max:5,maxError:.75,sign:1},
 soreness:{name:'Next-morning muscle soreness',unit:'/10',min:0,max:10,maxError:1.5,sign:1},
 rhr:{name:'Next-day resting heart rate versus baseline',unit:'bpm',min:-40,max:80,maxError:4,sign:1},
 hrv:{name:'Next-day HRV versus baseline',unit:'log ratio',min:-2,max:2,maxError:.18,sign:-1}
};
const finite=Number.isFinite,mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const clip=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const dayAfter=(d,n=1)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
const gap=(a,b)=>(Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000;
const median=a=>{const b=[...a].sort((x,y)=>x-y);return b.length%2?b[(b.length-1)/2]:(b[b.length/2-1]+b[b.length/2])/2;};
const source=s=>String(s||'').trim().toLowerCase();
const manual=isManual;
const morning=c=>manual(c)&&finite(c.fatigue)&&c.fatigue>=1&&c.fatigue<=5&&finite(c.soreness)&&c.soreness>=0&&c.soreness<=10;
const observedMorning=c=>manual(c)&&['fatigue','soreness','sleep','rhr','hrv'].some(k=>finite(c[k]));
export const targetEffort=s=>s.type==='strength'?(s.dose?.rpe||s.targetRpe||6):s.runKind==='tempo'?7:s.runKind==='interval'?8:(s.runKind==='marathon'||s.runKind==='hill')?5:s.type==='run'?4:s.type==='cross'?(s.targetRpe||4):2;
function cohort(c,metric){return metric==='hrv'?`${c.metric||''}|${source(c.device)}`:source(c.rhrSource);}
export function personalBaseline(state,date,metric,c=state.checkins[date]){
 if(!c||metric==='hrv'&&(!source(c.device)||!['RMSSD','SDNN'].includes(c.metric)))return null;
 const values=Object.entries(state.checkins).filter(([d,x])=>d<date&&gap(d,date)<=28&&manual(x)&&!x.ill&&!x.redFlag&&cohort(x,metric)===cohort(c,metric)&&finite(x[metric])&&x[metric]>0).map(([,x])=>x[metric]);
 return values.length>=7?{value:median(values),count:values.length,cohort:cohort(c,metric)}:null;
}
export function activityDose(log){
 const minutes=finite(log.minutes)&&log.minutes>0?log.minutes:0,type=log.type||'recovery';
 const goal=targetEffort({...log.session,...log,type,minutes}),dose=minutes*goal;
 return {runDose:type==='run'?dose:0,strengthDose:type==='strength'?dose:0,crossDose:type==='cross'?dose:0,minutes,targetSum:dose,minutesByType:{run:type==='run'?minutes:0,strength:type==='strength'?minutes:0,cross:type==='cross'?minutes:0,recovery:type==='recovery'?minutes:0}};
}
export function aggregateDayActivity(state,date){
 const entries=activitiesOn(state,date);
 // A provider-only or partly provider-derived day is not a complete manual load day.
 // Never infer an API activity's load by combining it with a manual record.
 if(entries.some(x=>!manual(x.log)))return {known:false,strava:true};
 const valid=entries.filter(x=>manual(x.log)&&finite(x.log.minutes)&&x.log.minutes>0&&finite(x.log.rpe));
 if(valid.length){
  const dayDose={runDose:0,strengthDose:0,crossDose:0,minutes:0,targetSum:0,minutesByType:{run:0,strength:0,cross:0,recovery:0}};
  let load=0,runLoad=0,strengthLoad=0,crossLoad=0;
  for(const {log} of valid){const dose=activityDose(log);for(const key of ['runDose','strengthDose','crossDose','minutes','targetSum'])dayDose[key]+=dose[key];for(const key of Object.keys(dayDose.minutesByType))dayDose.minutesByType[key]+=dose.minutesByType[key]||0;load+=log.minutes*log.rpe;if(log.type==='run')runLoad+=log.minutes*log.rpe;if(log.type==='strength')strengthLoad+=log.minutes*log.rpe;if(log.type==='cross')crossLoad+=log.minutes*log.rpe;}
  const types=[...new Set(valid.map(x=>x.log.type))],type=types.length===1?types[0]:'mixed';
  const log=valid.length===1?valid[0].log:{type,minutes:dayDose.minutes,rpe:load/dayDose.minutes,session:{type,targetRpe:dayDose.targetSum/dayDose.minutes},origin:'manual'};
  return {known:true,log,type,types,minutes:dayDose.minutes,minutesByType:dayDose.minutesByType,dayDose,load,runLoad,strengthLoad,crossLoad,count:valid.length};
 }
 // Absence is never rest. Rest must be recorded on the date or confirmed next morning.
 if(state.restDays?.[date]===true||manual(state.checkins[dayAfter(date)])&&state.checkins[dayAfter(date)].previousActivity==='rest')return {known:true,type:'rest',types:['rest'],minutes:0,minutesByType:{},load:0,runLoad:0,strengthLoad:0,crossLoad:0};
 return {known:false};
}
function forecastDose(s){
 if(s.dayDose)return s.dayDose;
 const own=activityDose(s),other=s.dayContext||{};
 const minutesByType={...own.minutesByType};for(const key of Object.keys(minutesByType))minutesByType[key]+=other.minutesByType?.[key]||0;
 return {runDose:own.runDose+(other.runDose||0),strengthDose:own.strengthDose+(other.strengthDose||0),crossDose:own.crossDose+(other.crossDose||0),minutes:own.minutes+(other.minutes||0),targetSum:own.targetSum+(other.targetSum||0),minutesByType};
}
function responseContext(state,date){
 const c=state.checkins[date]||{},r=personalBaseline(state,date,'rhr',c),h=personalBaseline(state,date,'hrv',c);
 const recent=activityEntries(state).filter(x=>x.date<date&&gap(x.date,date)<=21&&manual(x.log)&&finite(x.log.rpe)).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id)).slice(0,3);
 let run3=0,strength3=0,cross3=0,load7=0,known=0;
 for(let i=1;i<=7;i++){const a=aggregateDayActivity(state,dayAfter(date,-i));if(!a.known)continue;known++;load7+=a.load;if(i<=3){run3+=a.runLoad||0;strength3+=a.strengthLoad||0;cross3+=a.crossLoad||0;}}
 const feedback=recent.length?mean(recent.map(({log:l})=>(l.rpe-(l.session?.targetRpe||targetEffort(l.session||l)))+({easy:-1,target:0,hard:1}[l.assessment]||0))):null;
 return {c,r,h,run3,strength3,cross3,load7,known,feedback};
}
export function responseFeatures(state,date,s){
 const {c,r,h,run3,strength3,cross3,load7,known,feedback}=responseContext(state,date),dose=forecastDose(s);
 const raw=[dose.runDose/300,dose.strengthDose/300,run3/1000,strength3/1000,load7/2000,
  finite(c.fatigue)?c.fatigue:null,finite(c.soreness)?c.soreness:null,finite(c.sleep)?c.sleep:null,
  r&&finite(c.rhr)?(c.rhr-r.value)/10:null,h&&finite(c.hrv)&&c.hrv>0?Math.log(c.hrv/h.value):null,feedback,known/7,dose.runDose>0?1:0,dose.strengthDose>0?1:0,dose.crossDose/300,cross3/1000,dose.crossDose>0?1:0];
 return {raw,missing:FEATURES.filter((_,i)=>!finite(raw[i])).map(([key])=>key),baseline:{rhr:r,hrv:h},knownDays:known,dayTargetEffort:dose.minutes?dose.targetSum/dose.minutes:targetEffort(s),minutesByType:dose.minutesByType||{}};
}
export function responseRows(state,asOf){
 const dates=new Set([...activityEntries(state).map(x=>x.date),...Object.keys(state.restDays||{})]);
 for(const [next,c] of Object.entries(state.checkins))if(c.previousActivity==='rest'&&manual(c))dates.add(dayAfter(next,-1));
 const rows=[];
 for(const date of [...dates].sort()){
  if(date>asOf||gap(date,asOf)>180)continue;
  const a=aggregateDayActivity(state,date),c=state.checkins[date],next=state.checkins[dayAfter(date)];
  if(!a.known||!observedMorning(c)||c.ill||c.redFlag)continue;
  const l=a.log,s=l?{...l.session,type:l.type,minutes:l.minutes,dayDose:a.dayDose}: {type:'rest',minutes:0,targetRpe:2};
  s.targetRpe=a.dayDose?.minutes?a.dayDose.targetSum/a.dayDose.minutes:targetEffort(s);
  const f=responseFeatures(state,date,s),y={},persistence={},available=dayAfter(date);
  if(l&&a.types.some(t=>['run','strength','cross'].includes(t))&&finite(l.rpe)){y.effort=l.rpe;persistence.effort=s.targetRpe;}
  if(available<=asOf&&observedMorning(next)&&!next.ill&&!next.redFlag){
   if(finite(next.fatigue)){y.fatigue=next.fatigue;persistence.fatigue=finite(c.fatigue)?c.fatigue:null;}
   if(finite(next.soreness)){y.soreness=next.soreness;persistence.soreness=finite(c.soreness)?c.soreness:null;}
   if(f.baseline.rhr&&finite(next.rhr)&&next.rhr>0&&cohort(c,'rhr')===cohort(next,'rhr')){y.rhr=next.rhr-f.baseline.rhr.value;persistence.rhr=finite(c.rhr)?c.rhr-f.baseline.rhr.value:0;}
   if(f.baseline.hrv&&finite(next.hrv)&&next.hrv>0&&cohort(c,'hrv')===cohort(next,'hrv')){y.hrv=Math.log(next.hrv/f.baseline.hrv.value);persistence.hrv=finite(c.hrv)&&c.hrv>0?Math.log(c.hrv/f.baseline.hrv.value):0;}
  }
  if(Object.keys(y).length)rows.push({date,available:Object.keys(y).some(k=>k!=='effort')?available:date,availability:Object.fromEntries(Object.keys(y).map(k=>[k,k==='effort'?date:available])),type:a.type,types:a.types,minutes:s.minutes,minutesByType:a.minutesByType,x:f.raw,y,persistence,missing:f.missing,cohort:{rhr:cohort(c,'rhr'),hrv:cohort(c,'hrv')}});
 }
 return rows;
}
// Solve ridge normal equations with partial pivoting. Standardization and missing-value
// imputation are fitted only on the training prefix. The intercept is not penalized.
function solve(a,b){
 const m=a.map((r,i)=>[...r,b[i]]),n=b.length;
 for(let j=0;j<n;j++){
  let pivot=j;for(let i=j+1;i<n;i++)if(Math.abs(m[i][j])>Math.abs(m[pivot][j]))pivot=i;
  [m[j],m[pivot]]=[m[pivot],m[j]];if(Math.abs(m[j][j])<1e-10)throw Error('Singular ridge system');
  const div=m[j][j];for(let k=j;k<=n;k++)m[j][k]/=div;
  for(let i=0;i<n;i++)if(i!==j){const factor=m[i][j];for(let k=j;k<=n;k++)m[i][k]-=factor*m[j][k];}
 }
 return m.map(r=>r[n]);
}
const missingIndices=[5,6,7,8,9,10];
function encoded(x,means,scales){return [1,...x.map((v,j)=>finite(v)?(v-means[j])/scales[j]:0),...missingIndices.filter(j=>j<x.length).map(j=>finite(x[j])?0:1)];}
export function fitRidge(xs,ys,alpha=8){
 if(!xs.length||xs.length!==ys.length)throw Error('Invalid ridge data');
 const means=xs[0].map((_,j)=>{const v=xs.map(x=>x[j]).filter(finite);return v.length?mean(v):0;});
 const scales=means.map((m,j)=>{const v=xs.map(x=>x[j]).filter(finite);return v.length?Math.sqrt(mean(v.map(x=>(x-m)**2)))||1:1;});
 const matrix=xs.map(x=>encoded(x,means,scales)),n=matrix[0].length,a=Array.from({length:n},()=>Array(n).fill(0)),b=Array(n).fill(0);
 for(let k=0;k<matrix.length;k++)for(let i=0;i<n;i++){b[i]+=matrix[k][i]*ys[k];for(let j=0;j<n;j++)a[i][j]+=matrix[k][i]*matrix[k][j];}
 for(let j=1;j<n;j++)a[j][j]+=alpha;
 return {means,scales,coefficients:solve(a,b),alpha,rows:xs.length};
}
export function predictRidge(fit,x){return encoded(x,fit.means,fit.scales).reduce((s,v,i)=>s+v*fit.coefficients[i],0);}
function predictTarget(fit,x,key){const t=TARGETS[key];return clip(predictRidge(fit,x),t.min,t.max);}
const cache=new WeakMap();
export function clearResponseCache(state){cache.delete(state);}
function fingerprint(state,asOf){
 return JSON.stringify([asOf,Object.entries(state.checkins).map(([d,c])=>[d,c.origin,c.fatigue,c.soreness,c.sleep,c.rhr,c.rhrSource,c.hrv,c.metric,c.device,c.previousActivity,c.ill,c.redFlag]),
  activityEntries(state).map(({id,date,log:l})=>[id,date,l.origin,l.type,l.minutes,l.rpe,l.assessment,l.session?.targetRpe,l.session?.dose?.rpe,l.session?.runKind]),Object.entries(state.restDays||{})]);
}
export function trainResponseModel(state,asOf){
 const signature=fingerprint(state,asOf),saved=cache.get(state);if(saved?.signature===signature)return saved.report;
 const rows=responseRows(state,asOf),models={},counts={days:rows.length,rhr:rows.filter(r=>finite(r.x[8])).length,hrv:rows.filter(r=>finite(r.x[9])).length};
 for(const [key,spec] of Object.entries(TARGETS)){
  // Biometric targets are fitted only within the currently selected measurement cohort.
  const current=state.checkins[asOf];
  const selectedCohorts={rhr:current&&finite(current.rhr)?cohort(current,'rhr'):rows.filter(r=>finite(r.y.rhr)).at(-1)?.cohort.rhr,
   hrv:current&&source(current.device)?cohort(current,'hrv'):rows.filter(r=>finite(r.y.hrv)).at(-1)?.cohort.hrv};
  const eligible=rows.filter(r=>finite(r.y[key])&&(!['rhr','hrv'].includes(key)||r.cohort[key]===selectedCohorts[key])).map(r=>{
   const x=[...r.x];if(r.cohort.rhr!==selectedCohorts.rhr)x[8]=null;if(r.cohort.hrv!==selectedCohorts.hrv)x[9]=null;return {...r,x};
  });
  const validation=[], withoutHrv=x=>x.map((value,index)=>index===9?null:value);
  if(eligible.length>=MIN_RESPONSE_ROWS)for(const test of eligible.slice(-VALIDATION_ROWS)){
   const train=eligible.filter(r=>r.availability[key]<=test.date&&r.date<test.date);if(train.length<MIN_RESPONSE_ROWS-VALIDATION_ROWS)continue;
   const fit=fitRidge(train.map(r=>r.x),train.map(r=>r.y[key]));
   const baselineMean=mean(train.map(r=>r.y[key]));
   const predictedWithoutHrv=finite(test.x[9])?predictTarget(fitRidge(train.map(r=>withoutHrv(r.x)),train.map(r=>r.y[key])),withoutHrv(test.x),key):null;
   validation.push({predictedWithoutHrv,date:test.date,outcomeDate:test.availability[key],trainedThrough:train.at(-1).availability[key],predicted:predictTarget(fit,test.x,key),actual:test.y[key],baselineMean,baselinePersistence:finite(test.persistence[key])?test.persistence[key]:baselineMean});
  }
  const mae=validation.length?mean(validation.map(v=>Math.abs(v.predicted-v.actual))):null;
  const baselineMAE=validation.length?Math.min(mean(validation.map(v=>Math.abs(v.baselineMean-v.actual))),mean(validation.map(v=>Math.abs(v.baselinePersistence-v.actual)))):null;
  const pairedHrv=validation.filter(row=>finite(row.predictedWithoutHrv));
  const hrvEvaluation={
   eligibleDays:eligible.length, daysWithInput:eligible.filter(row=>finite(row.x[9])).length,
   validationDays:validation.length, pairedDays:pairedHrv.length,
   maeWithHrv:pairedHrv.length?mean(pairedHrv.map(row=>Math.abs(row.predicted-row.actual))):null,
   maeWithoutHrv:pairedHrv.length?mean(pairedHrv.map(row=>Math.abs(row.predictedWithoutHrv-row.actual))):null
  };
  const lastObserved=eligible.at(-1)?.availability[key]||null,fresh=lastObserved&&gap(lastObserved,asOf)<=28;
  const active=!!fresh&&validation.length===VALIDATION_ROWS&&mae<=spec.maxError&&mae<baselineMAE*.9;
  const fit=eligible.length>=4?fitRidge(eligible.map(r=>r.x),eligible.map(r=>r.y[key])):null;
  models[key]={key,...spec,samples:eligible.length,active,fit,mae,baselineMAE,validation,hrvEvaluation,lastObserved,cohorts:selectedCohorts,status:eligible.length<MIN_RESPONSE_ROWS?'collecting':!fresh?'stale':active?'validated':'not-better',
   inputCounts:Object.fromEntries(['rhr','hrv'].map((f,i)=>[f,eligible.filter(r=>finite(r.x[8+i])).length])),
   weights:fit?FEATURES.map(([id,name],i)=>({id,name,coefficient:fit.coefficients[i+1]})).sort((a,b)=>Math.abs(b.coefficient)-Math.abs(a.coefficient)):[]};
 }
 const report={version:RESPONSE_VERSION,asOf,counts,models,activeTargets:Object.keys(models).filter(k=>models[k].active),lastObserved:rows.at(-1)?.available||null};
 cache.set(state,{signature,report});return report;
}
export function predictResponse(report,features){
 const values={};for(const [key,m] of Object.entries(report.models))if(m.fit&&m.active)values[key]={value:predictTarget(m.fit,features.raw,key),mae:m.mae,samples:m.samples};return values;
}
function riskOf(values,s,c,margin=0){
 const ceilings={effort:Math.min(8.5,(s.targetRpe||targetEffort(s))+.75),fatigue:Math.min(3.5,c.fatigue+1),soreness:Math.max(3,Math.min(5.5,c.soreness+1.5)),rhr:5,hrv:Math.log(.85)};
 const scales={effort:1,fatigue:1,soreness:2,rhr:5,hrv:.2};let score=0;
 for(const [key,p] of Object.entries(values))score+=Math.max(0,TARGETS[key].sign*(p.value-ceilings[key])+p.mae*margin)/scales[key];
 return score;
}
export function personalDecision(state,date,s,candidates,options={}){
 const initial={version:RESPONSE_VERSION,status:'collecting',selectedKey:'base',factor:1,reason:'Matching training history with actual responses; the baseline plan is retained.',predictions:{},comparisons:[]};
 if(state.learning?.enabled===false)return {...initial,status:'disabled',reason:'Automatic adjustment with the personal model is disabled.'};
 if(options.forecast)return {...initial,status:'forecast',reason:'Future days retain the baseline plan; the model updates them when that day’s morning check-in is available.'};
 if(!['run','strength'].includes(s.type))return {...initial,status:'protected',reason:'Rest and protection rules take priority.'};
 const c=state.checkins[date];
 if(!morning(c)||!finite(c.pain))return {...initial,status:'waiting-checkin',reason:'Today’s fatigue, soreness and joint/tendon pain check-in is required before the model can select a dose.'};
 if(c.pain>0||c.ill||c.redFlag||s.knee||state.profile.upperHold||state.profile.allHold)return {...initial,status:'protected',reason:'Pain or illness protection is active; the model cannot clear protection or increase load.'};
 const report=trainResponseModel(state,date),active=report.activeTargets;
 const metadata=Object.fromEntries(Object.entries(report.models).map(([k,m])=>[k,{samples:m.samples,active:m.active,mae:m.mae,baselineMAE:m.baselineMAE}]));
 if(!active.length)return {...initial,status:Object.values(report.models).some(m=>m.samples>=MIN_RESPONSE_ROWS)?'unvalidated':'collecting',models:metadata,reason:'No outcome has passed chronological prediction checks. Continue the baseline plan and collect data; unreliable predictions do not change load.'};
 if(!report.lastObserved||gap(report.lastObserved,date)>28)return {...initial,status:'stale',models:metadata,reason:'The latest observed post-training response is over 28 days old. Keep the baseline plan and record new data before using the model to adjust load again.'};
 const history=responseRows(state,date).filter(r=>r.types?.includes(s.type)),same=activityEntries(state).filter(x=>x.date<date&&manual(x.log)&&x.log.type===s.type).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
 if(history.length<8)return {...initial,status:'out-of-range',models:metadata,reason:'Eight sessions of this type with paired morning and workout data are required to compare doses.'};
 const baseFeatures=responseFeatures(state,date,{...s,targetRpe:targetEffort(s)}),baseMinutes=baseFeatures.minutesByType[s.type]||s.minutes;
 const maxMinutes=Math.max(...history.map(r=>r.minutesByType?.[s.type]||r.minutes)),minMinutes=Math.min(...history.map(r=>r.minutesByType?.[s.type]||r.minutes));
 if(baseMinutes>maxMinutes*1.15||baseMinutes<minMinutes*.6)return {...initial,status:'out-of-range',models:metadata,reason:'This session is outside the observed duration range. Keep the baseline plan rather than extrapolating capacity.'};
 const usedBiometrics=['rhr','hrv'].filter(k=>report.counts[k]>=7||active.some(t=>report.models[t].inputCounts[k]>=7));
 const canIncrease=report.models.effort.active&&active.some(k=>k!=='effort')&&!s.deload&&!s.reduced&&!s.shortened&&!s.returnBridge&&s.strengthVariant!=='C'&&c.fatigue<=2&&c.soreness<=3&&(c.sleep==null||c.sleep>=6)&&baseFeatures.knownDays>=4&&
  same.slice(0,3).length===3&&same.slice(0,3).every(({log:l})=>l.pain===0&&l.rpe<9&&l.rpe<=(l.session?.targetRpe||targetEffort(l.session||l))+1&&l.assessment!=='hard')&&usedBiometrics.every(k=>!baseFeatures.missing.includes(k));
 const tested=candidates.filter(x=>x.key==='base'||x.minutes<=s.minutes||canIncrease&&baseMinutes-s.minutes+x.minutes<=maxMinutes*1.1&&x.minutes<=s.minutes*(s.week<4?1.05:1.1)).map(candidate=>{
  const features=responseFeatures(state,date,{...s,...candidate,targetRpe:candidate.targetRpe||targetEffort({...s,...candidate})}),predictions=predictResponse(report,features);
  return {...candidate,predictions,risk:riskOf(predictions,{...s,targetRpe:baseFeatures.dayTargetEffort},c),cautiousRisk:riskOf(predictions,{...s,targetRpe:baseFeatures.dayTargetEffort},c,1)};
 });
 const base=tested.find(x=>x.key==='base');if(!base)return initial;
 // Require an observed, physiologically plausible dose association before changing dose.
 // Negative/confounded load slopes never justify "more exercise improves recovery".
 const index=s.type==='run'?0:1;
 const doseSupported=active.some(k=>report.models[k].fit.coefficients[index+1]*TARGETS[k].sign>.025);
 let chosen=base;
 if(doseSupported&&base.risk>.05){
  const smaller=tested.filter(x=>x.minutes<s.minutes||x.runKind==='easy'&&x.runKind!==s.runKind).sort((a,b)=>b.minutes-a.minutes);
  chosen=smaller.find(x=>x.risk===0)||smaller.sort((a,b)=>a.risk-b.risk)[0]||base;
  if(chosen.risk>=base.risk-.05)chosen=base;
 }else if(doseSupported&&active.every(k=>report.models[k].fit.coefficients[index+1]*TARGETS[k].sign>=-.025)&&base.cautiousRisk===0&&canIncrease){
  chosen=tested.filter(x=>x.minutes>s.minutes&&x.cautiousRisk===0).sort((a,b)=>b.minutes-a.minutes)[0]||base;
 }
 const factor=chosen.minutes/s.minutes,status='active',changed=chosen.key!=='base';
 const reason=changed?`The model learned from your history and selected ${chosen.label}: ${s.minutes} → ${chosen.minutes} minutes. Validated outcomes: ${active.map(k=>TARGETS[k].name).join(', ')}.`:
  doseSupported?'The model compared doses and retained the current session; there is no evidence requiring a load change.':'Some outcomes are predictable, but the dose–response relationship is not clear enough for automatic load changes.';
 return {...initial,status,selectedKey:chosen.key,factor,reason,models:metadata,activeTargets:active,predictions:chosen.predictions,basePredictions:base.predictions,
  comparisons:tested.map(x=>({key:x.key,label:x.label,minutes:x.minutes,runKind:x.runKind,predictions:x.predictions,selected:x.key===chosen.key})),missing:baseFeatures.missing,knownDays:baseFeatures.knownDays};
}
export function compactDecision(d){
 if(!d)return null;return {version:d.version,status:d.status,selectedKey:d.selectedKey,factor:d.factor,reason:d.reason,activeTargets:d.activeTargets||[],predictions:d.predictions||{},basePredictions:d.basePredictions||{}};
}
