// Built into the Pages distribution only. Cache one audited public document.
// Nothing from a user's session or from cross-origin requests is persisted.
const version='9a35f3fc73b0a885411b76e55c7284c5059fa8a1daeba73a26eeb69ef8f3b3d5';
const base=new URL(self.registration.scope);
const entry=new URL('index.html',base).href;
const prefix='darntape-page:'+base.pathname+':';
const current=prefix+version;
async function valid(r) {
  if(!r.ok||r.redirected||!r.headers.get('content-type')?.includes('text/html'))return false;
  const hash=await crypto.subtle.digest('SHA-256',await r.clone().arrayBuffer());
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')===version;
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const doc=await fetch(entry,{credentials:'omit',cache:'no-store',redirect:'error'});
  if(!await valid(doc))throw Error('Wait for the matching Pages build.');
  await (await caches.open(current)).put(entry,doc);
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const names=await caches.keys();
  await Promise.all(names.filter(n=>n.startsWith(prefix)&&n!==current).map(n=>caches.delete(n)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.mode!=='navigate'||req.method!=='GET')return;
  const url=new URL(req.url);
  url.search='';url.hash='';
  if(url.href!==entry&&url.href!==base.href)return;
  event.respondWith((async()=>{
    // The browser checks sw.js on a new visit. Each new worker verifies
    // and installs its own version before it replaces this one.
    const copy=await caches.match(entry,{cacheName:current}).catch(()=>null);
    return copy||fetch(req);
  })());
});
