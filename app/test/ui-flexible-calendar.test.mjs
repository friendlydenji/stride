import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,ensureProgram,keyDate,addDays,baseSessions,daySessions,validateBackup} from '../dist/engine.mjs';

test('flexible profile, editable rest, multiple actual activities, trail reconciliation and provider isolation',async()=>{
 const current=keyDate(),seed=initialState(addDays(current,-12));seed.onboarded=true;
 Object.assign(seed.profile,{height:160,weight:65,pace:8.5,weeklyKm:18,experience:'regular'});ensureProgram(seed);
 const storage=new Map([['stride-training-v2',JSON.stringify(seed)]]),handlers={},app={innerHTML:''},modal={innerHTML:'',open:false,showModal(){this.open=true;},close(){this.open=false;},addEventListener(){}},toast={textContent:'',classList:{add(){},remove(){}}};
 globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};globalThis.window={scrollTo(){},addEventListener(){}};
 globalThis.document={querySelector:s=>s==='#app'?app:s==='#modal'?modal:s==='#toast'?toast:null,addEventListener:(n,fn)=>handlers[n]=fn,createElement:()=>({click(){}})};
 globalThis.setInterval=()=>0;globalThis.setTimeout=()=>0;globalThis.clearTimeout=()=>{};
 globalThis.FormData=class{constructor(f){this.fields=f.fields;}get(k){return this.fields[k]??null;}has(k){return k in this.fields;}};
 let exported;URL.createObjectURL=b=>{exported=b;return 'blob:test-flex';};URL.revokeObjectURL=()=>{};
 await import('../dist/app.mjs');
 const click=(action,extra={})=>handlers.click({target:{closest:()=>({dataset:{action,...extra},tagName:'BUTTON'})},preventDefault(){}});
 const submit=(form,fields,extra={})=>{const error={textContent:''};handlers.submit({preventDefault(){},target:{dataset:{form,...extra},fields,querySelector:()=>error}});assert.equal(error.textContent,'');};
 click('nav',{view:'profile'});assert.match(app.innerHTML,/Plan start/);assert.match(app.innerHTML,/Available training days/);assert.match(app.innerHTML,/7 runs/);assert.match(app.innerHTML,/Preferred long-run day/);
 const start=addDays(current,-12);
 submit('profile',{hasSchedule:'1',height:'160',weight:'65',pace:'8.5',weeklyKm:'18',weeklyRuns:'5',time:'06:30',experience:'regular',pushupVariant:'wall',maxRunMinutes:'120',start,longDay:'5',strengthSessions:'2','available-0':'on','available-1':'on','available-3':'on','available-5':'on','available-6':'on'});
 let state=JSON.parse(storage.get('stride-training-v2'));assert.equal(state.start,start);assert.equal(state.program.version,'hybrid-16-v2');assert.equal(state.profile.weeklyRuns,5);assert.deepEqual(state.profile.schedule.availableDays,[0,1,3,5,6]);assert.match(app.innerHTML,/5 \+ 2/);
 const original=JSON.stringify(state.program);
 assert.ok(Array.from({length:7},(_,i)=>baseSessions(state,addDays(start,i))).some(rows=>rows.filter(s=>s.type!=='rest').length===2));
 click('program-week',{week:'1'});assert.match(app.innerHTML,/class="card selected-day"/);
 // Explicitly rest on Saturday and leave Sunday as an editable planned rest day.
 const sunday=addDays(current,-((new Date(current+'T12:00:00+07:00').getUTCDay()+7)%7));
 const saturday=addDays(sunday,-1);
 click('edit-day',{date:saturday});assert.match(modal.innerHTML,/Edit day/);assert.match(modal.innerHTML,/Activity 4/);
 submit('day-edit',{'type-0':'none','type-1':'none','type-2':'none','type-3':'none',actualRest:'on',note:'Đã nghỉ thứ Bảy'},{date:saturday});
 click('edit-day',{date:sunday});submit('day-edit',{'type-0':'none','type-1':'none','type-2':'none','type-3':'none',note:'Dự kiến nghỉ Chủ nhật'},{date:sunday});
 state=JSON.parse(storage.get('stride-training-v2'));assert.equal(state.restDays[saturday],true);assert.deepEqual(state.dayEdits[sunday].sessions,[]);assert.equal(JSON.stringify(state.program),original);
 click('workout',{date:sunday});assert.match(modal.innerHTML,/Rest day/);assert.match(modal.innerHTML,/Edit this day/);assert.match(modal.innerHTML,/Add actual activity/);
 click('add-activity',{date:sunday});assert.match(modal.innerHTML,/Trail run/);assert.match(modal.innerHTML,/Elevation gain/);
 submit('complete',{actualType:'run',sport:'trail',minutes:'100',rpe:'7',pain:'0',painArea:'',distance:'12',actualRunKind:'easy',actualRole:'auto',elevationGain:'700',elevationLoss:'650',averageHr:'150',activityName:'Trail Chủ nhật',actualTime:'08:30',assessment:'hard',note:'Đổi sang trail ngoài kế hoạch',actualChange:'on'},{date:sunday,session:'main',add:'true'});
 state=JSON.parse(storage.get('stride-training-v2'));assert.equal(state.logs[sunday].sport,'trail');assert.equal(state.logs[sunday].minutes,100);assert.match(modal.innerHTML,/ACTUAL ACTIVITY RECONCILIATION/);assert.match(modal.innerHTML,/Long \/ endurance/);
 assert.ok(daySessions(state,addDays(sunday,1),{today:current}).some(s=>s.activityAdjusted||s.unexpectedSpacing));
 click('workout',{date:addDays(sunday,2)});assert.match(modal.innerHTML,/ADJUSTMENT AFTER ACTUAL ACTIVITY/);assert.match(modal.innerHTML,/Trail|trail/);
 // A second session on the same date is an additional record, never an overwrite.
 click('add-activity',{date:sunday});submit('complete',{actualType:'strength',sport:'strength',minutes:'15',rpe:'4',pain:'0',painArea:'',actualRole:'strength',actualTime:'17:00',assessment:'target',note:'Tập bổ trợ nhẹ'},{date:sunday,session:'main',add:'true'});
 state=JSON.parse(storage.get('stride-training-v2'));const extraId=Object.keys(state.extraLogs)[0];assert.ok(extraId);assert.equal(state.logs[sunday].minutes,100);assert.equal(state.extraLogs[extraId].minutes,15);assert.equal(state.extraLogs[extraId].date,sunday);assert.equal(validateBackup(state),null);
 click('edit-log',{date:sunday,record:extraId});submit('complete',{actualType:'strength',sport:'strength',minutes:'20',rpe:'5',pain:'0',painArea:'',actualRole:'strength',actualTime:'17:00',assessment:'target',note:'Sửa phút thực tế'},{date:sunday,session:state.extraLogs[extraId].session.sessionKey,record:extraId});
 state=JSON.parse(storage.get('stride-training-v2'));assert.equal(state.logs[sunday].minutes,100);assert.equal(state.extraLogs[extraId].minutes,20);assert.equal(state.extraLogs[extraId].revisions.length,1);assert.equal(JSON.stringify(state.program),original);assert.equal(validateBackup(state),null);
 click('nav',{view:'progress'});assert.match(app.innerHTML,/120 min/);assert.match(app.innerHTML,/Trail Chủ nhật/);
 click('nav',{view:'program'});click('export-ics');const calendar=await exported.text(),uids=[...calendar.matchAll(/UID:([^\r\n]+)/g)].map(m=>m[1]);assert.equal(new Set(uids).size,uids.length);assert.match(calendar,/Trail Chủ nhật/);
 // Provider responses are displayed, not copied into training state or model input.
 const beforeProvider=storage.get('stride-training-v2');
 globalThis.fetch=async url=>({ok:true,status:200,json:async()=>String(url).endsWith('/status')?{configured:true,connected:true,activityAccess:true,athlete:{id:'123',firstname:'Athlete'},policy:{analysisAllowed:false}}:{activities:[{id:'999',name:'Provider activity only',sport_type:'TrailRun',start_date_local:current+'T07:00:00Z',distance:9000,moving_time:3600,total_elevation_gain:500}],source:'strava',analysisAllowed:false}});
 click('nav',{view:'profile'});click('strava-refresh');await new Promise(resolve=>setImmediate(resolve));await new Promise(resolve=>setImmediate(resolve));
 assert.match(app.innerHTML,/Provider activity only/);assert.match(app.innerHTML,/API activities are display-only/);assert.equal(storage.get('stride-training-v2'),beforeProvider);
});
