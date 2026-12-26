'use strict';
// Only installed by a successful explicit download. Different Pages projects
// on the same origin must never share a cache or intercept each other's URLs.
const scope=self.registration.scope;
const prefix='eclipse-offline:'+scope+'|';
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));

async function partial(response,header) {
  const range=/^bytes=(\d*)-(\d*)$/i.exec(header);
  if (!range || !(range[1] || range[2])) return response;
  const blob=await response.blob();
  const size=blob.size;
  const first=range[1] ? Number(range[1]):Math.max(0,size-Number(range[2]));
  const last=range[1] && range[2] ? Math.min(size-1,Number(range[2])):size-1;
  if (first>last) return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
  return new Response(blob.slice(first,last+1),{status:206,headers:{
    'Content-Type':blob.type,'Accept-Ranges':'bytes','Content-Length':last-first+1,
    'Content-Range':'bytes '+first+'-'+last+'/'+size
  }});
}
// A saved installation starts from the same complete snapshot online and
// offline. Only a user-confirmed, verified update changes the active cache.
// Keep an open Cache handle for each document so another tab can update
// without swapping files during this page's startup.
const sessions=new Map();
async function snapshot(event) {
  const id=event.resultingClientId || event.clientId;
  if (id && sessions.has(id)) return sessions.get(id);
  const state=await caches.match(scope+'offline.json',{cacheName:prefix+'state'});
  if (!state) return;
  const {name}=await state.json();
  if (!name.startsWith(prefix+'files:') || !await caches.has(name)) return;
  const cache=await caches.open(name);
  if (id) sessions.set(id,cache);
  return cache;
}
async function respond(event,url) {
  const {request}=event;
  const cache=await snapshot(event);
  if (!cache) return fetch(request);
  const key=url.origin+url.pathname;
  const response=await cache.match(key===scope ? scope+'index.html':key);
  // Never patch a missing game file with one from a different build.
  if (!response) return new Response('Файл отсутствует в сохранённой версии.',{status:404});
  const range=request.headers.get('Range');
  return range ? partial(response,range):response;
}
self.addEventListener('fetch',event=>{
  const request=event.request;
  if (request.method!=='GET' || !request.url.startsWith(scope)) return;
  const url=new URL(request.url);
  // An update must get verified server bytes, even with a worker active.
  if (url.searchParams.has('offline-pack') || url.pathname.endsWith('/offline.json')) return;
  if (request.mode==='navigate') {
    const prior=[...sessions.keys()];
    event.waitUntil(self.clients.matchAll().then(list=>{
      const open=new Set(list.map(client=>client.id));
      for (const id of prior) if (!open.has(id)) sessions.delete(id);
    }));
  }
  event.respondWith(respond(event,url));
});
