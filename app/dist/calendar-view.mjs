import {html,locale,t as translate} from './i18n.mjs?v=0.12.0';
import {addDays, daysBetween, daySessions, monday, shiftMonth, runPrescription} from './engine.mjs?v=0.12.0';
import {WEEKDAYS} from './calendar-plan.mjs?v=0.12.0';

export function sessionStatus(session) {
  if (session.done) return 'Completed';
  if (session.skipped) return 'Skipped';
  if (session.pendingRecovery || session.pendingFoundation || session.heldRun) return 'On hold';
  return session.dayEdited || session.reduced || session.activityAdjusted ? 'Adjusted' : 'Planned';
}

const titleFor=session=>session.log?.activityName||session.log?.importedActivity?.name||session.dayEdited?
  session.title:translate(session.title);
const dayLabel=(day,index)=>locale()==='vi'?new Intl.DateTimeFormat(locale(),{weekday:'short',timeZone:'UTC'})
  .format(Date.UTC(2026,10,30+index)):day;

function summary(state, session) {
  const minutes = session.done ? session.log.minutes : session.minutes;
  const prescription = session.type === 'run' && !session.done ? runPrescription(state, session) : null;
  return [minutes ? translate(minutes + ' min') : '', translate(prescription?.paceText), translate(sessionStatus(session))].filter(Boolean).join(' · ');
}

export function weekCalendar(state, start, selected, today, {fmt, esc}) {
  const rows = Array.from({length: 7}, (_, index) => {
    const date = addDays(start, index);
    const sessions = daySessions(state, date).filter(session => session.type !== 'rest');
    const items = sessions.length ? sessions.map(session =>
      html`<span class="calendar-session"><strong>${esc(titleFor(session))}</strong><small>${esc(summary(state, session))}</small></span>`
    ).join('') : html`<span class="calendar-session"><strong>Rest / no session</strong></span>`;
    return html`<button class="week-row ${date === selected ? 'selected' : ''}" data-action="select-day" data-date="${date}" aria-pressed="${date === selected}" ${date === today ? 'aria-current="date"' : ''}><span class="week-row-date"><strong>${fmt(date,{weekday:'short',day:'numeric'})}</strong>${date === today ? html`<small>Today</small>` : ''}</span><span class="calendar-sessions">${items}</span></button>`;
  });
  return html`<div class="week-list">${rows.join('')}</div>`;
}

export function monthCalendar(state, month, selected, today, {fmt, esc}) {
  const start = monday(month);
  const last = addDays(shiftMonth(month, 1), -1);
  const count = Math.ceil((daysBetween(start,last) + 1) / 7) * 7;
  const cells = Array.from({length: count}, (_, index) => {
    const date = addDays(start, index);
    const sessions = daySessions(state,date).filter(session => session.type !== 'rest');
    const label = sessions.map(session => titleFor(session) + ', ' + translate(sessionStatus(session))).join('; ') || translate('Rest / no session');
    const symbols = [...new Set(sessions.map(session => session.type === 'run' ? 'Run' : session.type === 'strength' ? 'Str' : 'Other'))];
    return html`<button aria-label="${fmt(date)} · ${esc(label)}" aria-pressed="${date === selected}" ${date === today ? 'aria-current="date"' : ''} class="month-day ${date.slice(0,7) !== month.slice(0,7) ? 'outside' : ''} ${date === today ? 'is-today' : ''} ${date === selected ? 'selected' : ''}" data-action="month-day" data-date="${date}"><span class="month-date">${+date.slice(-2)}</span><span class="month-symbols" aria-hidden="true">${symbols.map(symbol => html`<small>${symbol}</small>`).join('')}</span></button>`;
  });
  return html`<div class="month-grid"><div class="month-weekdays">${WEEKDAYS.map((day,index) => html`<span>${dayLabel(day,index)}</span>`).join('')}</div><div class="month-cells">${cells.join('')}</div></div>`;
}

export function selectedDay(state, date, today, {fmt, esc}) {
  const sessions = daySessions(state,date).filter(session => session.type !== 'rest');
  return html`<section class="card selected-day"><div class="section-title"><h2>${fmt(date,{weekday:'long',month:'long',day:'numeric'})}</h2></div>${sessions.length ? sessions.map(session => html`<button class="selected-session" data-action="workout" data-date="${date}" data-session="${esc(session.sessionKey || 'main')}" ${session.recordId ? `data-record="${esc(session.recordId)}"` : ''}><strong>${esc(titleFor(session))}</strong><span>${esc(summary(state,session))}</span></button>`).join('') : html`<p>Rest / no session planned</p>`}<div class="day-detail-actions"><button class="btn white" data-action="edit-day" data-date="${date}">Edit day</button>${date <= today ? html`<button class="btn white" data-action="add-activity" data-date="${date}">Add activity</button>` : ''}</div></section>`;
}
