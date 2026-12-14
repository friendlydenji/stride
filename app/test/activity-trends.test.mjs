import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,addDays} from '../dist/engine.mjs';
import {activityTrends,comparableActivities,comparableSummary} from '../dist/activity-trends.mjs';

const date='2026-12-01';
const session={type:'run',time:'06:00'};
const log={type:'run',sport:'run',minutes:40,distance:6,rpe:4,pain:0,actualRole:'easy',session,
 importedActivity:{analysis:{effort:{efficiency:{ef:1.3}}}},workoutTarget:{session}};
const entry={id:'next',date,log,plannedRuns:8};

test('comparables filter terrain, role, duration, pain and Strava data, then apply MAD',()=>{
 const state=initialState('2026-09-01');
 for(const i of [7,14,21,28])state.logs[addDays(date,-i)]={...log};
 state.logs[addDays(date,-4)]={...log,origin:'strava'};
 state.logs[addDays(date,-5)]={...log,sport:'trail'};
 state.logs[addDays(date,-6)]={...log,minutes:55};
 assert.equal(comparableActivities(state,entry).length,4);
 const fitness=activityTrends(state,entry).find(item=>item.id==='ef');
 assert.match(fitness.text,/within normal variation/);
 assert.deepEqual(comparableSummary([1,2,2,3],3),{typical:2,mad:.5,change:1,withinVariation:false});
 delete state.logs[addDays(date,-28)];
 assert.match(activityTrends(state,entry)[0].text,/needs 1 more comparable activity/);
 state.checkins[addDays(date,-6)]={pain:1};
 assert.deepEqual(activityTrends(state,entry).map(item=>item.id),['pain']);
});

test('calendar windows compare volume, longest distance, scheduled completion, load and trail ascent',()=>{
 const state=initialState('2026-09-01');
 const trail={...log,sport:'trail',elevationGain:200};
 for(const i of [2,5,9,15,30,34])state.logs[addDays(date,-i)]={...trail,distance:i>=30?8:6};
 const remarks=Object.fromEntries(activityTrends(state,{...entry,log:trail}).map(({id,text})=>[id,text]));
 assert.match(remarks.volume,/30 km.*16 km/);
 assert.match(remarks.longest,/6 km vs 8 km/);
 assert.match(remarks.consistency,/5 of 8/);
 assert.match(remarks.load,/42-day training-load trend/);
 assert.match(remarks.vertical,/600 m vs 200 m/);
});
