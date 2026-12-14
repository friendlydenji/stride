import {icon} from './icons.mjs?v=0.12.0';

import {t} from './i18n.mjs?v=0.12.0';

export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function field(label,name,value='',attrs='',hint=''){return `<label class="field"><span>${esc(t(label))}</span><input name="${name}" value="${esc(value)}" ${attrs.replace(/\bplaceholder="([^"]*)"/g,(_,text)=>`placeholder="${esc(t(text))}"`)}>${hint?`<small>${esc(t(hint))}</small>`:''}</label>`;}
export function select(label,name,options,value){return `<label class="field"><span>${esc(t(label))}</span><div class="select-wrap"><select name="${name}">${options.map(([v,l])=>`<option value="${esc(v)}" ${String(v)===String(value)?'selected':''}>${esc(t(l))}</option>`).join('')}</select>${icon('chevron')}</div></label>`;}
