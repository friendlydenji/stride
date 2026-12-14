export const ACTIVITY_CONTEXTS=Object.freeze({road:'Road',treadmill:'Treadmill',trail:'Trail',runwalk:'Run-walk',stroller:'Stroller'});
export const contextFor=sport=>sport==='trail'||sport==='treadmill'?sport:'road';
export const isRunningActivity=log=>log?.origin!=='strava'&&log?.type==='run';
