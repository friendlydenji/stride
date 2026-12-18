import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,keyDate,addDays,ensureProgram,validateBackup} from '../dist/engine.mjs';

// Boots the real app against a seeded journal with fake browser objects, as ui-effort.test.mjs does.
async function boot(tag,{maxHr=182,minutes=50}={}){
  const current=keyDate(),seed=initialState(addDays(current,-14));
  seed.onboarded=true;
  Object.assign(seed.profile,{height:170,weight:65,pace:6,weeklyKm:25,weeklyRuns:3,experience:'regular',maxHr,plan:{goal:'general',weeks:12,strengthMode:'support'},schedule:{availableDays:[0,1,2,3,4,5,6],longDay:5,strengthSessions:2}});
  if(maxHr==null)delete seed.profile.maxHr;
  ensureProgram(seed);
  for(const back of [13,11,9,7,5]){const d=addDays(current,-back);seed.logs[d]={date:d,type:'run',minutes,rpe:5,load:200,pain:0,painArea:'',session:{title:'Easy run',sessionKey:'main',type:'run',minutes,time:'07:00'},sport:'run'};}
  const storage=new Map([['stride-training-v2',JSON.stringify(seed)]]),handlers={};
  const app={innerHTML:''},modal={innerHTML:'',open:false,showModal(){this.open=true;},close(){this.open=false;},addEventListener(){}},toast={textContent:'',classList:{add(){},remove(){}}};
  globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
  globalThis.window={scrollTo(){},addEventListener(){}};
  globalThis.document={querySelector:s=>s==='#app'?app:s==='#modal'?modal:s==='#toast'?toast:null,addEventListener:(n,fn)=>handlers[n]=fn,createElement:()=>({click(){}})};
  globalThis.setInterval=()=>0;globalThis.setTimeout=()=>0;globalThis.clearTimeout=()=>{};
  await import('../dist/app.mjs?'+tag);
  return {app,toast,current,click:async(action,extra={})=>handlers.click({target:{closest:()=>({dataset:{action,...extra},tagName:'BUTTON'})},preventDefault(){}}),state:()=>JSON.parse(storage.get('stride-training-v2'))};
}

test('Today shows one piece of advice; accepting it puts the test on the calendar and the card then waits for the result',async()=>{
  const {app,toast,click,state,current}=await boot('advice-accept');
  assert.match(app.innerHTML,/Coach advice/);assert.match(app.innerHTML,/Measure your AeT with a steady run/);
  assert.match(app.innerHTML,/data-action="advice-accept" data-kind="aet-test"/);assert.match(app.innerHTML,/No AeT reading in the last 42 days/);
  assert.equal(state().dayEdits?.[current],undefined,'showing advice changes nothing');
  await click('advice-accept',{kind:'aet-test'});
  const saved=state(),[date,edit]=Object.entries(saved.dayEdits).find(([,e])=>e.sessions.some(s=>/AeT test/.test(s.title)));
  assert.ok(date>=current);assert.match(edit.note,/warm up 10–15 min/);assert.equal(validateBackup(saved),null);
  assert.equal(saved.advice.accepted[0].kind,'aet-test');assert.equal(saved.advice.accepted[0].sessionDate,date);
  assert.match(toast.textContent,/Added to your calendar/);
  assert.match(app.innerHTML,/Planned for /);assert.doesNotMatch(app.innerHTML,/data-action="advice-accept" data-kind="aet-test"/);
});

test('"Not now" hides the advice and remembers it; without a max heart rate Today asks for it and offers no snooze',async()=>{
  const {app,click,state}=await boot('advice-dismiss');
  await click('advice-dismiss',{kind:'aet-test'});
  assert.equal(state().advice.dismissed['aet-test'].count,1);assert.doesNotMatch(app.innerHTML,/Measure your AeT with a steady run/);
  assert.equal(validateBackup(state()),null);
  const second=await boot('advice-setup',{maxHr:null});
  assert.match(second.app.innerHTML,/Add your max heart rate/);assert.doesNotMatch(second.app.innerHTML,/advice-dismiss/);
});
