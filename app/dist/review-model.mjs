import {LADDERS,progressionFor,validExerciseLog} from './progression.mjs?v=0.10.2';
import {activityEntries} from './records.mjs?v=0.10.2';
export const LOCAL_MODEL_VERSION='local-nb-1';
export const ASSESSMENTS={auto:'Let the analyzer read the note',easy:'Too easy',target:'On target',hard:'Too hard',pain:'Pain reported',schedule:'Changed for scheduling',changed:'Different from plan'};
const labels=Object.keys(ASSESSMENTS).filter(x=>x!=='auto');
const normalize=t=>String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
const tokens=t=>normalize(t).match(/[a-z0-9]+/g)?.slice(0,200)||[];
function directLabel(note){const s=normalize(note);if(/qua nhe|rat nhe|de qua|too easy|much too light|not challenging/.test(s))return 'easy';if(/qua nang|khong hoan thanh|too hard|kiet suc|could not finish|couldn't finish|exhausted|too heavy/.test(s))return 'hard';if(/khong co dau|khong dau|het dau|no pain|pain[ -]free|without pain|on target|right difficulty/.test(s))return 'target';if(/\bdau\b|\bpain\b|\bsung\b|swelling|joint hurts/.test(s))return 'pain';if(/\bban\b|doi lich|thieu thoi gian|\bbusy\b|schedule|rescheduled|no time/.test(s))return 'schedule';return 'changed';}
// Small supervised text classifier, rebuilt from explicitly labelled MANUAL reviews.
// API data from Strava is excluded from training AND inference.
export function trainLocalModel(state,before='9999-12-31'){
 const counts=Object.fromEntries(labels.map(l=>[l,{docs:0,total:0,words:{}}])),vocab=new Set();let samples=0;
 for(const {date:d,log:l} of activityEntries(state))if(d<before&&l.origin!=='strava'&&l.note?.trim()&&labels.includes(l.assessment)){
  const c=counts[l.assessment];c.docs++;samples++;for(const word of tokens(l.note)){vocab.add(word);c.words[word]=(c.words[word]||0)+1;c.total++;}
 }
 return {counts,vocab,samples,active:samples>=6&&labels.filter(l=>counts[l].docs>0).length>=2};
}
export function classifyReview(state,log,before){
 if(log.origin==='strava')return {label:null,method:'excluded',samples:0};
 const model=trainLocalModel(state,before);
 if(labels.includes(log.assessment))return {label:log.assessment,method:'User assessment',samples:model.samples};
 if(log.pain>0)return {label:'pain',method:'Reported pain',samples:model.samples};
 if(!model.active||!log.note?.trim())return {label:log.rpe>=9?'hard':directLabel(log.note),method:'Initial rules · insufficient learning samples',samples:model.samples};
 let best=null,score=-Infinity;
 for(const label of labels){const c=model.counts[label];let s=Math.log((c.docs+1)/(model.samples+labels.length));for(const word of tokens(log.note))s+=Math.log(((c.words[word]||0)+1)/(c.total+Math.max(1,model.vocab.size)));if(s>score){best=label;score=s;}}
 return {label:best,method:'Local Naive Bayes · learned from your assessments',samples:model.samples};
}
export function analyzeWorkout(state,date,recordId){
 const log=recordId?activityEntries(state).find(x=>x.id===recordId)?.log:state.logs[date];if(!log)return null;
 const result=classifyReview(state,log,date),actions=[];
 if(result.method==='excluded')return {...result,version:LOCAL_MODEL_VERSION,actions:['Strava API data is excluded from the AI analyzer.'],changes:[]};
 const before=progressionFor(state,date),after=progressionFor(state,date+'z'),changes=[];
 for(const e of log.exercises||[])if(validExerciseLog(e)){
  const a=before[e.id],b=after[e.id],l=LADDERS[e.id];
  if(b.level!==a.level)changes.push(`${l.levels[a.level].name} → ${l.levels[b.level].name}; next regular session: 3 × ${l.start} ${l.iso?'seconds':'repetitions'}.`);
  else {
   if(b.qualified>a.qualified)changes.push(`${l.levels[b.level].name}: ${b.qualified}/2 sessions achieved 3 sets × ${l.ceiling}; more evidence is required before advancing the variation.`);
   if(b.target!==a.target&&b.target)changes.push(`${l.levels[b.level].name}: next target ${b.target} ${l.iso?'seconds':'repetitions'} per set, using this week’s set count.`);
  }
  if(e.level!==a.level)actions.push(`Saved the actual variation “${l.levels[e.level].name}”. One unplanned session does not automatically advance the progression.`);
 }
 if(log.pain>0)actions.push('Protection is active for the reported painful area; a “too easy” note cannot increase the load.');
 else if(result.label==='pain')actions.push('The note may mention pain while the pain score is zero. Review the log if symptoms are missing. Text does not diagnose or clear protection.');
 if(result.label==='easy'&&!changes.length)actions.push(log.type==='run'?'Easy runs should feel easy. One assessment does not increase pace; keep the planned progression and update a verified easy pace or benchmark in your profile.':'Not enough evidence to advance a variation. Record repetitions in each set, technique and exercise RPE.');
 if(result.label==='hard'||log.rpe>=9)actions.push('This hard session counts among the last 3 sessions of the same type. Two sessions above target or assessed too hard reduce running duration by 25%, or reduce strength sets and repetitions/hold time. Exercise-specific regression rules also apply.');
 if(log.actualChange)actions.push('Recorded an activity that differs from the plan. Each activity has a unique ID; editing a record does not create a duplicate.');
 if(log.minutes!==log.session.minutes)actions.push(`Actual: ${log.minutes} minutes; planned: ${log.session.minutes} minutes. Actual load: ${log.minutes*log.rpe} minute × RPE units.`);
 if(!changes.length&&!actions.length)actions.push('Continue the existing plan; there is no evidence requiring an additional change.');
 return {...result,version:LOCAL_MODEL_VERSION,actions:[...new Set(actions)],changes};
}
export function rebuildAnalyses(state){for(const entry of activityEntries(state))entry.log.analysis=analyzeWorkout(state,entry.date,entry.id);}
