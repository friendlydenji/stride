import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,keyDate,addDays,baseSessions,validateBackup} from '../dist/engine.mjs';

test('English goal setup, variable plan export and local activity review preserve targets and provenance',async()=>{
 const current=keyDate(),seed=initialState(current),storage=new Map([['stride-training-v2',JSON.stringify(seed)]]),handlers={};
 const app={innerHTML:''},modal={innerHTML:'',open:false,showModal(){this.open=true;},close(){this.open=false;},addEventListener(){}},toast={textContent:'',classList:{add(){},remove(){}}},fileError={textContent:''};
 globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
 globalThis.window={scrollTo(){},addEventListener(){}};
 globalThis.document={querySelector:s=>s==='#app'?app:s==='#modal'?modal:s==='#toast'?toast:s==='#activity-import-error'?fileError:null,addEventListener:(name,fn)=>handlers[name]=fn,createElement:()=>({click(){}})};
 globalThis.setInterval=()=>0;globalThis.setTimeout=()=>0;globalThis.clearTimeout=()=>{};
 globalThis.FormData=class{constructor(f){this.fields=f.fields;}get(k){return this.fields[k]??null;}has(k){return Object.hasOwn(this.fields,k);}};
 let exported;URL.createObjectURL=blob=>{exported=blob;return 'blob:goals-import';};URL.revokeObjectURL=()=>{};
 let networkCalls=0;globalThis.fetch=async()=>{networkCalls++;throw Error('File import must be local');};
 await import('../dist/app.mjs');
 const click=async(action,extra={})=>handlers.click({target:{closest:()=>({dataset:{action,...extra},tagName:'BUTTON'})},preventDefault(){}});
 const submit=(form,fields,extra={},intent)=>{const error={textContent:''};handlers.submit({preventDefault(){},submitter:intent?{value:intent}:null,target:{dataset:{form,...extra},fields,querySelector:()=>error}});return error.textContent;};
 const state=()=>JSON.parse(storage.get('stride-training-v2'));
 await click('nav',{view:'profile'});assert.match(app.innerHTML,/Training goal/);assert.match(app.innerHTML,/Program length \(weeks\)/);assert.match(app.innerHTML,/lower-body support only/);assert.match(app.innerHTML,/Recent race \/ time trial/);
 const start=addDays(current,-13),longDay=(new Date(current+'T12:00:00+07:00').getUTCDay()+6)%7;
 const profile={hasSchedule:'1',hasGoalPlan:'1',height:'170',weight:'65',pace:'6',weeklyKm:'25',weeklyRuns:'3',time:'06:30',experience:'regular',pushupVariant:'wall',maxRunMinutes:'120',start,longDay:String(longDay),strengthSessions:'2',goal:'10k',weeks:'12',strengthMode:'support',raceDistance:'5',raceTime:'25',raceDate:addDays(current,-20),...Object.fromEntries(Array.from({length:7},(_,i)=>['available-'+i,'on']))};
 assert.equal(submit('profile',profile),'');let s=state();assert.equal(s.program.weeks.length,12);assert.equal(s.profile.plan.goal,'10k');assert.equal(s.profile.plan.strengthMode,'support');assert.equal(validateBackup(s),null);assert.match(app.innerHTML,/12 weeks/i);assert.match(app.innerHTML,/Current fitness|current fitness/);const renderedProgram=app.innerHTML;
 const original=JSON.stringify(s.program);
 await click('program-week',{week:'11'});assert.match(app.innerHTML,/12\/12|Week 12/);
 await click('nav',{view:'program'});await click('export-ics');let calendar=await exported.text(),dates=[...calendar.matchAll(/UID:stride-(\d{4}-\d{2}-\d{2})/g)].map(m=>m[1]);assert.ok(dates.length>12);assert.ok(dates.every(d=>d>=start&&d<=addDays(start,83)));assert.ok(dates.some(d=>d>=addDays(start,77)),'last plan week is included');
 // File selection is a preview, with no log saved before an explicit save action.
 const csv=`date,name,type,distance_km,moving_minutes,elapsed_minutes\n${current},<img src=x onerror=alert(1)>,Run,5,30,31\n`;
 const filename='<svg onload=alert(1)>.csv';
 const chooseFile=async()=>{fileError.textContent='';await handlers.change({target:{id:'activity-file',files:[{name:filename,size:csv.length,text:async()=>csv}],value:filename}});assert.equal(fileError.textContent,'');};
 await click('activity-import');await chooseFile();assert.match(modal.innerHTML,/ACTIVITY FILE PREVIEW/);const renderedPreview=modal.innerHTML;assert.equal(Object.keys(state().logs).length,0);
 const planned=baseSessions(s,current).find(x=>x.type==='run');assert.ok(planned,'selected long-run weekday provides a run to match');
 assert.equal(submit('import-activity',{session:planned.sessionKey},{},'preview'),'');assert.match(modal.innerHTML,/ACTUAL VS WORKOUT TARGET/);assert.ok(!modal.innerHTML.includes('Choose a planned run to compare this activity.'));
 assert.equal(submit('import-activity',{session:planned.sessionKey,sport:'trail'},{},'preview'),'');assert.match(modal.innerHTML,/not comparable to flat-road pace/);assert.equal(submit('import-activity',{session:planned.sessionKey,sport:'run'},{},'preview'),'');
 let issue=submit('import-activity',{session:planned.sessionKey,time:'07:30',assessment:'target',actualRole:'auto'},{},'save');assert.match(issue,/RPE and pain/);assert.equal(Object.keys(state().logs).length,0);
 const feedback={session:planned.sessionKey,time:'07:30',rpe:'4',pain:'0',painArea:'',assessment:'target',actualRole:'auto',note:'Steady road run',comparablePace:'on'};
 assert.equal(submit('import-activity',feedback,{},'save'),'');s=state();const log=s.logs[current];assert.equal(log.origin,'user_file');assert.ok(log.importFingerprint);assert.equal(log.benchmark,false,'file import does not silently declare a race');assert.ok(log.workoutTarget?.prescription);assert.ok(log.comparison?.target);assert.equal(log.elapsedMinutes,31);assert.equal(log.minutes,30);assert.equal(validateBackup(s),null);assert.equal(JSON.stringify(s.program),original);assert.equal(networkCalls,0);
 const fingerprint=log.importFingerprint,targetSnapshot=JSON.stringify(log.workoutTarget),count=Object.keys(s.logs).length+Object.keys(s.extraLogs||{}).length;
 await click('activity-import');await chooseFile();assert.match(modal.innerHTML,/already in your history/);assert.match(submit('import-activity',feedback,{},'save'),/already saved/);assert.equal(Object.keys(state().logs).length+Object.keys(state().extraLogs||{}).length,count);
 // Editing feedback preserves the file's identity and the original target snapshot.
 await click('edit-log',{date:current,record:current});
 assert.equal(submit('complete',{actualType:'run',sport:'run',minutes:'29',distance:'5',rpe:'4',pain:'0',painArea:'',actualTime:'07:30',actualRunKind:planned.runKind,actualRole:'auto',assessment:'target',activityName:'Edited road run',note:'GPS review corrected moving duration',benchmark:'on',benchmarkElapsed:'31',comparablePace:'on'},{date:current,session:planned.sessionKey,record:current}),'');
 s=state();assert.equal(s.logs[current].origin,'user_file');assert.equal(s.logs[current].importFingerprint,fingerprint);assert.equal(s.logs[current].importedActivity.fingerprint,fingerprint);assert.equal(JSON.stringify(s.logs[current].workoutTarget),targetSnapshot);assert.equal(s.logs[current].benchmark,true);assert.equal(s.logs[current].elapsedMinutes,31);assert.equal(s.logs[current].revisions.length,1);assert.equal(validateBackup(s),null);assert.equal(networkCalls,0);assert.match(renderedPreview,/&lt;img src=x onerror=alert\(1\)&gt;/);assert.ok(!renderedPreview.includes('<img src=x onerror=alert(1)>'));assert.ok(!/[ăâđêôơưĂÂĐÊÔƠƯ]/.test(renderedProgram),'built-in program copy must be English');
 assert.equal(submit('profile',{...profile,goal:'fm',weeks:'4',weeklyKm:'5'}),'');assert.match(app.innerHTML,/Foundation required/);assert.match(app.innerHTML,/At least|base|weeks/i);assert.match(app.innerHTML,/4 weeks/i);
 assert.equal(submit('profile',{...profile,goal:'fm',weeks:'20',weeklyKm:'40'}),'');await click('fitness-details');assert.match(modal.innerHTML,/Race \+ volume model/);assert.match(modal.innerHTML,/12.1 min/);
 assert.equal(submit('profile',{...profile,goal:'fm',weeks:'20',weeklyKm:''}),'');
 assert.equal(JSON.parse(storage.get('stride-training-v2')).profile.weeklyKm,null);
 await click('fitness-details');
 assert.match(modal.innerHTML,/Population fallback/);
});
