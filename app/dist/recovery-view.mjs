import {esc,field,select} from './form-fields.mjs?v=0.10.2';
import {RECOVERY_RULES} from './recovery-context.mjs?v=0.10.2';

export function recoveryFields(reading={}) {
  return `<fieldset class="benchmark-fields"><legend>Night before · optional</legend>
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
  if(!snapshot)return '<p class="prescription-note">No morning-of-activity resting HR or HRV was recorded.</p>';
  const target=RECOVERY_RULES.baselineDays, {rhr,hrv,rhrDelta,hrvRatio,baselineCounts}=snapshot;
  const count=kind=>`${esc(baselineCounts?.[kind]??0)}/${target} days`;
  const rhrText=rhr==null?'Resting HR missing.':`Resting HR ${esc(rhr)} bpm · ${count('rhr')} · ${rhrDelta==null?'baseline unavailable':`${rhrDelta>=0?'+':''}${esc(rhrDelta)} bpm vs baseline`}.`;
  const hrvText=hrv==null?'HRV missing.':`HRV ${esc(hrv)} ms · ${count('hrv')} · ${hrvRatio==null?'matching baseline unavailable':`${Math.round(hrvRatio*100)}% of baseline`}.`;
  return `<section class="comparison-card"><h3>Morning-of-activity reading</h3><p>${rhrText}</p><p>${hrvText}</p></section>`;
}
