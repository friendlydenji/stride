import {activitySplits} from './splits.mjs?v=0.12.0';
import {ACTIVITY_CONTEXTS} from './activity-scope.mjs?v=0.12.0';

const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
const number=value=>value==null||Number.isFinite(value);
const string=value=>typeof value==='string';
const context=value=>value==null||Object.hasOwn(ACTIVITY_CONTEXTS,value);
const numericArray=value=>Array.isArray(value)&&value.every(number);

export function validateActivityDetails(log,date) {
  if(!context(log.activityContext))return 'Invalid activity context.';
  const recovery=log.recovery;
  if(recovery!=null&&(!object(recovery)||recovery.checkinDate!==date||
    ['rhr','hrv','rhrDelta','hrvRatio'].some(key=>!number(recovery[key]))||
    !object(recovery.baselineCounts)||['rhr','hrv'].some(key=>
      !Number.isInteger(recovery.baselineCounts[key])||recovery.baselineCounts[key]<0)))return 'Invalid activity recovery context.';
  const evaluation=log.evaluation;
  if(evaluation!=null&&(!object(evaluation)||evaluation.version!=='activity-1'||
    !Array.isArray(evaluation.sections)||!Array.isArray(evaluation.notAssessed)||
    evaluation.sections.some(section=>!object(section)||!string(section.id)||!Array.isArray(section.statements)||
      section.statements.some(item=>!object(item)||!string(item.text)||!object(item.inputs)))||
    evaluation.notAssessed.some(item=>!object(item)||!string(item.id)||!string(item.reason))))return 'Invalid activity evaluation.';
  const imported=log.importedActivity;
  if(!imported)return null;
  if(!context(imported.activityContext)||imported.analysisStatus!=null&&
    (!object(imported.analysisStatus)||!string(imported.analysisStatus.reason)))return 'Invalid imported activity status.';
  const an=imported.analysis;
  if(an?.version!=='track-3')return null;
  if(!context(an.context)||!context(imported.activityContext)||an.status!=='analyzed')return 'Invalid track analysis.';
  let splits;
  try { splits=activitySplits(an); } catch { return 'Invalid track splits.'; }
  if(!Array.isArray(an.splits)||splits.some(split=>!object(split)||!(split.km>0)||
    ['km','movingSec','elapsedSec','hr','cad','gain','loss','gapSec'].some(key=>!number(split[key]))))return 'Invalid track splits.';
  const drift=an.effort?.efficiency?.drift;
  if(drift!=null&&(!object(drift)||['startHr','endHr','minutes','startSpeed','endSpeed','breakSec'].some(key=>!number(drift[key]))))return 'Invalid heart-rate drift.';
  const anT=an.anT;
  if(anT!=null&&(!object(anT)||typeof anT.valid!=='boolean'||(anT.reason!=null&&!string(anT.reason))||
    ['startMin','avgHr','last20Hr','last10Hr','paceSecPerKm','paceChangePct','gainPerKm','longestMin'].some(key=>!number(anT[key]))))return 'Invalid anaerobic threshold test.';
  const sensitivity=an.sensitivity??an.effort?.sensitivity;
  if(sensitivity!=null&&(!Array.isArray(sensitivity)||sensitivity.length!==2||sensitivity.some(item=>
    !object(item)||!Number.isFinite(item.hrMax)||!number(item.index)||
    item.zones!=null&&(!numericArray(item.zones)||item.zones.length!==5))))return 'Invalid heart-rate sensitivity.';
  const profile=an.profile;
  if(profile!=null&&(!object(profile)||!numericArray(profile.d)||profile.d.length>120||!profile.d.every(Number.isFinite)||
    Object.keys(profile).some(key=>!['step','d','ele','spd','hr','gap'].includes(key))||
    ['ele','spd','hr',...(profile.gap==null?[]:['gap'])].some(key=>!numericArray(profile[key])||profile[key].length!==profile.d.length)))return 'Invalid track profile.';
  return null;
}
