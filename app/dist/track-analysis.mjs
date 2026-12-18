// Track analysis for imported GPX/TCX activities: stopped / walking / running segments and a session-type guess.
// Pure and offline. Input points need time and coordinates or cumulative distance; hr and cadence (steps per minute per foot, or total spm) are optional.
// Thresholds were tuned on four real recordings (easy, interval, tempo, long) from one runner; see test/track-analysis.test.mjs.
import {analyzeEffort} from './effort-metrics.mjs?v=0.12.0';
import {hasCoordinates,trackDistance} from './track-distance.mjs?v=0.12.0';
import {analyzeTerrain,elevationTrack,TERRAIN_RULES} from './trail-analysis.mjs?v=0.12.0';
import {buildSplits,buildProfile,packSplits} from './splits.mjs?v=0.12.0';
import {detectAnaerobicTest} from './anaerobic-test.mjs?v=0.12.0';
export const ANALYSIS_VERSION='track-3';
export const MIN_USABLE_SHARE=.8;
export const TRACK_SAMPLE_MINIMUM=60;
const CONTEXT_CONFIG=Object.freeze({
 road:{reportWalks:true},treadmill:{reportWalks:true},trail:{reportWalks:true,trail:true},
 runwalk:{reportWalks:false},stroller:{reportWalks:false}
});
export const ANALYSIS_STORAGE_BUDGET=8192;
export const CONFIG={gapSec:10,stopSpeed:.4,walkSpeed:1.7,walkCad:68,surgeRatio:1.3,surgeMinSec:45,surgeJoinSec:20,tempoHrFrac:.92,tempoMinRunMin:15,minPoints:TRACK_SAMPLE_MINIMUM,minWalkReportSec:15};
const valid=a=>a.filter(x=>x!=null&&Number.isFinite(x));
const median=a=>{const s=valid(a).sort((x,y)=>x-y);return s.length?s[Math.floor((s.length-1)/2)]:null;};
const mean=a=>{const s=valid(a);return s.length?s.reduce((n,x)=>n+x,0)/s.length:null;};
const fmtPace=p=>p==null||!Number.isFinite(p)?null:`${Math.floor(Math.round(p*60)/60)}:${String(Math.round(p*60)%60).padStart(2,'0')}`;
const round=(n,d=1)=>n==null?null:Math.round(n*10**d)/10**d;

function prepare(points, disallowElevation) {
 const cadScale=(median(points.map(p=>p.cad))??0)>130?.5:1;
 const out=[];
 let lo=0,w0=0,w1=0,cumulative=0,segmentStart=0;
 for(let i=0;i<points.length;i++){
  const p=points[i],previous=points[i-1],breakBefore=Boolean(p.breakBefore);
  if(breakBefore)lo=w0=w1=segmentStart=i;
  const d=previous&&!breakBefore?trackDistance(previous,p):0;
  cumulative+=d;
  while(p.ms-points[lo].ms>10000)lo++;
  const win=(p.ms-points[lo].ms)/1000;
  while(points[w0].ms<p.ms-15000)w0++;
  while(w1<points.length-1&&!points[w1+1].breakBefore&&points[w1+1].ms<=p.ms+15000)w1++;
  const near=points.slice(Math.max(segmentStart,i-3),i+4);
  const speedDistance=hasCoordinates(points[lo])&&hasCoordinates(p)?trackDistance(points[lo],p):
   cumulative-(out[lo]?.cumulative??cumulative);
  out.push({ms:p.ms,dt:previous?(p.ms-previous.ms)/1000:0,speed:win>0?speedDistance/win:0,
   cad:median(near.map(x=>x.cad==null?null:x.cad*cadScale)),rawHr:p.hr,w0,w1,d,cumulative,
   ele:disallowElevation?null:p.ele,breakBefore});
 }
 return out;
}
const acceptedTrackHr=(hr,max)=>Number.isFinite(hr)&&hr>=30&&hr<=(max?max*1.15:240);
function hrAtMax(rows,max){
 const sums=new Float64Array(rows.length+1),counts=new Uint32Array(rows.length+1);
 rows.forEach(({rawHr},i)=>{
  const accepted=acceptedTrackHr(rawHr,max);
  sums[i+1]=sums[i]+(accepted?rawHr:0);
  counts[i+1]=counts[i]+Number(accepted);
 });
 return rows.map(({rawHr,w0,w1})=>acceptedTrackHr(rawHr,max)?
   (sums[w1+1]-sums[w0])/(counts[w1+1]-counts[w0]):null);
}

function label(s,c){
  if(s.breakBefore||s.dt>c.gapSec||s.speed<c.stopSpeed||s.cad===0)return 'stop';
  if(c.trail&&s.grade>=TERRAIN_RULES.hikeGrade&&
    (s.speed<TERRAIN_RULES.hikeSpeed||s.cad!=null&&s.cad<TERRAIN_RULES.hikeCadence))return 'hike';
  if(s.speed<c.walkSpeed||s.cad!=null&&s.cad<c.walkCad&&s.speed<2.2)return 'walk';
  return 'run';
}
function toSegments(S,kinds,minSec=15){
  const raw=[];
  for(let i=1;i<S.length;i++){const last=raw.at(-1);if(last&&last.kind===kinds[i])last.i1=i;else raw.push({kind:kinds[i],i0:i-1,i1:i});}
  const out=[];
  for(const s of raw){const sec=(S[s.i1].ms-S[s.i0].ms)/1000,prev=out.at(-1);
    if(sec<minSec&&prev)prev.i1=s.i1;else if(prev&&prev.kind===s.kind)prev.i1=s.i1;else out.push({...s});}
  return out;
}

export function analyzeTrack(points,{longMinutes=60,hrMax=null,tzOffsetMin=420,gainPerKm=null,context='road',config={}}={}){
  context=Object.hasOwn(CONTEXT_CONFIG,context)?context:'road';
  const c={...CONFIG,...CONTEXT_CONFIG[context],...config};
  if(!Array.isArray(points)||points.length<c.minPoints)return null;
  for(let i=1;i<points.length;i++)if(!(points[i].ms>=points[i-1].ms))return null;
  const positioned=points.some(hasCoordinates);
  const S=prepare(points,!positioned||context==='treadmill');
  const originalHr=hrAtMax(S,hrMax);
  S.forEach((row,index)=>{row.hr=originalHr[index];});
  if(!S.at(-1).cumulative||S.at(-1).ms<=S[0].ms)return null;
  const vertical=elevationTrack(S);
  S.forEach((row,index)=>{if(vertical)Object.assign(row,vertical.rows[index]);row.kind=label(row,c);});
  const kinds=S.map(s=>s.kind),segs=toSegments(S,kinds),t0=S[0].ms;
  const info=s=>{const a=S.slice(s.i0+1,s.i1+1),sec=(S[s.i1].ms-S[s.i0].ms)/1000,m=a.reduce((n,x)=>n+x.d,0);
    return {kind:s.kind,atMin:round((S[s.i0].ms-t0)/60000),clock:new Date(S[s.i0].ms+tzOffsetMin*60000).toISOString().slice(11,16),seconds:Math.round(sec),meters:Math.round(m),
      pace:m>0&&s.kind!=='stop'?fmtPace(sec/60/(m/1000)):null,avgHr:Math.round(mean(a.map(x=>x.hr))??0)||null,avgCad:Math.round(mean(a.map(x=>x.cad))??0)||null};};
  const all=segs.map(info),min=k=>round(all.filter(s=>s.kind===k).reduce((n,s)=>n+s.seconds,0)/60);
  const runIdx=S.map((s,i)=>i).filter(i=>kinds[i]==='run'),runSamples=runIdx.map(i=>S[i]),refSpeed=median(runSamples.map(s=>s.speed));
  const runMeters=all.filter(s=>s.kind==='run').reduce((n,s)=>n+s.meters,0),runSec=min('run')*60;
  const summary={totalMin:round((S.at(-1).ms-t0)/60000),movingMin:round(min('run')+min('walk')+min('hike')),runMin:min('run'),walkMin:min('walk'),stoppedMin:min('stop'),
    avgRunPace:runMeters>0?fmtPace(runSec/60/(runMeters/1000)):null,avgRunHr:Math.round(mean(runSamples.map(s=>s.hr))??0)||null,
    peakHr:Math.round(Math.max(0,...valid(runSamples.map(s=>s.hr))))||null,
    walks:c.reportWalks?all.filter(s=>s.kind==='walk'&&s.seconds>=c.minWalkReportSec).map(({atMin,clock,seconds})=>({atMin,clock,seconds})):[]};

  // Surges: running at least 1.3x the median running speed for 45 s or more; gaps under 20 s are joined.
  const surges=[];let cur=null;
  S.forEach((s,i)=>{const fast=kinds[i]==='run'&&refSpeed&&s.speed>=refSpeed*c.surgeRatio;
    if(fast){cur??={i0:i};cur.i1=i;}else if(cur&&s.ms-S[cur.i1].ms>c.surgeJoinSec*1000){surges.push(cur);cur=null;}});
  if(cur)surges.push(cur);
  const reps=surges.map(s=>{const sec=(S[s.i1].ms-S[s.i0].ms)/1000,a=S.slice(s.i0,s.i1+1),m=a.reduce((n,x)=>n+x.d,0);
    return {atMin:round((S[s.i0].ms-t0)/60000),seconds:Math.round(sec),pace:fmtPace(sec/60/(m/1000)),avgHr:Math.round(mean(a.map(x=>x.hr))??0)||null};}).filter(r=>r.seconds>=c.surgeMinSec);

  let kind='easy',why='No fast repetitions and no long stretch at high heart rate.',confidence='medium';
  const avgRep=reps.reduce((n,r)=>n+r.seconds,0)/Math.max(1,reps.length);
  const hrHighMin=hrMax?runSamples.filter(s=>s.hr!=null&&s.hr>=hrMax*c.tempoHrFrac).reduce((n,s)=>n+Math.min(s.dt,5),0)/60:null;
  if(reps.length>=3&&reps.every(r=>Math.abs(r.seconds-avgRep)/avgRep<.5)&&avgRep<=480){
    kind='interval';why=`${reps.length} fast repetitions (about ${Math.round(avgRep)} s each, pace ${reps.map(r=>r.pace).join(' / ')}) separated by recovery.`;confidence='high';
  }else if(hrMax&&hrHighMin>=c.tempoMinRunMin&&hrHighMin/Math.max(1,summary.runMin)>=.5){
    kind='tempo';why=`Heart rate stayed at or above ${Math.round(hrMax*c.tempoHrFrac)} bpm (${Math.round(c.tempoHrFrac*100)}% of max) for ${Math.round(hrHighMin)} minutes of running.`;
  }else if(summary.movingMin>=Math.max(20,longMinutes*.85)){
    kind='long';why=`${Math.round(summary.movingMin)} minutes of moving time reaches the ${longMinutes}-minute long-session reference.`;
  }
  // A 30-minute uninterrupted hard effort is an AnT test. The tempo rule above needs half of all running at high heart rate,
  // which a test with warm-up and cool-down can miss, so a matching test also marks the session as tempo.
  const anT=detectAnaerobicTest(S,segs,{hrMax,context,finalHrFrac:c.tempoHrFrac});
  if(anT?.valid&&kind!=='interval'&&kind!=='tempo'){
    kind='tempo';confidence='medium';
    why=`A 30-minute uninterrupted effort from minute ${anT.startMin} matches the AnT test: average heart rate ${anT.avgHr} bpm.`;
  }
  if(!hrMax&&kind!=='interval'){confidence='low';why+=' No max heart rate is known, so a tempo run cannot be recognised.';}
  const effort=analyzeEffort(S,{hrMax,kind,gainPerKm,context,sensitivity:true,hrAtMax:max=>hrAtMax(S,max)});
  const splitOptions={trail:Boolean(c.trail&&vertical),showElevation:Boolean(vertical)};
  const splits=buildSplits(S,splitOptions),profile=buildProfile(S,splitOptions);
  const terrain=c.trail?analyzeTerrain(S,vertical):null;
  return {version:ANALYSIS_VERSION,context,kind,why,confidence,summary,reps,effort,tempoHrMin:round(hrHighMin),anT,splits,profile,terrain,segments:all};
}

// Small, storable version: no per-sample data, no coordinates.
export function compactAnalysis(result){
  if(!result)return null;
  const {summary:s}=result;
  const compact={version:result.version,context:result.context,status:'analyzed',kind:result.kind,why:result.why,confidence:result.confidence,movingMin:s.movingMin,runMin:s.runMin,walkMin:s.walkMin,stoppedMin:s.stoppedMin,
    tempoHrMin:result.tempoHrMin,avgRunPace:s.avgRunPace,avgRunHr:s.avgRunHr,peakHr:s.peakHr,walks:s.walks.slice(0,30),reps:result.reps.slice(0,30),effort:result.effort||null,
    hrCleaning:result.effort?.hrCleaning??null,...(result.anT?{anT:result.anT}:{}),splits:result.splits,profile:result.profile,terrain:result.terrain,
    sensitivity:result.effort?.sensitivity??null};
  if(compact.effort)compact.effort={...compact.effort,sensitivity:undefined};
  if(new TextEncoder().encode(JSON.stringify(compact)).length>ANALYSIS_STORAGE_BUDGET){
    compact.splitOverflow=packSplits(compact.splits);
    compact.splits=[];
  }
  return compact;
}
