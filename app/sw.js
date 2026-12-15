const prefix="staynest:"+self.registration.scope+":";
const version=prefix+"d2f26e08c7ab25d7";
const assets=["NOTICE.txt","assets/api-BOoAEiB7.js","assets/dm-sans-latin-ext-wght-normal-BOFOeGcA.woff2","assets/dm-sans-latin-wght-normal-Xz1IZZA0.woff2","assets/map-t89Q5Wk_.js","assets/mobile-C8APiwdk.js","assets/mobile-nVJhNu7K.css","assets/newsreader-latin-ext-wght-italic-DFS986qL.woff2","assets/newsreader-latin-ext-wght-normal-C-3rgBeH.woff2","assets/newsreader-latin-wght-italic-Bxi8ein9.woff2","assets/newsreader-latin-wght-normal-CCVVNp6i.woff2","assets/newsreader-vietnamese-wght-italic-xAqemagA.woff2","assets/newsreader-vietnamese-wght-normal-Czsa-EzN.woff2","assets/scenarios-DdlX_q-d.js","assets/sql-wasm-browser-Bu87Kycj.wasm","city.webp","coast.webp","favicon.svg","heritage.webp","hills.webp","icon-192.png","icon-512.png","index.html","install.js","manifest.webmanifest","mobile.html","munnar.webp","places.webp","stays.webp"];
const base=self.registration.scope;
self.addEventListener("install",event=>{
  event.waitUntil(caches.open(version).then(cache=>cache.addAll(assets.map(f=>new Request(new URL(f,base),{cache:"reload"})))));
});
self.addEventListener("activate",event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==version).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",event=>{
 const request=event.request;
 if(request.method!=="GET"||!request.url.startsWith(base))return;
 const name=new URL(request.url).pathname.slice(new URL(base).pathname.length)||"index.html";
 if(!assets.includes(name))return;
 event.respondWith(caches.open(version).then(cache=>cache.match(new URL(name,base).href)).then(cached=>cached||fetch(request)));
});