import test from 'node:test';
import assert from 'node:assert/strict';
import {vdotFromRace,timeForDistance,fitnessFor,trainingPaces,forecastFor,formatDuration} from '../dist/vdot.mjs';

const state=()=>({profile:{pace:8.5,plan:{goal:'hm',weeks:16,race:{distanceKm:5,timeMinutes:20,date:'2026-01-01'}}},logs:{},extraLogs:{}});
test('Daniels equations match reference 20-minute 5K and invert across race distances',()=>{
 const score=vdotFromRace(5,20);assert.ok(Math.abs(score-49.80623)<.00001);
 assert.ok(Math.abs(timeForDistance(score,10)-41.46424)<.00001);
 for(const distance of [1.5,1.609344,5,10,21.0975,42.195])assert.ok(Math.abs(vdotFromRace(distance,timeForDistance(score,distance))-score)<1e-7);
 assert.equal(vdotFromRace(0,20),null);assert.equal(vdotFromRace(5,NaN),null);assert.equal(timeForDistance(-1,5),null);
 assert.equal(formatDuration(59+59.6/60),'1:00:00');
});
test('race fitness and forecasts never use future results, trail, ordinary runs or API data',()=>{
 const s=state();s.logs['2026-01-03']={type:'run',sport:'run',minutes:18,distance:5,rpe:10,pain:0};
 s.logs['2026-01-04']={type:'run',sport:'trail',minutes:18,distance:5,rpe:10,pain:0,benchmark:true};
 s.logs['2026-01-05']={type:'run',sport:'run',minutes:18,distance:5,rpe:10,pain:0,benchmark:true,origin:'strava'};
 s.logs['2026-01-06']={type:'run',sport:'run',minutes:18,distance:5,rpe:10,pain:0,benchmark:true};
 const before=fitnessFor(s,'2026-01-05');assert.equal(before.benchmark.date,'2026-01-01');
 const after=fitnessFor(s,'2026-01-07');assert.equal(after.benchmark.date,'2026-01-06');assert.ok(after.vdot>before.vdot);
 s.profile.plan.race.date='2026-99-99';assert.doesNotThrow(()=>fitnessFor(s,'2026-01-01'));assert.equal(fitnessFor(s,'2026-01-01').vdot,null);
});
test('easy-only estimates are provisional and plan duration cannot fabricate performance gains',()=>{
 const s=state();delete s.profile.plan.race;
 const f=fitnessFor(s,'2026-01-10'),p=trainingPaces(s,'2026-01-10'),a=forecastFor(s,'2026-01-10');
 assert.equal(f.vdot,null);assert.equal(f.provisional,true);assert.ok(p.easy.min<p.easy.max);assert.ok(a.rangeMinutes[1]-a.rangeMinutes[0]>a.timeMinutes*.4);
 s.profile.plan.weeks=32;assert.equal(forecastFor(s,'2026-01-10').timeMinutes,a.timeMinutes);
 s.profile.plan.goal='strength';assert.equal(forecastFor(s,'2026-01-10').timeMinutes,null);
});
test('file benchmarks require elapsed time rather than a moving-time substitute',()=>{
 const s=state();s.logs['2026-01-02']={type:'run',minutes:18,distance:5,origin:'user_file',sport:'run',pain:0,benchmark:true};
 assert.equal(fitnessFor(s,'2026-01-03').benchmark.date,'2026-01-01');
 s.logs['2026-01-02'].elapsedMinutes=19;assert.equal(fitnessFor(s,'2026-01-03').benchmark.date,'2026-01-02');
});
test('pace feedback is dated, bounded, per-zone and does not alter race VDOT',()=>{
 const s=state(),vdot=fitnessFor(s,'2026-01-10').vdot;
 for(let i=2;i<=5;i++)s.logs[`2026-01-0${i}`]={type:'run',sport:'run',minutes:30,distance:5,pain:0,rpe:7,assessment:'hard',paceReview:{zone:'easy',targetMin:5,targetMax:6,actualPace:5.8,comparable:true}};
 assert.equal(trainingPaces(s,'2026-01-05').adjustment.zones.easy.enabled,false);
 const p=trainingPaces(s,'2026-01-06');assert.equal(p.adjustment.zones.easy.enabled,true);assert.ok(p.easy.adjustmentFactor>1&&p.easy.adjustmentFactor<=1.04);assert.equal(p.vdot,vdot);assert.equal(p.threshold.adjustmentFactor,1);
 s.extraLogs.duplicate={...s.logs['2026-01-02'],date:'2026-01-02'};assert.equal(trainingPaces(s,'2026-01-06').adjustment.zones.easy.samples,4);
 s.logs['2026-01-02'].pain=2;delete s.extraLogs.duplicate;assert.equal(trainingPaces(s,'2026-01-06').adjustment.zones.easy.enabled,false);
});
test('personal distance conversion is trained from earlier pairs and must beat baseline before use',()=>{
 const s=state();delete s.profile.plan.race;const score=50;
 for(let i=0;i<14;i++){
  const date=new Date(Date.UTC(2026,0,1+i*4)).toISOString().slice(0,10),distance=i%2?10:5,time=timeForDistance(score,distance)*Math.exp(.06*Math.log(distance/5));
  s.logs[date]={type:'run',sport:'run',distance,minutes:time,benchmark:true,pain:0,rpe:10};
 }
 const fit=fitnessFor(s,'2026-03-01');assert.ok(fit.calibration.samples>=6);assert.ok(fit.calibration.checks>=3);assert.equal(fit.calibration.enabled,true);assert.ok(fit.calibration.maeMinutes<fit.calibration.baselineMaeMinutes*.95);
 const early=fitnessFor(s,'2026-01-10');assert.equal(early.calibration.enabled,false);
 const prior=forecastFor(s,'2026-02-20');s.logs['2026-12-01']={type:'run',sport:'run',distance:5,minutes:17,benchmark:true,pain:0,rpe:10};assert.deepEqual(forecastFor(s,'2026-02-20'),prior);
});
