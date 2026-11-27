import test from 'node:test';
import assert from 'node:assert/strict';
import {activityEntries,activitiesOn,activityForSession} from '../dist/records.mjs';
import {activityDose,aggregateDayActivity,responseFeatures,responseRows,trainResponseModel} from '../dist/response-model.mjs';
import {progressionFor} from '../dist/progression.mjs';
import {trainLocalModel,rebuildAnalyses} from '../dist/review-model.mjs';
import {trainingHistory} from './response-fixture.mjs';

function additional(state,date,id,overrides={}){
 const log={date,origin:'manual',type:'strength',minutes:30,rpe:6,pain:0,assessment:'auto',note:'',session:{type:'strength',title:'Strength B',minutes:30,time:'17:00',targetRpe:6,dose:{rpe:6},sessionKey:'strength-B'},exercises:[],...overrides};
 state.extraLogs||={};state.extraLogs[id]=log;return log;
}
function evidence(level=0){return {id:'wall-push',level,sets:[12,12,12],rpe:7,pain:0,goodForm:true};}

test('records retain both stable IDs and session associations on one date',()=>{
 const {state,start}=trainingHistory(.5);state.logs[start].session.sessionKey='run';additional(state,start,'activity-1');
 assert.equal(activitiesOn(state,start).length,2);assert.equal(activityEntries(state).length,91);assert.equal(activityForSession(state,start,'run').id,start);assert.equal(activityForSession(state,start,'strength-B').id,'activity-1');
});
test('daily aggregation sums real loads by modality and computes minute-weighted RPE once',()=>{
 const {state,start}=trainingHistory(.5);state.logs[start]={origin:'manual',type:'run',minutes:60,rpe:4,pain:0,session:{type:'run',runKind:'easy',targetRpe:4}};additional(state,start,'activity-1');
 const a=aggregateDayActivity(state,start);assert.equal(a.type,'mixed');assert.deepEqual(a.types,['run','strength']);assert.equal(a.minutes,90);assert.equal(a.load,420);assert.equal(a.runLoad,240);assert.equal(a.strengthLoad,180);assert.equal(a.log.rpe,420/90);assert.equal(a.dayDose.runDose,240);assert.equal(a.dayDose.strengthDose,180);assert.equal(a.dayDose.targetSum,420);assert.deepEqual(a.minutesByType,{run:60,strength:30,cross:0,recovery:0});
});
test('multiple activities produce one observed day and one copy of next-morning outcomes',()=>{
 const {state,today,start}=trainingHistory(.5),before=responseRows(state,today);additional(state,start,'activity-1');additional(state,start,'activity-2',{type:'cross',minutes:20,rpe:5,session:{type:'cross',targetRpe:4}});
 const after=responseRows(state,today);assert.equal(after.length,before.length);const day=after.find(x=>x.date===start);assert.equal(day.type,'mixed');assert.equal(day.minutesByType.cross,20);assert.equal(day.y.fatigue,before.find(x=>x.date===start).y.fatigue);assert.equal(after.filter(x=>x.date===start).length,1);assert.ok(day.y.effort>0);
});
test('features include both same-day planned modalities and update only the changed candidate',()=>{
 const {state,today}=trainingHistory(.5);const other=activityDose({type:'strength',minutes:30,dose:{rpe:6}}),s={type:'run',minutes:40,runKind:'easy',dayContext:other};
 const a=responseFeatures(state,today,s),b=responseFeatures(state,today,{...s,minutes:30});assert.equal(a.raw[0],160/300);assert.equal(a.raw[1],180/300);assert.equal(a.raw[12],1);assert.equal(a.raw[13],1);assert.equal(a.dayTargetEffort,340/70);assert.equal(a.minutesByType.run,40);assert.equal(a.minutesByType.strength,30);assert.equal(b.raw[0],120/300);assert.equal(b.raw[1],a.raw[1]);
});
test('historical full-day doses are not added twice',()=>{
 const {state,today}=trainingHistory(.5),dayDose={runDose:200,strengthDose:180,crossDose:40,minutes:90,targetSum:420,minutesByType:{run:50,strength:30,cross:10,recovery:0}};
 const f=responseFeatures(state,today,{type:'mixed',minutes:90,dayDose,dayContext:{runDose:9999,minutes:9999,targetSum:9999}});assert.equal(f.raw[0],200/300);assert.equal(f.raw[1],180/300);assert.equal(f.raw[14],40/300);assert.equal(f.dayTargetEffort,420/90);
});
test('past run and strength load include extras without counting a day twice',()=>{
 const {state,start,add}=trainingHistory(.5);additional(state,start,'activity-1');const f=responseFeatures(state,add(start,1),{type:'run',minutes:30,runKind:'easy'});
 assert.equal(f.knownDays,1);assert.equal(f.raw[2],state.logs[start].minutes*state.logs[start].rpe/1000);assert.equal(f.raw[3],.18);assert.equal(f.raw[4],(state.logs[start].minutes*state.logs[start].rpe+180)/2000);
});
test('an explicit rest date is valid evidence, but absence alone stays unknown',()=>{
 const {state,start,add}=trainingHistory(.5),date=add(start,20);delete state.logs[date];state.checkins[add(date,1)].previousActivity='unknown';assert.equal(aggregateDayActivity(state,date).known,false);state.restDays={[date]:true};const a=aggregateDayActivity(state,date);assert.equal(a.known,true);assert.equal(a.type,'rest');assert.equal(a.load,0);additional(state,date,'activity-1');assert.notEqual(aggregateDayActivity(state,date).type,'rest');
});
test('any provider-derived record prevents a partial manual day from being treated as complete',()=>{
 const {state,start,today,add}=trainingHistory(.5);additional(state,start,'provider',{origin:'strava'});assert.equal(aggregateDayActivity(state,start).known,false);assert.equal(responseRows(state,today).some(x=>x.date===start),false);assert.equal(responseFeatures(state,add(start,1),{type:'run',minutes:30}).knownDays,0);
});
test('editing extra record content invalidates numerical model caches without adding samples',()=>{
 const {state,today,start,add}=trainingHistory(.5),date=add(start,30);const extra=additional(state,date,'activity-1');const a=trainResponseModel(state,today);extra.rpe=9;extra.minutes=70;const b=trainResponseModel(state,today);assert.equal(a.counts.days,b.counts.days);assert.notDeepEqual(a.models.effort.fit.coefficients,b.models.effort.fit.coefficients);assert.notDeepEqual(a.models.rhr.fit.coefficients,b.models.rhr.fit.coefficients);
});
test('future extras never enter earlier training, outcomes, baselines or validation',()=>{
 const {state,today,add}=trainingHistory(.5),a=trainResponseModel(state,today);additional(state,add(today,7),'future',{rpe:10,minutes:200});assert.deepEqual(trainResponseModel(state,today),a);
});
test('two successful sessions on one date cannot qualify as two progression days',()=>{
 const {state,start,add}=trainingHistory(.5);state.profile={pushupVariant:'wall'};state.start=start;state.logs[start]={origin:'manual',type:'strength',pain:0,session:{dose:{reps:6},deload:false},exercises:[evidence()]};additional(state,start,'activity-1',{exercises:[evidence()]});let track=progressionFor(state,add(start,1))['wall-push'];assert.equal(track.level,0);assert.equal(track.qualified,1);additional(state,add(start,2),'activity-2',{exercises:[evidence()]});track=progressionFor(state,add(start,3))['wall-push'];assert.equal(track.level,1);assert.equal(track.observations,2);
});
test('pain logged later for the same exercise prevents that date from qualifying',()=>{
 const {state,start,add}=trainingHistory(.5);state.profile={pushupVariant:'wall'};state.start=start;state.logs[start]={origin:'manual',type:'strength',pain:0,session:{dose:{reps:6}},exercises:[evidence()]};additional(state,start,'activity-1',{pain:2,exercises:[{...evidence(),pain:2}]});const track=progressionFor(state,add(start,1))['wall-push'];assert.equal(track.qualified,0);assert.equal(track.level,0);
});
test('split same-day exercise data does not invent a complete 3-set session',()=>{
 const {state,start,add}=trainingHistory(.5);state.profile={pushupVariant:'wall'};state.start=start;state.logs[start]={origin:'manual',type:'strength',pain:0,session:{dose:{reps:6}},exercises:[{...evidence(),sets:[12,12]}]};additional(state,start,'activity-1',{exercises:[{...evidence(),sets:[12]}]});assert.equal(progressionFor(state,add(start,1))['wall-push'].qualified,0);
});
test('text feedback and rebuilt analyses include added activities without duplication',()=>{
 const {state,start}=trainingHistory(.5);const extra=additional(state,start,'activity-1',{assessment:'easy',note:'quá nhẹ nên thêm hiệp'});assert.equal(trainLocalModel(state).samples,1);rebuildAnalyses(state);assert.equal(extra.analysis.label,'easy');rebuildAnalyses(state);assert.equal(trainLocalModel(state).samples,1);assert.equal(extra.analysis.label,'easy');
});
