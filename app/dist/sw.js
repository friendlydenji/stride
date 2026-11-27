const CACHE='stride-shell-0.9.0';
const SHELL=['./','./index.html','./style.css?v=0.9','./app.mjs?v=0.9','./engine.mjs?v=0.9','./program.mjs?v=0.9','./progression.mjs?v=0.9','./review-model.mjs?v=0.9','./response-model.mjs?v=0.9','./calendar-plan.mjs?v=0.9','./records.mjs?v=0.9','./activity-role.mjs?v=0.9','./race-population.mjs?v=0.9','./vdot.mjs?v=0.9','./activity-import.mjs?v=0.9','./manifest.webmanifest','./favicon.svg','./icons/icon-192.png','./icons/icon-512.png'];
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
