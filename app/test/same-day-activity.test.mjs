import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileActivity} from '../dist/activity-role.mjs';
import {initialState,ensureProgram,sessionFor,addDays} from '../dist/engine.mjs';
const date='2026-11-26';
function fixture(){
 const state=initialState(date);state.onboarded=true;
 Object.assign(state.profile,{height:170,weight:65,pace:6,weeklyKm:25,weeklyRuns:3,experience:'regular',schedule:{availableDays:[0,1,2,3,4,5,6],longDay:6,strengthSessions:2},plan:{goal:'10k',weeks:12,strengthMode:'full'}});ensureProgram(state);
 state.logs[date]={date,origin:'user_file',type:'run',sport:'trail',minutes:100,rpe:8,pain:0,distance:12,elevationGain:700,actualChange:true,session:{type:'run',runKind:'easy',minutes:100,time:'07:00',title:'Morning trail',sessionKey:'extra-trail',targetRpe:4}};
 return state;
}
const planned=(type='run',more={})=>({date,type,sessionKey:'evening',time:'18:00',runKind:type==='run'?'tempo':null,minutes:60,title:type==='run'?'Tempo':'Strength',...more});

test('a completed morning trail eases later running, strength and cross training on the same date',()=>{
 for(const type of ['run','strength','cross']){
  const state=fixture(),before=planned(type),after=reconcileActivity(state,date,before);
  assert.equal(after.activityAdjusted,true);assert.equal(after.activitySource,date);assert.equal(after.minutes,42);assert.match(after.activityReason,/07:00 \(earlier today\)/);
  if(type==='run')assert.equal(after.runKind,'easy');
  assert.equal(before.minutes,60,'original planned object is not mutated');
 }
});
test('later, same-time, future-date and unknown-time records never change an earlier session',()=>{
 for(const time of ['19:00','18:00',undefined,'7:00','25:00']){
  const state=fixture();state.logs[date].session.time=time;const before=planned();assert.deepEqual(reconcileActivity(state,date,before),before);
 }
 const state=fixture(),before=planned();state.logs[addDays(date,1)]={...state.logs[date],date:addDays(date,1)};delete state.logs[date];assert.deepEqual(reconcileActivity(state,date,before),before);
 const unknownTarget=fixture(),withoutTime=planned('run',{time:undefined});assert.deepEqual(reconcileActivity(unknownTarget,date,withoutTime),withoutTime);
});
test('the current activity and already completed sessions are not reduced by their own saved record',()=>{
 const state=fixture(),sameKey=planned('run',{sessionKey:'extra-trail'});assert.deepEqual(reconcileActivity(state,date,sameKey),sameKey);
 const done=planned('run',{done:true});assert.deepEqual(reconcileActivity(state,date,done),done);
 state.dayEdits={[date]:{sessions:[{key:'run',type:'run',runKind:'easy',minutes:40,time:'07:00'}]}};
 state.logs[date].session.sessionKey='run';const matched=sessionFor(state,date,{sessionId:'run',today:date});assert.equal(matched.done,true);assert.equal(matched.minutes,100);assert.equal(matched.log.session.minutes,100);assert.notEqual(matched.activityAdjusted,true);
});
test('unknown ordering on the same day is ignored but prior-day recovery behavior is retained',()=>{
 const state=fixture(),before=planned();delete state.logs[date].session.time;assert.deepEqual(reconcileActivity(state,date,before),before);
 const next=reconcileActivity(state,addDays(date,1),{...before,date:addDays(date,1)});assert.equal(next.activityAdjusted,true);assert.equal(next.minutes,42);
 const second=reconcileActivity(state,addDays(date,2),{...before,date:addDays(date,2)});assert.equal(second.minutes,51);
});
test('same-day Strava API data remains excluded and a gentle completed long avoids another long later that day',()=>{
 const state=fixture(),before=planned();state.logs[date].origin='strava';assert.deepEqual(reconcileActivity(state,date,before),before);
 Object.assign(state.logs[date],{origin:'user_file',sport:'run',minutes:45,rpe:3,elevationGain:0,actualChange:false,actualRole:'long'});Object.assign(state.logs[date].session,{minutes:45,targetRpe:4,runKind:'long'});
 const after=reconcileActivity(state,date,planned('run',{runKind:'long',title:'Long'}));assert.equal(after.activityAdjusted,true);assert.equal(after.runKind,'easy');assert.equal(after.minutes,42);assert.match(after.reason,/long session/);
});
