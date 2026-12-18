import {isTrailGoal,MAX_TRAIL_SESSION_MINUTES,MAX_TRAIL_WEEKS,TRAIL_GOALS} from './foundation.mjs?v=0.12.0';
import {activeLanguage,html,loadLanguage,locale,t as translate,useLanguage} from './i18n.mjs?v=0.12.0';
import {evaluateActivity} from './activity-evaluation.mjs?v=0.12.0';
import {activityTrends,TREND_RULES} from './activity-trends.mjs?v=0.12.0';
import {evaluationMarkup,benchmarkMarkup} from './evaluation-view.mjs?v=0.12.0';
import {aerobicProfile} from './aerobic-profile.mjs?v=0.12.0';
import {aerobicProfileMarkup} from './aerobic-view.mjs?v=0.12.0';
import {buildAdvice,applyAdvice,dismissAdvice} from './advice.mjs?v=0.12.0';
import {adviceMarkup} from './advice-view.mjs?v=0.12.0';
import {benchmarkSuggestion} from './benchmark-suggestion.mjs?v=0.12.0';
import {mergeRecovery,recoveryInput} from './recovery-context.mjs?v=0.12.0';
import {recoveryMarkup} from './recovery-view.mjs?v=0.12.0';
import {icon} from './icons.mjs?v=0.12.0';
import {esc, field, select} from './form-fields.mjs?v=0.12.0';
import {completionForm} from './completion-form.mjs?v=0.12.0';
import {comparisonMarkup, importActivityForm, trackAnalysisMarkup, effortMarkup} from './import-view.mjs?v=0.12.0';
import {trainingLoad} from './training-load.mjs?v=0.12.0';
import {trainingLoadMarkup} from './load-view.mjs?v=0.12.0';
import {weekCalendar, monthCalendar, selectedDay, weekStrip} from './calendar-view.mjs?v=0.12.0';
import {openJournal} from './journal-storage.mjs?v=0.12.0';
import {migrateTimer, timerKey, timerText, toggleTimer} from './session-timer.mjs?v=0.12.0';
import {keyDate,dateObj,addDays,daysBetween,monday,initialState,formatPace,EXERCISES,baselines,readiness,kneeLocked,weekIndex,sessionFor,baseSession,baseSessions,daySessions,exercisesFor,canMove,reviewEligibility,validateCheckin,shiftMonth,applyPainHold,explainDecision,MODEL_VERSION,validateBackup,RUN_TYPES,runPrescription,resolveProtection,returningToRun,programFor as rawProgramFor,ensureProgram,buildProgram,validateDayEdit,validatePlan} from './engine.mjs?v=0.12.0';
import {planWeeks,planDays} from './engine.mjs?v=0.12.0';
import {fitnessFor,trainingPaces,forecastFor,formatDuration,captureRaceForecast,raceForecastHistory} from './vdot.mjs?v=0.12.0';
import {parseActivityFile,compareActivity,findActivityDuplicate,IMPORT_LIMITS,ACTIVITY_CONTEXTS,contextFor,applyActivityContext} from './activity-import.mjs?v=0.12.0';

import {LADDERS,GROUP_NAMES,progressionFor,validExerciseLog,executable} from './progression.mjs?v=0.12.0';
import {ASSESSMENTS,LOCAL_MODEL_VERSION,trainLocalModel,rebuildAnalyses} from './review-model.mjs?v=0.12.0';

import {RESPONSE_VERSION,MIN_RESPONSE_ROWS,TARGETS,trainResponseModel,clearResponseCache,compactDecision,targetEffort} from './response-model.mjs?v=0.12.0';

import {WEEKDAYS,normalizedSchedule,validateSchedule} from './calendar-plan.mjs?v=0.12.0';
import {activityEntries,activitiesOn} from './records.mjs?v=0.12.0';
import {detectionAgreement,ROLES,SPORTS,activityImpact,hrMaxFor,referenceLong,suggestedRunKind} from './activity-role.mjs?v=0.12.0';

const displayPlanText=value=>({'Xây nền':'Foundation','Tăng khối lượng':'Build volume','Tăng năng lực':'Build capacity','Tải cao & đánh giá':'Peak & assess','Phục hồi':'Recovery','Tăng tải':'Build','Tải cao nhất':'Peak load'}[value]||value);
function programFor(value){const p=rawProgramFor(value);return {...p,weeks:p.weeks.map(w=>({...w,phaseName:displayPlanText(w.phaseName),kind:displayPlanText(w.kind)}))};}
loadLanguage();
function updateDocumentLanguage(){
 if(document.documentElement)document.documentElement.lang=activeLanguage();
 document.title=translate('Stride — Build your next chapter');
 const description=document.querySelector('meta[name="description"]');
 description?.setAttribute?.('content',translate('Goal-based running and strength plans, VDOT pace guidance and activity reviews.'));
}
let today=keyDate();
const journal=openJournal({getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value)},window.StrideNativeStorage,validateBackup);
let state=journal.state||initialState(today), storageStatus=journal.status;
migrateTimer(state);
ensureProgram(state);
rebuildAnalyses(state);
let view=state.onboarded?'plan':'program',calendarView='week',weekStart=cycleStart(today),month=today.slice(0,7)+'-01',selected=today;
const app=document.querySelector('#app'),modal=document.querySelector('#modal');
const fmt=(d,options={day:'numeric',month:'long'})=>new Intl.DateTimeFormat(locale(),{timeZone:'Asia/Ho_Chi_Minh',...options}).format(dateObj(d));
const short=d=>fmt(d,{day:'2-digit',month:'2-digit'});
const num=n=>new Intl.NumberFormat(locale(),{maximumFractionDigits:1}).format(n);
const pace=n=>formatPace(n)??'—';
const typeName={run:'Running',strength:'Calisthenics',iso:'Isometric',recovery:'Recovery',rest:'Rest day',cross:'Supporting activity'};
function storageNotice(){
 const message=storageStatus|| (journal.recovery.length?'A recovery copy is available.':'');
 return message?html`<aside class="storage-notice" role="status"><span>${esc(translate(message))}</span><button class="text-btn" data-action="export-data">Export current journal</button>${journal.recovery.length?html`<button class="text-btn" data-action="export-recovery">Download recovery copy</button>`:''}</aside>`:'';
}
function save(){
 clearResponseCache(state);
 journal.save(state,message=>{
  storageStatus=message;
  const notice=document.querySelector('#storage-status');
  if(notice)notice.innerHTML=storageNotice();
 });
 try{trainResponseModel(state,today);}catch{toast('The model could not finish. Check its report before using predictions.');}
}
function toast(msg){const el=document.querySelector('#toast');el.textContent=translate(msg);el.classList.add('show');clearTimeout(toast.timeout);toast.timeout=setTimeout(()=>el.classList.remove('show'),4200);}
function openModal(content,wide=false){modal.className=wide?'wide':'';modal.innerHTML=html`<button class="modal-close icon-btn" data-action="close" aria-label="Close">${icon('close')}</button>${content}`;if(!modal.open)modal.showModal();}
function modalHeading(eyebrow,title,desc='',literalTitle=false){return html`<div class="modal-heading"><span class="eyebrow">${esc(translate(eyebrow))}</span><h2 id="modal-title">${esc(literalTitle?title:translate(title))}</h2>${desc?html`<p>${esc(translate(desc))}</p>`:''}</div>`;}
function sessionTitle(s){
 return s?.log?.activityName||s?.log?.importedActivity?.name||s?.dayEdited?s.title:translate(s?.title);
}
function badge(s){return html`<span class="tag ${s.type}">${icon(s.type)}${s.done?translate('Completed'):s.skipped?translate('Skipped'):translate(typeName[s.type])}</span>`;}
function cycleStart(d){if(d<state.start||d>=addDays(state.start,planDays(state)))return monday(d);return addDays(state.start,weekIndex(state,d)*7);}
function programWeekRow(week,program,trail){
 const sessionLabels=Object.values(week.runSlots).filter(run=>run.minutes>0).map(run=>
  html`<span>${run.minutes}′ ${esc(translate(RUN_TYPES[run.kind]?.name||run.kind))}</span>`).join('');
 const label=(name)=>esc(translate(name));
 return html`<tr class="${week.deload||week.taper?'deload-row':''}">
  <td><button data-action="program-week" data-week="${week.index}"><strong>Week ${week.number}</strong>
   <span>${esc(translate(week.kind))}</span></button></td>
  <td data-label="${label('Runs')}">${week.runCount??program.baseline.weeklyRuns}/${week.requestedRuns??program.baseline.weeklyRuns}</td>
  <td data-label="${label('Running')}"><strong>${week.runMinutes} min</strong>
   ${trail?html`<small>${num(week.ascentTarget)} m ascent</small>`:html`<small>≈ ${num(week.easyEquivalentKm)} easy-equivalent km</small>`}</td>
  <td data-label="${label('Sessions')}" class="program-week-sessions">${sessionLabels||label('No running')}</td>
  <td data-label="${label('Strength / support')}"><strong>${week.strengthCount??3} sessions · ${week.strengthSets} sets</strong></td>
  <td data-label="${label('Main dose')}">${week.dose.sets} × ${week.dose.reps} reps</td>
  <td data-label="${label('Hold / set')}">${week.dose.holdSeconds} sec</td>
  <td data-label="${label('Strength RPE')}">${week.dose.rpe}/10</td>
  <td data-label="${label('Total')}">${week.totalMinutes} min${week.limited?html`<small>Session cap applied</small>`:''}</td>
 </tr>`;
}
function programView(){
 const plan=programFor(state),trail=plan.version==='goal-plan-v4';
 const current=Math.max(0,Math.min(plan.weeks.length-1,weekIndex(state,today)));
 const peak=plan.weeks.reduce((highest,week)=>week.runMinutes>highest.runMinutes?week:highest);
 const readiness=plan.readiness,goal=translate(plan.goalName||'Hybrid training');
 return html`<div class="plan-stack"><section class="program-intro card"><div>
  <h2>${esc(goal)} · ${plan.weeks.length} weeks</h2>
  <p>${short(state.start)} – ${short(addDays(state.start,planDays(state)-1))}</p><p>${plan.baseline.weeklyRuns} + ${plan.weeks[current].strengthCount??3} runs + strength/support sessions per week</p>
  ${readiness?html`<p class="plan-readiness">${esc(translate(typeof readiness==='string'?readiness:readiness.status))}</p>
   ${readiness.reasons?.length?html`<details><summary>Preparation details</summary>
    <ul>${readiness.reasons.map(reason=>html`<li>${esc(translate(reason))}</li>`).join('')}</ul>
    <p>${esc(translate(readiness.notice||''))}</p></details>`:''}`:''}
  </div><div class="program-actions">
   <button class="btn coral" data-action="program-week" data-week="${current}">Open week ${current+1}</button>
   <button class="btn white" data-action="nav" data-view="profile">${esc(translate(state.onboarded?'Change plan':'Build my plan'))}</button>
  </div></section>
  ${forecastPanel()}
  <section class="card period-chart-card"><div class="section-title"><h2>Planned running time</h2>
   <div class="chart-key"><span><i></i>Build</span><span><i class="deload"></i>Recovery / taper</span></div></div>
   <div class="period-chart-scroll"><div class="period-bars" style="--week-count:${plan.weeks.length}">
    ${plan.weeks.map(week=>html`<button class="period-column ${week.deload||week.taper?'deload':''} ${week.index===current?'current':''}"
      data-action="program-week" data-week="${week.index}" aria-label="Week ${week.number}: ${week.runMinutes} running minutes">
      <i style="height:${peak.runMinutes?Math.max(2,week.runMinutes/peak.runMinutes*100):2}%"></i><b>${week.number}</b></button>`).join('')}
   </div></div></section>
  <section class="card program-table-card"><h2>Weekly plan</h2><div class="program-table-scroll"><table class="program-table">
   <thead><tr><th>Week</th><th>Runs</th><th>Running</th><th>Sessions</th><th>Strength / support</th><th>Main dose</th><th>Hold / set</th><th>Strength RPE</th><th>Total</th></tr></thead>
   <tbody>${plan.weeks.map(week=>programWeekRow(week,plan,trail)).join('')}</tbody></table></div></section>
 </div>`;
}
const MAIN_NAV=[
 ['plan','calendar','Today'],['model','settings','Coach'],['progress','chart','Progress'],['program','plan','Plan']
];
function navigation(className){
 return html`<nav class="${className}" aria-label="Main navigation">${MAIN_NAV.map(([id,glyph,label])=>html`
  <button class="nav-item ${view===id?'active':''}" data-action="nav" data-view="${id}" ${view===id?'aria-current="page"':''}>
   ${icon(glyph)}<span>${esc(translate(label))}</span></button>`).join('')}</nav>`;
}
function sidebar(){
 return html`<aside class="sidebar"><a class="brand" href="#" data-action="nav" data-view="plan"><span class="brand-mark"><i></i><i></i><i></i></span>stride<span class="brand-dot">.</span></a>${navigation('side-nav')}</aside>`;
}
function languagePicker(){
 const current=activeLanguage();
 return html`<label class="language-picker"><span class="language-label">Language</span>
  <select id="app-language"><option value="en" lang="en" ${current==='en'?'selected':''}>EN</option>
  <option value="vi" lang="vi" ${current==='vi'?'selected':''}>VI</option></select></label>`;
}
function header(){
 const title=MAIN_NAV.find(([id])=>id===view)?.[2]||'Profile';
 return html`<header class="topbar"><div class="page-title"><h1>${view==='plan'?fmt(today,{weekday:'long',day:'numeric',month:'long'}):esc(translate(title))}</h1>
  ${view==='plan'?todayWeekLabel():''}</div>
  <div class="top-actions">${languagePicker()}
   <details class="quick-actions"><summary aria-label="Activity and calendar actions">⋯</summary>
    <div class="quick-actions-list"><button class="text-btn" data-action="activity-import">${icon('plus')}Import activity</button>
    <button class="text-btn" data-action="export-ics">${icon('download')}Export .ics</button></div>
   </details>
   <button class="avatar profile-trigger" data-action="nav" data-view="profile" aria-label="Open profile">${icon('user')}<span>Profile</span></button>
  </div></header>`;
}
function closeQuickActions(restoreFocus=false){
 const menu=document.querySelector('.quick-actions[open]');
 if(!menu)return;
 menu.open=false;
 if(restoreFocus)menu.querySelector('summary')?.focus();
}
function kneeBanner(){return kneeLocked(state,today)||state.profile.upperHold||state.profile.allHold?html`<div class="knee-banner"><span class="banner-icon">${icon('shield')}</span><div><strong>Reduce load around the painful area.</strong><span>Pain was reported: sessions loading the affected area are on hold. HRV does not override this protection.</span></div><button data-action="knee-info">View adjustments${icon('chevron')}</button></div>`:'';}
function weekDays(){return Array.from({length:7},(_,i)=>addDays(weekStart,i));}
function todayWeekLabel(){
 const week=programFor(state).weeks[weekIndex(state,today)];
 return week?html`<p class="cycle-label">Week ${week.number}/${planWeeks(state)} · ${esc(translate(week.phaseName))}</p>`:'';
}
function calendarToolbar(){
 const weekly=calendarView==='week';
 const index=weekIndex(state,selected),plan=programFor(state),scope=plan.weeks[index];
 const heading=weekly?`${fmt(weekStart,{day:'numeric'})} – ${fmt(addDays(weekStart,6),{day:'numeric',month:'long',year:'numeric'})}`:
   fmt(month,{month:'long',year:'numeric'});
 return html`<div class="calendar-toolbar"><div><h2>${heading}</h2>
  ${weekly?(scope?html`<p class="cycle-label">Week ${index+1}/${plan.weeks.length} · ${esc(translate(scope.phaseName))}</p>`:html`<p class="cycle-label">Outside the plan</p>`):''}</div><div class="calendar-controls">
  <button class="icon-btn" data-action="prev" aria-label="${esc(translate(weekly?'Previous week':'Previous month'))}">${icon('chevron','flip')}</button>
  <button class="text-btn today-btn" data-action="today">Today</button>
  <button class="icon-btn" data-action="next" aria-label="${esc(translate(weekly?'Next week':'Next month'))}">${icon('chevron')}</button>
  <div class="segmented" aria-label="Calendar view"><button class="${weekly?'active':''}" aria-pressed="${weekly}" data-action="calendar" data-mode="week">Week</button>
  <button class="${weekly?'':'active'}" aria-pressed="${!weekly}" data-action="calendar" data-mode="month">Month</button></div></div></div>`;
}
function calendarLead(date){const all=daySessions(state,date),completed=all.filter(x=>x.done).sort((a,b)=>(b.log?.session?.time||b.time||'').localeCompare(a.log?.session?.time||a.time||''));const lead=completed[0]||all.find(x=>x.type!=='rest')||all[0];return lead?.done?{...lead,minutes:lead.log.minutes,time:lead.log.session.time||lead.time,pendingRecovery:false,pendingFoundation:false}:lead;}
function actualMinutes(session){return session.done?session.log.minutes:session.minutes;}
function hero(s){
 if(!s)return html`<section class="workout-hero empty-hero"><h2>No activity planned</h2>
  <button class="btn coral" data-action="edit-day" data-date="${selected}">Edit this day</button></section>`;
 const prescription=s.done?null:runPrescription(state,s),pending=!s.done&&(s.pendingRecovery||s.pendingFoundation);
 const status=s.done?'Completed':s.pendingRecovery?'Awaiting recovery review':s.pendingFoundation?'Provisional · foundation required':
  s.heldRun?'Running on hold today':s.knee?'Lower-body protection':s.personalAdjusted?'Adjusted by the model':s.reduced?'Load reduced':'';
 const actualDistance=s.done&&s.log.distance!=null?num(s.log.distance)+' km':null;
 return html`<section class="workout-hero ${s.type==='rest'?'rest-hero':''}"><div class="hero-content">
  <div class="hero-eyebrow"><span class="hero-today">${selected===today?translate('Today’s session'):fmt(selected,{weekday:'long',day:'numeric',month:'short'})}</span>
  ${status?html`<span class="hero-badge ${s.done?'completed':pending||s.heldRun?'on-hold':''}">${esc(translate(status))}</span>`:''}</div>
  <h2>${esc(sessionTitle(s))}</h2>
  <div class="hero-metrics">
   ${s.minutes?html`<div>${icon('clock')}<span><strong>${s.minutes}</strong> min</span></div>`:''}
   ${actualDistance?html`<div>${icon('run')}<span>${actualDistance}</span></div>`:''}
   ${s.done?html`<div><span>Actual RPE ${s.log.rpe}/10</span></div>`:
     prescription?html`${prescription.trail&&prescription.ascentMetres!=null?html`<div>${num(prescription.ascentMetres)} m ascent</div>`:
      prescription.paceText?html`<div>${esc(translate(prescription.paceText))}</div>`:''}<div>RPE ${prescription.effort}</div>`:''}
  </div><div class="hero-actions"><button class="btn coral" data-action="workout" data-date="${selected}"
    data-session="${esc(s.sessionKey||'main')}" ${s.recordId?`data-record="${esc(s.recordId)}"`:''}>${esc(translate(
    s.done?'Open completed activity':pending?'View conditional plan':s.type==='rest'?'View day':'View workout'))}</button>
   ${!s.done&&s.type!=='rest'&&selected>=today?html`<button class="hero-secondary text-btn" data-action="edit-day" data-date="${selected}">Reschedule</button>`:''}
  </div></div></section>`;
}
function weekSummary(){
 const sessions=weekDays().flatMap(date=>daySessions(state,date)).filter(session=>session.type!=='rest');
 const runs=sessions.filter(session=>session.type==='run'||session.heldRun).length;
 const strength=sessions.filter(session=>session.type==='strength').length;
 const done=sessions.filter(session=>session.done);
 const minutes=done.reduce((sum,session)=>sum+session.log.minutes,0);
 return html`<section class="card week-overview"><h2>This week</h2><dl class="week-summary">
  ${[[runs,'Runs'],[strength,'Strength'],[minutes,'Minutes logged'],[`${done.length}/${sessions.length}`,'Completed']].map(([value,label])=>html`
   <div><dt>${esc(translate(label))}</dt><dd>${value}</dd></div>`).join('')}</dl></section>`;
}
function morningCard(){
 const check=state.checkins[today],outcome=check?translate(readiness(state,today).title):translate('No data for today');
 return html`<section class="card checkin-card compact-checkin"><div><h2>Morning check-in</h2><p>${esc(outcome)}</p></div>
  <button class="btn white" data-action="checkin">${esc(translate(check?'Update readiness':'Check in'))}</button></section>`;
}
function planView(){
 const lead=calendarLead(selected),week=calendarView==='week',helpers={fmt,esc};
 return html`<div class="today-stack">
  ${!state.onboarded?onboardingBanner():''}
  ${week?html`<section class="card selected-day">${hero(lead)}${selectedDay(state,selected,today,{...helpers,omit:lead,embedded:true})}</section>
   ${weekStrip(state,weekStart,selected,today,helpers)}`:''}
  ${kneeBanner()}${morningCard()}${adviceMarkup(buildAdvice(state,today),{short})}${weekSummary()}
  <section class="calendar-section">${calendarToolbar()}
   ${week?weekCalendar(state,weekStart,selected,today,{...helpers,omit:selected}):
     monthCalendar(state,month,selected,today,helpers)+selectedDay(state,selected,today,helpers)}</section>
  <div class="calendar-secondary-actions"><button class="text-btn" data-action="review">Review this week</button>
   <button data-action="sources" class="text-btn">Plan foundations</button></div>
 </div>`;
}
function progressView(){const daily=Array.from({length:7},(_,i)=>{const date=addDays(today,i-6);return {date,total:activitiesOn(state,date).reduce((n,x)=>n+x.log.minutes,0)};});const chartMax=Math.max(30,...daily.map(day=>day.total));const logs=activityEntries(state).map(x=>[x.date,{...x.log,_recordId:x.id}]).sort(([a],[b])=>b.localeCompare(a)),checks=Object.entries(state.checkins).sort(([a],[b])=>b.localeCompare(a)),minutes=logs.reduce((s,[,l])=>s+l.minutes,0);const b=baselines(state,addDays(today,1),checks[0]?.[1]?.metric,checks[0]?.[1]?.device);return html`<div class="stat-grid">${[[icon('check'),logs.length,'Completed sessions'],[icon('clock'),`${minutes} min`,'Training time'],[icon('run'),`${num(logs.reduce((s,[,l])=>s+(l.distance||0),0))} km`,'Recorded distance'],[icon('heart'),checks.length,'Check-in days']].map(([i,v,l])=>html`<div class="card stat">${i}<strong>${v}</strong><span>${esc(translate(l))}</span></div>`).join('')}</div>${progressionPanel()}${trainingLoadMarkup(trainingLoad(state,today),{num,short})}${aerobicProfileMarkup(aerobicProfile(state,today),{num,short})}<div class="progress-layout"><section class="card history-card"><div class="section-title"><h2>Last 7 days</h2><span class="muted">Completed minutes</span></div><div class="bar-chart">${daily.map(({date:d,total:v})=>{return html`<div class="bar-column"><b>${v||'—'}</b><div class="bar-track"><div style="height:${v/chartMax*100}%"></div></div><span>${short(d)}</span></div>`;}).join('')}</div><h3>Training log</h3>${logs.length?logs.map(([d,l])=>html`<button class="history-row" data-action="workout" data-date="${d}" data-record="${esc(l._recordId)}"><span class="summary-icon ${l.type}">${icon(l.type)}</span><span><strong>${esc(l.session.title)}</strong><small>${short(d)} · ${l.minutes} min · Pain ${l.pain}/10</small></span>${icon('chevron')}</button>`).join(''):html`<div class="empty-state">`+icon('chart')+html`<h3>A fresh page, a new journey.</h3><p>Complete your first session to see your progress here.</p></div>`}</section><section class="card history-card"><h2>Your recovery baseline</h2><p class="muted">Compare only with your own measurements using the same source and method. Requires 14 valid days in the previous 28 days.</p><div class="baseline-row"><span>Resting heart rate</span><strong>${b.rhr?Math.round(b.rhr)+' bpm':`${Math.min(14,b.rhrCount)}/14 days`}</strong></div><div class="baseline-row"><span>HRV with matching metric / source</span><strong>${b.hrv?Math.round(b.hrv)+' ms':`${Math.min(14,b.hrvCount)}/14 days`}</strong></div><h3>Recent check-ins</h3>${checks.length?checks.slice(0,10).map(([d,c])=>html`<div class="check-history"><strong>${short(d)}</strong><span>${c.rhr??'—'} bpm · ${c.hrv??'—'} ms<br><small>Pain ${c.pain}/10 · ${readiness(state,d).title}</small></span></div>`).join(''):html`<p class="empty-inline">No data yet. A recovery score is not invented when information is missing.</p>`}</section></div>`;}
function trailProfileFields(plan){
 const base=plan.trailBase||{};
 return html`<fieldset class="benchmark-fields" data-trail-inputs ${isTrailGoal(plan.goal)?'':'hidden'}><legend>Trail starting point</legend>
 <p>Enter typical recent running time, longest run and ascent. Enter zero only if you did none.</p>
 <div class="form-grid">
 ${field('Typical weekly running time (min)','trailWeeklyMinutes',base.weeklyMinutes??'','type="number" min="0" max="1440" step="1"')}
 ${field('Longest recent run (min)','trailLongestMinutes',base.longestMinutes??'','type="number" min="0" max="1440" step="1"')}
 ${field('Typical weekly ascent (m)','trailWeeklyAscent',base.weeklyAscent??'','type="number" min="0" max="15000" step="1"')}
 </div></fieldset>`;
}

function updateProfileGoal(input){
 if(input.name!=='goal')return;
 const form=input.closest?.('form[data-form="profile"]');
 if(!form)return;
 const trail=isTrailGoal(input.value);
 form.querySelector('[data-trail-inputs]').hidden=!trail;
 form.elements.namedItem('weeks').max=trail?MAX_TRAIL_WEEKS:32;
 form.elements.namedItem('maxRunMinutes').max=trail?MAX_TRAIL_SESSION_MINUTES:180;
 form.elements.namedItem('pace').required=!trail;
}

function profileForm(){
 const p=state.profile,schedule=normalizedSchedule(p,state.start),plan=p.plan||{goal:'general',weeks:16,strengthMode:'full'},race=plan.race||{},trail=isTrailGoal(plan.goal);
 return html`<form data-form="profile"><input type="hidden" name="hasSchedule" value="1"><input type="hidden" name="hasGoalPlan" value="1"><h3>Program</h3><div class="form-grid">${select('Training goal','goal',[['general','General fitness / hybrid'],['5k','5K'],['10k','10K'],['hm','Half marathon'],['fm','Marathon'],...Object.entries(TRAIL_GOALS).map(([id,goal])=>[id,goal.name]),['strength','Strength priority']],plan.goal)}${field('Program length (weeks)','weeks',plan.weeks,`type="number" min="4" max="${trail?MAX_TRAIL_WEEKS:32}" step="1" required`)}${select('Strength training','strengthMode',[['full','Dedicated full-body strength'],['support','Running + lower-body support only']],plan.strengthMode)}${field('Plan start','start',state.start,`type="date" min="${addDays(today,-180)}" max="${addDays(today,365)}" required`)}</div>${trailProfileFields(plan)}<h3>Current fitness</h3><div class="form-grid">${field('Height (cm)','height',p.height,'type="number" min="100" max="230" step="0.1" required')}${field('Weight (kg)','weight',p.weight,'type="number" min="25" max="250" step="0.1" required')}${field('Current Zone 2 / easy pace (min/km)','pace',p.pace,`type="number" min="3" max="20" step="0.01" ${trail?'':'required'}`,'8.5 means 8:30/km. Used as a provisional anchor if no benchmark is supplied.')}${select('Running experience','experience',[['new','New / not running consistently'],['regular','Running consistently']],p.experience)}${field('Typical weekly distance (km) · last 8–12 weeks, excluding injury or recovery weeks','weeklyKm',p.weeklyKm??'','type="number" min="0" max="200" step="0.1"')}${field('Max heart rate (bpm) · optional · used to recognise tempo runs','maxHr',p.maxHr??'','type="number" min="120" max="230" step="1"')}${select('Current push-up level','pushupVariant',[['wall','Wall'],['incline','Stable incline'],['floor','Floor']],p.pushupVariant||'wall')}${field('Maximum run duration (min)','maxRunMinutes',p.maxRunMinutes||120,`type="number" min="20" max="${trail?MAX_TRAIL_SESSION_MINUTES:180}" required`)}</div><details class="benchmark-fields" ${race.distanceKm?'open':''}><summary>Recent race / time trial · recommended for VDOT</summary><p>Enter a completed, hard-effort road race or time trial. Use elapsed time including stops. An ordinary easy run is not a race benchmark. Without this, forecasts remain provisional.</p><div class="form-grid">${field('Benchmark distance (km)','raceDistance',race.distanceKm??'','type="number" min="1.5" max="42.195" step="0.0001" placeholder="5, 10, 21.0975…"')}${field('Elapsed finish time (minutes)','raceTime',race.timeMinutes??'','type="number" min="2.01" max="720" step="0.01" placeholder="25.5 means 25:30"')}${field('Benchmark date','raceDate',race.date??'',`type="date" max="${today}"`)}</div></details><h3>Schedule</h3><div class="form-grid">${select('Runs per week','weeklyRuns',Array.from({length:8},(_,i)=>[i,`${i} runs${i===0?translate(' · strength goal only'):''}`]),p.weeklyRuns)}${select('Preferred long-run day','longDay',WEEKDAYS.map((v,i)=>[i,v]),schedule.longDay)}${select('Dedicated strength sessions / week','strengthSessions',[[0,'0'],[1,'1'],[2,'2'],[3,'3']],schedule.strengthSessions)}${field('Default start time','time',p.time,'type="time" required')}</div><fieldset class="available-days"><legend>Available training days</legend><div>${WEEKDAYS.map((label,i)=>html`<label><input type="checkbox" name="available-${i}" ${schedule.availableDays.includes(i)?'checked':''}><span>${label}</span></label>`).join('')}</div><p>The long-run day must be available. More runs divide the weekly volume budget. Support-only mode adds short lower-body sessions; full strength has its own sessions.</p></fieldset><label class="checkbox-row"><input type="checkbox" name="band" ${p.band?'checked':''}><span>I have a resistance band and a secure anchor</span></label><div class="pain-settings"><div>${icon('shield')}<strong>Current movement restrictions</strong></div><label class="checkbox-row"><input type="checkbox" name="kneeHold" ${p.kneeHold?'checked':''}><span>Lower-body pain: not ready to run</span></label><label class="checkbox-row"><input type="checkbox" name="upperHold" ${p.upperHold?'checked':''}><span>Upper-body pain: hold strength training</span></label><label class="checkbox-row"><input type="checkbox" name="returnReady"><span>I have recovered enough to resume the previously painful activity, including pain-free daily activities and a 30-minute walk before running. Persistent/recurrent pain has been assessed.</span></label></div><p class="form-error" role="alert"></p><button class="btn coral" type="submit">Save profile & build plan</button><p class="prescription-note">Changing the plan preserves completed activity history. Short plans or an insufficient starting base cannot guarantee race readiness.</p></form>`;
}
function profileView(){return html`<div class="profile-layout"><section class="card profile-card"><div class="card-title"><h2>Build your training plan</h2><span class="beginner-tag">Individual starting point</span></div><p class="muted">Height and weight describe your profile. Your training history and current performance set the workload.</p>${profileForm()}</section><div>${importPanel()}${mobilePanel()}${stravaPanel()}<section class="card data-card"><span class="data-icon">${icon('shield')}</span><h2>Your data, on this device</h2><p>Training history stays in this browser, or Preferences in the native app. Account sync across devices is not available. Export JSON to keep a backup, or .ics for your calendar.</p><button class="btn white full" data-action="backup">${icon('download')}Download backup</button><label class="btn white full import-button">Restore JSON backup<input type="file" id="import-file" accept=".json,application/json"></label><button class="text-btn" data-action="sources">Sources & planning rules</button></section></div></div>`;}
function render(){
 updateDocumentLanguage();
 const content=view==='program'?programView():view==='plan'?planView():view==='progress'?progressView():view==='model'?modelView():profileView();
 app.innerHTML=html`${sidebar()}<main class="main">${header()}<div id="storage-status">${storageNotice()}</div>${content}${navigation('mobile-nav')}</main>`;
}

function showCheckin(d=today){
 const c=state.checkins[d]||{},past=d<today,previous=Object.entries(state.checkins).filter(([day])=>day<d).sort(([a],[b])=>b.localeCompare(a))[0]?.[1]||{},previousLog=activitiesOn(state,addDays(d,-1))[0]?.log;
 openModal(html`${modalHeading(past?translate('ADD / EDIT ACTUAL HISTORY'):translate('RECOVERY DATA FOR THE MODEL'),past?'Check-in for '+short(d):translate('Morning check-in'),past?translate('Enter only measurements or observations you recorded. Leave anything you do not remember blank; the app will not invent it.'):fmt(d,{weekday:'long',day:'numeric',month:'long'}))}<form data-form="checkin" data-date="${d}"><div class="form-grid">${select('Joint / tendon pain','pain',[['',past?translate('No data'):translate('Choose pain level')],...Array.from({length:11},(_,i)=>[i,`${i}/10${i===0?translate(' · No pain'):''}`])],c.pain??'')}${select('Pain location, if any','painArea',[['','Choose location'],['knee','Knee'],['ankle','Ankle / Achilles tendon'],['hip','Hip / leg'],['back','Back'],['shoulder','Vai'],['wrist','Wrist / elbow'],['other','Other / uncertain']],c.painArea??'')}${select('Recent symptoms','painTiming',[['unknown','Uncertain'],['during','Pain during running / training'],['after','Pain after training, still present'],['resolved','Previous pain, now resolved']],c.painTiming??'unknown')}${field(past?translate('Available time that day, if recorded'):translate('How many minutes are available today? *'),'available',c.available??(past?'':Math.max(60,baseSession(state,d)?.minutes||0)),`type="number" min="0" max="240" ${past?'':'required'}`,'Enter 0 if you cannot train; sessions are not automatically stacked.')}${field('Sleep (hours)','sleep',c.sleep??'','type="number" min="0" max="24" step="0.5"')}${select('Actual morning fatigue','fatigue',[['',past?translate('No data'):translate('Choose fatigue level')],[1,'1 · Fresh'],[2,'2 · Normal'],[3,'3 · Slightly tired'],[4,'4 · Very tired'],[5,'5 · Exhausted']],c.fatigue??'')}${field('Actual muscle soreness (0–10)','soreness',c.soreness??'',`type="number" min="0" max="10" ${past?'':'required'}`)}${select('Previous day’s activity','previousActivity',[['unknown','Not confirmed / incomplete log'],['logged','Trained · see activity log'],['rest','I confirm I took a complete rest day']],c.previousActivity||(previousLog?'logged':'unknown'))}${field('Resting heart rate (bpm) · optional','rhr',c.rhr??'','type="number" min="25" max="220"')}${field('Resting heart-rate source','rhrSource',c.rhrSource??previous.rhrSource??'','type="text" maxlength="80" placeholder="For example: morning Garmin reading"')}${field('HRV (ms) · optional','hrv',c.hrv??'','type="number" min="0.1" max="500" step="0.1"')}${select('Device HRV metric','metric',[['RMSSD','RMSSD (ms)'],['SDNN','SDNN (ms)']],c.metric??previous.metric??'RMSSD')}</div>${field('HRV source / device','device',c.device??previous.device??'','type="text" maxlength="80"','Use the same device, metric, timing and method. Leave HRV blank if not measured.')}<label class="checkbox-row"><input type="checkbox" name="redFlag" ${c.redFlag?'checked':''}><span>Major swelling, locking/giving way, redness or warmth with fever, severe pain, or inability to bear weight</span></label><label class="checkbox-row"><input type="checkbox" name="ill" ${c.ill?'checked':''}><span>Fever or illness on this day</span></label>${past?'':painFreeFields()+recoveryFields()}<div class="info-panel compact">${icon('info')}<p>The model pairs training with next-day feedback to learn your load response. No log does not mean rest. Pain and illness take priority over predictions; missing data stays missing.</p></div><p class="form-error" role="alert"></p><button class="btn coral full" type="submit">${past?translate('Save history and retrain'):translate('Save check-in and adjust today’s session')}</button></form>`,true);
}

function strengthMarkup(s){
 const exercises=exercisesFor(state,s),active=exercises.filter(executable);
 return html`<p class="prescription-note">Session ${esc(s.strengthVariant||'A')}: ${active.length}/${exercises.length} exercises available. Warm up for ${['C','S'].includes(s.strengthVariant)?4:6} min, cool down for ${['C','S'].includes(s.strengthVariant)?3:4} min. Keep a few reps in reserve and breathe steadily during isometrics.</p>${['lower','upper','core'].map(group=>{const rows=exercises.filter(e=>e.group===group);return rows.length?html`<section class="muscle-section"><h3>${GROUP_NAMES[group]} <span>${rows.length} exercises</span></h3><div class="exercise-table-wrap"><table class="exercise-table"><thead><tr><th>Exercise and current level</th><th>Today’s dose</th><th>Status / next step</th></tr></thead><tbody>${rows.map(e=>html`<tr class="exercise-${e.status}"><td><button class="exercise-link" data-action="progression" data-id="${e.id}">${esc(e.name)}</button><small>Level ${e.level+1}/${LADDERS[e.id].levels.length} · ${esc(e.area)}</small></td><td><strong>${e.dose}</strong><small>Rest ${e.restSeconds} seconds</small></td><td><span class="exercise-status ${e.status}">${({active:'In training',modified:'1 confirmed light set',held:'On hold',conditional:'Awaiting pain-free confirmation'})[e.status]}</span><small>${esc(e.reason|| (e.next?`Next: ${e.next} · complete 2 sessions of 3 × ${e.ceiling} ${e.unit}with good form, no pain and RPE ≤ 8.`:translate('Final level reached; follow this week’s dose and RPE.')))}</small></td></tr>`).join('')}</tbody></table></div></section>`:'';}).join('')}<p class="prescription-note">A harder variation resets to 3 × 6 reps; isometrics reset to 3 × 15 seconds. Recovery weeks still reduce sets and do not qualify for progression. These are app design rules.${s.shortened?translate(' Stop when your available time runs out; log only the sets you completed.'):''}</p>${s.knee?html`<button class="btn white" data-action="checkin">Confirm each pain-free movement today</button>`:''}`;
}

function runMarkup(s){
 const r=runPrescription(state,s);if(!r)return '';
 if(r.trail)return html`<div class="run-target"><div><span>WORKOUT</span><strong>${esc(translate(r.name))}</strong></div>
  <div><span>Ascent target</span><strong>${r.ascentMetres==null?translate('Not set'):num(r.ascentMetres)+' m'}</strong></div>
  <div><span>EFFORT</span><strong>RPE ${r.effort}</strong></div></div>
  <p class="prescription-note">${esc(translate(r.purpose))}</p>
  <div class="run-block-list">${r.blocks.map(block=>html`<div class="run-block"><span class="block-dot"></span>
    <div><strong>${esc(translate(block.label))}</strong><p>${esc(translate(block.detail))}</p>${block.reps?html`<small>${block.reps} × ${block.workMinutes} min${block.recoveryMinutes?html` · ${block.recoveryMinutes} min recovery`:''}</small>`:''}</div>
    <span class="block-minutes">${block.minutes} min</span></div>`).join('')}</div>
  <p class="prescription-note">Trail targets use time, ascent and effort.</p>`;
 return html`<div class="run-target"><div><span>WORKOUT</span><strong>${esc(r.name)}</strong></div><div><span>TARGET WORK PACE</span><strong>${esc(r.paceText)}</strong></div><div><span>EFFORT</span><strong>RPE ${r.effort}</strong></div></div><p class="prescription-note">${esc(r.purpose)} ${esc(r.paceReason||'')} ${r.targetDistanceKm!=null?`Estimated total: ${num(r.targetDistanceKm)} km. `:''}RPE is your own effort rating, from 1 to 10. Adjust for conditions rather than forcing a pace.</p><div class="run-block-list">${r.blocks.map((b,i)=>html`<div class="run-block"><span class="block-dot ${i===0||i===r.blocks.length-1?'light':''}"></span><div><strong>${esc(translate(b.label))}</strong><p>${esc(b.detail)}</p>${b.paceRange?html`<small>${pace(b.paceRange.min)}–${pace(b.paceRange.max)} min/km${b.workDistanceKm!=null?` · ≈ ${num(b.workDistanceKm)} km per work repetition`:b.targetDistanceKm!=null?` · ≈ ${num(b.targetDistanceKm)} km`:''}</small>`:''}</div><span class="block-minutes">${b.minutes} min</span></div>`).join('')}</div><p class="prescription-note">${r.total} minutes total, including warm-up, recoveries and cool-down. Distances are duration ÷ pace estimates; mixed work/recovery blocks use both paces. ${r.provisional?translate('Provisional pace: add a recent race or time trial for a firmer estimate. '):''}Record the actual session to compare its targets.</p>`;
}
function prescriptionMarkup(s){
  if(s.done)return html`<div class="success-panel">${icon('check')}Completed ${s.log.minutes} min · Effort ${s.log.rpe}/10 · Pain ${s.log.pain}/10${s.log.distance?` · ${num(s.log.distance)} km`:''}</div>${s.log.note?html`<p class="saved-note">${esc(s.log.note)}</p>`:''}${comparisonMarkup(s.log.comparison,{num,pace})}${s.log.importedActivity?.analysis?.version==='track-3'?trackAnalysisMarkup(s.log.importedActivity,{num,pace,hasMaxHr:!!hrMaxFor(state)}):effortMarkup(s.log.importedActivity?.analysis?.effort,{num,quiet:true})}${actualExerciseSummary(s.log)}${activityImpactMarkup(s)}${activityAdjustmentMarkup(s)}${personalAdjustmentMarkup(s)}${analysisMarkup(s.log.analysis)}<button class="btn white" data-action="edit-log" data-date="${s.date}" data-record="${esc(s.recordId||s.date)}">Edit actual session and analyze again</button>`;
  const pending=s.pendingRecovery||s.pendingFoundation;
  let content=pending?html`<div class="warning-panel"><strong>The baseline session currently has restrictions.</strong><br>${esc(translate(s.reason))}${s.pendingRecovery?translate(' Recovery is not assigned an automatic deadline; reassess in the morning check-in.'):''}</div>`:'';
  content+=activityAdjustmentMarkup(s)+personalAdjustmentMarkup(s);
  if(s.type==='strength')content+=strengthMarkup(s);
  else if(s.type==='run')content+=runMarkup(s);
  else if(s.heldRun){content+=html`<div class="warning-panel">This run is on hold because recovery from reported pain has not been confirmed. Update symptoms in your check-in; HRV does not override pain.</div><p class="prescription-note">Sit and breathe or relax your shoulders if comfortable, or take complete rest.</p><details class="original-plan" open><summary>Original schedule retained: ${esc(s.original.title)} · ${s.original.minutes} min</summary><p class="prescription-note">The baseline plan is shown below; do not perform it while the restriction applies.</p>${runMarkup(s.original)}</details>`;}
  else content+=html`<div class="rest-detail">${icon('rest')}<h3>${esc(sessionTitle(s))}</h3><p>${s.type==='recovery'?translate('Breathe steadily and move gently if comfortable. This is not self-treatment for the painful area.'):translate('Sleep, eat and monitor your response. Do not stack missed training.')}</p>${s.movedTo?html`<p>Session moved to ${short(s.movedTo)}.</p>`:''}</div>`;
  return content;
}

function recoveryFields(){
  if(!kneeLocked(state,today)&&!state.profile.upperHold&&!state.profile.allHold)return '';
  const choices=[['','Keep monitoring · not cleared yet'],...(kneeLocked(state,today)?[['lower','Resume lower-body activity with easy run/walk']]:[]),...(state.profile.upperHold?[['upper','Resume upper-body movement']]:[]),...(state.profile.allHold?[['all','All painful areas assessed and recovered']]:[])];
  return html`<div class="recovery-check"><h3>Reassess the protected area</h3><p>Earlier pain feedback does not remove runs permanently. Once sufficiently recovered, resume here; return mode starts gently and ends only after 3 pain-free runs of at least 20 minutes at effort ≤ 4/10.</p>${select('Return-to-training status','clearArea',choices,'')}<label class="checkbox-row"><input type="checkbox" name="recoveryReady"><span>I currently have no pain or unusual symptoms and have recovered sufficiently. For running: daily activities and a 30-minute walk are pain-free; persistent or recurring pain has been assessed.</span></label></div>`;
}
function workoutDetails(d,key,recordId){
 selected=d;const all=daySessions(state,d),s=recordId?sessionFor(state,d,{recordId}):key?sessionFor(state,d,{sessionId:key}):calendarLead(d);
 const toolbar=html`${s?.dayEdited&&s.note?html`<p class="saved-note">${esc(s.note)}</p>`:''}<div class="day-detail-actions"><button class="btn white" data-action="edit-day" data-date="${d}">${icon('edit')}Edit this day</button>${d<=today?html`<button class="btn white" data-action="add-activity" data-date="${d}">${icon('plus')}Add actual activity</button>`:''}</div>`;
 if(!s){openModal(html`${modalHeading(fmt(d,{weekday:'long',day:'numeric',month:'long'}),'No activity planned')}${toolbar}<p class="muted">Rest days and dates outside the plan can also be edited.</p>`,true);return;}
 const id=timerKey(d,s.sessionKey),timer=state.timers?.[id];
 const pending=!s.done&&(s.pendingRecovery||s.pendingFoundation),attrs=`data-date="${d}" data-session="${esc(s.sessionKey||'main')}"`;
 openModal(html`${modalHeading(`${fmt(d,{weekday:'long',day:'numeric',month:'numeric'})} · ${s.time||state.profile.time}`,sessionTitle(s),'',true)}${toolbar}${all.length>1?html`<div class="day-session-tabs">${all.map(x=>html`<button class="${x.sessionKey===s.sessionKey?'active':''}" data-action="workout" data-date="${d}" data-session="${esc(x.sessionKey||'main')}" ${x.recordId?`data-record="${esc(x.recordId)}"`:''}>${esc(sessionTitle(x))}</button>`).join('')}</div>`:''}<div class="detail-tags">${badge(s)}<span>${s.done?`${s.log.minutes} completed minutes`:s.minutes?`${s.minutes} planned minutes`:translate('Rest day')}</span>${pending?html`<span class="amber-label">Awaiting readiness</span>`:s.knee?html`<span class="amber-label">Lower-body protection</span>`:''}</div>${prescriptionMarkup(s)}${s.done?activityInsight(s.log,d,s.recordId):''}${pending||s.heldRun?html`<button class="btn coral full" data-action="checkin">Update symptoms and recovery</button>`:''}${s.type!=='rest'&&!s.done&&!pending&&!s.heldRun&&d===today?html`<div class="timer-panel"><div><span>Session timer</span><strong id="timer-display" data-timer-key="${esc(id)}">${timerText(timer)}</strong></div><button class="btn white" data-action="timer" ${attrs}>${icon(timer&&!timer.paused?'pause':'play')}<span id="timer-button-label">${timer&&!timer.paused?translate('Pause'):translate('Start')}</span></button></div>`:''}${s.type!=='rest'&&!s.done&&!pending?html`<div class="modal-actions">${d<=today?html`<button class="btn coral" data-action="complete" ${attrs}>${icon('check')}Log actual session</button>`:html`<span class="muted">Preview the plan; log it after completing the activity.</span>`}${d>=today?html`<button class="text-btn" data-action="skip" ${attrs}>Skip this activity</button>`:''}</div>`:''}${s.skipped&&d>=today?html`<button class="btn white" data-action="unskip" ${attrs}>Restore activity</button>`:''}`,true);
}

function completedRecordId(date,prefix){
 return state.logs[date]?`${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,9)}`:date;
}
function availableRecordId(date,prefix,id){
 if(id===date&&!state.logs[date])return id;
 if(id&&id!==date&&!Object.hasOwn(state.extraLogs||{},id))return id;
 return completedRecordId(date,prefix);
}
function showComplete(d,key,recordId,add=false){
 const s=recordId?sessionFor(state,d,{recordId}):sessionFor(state,d,key?{sessionId:key}:{}),fallback=s||{date:d,type:'rest',title:'Activity outside the plan',minutes:0,time:state.profile.time,sessionKey:'main',week:Math.max(0,weekIndex(state,d))};
 const old=add?null:recordId?activityEntries(state).find(x=>x.id===recordId)?.log:s?.done?s.log:null,actualType=old?.type||(add||fallback.type==='rest'?'run':fallback.type),actualSport=old?.sport||(actualType==='strength'?'strength':actualType==='run'?(fallback.trail?'trail':'run'):actualType==='cross'?'ride':'recovery');
 const newId=old?null:completedRecordId(d,'activity');
 openModal(`${modalHeading(old?'UPDATE COMPLETED ACTIVITY':'ADD A COMPLETED ACTIVITY',old?'Edit logged activity':add?'Add actual activity':'What did you actually do?',`${fallback.title} · ${short(d)}`)}${completionForm(state,{d,key,recordId,newId,add,s,fallback,old,actualType,actualSport})}`,true);
}

function showMove(d){const s=sessionFor(state,d);openModal(html`${modalHeading('FLEXIBLE TRAINING SCHEDULE','Another day works too.',`${esc(sessionTitle(s))} · ${short(d)}`)}<form data-form="move" data-date="${d}"><div class="form-grid">${field('Move to date','to',addDays(d,1),`type="date" min="${today}" max="${addDays(state.start,planDays(state)-1)}" required`)}${field('Training time','time',s.time,'type="time" required')}</div><p class="muted">Move only to an empty rest day while retaining spacing between running and strength sessions. If no suitable day is available, skip this session.</p><p class="form-error" role="alert"></p><div class="modal-actions"><button class="btn coral" type="submit">Move session</button><button class="text-btn" type="button" data-action="skip" data-date="${d}">Skip session</button></div></form>`);}
function showReview(){
  const w=Math.max(0,Math.min(planWeeks(state)-1,weekIndex(state,today))),week=programFor(state).weeks[w];
  openModal(html`${modalHeading('ADJUSTMENTS TO THE BASELINE',`Review week ${w+1}`,`${week.phaseName} · ${week.kind}`)}<div class="info-panel">${icon('info')}<p>The plan already includes progression and recovery. Future weeks do not require a review to contain sessions. This choice adds an adjustment for next week while preserving the baseline for comparison.</p></div><form data-form="review" data-week="${w}">${select('Next week','choice',[['hold','Follow the baseline plan'],...(w<planWeeks(state)-1?[['deload','Reduce next week’s duration by about 20%']]:[])],state.reviews[w]||'hold')}<p class="form-error" role="alert"></p><button class="btn coral full" type="submit">Save adjustment</button></form>`);
}
function kneeInfo(){openModal(html`${modalHeading('ADJUSTMENTS BASED ON YOUR FEEDBACK','Healthy knees first. Increase load afterward.')}<div class="warning-panel">The app received lower-body pain feedback and placed activities loading that area on hold. This general rule responds to each person’s review; it does not identify the cause of pain.</div><div class="instruction"><h3>What changed in the current schedule?</h3><p>Running, squats, wall sits and knee-loading exercises are on hold. Future runs remain in the baseline with an awaiting-recovery label. Sessions A/B still show leg exercises: those loading the painful area are marked on hold; other movements require individual pain-free confirmation before one light set is available. High HRV does not override this protection.</p></div><div class="instruction"><h3>When should you get assessed?</h3><p>Knee pain after running can have many causes. If it persists after a week of rest or keeps returning, see a doctor or physiotherapist before increasing load.</p></div><div class="warning-panel"><strong>Seek prompt assessment for:</strong> severe pain, major swelling, inability to bear weight, locking or giving way, or redness/warmth with fever. The app stops training when these signs are reported.</div><div class="instruction"><h3>How do you return?</h3><p>Do not base the decision on HRV or one good day. Once sufficiently recovered with pain-free walking and daily activities, open the morning check-in, resume lower-body activity and confirm the recovery conditions. The app starts with easy run/walk instead of automatically restoring the old volume.</p></div><a class="source-link" href="https://www.nhs.uk/live-well/exercise/knee-pain-and-other-running-injuries/" target="_blank" rel="noopener">Read NHS guidance on runner’s knee pain</a><button class="btn coral full" data-action="checkin">Log today’s condition</button>`);}
function showPrinciples(){openModal(html`${modalHeading('HOW STRIDE PLANS TRAINING','Train → recover → adapt.')}<div class="adapt-diagram"><span>${icon('strength')}Manageable training</span><i>+</i><span>${icon('rest')}Enough recovery</span><i>=</i><span>${icon('chart')}Progress</span></div><div class="instruction"><h3>Like building a wall</h3><p>Training adds bricks. Recovery gives the mortar time to set. Stacking more bricks before the mortar sets does not build a stronger wall sooner.</p></div><div class="instruction"><h3>Each morning, in order</h3><p>1. Warning signs / illness: rest and review assessment guidance.<br>2. Knee pain: hold running and knee-loading exercises.<br>3. Poor sleep, high fatigue or heart metrics away from baseline: reduce duration.<br>4. A busy schedule: shorten or rest; do not stack missed sessions.</p></div><div class="instruction"><h3>HRV is not a health score</h3><p>HRV measures variation in the time between heartbeats. The app requires 14 valid prior days within 28 days, using the same device and HRV metric. One measurement cannot establish readiness for hard training.</p></div><div class="info-panel compact">${icon('info')}<p>HRV below 80% of baseline, resting heart rate 7 bpm above baseline, sleep below 6 hours and a 25% reduction are conservative app rules that have not been clinically validated. They are not diagnostic thresholds or promises of injury prevention.</p></div><button class="btn white full" data-action="sources">View references</button>`);}
const SOURCES=[['B.A.A. · Run types and pace','https://www.baa.org/races/boston-half/info-for-athletes/boston-half-training/','Distinguish easy running, easy long runs and quality segments with warm-up/cool-down. The app uses its own structure rather than copying a training plan.'],['Foster et al. · Monitoring training load with session RPE','https://pubmed.ncbi.nlm.nih.gov/11708692/','Use perceived effort and duration to track training load.'],['NHS · Knee pain and running injuries','https://www.nhs.uk/live-well/exercise/knee-pain-and-other-running-injuries/','Do not run with pain; get assessed if rest does not resolve it.'],['NHS · When knee pain needs prompt assessment','https://www.nhs.uk/symptoms/knee-pain/','Major swelling, locking, inability to bear weight, or redness/warmth with fever.'],['IOC · Monitoring individual load response','https://bjsm.bmj.com/content/50/17/1030','Combine training load, subjective feedback and symptoms; no single metric fully describes adaptation.'],['ACSM · Strength training guidance 2026','https://acsm.org/resistance-training-guidelines-update-2026/','Train major muscle groups consistently; training to failure is not always necessary. The app retains lower-body exercises and adjusts each movement according to pain location.'],['CDC · The talk test for exercise intensity','https://www.cdc.gov/physical-activity-basics/measuring/index.html','The talk test helps monitor effort; it does not precisely identify heart-rate Zone 2.'],['Australian Institute of Sport · HRV monitoring','https://www.ausport.gov.au/ais/position_statements/heart-rate-variability','Measure, analyze and interpret HRV in the individual’s context.'],['Berkshire Healthcare NHS · Returning to running','https://www.berkshirehealthcare.nhs.uk/media/2jmpfnad/return-to-running-bh1165q-feb-2026.pdf','Return according to tissue recovery with rest days between runs; injury-specific guidance may be needed.'],['Research review · Tendon adaptation to load','https://pmc.ncbi.nlm.nih.gov/articles/PMC4532714/','Tendons need loading and time; isometrics are not superior in every situation.']];
function showSources(){openModal(html`${modalHeading('TRANSPARENT TRAINING','Sources and app design choices','Checked on 26 November 2026.')}<p>Plan templates use progressive loading, scheduled recovery and goal-specific emphasis. Starting volume and availability constrain the plan. Their growth rates and readiness gates are app design choices, not validated performance guarantees.</p><p>VDOT is a running performance estimate, not a laboratory VO2max measurement. Race equivalence assumes comparable road conditions and preparation for the target distance. This app implements equation-based approximations and is not affiliated with V.O2.</p><div class="source-list"><a href="https://vdoto2.com/calculator" target="_blank" rel="noopener noreferrer">Official V.O2 calculator</a><a href="https://support.vdoto2.com/2022/06/getting-to-know-your-pacing-needs/" target="_blank" rel="noopener noreferrer">V.O2 training intensities</a><a href="https://www.topografix.com/GPX/1/1/" target="_blank" rel="noopener noreferrer">GPX format specification</a><a href="https://www.strava.com/legal/api_policy" target="_blank" rel="noopener noreferrer">Strava API policy</a></div><p>File import is initiated by you and runs locally. FIT and ZIP files are not supported directly. We preserve missing measurements instead of inventing heart rate, moving time or splits.</p>`,true);}
function toggleSessionTimer(date,key){
 const id=timerKey(date,key);
 state.timers??={};
 state.timers[id]=toggleTimer(state.timers[id]);
 save();
 workoutDetails(date,key);
}
setInterval(()=>{
 const display=document.querySelector('#timer-display');
 if(display)display.textContent=timerText(state.timers?.[display.dataset.timerKey]);
 const newDay=keyDate();
 if(newDay!==today){today=newDay;render();}
},1000);
function download(data,name,type){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function sessionDescription(s){if(s.type==='strength')return `Calisthenics ${s.strengthVariant||'A'} · Target RPE ${s.dose?.rpe||5}/10\n`+exercisesFor(state,s).map(e=>`${e.name}: ${e.dose}, rest ${e.restSeconds}s${e.reason?' · '+e.reason:''}`).join('\n')+'\n';if(s.type==='run'){const p=runPrescription(state,s);return p.paceText+'\n'+p.blocks.map(b=>`${b.label}: ${b.minutes} min. ${b.detail}`).join('\n')+'\n';}return '';}
function exportIcs(){if(!state.onboarded){toast('Enter your profile to export a personal calendar.');return;}const dates=view==='program'?Array.from({length:planDays(state)},(_,i)=>addDays(state.start,i)):calendarView==='week'?weekDays():Array.from({length:daysBetween(month,addDays(shiftMonth(month,1),-1))+1},(_,i)=>addDays(month,i));const ie=s=>String(s).replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');const events=dates.flatMap(d=>daySessions(state,d)).filter(s=>s&&s.type!=='rest'&&!s.skipped);if(!events.length){toast('There are no sessions to export in this date range.');return;}const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');const body=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Stride//Training Planner//VI','CALSCALE:GREGORIAN','METHOD:PUBLISH',...events.flatMap(s=>{const start=new Date(`${s.date}T${s.time}:00+07:00`),end=new Date(+start+actualMinutes(s)*60000),utc=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');return ['BEGIN:VEVENT',`UID:stride-${s.date}${s.recordId&&s.recordId!==s.date?'-record-'+s.recordId:s.sessionKey&&s.sessionKey!=='main'?'-'+s.sessionKey:''}@training.local`,`DTSTAMP:${stamp}`,`DTSTART:${utc(start)}`,`DTEND:${utc(end)}`,`STATUS:${s.pendingRecovery||s.pendingFoundation?'TENTATIVE':'CONFIRMED'}`,`SUMMARY:${ie((s.pendingRecovery||s.pendingFoundation?'AWAITING REVIEW: ':'')+s.title)}`,`DESCRIPTION:${ie(`${actualMinutes(s)} ${s.done?'completed':'planned'} minutes. ${s.knee?'Running and knee-loading exercises are on hold. ':''}${sessionDescription(s)}${s.personalAdjusted?s.personal.reason+' ':''}Train only if pain-free. ${s.pendingRecovery||s.pendingFoundation?'THIS IS A CONDITIONAL PLAN, not clearance to perform the session. ':''}The exported calendar is a snapshot and does not synchronize automatically.`)}`,'END:VEVENT'];}),'END:VCALENDAR'].join('\r\n');download(body,`stride-${view==='program'?planWeeks(state)+'-weeks':calendarView==='week'?weekStart:month}.ics`,'text/calendar;charset=utf-8');toast('Calendar exported. The .ics file will not update after plan changes.');}

document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&document.querySelector('.quick-actions[open]')){
  event.preventDefault();
  closeQuickActions(true);
 }
});
document.addEventListener('click',e=>{
 const menu=document.querySelector('.quick-actions[open]');
 const b=e.target.closest('[data-action]');
 if(menu&&(!menu.contains(e.target)||b))closeQuickActions(!!b&&menu.contains(e.target));
if(!b)return;const a=b.dataset.action,d=b.dataset.date;if(b.tagName==='A')e.preventDefault();if(a==='export-recovery')download(JSON.stringify(journal.recovery,null,2),`stride-storage-recovery-${today}.json`,'application/json');if(a==='export-data')download(JSON.stringify(state,null,2),`stride-${today}.json`,'application/json');if(a==='fitness-details')showFitnessDetails();if(a==='activity-import')showActivityImport();if(a==='saved-calendar'){selected=d;weekStart=cycleStart(d);month=d.slice(0,7)+'-01';view='plan';modal.close();render();}if(a==='saved-progress'){view='progress';modal.close();render();}if(a==='close')modal.close();if(a==='onboard'){view='profile';modal.close();render();window.scrollTo(0,0);}if(a==='model-scenario'){setScenario(b.dataset.scenario);render();}if(a==='program-week'){const w=Number(b.dataset.week);weekStart=addDays(state.start,w*7);selected=weekStart;calendarView='week';view='plan';modal.close();render();window.scrollTo(0,0);}if(a==='why'){showDecision();}if(a==='nav'){view=['program','plan','model','progress','profile'].includes(b.dataset.view)?b.dataset.view:'program';modal.close();render();window.scrollTo(0,0);}if(a==='calendar'){calendarView=b.dataset.mode;if(calendarView==='week')weekStart=cycleStart(selected);else month=selected.slice(0,7)+'-01';render();}if(a==='prev'||a==='next'){const n=a==='next'?1:-1;if(calendarView==='week'){weekStart=addDays(weekStart,n*7);selected=weekStart;}else{month=shiftMonth(month,n);weekStart=monday(month);}render();}if(a==='today'){today=keyDate();selected=today;weekStart=cycleStart(today);month=today.slice(0,7)+'-01';render();}if(a==='select-day'){selected=d;render();if(b.dataset.inline==='true')document.querySelector('.week-strip [aria-pressed="true"]')?.focus?.();
 else workoutDetails(d);}if(a==='month-day'){selected=d;render();document.querySelector('.month-day.selected')?.focus?.();}if(a==='checkin-past')showCheckin(d);if(a==='history-checkin')showHistoryCheckin();if(a==='advice-accept'){const r=applyAdvice(state,b.dataset.kind,today);if(!r.ok){toast(r.reason);return;}selected=r.date;weekStart=cycleStart(r.date);month=r.date.slice(0,7)+'-01';save();render();toast('Added to your calendar. Import the run afterwards to see the result.');}if(a==='advice-dismiss'){dismissAdvice(state,b.dataset.kind,today);save();render();}if(a==='response-report')download(JSON.stringify({...trainResponseModel(state,today),activityDetection:detectionAgreement(state)},null,2),`stride-model-${today}.json`,'application/json');if(a==='response-refresh'){clearResponseCache(state);render();toast('Retrained and checked predictions against the available history.');}if(a==='checkin'){if(!state.onboarded){view='profile';modal.close();render();toast('Enter your profile to start a personal plan.');}else showCheckin();}if(a==='workout')workoutDetails(d,b.dataset.session,b.dataset.record);if(a==='edit-day')showDayEditor(d);if(a==='restore-day'){if(state.dayEdits)delete state.dayEdits[d];delete state.skips[d];if(state.sessionSkips)delete state.sessionSkips[d];save();render();workoutDetails(d);}if(a==='add-activity'){if(state.onboarded)showComplete(d,undefined,undefined,true);else toast('Enter your profile before logging activities.');}if(a==='move')showDayEditor(d);if(a==='edit-log')showComplete(d,b.dataset.session,b.dataset.record||d);if(a==='progression')showProgression(b.dataset.id);if(a==='install')showInstall();if(a==='strava-refresh')refreshStravaStatus(true);if(a==='strava-revoke')revokeStrava();if(a==='strava-setup')showStravaSetup();if(a==='complete'){if(!state.onboarded){toast('The illustrative sample cannot accept activity logs. Enter your profile first.');}else showComplete(d,b.dataset.session,b.dataset.record);}if(a==='timer'){const key=b.dataset.session||'main',ts=sessionFor(state,d,{sessionId:key});if(d!==today||!ts||ts.done||ts.type==='rest'||ts.pendingRecovery||ts.pendingFoundation||ts.heldRun)toast('Start only today’s session when its conditions are met.');else toggleSessionTimer(d,key);}if(a==='skip'){openModal(html`${modalHeading('FLEXIBLE TRAINING SCHEDULE','Skip this session?',`Date ${short(d)} a blank slot will remain; sessions are not automatically stacked.`)}<button class="btn coral full" data-action="confirm-skip" data-date="${d}" data-session="${esc(b.dataset.session||'main')}">Confirm skipping this session</button>`);}if(a==='confirm-skip'){if(b.dataset.session&&b.dataset.session!=='main'){state.sessionSkips||={};state.sessionSkips[d]||={};state.sessionSkips[d][b.dataset.session]=true;}else state.skips[d]=true;save();modal.close();render();toast('Session skipped. No make-up session is required.');}if(a==='unskip'){delete state.skips[d];if(state.sessionSkips?.[d])delete state.sessionSkips[d][b.dataset.session];save();modal.close();render();}if(a==='review')showReview();if(a==='knee-info')kneeInfo();if(a==='principles')showPrinciples();if(a==='sources')showSources();if(a==='export-ics')exportIcs();if(a==='backup'){download(JSON.stringify(state,null,2),`stride-backup-${today}.json`,'application/json');toast('Data backup exported.');}});
document.addEventListener('submit',e=>{const f=e.target;if(!f.dataset.form)return;e.preventDefault();const fd=new FormData(f),get=n=>fd.get(n),number=n=>get(n)===''||get(n)==null?null:Number(get(n)),error=msg=>{f.querySelector('.form-error').textContent=translate(msg);};
  if(f.dataset.form==='import-select'){const index=number('candidate'),date=get('date');if(!Number.isInteger(index)||!pendingActivityImports[index]||!date||date>today||keyDate(dateObj(date))!==date)return error('Choose a valid activity and date.');importSelection={index,date,key:null};showImportReview();return;}
  if(f.dataset.form==='import-activity'){saveImportedActivity(fd,error,e.submitter?.value||'save');return;}
  if(f.dataset.form==='lab'){runLab(fd);return;}
  if(f.dataset.form==='checkin-date'){const d=get('date');if(!d||d>today||d<addDays(today,-180)||keyDate(dateObj(d))!==d)return error('Choose a valid date within the past 180 days.');showCheckin(d);return;}
  if(f.dataset.form==='learning'){state.learning={enabled:get('enabled')==='on'};save();render();toast(state.learning.enabled?'Automatic adjustments enabled when the model passes validation.':'Automatic adjustments disabled; history is still retained for learning.');return;}
  if(f.dataset.form==='checkin'){
    const d=f.dataset.date||today,past=d<today;if(d>today||keyDate(dateObj(d))!==d)return error('Invalid check-in date.');
    const c={origin:'manual',partial:past,pain:number('pain'),painArea:get('painArea'),painTiming:get('painTiming')||'unknown',painFreeMoves:Object.keys(LADDERS).filter(id=>fd.has('painfree-'+id)),clearArea:get('clearArea')||'',recoveryReady:fd.has('recoveryReady'),available:number('available'),sleep:number('sleep'),fatigue:number('fatigue'),soreness:number('soreness'),rhr:number('rhr'),rhrSource:String(get('rhrSource')||'').trim(),hrv:number('hrv'),metric:get('metric'),device:String(get('device')||'').trim(),previousActivity:get('previousActivity')||'unknown',redFlag:fd.has('redFlag'),ill:fd.has('ill')};
    const issue=validateCheckin(c);if(issue)return error(issue);
    if(c.previousActivity==='rest'&&activitiesOn(state,addDays(d,-1)).length)return error('The previous day already has an activity log. Review it before confirming complete rest.');
    if(!past){const recoveryIssue=resolveProtection(state,d,c);if(recoveryIssue)return error(recoveryIssue);}
    const old=state.checkins[d];c.revisions=old?[...(old.revisions||[]),Object.fromEntries(Object.entries(old).filter(([k])=>k!=='revisions'))].slice(-5):[];
    state.checkins[d]=c;if(!past||c.pain>0&&(!state.profile.clearedOn||d>=state.profile.clearedOn))applyPainHold(state,c);
    clearResponseCache(state);rebuildAnalyses(state);if(!past)c.analysis={reasons:explainDecision(state,d).reasons};save();modal.close();
    if(past){view='model';render();toast('History saved; the model was retrained and checked.');}else{view='plan';selected=d;weekStart=cycleStart(d);render();toast(c.redFlag?'Training stopped. Seek prompt medical assessment.':'Data updated and today’s dose reassessed.');}
  }
  if(f.dataset.form==='profile'){const nextStart=get('start')||(!state.onboarded?today:state.start);if(!/^\d{4}-\d{2}-\d{2}$/.test(nextStart)||Number.isNaN(+dateObj(nextStart))||keyDate(dateObj(nextStart))!==nextStart)return error('Choose a valid start date.');const next={...state.profile,height:number('height'),weight:number('weight'),pace:number('pace'),weeklyKm:number('weeklyKm'),maxHr:number('maxHr'),weeklyRuns:number('weeklyRuns'),time:get('time'),experience:get('experience'),tempoPace:number('tempoPace'),intervalPace:number('intervalPace'),pushupVariant:get('pushupVariant')||'wall',maxRunMinutes:number('maxRunMinutes')||120,band:fd.has('band'),upperHold:fd.has('upperHold'),allHold:false,kneeHold:fd.has('kneeHold')};if(fd.has('hasSchedule'))next.schedule={availableDays:WEEKDAYS.map((_,i)=>i).filter(i=>fd.has('available-'+i)),longDay:number('longDay'),strengthSessions:number('strengthSessions')};if(fd.has('hasGoalPlan')){const goal=get('goal'),weeks=number('weeks'),strengthMode=get('strengthMode'),distanceKm=number('raceDistance'),timeMinutes=number('raceTime'),date=get('raceDate');next.plan={goal,weeks,strengthMode};if(isTrailGoal(goal)){
  next.pace=next.pace??state.profile.pace??null;
  next.plan.trailBase={weeklyMinutes:number('trailWeeklyMinutes'),longestMinutes:number('trailLongestMinutes'),weeklyAscent:number('trailWeeklyAscent')};
 }if(distanceKm!=null||timeMinutes!=null||date){if(distanceKm==null||distanceKm<1.5||distanceKm>42.195||timeMinutes==null||timeMinutes<=2||timeMinutes>720||!date||date>today||keyDate(dateObj(date))!==date)return error('Enter a complete road race/time-trial result: 1.5–42.195 km, elapsed minutes and a valid past date.');next.plan.race={distanceKm,timeMinutes,date};}delete next.tempoPace;delete next.intervalPace;const planIssue=validatePlan(next);if(planIssue)return error(planIssue);}const scheduleIssue=validateSchedule(next,nextStart);if(scheduleIssue)return error(scheduleIssue);if(!Number.isInteger(next.weeklyRuns)||next.weeklyRuns<(next.plan?.goal==='strength'?0:1)||next.weeklyRuns>7)return error('Choose 1–7 runs.');if(!next.kneeHold&&kneeLocked(state,today)||!next.upperHold&&state.profile.upperHold||state.profile.allHold&&(!next.upperHold||!next.kneeHold)){if(!fd.has('returnReady'))return error('Confirm recovery or keep protection enabled for the painful area.');if(state.checkins[today]?.pain>0||state.checkins[today]?.redFlag)return error('Today’s check-in still reports pain or warning signs. Keep knee protection enabled; update it when your condition changes.');next.returnMode=true;next.returnSince=today;next.qualityReady=false;next.clearedOn=today;}if([next.tempoPace??null,next.intervalPace??null].some(v=>v!==null&&(!Number.isFinite(v)||v<2||v>20)))return error('Tempo/interval pace must be 2–20 min/km, or left blank.');if(next.maxHr!=null&&(!Number.isFinite(next.maxHr)||next.maxHr<120||next.maxHr>230))return error('Max heart rate must be 120–230 bpm, or left blank.');if(!isTrailGoal(next.plan?.goal)&&(next.maxRunMinutes<20||next.maxRunMinutes>180))return error('Run duration limit must be 20–180 minutes.');if(next.height<100||next.height>230||next.weight<25||next.weight>250||(!(isTrailGoal(next.plan?.goal)&&next.pace==null)&&(!Number.isFinite(next.pace)||next.pace<3||next.pace>20))||(next.weeklyKm!=null&&(!Number.isFinite(next.weeklyKm)||next.weeklyKm<0||next.weeklyKm>200)))return error('Check the numbers in your profile.');state.profile=next;state.start=nextStart;if(!state.onboarded){state.skips={};state.moves={};state.times={};state.reviews={};delete state.timers;}state.onboarded=true;state.program=buildProgram(state.profile,state.start);weekStart=cycleStart(today);selected=today;save();view='program';render();toast(`Built a ${planWeeks(state)}-week plan. Completed history is preserved.`);}
  if(f.dataset.form==='race-forecast'){
   const result=captureRaceForecast(state,today,String(get('raceDate')||''));
   if(result.error)return error(result.error);
   (state.raceSnapshots??=[]).push(result.snapshot);
   save();
   showFitnessDetails();
   toast('Race forecast saved.');
  }
  if(f.dataset.form==='complete'){saveCompletedForm(f,fd,error);}if(f.dataset.form==='day-edit'){saveDayEditor(f,fd,error);}
  if(f.dataset.form==='move'){const from=f.dataset.date,to=get('to'),issue=canMove(state,from,to,today);if(issue)return error(issue);state.moves[from]=to;state.times[to]=get('time');save();modal.close();render();toast(`Session moved to ${short(to)} at ${get('time')}.`);}
  if(f.dataset.form==='review'){const w=+f.dataset.week,choice=get('choice');state.reviews[w]=choice;save();modal.close();render();toast('Review saved and planned schedule updated.');}
});
function updateBenchmarkPreview(e){
 const form=e.target.closest?.('form[data-form="complete"],form[data-form="import-activity"]');
 if(!form||!['rpe','pain','distance','benchmarkElapsed','sport','actualType','activityContext'].includes(e.target.name))return;
 const target=form.querySelector('[data-benchmark-preview]');
 if(!target)return;
 const fd=new FormData(form),number=key=>fd.get(key)===''||fd.get(key)==null?null:Number(fd.get(key));
 const rpe=number('rpe'),pain=number('pain'),sport=String(fd.get('sport')||'run');
 if(form.dataset.form==='complete'){
  const log={type:fd.get('actualType'),sport,rpe,pain,distance:number('distance'),elapsedMinutes:number('benchmarkElapsed')};
  target.innerHTML=benchmarkMarkup(benchmarkSuggestion(state,form.dataset.date,log,form.dataset.record||form.dataset.newId));
 }else{
  const original=pendingActivityImports[importSelection.index],date=importSelection.date;
  if(!original||!date)return;
  const context=importContext(fd,sport,original);
  target.innerHTML=benchmarkMarkup(benchmarkSuggestion(state,date,{
   ...original,type:['run','trail','treadmill'].includes(sport)?'run':'cross',sport:effectiveImportSport(sport,context),
   rpe,pain,distance:original.distanceKm
  },importSelection.recordId));
 }
}
document.addEventListener('change',async e=>{updateProfileGoal(e.target);updateBenchmarkPreview(e);if(e.target.id==='app-language'){
  if(useLanguage(e.target.value)){render();document.querySelector('#app-language')?.focus?.();}
  return;
 }if(e.target.id==='activity-file'){await handleActivityFile(e);return;}if(e.target.id!=='import-file')return;const file=e.target.files[0];if(!file)return;try{if(file.size>20000000)throw Error('File is too large.');const data=JSON.parse(await file.text());const issue=validateBackup(data);if(issue)throw Error(issue);storeImport=data;openModal(html`${modalHeading('RESTORE DATA','Import this backup?',`File ${esc(file.name)} contains ${Object.keys(data.logs).length} activities and ${Object.keys(data.checkins).length} check-in.`)}<p class="muted">Your current data will be downloaded as a backup before restoring. This file will replace the data in this browser.</p><button class="btn coral full" id="confirm-import">Restore backup</button>`);document.querySelector('#confirm-import').onclick=()=>{download(JSON.stringify(state,null,2),`stride-before-restore-${today}.json`,'application/json');state=storeImport;delete state.timer;delete state.timers;ensureProgram(state);rebuildAnalyses(state);save();modal.close();selected=today;weekStart=cycleStart(today);render();toast('Data restored.');};}catch(err){toast(err.message||'Could not read the JSON file.');}e.target.value='';});
let storeImport;
function onboardingBanner(){return html`<div class="knee-banner onboarding-banner"><span class="banner-icon">${icon('target')}</span><div><strong>Choose your goal and build a plan around your current fitness.</strong><span>Preview every week, including recovery. Add a recent benchmark for race-based VDOT estimates.</span></div><button data-action="onboard">Build my plan${icon('chevron')}</button></div>`;}

function modelInsight(){const d=explainDecision(state,selected);return html`<section class="model-panel"><div class="card-title"><h3>${icon('settings')} Why was this schedule adjusted?</h3><span class="model-version">${MODEL_VERSION}</span></div><p class="muted" style="margin-top:12px">${esc(translate(d.reasons[0]))}</p><button class="text-btn" data-action="why">View the adjustment decision${icon('chevron')}</button></section>`;}
function compareDecision(d){return html`<div class="decision-compare"><div><small>BASELINE PLAN</small><strong>${esc(d.before?.title||translate('No session planned'))}</strong><p>${d.before?.minutes||0} min · ${d.before?.time||'—'}</p></div><div><small>AFTER FEEDBACK</small><strong>${esc(d.after?.title||translate('No session planned'))}</strong><p>${d.after?.minutes||0} min · ${d.after?.type==='rest'?translate('Rest today'):d.after?.reduced?translate('Reduce duration'):translate('Follow current conditions')}</p></div></div><ul class="decision-list">${d.reasons.map(r=>html`<li>${esc(r)}</li>`).join('')}</ul>`;}
function showDecision(){const d=explainDecision(state,selected);openModal(html`${modalHeading('EXPLAINED DECISION',`Schedule for ${short(selected)}`,`${MODEL_VERSION} · ${d.confidence}`)}${compareDecision(d)}<div class="info-panel compact">${icon('info')}<p>Priority: warning signs → painful area → recovery → availability → history of similar sessions. The baseline already progresses; reviews add adjustments.</p></div><button class="btn white full" data-action="nav" data-view="model">Open the adjustment simulator</button>`,true);}
let labConfig={scenario:'normal',pain:'0',painArea:'knee',sleep:7.5,fatigue:2,available:40,weeklyKm:12,hard:0,hrv:'none',note:''};
let labResult=null;
function setScenario(name){labConfig={scenario:name,pain:'0',painArea:'knee',sleep:7.5,fatigue:2,available:40,weeklyKm:12,hard:0,hrv:'none',note:''};if(name==='knee'){labConfig.pain='reported';labConfig.weeklyKm=16.5;labConfig.note='Conversation feedback: 3 runs, about 16–17 km/week, knee pain after running. Pain severity is unknown.';}if(name==='tired'){labConfig.sleep=4.5;labConfig.fatigue=4;}if(name==='busy')labConfig.available=0;if(name==='hard')labConfig.hard=2;if(name==='hrv')labConfig.hrv='low';labResult=simulate(labConfig);}
function simulate(config){const demo=initialState(today);demo.onboarded=true;demo.profile={...demo.profile,pace:7.5,weeklyKm:config.weeklyKm,experience:'regular'};const target=addDays(today,1),c={pain:config.pain==='reported'?null:Number(config.pain),painReported:config.pain==='reported',painArea:config.painArea,sleep:config.sleep,fatigue:config.fatigue,available:config.available,soreness:0,rhr:null,hrv:null,metric:'RMSSD',device:''};if(config.hrv==='low'){for(let i=1;i<=14;i++)demo.checkins[addDays(target,-i)]={pain:0,rhr:60,hrv:50,metric:'RMSSD',device:'Simulated device'};c.device='Simulated device';c.hrv=30;c.rhr=69;}
  for(let i=0;i<Number(config.hard);i++)demo.logs[addDays(target,-3-i*3)]={type:'run',minutes:30,rpe:9,pain:0};
  demo.checkins[target]=c;applyPainHold(demo,c);return explainDecision(demo,target,{today:target,forecast:false});
}
function modelView(){return responseModelView();}

function runLab(fd){labConfig={...labConfig,scenario:'custom',weeklyKm:Number(fd.get('weeklyKm')),pain:fd.get('pain'),painArea:fd.get('painArea'),sleep:Number(fd.get('sleep')),fatigue:Number(fd.get('fatigue')),available:Number(fd.get('available')),hard:Number(fd.get('hard')),hrv:fd.get('hrv'),note:''};labResult=simulate(labConfig);render();toast('Simulation complete. Your actual schedule did not change.');}
modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();}});
function actualExerciseSummary(log){return log.exercises?.length?html`<div class="actual-set-summary"><h3>Completed sets</h3>${log.exercises.map(e=>html`<div><strong>${esc(LADDERS[e.id]?.levels[e.level]?.name||e.id)}</strong><span>${e.sets.join(' / ')} ${LADDERS[e.id]?.iso?'seconds':'rep'} · RPE ${e.rpe} · pain ${e.pain}/10</span></div>`).join('')}</div>`:'';}
function analysisMarkup(a){return a?html`<div class="review-analysis"><span class="eyebrow">ANALYZED ON THIS DEVICE</span><h3>${esc(ASSESSMENTS[a.label]||translate('Data is kept separate'))}</h3><p class="prescription-note">${esc(a.method)} · ${a.samples||0} labelled examples before this session</p><ul>${[...(a.changes||[]),...(a.actions||[])].map(t=>html`<li>${esc(t)}</li>`).join('')}</ul></div>`:'';}
function saveCompletedForm(f,fd,error){
 const d=f.dataset.date,key=f.dataset.session||'main',add=f.dataset.add==='true',entry=f.dataset.record?activityEntries(state).find(x=>x.id===f.dataset.record):null;
 const s=entry?sessionFor(state,d,{recordId:entry.id}):sessionFor(state,d,{sessionId:key})||{date:d,type:'rest',title:'Unplanned activity',minutes:0,time:state.profile.time,sessionKey:key};if(d>today)return error('Log only an activity that has already happened.');
 const value=n=>fd.get(n),number=n=>value(n)==null||value(n)===''?null:Number(value(n));
 const type=value('actualType'),pain=number('pain'),minutes=number('minutes'),rpe=number('rpe'),distance=number('distance'),elevationGain=number('elevationGain'),elevationLoss=number('elevationLoss'),averageHr=number('averageHr');
 if(!['strength','run','cross','recovery'].includes(type))return error('Choose the actual activity type.');
 if(!Number.isFinite(pain)||pain<0||pain>10)return error('Choose pain level after training.');if(pain>0&&!value('painArea'))return error('Choose the painful area.');
 if(!Number.isFinite(minutes)||minutes<1||minutes>1440||!Number.isFinite(rpe)||rpe<1||rpe>10)return error('Check duration and effort.');
 const distanceLimit=(entry?.log||s.log)?.origin==='user_file'?1000:100;
 if(distance!=null&&(!Number.isFinite(distance)||distance<0||distance>distanceLimit))return error(`Distance must be 0–${distanceLimit} km.`);
 for(const n of [elevationGain,elevationLoss])if(n!=null&&(!Number.isFinite(n)||n<0||n>15000))return error('Elevation must be 0–15,000 m.');
 if(averageHr!=null&&(!Number.isFinite(averageHr)||averageHr<30||averageHr>240))return error('Average heart rate must be 30–240 bpm.');
 const exercises=[];
 if(type==='strength')for(const [id,l] of Object.entries(LADDERS)){
  const raw=String(value('sets-'+id)||'').trim();if(!raw)continue;
  if(!/^\d+(?:\.\d+)?(?:\s*[,;/]\s*\d+(?:\.\d+)?)*$/.test(raw))return error('Reps/seconds: use a list such as 12,12,10; maximum 8 sets.');
  const e={id,level:number('level-'+id),sets:raw.split(/[,;/]/).map(Number),rpe:number('erpe-'+id),pain:number('epain-'+id),goodForm:fd.has('form-'+id)};
  if(!validExerciseLog(e))return error(`Check each set, RPE and pain for ${l.levels[0].name}.`);if(e.pain>pain)return error('Whole-session pain must be at least the highest exercise-specific pain score.');exercises.push(e);
 }
 const old=add?null:entry?.log||(s.done?s.log:null),assessment=value('assessment')||'auto';if(!Object.hasOwn(ASSESSMENTS,assessment))return error('Choose a valid assessment label.');
 const role=value('actualRole')||'auto';if(!Object.hasOwn(ROLES,role))return error('Choose a valid role.');
 let sport=value('sport')||(type==='run'?'run':type==='strength'?'strength':type==='cross'?'ride':'recovery');if(!Object.hasOwn(SPORTS,sport))return error('Choose a valid activity.');if(type==='strength'&&!['strength','isometric'].includes(sport))sport='strength';if(type==='run'&&!['run','trail','treadmill'].includes(sport))sport='run';
 const time=value('actualTime')||old?.session.time||s.time;if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return error('Choose a valid start time.');
 const planned=old?.session||(add?{title:'Unexpected activity',type:'rest',minutes:0,time}:{title:s.title,type:s.type,minutes:s.minutes,knee:s.knee,time:s.time,runKind:s.runKind,walkRun:s.walkRun,strengthVariant:s.strengthVariant,dose:s.dose,deload:s.deload,learnedDose:s.learnedDose||null,activityAdjusted:!!s.activityAdjusted,activitySource:s.activitySource||null,activityReason:s.activityReason||s.activityAdjusted&&s.reason||null,personal:compactDecision(s.personal),targetRpe:targetEffort(s)});
 const runKind=type==='run'?(value('actualRunKind')||'easy'):null;if(type==='run'&&!Object.hasOwn(RUN_TYPES,runKind))return error('Choose a valid run type.');
 const actualChange=add||fd.has('actualChange')||type!==s.type||minutes!==s.minutes||sport==='trail'||runKind!==planned.runKind;
 let recordId=entry?.id||s.recordId;
 if(add||!recordId)recordId=availableRecordId(d,'activity',f.dataset.newId);
 const sessionKey=old?.session.sessionKey||(add?'extra-'+recordId:key),activityName=String(value('activityName')||'').slice(0,100);
 const title=activityName||(type===planned.type&&sport!=='trail'&&runKind===planned.runKind?planned.title:SPORTS[sport]||'Actual activity');
 const session={...planned,type,time,runKind,sessionKey,plannedRunKind:planned.plannedRunKind||planned.runKind,plannedType:planned.plannedType||planned.type,title:title.slice(0,100),targetRpe:targetEffort({...planned,type,runKind})};
 const revisions=old?[...(old.revisions||[]),Object.fromEntries(Object.entries(old).filter(([k])=>k!=='revisions'))].slice(-5):[];
 const benchmark=type==='run'&&fd.has('benchmark'),elapsedMinutes=number('benchmarkElapsed')??old?.elapsedMinutes??minutes;
 if(benchmark&&(!Number.isFinite(elapsedMinutes)||sport==='trail'||distance==null||distance<1.5||distance>42.195||elapsedMinutes<=2||elapsedMinutes>720||pain>0))return error('A benchmark needs a pain-free road race/time trial, valid distance and elapsed time.');
 const targetSnapshot=old?.workoutTarget||(!old&&s.type==='run'&&!add?{session:{...s,log:undefined,personal:undefined},prescription:runPrescription(state,s)}:null),recorded={...(old?.importedActivity||{}),distanceKm:distance,movingMinutes:minutes,elapsedMinutes,sport,type,elevationGain};
 const paceReview=paceReviewFor(recorded,targetSnapshot?.session,targetSnapshot?.prescription,fd.has('comparablePace'));
 const comparison=type==='run'?compareActivity(recorded,targetSnapshot?.prescription,targetSnapshot?.session):null;
 const log={...old,benchmark,elapsedMinutes:benchmark||old?.elapsedMinutes!=null?elapsedMinutes:null,paceReview,workoutTarget:targetSnapshot,comparison,date:d,minutes,rpe,pain,painArea:value('painArea')||'',load:minutes*rpe,distance:['run','cross'].includes(type)?distance:null,elevationGain,elevationLoss,averageHr,sport,actualRole:role,activityName,note:String(value('note')||'').slice(0,500),type,origin:old?.origin||'manual',assessment,actualChange,exercises,session,revisions,savedAt:new Date().toISOString()};
 const recovery=mergeRecovery(state,d,recoveryInput(fd));
 if(recovery.issue)return error(recovery.issue);
 if(log.type==='run')log.activityContext=old?.sport===sport?old.activityContext||contextFor(sport):contextFor(sport);
 else log.activityContext=null;
 const issue=commitActivityCandidate(d,recordId,log,recovery);
 if(issue)return error(issue);
 if(state.restDays)delete state.restDays[d];
 applyPainHold(state,{pain,painArea:value('painArea')});rebuildAnalyses(state);if(state.timers&&!add)delete state.timers[timerKey(d,key)];save();selected=d;weekStart=cycleStart(d);view='plan';render();showSavedActivity(d,recordId,!!old);toast('Completed activity saved and actual load updated.');
}

function painFreeFields(){
 const s=sessionFor(state,today);if(!s||s.type!=='strength'||!s.knee)return '';
 const c=state.checkins[today]||{},items=exercisesFor(state,s).filter(e=>e.status==='conditional'||e.status==='modified');
 return items.length?html`<div class="recovery-check"><h3>Confirm each movement today</h3><p>Select only movements you have checked and found completely pain-free, without warning signs. Selecting one exercise does not clear running or other exercises. Only one light set is offered; skip it if uncertain.</p>${items.map(e=>html`<label class="checkbox-row"><input type="checkbox" name="painfree-${e.id}" ${c.painFreeMoves?.includes(e.id)?'checked':''}><span>${esc(e.name)} pain-free today</span></label>`).join('')}</div>`:'';
}
function showProgression(id){
 const l=LADDERS[id];if(!l)return;const t=progressionFor(state,addDays(today,1))[id];
 openModal(html`${modalHeading('PROGRESSION FROM ACTUAL PERFORMANCE',l.levels[t.level].name,'Weekly load progression and exercise difficulty are separate.')}<ol class="progression-ladder">${l.levels.map((v,i)=>html`<li class="${i===t.level?'current':i<t.level?'past':''}"><strong>${esc(v.name)}</strong><span>${i===t.level?translate('You are here'):i<t.level?translate('Previous level'):translate('Next level')}</span></li>`).join('')}</ol><div class="review-analysis"><h3>Requirements to advance one level</h3><p>Two consecutive regular sessions at the same variation: at least 3 sets, every set reaching ${l.ceiling} ${l.iso?'seconds':'rep'}with good form, no pain and exercise RPE ≤ 8. Completed ${t.qualified}/2 sessions.</p><p>After advancing: 3 × ${l.start} ${l.iso?'seconds':'rep'}. Add ${l.iso?'5 seconds':'2 rep'}/set after completing the target. Two overly hard sessions can reset the dose or move back one level. Recovery weeks use fewer sets and do not qualify for advancement.</p><p>Use stable equipment and supports. For band rows, advance only with an appropriate band. This is an app design rule, not an injury-rehabilitation standard.</p></div>${t.events.length?html`<h3>Recorded milestones</h3>${t.events.map(e=>html`<p>${short(e.date)} · ${esc(e.text)}</p>`).join('')}`:html`<p class="muted">No variation changes recorded yet. Planned sessions do not count as achievements.</p>`}`,true);
}
function progressionPanel(){
 const tracks=progressionFor(state,addDays(today,1)),ids=['wall-push','squat','split','hinge','bridge','calf','brace','side'];
 return html`<section class="card progression-panel"><div class="section-title"><div><span class="eyebrow">EACH EXERCISE HAS ITS OWN PROGRESSION</span><h2>Complete the reps. Use good form. Then progress.</h2></div></div><p class="muted">Based only on logged sets; a new week alone does not advance the variation.</p><div class="progression-grid">${ids.map(id=>{const l=LADDERS[id],t=tracks[id];return html`<button data-action="progression" data-id="${id}" class="progression-card"><span>${GROUP_NAMES[l.group]}</span><strong>${esc(l.levels[t.level].name)}</strong><small>Level ${t.level+1}/${l.levels.length} · ${t.qualified}/2 qualifying sessions</small><span>${l.levels[t.level+1]?`Next: ${esc(l.levels[t.level+1].name)}`:translate('Follow this week’s dose and RPE')}</span></button>`;}).join('')}</div></section>`;
}
function localModelPanel(){const m=trainLocalModel(state);return html`<details class="text-model-secondary"><summary>Note classification · secondary feature</summary><p>${m.samples} labelled notes. The Naive Bayes classifier only learns text categories. The load-response model above uses actual numbers and does not require labelled notes to learn.</p></details>`;}

let installPrompt=null;
window.addEventListener?.('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;});
function mobilePanel(){return html`<section class="card data-card mobile-data-card"><span class="eyebrow">WEB · ANDROID · IOS</span><h2>Install Stride on your phone</h2><p>Add the web app to your home screen and use it offline after the first load. The shared source includes Capacitor projects for Android/iOS; no signed APK/IPA release is available yet.</p><button class="btn coral full" data-action="install">Install / add to home screen</button></section>`;}

async function showInstall(){if(installPrompt){await installPrompt.prompt();installPrompt=null;return;}openModal(html`${modalHeading('INSTALL THE WEB APP','Stride on your home screen')}<p><strong>Android:</strong> open the app in Chrome and choose Install app or Add to Home screen from the menu.</p><p><strong>iPhone/iPad:</strong> open in Safari, choose Share, then Add to Home Screen.</p><p>Load the app once while online before using it offline. In-app browsers may not offer installation; open the URL in Chrome/Safari instead. Data stays on this device, without account synchronization.</p>`);}

function predictionText(key,value){
 if(!Number.isFinite(value))return 'No validated prediction yet';
 if(key==='hrv')return `${num(Math.exp(value)*100)}% of HRV baseline`;
 if(key==='rhr')return `${value>=0?'+':''}${num(value)} bpm from baseline`;
 return `${num(value)}${TARGETS[key].unit}`;
}
function errorText(key,value){return value==null?'Not enough data':key==='hrv'?`${num(value)} on the log-HRV scale`:key==='rhr'?`${num(value)} bpm`:`${num(value)} points`;}
function personalAdjustmentMarkup(s){
 const d=s.personal;if(!d)return '';
 const active=d.status==='active',predictions=Object.entries(d.predictions||{});
 return html`<section class="personal-decision ${s.personalAdjusted?'changed':''}"><div><span class="eyebrow">${s.done?translate('MODEL WHEN THIS SESSION WAS PLANNED'):translate('PERSONAL LOAD-RESPONSE MODEL')}</span><strong>${s.personalAdjusted?translate('Dose adjusted'):active?translate('Your history was considered'):translate('Keep baseline plan')}</strong></div><p>${esc(d.reason)}</p>${predictions.length?html`<div class="prediction-grid">${predictions.map(([key,p])=>html`<div><span>${TARGETS[key].name}</span><strong>${predictionText(key,p.value)}</strong><small>Mean validation error: ${errorText(key,p.mae)}</small></div>`).join('')}</div>`:''}<button class="text-btn" data-action="nav" data-view="model">View learning data and prediction checks</button></section>`;
}
function showHistoryCheckin(){openModal(html`${modalHeading('MEASURED / RECORDED HISTORY','Add or edit a past check-in','Leave fatigue or soreness blank if you do not remember. Do not invent numbers to reach the sample threshold.')}<form data-form="checkin-date">${field('Date to update','date',addDays(today,-1),`type="date" min="${addDays(today,-180)}" max="${today}" required`)}<p class="form-error" role="alert"></p><button class="btn coral full" type="submit">Open data for this date</button></form>`);}
function responseModelView(){
 const agreement=detectionAgreement(state);
 const detectionText=agreement.total?`matched ${agreement.matched} of ${agreement.total}`:'no data';
 const m=trainResponseModel(state,today),session=sessionFor(state,today),decision=session?.personal,active=m.activeTargets.length;
 const status=active?'A personal prediction model has passed validation':'Learning · automatic load changes are not enabled yet';
 const metrics=[[m.counts.days,'Paired activity days'],[m.counts.hrv,'Days with HRV'],
  [m.counts.rhr,'Days with resting heart rate'],[`${active}/5`,'Validated predictions']];
 return html`<section class="card response-intro"><h2>${esc(translate(status))}</h2>
  ${m.counts.days?html`<dl class="coach-metrics">${metrics.map(([value,label])=>html`<div><dt>${esc(translate(label))}</dt><dd>${value}</dd></div>`).join('')}</dl>`:
   html`<p>Log an activity and a morning check-in to give Coach its first paired data.</p>`}
  <div class="response-actions"><button class="btn coral" data-action="checkin">Today’s check-in</button><button class="btn white" data-action="history-checkin">Add / edit history</button><button class="text-btn" data-action="response-refresh">Retrain from history</button><button class="text-btn" data-action="response-report">Export model report</button></div><details class="coach-method"><summary>How Coach uses your data</summary>
  <span class="eyebrow">PERSONAL MODEL · ${RESPONSE_VERSION}</span><h2>Today’s training load. Your actual response afterward.</h2><p>The regression model learns directly from your history: session duration and RPE, preceding days’ load, sleep, fatigue/soreness, HRV and resting heart rate from matching sources. It predicts session RPE and next-morning responses to compare training doses.</p><p>This model does not require labelled notes. If data is insufficient or predictions do not beat a simple baseline, retain the baseline plan. Pain, illness, recovery weeks and time limits retain priority.</p><p>Track detection vs confirmed role: ${esc(translate(detectionText))}.</p></details></section><section class="card response-settings"><div><h2>Adjustment settings</h2><details><summary>Validation requirements</summary><p>${m.lastObserved?'Latest paired data: '+short(m.lastObserved)+'. ':''}Each output needs at least ${MIN_RESPONSE_ROWS} observation pairs. Then 8 predictions are checked in time order against the historical mean and latest value. An output is used only if its error is at least 10% better than the simple baseline and within the app’s error limit; reaching the sample count alone does not enable it.</p></details></div><form data-form="learning">${select('Automatic adjustments when evidence is sufficient','enabled',[['on','On'],['off','Off']],state.learning?.enabled===false?'off':'on')}<button class="btn white" type="submit">Save preference</button></form></section>${decision?personalAdjustmentMarkup(session):html`<p class="muted">A favorable prediction does not turn a rest day into a training day.</p>`}${decision?.comparisons?.length?html`<section class="card candidate-card"><div class="section-title"><div><span class="eyebrow">DOSES CONSIDERED TODAY</span><h2>Choices respond to your history.</h2></div></div><div class="response-table-scroll"><table class="response-table"><thead><tr><th>Option</th><th>Duration</th>${decision.activeTargets.map(k=>html`<th>${TARGETS[k].name}</th>`).join('')}</tr></thead><tbody>${decision.comparisons.map(c=>html`<tr class="${c.selected?'chosen':''}"><td><strong>${esc(c.label)}</strong>${c.selected?html`<small>Selected</small>`:''}</td><td>${c.minutes} min</td>${decision.activeTargets.map(k=>html`<td>${predictionText(k,c.predictions[k]?.value)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="prescription-note">HRV is shown relative to baseline, not as a readiness score. Candidates are observational predictions and do not establish causal effects. Increases are limited to 5–10% of duration or one main-exercise set when eligible; recovery weeks do not automatically increase.</p></section>`:''}<details class="card coach-diagnostics" ${m.counts.days?'open':''}><summary>Prediction checks</summary><div class="response-models">${Object.entries(m.models).map(([key,model])=>html`<section class="card response-output"><div class="response-output-head"><h3>${model.name}</h3><span class="response-state ${model.active?'active':''}">${model.active?translate('Passed validation'):model.status==='collecting'?translate('Collecting data'):model.status==='stale'?translate('Fresh data needed'):translate('Has not beaten the simple baseline')}</span></div><div class="response-count"><strong>${model.samples}</strong><span>observation pairs · minimum ${MIN_RESPONSE_ROWS}</span></div><div class="sample-track"><i style="width:${Math.min(100,model.samples/MIN_RESPONSE_ROWS*100)}%"></i></div><dl><div><dt>Model error</dt><dd>${errorText(key,model.mae)}</dd></div><div><dt>Best simple baseline</dt><dd>${errorText(key,model.baselineMAE)}</dd></div><div><dt>Checked on</dt><dd>${model.validation.length}/8 predictions after the training data</dd></div><div><dt>RHR / HRV inputs</dt><dd>${model.inputCounts.rhr} / ${model.inputCounts.hrv} pairs</dd></div></dl><details><summary>Does HRV improve predictions?</summary><p>${model.hrvEvaluation.daysWithInput}/${model.hrvEvaluation.eligibleDays} eligible days have compatible HRV. ${model.hrvEvaluation.pairedDays}/${model.hrvEvaluation.validationDays} validation days allow a paired comparison.</p><p>${model.hrvEvaluation.pairedDays?`Mean absolute error with HRV: ${errorText(key,model.hrvEvaluation.maeWithHrv)} · without HRV: ${errorText(key,model.hrvEvaluation.maeWithoutHrv)}.`:translate('Not enough measured data for a paired comparison.')} This comparison is for review.</p></details><details><summary>View predictions and learned coefficients</summary>${model.validation.length?html`<div class="response-table-scroll"><table class="response-table"><thead><tr><th>Prediction date</th><th>Predicted</th><th>Actual</th></tr></thead><tbody>${model.validation.map(v=>html`<tr><td>${short(v.date)}</td><td>${predictionText(key,v.predicted)}</td><td>${predictionText(key,v.actual)}</td></tr>`).join('')}</tbody></table></div>`:html`<p>Not enough sequential data to validate on dates after the training observations.</p>`}${model.fit?html`<h4>Features with larger model coefficients</h4>${model.weights.slice(0,4).map(w=>html`<div class="learned-weight"><span>${w.name}</span><code>${w.coefficient>=0?'+':''}${w.coefficient.toFixed(3)}</code></div>`).join('')}<p class="prescription-note">Coefficients are estimated from personal history and may be correlated; they do not establish cause. Export the report to inspect all parameters.</p>`:html`<p>At least 4 observations are needed for an initial parameter estimate.</p>`}</details></section>`).join('')}</div></details><details class="card response-help"><summary>Collect useful learning data</summary><ol><li>Morning check-in: enter actual fatigue, soreness and measured metrics; leave unmeasured values blank.</li><li>After training: log duration, RPE and completed exercises/sets, including deviations from the plan.</li><li>The next morning: check in so the app can pair load with response. Confirm rest if you rested the day before.</li></ol><p>HRV is separated by device and RMSSD/SDNN; resting heart rate is separated by measurement source. Strava API data does not enter the model. Illness or warning-sign days are excluded from normal load-recovery learning.</p><p>This model predicts short-term responses; it has not been validated to optimize performance or predict injury. Sample counts, error thresholds and load-increase limits are app design choices.</p><p class="model-source-links">Method references: <a href="https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.Ridge.html" target="_blank" rel="noopener">Ridge regression</a> · <a href="https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.TimeSeriesSplit.html" target="_blank" rel="noopener">Time-ordered validation</a> · <a href="https://pubmed.ncbi.nlm.nih.gov/38900201/" target="_blank" rel="noopener">Individual recovery prediction research</a>. These sources do not validate Stride’s specific dose-selection algorithm.</p>${localModelPanel()}</details>`;
}

function activityAdjustmentMarkup(s){return s.activityAdjusted?html`<section class="activity-impact"><span class="eyebrow">${s.done?translate('WHY THIS PLANNED SESSION CHANGED'):translate('ADJUSTMENT AFTER ACTUAL ACTIVITY')}</span><h3>Actual load was considered for subsequent sessions</h3><p>${esc(s.activityReason||s.reason||translate('Reduced load preserves recovery after the actual activity.'))}</p></section>`:'';}

function activityImpactMarkup(s){if(!s.log)return '';const impact=activityImpact(state,{id:s.recordId||s.date,date:s.date,log:s.log});if(!impact.role)return '';return html`<div class="activity-impact"><span class="eyebrow">ACTUAL ACTIVITY RECONCILIATION</span><h3>${esc(impact.roleLabel)}${impact.heavy?translate(' · high load'):''}</h3><p>${esc(translate(impact.reason))}</p><small>${esc(impact.method)}${impact.samples?` · ${impact.samples} confirmed role examples`:''}. Edit the role in the activity log; load is not an exact physiological conversion between sports.</small></div>`;}
function showDayEditor(d){
 if(!state.onboarded){view='profile';modal.close();render();toast('Enter your profile to edit a personal schedule.');return;}
 const edited=state.dayEdits?.[d],base=baseSessions(state,d).filter(s=>s.type!=='rest'),rows=edited?.sessions||base,trail=programFor(state).version==='goal-plan-v4';
 openModal(html`${modalHeading('THIS DAY’S SCHEDULE','Edit day '+short(d),'Rest days can also change. The original baseline remains available for comparison; completed activity logs are retained.')}<form data-form="day-edit" data-date="${d}"><div class="day-editor-rows">${Array.from({length:4},(_,i)=>{const row=rows[i]||{};return html`<fieldset class="day-editor-row"><legend>Activity ${i+1}</legend><input type="hidden" name="key-${i}" value="${esc(row.sessionKey||row.key||'ui-'+i)}"><div class="form-grid">${select('Activity','type-'+i,[['none','Not scheduled'],['run','Running'],['strength','Strength'],['cross','Supporting activity / cycling'],['recovery','Recovery']],row.type||'none')}${field('Minutes','minutes-'+i,row.minutes??30,`type="number" min="1" max="${trail||row.trail?MAX_TRAIL_SESSION_MINUTES:240}"`)}${trail||row.trail?field('Ascent target (m)','ascent-'+i,row.ascentMetres??'','type="number" min="0" max="4000" step="1"'):''}${field('Start time','time-'+i,row.time||state.profile.time,'type="time"')}${select('For running: session type','runKind-'+i,Object.entries(RUN_TYPES).map(([id,r])=>[id,r.name]),row.runKind||row.kind||'easy')}${select('For strength: session','strengthVariant-'+i,[['A','A · full body / lower'],['B','B · full body'],['C','C · supporting'],['S','Lower-body support']],row.strengthVariant||'A')}</div></fieldset>`;}).join('')}</div><label class="field"><span>Day-specific note</span><textarea name="note" maxlength="300">${esc(edited?.note||'')}</textarea></label>${d<=today?html`<label class="checkbox-row"><input type="checkbox" name="actualRest" ${state.restDays?.[d]?'checked':''}><span>I confirm I took complete rest on this date; select only when no activity is logged.</span></label>`:''}<p class="prescription-note">Set all 4 activities to Not scheduled for a rest day. Use two rows for running plus strength. Strength duration is calculated from exercises/sets; change A/B/C to change the workout.</p><p class="form-error" role="alert"></p><button class="btn coral full" type="submit">Save this day’s schedule</button><button type="button" class="text-btn full" data-action="restore-day" data-date="${d}">Restore the baseline for this day</button></form>`,true);
}
function saveDayEditor(f,fd,error){
 const d=f.dataset.date,sessions=[];if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||Number.isNaN(+dateObj(d)))return error('Invalid date.');
 const trailPlan=programFor(state).version==='goal-plan-v4';
 for(let i=0;i<4;i++){
  const type=fd.get('type-'+i);
  if(!type||type==='none')continue;
  const minutes=Number(fd.get('minutes-'+i)),time=fd.get('time-'+i),runKind=fd.get('runKind-'+i)||'easy',strengthVariant=fd.get('strengthVariant-'+i)||'A';
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time||''))return error('Choose a valid start time.');
  const trail=type==='run'&&(trailPlan||['hill','b2b'].includes(runKind));
  const ascent=fd.get('ascent-'+i),ascentMetres=ascent==null||ascent===''?null:Number(ascent);
  sessions.push({key:String(fd.get('key-'+i)||'ui-'+i),type,minutes,time,
   ...(type==='run'?{runKind,...(trail?{trail,ascentMetres}:{})}:{}),...(type==='strength'?{strengthVariant}:{})});
 }

 if(fd.has('actualRest')&&(sessions.length||activitiesOn(state,d).length))return error('Confirm complete rest only when no sessions are planned and no activities are logged.');
 const edit={sessions,note:String(fd.get('note')||'').slice(0,300)},issue=validateDayEdit(edit);if(issue)return error(issue);state.dayEdits||={};state.dayEdits[d]=edit;delete state.skips[d];if(state.sessionSkips)delete state.sessionSkips[d];if(fd.has('actualRest')){state.restDays||={};state.restDays[d]=true;}else if(state.restDays)delete state.restDays[d];save();selected=d;view='plan';render();workoutDetails(d);toast('Day-specific changes saved.');
}

let stravaStatus={configured:false,connected:false,checked:false},stravaActivities=[],stravaError='',stravaBusy=false,stravaStale=false;
function stravaPanel(){const connected=!!stravaStatus.connected;return html`<section class="card data-card strava-card"><span class="eyebrow">OPTIONAL API CONNECTION</span><h2>Strava</h2><p>Use activity file import above to review your exported runs. A Developer App is not needed for file import.</p><details><summary>Existing API connection · ${connected?'linked':translate('not linked')}</summary><p>The optional API integration only displays activities. API data is not copied into the training model. File imports retain their own source.</p>${stravaError?html`<p class="form-error">${esc(stravaError)}</p>`:''}${stravaStatus.configured&&!window.StrideNativeStorage?html`<a class="btn white full" href="/api/strava/connect">Link Strava account</a>`:''}<button class="btn white full" data-action="strava-refresh">Check connection</button>${connected?html`<button class="text-btn" data-action="strava-revoke">Disconnect Strava</button>`:''}${stravaActivities.map(a=>html`<article class="strava-activity"><a href="https://www.strava.com/activities/${encodeURIComponent(a.id)}" target="_blank" rel="noopener noreferrer">${esc(a.name)}</a><p>${esc(a.sport_type)} · ${a.distance==null?'—':num(a.distance/1000)+' km'} · ${a.moving_time==null?'—':num(a.moving_time/60)+' min'}</p></article>`).join('')}<p class="prescription-note">These API activities are display-only and do not change your training plan.</p></details></section>`;}
async function refreshStravaStatus(includeActivities=false){
 if(window.StrideNativeStorage){stravaError='Use the web version to connect Strava; native callbacks have not been tested.';render();return;}
 stravaBusy=true;stravaError='';render();
 try{const response=await fetch('/api/strava/status',{credentials:'same-origin',cache:'no-store'});if(!response.ok)throw Error('The connection service is not ready. Check server configuration.');const data=await response.json();stravaStatus={...data,checked:true};if(!data.connected){stravaActivities=[];stravaStale=false;}
  if(includeActivities&&data.connected&&data.activityAccess){const r=await fetch('/api/strava/activities',{credentials:'same-origin',cache:'no-store'});if(r.status===401){stravaActivities=[];stravaStatus.connected=false;}if(!r.ok)throw Error(r.status===429?'Strava’s rate limit was reached; try again later.':'Could not read Strava activities.');const result=await r.json();stravaActivities=Array.isArray(result.activities)?result.activities.slice(0,30):[];stravaStale=false;}
 }catch(e){stravaError=e.message||'Could not check Strava connection.';stravaStale=stravaActivities.length>0;}finally{stravaBusy=false;render();}
}
async function revokeStrava(){
 stravaBusy=true;stravaError='';render();try{const response=await fetch('/api/strava/revoke',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}'});if(!response.ok)throw Error('Could not disconnect. Try again.');const result=await response.json();stravaStatus={configured:stravaStatus.configured,connected:false,checked:true};stravaActivities=[];stravaStale=false;toast(result.providerRevoked===false?'Stride session cleared; permission revocation at Strava has not been confirmed.':'Strava disconnected and local session cleared.');}catch(e){stravaError=e.message;}finally{stravaBusy=false;render();}
}
function showStravaSetup(){openModal(html`${modalHeading('CONNECTION NOT CONFIGURED','Set up a Strava Developer App')}<ol class="setup-steps"><li>Register an application in Strava API Settings. Account requirements and access are determined by Strava.</li><li>Set Authorization Callback Domain to Stride’s hostname and return to <code>/api/strava/callback</code>.</li><li>The app owner configures Client ID / Client Secret in secure server environment variables, then redeploys.</li><li>Select Check connection, then authorize on Strava’s official website.</li></ol><p>Do not paste Client Secret or tokens into training notes or chat. Without configuration, sign-in never pretends to have connected.</p><p>Activity read permission does not authorize AI processing. The current connection only displays the authenticated user’s private data.</p><a class="btn white full" href="https://www.strava.com/settings/api" target="_blank" rel="noopener">Open Strava API Settings</a>`,true);}

let pendingActivityImports=[],importSelection={index:0,date:null,key:null};
function importPanel(){return html`<section class="card data-card import-data-card"><span class="eyebrow">YOUR EXPORTED ACTIVITIES</span><h2>Bring your run with you.</h2><p>Import a GPX, TCX or CSV exported by Strava, your watch or another app. Preview it, match a workout and review actual results against the original target. No Strava subscription or API login is used for file import.</p><button class="btn coral full" data-action="activity-import">${icon('plus')}Import activity file</button><p class="prescription-note">Files are parsed on your device. Nothing is saved until you confirm. FIT binary files must first be exported as TCX, GPX or CSV.</p></section>`;}
function showActivityImport(){if(!state.onboarded){view='profile';render();toast('Save your profile before importing activities.');return;}openModal(html`${modalHeading('IMPORT A COMPLETED ACTIVITY','Review before you save','GPX · TCX · CSV. Select an export from your device.')}<label class="btn coral full import-button">Choose activity file<input id="activity-file" type="file" accept=".gpx,.tcx,.csv,.fit,application/gpx+xml,text/csv,application/xml"></label><p class="prescription-note">An exported activity is different from a Stride JSON backup. We keep its source, distance and available timing/laps. Missing measurements stay missing.</p><p id="activity-import-error" class="form-error" role="alert"></p>`,true);}
function importSelectionForm(){const s=importSelection;return html`<form data-form="import-select"><div class="form-grid">${select('Activity in file','candidate',pendingActivityImports.map((a,i)=>[i,`${a.date||translate('Unknown date')} · ${a.name||a.sport} · ${a.distanceKm==null?'?':num(a.distanceKm)} km`]),s.index)}${field('Activity date','date',s.date||today,`type="date" max="${today}" required`)}</div><p class="form-error" role="alert"></p><button class="btn white" type="submit">Choose date & show workouts</button></form>`;}
function effectiveImportSport(sport,context){
 return ['run','trail','treadmill'].includes(sport)?['trail','treadmill'].includes(context)?context:'run':sport;
}
function importActivityForReview(original,date,sport=original.sport,context=contextFor(sport),maxHr=hrMaxFor(state)){
 const run=['run','trail','treadmill'].includes(sport);
 const effectiveSport=effectiveImportSport(sport,context);
 const a=applyActivityContext(original,{sport:effectiveSport,context,hrMax:maxHr,longMinutes:referenceLong(state,date)});
 return {...a,type:run?'run':'cross'};
}
function commitActivityCandidate(date,id,log,recovery,confirmedMax=null){
 const candidate={...state,checkins:recovery.checkins,logs:{...state.logs},extraLogs:{...state.extraLogs},
  profile:confirmedMax?{...state.profile,maxHr:confirmedMax}:state.profile};
 if(log.origin!=='strava'){
  if(recovery.recovery)log.recovery=recovery.recovery;
  else delete log.recovery;
 }
 const evaluation=evaluateActivity(candidate,{id,date,log});
 if(evaluation||log.evaluation)log.evaluation=evaluation;
 if(id===date)candidate.logs[date]=log;else candidate.extraLogs[id]=log;
 const issue=validateBackup(candidate);
 if(issue)return issue;
 Object.assign(state,{profile:candidate.profile,logs:candidate.logs,extraLogs:candidate.extraLogs,checkins:candidate.checkins});
 return null;
}
function importContext(fd,sport,original){
 const current=importSelection.context||contextFor(importSelection.sport||original.sport);
 const chosen=String(fd.get('activityContext')||contextFor(sport));
 return sport!==(importSelection.sport||original.sport)&&chosen===current?contextFor(sport):chosen;
}
function activityInsight(log,date,id='activity-preview',journalState=state){
 const plannedRuns=Array.from({length:TREND_RULES.trainingDays},(_,offset)=>addDays(date,-offset))
  .reduce((count,day)=>count+baseSessions(journalState,day).filter(session=>session.type==='run'&&!session.skipped).length,0);
 const entry={log,date,id,plannedRuns};
 return evaluationMarkup(log.evaluation??evaluateActivity(journalState,entry),activityTrends(journalState,entry));
}

function previewLog(activity,date,feedback,comparison,target,recovery){
 const number=value=>value==null||value===''?null:Number(value);
 return {date,type:activity.type,sport:activity.sport,activityContext:activity.activityContext,origin:'user_file',
  minutes:activity.movingMinutes??activity.timerMinutes??activity.elapsedMinutes,distance:activity.distanceKm,
  elapsedMinutes:activity.elapsedMinutes,elevationGain:activity.elevationGain,elevationLoss:activity.elevationLoss,
  rpe:number(feedback.rpe),pain:number(feedback.pain),actualRole:feedback.actualRole,comparison,recovery,
  workoutTarget:target?{session:target}:null,importedActivity:activity,
  session:{time:feedback.time||activity.startTime||state.profile.time}};
}
function showImportReview(){
 const originalActivity=pendingActivityImports[importSelection.index];if(!originalActivity)return showActivityImport();
 const date=importSelection.date||originalActivity.date||today,chosenSport=importSelection.sport||originalActivity.sport,
  a=importActivityForReview(originalActivity,date,chosenSport,importSelection.context||contextFor(chosenSport)),
  planned=baseSessions(state,date).filter(s=>s.type==='run'),suggested=planned.find(s=>!activitiesOn(state,date).some(x=>x.log.session?.sessionKey===s.sessionKey)),key=importSelection.key==='none'?'none':planned.some(s=>s.sessionKey===importSelection.key)?importSelection.key:suggested?.sessionKey||'none';importSelection={...importSelection,date,key,recordId:availableRecordId(date,'file',importSelection.recordId)};
 const target=key==='none'?null:sessionFor(state,date,{sessionId:key,today:date}),r=target?.type==='run'?runPrescription(state,target):null,comparison=compareActivity(a,r,target),duplicate=findActivityDuplicate(state,a),feedback=importSelection.feedback||{},
  recovery=mergeRecovery(state,date,feedback.recovery);
 const log=previewLog(a,date,feedback,comparison,target,recovery.recovery);
 const comparisonState=recovery.checkins?{...state,checkins:recovery.checkins}:state;
 openModal(html`${modalHeading('ACTIVITY FILE PREVIEW',a.name||translate('Imported activity'),`${a.source||translate('User-selected export')} · ${a.distanceKm==null?translate('Distance missing'):num(a.distanceKm)+' km'} · ${[a.movingMinutes!=null?num(a.movingMinutes)+' '+translate('moving min'):null,a.timerMinutes!=null?num(a.timerMinutes)+' '+translate('recorded min'):null,a.elapsedMinutes!=null?num(a.elapsedMinutes)+' '+translate('elapsed min'):null].filter(Boolean).join(' · ')||translate('Duration missing')}`,true)}${a.warnings?.length?html`<ul class="comparison-limits">${a.warnings.map(w=>html`<li>${esc(translate(w))}</li>`).join('')}</ul>`:''}${importSelectionForm()}${comparisonMarkup(comparison,{num,pace})}${trackAnalysisMarkup(a,{num,pace,hasMaxHr:!!hrMaxFor(state)})}${recoveryMarkup(recovery.recovery)}${activityInsight(log,date,'activity-preview',comparisonState)}${importActivityForm({a,planned,key,feedback,duplicate,defaultTime:state.profile.time,profileMaxHr:hrMaxFor(state),reading:recovery.checkins?.[date]||state.checkins[date],benchmark:benchmarkSuggestion(state,date,log,importSelection.recordId)})}<p class="prescription-note">Distance, elevation and effort profiles are included in journal backups and can hint at a route. Moving and elapsed time are shown separately.</p>`,true);
}
function showSavedActivity(date,recordId,updated=false){
 const entry=activityEntries(state).find(x=>x.id===recordId);if(!entry)return;
 const log=entry.log,completed=sessionFor(state,date,{recordId}),impact=activityImpact(state,entry),start=cycleStart(date),weekEntries=activityEntries(state).filter(x=>x.date>=start&&x.date<addDays(start,7)&&x.log.origin!=='strava'),weeklyMinutes=weekEntries.reduce((n,x)=>n+x.log.minutes,0),weeklyLoad=weekEntries.reduce((n,x)=>n+x.log.minutes*x.log.rpe,0);
 const upcoming=[];const first=today;
 for(let i=0;i<8&&upcoming.length<3;i++)for(const session of daySessions(state,addDays(first,i))){if(!session.done&&session.type!=='rest'&&!session.skipped&&(session.date!==date||session.time>log.session.time)&&upcoming.length<3)upcoming.push(session);}
 let model,modelFailed=false;try{model=trainResponseModel(state,today);}catch{model={activeTargets:[]};modelFailed=true;}const active=model.activeTargets?.length||0,forecast=forecastFor(state,today);
 openModal(html`${modalHeading('SAVED TO YOUR TRAINING HISTORY',updated?translate('Completed activity updated'):translate('Completed activity added'),`${log.session.title} · ${short(date)} · ${log.session.time}`)}<section class="activity-saved-receipt"><div class="success-panel">${icon('check')}This is an official completed activity in your calendar and training history.</div><div class="comparison-metrics"><div><small>Actual duration</small><strong>${num(log.minutes)} min</strong></div><div><small>Actual distance</small><strong>${log.distance!=null?num(log.distance)+' km':translate('Not recorded')}</strong></div><div><small>Actual effort / load</small><strong>RPE ${log.rpe}/10</strong><span>${num(log.minutes*log.rpe)} minute × RPE units</span></div></div><p>This week now includes <strong>${num(weeklyMinutes)} completed minutes</strong> across ${weekEntries.length} recorded activities, with ${num(weeklyLoad)} actual load units. The original plan is retained for comparison.</p><div class="modal-actions"><button class="btn coral" data-action="saved-calendar" data-date="${date}">View in calendar</button><button class="btn white" data-action="workout" data-date="${date}" data-record="${esc(recordId)}">Open completed activity</button><button class="btn white" data-action="saved-progress">View training history</button></div></section><section class="saved-assessment"><span class="eyebrow">HOW THIS ACTIVITY IS USED</span><h3>Actual training data, included</h3><p>${esc(impact.roleLabel?`Recorded as ${impact.roleLabel.toLowerCase()}. ${impact.reason}`:impact.reason||translate('Your actual duration and feedback are retained.'))}</p><p>${modelFailed?translate('The activity is saved. The personal model could not finish; open the adaptive coach to inspect its report.'):active?translate('Validated personal-model outputs are available; upcoming sessions are reassessed against actual training and recovery.'):translate('Your data is included in the learning history. Automatic model changes still require enough observations and successful prediction checks; adding one activity does not force an increase.')}${log.benchmark?translate(' This confirmed benchmark is also considered for race fitness and finish-time estimates.'):translate(' This ordinary workout does not automatically become an all-out race benchmark.')}</p>${forecast.timeMinutes?html`<p>Current ${esc(forecast.goal||'race')} equivalent: <strong>${formatDuration(forecast.timeMinutes)}</strong>${forecast.provisional?translate(' · provisional'):''}.</p>`:''}${upcoming.length?html`<h3>Next planned activities</h3><ul class="saved-upcoming">${upcoming.map(s=>html`<li><strong>${short(s.date)} · ${esc(sessionTitle(s))} · ${s.minutes} min</strong><p>${esc(s.activityReason||s.personal?.reason||s.reason||translate('The current plan is retained; no additional adjustment is required.'))}</p></li>`).join('')}</ul>`:html`<p>No upcoming activities are scheduled in the next week.</p>`}</section>${recoveryMarkup(log.recovery)}${activityInsight(log,date,recordId)}<details class="saved-activity-details"><summary>Workout comparison and full assessment</summary>${prescriptionMarkup(completed)}</details>`,true);
}

function paceReviewFor(a,s,r,comparable){
 if(!comparable||!s||r?.trail||!r?.paceRange||!['easy','long'].includes(s.runKind)||a.sport==='trail'||!a.distanceKm||!a.movingMinutes)return null;
 return {zone:s.runKind==='marathon'?'marathon':'easy',targetMin:r.paceRange.min,targetMax:r.paceRange.max,actualPace:a.movingMinutes/a.distanceKm,comparable:true};
}
function saveImportedActivity(fd,error,intent){
 const originalActivity=pendingActivityImports[importSelection.index],date=importSelection.date;
 if(!originalActivity||!date||date>today||keyDate(dateObj(date))!==date)return error('Choose a valid completed-activity date.');
 const chosenSport=String(fd.get('sport')||importSelection.sport||originalActivity.sport);
 if(!['run','trail','treadmill','walk','hike','ride','other'].includes(chosenSport))return error('Choose a valid activity sport.');
 const context=importContext(fd,chosenSport,originalActivity);
 if(!Object.hasOwn(ACTIVITY_CONTEXTS,context))return error('Choose a valid activity context.');
 const maxHr=hrMaxFor(state),peak=originalActivity.peakHr;
 const confirmedMax=intent==='save'&&fd.has('confirmMaxHr')&&maxHr&&peak>maxHr&&peak<=230?peak:null;
 const a=importActivityForReview(originalActivity,date,chosenSport,context,confirmedMax??maxHr);
 const key=String(fd.get('session')||'none');
 const plans=baseSessions(state,date),target=key==='none'?null:sessionFor(state,date,{sessionId:key,today:date});if(key!=='none'&&(!plans.some(s=>s.sessionKey===key)||target?.type!=='run'))return error('Choose a running workout on this date.');
 const readings=recoveryInput(fd),recovery=mergeRecovery(state,date,readings);
 if(recovery.issue)return error(recovery.issue);
 if(intent==='preview'){importSelection.key=key;importSelection.sport=chosenSport;importSelection.context=context;importSelection.feedback=Object.fromEntries(['time','rpe','pain','painArea','assessment','actualRole','note'].map(name=>[name,String(fd.get(name)||'')]));importSelection.feedback.recovery=readings;importSelection.feedback.benchmark=fd.has('benchmark');importSelection.feedback.confirmMaxHr=fd.has('confirmMaxHr');importSelection.feedback.comparablePace=fd.has('comparablePace');showImportReview();return;}
 if(intent!=='save')return error('Choose Add completed activity or Preview comparison only.');if(findActivityDuplicate(state,a))return error('This activity is already saved. Edit the existing record instead.');
 if(key!=='none'&&activitiesOn(state,date).some(x=>x.log.session?.sessionKey===key))return error('That workout already has a recorded activity. Choose additional activity or edit its existing record.');
 const numeric=n=>fd.get(n)==null||fd.get(n)===''?null:Number(fd.get(n)),minutes=a.movingMinutes??a.timerMinutes??a.elapsedMinutes,rpe=numeric('rpe'),pain=numeric('pain'),painArea=String(fd.get('painArea')||''),time=String(fd.get('time')||'');
 if(!Number.isFinite(minutes)||minutes<1||minutes>1440)return error('The file needs a valid duration from 1 to 1,440 minutes.');
 if(!Number.isFinite(rpe)||rpe<1||rpe>10||!Number.isFinite(pain)||pain<0||pain>10)return error('Add actual session RPE and pain. These are not inferred from GPS.');if(pain>0&&!painArea)return error('Choose the painful area.');if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return error('Choose a valid start time.');
 const benchmark=fd.has('benchmark');if(benchmark&&(a.type!=='run'||a.sport==='trail'||a.distanceKm==null||a.distanceKm<1.5||a.distanceKm>42.195||a.elapsedMinutes==null||a.elapsedMinutes<=2||a.elapsedMinutes>720||pain>0))return error('A road benchmark needs 1.5–42.195 km, elapsed time, comparable conditions and no pain.');
 const r=target?runPrescription(state,target):null,type=a.type==='run'?'run':'cross',assessment=String(fd.get('assessment')||'auto'),actualRole=String(fd.get('actualRole')||'auto');if(!Object.hasOwn(ASSESSMENTS,assessment)||!Object.hasOwn(ROLES,actualRole))return error('Choose valid feedback and activity role.');
 const recordId=availableRecordId(date,'file',importSelection.recordId),sessionKey=key==='none'?'extra-'+recordId:key;
 const snapshot=target?{title:target.title,type,minutes:target.minutes,time:target.time,runKind:target.runKind,plannedRunKind:target.plannedRunKind||target.runKind,strengthVariant:null,dose:target.dose,sessionKey,targetRpe:targetEffort(target)}:{title:String(a.name||'Imported activity').slice(0,100),type,minutes,time,runKind:type==='run'?suggestedRunKind(a.analysis)||'easy':null,sessionKey,targetRpe:type==='run'?3:4};
 const log={date,type,minutes,elapsedMinutes:a.elapsedMinutes??null,movingMinutes:a.movingMinutes??null,distance:a.distanceKm??null,rpe,pain,painArea,load:minutes*rpe,sport:a.sport,activityName:String(a.name||'Imported activity').slice(0,100),elevationGain:a.elevationGain??null,elevationLoss:a.elevationLoss??null,activityContext:a.type==='run'?context:null,averageHr:a.averageHr??null,actualRole,assessment,origin:'user_file',actualChange:!target||Math.abs(minutes-target.minutes)>5||a.sport==='trail',benchmark,paceReview:paceReviewFor(a,target,r,fd.has('comparablePace')),importFingerprint:a.fingerprint,importedActivity:{...a,laps:(a.laps||[]).slice(0,200)},workoutTarget:target?{session:JSON.parse(JSON.stringify(target,((k,v)=>k==='personal'?undefined:v))),prescription:r}:null,comparison:compareActivity(a,r,target),note:String(fd.get('note')||'').slice(0,500),session:{...snapshot,title:String(a.name||snapshot.title).slice(0,100),time},exercises:[],savedAt:new Date().toISOString()};
 const issue=commitActivityCandidate(date,recordId,log,recovery,confirmedMax);
 if(issue)return error(issue);
 if(state.restDays)delete state.restDays[date];applyPainHold(state,{pain,painArea});rebuildAnalyses(state);if(target&&state.timers)delete state.timers[timerKey(date,key)];save();selected=date;weekStart=cycleStart(date);month=date.slice(0,7)+'-01';view='plan';render();showSavedActivity(date,recordId);toast('Completed activity added to your calendar and training history.');
}
async function handleActivityFile(e){
 if(e.target.id!=='activity-file')return;const file=e.target.files?.[0];if(!file)return;
 try{if(file.size>IMPORT_LIMITS.bytes)throw Error(`File size ${file.size.toLocaleString('en-US')} bytes exceeds the 20 MB limit.`);pendingActivityImports=parseActivityFile(await file.text(),file.name,{hrMax:hrMaxFor(state),longMinutes:referenceLong(state,today),keepTrack:true});if(!pendingActivityImports.length)throw Error('No valid activities found in this file.');const a=pendingActivityImports[0];importSelection={index:0,date:a.date&&a.date<=today?a.date:today,key:null};showImportReview();}catch(err){const el=document.querySelector('#activity-import-error');if(el)el.textContent=translate(err.message);else toast(err.message||'Could not read this activity file.');}
}

render();

if(globalThis.location?.search?.includes('strava=')){view='profile';refreshStravaStatus(true);}

if('serviceWorker' in navigator&&!window.StrideNativeStorage)navigator.serviceWorker.register('./sw.js').catch(()=>{});

function forecastPanel(){
 const forecast=forecastFor(state,today);
 if(isTrailGoal(forecast.goal))return html`<section class="card fitness-card"><h2>Trail training targets</h2>
   <p>${esc(translate(forecast.reason))}</p><p>Trail targets use time, ascent and effort.</p></section>`;
 const targets=trainingPaces(state,today),bands=[['Easy / long','easy'],['Marathon','marathon'],['Threshold','threshold'],['Interval','interval'],['Repetition','repetition']];
 return html`<section class="card fitness-card"><div class="section-title"><h2>Current fitness</h2>
  <button class="text-btn" data-action="fitness-details">Pace and forecast details</button></div>
  ${forecast.timeMinutes?html`<p class="forecast-range"><strong>${formatDuration(forecast.timeMinutes)}</strong> · ${esc(translate(forecast.provisional?'Provisional estimate':'Current fitness equivalent'))}${forecast.goal?' · '+esc(forecast.goal):''}
   ${forecast.rangeMinutes?html`<span>Estimated range: ${formatDuration(forecast.rangeMinutes[0])}–${formatDuration(forecast.rangeMinutes[1])}</span>`:''}</p>`:''}
  <div class="pace-bands">${bands.filter(([,key])=>targets[key]).map(([label,key])=>html`<div><small>${esc(translate(label))}</small>
   <strong>${pace(targets[key].min)}–${pace(targets[key].max)}</strong><span>min/km</span></div>`).join('')}</div></section>`;
}

function raceHistoryMarkup(forecast){
 if(!state.onboarded||!forecast.timeMinutes)return '';
 const saved=raceForecastHistory(state,today).slice(-10).reverse();
 return html`<section class="race-history"><h3>Track a race forecast</h3><p>Save an estimate before race day. Then log the elapsed result as a confirmed benchmark on the race date. Forecasts saved 1–14 days before a race can help personalize future estimates. Each confirmed result makes a small adjustment to the baseline.</p><form data-form="race-forecast"><div class="race-forecast-fields">${field('Race date','raceDate',addDays(today,7),`type="date" min="${addDays(today,1)}" required`)}<button class="btn coral" type="submit">Save forecast</button></div><p class="form-error" id="form-error" role="alert"></p></form>${saved.map(row=>html`<div class="race-history-row"><strong>${esc(row.raceDate)} · ${esc(row.goal.toUpperCase())}</strong><span>${row.horizon} days before race · ${formatDuration(row.timeMinutes)} forecast · ${row.actualMinutes==null?translate('Result pending'):formatDuration(row.actualMinutes)+' actual, '+num(Math.abs(row.timeMinutes-row.actualMinutes))+' min error · '+formatDuration(row.baselineMinutes)+' baseline'}</span></div>`).join('')}</section>`;
}
function showFitnessDetails(){const f=fitnessFor(state,today),p=trainingPaces(state,today),forecast=forecastFor(state,today);openModal(html`${modalHeading('TRANSPARENT PREDICTIONS','From performance to a pace you can trace',f.reason)}<p>Race VDOT = oxygen cost at race speed ÷ sustainable fraction for race duration. The inverse estimates an equivalent finish time at another distance. Training zones solve the same oxygen-cost equation at published intensity ranges; these are an app approximation, not licensed V.O2 tables.</p><p>Only confirmed road race/time-trial results update race fitness. Comparable steady runs and RPE can mildly adjust their own training zone after enough past observations. Normal training never becomes an all-out benchmark automatically.</p><p>Easy-pace-only estimates are provisional. The app does not invent future fitness gains.</p>${raceHistoryMarkup(forecast)} ${forecast.empirical?.used&&forecast.empirical.test?html`<p><strong>${forecast.empirical.method==='constant'?translate('Population fallback'):translate('Race + volume model')}</strong> · Held-out runner average error: ${num(forecast.empirical.test.improved.mae)} min; VDOT ${num(forecast.empirical.test.vdot.mae)} min. ${esc(forecast.rangeLabel)}.</p>`:''}<details><summary>Evidence and calibration report</summary><pre class="fitness-report">${esc(JSON.stringify({fitness:f,adjustment:p.adjustment,forecast},null,2))}</pre></details><p><a href="https://vdoto2.com/calculator" target="_blank" rel="noopener noreferrer">Official V.O2 calculator</a> · <a href="https://support.vdoto2.com/2022/06/getting-to-know-your-pacing-needs/" target="_blank" rel="noopener noreferrer">Training intensities</a></p>`,true);}
