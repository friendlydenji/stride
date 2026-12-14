const trail = (name, entryMinutes, minWeeks, maxWeeklyMinutes, longCap, ascentCap,
  {b2b=false, firstCap=longCap, secondCap=0, deloadEvery=4, taperWeeks=2}={}) =>
  Object.freeze({name,trail:true,distanceKm:null,entryMinutes,minWeeks,maxWeeklyMinutes,longCap,ascentCap,
    b2b,firstCap,secondCap,deloadEvery,taperWeeks});

export const TRAIL_GOALS=Object.freeze({
  'trail-25k':trail('Trail 25 km',180,12,540,210,1200),
  'trail-50k':trail('Trail 50 km',240,16,660,270,2000,{b2b:true,firstCap:240,secondCap:150}),
  'trail-100k':trail('Trail 100 km',300,20,780,300,3000,{b2b:true,secondCap:180,deloadEvery:3,taperWeeks:3}),
  'trail-100mi':trail('Trail 100 mile',360,24,900,330,4000,{b2b:true,secondCap:210,deloadEvery:3,taperWeeks:3})
});

export const MAX_TRAIL_WEEKS=48;
export const MAX_TRAIL_SESSION_MINUTES=330;
export const TRAIL_BASE_REQUIRED='Enter recent weekly running minutes, longest run and weekly ascent for a trail plan. Use zero for a measured zero.';
export const TRAIL_FORECAST_UNAVAILABLE='No road-pace finish time applies';
const FOUNDATION_STEP=1.07;
const MAX_FOUNDATION_WEEKS=16;

export const isTrailGoal=id=>Object.hasOwn(TRAIL_GOALS,id);
export const trailBaseValid=base=>base&&typeof base==='object'&&!Array.isArray(base)&&
  Number.isInteger(base.weeklyMinutes)&&base.weeklyMinutes>=0&&base.weeklyMinutes<=1440&&
  Number.isInteger(base.longestMinutes)&&base.longestMinutes>=0&&base.longestMinutes<=base.weeklyMinutes&&
  Number.isInteger(base.weeklyAscent)&&base.weeklyAscent>=0&&base.weeklyAscent<=15000;

export function foundationWeeks(profile,goal=TRAIL_GOALS[profile.plan?.goal]) {
  if(!goal?.trail)return 0;
  const base=profile.plan?.trailBase;
  if(!trailBaseValid(base))return null;
  const ratio=Math.min(base.weeklyMinutes/goal.entryMinutes,base.longestMinutes/(goal.entryMinutes/3));
  if(ratio<=0)return MAX_FOUNDATION_WEEKS;
  return Math.max(0,Math.min(MAX_FOUNDATION_WEEKS,Math.ceil(-Math.log(ratio)/Math.log(FOUNDATION_STEP))));
}

export function trailWeekTargets(base,goal,count,foundation) {
  let minutes=Math.min(goal.maxWeeklyMinutes,base.weeklyMinutes||30);
  let longLimit=Math.min(goal.longCap,base.longestMinutes||20);
  let ascent=Math.min(goal.ascentCap,base.weeklyAscent||30);
  const taperFactors=goal.taperWeeks===3?[.8,.65,.5]:[.75,.55];
  return Array.from({length:count},(_,index)=>{
    const inFoundation=index<foundation;
    const taperIndex=index-(count-goal.taperWeeks);
    const taper=taperIndex>=0;
    const stageWeek=inFoundation?index+1:index-foundation+1;
    const deload=!taper&&stageWeek%goal.deloadEvery===0;
    if(index&&!deload&&!taper){
      const growth=inFoundation?FOUNDATION_STEP:1.10;
      minutes=Math.min(goal.maxWeeklyMinutes,minutes*growth);
      longLimit=Math.min(goal.longCap,longLimit*growth);
      ascent=Math.min(goal.ascentCap,ascent*growth);
    }
    const factor=taper?taperFactors[taperIndex]:deload?.8:1;
    return {foundation:inFoundation,taper,deload,trailTarget:Math.floor(minutes*factor),
      ascentTarget:Math.floor(ascent*factor),longCap:Math.floor(longLimit),
      b2b:goal.b2b&&!inFoundation&&!deload&&!taper,firstCap:goal.firstCap,secondCap:goal.secondCap};
  });
}
