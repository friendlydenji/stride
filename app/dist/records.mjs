// Primary records retain their original date keys; additional activities have stable IDs.
export function activityEntries(state){
 return [...Object.entries(state.logs||{}).map(([date,log])=>({id:date,date,log})),...Object.entries(state.extraLogs||{}).map(([id,log])=>({id,date:log?.date,log}))].filter(x=>typeof x.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&x.log&&typeof x.log==='object'&&!Array.isArray(x.log)).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
}
export function activitiesOn(state,date){return activityEntries(state).filter(x=>x.date===date);}
export const isManual=log=>log&&log.origin!=='strava';
export function activityForSession(state,date,key='main'){
 return activitiesOn(state,date).find(x=>(x.log.session?.sessionKey||'main')===key);
}
