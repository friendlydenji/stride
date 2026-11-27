import fs from 'node:fs';import assert from 'node:assert/strict';
import {empiricalRacePrediction} from './app/dist/race-population.mjs';
const rows=JSON.parse(fs.readFileSync('pairs.json')).filter(r=>r.group===3),result={};
for(const goal of ['hm','fm']){const a=rows.filter(r=>r.goal===goal);let w=0,base=0,improved=0,fallbacks=0;for(const r of a){const p=empiricalRacePrediction({goal,sourceKm:r.sourceKm,sourceMinutes:r.sourceMinutes,weeklyKm:r.weeklyKm,rawMinutes:r.base});w+=r.weight;base+=r.weight*Math.abs(r.base-r.actual);improved+=r.weight*Math.abs(p.timeMinutes-r.actual);if(!p.applied)fallbacks++;}result[goal]={baseMAE:base/w,improvedMAE:improved/w,fallbacks,n:a.length};assert.ok(improved<base*.95);}
console.log(JSON.stringify(result,null,2));fs.writeFileSync('runtime-results.json',JSON.stringify(result,null,2));
