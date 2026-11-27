import {Preferences} from '@capacitor/preferences';
const key='stride-training-v2';
try{const {value}=await Preferences.get({key});if(value)localStorage.setItem(key,value);}catch{}
let writes=Promise.resolve();
window.StrideNativeStorage={save(value){writes=writes.then(()=>Preferences.set({key,value})).catch(()=>{});return writes;}};
await import('../dist/app.mjs');
