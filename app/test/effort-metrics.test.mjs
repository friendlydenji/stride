import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeEffort,heartRateZones,CONFIG} from '../dist/effort-metrics.mjs';
import {oxygenCost} from '../dist/vdot.mjs';

const HRMAX=180;
// One row per second. hr may be a number or a function of the second index.
function rows(seconds,{speed=3,hr=150,kind='run'}={}){
  return Array.from({length:seconds},(_,i)=>({dt:1,speed:typeof speed==='function'?speed(i):speed,hr:typeof hr==='function'?hr(i):hr,kind}));
}
const join=(...parts)=>parts.flat().map((r,i)=>i?r:{...r,dt:0});

test('zones split by percent of max heart rate and TRIMP uses weights 1 to 5',()=>{
  const r=analyzeEffort(join(rows(600,{hr:.55*HRMAX}),rows(600,{hr:.65*HRMAX}),rows(600,{hr:.75*HRMAX}),rows(600,{hr:.85*HRMAX}),rows(600,{hr:.95*HRMAX}),rows(300,{hr:.4*HRMAX,kind:'walk'})),{hrMax:HRMAX});
  assert.equal(r.available,true);
  assert.deepEqual(r.zones.minutes,[10,10,10,10,10]);
  assert.equal(r.zones.belowMin,5);
  assert.equal(r.trimp,150,'10 min x (1+2+3+4+5)');
  assert.deepEqual(heartRateZones(180).map(z=>[z.from,z.to]),[[90,108],[108,126],[126,144],[144,162],[162,180]]);
});

test('zone edges: exactly 60% belongs to zone 2, 90% and above to zone 5',()=>{
  const r=analyzeEffort(join(rows(60,{hr:.6*HRMAX}),rows(60,{hr:.9*HRMAX}),rows(60,{hr:HRMAX})),{hrMax:HRMAX});
  assert.deepEqual(r.zones.minutes,[0,1,0,0,2]);
});

test('without max heart rate nothing is invented and the reason points to the profile',()=>{
  const r=analyzeEffort(rows(900),{hrMax:null});
  assert.equal(r.available,false);assert.match(r.reason,/max heart rate/i);
  assert.equal(analyzeEffort(rows(900),{hrMax:100}).available,false,'out-of-range max HR is not used');
  assert.equal(analyzeEffort([]),null);
});

test('missing heart rate for much of the file disables the heart-rate metrics',()=>{
  const r=analyzeEffort(join(rows(300,{hr:150}),rows(700,{hr:null})),{hrMax:HRMAX});
  assert.equal(r.available,false);assert.match(r.reason,/missing/i);
  assert.equal(analyzeEffort(join(rows(710,{hr:150}),rows(290,{hr:null})),{hrMax:HRMAX}).available,true,'70% coverage is enough');
});

test('implausible heart-rate readings are ignored instead of inflating effort',()=>{
  const r=analyzeEffort(join(rows(600,{hr:150}),rows(60,{hr:250}),rows(60,{hr:10})),{hrMax:HRMAX});
  assert.equal(r.available,true);assert.equal(r.zones.minutes.reduce((n,x)=>n+x,0),10);
});

test('recording gaps count for at most five seconds',()=>{
  const gap=[{dt:0,speed:3,hr:150,kind:'run'},{dt:3600,speed:3,hr:150,kind:'run'}];
  const r=analyzeEffort(gap,{hrMax:HRMAX});
  assert.equal(r.available,true);assert.ok(r.zones.minutes.reduce((n,x)=>n+x,0)<=.1);
});

test('efficiency factor is metres per minute per bpm over running rows only',()=>{
  const r=analyzeEffort(join(rows(600,{speed:3,hr:150}),rows(300,{speed:1.2,hr:120,kind:'walk'})),{hrMax:HRMAX});
  assert.equal(r.efficiency.ef,1.2,'180 m/min / 150 bpm; the walk does not change it');
  assert.equal(analyzeEffort(rows(200),{hrMax:HRMAX}).efficiency.ef,null,'under five minutes of running');
});

test('cardiac drift compares the two halves of a steady run after the warm-up',()=>{
  const run=rows(2400,{speed:3,hr:i=>150+15*i/2400});
  const r=analyzeEffort(run,{hrMax:HRMAX,kind:'easy'});
  assert.ok(Math.abs(r.efficiency.driftPct-3.7)<.3,'got '+r.efficiency.driftPct);
  assert.equal(r.efficiency.driftReason,null);
  const flat=analyzeEffort(rows(2400,{speed:3,hr:150}),{hrMax:HRMAX});
  assert.equal(flat.efficiency.driftPct,0);
});

test('drift is withheld, with a reason, for intervals, short, hilly or uneven runs',()=>{
  const steady=rows(2400,{speed:3,hr:150});
  assert.match(analyzeEffort(steady,{hrMax:HRMAX,kind:'interval'}).efficiency.driftReason,/interval/i);
  assert.match(analyzeEffort(rows(900),{hrMax:HRMAX}).efficiency.driftReason,/20 minutes/);
  assert.match(analyzeEffort(steady,{hrMax:HRMAX,gainPerKm:25}).efficiency.driftReason,/hilly/i);
  assert.equal(analyzeEffort(steady,{hrMax:HRMAX,gainPerKm:5}).efficiency.driftPct,0);
  const uneven=rows(2400,{speed:i=>Math.floor(i/60)%2?4:2,hr:150});
  assert.match(analyzeEffort(uneven,{hrMax:HRMAX}).efficiency.driftReason,/steady/i);
  assert.equal(analyzeEffort(steady,{hrMax:HRMAX,kind:'interval'}).efficiency.driftPct,null);
});

test('running index estimates VO2max from steady running at 70-100% of max heart rate',()=>{
  const hrMax=182,v=200/60,hr=160;
  const r=analyzeEffort(rows(1200,{speed:v,hr}),{hrMax});
  const frac=((hr/hrMax)*100-37)/64,expected=oxygenCost(200)/frac;
  assert.ok(Math.abs(r.runningIndex.value-expected)<.2,`${r.runningIndex.value} vs ${expected}`);
  assert.ok(r.runningIndex.value>43&&r.runningIndex.value<47);
  assert.equal(r.runningIndex.minutes,20);assert.equal(r.runningIndexReason,null);
  assert.equal(r.runningIndex.confidence,undefined,'no confidence tier is claimed');
});

test('running index is absent for easy running, short efforts and rising heart rate',()=>{
  const easy=analyzeEffort(rows(1800,{speed:2.4,hr:.6*HRMAX}),{hrMax:HRMAX});
  assert.equal(easy.runningIndex,null);assert.match(easy.runningIndexReason,/70–100%/);
  assert.equal(analyzeEffort(rows(300,{speed:3.3,hr:.85*HRMAX}),{hrMax:HRMAX}).runningIndex,null,'five minutes is too little');
  const ramp=analyzeEffort(rows(600,{speed:3.3,hr:i=>.7*HRMAX+i/15}),{hrMax:HRMAX});
  assert.equal(ramp.runningIndex,null,'heart rate still catching up with pace is not a steady state');
});

test('running index skips windows above 100% of the entered max heart rate (the max HR is wrong)',()=>{
  assert.equal(analyzeEffort(rows(1200,{speed:3.5,hr:1.05*HRMAX}),{hrMax:HRMAX}).runningIndex,null);
});

test('running index ignores walking and uses only steady blocks',()=>{
  const r=analyzeEffort(join(rows(600,{speed:3.3,hr:.85*HRMAX}),rows(300,{speed:1.4,hr:.8*HRMAX,kind:'walk'}),rows(600,{speed:3.3,hr:.85*HRMAX})),{hrMax:HRMAX});
  assert.ok(r.runningIndex.value>35&&r.runningIndex.value<60);assert.ok(r.runningIndex.blocks>=8);
});

test('config thresholds are exported so tests and docs stay in sync',()=>{
  assert.equal(CONFIG.driftMinRunSec,1200);assert.equal(CONFIG.indexMinBlocks,5);
});

test('heart-rate cleaning counts bad measurements and provides both sensitivity estimates',()=>{
 const rows=Array.from({length:900},(_,i)=>({dt:1,kind:'run',speed:3,hr:i===4?28:i===9?225:158}));
 const result=analyzeEffort(rows,{hrMax:190,sensitivity:true});
 assert.deepEqual(result.hrCleaning,{ignored:2,total:900});
 assert.deepEqual(result.sensitivity.map(row=>row.hrMax),[185,195]);
 assert.ok(result.sensitivity.every(row=>row.zones.length===5));
});
