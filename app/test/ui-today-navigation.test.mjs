import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,keyDate,ensureProgram} from '../dist/engine.mjs';

test('the two navigation layouts share four translated destinations and a single profile button',async()=>{
 const seed=initialState(keyDate());
 seed.onboarded=true;
 Object.assign(seed.profile,{height:170,weight:65,pace:6,weeklyKm:25,weeklyRuns:3,experience:'regular'});
 ensureProgram(seed);
 const key='stride-training-v2', data=new Map([[key,JSON.stringify(seed)]]);
 const body={innerHTML:''},handlers={};
 const modal={innerHTML:'',open:false,addEventListener(){},close(){},showModal(){}};
 globalThis.localStorage={getItem:name=>data.get(name)||null,setItem:(name,value)=>data.set(name,value)};
 globalThis.window={scrollTo(){},addEventListener(){}};
 globalThis.document={querySelector:selector=>selector==='#app'?body:selector==='#modal'?modal:null,
  addEventListener:(name,handler)=>handlers[name]=handler,documentElement:{lang:'en'}};
 globalThis.setInterval=()=>0;
 await import('../dist/app.mjs?today-nav-test');

 const buttons=selector=>{
  const nav=body.innerHTML.match(new RegExp(`<nav class="${selector}"[^>]*>([\\s\\S]*?)</nav>`))[1];
  return [...nav.matchAll(/data-view="([^"]+)"[^>]*>[\s\S]*?<span>([^<]+)<\/span>/g)]
   .map(([,id,label])=>[id,label]);
 };
 for(const layout of ['side-nav','mobile-nav']){
  assert.deepEqual(buttons(layout),[['plan','Today'],['model','Coach'],['progress','Progress'],['program','Plan']]);
 }
 assert.equal(body.innerHTML.match(/class="avatar profile-trigger"/g).length,1);
 assert.match(body.innerHTML,/class="quick-actions"/);
 await handlers.change({target:{id:'app-language',value:'vi'}});
 for(const layout of ['side-nav','mobile-nav']){
  assert.deepEqual(buttons(layout),[['plan','Hôm nay'],['model','Huấn luyện'],['progress','Tiến độ'],['program','Kế hoạch']]);
 }
 assert.equal(data.get(key),JSON.stringify(seed));
 assert.equal(document.documentElement.lang,'vi');
});
