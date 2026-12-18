import {initialState,ensureProgram} from '../../dist/engine.mjs';
import {analyzeTrack,compactAnalysis} from '../../dist/track-analysis.mjs';
import {longRecording} from './track-helpers.mjs';

export const HR_MAX=190;
// Warm-up 15 min, 30-minute test with rising effort, 10-minute cool-down, all continuous on flat ground.
export const antTest=(over=()=>({}),{testHr=[160,182],speed=[3.1,3.4]}={})=>longRecording(55*60,i=>{
  const m=i/60;
  if(m<15)return {speed:2.3,cad:84,hr:118+22*m/15,ele:20};
  if(m<45){const k=(m-15)/30;return {speed:speed[0]+(speed[1]-speed[0])*k,cad:90,hr:testHr[0]+(testHr[1]-testHr[0])*k,ele:20,...over(i,m)};}
  return {speed:2.2,cad:82,hr:150-15*(m-45)/10,ele:20};
});
// Steady easy run: speed constant, heart rate settles near `hr` and climbs linearly after warm-up.
// Linear climb means the two halves differ by half the total rise, so the rise is doubled to give a measured drift of `drift`%.
export const easyRun=(drift,hr=138,minutes=58)=>longRecording(minutes*60,i=>({speed:2.6,cad:84,ele:20,
  hr:i<300?120+(hr-120)*i/300:hr*(1+2*drift/100*Math.min(1,Math.max(0,(i-480)/(minutes*60-480))))}));

export const analysis=(points,hrMax=HR_MAX)=>analyzeTrack(points,{hrMax,longMinutes:60});
export const entry=(id,date,points,role,hrMax=HR_MAX)=>{
  const an=analysis(points,hrMax);
  const minutes=Math.round(points.length/60);
  return {id,date,an,log:{type:'run',sport:'run',minutes,distance:8,pain:0,rpe:6,load:minutes*4,actualRole:role,origin:'user_file',
    session:{type:'run',title:'Run',sessionKey:id,time:'07:00',minutes},importedActivity:{origin:'user_file',analysis:compactAnalysis(an)}}};
};
export const journal=(...entries)=>{
  const state=initialState('2026-11-01');state.onboarded=true;state.extraLogs={};
  Object.assign(state.profile,{height:170,weight:65,pace:6,weeklyKm:25,weeklyRuns:4,experience:'regular',maxHr:HR_MAX,
    plan:{goal:'general',weeks:12,strengthMode:'support'},schedule:{availableDays:[0,1,2,3,4,5,6],longDay:5,strengthSessions:2}});
  ensureProgram(state);
  for(const e of entries)state.extraLogs[e.id]={...e.log,date:e.date};
  return state;
};

