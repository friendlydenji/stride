import test from 'node:test';
import assert from 'node:assert/strict';
import {trainingHistory} from './response-fixture.mjs';
import {fitRidge,predictRidge,responseRows,responseFeatures,trainResponseModel,predictResponse,personalDecision,personalBaseline,MIN_RESPONSE_ROWS,targetEffort} from '../dist/response-model.mjs';
import {initialState,ensureProgram,baseSession,sessionFor,exercisesFor,validateCheckin,validateBackup} from '../dist/engine.mjs';
import {strengthMinutes} from '../dist/program.mjs';
const candidates=[{key:'base',label:'45 phút',minutes:45},{key:'short',label:'32 phút',minutes:32},{key:'shorter',label:'28 phút',minutes:28},{key:'plus',label:'49 phút',minutes:49}];
const planned={type:'run',minutes:45,runKind:'easy',week:8};
test('ridge solution matches closed-form standardized one-feature regression',()=>{
 const fit=fitRidge([[-1],[0],[1]],[1,3,5],2);assert.ok(Math.abs(predictRidge(fit,[1])-4.2)<1e-9);assert.ok(Math.abs(predictRidge(fit,[0])-3)<1e-9);
});
test('missing inputs and constant columns remain finite, without imputing observed zero',()=>{
 const fit=fitRidge([[1,null],[1,4],[1,null],[1,6]],[2,3,2,4]);assert.ok(Number.isFinite(predictRidge(fit,[1,null])));assert.equal(fit.means[1],5);
});
test('rows pair actual training with the following morning and explicit availability dates',()=>{
 const {state,today,add,start}=trainingHistory(.5),rows=responseRows(state,today),first=rows[0];assert.equal(first.date,start);assert.equal(first.available,add(start,1));assert.equal(first.y.effort,state.logs[start].rpe);assert.equal(first.y.fatigue,state.checkins[add(start,1)].fatigue);assert.equal(rows.length,90);
});
test('missing logs do not turn into zero-load rest; confirmed rest does',()=>{
 const {state,today,add,start}=trainingHistory(.5),date=add(start,30),next=add(date,1);delete state.logs[date];
 assert.equal(responseRows(state,today).some(r=>r.date===date),false);state.checkins[next].previousActivity='rest';const row=responseRows(state,today).find(r=>r.date===date);assert.equal(row.type,'rest');assert.equal(row.x[0],0);assert.equal(row.x[1],0);assert.equal(row.y.effort,undefined);
});
test('HRV and RHR baselines separate metric, device and source',()=>{
 const {state,today}=trainingHistory(.5);const c=state.checkins[today];assert.ok(personalBaseline(state,today,'hrv'));c.metric='SDNN';assert.equal(personalBaseline(state,today,'hrv'),null);c.metric='RMSSD';c.device='watch-b';assert.equal(personalBaseline(state,today,'hrv'),null);c.rhrSource='watch-b';assert.equal(personalBaseline(state,today,'rhr'),null);
});
test('biometric targets fit one measurement cohort and mask other devices in training inputs',()=>{
 const {state,today,add,start}=trainingHistory(.5);for(let i=50;i<=90;i++){const c=state.checkins[add(start,i)];c.device='watch-b';c.rhrSource='watch-b';}
 const m=trainResponseModel(state,today);assert.ok(m.models.hrv.samples>24&&m.models.hrv.samples<45);assert.equal(m.models.hrv.cohorts.hrv,'RMSSD|watch-b');assert.ok(m.models.effort.inputCounts.hrv<45);assert.ok(m.models.effort.samples>80);
});
test('Strava-origin logs and check-ins never enter numeric training or workload features',()=>{
 const {state,today,start,add}=trainingHistory(.5);state.logs[start].origin='strava';state.checkins[add(start,1)].origin='strava';const rows=responseRows(state,today);assert.ok(rows.every(r=>r.date!==start&&r.date!==add(start,1)));const before=responseFeatures(state,add(start,1),planned);assert.equal(before.knownDays,0);
});
test('future observations cannot change an earlier fit or its validation',()=>{
 const {state,today,add}=trainingHistory(.5),before=trainResponseModel(state,today);state.logs[add(today,5)]={...state.logs[Object.keys(state.logs)[0]],minutes:200,rpe:10};state.checkins[add(today,5)]={...state.checkins[today],hrv:300,rhr:100};assert.deepEqual(trainResponseModel(state,today),before);
});
test('walk-forward validation learns only outcomes available before each prediction',()=>{
 const {state,today}=trainingHistory(.5),m=trainResponseModel(state,today);assert.ok(m.activeTargets.includes('effort'));for(const out of Object.values(m.models))for(const v of out.validation){assert.ok(out.key==='effort'?v.trainedThrough<v.date:v.trainedThrough<=v.date);assert.ok(out.key==='effort'?v.date===v.outcomeDate:v.date<v.outcomeDate);assert.ok(v.outcomeDate<=today);}assert.equal(m.models.effort.validation.length,8);assert.ok(m.models.effort.mae<m.models.effort.baselineMAE*.9);
});
test('short history trains initial parameters but cannot activate automatic changes',()=>{
 const {state,today}=trainingHistory(.5,MIN_RESPONSE_ROWS-1),m=trainResponseModel(state,today);assert.ok(m.models.effort.fit);assert.equal(m.activeTargets.length,0);assert.equal(personalDecision(state,today,planned,candidates).selectedKey,'base');
});
test('constant outcomes cannot pass the stronger simple baseline just by fitting training data',()=>{
 const {state,today}=trainingHistory(.5);for(const l of Object.values(state.logs))l.rpe=4;const m=trainResponseModel(state,today);assert.equal(m.models.effort.active,false);assert.equal(m.models.effort.baselineMAE,0);
});
test('numeric learning needs no note labels or free text',()=>{
 const {state,today}=trainingHistory(.5);for(const l of Object.values(state.logs)){l.assessment='auto';l.note='';}const m=trainResponseModel(state,today);assert.ok(m.models.effort.active);assert.ok(m.models.rhr.fit);assert.ok(m.models.hrv.fit);
});
test('different learned load responses change the actual dose for the same current input',()=>{
 const a=trainingHistory(.5),b=trainingHistory(2.4),easy=personalDecision(a.state,a.today,planned,candidates),sensitive=personalDecision(b.state,b.today,planned,candidates);assert.equal(easy.selectedKey,'plus');assert.equal(sensitive.selectedKey,'shorter');assert.ok(sensitive.basePredictions.effort.value>easy.basePredictions.effort.value+1);
});
test('today HRV and RHR each change predictions through learned coefficients',()=>{
 const {state,today}=trainingHistory(.5),m=trainResponseModel(state,today),predict=()=>predictResponse(m,responseFeatures(state,today,planned)).effort.value,base=predict();state.checkins[today].hrv=45;const hrv=predict();assert.ok(Math.abs(hrv-base)>.01);state.checkins[today].hrv=55;state.checkins[today].rhr=66;assert.ok(Math.abs(predict()-base)>.01);
});
test('editing numeric history retrains cached parameters and never duplicates samples',()=>{
 const {state,today,start,add}=trainingHistory(.5),before=trainResponseModel(state,today);const date=add(start,60);state.logs[date].rpe=9.9;state.checkins[add(date,1)].fatigue=4.8;const after=trainResponseModel(state,today);assert.equal(after.models.effort.samples,before.models.effort.samples);assert.notDeepEqual(after.models.effort.fit.coefficients,before.models.effort.fit.coefficients);assert.notDeepEqual(after.models.fatigue.fit.coefficients,before.models.fatigue.fit.coefficients);
});
test('historical biometric observations can train without invented fatigue or soreness',()=>{
 const {state,today}=trainingHistory(.5);for(const c of Object.values(state.checkins)){c.partial=true;c.fatigue=null;c.soreness=null;}
 const m=trainResponseModel(state,today);assert.ok(m.models.hrv.samples>24);assert.ok(m.models.rhr.samples>24);assert.equal(m.models.fatigue.samples,0);assert.equal(m.models.soreness.samples,0);assert.equal(personalDecision(state,today,planned,candidates).status,'waiting-checkin');
});
test('illness, protection, disabled controls and future dates never receive model increases',()=>{
 const {state,today}=trainingHistory(.5);assert.equal(personalDecision(state,today,planned,candidates,{forecast:true}).status,'forecast');state.learning={enabled:false};assert.equal(personalDecision(state,today,planned,candidates).status,'disabled');delete state.learning;state.checkins[today].pain=1;assert.equal(personalDecision(state,today,planned,candidates).status,'protected');state.checkins[today].pain=0;state.checkins[today].ill=true;assert.equal(personalDecision(state,today,planned,candidates).status,'protected');
});
test('deload and missing previously-used biometrics block increases',()=>{
 const {state,today}=trainingHistory(.5);assert.equal(personalDecision(state,today,{...planned,deload:true},candidates).selectedKey,'base');state.checkins[today].hrv=null;assert.notEqual(personalDecision(state,today,planned,candidates).selectedKey,'plus');
});
function engineFixture(sensitivity,slot=1){const f=trainingHistory(sensitivity),s=initialState(f.add(f.today,-56-slot));Object.assign(s.profile,{height:170,weight:70,pace:8,weeklyKm:14,experience:'regular'});s.onboarded=true;s.logs=f.state.logs;s.checkins=f.state.checkins;ensureProgram(s);return {...f,state:s};}
test('engine applies learned running duration and preserves the immutable 16-week baseline',()=>{
 const {state,today}=engineFixture(2.4),baseline=JSON.stringify(state.program),before=baseSession(state,today),after=sessionFor(state,today,{today});assert.equal(before.type,'run');assert.equal(before.minutes,45);assert.equal(after.personal.status,'active');assert.equal(after.personalAdjusted,true);assert.ok(after.minutes<before.minutes);assert.equal(JSON.stringify(state.program),baseline);
});
test('learned strength prescription changes actual sets/reps and reconciles estimated minutes',()=>{
 const {state,today}=engineFixture(2.4,0),s=sessionFor(state,today,{today});assert.equal(s.type,'strength');assert.equal(s.personal.status,'active');assert.equal(s.personalAdjusted,true);const items=exercisesFor(state,s);assert.equal(s.minutes,strengthMinutes(items,s.strengthVariant));assert.ok(['lessSets','fewerReps','extraSet'].includes(s.learnedDose));assert.equal(exercisesFor(state,{...s,learnedDose:null})[0].level,items[0].level);
});
test('partial historical check-ins round-trip without inventing missing values',()=>{
 const s=initialState('2026-11-25');ensureProgram(s);const c={partial:true,origin:'manual',pain:null,fatigue:null,soreness:null,available:null,rhr:60,rhrSource:'watch',hrv:50,metric:'RMSSD',device:'watch',previousActivity:'unknown'};assert.equal(validateCheckin(c),null);s.checkins['2026-11-01']=c;assert.equal(validateBackup(s),null);assert.match(validateCheckin({...c,partial:false}),/fatigue/);
});
test('newly completed workout updates RPE learning immediately without inventing tomorrow outcomes',()=>{
 const {state,today}=trainingHistory(.5),before=trainResponseModel(state,today);state.logs[today]={...Object.values(state.logs)[0],minutes:40,rpe:4.5};
 const after=trainResponseModel(state,today);assert.equal(after.models.effort.samples,before.models.effort.samples+1);assert.equal(after.models.effort.lastObserved,today);assert.equal(after.models.fatigue.samples,before.models.fatigue.samples);assert.equal(after.models.hrv.samples,before.models.hrv.samples);assert.equal(after.models.effort.validation.at(-1).date,today);
});
test('stale outputs and unknown current pain cannot authorize additional training',()=>{
 const {state,today,add}=trainingHistory(.5),later=add(today,35);state.checkins[later]={...state.checkins[today]};const stale=trainResponseModel(state,later);assert.equal(stale.activeTargets.length,0);assert.equal(stale.models.effort.status,'stale');
 state.checkins[today].pain=null;assert.equal(personalDecision(state,today,planned,candidates).status,'waiting-checkin');
});
test('new device baselines cannot silently grant extra load by masking old biometrics',()=>{
 const {state,today}=trainingHistory(.5);state.checkins[today].device='new-watch';state.checkins[today].rhrSource='new-watch';assert.notEqual(personalDecision(state,today,planned,candidates).selectedKey,'plus');
});


test('marathon pace has a distinct intended effort below threshold',()=>{assert.equal(targetEffort({type:'run',runKind:'marathon'}),5);assert.equal(targetEffort({type:'run',runKind:'tempo'}),7);});
