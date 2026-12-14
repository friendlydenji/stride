import {activityEntries,isManual} from './records.mjs?v=0.10.2';
import {classifyActivity} from './activity-role.mjs?v=0.10.2';
import {trainingLoad} from './training-load.mjs?v=0.10.2';
import {contextFor,isRunningActivity} from './activity-scope.mjs?v=0.10.2';

export const TREND_RULES=Object.freeze({
  minRuns:4,minSpanDays:21,durationTolerance:.25,trailVerticalTolerance:.25,verticalFloor:10,
  easyRoadVerticalTolerance:12,painDays:7,trainingDays:28,weekDays:7
});
const DAY=86400000;
const index=date=>Math.floor(Date.parse(date+'T00:00:00Z')/DAY);
const round=(number,digits=1)=>+number.toFixed(digits);
const analysis=log=>log.importedActivity?.analysis;
const sport=log=>contextFor(log.sport);
const context=log=>log.activityContext||analysis(log)?.context||sport(log);
const vertical=log=>log.distance>0&&Number.isFinite(log.elevationGain)?log.elevationGain/log.distance:null;
const median=values=>{
  const sorted=[...values].sort((a,b)=>a-b),middle=Math.floor(sorted.length/2);
  return sorted.length%2?sorted[middle]:(sorted[middle-1]+sorted[middle])/2;
};

function similarTerrain(a,b) {
  if(context(a)!==context(b))return false;
  if(sport(a)==='treadmill')return true;
  const current=vertical(a),previous=vertical(b);
  if(current==null||previous==null)return sport(a)!=='trail'&&current===previous;
  const guard=sport(a)==='trail'?Math.max(TREND_RULES.verticalFloor,current*TREND_RULES.trailVerticalTolerance):
    TREND_RULES.easyRoadVerticalTolerance;
  return Math.abs(previous-current)<=guard;
}

export function comparableActivities(state,entry) {
  const {log,date}=entry;
  if(!isRunningActivity(log)||log.pain!==0||!(log.minutes>0))return [];
  const role=classifyActivity(state,entry).role;
  return activityEntries(state).filter(past=>past.id!==entry.id&&
    (past.date<date||past.date===date&&past.log.session?.time<log.session?.time)&&isRunningActivity(past.log)&&
    past.log.pain===0&&sport(past.log)===sport(log)&&
    Math.abs(past.log.minutes/log.minutes-1)<=TREND_RULES.durationTolerance&&similarTerrain(log,past.log)&&
    classifyActivity(state,past).role===role);
}

export function enoughComparables(rows) {
  if(rows.length<TREND_RULES.minRuns)return false;
  const dates=rows.map(row=>index(row.date));
  return Math.max(...dates)-Math.min(...dates)>=TREND_RULES.minSpanDays;
}

export function comparableSummary(values,current) {
  const numbers=values.filter(Number.isFinite);
  if(!numbers.length||!Number.isFinite(current))return null;
  const typical=median(numbers),mad=median(numbers.map(n=>Math.abs(n-typical)));
  return {typical:round(typical,2),mad:round(mad,2),change:round(current-typical,2),
    withinVariation:Math.abs(current-typical)<=mad+1e-9};
}

function trainingSignals(state,entry) {
  const end=index(entry.date),span=TREND_RULES.trainingDays,week=TREND_RULES.weekDays;
  const all=activityEntries(state).filter(row=>row.id!==entry.id&&isManual(row.log)&&
    (row.date<entry.date||row.date===entry.date&&row.log.session?.time<entry.log.session?.time));
  const rows=[...all,entry], runs=rows.filter(row=>isRunningActivity(row.log));
  const inPeriod=(entries,lo,hi)=>entries.filter(row=>index(row.date)>end-lo&&index(row.date)<=end-hi);
  const recent=inPeriod(runs,span,0),previous=inPeriod(runs,2*span,span);
  const recordedDistance=entries=>entries.map(({log})=>log.distance).filter(Number.isFinite);
  const distance=entries=>recordedDistance(entries).reduce((sum,km)=>sum+km,0);
  const result=[];
  if(recordedDistance(recent).length&&recordedDistance(previous).length) {
    result.push({id:'volume',text:`Recorded running distance: ${round(distance(recent))} km in 28 days vs ${round(distance(previous))} km in the previous 28 days.`});
    result.push({id:'longest',text:`Longest recorded run: ${round(Math.max(...recordedDistance(recent)))} km vs ${round(Math.max(...recordedDistance(previous)))} km.`});
  } else result.push({id:'volume',text:'Running distance and longest-run comparisons need recorded distance in both 28-day periods.'});
  const plannedCount=Number.isInteger(entry.plannedRuns)?entry.plannedRuns:null;
  const completed=recent.filter(({log})=>log.workoutTarget?.session?.type==='run').length;
  if(plannedCount>0)result.push({id:'consistency',text:`Run consistency: ${completed} of ${plannedCount} scheduled runs have a recorded match in the last 28 days.`});
  else result.push({id:'consistency',text:'Run consistency needs scheduled runs in the last 28 days.'});
  const byId=Object.fromEntries(rows.map((row,i)=>[`trend-${i}`,{...row.log,date:row.date}]));
  const load=trainingLoad({logs:{},extraLogs:byId},entry.date);
  result.push({id:'load',text:load.rampPerWeek!=null?`42-day training-load trend: ${load.rampPerWeek} load units over the last week.`:
    'Training-load slope needs more recorded sessions.'});
  if(sport(entry.log)==='trail') {
    const sum=rows=>rows.filter(row=>sport(row.log)==='trail'&&Number.isFinite(row.log.elevationGain));
    const current=sum(inPeriod(runs,week,0)),prior=sum(inPeriod(runs,2*week,week));
    const total=entries=>entries.reduce((n,row)=>n+row.log.elevationGain,0);
    result.push({id:'vertical',text:current.length&&prior.length?
      `Weekly recorded trail ascent: ${round(total(current),0)} m vs ${round(total(prior),0)} m the previous week.`:
      'Weekly trail ascent needs measured gain in both weeks.'});
  }
  return result;
}

export function activityTrends(state,entry) {
  if(!isRunningActivity(entry.log))return [];
  const recent=date=>index(entry.date)-index(date)>=0&&index(entry.date)-index(date)<TREND_RULES.painDays;
  if(entry.log.pain>0||activityEntries(state).some(row=>row.id!==entry.id&&isManual(row.log)&&recent(row.date)&&
    (row.date<entry.date||row.log.session?.time<entry.log.session?.time)&&row.log.pain>0)||
    Object.entries(state.checkins||{}).some(([date,c])=>recent(date)&&c.pain>0)) {
    return [{id:'pain',text:'Progression is withheld because pain was recorded in the last 7 days.'}];
  }
  const rows=comparableActivities(state,entry).sort((a,b)=>a.date.localeCompare(b.date));
  const span=rows.length?index(rows.at(-1).date)-index(rows[0].date):0;
  const extra=Math.max(0,TREND_RULES.minRuns-rows.length);
  const result=[];
  if(extra||span<TREND_RULES.minSpanDays)result.push({id:'comparables',text:`Fitness comparison needs ${extra||1} more comparable ${(extra||1)===1?'activity':'activities'} and a history spanning at least ${TREND_RULES.minSpanDays} days.`});
  else {
    const metrics=sport(entry.log)==='trail'?[
      ['trail-ef','Flat-equivalent efficiency (experimental)',an=>an?.terrain?.flatEfficiency]
    ]:[
      ['ef','Efficiency factor',an=>an?.effort?.efficiency?.ef],
      ['drift','Cardiac drift',an=>an?.effort?.efficiency?.driftPct],
      ...(sport(entry.log)==='run'?[['index','Running index',an=>an?.effort?.runningIndex?.value]]:[])
    ];
    for(const [id,label,read] of metrics) {
      const valid=rows.filter(row=>Number.isFinite(read(analysis(row.log))));
      const enough=enoughComparables(valid);
      const summary=enough?comparableSummary(valid.map(row=>read(analysis(row.log))),read(analysis(entry.log))):null;
      result.push({id,text:summary?`${label}: ${summary.change>=0?'+':''}${summary.change} vs median ${summary.typical} (MAD ${summary.mad}) · ${summary.withinVariation?'within normal variation':'outside the usual spread'}.`:
        `${label}: needs current measurements and at least four comparable readings spanning 21 days.`});
    }
  }
  return [...result,...trainingSignals(state,entry)];
}
