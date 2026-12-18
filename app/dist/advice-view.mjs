import {html,t as translate} from './i18n.mjs?v=0.12.0';
import {esc} from './form-fields.mjs?v=0.12.0';

const CONFIDENCE={high:'Confidence: high',medium:'Confidence: medium',low:'Confidence: low'};
const KIND_WITH_ACTION=['aet-test','ant-test','easy-cap'];
const SAFETY=['pain','setup'];
const FOLLOW_TITLE={'aet-test':'AeT run','ant-test':'AnT test','easy-cap':'Easy-run heart-rate limit'};
const FOLLOW_STATUS={pending:'Waiting',done:'Result',missed:'Not done'};
const kindId=value=>/^[\w-]{1,40}$/.test(value)?value:'';

// `advice` comes from buildAdvice(). Everything printed is escaped and translated.
export function adviceMarkup(advice,{short}) {
  if(!advice||!advice.items.length&&!advice.followUps.length)return '';
  const [top,...rest]=advice.items;
  const list=rows=>rows.map(row=>html`<li>${esc(translate(String(row)))}</li>`).join('');
  const follow=advice.followUps.map(f=>html`<div class="activity-impact"><span class="eyebrow">${esc(translate(FOLLOW_TITLE[f.kind]||'Advice'))} · ${esc(translate(FOLLOW_STATUS[f.status]||'Result'))}</span><p>${esc(translate(String(f.text)))}</p></div>`).join('');
  let main='';
  if(top){
    const id=kindId(top.kind),a=top.action;
    const accept=a?html`<button class="btn" data-action="advice-accept" data-kind="${id}">${esc(translate(a.type==='note'?`Add a note to the easy run on ${short(a.date)}`:`Add to my calendar · ${short(a.date)}`))}</button>`:'';
    const dismiss=SAFETY.includes(top.kind)?'':html`<button class="text-btn" data-action="advice-dismiss" data-kind="${id}">${esc(translate(a||KIND_WITH_ACTION.includes(top.kind)?'Not now':'Got it'))}</button>`;
    const note=a?.replaces?html`<small class="muted">${esc(translate('This replaces your planned easy run.'))}</small>`:
      KIND_WITH_ACTION.includes(top.kind)&&!a?html`<small class="muted">${esc(translate('No free day in the next 7 days: make room, or place it yourself in the day editor.'))}</small>`:'';
    main=html`<h3>${esc(translate(top.title))}</h3><p>${esc(translate(top.body))}</p>${top.evidence.length?html`<ul class="comparison-limits">${list(top.evidence)}</ul>`:''}${top.steps.length?html`<details><summary>How to do it</summary><ol>${list(top.steps)}</ol></details>`:''}<div class="advice-actions">${accept}${dismiss}</div>${note}<small class="muted">${esc(translate(CONFIDENCE[top.confidence]||CONFIDENCE.medium))}</small>`;
  }
  const more=rest.length?html`<details><summary>Also worth knowing</summary><ul class="comparison-limits">${rest.map(item=>html`<li><strong>${esc(translate(item.title))}</strong>. ${esc(translate(item.body))}</li>`).join('')}</ul></details>`:'';
  return html`<section class="card advice-card"><div class="section-title"><h2>Coach advice</h2><span class="muted">Proposes, you decide</span></div>${main}${follow}${more}</section>`;
}
