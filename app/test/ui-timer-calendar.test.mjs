import test from 'node:test';
import assert from 'node:assert/strict';
import {addDays, initialState, keyDate} from '../dist/engine.mjs';

test('a second same-day timer survives saving the first activity and reloading',async()=>{
 const date=keyDate(), yesterday=addDays(date,-1), seed=initialState(addDays(date,-7));
 Object.assign(seed,{onboarded:true});
 Object.assign(seed.profile,{height:160,weight:65,pace:8.5,weeklyKm:16,experience:'regular'});
 seed.checkins[date]={fatigue:1,pain:0,soreness:0,available:120,sleep:8,previousActivity:'logged'};
 seed.dayEdits={[date]:{sessions:[
  {key:'main',type:'strength',strengthVariant:'A',minutes:30},
  {key:'run',type:'run',runKind:'easy',minutes:40},
 ]}};
 seed.logs[yesterday]={type:'run',minutes:50,rpe:4,pain:0,session:{type:'run',title:'Previous run',minutes:50,time:'07:00'}};
 const store=new Map([['stride-training-v2',JSON.stringify(seed)]]),handlers={},app={innerHTML:''};
 const modal={innerHTML:'',open:false,showModal(){this.open=true;},close(){this.open=false;},addEventListener(){}};
 const toast={textContent:'',classList:{add(){},remove(){}}};
 globalThis.localStorage={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};
 globalThis.window={addEventListener(){},scrollTo(){}};
 globalThis.document={querySelector:s=>({'#app':app,'#modal':modal,'#toast':toast})[s],addEventListener:(name,fn)=>handlers[name]=fn};
 globalThis.setInterval=globalThis.setTimeout=()=>0;
 globalThis.FormData=class{constructor(form){this.fields=form.fields;}get(key){return this.fields[key]??null;}has(key){return key in this.fields;}};
 await import('../dist/app.mjs');
 const click=(action,extra={})=>handlers.click({target:{closest:()=>({dataset:{action,...extra},tagName:'BUTTON'})}});
 const read=()=>JSON.parse(store.get('stride-training-v2'));
 const complete=(session,actualType,minutes)=>{
  const error={textContent:''};
  handlers.submit({preventDefault(){},target:{dataset:{form:'complete',date,session},querySelector:()=>error,
   fields:{actualType,minutes,rpe:'4',pain:'0',actualTime:'06:30'}}});
  assert.equal(error.textContent,'');
 };
 assert.match(app.innerHTML,/week-list/);
 click('workout',{date,session:'run'});
 click('timer',{date,session:'run'});
 assert.match(modal.innerHTML,/Pause/);
 assert.match(modal.innerHTML,new RegExp('data-timer-key="'+date+':run"'));
 assert.ok(read().timers[date+':run']);
 complete('main','strength','30');
 assert.ok(read().timers[date+':run']);
 await import('../dist/app.mjs?timer-reload');
 click('workout',{date,session:'run'});
 assert.match(modal.innerHTML,/Pause/);
 complete('run','run','40');
 assert.equal(read().timers[date+':run'],undefined);
 click('calendar',{mode:'month'});
 click('month-day',{date});
 assert.match(app.innerHTML,/class="card selected-day"/);
 assert.match(app.innerHTML,/Edit day/);
 click('nav',{view:'progress'});
 assert.match(app.innerHTML,/<b>70<\/b>.*height:100%/);
 assert.match(app.innerHTML,/<b>50<\/b>.*height:71\.428/);
});
