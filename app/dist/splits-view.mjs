import {html,t as translate} from './i18n.mjs?v=0.12.0';
import {activitySplits} from './splits.mjs?v=0.12.0';
import {esc} from './form-fields.mjs?v=0.12.0';

function chart(profile, title, series) {
  const width=480, height=105, pad=10;
  const distances=profile?.d;
  if(!Array.isArray(distances)||!distances.length||!distances.every(Number.isFinite)||distances.at(-1)<=0)return '';
  const values=series.flatMap(({values})=>Array.isArray(values)?values.filter(Number.isFinite):[]);
  if(!values.length)return '';
  const min=Math.min(...values),span=Math.max(...values)-min||1, distance=distances.at(-1);
  const paths=series.map(({values,color})=>{
    if(!Array.isArray(values))return '';
    let open=false;
    const path=distances.map((at,i)=>{
      const value=values[i];
      if(!Number.isFinite(value)){open=false;return '';}
      const x=pad+(width-2*pad)*at/distance,y=height-pad-(height-2*pad)*(value-min)/span;
      const command=open?'L':'M';
      open=true;
      return `${command}${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join(' ');
    return html`<path d="${path}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
  }).join('');
  return html`<figure class="track-chart"><figcaption>${esc(translate(title))} · ${min.toFixed(1)}–${(Math.max(...values)).toFixed(1)}</figcaption><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(translate(title))} by distance">${paths}</svg></figure>`;
}

export function splitsMarkup(analysis,{pace}) {
  const splits=activitySplits(analysis);
  if(!splits.length)return '';
  const profile=analysis.profile;
  const toPace=values=>Array.isArray(values)?values.map(v=>v>0?1000/60/v:null):[];
  const timed=(seconds,km)=>Number.isFinite(seconds)&&seconds>0&&km>0?esc(pace(seconds/60/km)):'—';
  const value=n=>Number.isFinite(n)?esc(n):'—';
  const trail=Boolean(analysis.terrain);
  return html`<section class="comparison-card"><h3>Kilometre splits</h3><details><summary>Moving pace and measurements by distance</summary><div class="response-table-scroll"><table class="response-table"><thead><tr><th>Split</th><th>Distance (km)</th><th>Moving pace</th><th>Elapsed (min)</th><th>HR (bpm)</th><th>Cadence (spm)</th><th>Gain (m)</th><th>Loss (m)</th>${trail?html`<th>GAP</th>`:''}</tr></thead><tbody>${splits.map((s,i)=>html`<tr><th>${i+1}</th><td>${value(s.km)}</td><td>${timed(s.movingSec,s.km)}</td><td>${Number.isFinite(s.elapsedSec)?(s.elapsedSec/60).toFixed(1):'—'}</td><td>${value(s.hr)}</td><td>${value(s.cad)}</td><td>${value(s.gain)}</td><td>${value(s.loss)}</td>${trail?html`<td>${timed(s.gapSec,s.km)}</td>`:''}</tr>`).join('')}</tbody></table></div></details>${
    chart(profile,trail?translate('Moving pace / estimated GAP (min/km)'):translate('Moving pace (min/km)'),[
      {values:toPace(profile?.spd),color:'currentColor'},{values:toPace(profile?.gap),color:'#c14e29'}])}
    ${trail&&profile?.gap?.some(Number.isFinite)?html`<p class="prescription-note">Pace is the solid foreground series. Estimated GAP is orange.</p>`:''}
    ${chart(profile,'Elevation (m)',[{values:profile?.ele,color:'currentColor'}])}
    ${chart(profile,'Heart rate (bpm)',[{values:profile?.hr,color:'currentColor'}])}</section>`;
}

export function terrainMarkup(terrain,{num,pace}) {
  if(!terrain)return '';
  const cells=[
    ['Climbing',terrain.climbMin,'min'],['Flat',terrain.flatMin,'min'],['Descending',terrain.descentMin,'min'],
    ['Unclassified terrain',terrain.unknownMin,'min'],['Power hiking',terrain.hikeMin,'min'],
    ['Elevation gain',terrain.gain,'m'],['Elevation loss',terrain.loss,'m'],['Sustained-climb VAM',terrain.vam,'m/h'],
    ['Climb heart rate',terrain.climbHr,'bpm'],['Flat heart rate',terrain.flatHr,'bpm'],['Descent heart rate',terrain.descentHr,'bpm'],
    ['Kilometres of effort',terrain.kmEffort,'km'],['Estimated GAP',terrain.gapPace,'min/km']
  ];
  return html`<section class="comparison-card"><h3>Trail terrain</h3><div class="comparison-metrics">${cells.filter(([,n])=>Number.isFinite(n)).map(([label,n,unit])=>html`<div><small>${translate(label)}</small><strong>${unit==='min/km'?esc(pace(n)):num(n)} ${unit}</strong></div>`).join('')}</div><p class="prescription-note">Elevation and grade-adjusted pace are estimates. GAP uses running segments with measured grade.</p></section>`;
}
