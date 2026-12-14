import {flatEquivalentDistance} from './trail-analysis.mjs?v=0.10.2';

export const PROFILE_LIMIT = 120;
export const SPLIT_METRES = 1000;
const round = (value, digits = 0) => Number.isFinite(value) ? +value.toFixed(digits) : null;

export function buildSplits(rows, { trail = false } = {}) {
  const splits = [];
  const empty = () => ({ d: 0, elapsed: 0, moving: 0, hrSec: 0, hr: 0, cadSec: 0, cad: 0,
    vertical: false, gain: 0, loss: 0, gapSec: 0, gapDistance: 0 });
  let split = empty();
  function close() {
    splits.push({
      km: round(split.d / SPLIT_METRES, 6), movingSec: round(split.moving, 1),
      elapsedSec: round(split.elapsed, 1), hr: round(split.hr / split.hrSec),
      cad: round(split.cad / split.cadSec),
      gain: split.vertical ? round(split.gain, 1) : null,
      loss: split.vertical ? round(split.loss, 1) : null,
      ...(trail && split.gapDistance > 0 ? { gapSec: round(split.gapSec * split.d / split.gapDistance, 1) } : {})
    });
    split = empty();
  }
  for (const row of rows) {
    let remaining = row.d;
    do {
      if (remaining > 0 && split.d >= SPLIT_METRES) close();
      const distance = Math.min(remaining, SPLIT_METRES - split.d);
      const share = row.d > 0 ? distance / row.d : 1;
      const seconds = row.dt * share;
      split.d += distance;
      split.elapsed += seconds;
      if (row.kind !== 'stop') {
        split.moving += seconds;
        if (Number.isFinite(row.hr)) {
          split.hr += row.hr * seconds;
          split.hrSec += seconds;
        }
        if (Number.isFinite(row.cad)) {
          split.cad += row.cad * 2 * seconds;
          split.cadSec += seconds;
        }
        if (trail && row.kind === 'run' && Number.isFinite(row.grade)) {
          split.gapSec += seconds;
          split.gapDistance += flatEquivalentDistance(distance, row.grade);
        }
      }
      if (Number.isFinite(row.grade)) {
        split.vertical = true;
        split.gain += row.gain * share;
        split.loss += row.loss * share;
      }
      remaining -= distance;
    } while (remaining > 1e-8);
  }
  if (round(split.d / SPLIT_METRES, 6) > 0) close();
  return splits;
}

export function buildProfile(rows, { trail = false, showElevation = true } = {}) {
  let total = 0;
  const distances = rows.map(row => total += row.d);
  if (!total) return null;
  const count = Math.min(PROFILE_LIMIT, rows.length);
  const step = total / (count - 1);
  const profile = { step: round(step), d: [], ele: [], spd: [], hr: [] };
  if (trail) profile.gap = [];
  let index = 0;
  for (let i = 0; i < count; i++) {
    const distance = i === count - 1 ? total : i * step;
    while (index + 1 < rows.length && distances[index] < distance) index++;
    const row = rows[index];
    profile.d.push(round(distances[index]));
    profile.ele.push(showElevation ? round(row.ele) : null);
    profile.spd.push(row.kind === 'stop' ? null : round(row.speed, 2));
    profile.hr.push(round(row.hr));
    if (trail) profile.gap.push(row.kind === 'run' && Number.isFinite(row.grade)
      ? round(flatEquivalentDistance(row.speed, row.grade), 2) : null);
  }
  return profile;
}

const SPLIT_COLUMNS=[
  ['km',1_000_000],['movingSec',10],['elapsedSec',10],['hr',1],['cad',1],['gain',10],['loss',10],['gapSec',10]
];

// Delta coding keeps complete kilometre rows in the journal for long recordings.
export function packSplits(splits) {
  const bytes=[],previous=SPLIT_COLUMNS.map(()=>0);
  for(const split of splits){
    SPLIT_COLUMNS.forEach(([key,scale],i)=>{
      const reading=split[key];
      let value=0;
      if(Number.isFinite(reading)){
        const integer=Math.round(reading*scale),delta=integer-previous[i];
        previous[i]=integer;
        value=(delta>=0?2*delta:-2*delta-1)+1;
      }
      while(value>=128){bytes.push((value%128)+128);value=Math.floor(value/128);}
      bytes.push(value);
    });
  }
  return btoa(String.fromCharCode(...bytes));
}

export function unpackSplits(encoded) {
  if(typeof encoded!=='string'||encoded.length>100_000)throw Error('Invalid packed splits.');
  const bytes=atob(encoded),previous=SPLIT_COLUMNS.map(()=>0),rows=[];
  let index=0;
  while(index<bytes.length){
    const row={};
    SPLIT_COLUMNS.forEach(([key,scale],i)=>{
      let value=0,shift=0,byte=0;
      do{
        if(index>=bytes.length||shift>28)throw Error('Invalid packed splits.');
        byte=bytes.charCodeAt(index++);
        value+=(byte%128)*2**shift;
        shift+=7;
      }while(byte>=128);
      if(!value){row[key]=null;return;}
      const delta=value-1;
      previous[i]+=delta%2?-(delta+1)/2:delta/2;
      row[key]=previous[i]/scale;
    });
    rows.push(row);
  }
  return rows;
}

export function activitySplits(analysis) {
  if(!Array.isArray(analysis?.splits))return [];
  return typeof analysis.splitOverflow==='string'?unpackSplits(analysis.splitOverflow):analysis.splits;
}
