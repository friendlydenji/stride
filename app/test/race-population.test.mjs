import test from 'node:test';import assert from 'node:assert/strict';
import {empiricalRacePrediction,RACE_MODELS} from '../dist/race-population.mjs';
import {forecastFor,trainingPaces,fitnessFor,runningVolumeFor,timeForDistance,vdotFromRace} from '../dist/vdot.mjs';
const date='2026-11-27',fixture=(goal='fm',km=32)=>({profile:{pace:7,weeklyKm:km,plan:{goal,weeks:16,race:{distanceKm:5,timeMinutes:25,date:'2026-11-01'}}},logs:{},extraLogs:{},checkins:{},restDays:{}});
test('learned parameters have independent runner evidence and beat pure VDOT for validated targets',()=>{for(const m of Object.values(RACE_MODELS)){assert.ok(m.enabled);assert.ok(m.trainRunners>200);assert.ok(m.test.runners>200);assert.ok(m.test.improved.mae<m.test.vdot.mae*.95);assert.ok(m.test.pairedRunnerBootstrapCI_minutes[0]>0);}});
test('marathon forecast uses actual learned correction and weekly volume, not plan duration',()=>{const s=fixture(),f=forecastFor(s,date),raw=timeForDistance(vdotFromRace(5,25),42.195);assert.ok(f.empirical.used);assert.ok(f.timeMinutes>raw);assert.equal(f.rawTimeMinutes,raw);assert.deepEqual(f.rangeMinutes,f.empirical.rangeMinutes);s.profile.plan.weeks=32;assert.equal(forecastFor(s,date).timeMinutes,f.timeMinutes);s.profile.weeklyKm=80;assert.ok(forecastFor(s,date).timeMinutes<f.timeMinutes);const p=trainingPaces(s,date);assert.ok(Math.abs((p.marathon.min+p.marathon.max)/2-forecastFor(s,date).pace)<1e-9);});
test('half-marathon uses its own validated model; shorter goals retain VDOT',()=>{const s=fixture('hm'),f=forecastFor(s,date);assert.ok(f.empirical.used);assert.equal(f.empirical.test.runners,254);s.profile.plan.goal='10k';const g=forecastFor(s,date);assert.equal(g.empirical.used,false);assert.equal(g.timeMinutes,g.rawTimeMinutes);});
test('low volume stays continuous and missing volume uses the constant correction',()=>{
 const s=fixture('fm',15);
 s.profile.plan.race={distanceKm:10,timeMinutes:50,date:'2026-11-01'};
 const at=km=>{s.profile.weeklyKm=km;return forecastFor(s,date);};
 assert.ok(at(5).timeMinutes>=at(15).timeMinutes);
 assert.ok(Math.abs(at(8.0467199).timeMinutes-at(8.04672).timeMinutes)<.001);
 assert.equal(at(200).timeMinutes,at(160).timeMinutes);
 assert.equal(at(null).empirical.method,'constant');
 assert.ok(at(null).timeMinutes>at(null).rawTimeMinutes);
 delete s.profile.plan.race;
 assert.equal(forecastFor(s,date).empirical.used,false);
 s.profile.plan.race={distanceKm:5,timeMinutes:25,date:'2025-01-01'};
 assert.equal(forecastFor(s,date).empirical.used,false);
 s.profile.plan.race={distanceKm:3,timeMinutes:12,date:'2026-11-01'};
 assert.equal(forecastFor(s,date).empirical.used,false);
});

test('a deload does not move the weekly median; future and API logs cannot count',()=>{
 const s=fixture();
 for(let i=1;i<=63;i++){
  const day=new Date(Date.parse(date+'T12:00:00Z')-i*86400000).toISOString().slice(0,10);
  if (i%7===1) s.logs[day]={origin:'user_file',type:'run',distance:i===1?42:60,minutes:300,rpe:4};
  else s.restDays[day]=true;
 }
 assert.equal(runningVolumeFor(s,date).weeklyKm,60);
 s.logs['2026-12-01']={origin:'manual',type:'run',distance:100};
 assert.equal(runningVolumeFor(s,date).weeklyKm,60);
 const [first,second]=Object.keys(s.logs);
 s.logs[first].origin='strava';
 assert.equal(runningVolumeFor(s,date).weeklyKm,60);
 s.logs[second].provenance={source:'strava_api'};
 assert.equal(runningVolumeFor(s,date).weeklyKm,32);
});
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

test('HM stops showing an interval at 100 km/week',()=>{
 const s=fixture('hm',99.9);
 assert.ok(forecastFor(s,date).rangeMinutes);
 s.profile.weeklyKm=100;
 const f=forecastFor(s,date);
 assert.ok(f.timeMinutes>0);
 assert.equal(f.rangeMinutes,null);
 assert.equal(f.empirical.rangeMinutes,null);
});

test('three distinct races can qualify across horizons and volume variants within one version',async()=>{
 const {raceEvidence,validateRaceSnapshots}=await import('../dist/race-snapshots.mjs');
 const rows=[4,9,14].map((horizon,i)=>{
  const raceDate=`2026-03-${String(16+i).padStart(2,'0')}`;
  const createdDate=new Date(Date.parse(raceDate)-horizon*86400000).toISOString().slice(0,10);
  return {createdDate,raceDate,goal:'hm',distanceKm:21.0975,horizon,comparable:true,personalMinutes:116,
   baselineMinutes:120,baselineMethod:i===0?'race-volume-residual-2:volume':'race-volume-residual-2',
   ...(i===0?{}:{baselineVariant:'constant'})};
 });
 assert.equal(validateRaceSnapshots(rows),null);
 const results=rows.map(row=>({date:row.raceDate,distanceKm:row.distanceKm,timeMinutes:116}));
 const options={date:'2026-04-01',goal:'hm',baselineMethod:'race-volume-residual-2'};
 assert.equal(raceEvidence(rows.slice(1),results,options).passed,false);
 assert.equal(raceEvidence(rows,results,options).passed,true);
 const duplicate={...rows[0],horizon:7,createdDate:'2026-03-09',personalMinutes:115};
 const evidence=raceEvidence([...rows,duplicate],results,options);
 assert.equal(evidence.races,3);
 assert.equal(evidence.rows[0].personalError,1);
 assert.equal(raceEvidence(rows,results,{...options,baselineMethod:'race-volume-residual-1'}).races,0);
});
