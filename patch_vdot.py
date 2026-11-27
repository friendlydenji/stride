from pathlib import Path
p=Path('app/dist/vdot.mjs');s=p.read_text().replace("import {activityEntries} from './records.mjs?v=0.8.1';", "import {activityEntries} from './records.mjs?v=0.8.1';\nimport {empiricalRacePrediction,RACE_MODEL_VERSION} from './race-population.mjs?v=0.9';")
s=s.replace("daniels-gilbert-1 + personal-conversion-1", "daniels-gilbert-1 + race-volume-residual-1 + personal-conversion-1")
insert='''export function runningVolumeFor(state,date){
 const records=activityEntries(state).filter(x=>x.date<date&&dayDifference(x.date,date)<=28),known=new Set();let distance=0,complete=true;
 for(const {date:day,log} of records){if(log.origin==='strava'||log.origin==='strava_api'){complete=false;continue;}known.add(day);if(log.type==='run'){if(!finite(log.distance)||log.distance<0)complete=false;else distance+=log.distance;}}
 for(let i=1;i<=28;i++){const day=new Date(Date.parse(date+'T12:00:00Z')-i*86400000).toISOString().slice(0,10),next=new Date(Date.parse(day+'T12:00:00Z')+86400000).toISOString().slice(0,10);if(state.restDays?.[day]===true||state.checkins?.[next]?.previousActivity==='rest')known.add(day);}
 if(complete&&known.size===28)return {weeklyKm:distance/4,source:'28 days of recorded activities and confirmed rest',days:28};
 return {weeklyKm:finite(state.profile?.weeklyKm)?state.profile.weeklyKm:null,source:'Current weekly volume entered in your profile',days:known.size};
}
function raceEstimate(state,date,fitness,goal){
 const distance=GOAL_DISTANCES[goal],score=fitness.vdot??fitness.paceAnchorVdot,raw=timeForDistance(score,distance),volume=runningVolumeFor(state,date),empirical=empiricalRacePrediction({goal,sourceKm:fitness.benchmark?.distanceKm,sourceMinutes:fitness.benchmark?.timeMinutes,weeklyKm:volume.weeklyKm,rawMinutes:raw,provisional:fitness.provisional});
 const ratio=fitness.benchmark?distance/fitness.benchmark.distanceKm:1,personal=fitness.calibration.enabled;
 const correction=personal?clamp(Math.exp(fitness.calibration.beta*Math.log(ratio)),.85,1.20):empirical.factor;
 return {raw,timeMinutes:raw*correction,correction,volume,empirical:{...empirical,used:empirical.applied&&!personal},personal,method:personal?'Validated personal distance conversion':empirical.applied?'Race + weekly-volume forecast':'Current equivalent performance'};
}
'''
s=s.replace('export function trainingPaces(state,date){',insert+'\nexport function trainingPaces(state,date){')
s=s.replace("const zones={easy:range", "const marathon=raceEstimate(state,date,fitness,'fm');\n const zones={easy:range")
s=s.replace("marathon:around(timeForDistance(score,42.195)/42.195)","marathon:{...around(marathon.timeMinutes/42.195),method:marathon.method,reason:marathon.empirical.used?'Marathon pace uses the race + weekly-volume forecast. It is an estimate of race pace, not a target for easy runs.':fitness.reason}")
s=s.replace("const raw=timeForDistance(score,distanceKm),ratio=fitness.benchmark?distanceKm/fitness.benchmark.distanceKm:1,correction=fitness.calibration.enabled?clamp(Math.exp(fitness.calibration.beta*Math.log(ratio)),.85,1.20):1,timeMinutes=raw*correction;", "const estimate=raceEstimate(state,date,fitness,goal),raw=estimate.raw,correction=estimate.correction,timeMinutes=estimate.timeMinutes;")
s=s.replace("rangeMinutes:[timeMinutes*(1-spread),timeMinutes*(1+spread)]", "rangeMinutes:estimate.empirical.used?estimate.empirical.rangeMinutes:[timeMinutes*(1-spread),timeMinutes*(1+spread)]")
s=s.replace("rangeLabel:'Illustrative planning range, not a statistical confidence interval',forecastType:'Current equivalent performance'", "rangeLabel:estimate.empirical.used?'Empirical survey range: about 76% HM / 79% marathon coverage in independent runners; not an individual guarantee':'Illustrative planning range, not a statistical confidence interval',forecastType:estimate.method,empirical:estimate.empirical,volume:estimate.volume,modelVersion:RACE_MODEL_VERSION")
s=s.replace("fitness.reason+' ')+'This is current equivalent performance", "fitness.reason+' ')+(estimate.empirical.used?`Uses ${Math.round(estimate.volume.weeklyKm*10)/10} km/week from: ${estimate.volume.source}. `:'')+'This is current equivalent performance")
p.write_text(s)
p=Path('app/dist/engine.mjs');s=p.read_text().replace("paceReason:zones?.reason||", "paceReason:zones?.[zone]?.reason||zones?.reason||");p.write_text(s)
p=Path('app/dist/app.mjs');s=p.read_text().replace("<p>${esc(f.reason||p.reason||'Add a recent benchmark for a stronger estimate.')}</p>", "<p>${esc(f.reason||p.reason||'Add a recent benchmark for a stronger estimate.')}</p>${f.empirical?.used?`<p class=\"prescription-note\"><strong>Race + volume model</strong> · Independent-runner average error: ${num(f.empirical.test.improved.mae)} min; pure VDOT ${num(f.empirical.test.vdot.mae)} min. ${esc(f.rangeLabel)}.</p>`:''}")
s=s.replace("forecastType:'Current equivalent performance'", "forecastType:'Current equivalent performance'")
p.write_text(s)
