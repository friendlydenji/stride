import {html,t as translate} from './i18n.mjs?v=0.12.0';
import {recoveryFields} from './recovery-view.mjs?v=0.12.0';
import {exercisesFor, RUN_TYPES} from './engine.mjs?v=0.12.0';
import {SPORTS, ROLES} from './activity-role.mjs?v=0.12.0';
import {ASSESSMENTS} from './review-model.mjs?v=0.12.0';
import {LADDERS, progressionFor} from './progression.mjs?v=0.12.0';
import {esc, field, select} from './form-fields.mjs?v=0.12.0';

export function completionForm(state,{d,key,recordId,newId,add,s,fallback,old,actualType,actualSport}) {
 return html`<form data-form="complete" data-date="${d}" data-session="${esc(key||fallback.sessionKey||'main')}" data-record="${esc(recordId||(!add&&s?.recordId)||'')}" data-new-id="${esc(newId||'')}" data-add="${add?'true':'false'}"><div class="form-grid">
 ${select('Actual activity type','actualType',[['strength','Calisthenics / isometric'],['run','Running'],['cross','Cycling / hiking / supporting activity'],['recovery','Recovery activity']],actualType)}
 ${select('Sport / activity','sport',Object.entries(SPORTS),actualSport)}
 ${field('Activity name · optional','activityName',old?.activityName||'','type="text" maxlength="100" placeholder="For example: Sunday trail run"')}
 ${field('Start time','actualTime',old?.session.time||fallback.time,'type="time" required')}
 ${field('Actual minutes *','minutes',old?.minutes||fallback.minutes||30,'type="number" min="1" max="1440" required')}
 ${select('Actual whole-session effort *','rpe',[['','Choose actual RPE'],...Array.from({length:10},(_,i)=>[i+1,`${i+1}/10`])],old?.rpe??'')}
 ${select('Joint / tendon pain after training *','pain',[['','Choose pain level'],...Array.from({length:11},(_,i)=>[i,`${i}/10`])],old?.pain??'')}
 ${select('Pain area, if any','painArea',[['','Choose location'],['knee','Knee'],['ankle','Ankle / Achilles'],['hip','Hip / leg'],['back','Back'],['shoulder','Shoulder'],['wrist','Wrist / elbow'],['other','Other / uncertain']],old?.painArea||'')}
 ${select('Your assessment','assessment',Object.entries(ASSESSMENTS),old?.assessment||'auto')}
 ${field('Actual distance (km)','distance',old?.distance??'',`type="number" min="0" max="${old?.origin==='user_file'?1000:100}" step="any"`)}
 ${select('For running: actual session type','actualRunKind',Object.entries(RUN_TYPES).map(([id,r])=>[id,r.name]),old?.session.runKind||fallback.runKind||'easy')}
 ${select('Role in the plan','actualRole',Object.entries(ROLES),old?.actualRole||'auto')}
 ${field('Elevation gain (m) · optional','elevationGain',old?.elevationGain??'','type="number" min="0" max="15000" step="any"')}
 ${field('Elevation loss (m) · optional','elevationLoss',old?.elevationLoss??'','type="number" min="0" max="15000" step="any"')}
 ${field('Average heart rate · optional','averageHr',old?.averageHr??'','type="number" min="30" max="240"')}</div>
${recoveryFields(state.checkins[d])}
<p class="prescription-note">For trail runs, enter measured gain and loss. Detailed terrain and splits require a recording.</p>
<label class="checkbox-row"><input type="checkbox" name="actualChange" ${old?.actualChange||add?'checked':''}><span>The actual session differed from the plan: changed exercises, extra sets, trail or an unexpected activity.</span></label>
<div data-benchmark-preview></div><label class="checkbox-row"><input type="checkbox" name="benchmark" ${old?.benchmark?'checked':''}><span>This was a hard-effort road race / time trial in comparable conditions. Use elapsed time for VDOT.</span></label>
 ${field('Benchmark elapsed time (minutes) · if confirmed','benchmarkElapsed',old?.elapsedMinutes??old?.minutes??'','type="number" min="2.01" max="720" step="any"')}<label class="checkbox-row"><input type="checkbox" name="comparablePace" ${old?.paceReview?.comparable?'checked':''}><span>Comparable steady road run: no substantial hills or stops. Use pace and RPE feedback for this zone.</span></label><details class="set-log-section" ${actualType==='strength'?'open':''}><summary>Log each exercise for progression</summary><p class="prescription-note">Enter only completed sets, for example 12,12,10. For unilateral exercises, record the lower-performing side. Leave skipped exercises blank.</p>${exerciseLogForm(state,fallback,old)}</details>
<label class="field"><span>Notes</span><textarea name="note" maxlength="500" placeholder="How it felt, terrain, unplanned changes…">${esc(old?.note||'')}</textarea></label><p class="form-error" role="alert"></p><button class="btn coral full" type="submit">${old?translate('Update completed activity'):translate('Add completed activity')}</button><p class="prescription-note">Trail is not automatically considered hard: the app considers duration, RPE and reported terrain. You can confirm or edit its role. Strava API data does not enter this model.</p></form>`;
}

function exerciseLogForm(state,s,old){
 const mock={...s,type:'strength',strengthVariant:s.strengthVariant||'A',date:s.date};
 const planned=exercisesFor(state,mock),ids=planned.map(e=>e.id),tracks=progressionFor(state,s.date);
 const row=id=>{const l=LADDERS[id],e=planned.find(e=>e.id===id),saved=old?.exercises?.find(e=>e.id===id);return html`<fieldset class="exercise-log"><legend>${esc(e?.name||l.levels[tracks[id].level].name)}</legend>${e?.reason?html`<p class="prescription-note">${esc(e.reason)} Log only what you actually completed.</p>`:''}<div class="form-grid">${select('Actual variation','level-'+id,l.levels.map((v,i)=>[i,v.name]),saved?.level??e?.level??tracks[id].level)}${field(l.iso?translate('Seconds for each set'):translate('Reps for each set'),'sets-'+id,saved?.sets.join(',')||'','type="text" inputmode="decimal" maxlength="80" placeholder="For example: 12,12,12"')}${field('Exercise RPE (1–10)','erpe-'+id,saved?.rpe??'','type="number" min="1" max="10"')}${field('Exercise pain (0–10)','epain-'+id,saved?.pain??'','type="number" min="0" max="10"')}</div><label class="checkbox-row"><input type="checkbox" name="form-${id}" ${saved?.goodForm?'checked':''}><span>All logged reps/seconds used good form and an appropriate range of motion.</span></label></fieldset>`;};
 return html`${ids.map(row).join('')}<details><summary>Additional exercises outside the plan</summary>${Object.keys(LADDERS).filter(id=>!ids.includes(id)).map(row).join('')}</details>`;
}
