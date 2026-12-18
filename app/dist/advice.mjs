// Local advice engine: reads the user's imported runs and thresholds and proposes the one thing worth doing next.
// Rule-based, offline and explainable: every item carries the numbers it rests on and a confidence label.
// It proposes and the user decides: nothing changes the plan until the user accepts, and nothing here feeds the
// response model, forecasts or VDOT. Safety rules run first and silence test and intensity advice.
import {activityEntries,activitiesOn} from './records.mjs?v=0.12.0';
import {classifyActivity,hrMaxFor} from './activity-role.mjs?v=0.12.0';
import {isRunningActivity} from './activity-scope.mjs?v=0.12.0';
import {aerobicProfile,aetReading,AET_RULES,ANT_WINDOW_DAYS,ADS_RULES} from './aerobic-profile.mjs?v=0.12.0';
import {EVALUATION_RULES} from './activity-evaluation.mjs?v=0.12.0';
import {addDays,baseSessions,readiness,kneeLocked,validateDayEdit} from './engine.mjs?v=0.12.0';
import {ADVICE_LIMITS} from './advice-state.mjs?v=0.12.0';
import {t} from './i18n.mjs?v=0.12.0';

export const ADVICE_RULES=Object.freeze({
  painDays:7,           // any recorded pain in this window keeps advice to easy running or rest
  hardRestDays:2,       // tests wait this long after a hard session; the sources ask for a rested athlete
  easyRuns:3,           // the last easy runs that are looked at
  easyOffRuns:2,        // how many of them must run too hard before the easy-run cap is advised
  easyWindowDays:14,
  easyCapFrac:.7,       // Zone 2 ceiling used when AeT is not measured (top of Z2 in effort-metrics.mjs)
  retestStepBpm:5,      // Uphill Athlete: repeat a low-drift test about 5 bpm higher
  bracketBpm:4,         // AeT known to within this many bpm needs no further test
  horizonDays:7,        // how far ahead a suggested session may be placed
  followDays:3,         // days after the planned day in which a matching run is looked for
  snoozeDays:7,longSnoozeDays:21,repeatDismissals:2,
  capacityDays:28,      // tests are advised only after a run of at least testMinMinutes in this window
  testMinMinutes:40,
  staleDays:10,         // no imported run for this long: ask for a fresh import
  aetMinutes:60,        // 15 min warm-up + 45 min steady, giving 40+ min after the app drops the warm-up
  antMinutes:55         // 15 min warm-up + 30 min test + 10 min cool-down
});
const HARD_KINDS=['tempo','interval','long','marathon','hill','b2b'];
const DAY=86400000;
const finite=Number.isFinite;
const idx=date=>Math.floor(Date.parse(date+'T00:00:00Z')/DAY);
const between=(a,b)=>idx(b)-idx(a);
const pct=x=>Math.round(x*100);

const AET_STEPS=Object.freeze(['Warm up 10–15 minutes, easing up until your heart rate steadies.',
  'Keep it conversational: you can speak in full sentences.',
  'A chest strap or arm band is more accurate than a wrist sensor for this test.',
  'Import the file. Stride reads the drift and tells you what it means.']);
const ANT_STEPS=Object.freeze(['Test when rested, after a 15-minute warm-up at or below your AeT heart rate.',
  'Press lap, then run as hard as you can hold for 30 minutes on flat ground or a treadmill. No walking.',
  'Do not go out too fast: the aim is a steady effort you can hold for all 30 minutes.',
  'A guide, not a rule: effort 6–7/10 for the first 5 minutes, 7–8 to minute 10, 8 to minute 20, 8–9 to minute 25, then about 9.',
  'If you cannot hold it for 30 minutes, try again in a few days, or build more base for 3–4 weeks first.']);

function shareAbove(log) {
  const z=log.importedActivity?.analysis?.effort?.zones;
  if(!z||!Array.isArray(z.minutes)||z.minutes.length!==5)return null;
  const total=z.minutes.reduce((n,m)=>n+m,z.belowMin||0),share=z.minutes.slice(2).reduce((n,m)=>n+m,0)/total;
  return finite(share)?share:null;
}

function context(state,asOf) {
  const all=activityEntries(state).filter(e=>isRunningActivity(e.log)&&e.date<=asOf);
  // Roles are only needed for recent runs, and classifying an activity costs more than anything else here.
  const runs=all.filter(e=>between(e.date,asOf)<ADVICE_RULES.capacityDays).map(e=>({...e,role:classifyActivity(state,e).role}));
  const within=days=>runs.filter(e=>between(e.date,asOf)<days);
  const pained=activityEntries(state).filter(e=>e.date<=asOf&&between(e.date,asOf)<ADVICE_RULES.painDays&&e.log.pain>0)
    .sort((a,b)=>b.log.pain-a.log.pain||b.date.localeCompare(a.date));
  const easy=within(ADVICE_RULES.easyWindowDays).filter(e=>['easy','recovery'].includes(e.role)&&shareAbove(e.log)!=null)
    .sort((a,b)=>b.date.localeCompare(a.date)).slice(0,ADVICE_RULES.easyRuns);
  return {runs,maxHr:hrMaxFor(state),profile:aerobicProfile(state,asOf),ready:readiness(state,asOf),
    pain:pained[0]||null,painHold:kneeLocked(state,asOf),
    hardRecent:within(ADVICE_RULES.hardRestDays).some(e=>e.role==='quality'),
    canHold:within(ADVICE_RULES.capacityDays).some(e=>e.log.minutes>=ADVICE_RULES.testMinMinutes),
    easy,runCount:all.length,lastRunAge:all.length?between(all.at(-1).date,asOf):null};
}

// ---------- placing a suggestion on the calendar ----------
const rawSession=s=>({key:s.sessionKey,type:s.type,minutes:s.minutes,time:s.time,
  ...(s.type==='run'?{runKind:s.runKind,...(s.quality?{quality:s.quality}:{}),...(s.trail?{trail:true,ascentMetres:s.ascentMetres??null}:{})}:{}),
  ...(s.type==='strength'?{strengthVariant:s.strengthVariant}:{})});
const rawDay=(state,date)=>state.dayEdits?.[date]?.sessions.map(s=>({...s}))||baseSessions(state,date).filter(s=>s.type!=='rest').map(rawSession);

function hardBefore(state,date) {
  for(let k=1;k<=ADVICE_RULES.hardRestDays;k++){
    const day=addDays(date,-k);
    if(activitiesOn(state,day).some(e=>isRunningActivity(e.log)&&classifyActivity(state,e).role==='quality'))return true;
    if(k===1&&baseSessions(state,day).some(s=>s.type==='run'&&HARD_KINDS.includes(s.runKind)))return true;
  }
  return false;
}
// A free day, or a planned easy run, with no hard session just before it.
function testDay(state,asOf) {
  const reserved=new Set((state.advice?.accepted||[]).map(a=>a.sessionDate));
  for(let i=0;i<=ADVICE_RULES.horizonDays;i++){
    const date=addDays(asOf,i);
    if(reserved.has(date)||activitiesOn(state,date).length)continue;
    const planned=baseSessions(state,date).filter(s=>s.type!=='rest');
    const easy=planned.length===1&&planned[0].type==='run'&&planned[0].runKind==='easy';
    if((planned.length===0||easy)&&!hardBefore(state,date))return {date,replaces:easy?planned[0]:null};
  }
  return null;
}
function nextEasyRun(state,asOf) {
  for(let i=0;i<=ADVICE_RULES.horizonDays;i++){
    const date=addDays(asOf,i);
    if(activitiesOn(state,date).length)continue;
    if(baseSessions(state,date).some(s=>s.type==='run'&&s.runKind==='easy'))return date;
  }
  return null;
}
function sessionAction(state,asOf,{kind,minutes,runKind,title,note}) {
  const day=testDay(state,asOf);
  if(!day)return null;
  const time=day.replaces?.time||state.times?.[day.date]||state.profile.time;
  return {type:'session',date:day.date,replaces:Boolean(day.replaces),note:t(note).slice(0,300),
    sessions:[{key:day.replaces?.sessionKey||`advice-${kind}`,type:'run',minutes,time,runKind,title:t(title).slice(0,100)}]};
}

// ---------- the rules ----------
function aetPlan(profile,asOf) {
  const aet=profile.aet,step=ADVICE_RULES.retestStepBpm;
  if(!aet)return {mode:'first',evidence:t(`No AeT reading in the last ${AET_RULES.windowDays} days.`)};
  if(aet.kind==='exact')return null;
  if(aet.kind==='below')return {mode:'lower',hr:aet.ceilingHr-step,evidence:t(`Your latest steady run drifted above ${AET_RULES.passDriftPct}% from ${aet.ceilingHr} bpm, so AeT is below that.`)};
  if(finite(aet.ceilingHr)&&aet.ceilingHr-aet.hr<=ADVICE_RULES.bracketBpm)return null;
  const hr=finite(aet.ceilingHr)?Math.min(aet.hr+step,aet.ceilingHr-1):aet.hr+step;
  return {mode:'higher',hr,evidence:t(`Your steadiest run started at ${aet.hr} bpm with ${aet.driftPct}% drift, so AeT is at least that.`)};
}

export function buildAdvice(state,asOf) {
  const ctx=context(state,asOf),{profile,maxHr}=ctx,items=[],rules=ADVICE_RULES;
  const aet=profile.aet,ant=profile.ant,ads=profile.ads;
  const blocked=Boolean(ctx.pain||ctx.painHold);
  const tired=['easy','stop','off'].includes(ctx.ready.level);
  const testsOk=!blocked&&!tired&&!ctx.hardRecent&&maxHr!=null&&ctx.canHold;
  const add=item=>items.push({confidence:'high',evidence:[],steps:[],action:null,...item});

  if(blocked)add({kind:'pain',priority:1,title:'Pain was recorded: keep it easy',
    body:'Skip tests and hard efforts until the pain settles. Easy running or rest only. If the pain lasts or gets worse, see a physiotherapist or doctor.',
    evidence:[ctx.pain?t(`Highest pain in the last ${rules.painDays} days: ${ctx.pain.log.pain}/10 on ${ctx.pain.date}.`):t('A pain hold is active in your profile.')]});
  if(maxHr==null)add({kind:'setup',priority:2,title:'Add your max heart rate',
    body:'Heart-rate zones, easy-run checks, AeT and the AnT test all need it. Use a value you have recorded in a hard effort.',
    evidence:['No max heart rate is saved in your profile.']});
  if(!blocked&&tired)add({kind:'recover',priority:3,title:ctx.ready.level==='easy'?'Keep today easy':'Rest today',
    body:ctx.ready.level==='easy'?'Your check-in shows signs of lower readiness. Run easy or rest, and leave tests and hard sessions for another day.':
      'Your check-in says to rest. Leave running and tests for another day.',evidence:ctx.ready.reasons});

  // Easy runs that were not easy. With a measured AeT the test is average heart rate against it; otherwise the app's Zone 2.
  if(maxHr!=null&&ctx.easy.length>=rules.easyOffRuns){
    const zoneCap=Math.round(maxHr*rules.easyCapFrac),exact=aet?.kind==='exact',fromAet=finite(aet?.hr)&&(exact||aet.hr>zoneCap);
    const cap=fromAet?aet.hr:zoneCap,date=nextEasyRun(state,asOf);
    const shares=ctx.easy.map(e=>shareAbove(e.log)),averages=ctx.easy.map(e=>e.log.importedActivity?.analysis?.avgRunHr);
    const off=fromAet?averages.filter(h=>finite(h)&&h>cap).length:shares.filter(x=>x>EVALUATION_RULES.easyZoneShare).length;
    if(off>=rules.easyOffRuns){
      const average=shares.reduce((n,x)=>n+x,0)/shares.length;
      add({kind:'easy-cap',priority:exact?4:9,confidence:exact?'high':fromAet?'medium':'low',zoneShare:Math.round(average*100)/100,target:{hr:cap},
        title:`Keep easy runs under ${cap} bpm`,
        body:fromAet?'Easy running builds the aerobic base only below AeT. When your heart rate passes the limit, slow down or walk until it settles.':
          'Easy running builds the aerobic base only below AeT. This limit is a rough default, so measure your AeT to set it properly.',
        evidence:[fromAet?t(`${off} of your last ${shares.length} easy runs averaged above ${cap} bpm.`):
            t(`${off} of your last ${shares.length} easy runs spent more than ${pct(EVALUATION_RULES.easyZoneShare)}% of the time above Zone 2.`),
          t(`Those runs averaged ${pct(average)}% of the time in Zone 3–5.`),
          fromAet?t(exact?`Your AeT is about ${aet.hr} bpm.`:`Your AeT is at least ${aet.hr} bpm.`):
            t(`No AeT reading yet, so ${cap} bpm is the Zone 2 limit (${pct(rules.easyCapFrac)}% of max).`)],
        action:date?{type:'note',date,replaces:false,
          note:t(`Easy run: keep heart rate under ${cap} bpm. Slow down or walk when you pass it.`).slice(0,300),
          sessions:rawDay(state,date)}:null});
    }
  }

  // AeT: measure it, then narrow it.
  if(testsOk){
    const plan=aetPlan(profile,asOf);
    if(plan){
      const start=plan.hr?t(`Settle at about ${plan.hr} bpm, then hold that pace for 45 minutes on flat ground or a treadmill: no walking, no hills, no speeding up.`):
        t('Then hold one constant pace for 45 minutes on flat ground or a treadmill: no walking, no hills, no speeding up.');
      const titles={first:'Measure your AeT with a steady run',higher:`Repeat your AeT run about ${rules.retestStepBpm} bpm higher`,lower:'Repeat your AeT run at a lower heart rate'};
      add({kind:'aet-test',priority:5,title:titles[plan.mode],target:plan.hr?{hr:plan.hr}:null,
        body:plan.mode==='first'?`A steady 45-minute run shows where your aerobic threshold is: drift under ${AET_RULES.passDriftPct}% means you started below it.`:
          plan.mode==='higher'?'Drift stayed low, so you have room. A slightly higher start shows where AeT really is.':
          'The last run drifted too much. A lower start shows where AeT really is.',
        evidence:[plan.evidence],steps:[AET_STEPS[0],start,...AET_STEPS.slice(1)],
        action:sessionAction(state,asOf,{kind:'aet-test',minutes:rules.aetMinutes,runKind:'easy',title:'AeT test · steady run',
          note:plan.hr?`AeT test: warm up 10–15 min, then hold one constant pace for 45 min starting at about ${plan.hr} bpm. Flat ground, no walking.`:
            'AeT test: warm up 10–15 min, then hold one constant conversational pace for 45 min. Flat ground, no walking.'})});
    }
  }

  // ADS verdicts.
  if(ads&&aet&&ant&&!blocked){
    const evidence=[t(aet.kind==='exact'?`AeT: about ${aet.hr} bpm.`:`AeT: at least ${aet.hr} bpm.`),t(`Your AnT is ${ant.hr} bpm.`),
      t(`Gap: ${ads.gapPct}% of AnT heart rate (limit ${ADS_RULES.gapPct}%).`)];
    if(ads.state==='deficient')add({kind:'ads-deficient',priority:6,title:'Build easy volume before adding intensity',
      body:`Your AeT is more than ${ADS_RULES.gapPct}% below your AnT heart rate. Do most running below AeT for 4–6 weeks, then repeat the AeT run.`,evidence});
    if(ads.state==='within'&&!tired&&!ctx.hardRecent)add({kind:'ads-within',priority:8,title:'Your aerobic base can take some intensity',
      body:'AeT is within 10% of AnT heart rate. Add hard sessions gradually and keep most of your running below AeT.',evidence});
  }

  // AnT: needs an AeT to compare with.
  if(testsOk&&aet&&finite(aet.hr)&&(!ant||ads?.state==='check')){
    add({kind:'ant-test',priority:7,title:ads?.state==='check'?'Repeat your AnT test':'Measure your AnT with a 30-minute test',
      body:ads?.state==='check'?'Your AeT is not below your AnT, so one reading is off. A steady hard effort will show which.':
        'With an AeT in hand, an AnT test completes the pair and shows whether your aerobic base is developed.',
      evidence:[ant?t('Your AeT is not below your AnT.'):t(`No AnT test in the last ${ANT_WINDOW_DAYS} days.`)],steps:ANT_STEPS,
      action:sessionAction(state,asOf,{kind:'ant-test',minutes:rules.antMinutes,runKind:'tempo',title:'AnT test · 30 min hardest steady',
        note:'AnT test: warm up 15 min at or below AeT, then 30 min as hard as you can hold on flat ground, no walking. Cool down 10 min.'})});
  }

  if(!ctx.runCount)add({kind:'consistency',priority:10,title:'Import your first run',
    body:'Advice starts once Stride has seen your runs. Import a GPX, TCX or FIT file from your watch.',evidence:['No imported runs yet.']});
  if(ctx.runCount&&ctx.lastRunAge>=rules.staleDays)add({kind:'consistency',priority:10,title:'Import your latest run',
    body:'Advice uses your recent runs. Import a file to refresh it.',evidence:[t(`Your last imported run was ${ctx.lastRunAge} days ago.`)]});

  // Feedback: skip what was put off or is already in progress.
  const record=state.advice||{},hidden=kind=>{
    const d=record.dismissed?.[kind];
    if(d&&d.until>asOf)return true;
    const pendingKinds=(record.accepted||[]).filter(a=>a.sessionDate&&asOf<=addDays(a.sessionDate,rules.followDays)).map(a=>a.kind);
    return pendingKinds.includes(kind)||['aet-test','ant-test'].includes(kind)&&pendingKinds.some(k=>['aet-test','ant-test'].includes(k));
  };
  const visible=items.filter(i=>i.kind==='pain'||i.kind==='setup'||!hidden(i.kind)).sort((a,b)=>a.priority-b.priority);
  return {asOf,items:visible,followUps:followUps(state,asOf),profile};
}

// ---------- user decisions ----------
export function applyAdvice(state,kind,asOf) {
  const item=buildAdvice(state,asOf).items.find(i=>i.kind===kind);
  if(!item?.action)return {ok:false,reason:'This advice no longer applies or has no free day.'};
  const {action}=item,edit={sessions:action.sessions,note:action.note},issue=validateDayEdit(edit);
  if(issue)return {ok:false,reason:issue};
  state.dayEdits||={};state.dayEdits[action.date]=edit;
  delete state.skips?.[action.date];delete state.sessionSkips?.[action.date];delete state.restDays?.[action.date];
  state.advice||={dismissed:{},accepted:[]};
  state.advice.dismissed||={};delete state.advice.dismissed[kind];
  state.advice.accepted=[...(state.advice.accepted||[]),{kind,date:asOf,sessionDate:action.date,
    ...(item.target?.hr?{hr:item.target.hr}:{}),...(finite(item.zoneShare)?{zoneShare:item.zoneShare}:{})}].slice(-ADVICE_LIMITS.accepted);
  return {ok:true,date:action.date};
}
export function dismissAdvice(state,kind,asOf) {
  state.advice||={dismissed:{},accepted:[]};
  state.advice.dismissed||={};
  const count=(state.advice.dismissed[kind]?.count||0)+1,days=count>=ADVICE_RULES.repeatDismissals?ADVICE_RULES.longSnoozeDays:ADVICE_RULES.snoozeDays;
  state.advice.dismissed[kind]={count,until:addDays(asOf,days)};
}

// ---------- results of earlier advice ----------
export function followUps(state,asOf) {
  const out=[],seen=new Set(),rules=ADVICE_RULES;
  const entries=activityEntries(state).filter(e=>isRunningActivity(e.log)&&between(e.date,asOf)<=21+rules.followDays+1).map(e=>({...e,role:classifyActivity(state,e).role}));
  for(const rec of [...(state.advice?.accepted||[])].reverse()){
    if(seen.has(rec.kind)||between(rec.date,asOf)>21)continue;
    seen.add(rec.kind);
    const day=rec.sessionDate||rec.date,from=day,to=addDays(day,rules.followDays);
    const inWindow=entries.filter(e=>e.date>=from&&e.date<=to&&e.date<=asOf);
    const waiting=asOf<=to;
    const pending={kind:rec.kind,status:'pending',text:t(`Planned for ${day}. Import the run afterwards to see the result.`)};
    const missed={kind:rec.kind,status:'missed',text:t(`No matching run was imported by ${to}. You can ask for this advice again later.`)};
    if(rec.kind==='aet-test'){
      const readings=inWindow.map(e=>({e,r:aetReading(e.log,e.role)})).filter(x=>x.r);
      const hit=readings.find(x=>x.r.eligible)||readings[0];
      if(!hit)out.push(waiting?pending:missed);
      else if(!hit.r.eligible)out.push({kind:rec.kind,status:'done',text:t(`Your run on ${hit.e.date} did not count as an AeT test. See its evaluation for the reason.`)});
      else{
        const {driftPct:d,hr}=hit.r,date=hit.e.date;
        out.push({kind:rec.kind,status:'done',text:hit.r.kind==='above'?t(`Result of your AeT run on ${date}: drift ${d}% from ${hr} bpm. That starting heart rate was above AeT.`):
          hit.r.kind==='exact'?t(`Result of your AeT run on ${date}: drift ${d}% from ${hr} bpm. AeT is about this heart rate.`):
          t(`Result of your AeT run on ${date}: drift ${d}% from ${hr} bpm. AeT is at least this heart rate.`)});
      }
    }else if(rec.kind==='ant-test'){
      const hit=inWindow.map(e=>({e,a:e.log.importedActivity?.analysis?.anT})).filter(x=>x.a);
      const good=hit.find(x=>x.a.valid&&x.e.role==='quality');
      if(good)out.push({kind:rec.kind,status:'done',text:t(`Result of your AnT test on ${good.e.date}: average heart rate ${good.a.avgHr} bpm over 30 minutes.`)});
      else if(hit.length)out.push({kind:rec.kind,status:'done',text:t(`Your run on ${hit[0].e.date} did not count as an AnT test. See its evaluation for the reason.`)});
      else out.push(waiting?pending:missed);
    }else if(rec.kind==='easy-cap'){
      const later=entries.filter(e=>e.date>rec.date&&['easy','recovery'].includes(e.role)).map(e=>shareAbove(e.log)).filter(s=>s!=null);
      if(!later.length)out.push({kind:rec.kind,status:'pending',text:t('No easy run has been imported since you accepted this.')});
      else out.push({kind:rec.kind,status:'done',text:t(`Easy runs since: ${later.length}. Average time above Zone 2: ${pct(later.reduce((n,s)=>n+s,0)/later.length)}% (before: ${pct(rec.zoneShare??0)}%).`)});
    }
  }
  return out;
}
