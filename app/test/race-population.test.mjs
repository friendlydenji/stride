import test from 'node:test';import assert from 'node:assert/strict';
import {empiricalRacePrediction,RACE_MODELS} from '../dist/race-population.mjs';
import {forecastFor,trainingPaces,fitnessFor,runningVolumeFor,timeForDistance,vdotFromRace} from '../dist/vdot.mjs';
const date='2026-11-27',fixture=(goal='fm',km=32)=>({profile:{pace:7,weeklyKm:km,plan:{goal,weeks:16,race:{distanceKm:5,timeMinutes:25,date:'2026-11-01'}}},logs:{},extraLogs:{},checkins:{},restDays:{}});
test('learned parameters have independent runner evidence and beat pure VDOT for validated targets',()=>{for(const m of Object.values(RACE_MODELS)){assert.ok(m.enabled);assert.ok(m.trainRunners>200);assert.ok(m.test.runners>200);assert.ok(m.test.improved.mae<m.test.vdot.mae*.95);assert.ok(m.test.pairedRunnerBootstrapCI_minutes[0]>0);}});
test('marathon forecast uses actual learned correction and weekly volume, not plan duration',()=>{const s=fixture(),f=forecastFor(s,date),raw=timeForDistance(vdotFromRace(5,25),42.195);assert.ok(f.empirical.used);assert.ok(f.timeMinutes>raw);assert.equal(f.rawTimeMinutes,raw);assert.deepEqual(f.rangeMinutes,f.empirical.rangeMinutes);s.profile.plan.weeks=32;assert.equal(forecastFor(s,date).timeMinutes,f.timeMinutes);s.profile.weeklyKm=80;assert.ok(forecastFor(s,date).timeMinutes<f.timeMinutes);const p=trainingPaces(s,date);assert.ok(Math.abs((p.marathon.min+p.marathon.max)/2-forecastFor(s,date).pace)<1e-9);});
test('half-marathon uses its own validated model; shorter goals retain VDOT',()=>{const s=fixture('hm'),f=forecastFor(s,date);assert.ok(f.empirical.used);assert.equal(f.empirical.test.runners,254);s.profile.plan.goal='10k';const g=forecastFor(s,date);assert.equal(g.empirical.used,false);assert.equal(g.timeMinutes,g.rawTimeMinutes);});
test('no extrapolation from easy-only, stale or missing/unsupported benchmark and volume',()=>{for(const km of [0,null,200]){const s=fixture('fm',km);assert.equal(forecastFor(s,date).empirical.used,false);}const s=fixture();delete s.profile.plan.race;assert.equal(forecastFor(s,date).empirical.used,false);s.profile.plan.race={distanceKm:5,timeMinutes:25,date:'2025-01-01'};assert.equal(forecastFor(s,date).empirical.used,false);s.profile.plan.race={distanceKm:3,timeMinutes:12,date:'2026-11-01'};assert.equal(forecastFor(s,date).empirical.used,false);});
test('only complete 28-day recorded history can replace profile mileage; future/API cannot inflate it',()=>{const s=fixture();for(let i=1;i<=28;i++){const d=new Date(Date.parse(date+'T12:00:00Z')-i*86400000).toISOString().slice(0,10);if(i%2)s.logs[d]={origin:'user_file',type:'run',distance:5,minutes:30,rpe:4};else s.restDays[d]=true;}let v=runningVolumeFor(s,date);assert.equal(v.weeklyKm,17.5);s.logs['2026-12-01']={origin:'manual',type:'run',distance:100};assert.deepEqual(runningVolumeFor(s,date),v);const d=Object.keys(s.logs)[0];s.logs[d].origin='strava';assert.equal(runningVolumeFor(s,date).weeklyKm,32);delete s.logs[d];assert.equal(runningVolumeFor(s,date).weeklyKm,32);});
test('empirical predictor rejects malformed and out-of-domain inputs without invalid numbers',()=>{for(const v of [NaN,-1,null]){const p=empiricalRacePrediction({goal:'fm',sourceKm:5,sourceMinutes:25,weeklyKm:v,rawMinutes:240});assert.equal(p.applied,false);assert.equal(p.timeMinutes,240);}});

test('a race snapshot is frozen before the race and matches only a confirmed same-distance result',async()=>{
 const {captureRaceForecast,raceForecastHistory}=await import('../dist/vdot.mjs');
 const s=fixture('hm',40),saved=captureRaceForecast(s,date,'2026-12-04');
 assert.ok(saved.snapshot);
 s.raceSnapshots=[saved.snapshot];
 s.profile.weeklyKm=80;
 assert.equal(captureRaceForecast(s,date,'2026-12-04').error,'A forecast for this race was already saved today.');
 assert.equal(raceForecastHistory(s,date)[0].baselineMinutes,saved.snapshot.baselineMinutes);
 s.logs['2026-12-04']={type:'run',sport:'run',distance:21.0975,minutes:120,benchmark:true,pain:0,rpe:9};
 assert.equal(raceForecastHistory(s,date)[0].actualMinutes,null);
 assert.equal(raceForecastHistory(s,'2026-12-05')[0].actualMinutes,120);
 s.logs['2026-12-04'].origin='strava';
 assert.equal(raceForecastHistory(s,'2026-12-05')[0].actualMinutes,null);
});

test('frozen predictions must beat the baseline that would be replaced across six results',async()=>{
 const {raceEvidence}=await import('../dist/race-snapshots.mjs');
 const rows=[],results=[];
 for(let i=1;i<=6;i++){
  const raceDate='2026-02-0'+i;
  rows.push({raceDate,goal:'hm',horizon:7,comparable:true,distanceKm:21.0975,baselineMethod:'race-volume-residual-1',baselineMinutes:120,personalMinutes:117});
  results.push({date:raceDate,distanceKm:21.0975,timeMinutes:116});
 }
 const match={date:'2026-03-01',goal:'hm',baselineMethod:'race-volume-residual-1'};
 assert.equal(raceEvidence(rows,results,match).passed,true);
 assert.equal(raceEvidence(rows,results,{...match,baselineMethod:'vdot'}).passed,false);
 results[0].timeMinutes=160;
 rows[0].personalMinutes=100;
 assert.equal(raceEvidence(rows,results,match).passed,false);
});
