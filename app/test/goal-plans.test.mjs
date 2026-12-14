import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,ensureProgram,baseSessions,baseSession,sessionFor,runPrescription,exercisesFor,validateBackup,validatePlan,planWeeks,planDays,addDays,canMove} from '../dist/engine.mjs';
import {buildProgram,validProgram,GOALS} from '../dist/program.mjs';
const start='2026-11-26';
function fixture(goal='10k',weeks=16,strengthMode='full',runs=4){const s=initialState(start);s.onboarded=true;Object.assign(s.profile,{height:170,weight:65,pace:6,weeklyKm:35,weeklyRuns:runs,experience:'regular',maxRunMinutes:180,qualityReady:true,schedule:{availableDays:[0,1,2,3,4,5,6],longDay:6,strengthSessions:3},plan:{goal,weeks,strengthMode,race:{distanceKm:5,timeMinutes:25,date:'2026-11-20'}}});ensureProgram(s);return s;}
test('existing goals generate immutable explicit plans at 4, 12, 20 and 32 weeks',()=>{
 for(const goal of Object.keys(GOALS).filter(id=>!GOALS[id].trail))for(const weeks of [4,12,20,32]){const s=fixture(goal,weeks);assert.equal(s.program.version,'goal-plan-v3');assert.equal(planWeeks(s),weeks);assert.equal(planDays(s),weeks*7);assert.ok(Object.isFrozen(s.program.weeks));assert.equal(validProgram(s.program),true);assert.equal(validateBackup(s),null);assert.equal(baseSession(s,addDays(start,weeks*7)),null);for(const w of s.program.weeks){assert.equal(w.number,w.index+1);const sessions=Object.values(w.days).flatMap(d=>d.sessions);assert.equal(sessions.reduce((n,x)=>n+x.minutes,0),w.totalMinutes);assert.equal(sessions.filter(x=>x.type==='run').length,w.runCount);assert.ok(w.longMinutes<=Math.min(GOALS[goal].longCap,180));}}
});
test('goal-specific quality and long emphasis differ at the same entry ability',()=>{
 const p5=fixture('5k',20).program,phm=fixture('hm',20).program,pfm=fixture('fm',20).program;
 assert.ok(phm.weeks[10].longMinutes>p5.weeks[10].longMinutes);
 assert.ok(p5.weeks.some(w=>Object.values(w.runSlots).some(r=>r.kind==='interval')));
 assert.ok(pfm.weeks.some(w=>Object.values(w.runSlots).some(r=>r.kind==='marathon')));
 assert.ok(phm.weeks.some(w=>Object.values(w.runSlots).some(r=>r.kind==='tempo')));
 assert.ok(!phm.weeks.some(w=>Object.values(w.runSlots).some(r=>r.kind==='interval')));
});
test('plans have three build weeks and a deload plus race-specific taper',()=>{
 const p=fixture('hm',20).program;
 for(let block=0;block<4;block++){const i=block*4;assert.ok(p.weeks[i+1].runMinutes>p.weeks[i].runMinutes);assert.ok(p.weeks[i+2].runMinutes>p.weeks[i+1].runMinutes);assert.ok(p.weeks[i+3].deload);assert.ok(p.weeks[i+3].runMinutes<p.weeks[i+2].runMinutes);}
 assert.equal(p.weeks.at(-1).taper,true);const fm=fixture('fm',20).program;assert.equal(fm.weeks.at(-2).taper,true);assert.ok(fm.weeks.at(-1).runMinutes<fm.weeks.at(-2).runMinutes);
});
test('leg support mode has only lower body and core without dedicated upper training',()=>{
 const s=fixture('10k',12,'support');let count=0;
 for(let i=0;i<7;i++)for(const p of baseSessions(s,addDays(start,i)))if(p.type==='strength'){count++;assert.equal(p.strengthVariant,'S');const items=exercisesFor(s,p);assert.ok(items.length>=5);assert.ok(items.every(x=>['squat','hinge','bridge','calf','deadbug','calf-hold'].includes(x.id)));}
 assert.equal(count,2);assert.equal(s.program.weeks[0].strengthCount,2);
 const full=fixture('strength',12);assert.ok(full.program.weeks[0].strengthSets>s.program.weeks[0].strengthSets);
});
test('strength goal allows no running and does not invent a long session',()=>{
 const s=fixture('strength',12,'full',0);assert.equal(s.program.weeks.every(w=>w.runMinutes===0&&w.runCount===0&&w.longMinutes===0),true);assert.equal(validateBackup(s),null);assert.ok(s.program.weeks[0].strengthCount>=2);assert.ok(validatePlan({...s.profile,plan:{goal:'strength',weeks:12,strengthMode:'support'}}));
});
test('short or low-volume long-distance plans expose insufficient preparation rather than promising readiness',()=>{
 const s=fixture('fm',4);s.profile.weeklyKm=10;s.program=null;ensureProgram(s);assert.equal(s.program.readiness.ready,false);assert.ok(s.program.readiness.reasons.length>=2);assert.match(s.program.readiness.status,/Foundation/);
});
test('VDOT prescriptions expose ranges and work/recovery structure and preserve exact total time',()=>{
 const s=fixture('fm',20);
 for(let i=0;i<140;i++)for(const p of baseSessions(s,addDays(start,i)))if(p.type==='run'){
  const r=runPrescription(s,p);assert.equal(r.blocks.reduce((n,b)=>n+b.minutes,0),r.total);assert.ok(r.paceRange?.min>0);assert.ok(r.paceRange.max>=r.paceRange.min);assert.ok(r.vdot>0);assert.ok(r.targetDistanceKm>0);if(['tempo','interval','marathon'].includes(p.runKind)){const work=r.blocks.find(b=>b.role==='work');assert.ok(work.reps>0);assert.ok(work.workMinutes>0);assert.ok(work.workDistanceKm>0);}
 }
});
test('legacy labels remain valid and saved baselines remain unchanged after a newer profile choice',()=>{
 const p={height:170,weight:65,pace:6,weeklyKm:20,weeklyRuns:3,experience:'regular',time:'06:30',maxRunMinutes:120};
 const old=JSON.parse(JSON.stringify(buildProgram(p,start)));old.weeks[0].phaseName='Xây nền';old.weeks[0].kind='Tăng tải';old.weeks[0].goal='Làm quen';assert.equal(validProgram(old),true);
 const state={...initialState(start),onboarded:true,profile:{...p,kneeHold:false,plan:{goal:'hm',weeks:20,strengthMode:'support'}},program:old};const before=JSON.stringify(old);ensureProgram(state);assert.equal(state.program,old);assert.equal(JSON.stringify(state.program),before);const bad=JSON.parse(before);bad.weeks[0].runMinutes++;assert.equal(validProgram(bad),false);
});
test('day selection and move boundaries use the selected plan duration',()=>{
 const s=fixture('general',32);assert.ok(baseSessions(s,addDays(start,210)).length>0);assert.equal(canMove(s,addDays(start,1),addDays(start,225),start),'Choose a date within the selected plan.');
});
test('custom quality data is validated and oversized valid recipes never exceed session duration',async()=>{
 const {validateDayEdit}=await import('../dist/engine.mjs');const s=fixture('10k',12);
 const base={key:'custom',type:'run',runKind:'tempo',minutes:25,time:'06:30'};
 for(const quality of [[],true,{reps:0,work:5,recovery:2},{reps:2.5,work:5,recovery:2},{reps:2,work:-1,recovery:2},{reps:2,work:5,recovery:-1},{kind:'interval',reps:2,work:5,recovery:2}])assert.ok(validateDayEdit({sessions:[{...base,quality}]}));
 for(const runKind of ['tempo','interval','marathon'])for(const quality of [{reps:30,work:60,recovery:30},{reps:30,work:.25,recovery:0},{reps:1,work:60,recovery:0}]){
  assert.equal(validateDayEdit({sessions:[{...base,runKind,quality}]}),null);
  const r=runPrescription(s,{...base,date:start,type:'run',runKind,quality});assert.equal(r.blocks.reduce((n,b)=>n+b.minutes,0),25);assert.ok(r.blocks.every(b=>b.minutes>=0));
 }
});
