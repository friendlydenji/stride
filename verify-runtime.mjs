import fs from 'node:fs';
import assert from 'node:assert/strict';
import {empiricalRacePrediction} from './app/dist/race-population.mjs';

const heldOut = JSON.parse(fs.readFileSync('pairs.json')).filter(row=>row.group===3);
const expected = JSON.parse(fs.readFileSync('test-results.json'));
const report = {};
for (const goal of ['hm','fm']) {
 const rows = heldOut.filter(row=>row.goal===goal);
 let totalWeight=0, base=0, adjusted=0, constant=0;
 for (const row of rows) {
  const args = {goal,sourceKm:row.sourceKm,sourceMinutes:row.sourceMinutes,rawMinutes:row.base};
  const volume = empiricalRacePrediction({...args,weeklyKm:row.weeklyKm});
  const missing = empiricalRacePrediction({...args,weeklyKm:null});
  assert.equal(volume.method,'volume');
  assert.equal(missing.method,'constant');
  totalWeight += row.weight;
  base += row.weight*Math.abs(row.base-row.actual);
  adjusted += row.weight*Math.abs(volume.timeMinutes-row.actual);
  constant += row.weight*Math.abs(missing.timeMinutes-row.actual);
 }
 const actual = {baseMAE:base/totalWeight,improvedMAE:adjusted/totalWeight,constantMAE:constant/totalWeight,n:rows.length};
 for(const [key,reference] of [['baseMAE','vdot'],['improvedMAE','improved'],['constantMAE','constant']]) {
  assert.ok(Math.abs(actual[key]-expected[goal][reference].mae)<1e-9);
 }
 report[goal]=actual;
}
console.log(JSON.stringify(report,null,2));
