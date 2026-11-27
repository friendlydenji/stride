import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,ensureProgram,baseSessions,baseSession,daySessions,sessionFor,validateBackup,validateDayEdit,addDays} from '../dist/engine.mjs';
import {weekday,validateSchedule} from '../dist/calendar-plan.mjs';
import {classifyActivity,activityImpact} from '../dist/activity-role.mjs';
const start='2026-11-23';
function fixture(runs=5,days=[0,1,2,3,4,5,6],longDay=6){const s=initialState(start);s.onboarded=true;Object.assign(s.profile,{height:160,weight:65,pace:8.5,weeklyKm:17,maxRunMinutes:180,weeklyRuns:runs,experience:'regular',schedule:{availableDays:days,longDay,strengthSessions:3}});ensureProgram(s);return s;}
function log(type='run',more={}){return {type,origin:'manual',minutes:90,rpe:7,pain:0,sport:'trail',actualRole:'auto',actualChange:true,elevationGain:700,elevationLoss:600,distance:10,session:{type,title:'Trail thực tế',minutes:90,time:'06:30',plannedType:'rest',runKind:'easy',targetRpe:4,sessionKey:'main'},...more};}
test('five and seven run options distribute the original weekly budget, not multiply distance',()=>{for(const count of [1,2,3,4,5,6,7]){const s=fixture(count);assert.equal(s.program.version,'hybrid-16-v2');assert.equal(s.program.weeks[0].runCount,count);assert.equal(s.program.weeks[0].runMinutes,Math.round(17*8.5*.9));assert.equal(validateBackup(s),null);}});
test('start date anchors actual weekdays, chosen long day and availability in every block',()=>{const s=fixture(4,[0,2,4,5],5);s.start='2026-11-26';s.program=null;ensureProgram(s);for(let i=0;i<112;i++){const d=addDays(s.start,i);for(const session of baseSessions(s,d)){if(session.type==='rest')continue;assert.ok([0,2,4,5].includes(weekday(d)));if(session.runKind==='long')assert.equal(weekday(d),5);}}});
test('strength is retained alongside runs on shared available days, with distinct times',()=>{const s=fixture(5,[0,1,2,3,4,5],5),all=Array.from({length:7},(_,i)=>baseSessions(s,addDays(start,i))).flat();assert.equal(all.filter(x=>x.type==='run').length,5);assert.equal(all.filter(x=>x.type==='strength').length,3);for(let i=0;i<7;i++){const day=baseSessions(s,addDays(start,i));if(day.length>1)assert.equal(new Set(day.map(x=>x.time)).size,day.length);}});
test('seven runs at very low entry volume have transparent frequency limits and increase gradually',()=>{const s=fixture(7);s.profile.weeklyKm=0;s.program=null;ensureProgram(s);assert.ok(s.program.weeks[0].runCount<7);assert.equal(s.program.weeks[0].frequencyLimited,true);assert.ok(s.program.weeks[14].runCount>=s.program.weeks[0].runCount);});
test('deloads, qualities and baseline immutability survive flexible calendar generation',()=>{const s=fixture(5);assert.deepEqual(s.program.weeks.filter(w=>w.deload).map(w=>w.number),[4,8,12,16]);assert.ok(s.program.weeks[14].qualityLabel!=='Easy');for(const w of s.program.weeks){const sessions=Object.values(w.days).flatMap(d=>d.sessions);assert.equal(sessions.reduce((n,x)=>n+x.minutes,0),w.totalMinutes);assert.ok(sessions.filter(x=>['tempo','interval'].includes(x.kind)).length<=1);}const before=JSON.stringify(s.program);s.dayEdits={[addDays(start,1)]:{sessions:[]}};sessionFor(s,addDays(start,2));assert.equal(JSON.stringify(s.program),before);});
test('every day including a baseline rest or an out-of-plan date can receive custom activities',()=>{const s=fixture(4,[0,1,2,3,4,5],5),rest=addDays(start,6);assert.equal(baseSession(s,rest).type,'rest');s.dayEdits={[rest]:{sessions:[{key:'custom-run',type:'run',runKind:'easy',minutes:35,time:'08:00'},{key:'custom-core',type:'strength',strengthVariant:'C',minutes:12,time:'18:00'}]}};assert.equal(daySessions(s,rest,{today:rest}).length,2);const outside=addDays(start,120);s.dayEdits[outside]={sessions:[{key:'hike',type:'cross',minutes:60,time:'07:00'}]};assert.equal(baseSession(s,outside).type,'cross');assert.equal(validateBackup(s),null);});
test('recorded activities are preserved when the planned day is edited to rest',()=>{const s=fixture(),d=addDays(start,1);s.logs[d]=log();s.dayEdits={[d]:{sessions:[]}};const list=daySessions(s,d,{today:d});assert.ok(list.some(x=>x.done));assert.equal(s.logs[d].minutes,90);});
test('multiple actual records on one date remain separately editable and counted once',()=>{const s=fixture(),d=addDays(start,1);s.logs[d]=log();s.extraLogs={'extra-strength':{date:d,...log('strength',{sport:'strength',minutes:30,rpe:5,session:{type:'strength',title:'Sức mạnh thực tế',minutes:30,time:'18:00',sessionKey:'extra-strength'}})}};const list=daySessions(s,d,{today:d});assert.equal(list.filter(x=>x.done).length,2);assert.equal(sessionFor(s,d,{recordId:'extra-strength'}).log.minutes,30);assert.equal(validateBackup(s),null);});
test('rest Saturday then trail Sunday credits long role and eases the following sessions',()=>{const s=fixture(4,[0,1,2,3,4,5],5),sat=addDays(start,5),sun=addDays(start,6),mon=addDays(start,7);s.dayEdits={[sat]:{sessions:[]}};s.restDays={[sat]:true};s.logs[sun]=log();const entry={id:sun,date:sun,log:s.logs[sun]};assert.equal(classifyActivity(s,entry).role,'long');assert.equal(activityImpact(s,entry).heavy,true);const next=daySessions(s,mon,{today:sun});assert.ok(next.filter(x=>['run','strength'].includes(x.type)).every(x=>x.reduced||x.activityAdjusted));assert.ok(next.some(x=>x.activityAdjusted));assert.equal(s.program.weeks[1].runCount,4);assert.equal(validateBackup(s),null);});
test('a short gentle trail is not automatically a long or hard run',()=>{const s=fixture();const entry={id:start,date:start,log:log('run',{minutes:15,rpe:3,elevationGain:30,elevationLoss:20})};assert.equal(classifyActivity(s,entry).role,'easy');assert.equal(activityImpact(s,entry).heavy,false);});
test('single-component skip does not erase another component in the same day',()=>{const s=fixture(7);const d=Array.from({length:7},(_,i)=>addDays(start,i)).find(d=>baseSessions(s,d).length>1);const parts=baseSessions(s,d);s.sessionSkips={[d]:{[parts[0].sessionKey]:true}};const list=daySessions(s,d,{today:start});assert.equal(list[0].type,'rest');assert.ok(list.slice(1).some(x=>x.type==='strength'));assert.equal(validateBackup(s),null);});
test('availability budget applies across all activities in one day',()=>{const s=fixture(7),d=Array.from({length:7},(_,i)=>addDays(start,i)).find(d=>baseSessions(s,d).length>1);s.checkins[d]={pain:0,fatigue:2,soreness:0,available:35};const actual=daySessions(s,d,{today:d});assert.ok(actual.reduce((n,x)=>n+x.minutes,0)<=35);});
test('malformed day overrides, extra activity metadata and incompatible weekdays are rejected',()=>{const s=fixture(4);assert.ok(validateSchedule({...s.profile,weeklyRuns:7,schedule:{availableDays:[0,1],longDay:6,strengthSessions:3}},start));assert.ok(validateDayEdit({sessions:[{key:'x',type:'run',minutes:-1,runKind:'easy'}]}));s.extraLogs={x:{date:start,...log('run',{elevationGain:-1})}};assert.match(validateBackup(s),/elevation/);});
test('day editor rejects inherited run names, malformed dose objects and fractional counts',()=>{
 const run={key:'run',type:'run',runKind:'easy',minutes:30,time:'06:30'};
 for(const name of ['toString','constructor','__proto__'])assert.ok(validateDayEdit({sessions:[{...run,runKind:name}]}));
 const strength={key:'strength-A',type:'strength',strengthVariant:'A',minutes:30,time:'18:00'};
 for(const dose of [[],5,'three',true])assert.ok(validateDayEdit({sessions:[{...strength,dose}]}));
 for(const key of ['sets','reps','accessorySets'])assert.ok(validateDayEdit({sessions:[{...strength,dose:{[key]:1.5}}]}));
 assert.equal(validateDayEdit({sessions:[{...strength,dose:{sets:3,reps:12,accessorySets:2,holdSeconds:20,rpe:6.5}}]}),null);
});
test('editing only time or note retains the original periodized run prescription in both calendar formats',()=>{
 for(const modern of [false,true]){
  const s=fixture(modern?5:3);if(!modern)delete s.profile.schedule;
  s.profile.weeklyKm=35;s.profile.qualityReady=true;s.program=null;ensureProgram(s);
  const original=Array.from({length:112},(_,i)=>baseSessions(s,addDays(start,i))).flat().find(x=>x.runKind==='interval'&&x.quality?.reps===6);
  assert.ok(original);
  s.dayEdits={[original.date]:{note:'Đổi giờ cho phù hợp công việc',sessions:[{key:original.sessionKey,type:'run',runKind:original.runKind,minutes:original.minutes,time:'18:30'}]}};
  const edited=baseSession(s,original.date);
  assert.deepEqual(edited.quality,original.quality);
  assert.equal(edited.time,'18:30');
  assert.equal(edited.note,'Đổi giờ cho phù hợp công việc');
  s.dayEdits[original.date].sessions[0].runKind='tempo';
  assert.equal(baseSession(s,original.date).quality,null);
 }
});
test('short custom quality sessions are visibly converted to an easy prescription',()=>{
 const s=fixture();s.profile.qualityReady=true;
 for(const kind of ['tempo','interval']){
  s.dayEdits={[start]:{sessions:[{key:'custom',type:'run',runKind:kind,minutes:20,time:'06:30'}]}};
  const base=baseSession(s,start),actual=sessionFor(s,start,{today:start});
  assert.equal(base.plannedRunKind,kind);
  assert.equal(base.runKind,'easy');
  assert.match(base.title,/Easy/);
  assert.match(base.reason,/25 minutes/);
  assert.equal(actual.runKind,'easy');
  assert.equal(actual.quality,null);
 }
});
