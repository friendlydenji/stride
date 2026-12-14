import {baselines,validateCheckin} from './engine.mjs?v=0.12.0';

export const RECOVERY_RULES=Object.freeze({baselineDays:14,rhrAbove:7,hrvBelow:0.8,revisions:5});
export const RECOVERY_FIELDS=['rhr','rhrSource','hrv','metric','device'];

export function recoveryInput(form) {
  return Object.fromEntries(RECOVERY_FIELDS.filter(key=>form.has(key)).map(key=>[key,form.get(key)]));
}

export function recoveryFor(state,date,reading=state.checkins[date]) {
  if(!reading||reading.rhr==null&&reading.hrv==null)return null;
  const matching=Object.fromEntries(Object.entries(state.checkins).map(([day,checkin])=>[day,
    (checkin.rhrSource||'')===(reading.rhrSource||'')?checkin:{...checkin,rhr:null}]));
  const baseline=baselines({...state,checkins:matching},date,reading.metric,reading.device);
  return {
    checkinDate:date,rhr:reading.rhr??null,rhrSource:reading.rhrSource||null,
    hrv:reading.hrv??null,metric:reading.metric||null,device:reading.device||null,
    rhrDelta:reading.rhr!=null&&baseline.rhr!=null?+(reading.rhr-baseline.rhr).toFixed(1):null,
    hrvRatio:reading.hrv!=null&&baseline.hrv>0?+(reading.hrv/baseline.hrv).toFixed(3):null,
    baselineCounts:{rhr:baseline.rhrCount,hrv:baseline.hrvCount}
  };
}

export function mergeRecovery(state,date,input={}) {
  const old=state.checkins[date],next={...old};
  for(const key of RECOVERY_FIELDS) {
    // Blank optional inputs leave existing measurements in the morning check-in.
    const text=String(input[key]??'').trim();
    if(!text)continue;
    if(key==='device'&&text.length>80)return {issue:'HRV measurement source must be at most 80 characters.'};
    next[key]=key==='rhr'||key==='hrv'?Number(text):text;
  }
  if(next.rhr==null&&next.hrv==null)return {checkins:state.checkins,recovery:null};
  if(!old)Object.assign(next,{partial:true,origin:'manual'});
  const issue=validateCheckin(next);
  if(issue)return {issue};
  if(old&&RECOVERY_FIELDS.every(key=>old[key]===next[key]))return {
    checkins:state.checkins,recovery:recoveryFor(state,date,old)
  };
  if(old) {
    const {revisions=[],...previous}=old;
    next.revisions=[...revisions,previous].slice(-RECOVERY_RULES.revisions);
  }
  return {checkins:{...state.checkins,[date]:next},recovery:recoveryFor(state,date,next)};
}
