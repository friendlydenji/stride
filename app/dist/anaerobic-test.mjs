// Detects the 30-minute anaerobic threshold (AnT) test inside one analysed track.
// Protocol (Uphill Athlete DIY AnT test): warm up, then run as hard as can be sustained for 30 minutes on flat ground,
// without walking breaks. The average heart rate of the test is the AnT heart rate.
// Pure and offline. Input rows come from track-analysis: {ms, dt, d, speed, hr, kind, gain?}.
import {CONFIG as EFFORT} from './effort-metrics.mjs?v=0.12.0';

export const ANT_RULES=Object.freeze({
  testSec:1800,      // the 30-minute test length
  lastSec:1200,      // the last 20 minutes are reported next to the whole-test average
  finalSec:600,      // effort check: the last 10 minutes
  paceShift:.05,     // a second half more than 5% slower than the first means the start was too fast
  minBuckets:25,     // one-minute speed samples needed to judge steadiness
  contexts:Object.freeze(['road','treadmill'])
});
const finite=Number.isFinite;
const sum=a=>a.reduce((n,x)=>n+x,0);
const round=(n,d=1)=>Math.round(n*10**d)/10**d;
const weight=row=>Math.min(Math.max(0,row.dt||0),EFFORT.maxSampleSec);
const cv=a=>{const m=sum(a)/a.length;return m>0?Math.sqrt(sum(a.map(x=>(x-m)**2))/a.length)/m:Infinity;};

function meanHr(S,from,to){
  let w=0,wh=0;
  for(let i=from;i<=to;i++){
    if(!finite(S[i].hr))continue;
    const x=weight(S[i]);w+=x;wh+=x*S[i].hr;
  }
  return w>0?wh/w:null;
}

// The 30-minute window with the highest average heart rate inside one uninterrupted running block.
function bestWindow(S,block,rules){
  const lo=block.i0+1,hi=block.i1;
  const withHr=[0],hrSum=[0],all=[0];
  for(let i=lo;i<=hi;i++){
    const w=weight(S[i]),has=finite(S[i].hr);
    all.push(all.at(-1)+w);withHr.push(withHr.at(-1)+(has?w:0));hrSum.push(hrSum.at(-1)+(has?w*S[i].hr:0));
  }
  let best=null,b=lo;
  for(let a=lo;a<=hi;a++){
    while(b<=hi&&S[b].ms-S[a].ms<rules.testSec*1000)b++;
    if(b>hi)break;
    const w=withHr[b-lo+1]-withHr[a+1-lo];
    if(!(w>0))continue;
    const mean=(hrSum[b-lo+1]-hrSum[a+1-lo])/w;
    if(!best||mean>best.mean)best={a,b,mean,coverage:w/(all[b-lo+1]-all[a+1-lo]||1)};
  }
  return best;
}

export function detectAnaerobicTest(S,segments,{hrMax=null,context='road',finalHrFrac=.92,rules=ANT_RULES}={}){
  if(!rules.contexts.includes(context))return null;
  const seconds=s=>(S[s.i1].ms-S[s.i0].ms)/1000;
  const runs=segments.filter(s=>s.kind==='run');
  if(sum(runs.map(seconds))<rules.testSec)return null;          // too short to be a test: nothing to report
  if(!(hrMax>=120&&hrMax<=230))return {valid:false,reason:'Add your max heart rate in Profile to check the effort level of a 30-minute test.'};
  const longest=Math.max(...runs.map(seconds)),blocks=runs.filter(s=>seconds(s)>=rules.testSec);
  if(!blocks.length){
    const longestMin=Math.floor(longest/60);
    return {valid:false,longestMin,reason:`The longest uninterrupted running stretch was ${longestMin} min. The AnT test needs 30 min without walking breaks.`};
  }
  let best=null;
  for(const block of blocks){const w=bestWindow(S,block,rules);if(w&&(!best||w.mean>best.mean))best=w;}
  if(!best||best.coverage<EFFORT.minHrCoverage)return {valid:false,reason:'Heart rate is missing for much of the 30-minute block, so the AnT heart rate cannot be read.'};

  const {a,b}=best,t0=S[a].ms,t1=S[b].ms;
  const rows=S.slice(a+1,b+1),meters=sum(rows.map(r=>r.d||0)),secs=sum(rows.map(r=>r.dt||0));
  const gains=rows.map(r=>r.gain).filter(finite),gainPerKm=gains.length&&meters>0?sum(gains)/(meters/1000):null;
  if(finite(gainPerKm)&&gainPerKm>EFFORT.driftMaxGainPerKm)
    return {valid:false,reason:`The 30-minute block climbs ${Math.round(gainPerKm)} m per km. The AnT test needs flat ground or a treadmill.`};

  // One-minute speeds: steady enough to be one sustained effort.
  const buckets=new Map();
  for(const r of rows){
    const k=Math.floor((r.ms-t0)/60000),cell=buckets.get(k)||{m:0,s:0};
    cell.m+=r.d||0;cell.s+=r.dt||0;buckets.set(k,cell);
  }
  const speeds=[...buckets.values()].filter(x=>x.s>=30).map(x=>x.m/x.s);
  if(speeds.length<rules.minBuckets||cv(speeds)>EFFORT.driftMaxSpeedCv)
    return {valid:false,reason:'Pace varied too much for one sustained 30-minute effort.'};

  const lastFrom=S.findIndex((r,i)=>i>a&&t1-r.ms<=rules.lastSec*1000),finalFrom=S.findIndex((r,i)=>i>a&&t1-r.ms<=rules.finalSec*1000);
  const avgHr=meanHr(S,a+1,b),last20=meanHr(S,lastFrom,b),last10=meanHr(S,finalFrom,b);
  if(!(last10>=hrMax*finalHrFrac))
    return {valid:false,reason:`Heart rate in the last 10 minutes averaged ${Math.round(last10)} bpm (${Math.round(last10/hrMax*100)}% of max). The AnT test needs a near-maximal sustained effort, at least ${Math.round(finalHrFrac*100)}% of max by the end.`};

  const half=rows.filter(r=>r.ms-t0<rules.testSec*500),rest=rows.filter(r=>r.ms-t0>=rules.testSec*500);
  const v=part=>sum(part.map(r=>r.d||0))/Math.max(1,sum(part.map(r=>r.dt||0)));
  return {
    valid:true,startMin:round((t0-S[0].ms)/60000,0),
    avgHr:round(avgHr,0),last20Hr:round(last20,0),last10Hr:round(last10,0),
    paceSecPerKm:meters>0?Math.round(secs/(meters/1000)):null,
    paceChangePct:v(half)>0&&v(rest)>0?round((v(half)/v(rest)-1)*100,1):null,
    gainPerKm:finite(gainPerKm)?round(gainPerKm,1):null
  };
}
