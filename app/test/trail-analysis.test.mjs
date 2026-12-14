import test from 'node:test';
import assert from 'node:assert/strict';
import {runningCost,flatEquivalentDistance} from '../dist/trail-analysis.mjs';
import {analyzeTrack} from '../dist/track-analysis.mjs';
import {trailRecording,recordingXml} from './fixtures/track-helpers.mjs';
import {parseActivityFile} from '../dist/activity-import.mjs';

test('Minetti flat cost, uphill pace direction and scale limits',()=>{
 assert.equal(runningCost(0),3.6);
 assert.equal(flatEquivalentDistance(1000,0),1000);
 assert.ok(360/flatEquivalentDistance(1000,.15)<360/1000);
 assert.equal(runningCost(1),runningCost(.45));
 assert.equal(runningCost(-1),runningCost(-.45));
});

test('trail recognizes a climb and descent, power hiking, VAM and gain/loss',()=>{
 const points=trailRecording();
 const result=analyzeTrack(points,{context:'trail',hrMax:190}),t=result.terrain;
 assert.ok(Math.abs(t.gain-60)<=3);
 assert.ok(Math.abs(t.loss-60)<=3);
 assert.ok(t.hikeMin>5);
 assert.equal(result.summary.walks.length,0);
 assert.ok(t.vam>0);
 assert.ok(Math.abs(t.climbMin+t.flatMin+t.descentMin+t.unknownMin-result.summary.movingMin)<.3);
 assert.equal(result.effort.runningIndex,null);
 assert.equal(result.effort.efficiency.driftPct,null);
 const [imported]=parseActivityFile(recordingXml(points,'gpx',{sport:'TrailRun'}),'trail.gpx',{hrMax:190});
 assert.equal(imported.elevationGain,t.gain);
 assert.equal(imported.elevationLoss,t.loss);
 assert.equal(imported.analysis.terrain.hikeMin,t.hikeMin);
});
