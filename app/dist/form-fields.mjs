import {icon} from './icons.mjs?v=0.10.1';

export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function field(label,name,value='',attrs='',hint=''){return `<label class="field"><span>${label}</span><input name="${name}" value="${esc(value)}" ${attrs}>${hint?`<small>${hint}</small>`:''}</label>`;}
export function select(label,name,options,value){return `<label class="field"><span>${label}</span><div class="select-wrap"><select name="${name}">${options.map(([v,l])=>`<option value="${esc(v)}" ${String(v)===String(value)?'selected':''}>${esc(l)}</option>`).join('')}</select>${icon('chevron')}</div></label>`;}
