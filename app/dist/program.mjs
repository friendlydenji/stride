import {foundationWeeks,isTrailGoal,MAX_TRAIL_SESSION_MINUTES,MAX_TRAIL_WEEKS,TRAIL_BASE_REQUIRED,TRAIL_GOALS,trailBaseValid,trailWeekTargets} from './foundation.mjs?v=0.12.0';
import {flexibleProgram,validateSchedule} from './calendar-plan.mjs?v=0.12.0';
// A fixed, inspectable 16-week baseline. Reviews never write into this template.
export const PROGRAM_VERSION='hybrid-16-v1';
export const PHASES=[
  {name:'Foundation',goal:'Build consistency and stable movement technique.'},
  {name:'Build volume',goal:'Build sets and add one quality run when the running foundation is established.'},
  {name:'Develop capacity',goal:'Extend endurance, quality work and isometric holds.'},
  {name:'Peak and review',goal:'Reach the planned peak, then reduce load and review.'}
];
// These are app design parameters, not a validated clinical prescription.
const FACTORS=[.90,.96,1.03,.78,1.08,1.14,1.21,.91,1.25,1.32,1.40,1.05,1.44,1.50,1.57,1.10];
const SETS=[2,2,2,1,3,3,3,2,3,3,3,2,3,3,3,2];
const REPS=[6,8,10,6,6,8,10,6,8,9,10,6,9,10,12,8];
const HOLDS=[15,20,25,15,20,25,30,20,25,30,35,20,30,35,40,25];
const RPE=[5,5,6,4,6,6,7,5,7,7,8,5,7,8,8,5];
const QUALITY={4:{kind:'tempo',reps:2,work:4,recovery:2},5:{kind:'interval',reps:6,work:1,recovery:2},6:{kind:'tempo',reps:2,work:6,recovery:2},8:{kind:'tempo',reps:3,work:5,recovery:2},9:{kind:'interval',reps:5,work:2,recovery:2},10:{kind:'tempo',reps:2,work:10,recovery:3},12:{kind:'interval',reps:6,work:2,recovery:2},13:{kind:'tempo',reps:3,work:8,recovery:2},14:{kind:'interval',reps:5,work:3,recovery:2}};
export const PROGRAM_EXERCISES=[
  {id:'wall-push',name:'Push-up at your current level',en:'Push-up',kind:'strength',area:'Chest · triceps'},
  {id:'band-row',name:'Seated band row',en:'Seated band row',kind:'strength',area:'Back · biceps'},
  {id:'prone-w',name:'Prone W raise',en:'Prone W raise',kind:'strength',area:'Upper back · shoulders'},
  {id:'squat',name:'Chair squat',en:'Chair squat',kind:'strength',area:'Quads · glutes',lower:true},
  {id:'hinge',name:'Controlled hip hinge',en:'Bodyweight hip hinge',kind:'strength',area:'Glutes · hamstrings',lower:true},
  {id:'bridge',name:'Glute bridge',en:'Glute bridge',kind:'strength',area:'Glutes',lower:true},
  {id:'split',name:'Supported split squat',en:'Supported split squat',kind:'strength',area:'Quads · glutes',lower:true,unilateral:true},
  {id:'calf',name:'Bilateral calf raise',en:'Calf raise',kind:'strength',area:'Calves',lower:true},
  {id:'deadbug',name:'Heel-tap dead bug',en:'Heel-tap dead bug',kind:'strength',area:'Core',lower:true,unilateral:true},
  {id:'scapular',name:'Wall scapular push-up',en:'Wall scapular push-up',kind:'strength',area:'Shoulders · scapulae'},
  {id:'brace',name:'Abdominal brace',en:'Abdominal brace',kind:'iso',area:'Core'},
  {id:'hollow',name:'Tucked hollow hold',en:'Tucked hollow hold',kind:'iso',area:'Core',lower:true},
  {id:'side',name:'Side plank at your current level',en:'Side plank',kind:'iso',area:'Lateral core',lower:true,unilateral:true},
  {id:'palm',name:'Palm press hold',en:'Palm press hold',kind:'iso',area:'Chest · arms'},
  {id:'calf-hold',name:'Calf hold',en:'Calf hold',kind:'iso',area:'Calves · ankles',lower:true},
  {id:'wall-sit',name:'Wall sit',en:'Wall sit',kind:'iso',area:'Quads · glutes',lower:true}
];
export function strengthItems(profile,dose,variant='A',lowerHold=false,reduced=false){
  const pull=profile.band?'band-row':'prone-w';
  const support=variant==='S',goalPlan=!!profile.plan;
  const ids=support?['squat','hinge','bridge','calf','deadbug','calf-hold']:goalPlan&&variant==='C'?['wall-push',pull,'hinge','calf','side','brace']:lowerHold?['wall-push',pull,'scapular','brace','palm']:variant==='B'?['wall-push',pull,'split','bridge','scapular','side','brace','wall-sit']:variant==='C'?['prone-w','scapular','brace','hollow','side','palm']:['wall-push',pull,'squat','hinge','bridge','calf','deadbug','calf-hold'];
  return ids.map(id=>{
    const e={...PROGRAM_EXERCISES.find(e=>e.id===id)};
    if(id==='wall-push')e.name=profile.pushupVariant==='floor'?'Floor push-up':profile.pushupVariant==='incline'?'Incline push-up': 'Wall push-up';
    const baseSets=support?Math.min(2,dose.sets):variant==='C'?dose.accessorySets:dose.sets,sets=reduced?Math.max(1,baseSets-1):baseSets;
    const reps=reduced?Math.max(4,dose.reps-2):dose.reps,holdSeconds=reduced?Math.max(10,Math.round(dose.holdSeconds*.7)):dose.holdSeconds;
    const restSeconds=e.kind==='iso'?60:dose.rpe>=7?90:75;
    return {...e,sets,reps,holdSeconds,restSeconds,dose:e.kind==='iso'?`${sets} × ${holdSeconds} sec${e.unilateral?' / side':''}`:`${sets} × ${reps} reps${e.unilateral?' / side':''}`};
  });
}
export function strengthMinutes(items,variant='A'){
  const warm=['C','S'].includes(variant)?4:6,cool=['C','S'].includes(variant)?3:4;
  const seconds=items.reduce((sum,e)=>sum+e.sets*(e.kind==='iso'?e.holdSeconds:e.reps*3)*(e.unilateral?2:1)+Math.max(0,e.sets-1)*e.restSeconds+30,0);
  return Math.ceil(warm+cool+seconds/60);
}
function freezeTree(value){if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.values(value).forEach(freezeTree);Object.freeze(value);}return value;}
export function buildLegacyProgram(profile,start){
  const baseline={pace:profile.pace||8,weeklyKm:profile.weeklyKm||0,weeklyRuns:profile.weeklyRuns===2?2:3,experience:profile.experience||'new',band:!!profile.band,pushupVariant:profile.pushupVariant||'wall',maxRunMinutes:profile.maxRunMinutes||120,runWalkEntry:profile.experience!=='regular'||!profile.weeklyKm||profile.weeklyKm*(profile.pace||8)<60};
  const baseMinutes=Math.max(60,baseline.weeklyKm>0?baseline.weeklyKm*baseline.pace:90);
  const weeks=FACTORS.map((factor,index)=>{
    const deload=index%4===3,phase=Math.floor(index/4),target=Math.round(baseMinutes*factor);
    const dose={sets:SETS[index],reps:REPS[index],holdSeconds:HOLDS[index],accessorySets:deload?1:phase===0?1:phase===3?3:2,rpe:RPE[index]};
    const easy=Math.round(target*(baseline.weeklyRuns===2?.45:.32)),quality=baseline.weeklyRuns===2?0:Math.round(target*.30),long=target-easy-quality;
    const cap=baseline.maxRunMinutes;let q=QUALITY[index];
    if(baseline.experience==='new'&&index<8)q=null;
    const qualityMain=q?(q.kind==='interval'?q.reps*(q.work+q.recovery):q.reps*q.work+(q.reps-1)*q.recovery):0;
    if(q&&Math.min(cap,quality)<qualityMain+13)q=null;
    const runSlots={1:{kind:'easy',minutes:Math.min(cap,easy)},3:{kind:q?.kind||'easy',minutes:Math.min(cap,quality),quality:q||null},5:{kind:'long',minutes:Math.min(cap,long)}};
    const strength={};let strengthSets=0;
    for(const variant of ['A','B','C']){const items=strengthItems(baseline,dose,variant);strength[variant]={count:items.length,sets:items.reduce((n,e)=>n+e.sets,0),minutes:strengthMinutes(items,variant)};strengthSets+=strength[variant].sets;}
    const runMinutes=Object.values(runSlots).reduce((sum,r)=>sum+r.minutes,0);
    return {index,number:index+1,phase:phase+1,phaseName:PHASES[phase].name,goal:PHASES[phase].goal,kind:deload?'Recovery':index===14?'Peak load':'Build',deload,factor,dose,runSlots,runMinutes,easyEquivalentKm:Math.round(runMinutes/baseline.pace*10)/10,longMinutes:runSlots[5].minutes,strength,strengthSets,totalMinutes:runMinutes+Object.values(strength).reduce((sum,r)=>sum+r.minutes,0),limited:runMinutes<target,qualityLabel:q?`${q.kind==='tempo'?'Tempo':'Interval'} ${q.reps} × ${q.work}′`:'Easy'};
  });
  return freezeTree({version:PROGRAM_VERSION,start,baseline,weeks});
}
export const GOALS={
  general:{name:'General fitness',distanceKm:null,minWeeks:8,minKm:0,longShare:.32,longCap:120,maxWeeklyMinutes:450},
  '5k':{name:'5 km',distanceKm:5,minWeeks:8,minKm:8,longShare:.28,longCap:75,maxWeeklyMinutes:300},
  '10k':{name:'10 km',distanceKm:10,minWeeks:10,minKm:15,longShare:.32,longCap:105,maxWeeklyMinutes:420},
  hm:{name:'Half marathon',distanceKm:21.0975,minWeeks:12,minKm:25,longShare:.36,longCap:150,maxWeeklyMinutes:600},
  fm:{name:'Marathon',distanceKm:42.195,minWeeks:16,minKm:35,longShare:.38,longCap:180,maxWeeklyMinutes:780},
  ...TRAIL_GOALS,
  strength:{name:'Strength',distanceKm:null,minWeeks:8,minKm:0,longShare:.3,longCap:45,maxWeeklyMinutes:120}
};
export function validatePlan(profile){
 const p=profile.plan;if(!p)return null;
 if(!p||typeof p!=='object'||Array.isArray(p)||!Object.hasOwn(GOALS,p.goal))return 'Choose a valid plan goal.';
 const trail=isTrailGoal(p.goal);
 if(!Number.isInteger(p.weeks)||p.weeks<4||p.weeks>(trail?MAX_TRAIL_WEEKS:32))
  return trail?'Trail plan duration must be 4–48 weeks.':'Plan duration must be 4–32 weeks.';
 if(trail){
  if(!trailBaseValid(p.trailBase))return TRAIL_BASE_REQUIRED;
  const goal=GOALS[p.goal],extra=foundationWeeks(profile,goal),required=goal.minWeeks+extra;
  if(p.weeks<required)return `Choose at least ${required} weeks for ${goal.name} (${extra} foundation weeks plus ${goal.minWeeks} preparation weeks).`;
  if(profile.maxRunMinutes!=null&&(!Number.isFinite(profile.maxRunMinutes)||profile.maxRunMinutes<20||profile.maxRunMinutes>MAX_TRAIL_SESSION_MINUTES))
   return 'Trail session duration limit must be 20–330 minutes.';
 }
 if(!['full','support'].includes(p.strengthMode)||p.goal==='strength'&&p.strengthMode!=='full')return 'A strength goal needs dedicated strength training.';
 if(p.goal==='strength'&&profile.schedule?.strengthSessions===0)return 'Choose at least one dedicated strength session for a strength goal.';
 if(p.race!=null){const r=p.race;if(!r||typeof r!=='object'||Array.isArray(r)||!Number.isFinite(r.distanceKm)||r.distanceKm<1.5||r.distanceKm>42.195||!Number.isFinite(r.timeMinutes)||r.timeMinutes<=2||r.timeMinutes>720||typeof r.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||Number.isNaN(Date.parse(r.date))||new Date(r.date+'T12:00:00Z').toISOString().slice(0,10)!==r.date)return 'Enter a valid dated race or time-trial result.';}
 return null;
}
function qualityFor(goal,index,weeks,regular,deload,taper){
 if(deload||taper||goal==='strength'||index<Math.max(2,Math.floor(weeks*.2))||!regular&&index<Math.min(8,Math.ceil(weeks*.5)))return null;
 const level=Math.min(3,Math.floor(index/weeks*4));
 if(goal==='5k')return index%2?{kind:'interval',reps:4+level,work:1+Math.floor(level/2),recovery:2}:{kind:'tempo',reps:2,work:5+level*2,recovery:2};
 if(goal==='10k')return index%3===0?{kind:'interval',reps:4+level,work:2,recovery:2}:{kind:'tempo',reps:2,work:6+level*3,recovery:2};
 if(goal==='hm')return {kind:'tempo',reps:2+Math.floor(level/2),work:7+level*2,recovery:2};
 if(goal==='fm')return index%3===0?{kind:'tempo',reps:2,work:7+level*2,recovery:2}:{kind:'marathon',reps:1,work:15+level*5,recovery:0};
 return index%2?{kind:'interval',reps:4,work:1+Math.floor(level/2),recovery:2}:{kind:'tempo',reps:2,work:4+level*2,recovery:2};
}
function buildGoalProgram(profile,start){
 const error=validatePlan(profile);if(error)throw Error(error);
 const plan={goal:profile.plan.goal,weeks:profile.plan.weeks,strengthMode:profile.plan.strengthMode,...(profile.plan.race?{race:{...profile.plan.race}}:{})},goal=GOALS[plan.goal];
 if(goal.trail){
  const {weeklyMinutes,longestMinutes,weeklyAscent}=profile.plan.trailBase;
  plan.trailBase={weeklyMinutes,longestMinutes,weeklyAscent};
 }
 const foundation=goal.trail?foundationWeeks(profile,goal):0;
 const trailWeeks=goal.trail?trailWeekTargets(plan.trailBase,goal,plan.weeks,foundation):null;
 const schedule=normalizedGoalSchedule(profile,start),weeklyRuns=Math.max(plan.goal==='strength'?0:1,Math.min(7,profile.weeklyRuns??3));
 const legacy=buildLegacyProgram({...profile,weeklyRuns:Math.max(1,weeklyRuns)},start),baseline={...legacy.baseline,weeklyRuns,plan,schedule,time:profile.time||'06:30'};
 const baseMinutes=weeklyRuns?(baseline.weeklyKm>0?Math.max(60,baseline.weeklyKm*baseline.pace):90):0;
 const weeks=Array.from({length:plan.weeks},(_,index)=>{
  const trailWeek=trailWeeks?.[index];
  const phase=trailWeek?.foundation?0:Math.min(3,Math.floor((index-foundation)/(plan.weeks-foundation)*4));
  const taper=trailWeek?.taper??(!!goal.distanceKm&&index>=plan.weeks-(plan.goal==='fm'?2:1));
  const deload=trailWeek?.deload??(index%4===3&&!taper);
  const block=Math.floor(index/4),cycle=index%4;
  let factor=Math.min(2.2,Math.pow(1.12,block)*[.90,.96,1.03,.78][cycle]);
  if(taper){const peakIndex=Math.max(0,plan.weeks-(plan.goal==='fm'?3:2)),peak=Math.min(2.2,Math.pow(1.12,Math.floor(peakIndex/4))*1.03);factor=peak*(index===plan.weeks-1?.55:.75);}
  const target=Math.min(goal.maxWeeklyMinutes,Math.round(baseMinutes*factor)),q=trailWeek?null:qualityFor(plan.goal,index,plan.weeks,baseline.experience==='regular',deload,taper);
  const sets=deload||taper?1:phase===0?2:3,reps=deload||taper?6:6+Math.min(6,cycle*2+phase),holdSeconds=deload||taper?15:15+phase*5+cycle*3;
  const dose={sets,reps,holdSeconds,accessorySets:deload||taper?1:2,rpe:deload||taper?4:Math.min(8,5+phase)},strength={};
  for(const variant of ['A','B','C','S']){const items=strengthItems(baseline,dose,variant);strength[variant]={count:items.length,sets:items.reduce((n,e)=>n+e.sets,0),minutes:strengthMinutes(items,variant)};}
  return {index,number:index+1,phase:phase+1,phaseName:taper?'Taper':PHASES[phase].name,goal:PHASES[phase].goal,kind:taper?'Taper':deload?'Recovery':'Build',taper,factor:baseMinutes?target/baseMinutes:0,dose,runSlots:{3:{quality:q}},strength,longShare:goal.longShare,longCap:goal.longCap,...trailWeek,deload:deload||taper};
 });
 const generated=flexibleProgram({...profile,...baseline,plan,schedule},start,{baseline,weeks});
 const flags=[];
 if(goal.trail){
  if(foundation)flags.push(`This plan starts with ${foundation} foundation weeks.`);
  if(weeklyRuns<2)flags.push('A separate hill session needs at least two running days per week.');
  if(goal.b2b&&(weeklyRuns<4||!schedule.availableDays.includes((schedule.longDay+1)%7)))
   flags.push('Back-to-back runs need at least four running days and availability the day after the long run.');
  return {...generated,version:'goal-plan-v4',goalName:goal.name,distanceKm:null,foundationWeeks:foundation,
   readiness:{ready:flags.length===0,status:foundation?'Foundation scheduled':flags.length?'Schedule constraints':'Preparation reference met',
    reasons:flags,notice:'Trail thresholds are app design choices. They do not guarantee race readiness.'}};
 }
 if(goal.distanceKm&&plan.weeks<goal.minWeeks)flags.push(`Selected duration is shorter than the app's ${goal.minWeeks}-week preparation reference for ${goal.name}.`);
 if(goal.distanceKm&&baseline.weeklyKm<goal.minKm)flags.push(`Current volume is below the app's ${goal.minKm} km/week preparation reference for ${goal.name}.`);
 if(plan.goal==='fm'&&weeklyRuns<4)flags.push('This marathon plan has fewer than four runs/week; endurance preparation may be insufficient.');
 if(baseline.runWalkEntry&&['hm','fm'].includes(plan.goal))flags.push('The current entry level needs foundation work; selecting a long race does not establish race readiness.');
 return {...generated,version:'goal-plan-v3',goalName:goal.name,distanceKm:goal.distanceKm,readiness:{ready:flags.length===0,status:flags.length?'Foundation required':'Preparation reference met',reasons:flags,notice:'Preparation references and progression caps are app design choices, not a guarantee of readiness or finish time.'}};
}
function normalizedGoalSchedule(profile,start){
 const s=profile.schedule||{availableDays:[0,1,2,3,4,5,6],longDay:(new Date(start+'T12:00:00+07:00').getUTCDay()+4)%7,strengthSessions:2};
 return {...s,availableDays:[...s.availableDays],strengthSessions:profile.plan.strengthMode==='support'?Math.min(2,s.availableDays.length):s.strengthSessions};
}
const validated=new WeakSet();
export function buildProgram(profile,start){
 if(profile.plan)return freezeTree(buildGoalProgram(profile,start));
 const legacy=buildLegacyProgram(profile,start);
 const program=profile.schedule||Number.isInteger(profile.weeklyRuns)&&![2,3].includes(profile.weeklyRuns)?flexibleProgram(profile,start,legacy):legacy;
 return freezeTree(program);
}
export function planWeeks(value){return value?.program?.weeks?.length||value?.weeks?.length||value?.profile?.plan?.weeks||16;}
export function planDays(value){return planWeeks(value)*7;}
export function validProgram(program){
 if(!program||typeof program!=='object')return false;
 if(validated.has(program))return true;
 const b=program.baseline,trail=program.version==='goal-plan-v4',modern=trail||program.version==='goal-plan-v3';
 if(![PROGRAM_VERSION,'hybrid-16-v2','goal-plan-v3','goal-plan-v4'].includes(program.version)||!/^\d{4}-\d{2}-\d{2}$/.test(program.start)||program.weeks?.length!==(modern?b?.plan?.weeks:16)||!b||!Number.isInteger(b.weeklyRuns)||b.weeklyRuns<(modern&&b.plan?.goal==='strength'?0:1)||b.weeklyRuns>7||!['new','regular'].includes(b.experience)||!['wall','incline','floor'].includes(b.pushupVariant)||!Number.isFinite(b.pace)||b.pace<3||b.pace>20||!Number.isFinite(b.weeklyKm)||b.weeklyKm<0||b.weeklyKm>200||!Number.isFinite(b.maxRunMinutes)||b.maxRunMinutes<20||b.maxRunMinutes>(trail?MAX_TRAIL_SESSION_MINUTES:180))return false;
 if(program.version!=='hybrid-16-v1'&&(typeof b.time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time)||validateSchedule(b,program.start)))return false;
 if(modern&&validatePlan(b))return false;
 let expected;try{expected=buildProgram(b,program.start);}catch{return false;}
 // Older saved baselines retain their exact numerical design while presentation labels become English.
 const comparable=modern?program:JSON.parse(JSON.stringify(program));
 if(!modern)for(let i=0;i<comparable.weeks.length;i++)for(const key of ['phaseName','goal','kind','qualityLabel'])comparable.weeks[i][key]=expected.weeks[i][key];
 if(JSON.stringify(comparable)!==JSON.stringify(expected))return false;
 freezeTree(program);validated.add(program);return true;
}
