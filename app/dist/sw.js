// Generated shell metadata from scripts/sync-assets.mjs.
const CACHE="stride-shell-0.10.0";
const SHELL=["./","./index.html","./activity-import.mjs?v=0.10.0","./activity-role.mjs?v=0.10.0","./app.mjs?v=0.10.0","./calendar-plan.mjs?v=0.10.0","./calendar-view.mjs?v=0.10.0","./completion-form.mjs?v=0.10.0","./engine.mjs?v=0.10.0","./favicon.svg","./form-fields.mjs?v=0.10.0","./icons.mjs?v=0.10.0","./import-view.mjs?v=0.10.0","./journal-storage.mjs?v=0.10.0","./manifest.webmanifest","./program.mjs?v=0.10.0","./progression.mjs?v=0.10.0","./race-population.mjs?v=0.10.0","./race-snapshots.mjs?v=0.10.0","./records.mjs?v=0.10.0","./response-model.mjs?v=0.10.0","./review-model.mjs?v=0.10.0","./session-timer.mjs?v=0.10.0","./style.css?v=0.10.0","./vdot.mjs?v=0.10.0","./icons/icon-192.png","./icons/icon-512.png"];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('stride-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
 const url=new URL(event.request.url);
 // OAuth/API responses must always use the network, including navigation requests.
 if(url.pathname.startsWith('/api/'))return;
 const known=SHELL.some(path=>new URL(path,self.registration.scope).href===url.href);
 if(event.request.mode==='navigate'){
  event.respondWith(fetch(event.request).catch(()=>caches.match(new URL('./index.html',self.registration.scope).href)));return;
 }
 if(known)event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request)));
});
