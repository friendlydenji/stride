import test from 'node:test';
import assert from 'node:assert/strict';
import {foundationWeeks,TRAIL_GOALS} from '../dist/foundation.mjs';
import {buildProgram,validatePlan,validProgram} from '../dist/program.mjs';
import {addDays,baseSessions,initialState,runPrescription,validateBackup,validateDayEdit} from '../dist/engine.mjs';
import {forecastFor,captureRaceForecast} from '../dist/vdot.mjs';
import {compareActivity} from '../dist/activity-import.mjs';

const monday='2026-12-14';
function profile(goal='trail-100mi',weeks=40,runs=5,start={weeklyMinutes:120,longestMinutes:60,weeklyAscent:200}) {
 return {height:171,weight:63,pace:null,weeklyKm:0,weeklyRuns:runs,experience:'regular',kneeHold:false,time:'06:30',
  maxRunMinutes:330,plan:{goal,weeks,strengthMode:'support',trailBase:start},
  schedule:{availableDays:[0,1,2,3,4,5,6],longDay:5,strengthSessions:2}};
}
function journal(p=profile()){
 return {...initialState(monday),profile:p,onboarded:true,program:buildProgram(p,monday)};
}
const runs=week=>Object.values(week.runSlots);

test('trail goals keep the approved entry rules, including the 40-week low-volume 100-mile minimum',()=>{
 assert.deepEqual(Object.values(TRAIL_GOALS).map(g=>[g.entryMinutes,g.minWeeks,g.ascentCap]),
  [[180,12,1200],[240,16,2000],[300,20,3000],[360,24,4000]]);
 assert.equal(foundationWeeks(profile()),16);
 assert.match(validatePlan(profile('trail-100mi',39)),/at least 40 weeks.*16 foundation weeks/);
 assert.equal(validatePlan(profile()),null);
 assert.equal(validatePlan(profile('trail-100mi',48)),null);
 assert.match(validatePlan(profile('trail-100mi',49)),/4–48/);
 assert.equal(foundationWeeks(profile('trail-100mi',24,5,{weeklyMinutes:400,longestMinutes:120,weeklyAscent:800})),0);
 assert.ok(foundationWeeks(profile('trail-100mi',40,5,{weeklyMinutes:400,longestMinutes:40,weeklyAscent:800}))>0);
 assert.ok(validatePlan(profile('trail-25k',32,5,{weeklyMinutes:null,longestMinutes:0,weeklyAscent:0})));
 const road={...profile(),plan:{goal:'5k',weeks:33,strengthMode:'support'},maxRunMinutes:120};
 assert.match(validatePlan(road),/4–32/);
});

test('weekly targets retain caps, foundation, load cycles and taper',()=>{
 for(const [id,g] of Object.entries(TRAIL_GOALS)){
  const state=journal(profile(id,g.minWeeks,5,{weeklyMinutes:g.entryMinutes,longestMinutes:g.entryMinutes/3,weeklyAscent:g.ascentCap/2}));
  const {weeks}=state.program;
  assert.ok(weeks.slice(-g.taperWeeks).every(w=>w.taper&&w.deload));
  assert.equal(weeks.at(-(g.taperWeeks+1)).taper,false);
  assert.ok(weeks[g.deloadEvery-1].deload);
  assert.ok(weeks[g.deloadEvery-1].ascentTarget<weeks[g.deloadEvery-2].ascentTarget);
  let previous;
  for(const w of weeks){
   assert.ok(w.runMinutes<=g.maxWeeklyMinutes&&w.longMinutes<=g.longCap&&w.ascentTarget<=g.ascentCap);
   assert.ok(runs(w).every(run=>run.minutes<=w.longMinutes));
   assert.equal(w.ascentTarget,runs(w).reduce((n,r)=>n+r.ascentMetres,0));
   assert.ok(runs(w).some(r=>r.kind==='hill')&&runs(w).some(r=>r.kind==='long'));
   if(w.deload||w.taper)continue;
   if(previous){
    assert.ok(w.trailTarget<=Math.ceil(previous.trailTarget*1.1));
    assert.ok(w.ascentTarget<=Math.ceil(previous.ascentTarget*1.1));
   }
   previous=w;
  }
 }
 const veryNew=journal(profile('trail-25k',28,5,{weeklyMinutes:0,longestMinutes:0,weeklyAscent:0})).program;
 assert.equal(veryNew.weeks[0].foundation,true);
 assert.ok(veryNew.weeks[0].runMinutes<=30&&veryNew.weeks[0].longMinutes<=20);
 const {weeks}=journal().program;
 assert.ok(weeks.slice(0,16).every(w=>w.foundation&&!runs(w).some(r=>r.kind==='b2b')));
 assert.equal(weeks[16].foundation,false);
});

test('second long run follows the long day, including across weeks, and respects availability',()=>{
 for(const longDay of [5,6]){
  const p=profile();
  p.schedule.longDay=longDay;
  const {weeks}=journal(p).program, flat=weeks.flatMap(w=>Array.from({length:7},(_,i)=>w.runSlots[i]));
  assert.ok(flat.some(r=>r?.kind==='b2b'));
  for(const [day,r] of flat.entries())if(r?.kind==='b2b')assert.equal(flat[day-1].kind,'long');
 }
 const few=journal(profile('trail-100mi',40,3));
 assert.ok(few.program.weeks.every(w=>!runs(w).some(r=>r.kind==='b2b')));
 const unavailable=profile();
 unavailable.schedule.availableDays=unavailable.schedule.availableDays.filter(day=>day!==6);
 assert.ok(journal(unavailable).program.weeks.every(w=>!runs(w).some(r=>r.kind==='b2b')));
 const f=TRAIL_GOALS['trail-50k'];
 const high=journal(profile('trail-50k',48,5,{weeklyMinutes:f.maxWeeklyMinutes,longestMinutes:f.longCap,weeklyAscent:1000})).program;
 assert.ok(high.weeks.some(w=>runs(w).some(run=>run.kind==='b2b')));
 for(const week of high.weeks)if(runs(week).some(run=>run.kind==='b2b')){
  assert.ok(week.longMinutes<=240);
  assert.ok(runs(week).find(run=>run.kind==='b2b').minutes<=150);
 }
});

test('baseline, day edits, effort and backup paths accept trail metadata without road pace',()=>{
 const state=journal(), restored=JSON.parse(JSON.stringify(state));
 assert.equal(state.program.version,'goal-plan-v4');
 assert.equal(validateBackup(restored),null);
 assert.equal(validProgram(restored.program),true);
 const fallback=JSON.parse(JSON.stringify(state.program));
 fallback.weeks[0].ascentTarget++;
 assert.equal(validProgram(fallback),false);
 const dates=Array.from({length:14},(_,i)=>addDays(state.start,i));
 const session=dates.flatMap(date=>baseSessions(state,date)).find(s=>s.runKind==='hill');
 assert.ok(session);
 const prescription=runPrescription(state,session);
 assert.equal(prescription.ascentMetres,session.ascentMetres);
 assert.equal(prescription.blocks.reduce((sum,b)=>sum+b.minutes,0),session.minutes);
 assert.equal(prescription.paceRange,null);
 assert.equal(prescription.targetDistanceKm,null);
 const comparison=compareActivity({type:'run',sport:'run',movingMinutes:session.minutes,elevationGain:55},prescription,session);
 assert.equal(comparison.paceInRange,null);
 assert.equal(comparison.metrics.find(m=>m.label==='Ascent (m)').actual,55);
 const workout={key:'run',type:'run',trail:true,minutes:300,time:'06:00',ascentMetres:500};
 assert.equal(validateDayEdit({sessions:[{...workout,runKind:'hill',quality:{kind:'hill',reps:3,work:5,recovery:2}}]}),null);
 assert.equal(validateDayEdit({sessions:[{...workout,runKind:'b2b'}]}),null);
 assert.ok(validateDayEdit({sessions:[{...workout,runKind:'b2b',ascentMetres:-1}]}));
});

test('a recorded road benchmark does not produce a finish time for a trail goal',()=>{
 const state=journal();
 state.profile.plan.race={date:'2026-12-01',distanceKm:10,timeMinutes:48};
 const forecast=forecastFor(state,monday);
 assert.equal(forecast.eligible,false);
 assert.equal(forecast.timeMinutes,null);
 assert.equal(forecast.rangeMinutes,null);
 assert.equal(forecast.reason,'No road-pace finish time applies');
 assert.equal(captureRaceForecast(state,monday,'2027-04-01').error,forecast.reason);
});
