// Generated shell metadata from scripts/sync-assets.mjs.
const CACHE="stride-shell-0.12.0";
const SHELL=["./","./index.html","./activity-backup.mjs?v=0.12.0","./activity-evaluation.mjs?v=0.12.0","./activity-import.mjs?v=0.12.0","./activity-role.mjs?v=0.12.0","./activity-scope.mjs?v=0.12.0","./activity-trends.mjs?v=0.12.0","./advice-state.mjs?v=0.12.0","./advice-view.mjs?v=0.12.0","./advice.mjs?v=0.12.0","./aerobic-profile.mjs?v=0.12.0","./aerobic-view.mjs?v=0.12.0","./anaerobic-test.mjs?v=0.12.0","./app.mjs?v=0.12.0","./benchmark-suggestion.mjs?v=0.12.0","./calendar-plan.mjs?v=0.12.0","./calendar-view.mjs?v=0.12.0","./completion-form.mjs?v=0.12.0","./effort-metrics.mjs?v=0.12.0","./engine.mjs?v=0.12.0","./evaluation-view.mjs?v=0.12.0","./favicon.svg","./form-fields.mjs?v=0.12.0","./foundation.mjs?v=0.12.0","./i18n.mjs?v=0.12.0","./icons.mjs?v=0.12.0","./import-view.mjs?v=0.12.0","./journal-storage.mjs?v=0.12.0","./load-view.mjs?v=0.12.0","./manifest.webmanifest","./program.mjs?v=0.12.0","./progression.mjs?v=0.12.0","./race-population.mjs?v=0.12.0","./race-snapshots.mjs?v=0.12.0","./records.mjs?v=0.12.0","./recovery-context.mjs?v=0.12.0","./recovery-view.mjs?v=0.12.0","./response-model.mjs?v=0.12.0","./review-model.mjs?v=0.12.0","./session-timer.mjs?v=0.12.0","./splits-view.mjs?v=0.12.0","./splits.mjs?v=0.12.0","./style.css?v=0.12.0","./track-analysis.mjs?v=0.12.0","./track-distance.mjs?v=0.12.0","./trail-analysis.mjs?v=0.12.0","./training-load.mjs?v=0.12.0","./vdot.mjs?v=0.12.0","./vi.mjs?v=0.12.0","./icons/icon-192.png","./icons/icon-512.png","./fonts/be-vietnam-pro-latin-400-normal.woff2","./fonts/be-vietnam-pro-latin-600-normal.woff2","./fonts/be-vietnam-pro-latin-700-normal.woff2","./fonts/be-vietnam-pro-vietnamese-400-normal.woff2","./fonts/be-vietnam-pro-vietnamese-600-normal.woff2","./fonts/be-vietnam-pro-vietnamese-700-normal.woff2"];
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
