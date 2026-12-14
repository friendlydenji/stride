import test from 'node:test';
import assert from 'node:assert/strict';
import {addDays,initialState,readiness,validateBackup} from '../dist/engine.mjs';
import {mergeRecovery,recoveryFor} from '../dist/recovery-context.mjs';
import {recoveryMarkup} from '../dist/recovery-view.mjs';

test('partial morning measurements share an existing check-in and retain revisions',()=>{
 const date='2026-12-01', state=initialState('2026-11-01');
 const other=readiness(state,'2026-11-28');
 const created=mergeRecovery(state,date,{rhr:'52',rhrSource:'Watch'});
 assert.deepEqual(created.checkins[date],{rhr:52,rhrSource:'Watch',partial:true,origin:'manual'});
 assert.equal(state.checkins[date],undefined);
 const candidate={...state,checkins:created.checkins};
 assert.equal(validateBackup(candidate),null);
 assert.deepEqual(readiness(candidate,'2026-11-28'),other);
 assert.match(mergeRecovery(candidate,date,{hrv:'43'}).issue,/metric and measurement source/);
 const merged=mergeRecovery(candidate,date,{rhr:'54',hrv:'43',metric:'RMSSD',device:'Watch'});
 assert.deepEqual(merged.checkins[date].revisions,[created.checkins[date]]);
 assert.equal(merged.checkins[date].rhrSource,'Watch');
 assert.equal(mergeRecovery({...state,checkins:merged.checkins},date,{rhr:'54'}).checkins,merged.checkins);
});

test('RHR and HRV count matching sources and exclude the day itself',()=>{
 const date='2026-12-01', state=initialState('2026-11-01');
 state.checkins[date]={rhr:57,rhrSource:'A',hrv:38,metric:'RMSSD',device:'A'};
 for(let i=1;i<=14;i++)state.checkins[addDays(date,-i)]={rhr:50,rhrSource:'A',hrv:50,metric:'RMSSD',device:i===14?'Other':'A'};
 state.checkins[addDays(date,-29)]={rhr:110,rhrSource:'A',hrv:101,metric:'RMSSD',device:'A'};
 let result=recoveryFor(state,date);
 assert.equal(result.rhrDelta,7);
 assert.equal(result.hrvRatio,null);
 assert.match(recoveryMarkup(result),/13\/14 days/);
 state.checkins[addDays(date,-14)].device='A';
 result=recoveryFor(state,date);
 assert.equal(result.hrvRatio,.76);
 assert.match(recoveryMarkup(result),/76% of baseline/);
 assert.match(recoveryMarkup(null),/No morning-of-activity/);
});

test('backup validation rejects unusable nested heart-rate sensitivity',()=>{
 const state=initialState('2026-12-01'),date=state.start;
 const analysis={version:'track-3',status:'analyzed',context:'road',splits:[],effort:{available:false},
  sensitivity:[{hrMax:185,zones:'invalid'}, {hrMax:195,zones:null}]};
 state.logs[date]={type:'run',sport:'run',origin:'user_file',minutes:30,rpe:4,pain:0,
  session:{type:'run',title:'Run',minutes:30,time:'06:00'},importedActivity:{origin:'user_file',analysis}};
 assert.equal(validateBackup(state),'Invalid heart-rate sensitivity.');
});
