/* Minimal offline-first app shell; images are cached only when requested. */
const PREFIX='kona-legacy-shell-'; // Keep prefix: clean up old 18 MB versioned caches.
const RELEASE='litephase2520261210a';
const CACHE=PREFIX+RELEASE;
const MEDIA=PREFIX+'media-'+RELEASE;
const CORE=["./lite-shell.v1.css?rev=litephase2520261210a","./runtime/lite-shell.v1.js?rev=litephase2520261210a","./write-widgets.v1.css?rev=litephase2520261210a","./runtime/write-widgets.v1.js?rev=litephase2520261210a","./runtime/plan-import.v1.js?rev=litephase2520261210a","./runtime/display-preferences.v1.js?rev=reviewappearancev1","./appearance-presets.v1.css?rev=reviewappearancev1","./assets/onharu-concept-c.png","./runtime/schedule-categories.v1.js?rev=schedulem5v1","./assets/onharu-language-sheep-sunrise.webp","./dark-appearance.v1.css?rev=tutorialwrite20261124c","./ios-keyboard.v1.css?rev=captureios20261122a","./runtime/ios-keyboard.v1.js?rev=captureios20261122a","./runtime/daypart-theme.v1.js","./runtime/settings.58b48f87b05a.js?rev=systemzone20261208b","./assets/onharu-launch-v3.png","./assets/onharu-welcome.png","./icons/onharu-face-wave-512.png","./","./index.html","./app.7cb1b71d4eb6.css?rev=reviewemojiline1","./runtime/legacy-controllers.9a6fbb5e22cc.js?rev=litephase2520261210a","./morning-prayer-anchor.v1.css?rev=litephase2520261210a","./runtime/morning-prayer-rotation.v1.js?rev=inkAssetsEye20261122b","./assets/morning-prayer-01.png","./assets/morning-prayer-02.png","./assets/morning-prayer-03.png","./assets/morning-prayer-04.png","./assets/morning-prayer-05.png","./assets/morning-prayer-06.png","./assets/morning-prayer-07.png","./assets/morning-prayer-08.png","./archive-records.v1.css?rev=alltabuiaudit1","./typography-preview.v1.css?rev=writewidgets20261209a","./review-hierarchy.v1.css?rev=routineseparatev1","./runtime/scripture-memory.v1.js?rev=backlayers1","./runtime/overlay-history.v1.js?rev=litephase2520261210a","./scripture-memory.v1.css?rev=scripturelicensed20261122b","./data/scripture-memory-100.json","./data/scripture-direct-reading.ko.json?rev=nltread10020261125a","./prayer-linked.v1.css?rev=uiarchivecombined1","./runtime/prayer-linked.v1.js?rev=litephase2520261210a","./plan-manage-compact.v1.css?rev=reflection-ko-nav-clean20261115a","./checkin-auto-midday.v1.css?rev=autoclassmidday20261115b","./runtime/plan-manage-compact.v1.js?rev=plantasks20261209a","./manifest.webmanifest","./icons/onharu-face-wave-192.png","./assets/calendar-note-linked.v1.svg","./assets/calendar-note-personal.v1.svg"];
const home=new URL('./',self.registration.scope).href;
const MAX_MEDIA_ENTRIES=16;
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE&&k!==MEDIA).map(k=>caches.delete(k)));
  await self.clients.claim();
 })());
});
self.addEventListener('fetch',event=>{
 const req=event.request, url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin||!url.href.startsWith(home))return;
 if(req.mode==='navigate'){
  event.respondWith(fetch(req).then(async res=>{
   if(res.ok){
    // Keep this cache an internally consistent offline release.
    const html=await res.clone().text();
    if(html.includes('name="kona-release" content="'+RELEASE+'"')){const c=await caches.open(CACHE);await c.put(home,res.clone()).catch(()=>{});}
   }
   return res;
  }).catch(async()=>await (await caches.open(CACHE)).match(home)||Response.error()));
  return;
 }
 const isCore=CORE.some(p=>new URL(p,self.registration.scope).href===url.href);
 if(isCore){event.respondWith(caches.open(CACHE).then(async c=>await c.match(req)||fetch(req).then(res=>{if(res.ok)c.put(req,res.clone()).catch(()=>{});return res;})));return;}
 const isMedia=/\.(png|jpe?g|webp|svg|gif)$/i.test(url.pathname);
 if(isMedia){event.respondWith((async()=>{
  const c=await caches.open(MEDIA), hit=await c.match(req);
  if(hit)return hit;
  try{const res=await fetch(req);if(res.ok){await c.put(req,res.clone()).catch(()=>{});
   const keys=await c.keys();if(keys.length>MAX_MEDIA_ENTRIES)await Promise.all(keys.slice(0,keys.length-MAX_MEDIA_ENTRIES).map(k=>c.delete(k)));}
   return res;
  }catch{return Response.error();}
 })());}
});
