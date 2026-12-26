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
async function saved(request,url) {
  const state=await caches.match(scope+'offline.json',{cacheName:prefix+'state'});
  if (!state) return;
  const {name}=await state.json();
  if (!name.startsWith(prefix+'files:')) return;
  const key=url.origin+url.pathname;
  const response=await caches.match(key===scope ? scope+'index.html':key,{cacheName:name});
  if (!response) return;
  const range=request.headers.get('Range');
  return range ? partial(response,range):response;
}
async function respond(request,url) {
  // Revalidate the live code, never replace the user's snapshot piecemeal.
  let response;
  try {
    response=await fetch(request,/\.(js|css|html|webmanifest)$/.test(url.pathname) ||
      request.mode==='navigate' ? {cache:'no-cache'}:{});
    if (response.status<500) return response;
  } catch {}
  return await saved(request,url) || response || Response.error();
}
self.addEventListener('fetch',event=>{
  const request=event.request;
  if (request.method!=='GET' || !request.url.startsWith(scope)) return;
  const url=new URL(request.url);
  // An update must get verified server bytes, even with a worker active.
  if (url.searchParams.has('offline-pack') || url.pathname.endsWith('/offline.json')) return;
  event.respondWith(respond(request,url));
});
