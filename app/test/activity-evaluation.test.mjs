import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState} from '../dist/engine.mjs';
import {evaluateActivity} from '../dist/activity-evaluation.mjs';
import {benchmarkSuggestion} from '../dist/benchmark-suggestion.mjs';
import {evaluationMarkup} from '../dist/evaluation-view.mjs';

const date='2026-12-01';
const state=initialState('2026-11-01');
const activity={date,log:{type:'run',sport:'run',minutes:30,distance:5,elapsedMinutes:31,pain:0,rpe:4,
 actualRole:'easy',comparison:{durationRatio:1,distanceRatio:.8,paceInRange:true},recovery:{rhrDelta:8,hrvRatio:.75},
 importedActivity:{analysis:{splits:[{km:1,movingSec:290},{km:1,movingSec:330}],effort:{zones:{minutes:[0,23,7,0,0],belowMin:0},efficiency:{ef:1.41,driftPct:2.2}}}}}};

test('evaluation captures input evidence with explicit missing sections and no aggregate score',()=>{
 const result=evaluateActivity(state,activity);
 assert.equal(result.notAssessed.length,0);
 assert.ok(result.sections.every(section=>section.statements.every(item=>Object.keys(item.inputs).length)));
 assert.match(evaluationMarkup(result),/drifted above easy|fade/);
 assert.ok(Buffer.byteLength(JSON.stringify(result))<=2048);
 const sparse=evaluateActivity(state,{date,log:{type:'run',sport:'trail',minutes:20,rpe:5,pain:0,elevationLoss:200}});
 assert.match(evaluationMarkup(sparse),/Not assessed/);
 assert.match(evaluationMarkup(sparse),/Detailed terrain needs time, distance and elevation/);
 assert.equal(evaluateActivity(state,{date,log:{...activity.log,origin:'strava'}}),null);
});

test('race-distance preview requires road, pain-free and high RPE, and leaves history untouched',()=>{
 const {log}=activity, before=JSON.stringify(state);
 assert.ok(benchmarkSuggestion(state,date,{...log,rpe:8}).confirmed>0);
 for(const extra of [{distance:5.2},{pain:1},{sport:'trail'},{origin:'strava'},{elapsedMinutes:null},{rpe:7}]){
  assert.equal(benchmarkSuggestion(state,date,{...log,rpe:8,...extra}),null);
 }
 assert.equal(JSON.stringify(state),before);
});

test('benchmark preview respects the same-day ordering of the actual record',()=>{
 const journal=initialState('2026-11-01');
 const result={...activity.log,rpe:8,distance:5,elapsedMinutes:20,date};
 journal.logs[date]={...result,distance:10,elapsedMinutes:60,benchmark:false};
 journal.extraLogs={'file-z':{...result,distance:10,elapsedMinutes:50,benchmark:true}};
 const preview=benchmarkSuggestion(journal,date,result,'activity-a');
 assert.equal(preview.confirmed,preview.current);
});

test('evaluation withholds an efficiency median when only one comparable activity exists',()=>{
 const journal=initialState('2026-11-01');
 journal.logs['2026-11-29']={...activity.log};
 const cardio=evaluateActivity(journal,activity).sections.find(s=>s.id==='cardio');
 assert.doesNotMatch(cardio.statements.find(s=>s.inputs.ef).text,/comparable median/);
});
