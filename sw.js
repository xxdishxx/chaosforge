'use strict';
const CACHE = 'chaosforge-static-v3';
const SHELL = ['./', './index.html', './lab.html', './markets.html', './features.html', './docs.html', './site.css', './site.js', './stress.js', './geist-sans.woff2', './geist-mono.woff2', './plex-Regular.woff2', './plex-Medium.woff2', './plex-Bold.woff2'];
const knownPaths = new Set(SHELL.map(x=>new URL(x,self.registration.scope).pathname));
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('chaosforge-static-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch', event => {
  const request=event.request, url=new URL(request.url);
  if(request.method!=='GET' || url.origin!==self.location.origin || !knownPaths.has(url.pathname))return;
  const key=new URL(url.pathname,url.origin).href;
  event.respondWith(fetch(request).then(response=>{
    if(response.ok) {const copy=response.clone();event.waitUntil(caches.open(CACHE).then(c=>c.put(key,copy)).catch(()=>{}));return response;}
    return caches.match(key).then(r=>r||response);
  }).catch(async()=>await caches.match(key)||Response.error()));
});
