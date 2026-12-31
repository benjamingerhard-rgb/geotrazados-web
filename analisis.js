/* GEOTRAZADOS · Inspección: análisis escrito de un vuelo de drone (video o fotos).
   1) Con IA de visión, si está activada en el script de Google (ver correo.gs).
   2) Si no, un análisis propio en el navegador por color, textura y nitidez. */
(function(){
"use strict";
const N=8;                       // cuadros que se revisan
const $=s=>document.querySelector(s);
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ---------- interfaz ---------- */
const css=document.createElement('style');
css.textContent=`
.tabs{display:flex;gap:8px;padding:12px 16px;border-bottom:1px solid var(--line);flex-wrap:wrap}
.tabs button{border-radius:999px;padding:10px 18px;font-size:13.5px}
.tabs button.on{background:var(--teal);border-color:var(--teal);color:var(--navy-950);font-weight:600}
body:not(.ver-conteo) .app>main,body:not(.ver-conteo) .app>footer,body:not(.ver-conteo) .status-pills{display:none}
body.ver-conteo #analisis{display:none}
.app{grid-template-rows:auto auto 1fr auto;grid-template-columns:minmax(0,1fr)}
#analisis{max-width:860px;width:100%;margin:0 auto;padding:18px 16px 40px;align-self:start}
#analisis .caja{background:var(--navy-900);border:1px solid var(--line);border-radius:10px;padding:16px;margin-bottom:14px}
#analisis p{line-height:1.6;font-size:14.5px;margin:0 0 10px}
#analisis .nota{font-size:12.5px;color:var(--slate)}
#analisis input[type=file]{display:block;width:100%;margin:6px 0 12px;font-size:13px}
#analisis input[type=text]{display:block;width:100%;margin:6px 0 12px;background:var(--navy-950);border:1px solid var(--line);color:var(--paper);border-radius:6px;padding:11px;font-size:14px}
#an-ir{padding:12px 22px;font-size:14px}
#an-estado{font-size:13px;color:var(--teal);margin-top:10px}
#an-informe h3{font-size:12px;text-transform:uppercase;letter-spacing:.6px;color:var(--teal);margin:20px 0 8px}
#an-informe ul{margin:0 0 10px;padding-left:20px;line-height:1.6;font-size:14.5px}
.an-fotos{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px}
.an-fotos figure{margin:0}.an-fotos img{width:100%;display:block;border-radius:6px}
.an-fotos figcaption{font-size:11.5px;color:var(--slate);padding-top:4px}
.an-acc{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
@media print{
  body{background:#fff!important;color:#000!important}
  header,.tabs,#an-form,.an-acc{display:none!important}
  .app{display:block;min-height:0}
  #analisis{max-width:none;padding:0}
  #analisis .caja{background:#fff;border:0;padding:0}
  #analisis .nota,.an-fotos figcaption{color:#444}
  #an-informe h3{color:#2f4d1f}
  .an-fotos{grid-template-columns:repeat(3,1fr)}.an-fotos figure{break-inside:avoid}
}`;
document.head.appendChild(css);

const header=$('.app>header');
header.insertAdjacentHTML('afterend',`<nav class="tabs"><button type="button" id="tab-an" class="on">Análisis del vuelo</button><button type="button" id="tab-ct">Conteo de tejas</button></nav>`);
$('.tabs').insertAdjacentHTML('afterend',`<section id="analisis">
 <div class="caja" id="an-form">
  <p>Carga el vuelo del drone y recibe un informe escrito de lo que se ve.</p>
  <label class="nota">Video del vuelo, o varias fotos<input type="file" id="an-archivos" accept="video/*,image/*" multiple></label>
  <label class="nota">¿Qué quieres revisar? (opcional)<input type="text" id="an-foco" maxlength="300" placeholder="Ej: estado del techo, maleza cerca de la casa, riego"></label>
  <button type="button" class="primary" id="an-ir" disabled>Analizar vuelo</button>
  <div id="an-estado" role="status"></div>
 </div>
 <div id="an-salida"></div>
</section>`);
const vista=conteo=>{document.body.classList.toggle('ver-conteo',conteo);$('#tab-an').classList.toggle('on',!conteo);$('#tab-ct').classList.toggle('on',conteo);callar()};
$('#tab-an').onclick=()=>vista(false);$('#tab-ct').onclick=()=>vista(true);
const archivos=$('#an-archivos'),ir=$('#an-ir'),estado=t=>$('#an-estado').textContent=t;
archivos.onchange=()=>{ir.disabled=!archivos.files.length;estado('')};

/* ---------- lectura de cuadros ---------- */
const reloj=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
function lienzo(src,w,h,max){
  const k=Math.min(1,max/Math.max(w,h)),c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));
  c.getContext('2d',{willReadFrequently:true}).drawImage(src,0,0,c.width,c.height);return c}
const espera=(obj,ev,ms,hacer)=>new Promise((ok,mal)=>{
  const fin=f=>{clearTimeout(t);obj.removeEventListener(ev,bien);obj.removeEventListener('error',err);f()};
  const bien=()=>fin(ok),err=()=>fin(()=>mal(new Error('formato')));
  const t=setTimeout(()=>fin(()=>mal(new Error('tiempo'))),ms);
  obj.addEventListener(ev,bien);obj.addEventListener('error',err);hacer()});

async function delVideo(f){
  const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';
  const url=URL.createObjectURL(f);
  try{
    await espera(v,'loadeddata',20000,()=>{v.src=url;v.load()});
    const dur=v.duration;if(!isFinite(dur)||!dur)throw new Error('formato');
    const cuadros=[],n=Math.max(1,Math.min(N,Math.ceil(dur)));
    for(let i=0;i<n;i++){
      const t=dur*(i+.5)/n;estado('Revisando cuadro '+(i+1)+' de '+n+'…');
      await espera(v,'seeked',15000,()=>{v.currentTime=t});
      cuadros.push({c:lienzo(v,v.videoWidth,v.videoHeight,1280),rotulo:'Minuto '+reloj(t)});
    }
    return {cuadros,datos:{tipo:'video',nombre:f.name,duracion:reloj(dur),resolucion:v.videoWidth+'×'+v.videoHeight}};
  }finally{URL.revokeObjectURL(url)}
}
async function deFotos(fs){
  fs=fs.slice().sort((a,b)=>a.name.localeCompare(b.name,'es',{numeric:true}));
  const n=Math.min(N,fs.length),cuadros=[];let res='';
  for(let i=0;i<n;i++){
    const f=fs[n==1?0:Math.round(i*(fs.length-1)/(n-1))];estado('Revisando foto '+(i+1)+' de '+n+'…');
    const img=await createImageBitmap(f).catch(()=>{throw new Error('formato')});
    res=res||img.width+'×'+img.height;
    cuadros.push({c:lienzo(img,img.width,img.height,1280),rotulo:f.name});img.close();
  }
  return {cuadros,datos:{tipo:'fotos',nombre:fs.length+(fs.length==1?' foto':' fotos'),total:fs.length,resolucion:res}};
}

/* ---------- visión: color, textura y nitidez ---------- */
const CLASES=[['veg','vegetación verde'],['suelo','suelo desnudo o pasto seco'],['teja','superficies rojizas (tejas o tierra colorada)'],['gris','superficies grises (piedra, hormigón, zinc o caminos)'],['claro','superficies muy claras'],['agua','tonos azules (agua o cielo)'],['sombra','sombras'],['otro','otros tonos']];
const GX=6,GY=4;
function mide(cuadro){
  const c=lienzo(cuadro,cuadro.width,cuadro.height,320),w=c.width,h=c.height,d=c.getContext('2d').getImageData(0,0,w,h).data;
  const cont={},gris=new Float32Array(w*h),celdas=Array.from({length:GX*GY},()=>({n:0,teja:0,veg:0,sombra:0,luz:0}));
  CLASES.forEach(k=>cont[k[0]]=0);let suma=0;
  for(let y=0,p=0;y<h;y++)for(let x=0;x<w;x++,p++){
    const r=d[p*4],g=d[p*4+1],b=d[p*4+2],mx=Math.max(r,g,b),mn=Math.min(r,g,b),v=mx/255,s=mx?(mx-mn)/mx:0;
    let t=0;if(mx!=mn){t=mx==r?60*(((g-b)/(mx-mn))%6):mx==g?60*((b-r)/(mx-mn)+2):60*((r-g)/(mx-mn)+4);if(t<0)t+=360}
    const k=v<.2?'sombra':t>=15&&t<65&&s>.07&&s<=.16&&v>.35?'suelo':s<=.16?(v>.8?'claro':'gris'):t>=62&&t<170?'veg':t>=185&&t<255?'agua':(t<22||t>=340)&&s>.3?'teja':t>=22&&t<62?'suelo':'otro';
    const l=.299*r+.587*g+.114*b;gris[p]=l;suma+=l;cont[k]++;
    const q=celdas[Math.floor(y*GY/h)*GX+Math.floor(x*GX/w)];q.n++;q.luz+=l;
    if(k=='teja'||k=='veg'||k=='sombra')q[k]++;
  }
  let s1=0,s2=0,m=0;
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,L=4*gris[i]-gris[i-1]-gris[i+1]-gris[i-w]-gris[i+w];s1+=L;s2+=L*L;m++}
  const parte={};CLASES.forEach(k=>parte[k[0]]=cont[k[0]]/(w*h));
  return {parte,celdas,gris,luz:suma/(w*h),nitidez:m?s2/m-(s1/m)**2:0};
}
/* zonas dentro de superficies rojizas que se apartan del resto */
function sospechas(m){
  const rojas=m.celdas.map((q,i)=>({i,q,luz:q.luz/q.n})).filter(o=>(o.q.teja+o.q.veg+o.q.sombra)/o.q.n>.55&&o.q.teja/o.q.n>.3);
  if(rojas.length<3)return [];
  const med=rojas.map(o=>o.luz).sort((a,b)=>a-b)[rojas.length>>1];
  return rojas.map(o=>o.q.veg/o.q.n>.12?{i:o.i,motivo:'verde'}:o.luz<med*.72?{i:o.i,motivo:'oscura'}:null).filter(Boolean);
}
function marca(c,zonas){
  if(!zonas.length)return;const x=c.getContext('2d'),w=c.width/GX,h=c.height/GY;
  x.lineWidth=Math.max(3,c.width/250);x.strokeStyle='#ffb000';
  zonas.forEach(z=>x.strokeRect((z.i%GX)*w+2,Math.floor(z.i/GX)*h+2,w-4,h-4));
}
const sitio=i=>{const x=i%GX,y=Math.floor(i/GX);return (y<GY/2?'arriba':'abajo')+(x<2?' a la izquierda':x<4?' al centro':' a la derecha')};
const pc=v=>Math.round(v*100)+'%';
const cuanto=v=>v>=.6?'la mayor parte':v>=.4?'cerca de la mitad':v>=.25?'alrededor de un tercio':v>=.12?'una parte menor':'muy poco';
const lista=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' y '+a[a.length-1];
const top=p=>CLASES.filter(k=>k[0]!='otro'&&p[k[0]]>=.08).sort((a,b)=>p[b[0]]-p[a[0]]);

function informeLocal(cuadros,datos,foco){
  const ms=cuadros.map(q=>mide(q.c)),n=ms.length,esVideo=datos.tipo=='video';
  const prom={};CLASES.forEach(k=>prom[k[0]]=ms.reduce((s,m)=>s+m.parte[k[0]],0)/n);
  const orden=top(prom),pieza=esVideo?'cuadro':'foto';
  const L=[];
  L.push('## Resumen');
  L.push((esVideo?'Revisé '+n+' momentos repartidos a lo largo de un video de '+datos.duracion+' minutos':'Revisé '+n+' de '+datos.total+' fotos')+', en resolución '+datos.resolucion+'. '+
    (orden.length?'En conjunto, lo que más se ve son '+lista(orden.slice(0,3).map(k=>k[1]))+'.':'No hay un tipo de superficie que predomine claramente.'));
  L.push('## Qué se ve');
  orden.forEach(k=>L.push('- '+k[1][0].toUpperCase()+k[1].slice(1)+': ocupa '+cuanto(prom[k[0]])+' de la imagen ('+pc(prom[k[0]])+').'));
  L.push(esVideo?'## Recorrido del vuelo':'## Foto por foto');
  let antes='';
  ms.forEach((m,i)=>{const t=top(m.parte).slice(0,2),clave=t.map(k=>k[0]).join();
    const que=t.length?lista(t.map(k=>k[1]+' ('+pc(m.parte[k[0]])+')')):'una mezcla sin predominio claro';
    L.push('- '+cuadros[i].rotulo+': '+(!i?'se observan ':clave==antes?'se mantiene la escena, con ':'la vista cambia y aparecen ')+que+'.');antes=clave});
  L.push('## Zonas que conviene mirar');
  let hay=0;
  ms.forEach((m,i)=>{const z=sospechas(m);if(!z.length)return;hay+=z.length;marca(cuadros[i].c,z);
    const ver=z.filter(a=>a.motivo=='verde'),os=z.filter(a=>a.motivo=='oscura'),u=a=>lista([...new Set(a.map(b=>sitio(b.i)))]);
    if(ver.length)L.push('- '+cuadros[i].rotulo+': hay verde sobre una superficie rojiza, '+u(ver)+'. Podría ser musgo, maleza o ramas encima.');
    if(os.length)L.push('- '+cuadros[i].rotulo+': hay sectores más oscuros que el resto de la superficie rojiza, '+u(os)+'. Podría ser humedad, una teja corrida o faltante, o solo sombra.')});
  if(!hay)L.push('No encontré manchas que se aparten claramente dentro de superficies rojizas. Eso no descarta daños: los detalles finos solo se ven acercándose.');
  else L.push('Las marqué con un recuadro amarillo en las imágenes de abajo.');
  L.push('## Calidad del material');
  const luz=ms.reduce((s,m)=>s+m.luz,0)/n,borrosos=ms.map((m,i)=>m.nitidez<60?cuadros[i].rotulo:null).filter(Boolean);
  L.push(luz<70?'Las imágenes están oscuras; conviene volar con más luz.':luz>190?'Las imágenes están muy claras y pueden perder detalle; conviene bajar la exposición o evitar el sol del mediodía.':'La iluminación es adecuada para revisar.');
  L.push(borrosos.length?'Se ven poco nítidos (o con superficies muy lisas): '+lista(borrosos)+'.':'La nitidez es buena en '+(esVideo?'los cuadros revisados':'las fotos revisadas')+'.');
  if(prom.sombra>.2)L.push('Hay bastante sombra ('+pc(prom.sombra)+'), que puede esconder detalles.');
  if(esVideo&&n>1){
    let dif=0;for(let i=1;i<n;i++){const a=ms[i-1].gris,b=ms[i].gris;let s=0;for(let j=0;j<a.length;j++)s+=Math.abs(a[j]-b[j]);dif+=s/a.length}
    dif/=n-1;L.push(dif<12?'La vista casi no cambia entre '+pieza+'s: el drone estuvo prácticamente quieto o repitió la misma zona.':'La vista cambia entre '+pieza+'s: el vuelo recorre distintos sectores.')}
  L.push('## Siguiente paso');
  const pasos=[];
  if(hay)pasos.push('Volver a volar más bajo sobre las zonas marcadas, o revisarlas en terreno.');
  if(prom.veg>.3)pasos.push('Recorrer la vegetación para distinguir cultivo, jardín y maleza, y revisar ramas cercanas a construcciones.');
  if(prom.suelo>.3)pasos.push('Con tanto suelo o pasto seco, revisar cortafuego y limpieza alrededor de las construcciones.');
  if(borrosos.length||luz<70||luz>190)pasos.push('Repetir las tomas afectadas, con el drone detenido unos segundos sobre cada punto.');
  if(!pasos.length)pasos.push('Guardar este vuelo como referencia y compararlo con el próximo.');
  pasos.forEach(p=>L.push('- '+p));
  if(foco)L.push('Pediste revisar «'+foco+'». Este análisis no reconoce objetos, así que confírmalo mirando las imágenes.');
  return L.join('\n');
}

/* ---------- IA de visión (script de Google) ---------- */
let sb=null;
async function conIA(cuadros,datos,foco){
  const C=window.CONFIG;if(!C||!C.correo||!window.supabase)return {code:'sin_ia'};
  try{
    sb=sb||window.supabase.createClient(C.url,C.clave);
    const s=(await sb.auth.getSession()).data.session;if(!s)return {code:'sin_sesion'};
    const fotos=cuadros.map(q=>({rotulo:q.rotulo,jpg:lienzo(q.c,q.c.width,q.c.height,1092).toDataURL('image/jpeg',.8).split(',')[1]}));
    const corte=new AbortController(),t=setTimeout(()=>corte.abort(),150000);
    try{return await (await fetch(C.correo,{method:'POST',signal:corte.signal,body:JSON.stringify({accion:'vuelo',token:s.access_token,fotos,datos,foco})})).json()}
    finally{clearTimeout(t)}
  }catch(e){return {code:'sin_respuesta'}}
}
const AVISO={sin_sesion:'Entra con tu cuenta en el inicio de GEOTRAZADOS para usar la IA.',denegado:'La IA está disponible solo para el administrador.',
  clave_mala:'La IA rechazó la clave guardada en tu script de Google.',rate_limited:'La IA está ocupada o sin saldo; intenta en unos minutos.',sin_respuesta:'La IA no respondió a tiempo.'};

/* ---------- salida ---------- */
function aHtml(t){
  let h='',ul=false;const cierra=()=>{if(ul){h+='</ul>';ul=false}};
  t.split('\n').forEach(l=>{l=l.trim().replace(/\*\*/g,'');if(!l)return cierra();
    let m;if(m=l.match(/^#{1,4}\s+(.*)/)){cierra();h+='<h3>'+esc(m[1])+'</h3>'}
    else if(m=l.match(/^[-•]\s+(.*)/)){if(!ul){h+='<ul>';ul=true}h+='<li>'+esc(m[1])+'</li>'}
    else{cierra();h+='<p>'+esc(l)+'</p>'}});
  cierra();return h}
let hablando=false,texto='';
function callar(){if(window.speechSynthesis)speechSynthesis.cancel();hablando=false;const b=$('#an-voz');if(b)b.textContent='🔊 Escuchar'}
function hablar(){
  if(hablando)return callar();
  const voces=speechSynthesis.getVoices(),voz=['es-CL','es-US','es-MX','es-419','es'].map(p=>voces.find(v=>v.lang.replace('_','-').startsWith(p))).find(Boolean);
  const frases=texto.replace(/\*\*/g,'').split('\n').map(l=>l.replace(/^(#+|[-•])\s*/,'').replace(/×/g,' por ').trim()).filter(Boolean);
  if(!frases.length)return;
  speechSynthesis.cancel();hablando=true;$('#an-voz').textContent='⏹ Detener';
  frases.forEach((f,i)=>{const u=new SpeechSynthesisUtterance(f);u.lang=voz?voz.lang:'es-ES';if(voz)u.voice=voz;if(i==frases.length-1)u.onend=callar;speechSynthesis.speak(u)});
}
addEventListener('pagehide',callar);
function muestra(cuadros,datos,informe,origen){
  texto=informe;
  $('#an-salida').innerHTML=`<div class="caja">
   <div class="an-acc">${window.speechSynthesis?'<button type="button" id="an-voz">🔊 Escuchar</button>':''}<button type="button" id="an-copiar">Copiar texto</button><button type="button" id="an-pdf">Guardar PDF</button></div>
   <p class="nota">GEOTRAZADOS · Informe de inspección aérea · ${esc(new Date().toLocaleDateString('es-CL'))} · ${esc(datos.nombre)}</p>
   <p class="nota">${esc(origen)}</p>
   <div id="an-informe">${aHtml(informe)}</div>
   <h3 class="nota" style="margin:18px 0 8px">Imágenes revisadas</h3>
   <div class="an-fotos">${cuadros.map(q=>`<figure><img src="${q.c.toDataURL('image/jpeg',.8)}" alt="${esc(q.rotulo)}"><figcaption>${esc(q.rotulo)}</figcaption></figure>`).join('')}</div></div>`;
  const v=$('#an-voz');if(v)v.onclick=hablar;
  $('#an-copiar').onclick=async e=>{try{await navigator.clipboard.writeText(texto.replace(/^#+\s*/gm,''));e.target.textContent='Copiado ✓'}catch(x){e.target.textContent='No se pudo copiar'}};
  $('#an-pdf').onclick=()=>window.print();
}
ir.onclick=async()=>{
  const fs=[...archivos.files];if(!fs.length)return;
  ir.disabled=true;callar();$('#an-salida').innerHTML='';
  try{
    const video=fs.find(f=>f.type.startsWith('video/'));
    const {cuadros,datos}=video?await delVideo(video):await deFotos(fs);
    const foco=$('#an-foco').value.trim();
    estado('Escribiendo el informe… puede tardar hasta un minuto.');
    const r=await conIA(cuadros,datos,foco);
    if(r&&r.ok&&r.informe)muestra(cuadros,datos,r.informe,'Análisis hecho con IA de visión. Confirma en terreno antes de decidir.');
    else muestra(cuadros,datos,informeLocal(cuadros,datos,foco),(AVISO[r&&r.code]?AVISO[r.code]+' ':'')+'Análisis automático básico por color, textura y nitidez: no reconoce objetos ni confirma daños.');
    estado('');
  }catch(e){
    console.error(e);
    estado(e.message=='formato'?'Este navegador no puede leer ese archivo. Prueba con un video MP4 (H.264) o fotos JPG.':e.message=='tiempo'?'El archivo tardó demasiado en abrirse. Prueba con un video más corto o con fotos.':'No se pudo analizar el archivo. Intenta de nuevo.');
  }
  ir.disabled=false;
};
})();
