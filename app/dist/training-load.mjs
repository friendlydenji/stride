// Training load from the journal: fitness (42-day), fatigue (7-day) and form, as exponentially weighted
// averages of daily session-RPE load (minutes x RPE, Foster et al.). Banister-style impulse-response,
// the same idea behind CTL / ATL / TSB in other tools.
// One unit only: heart-rate TRIMP from imports is never mixed in. API-derived Strava records are excluded.
// Informational: nothing here feeds the response model, readiness, plan adjustments or race forecasts.
import {activityEntries,isManual} from './records.mjs?v=0.10.2';

export const LOAD_VERSION='load-1';
export const LOAD_CONFIG={fitnessDays:42,fatigueDays:7,minActivities:6,minHistoryDays:14,chartDays:42};
const DAY=86400000;
const dayIndex=d=>Math.floor(Date.parse(d+'T00:00:00Z')/DAY);
const dateOf=i=>new Date(i*DAY).toISOString().slice(0,10);
const round=(n,d=1)=>Math.round(n*10**d)/10**d;
const loadOf=log=>{
  if(Number.isFinite(log.load)&&log.load>=0)return log.load;
  return Number.isFinite(log.minutes)&&Number.isFinite(log.rpe)&&log.minutes>=0&&log.rpe>=0?log.minutes*log.rpe:null;
};

export function dailyLoads(state,endDate=null){
  const days={};let activities=0;
  for(const {date,log} of activityEntries(state)){
    if(!isManual(log)||endDate&&date>endDate)continue;
    const load=loadOf(log);if(load==null)continue;
    days[date]=(days[date]||0)+load;activities++;
  }
  return {days,activities};
}

export function trainingLoad(state,endDate,config={}){
  const c={...LOAD_CONFIG,...config},{days,activities}=dailyLoads(state,endDate);
  const dates=Object.keys(days).sort();
  if(!dates.length)return {version:LOAD_VERSION,enough:false,reason:'No completed sessions with effort yet.'};
  const first=dates[0],history=dayIndex(endDate)-dayIndex(first)+1;
  if(history<c.minHistoryDays||activities<c.minActivities)return {version:LOAD_VERSION,enough:false,reason:`Needs at least ${c.minActivities} sessions over ${c.minHistoryDays} days. You have ${activities} over ${history}.`,history,activities};
  const kF=1-Math.exp(-1/c.fitnessDays),kA=1-Math.exp(-1/c.fatigueDays),points=[];
  let fitness=0,fatigue=0;
  for(let i=dayIndex(first);i<=dayIndex(endDate);i++){
    const date=dateOf(i),load=days[date]||0,prevForm=fitness-fatigue;
    fitness+=(load-fitness)*kF;fatigue+=(load-fatigue)*kA;
    points.push({date,load,fitness,fatigue,form:prevForm});
  }
  const last=points.at(-1),weekAgo=points.length>7?points.at(-8):null,building=history<c.fitnessDays;
  return {
    version:LOAD_VERSION,enough:true,endDate,firstDate:first,history,activities,activeDays:dates.length,building,
    fitness:round(last.fitness),fatigue:round(last.fatigue),form:round(last.form),
    rampPerWeek:weekAgo?round(last.fitness-weekAgo.fitness):null,
    // Short-term against long-term load. While fitness is still warming up from zero the ratio is misleading, so it is withheld.
    ratioPct:!building&&last.fitness>0?Math.round((last.fatigue/last.fitness-1)*100):null,
    points:points.slice(-c.chartDays).map(p=>({date:p.date,load:round(p.load,0),fitness:round(p.fitness),fatigue:round(p.fatigue)}))
  };
}
