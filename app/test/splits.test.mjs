import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSplits,buildProfile} from '../dist/splits.mjs';

test('splits partition distance, moving and elapsed time, using time-weighted HR and cadence',()=>{
 const rows=[
  {d:500,dt:200,hr:140,cad:80,kind:'run',grade:0,gain:10,loss:0},
  {d:750,dt:300,hr:160,cad:90,kind:'run',grade:0,gain:0,loss:15},
  {d:0,dt:30,hr:128,cad:0,kind:'stop'}
 ];
 const result=buildSplits(rows,{trail:true});
 assert.equal(result.reduce((sum,s)=>sum+1000*s.km,0),1250);
 assert.deepEqual(result.map(s=>[s.movingSec,s.elapsedSec,s.hr,s.cad,s.gain,s.loss,s.gapSec]),[
  [400,400,150,170,10,10,400],[100,130,160,180,0,5,100]
 ]);
});

test('profile is distance-based, bounded and contains no coordinates',()=>{
 const rows=Array.from({length:900},(_,i)=>({d:i?5:0,ele:12,speed:5,hr:i%2?142:null,kind:'run',lat:10,lon:106}));
 const profile=buildProfile(rows);
 assert.equal(profile.d.length,120);
 assert.equal(profile.d[0],0);
 assert.equal(profile.d.at(-1),4495);
 assert.deepEqual(Object.keys(profile),['step','d','ele','spd','hr']);
});

import {packSplits,unpackSplits} from '../dist/splits.mjs';
test('sub-metre partial splits remain valid and packed rows round-trip',()=>{
 const rows=[{d:1000.01,dt:400,hr:149,cad:83,kind:'run',grade:.05,gain:40,loss:0}];
 const splits=buildSplits(rows,{trail:true});
 assert.equal(splits[1].km,.00001);
 assert.deepEqual(unpackSplits(packSplits(splits)),splits);
 assert.throws(()=>unpackSplits('gA=='),/Invalid packed splits/);
});
