export const WEEKDAYS=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
export const weekday=date=>(new Date(date+'T12:00:00+07:00').getUTCDay()+6)%7;
export function normalizedSchedule(profile,start){
 const raw=profile.schedule||{},availableDays=[...new Set(raw.availableDays||[0,1,2,3,4,5,6])].sort((a,b)=>a-b);
 return {availableDays,longDay:Number.isInteger(raw.longDay)?raw.longDay:(weekday(start)+5)%7,strengthSessions:Number.isInteger(raw.strengthSessions)?raw.strengthSessions:3};
}
export function validateSchedule(profile,start){
 const raw=profile.schedule;
 if(!raw)return null;
 if(!Array.isArray(raw.availableDays)||!raw.availableDays.length||raw.availableDays.length>7||new Set(raw.availableDays).size!==raw.availableDays.length||raw.availableDays.some(x=>!Number.isInteger(x)||x<0||x>6))return 'Choose at least one available training day.';
 if(!Number.isInteger(raw.longDay)||!raw.availableDays.includes(raw.longDay))return 'Choose a long-run day among your available days.';
 if(!Number.isInteger(profile.weeklyRuns)||profile.weeklyRuns<(profile.plan?.goal==='strength'?0:1)||profile.weeklyRuns>raw.availableDays.length)return 'Run frequency must fit the available days.';
 if(!Number.isInteger(raw.strengthSessions)||raw.strengthSessions<0||raw.strengthSessions>3)return 'Choose 0–3 strength sessions per week.';
 return null;
}
const circular=(a,b)=>Math.min(Math.abs(a-b),7-Math.abs(a-b));
function runningSlots(available,longSlot,count,reserved=[]){
 if(count===0)return [];
 const chosen=[longSlot,...reserved];
 while(chosen.length<count){const other=available.filter(x=>!chosen.includes(x));other.sort((a,b)=>Math.min(...chosen.map(x=>circular(b,x)))-Math.min(...chosen.map(x=>circular(a,x)))||a-b);chosen.push(other[0]);}
 return chosen;
}
function trailRunSlots(available,longSlot,count,old,previous,cap){
 const next=(longSlot+1)%7;
 const adjacent=count>=4&&available.includes(next)&&old.b2b&&(next!==0||previous?.b2b);
 const slots=runningSlots(available,longSlot,count,adjacent?[next]:[]);
 const hillSlot=slots.find(slot=>slot!==longSlot&&(!adjacent||slot!==next));
 const target=old.trailTarget;
 const budget=(fraction,left,limit)=>Math.max(0,Math.min(Math.round(target*fraction),left,limit,cap));
 const minimum=12;
 let remaining=target;
 const runs={};
 const add=(slot,kind,minutes)=>{
  runs[slot]={kind,minutes,trail:true};
  remaining-=minutes;
 };
 if(!count)return runs;
 const reserves=(count-1)*minimum;
 const longLimit=Math.min(old.longCap,old.b2b&&available.includes(next)&&count>=4?old.firstCap:Infinity);
 const long=Math.min(target-reserves,cap,Math.max(1,longLimit),
   Math.max(count===1?1:minimum,Math.round(target*(count===1?1:adjacent?.40:.48))));
 add(longSlot,'long',long);
 const sessionCap=Math.min(cap,long);
 if(adjacent)add(next,'b2b',Math.min(sessionCap,Math.max(minimum,budget(.24,remaining-(count-2)*minimum,old.secondCap))));
 if(hillSlot!=null&&slots.length>(adjacent?3:2))
  add(hillSlot,'hill',Math.min(sessionCap,Math.max(minimum,budget(.20,remaining-(slots.length-Object.keys(runs).length-1)*minimum,cap))));
 const rest=slots.filter(slot=>!Object.hasOwn(runs,slot));
 for(const [i,slot] of rest.entries())add(slot,slot===hillSlot?'hill':'easy',
  Math.min(sessionCap,Math.floor(remaining/(rest.length-i))));
 const total=Object.values(runs).reduce((sum,run)=>sum+run.minutes,0);
 const slotByTerrain=[longSlot,hillSlot,...(adjacent?[next]:[])].filter(slot=>runs[slot]);
 const weight=slotByTerrain.reduce((sum,slot)=>sum+runs[slot].minutes,0);
 let ascentLeft=total?old.ascentTarget:0;
 for(const [index,slot] of slotByTerrain.entries()){
  const value=index===slotByTerrain.length-1?ascentLeft:Math.floor(old.ascentTarget*runs[slot].minutes/weight);
  runs[slot].ascentMetres=value;
  ascentLeft-=value;
 }
 for(const run of Object.values(runs))run.ascentMetres??=0;
 return runs;
}
export function flexibleProgram(profile,start,legacy){
 const schedule=normalizedSchedule(profile,start),offset=weekday(start),available=schedule.availableDays.map(d=>(d-offset+7)%7).sort((a,b)=>a-b);
 const requested=Math.max(profile.plan?.goal==='strength'?0:1,Math.min(7,profile.weeklyRuns??3)),longSlot=(schedule.longDay-offset+7)%7;
 const baseline={...legacy.baseline,weeklyRuns:requested,schedule,time:profile.time||'06:30'};
 const baseMinutes=Math.max(60,baseline.weeklyKm>0?baseline.weeklyKm*baseline.pace:90);
 const weeks=legacy.weeks.map((old,index)=>{
  const trail=Number.isFinite(old.trailTarget),target=requested?(trail?old.trailTarget:Math.round(baseMinutes*old.factor)):0,minimum=12;
  let count=trail&&target===0?0:Math.min(requested,available.length);
  while(count>1&&target<Math.max(20,minimum*2)+(count-1)*minimum)count--;
  const runSlots=trail?trailRunSlots(available,longSlot,count,old,legacy.weeks[index-1],baseline.maxRunMinutes):{};
  if(!trail){
   const slots=runningSlots(available,longSlot,count),nonLong=slots.slice(1),qSlot=count>=3?nonLong[0]:null;
   let long=Math.round(target*(count===1?1:count===2?.55:old.longShare|| (count===3?.38:.32)));
   if(old.longCap)long=Math.min(long,old.longCap);
   if(count>1)long=Math.max(20,Math.min(long,target-(count-1)*minimum));
   const rest=target-long;let parts=[];
   if(count>=4){const qualityMinutes=Math.max(minimum,Math.min(Math.round(target*.22),rest-(count-2)*minimum)),remaining=rest-qualityMinutes;parts=[qualityMinutes,...Array.from({length:count-2},(_,i)=>Math.floor(remaining/(count-2))+(i<remaining%(count-2)?1:0))];}
   else parts=Array.from({length:Math.max(0,count-1)},(_,i)=>Math.floor(rest/(count-1))+(i<rest%(count-1)?1:0));
   if(count)runSlots[longSlot]={kind:'long',minutes:Math.min(baseline.maxRunMinutes,long)};
   nonLong.forEach((slot,i)=>{const q=slot===qSlot?old.runSlots[3]?.quality:null,minutes=Math.min(baseline.maxRunMinutes,parts[i]);const required=q?(q.kind==='interval'?q.reps*(q.work+q.recovery):q.reps*q.work+(q.reps-1)*q.recovery)+13:0;runSlots[slot]={kind:q&&minutes>=required?q.kind:'easy',minutes,quality:q&&minutes>=required?q:null};});
  }
  const days=Object.fromEntries(Array.from({length:7},(_,i)=>[i,{available:available.includes(i),sessions:[]} ]));
  for(const [slot,r] of Object.entries(runSlots))days[slot].sessions.push({key:'run',type:'run',...r});
  const strength={},chosenStrength=[],support=profile.plan?.strengthMode==='support';
  const variants=support?['S','S']:['A','B','C'];
  for(const [order,variant] of variants.slice(0,Math.min(schedule.strengthSessions,available.length)).entries()){
   const candidates=available.filter(x=>!chosenStrength.includes(x));
   const score=slot=>{
    const run=runSlots[slot];let points=!run?12:run.kind==='easy'?4:run.kind==='long'?-10:-6;
    if(variant!=='C'&&(slot+1)%7===longSlot)points-=10;
    for(const prev of chosenStrength)points+=circular(slot,prev)>=2?5:-8;
    if(variant==='C'&&slot===(longSlot+1)%7)points+=4;
    return points;
   };
   candidates.sort((a,b)=>score(b)-score(a)||a-b);const slot=candidates[0];chosenStrength.push(slot);
   strength[variant]={...old.strength[variant]};days[slot].sessions.push({key:support?'support-'+(order+1):'strength-'+variant,type:'strength',strengthVariant:variant,minutes:old.strength[variant].minutes});
  }
  for(const variant of ['A','B','C'])if(!strength[variant])strength[variant]={count:0,sets:0,minutes:0};
  for(const day of Object.values(days)){const total=day.sessions.reduce((n,s)=>n+(s.minutes||30),0)+Math.max(0,day.sessions.length-1)*30;let minute=Math.max(0,Math.min(Number(baseline.time.slice(0,2))*60+Number(baseline.time.slice(3)),1440-total));for(const session of day.sessions){session.time=`${String(Math.floor(minute/60)).padStart(2,'0')}:${String(minute%60).padStart(2,'0')}`;minute+=(session.minutes||30)+30;}}
  const ascentTarget=trail?Object.values(runSlots).reduce((sum,run)=>sum+run.ascentMetres,0):null;
  const plannedStrength=Object.values(days).flatMap(d=>d.sessions).filter(s=>s.type==='strength');
  const runMinutes=Object.values(runSlots).reduce((n,r)=>n+r.minutes,0),strengthSets=plannedStrength.reduce((n,s)=>n+strength[s.strengthVariant].sets,0),quality=Object.values(runSlots).find(r=>r.quality)?.quality;
  return {...old,...(trail?{ascentTarget}:{}),days,runSlots,strength,runMinutes,longMinutes:runSlots[longSlot]?.minutes||0,strengthSets,totalMinutes:runMinutes+plannedStrength.reduce((n,s)=>n+s.minutes,0),easyEquivalentKm:trail?null:Math.round(runMinutes/baseline.pace*10)/10,limited:runMinutes<target,runCount:count,requestedRuns:requested,strengthCount:chosenStrength.length,frequencyLimited:count<requested,qualityLabel:trail?(Object.values(runSlots).some(r=>r.kind==='hill')?'Hill session':'Easy'):quality?`${quality.kind==='tempo'?'Tempo':quality.kind==='marathon'?'Marathon':'Interval'} ${quality.reps} × ${quality.work}′`:'Easy'};
 });
 return {version:'hybrid-16-v2',start,baseline,weeks};
}
