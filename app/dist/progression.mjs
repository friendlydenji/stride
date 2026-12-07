import {activityEntries} from './records.mjs?v=0.10.0';
// Training design heuristics. Levels depend on recorded performance, never the calendar.
export const PROGRESSION_VERSION='double-progression-1';
const ladder=(group,names,iso=false)=>({group,iso,levels:names.map((name,i)=>({id:String(i),name})),ceiling:iso?40:12,start:iso?15:6});
export const LADDERS={
 'wall-push':ladder('upper',['Wall push-up','High incline push-up','Low incline push-up','Floor push-up','Decline push-up']),
 'band-row':ladder('upper',['Light seated band row','Moderate seated band row','Heavy seated band row']),
 'prone-w':ladder('upper',['Prone W raise','Prone W–T raise','Prone W–T–Y raise']),
 squat:ladder('lower',['Chair squat','Bodyweight squat','Squat with 3-second lowering','Paused squat']),
 hinge:ladder('lower',['Controlled hip hinge','Staggered-stance hip hinge','Supported single-leg hip hinge']),
 bridge:ladder('lower',['Glute bridge','Staggered-stance glute bridge','Single-leg glute bridge']),
 split:ladder('lower',['Supported split squat','Split squat','Controlled reverse lunge','Rear-foot-elevated split squat']),
 calf:ladder('lower',['Double-leg calf raise','Supported single-leg calf raise','Single-leg calf raise with 3-second lowering']),
 deadbug:ladder('core',['Heel-tap dead bug','Single-leg-extension dead bug','Opposite-arm-and-leg dead bug']),
 scapular:ladder('upper',['Wall scapular push-up','Incline scapular push-up','Floor scapular push-up']),
 brace:ladder('core',['Supine abdominal brace','Kneeling plank','Forearm plank'],true),
 hollow:ladder('core',['Tucked hollow hold','Single-leg-extended hollow hold','Extended-leg hollow hold'],true),
 side:ladder('core',['Kneeling side plank','Straight-leg side plank','Stacked-leg side plank'],true),
 palm:ladder('upper',['Palm press hold'],true),
 'calf-hold':ladder('lower',['Double-leg calf hold','Supported single-leg calf hold'],true),
 'wall-sit':ladder('lower',['Shallow wall sit','Lower wall sit within a comfortable range'],true)
};
export const GROUP_NAMES={lower:'Lower body',upper:'Upper body',core:'Core stability'};
export function initialLevel(profile,id){return id==='wall-push'?(profile.pushupVariant==='floor'?3:profile.pushupVariant==='incline'?1:0):0;}
export function validExerciseLog(e){
 const l=LADDERS[e?.id];
 return !!l&&Number.isInteger(e.level)&&e.level>=0&&e.level<l.levels.length&&Array.isArray(e.sets)&&e.sets.length>0&&e.sets.length<=8&&e.sets.every(n=>Number.isFinite(n)&&n>0&&n<=(l.iso?300:100)&&(l.iso||Number.isInteger(n)))&&typeof e.goodForm==='boolean'&&Number.isFinite(e.rpe)&&e.rpe>=1&&e.rpe<=10&&Number.isFinite(e.pain)&&e.pain>=0&&e.pain<=10;
}
export function progressionFor(state,before='9999-12-31'){
 const profile=state.program?.baseline||state.profile,tracks={};
 for(const [id,l] of Object.entries(LADDERS))tracks[id]={id,level:initialLevel(profile,id),target:null,qualified:0,hard:0,observations:0,advancedOn:null,events:[]};
 const grouped=new Map();
 for(const {date,log} of activityEntries(state).filter(x=>x.date<before&&x.log.type==='strength'&&x.log.origin!=='strava')){
  if(!grouped.has(date))grouped.set(date,new Map());const day=grouped.get(date);
  for(const e of log.exercises||[]){if(!validExerciseLog(e))continue;if(!day.has(e.id))day.set(e.id,[]);day.get(e.id).push({e,log});}
 }
 for(const [date,day] of grouped){
  for(const [id,records] of day){
   const t=tracks[id],l=LADDERS[id];t.observations++;
   // Separate activities on one date never become two qualifying training days.
   // Nor may a clean early set hide pain recorded for the same exercise later that day.
   if(records.some(({e,log})=>e.pain>0||log.pain>0)){t.qualified=0;t.hard=0;continue;}
   const week=Math.floor((Date.parse(date+'T12:00:00Z')-Date.parse(state.start+'T12:00:00Z'))/604800000);
   if(state.program?.weeks?.[week]?.deload)continue;
   const matching=records.filter(({e})=>e.level===t.level),pool=matching.length?matching:records;
   const unsafe=pool.find(({e})=>!e.goodForm||e.rpe>=9);
   const {e,log}=unsafe||[...pool].sort((a,b)=>Number(b.e.sets.length>=3)-Number(a.e.sets.length>=3)||Math.min(...b.e.sets)-Math.min(...a.e.sets))[0];
   if(e.level!==t.level)continue; // Actual harder variants are recorded, not adopted without proof.
   if(log.session?.deload)continue;
   const clean=log.pain===0&&e.pain===0&&e.goodForm&&e.rpe<=8;
   if(!clean||e.sets.length<3){t.qualified=0;if(e.pain===0&&log.pain===0&&(e.rpe>=9||e.sets.length>=3&&Math.min(...e.sets)<l.start))t.hard++;else t.hard=0;
    if(t.hard>=2){const previous=t.level;t.level=Math.max(0,t.level-1);t.target=l.start;t.qualified=0;t.hard=0;t.events.push({date,kind:'reduce',from:previous,to:t.level,text:'Two sessions exceeded capacity or missed the minimum repetitions: regress the level or reset the dose.'});}continue;}
   t.hard=0;const achieved=Math.min(...e.sets);
   if(achieved>=l.ceiling){t.qualified++;t.target=l.ceiling;
    if(t.qualified>=2&&t.level<l.levels.length-1){const previous=t.level;t.level++;t.target=l.start;t.qualified=0;t.advancedOn=date;t.events.push({date,kind:'advance',from:previous,to:t.level,text:`${l.levels[previous].name} → ${l.levels[t.level].name}: reset to 3 × ${l.start}${l.iso?' seconds':' repetitions'}.`});}
   }else{t.qualified=0;const goal=t.target||Math.max(l.start,Math.min(l.ceiling,log.session?.dose?.[l.iso?'holdSeconds':'reps']||l.start));if(achieved>=goal)t.target=Math.min(l.ceiling,goal+(l.iso?5:2));}
  }
 }
 return tracks;
}
export function overlayProgression(items,state,s){
 const tracks=progressionFor(state,s.date);
 return items.map(e=>{
  const l=LADDERS[e.id],t=tracks[e.id];if(!l)return e;
  let sets=e.sets,reps=e.reps,holdSeconds=e.holdSeconds;
  if(t.target!=null&&!s.deload){if(l.iso)holdSeconds=t.target;else reps=t.target;if(t.advancedOn&&!s.reduced&&!s.shortened)sets=Math.max(3,sets);}
  if(s.reduced||s.shortened){if(l.iso)holdSeconds=Math.min(holdSeconds,e.holdSeconds);else reps=Math.min(reps,e.reps);}
  const group=l.group,conditional=!!s.knee&&(group==='lower'||['deadbug','hollow','side'].includes(e.id));
  const area=state.profile.painAreaHold||'knee';
  const directlyAffected=area==='hip'?['squat','split','hinge','bridge','wall-sit'].includes(e.id):area==='ankle'?['squat','split','calf','calf-hold','wall-sit'].includes(e.id):['squat','split','wall-sit'].includes(e.id);
  const confirmed=state.checkins[s.date]?.painFreeMoves?.includes(e.id)&&!state.checkins[s.date]?.redFlag&&!state.checkins[s.date]?.ill;
  const status=conditional?(directlyAffected?'held':confirmed?'modified':'conditional'):'active';
  if(status==='modified'){sets=1;reps=Math.min(6,reps);holdSeconds=Math.min(15,holdSeconds);}
  const unilateral=e.unilateral||t.level>0&&['hinge','bridge','calf','calf-hold'].includes(e.id);
  const unit=l.iso?'seconds':'repetitions',dose=`${sets} × ${l.iso?holdSeconds:reps} ${unit}${unilateral?' / side':''}`;
  const reason=status==='held'?'On hold: this exercise loads the protected area.':status==='conditional'?'Pending: confirm this specific movement is completely pain-free in today’s check-in.':status==='modified'?'You confirmed this movement is pain-free today: one light set; stop if pain appears.':'';
  return {...e,unilateral,name:l.levels[t.level].name,level:t.level,group,sets,reps,holdSeconds,dose,status,reason,progress:t,next:l.levels[t.level+1]?.name||null,ceiling:l.ceiling,unit};
 });
}
export const executable=e=>['active','modified'].includes(e.status||'active');
