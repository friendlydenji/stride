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
