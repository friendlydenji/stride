import test from 'node:test';
import assert from 'node:assert/strict';
import {activeLanguage,html,loadLanguage,locale,t,useLanguage} from '../dist/i18n.mjs?v=0.12.0';
import {esc,field,select} from '../dist/form-fields.mjs';
import {evaluationMarkup} from '../dist/evaluation-view.mjs';

test('switching the language stores only a validated UI preference and reloads it',()=>{
 const data=new Map([['stride-training-v2','{"logs":{}}']]);
 const storage={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)};
 assert.equal(loadLanguage(storage),'en');
 assert.equal(t('Training plan'),'Training plan');
 assert.equal(useLanguage('vi',storage),true);
 assert.equal(locale(),'vi-VN');
 assert.equal(t('Training plan'),'Kế hoạch tập luyện');
 assert.equal(useLanguage('invalid',storage),false);
 assert.equal(loadLanguage(storage),'vi');
 assert.equal(activeLanguage(),'vi');
 assert.equal(data.get('stride-training-v2'),'{"logs":{}}');
 assert.equal(useLanguage('en',storage),true);
 assert.equal(locale(),'en-GB');
});

test('markup translates only authored text and accessibility labels, retaining values and user text',()=>{
 useLanguage('vi');
 const userName='Recovery';
 const link=html`<button aria-label="Close" data-action="close" title="Choose date & show workouts">Close</button><strong>${esc(userName)}</strong>`;
 assert.match(link,/aria-label="Đóng"/);
 assert.match(link,/data-action="close"/);
 assert.match(link,/>Đóng<\/button><strong>Recovery<\/strong>/);
 assert.match(field('Activity name · optional','activityName','<Trail>'),/value="&lt;Trail&gt;"/);
 assert.match(select('Activity context','context',[['trail','Trail']],'trail'),/<option value="trail" selected>Đường mòn<\/option>/);
 assert.match(evaluationMarkup(null,[{text:'Fitness comparison needs 2 more comparable activities and a history spanning at least 21 days.'}]),/2 buổi tương đương và lịch sử kéo dài ít nhất 21 ngày/);
 useLanguage('en');
});

test('trail goals and their new display strings have Vietnamese translations',async()=>{
 const {TRAIL_GOALS,TRAIL_BASE_REQUIRED,TRAIL_FORECAST_UNAVAILABLE}=await import('../dist/foundation.mjs');
 const {RUN_TYPES}=await import('../dist/engine.mjs');
 useLanguage('vi');
 for(const text of [...Object.values(TRAIL_GOALS).map(g=>g.name),TRAIL_BASE_REQUIRED,TRAIL_FORECAST_UNAVAILABLE,
  'Trail starting point','Typical weekly running time (min)','Longest recent run (min)','Typical weekly ascent (m)',
  'Foundation scheduled','Ascent target','Trail targets use time, ascent and effort.',
  RUN_TYPES.hill.name,RUN_TYPES.hill.purpose,RUN_TYPES.b2b.name,RUN_TYPES.b2b.purpose]){
  assert.notEqual(t(text),text,text);
 }
 assert.match(t('Choose at least 40 weeks for Trail 100 mile (16 foundation weeks plus 24 preparation weeks).'),/40 tuần.*16 tuần xây nền/);
 useLanguage('en');
});
