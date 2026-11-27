// Synthetic test data only. Never imported by the app or seeded into user history.
export function trainingHistory(sensitivity=1,days=90,start='2026-07-01'){
 const add=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
 const state={version:2,profile:{},logs:{},checkins:{},skips:{},moves:{},times:{},reviews:{}},noise=i=>((i*37+11)%101)/100;
 let previousLoad=0;
 for(let i=0;i<days;i++){
  const date=add(start,i),type=i%2?'strength':'run',minutes=22+Math.round(noise(i)*44),targetRpe=type==='strength'?6:4;
  const fatigue=1.1+previousLoad/1000*.9+(i%3)*.15,soreness=.5+previousLoad/500+(i%4)*.15;
  const rhr=60+previousLoad/120+noise(i+3),hrv=60*Math.exp(-previousLoad/1800+Math.sin(i*1.732)*.08);
  state.checkins[date]={origin:'manual',pain:0,fatigue,soreness,sleep:7+noise(i+7),rhr,rhrSource:'watch-a',hrv,metric:'RMSSD',device:'watch-a',available:120,previousActivity:'logged'};
  const rpe=Math.min(9.5,Math.max(1,targetRpe-1.1+sensitivity*(minutes-22)/22+.12*fatigue+.2*(rhr-62)-2*Math.log(hrv/55)));
  state.logs[date]={origin:'manual',type,minutes,rpe,pain:0,assessment:rpe>targetRpe+1?'hard':rpe<targetRpe-1?'easy':'target',session:{type,title:type,minutes,time:'06:30',targetRpe,runKind:type==='run'?'easy':null,dose:{rpe:targetRpe}},exercises:[]};
  previousLoad=minutes*rpe;
 }
 const today=add(start,days);
 state.checkins[today]={origin:'manual',pain:0,fatigue:1.6,soreness:1.2,sleep:7.5,rhr:62,rhrSource:'watch-a',hrv:55,metric:'RMSSD',device:'watch-a',available:120,previousActivity:'logged'};
 return {state,today,start,add};
}
