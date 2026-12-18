import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,keyDate,addDays,ensureProgram,validateBackup} from '../dist/engine.mjs';
import {effortMarkup} from '../dist/import-view.mjs';
import {trainingLoadMarkup} from '../dist/load-view.mjs';
import {gpxFor} from './fixtures/track-helpers.mjs';

const num=n=>String(Math.round(n*10)/10),short=d=>d.slice(5);

test('effort card: zones, metrics and reasons; nothing for old records or when quiet',()=>{
 assert.equal(effortMarkup(undefined,{num}),'');assert.equal(effortMarkup(null,{num}),'');
 const off={available:false,reason:'Heart rate is missing for much of this file, so heart-rate metrics are not calculated.'};
 assert.match(effortMarkup(off,{num,hasMaxHr:true}),/Heart rate is missing/);
 assert.equal(effortMarkup(off,{num,quiet:true}),'');assert.equal(effortMarkup(off,{num,hasMaxHr:false}),'','the existing max-HR hint covers this');
 const e={available:true,hrMax:180,hrCoveragePct:100,zones:{minutes:[1,2,3,4,10],belowMin:.5},trimp:63,efficiency:{ef:1.2,driftPct:null,driftReason:'Drift needs at least 20 minutes of running with heart rate.'},runningIndex:null,runningIndexReason:'Needs about 10 minutes of steady running at 70–100% of max heart rate. Easy runs usually do not qualify.'};
 const html=effortMarkup(e,{num});
 assert.match(html,/Effort 63/);assert.match(html,/Z5 · maximal<small>162–180 bpm/);assert.match(html,/width:100%/);assert.match(html,/width:10%/);
 assert.match(html,/Drift needs at least 20 minutes/);assert.match(html,/Needs about 10 minutes/);assert.match(html,/0\.5 min below 50%/);
 assert.match(html,/does not change your paces or forecasts/);
});

test('effort card never prints raw values from a restored backup',()=>{
 const evil='<img src=x onerror=alert(1)>';
 const base={available:true,hrMax:180,hrCoveragePct:100,zones:{minutes:[1,2,3,4,5],belowMin:0},trimp:50,efficiency:{ef:1,driftPct:null,driftReason:evil},runningIndex:null,runningIndexReason:evil};
 assert.doesNotMatch(effortMarkup(base,{num}),/<img/,'reasons are escaped');
 const dirty=effortMarkup({...base,hrMax:'180',hrCoveragePct:evil,trimp:evil,zones:{minutes:[evil,'2',null,{},5],belowMin:evil},efficiency:{ef:evil,driftPct:evil}},{num:n=>String(Math.round(n*10)/10)});
 assert.equal(dirty,'','a non-numeric max heart rate makes the record unusable, so nothing is drawn');
 const coerced=effortMarkup({...base,hrCoveragePct:evil,trimp:evil,zones:{minutes:[evil,'2',null,{},5],belowMin:evil},efficiency:{ef:evil,driftPct:evil}},{num:n=>String(Math.round(n*10)/10)});
 assert.doesNotMatch(coerced,/<img/);assert.match(coerced,/&lt;img/,"escaped, not dropped");assert.match(coerced,/Z5 · maximal/);
});

test('training-load card: reason when history is short, numbers, signs and chart when enough',()=>{
 assert.match(trainingLoadMarkup({enough:false,reason:'Needs at least 6 sessions over 14 days. You have 2 over 5.'},{num,short}),/Needs at least 6 sessions/);
 const points=Array.from({length:20},(_,i)=>({date:`2026-11-${String(i+1).padStart(2,'0')}`,load:100,fitness:i*3,fatigue:i*5}));
 const html=trainingLoadMarkup({enough:true,building:false,fitness:57,fatigue:95,form:-31.2,rampPerWeek:6.4,ratioPct:40,history:60,activities:30,firstDate:'2026-10-01',points},{num,short});
 assert.match(html,/Fitness<\/small><strong>57/);assert.match(html,/−31\.2/);assert.match(html,/\+6\.4/);assert.match(html,/40% above your 6-week average/);
 assert.match(html,/<svg class="load-chart"/);assert.match(html,/not a readiness score or an injury prediction/);assert.doesNotMatch(html,/Building:/);
 const building=trainingLoadMarkup({enough:true,building:true,fitness:10,fatigue:30,form:0,rampPerWeek:null,ratioPct:null,history:20,activities:8,firstDate:'2026-11-01',points},{num,short});
 assert.match(building,/Building: 20 of 42 days/);assert.doesNotMatch(building,/6-week average load\./);assert.doesNotMatch(building,/Weekly change/);
});

test('importing a tempo GPX shows effort, stores it compactly and shows it again on the saved workout; progress shows training load',async()=>{
 const current=keyDate(),date=addDays(current,-1),seed=initialState(addDays(current,-14));
 seed.onboarded=true;
 Object.assign(seed.profile,{height:170,weight:65,pace:6,weeklyKm:25,weeklyRuns:3,experience:'regular',maxHr:182,plan:{goal:'general',weeks:12,strengthMode:'support'},schedule:{availableDays:[0,1,2,3,4,5,6],longDay:5,strengthSessions:2}});
 ensureProgram(seed);seed.dayEdits={[date]:{sessions:[],note:''}};
 for(const back of [13,11,9,7,5,3,2])seed.logs[addDays(current,-back)]={date:addDays(current,-back),type:'run',minutes:40,rpe:5,load:200,pain:0,painArea:'',session:{title:'Easy run',sessionKey:'main',type:'run',minutes:40,time:'07:00'},sport:'run'};
 const storage=new Map([['stride-training-v2',JSON.stringify(seed)]]),handlers={};
 const app={innerHTML:''},modal={innerHTML:'',open:false,showModal(){this.open=true;},close(){this.open=false;},addEventListener(){}},toast={textContent:'',classList:{add(){},remove(){}}},fileError={textContent:''};
 globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
 globalThis.window={scrollTo(){},addEventListener(){}};
 globalThis.document={querySelector:s=>s==='#app'?app:s==='#modal'?modal:s==='#toast'?toast:s==='#activity-import-error'?fileError:null,addEventListener:(n,fn)=>handlers[n]=fn,createElement:()=>({click(){}})};
 globalThis.setInterval=()=>0;globalThis.setTimeout=()=>0;globalThis.clearTimeout=()=>{};
 globalThis.FormData=class{constructor(f){this.fields=f.fields;}get(k){return this.fields[k]??null;}has(k){return Object.hasOwn(this.fields,k);}};
 await import('../dist/app.mjs?effort-ui');
 const click=async(action,extra={})=>handlers.click({target:{closest:()=>({dataset:{action,...extra},tagName:'BUTTON'})},preventDefault(){}});
 const submit=fields=>{const error={textContent:''};handlers.submit({preventDefault(){},target:{dataset:{form:'import-activity'},fields,querySelector:()=>error}});return error.textContent;};
 const state=()=>JSON.parse(storage.get('stride-training-v2'));

 await click('nav',{view:'progress'});
 assert.match(app.innerHTML,/Training load/);assert.match(app.innerHTML,/Fitness<\/small><strong>\d/);assert.match(app.innerHTML,/Building: 14 of 42 days/);assert.match(app.innerHTML,/<svg class="load-chart"/);

 const gpx=gpxFor('tempo',`${date}T10:00:00Z`);
 await click('activity-import');await handlers.change({target:{id:'activity-file',files:[{name:'tempo.gpx',size:gpx.length,text:async()=>gpx}]}});
 assert.equal(fileError.textContent,'');
 assert.match(modal.innerHTML,/EFFORT FROM HEART RATE/);assert.match(modal.innerHTML,/Z5 · maximal/);assert.match(modal.innerHTML,/Cardiac drift/);
 assert.match(modal.innerHTML,/longest uninterrupted running stretch was 20 min/,'the real tempo has walking breaks, so the evaluation explains why it is not an AnT test');
 assert.equal(Object.keys(state().logs).filter(d=>d===date).length,0,'preview saves nothing');

 assert.equal(submit({session:'none',sport:'run',time:'17:00',rpe:'8',pain:'0',painArea:'',assessment:'target',actualRole:'auto',note:''}),'');
 const s=state(),effort=s.logs[date].importedActivity.analysis.effort;
 assert.equal(effort.available,true);assert.ok(effort.trimp>100);assert.equal(effort.zones.minutes.length,5);
 assert.doesNotMatch(JSON.stringify(s.logs[date].importedActivity),/"lat":|"lon":|"segments":/);assert.equal(validateBackup(s),null);

 await click('workout',{date,record:date});
 assert.match(modal.innerHTML,/EFFORT FROM HEART RATE/,'saved workout shows the stored effort');
 await click('nav',{view:'progress'});
 assert.match(app.innerHTML,/8 logged sessions/,'the imported session joins the training load');
});
