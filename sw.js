'use strict';
importScripts('./config.js');
const PREFIX='anotador-imagenes:'+self.registration.scope+':';
const CACHE=PREFIX+'v'+APP_CONFIG.cacheRevision+'-'+APP_CONFIG.version;
const FILES=["./", "./app.js", "./config.js", "./geometry.js", "./i18n.js", "./icons/app/icon-192.png", "./icons/app/icon-512.png", "./icons/ui/about.svg", "./icons/ui/annotation.svg", "./icons/ui/arrow-curve.svg", "./icons/ui/arrow-straight.svg", "./icons/ui/clear.svg", "./icons/ui/close-panel.svg", "./icons/ui/drop.svg", "./icons/ui/export.svg", "./icons/ui/fit.svg", "./icons/ui/hand.svg", "./icons/ui/image.svg", "./icons/ui/language.svg", "./icons/ui/open.svg", "./icons/ui/settings.svg", "./icons/ui/theme-dark.svg", "./icons/ui/theme-light.svg", "./icons/ui/theme-system.svg", "./icons/ui/undo.svg", "./icons/ui/zoom-in.svg", "./icons/ui/zoom-out.svg", "./index.html", "./manifest.json", "./model.js", "./styles.css", "./viewport.js"];
self.addEventListener('install',event=>{
  // Descarga una versión completa, sin reutilizar respuestas de la caché HTTP.
  // No usar skipWaiting: las sesiones abiertas conservan su versión hasta cerrarse.
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES.map(file=>new Request(new URL(file,self.registration.scope),{cache:'reload'})))));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET'||!event.request.url.startsWith(self.registration.scope))return;
  event.respondWith(caches.open(CACHE).then(async cache=>{
    const cached=await cache.match(event.request);
    // Iconos reemplazables: si hay servidor, actualiza el recurso al recargar;
    // si no lo hay, continúa utilizando la copia offline.
    if(new URL(event.request.url).pathname.includes('/icons/ui/')){
      try {
        const res=await fetch(event.request,{cache:'no-cache'});
        if(res.ok){await cache.put(event.request,res.clone());return res;}
      } catch(_){}
      if(cached)return cached;
    }
    if(cached)return cached;
    try{return await fetch(event.request);}
    catch(error){if(event.request.mode==='navigate'){const page=await cache.match('./index.html');if(page)return page;}throw error;}
  }));
});
