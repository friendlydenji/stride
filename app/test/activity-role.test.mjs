import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyActivity,activityImpact,reconcileActivity,referenceLong} from '../dist/activity-role.mjs';
import {buildProgram} from '../dist/program.mjs';
const start='2026-01-01',add=(date,n)=>new Date(Date.parse(date+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
function state(){return {start,profile:{zone2HrMax:140},program:{weeks:Array.from({length:16},()=>({longMinutes:60}))},logs:{},extraLogs:{}};}
function log(overrides={}){return {origin:'manual',type:'run',sport:'run',actualRole:'auto',minutes:30,rpe:3,pain:0,distance:4,elevationGain:10,elevationLoss:10,averageHr:125,session:{type:'run',runKind:'easy',plannedType:'run',minutes:30,targetRpe:4},...overrides};}
function trained(swapped=false){const s=state();for(let i=0;i<12;i++)s.logs[add(start,i)]=log({actualRole:i<6?(swapped?'long':'easy'):(swapped?'easy':'long'),minutes:i<6?29+i%3:88+i%3,rpe:i<6?3:5,distance:i<6?4:11,elevationGain:i<6?10:180,averageHr:i<6?120:140});return s;}
const query=s=>({id:'query',date:add(start,31),log:log()});

test('activity classifier learns user-confirmed roles rather than only fixed duration rules',()=>{
 const normal=classifyActivity(trained(),query()),swapped=classifyActivity(trained(true),query());assert.match(normal.method,/Gaussian Naive Bayes/);assert.equal(normal.samples,12);assert.equal(normal.role,'easy');assert.equal(swapped.role,'long');
});
test('unconfirmed inferred roles never become self-training labels',()=>{
 const s=state();for(let i=0;i<20;i++)s.logs[add(start,i)]=log();const result=classifyActivity(s,query());assert.equal(result.samples,0);assert.equal(result.method,'Initial rules');
});
test('at least two past confirmed classes are required before switching to learned classification',()=>{
 const s=trained();for(const l of Object.values(s.logs))l.actualRole='easy';assert.equal(classifyActivity(s,query()).method,'Initial rules');
});
test('future role labels cannot change an earlier classification or its sample count',()=>{
 const s=trained(),before=classifyActivity(s,query());for(let i=0;i<20;i++)s.logs[add(start,40+i)]=log({actualRole:'quality',minutes:30,rpe:3});assert.deepEqual(classifyActivity(s,query()),before);
});
test('confirmed roles on the query date cannot supply training evidence for that same date',()=>{
 const s=trained();delete s.logs[add(start,11)];for(let i=0;i<8;i++)s.extraLogs['same-day-'+i]={date:add(start,31),...log({actualRole:i%2?'long':'easy'})};const result=classifyActivity(s,query());assert.equal(result.samples,11);assert.equal(result.method,'Initial rules');
});
test('Strava records are excluded from both training and current inference even with a role supplied',()=>{
 const s=trained();for(const l of Object.values(s.logs))l.origin='strava';const result=classifyActivity(s,query());assert.equal(result.samples,0);assert.equal(result.method,'Initial rules');const excluded=classifyActivity(s,{...query(),log:log({origin:'strava',actualRole:'long'})});assert.equal(excluded.role,null);assert.equal(excluded.method,'excluded');assert.equal(activityImpact(s,{...query(),log:log({origin:'strava'})}).heavy,false);
});
test('a short low-effort trail is neither automatically long nor heavy',()=>{
 const s=state(),entry={id:start,date:start,log:log({sport:'trail',minutes:15,rpe:3,elevationGain:30,elevationLoss:20})};assert.equal(classifyActivity(s,entry).role,'easy');assert.equal(activityImpact(s,entry).heavy,false);assert.equal(activityImpact(s,entry).days,0);
});
test('a gentle trail of appropriate duration may be long without being heavy',()=>{
 const s=state(),entry={id:start,date:start,log:log({sport:'trail',minutes:55,rpe:3,elevationGain:40,elevationLoss:40})};assert.equal(classifyActivity(s,entry).role,'long');assert.equal(activityImpact(s,entry).heavy,false);
});
test('vertical trail load and RPE may warrant a heavier recovery window without a fictional km conversion',()=>{
 const s=state(),entry={id:start,date:start,log:log({sport:'trail',minutes:50,rpe:5,elevationGain:500})},impact=activityImpact(s,entry);assert.equal(impact.heavy,true);assert.equal(impact.days,2);assert.equal(impact.load,250);assert.match(impact.reason,/elevation/);
});
test('manual easy role cannot hide the physiological load of a hard activity',()=>{
 const s=state(),entry={id:start,date:start,log:log({sport:'trail',minutes:90,rpe:8,actualRole:'easy'})};assert.equal(classifyActivity(s,entry).role,'easy');assert.equal(activityImpact(s,entry).heavy,true);
});
test('cross training is not automatically credited as a running long session',()=>{
 const s=state(),entry={id:start,date:start,log:log({type:'cross',sport:'ride',minutes:120,rpe:5})};assert.equal(classifyActivity(s,entry).role,'other');assert.equal(activityImpact(s,entry).heavy,true);
});
test('unexpected trail adapts future quality sessions for a bounded window and does not compound an existing reduction',()=>{
 const s=state();s.logs[start]=log({sport:'trail',minutes:90,rpe:7,actualChange:true});const planned={date:add(start,1),type:'run',runKind:'tempo',minutes:80,title:'Tempo',original:{minutes:100}};
 const next=reconcileActivity(s,add(start,1),planned);assert.equal(next.runKind,'easy');assert.equal(next.minutes,70);assert.equal(next.activityAdjusted,true);assert.equal(reconcileActivity(s,add(start,2),planned).minutes,80);assert.equal(reconcileActivity(s,add(start,3),planned).runKind,'tempo');
});
test('normal high-effort strength prescribed at that effort is not mistaken for an unexpected failure',()=>{
 const s=state();s.logs[start]=log({type:'strength',sport:'strength',minutes:40,rpe:8,session:{type:'strength',minutes:40,targetRpe:8}});const planned={type:'strength',minutes:50,title:'Calisthenics A'};assert.deepEqual(reconcileActivity(s,add(start,1),planned),planned);
});
test('a completed long session prevents a duplicate nearby long but not next week\'s scheduled long',()=>{
 const s=state();s.logs[start]=log({actualRole:'long',minutes:60,rpe:4,session:{type:'run',minutes:60,runKind:'long',targetRpe:4}});const planned={type:'run',minutes:60,runKind:'long',title:'Long'};assert.equal(reconcileActivity(s,add(start,4),planned).runKind,'easy');assert.deepEqual(reconcileActivity(s,add(start,6),planned),planned);assert.deepEqual(reconcileActivity(s,add(start,7),planned),planned);
});
test('all seven requested frequencies retain the same uncapped budget and chosen weekday across start days',()=>{
 for(let offset=0;offset<7;offset++)for(let count=1;count<=7;count++){
  const day=add('2026-11-23',offset),p=buildProgram({pace:8,weeklyKm:15,weeklyRuns:count,experience:'regular',maxRunMinutes:180,schedule:{availableDays:[0,1,2,3,4,5,6],longDay:6,strengthSessions:3}},day);
  for(const w of p.weeks){const sum=Object.values(w.runSlots).reduce((n,r)=>n+r.minutes,0);assert.equal(sum,w.runMinutes);assert.ok(sum<=Math.round(120*w.factor));assert.ok(w.runCount<=count);const longOffset=Object.keys(w.runSlots).find(slot=>w.runSlots[slot].kind==='long');assert.equal((new Date(add(day,Number(longOffset))+'T12:00:00Z').getUTCDay()+6)%7,6);assert.equal(Object.values(w.days).flatMap(d=>d.sessions).reduce((n,x)=>n+x.minutes,0),w.totalMinutes);}
 }
});


test('long-run reference follows weeks beyond a legacy 16-week horizon',()=>{const s=state();s.program.weeks=Array.from({length:24},(_,i)=>({longMinutes:40+i}));assert.equal(referenceLong(s,add(start,20*7)),60);});

import {detectionAgreement} from '../dist/activity-role.mjs';

test('gain-only and loss-only trail impact crosses the same vertical threshold',()=>{
 const state={start:'2026-11-01',profile:{},logs:{},extraLogs:{}};
 const date='2026-11-01';
 const baseline={type:'run',sport:'trail',minutes:40,distance:4,rpe:5,actualRole:'easy'};
 for(const [gain,loss,heavy] of [[300,0,true],[0,300,true],[299,299,false]]){
  const log={...baseline,elevationGain:gain,elevationLoss:loss};
  assert.equal(activityImpact(state,{date,log}).heavy,heavy);
 }
 state.logs[date]={...baseline,actualRole:'quality',importedActivity:{analysis:{kind:'tempo'}}};
 state.extraLogs.x={date,...baseline,actualRole:'long',importedActivity:{analysis:{kind:'interval'}}};
 state.extraLogs.strava={date,...baseline,origin:'strava',importedActivity:{analysis:{kind:'easy'}}};
 assert.deepEqual(detectionAgreement(state),{matched:1,total:2});
});
