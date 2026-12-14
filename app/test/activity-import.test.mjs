import test from 'node:test';
import assert from 'node:assert/strict';
import {parseActivityFile,compareActivity,findActivityDuplicate,IMPORT_LIMITS} from '../dist/activity-import.mjs';
const gpx=(points,extra='')=>`<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1"><trk><name>Morning &amp; easy</name><type>Running</type>${extra}<trkseg>${points}</trkseg></trk></gpx>`;
const p=(lat,lon,time,ele=10,hr=130)=>`<trkpt lat="${lat}" lon="${lon}"><ele>${ele}</ele><time>${time}</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${hr}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>`;
test('GPX normalizes metric estimates and timezone without inventing moving time',()=>{const [a]=parseActivityFile(gpx(p(10,106,'2026-11-25T23:50:00Z')+p(10.01,106,'2026-11-26T00:10:00Z',15,140)),'run.gpx');assert.equal(a.date,'2026-11-26');assert.equal(a.startTime,'06:50');assert.equal(a.elapsedMinutes,20);assert.equal(a.movingMinutes,null);assert.ok(a.distanceKm>1.11&&a.distanceKm<1.12);assert.equal(a.elevationGain,5);assert.equal(a.averageHr,135);assert.equal(a.origin,'user_file');assert.equal(a.name,'Morning & easy');assert.equal(a.sport,'run');assert.ok(a.fingerprint);});
test('separate GPX segments are never bridged into spurious distance',()=>{const points=p(10,106,'2026-11-26T00:00:00Z')+p(10.001,106,'2026-11-26T00:01:00Z');const text=gpx(points).replace('</trk>','<trkseg>'+p(20,106,'2026-11-26T01:00:00Z')+p(20.001,106,'2026-11-26T01:01:00Z')+'</trkseg></trk>');const [a]=parseActivityFile(text,'segments.gpx');assert.ok(a.distanceKm>.22&&a.distanceKm<.23);assert.equal(a.elapsedMinutes,61);});
test('TCX reads namespaced laps and recorded duration without conflating it with moving time',()=>{const text=`<tcx:TrainingCenterDatabase xmlns:tcx="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><tcx:Activities><tcx:Activity Sport="Running"><tcx:Id>2026-11-26T00:00:00Z</tcx:Id><tcx:Lap StartTime="2026-11-26T00:00:00Z"><tcx:TotalTimeSeconds>600</tcx:TotalTimeSeconds><tcx:DistanceMeters>1500</tcx:DistanceMeters><tcx:AverageHeartRateBpm><tcx:Value>140</tcx:Value></tcx:AverageHeartRateBpm><tcx:Intensity>Active</tcx:Intensity></tcx:Lap><tcx:Lap StartTime="2026-11-26T00:10:00Z"><tcx:TotalTimeSeconds>120</tcx:TotalTimeSeconds><tcx:DistanceMeters>200</tcx:DistanceMeters><tcx:Intensity>Resting</tcx:Intensity></tcx:Lap></tcx:Activity></tcx:Activities></tcx:TrainingCenterDatabase>`;const [a]=parseActivityFile(text,'laps.tcx');assert.equal(a.distanceKm,1.7);assert.equal(a.timerMinutes,12);assert.equal(a.elapsedMinutes,12);assert.equal(a.movingMinutes,null);assert.equal(a.averageHr,140);assert.equal(a.laps.length,2);assert.equal(a.laps[1].intensity,'resting');assert.equal(a.laps[0].pace,10/1.5);});
test('CSV handles quoted Strava names, duplicate detailed distance and seconds',()=>{const text='Activity ID,Activity Date,Activity Name,Activity Type,Elapsed Time,Distance,Moving Time,Distance,Average Heart Rate\n123,"Nov 26, 2026, 6:00:00 AM","Easy, with strides",Run,1800,5.00,1700,5000,142';const [a]=parseActivityFile(text,'activities.csv');assert.equal(a.source,'Strava CSV export');assert.equal(a.distanceKm,5);assert.equal(a.elapsedMinutes,30);assert.equal(a.movingMinutes,28.3333);assert.equal(a.name,'Easy, with strides');assert.equal(a.sourceActivityId,'123');assert.equal(a.startTime,'06:00');assert.equal(a.origin,'user_file');});
test('generic CSV requires units and supports miles/clock duration with explicit dates',()=>{const [a]=parseActivityFile('date,name,sport,distance_miles,duration\n2026-11-26,Park loop,Run,3.106855,00:30:00','other.csv');assert.ok(Math.abs(a.distanceKm-5)<.0001);assert.equal(a.elapsedMinutes,30);assert.equal(a.startTime,null);assert.throws(()=>parseActivityFile('date,distance,duration\n2026-11-26,5,30','bad.csv'),/no units/);assert.throws(()=>parseActivityFile('date,distance_km,duration\n2026-11-26,5,30','bad.csv'),/explicit units/);});
test('invalid data, unsafe XML and unsupported/binary formats fail clearly',()=>{assert.throws(()=>parseActivityFile(gpx(p(100,106,'2026-11-26T00:00:00Z')),'bad.gpx'),/Latitude/);assert.throws(()=>parseActivityFile(gpx(p(10,106,'2026-02-30T00:00:00Z')),'bad.gpx'),/invalid/);assert.throws(()=>parseActivityFile('<!DOCTYPE gpx [<!ENTITY x SYSTEM "file:///etc/passwd">]><gpx/>','x.gpx'),/DTD/);assert.throws(()=>parseActivityFile('<gpx><trk></gpx>','x.gpx'),/mismatched/);assert.throws(()=>parseActivityFile('binary','run.fit'),/FIT/);assert.throws(()=>parseActivityFile('x'.repeat(IMPORT_LIMITS.bytes+1),'large.csv'),/20 MB/);assert.throws(()=>parseActivityFile('date,distance_km,moving_minutes,elapsed_minutes\n2026-11-26,5,40,30','x.csv'),/greater than/);assert.throws(()=>parseActivityFile('date,distance_km,duration_minutes\n2026-11-26,-5,30','x.csv'),/supported range/);assert.throws(()=>parseActivityFile('date,distance_km,duration_minutes\n11/26/2026,5,30','x.csv'),/ISO date/);});
test('fingerprint duplicate detection never mutates input state or imported activity',()=>{const [a]=parseActivityFile('date,sport,distance_km,duration_minutes\n2026-11-26,Run,5,30','one.csv'),state={logs:{},extraLogs:{a:{date:a.date,origin:'user_file',importFingerprint:a.fingerprint}}},before=JSON.stringify(state);assert.equal(findActivityDuplicate(state,a).id,'a');assert.equal(JSON.stringify(state),before);assert.equal(findActivityDuplicate({logs:{}},a),null);assert.equal(a.fingerprint,parseActivityFile('date,sport,distance_km,duration_minutes\n2026-11-26,Run,5,30','different-filename.csv')[0].fingerprint);});
test('steady review compares duration/pace, but never scores overall interval or trail pace',()=>{const a={type:'run',sport:'run',distanceKm:5,movingMinutes:30,elapsedMinutes:32,laps:[]},plan={type:'run',runKind:'easy',minutes:30},r=compareActivity(a,{kind:'easy',total:30,targetDistanceKm:5,paceRange:{min:5.8,max:6.4}},plan);assert.equal(r.status,'on_target');assert.equal(r.paceInRange,true);assert.equal(r.durationRatio,1);assert.equal(r.distanceRatio,1);const interval=compareActivity(a,{kind:'interval',total:30,paceRange:{min:4,max:4.2}}, {...plan,runKind:'interval'});assert.equal(interval.paceInRange,null);assert.equal(interval.lapComparison.length,0);assert.equal(interval.status,'review');assert.match(interval.summary,/unverified/);assert.match(interval.limitations.join(' '),/Whole-run average/);const trail=compareActivity({...a,sport:'trail'},{kind:'easy',total:30,paceRange:{min:4,max:4.2}},plan);assert.equal(trail.paceInRange,null);assert.match(trail.limitations.join(' '),/Trail/);assert.equal(compareActivity({...a,movingMinutes:45},{total:30},plan).status,'above_target');});
test('quality laps are compared only when an explicit segment structure and durations match',()=>{const a={type:'run',sport:'run',distanceKm:3,movingMinutes:20,elapsedMinutes:20,laps:[{minutes:5,pace:5},{minutes:5,pace:8}]},prescription={kind:'interval',total:20,segments:[{role:'work',minutes:5,paceRange:{min:4.8,max:5.2}},{role:'recovery',minutes:5,paceRange:{min:7,max:9}}]},plan={type:'run',runKind:'interval'};assert.equal(compareActivity(a,prescription,plan).lapComparison[0].paceInRange,true);assert.equal(compareActivity({...a,laps:[{minutes:1,pace:5},{minutes:9,pace:8}]},prescription,plan).lapComparison.length,0);});

test('marathon work with warm-up/cool-down is not scored using whole-run average, and hilly laps stay unscored',()=>{
 const plan={type:'run',runKind:'marathon',minutes:40},a={type:'run',sport:'run',distanceKm:6,movingMinutes:40,elapsedMinutes:40,laps:[]},prescription={kind:'marathon',total:40,paceRange:{min:5.8,max:6.2},blocks:[{role:'warmup',minutes:10,paceRange:{min:7,max:8}},{role:'work',minutes:20,reps:1,workMinutes:20,recoveryMinutes:0,paceRange:{min:5.8,max:6.2}},{role:'cooldown',minutes:10,paceRange:{min:7,max:8}}]};
 const whole=compareActivity(a,prescription,plan);assert.equal(whole.paceInRange,null);assert.equal(whole.status,'review');assert.match(whole.summary,/unverified/);
 const matched={...a,laps:[{minutes:10,pace:7.5},{minutes:20,pace:6},{minutes:10,pace:7.5}]};assert.equal(compareActivity(matched,prescription,plan).lapComparison.length,3);assert.equal(compareActivity(matched,prescription,plan).status,'on_target');
 for(const terrain of [{sport:'trail'},{elevationGain:600}]){const result=compareActivity({...matched,...terrain},prescription,plan);assert.equal(result.paceInRange,null);assert.equal(result.lapComparison.length,0);assert.equal(result.status,'review');assert.match(result.limitations.join(' '),/Lap pace adherence is not scored/);}
});

import {performance} from 'node:perf_hooks';
import {longRecording,recordingXml,treadmillRecording} from './fixtures/track-helpers.mjs';

// Diagnostics report elapsed parse/analysis and heap change on the running host, without a timing assertion.
for(const format of ['gpx','tcx'])test(`12 hours at 1 Hz fit in a ${format.toUpperCase()} import`,t=>{
 const xml=recordingXml(longRecording(),format);
 const start=performance.now(),heap=process.memoryUsage().heapUsed;
 const [activity]=parseActivityFile(xml,`long.${format}`,{hrMax:190});
 t.diagnostic(`${Math.round(performance.now()-start)} ms; heap change ${((process.memoryUsage().heapUsed-heap)/1024**2).toFixed(1)} MiB`);
 assert.ok(activity.analysis);
 assert.equal(Math.round(activity.elapsedMinutes),720);
 assert.ok(Buffer.byteLength(JSON.stringify(activity.analysis))<=8192);
});

test('point cap, unsupported XML entity and all analysis status branches are explicit',()=>{
 const point='<trkpt lat="10" lon="106"/>';
 assert.throws(()=>parseActivityFile(gpx(point.repeat(60001)),'run.gpx'),/60,001.*60,000/);
 assert.throws(()=>parseActivityFile(gpx(point).replace('Morning &amp; easy','&custom;'),'bad.gpx'),/unsupported entity/);
 const [csv]=parseActivityFile('date,distance_km,duration_minutes\n2026-11-26,5,30','run.csv');
 assert.match(csv.analysisStatus.reason,/totals only/);
 const read=rows=>parseActivityFile(recordingXml(rows,'tcx'),'run.tcx')[0].analysisStatus.reason;
 assert.match(read(longRecording(90).map(p=>({...p,ms:null}))),/No track timestamps/);
 assert.match(read(Array.from({length:90},(_,i)=>({ms:Date.UTC(2026,11,1)+i*1000}))),/no coordinates or cumulative distance/);
 assert.match(read(longRecording(59)),/fewer than 60 points/);
 assert.match(read(longRecording(100).map((p,i)=>i<75?p:{...p,ms:null})),/Fewer than 80%/);
});

test('verified archive elevation loss and maximum HR columns are read; indoor GPX and TCX both analyze',()=>{
 const text='Activity ID,Activity Date,Activity Type,Elapsed Time,Distance,Distance,Elevation Gain,Elevation Loss,Max Heart Rate\n1,2026-12-01,TrailRun,1200,5,5000,240,270,186';
 const [activity]=parseActivityFile(text,'activities.csv');
 assert.equal(activity.elevationGain,240);
 assert.equal(activity.elevationLoss,270);
 assert.equal(activity.peakHr,186);
 for(const format of ['gpx','tcx']){
  const [indoor]=parseActivityFile(recordingXml(treadmillRecording(),format,{sport:'Treadmill'}),`indoor.${format}`,{hrMax:190});
  assert.equal(indoor.analysis.context,'treadmill');
  assert.equal(indoor.analysis.kind,'interval');
  assert.equal(indoor.analysis.terrain,null);
  assert.equal(indoor.analysis.effort.available,true);
 }
});

test('distance totals bridge missing measurements within a segment and remain separate from analysis coverage',()=>{
 const points=longRecording(401,()=>({speed:2.5,hr:140}),{indoor:true});
 for(const step of [2,10]){
  const rows=points.map((point,i)=>i%step===1?{...point,distance:null}:point);
  const [run]=parseActivityFile(recordingXml(rows,'tcx',{sport:'Treadmill'}),'partial.tcx');
  assert.equal(run.distanceKm,1);
  if(step===2)assert.match(run.analysisStatus.reason,/Fewer than 80%/);
  else assert.equal(run.analysis.splits.reduce((sum,s)=>sum+s.km,0),1);
 }
 const [generic]=parseActivityFile('date,distance_km,duration_minutes,max_heart_rate\n2026-12-01,5,25,193','peak.csv');
 assert.equal(generic.peakHr,193);
});
