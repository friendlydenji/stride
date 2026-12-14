import {html,t as translate} from './i18n.mjs?v=0.12.0';
import {esc,field,select} from './form-fields.mjs?v=0.12.0';
import {RECOVERY_RULES} from './recovery-context.mjs?v=0.12.0';

export function recoveryFields(reading={}) {
  return html`<fieldset class="benchmark-fields"><legend>Night before · optional</legend>
  <p class="prescription-note">Use the morning-of-activity reading. Values are shared with the check-in for this date.</p>
  <div class="form-grid">
  ${field('Resting heart rate (bpm)','rhr',reading.rhr??'','type="number" min="25" max="220" step="any"')}
  ${field('Resting HR measurement source','rhrSource',reading.rhrSource??'','maxlength="80"')}
  ${field('HRV (ms)','hrv',reading.hrv??'','type="number" min="0" max="500" step="any"')}
  ${select('HRV metric','metric',[['','Choose metric'],['RMSSD','RMSSD'],['SDNN','SDNN']],reading.metric??'')}
  ${field('HRV device / measurement source','device',reading.device??'','maxlength="80"')}
  </div></fieldset>`;
}

export function recoveryMarkup(snapshot) {
  if(!snapshot)return html`<p class="prescription-note">No morning-of-activity resting HR or HRV was recorded.</p>`;
  const target=RECOVERY_RULES.baselineDays, {rhr,hrv,rhrDelta,hrvRatio,baselineCounts}=snapshot;
  const count=kind=>translate(`${baselineCounts?.[kind]??0}/${target} days`);
  const rhrText=rhr==null?'Resting HR missing.':`Resting HR ${rhr} bpm · ${count('rhr')} · ${rhrDelta==null?translate('baseline unavailable'):translate(`${rhrDelta>=0?'+':''}${rhrDelta} bpm vs baseline`)}.`;
  const hrvText=hrv==null?'HRV missing.':`HRV ${hrv} ms · ${count('hrv')} · ${hrvRatio==null?translate('matching baseline unavailable'):translate(`${Math.round(hrvRatio*100)}% of baseline`)}.`;
  return html`<section class="comparison-card"><h3>Morning-of-activity reading</h3><p>${esc(translate(rhrText))}</p><p>${esc(translate(hrvText))}</p></section>`;
}
