import {fitnessFor,GOAL_DISTANCES,vdotFromRace} from './vdot.mjs?v=0.10.2';

export const BENCHMARK_RULES=Object.freeze({distanceTolerance:.03,minimumRpe:8});

export function benchmarkSuggestion(state,date,log,id=null) {
  if(log.origin==='strava'||log.type!=='run'||log.sport==='trail'||log.pain!==0||log.rpe<BENCHMARK_RULES.minimumRpe||
    !Number.isFinite(log.rpe))return null;
  const target=Object.values(GOAL_DISTANCES).find(km=>Math.abs(log.distance/km-1)<=BENCHMARK_RULES.distanceTolerance);
  if(!target||vdotFromRace(log.distance,log.elapsedMinutes)==null)return null;
  const current=fitnessFor(state,date).vdot;
  const preview={...log,date,benchmark:true,session:log.session||{}};
  const candidate=id===date||!id&&!state.logs[date]?{...state,logs:{...state.logs,[date]:preview}}:
    {...state,extraLogs:{...state.extraLogs,[id||'zz-preview-benchmark']:preview}};
  return {target,current,confirmed:fitnessFor(candidate,date).vdot};
}
