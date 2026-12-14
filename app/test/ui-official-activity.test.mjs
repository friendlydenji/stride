import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,keyDate,addDays,ensureProgram,daySessions,sessionFor,validateBackup,reviewEligibility} from '../dist/engine.mjs';
import {aggregateDayActivity,responseFeatures,responseRows,trainResponseModel} from '../dist/response-model.mjs';
import {fitnessFor} from '../dist/vdot.mjs';

test('an imported rest-day activity becomes an official completed session and supplies actual training evidence',async()=>{
 const current=keyDate(),date=addDays(current,-1),seed=initialState(addDays(date,-14));
 seed.onboarded=true;
 Object.assign(seed.profile,{height:170,weight:65,pace:6,weeklyKm:25,weeklyRuns:3,experience:'regular',plan:{goal:'general',weeks:12,strengthMode:'support'},schedule:{availableDays:[0,1,2,3,4,5,6],longDay:5,strengthSessions:2}});
 ensureProgram(seed);
 seed.dayEdits={
  [date]:{sessions:[],note:'Planned rest'},
  [current]:{sessions:[{key:'next-run',type:'run',minutes:60,time:'06:30',runKind:'long'}],note:''}
 };
 seed.restDays={[date]:true};
 for(const d of [date,current])seed.checkins[d]={origin:'manual',pain:0,fatigue:2,soreness:1,sleep:8,available:180,previousActivity:'unknown'};
 const baseline=JSON.stringify(seed.program),before=sessionFor(seed,current,{sessionId:'next-run',today:current});
 assert.equal(before.minutes,60);assert.equal(before.activityAdjusted,undefined);
 const storage=new Map([['stride-training-v2',JSON.stringify(seed)]]),handlers={};
 const app={innerHTML:''},modal={innerHTML:'',open:false,showModal(){this.open=true;},close(){this.open=false;},addEventListener(){}},toast={textContent:'',classList:{add(){},remove(){}}},fileError={textContent:''};
 globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
 globalThis.window={scrollTo(){},addEventListener(){}};
 globalThis.document={querySelector:s=>s==='#app'?app:s==='#modal'?modal:s==='#toast'?toast:s==='#activity-import-error'?fileError:null,addEventListener:(n,fn)=>handlers[n]=fn,createElement:()=>({click(){}})};
 globalThis.setInterval=()=>0;globalThis.setTimeout=()=>0;globalThis.clearTimeout=()=>{};
 globalThis.FormData=class{constructor(f){this.fields=f.fields;}get(k){return this.fields[k]??null;}has(k){return Object.hasOwn(this.fields,k);}};
 let networkCalls=0;globalThis.fetch=async()=>{networkCalls++;throw Error('Import must not need the network');};
 await import('../dist/app.mjs?official-activity-first');
 const click=async(action,extra={})=>handlers.click({target:{closest:()=>({dataset:{action,...extra},tagName:'BUTTON'})},preventDefault(){}});
 const submit=(fields,intent)=>{const error={textContent:''};const event={preventDefault(){},target:{dataset:{form:'import-activity'},fields,querySelector:()=>error}};if(intent)event.submitter={value:intent};handlers.submit(event);return error.textContent;};
 const state=()=>JSON.parse(storage.get('stride-training-v2'));
 const csv=`date,name,type,distance_km,moving_minutes,elapsed_minutes,elevation_gain_m,elevation_loss_m\n${date},Unexpected trail session,TrailRun,12,100,108,700,340\n`;
 const chooseFile=async(contents=csv,filename='trail.csv')=>{await click('activity-import');await handlers.change({target:{id:'activity-file',files:[{name:filename,size:contents.length,text:async()=>contents}]}});assert.equal(fileError.textContent,'');};
 await chooseFile();assert.equal(Object.keys(state().logs).length,0,'selecting a file only previews it');
 const feedback={session:'none',sport:'trail',time:'08:30',rpe:'8',pain:'0',painArea:'',assessment:'hard',actualRole:'auto',note:'Long trail completed instead of rest'};
 const beforeInvalid=JSON.stringify(state());
 assert.match(submit({...feedback,hrv:'48'}),/HRV metric and measurement source/);
 assert.equal(JSON.stringify(state()),beforeInvalid);
 Object.assign(feedback,{rhr:'54',rhrSource:'Watch',hrv:'48',metric:'RMSSD',device:'Watch'});
 assert.equal(submit(feedback,'preview'),'');assert.equal(Object.keys(state().logs).length,0,'explicit comparison must not save');
 assert.match(modal.innerHTML,/name="rpe"[\s\S]*?<option value="8" selected>/);assert.match(modal.innerHTML,/name="time" value="08:30"/);assert.match(modal.innerHTML,/Long trail completed instead of rest/);
 // Enter, accessibility activation and WebViews may submit without SubmitEvent.submitter.
 assert.equal(submit(feedback),'');
 let s=state(),log=s.logs[date];assert.ok(log,'the default submit must add an official activity');
 assert.equal(log.origin,'user_file');assert.equal(log.elevationLoss,340);assert.ok(log.evaluation);assert.equal(s.checkins[date].rhr,54);assert.equal(s.checkins[date].revisions.length,1);assert.equal(log.minutes,100);assert.equal(log.rpe,8);assert.equal(log.load,800);assert.equal(log.sport,'trail');assert.equal(log.benchmark,false);assert.equal(s.restDays?.[date],undefined);
 assert.equal(daySessions(s,date).filter(x=>x.done).length,1);assert.equal(validateBackup(s),null);assert.equal(JSON.stringify(s.program),baseline);
 assert.match(modal.innerHTML,/Completed activity added/);assert.match(modal.innerHTML,/Morning-of-activity reading/);assert.match(modal.innerHTML,/Activity evaluation/);assert.match(modal.innerHTML,/100/);assert.match(modal.innerHTML,/RPE[^<]*8|8\/10/);
 assert.match(modal.innerHTML,/data-action="saved-calendar"/);assert.match(modal.innerHTML,/data-action="saved-progress"/);
 const day=aggregateDayActivity(s,date);assert.equal(day.known,true);assert.equal(day.minutes,100);assert.equal(day.runLoad,800);assert.equal(day.load,800);assert.equal(day.log.rpe,8);
 const nextFeatures=responseFeatures(s,current,{type:'run',runKind:'easy',minutes:30});assert.equal(nextFeatures.raw[2],.8,'actual imported RPE enters recent running-load features');assert.equal(nextFeatures.raw[4],.4,'actual imported load enters seven-day features');
 const rows=responseRows(s,current),observed=rows.find(r=>r.date===date);assert.ok(observed,'imported file activity is eligible observed training data');assert.equal(observed.y.effort,8);assert.equal(observed.y.fatigue,2);assert.equal(rows.filter(r=>r.date===date).length,1);
 assert.deepEqual(trainResponseModel(s,current).activeTargets,[],'one imported activity must not create a supposedly trained predictor');
 assert.equal(fitnessFor(s,current).vdot,null,'a hard trail session is not silently converted into a road race benchmark');
 const next=sessionFor(s,current,{sessionId:'next-run',today:current});assert.equal(next.activityAdjusted,true);assert.ok(next.minutes<before.minutes);assert.equal(next.runKind,'easy');assert.equal(next.activitySource,date);
 await click('saved-calendar',{date});let hero=app.innerHTML.match(/<section class="workout-hero[\s\S]*?<\/section>/)?.[0];assert.ok(hero);assert.match(hero,/Unexpected trail session/);assert.match(hero,/Completed/);assert.match(hero,/100/);assert.match(hero,/RPE[^<]*8|8\/10/);
 await click('saved-progress');assert.match(app.innerHTML,/Training log/);assert.match(app.innerHTML,/Unexpected trail session/);assert.match(app.innerHTML,/100 min/);
 // A full module reload reconstructs the official record from persisted history.
 await import('../dist/app.mjs?official-activity-reload');await click('nav',{view:'plan'});await click('select-day',{date});
 hero=app.innerHTML.match(/<section class="workout-hero[\s\S]*?<\/section>/)?.[0];assert.match(hero,/Unexpected trail session/);assert.match(hero,/Completed/);assert.equal(daySessions(state(),date).filter(x=>x.done).length,1);
 await chooseFile();assert.match(submit(feedback),/already saved/);s=state();assert.equal(Object.keys(s.logs).length+Object.keys(s.extraLogs||{}).length,1,'a repeated submit/import cannot duplicate actual load');assert.equal(aggregateDayActivity(s,date).load,800);assert.equal(networkCalls,0);
 // Historical imports outside the program must open their actual calendar week.
 const earlier=addDays(seed.start,-3),olderCsv=`date,name,type,distance_km,moving_minutes,elapsed_minutes\n${earlier},Before-plan road run,Run,5,30,31\n`;
 await chooseFile(olderCsv,'before-plan.csv');assert.equal(submit({...feedback,sport:'run',rpe:'4',assessment:'target',note:'Historical activity before this program'}),'');
 assert.equal(state().logs[earlier].minutes,30);assert.equal(state().checkins[earlier].partial,true);await click('saved-calendar',{date:earlier});
 assert.ok(app.innerHTML.includes(`data-action="select-day" data-date="${earlier}"`),'calendar week must include the historical imported date');
 assert.match(app.innerHTML,/Before-plan road run/);assert.doesNotMatch(app.innerHTML,/Week 1\/12/,'a pre-plan activity must not be presented as plan week one');assert.match(app.innerHTML,/Before plan|Outside the plan|Outside plan/i);
 assert.equal(validateBackup(state()),null);assert.equal(networkCalls,0);
});

test('matched completed sessions expose actual duration while retaining the planned target after restore',()=>{
 const date=keyDate(),state=initialState(date);state.onboarded=true;
 Object.assign(state.profile,{height:170,weight:65,pace:6,weeklyKm:25,experience:'regular',plan:{goal:'10k',weeks:12,strengthMode:'support'},schedule:{availableDays:[0,1,2,3,4,5,6],longDay:5,strengthSessions:2}});
 ensureProgram(state);state.dayEdits={[date]:{sessions:[{key:'planned-run',type:'run',minutes:40,time:'06:30',runKind:'easy'}]}};
 state.logs[date]={date,origin:'user_file',type:'run',sport:'run',minutes:80,rpe:7,pain:0,distance:10,assessment:'hard',session:{type:'run',title:'Imported matched run',minutes:40,time:'07:30',runKind:'easy',sessionKey:'planned-run',targetRpe:4},workoutTarget:{session:{type:'run',minutes:40},prescription:{total:40}}};
 const target=JSON.stringify(state.logs[date].workoutTarget),originalSnapshot=JSON.stringify(state.logs[date].session);
 assert.equal(validateBackup(state),null);
 for(const restored of [state,JSON.parse(JSON.stringify(state))]){
  const bySession=sessionFor(restored,date,{sessionId:'planned-run'}),byRecord=sessionFor(restored,date,{recordId:date}),days=daySessions(restored,date).filter(s=>s.done);
  assert.equal(bySession.minutes,80);assert.equal(byRecord.minutes,80);assert.equal(days.length,1);assert.equal(days[0].minutes,80);
  assert.equal(JSON.stringify(restored.logs[date].session),originalSnapshot,'actual display must not rewrite the original planned duration');
  assert.equal(JSON.stringify(restored.logs[date].workoutTarget),target);assert.equal(restored.logs[date].workoutTarget.prescription.total,40);
 }
});


test('weekly review counts official additional activities and sees their hard-effort feedback',()=>{
 const today=keyDate(),state=initialState(addDays(today,-14));state.onboarded=true;state.extraLogs={};
 for(let i=0;i<5;i++)state.checkins[addDays(state.start,i)]={origin:'manual',pain:0,fatigue:2,soreness:1,sleep:8,available:90};
 for(const i of [0,1,3,4]){const date=addDays(state.start,i);state.extraLogs['file-'+i]={date,origin:'user_file',type:'run',minutes:30,rpe:4,pain:0,session:{type:'run',minutes:30,runKind:'easy',targetRpe:4,sessionKey:'extra-file-'+i}};}
 assert.equal(Object.keys(state.logs).length,0);assert.equal(reviewEligibility(state,0,today).ok,true,'additional file records must participate in the completed-week review');
 state.extraLogs['hard-extra']={date:state.start,origin:'user_file',type:'run',minutes:20,rpe:9,pain:0,session:{type:'run',minutes:20,runKind:'easy',targetRpe:4,sessionKey:'extra-hard'}};
 const review=reviewEligibility(state,0,today);assert.equal(review.ok,false);assert.match(review.reason,/excessive effort/,'a hard added activity cannot be hidden by the primary record layout');
});
