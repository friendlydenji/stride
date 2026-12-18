import test from 'node:test';
import assert from 'node:assert/strict';
import {validateBackup,sessionFor,runPrescription,addDays} from '../dist/engine.mjs';
import {buildAdvice,applyAdvice,dismissAdvice,followUps,ADVICE_RULES} from '../dist/advice.mjs';
import {validateAdviceState} from '../dist/advice-state.mjs';
import {adviceMarkup} from '../dist/advice-view.mjs';
import {useLanguage,t} from '../dist/i18n.mjs?v=0.12.0';
import {pointsFor} from './fixtures/track-helpers.mjs';
import {antTest,easyRun,entry,journal} from './fixtures/threshold-helpers.mjs';

const TODAY='2026-12-01';
const kinds=advice=>advice.items.map(i=>i.kind);
// A steady 58-minute run at `hr` that ends on `date`; `drift` is the measured heart-rate drift in %.
const steady=(id,date,drift,hr=140,role='easy')=>entry(id,date,easyRun(drift,hr),role);
const withRuns=(...entries)=>journal(...entries);

test('no runs, no max heart rate, no capacity: advice asks for set-up instead of a test',()=>{
  const none=journal();
  assert.deepEqual(kinds(buildAdvice(none,TODAY)),['consistency']);
  assert.match(buildAdvice(none,TODAY).items[0].title,/Import your first run/);
  const noMax=withRuns(steady('a','2026-11-28',2));delete noMax.profile.maxHr;
  assert.deepEqual(kinds(buildAdvice(noMax,TODAY)),['setup'],'tests need a max heart rate');
  const short=withRuns(entry('s','2026-11-28',easyRun(2,138,30),'easy'));
  assert.equal(kinds(buildAdvice(short,TODAY)).includes('aet-test'),false,'no 40-minute run in 28 days: no 45-minute test');
  const old=withRuns(steady('o','2026-10-20',2));
  assert.equal(kinds(buildAdvice(old,TODAY)).includes('aet-test'),false);
});

test('safety first: recorded pain, a rest check-in or a hard session yesterday silence tests',()=>{
  const pain=withRuns(steady('a','2026-11-28',2));pain.extraLogs.a.pain=4;
  const painAdvice=buildAdvice(pain,TODAY);
  assert.equal(painAdvice.items[0].kind,'pain');assert.equal(painAdvice.items[0].action,null);
  assert.match(painAdvice.items[0].evidence[0],/Highest pain in the last 7 days: 4\/10 on 2026-11-28/);
  assert.match(painAdvice.items[0].body,/physiotherapist or doctor/);
  assert.equal(kinds(painAdvice).some(k=>['aet-test','ant-test','ads-within'].includes(k)),false);
  const tired=withRuns(steady('a','2026-11-28',2));tired.checkins[TODAY]={fatigue:4,available:60};
  const tiredAdvice=buildAdvice(tired,TODAY);
  assert.equal(tiredAdvice.items[0].kind,'recover');assert.equal(tiredAdvice.items[0].title,'Keep today easy');
  assert.equal(kinds(tiredAdvice).includes('aet-test'),false);
  const stop=withRuns(steady('a','2026-11-28',2));stop.checkins[TODAY]={ill:true};
  assert.equal(buildAdvice(stop,TODAY).items[0].title,'Rest today');
  const hard=withRuns(steady('a','2026-11-28',2),entry('h','2026-11-30',antTest(),'quality'));
  assert.equal(kinds(buildAdvice(hard,TODAY)).includes('aet-test'),false,'a test waits 2 days after a hard session');
  assert.equal(kinds(buildAdvice(hard,'2026-12-03')).includes('aet-test'),true,'and returns once the 2 days have passed');
});

test('first AeT run: one proposal with the protocol, placed on a free day, accepted into the calendar',()=>{
  const noReading=withRuns(entry('w','2026-11-28',easyRun(2,138,30)  ,'easy'),entry('x','2026-11-20',easyRun(2,138,45),'easy'));
  noReading.extraLogs.w.importedActivity.analysis.effort.efficiency.drift.breakSec=90;noReading.extraLogs.x.importedActivity.analysis.effort.efficiency.drift.breakSec=90;
  const item=buildAdvice(noReading,TODAY).items.find(i=>i.kind==='aet-test');
  assert.ok(item,'a run of 40+ minutes exists but no AeT reading does');
  assert.equal(item.title,'Measure your AeT with a steady run');
  assert.match(item.evidence[0],/No AeT reading in the last 42 days/);
  assert.ok(item.steps.length>=5&&item.steps.some(x=>/no walking/.test(x)));
  assert.equal(item.confidence,'high');
  assert.equal(item.action.type,'session');assert.equal(item.action.sessions[0].runKind,'easy');assert.equal(item.action.sessions[0].minutes,ADVICE_RULES.aetMinutes);
  assert.ok(item.action.date>=TODAY&&item.action.date<=addDays(TODAY,ADVICE_RULES.horizonDays));
  assert.equal(noReading.advice,undefined,'building advice changes nothing');
  const before=JSON.stringify(noReading.dayEdits);
  buildAdvice(noReading,TODAY);assert.equal(JSON.stringify(noReading.dayEdits),before);
  const result=applyAdvice(noReading,'aet-test',TODAY);
  assert.equal(result.ok,true);
  const edit=noReading.dayEdits[result.date];
  assert.equal(edit.sessions.length,1);assert.match(edit.sessions[0].title,/AeT test/);assert.match(edit.note,/warm up 10–15 min/);
  assert.equal(validateBackup(noReading),null);
  const planned=sessionFor(noReading,result.date);
  assert.equal(planned.type,'run');assert.equal(planned.title,edit.sessions[0].title);
  assert.deepEqual(noReading.advice.accepted.map(a=>[a.kind,a.date,a.sessionDate]),[['aet-test',TODAY,result.date]]);
  assert.equal(kinds(buildAdvice(noReading,TODAY)).includes('aet-test'),false,'accepted advice is not repeated while it is pending');
  assert.match(followUps(noReading,TODAY)[0].text,new RegExp(`Planned for ${result.date}`));
  assert.equal(applyAdvice(noReading,'aet-test',TODAY).ok,false,'a second tap cannot stack another test');
});

test('retests: a low-drift reading goes 5 bpm higher, a high-drift one lower, a tight bracket needs nothing',()=>{
  const low=withRuns(steady('a','2026-11-26',1.5,140));
  const higher=buildAdvice(low,TODAY).items.find(i=>i.kind==='aet-test');
  assert.equal(higher.title,'Repeat your AeT run about 5 bpm higher');
  assert.ok(higher.steps.some(x=>/Settle at about 14[5-9] bpm/.test(x)),higher.steps.join('|'));
  assert.ok(Math.abs(higher.target.hr-145)<=3);
  const above=withRuns(steady('a','2026-11-26',8,146));
  const lower=buildAdvice(above,TODAY).items.find(i=>i.kind==='aet-test');
  assert.equal(lower.title,'Repeat your AeT run at a lower heart rate');assert.equal(lower.target.hr,buildAdvice(above,TODAY).profile.aet.ceilingHr-ADVICE_RULES.retestStepBpm);
  const tight=withRuns(steady('a','2026-11-24',1.5,140),steady('b','2026-11-26',8,138));
  const {aet}=buildAdvice(tight,TODAY).profile;
  assert.ok(aet.ceilingHr-aet.hr>0&&aet.ceilingHr-aet.hr<=ADVICE_RULES.bracketBpm,`bracket ${aet.hr}-${aet.ceilingHr}`);
  assert.equal(kinds(buildAdvice(tight,TODAY)).includes('aet-test'),false,'AeT is known to within 4 bpm');
  const exact=withRuns(steady('a','2026-11-26',4.2,140));
  assert.equal(kinds(buildAdvice(exact,TODAY)).includes('aet-test'),false,'an exact AeT needs no retest');
});

test('AnT test is advised once AeT is known, as a hard session with the protocol; ADS verdicts follow',()=>{
  const state=withRuns(steady('a','2026-11-26',4.2,140));
  const item=buildAdvice(state,TODAY).items.find(i=>i.kind==='ant-test');
  assert.equal(item.title,'Measure your AnT with a 30-minute test');
  assert.equal(item.action.sessions[0].runKind,'tempo');assert.equal(item.action.sessions[0].minutes,ADVICE_RULES.antMinutes);
  assert.ok(item.steps.some(x=>/Press lap/.test(x))&&item.steps.some(x=>/effort 6–7\/10/.test(x)));
  const applied=applyAdvice(state,'ant-test',TODAY);
  assert.equal(applied.ok,true);assert.equal(validateBackup(state),null);
  const session=sessionFor(state,applied.date);
  assert.equal(session.runKind,'tempo');assert.doesNotThrow(()=>runPrescription(state,session));
  // After the test the ADS verdict becomes advice.
  const deficient=withRuns(steady('a','2026-11-20',4.2,140),entry('t','2026-11-25',antTest(),'quality'));
  const verdict=buildAdvice(deficient,TODAY).items.find(i=>i.kind==='ads-deficient');
  assert.equal(verdict.title,'Build easy volume before adding intensity');
  assert.ok(verdict.evidence.some(x=>/Gap: \d+(\.\d)?% of AnT heart rate \(limit 10%\)/.test(x)));
  assert.equal(kinds(buildAdvice(deficient,TODAY)).includes('ads-within'),false);
  const within=withRuns(steady('a','2026-11-20',4.2,160),entry('t','2026-11-24',antTest(),'quality'));
  assert.ok(kinds(buildAdvice(within,TODAY)).includes('ads-within'));
  const check=withRuns(steady('a','2026-11-20',4.2,169),entry('t','2026-11-24',antTest(),'quality'));
  assert.equal(buildAdvice(check,TODAY).items.find(i=>i.kind==='ant-test')?.title,'Repeat your AnT test');
  const unclear=withRuns(steady('a','2026-11-20',1.5,140),entry('t','2026-11-24',antTest(),'quality'));
  assert.equal(kinds(buildAdvice(unclear,TODAY)).some(k=>k.startsWith('ads-')),false,'a lower-bound AeT cannot confirm or clear ADS');
});

test('easy-run limit: default Zone 2 limit is low confidence, a measured AeT is high confidence and uses average heart rate',()=>{
  const hot=n=>Array.from({length:n},(_,i)=>entry('r'+i,addDays('2026-11-20',i*3),easyRun(1,152,35),'easy'));   // 35 min: too short to count as an AeT reading
  const state=withRuns(...hot(3));
  const cap=buildAdvice(state,TODAY).items.find(i=>i.kind==='easy-cap');
  assert.ok(cap,JSON.stringify(kinds(buildAdvice(state,TODAY))));
  assert.equal(cap.confidence,'low');assert.equal(cap.target.hr,Math.round(190*ADVICE_RULES.easyCapFrac));
  assert.match(cap.evidence.at(-1),/No AeT reading yet/);
  assert.equal(cap.action.type,'note');assert.match(cap.action.note,/keep heart rate under 133 bpm/);
  const ok=withRuns(...[0,1,2].map(i=>entry('r'+i,addDays('2026-11-20',i*3),easyRun(1,120,35),'easy')));
  assert.equal(kinds(buildAdvice(ok,TODAY)).includes('easy-cap'),false);
  const exact=withRuns(steady('e','2026-11-15',4.2,140),...hot(3));
  const measured=buildAdvice(exact,TODAY).items.find(i=>i.kind==='easy-cap');
  assert.equal(measured.confidence,'high');assert.ok(Math.abs(measured.target.hr-140)<=6);
  assert.match(measured.evidence[0],/easy runs averaged above \d+ bpm/);
  assert.equal(measured.priority<buildAdvice(exact,TODAY).items.find(i=>i.kind==='ant-test').priority,true);
  const applied=applyAdvice(state,'easy-cap',TODAY);
  assert.equal(applied.ok,true);assert.equal(validateBackup(state),null);
  assert.match(state.dayEdits[applied.date].note,/Slow down or walk/);
  assert.equal(state.advice.accepted[0].zoneShare>0,true);
});

test('dismissals snooze advice: 7 days first, 21 after a second no; safety advice cannot be snoozed',()=>{
  const state=withRuns(steady('a','2026-11-28',2,140));
  dismissAdvice(state,'aet-test',TODAY);
  assert.equal(state.advice.dismissed['aet-test'].until,'2026-12-08');
  assert.equal(kinds(buildAdvice(state,'2026-12-07')).includes('aet-test'),false);
  assert.equal(kinds(buildAdvice(state,'2026-12-09')).includes('aet-test'),true);
  dismissAdvice(state,'aet-test','2026-12-09');
  assert.equal(state.advice.dismissed['aet-test'].until,'2026-12-30');assert.equal(state.advice.dismissed['aet-test'].count,2);
  assert.equal(validateBackup(state),null);
  const pain=withRuns(steady('a','2026-11-28',2));pain.extraLogs.a.pain=3;dismissAdvice(pain,'pain',TODAY);
  assert.equal(buildAdvice(pain,TODAY).items[0].kind,'pain');
});

test('results of earlier advice: AeT result, a run that did not count, a missed day, AnT and easy-run limit',()=>{
  const accept=(state,kind,sessionDate,extra={})=>{state.advice={dismissed:{},accepted:[{kind,date:TODAY,sessionDate,...extra}]};return state;};
  const exact=accept(withRuns(steady('a','2026-12-03',4.2,146)),'aet-test','2026-12-03');
  assert.match(followUps(exact,'2026-12-04')[0].text,/^Result of your AeT run on 2026-12-03: drift \d\.\d% from 14\d bpm\. AeT is about this heart rate\.$/);
  assert.equal(followUps(exact,'2026-12-04')[0].status,'done');
  const above=accept(withRuns(steady('a','2026-12-03',8,146)),'aet-test','2026-12-03');
  assert.match(followUps(above,'2026-12-04')[0].text,/above AeT/);
  const atLeast=accept(withRuns(steady('a','2026-12-03',1,146)),'aet-test','2026-12-03');
  assert.match(followUps(atLeast,'2026-12-04')[0].text,/AeT is at least this heart rate/);
  const short=accept(withRuns(entry('a','2026-12-03',easyRun(2,140,35),'easy')),'aet-test','2026-12-03');
  assert.match(followUps(short,'2026-12-04')[0].text,/did not count as an AeT test/);
  const none=accept(withRuns(),'aet-test','2026-12-03');
  assert.equal(followUps(none,'2026-12-04')[0].status,'pending');
  assert.equal(followUps(none,'2026-12-07')[0].status,'missed');assert.match(followUps(none,'2026-12-07')[0].text,/No matching run was imported by 2026-12-06/);
  const ant=accept(withRuns(entry('t','2026-12-03',antTest(),'quality')),'ant-test','2026-12-03');
  assert.match(followUps(ant,'2026-12-04')[0].text,/Result of your AnT test on 2026-12-03: average heart rate 17\d bpm over 30 minutes/);
  const failed=accept(withRuns(entry('t','2026-12-03',pointsFor('tempo'),'quality',182)),'ant-test','2026-12-03');
  assert.match(followUps(failed,'2026-12-04')[0].text,/did not count as an AnT test/);
  const cap=accept(withRuns(steady('a','2026-12-03',1,128)),'easy-cap','2026-12-03',{zoneShare:.9});
  assert.match(followUps(cap,'2026-12-04')[0].text,/Easy runs since: 1\. Average time above Zone 2: \d+% \(before: 90%\)/);
  assert.equal(followUps(accept(withRuns(),'easy-cap','2026-12-03'),'2026-12-04')[0].status,'pending');
  assert.deepEqual(followUps(accept(withRuns(),'aet-test','2026-10-01',{date:'2026-10-01'}),'2026-12-04'),[],'old advice is not reported');
});

test('stored advice is validated in backups',()=>{
  assert.equal(validateAdviceState(undefined),null);
  assert.equal(validateAdviceState({dismissed:{'aet-test':{count:1,until:'2026-12-08'}},accepted:[{kind:'aet-test',date:TODAY,sessionDate:'2026-12-03',hr:146,zoneShare:.5}]}),null);
  for(const bad of ['x',{dismissed:{evil:{count:1,until:'2026-12-08'}}},{dismissed:{'aet-test':{count:0,until:'2026-12-08'}}},{dismissed:{'aet-test':{count:1,until:'soon'}}},
    {accepted:[{kind:'aet-test',date:'bad'}]},{accepted:[{kind:'nope',date:TODAY}]},{accepted:[{kind:'aet-test',date:TODAY,hr:'<b>'}]},{accepted:Array.from({length:31},()=>({kind:'aet-test',date:TODAY}))}])
    assert.ok(validateAdviceState(bad),JSON.stringify(bad));
  const state=journal();state.advice={dismissed:{},accepted:[{kind:'aet-test',date:TODAY,hr:'x'}]};
  assert.match(validateBackup(state),/Invalid accepted advice/);
});

test('the advice card: one main item with evidence and buttons, escaped, with Vietnamese for every message',()=>{
  const short=d=>d.slice(5);
  const state=withRuns(entry('w','2026-11-28',easyRun(2,138,45),'easy'));state.extraLogs.w.importedActivity.analysis.effort.efficiency.drift.breakSec=90;
  const advice=buildAdvice(state,TODAY),card=adviceMarkup(advice,{short});
  assert.match(card,/Coach advice/);assert.match(card,/Measure your AeT with a steady run/);
  assert.match(card,/data-action="advice-accept" data-kind="aet-test">Add to my calendar · 12-0\d/);
  assert.match(card,/data-action="advice-dismiss" data-kind="aet-test">Not now/);assert.match(card,/How to do it/);assert.match(card,/Confidence: high/);
  assert.equal(adviceMarkup({items:[],followUps:[]},{short}),'');
  const pain=buildAdvice(Object.assign(withRuns(steady('a','2026-11-28',2)),{}),TODAY);
  const evil={items:[{kind:'pain"><script>',priority:1,title:'<img src=x>',body:'<b>x</b>',evidence:['<i>'],steps:['<u>'],confidence:'high',action:null}],followUps:[{kind:'aet-test',status:'done',text:'<svg onload=1>'}]};
  const html=adviceMarkup(evil,{short});
  assert.doesNotMatch(html,/<img|<script|<b>|<i>|<u>|<svg/);
  assert.doesNotMatch(adviceMarkup({items:[{kind:'pain',title:'t',body:'b',evidence:[],steps:[],confidence:'high',action:null}],followUps:[]},{short}),/advice-dismiss/,'safety advice has no snooze');
  assert.ok(pain.items.length>0);

  const scenarios=[state,withRuns(steady('a','2026-11-28',2)),(()=>{const p=withRuns(steady('a','2026-11-28',2));p.extraLogs.a.pain=4;return p;})(),
      (()=>{const p=withRuns(steady('a','2026-11-28',2));p.checkins[TODAY]={fatigue:4};return p;})(),journal(),
      (()=>{const p=withRuns(steady('a','2026-11-28',2));delete p.profile.maxHr;return p;})(),
      withRuns(steady('a','2026-11-26',1.5,140)),withRuns(steady('a','2026-11-26',8,146)),withRuns(steady('a','2026-11-26',4.2,140)),
      withRuns(steady('a','2026-11-20',4.2,140),entry('t','2026-11-25',antTest(),'quality')),
      withRuns(steady('a','2026-11-20',4.2,160),entry('t','2026-11-24',antTest(),'quality')),
      withRuns(steady('a','2026-11-20',4.2,169),entry('t','2026-11-24',antTest(),'quality')),
      withRuns(steady('e','2026-11-15',4.2,140),...[0,1,2].map(i=>entry('r'+i,addDays('2026-11-20',i*3),easyRun(1,152,35),'easy'))),
      withRuns(...[0,1,2].map(i=>entry('r'+i,addDays('2026-11-20',i*3),easyRun(1,152,35),'easy'))),
      (()=>{const p=withRuns(steady('a','2026-11-20',2));return p;})()];
    const results=[];
    for(const s of scenarios)for(const item of buildAdvice(s,TODAY).items){
      results.push(item.title,item.body,...item.evidence,...item.steps);
      if(item.action)results.push(item.action.note,...item.action.sessions.map(x=>x.title).filter(Boolean));
    }
    const done=(state,kind,extra)=>{state.advice={dismissed:{},accepted:[{kind,date:TODAY,sessionDate:'2026-12-03',...extra}]};return followUps(state,'2026-12-04').map(f=>f.text);};
    results.push(...done(withRuns(steady('a','2026-12-03',4.2,146)),'aet-test'),...done(withRuns(steady('a','2026-12-03',8,146)),'aet-test'),
      ...done(withRuns(steady('a','2026-12-03',1,146)),'aet-test'),...done(withRuns(entry('a','2026-12-03',easyRun(2,140,35),'easy')),'aet-test'),
      ...done(withRuns(),'aet-test'),...followUps(Object.assign(withRuns(),{advice:{accepted:[{kind:'aet-test',date:TODAY,sessionDate:'2026-12-03'}]}}),'2026-12-07').map(f=>f.text),
      ...done(withRuns(entry('t','2026-12-03',antTest(),'quality')),'ant-test'),...done(withRuns(entry('t','2026-12-03',pointsFor('tempo'),'quality',182)),'ant-test'),
      ...done(withRuns(steady('a','2026-12-03',1,128)),'easy-cap',{zoneShare:.9}),...done(withRuns(),'easy-cap'));
  useLanguage('vi');
  try {
    const missing=[...new Set(results)].filter(message=>t(message)===message);
    assert.deepEqual(missing,[],'every advice message needs a Vietnamese translation');
    const viCard=adviceMarkup(buildAdvice(state,TODAY),{short});
    assert.match(viCard,/Lời khuyên/);assert.match(viCard,/Thêm vào lịch/);assert.match(viCard,/Để sau/);assert.doesNotMatch(viCard,/Coach advice|Not now|How to do it/);
  } finally { useLanguage('en'); }
});
