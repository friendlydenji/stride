import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile,access} from 'node:fs/promises';
test('offline shell includes all modules and offline navigation falls back without intercepting external APIs',async()=>{
 const code=await readFile(new URL('../dist/sw.js',import.meta.url),'utf8'),handlers={},scope='https://stride.test/',index={offline:true};let precache=[];
 const caches={open:async()=>({addAll:async files=>precache=files}),match:async()=>index,keys:async()=>['other-app','stride-shell-old'],delete:async()=>true};
 const self={location:{origin:'https://stride.test'},registration:{scope},clients:{claim:async()=>{}},addEventListener:(name,fn)=>handlers[name]=fn};
 vm.runInNewContext(code,{self,caches,URL,fetch:async()=>{throw Error('offline');}});
 let installed;handlers.install({waitUntil:p=>installed=p});await installed;
 for(const file of precache)await access(new URL('../dist/'+(file==='./'?'index.html':file.replace('./','').split('?')[0]),import.meta.url));
 assert.ok(precache.includes('./progression.mjs?v=0.9'));assert.ok(precache.includes('./review-model.mjs?v=0.9'));assert.ok(precache.includes('./response-model.mjs?v=0.9'));
 for(const name of ['calendar-plan','records','activity-role','vdot','activity-import','race-population'])assert.ok(precache.includes(`./${name}.mjs?v=0.9`));
 let response;handlers.fetch({request:{url:scope+'?from=homescreen',method:'GET',mode:'navigate'},respondWith:p=>response=p});assert.equal(await response,index);
 for(const mode of ['cors','navigate']){let intercepted=false;handlers.fetch({request:{url:scope+'api/strava/callback?code=private',method:'GET',mode},respondWith:()=>intercepted=true});assert.equal(intercepted,false,'OAuth/API navigation must bypass offline fallback');}
 let touched=false;handlers.fetch({request:{url:'https://www.strava.com/api/v3/activities',method:'GET'},respondWith:()=>touched=true});assert.equal(touched,false);
});
