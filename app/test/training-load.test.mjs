import test from 'node:test';
import assert from 'node:assert/strict';
import {trainingLoad,dailyLoads,LOAD_CONFIG} from '../dist/training-load.mjs';
import {addDays} from '../dist/engine.mjs';

const END='2026-12-11';
const day=n=>addDays(END,-n);
const stateWith=(entries,extra={})=>({logs:Object.fromEntries(entries.map(([d,log])=>[d,log])),extraLogs:{},...extra});
const session=(load,extra={})=>({minutes:load/5,rpe:5,load,...extra});

test('constant daily load converges: fitness and fatigue approach the load and form approaches zero',()=>{
  const s=stateWith(Array.from({length:300},(_,i)=>[day(299-i),session(100)]));
  const r=trainingLoad(s,END);
  assert.equal(r.enough,true);assert.equal(r.building,false);
  assert.ok(Math.abs(r.fitness-100)<.5&&Math.abs(r.fatigue-100)<.1&&Math.abs(r.form)<.5);
  assert.equal(r.ratioPct,0);assert.ok(Math.abs(r.rampPerWeek)<.5);
});

test('one session decays with the 42-day and 7-day time constants',()=>{
  const entries=[[day(60),session(300)],...Array.from({length:8},(_,i)=>[day(59-i*7),session(0)])];
  const r=trainingLoad(stateWith(entries),END,{minActivities:1});
  const kF=1-Math.exp(-1/42),kA=1-Math.exp(-1/7);
  assert.ok(Math.abs(r.fitness-300*kF*Math.exp(-60/42))<.1,'fitness '+r.fitness);
  assert.ok(Math.abs(r.fatigue-300*kA*Math.exp(-60/7))<.1,'fatigue '+r.fatigue);
});

test('form is yesterday’s fitness minus fatigue: a big session today raises fatigue but not form',()=>{
  const entries=Array.from({length:40},(_,i)=>[day(39-i),session(100)]);
  const before=trainingLoad(stateWith(entries),END),big=trainingLoad(stateWith([...entries.slice(0,-1),[END,session(600)]]),END);
  assert.ok(big.fatigue>before.fatigue+50);assert.equal(big.form,before.form);
  assert.ok(before.form<0,'fatigue still above fitness after 40 days of load from zero');
});

test('history under six weeks is flagged as building and withholds the short-vs-long ratio',()=>{
  const r=trainingLoad(stateWith(Array.from({length:20},(_,i)=>[day(19-i),session(100)])),END);
  assert.equal(r.enough,true);assert.equal(r.building,true);assert.equal(r.ratioPct,null);assert.equal(r.history,20);
  assert.ok(r.fitness<100*.5,'fitness is still warming up from zero');
});

test('not enough history gives a reason instead of numbers',()=>{
  const few=trainingLoad(stateWith([[day(20),session(100)],[day(1),session(100)]]),END);
  assert.equal(few.enough,false);assert.match(few.reason,/at least 6 sessions over 14 days/);assert.equal(few.fitness,undefined);
  const recent=trainingLoad(stateWith(Array.from({length:7},(_,i)=>[day(6-i),session(100)])),END);
  assert.equal(recent.enough,false);assert.match(recent.reason,/over 7\b/);
  assert.equal(trainingLoad({logs:{},extraLogs:{}},END).enough,false);
});

test('only manual and file-imported logs count; API Strava records, bad values and future dates do not',()=>{
  const s=stateWith([[day(5),session(100)],[day(4),session(100,{origin:'strava'})],[day(3),{minutes:40,rpe:6}],[day(2),{minutes:'x',rpe:6}],[day(1),{load:-5}],[addDays(END,3),session(999)]]);
  s.extraLogs={a:{date:day(5),...session(50),origin:'user_file'},b:{date:day(5),...session(70)}};
  const {days,activities}=dailyLoads(s,END);
  assert.deepEqual(days,{[day(5)]:220,[day(3)]:240});assert.equal(activities,4);
});

test('several activities on one day add up before smoothing',()=>{
  const s=stateWith(Array.from({length:30},(_,i)=>[day(29-i),session(50)]));
  s.extraLogs={x:{date:day(0),...session(50)}};
  assert.equal(dailyLoads(s).days[day(0)],100);
});

test('the chart window is the last 42 days and ramp compares with seven days earlier',()=>{
  const entries=Array.from({length:60},(_,i)=>[day(59-i),session(i<30?50:150)]);
  const r=trainingLoad(stateWith(entries),END);
  assert.equal(r.points.length,LOAD_CONFIG.chartDays);assert.equal(r.points.at(-1).date,END);
  assert.equal(r.rampPerWeek,Math.round((r.fitness-r.points.at(-8).fitness)*10)/10);assert.ok(r.rampPerWeek>0);
});
