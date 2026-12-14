import {VI} from './vi.mjs?v=0.12.0';

const LOCALE_KEY='stride-ui-language';
const LOCALES={en:'en-GB',vi:'vi-VN'};
const TOKEN=/\uE000(\d+)\uE001/g;
const escapeRegex=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const escapeMarkup=value=>value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const fromTokens=text=>text.replace(TOKEN,'{}');
const format=(template,values)=>{
 let index=0;
 return template.replace(/\{(\d*)\}/g,(_,slot)=>values[slot?Number(slot)-1:index++]??'');
};
const patterns=Object.keys(VI).filter(key=>key.includes('{}')&&key.replaceAll('{}','').trim().length>10)
 .map(key=>[new RegExp('^'+key.split('{}').map(escapeRegex).join('(.+?)')+'$','u'),key]);
let language='en';

export function useLanguage(next,storage=globalThis.localStorage) {
 if(!Object.hasOwn(LOCALES,next))return false;
 language=next;
 try { storage?.setItem(LOCALE_KEY,language); } catch {}
 return true;
}

export function loadLanguage(storage=globalThis.localStorage) {
 let saved;
 try { saved=storage?.getItem(LOCALE_KEY); } catch {}
 language=saved==='vi'?'vi':'en';
 return language;
}

export const activeLanguage=()=>language;
export const locale=()=>LOCALES[language];

export function t(source) {
 if(language!=='vi'||typeof source!=='string'||!source)return source;
 const core=source.trim();
 if(Object.hasOwn(VI,core))return source.replace(core,()=>VI[core]);
 for(const [re,key] of patterns){
  const match=re.exec(core);
  if(match)return source.replace(core,()=>format(VI[key],match.slice(1)));
 }
 return source;
}

function markupText(source) {
 return source.replace(/^(\s*)((?:\uE000\d+\uE001\s*)*)(.*?)(\s*)$/s,(full,before,leading,body,after)=>{
  const entire=leading+body;
  for(const [prefix,value] of [['',entire],[leading,body]]){
   const key=fromTokens(value);
   if(!Object.hasOwn(VI,key))continue;
   const holders=Array.from(value.matchAll(TOKEN),match=>match[0]);
   return before+prefix+format(escapeMarkup(VI[key]),holders)+after;
  }
  return full;
 });
}

// Localize static text and accessibility attributes. Interpolations stay separate
// so the renderer never translates names, notes, HTML or form values as a side effect.
export function html(strings,...values) {
 if(language==='en')return strings.reduce((result,part,i)=>i?result+values[i-1]+part:part,'');
 const skeleton=strings.reduce((result,part,i)=>i?result+'\uE000'+(i-1)+'\uE001'+part:part,'');
 const localized=skeleton.replace(/<(?:"[^"]*"|'[^']*'|[^'">])*>|[^<]+/g,chunk=>
  chunk.startsWith('<')?chunk.replace(/\b(?:title|aria-label|alt|placeholder)="([^"]*)"/g,
   (attr,value)=>attr.slice(0,attr.indexOf('"')+1)+markupText(value)+'"'):markupText(chunk));
 return localized.replace(TOKEN,(_,index)=>String(values[Number(index)]));
}
