import {isTrailGoal,MAX_TRAIL_SESSION_MINUTES} from './foundation.mjs?v=0.12.0';
import {validateActivityDetails} from './activity-backup.mjs?v=0.12.0';
import {validateRaceSnapshots} from './race-snapshots.mjs?v=0.12.0';
import {buildProgram,validProgram,PROGRAM_VERSION,PROGRAM_EXERCISES,strengthItems,strengthMinutes,planWeeks,planDays,validatePlan} from './program.mjs?v=0.12.0';
import {overlayProgression,executable,validExerciseLog,LADDERS} from './progression.mjs?v=0.12.0';
import {personalDecision,targetEffort} from './response-model.mjs?v=0.12.0';
import {activityEntries,activitiesOn,activityForSession,isManual} from './records.mjs?v=0.12.0';
import {validateSchedule} from './calendar-plan.mjs?v=0.12.0';
import {trainingPaces} from './vdot.mjs?v=0.12.0';
import {reconcileActivity} from './activity-role.mjs?v=0.12.0';
import {validateAdviceState} from './advice-state.mjs?v=0.12.0';
// Conservative planning heuristics; not a diagnostic or rehabilitation model.
export const DAY = 86400000;
export const keyDate = (date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
export const dateObj = key => new Date(key + 'T12:00:00+07:00');
export const addDays = (key, n) => keyDate(new Date(+dateObj(key) + n * DAY));
export const daysBetween = (a, b) => Math.round((+dateObj(b) - +dateObj(a)) / DAY);
export const monday = key => addDays(key, -(dateObj(key).getUTCDay() + 6) % 7);
export const initialState = today => ({version: 2, start: today, onboarded:false, profile: {height:null,weight:null,pace:null,weeklyKm:0,weeklyRuns:3,experience:'new',kneeHold:false,upperHold:false,allHold:false,returnMode:false,band:false,time:'06:30'}, checkins:{}, logs:{}, skips:{}, moves:{}, times:{}, reviews:{}, timer:null});
export function shiftMonth(key,n){const d=dateObj(key);return new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+n,1,5)).toISOString().slice(0,10);}
export const MODEL_VERSION='goal-plan-3 + VDOT + personal-response + activity-role-1';
export {buildProgram,PROGRAM_VERSION,planWeeks,planDays,validatePlan};
export function programFor(state){return validProgram(state.program)&&state.program.start===state.start?state.program:buildProgram(state.profile,state.start);}
export function ensureProgram(state){state.program=programFor(state);return state.program;}
export const RUN_TYPES={
  easy:{name:'Easy',vi:'Easy running',effort:'2–4/10',purpose:'Build aerobic consistency; speak in full sentences.'},
  long:{name:'Long · easy',vi:'Longest run of the week',effort:'2–4/10',purpose:'Extend easy endurance at a conversational effort.'},
  marathon:{name:'Marathon pace',vi:'Controlled marathon effort',effort:'5–6/10',purpose:'Practice controlled goal-distance effort using the current fitness anchor.'},
  tempo:{name:'Tempo',vi:'Controlled sustained running',effort:'6–7/10',purpose:'Run at a controlled effort, speaking in short phrases.'},
  interval:{name:'Interval',vi:'Fast repetitions with recovery',effort:'7–8/10 during work',purpose:'Short fast efforts with walking or jogging recovery; no maximal sprinting.'},
  hill:{name:'Hill session',vi:'Controlled uphill running or hiking',effort:'4–5/10',purpose:'Keep the uphill effort controlled and descend easily.'},
  b2b:{name:'Back-to-back easy run',vi:'Easy endurance the day after the long run',effort:'2–4/10',purpose:'Keep the second run easy. Use the current recovery assessment to set the duration.'},
  runwalk:{name:'Run / walk',vi:'Build or return to running',effort:'2–4/10 while running',purpose:'Alternate easy running and walking; monitor the session and next-morning response.'}
};
export function formatPace(value){if(!Number.isFinite(value))return null;const seconds=Math.round(value*60);return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;}
export function returningToRun(state,date){
  if(!state.profile.returnMode)return false;
  const start=state.profile.returnSince||state.profile.clearedOn||date;
  const successful=activityEntries(state).filter(({date:d,log:l})=>isManual(l)&&d>=start&&d<date&&l.type==='run'&&l.minutes>=20&&l.pain===0&&l.rpe<=4);
  return new Set(successful.map(x=>x.date)).size<3;
}
export function qualityReady(state,date){
  if(state.profile.experience==='new'&&weekIndex(state,date)<8||returningToRun(state,date)||kneeLocked(state,date)||state.profile.allHold)return false;
  if(state.profile.qualityReady)return true;
  const runs=activityEntries(state).filter(({date:d,log:l})=>isManual(l)&&d<date&&daysBetween(d,date)<=28&&l.type==='run');
  return runs.length>=6&&runs.every(({log:l})=>l.pain===0&&l.rpe<=6)&&Object.entries(state.checkins).filter(([d,c])=>d<date&&daysBetween(d,date)<=14&&c.pain===0).length>=5;
}
export function recentResponse(state,date,type){
  const logs=activityEntries(state).filter(({date:d,log:l})=>isManual(l)&&d<date&&daysBetween(d,date)<=21&&l.type===type).reverse().slice(0,3);
  const hard=logs.filter(({log:l})=>l.rpe>=9||l.rpe>(l.session?.targetRpe??(l.type==='strength'?6:4))+1||l.assessment==='hard'||l.analysis?.label==='hard').length;
  return {count:logs.length,hard,easy:logs.filter(({log:l})=>l.rpe<=4&&l.pain===0).length,factor:hard>=2?.75:1,load7:activityEntries(state).filter(({date:d,log:l})=>isManual(l)&&d<date&&daysBetween(d,date)<=7).reduce((sum,{log:l})=>sum+l.minutes*l.rpe,0)};
}
export const EXERCISES=PROGRAM_EXERCISES;
const mean = a => a.length ? a.reduce((s,x)=>s+x,0)/a.length : null;
export function baselines(state, date, metric='RMSSD', device='') {
  const entries = Object.entries(state.checkins).filter(([key]) => key < date && daysBetween(key,date) <= 28).map(([,c])=>c);
  const rhr = entries.filter(c=>c.rhr!=null).map(c=>c.rhr);
  const hrv = entries.filter(c=>c.hrv!=null && c.metric===metric && c.device===device && device).map(c=>c.hrv);
  return {rhr: rhr.length>=14?mean(rhr):null, hrv:hrv.length>=14?mean(hrv):null, rhrCount:rhr.length, hrvCount:hrv.length};
}
export function readiness(state,date) {
  const c = state.checkins[date];
  if(c?.redFlag) return {level:'stop',title:'Rest · seek prompt assessment',reasons:['Reported warning signs: major swelling, locking, giving way or inability to bear weight.'],factor:0};
  if(c?.ill) return {level:'stop',title:'Prioritize rest',reasons:['You reported fever or illness.'],factor:0};
  if(c?.fatigue===5)return {level:'stop',title:'Rest due to exhaustion',reasons:['You rated exhaustion 5/5.'],factor:0};
  if(c?.available===0) return {level:'off',title:'Rest today',reasons:['No time is available. This session is not automatically moved to another day.'],factor:0};
  const reasons=[];
  if(c?.sleep!=null && c.sleep<6)reasons.push('Less than six hours of sleep.');
  if(c?.fatigue>=4)reasons.push('High reported fatigue.');
  if(c?.soreness>=6)reasons.push('High muscle soreness.');
  const b=baselines(state,date,c?.metric,c?.device);
  if(c?.rhr!=null && b.rhr && c.rhr>=b.rhr+7)reasons.push('Resting heart rate is at least 7 bpm above baseline.');
  if(c?.hrv!=null && b.hrv && c.hrv<b.hrv*.8)reasons.push('HRV is below 80% of the baseline from the same measurement source.');
  return {level:reasons.length?'easy':c?'normal':'unknown',title:reasons.length?'Reduce load today':c?'Keep the planned load':'No check-in today',reasons:reasons.length?reasons:['No signal supports increasing load.'],factor:reasons.length?.75:1};
}
export function kneeLocked(state,date) {
  // A later pain-free check-in never clears an existing pain hold by itself.
  const painEntries=Object.entries(state.checkins).filter(([d,c])=>d<=date && (c.redFlag || c.pain>0&&['knee','ankle','hip','other','back'].includes(c.painArea||'knee')));
  return state.profile.kneeHold || painEntries.some(([d])=>!state.profile.clearedOn || d>=state.profile.clearedOn);
}
export function weekIndex(state,date){return Math.floor(daysBetween(state.start,date)/7);}
function legacyBaseSession(state,date) {
  const n=daysBetween(state.start,date);
  if(n<0||n>=planDays(state))return null;
  const slot=n%7,w=Math.floor(n/7),program=programFor(state),week=program.weeks[w],p=program.baseline;
  const variant=slot===0?'A':slot===2?'B':slot===6?'C':null;
  const type=variant?'strength':slot===4||slot===3&&p.weeklyRuns===2?'rest':'run';
  const run=type==='run'?week.runSlots[slot]:null;
  return {id:date,date,type,minutes:run?run.minutes:variant?week.strength[variant].minutes:0,
    runKind:run?.kind||null,plannedRunKind:run?.kind||null,quality:run?.quality||null,
    walkRun:type==='run'&&p.runWalkEntry&&w<8,strengthVariant:variant,
    dose:{...week.dose},exerciseCount:variant?week.strength[variant].count:0,
    title:type==='run'?`${RUN_TYPES[run.kind].name}${p.runWalkEntry&&w<8?' · run/walk':''}`:variant?`Calisthenics ${variant} + isometric`:'Rest day',
    time:state.times[date]||state.profile.time,week:w,phaseName:week.phaseName,
    deload:week.deload,provisional:w>0,reduced:false,baselinePace:p.pace};
}
export function baseSessions(state,date){
  const n=daysBetween(state.start,date),program=programFor(state),w=Math.max(0,Math.min(program.weeks.length-1,Math.floor(n/7))),week=program.weeks[w],edit=state.dayEdits?.[date];
  if(!edit&&(n<0||n>=planDays(state)))return [];
  if(!edit&&!week.days){const old=legacyBaseSession(state,date);return old?[{...old,sessionKey:'main',isPrimary:true}]:[];}
  const raw=edit?edit.sessions:week.days[n%7]?.sessions||[];
  if(!raw.length)return [{id:date,date,type:'rest',minutes:0,title:'Rest day',time:state.times[date]||state.profile.time,week:w,dose:{...week.dose},sessionKey:'main',isPrimary:true,dayEdited:!!edit,note:edit?.note||'',deload:week.deload}];
  return raw.map((item,index)=>{
    const requestedKind=item.runKind||item.kind||'easy',variant=item.strengthVariant||'A',minutes=item.minutes??(item.type==='strength'?week.strength[variant]?.minutes:30);
    const original=n>=0&&n<planDays(state)?(week.days?week.days[n%7]?.sessions.find(s=>s.key===item.key):item.key==='main'?week.runSlots[n%7]:null):null;
    const sameRun=item.type==='run'&&original&&(original.runKind||original.kind)===requestedKind;
    const shortQuality=item.type==='run'&&['tempo','interval','marathon'].includes(requestedKind)&&minutes<25,runKind=shortQuality?'easy':requestedKind;
    const quality=shortQuality?null:Object.hasOwn(item,'quality')?item.quality:sameRun?original.quality:null;
    const trail=item.type==='run'&&(program.version==='goal-plan-v4'||item.trail||['hill','b2b'].includes(runKind));
    const ascent=Number.isFinite(item.ascentMetres)?item.ascentMetres:sameRun?original.ascentMetres:null;
    return {id:date,date,type:item.type,minutes,title:item.title||(item.type==='run'?shortQuality?'Easy · short duration':RUN_TYPES[runKind]?.name||'Running':item.type==='strength'?`Calisthenics ${variant} + isometric`:item.type==='cross'?'Cross-training':'Recovery'),time:item.time||state.times[date]||state.profile.time,runKind:item.type==='run'?runKind:null,plannedRunKind:item.type==='run'?requestedKind:null,quality:quality||null,...(trail?{trail:true,ascentMetres:ascent??null}:{}),walkRun:item.type==='run'&&program.baseline.runWalkEntry&&w<8,strengthVariant:item.type==='strength'?variant:null,dose:{...week.dose,...item.dose},week:w,phaseName:week.phaseName,deload:week.deload,provisional:w>0,reduced:false,baselinePace:program.baseline.pace,sessionKey:item.key||'session-'+index,isPrimary:index===0,dayEdited:!!edit,note:edit?.note||'',...(shortQuality?{qualityReplaced:true,reason:'Sessions under 25 minutes switch to easy to allow warm-up and cool-down.'}:{})};
  });
}
export function baseSession(state,date,key){const sessions=baseSessions(state,date);return key?sessions.find(s=>s.sessionKey===key)||null:sessions[0]||null;}
export function daySessions(state,date,options={}){
 const planned=baseSessions(state,date).map(s=>sessionFor(state,date,{...options,sessionId:s.sessionKey})).filter(Boolean),seen=new Set(planned.map(s=>s.recordId).filter(Boolean));
 for(const entry of activitiesOn(state,date))if(!seen.has(entry.id))planned.push(sessionFor(state,date,{...options,recordId:entry.id}));
 return planned.filter(Boolean);
}
export function sessionFor(state,date,options={}) {
  if(options.recordId){const entry=activitiesOn(state,date).find(x=>x.id===options.recordId);if(!entry)return null;return {...(baseSession(state,date)||{date,week:Math.max(0,weekIndex(state,date))}),...entry.log.session,date,minutes:entry.log.minutes,done:true,log:entry.log,recordId:entry.id,sessionKey:entry.log.session?.sessionKey||'main'};}
  const outgoing=state.moves[date];
  const incoming=Object.entries(state.moves).find(([,target])=>target===date);
  let s=incoming?baseSession(state,incoming[0],options.sessionId):baseSession(state,date,options.sessionId);
  if(!s)return null;
  if(outgoing&&!incoming)return {...s,type:'rest',title:'Session moved',minutes:0,movedTo:outgoing};
  s={...s,date,originalDate:s.id,time:state.times[date]||s.time};
  const recorded=activityForSession(state,date,s.sessionKey)||(s.isPrimary&&state.logs[date]&&!state.logs[date].session?.sessionKey?{id:date,log:state.logs[date]}:null);
  if(recorded)return {...s,...recorded.log.session,minutes:recorded.log.minutes,done:true,log:recorded.log,recordId:recorded.id};
  if(state.skips[date]||state.sessionSkips?.[date]?.[s.sessionKey])return {...s,skipped:true,type:'rest',title:'Session skipped',minutes:0};
  const r=readiness(state,date),locked=kneeLocked(state,date),response=recentResponse(state,date,s.type);
  const referenceToday=options.today||keyDate(),forecast=options.forecast!==false&&date>referenceToday;
  s.original={...s};
  s.readiness=r.level;s.knee=locked;
  if(r.factor===0)return {...s,type:'rest',title:r.level==='off'?'Rest · unavailable':'Rest and monitor',minutes:0,reason:r.title};
  if(locked && s.type==='run'){
    if(forecast)return {...s,pendingRecovery:true,executable:false,reason:'Original run retained on the calendar; recovery confirmation is required before running. The pain hold does not expire automatically.'};
    s={...s,type:'recovery',title:'Gentle recovery',minutes:10,heldRun:true,executable:false,reason:'Running is held today; reassess at the next check-in.'};
  }
  if(locked && s.type==='strength')s={...s,title:`Calisthenics ${s.strengthVariant} · pain adjustment`,reason:'Keep the planned exercises visible and mark movements as held or confirmed pain-free.'};
  if(s.type!=='rest'&&(state.profile.allHold || state.profile.upperHold&&s.type==='strength'&&s.strengthVariant!=='S'))s={...s,type:'recovery',title:'Rest and breathing',minutes:5,reason:'Hold exercises that load the painful area.'};
  if(s.type!=='rest' && r.factor<1)s={...s,minutes:Math.max(5,Math.floor(s.minutes*r.factor)),reduced:true};
  else if(s.type!=='rest'&&response.factor<1)s={...s,minutes:Math.max(5,Math.floor(s.minutes*response.factor)),reduced:true,reason:'Two of the last three matching sessions exceeded target effort or were rated too hard.'};
  const avail=state.checkins[date]?.available;
  const dayContext=dayContextFor(state,date,s),budget=avail==null?null:Math.max(0,Math.floor((avail-dayContext.recordedMinutes)*s.minutes/Math.max(1,s.minutes+dayContext.plannedMinutes)));
  if(budget!=null&&s.minutes>budget){if(budget===0)s={...s,type:'rest',title:'Daily available time used',minutes:0,shortened:true};else if(budget<=10)s={...s,type:'recovery',title:'Breathing and relaxation',minutes:budget,shortened:true};else s={...s,minutes:budget,shortened:true};}
  if(state.reviews[s.week-1]==='deload'&&s.type!=='rest')s={...s,minutes:Math.max(5,Math.round(s.minutes*.8)),reduced:true,reason:'Previous weekly review: reduce this week by 20% from the baseline.'};
  const previous=state.logs[addDays(date,-1)];
  if(!state.profile.schedule&&previous&&previous.sport!=='trail'&&previous.actualRole!=='long'&&['run','strength'].includes(s.type)&&previous.type===s.type&&previous.session?.plannedType&&previous.session.plannedType!==previous.type)s={...s,type:'recovery',minutes:10,title:'Recovery after an unplanned session',unexpectedSpacing:true,reason:'Yesterday included an unplanned activity of the same type. Today switches to recovery to retain spacing.'};
  if(s.type==='run'&&state.profile.returnMode){
    const since=state.profile.returnSince||state.profile.clearedOn||date,bridgeWeek=Math.max(0,Math.floor(daysBetween(since,date)/7)),cap=20+3*bridgeWeek;
    if(returningToRun(state,date)||s.minutes>cap)s={...s,minutes:Math.min(s.minutes,cap),runKind:'runwalk',walkRun:true,returnBridge:true,reason:'Return-to-run bridge: use a separate cap rather than jumping to the later plan load.'};
  }
  if(s.type==='run'&&['tempo','interval','marathon','hill'].includes(s.runKind)&&(s.reduced||s.shortened&&s.minutes<25))s={...s,runKind:'easy',title:'Easy · reduced load',qualityReplaced:true,reason:'Recovery or available time does not support the quality session.'};
  s=reconcileActivity(state,date,s);
  if(s.type==='strength'){
    if(s.reduced||s.shortened)s={...s,dose:{...s.dose,rpe:Math.min(5,s.dose?.rpe||5)}};
    const estimated=strengthMinutes(exercisesFor(state,s).filter(executable),s.strengthVariant||'A');
    s.minutes=s.shortened?Math.min(s.minutes,estimated):estimated;
  }
  if(s.dayEdited&&s.type==='strength'){const requested=baseSession(state,date,s.sessionKey)?.minutes;if(requested&&requested<s.minutes)s={...s,minutes:requested,shortened:true};}
  if(['run','strength'].includes(s.type)){
    s.dayContext=dayContextFor(state,date,s);
    const candidates=doseCandidates(state,s),personal=personalDecision(state,date,s,candidates,{forecast});
    const choice=candidates.find(c=>c.key===personal.selectedKey)||candidates[0];
    s={...s,personal};
    if(choice.key!=='base')s={...s,minutes:choice.minutes,learnedDose:choice.learnedDose||null,runKind:choice.runKind||s.runKind,personalAdjusted:true,title:s.type==='run'&&choice.runKind==='easy'&&choice.runKind!==s.runKind?'Easy · personal model':s.title,reason:personal.reason};
  }
  if(budget!=null&&s.minutes>budget){s={...s,minutes:budget,shortened:true};if(s.type==='strength')s.minutes=Math.min(budget,strengthMinutes(exercisesFor(state,s).filter(executable),s.strengthVariant||'A'));if(s.type==='run'&&budget<25&&['tempo','interval','marathon'].includes(s.runKind))s={...s,runKind:'easy',title:'Easy · time limit'};}
  return s;
}
function dayContextFor(state,date,current){
 const context={runDose:0,strengthDose:0,crossDose:0,minutes:0,targetSum:0,minutesByType:{run:0,strength:0,cross:0,recovery:0},recordedMinutes:0,plannedMinutes:0},seen=new Set();
 const add=(type,minutes,effort,recorded=false)=>{if(type==='rest')return;const key=type==='run'?'runDose':type==='strength'?'strengthDose':type==='cross'?'crossDose':null;if(key)context[key]+=minutes*effort;context.minutes+=minutes;context.minutesByType[type]=(context.minutesByType[type]||0)+minutes;context.targetSum+=minutes*effort;context[recorded?'recordedMinutes':'plannedMinutes']+=minutes;};
 for(const other of baseSessions(state,date)){if(other.sessionKey===current.sessionKey)continue;const recorded=activityForSession(state,date,other.sessionKey)||(other.isPrimary&&state.logs[date]&&!state.logs[date].session?.sessionKey?{id:date,log:state.logs[date]}:null);if(recorded){seen.add(recorded.id);if(isManual(recorded.log))add(recorded.log.type,recorded.log.minutes,targetEffort({...recorded.log.session,type:recorded.log.type}),true);}else if(!state.skips[date]&&!state.sessionSkips?.[date]?.[other.sessionKey])add(other.type,other.minutes,targetEffort(other));}
 for(const record of activitiesOn(state,date))if(isManual(record.log)&&!seen.has(record.id)&&(record.log.session?.sessionKey||'main')!==current.sessionKey)add(record.log.type,record.log.minutes,targetEffort({...record.log.session,type:record.log.type}),true);
 return context;
}
function doseCandidates(state,s){
  const base={key:'base',label:'Keep current dose',minutes:s.minutes,runKind:s.runKind,targetRpe:targetEffort(s)},candidates=[base];
  if(s.type==='run'){
    for(const factor of s.trail?[.65,.8]:[.65,.8,1.05,1.1]){const minutes=Math.round(s.minutes*factor);if(minutes<15||minutes>Math.min(state.profile.maxRunMinutes||120,state.checkins[s.date]?.available??240))continue;const runKind=minutes<25&&['tempo','interval','marathon'].includes(s.runKind)?'easy':s.runKind;candidates.push({key:'run-'+factor,label:`${minutes} min ${runKind}`,minutes,runKind,targetRpe:targetEffort({...s,runKind})});}
    if(['tempo','interval','marathon'].includes(s.runKind))candidates.push({key:'easy',label:'Switch quality session to easy',minutes:s.minutes,runKind:'easy',targetRpe:4});
  }else{
    for(const learnedDose of ['fewerReps','lessSets','extraSet']){
      const items=exercisesFor(state,{...s,learnedDose}),minutes=strengthMinutes(items.filter(executable),s.strengthVariant||'A');
      if(minutes>s.minutes&&(s.reduced||s.shortened||s.deload)||minutes>(state.checkins[s.date]?.available??240))continue;
      candidates.push({key:learnedDose,label:({fewerReps:'Reduce each set by 2 reps / 5 seconds',lessSets:'Remove one set per exercise',extraSet:'Add one set to one primary exercise'})[learnedDose],minutes,learnedDose,targetRpe:targetEffort(s)});
    }
  }
  return candidates;
}
export function exercisesFor(state,s){
  if(s.type!=='strength')return [];
  const program=programFor(state),dose=s.dose||program.weeks[Math.min(program.weeks.length-1,Math.max(0,s.week||0))].dose;
  const items=strengthItems(program.baseline,dose,s.strengthVariant||'A',false,!!(s.reduced||s.shortened));
  const active=overlayProgression(items,state,s);let added=false;
  return active.map(e=>{
    if(!s.learnedDose||!executable(e))return e;
    let sets=e.sets,reps=e.reps,holdSeconds=e.holdSeconds;
    if(s.learnedDose==='lessSets')sets=Math.max(1,sets-1);
    if(s.learnedDose==='fewerReps'){reps=Math.max(4,reps-2);holdSeconds=Math.max(10,holdSeconds-5);}
    if(s.learnedDose==='extraSet'&&!added&&e.kind==='strength'&&sets<4){sets++;added=true;}
    return {...e,sets,reps,holdSeconds,dose:e.kind==='iso'?`${sets} × ${holdSeconds} sec${e.unilateral?' / side':''}`:`${sets} × ${reps} reps${e.unilateral?' / side':''}`};
  });
}
function trailPrescription(s){
 const kind=s.runKind||'easy', meta=RUN_TYPES[kind]||RUN_TYPES.easy,total=s.minutes;
 const warm=Math.min(5,Math.floor(total/2)),cool=Math.min(5,total-warm),main=total-warm-cool;
 const block=(label,minutes,role,detail)=>({label,minutes,role,detail,paceRange:null,targetDistanceKm:null});
 const effort=kind==='hill'?RUN_TYPES.hill:kind==='b2b'?RUN_TYPES.b2b:meta;
 const blocks=[block('Walk / easy jog warm-up',warm,'warmup','Start at an easy effort.')];
 if(main>0){
  if(kind==='hill'&&qualityValid(s.quality,kind)&&s.quality.reps*s.quality.work+(s.quality.reps-1)*s.quality.recovery<=main){
   const {reps,work,recovery}=s.quality,used=reps*work+(reps-1)*recovery;
   blocks.push({...block('Controlled hill repetitions',used,'work',effort.purpose),reps,workMinutes:work,recoveryMinutes:recovery});
   if(main>used)blocks.push(block('Additional easy running',main-used,'easy','Use an easy effort.'));
  }else blocks.push(block(effort.name,main,'work',effort.purpose));
 }
 blocks.push(block('Walk / easy jog cool-down',cool,'cooldown','Finish at an easy effort.'));
 const ascentMetres=Number.isFinite(s.ascentMetres)?
  Math.floor(s.ascentMetres*Math.min(1,total/(s.original?.minutes||total||1))):null;
 return {kind,...effort,trail:true,ascentMetres,paceText:null,paceRange:null,paceValue:null,total,blocks,targetDistanceKm:null};
}

export function runPrescription(state,s){
 if(s.type!=='run')return null;
 if(s.trail||['hill','b2b'].includes(s.runKind))return trailPrescription(s);
 if(['tempo','interval','marathon'].includes(s.runKind)&&s.minutes<25)return runPrescription(state,{...s,runKind:'easy'});
 const kind=s.runKind||'easy',meta=RUN_TYPES[kind]||RUN_TYPES.easy,quality=['tempo','interval','marathon'].includes(kind),total=s.minutes;
 const warm=Math.min(quality?8:5,Math.floor(total/2)),cool=Math.min(5,total-warm),main=Math.max(0,total-warm-cool),modern=!!programFor(state).baseline.plan;
 const zones=modern?trainingPaces(state,s.date):null,zone=kind==='tempo'?'threshold':kind==='interval'?'interval':kind==='marathon'?'marathon':'easy';
 const legacyTarget=kind==='tempo'?state.profile.tempoPace:kind==='interval'?state.profile.intervalPace:state.profile.pace;
 const range=zones?.[zone]||(Number.isFinite(legacyTarget)?{min:legacyTarget,max:legacyTarget}:null),easyRange=zones?.easy||(Number.isFinite(state.profile.pace)?{min:state.profile.pace,max:state.profile.pace}:null);
 const paceText=range?`${formatPace(range.min)}–${formatPace(range.max)}/km${modern?(zones.provisional?' · provisional':' · Daniels-based'):' · supplied reference'}`:'Pace not calibrated · use the effort target';
 const block=(label,minutes,role,paceRange,detail,extra={})=>({label,minutes,role,paceRange:paceRange||null,targetDistanceKm:paceRange?Math.round(minutes/((paceRange.min+paceRange.max)/2)*1000)/1000:null,detail,...extra});
 const blocks=[block(quality?'Easy jog warm-up':'Walk / easy jog warm-up',warm,'warmup',easyRange,'Start comfortably and gradually. Do not begin running through pain.')];
 if(kind==='tempo'||kind==='marathon'){
  const q=qualityValid(s.quality,kind)?s.quality:{reps:kind==='marathon'?1:2,work:kind==='marathon'?15:4,recovery:kind==='marathon'?0:2},recovery=q.recovery,reps=Math.max(1,Math.min(q.reps,Math.floor((main+recovery)/(1+recovery)))),work=Math.min(q.work,Math.max(1,Math.floor((main-(reps-1)*recovery)/reps))),used=reps*work+(reps-1)*recovery;
  blocks.push(block(`${reps} × ${work} min ${kind}`,used,'work',range,`Work: ${paceText}; RPE ${meta.effort}. ${recovery?`Easy jog ${recovery} min between repetitions.`:'Continuous controlled running.'}`,{reps,workMinutes:work,recoveryMinutes:recovery,workDistanceKm:range?Math.round(work/((range.min+range.max)/2)*1000)/1000:null}));
  if(main>used)blocks.push(block('Additional easy running',main-used,'easy',easyRange,'Return to a conversational effort.'));
 }else if(kind==='interval'){
  const q=qualityValid(s.quality,kind)?s.quality:{reps:4,work:1,recovery:2},work=q.work,recovery=q.recovery;
  if(main<work+recovery)return runPrescription(state,{...s,runKind:'easy'});
  const reps=Math.max(1,Math.min(q.reps,Math.floor(main/(work+recovery)))),used=reps*(work+recovery);
  blocks.push(block(`${reps} × (${work} min fast + ${recovery} min easy)`,used,'work',range,`Work: ${paceText}; RPE ${meta.effort}. Jog or walk during recovery; do not sprint.`,{reps,workMinutes:work,recoveryMinutes:recovery,workDistanceKm:range?Math.round(work/((range.min+range.max)/2)*1000)/1000:null}));
  if(main>used)blocks.push(block('Additional easy running',main-used,'easy',easyRange,'Stay conversational.'));
 }else if(s.walkRun||kind==='runwalk'){
  blocks.push(block(`${Math.floor(main/2)} × (1 min easy run + 1 min walk)${main%2?' + 1 min walk':''}`,main,'runwalk',null,`Running portions: ${paceText}; RPE ${meta.effort}. Walking pace is not inferred from running pace.`,{runPaceRange:range}));
 }else blocks.push(block(kind==='long'?'Long run at easy effort':'Easy running',main,'work',range,`${paceText}; RPE ${meta.effort}. Speak in full sentences; slow down or walk when needed.`));
 blocks.push(block('Walk / easy jog cool-down',cool,'cooldown',easyRange,'Record symptoms after the session and the next morning.'));
 // A work/recovery block has two paces: estimate its distance from both rather than fast pace over the whole block.
 for(const b of blocks)if(b.role==='work'&&b.workMinutes!=null&&b.recoveryMinutes){const workTime=b.reps*b.workMinutes,recoveryTime=b.minutes-workTime;b.targetDistanceKm=range&&easyRange?Math.round((workTime/((range.min+range.max)/2)+recoveryTime/((easyRange.min+easyRange.max)/2))*1000)/1000:null;}
 const targetDistanceKm=blocks.every(b=>b.targetDistanceKm!=null)?Math.round(blocks.reduce((n,b)=>n+b.targetDistanceKm,0)*1000)/1000:null;
 return {kind,...meta,paceText,paceValue:range?(range.min+range.max)/2:null,paceRange:range,paceZone:zone,vdot:zones?.vdot??null,paceSource:zones?.source||'Supplied reference',provisional:zones?.provisional??true,paceReason:zones?.[zone]?.reason||zones?.reason||'A user-entered pace reference, not a measured fitness score.',fitness:zones,total,blocks,targetDistanceKm};
}
export function resolveProtection(state,date,review){
  if(!review.clearArea)return null;
  if(review.pain!==0||review.redFlag||review.ill)return 'Resume only when currently pain-free, without warning signs or illness.';
  if(!review.recoveryReady)return 'Confirm recovery first; for running, daily activity and a 30-minute walk must be pain-free.';
  const lower=['lower','all'].includes(review.clearArea),upper=['upper','all'].includes(review.clearArea);
  if(state.profile.allHold&&review.clearArea!=='all')return 'Multiple areas are protected: assess all areas before confirming recovery.';
  if(lower){state.profile.kneeHold=false;delete state.profile.painAreaHold;state.profile.clearedOn=date;state.profile.returnMode=true;state.profile.returnSince=date;state.profile.qualityReady=false;}
  if(upper)state.profile.upperHold=false;
  if(review.clearArea==='all')state.profile.allHold=false;
  return null;
}
export function canMove(state,from,to,today) {
  if(from===to)return 'Choose a different date.';
  if(from<today || to<today)return 'Only future sessions can be moved.';
  if(daysBetween(state.start,to)<0||daysBetween(state.start,to)>=planDays(state))return 'Choose a date within the selected plan.';
  if(state.logs[from]||state.skips[from]||state.moves[from]||Object.values(state.moves).includes(from))return 'This session is already logged or moved.';
  const source=sessionFor(state,from), target=sessionFor(state,to);
  if(!source || source.type==='rest')return 'There is no session to move on this day.';
  if(state.logs[to]||state.skips[to]||state.moves[to]||Object.values(state.moves).includes(to)||target?.type!=='rest')return 'The destination already has a session. Choose an empty rest day.';
  const original=baseSession(state,from).type;
  for(let i=-1;i<=1;i++){
    if(i===0)continue;
    const near=addDays(to,i);
    if(near===from)continue;
    const other=sessionFor(state,near);
    const underlying=other&&!other.skipped&&!other.done&&other.type!=='rest'?(baseSession(state,other.originalDate||near)?.type):other?.done?other.type:null;
    if(underlying===original)return 'Keep a rest day between matching session types when moving a legacy plan.';
  }
  return null;
}
export function explainDecision(state,date,options={}){
  const before=baseSession(state,date),after=sessionFor(state,date,options),r=readiness(state,date),c=state.checkins[date],type=before?.type,response=recentResponse(state,date,type);
  const reasons=[];
  if(kneeLocked(state,date))reasons.push(after?.pendingRecovery?'Keep the original future run visible, marked pending recovery and not executable.':'Lower-body pain has not been cleared: hold current running, retain individual exercise statuses and reassess at check-in.');
  if(state.profile.upperHold)reasons.push('Upper-body pain: hold strength training.');
  if(state.profile.allHold)reasons.push('Back or unclear pain: keep activity light and assess before increasing load.');
  if(r.level==='stop'||r.level==='off'||r.level==='easy')reasons.push(...r.reasons);
  if(response.factor<1)reasons.push('At least two of the last three matching sessions exceeded target effort or were rated too hard: reduce load.');
  if(after?.unexpectedSpacing)reasons.push(after.reason);
  if(after?.activityAdjusted)reasons.push(after.activityReason||after.reason);
  if(after?.personal)reasons.push(after.personal.reason);
  if(after?.shortened&&Number.isFinite(c?.available))reasons.push(`Only ${c.available} minutes available: shorten the session without catch-up training.`);
  if(after?.pendingFoundation)reasons.push(after.reason);
  if(after?.qualityReplaced)reasons.push(after.reason);
  if(before?.deload)reasons.push(`Week ${before.week+1} is a scheduled recovery week in the original plan.`);
  if(after?.returnBridge)reasons.push(after.reason);if(after?.reason&&state.reviews[after.week-1]==='deload')reasons.push(after.reason);if(!reasons.length)reasons.push(`Follow original week ${(before?.week||0)+1}: progression is already planned; reviews adjust only when needed.`);
  return {version:MODEL_VERSION,before,after,reasons,response,readiness:r,confidence:!state.onboarded?'Example only':c?'Reviewed today':'No check-in today'};
}
export function applyPainHold(state,review){
    if(review.pain>0||review.painReported||review.redFlag){
    const area=review.painArea||'knee';
    if(review.redFlag||['back','other'].includes(area)){state.profile.allHold=true;state.profile.kneeHold=true;state.profile.upperHold=true;}
    else if(['knee','ankle','hip'].includes(area)){state.profile.kneeHold=true;state.profile.painAreaHold=area;}
    else state.profile.upperHold=true;
    if(review.redFlag||['knee','ankle','hip','back','other'].includes(area))delete state.profile.clearedOn;
  }
}
export function reviewEligibility(state,w,today) {
  if(kneeLocked(state,today)||state.profile.upperHold||state.profile.allHold)return {ok:false,reason:'A painful area is protected: hold or reduce load.'};
  const start=addDays(state.start,w*7),end=addDays(start,6);
  if(today<=end)return {ok:false,reason:'Wait until the seven-day cycle ends before reviewing actual data.'};
  const dates=Array.from({length:7},(_,i)=>addDays(start,i));
  const actual=activityEntries(state).filter(({date,log})=>dates.includes(date)&&isManual(log));
  const done=new Set(actual.filter(({log})=>['run','strength','cross'].includes(log.type)&&log.minutes>=.8*(log.workoutTarget?.session?.minutes||log.session?.minutes||log.minutes)).map(x=>x.date));
  if(done.size<4)return {ok:false,reason:'Fewer than four completed sessions in this cycle.'};
  if(dates.some(d=>state.checkins[d]?.pain>0||actual.some(x=>x.date===d&&(x.log.pain>0||x.log.rpe>=8))||state.checkins[d]?.redFlag||state.checkins[d]?.ill||['easy','stop'].includes(readiness(state,d).level)))return {ok:false,reason:'This cycle includes pain, excessive effort or poor recovery signals.'};
  if(dates.filter(d=>state.checkins[d]?.pain===0).length<5)return {ok:false,reason:'At least five pain-free check-ins are needed before considering an increase.'};
  return {ok:true,reason:'Enough information to consider increasing one factor; an increase is optional.'};
}
export function validateCheckin(c){
  if(c.partial!=null&&typeof c.partial!=='boolean')return 'Invalid partial-data status.';
  const absent=v=>c.partial===true&&v==null;
  if(!absent(c.fatigue)&&(!Number.isFinite(c.fatigue)||c.fatigue<1||c.fatigue>5))return 'Choose actual fatigue from 1 to 5.';
  if(!absent(c.soreness)&&(!Number.isFinite(c.soreness)||c.soreness<0||c.soreness>10))return 'Enter actual muscle soreness from 0 to 10.';
  if(c.previousActivity!=null&&!['unknown','rest','logged'].includes(c.previousActivity))return 'Invalid previous-day activity confirmation.';
  if(c.rhrSource!=null&&(typeof c.rhrSource!=='string'||c.rhrSource.length>80))return 'Invalid resting-heart-rate measurement source.';
  if(!absent(c.pain)&&(!Number.isFinite(c.pain)||c.pain<0||c.pain>10))return 'Choose pain from 0 to 10.';
  if(c.pain>0&&!['knee','ankle','hip','back','shoulder','wrist','other'].includes(c.painArea))return 'Choose the painful area.';
  if(c.rhr!=null&&(!Number.isFinite(c.rhr)||c.rhr<25||c.rhr>220))return 'Resting heart rate must be 25–220 bpm.';
  if(c.hrv!=null&&(!Number.isFinite(c.hrv)||c.hrv<=0||c.hrv>500))return 'HRV must be greater than zero and no more than 500 ms.';
  if(c.hrv!=null&&(!c.device||!['RMSSD','SDNN'].includes(c.metric)))return 'Choose an HRV metric and measurement source.';
  if(c.sleep!=null&&(!Number.isFinite(c.sleep)||c.sleep<0||c.sleep>24))return 'Sleep duration must be 0–24 hours.';
  if(c.painFreeMoves!=null&&(!Array.isArray(c.painFreeMoves)||c.painFreeMoves.length>16||c.painFreeMoves.some(id=>!LADDERS[id])))return 'Invalid pain-free movement confirmation.';
  if(!absent(c.available)&&(!Number.isFinite(c.available)||c.available<0||c.available>240))return 'Available time must be 0–240 minutes.';
  return null;
}
function qualityValid(q,kind){return !!q&&typeof q==='object'&&!Array.isArray(q)&&['tempo','interval','marathon','hill'].includes(kind)&&(!q.kind||q.kind===kind)&&Number.isInteger(q.reps)&&q.reps>=1&&q.reps<=30&&Number.isFinite(q.work)&&q.work>=.25&&q.work<=60&&Number.isFinite(q.recovery)&&q.recovery>=0&&q.recovery<=30;}
export function validateDayEdit(edit){
 if(!edit||!Array.isArray(edit.sessions)||edit.sessions.length>4)return 'Each day supports at most four planned activities.';
 if(edit.note!=null&&(typeof edit.note!=='string'||edit.note.length>500))return 'Day note is too long.';
 const keys=new Set();
 for(const s of edit.sessions){
  if(!s||!['run','strength','cross','recovery'].includes(s.type)||typeof s.key!=='string'||!/^[\w:-]{1,100}$/.test(s.key)||keys.has(s.key))return 'Invalid activity or session key.';
  keys.add(s.key);
  if(!Number.isFinite(s.minutes)||s.minutes<1||s.minutes>(s.type==='run'&&(s.trail||['hill','b2b'].includes(s.runKind||s.kind))?MAX_TRAIL_SESSION_MINUTES:240))return s.type==='run'&&(s.trail||['hill','b2b'].includes(s.runKind||s.kind))?'Trail activities must be 1–330 minutes.':'Each activity must be 1–240 minutes.';
  if(s.trail!=null&&(s.type!=='run'||typeof s.trail!=='boolean'))return 'Invalid trail session.';
  if(s.ascentMetres!=null&&(s.type!=='run'||!Number.isInteger(s.ascentMetres)||s.ascentMetres<0||s.ascentMetres>4000))
   return 'Ascent must be a whole number from 0 to 4,000 metres.';
  if(s.time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(s.time))return 'Invalid activity time.';
  if(s.type==='run'&&!Object.hasOwn(RUN_TYPES,s.runKind||s.kind))return 'Choose a valid run type.';
  if(s.quality!=null&&(s.type!=='run'||!qualityValid(s.quality,s.runKind||s.kind)))return 'Invalid quality-session repetitions or recovery.';
  if(s.type==='strength'&&!['A','B','C','S'].includes(s.strengthVariant))return 'Choose strength session A, B, C or leg support.';
  if(s.title!=null&&(typeof s.title!=='string'||s.title.length>100))return 'Invalid session title.';
  if(s.dose!=null){
   if(typeof s.dose!=='object'||Array.isArray(s.dose))return 'Invalid strength dose.';
   for(const [key,max] of [['sets',6],['reps',30],['holdSeconds',120],['accessorySets',6],['rpe',10]])if(s.dose[key]!=null&&(!Number.isFinite(s.dose[key])||s.dose[key]<=0||s.dose[key]>max||['sets','reps','accessorySets'].includes(key)&&!Number.isInteger(s.dose[key])))return 'Invalid strength dose.';
  }
 }
 return null;
}
export function validateBackup(data){
  const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(+dateObj(d))&&keyDate(dateObj(d))===d;
  const validTime=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  const between=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
  const record=x=>x&&typeof x==='object'&&!Array.isArray(x);
  if(!record(data)||data.version!==2||!validDate(data.start)||typeof data.onboarded!=='boolean'||!record(data.profile))return 'This file is not a valid Stride v2 backup.';
  const forecastIssue=validateRaceSnapshots(data.raceSnapshots);
  if(forecastIssue)return forecastIssue;
  const adviceIssue=validateAdviceState(data.advice);
  if(adviceIssue)return adviceIssue;
  const p=data.profile;
  if(data.learning!=null&&(!record(data.learning)||typeof data.learning.enabled!=='boolean'))return 'Invalid personal-model settings.';
  if(data.program&&!validProgram(data.program))return 'The saved baseline plan is altered or invalid.';
  if(![false,true].includes(p.kneeHold)||!validTime(p.time)||!['new','regular'].includes(p.experience)||!Number.isInteger(p.weeklyRuns)||p.weeklyRuns<(p.plan?.goal==='strength'?0:1)||p.weeklyRuns>7||(p.weeklyKm!=null&&!between(p.weeklyKm,0,200))||(p.maxHr!=null&&!between(p.maxHr,120,230))||validateSchedule(p,data.start)||validatePlan(p))return 'Invalid profile data in the backup.';
  for(const [key,min,max] of [['height',100,230],['weight',25,250],['pace',3,20]])if(!(p[key]===null&&(!data.onboarded||key==='pace'&&isTrailGoal(p.plan?.goal)))&&!between(p[key],min,max))return 'Invalid profile measurements.';
  for(const k of ['checkins','logs','skips','moves','times','reviews'])if(!record(data[k])||Object.keys(data[k]).length>10000)return 'Invalid history data.';
  for(const [d,l] of Object.entries(data.logs))if(!validDate(d)||!record(l))return 'Invalid activity log.';
  for(const [d,c] of Object.entries(data.checkins))if(!validDate(d)||!record(c)||validateCheckin(c))return 'Invalid check-in in the backup.';
  if(data.extraLogs!=null&&(!record(data.extraLogs)||Object.keys(data.extraLogs).length>10000))return 'Invalid additional-activity list.';
  for(const [id,l] of Object.entries(data.extraLogs||{}))if(!/^[\w:-]{1,100}$/.test(id)||Object.hasOwn(data.logs,id)||!record(l)||!validDate(l.date))return 'Invalid additional-activity ID or date.';
  for(const {date:d,log:l} of activityEntries(data))if(!validDate(d)||!record(l)||!between(l.minutes,1,1440)||!between(l.rpe,1,10)||!between(l.pain,0,10)||!['run','strength','cross','recovery'].includes(l.type)||!record(l.session)||l.session.type!==l.type||typeof l.session.title!=='string'||l.session.title.length>100||!between(l.session.minutes,0,1440)||!validTime(l.session.time)||l.note!=null&&(typeof l.note!=='string'||l.note.length>500)||l.distance!=null&&!between(l.distance,0,l.origin==='user_file'?1000:100))return 'Invalid activity log.';
  for(const {date:d,log:l} of activityEntries(data)){
    const activityIssue=validateActivityDetails(l,d);if(activityIssue)return activityIssue;
    if(l.exercises!=null&&(!Array.isArray(l.exercises)||l.exercises.length>16||l.exercises.some(e=>!validExerciseLog(e))||new Set(l.exercises.map(e=>e.id)).size!==l.exercises.length))return 'Invalid exercise sets or variants.';
    if(l.assessment!=null&&!['auto','easy','target','hard','pain','schedule','changed'].includes(l.assessment))return 'Invalid review assessment.';
    if(l.origin!=null&&!['manual','user_file','strava'].includes(l.origin))return 'Invalid data origin.';
    if(l.importFingerprint!=null&&(typeof l.importFingerprint!=='string'||l.importFingerprint.length>200))return 'Invalid import fingerprint.';
    if(l.sourceFilename!=null&&(typeof l.sourceFilename!=='string'||l.sourceFilename.length>255))return 'Invalid import filename.';
    if(l.importedActivity!=null){
      const a=l.importedActivity;if(!record(a)||a.origin!=='user_file'||a.distanceKm!=null&&!between(a.distanceKm,0,1000)||a.elapsedMinutes!=null&&!between(a.elapsedMinutes,0,1440)||a.movingMinutes!=null&&!between(a.movingMinutes,0,1440)||a.timerMinutes!=null&&!between(a.timerMinutes,0,1440)||a.date!=null&&!validDate(a.date)||a.laps!=null&&(!Array.isArray(a.laps)||a.laps.length>200||a.laps.some(x=>!record(x))))return 'Invalid imported activity.';
      for(const key of ['name','source','sourceFile','sourceActivityId','sourceFormat','fingerprint'])if(a[key]!=null&&(typeof a[key]!=='string'||a[key].length>500))return 'Invalid imported activity metadata.';
      for(const lap of a.laps||[])for(const [key,max] of [['distanceKm',1000],['minutes',1440],['elapsedMinutes',1440],['movingMinutes',1440],['averageHr',240]])if(lap[key]!=null&&!between(lap[key],0,max))return 'Invalid imported lap data.';
    }
    if(l.comparison!=null&&!record(l.comparison))return 'Invalid activity comparison.';
    if(l.benchmark!=null&&typeof l.benchmark!=='boolean')return 'Invalid benchmark confirmation.';
    if(l.elapsedMinutes!=null&&!between(l.elapsedMinutes,1,1440))return 'Invalid elapsed activity time.';
    if(l.paceReview!=null){const r=l.paceReview;if(!record(r)||!['easy','marathon','threshold','interval','repetition'].includes(r.zone)||r.comparable!==true||!between(r.targetMin,2,30)||!between(r.targetMax,r.targetMin,30)||!between(r.actualPace,2,30))return 'Invalid pace feedback.';}
    if(l.sport!=null&&!['run','trail','treadmill','strength','isometric','walk','hike','ride','recovery','other'].includes(l.sport))return 'Invalid sport.';
    if(l.actualRole!=null&&!['auto','easy','long','quality','strength','recovery','other'].includes(l.actualRole))return 'Invalid activity role.';
    for(const k of ['elevationGain','elevationLoss'])if(l[k]!=null&&!between(l[k],0,15000))return 'Invalid activity elevation.';
    if(l.averageHr!=null&&!between(l.averageHr,25,240))return 'Invalid activity heart rate.';
  }
  for(const key of ['dayEdits','restDays','sessionSkips'])if(data[key]!=null&&(!record(data[key])||Object.keys(data[key]).length>10000))return 'Invalid day edits.';
  for(const [d,e] of Object.entries(data.dayEdits||{}))if(!validDate(d)||validateDayEdit(e))return 'Invalid edited day.';
  for(const [d,v] of Object.entries(data.restDays||{}))if(!validDate(d)||v!==true)return 'Invalid actual-rest confirmation.';
  for(const [d,map] of Object.entries(data.sessionSkips||{}))if(!validDate(d)||!record(map)||Object.keys(map).length>4||Object.entries(map).some(([key,v])=>!/^[\w:-]{1,100}$/.test(key)||v!==true))return 'Invalid session-skip data.';
  for(const [d,v] of Object.entries(data.skips))if(!validDate(d)||v!==true)return 'Invalid skipped-day data.';
  for(const [d,v] of Object.entries(data.times))if(!validDate(d)||!validTime(v))return 'Invalid training time.';
  const targets=new Set();for(const [d,v] of Object.entries(data.moves)){if(!validDate(d)||!validDate(v)||d===v||targets.has(v)||data.moves[v])return 'Invalid moved-session data.';targets.add(v);}
  for(const [w,v] of Object.entries(data.reviews))if(!/^\d{1,4}$/.test(w)||!['hold','run','strength','deload'].includes(v))return 'Invalid cycle review.';
  return null;
}
