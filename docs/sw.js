/* Pa'labra sin internet.
   Página, estilos y código: primero la red (siempre lo último) y, si falla o tarda, la copia guardada.
   Diccionario, letras e iconos: primero la copia guardada, y se actualiza por detrás para la próxima vez. */
const CACHE='palabra-1';
const BASE=['./','css/app.css','js/app.js','manifest.webmanifest','datos/diccionario-es.json',
  'fonts/outfit-latin-wght-normal.woff2','fonts/outfit-latin-ext-wght-normal.woff2',
  'fonts/literata-latin-wght-normal.woff2','fonts/literata-latin-ext-wght-normal.woff2',
  'icons/icon.svg','icons/icon-192.png'];
const ESPERA=3000;

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(BASE)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('palabra-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});

async function traer(req,key){
  const r=await fetch(req,{cache:'no-cache'});
  if(r.ok){
    const c=await caches.open(CACHE),old=await c.match(key),tag=r.headers.get('etag');
    if(!old||!tag||old.headers.get('etag')!==tag)await c.put(key,r.clone());
  }
  return r;
}
self.addEventListener('fetch',e=>{
  const req=e.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==location.origin)return;
  const nav=req.mode==='navigate';
  /* Solo la portada se guarda como './'; otras páginas y archivos van directo a la red. */
  const inicio=new URL('./',self.registration.scope).pathname;
  if(nav&&url.pathname!==inicio&&url.pathname!==inicio+'index.html')return;
  const key=nav?'./':req.url.split('?')[0];
  const red=traer(nav?url.href:req,key);
  e.waitUntil(red.catch(()=>{}));
  const fijo=/\/(datos|fonts|icons)\//.test(url.pathname);
  e.respondWith((async()=>{
    const c=await caches.open(CACHE),guardada=await c.match(key);
    if(!guardada)return red;
    if(fijo)return guardada;
    return Promise.race([red.catch(()=>guardada),new Promise(r=>setTimeout(()=>r(guardada),ESPERA))]);
  })());
});
