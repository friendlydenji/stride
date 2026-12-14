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

test('one completed race adjusts the population estimate without needing a personal candidate',async()=>{
 const {captureRaceForecast}=await import('../dist/vdot.mjs');
 const s=fixture('fm',40), current='2026-11-27';
 const before=forecastFor(s,current);
 assert.equal(before.personalMinutes,null);
 const {snapshot}=captureRaceForecast(s,'2026-11-10','2026-11-17');
 assert.equal(snapshot.personalMinutes,null);
 s.raceSnapshots=[snapshot];
 s.logs['2026-11-17']={type:'run',sport:'run',distance:42.195,minutes:snapshot.baselineMinutes*1.1,benchmark:true,pain:0,rpe:9};
 // Use a newer shorter benchmark for the next prediction.
 s.profile.plan.race.date='2026-11-23';
 const after=forecastFor(s,current);
 const factor=Math.exp(Math.log(1.1)/13);
 assert.ok(after.empirical.used);
 assert.equal(after.personalEvidence.races,1);
 assert.equal(after.baselineMinutes,before.baselineMinutes);
 assert.ok(Math.abs(after.timeMinutes-before.timeMinutes*factor)<1e-8);
 assert.match(after.rangeLabel,/Illustrative/);
 s.logs['2026-11-17'].savedAt='2026-11-28T00:00:00Z';
 assert.equal(forecastFor(s,current).timeMinutes,before.timeMinutes);
});

test('HM stops showing an interval at 100 km/week',()=>{
 const s=fixture('hm',99.9);
 assert.ok(forecastFor(s,date).rangeMinutes);
 s.profile.weeklyKm=100;
 const f=forecastFor(s,date);
 assert.ok(f.timeMinutes>0);
 assert.equal(f.rangeMinutes,null);
 assert.equal(f.empirical.rangeMinutes,null);
 delete s.profile.plan.race;
 const provisional=forecastFor(s,date);
 assert.equal(provisional.empirical.used,false);
 assert.ok(provisional.rangeMinutes);

});

test('saved baseline residuals pool across horizons and variants within one version',async()=>{
 const {raceEvidence,validateRaceSnapshots}=await import('../dist/race-snapshots.mjs');
 const rows=[4,9,14].map((horizon,i)=>{
  const raceDate=`2026-03-${String(16+i).padStart(2,'0')}`;
  const createdDate=new Date(Date.parse(raceDate)-horizon*86400000).toISOString().slice(0,10);
  return {createdDate,raceDate,goal:'hm',distanceKm:21.0975,horizon,comparable:true,personalMinutes:116,
   baselineMinutes:120,baselineMethod:i===0?'race-volume-residual-2:volume':'race-volume-residual-2',
   ...(i===0?{}:{baselineVariant:'constant'})};
 });
 assert.equal(validateRaceSnapshots(rows),null);
 const results=rows.map((row,i)=>({date:row.raceDate,distanceKm:row.distanceKm,timeMinutes:116+4*i}));
 const options={date:'2026-04-01',goal:'hm',baselineMethod:'race-volume-residual-2'};
 assert.equal(raceEvidence(rows.slice(1),results,options).races,2);
 assert.equal(raceEvidence(rows,results,options).races,3);
 const duplicate={...rows[0],horizon:7,createdDate:'2026-03-09',baselineMinutes:100,personalMinutes:null};
 const evidence=raceEvidence([...rows,duplicate],results,options);
 assert.equal(evidence.races,3);
 assert.ok(Math.abs(evidence.rows[0].logResidual-Math.log(1.16))<1e-12);
 assert.equal(raceEvidence(rows,results,{...options,baselineMethod:'race-volume-residual-1'}).races,0);
});


test('extreme deviations are clipped and pooled correction stays within five percent',async()=>{
 const {raceEvidence}=await import('../dist/race-snapshots.mjs');
 const snapshots=[], results=[];
 for(let day=1;day<=20;day++){
  const raceDate=`2026-03-${String(day).padStart(2,'0')}`;
  snapshots.push({raceDate,goal:'fm',distanceKm:42.195,horizon:7,comparable:true,baselineMethod:'race-volume-residual-2',baselineMinutes:200,personalMinutes:null});
  results.push({date:raceDate,distanceKm:42.195,timeMinutes:350});
 }
 const options={goal:'fm',date:'2026-04-01',baselineMethod:'race-volume-residual-2'};
 assert.equal(raceEvidence(snapshots,results,options).factor,1.05);
 assert.equal(raceEvidence(snapshots,[],options).factor,1);
});
