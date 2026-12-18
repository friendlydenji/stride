// Stored advice feedback: what the user accepted or put off. No advice text is stored, only decisions, so the
// engine can stop repeating itself and report results later. Kept apart from advice.mjs so engine.mjs can validate it.
export const ADVICE_KINDS=Object.freeze(['pain','setup','recover','easy-cap','aet-test','ads-deficient','ant-test','ads-within','consistency']);
export const ADVICE_LIMITS=Object.freeze({accepted:30});

const record=x=>x&&typeof x==='object'&&!Array.isArray(x);
const date=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d);

export function validateAdviceState(advice) {
  if(advice==null)return null;
  if(!record(advice))return 'Invalid advice history.';
  const {dismissed=null,accepted=null}=advice;
  if(dismissed!=null&&(!record(dismissed)||Object.entries(dismissed).some(([kind,v])=>!ADVICE_KINDS.includes(kind)||
    !record(v)||!Number.isInteger(v.count)||v.count<1||v.count>1000||!date(v.until))))return 'Invalid dismissed advice.';
  if(accepted!=null&&(!Array.isArray(accepted)||accepted.length>ADVICE_LIMITS.accepted||accepted.some(item=>
    !record(item)||!ADVICE_KINDS.includes(item.kind)||!date(item.date)||item.sessionDate!=null&&!date(item.sessionDate)||
    item.hr!=null&&!(Number.isFinite(item.hr)&&item.hr>=30&&item.hr<=240)||
    item.zoneShare!=null&&!(Number.isFinite(item.zoneShare)&&item.zoneShare>=0&&item.zoneShare<=1))))return 'Invalid accepted advice.';
  return null;
}
