// Effort metrics for one imported activity: heart-rate zones, Edwards TRIMP, efficiency factor,
// aerobic decoupling (cardiac drift) and an HR-based running-index estimate.
// Pure and offline. Input rows are index-aligned samples from track-analysis:
//   {dt: seconds since previous sample, speed: m/s, hr: bpm|null, kind: 'run'|'walk'|'stop'}
// These metrics are informational and stay outside pace targets, VDOT, forecasts and plan adjustments.
import {oxygenCost} from './vdot.mjs?v=0.12.0';

export const MAX_HR_SENSITIVITY_BPM=5;
export const EFFORT_VERSION='effort-1';
// Zone n covers [from, to) of max heart rate; Edwards TRIMP weights are the zone numbers 1..5.
export const ZONE_BOUNDS=[.5,.6,.7,.8,.9];
export const CONFIG={
  maxSampleSec:5,        // a recording gap never counts for more than 5 s
  minHrCoverage:.7,      // share of recorded time that must have a heart-rate value
  minEfRunSec:300,       // efficiency factor needs 5 minutes of running with heart rate
  driftMinRunSec:1200,   // decoupling needs 20 minutes of running with heart rate
  driftWarmupSec:480,    // dropped from the start (capped at 20% of the running time)
  driftHalfMinSec:600,   // each half must be at least 10 minutes
  driftMaxSpeedCv:.15,   // steadiness of 1-minute speeds
  driftMaxGainPerKm:12,  // metres of climbing per km; hillier runs are not judged
  blockSec:120,          // running-index window
  blockMinSec:100,
  blockMaxSpeedCv:.08,
  blockMaxHrRise:5,      // bpm between the first and last third of a window
  indexMinFrac:.7,       // %HRmax range where the HR-VO2 relation is used
  indexMaxFrac:1,        // above max HR the entered max HR is wrong, so those windows are skipped
  indexMinBlocks:5       // about 10 minutes of qualifying running
};
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const round=(n,d=1)=>finite(n)?Math.round(n*10**d)/10**d:null;
const sum=a=>a.reduce((n,x)=>n+x,0);
const quantile=(sorted,q)=>{const i=(sorted.length-1)*q,lo=Math.floor(i),hi=Math.ceil(i);return sorted[lo]+(sorted[hi]-sorted[lo])*(i-lo);};
const cv=a=>{const m=sum(a)/a.length;if(!(m>0))return Infinity;return Math.sqrt(sum(a.map(x=>(x-m)**2))/a.length)/m;};

export const heartRateZones=hrMax=>ZONE_BOUNDS.map((from,i)=>({zone:i+1,from:Math.round(hrMax*from),to:i<4?Math.round(hrMax*ZONE_BOUNDS[i+1]):hrMax}));

// Share of max heart rate that corresponds to the share of VO2max (Swain et al. 1994: %HRmax = 0.64 %VO2max + 37).
const vo2Fraction=hrFrac=>(hrFrac*100-37)/64;

function weighted(rows,c){
  return rows.map((r,i)=>({...r,i,w:i?Math.min(Math.max(0,r.dt||0),c.maxSampleSec):0}));
}
const wavg=(rows,key)=>sum(rows.map(r=>r[key]*r.w))/sum(rows.map(r=>r.w));
// Longest stretch without running (walking, stopped or a recording gap) between two row indexes.
function longestBreakSec(all,from,to){
  let best=0,current=0;
  for(let i=from;i<=to;i++){
    if(all[i].kind==='run')current=0;
    else{current+=all[i].dt||0;best=Math.max(best,current);}
  }
  return best;
}
function hrOf(r,hrMax){return finite(r.hr)&&r.hr>=30&&r.hr<=hrMax*1.15?r.hr:null;}

function efficiency(run,kind,gainPerKm,c,context,all=[]){
  const hrRun=run.filter(r=>r.hr!=null&&r.w>0),secs=sum(hrRun.map(r=>r.w));
  if(secs<c.minEfRunSec)return {ef:null,driftPct:null,driftReason:'Needs at least 5 minutes of running with heart rate.'};
  const ef=rows=>{const w=sum(rows.map(r=>r.w));return (sum(rows.map(r=>r.speed*r.w))/w*60)/(sum(rows.map(r=>r.hr*r.w))/w);};
  const out={ef:round(ef(hrRun),2),driftPct:null,driftReason:null};
  if(context==='trail'){out.driftReason='Trail terrain limits cardiac drift comparison.';return out;}
  if(kind==='interval'){out.driftReason='Interval sessions mix work and recovery, so drift is not judged.';return out;}
  if(secs<c.driftMinRunSec){out.driftReason='Drift needs at least 20 minutes of running with heart rate.';return out;}
  if(finite(gainPerKm)&&gainPerKm>c.driftMaxGainPerKm){out.driftReason='Hilly route: heart rate and pace drift with the terrain, so drift is not judged.';return out;}
  // Steadiness: 1-minute mean speeds of the running rows must not vary much.
  const minutes=[];let acc=0,spd=0;
  for(const r of hrRun){acc+=r.w;spd+=r.speed*r.w;if(acc>=60){minutes.push(spd/acc);acc=0;spd=0;}}
  if(minutes.length<10||cv(minutes)>c.driftMaxSpeedCv){out.driftReason='Pace varied too much for a clean drift reading. Use a steady run.';return out;}
  const warm=Math.min(c.driftWarmupSec,secs*.2);let seen=0;const rest=hrRun.filter(r=>{seen+=r.w;return seen>warm;}),restSecs=sum(rest.map(r=>r.w));
  let t=0;const first=[],second=[];for(const r of rest){(t<restSecs/2?first:second).push(r);t+=r.w;}
  if(sum(first.map(r=>r.w))<c.driftHalfMinSec||sum(second.map(r=>r.w))<c.driftHalfMinSec){out.driftReason='Each half of the run needs at least 10 minutes after the warm-up.';return out;}
  const e1=ef(first),e2=ef(second);
  out.driftPct=round((e1-e2)/e1*100,1);
  // The window the drift was measured on. AeT readings (aerobic-profile.mjs) need its starting heart rate, length and walking breaks.
  out.drift={startHr:round(wavg(first,'hr'),1),endHr:round(wavg(second,'hr'),1),minutes:round(restSecs/60,1),
    startSpeed:round(wavg(first,'speed'),2),endSpeed:round(wavg(second,'speed'),2),
    breakSec:Math.round(longestBreakSec(all,rest[0].i,rest.at(-1).i))};
  return out;
}

function runningIndex(rows,hrMax,c){
  const estimates=[];let block=[];
  const close=()=>{
    const w=sum(block.map(r=>r.w));
    if(w>=c.blockMinSec){
      const speeds=block.map(r=>r.speed),hrs=block.map(r=>r.hr),n=Math.max(1,Math.floor(block.length/3));
      const hr=sum(block.map(r=>r.hr*r.w))/w,v=sum(block.map(r=>r.speed*r.w))/w*60,frac=hr/hrMax;
      const rise=Math.abs(sum(hrs.slice(-n))/n-sum(hrs.slice(0,n))/n);
      if(frac>=c.indexMinFrac&&frac<=c.indexMaxFrac&&cv(speeds)<=c.blockMaxSpeedCv&&rise<=c.blockMaxHrRise&&v>0){
        const vo2=oxygenCost(v)/vo2Fraction(frac);
        if(finite(vo2)&&vo2>10&&vo2<95)estimates.push(vo2);
      }
    }
    block=[];
  };
  for(const r of rows){
    if(r.kind!=='run'||r.hr==null||r.dt>10){close();if(r.kind!=='run'||r.hr==null)continue;}
    block.push(r);if(sum(block.map(x=>x.w))>=c.blockSec)close();
  }
  close();
  if(estimates.length<c.indexMinBlocks)return {value:null,reason:`Needs about 10 minutes of steady running at ${Math.round(c.indexMinFrac*100)}–${Math.round(c.indexMaxFrac*100)}% of max heart rate. Easy runs usually do not qualify.`};
  // The main error is systematic (max HR, heat, caffeine, sensor), not the spread between windows, so no confidence tier is claimed.
  const s=[...estimates].sort((a,b)=>a-b);
  return {value:round(quantile(s,.5),1),blocks:estimates.length,minutes:round(estimates.length*c.blockSec/60,0)};
}

export function analyzeEffort(inputRows,{hrMax=null,kind='easy',gainPerKm=null,context='road',config={},sensitivity=false,hrAtMax=null}={}){
 if(!Array.isArray(inputRows)||!inputRows.length)return null;
 const core=effortAt(inputRows,{hrMax,kind,gainPerKm,context,config});
 if(sensitivity&&finite(hrMax)&&hrMax>=120&&hrMax<=230){
  core.sensitivity=[-MAX_HR_SENSITIVITY_BPM,MAX_HR_SENSITIVITY_BPM].map(offset=>{
   const max=hrMax+offset;
   if(max<120||max>230)return {hrMax:max,zones:null,index:null};
   const hr=hrAtMax?.(max);
   const rows=hr?inputRows.map((row,i)=>({...row,hr:hr[i]})):inputRows;
   const result=effortAt(rows,{hrMax:max,kind,gainPerKm,context,config});
   return {hrMax:max,zones:result.zones?.minutes??null,index:result.runningIndex?.value??null};
  });
 }
 return core;
}

function effortAt(inputRows,{hrMax,kind,gainPerKm,context,config}){
  const observed=inputRows.map(row=>Object.hasOwn(row,'rawHr')?row.rawHr:row.hr).filter(finite);
  const hrCleaning={total:observed.length,ignored:observed.filter(hr=>hr<30||hr>(hrMax?hrMax*1.15:240)).length};
  const c={...CONFIG,...config};
  if(!Array.isArray(inputRows)||!inputRows.length)return null;
  if(!finite(hrMax)||hrMax<120||hrMax>230)return {version:EFFORT_VERSION,available:false,hrCleaning,reason:'Add your max heart rate in Profile to calculate heart-rate metrics.'};
  const rows=weighted(inputRows,c).map(r=>({...r,hr:hrOf(r,hrMax)})),total=sum(rows.map(r=>r.w)),withHr=sum(rows.filter(r=>r.hr!=null).map(r=>r.w));
  if(!(total>0)||withHr/total<c.minHrCoverage)return {version:EFFORT_VERSION,available:false,hrCleaning,reason:'Heart rate is missing for much of this file, so heart-rate metrics are not calculated.'};
  const zoneSec=[0,0,0,0,0];let belowSec=0;
  for(const r of rows){if(r.hr==null||!r.w)continue;const f=r.hr/hrMax;if(f<ZONE_BOUNDS[0]){belowSec+=r.w;continue;}let z=0;while(z<4&&f>=ZONE_BOUNDS[z+1])z++;zoneSec[z]+=r.w;}
  const run=rows.filter(r=>r.kind==='run');
  const eff=efficiency(run,kind,gainPerKm,c,context,rows),idx=context==='trail'?{value:null,reason:'Running index is not judged on trail.'}:runningIndex(rows,hrMax,c);
  return {
    version:EFFORT_VERSION,available:true,hrMax,hrCleaning,hrCoveragePct:Math.round(withHr/total*100),
    zones:{minutes:zoneSec.map(s=>round(s/60,1)),belowMin:round(belowSec/60,1)},
    trimp:Math.round(sum(zoneSec.map((s,i)=>s/60*(i+1)))),
    efficiency:eff,
    runningIndex:idx.value==null?null:{value:idx.value,blocks:idx.blocks,minutes:idx.minutes},
    runningIndexReason:idx.value==null?idx.reason:null
  };
}
