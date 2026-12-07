import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState, validateBackup} from '../dist/engine.mjs';
import {openJournal, STORAGE_KEY, RECOVERY_KEY} from '../dist/journal-storage.mjs';

const day='2026-11-30';
const backup=()=>({
  ...initialState(day), onboarded:true, profile:{...initialState(day).profile,height:160,weight:65,pace:8.5},
  checkins:{[day]:{fatigue:2,soreness:0,pain:0,available:60}},
  dayEdits:{[day]:{sessions:[{type:'run',key:'main',runKind:'easy',minutes:35},{type:'strength',key:'legs',strengthVariant:'S',minutes:15}]}},
});
const log=(type,minutes)=>({type,date:day,minutes,rpe:4,pain:0,session:{type,title:type,time:'06:30',minutes}});
function browser(raw) {
 const values=new Map(raw==null?[]:[[STORAGE_KEY,raw]]);
 return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
}

test('a valid v2 backup survives a failed native write and reloads the newest revision',async()=>{
 const initial=backup();
 initial.logs[day]=log('run',35);
 const storage=browser(JSON.stringify(initial));
 const native={raw:JSON.stringify(initial),save:async()=>{throw Error('write failed');}};
 const started=openJournal(storage,native,validateBackup);
 started.state.extraLogs={legs:log('strength',15)};
 const statuses=[];
 started.save(started.state,message=>statuses.push(message));
 await Promise.resolve();
 assert.match(statuses.at(-1),/Native save failed/);
 const restarted=openJournal(storage,native,validateBackup);
 assert.equal(restarted.state.revision,1);
 assert.equal(restarted.state.logs[day].minutes,35);
 assert.equal(restarted.state.extraLogs.legs.minutes,15);
 assert.deepEqual(restarted.state.checkins,initial.checkins);
 assert.deepEqual(restarted.state.dayEdits,initial.dayEdits);
 const newerNative={raw:JSON.stringify({...initial,revision:2})};
 assert.equal(openJournal(storage,newerNative,validateBackup).state.revision,2);
});

test('corrupt and unsupported journals remain exportable even after starting a new journal',()=>{
 for(const raw of ['{broken',JSON.stringify({...backup(),version:3})]){
  const storage=browser(raw);
  const existing=openJournal(storage,null,validateBackup);
  assert.equal(existing.state,undefined);
  assert.equal(storage.getItem(STORAGE_KEY),raw);
  assert.deepEqual(existing.recovery,[raw]);
  existing.save(backup(),()=>{});
  assert.equal(storage.getItem(RECOVERY_KEY),raw);
  assert.deepEqual(openJournal(storage,null,validateBackup).recovery,[raw]);
 }
});
