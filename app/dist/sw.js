// Generated shell metadata from scripts/sync-assets.mjs.
const CACHE="stride-shell-0.10.2";
const SHELL=["./","./index.html","./activity-backup.mjs?v=0.10.2","./activity-evaluation.mjs?v=0.10.2","./activity-import.mjs?v=0.10.2","./activity-role.mjs?v=0.10.2","./activity-scope.mjs?v=0.10.2","./activity-trends.mjs?v=0.10.2","./app.mjs?v=0.10.2","./benchmark-suggestion.mjs?v=0.10.2","./calendar-plan.mjs?v=0.10.2","./calendar-view.mjs?v=0.10.2","./completion-form.mjs?v=0.10.2","./effort-metrics.mjs?v=0.10.2","./engine.mjs?v=0.10.2","./evaluation-view.mjs?v=0.10.2","./favicon.svg","./form-fields.mjs?v=0.10.2","./icons.mjs?v=0.10.2","./import-view.mjs?v=0.10.2","./journal-storage.mjs?v=0.10.2","./load-view.mjs?v=0.10.2","./manifest.webmanifest","./program.mjs?v=0.10.2","./progression.mjs?v=0.10.2","./race-population.mjs?v=0.10.2","./race-snapshots.mjs?v=0.10.2","./records.mjs?v=0.10.2","./recovery-context.mjs?v=0.10.2","./recovery-view.mjs?v=0.10.2","./response-model.mjs?v=0.10.2","./review-model.mjs?v=0.10.2","./session-timer.mjs?v=0.10.2","./splits-view.mjs?v=0.10.2","./splits.mjs?v=0.10.2","./style.css?v=0.10.2","./track-analysis.mjs?v=0.10.2","./track-distance.mjs?v=0.10.2","./trail-analysis.mjs?v=0.10.2","./training-load.mjs?v=0.10.2","./vdot.mjs?v=0.10.2","./icons/icon-192.png","./icons/icon-512.png"];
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
