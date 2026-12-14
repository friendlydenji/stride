import {readFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {parseActivityFile} from '../dist/activity-import.mjs';
import {detectedRole} from '../dist/activity-role.mjs';
import {analyzeTrack} from '../dist/track-analysis.mjs';

const directory=resolve(process.argv[2]||'test/fixtures');
const labels=JSON.parse(await readFile(resolve(directory,'labels.json'),'utf8'));
if(!Array.isArray(labels)||!labels.length)throw Error('labels.json must contain at least one labelled recording.');
const kinds=['easy','long','quality','recovery','other','unavailable'];
const table=Object.fromEntries(kinds.map(role=>[role,Object.fromEntries(kinds.map(key=>[key,0]))]));
let matched=0;
for(const entry of labels) {
  if(!kinds.includes(entry.role)||entry.role==='unavailable')throw Error('Expected a confirmed role in labels.json.');
  const {hrMax,context,longMinutes}=entry;
  let analysis;
  if(entry.fixture) {
    const helpers=await import('../test/fixtures/track-helpers.mjs');
    analysis=analyzeTrack(helpers.pointsFor(entry.fixture),{hrMax,context,longMinutes});
  } else {
    const file=resolve(directory,entry.file);
    if(!file.startsWith(directory+sep))throw Error('Recording paths must stay under the chosen directory.');
    const original=parseActivityFile(await readFile(file,'utf8'),entry.file,{hrMax,longMinutes,keepTrack:Boolean(context)})[entry.activity??0];
    if(!original)throw Error(`Missing recording: ${entry.file}`);
    if(context) {
      const {applyActivityContext}=await import('../dist/activity-import.mjs');
      analysis=applyActivityContext(original,{context,hrMax,longMinutes}).analysis;
    } else analysis=original.analysis;
  }
  const role=detectedRole(analysis)||'unavailable';
  table[entry.role][role]++;
  if(role===entry.role)matched++;
}
console.log('Confusion matrix (rows: confirmed role, columns: detected role)');
console.table(table);
console.log(`Matched ${matched} of ${labels.length} labelled recordings.`);
