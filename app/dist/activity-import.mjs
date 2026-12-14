// User-selected files are parsed locally. No provider API or network access is used.
import {analyzeTrack,compactAnalysis,TRACK_SAMPLE_MINIMUM,MIN_USABLE_SHARE} from './track-analysis.mjs?v=0.12.0';
import {trackDistance,hasCoordinates} from './track-distance.mjs?v=0.12.0';
import {elevationTrack} from './trail-analysis.mjs?v=0.12.0';
export const IMPORT_LIMITS=Object.freeze({bytes:20*1024*1024,points:60000,activities:1000,laps:2000});
const MAX_XML_NODES=150000;
const reviewTracks=new WeakMap();
import {contextFor} from './activity-scope.mjs?v=0.12.0';
export {ACTIVITY_CONTEXTS,contextFor} from './activity-scope.mjs?v=0.12.0';
export function applyActivityContext(activity,{sport=activity.sport,context=contextFor(sport),...options}={}) {
 const track=reviewTracks.get(activity);
 return {...activity,sport,activityContext:context,...(track?analysisFor(track,{sport,context,...options}):{})};
}
const fail=message=>{throw new Error(message);};
const present=v=>v!==null&&v!==undefined&&String(v).trim()!=='';
const round=(n,d=4)=>n==null?null:Math.round(n*10**d)/10**d;
function number(value,label,{min=0,max=Infinity}={}){if(!present(value))return null;const s=String(value).trim();if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s))fail(`${label} is not a valid number. Use a decimal point and explicit units.`);const n=Number(s);if(!Number.isFinite(n)||n<min||n>max)fail(`${label} is outside the supported range.`);return n;}
function calendarDate(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const y=+value.slice(0,4),m=+value.slice(5,7),d=+value.slice(8,10);if(y<1900||y>2100||m<1||m>12||d<1||d>31)return false;return new Date(Date.UTC(y,m-1,d)).toISOString().slice(0,10)===value;}
const MONTHS={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};
function timestamp(value,label='Activity date'){
 if(!present(value))return {date:null,startTime:null,startIso:null,millis:null};
 let s=String(value).trim(),month=s.match(/^([A-Za-z]{3})\s+(\d{1,2}),?\s+(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM))?$/i);
 if(month){const m=MONTHS[month[1].toLowerCase()];if(!m)fail(`${label} has an unsupported month.`);let h=month[4]==null?null:+month[4];if(h!=null){if(h<1||h>12)fail(`${label} has an invalid time.`);h=h%12+(month[7].toUpperCase()==='PM'?12:0);}s=`${month[3]}-${String(m).padStart(2,'0')}-${month[2].padStart(2,'0')}${h==null?'':`T${String(h).padStart(2,'0')}:${month[5]}:${month[6]||'00'}`}`;}
 const match=s.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:?\d{2})?)?$/i);
 if(!match||!calendarDate(match[1])||match[2]!=null&&(+match[2]>23||+match[3]>59||+(match[4]||0)>59))fail(`${label} is invalid. Use an ISO date or a Strava English export date.`);
 const date=match[1],time=match[2]==null?null:`${match[2]}:${match[3]}`,zone=match[6];
 if(zone){if(zone!=='Z'&&zone!=='z'){const z=zone.replace(':','');if(+z.slice(1,3)>14||+z.slice(3)>59||+z.slice(1,3)===14&&+z.slice(3)!==0)fail(`${label} has an invalid timezone.`);}const iso=`${date}T${match[2]}:${match[3]}:${match[4]||'00'}${match[5]?'.'+match[5]:''}${zone.toUpperCase()}`,millis=Date.parse(iso);if(!Number.isFinite(millis))fail(`${label} is invalid.`);const local=new Date(millis+7*3600000).toISOString();return {date:local.slice(0,10),startTime:local.slice(11,16),startIso:new Date(millis).toISOString(),millis};}
 return {date,startTime:time,startIso:null,millis:time?Date.parse(`${date}T${time}:${match[4]||'00'}+07:00`):null};
}
function decode(value){if(/&(?!(?:#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);)/i.test(value))fail('The XML file contains an unsupported entity.');return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(all,key)=>{const named={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};if(key[0]!=='#')return named[key.toLowerCase()];const n=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));if(n<=0||n>0x10ffff||n>=0xd800&&n<=0xdfff)fail('The XML file contains an invalid character entity.');return String.fromCodePoint(n);}).replace(/&(?!(?:#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);)/gi,'&');}
function xml(text){
 if(/<!\s*(?:DOCTYPE|ENTITY)/i.test(text))fail('DTD and entity declarations are not supported. Export a plain GPX or TCX file.');
 const root={name:'root',children:[],text:'',attrs:{}},stack=[root];let cursor=0,nodes=0,points=0,pointRoot=null;
 const compact=node=>{
  node.point=pointRecord(node);
  nodes-=node.pointNodes;
  delete node.pointNodes;
  delete node.attrs;
  delete node.full;
  delete node.text;
  node.children.length=0;
  pointRoot=null;
 };
 const token=/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<[^>]*>|[^<]+/g;let m;
 while((m=token.exec(text))){if(m.index!==cursor)fail('The XML file is malformed.');cursor=token.lastIndex;const t=m[0],parent=stack.at(-1);
  if(t.startsWith('<!--')||t.startsWith('<?'))continue;
  if(t.startsWith('<![CDATA[')){parent.text+=t.slice(9,-3);continue;}
  if(t[0]!=='<'){if(/&(?!(?:#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);)/i.test(t))fail('The XML file contains an unsupported entity.');parent.text+=decode(t);continue;}
  if(t.startsWith('</')){const name=t.slice(2,-1).trim().toLowerCase();if(stack.length===1||stack.at(-1).full!==name)fail('The XML file has mismatched tags.');const closed=stack.pop();if(closed===pointRoot)compact(closed);continue;}
  const open=t.match(/^<([A-Za-z_][\w.:-]*)([\s\S]*?)(\/?)>$/);if(!open)fail('The XML file contains an unsupported declaration.');
  const full=open[1].toLowerCase(),attrs={},attrText=open[2];let last=0,am;const attr=/([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  while((am=attr.exec(attrText))){if(attrText.slice(last,am.index).trim())fail('The XML file has invalid attributes.');const key=am[1].toLowerCase().split(':').at(-1);if(Object.hasOwn(attrs,key)&&key!=='xmlns')fail('The XML file has duplicate attributes.');attrs[key]=decode(am[2]??am[3]);last=attr.lastIndex;}if(attrText.slice(last).trim())fail('The XML file has invalid attributes.');
  if(++nodes>MAX_XML_NODES||stack.length>32)fail('The XML file is too complex. Export a smaller activity.');
  const node={name:full.split(':').at(-1),full,attrs,children:[],text:''};parent.children.push(node);
  if (!pointRoot && (node.name==='trkpt' && parent.name==='trkseg' || node.name==='trackpoint' && parent.name==='track')) {
   if (++points>IMPORT_LIMITS.points) fail(`This file contains ${points.toLocaleString('en-US')} track points; the limit is ${IMPORT_LIMITS.points.toLocaleString('en-US')}.`);
   pointRoot=node;node.pointNodes=0;
  }
  if(pointRoot)pointRoot.pointNodes++;
  if(!open[3])stack.push(node);else if(node===pointRoot)compact(node);
 }
 if(cursor!==text.length||stack.length!==1||root.children.length!==1||root.text.trim())fail('The XML file is malformed.');return root.children[0];
}
const children=(node,name)=>node.children.filter(n=>n.name===name);
function descendants(node,name){const out=[];function walk(n){for(const c of n.children){if(c.name===name)out.push(c);walk(c);}}walk(node);return out;}
const child=(node,name)=>children(node,name)[0];
const value=(node,name)=>child(node,name)?.text.trim()||null;
function sportFor(raw){const s=String(raw||'').toLowerCase().replace(/[ _-]/g,'');if(/trail/.test(s))return {type:'run',sport:'trail'};if(/run|jog|treadmill/.test(s))return {type:'run',sport:/treadmill|virtual/.test(s)?'treadmill':'run'};if(/cycl|bik|ride/.test(s))return {type:'cross',sport:'ride'};if(/hike|hiking/.test(s))return {type:'cross',sport:'hike'};if(/walk/.test(s))return {type:'cross',sport:'walk'};if(/strength|weight|calisthen/.test(s))return {type:'strength',sport:'strength'};return {type:'cross',sport:'other',sportUnconfirmed:true};}
function pointRecord(node) {
 const gpx=node.name==='trkpt';
 const position=gpx?node:child(node,'position');
 const lat=number(gpx?node.attrs.lat:position&&value(position,'latitudedegrees'),'Latitude',{min:-90,max:90});
 const lon=number(gpx?node.attrs.lon:position&&value(position,'longitudedegrees'),'Longitude',{min:-180,max:180});
 const distance=number(gpx?descendants(node,'distance')[0]?.text??descendants(node,'distancemeters')[0]?.text:
  value(node,'distancemeters'),'Point distance (m)',{max:1e6});
 if(gpx&&(lat==null||lon==null)&&(lat!=null||lon!=null||distance==null))fail('GPX track points require valid latitude and longitude or cumulative distance.');
 const rawHr=gpx?descendants(node,'hr')[0]?.text:value(child(node,'heartratebpm')||node,'value');
 return {lat,lon,distance,elevation:number(value(node,gpx?'ele':'altitudemeters'),'Elevation',{min:-1000,max:10000}),
  ms:timestamp(value(node,'time'),'Track timestamp').millis,hr:number(rawHr,'Heart rate',{max:1000}),
  cad:number(descendants(node,gpx?'cad':'runcadence')[0]?.text??value(node,'cadence'),'Cadence',{max:300})};
}

function trackSummary(segments) {
 let distance=0,first=null,last=null,hrSum=0,hrCount=0,hasDistance=false,coordinates=false,peakHr=null;
 const rows=[];
 for(const segment of segments) {
  let previous=null;
  for(const point of segment) {
   if(point.ms!=null) {
    if(last!=null&&point.ms<last)fail('Track timestamps are not in chronological order.');
    first??=point.ms;last=point.ms;
   }
   if(point.hr>=30&&point.hr<=240){hrSum+=point.hr;hrCount++;peakHr=Math.max(peakHr??0,point.hr);}
   const positioned=hasCoordinates(point)||Number.isFinite(point.distance);
   if(!positioned)continue;
   hasDistance=true;
   coordinates ||= hasCoordinates(point);
   const metres=previous?trackDistance(previous,point):0;
   distance+=metres;
   if(distance>1e6)fail('Imported distanceKm is outside the supported range.');
   rows.push({d:metres,ele:point.elevation,breakBefore:!previous});
   previous=point;
  }
 }
 const vertical=elevationTrack(rows);
 return {distanceKm:hasDistance?round(distance/1000):null,coordinates,elevationGain:round(vertical?.gain,1),
  elevationLoss:round(vertical?.loss,1),peakHr,averageHr:hrCount?Math.round(hrSum/hrCount):null,
  elapsedMinutes:first!=null&&last>first?round((last-first)/60000):null,
  start:first==null?null:timestamp(new Date(first).toISOString())};
}

function analysisFor({segments,summary},{longMinutes=60,hrMax=null,context='road',sport='run'}={}) {
 const total=segments.reduce((n,segment)=>n+segment.length,0);
 let timestamps=0,distancePoints=0;
 const points=[];
 for(const segment of segments) {
  let breakBefore=true;
  for(const point of segment) {
   const positioned=hasCoordinates(point)||Number.isFinite(point.distance);
   if(point.ms!=null)timestamps++;
   if(positioned)distancePoints++;
   if(!positioned||point.ms==null)continue;
   points.push({...point,ele:point.elevation,breakBefore});
   breakBefore=false;
  }
 }
 let reason;
 if(['walk','hike','ride','strength'].includes(sport))reason='Track analysis is available for running activities.';
 else if(!timestamps)reason='No track timestamps are available.';
 else if(!distancePoints)reason='Track points have no coordinates or cumulative distance.';
 else if(total<TRACK_SAMPLE_MINIMUM)reason='Track has fewer than 60 points.';
 else if(points.length<total*MIN_USABLE_SHARE)reason='Fewer than 80% of track points have both time and position or distance.';
 else if(points.length<TRACK_SAMPLE_MINIMUM)reason='Track has fewer than 60 usable points.';
 if(reason)return {analysis:null,analysisStatus:{reason}};
 const gainPerKm=summary.elevationGain!=null&&summary.distanceKm>=1?summary.elevationGain/summary.distanceKm:null;
 const analysis=compactAnalysis(analyzeTrack(points,{longMinutes,hrMax,gainPerKm,context}));
 return analysis?{analysis,analysisStatus:null}:{analysis:null,analysisStatus:{reason:'Track timing or distance is unusable.'}};
}

function parsedTrack(candidate,segments,summary,options) {
 const track={segments,summary},context=contextFor(candidate.sport);
 const activity=normalize({...candidate,activityContext:context,peakHr:summary.peakHr,elevationGain:summary.elevationGain,
  elevationLoss:summary.elevationLoss,...analysisFor(track,{...options,context,sport:candidate.sport})});
 if(options.keepTrack)reviewTracks.set(activity,track);
 return activity;
}

function normalize(candidate){
 const warnings=[...(candidate.warnings||[])];if(!candidate.date)warnings.push('No activity date was found. Choose the date before saving.');if(!candidate.movingMinutes)warnings.push('Moving time is unavailable; recorded or elapsed duration will be used.');if(candidate.sportUnconfirmed)warnings.push('The sport was not identified. Confirm the activity type before saving.');
 for(const [key,max] of [['distanceKm',1000],['elapsedMinutes',2880],['timerMinutes',2880],['movingMinutes',2880],['elevationGain',15000],['elevationLoss',15000]])if(candidate[key]!=null&&(!Number.isFinite(candidate[key])||candidate[key]<0||candidate[key]>max))fail(`Imported ${key} is outside the supported range.`);
 if(candidate.averageHr!=null&&(candidate.averageHr<30||candidate.averageHr>240))fail('Average heart rate is outside 30–240 bpm.');
 const result={...candidate,name:String(candidate.name||'Imported activity').slice(0,150),movingMinutes:candidate.movingMinutes??null,elapsedMinutes:candidate.elapsedMinutes??null,timerMinutes:candidate.timerMinutes??null,distanceKm:candidate.distanceKm??null,elevationGain:candidate.elevationGain??null,elevationLoss:candidate.elevationLoss??null,averageHr:candidate.averageHr??null,laps:candidate.laps||[],analysis:candidate.analysis??null,origin:'user_file',warnings};
 result.fingerprint=importFingerprint(result);result.id='file-'+result.fingerprint;return result;
}
function parseGpx(text,filename,options={}){const root=xml(text);if(root.name!=='gpx')fail('This file is not a GPX document.');let tracks=children(root,'trk');if(!tracks.length)fail('No recorded tracks were found. GPX routes without recorded activity data are not supported.');
 return tracks.map((track,i)=>{const segments=children(track,'trkseg').map(segment=>children(segment,'trkpt').map(node=>node.point));if(!segments.some(s=>s.length))fail('No GPX track points were found.');const summary=trackSummary(segments),start=summary.start||timestamp(value(child(root,'metadata')||root,'time'));
 return parsedTrack({...sportFor(value(track,'type')),date:start.date,startTime:start.startTime,startIso:start.startIso,name:value(track,'name')||`${filename} · track ${i+1}`,distanceKm:summary.distanceKm,elapsedMinutes:summary.elapsedMinutes,elevationGain:summary.elevationGain,averageHr:summary.averageHr,laps:[],source:'GPX export',sourceFormat:'gpx',sourceFile:filename,distanceBasis:summary.coordinates?'GPS haversine estimate; separate segments are not bridged':'Recorded cumulative distance',warnings:['Recorded distance and elevation are estimates. Review moving time before saving.']},segments,summary,options);});
}
function parseTcx(text,filename,options={}){const root=xml(text);if(root.name!=='trainingcenterdatabase')fail('This file is not a TCX document.');const activities=descendants(root,'activity');if(!activities.length)fail('No TCX activities were found. Course-only TCX files are not supported.');let lapCount=0;
 return activities.map((a,i)=>{const laps=children(a,'lap').map((lap,index)=>{if(++lapCount>IMPORT_LIMITS.laps)fail('This file contains too many laps.');const seconds=number(value(lap,'totaltimeseconds'),'Lap duration',{max:172800}),meters=number(value(lap,'distancemeters'),'Lap distance',{max:1e6}),hr=value(child(lap,'averageheartratebpm')||lap,'value');return {index:index+1,minutes:seconds==null?null:round(seconds/60),distanceKm:meters==null?null:round(meters/1000),pace:seconds!=null&&meters>0?seconds/60/(meters/1000):null,intensity:value(lap,'intensity')?.toLowerCase()||null,averageHr:number(hr,'Average heart rate',{min:30,max:240}),startTime:timestamp(lap.attrs.starttime,'Lap start time')};});
 const segments=descendants(a,'track').map(track=>children(track,'trackpoint').map(node=>node.point));
 const summary=trackSummary(segments),idTime=value(a,'id'),start=idTime?timestamp(idTime,'Activity start time'):(laps[0]?.startTime?.date?laps[0].startTime:null)||summary.start||timestamp(null),allDuration=laps.length&&laps.every(l=>l.minutes!=null),allDistance=laps.length&&laps.every(l=>l.distanceKm!=null),timerMinutes=allDuration?round(laps.reduce((n,l)=>n+l.minutes,0)):null,distanceKm=allDistance?round(laps.reduce((n,l)=>n+l.distanceKm,0)):summary.distanceKm,weightedHr=laps.filter(l=>l.averageHr!=null&&l.minutes>0),averageHr=weightedHr.length?Math.round(weightedHr.reduce((n,l)=>n+l.averageHr*l.minutes,0)/weightedHr.reduce((n,l)=>n+l.minutes,0)):summary.averageHr;
 return parsedTrack({...sportFor(a.attrs.sport),date:start.date,startTime:start.startTime,startIso:start.startIso,name:descendants(a,'notes')[0]?.text.trim()||`${filename} · activity ${i+1}`,distanceKm,timerMinutes,elapsedMinutes:summary.elapsedMinutes??timerMinutes,elevationGain:summary.elevationGain,averageHr,laps,source:'TCX export',sourceFormat:'tcx',sourceFile:filename,distanceBasis:allDistance?'TCX lap DistanceMeters':summary.coordinates?'GPS haversine estimate':'Recorded cumulative distance',warnings:timerMinutes!=null?['TCX lap TotalTimeSeconds is recorded duration, not a verified moving-time measurement.']:[]},segments,summary,options);});
}
function csvRows(text){const first=text.split(/\r?\n/,1)[0];let delimiter=',',best=0;for(const d of [',',';','\t']){let quoted=false,n=0;for(let i=0;i<first.length;i++){if(first[i]==='"')quoted=!quoted;else if(!quoted&&first[i]===d)n++;}if(n>best){delimiter=d;best=n;}}
 const rows=[];let row=[],cell='',quoted=false,closed=false;for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){cell+='"';i++;}else if(c==='"'){quoted=false;closed=true;}else cell+=c;continue;}if(c==='"'){if(cell.trim()||closed)fail('CSV quoting is malformed.');quoted=true;continue;}if(c===delimiter){row.push(cell);cell='';closed=false;continue;}if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(x=>x.trim()))rows.push(row);row=[];cell='';closed=false;if(rows.length>IMPORT_LIMITS.activities+1)fail('This CSV contains more than 1,000 activities. Export a smaller date range.');continue;}if(closed&&!/\s/.test(c))fail('CSV quoting is malformed.');cell+=c;}
 if(quoted)fail('The CSV has an unclosed quoted field.');row.push(cell);if(row.some(x=>x.trim()))rows.push(row);return rows;
}
const header=s=>s.toLowerCase().replace(/^\uFEFF/,'').replace(/[^a-z0-9]/g,'');
function duration(value,label,unit=null){if(!present(value))return null;const s=String(value).trim();if(/^\d+:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(s)){const parts=s.split(':').map(Number);if(parts.slice(1).some(n=>n>=60))fail(`${label} has an invalid clock duration.`);return parts.length===3?parts[0]*60+parts[1]+parts[2]/60:parts[0]+parts[1]/60;}if(!unit)fail(`${label} needs explicit units. Use a minutes/seconds column or HH:MM:SS.`);return number(s,label,{max:unit==='seconds'?172800:2880})/(unit==='seconds'?60:1);}
function parseCsv(text,filename){const rows=csvRows(text);if(rows.length<2)fail('The CSV needs a header and at least one activity.');const headers=rows.shift().map(header),strava=headers.includes('activityid')&&headers.includes('activitydate'),indexes=name=>headers.flatMap((h,i)=>h===name?[i]:[]);
 const find=(row,names)=>{for(const name of names){const i=headers.lastIndexOf(name);if(i>=0&&present(row[i]))return row[i];}return null;};
 return rows.map((row,index)=>{if(row.length!==headers.length)fail(`CSV row ${index+2} has a different number of columns than its header.`);const start=timestamp(find(row,['startdatelocal','activitydate','starttime','startdate','date']),'Activity date'),rawSport=find(row,['sporttype','activitytype','sport','type']),distKm=find(row,['distancekm','distancekilometers','distancekilometres']),distM=find(row,['distancem','distancemeters','distancemetres']),distMi=find(row,['distancemi','distancemiles']),generic=find(row,['distance']);let distanceKm;
  if(present(distKm))distanceKm=number(distKm,'Distance (km)',{max:1000});else if(present(distM))distanceKm=number(distM,'Distance (m)',{max:1e6})/1000;else if(present(distMi))distanceKm=number(distMi,'Distance (mi)',{max:622})*1.609344;else if(strava&&indexes('distance').length>1)distanceKm=number(generic,'Strava detailed distance (m)',{max:1e6})/1000;else if(present(generic))fail('The CSV Distance column has no units. Rename it to Distance (km), Distance (m), or Distance (mi).');else distanceKm=null;
  const readDuration=(names,unit)=>{const v=find(row,names);return v==null?null:duration(v,'Activity duration',unit);};
  let elapsedMinutes=readDuration(['elapsedminutes','elapsedtimeminutes','elapsedmin','durationminutes','durationmin'],'minutes')??readDuration(['elapsedseconds','elapsedtimeseconds','elapseds','durationseconds','durations'],'seconds')??readDuration(['elapsedtime','duration','time'],strava?'seconds':null);
  let movingMinutes=readDuration(['movingminutes','movingtimeminutes','movingmin'],'minutes')??readDuration(['movingseconds','movingtimeseconds','movings'],'seconds')??readDuration(['movingtime'],strava?'seconds':null);
  const gain=number(find(row,['elevationgainm','elevationgainmeters','totalelevationgain','elevationgain','ascentm']),'Elevation gain (m)',{max:15000}),hr=number(find(row,['averageheartrate','averagehr','avghr','heartrate']),'Average heart rate',{min:30,max:240});
  if(elapsedMinutes!=null&&movingMinutes!=null&&movingMinutes>elapsedMinutes+.02)fail('Moving time cannot be greater than elapsed time.');
  if(distanceKm==null&&movingMinutes==null&&elapsedMinutes==null)fail(`CSV row ${index+2} has no supported distance or duration fields.`);
  return normalize({...sportFor(rawSport),date:start.date,startTime:start.startTime,startIso:start.startIso,name:find(row,['activityname','name','title'])||`${filename} · row ${index+1}`,distanceKm:round(distanceKm),elapsedMinutes:round(elapsedMinutes),movingMinutes:round(movingMinutes),elevationGain:gain,elevationLoss:number(find(row,['elevationlossm','elevationlossmeters','elevationloss','descentm']),'Elevation loss (m)',{max:15000}),averageHr:hr,peakHr:number(find(row,['maxheartrate','maxhr','peakheartrate','peakhr']),'Maximum heart rate',{min:30,max:240}),analysisStatus:{reason:'CSV contains activity totals only; no time series is available.'},laps:[],source:strava?'Strava CSV export':'CSV export',sourceFormat:'csv',sourceFile:filename,sourceActivityId:find(row,['activityid'])||null,distanceBasis:'Declared CSV units',warnings:strava&&indexes('distance').length>1?['Using the detailed Distance column (meters) from the recognized Strava archive layout. Confirm the preview.']:[]});});
}
export function parseActivityFile(text,filename='activity',options={}){
 if(typeof text!=='string')fail('Read the exported file as text before importing.');const bytes=text.length>IMPORT_LIMITS.bytes?text.length:new TextEncoder().encode(text).byteLength;if(bytes>IMPORT_LIMITS.bytes)fail(`The file exceeds the 20 MB limit (at least ${bytes.toLocaleString('en-US')} bytes; maximum ${IMPORT_LIMITS.bytes.toLocaleString('en-US')} bytes).`);if(text.includes('\0'))fail('Binary files are not supported. Export TCX, GPX, or CSV instead of FIT.');const name=String(filename).split(/[\\/]/).at(-1).slice(0,180),extension=name.toLowerCase().split('.').at(-1);let candidates;
 if(['fit','zip','gz'].includes(extension))fail('FIT and compressed archives are not supported yet. Unzip the export and choose a TCX, GPX, or CSV file.');const source=text.replace(/^\uFEFF/,'').trim();if(!source)fail('The file is empty.');if(extension==='gpx'||/<(?:\w+:)?gpx\b/i.test(source.slice(0,1000)))candidates=parseGpx(source,name,options);else if(extension==='tcx'||/<(?:\w+:)?TrainingCenterDatabase\b/i.test(source.slice(0,1000)))candidates=parseTcx(source,name,options);else if(extension==='csv'||extension==='tsv')candidates=parseCsv(source,name);else fail('Choose a GPX, TCX, or CSV activity export.');if(candidates.length>IMPORT_LIMITS.activities)fail('The file contains more than 1,000 activities. Export a smaller date range.');return candidates;
}
function hash(s){let h=2166136261,j=0x9e3779b9;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);j^=s.charCodeAt(i);j=Math.imul(j,0x85ebca6b);j^=j>>>13;}return (h>>>0).toString(16).padStart(8,'0')+(j>>>0).toString(16).padStart(8,'0');}
export function importFingerprint(activity){return hash(JSON.stringify([activity.date||null,activity.startIso||activity.startTime||null,activity.sport||null,round(activity.distanceKm,3),round(activity.elapsedMinutes??activity.timerMinutes??activity.movingMinutes,2),activity.sourceActivityId||null]));}
export function findActivityDuplicate(state,activity){const entries=[...Object.entries(state.logs||{}).map(([date,log])=>({id:date,date,log})),...Object.entries(state.extraLogs||{}).map(([id,log])=>({id,date:log?.date,log}))];return entries.find(e=>e.log?.importFingerprint===activity.fingerprint||e.log?.importedActivity?.fingerprint===activity.fingerprint||activity.sourceActivityId&&e.log?.importedActivity?.sourceActivityId===activity.sourceActivityId)||null;}
function plannedSegments(prescription){if(prescription.segments?.length||prescription.workoutSegments?.length)return prescription.segments||prescription.workoutSegments;const result=[];for(const b of prescription.blocks||[]){if(b.role==='work'&&Number.isInteger(b.reps)&&b.reps>0&&b.workMinutes>0){const recoveries=b.recoveryMinutes>0?Math.min(b.reps,Math.max(0,Math.round((b.minutes-b.reps*b.workMinutes)/b.recoveryMinutes))):0;for(let i=0;i<b.reps;i++){result.push({role:'work',label:`Work ${i+1}`,minutes:b.workMinutes,paceRange:b.paceRange});if(i<recoveries)result.push({role:'recovery',label:`Recovery ${i+1}`,minutes:b.recoveryMinutes,paceRange:b.recoveryPaceRange||null});}}else if(b.minutes>0)result.push(b);}return result;}
function band(value){if(Array.isArray(value)&&value.length===2)return {min:Math.min(...value),max:Math.max(...value)};if(value&&Number.isFinite(value.min)&&Number.isFinite(value.max)&&value.min>0&&value.max>=value.min)return {min:value.min,max:value.max};return null;}
export function compareActivity(activity,prescription,plannedSession){
 const minutes=activity.movingMinutes??activity.timerMinutes??activity.elapsedMinutes??null,distanceKm=activity.distanceKm??null,actualPace=minutes>0&&distanceKm>0?minutes/distanceKm:null,limitations=[],metrics=[];
 const actual={distanceKm,minutes,elapsedMinutes:activity.elapsedMinutes??null,pace:actualPace};if(!prescription||!plannedSession||plannedSession.type!=='run')return {status:'unmatched',summary:'Choose a planned run to compare this activity.',actual,target:null,durationRatio:null,distanceRatio:null,paceInRange:null,lapComparison:[],limitations,metrics};
 const targetMinutes=prescription.total??prescription.totalMinutes??plannedSession.minutes??null,targetDistance=prescription.targetDistanceKm??prescription.estimatedDistanceKm??null,paceRange=band(prescription.paceRange)||band(prescription.paceBand)||(Number.isFinite(prescription.paceValue)?{min:prescription.paceValue*.97,max:prescription.paceValue*1.03}:null),target={minutes:targetMinutes,distanceKm:Number.isFinite(targetDistance)?targetDistance:null,paceRange};
 if(activity.sport==='trail'||prescription.trail){target.paceRange=null;target.distanceKm=null;}
 if(prescription.trail){
  target.ascentMetres=prescription.ascentMetres??null;
  actual.ascentMetres=activity.elevationGain??null;
 }
 const durationRatio=minutes!=null&&targetMinutes>0?minutes/targetMinutes:null,distanceRatio=distanceKm!=null&&target.distanceKm>0?distanceKm/target.distanceKm:null,quality=['interval','tempo','repetition','threshold','marathon'].includes(prescription.kind||plannedSession.runKind),terrain=prescription.trail||activity.sport==='trail'||activity.distanceKm>0&&activity.elevationGain/activity.distanceKm>80;
 if(activity.movingMinutes==null)limitations.push('Moving time is missing. This comparison uses recorded or elapsed duration, which can include stops.');
 if(activity.distanceBasis?.startsWith('GPS'))limitations.push('Distance is estimated from GPS points and may differ from the recording app.');
 if(terrain)limitations.push('Trail or substantial climbing is not comparable to flat-road pace targets. Duration and effort feedback are more useful.');
 const paceInRange=!quality&&!terrain&&actualPace!=null&&paceRange?actualPace>=paceRange.min&&actualPace<=paceRange.max:null;
 let lapComparison=[];const expected=plannedSegments(prescription);
 if(quality){limitations.push('Whole-run average pace cannot assess fast repetitions mixed with recoveries and warm-up.');
  if(!terrain&&expected.length>0&&expected.length===activity.laps?.length&&expected.every((s,i)=>s.minutes>0&&activity.laps[i].minutes>0&&Math.abs(activity.laps[i].minutes/s.minutes-1)<=.2))lapComparison=expected.map((s,i)=>{const a=activity.laps[i],b=band(s.paceRange);return {index:i+1,role:s.role||null,label:s.label||`Segment ${i+1}`,targetMinutes:s.minutes,actualMinutes:a.minutes,actualPace:a.pace,paceRange:b,paceInRange:b&&a.pace!=null?a.pace>=b.min&&a.pace<=b.max:null};});
  else limitations.push(terrain?'Lap pace adherence is not scored for trail or substantial climbing.':'Lap structure does not match an explicit planned segment list; quality-segment adherence is not scored.');
 }
 if(targetMinutes>0&&minutes!=null)metrics.push({label:'Duration (min)',actual:minutes,target:targetMinutes,deltaPercent:(durationRatio-1)*100});if(target.distanceKm>0&&distanceKm!=null)metrics.push({label:'Distance (km)',actual:distanceKm,target:target.distanceKm,deltaPercent:(distanceRatio-1)*100});
 if(Number.isFinite(target.ascentMetres)&&Number.isFinite(actual.ascentMetres))metrics.push({
  label:'Ascent (m)',actual:actual.ascentMetres,target:target.ascentMetres,
  deltaPercent:target.ascentMetres>0?(actual.ascentMetres/target.ascentMetres-1)*100:null
 });
 let status='review',summary='Review the available metrics and add your effort and pain feedback.';
 if(durationRatio!=null){if(durationRatio<.9){status='below_target';summary='Recorded duration is shorter than planned; review what was completed.';}else if(durationRatio>1.1){status='above_target';summary='Recorded duration is above the plan; the extra load can affect recovery.';}else if(paceInRange===false){summary='Duration is close to plan, but steady-run pace is outside the target band.';}else if(terrain){summary='Duration is close to plan. Terrain prevents a flat-road pace assessment.';}else if(quality){const work=lapComparison.filter(l=>l.role==='work');if(work.length&&work.every(l=>l.paceInRange===true)){status='on_target';summary='Total duration and matching work-lap paces are close to plan.';}else summary=work.some(l=>l.paceInRange===false)?'Duration is close to plan, but matching work-lap paces are outside the target band.':'Duration is close to plan. Quality-segment pace adherence is unverified without matching work-lap data.';}else{status='on_target';summary='Total duration is close to plan.';}}
 if(activity.type!=='run'){status='review';summary='This is not identified as a run. Confirm the sport before reviewing running targets.';}
 return {status,summary,actual,target,durationRatio,distanceRatio,paceInRange,lapComparison,limitations,metrics};
}
