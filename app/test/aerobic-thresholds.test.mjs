import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState} from '../dist/engine.mjs';
import {analyzeTrack,compactAnalysis} from '../dist/track-analysis.mjs';
import {evaluateActivity} from '../dist/activity-evaluation.mjs';
import {evaluationMarkup} from '../dist/evaluation-view.mjs';
import {aetReading,antReading,adsStatus,aerobicProfile,AET_RULES} from '../dist/aerobic-profile.mjs';
import {aerobicProfileMarkup} from '../dist/aerobic-view.mjs';
import {validateActivityDetails} from '../dist/activity-backup.mjs';
import {useLanguage,t} from '../dist/i18n.mjs?v=0.12.0';
import {pointsFor,longRecording} from './fixtures/track-helpers.mjs';
import {HR_MAX,antTest,easyRun,analysis,entry,journal} from './fixtures/threshold-helpers.mjs';

test('a 30-minute continuous flat effort is read as the AnT test and marks the session as tempo',()=>{
  const an=analysis(antTest());
  assert.equal(an.anT.valid,true);
  assert.equal(an.anT.startMin,15);
  assert.ok(an.anT.avgHr>=168&&an.anT.avgHr<=173,`avg ${an.anT.avgHr}`);
  assert.ok(an.anT.last20Hr>an.anT.avgHr&&an.anT.last10Hr>an.anT.last20Hr,'effort rises through the test');
  assert.ok(an.anT.paceChangePct<0,'negative split');
  assert.equal(an.kind,'tempo');
  assert.match(an.why,/30-minute uninterrupted effort from minute 15/);
  assert.equal(compactAnalysis(an).anT.valid,true);
  assert.ok(Buffer.byteLength(JSON.stringify(compactAnalysis(an)))<=8192);
});

test('walking in the middle, a hill, erratic pace or a low effort all stop it being an AnT test',()=>{
  const walk=analysis(antTest((i,m)=>m>28&&m<28.5?{speed:1.0,cad:60}:{}));
  assert.equal(walk.anT.valid,false);
  assert.match(walk.anT.reason,/longest uninterrupted running stretch was \d+ min/);
  const hill=analysis(antTest((i,m)=>({ele:20+(m-15)*3})));
  assert.equal(hill.anT.valid,false);assert.match(hill.anT.reason,/climbs \d+ m per km/);
  const erratic=analysis(antTest((i,m)=>({speed:Math.floor(m)%2?4.2:2.4})));
  assert.equal(erratic.anT.valid,false);assert.match(erratic.anT.reason,/Pace varied too much/);
  const easy=analysis(antTest(()=>({}),{testHr:[140,150]}));
  assert.equal(easy.anT.valid,false);assert.match(easy.anT.reason,/near-maximal sustained effort/);
  assert.notEqual(easy.kind,'tempo');
  const noMax=analyzeTrack(antTest(),{hrMax:null,longMinutes:60});
  assert.equal(noMax.anT.valid,false);assert.match(noMax.anT.reason,/max heart rate in Profile/);
  const trail=analyzeTrack(antTest(),{hrMax:HR_MAX,context:'trail',longMinutes:60});
  assert.equal(trail.anT,null,'trail is never an AnT test');
});

test('the real tempo recording has walking breaks, so it is not an AnT test and gives no AnT or ADS',()=>{
  const e=entry('t','2026-12-01',pointsFor('tempo'),'quality',182);
  assert.equal(e.an.anT.valid,false);
  assert.match(e.an.anT.reason,/longest uninterrupted running stretch was 20 min/);
  assert.equal(antReading(e.log,'quality'),null);
  const evaluation=evaluateActivity(journal(),{id:e.id,date:e.date,log:e.log});
  assert.equal(evaluation.sections.some(s=>['threshold','ads'].includes(s.id)),false);
  assert.match(evaluation.notAssessed.find(n=>n.id==='threshold').reason,/without walking breaks/);
  assert.equal(analysis(pointsFor('interval'),182).anT,null);
});

test('drift reading: under 3.5% is at least, 3.5–5% is exactly, over 5% is above AeT',()=>{
  const read=drift=>aetReading(entry('e','2026-11-20',easyRun(drift),'easy').log,'easy');
  const low=read(1.5),exact=read(4.2),high=read(8);
  assert.equal(low.eligible,true);assert.equal(low.kind,'atLeast');
  assert.equal(exact.kind,'exact');assert.equal(high.kind,'above');
  assert.ok(low.minutes>=AET_RULES.minMinutes&&low.minutes<=AET_RULES.maxMinutes);
  assert.ok(Math.abs(exact.hr-138)<=3,`start hr ${exact.hr}`);
  assert.equal(aetReading(entry('e','2026-11-20',easyRun(2),'quality').log,'quality'),null,'quality sessions give no AeT');
});

test('drift readings are withheld when too short, too long, broken by walking or above 92% of max',()=>{
  const short=aetReading(entry('s','2026-11-20',easyRun(2,138,40),'easy').log,'easy');
  assert.equal(short.eligible,false);assert.match(short.reason,/needs at least 40 min after warm-up/);
  const long=aetReading(entry('l','2026-11-20',easyRun(7,138,100),'long').log,'long');
  assert.equal(long.eligible,false);assert.match(long.reason,/endurance, not AeT/);
  const broken=longRecording(58*60,i=>({speed:i>1800&&i<1830?1.0:2.6,cad:i>1800&&i<1830?60:84,hr:138,ele:20}));
  const walked=aetReading(entry('w','2026-11-20',broken,'easy').log,'easy');
  assert.equal(walked.eligible,false);assert.match(walked.reason,/walking break of \d+ s/);
  const hot=aetReading(entry('h','2026-11-20',easyRun(2,178),'easy').log,'easy');
  assert.equal(hot.eligible,false);assert.match(hot.reason,/above 92% of your max heart rate/);
  const real=aetReading(entry('r','2026-11-20',pointsFor('easy'),'easy',182).log,'easy');
  assert.equal(real.eligible,false,'the real easy run has only about 31 min of steady running');
});

test('ADS: gap is (AnT − AeT) / AnT; a lower-bound AeT cannot confirm deficiency',()=>{
  const ant={hr:170};
  assert.deepEqual(adsStatus({hr:153,kind:'exact'},ant),{state:'within',gapPct:10,gapMinPct:10});
  assert.equal(adsStatus({hr:150,kind:'exact'},ant).state,'deficient');
  assert.equal(adsStatus({hr:150,kind:'atLeast',ceilingHr:null},ant).state,'unclear');
  assert.equal(adsStatus({hr:150,kind:'atLeast',ceilingHr:152},ant).state,'deficient','even the best case is over 10%');
  assert.equal(adsStatus({hr:150,kind:'atLeast',ceilingHr:162},ant).state,'unclear');
  assert.equal(adsStatus({hr:160,kind:'atLeast',ceilingHr:null},ant).state,'within','the worst case is already within 10%');
  assert.equal(adsStatus({hr:171,kind:'exact'},ant).state,'check');
  assert.equal(adsStatus(null,ant),null);assert.equal(adsStatus({hr:150,kind:'exact'},null),null);
});

test('profile: highest passing heart rate sets AeT, a failing run above it sets the ceiling, old and Strava data are ignored',()=>{
  const a=entry('a','2026-11-10',easyRun(2,134),'easy'),b=entry('b','2026-11-20',easyRun(4.2,140),'easy'),
    c=entry('c','2026-11-25',easyRun(8,148),'easy'),old=entry('o','2026-08-01',easyRun(1,150),'easy'),
    test1=entry('t','2026-12-01',antTest(),'quality');
  const strava={...entry('s','2026-12-02',easyRun(1,160),'easy')};strava.log.origin='strava';
  const state=journal(a,b,c,old,test1,strava);
  const p=aerobicProfile(state,'2026-12-05');
  assert.equal(p.aet.kind,'exact');assert.ok(Math.abs(p.aet.hr-140)<=6,`aet ${p.aet.hr}`);
  assert.ok(Math.abs(p.aet.ceilingHr-148)<=8,`ceiling ${p.aet.ceilingHr}`);
  assert.equal(p.aet.readings,2);
  assert.equal(p.ant.date,'2026-12-01');
  assert.equal(p.ads.state,'deficient');
  assert.equal(p.aetReadings.some(r=>r.id==='o'||r.id==='s'),false,'old window excluded for AeT, Strava never used');
  assert.equal(aerobicProfile(state,'2027-04-15').ant,null,'AnT older than 120 days is dropped');
  const only=aerobicProfile(journal(c),'2026-12-05');
  assert.equal(only.aet.kind,'below');assert.equal(only.aet.hr,null);assert.equal(only.ads,null);
  const confirmedEasy=entry('t2','2026-12-01',antTest(),'easy');
  assert.equal(aerobicProfile(journal(confirmedEasy),'2026-12-05').ant,null,'a run you labelled easy is not used as AnT');
});

test('evaluation reports AeT after an easy run and AnT with the 10% check after a test, within the size budget',()=>{
  const easy=entry('e','2026-11-20',easyRun(4.2,140),'easy'),test1=entry('t','2026-12-01',antTest(),'quality');
  const alone=evaluateActivity(journal(),{id:easy.id,date:easy.date,log:easy.log});
  const aetText=alone.sections.find(s=>s.id==='threshold').statements[0].text;
  assert.match(aetText,/aerobic threshold \(AeT\) is about 1[34]\d bpm/);
  assert.match(alone.notAssessed.find(n=>n.id==='ads').reason,/needs an AnT test from the last 120 days/);
  const withBoth=evaluateActivity(journal(easy),{id:test1.id,date:test1.date,log:test1.log});
  assert.match(withBoth.sections.find(s=>s.id==='threshold').statements[0].text,/^AnT test: average heart rate 17\d bpm over 30 min/);
  const ads=withBoth.sections.find(s=>s.id==='ads').statements[0];
  assert.match(ads.text,/above the 10% limit.*aerobic deficiency \(ADS\)/);
  assert.equal(ads.inputs.state,'deficient');
  assert.ok(withBoth.sections.every(s=>s.statements.every(x=>Object.keys(x.inputs).length)));
  assert.ok(Buffer.byteLength(JSON.stringify(withBoth))<=2048);
  assert.match(evaluationMarkup(withBoth),/Thresholds \(AeT \/ AnT\)/);
  const fast=evaluateActivity(journal(),{id:'f',date:'2026-12-01',log:entry('f','2026-12-01',antTest(()=>({}),{speed:[3.6,3.0]}),'quality').log});
  assert.match(fast.sections.find(s=>s.id==='threshold').statements[1].text,/slower than the first half/);
});

test('trail activities and Strava records never produce thresholds',()=>{
  const easy=entry('e','2026-11-20',easyRun(2),'easy');
  assert.equal(evaluateActivity(journal(),{id:'e',date:easy.date,log:{...easy.log,sport:'trail'}}).sections.some(s=>s.id==='threshold'),false);
  assert.equal(evaluateActivity(journal(),{id:'e',date:easy.date,log:{...easy.log,origin:'strava'}}),null);
});

test('backups validate the new drift and AnT fields',()=>{
  const e=entry('t','2026-12-01',antTest(),'quality'),date=e.date;
  assert.equal(validateActivityDetails(e.log,date),null);
  const bad=patch=>validateActivityDetails({...e.log,importedActivity:{analysis:{...e.log.importedActivity.analysis,...patch}}},date);
  assert.match(bad({anT:{valid:'yes'}}),/anaerobic threshold/);
  assert.match(bad({anT:{valid:true,avgHr:'<img>'}}),/anaerobic threshold/);
  assert.match(bad({effort:{...e.log.importedActivity.analysis.effort,efficiency:{ef:1,driftPct:1,drift:{startHr:'x'}}}}),/heart-rate drift/);
});

test('the Progress card explains each state, escapes stored text and has Vietnamese for every message',()=>{
  const num=n=>String(Math.round(n*10)/10),short=d=>d.slice(5);
  const empty=aerobicProfileMarkup(aerobicProfile(journal(),'2026-12-05'),{num,short});
  assert.match(empty,/No AeT or AnT reading yet/);
  const state=journal(entry('b','2026-11-20',easyRun(4.2,140),'easy'),entry('t','2026-12-01',antTest(),'quality'));
  const card=aerobicProfileMarkup(aerobicProfile(state,'2026-12-05'),{num,short});
  assert.match(card,/AeT heart rate<\/small><strong>1[34]\d bpm/);
  assert.match(card,/AnT heart rate<\/small><strong>17\d bpm/);
  assert.match(card,/aerobic deficiency \(ADS\)/);
  assert.match(card,/Recent steady-run readings/);
  const evil={aet:{hr:140,kind:'exact',ceilingHr:null,paceSecPerKm:'<b>'},ant:null,ads:null,aetReadings:[{date:'<i>',startHr:'<u>',driftPct:1,minutes:50,kind:'exact'}]};
  assert.doesNotMatch(aerobicProfileMarkup(evil,{num,short}),/<(?:b|i|u)>/);

  useLanguage('vi');
  try {
    const profile=aerobicProfile(state,'2026-12-05');
    const messages=[
      ...evaluateActivity(journal(),{id:'e',date:'2026-11-20',log:entry('e','2026-11-20',easyRun(4.2,140),'easy').log}).sections.flatMap(s=>s.statements.map(x=>x.text)),
      ...evaluateActivity(journal(),{id:'e',date:'2026-11-20',log:entry('e','2026-11-20',easyRun(4.2,140),'easy').log}).notAssessed.map(x=>x.reason),
      ...evaluateActivity(state,{id:'x',date:'2026-12-01',log:state.extraLogs.t}).sections.flatMap(s=>s.statements.map(x=>x.text)),
      ...[analysis(antTest(()=>({}),{testHr:[140,150]})).anT.reason,analysis(pointsFor('tempo'),182).anT.reason,analysis(antTest((i,m)=>({ele:20+(m-15)*3}))).anT.reason,
        analysis(antTest((i,m)=>({speed:Math.floor(m)%2?4.2:2.4}))).anT.reason,analyzeTrack(antTest(),{hrMax:null}).anT.reason,analysis(antTest()).why],
      ...['short','long','walk','hot'].map((k,i)=>aetReading(entry('r','2026-11-20',[easyRun(2,138,40),easyRun(7,138,100),longRecording(58*60,j=>({speed:j>1800&&j<1830?1:2.6,cad:84,hr:138,ele:20})),easyRun(2,178)][i],i===1?'long':'easy').log,i===1?'long':'easy').reason)
    ];
    for(const message of messages)assert.notEqual(t(message),message,message);
    const viCard=aerobicProfileMarkup(profile,{num,short});
    assert.match(viCard,/Ngưỡng hiếu khí và yếm khí/);
    assert.match(viCard,/thiếu hụt hiếu khí \(ADS\)/);
    assert.doesNotMatch(viCard,/AeT heart rate|Recent steady-run readings|aerobic deficiency/);
    assert.match(aerobicProfileMarkup(aerobicProfile(journal(),'2026-12-05'),{num,short}),/Chưa có kết quả AeT hoặc AnT/);
  } finally { useLanguage('en'); }
});
