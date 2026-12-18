import {html,t as translate} from './i18n.mjs?v=0.12.0';
import {esc} from './form-fields.mjs?v=0.12.0';

function translateEvaluation(message){
 const translated=translate(message);
 if(translated===message)return message;
 const fragments=['outside the usual spread','within normal variation','negative split','fade','even','Duration','Distance',
  'Flat-equivalent efficiency (experimental)','Efficiency factor','Cardiac drift','Running index','· drifted above easy',
  '· elevated','· below the recovery band','activities','activity'];
 const localized=fragments.reduce((text,part)=>text.replaceAll(part,translate(part)),translated);
 return localized;
}

const label={execution:'Execution vs plan',intensity:'Intensity distribution',pacing:'Pacing',
  cardio:'Cardio',threshold:'Thresholds (AeT / AnT)',ads:'Aerobic deficiency check (ADS)',recovery:'Recovery context',terrain:'Terrain','terrain-detail':'Detailed terrain'};

export function evaluationMarkup(evaluation,progression=[]) {
  if(!evaluation&&!progression.length)return '';
  const sections=(evaluation?.sections||[]).map(section=>html`<section><h4>${esc(translate(label[section.id]||section.id))}</h4><ul class="comparison-limits">${section.statements.map(s=>html`<li>${esc(translateEvaluation(s.text))}</li>`).join('')}</ul></section>`).join('');
  const missing=evaluation?.notAssessed||[];
  return `${evaluation?html`<section class="comparison-card"><h3>Activity evaluation</h3>${sections}${missing.length?html`<details><summary>Not assessed</summary><ul class="comparison-limits">${missing.map(item=>html`<li>${esc(translate(label[item.id]||item.id))} · ${esc(translate(item.reason))}</li>`).join('')}</ul></details>`:''}</section>`:''}${
    progression.length?html`<section class="comparison-card"><h3>Training progression</h3><ul class="comparison-limits">${progression.map(item=>html`<li>${esc(translateEvaluation(item.text))}</li>`).join('')}</ul></section>`:''}`;
}

export function benchmarkMarkup(suggestion) {
  if(!suggestion)return '';
  const score=value=>Number.isFinite(value)?value.toFixed(1):translate('No confirmed result');
  return html`<section class="comparison-card"><h3>Possible race / time-trial effort</h3>
  <p>Current VDOT: ${score(suggestion.current)}. If confirmed: ${score(suggestion.confirmed)}.</p>
  <p class="prescription-note">Confirm only if this was a hard race or time trial in comparable conditions.</p></section>`;
}
