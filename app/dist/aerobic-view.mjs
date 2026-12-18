import {html,t as translate} from './i18n.mjs?v=0.12.0';
import {esc} from './form-fields.mjs?v=0.12.0';
import {AET_RULES,ADS_RULES,ANT_WINDOW_DAYS} from './aerobic-profile.mjs?v=0.12.0';

const N=value=>Number.isFinite(value)?value:null;
const clock=sec=>N(sec)==null?'—':`${Math.floor(sec/60)}:${String(Math.round(sec%60)).padStart(2,'0')}/km`;
const bpm=value=>N(value)==null?'—':`${Math.round(value)} bpm`;

const AET_QUALIFIER={atLeast:'At least this heart rate',exact:'About this heart rate',below:'Below this heart rate'};
const VERDICT={
  within:`The gap is within ${ADS_RULES.gapPct}% of AnT heart rate: your aerobic base is developed enough to add high-intensity work.`,
  deficient:`The gap is above ${ADS_RULES.gapPct}% of AnT heart rate: this points to aerobic deficiency (ADS). Build easy volume below AeT before adding intensity.`,
  unclear:'AeT is not pinned down yet, so aerobic deficiency cannot be confirmed. A steady run about 5 bpm above the AeT shown would narrow it.',
  check:'AeT is not below AnT, so one reading is off. Repeat the AnT test with a steady hard effort and check your max heart rate.'
};

function readingRow(r,short) {
  const kind=r.kind==='above'?'above AeT':r.kind==='exact'?'at AeT':'below AeT';
  return html`<li>${esc(short(r.date))} · ${esc(N(r.startHr)??'—')} bpm start · drift ${esc(N(r.driftPct)??'—')}% · ${esc(N(r.minutes)??'—')} min · ${esc(translate(kind))}</li>`;
}

// `profile` comes from aerobicProfile(); every number is coerced because activities may come from a restored backup.
export function aerobicProfileMarkup(profile,{num,short}) {
  if(!profile)return '';
  const {aet,ant,ads}=profile;
  const head=html`<div class="section-title"><h2>Aerobic thresholds</h2><span class="muted">AeT · AnT · 10% rule</span></div>`;
  const note=html`<p class="prescription-note">AeT comes from the heart-rate drift of a steady run of ${AET_RULES.minMinutes}–${AET_RULES.maxMinutes} min with no walking breaks; AnT comes from a 30-minute flat test at your hardest sustainable effort. Heat, hydration and sensor quality are not measured. Informational only: it does not change your paces, forecasts or plan.</p>`;
  if(!aet&&!ant) {
    return html`<section class="card history-card aerobic-card">${head}<p class="muted">No AeT or AnT reading yet. For AeT, import a steady easy run of about 50 minutes with no walking breaks. For AnT, import a 30-minute flat test run as hard as you can hold, with no walking breaks.</p>${note}</section>`;
  }
  const aetValue=aet?(aet.kind==='below'?`< ${bpm(aet.ceilingHr)}`:bpm(aet.hr)):'—';
  const aetDetail=aet?html`<span>${esc(translate(AET_QUALIFIER[aet.kind]||''))}${aet.kind!=='below'&&N(aet.ceilingHr)!=null?html` · below ${esc(bpm(aet.ceilingHr))}`:''}</span>`:html`<span>${esc(translate(`No AeT reading in the last ${AET_RULES.windowDays} days`))}</span>`;
  const antDetail=ant?html`<span>${esc(clock(ant.paceSecPerKm))} · ${esc(short(ant.date))}</span>`:html`<span>${esc(translate(`No AnT test in the last ${ANT_WINDOW_DAYS} days`))}</span>`;
  const gapValue=ads&&N(ads.gapPct)!=null?`${num(ads.gapPct)}%`:'—';
  const gapDetail=ads?html`<span>${esc(translate(`of AnT heart rate · limit ${ADS_RULES.gapPct}%`))}</span>`:html`<span>${esc(translate('needs both readings'))}</span>`;
  const readings=(profile.aetReadings||[]).map(r=>readingRow(r,short)).join('');
  return html`<section class="card history-card aerobic-card">${head}<div class="comparison-metrics"><div><small>AeT heart rate</small><strong>${esc(aetValue)}</strong>${aetDetail}</div><div><small>AnT heart rate</small><strong>${esc(ant?bpm(ant.hr):'—')}</strong>${antDetail}</div><div><small>Gap</small><strong>${esc(gapValue)}</strong>${gapDetail}</div></div>${ads&&VERDICT[ads.state]?html`<p class="prescription-note">${esc(translate(VERDICT[ads.state]))}</p>`:''}${N(aet?.paceSecPerKm)!=null?html`<p class="muted">${esc(translate('Pace at the AeT reading'))}: ${esc(clock(aet.paceSecPerKm))}</p>`:''}${readings?html`<details><summary>Recent steady-run readings</summary><ul class="comparison-limits">${readings}</ul></details>`:''}${note}</section>`;
}
