/* Sirve las fotos y adjuntos privados: la app pide /_blob/<id> y aquí se traen
   desde Supabase con la sesión de quien tiene la página abierta. */
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url),m=u.origin==self.location.origin&&u.pathname.match(/^\/_blob\/([\w-]+)$/);
  if(m)e.respondWith(trae(e.clientId,m[1],e.request.headers.get('range')));
});
async function trae(cid,id,rango){
  const c=await self.clients.get(cid);if(!c)return new Response('',{status:401});
  const a=await new Promise(ok=>{const ch=new MessageChannel();ch.port1.onmessage=x=>ok(x.data);setTimeout(()=>ok(null),8000);c.postMessage({pide:'sesion'},[ch.port2])});
  if(!a)return new Response('',{status:401});
  return fetch(`${a.url}/storage/v1/object/authenticated/archivos/${a.uid}/${id}`,{headers:{apikey:a.clave,Authorization:'Bearer '+a.token,...(rango?{Range:rango}:{})}});
}
