import {readFileSync} from 'node:fs';

// Speed / cadence / heart-rate profiles of four real recordings (easy, interval, tempo, long), 10 s buckets, no coordinates.
const PROFILES=JSON.parse(readFileSync(new URL('./run-profiles.json',import.meta.url),'utf8'));
const START=Date.parse('2026-12-01T10:00:00Z');
export function pointsFor(name){
 const pts=[];let lat=10,t=START;
 for(const [speed,cad,hr] of PROFILES[name])for(let k=0;k<10;k++){lat+=speed/111320;t+=1000;pts.push({ms:t,lat,lon:106,hr,cad});}
 return pts;
}
export function gpxFor(name,startIso){
 const body=pointsFor(name).map(p=>`<trkpt lat="${p.lat.toFixed(7)}" lon="${p.lon}"><ele>3</ele><time>${new Date(p.ms-START+Date.parse(startIso)).toISOString()}</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${p.hr}</gpxtpx:hr><gpxtpx:cad>${p.cad}</gpxtpx:cad></gpxtpx:TrackPointExtension></extensions></trkpt>`).join('');
 return `<?xml version="1.0"?><gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1"><trk><name>Outdoor run</name><type>running</type><trkseg>${body}</trkseg></trk></gpx>`;
}

export function longRecording(length=43_200,sample=()=>({speed:2.5,cad:86,hr:145,ele:20}),{indoor=false}={}) {
 let distance=0;
 return Array.from({length},(_,i)=>{
  const {speed,...measurements}=sample(i);
  if(i)distance+=speed;
  return {ms:START+i*1000,...measurements,...(indoor?{distance}:{lat:10+distance/111194.92664455874,lon:106})};
 });
}

export function treadmillRecording() {
 return longRecording(1680,i=>({
  speed:[300,680,1060].some(start=>i>=start&&i<start+120)?3.8:2.2,hr:154,cad:86
 }),{indoor:true});
}

export function trailRecording() {
 return longRecording(801,i=>({
  speed:i<400?1.35:2.55,cad:i<400?60:85,hr:i<400?155:140,
  ele:100+Math.min(i,800-i)*.15+[0,.7,-.4,.3,-.6][i%5]
 }));
}

export function runwalkRecording() {
 return longRecording(440,i=>({speed:i%110<80?2.4:1.15,cad:i%110<80?83:58,hr:145}));
}

export function strollerRecording() {
 return longRecording(380,i=>({speed:i>=150&&i<205?1.3:2,cad:i>=150&&i<205?64:75,hr:142}));
}

export function jitterRecording() {
 return longRecording(800,i=>({speed:2.5,cad:85,hr:145,ele:100+[0,.7,-.4,.3,-.6][i%5]}))
  .map((p,i)=>({...p,lon:p.lon+[0,.000003,-.000003][i%3]}));
}

export function recordingXml(points,format,{sport='Running',name='Synthetic recording'}={}) {
 const escape=text=>text.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
 const field=(tag,value)=>value==null?'':`<${tag}>${value}</${tag}>`;
 if(format==='gpx'){
  const track=points.map(p=>`<trkpt${p.lat==null?'':` lat="${p.lat}" lon="${p.lon}"`}>${field('time',p.ms==null?null:new Date(p.ms).toISOString())}${field('ele',p.ele)}<extensions>${field('hr',p.hr)}${field('cad',p.cad)}${field('distance',p.distance)}</extensions></trkpt>`).join('');
  return `<gpx><trk><name>${escape(name)}</name><type>${sport}</type><trkseg>${track}</trkseg></trk></gpx>`;
 }
 const track=points.map(p=>`<Trackpoint>${field('Time',p.ms==null?null:new Date(p.ms).toISOString())}${p.lat==null?'':`<Position>${field('LatitudeDegrees',p.lat)}${field('LongitudeDegrees',p.lon)}</Position>`}${field('AltitudeMeters',p.ele)}${field('DistanceMeters',p.distance)}${p.hr==null?'':`<HeartRateBpm>${field('Value',p.hr)}</HeartRateBpm>`}${field('RunCadence',p.cad)}</Trackpoint>`).join('');
 return `<TrainingCenterDatabase><Activities><Activity Sport="${sport}"><Id>${new Date(points[0]?.ms??START).toISOString()}</Id><Lap><Track>${track}</Track></Lap></Activity></Activities></TrainingCenterDatabase>`;
}
