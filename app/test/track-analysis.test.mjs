import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeTrack,compactAnalysis} from '../dist/track-analysis.mjs';
import {activitySplits} from '../dist/splits.mjs';
import {parseActivityFile} from '../dist/activity-import.mjs';
import {classifyActivity,hrMaxFor,suggestedRunKind} from '../dist/activity-role.mjs';
import {initialState,validateBackup,ensureProgram} from '../dist/engine.mjs';
import {pointsFor,gpxFor} from './fixtures/track-helpers.mjs';
const HRMAX=182,START=Date.parse('2026-12-01T10:00:00Z');

test('interval: three fast repetitions are found and the walking recoveries are reported',()=>{
 const r=analyzeTrack(pointsFor('interval'),{hrMax:HRMAX});
 assert.equal(r.kind,'interval');assert.equal(r.confidence,'high');assert.equal(r.reps.length,3);
 for(const rep of r.reps){assert.ok(rep.seconds>=100&&rep.seconds<=180);assert.match(rep.pace,/^(4:[3-5]\d|5:0[0-5])$/);}
 assert.ok(r.summary.walkMin>18,'recoveries and cool-down are walking');assert.ok(r.summary.walks.length>=4);
});
test('interval is recognised without a known max heart rate',()=>{assert.equal(analyzeTrack(pointsFor('interval')).kind,'interval');});

test('tempo needs max heart rate: with it the sustained effort is found, without it the result is honest about being unsure',()=>{
 const withHr=analyzeTrack(pointsFor('tempo'),{hrMax:HRMAX});
 assert.equal(withHr.kind,'tempo');assert.equal(withHr.reps.length,0);assert.ok(withHr.summary.walks.length>=2,'tempo has several walking breaks');
 const without=analyzeTrack(pointsFor('tempo'));assert.equal(without.kind,'easy');assert.equal(without.confidence,'low');assert.match(without.why,/max heart rate/i);
});

test('long run: walking breaks do not stop it counting as a long session',()=>{
 const r=analyzeTrack(pointsFor('long'),{hrMax:HRMAX,longMinutes:60});
 assert.equal(r.kind,'long');assert.ok(r.summary.walks.length>=4);assert.ok(r.summary.movingMin>=58);
 assert.equal(analyzeTrack(pointsFor('long'),{hrMax:HRMAX,longMinutes:90}).kind,'easy','a 60-minute run is not long when the reference is 90');
});

test('easy: steady 8-minute pace is running, not walking; standing at the start is stopped time',()=>{
 const r=analyzeTrack(pointsFor('easy'),{hrMax:HRMAX,longMinutes:60});
 assert.equal(r.kind,'easy');assert.ok(r.summary.walkMin<3,'cadence ~85 at 8:10/km must not be counted as walking');assert.ok(r.summary.stoppedMin>=2);assert.match(r.summary.avgRunPace,/^8:/);
});

test('walking is told apart by cadence when pace overlaps with slow running',()=>{
 const slowRun=[],walk=[];let lat=0,t=START;
 for(let i=0;i<300;i++){lat+=1.9/111320;t+=1000;slowRun.push({ms:t,lat,lon:0,hr:150,cad:85});}
 const r=analyzeTrack(slowRun);assert.equal(r.summary.walkMin,0);
 lat=0;t=START;for(let i=0;i<300;i++){lat+=1.5/111320;t+=1000;walk.push({ms:t,lat,lon:0,hr:110,cad:60});}
 assert.ok(analyzeTrack(walk).summary.walkMin>4.5);
});

test('unusable tracks return null instead of guessing',()=>{
 assert.equal(analyzeTrack(pointsFor('easy').slice(0,20)),null);
 const bad=pointsFor('easy');[bad[100],bad[101]]=[bad[101],bad[100]];assert.equal(analyzeTrack(bad),null);
});

test('stored analysis contains no coordinates or per-point data',()=>{
 const c=compactAnalysis(analyzeTrack(pointsFor('interval'),{hrMax:HRMAX})),text=JSON.stringify(c);
 assert.equal(c.kind,'interval');assert.ok(Buffer.byteLength(text)<=8192);assert.doesNotMatch(text,/lat|lon|segments/);assert.ok(c.peakHr>=175);
});

test('GPX import attaches the analysis, keeps moving time unchanged and passes the max heart rate through',()=>{
 const text=gpxFor('interval','2026-12-02T10:00:00Z');
 const [a]=parseActivityFile(text,'interval.gpx',{hrMax:HRMAX,longMinutes:60});
 assert.equal(a.analysis.kind,'interval');assert.equal(a.analysis.reps.length,3);assert.equal(a.movingMinutes,null,'analysis must not invent moving time');
 assert.equal(a.date,'2026-12-02');assert.equal(a.analysis.walks[0].clock.length,5);
 const [b]=parseActivityFile(gpxFor('tempo','2026-12-02T10:00:00Z'),'tempo.gpx');assert.equal(b.analysis.kind,'easy');assert.equal(b.analysis.confidence,'low');
 const [c]=parseActivityFile(gpxFor('tempo','2026-12-02T10:00:00Z'),'tempo.gpx',{hrMax:HRMAX});assert.equal(c.analysis.kind,'tempo');
 assert.equal(a.fingerprint,parseActivityFile(text,'interval.gpx')[0].fingerprint,'analysis options must not change duplicate detection');
});

test('a file without cadence, heart rate or timestamps still imports; analysis is simply absent or speed-only',()=>{
 const noTime=`<?xml version="1.0"?><gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg><trkpt lat="10" lon="106"/><trkpt lat="10.001" lon="106"/></trkseg></trk></gpx>`;
 assert.equal(parseActivityFile(noTime,'route.gpx')[0].analysis,null);
});

function state(profile={}){const s=initialState('2026-12-01');s.onboarded=true;Object.assign(s.profile,{height:170,weight:65,pace:6,weeklyKm:25,weeklyRuns:3,experience:'regular',time:'06:30'},profile);ensureProgram(s);return s;}
const entry=(analysis,extra={})=>({date:'2026-12-02',id:'x',log:{origin:'user_file',type:'run',minutes:40,rpe:5,sport:'run',actualRole:'auto',importedActivity:{analysis},...extra}});

test('role "Detect automatically" uses the track analysis; the user and RPE still have the last word',()=>{
 const s=state(),mk=kind=>({kind,confidence:'medium',why:'because'});
 assert.deepEqual([classifyActivity(s,entry(mk('interval'))).role,classifyActivity(s,entry(mk('tempo'))).role,classifyActivity(s,entry(mk('long'))).role,classifyActivity(s,entry(mk('easy'))).role],['quality','quality','long','easy']);
 assert.match(classifyActivity(s,entry(mk('interval'))).method,/Track analysis/);
 assert.equal(classifyActivity(s,entry(mk('interval'),{actualRole:'easy'})).role,'easy','a role confirmed by the user wins');
 assert.equal(classifyActivity(s,entry({kind:'easy',confidence:'low',why:''},{rpe:8,minutes:40})).role,'quality','an unsure easy result falls back to the previous rules');
 assert.equal(classifyActivity(s,entry(mk('easy'),{rpe:8,minutes:40})).role,'quality','a self-reported hard effort is not overruled by a speed pattern');
 assert.equal(classifyActivity(s,entry(null)).method,'Initial rules');
});
test('max heart rate comes only from the profile and is range-checked',()=>{
 assert.equal(hrMaxFor(state({maxHr:182})),182);assert.equal(hrMaxFor(state()),null);assert.equal(hrMaxFor(state({maxHr:300})),null);assert.equal(hrMaxFor(state({maxHr:'abc'})),null);
 assert.equal(suggestedRunKind({kind:'tempo',confidence:'medium'}),'tempo');assert.equal(suggestedRunKind({kind:'easy',confidence:'low'}),null);assert.equal(suggestedRunKind(null),null);
});
test('backups accept an optional valid max heart rate and reject nonsense',()=>{
 assert.equal(validateBackup(state({maxHr:182})),null);assert.equal(validateBackup(state()),null);
 assert.match(validateBackup(state({maxHr:300}))||'',/profile/i);assert.match(validateBackup(state({maxHr:90}))||'',/profile/i);
});

test('effort metrics ride along in the compact analysis: zones, TRIMP and a reason when max heart rate is missing',()=>{
 const tempo=compactAnalysis(analyzeTrack(pointsFor('tempo'),{hrMax:HRMAX,longMinutes:60})).effort;
 assert.equal(tempo.available,true);assert.ok(tempo.zones.minutes[4]>25,'a tempo run is mostly zone 5');assert.ok(tempo.trimp>100);
 assert.equal(tempo.efficiency.driftReason,null);assert.ok(Number.isFinite(tempo.efficiency.driftPct));
 assert.ok(tempo.runningIndex.value>10&&tempo.runningIndex.value<80);
 const interval=compactAnalysis(analyzeTrack(pointsFor('interval'),{hrMax:HRMAX})).effort;
 assert.match(interval.efficiency.driftReason,/interval/i);assert.equal(interval.runningIndex,null);
 const none=compactAnalysis(analyzeTrack(pointsFor('easy'))).effort;
 assert.equal(none.available,false);assert.match(none.reason,/max heart rate/i);
 assert.ok(JSON.stringify(compactAnalysis(analyzeTrack(pointsFor('long'),{hrMax:HRMAX}))).length<=8192,'stays compact');
});
test('an imported GPX stores effort and reads terrain from recorded altitude with a dead band',()=>{
 const flat=gpxFor('long','2026-12-02T10:00:00Z');
 const [a]=parseActivityFile(flat,'long.gpx',{hrMax:HRMAX,longMinutes:60});
 assert.equal(a.analysis.effort.available,true);assert.equal(a.analysis.effort.efficiency.driftReason,null,'constant altitude is not hilly');
 let n=0;const hilly=flat.replace(/<ele>3<\/ele>/g,()=>`<ele>${(n++*.2).toFixed(1)}</ele>`);
 const [b]=parseActivityFile(hilly,'long.gpx',{hrMax:HRMAX,longMinutes:60});
 assert.match(b.analysis.effort.efficiency.driftReason,/hilly/i);
 let k=0;const noisy=flat.replace(/<ele>3<\/ele>/g,()=>`<ele>${(k++%2?4:2)}</ele>`);
 assert.equal(parseActivityFile(noisy,'long.gpx',{hrMax:HRMAX,longMinutes:60})[0].analysis.effort.efficiency.driftReason,null,'1 m altitude jitter stays under the 3 m dead band');
 assert.equal(a.fingerprint,parseActivityFile(flat,'long.gpx')[0].fingerprint,'effort must not change duplicate detection');
});

import {longRecording,runwalkRecording,strollerRecording,jitterRecording} from './fixtures/track-helpers.mjs';

test('run-walk and stroller contexts remove the walking-break list without dropping moving time',()=>{
 for(const [context,generator] of [['runwalk',runwalkRecording],['stroller',strollerRecording]]){
  const points=generator(),road=analyzeTrack(points),chosen=analyzeTrack(points,{context});
  assert.ok(road.summary.walks.length);
  assert.ok(chosen.summary.walkMin>0);
  assert.deepEqual(chosen.summary.walks,[]);
  assert.equal(chosen.summary.movingMin,road.summary.movingMin);
 }
});

test('synthetic long and GPS jitter fixtures provide consistent time and distance',()=>{
 const points=longRecording(121);
 assert.equal(points.at(-1).ms-points[0].ms,120000);
 const result=analyzeTrack(jitterRecording(),{context:'trail'});
 assert.ok(result.splits[0].km===1);
 assert.equal(result.terrain.gain,0);
 assert.equal(result.terrain.loss,0);
});

test('sparse heart rate stays missing in coverage and sensitivity matches full reanalysis',()=>{
 const rows=longRecording(701,i=>({speed:2.5,hr:i%2===0?142:160}));
 const sparse=rows.map((p,i)=>i%30===0?p:{...p,hr:null});
 assert.equal(analyzeTrack(sparse,{hrMax:190}).effort.available,false);
 const run=analyzeTrack(rows,{hrMax:190});
 for(const sensitivity of run.effort.sensitivity){
  const expected=analyzeTrack(rows,{hrMax:sensitivity.hrMax}).effort;
  assert.deepEqual(sensitivity.zones,expected.zones.minutes);
  assert.equal(sensitivity.index,expected.runningIndex?.value??null);
 }
});

test('a high-distance trail analysis preserves its kilometre splits within the size target',()=>{
 const points=longRecording(36_001,i=>({speed:4,cad:84,hr:147,ele:20+10*Math.sin(i/120)}));
 const full=analyzeTrack(points,{context:'trail',hrMax:190});
 const compact=compactAnalysis(full);
 assert.ok(Buffer.byteLength(JSON.stringify(compact))<=8192);
 assert.equal(activitySplits(compact).length,full.splits.length);
 assert.equal(activitySplits(compact).reduce((n,s)=>n+s.km,0),144);
});
