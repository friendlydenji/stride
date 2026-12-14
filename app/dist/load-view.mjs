import {html,t as translate} from './i18n.mjs?v=0.12.0';
import {esc} from './form-fields.mjs?v=0.12.0';

const signed=(n,num)=>(n>0?'+':n<0?'−':'')+num(Math.abs(n));
// Two lines (fitness solid, fatigue dashed) so the chart does not rely on colour alone.
function chart(points){
 if(points.length<2)return '';
 const W=300,H=84,max=Math.max(1,...points.flatMap(p=>[p.fitness,p.fatigue])),x=i=>(i/(points.length-1))*W,y=v=>H-4-(v/max)*(H-10);
 const line=key=>points.map((p,i)=>`${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ');
 return html`<svg class="load-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Fitness and fatigue over the last ${points.length} days"><polyline class="load-fitness" points="${line('fitness')}" fill="none"/><polyline class="load-fatigue" points="${line('fatigue')}" fill="none"/></svg><div class="load-legend"><span><i class="load-fitness"></i>Fitness (42-day average)</span><span><i class="load-fatigue"></i>Fatigue (7-day average)</span></div>`;
}

export function trainingLoadMarkup(r,{num,short}){
 if(!r)return '';
 const head=html`<div class="section-title"><h2>Training load</h2><span class="muted">Session effort = minutes × RPE</span></div>`;
 if(!r.enough)return html`<section class="card history-card load-card">${head}<p class="muted">${esc(translate(r.reason))} Fitness and fatigue are not estimated from less.</p></section>`;
 const ratio=r.ratioPct==null?'':r.ratioPct===0?'Your last 7 days match your 6-week average load.':`Your last 7 days are ${Math.abs(r.ratioPct)}% ${r.ratioPct>0?'above':'below'} your 6-week average load.`;
 return html`<section class="card history-card load-card">${head}<div class="comparison-metrics"><div><small>Fitness</small><strong>${num(r.fitness)}</strong><span>42-day average</span></div><div><small>Fatigue</small><strong>${num(r.fatigue)}</strong><span>7-day average</span></div><div><small>Form</small><strong>${signed(r.form,num)}</strong><span>fitness − fatigue before today</span></div>${r.rampPerWeek==null?'':html`<div><small>Weekly change</small><strong>${signed(r.rampPerWeek,num)}</strong><span>in fitness over 7 days</span></div>`}</div>${chart(r.points)}${r.building?html`<p class="prescription-note">Building: ${r.history} of 42 days of history. Fitness starts from zero, so it reads low and the comparison with your average is hidden until 42 days are logged.</p>`:''}${ratio?html`<p class="prescription-note">${esc(translate(ratio))}</p>`:''}<p class="prescription-note">From ${r.activities} logged sessions since ${esc(short(r.firstDate))}, including today. It uses the effort you rate after each session, so it counts strength and cross-training too. Strava API records are excluded. This describes your recent load only: it is not a readiness score or an injury prediction, and it does not change your plan.</p></section>`;
}
