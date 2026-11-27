import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,ensureProgram,keyDate,addDays,validateBackup} from '../dist/engine.mjs';

test('calendar export keeps extra records distinct and edited inputs remain restorable',async()=>{
 const date=keyDate(),seed=initialState(addDays(date,-5));seed.onboarded=true;
 Object.assign(seed.profile,{height:160,weight:65,pace:8.5,weeklyKm:18,experience:'regular'});ensureProgram(seed);
 const log=minutes=>({date,type:'run',minutes,rpe:3,pain:0,load:minutes*3,origin:'manual',session:{type:'run',title:'Easy',minutes,time:'06:30',runKind:'easy',sessionKey:'main'}});
 seed.logs[date]=log(20);seed.extraLogs={extraA:log(10),extraB:log(15)};
 seed.dayEdits={[date]:{sessions:[{key:'main',type:'run',runKind:'easy',minutes:20,time:'06:30'}],note:''}};
 assert.equal(validateBackup(seed),null);
 const storage=new Map([['stride-training-v2',JSON.stringify(seed)]]),handlers={},app={innerHTML:''},modal={innerHTML:'',showModal(){},close(){},addEventListener(){}},toast={classList:{add(){},remove(){}}};
 globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
 globalThis.window={scrollTo(){},addEventListener(){}};
 globalThis.document={querySelector:s=>s==='#app'?app:s==='#modal'?modal:s==='#toast'?toast:null,addEventListener:(n,fn)=>handlers[n]=fn,createElement:()=>({click(){}})};
 globalThis.setInterval=()=>0;globalThis.setTimeout=()=>0;globalThis.clearTimeout=()=>{};
 globalThis.FormData=class{constructor(f){this.fields=f.fields;}get(k){return this.fields[k]??null;}has(k){return k in this.fields;}};
 let exported;URL.createObjectURL=b=>{exported=b;return 'blob:record-validation';};URL.revokeObjectURL=()=>{};
 await import('../dist/app.mjs');
 const click=(action,extra={})=>handlers.click({target:{closest:()=>({dataset:{action,...extra},tagName:'BUTTON'})},preventDefault(){}});
 const submit=(form,fields,extra={})=>{const error={textContent:''};handlers.submit({preventDefault(){},target:{dataset:{form,...extra},fields,querySelector:()=>error}});return error.textContent;};
 click('nav',{view:'program'});click('export-ics');
 const calendar=await exported.text(),uids=[...calendar.matchAll(/UID:([^\r\n]+)/g)].map(m=>m[1]);
 assert.equal(new Set(uids).size,uids.length);assert.ok(uids.includes(`stride-${date}@training.local`));
 assert.ok(uids.includes(`stride-${date}-record-extraA@training.local`));assert.ok(uids.includes(`stride-${date}-record-extraB@training.local`));
 // Duplicate component keys must be rejected by the shared day-edit validator.
 const before=storage.get('stride-training-v2');
 const invalidDay=submit('day-edit',{'type-0':'run','key-0':'same','minutes-0':'20','time-0':'06:30','runKind-0':'easy','type-1':'strength','key-1':'same','minutes-1':'20','time-1':'17:30','strengthVariant-1':'A'},{date});
 assert.ok(invalidDay);assert.equal(storage.get('stride-training-v2'),before);
 click('edit-log',{date,record:date});assert.match(modal.innerHTML,/name="elevationGain"[^>]*max="15000"/);
 const fields={actualType:'run',sport:'run',minutes:'20',rpe:'3',pain:'0',elevationGain:'15001',actualTime:'06:30',actualRunKind:'easy',actualRole:'easy'};
 assert.match(submit('complete',fields,{date,session:'main',record:date}),/15,000/);assert.equal(storage.get('stride-training-v2'),before);
 assert.equal(submit('complete',{...fields,elevationGain:'15000'},{date,session:'main',record:date}),'');
 assert.equal(validateBackup(JSON.parse(storage.get('stride-training-v2'))),null);
});
