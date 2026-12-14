import {esc} from './form-fields.mjs?v=0.11.0';

const label={execution:'Execution vs plan',intensity:'Intensity distribution',pacing:'Pacing',
  cardio:'Cardio',recovery:'Recovery context',terrain:'Terrain','terrain-detail':'Detailed terrain'};

export function evaluationMarkup(evaluation,progression=[]) {
  if(!evaluation&&!progression.length)return '';
  const sections=(evaluation?.sections||[]).map(section=>`<section><h4>${esc(label[section.id]||section.id)}</h4><ul class="comparison-limits">${section.statements.map(s=>`<li>${esc(s.text)}</li>`).join('')}</ul></section>`).join('');
  const missing=evaluation?.notAssessed||[];
  return `${evaluation?`<section class="comparison-card"><h3>Activity evaluation</h3>${sections}${missing.length?`<details><summary>Not assessed</summary><ul class="comparison-limits">${missing.map(item=>`<li>${esc(label[item.id]||item.id)} · ${esc(item.reason)}</li>`).join('')}</ul></details>`:''}</section>`:''}${
    progression.length?`<section class="comparison-card"><h3>Training progression</h3><ul class="comparison-limits">${progression.map(item=>`<li>${esc(item.text)}</li>`).join('')}</ul></section>`:''}`;
}

export function benchmarkMarkup(suggestion) {
  if(!suggestion)return '';
  const score=value=>Number.isFinite(value)?value.toFixed(1):'No confirmed result';
  return `<section class="comparison-card"><h3>Possible race / time-trial effort</h3>
  <p>Current VDOT: ${score(suggestion.current)}. If confirmed: ${score(suggestion.confirmed)}.</p>
  <p class="prescription-note">Confirm only if this was a hard race or time trial in comparable conditions.</p></section>`;
}
