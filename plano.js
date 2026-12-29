/* GEOTRAZADOS · Plano georreferenciado
   Foto aérea + escala + coordenadas locales -> lámina A4 con grilla, rótulos en el contorno,
   zoom a cuadrante, fotos de contexto y cajetín. Los planos se guardan en la colección "planos", asociados a una parcela. Usa window.GEO, definido en index.html. */
(()=>{
'use strict';
const G=window.GEO,$=id=>document.getElementById(id),toast=G.aviso;
const loadImg=f=>new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('No se pudo leer la imagen. Prueba con una foto JPG o PNG.'));i.src=URL.createObjectURL(f);});
function wrapLines(c,t,w,max){const o=[];let l='';for(const p of String(t||'').split(/\s+/).filter(Boolean)){const y=l?l+' '+p:p;if(l&&c.measureText(y).width>w){o.push(l);l=p;}else l=y;}if(l)o.push(l);return o.slice(0,max);}
async function saveFile(filename,data){const d=G.downloads();if(!d){toast('Las descargas no están disponibles aquí. Mantén presionada la lámina para guardarla.');return;}
  try{await d.save({filename,data});toast('Archivo descargado');}catch(e){toast(e?.code==='declined'?'Descarga cancelada':'No se pudo descargar el archivo.');}}
const A4W=841.89,A4H=595.28,OUTW=2339,OUTH=1654;
const PL={id:null,p:'',nombre:'',foto:null,fotoId:null,sucio:false,img:null,W:0,H:0,pxm:4,cal:true,opx:0,opy:0,ox:1000,oy:1000,oz:1500,refTxt:'',orgTxt:'',
  house:null,houseTxt:'CASA',view:'full',q:{x0:0,x1:0,y0:0,y1:0},step:'auto',orig:null,rot:0,norte:0,
  ctx:[null,null],ctxCap:['',''],ctxOn:true,corner:'br',mode:'',sp:[],drag:null,ready:false,
  d:{titulo:'',l1:'',l2:'',cliente:'',ubic:'',alt:'',fecha:'',lam:'1 / 1'}};

const LG=new Image();let lgOK=false;
LG.onload=()=>{lgOK=true;schedule();};
fetch('logo_lamina.jpeg').then(r=>r.ok?r.blob():null).then(b=>{if(b)LG.src=URL.createObjectURL(b);}).catch(()=>{});

const num=v=>{const n=parseFloat(String(v).replace(',','.'));return isFinite(n)?n:NaN;};
const fm=(n,d=0)=>Number(n).toFixed(d).replace('.',',');
const fmI=n=>Math.round(n).toLocaleString('es-CL');
const fecha=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)?s.split('-').reverse().join('-'):s;
const toL=(px,py)=>[PL.ox+(px-PL.opx)/PL.pxm,PL.oy+(PL.opy-py)/PL.pxm];
const toP=(X,Y)=>[PL.opx+(X-PL.ox)*PL.pxm,PL.opy-(Y-PL.oy)*PL.pxm];
function bounds(){const [xa,yb]=toL(0,0),[xb,ya]=toL(PL.W,PL.H);return {x0:xa,x1:xb,y0:ya,y1:yb};}
function viewRect(){
  const b=bounds();if(PL.view!=='zoom')return b;const q=PL.q;
  const r={x0:Math.max(q.x0,b.x0),x1:Math.min(q.x1,b.x1),y0:Math.max(q.y0,b.y0),y1:Math.min(q.y1,b.y1)};
  return (r.x1-r.x0>1&&r.y1-r.y0>1)?r:b;
}
const stepFor=vw=>PL.step==='auto'?(vw<=150?25:vw<=400?50:100):Number(PL.step);
const majorOf=s=>s>=100?100:s*2;

/* ---------- Interfaz ---------- */
const UI=`
<div class="pl-bar"><label for="plAbrir">Planos guardados</label><select id="plAbrir"></select><div class="pl-f2"><div><label class="f" for="plNombre" style="margin-top:0">Nombre del plano</label><input type="text" id="plNombre" placeholder="Ej.: Plano general"></div><div><label class="f" for="plParc" style="margin-top:0">Parcela</label><select id="plParc"></select></div></div><div class="fila"><button class="pri" id="plGuardar">Guardar plano</button><button id="plNuevo">Nuevo plano</button></div><p class="hint" id="plEst" role="status"></p></div>
<div class="pl-grid">
<div class="pl-panel">
 <details open><summary>1 · Foto aérea</summary>
  <label class="capture"><strong>Elegir foto aérea</strong><span>JPG o PNG. Si el norte no queda arriba, ajústalo aquí abajo.</span><input id="plFile" type="file" accept="image/jpeg,image/png,image/webp" aria-label="Elegir foto aérea"></label>
  <button class="w1" id="plEx" style="margin-top:8px">Cargar ejemplo P14 Los Nogales</button>
  <p class="hint" id="plImgInfo"></p>
  <label class="f" for="plRot">Girar la imagen (grados, a la derecha)</label><input type="range" id="plRotR" min="-180" max="180" step="1" aria-label="Girar la imagen" style="width:100%">
  <div class="fila"><button type="button" data-giro="-90">⟲ 90°</button><input type="text" id="plRot" inputmode="decimal" style="width:6em"><button type="button" data-giro="90">⟳ 90°</button></div>
  <label class="f" for="plNorte">Norte real (grados desde arriba, a la derecha)</label><div class="coord"><input type="text" id="plNorte" inputmode="decimal"><button type="button" id="plBtnNorth" data-mode="north">Marcar norte real</button></div>
  <button type="button" class="w1" id="plEnderezar" style="margin-top:8px">Girar la foto para dejar el norte arriba</button>
 </details>
 <details open><summary>2 · Escala y coordenadas</summary>
  <label class="f" for="plPxm">Píxeles por metro</label><input type="text" id="plPxm" inputmode="decimal">
  <p class="hint" id="plCover"></p>
  <label class="f" for="plDist">Distancia real para calibrar (m)</label>
  <div class="coord"><input type="text" id="plDist" inputmode="decimal" placeholder="Ej.: 9 (largo de la piscina)"><button id="plBtnScale" data-mode="scale">Marcar 2 puntos</button></div>
  <label class="f" for="plRef">Referencia de la escala</label><input type="text" id="plRef" placeholder="piscina 9 × 4 m">
  <p class="sub" style="margin-top:16px">Origen local (x, y, z)</p>
  <div class="pl-f3"><div><label class="f" for="plOx">X</label><input type="text" id="plOx" inputmode="decimal"></div><div><label class="f" for="plOy">Y</label><input type="text" id="plOy" inputmode="decimal"></div><div><label class="f" for="plOz">Z</label><input type="text" id="plOz" inputmode="decimal"></div></div>
  <label class="f" for="plOrgTxt">Dónde queda el origen</label><input type="text" id="plOrgTxt" placeholder="centro de la piscina">
  <button class="w1" id="plBtnOrg" data-mode="origin" style="margin-top:8px">Fijar origen en la foto</button>
 </details>
 <details open><summary>3 · Vista y grilla</summary>
  <div class="pl-seg" role="radiogroup" aria-label="Vista">
   <label><input type="radio" name="plView" id="plVFull" value="full" checked><span>Foto completa</span></label>
   <label><input type="radio" name="plView" id="plVZoom" value="zoom"><span>Zoom a cuadrante</span></label>
  </div>
  <p class="hint" style="margin-top:10px">Cuadrante en coordenadas locales (m)</p>
  <div class="pl-f2"><div><label class="f" for="plX0">X mínimo</label><input type="text" id="plX0" inputmode="decimal"></div><div><label class="f" for="plX1">X máximo</label><input type="text" id="plX1" inputmode="decimal"></div>
  <div><label class="f" for="plY0">Y mínimo</label><input type="text" id="plY0" inputmode="decimal"></div><div><label class="f" for="plY1">Y máximo</label><input type="text" id="plY1" inputmode="decimal"></div></div>
  <button class="w1" id="plBtnQuad" data-mode="quad" style="margin-top:10px">Elegir cuadrante arrastrando en la foto</button>
  <label class="f" for="plStep">Grilla cada</label>
  <select id="plStep"><option value="auto">Automática</option><option value="25">25 m</option><option value="50">50 m</option><option value="100">100 m</option></select>
 </details>
 <details><summary>4 · Casa o punto de interés</summary>
  <label class="f" for="plHouseTxt">Etiqueta</label><input type="text" id="plHouseTxt" placeholder="CASA DE MIGUEL">
  <div class="fila" style="margin-top:10px"><button id="plBtnHouse" data-mode="house">Marcar en la foto</button><button id="plHouseDel">Quitar</button></div>
 </details>
 <details><summary>5 · Fotos de contexto</summary>
  <label class="pl-chk"><input type="checkbox" id="plCtxOn" checked><span>Incluir en la lámina</span></label>
  <label class="f" for="plCtx1">Foto 1</label><input type="file" id="plCtx1" accept="image/*"><input type="text" id="plCap1" aria-label="Leyenda foto 1" placeholder="Leyenda foto 1" style="margin-top:6px">
  <label class="f" for="plCtx2">Foto 2</label><input type="file" id="plCtx2" accept="image/*"><input type="text" id="plCap2" aria-label="Leyenda foto 2" placeholder="Leyenda foto 2" style="margin-top:6px">
  <label class="f" for="plCorner">Esquina</label>
  <select id="plCorner"><option value="br">Inferior derecha</option><option value="bl">Inferior izquierda</option><option value="tr">Superior derecha</option><option value="tl">Superior izquierda</option></select>
 </details>
 <details><summary>6 · Cajetín</summary>
  <label class="f" for="plTitulo">Título</label><input type="text" id="plTitulo">
  <label class="f" for="plL1">Línea 1</label><input type="text" id="plL1">
  <label class="f" for="plL2">Línea 2</label><input type="text" id="plL2">
  <label class="f" for="plCliente">Cliente</label><input type="text" id="plCliente">
  <label class="f" for="plUbic">Ubicación</label><input type="text" id="plUbic">
  <label class="f" for="plAlt">Altitud</label><input type="text" id="plAlt">
  <div class="pl-f2"><div><label class="f" for="plFecha">Fecha</label><input type="date" id="plFecha"></div><div><label class="f" for="plLam">Lámina</label><input type="text" id="plLam"></div></div>
 </details>
</div>
<div class="pl-view">
 <p class="pl-hint" id="plHint" role="status"></p>
 <div class="pl-srcbox"><canvas id="plSrc" aria-label="Foto aérea con grilla"></canvas></div>
 <h2 class="pl-h2">Lámina A4</h2>
 <canvas id="plOut" class="pl-out" aria-label="Vista previa de la lámina"></canvas>
 <div class="fila" style="margin-top:12px"><button class="pri" id="plPdf">Descargar PDF</button><button id="plJpg">Descargar imagen</button></div>
 <p class="hint" id="plDlHint"></p>
</div>
</div>`;

const MODEHINT={origin:'Toca en la foto el punto que será el origen local.',scale:'Toca los dos extremos de una distancia conocida y escribe esa distancia en metros.',
  house:'Toca en la foto la casa o el punto que quieres rotular.',quad:'Arrastra sobre la foto para dibujar el cuadrante del zoom.',
  north:'Toca un punto de la foto y luego otro que esté exactamente al norte del primero.',
  '':'Elige una herramienta para marcar sobre la foto. La grilla y el cuadrante se ven sobre la foto y en la lámina.'};
let cv,out,cvx,oc;
function mount(){
  $('plan').innerHTML=UI;cv=$('plSrc');out=$('plOut');cvx=cv.getContext('2d');oc=out.getContext('2d');
  out.width=OUTW;out.height=OUTH;
  $('plGuardar').onclick=guardar;$('plNuevo').onclick=()=>nuevo('');$('plAbrir').onchange=e=>e.target.value&&carga(e.target.value);
  $('plNombre').oninput=e=>{PL.nombre=e.target.value;ensucia();};$('plParc').onchange=e=>{PL.p=e.target.value;ensucia();};
  $('plFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const im=await loadImg(f);PL.foto=f;PL.fotoId=null;setImage(im,false);}catch(err){toast(err.message);}e.target.value='';};
  $('plEx').hidden=true;
  $('plCtx1').onchange=e=>ctxFile(0,e);$('plCtx2').onchange=e=>ctxFile(1,e);
  document.querySelectorAll('#plan [data-mode]').forEach(b=>b.onclick=()=>setMode(PL.mode===b.dataset.mode?'':b.dataset.mode));
  $('plRot').onchange=e=>{const n=num(e.target.value);if(!isNaN(n))gira(n);else setFields();};$('plRotR').onchange=e=>gira(Number(e.target.value));
  document.querySelectorAll('#plan [data-giro]').forEach(b=>b.onclick=()=>gira(PL.rot+Number(b.dataset.giro)));
  $('plEnderezar').onclick=()=>{if(!PL.img)return toast('Primero elige una foto aérea.');if(!PL.norte)return toast('Primero marca o escribe dónde está el norte.');gira(PL.rot-PL.norte);};
  $('plHouseDel').onclick=()=>{PL.house=null;refresh();};
  $('plan').querySelector('.pl-panel').addEventListener('input',onField);
  $('plan').querySelector('.pl-panel').addEventListener('change',onField);
  $('plPdf').onclick=()=>download('pdf');$('plJpg').onclick=()=>download('jpg');
  cv.addEventListener('pointerdown',pDown);cv.addEventListener('pointermove',pMove);cv.addEventListener('pointerup',pUp);cv.addEventListener('pointercancel',()=>{PL.drag=null;drawSrc();});
  window.addEventListener('resize',()=>{if(!$('plan').hidden)drawSrc();});
  setMode('');
}
function ctxFile(i,e){const f=e.target.files[0];if(!f)return;loadImg(f).then(im=>{PL.ctx[i]={src:im,w:im.naturalWidth,h:im.naturalHeight,foto:f,id:null};ensucia();if(!$('plCap'+(i+1)).value)$('plCap'+(i+1)).value='Vista '+(i+1);readFields();schedule();}).catch(err=>toast(err.message));e.target.value='';}

function setFields(){
  const s=(id,v)=>{$(id).value=v;};s('plNombre',PL.nombre);lista();
  s('plPxm',fm(PL.pxm,2).replace(/,?0+$/,''));s('plOx',PL.ox);s('plOy',PL.oy);s('plOz',PL.oz);s('plRef',PL.refTxt);s('plOrgTxt',PL.orgTxt);
  s('plX0',PL.q.x0);s('plX1',PL.q.x1);s('plY0',PL.q.y0);s('plY1',PL.q.y1);s('plStep',PL.step);s('plHouseTxt',PL.houseTxt);
  s('plRot',fm(PL.rot,1).replace(/,0$/,''));s('plRotR',Math.round(PL.rot));s('plNorte',fm(PL.norte,1).replace(/,0$/,''));
  s('plCap1',PL.ctxCap[0]);s('plCap2',PL.ctxCap[1]);s('plCorner',PL.corner);$('plCtxOn').checked=PL.ctxOn;
  s('plTitulo',PL.d.titulo);s('plL1',PL.d.l1);s('plL2',PL.d.l2);s('plCliente',PL.d.cliente);s('plUbic',PL.d.ubic);s('plAlt',PL.d.alt);s('plFecha',PL.d.fecha);s('plLam',PL.d.lam);
  $('plVFull').checked=PL.view==='full';$('plVZoom').checked=PL.view==='zoom';
}
function readFields(){
  const p=num($('plPxm').value);if(p>0)PL.pxm=p;
  const ox=num($('plOx').value),oy=num($('plOy').value),oz=num($('plOz').value);if(!isNaN(ox))PL.ox=ox;if(!isNaN(oy))PL.oy=oy;if(!isNaN(oz))PL.oz=oz;
  const nt=num($('plNorte').value);if(!isNaN(nt))PL.norte=norm(nt);
  PL.refTxt=$('plRef').value.trim();PL.orgTxt=$('plOrgTxt').value.trim();
  const q=[num($('plX0').value),num($('plX1').value),num($('plY0').value),num($('plY1').value)];
  if(q.every(v=>!isNaN(v))&&q[1]>q[0]&&q[3]>q[2])PL.q={x0:q[0],x1:q[1],y0:q[2],y1:q[3]};
  PL.view=$('plVZoom').checked?'zoom':'full';PL.step=$('plStep').value;PL.houseTxt=$('plHouseTxt').value;
  PL.ctxOn=$('plCtxOn').checked;PL.ctxCap=[$('plCap1').value,$('plCap2').value];PL.corner=$('plCorner').value;
  Object.assign(PL.d,{titulo:$('plTitulo').value,l1:$('plL1').value,l2:$('plL2').value,cliente:$('plCliente').value,ubic:$('plUbic').value,alt:$('plAlt').value,fecha:$('plFecha').value,lam:$('plLam').value});
}
function onField(e){
  if(e.target.id==='plPxm')PL.cal=true;
  if(/^plX[01]$|^plY[01]$/.test(e.target.id))$('plVZoom').checked=true;
  readFields();info();drawSrc();schedule();ensucia();
}
function refresh(){ensucia();setFields();info();drawSrc();schedule();}
function info(){
  if(!PL.img){$('plImgInfo').textContent='Aún no hay foto.';$('plCover').textContent='';return;}
  const b=bounds();
  $('plImgInfo').textContent=`Foto de ${PL.W} × ${PL.H} px.`;
  $('plCover').textContent=`1 px = ${fm(1/PL.pxm,2)} m. La foto cubre ${fm(b.x1-b.x0,0)} × ${fm(b.y1-b.y0,0)} m: X ${fm(b.x0,0)} a ${fm(b.x1,0)}, Y ${fm(b.y0,0)} a ${fm(b.y1,0)}.`+(PL.cal?'':' La escala aún no está calibrada.');
}

/* ---------- Carga ---------- */
/* giro y norte: PL.orig es la foto tal como se subió; PL.img es la girada, sobre la que se marca */
const norm=a=>((a+180)%360+360)%360-180;
function girada(img,g){
  if(!g)return img;const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height,a=g*Math.PI/180,co=Math.abs(Math.cos(a)),si=Math.abs(Math.sin(a)),k=document.createElement('canvas');
  k.width=Math.round(w*co+h*si);k.height=Math.round(w*si+h*co);const c=k.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,k.width,k.height);c.translate(k.width/2,k.height/2);c.rotate(a);c.drawImage(img,-w/2,-h/2);return k;
}
function pon(img){PL.img=img;PL.W=img.naturalWidth||img.width;PL.H=img.naturalHeight||img.height;cv.width=PL.W;cv.height=PL.H;}
function gira(g){
  if(!PL.img){setFields();return toast('Primero elige una foto aérea.');}
  g=norm(g);const d=g-PL.rot;if(!d)return setFields();
  const a=d*Math.PI/180,W0=PL.W,H0=PL.H,q=PL.q,esq=[[q.x0,q.y0],[q.x1,q.y0],[q.x1,q.y1],[q.x0,q.y1]].map(p=>toP(p[0],p[1]));
  PL.rot=g;PL.norte=norm(PL.norte+d);pon(girada(PL.orig,g));
  const m=(x,y)=>[PL.W/2+(x-W0/2)*Math.cos(a)-(y-H0/2)*Math.sin(a),PL.H/2+(x-W0/2)*Math.sin(a)+(y-H0/2)*Math.cos(a)];
  [PL.opx,PL.opy]=m(PL.opx,PL.opy);
  if(PL.house){const [px,py]=m(PL.house.px,PL.house.py);PL.house={px,py};}
  const n=esq.map(p=>toL(...m(p[0],p[1]))),X=n.map(p=>p[0]),Y=n.map(p=>p[1]);
  PL.q={x0:Math.round(Math.min(...X)),x1:Math.round(Math.max(...X)),y0:Math.round(Math.min(...Y)),y1:Math.round(Math.max(...Y))};
  PL.sp=[];refresh();
}
function setImage(img,example){
  PL.orig=img;if(!example){PL.rot=0;PL.norte=0;}
  pon(girada(img,PL.rot));
  if(!example){PL.opx=PL.W/2;PL.opy=PL.H/2;PL.pxm=4;PL.cal=false;PL.house=null;PL.view='full';
    PL.q={x0:PL.ox-50,x1:PL.ox+50,y0:PL.oy-45,y1:PL.oy+45};}
  PL.ready=true;refresh();
}
async function loadExample(){
  const b=$('plEx');b.disabled=true;
  try{
    const get=async u=>{const b=await (await fetch(u)).blob(),i=await loadImg(b);i._f=b;return i;};PL.id=null;PL.p='';PL.nombre='Ejemplo P14 Los Nogales';
    const [a,c1,c2]=await Promise.all([get('p14_aerea.jpeg'),get('p14_contexto.jpeg'),get('p14_contexto2.jpeg')]);
    const cc=document.createElement('canvas');cc.width=c2.naturalWidth;cc.height=c2.naturalHeight;const g=cc.getContext('2d');g.drawImage(c2,0,0);
    g.strokeStyle='#e61919';g.lineWidth=6;g.beginPath();g.arc(525,92,52,0,7);g.stroke();
    Object.assign(PL,{opx:448,opy:363,pxm:4,cal:true,ox:1000,oy:1000,oz:1500,refTxt:'piscina 9 × 4 m',orgTxt:'centro de la piscina',
      house:{px:352,py:447},houseTxt:'CASA DE MIGUEL',view:'zoom',q:{x0:1013,x1:1125,y0:987,y1:1080},step:'auto',ctxOn:false,corner:'br',
      foto:a._f,fotoId:null,ctx:[{src:c1,w:c1.naturalWidth,h:c1.naturalHeight,foto:c1._f,id:null},{src:cc,w:cc.width,h:cc.height,foto:await new Promise(r=>cc.toBlob(r,'image/jpeg',.9)),id:null}],ctxCap:['Vista 1 · Casa (vista oblicua)','Vista 2 · Ubicación de la casa (círculo rojo)']});
    Object.assign(PL.d,{titulo:'Gestión de suelos',l1:'Parcela 14, Sector Los Nogales',l2:'Fundo San Francisco',cliente:'Miguel',ubic:'San Esteban',alt:'1.500 msnm',fecha:G.hoy(),lam:'1 / 1'});
    setImage(a,true);PL.sucio=false;estado();
  }catch(e){toast('No se pudo cargar el ejemplo. Elige tu propia foto aérea.');}
  finally{b.disabled=false;}
}

/* ---------- Marcado sobre la foto ---------- */
function setMode(m){
  PL.mode=m;PL.sp=[];PL.drag=null;
  document.querySelectorAll('#plan [data-mode]').forEach(b=>b.classList.toggle('on',b.dataset.mode===m));
  $('plHint').textContent=MODEHINT[m];cv.style.touchAction=m?'none':'pan-y';cv.style.cursor=m?'crosshair':'default';drawSrc();
}
function evPx(e){const r=cv.getBoundingClientRect();return [(e.clientX-r.left)*PL.W/r.width,(e.clientY-r.top)*PL.H/r.height];}
function pDown(e){
  if(!PL.mode||!PL.img)return;const p=evPx(e);
  if(PL.mode==='origin'){PL.opx=p[0];PL.opy=p[1];setMode('');refresh();toast('Origen fijado: '+fm(PL.ox,0)+', '+fm(PL.oy,0));}
  else if(PL.mode==='house'){PL.house={px:p[0],py:p[1]};setMode('');refresh();}
  else if(PL.mode==='scale'){
    PL.sp.push(p);
    if(PL.sp.length===2){
      const d=Math.hypot(PL.sp[1][0]-PL.sp[0][0],PL.sp[1][1]-PL.sp[0][1]),m=num($('plDist').value);
      if(m>0&&d>3){PL.pxm=d/m;PL.cal=true;setMode('');refresh();toast('Escala calibrada: '+fm(PL.pxm,2)+' px por metro');}
      else{toast('Escribe primero la distancia real en metros y vuelve a marcar.');PL.sp=[];drawSrc();}
    }else drawSrc();
  }else if(PL.mode==='north'){
    PL.sp.push(p);
    if(PL.sp.length===2){const dx=PL.sp[1][0]-PL.sp[0][0],dy=PL.sp[1][1]-PL.sp[0][1];
      if(Math.hypot(dx,dy)>3){PL.norte=norm(Math.round(Math.atan2(dx,-dy)*1800/Math.PI)/10);setMode('');refresh();toast('Norte real marcado: '+fm(PL.norte,1)+'°');}
      else{PL.sp.pop();drawSrc();}
    }else drawSrc();
  }else if(PL.mode==='quad'){PL.drag={a:p,b:p};cv.setPointerCapture(e.pointerId);drawSrc();}
}
function pMove(e){if(PL.drag){PL.drag.b=evPx(e);drawSrc();}}
function pUp(e){
  if(!PL.drag)return;PL.drag.b=evPx(e);const {a,b}=PL.drag;PL.drag=null;
  const A=toL(a[0],a[1]),B=toL(b[0],b[1]);
  const q={x0:Math.round(Math.min(A[0],B[0])),x1:Math.round(Math.max(A[0],B[0])),y0:Math.round(Math.min(A[1],B[1])),y1:Math.round(Math.max(A[1],B[1]))};
  if(q.x1-q.x0<5||q.y1-q.y0<5){drawSrc();return;}
  PL.q=q;PL.view='zoom';setMode('');refresh();
}

function drawSrc(){
  if(!cv||!PL.img){return;}
  const c=cvx,W=PL.W,H=PL.H,ls=Math.max(1,W/(cv.clientWidth||W));
  c.setTransform(1,0,0,1,0,0);c.drawImage(PL.img,0,0,W,H);
  const b=bounds(),vw=b.x1-b.x0,st=stepFor(viewRect().x1-viewRect().x0),mj=majorOf(st);
  // fuera del cuadrante, oscurecido
  if(PL.view==='zoom'){
    const v=viewRect(),p1=toP(v.x0,v.y1),p2=toP(v.x1,v.y0);
    c.fillStyle='rgba(0,0,0,.5)';c.beginPath();c.rect(0,0,W,H);c.rect(p1[0],p1[1],p2[0]-p1[0],p2[1]-p1[1]);c.fill('evenodd');
    c.strokeStyle='#ffd400';c.lineWidth=2.5*ls;c.strokeRect(p1[0],p1[1],p2[0]-p1[0],p2[1]-p1[1]);
  }
  // grilla
  c.font=`bold ${11*ls}px system-ui,sans-serif`;c.textBaseline='top';
  for(let X=Math.ceil(b.x0/st)*st;X<=b.x1;X+=st){const x=toP(X,0)[0],M=X%mj===0;
    c.strokeStyle=M?'rgba(255,255,255,.9)':'rgba(255,255,255,.55)';c.lineWidth=(M?1.4:.8)*ls;c.beginPath();c.moveTo(x,0);c.lineTo(x,H);c.stroke();
    if(M){c.fillStyle='#fff';c.strokeStyle='rgba(0,0,0,.7)';c.lineWidth=3*ls;c.strokeText('X '+X,x+4*ls,4*ls);c.fillText('X '+X,x+4*ls,4*ls);}}
  for(let Y=Math.ceil(b.y0/st)*st;Y<=b.y1;Y+=st){const y=toP(0,Y)[1],M=Y%mj===0;
    c.strokeStyle=M?'rgba(255,255,255,.9)':'rgba(255,255,255,.55)';c.lineWidth=(M?1.4:.8)*ls;c.beginPath();c.moveTo(0,y);c.lineTo(W,y);c.stroke();
    if(M){c.fillStyle='#fff';c.strokeStyle='rgba(0,0,0,.7)';c.lineWidth=3*ls;c.strokeText('Y '+Y,4*ls,y+3*ls);c.fillText('Y '+Y,4*ls,y+3*ls);}}
  // origen
  c.strokeStyle='#ffd400';c.lineWidth=2*ls;const r=9*ls;
  c.beginPath();c.moveTo(PL.opx-r,PL.opy);c.lineTo(PL.opx+r,PL.opy);c.moveTo(PL.opx,PL.opy-r);c.lineTo(PL.opx,PL.opy+r);c.stroke();c.beginPath();c.arc(PL.opx,PL.opy,r*.45,0,7);c.stroke();
  if(PL.house){c.strokeStyle='#e61919';c.lineWidth=3*ls;c.beginPath();c.arc(PL.house.px,PL.house.py,16*ls,0,7);c.stroke();}
  // norte real
  if(PL.norte){c.save();c.translate(W-30*ls,34*ls);c.rotate(PL.norte*Math.PI/180);c.fillStyle='#ffd400';c.strokeStyle='#000';c.lineWidth=ls;c.beginPath();c.moveTo(0,-20*ls);c.lineTo(-8*ls,12*ls);c.lineTo(0,5*ls);c.lineTo(8*ls,12*ls);c.closePath();c.fill();c.stroke();c.restore();}
  // calibración y arrastre
  if(PL.sp.length){c.fillStyle='#00e5ff';c.strokeStyle='#00e5ff';c.lineWidth=2*ls;PL.sp.forEach(p=>{c.beginPath();c.arc(p[0],p[1],5*ls,0,7);c.fill();});}
  if(PL.drag){const {a,b:bb}=PL.drag;c.strokeStyle='#ffd400';c.lineWidth=2*ls;c.setLineDash([8*ls,5*ls]);c.strokeRect(a[0],a[1],bb[0]-a[0],bb[1]-a[1]);c.setLineDash([]);}
}

/* ---------- Lámina ---------- */
let tmr=0;function schedule(){clearTimeout(tmr);tmr=setTimeout(render,100);}
function render(){if(!oc||!PL.img)return;drawLamina(oc,OUTW);}
const FF='Helvetica, Arial, sans-serif';
const DARK='#1a1a1a',GRAY='#555',LGRAY='#e4e4e4';
function drawLamina(c,Wpx){
  const k=Wpx/A4W;c.save();c.setTransform(k,0,0,k,0,0);c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
  const T=(x,y,s,w='normal',sz=8,col=DARK,al='left')=>{c.font=`${w} ${sz}px ${FF}`;c.fillStyle=col;c.textAlign=al;c.textBaseline='alphabetic';c.fillText(s,x,y);};
  const R=(x,y,w,h,fill,stroke,lw=.5)=>{if(fill){c.fillStyle=fill;c.fillRect(x,y,w,h);}if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.strokeRect(x,y,w,h);}};
  const L=(x1,y1,x2,y2,lw=.5,col=DARK)=>{c.strokeStyle=col;c.lineWidth=lw;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();};
  const fit=(s,w,wt,sz)=>{let z=sz;c.font=`${wt} ${z}px ${FF}`;while(z>5&&c.measureText(s).width>w){z-=.25;c.font=`${wt} ${z}px ${FF}`;}return z;};
  c.fillStyle='#fff';c.fillRect(0,0,A4W,A4H);
  // marco
  c.strokeStyle=DARK;c.lineWidth=1.6;c.strokeRect(22.68,22.68,796.53,549.92);R(26.08,26.08,789.73,543.12,null,DARK,.5);
  R(26.08,26.08,789.73,17.57,LGRAY);L(26.08,43.65,815.81,43.65);
  const CJ=492.66;L(26.08,CJ,815.81,CJ,1.2);[103.62,350.59,488.43,600.43,672.22,755.5].forEach(x=>L(x,CJ,x,569.2));
  const v=viewRect(),vw=v.x1-v.x0,vh=v.y1-v.y0,asp=vw/vh,zoom=PL.view==='zoom'&&(v.x0>bounds().x0+.5||v.x1<bounds().x1-.5||v.y0>bounds().y0+.5||v.y1<bounds().y1-.5);
  const titulo=(PL.d.titulo||'').toUpperCase();
  const head=zoom?`PLANO DE DETALLE · CUADRANTE X ${fm(v.x0,0)}–${fm(v.x1,0)} · Y ${fm(v.y0,0)}–${fm(v.y1,0)}`:'PLANO DE UBICACIÓN Y COORDENADAS LOCALES';
  const hs=fit(head+(titulo?' · '+titulo:''),770,'bold',8);T(420.9,38.2,head+(titulo?' · '+titulo:''),'bold',hs,DARK,'center');
  // plano
  let IH=397,IW=IH*asp;if(IW>750){IW=750;IH=IW/asp;}
  const IX=26.08+(789.73-IW)/2,IY=43.65+(CJ-43.65-IH)/2;
  const p1=toP(v.x0,v.y1),p2=toP(v.x1,v.y0);
  c.drawImage(PL.img,p1[0],p1[1],p2[0]-p1[0],p2[1]-p1[1],IX,IY,IW,IH);
  const m2=(X,Y)=>[IX+(X-v.x0)/vw*IW,IY+(v.y1-Y)/vh*IH],M2PT=IW/vw;
  const st=stepFor(vw),mj=majorOf(st);
  const xs=[],ys=[];for(let X=Math.ceil(v.x0/st)*st;X<=v.x1+1e-6;X+=st)xs.push(X);for(let Y=Math.ceil(v.y0/st)*st;Y<=v.y1+1e-6;Y+=st)ys.push(Y);
  c.save();c.beginPath();c.rect(IX,IY,IW,IH);c.clip();
  const grid=(a,b,cc,d,M)=>{c.strokeStyle='rgba(0,0,0,.35)';c.lineWidth=M?1.9:1.2;c.beginPath();c.moveTo(a,b);c.lineTo(cc,d);c.stroke();
    c.strokeStyle=M?'rgba(255,255,255,.95)':'rgba(255,255,255,.7)';c.lineWidth=M?.8:.4;c.beginPath();c.moveTo(a,b);c.lineTo(cc,d);c.stroke();};
  xs.forEach(X=>{if(X>v.x0&&X<v.x1){const x=m2(X,0)[0];grid(x,IY,x,IY+IH,X%mj===0);}});
  ys.forEach(Y=>{if(Y>v.y0&&Y<v.y1){const y=m2(0,Y)[1];grid(IX,y,IX+IW,y,Y%mj===0);}});
  c.restore();R(IX,IY,IW,IH,null,DARK,.8);
  // ticks y rótulos
  xs.forEach(X=>{const x=m2(X,0)[0],M=X%mj===0,t=M?6:3;L(x,IY,x,IY-t,M?.8:.4);L(x,IY+IH,x,IY+IH+t,M?.8:.4);
    const s=M?'X '+X:String(X);T(x,IY-(M?9:6),s,M?'bold':'normal',M?7:5.4,M?DARK:GRAY,'center');T(x,IY+IH+(M?14:10),s,M?'bold':'normal',M?7:5.4,M?DARK:GRAY,'center');});
  ys.forEach(Y=>{const y=m2(0,Y)[1],M=Y%mj===0,t=M?6:3;L(IX,y,IX-t,y,M?.8:.4);L(IX+IW,y,IX+IW+t,y,M?.8:.4);
    [-1,1].forEach(d=>{c.save();c.translate(d<0?IX-(M?11:7):IX+IW+(M?11:7),y);c.rotate(d<0?-Math.PI/2:Math.PI/2);T(0,2.2,M?'Y '+Y:String(Y),M?'bold':'normal',M?7:5.4,M?DARK:GRAY,'center');c.restore();});});
  const inside=(X,Y)=>X>=v.x0&&X<=v.x1&&Y>=v.y0&&Y<=v.y1;
  // origen
  if(inside(PL.ox,PL.oy)){const [ox,oy]=m2(PL.ox,PL.oy);c.strokeStyle='#ffd900';c.lineWidth=1.1;c.beginPath();c.moveTo(ox-7,oy);c.lineTo(ox+7,oy);c.moveTo(ox,oy-7);c.lineTo(ox,oy+7);c.stroke();c.beginPath();c.arc(ox,oy,3.2,0,7);c.stroke();
    const l1=`ORIGEN (${PL.ox}, ${PL.oy}, ${PL.oz})`,l2=PL.orgTxt?(PL.orgTxt+(PL.refTxt?' · ref. '+PL.refTxt:'')):'';
    c.font=`bold 6px ${FF}`;let w=c.measureText(l1).width;c.font=`5.2px ${FF}`;w=Math.max(w,l2?c.measureText(l2).width:0)+6;
    const bx=Math.min(ox+10,IX+IW-w-2),by=Math.max(oy-24,IY+2);R(bx,by,w,l2?18:11,'rgba(0,0,0,.55)');T(bx+3,by+8,l1,'bold',6,'#fff');if(l2)T(bx+3,by+15,l2,'normal',5.2,'#fff');}
  // casa
  let hX=null,hY=null;
  if(PL.house){[hX,hY]=toL(PL.house.px,PL.house.py);}
  if(PL.house&&inside(hX,hY)){const [hx,hy]=m2(hX,hY),rr=Math.max(12,Math.min(36,IW*.05));
    c.strokeStyle='#e61919';c.lineWidth=1.8;c.beginPath();c.arc(hx,hy,rr,0,7);c.stroke();
    const l1=(PL.houseTxt||'').toUpperCase(),l2=`X ${fm(hX,0)} · Y ${fm(hY,0)}`;c.font=`bold 6.5px ${FF}`;let w=c.measureText(l1).width;c.font=`5.6px ${FF}`;w=Math.max(w,c.measureText(l2).width)+12;
    let bx=hx+rr*.75+10,by=hy+rr*.75+4;if(bx+w>IX+IW-2)bx=hx-rr*.75-10-w;if(by+22>IY+IH-2)by=hy-rr*.75-4-22;
    L(hx+(bx>hx?rr*.7:-rr*.7),hy+(by>hy?rr*.7:-rr*.7),bx>hx?bx:bx+w,by>hy?by:by+22,1.2,'#e61919');
    R(bx,by,w,22,'#fff','#e61919',.8);T(bx+w/2,by+9,l1,'bold',6.5,'#cc0d0d','center');T(bx+w/2,by+17.5,l2,'normal',5.6,DARK,'center');}
  // notas
  const notes=['Sistema de coordenadas local (x, y, z) en metros.',
    `Origen (${PL.ox}, ${PL.oy}, ${PL.oz})${PL.orgTxt?' = '+PL.orgTxt:''}.`,
    `Escala${PL.refTxt?' calculada con '+PL.refTxt:''}: 1 px ≈ ${fm(1/PL.pxm,2)} m.`+(PL.cal?'':' Sin calibrar.')];
  notes.push(`La foto cubre ≈ ${fm((PL.orig.naturalWidth||PL.orig.width)/PL.pxm,0)} × ${fm((PL.orig.naturalHeight||PL.orig.height)/PL.pxm,0)} m.`);
  if(zoom)notes.push(`Cuadrante: ${fm(vw,0)} × ${fm(vh,0)} m, extraído de la foto aérea.`);
  if(PL.house&&!inside(hX,hY))notes.push(`${PL.houseTxt||'La casa'} (X ${fm(hX,0)}, Y ${fm(hY,0)}) queda fuera del cuadrante.`);
  notes.push(`Grilla cada ${st} m. ${PL.norte?`Norte real según flecha (${fm(PL.norte,1).replace(/,0$/,'')}° desde la vertical).`:'Norte hacia arriba.'} Referencial, sin topografía.`);
  const side=IW<=500&&(IX-56)>=110;
  const nw=side?IX-24-32:196;
  c.font=`5.8px ${FF}`;const nl=[];notes.forEach((s,i)=>wrapLines(c,s,nw-10,9).forEach(w=>nl.push([w,i===0])));
  const nh=10+nl.length*8.6;
  const corner=PL.corner,ctxs=PL.ctxOn?PL.ctx.map((m,i)=>m?{m,cap:PL.ctxCap[i]}:null).filter(Boolean):[];
  const nx=side?32:IX+8,ny=side?IY:(corner==='bl'?IY+8:IY+IH-8-nh);
  R(nx,ny,nw,nh,'rgba(255,255,255,.9)',DARK,.6);nl.forEach(([s,b],i)=>T(nx+5,ny+11+i*8.6,s,b?'bold':'normal',5.8));
  // escala + norte
  const sw=side?(815.81-8-(IX+IW+28)):190,sh=side?74:52,sx=side?IX+IW+28:IX+IW-8-sw,sy=side?IY:(corner==='tr'?IY+IH-8-sh:IY+8);
  R(sx,sy,sw,sh,'rgba(255,255,255,.9)',DARK,.6);
  T(sx+8,sy+13,'ESCALA GRÁFICA','bold',6,GRAY);T(sx+8,sy+22,`Grilla: ${st} m`+(st<mj?` · principal ${mj} m`:''),'normal',5.4);
  const cand=[1,2,5,10,20,25,50,100,200,500],maxL=sw-48;let nb=1;cand.forEach(n=>{if(n*M2PT<=maxL)nb=n;});
  const bl=nb*M2PT,bx0=sx+10,by0=sy+(side?36:30);
  for(let i=0;i<2;i++){c.fillStyle=i?'#fff':DARK;c.strokeStyle=DARK;c.lineWidth=.6;c.fillRect(bx0+i*bl/2,by0,bl/2,5);c.strokeRect(bx0+i*bl/2,by0,bl/2,5);}
  [0,nb/2,nb].forEach((m,i)=>T(bx0+i*bl/2,by0+14,fm(m,m%1?1:0),'normal',6,DARK,'center'));T(bx0+bl+7,by0+14,'m','normal',6);
  const nx2=sx+sw-(PL.norte?25:18),ny2=sy+(side?37:26);c.save();c.translate(nx2,ny2);c.rotate(PL.norte*Math.PI/180);c.translate(-nx2,-ny2);c.fillStyle=DARK;c.beginPath();c.moveTo(nx2,ny2-17);c.lineTo(nx2-6,ny2+8);c.lineTo(nx2,ny2+3);c.lineTo(nx2+6,ny2+8);c.closePath();c.fill();c.restore();{const t=PL.norte*Math.PI/180;T(nx2-15*Math.sin(t),ny2+15*Math.cos(t)+3,'N','bold',8,DARK,'center');}
  // fotos de contexto
  if(ctxs.length){
    const PW=Math.min(170,IW*.3),gap=14;const hs=ctxs.map(o=>PW*o.m.h/o.m.w),tot=hs.reduce((a,b)=>a+b,0)+gap*ctxs.length+8;
    const bx=corner[1]==='r'?IX+IW-8-PW:IX+8,by=corner[0]==='b'?IY+IH-8-tot+4:IY+8+4;
    R(bx-4,by-4,PW+8,tot,'#fff',DARK,.8);let yy=by;
    ctxs.forEach((o,i)=>{c.drawImage(o.m.src,bx,yy,PW,hs[i]);R(bx,yy,PW,hs[i],null,DARK,.4);
      const z=fit(o.cap||'',PW,'bold',5.6);T(bx,yy+hs[i]+8,o.cap||'','bold',z);yy+=hs[i]+gap;});
  }
  // cajetín
  if(lgOK)c.drawImage(LG,30,CJ+7,69,69);
  const D=PL.d;T(109,504.5,'PROYECTO','bold',6.2,GRAY);
  T(109,523,(D.titulo||'').toUpperCase(),'bold',fit((D.titulo||'').toUpperCase(),236,'bold',10.5));
  T(109,534.5,D.l1||'','normal',fit(D.l1||'',236,'normal',8.5));T(109,546.5,D.l2||'','normal',fit(D.l2||'',236,'normal',8.5));
  T(109,563,'ELABORADO POR GEOTRAZADOS','bold',6.2,'#8a8a8a');
  T(356,504.5,'CLIENTE','bold',6.2,GRAY);T(356,522,D.cliente||'','bold',fit(D.cliente||'',128,'bold',9.5));
  T(494,504.5,'UBICACIÓN','bold',6.2,GRAY);T(494,520.5,D.ubic||'','normal',fit(D.ubic||'',102,'normal',7.8));T(494,530.5,D.alt||'','normal',fit(D.alt||'',102,'normal',7.8));
  T(606,504.5,'FECHA','bold',6.2,GRAY);T(606,520.5,fecha(D.fecha),'normal',7.8);
  const mmPt=0.352778,den=Math.round(vw/IW/(mmPt/1000)/50)*50;
  T(678,504.5,'ESCALA','bold',6.2,GRAY);T(678,520.5,`≈ 1:${fmI(den)} (A4)`,'normal',7.8);T(678,530.5,'ver escala gráfica','normal',7.8);
  T(761,504.5,'LÁMINA','bold',6.2,GRAY);T(761,520.5,D.lam||'','normal',7.8);
  c.restore();
}

async function download(kind){
  if(!PL.img){toast('Primero elige una foto aérea.');return;}
  render();const base=((PL.d.titulo||'plano')+'_'+(PL.d.l1||'')).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/gi,'_').replace(/^_|_$/g,'').toLowerCase().slice(0,60)||'plano';
  const blob=await new Promise(r=>out.toBlob(r,'image/jpeg',.93));
  if(kind==='jpg'){await saveFile(base+'.jpg',blob);return;}
  const lib=await G.jspdf().catch(()=>null);if(!lib){toast('El generador de PDF no cargó. Descarga la imagen.');return;}
  const pdf=new lib({orientation:'landscape',unit:'pt',format:[A4W,A4H]});pdf.addImage(out.toDataURL('image/jpeg',.93),'JPEG',0,0,A4W,A4H);
  await saveFile(base+'.pdf',pdf.output('blob'));
}

/* ---------- Guardar y abrir ---------- */
const BASE=JSON.stringify({pxm:4,cal:false,opx:0,opy:0,ox:1000,oy:1000,oz:1500,refTxt:'',orgTxt:'',house:null,houseTxt:'CASA',view:'full',q:{x0:0,x1:0,y0:0,y1:0},step:'auto',rot:0,norte:0,ctxCap:['',''],ctxOn:true,corner:'br',d:{titulo:'',l1:'',l2:'',cliente:'',ubic:'',alt:'',fecha:'',lam:'1 / 1'}});
const CAMPOS=Object.keys(JSON.parse(BASE));
let ocupado=false,turno=0;
function estado(t){if($('plEst'))$('plEst').textContent=t||(!PL.img?'Elige una foto aérea para empezar.':PL.sucio?'Hay cambios sin guardar.':PL.id?'Plano guardado.':'Sin guardar.');}
function ensucia(){PL.sucio=true;estado();}
function lista(){
  const l=Object.entries(G.D.planos).sort((a,b)=>(a[1].nombre||'').localeCompare(b[1].nombre||'','es')),e=G.esc;
  $('plAbrir').innerHTML=`<option value="">${l.length?'Elige un plano…':'Aún no hay planos guardados'}</option>`+l.map(([id,o])=>`<option value="${e(id)}" ${id===PL.id?'selected':''}>${e([o.nombre,G.D.portafolios[o.p]?.nombre].filter(Boolean).join(' · '))}</option>`).join('');
  $('plParc').innerHTML=G.opP(PL.p,'Sin asignar');
}
function limpia(){const c=oc;Object.assign(PL,JSON.parse(BASE),{id:null,p:'',nombre:'',foto:null,fotoId:null,img:null,orig:null,W:0,H:0,ctx:[null,null],ready:false,sp:[],drag:null});cv.width=1024;cv.height=360;cvx.fillStyle='#1a1410';cvx.fillRect(0,0,1024,360);cvx.fillStyle='#f4e9db';cvx.font='bold 34px Arial';cvx.textAlign='center';cvx.fillText('Elige una foto aérea',512,190);cvx.textAlign='left';c.setTransform(1,0,0,1,0,0);c.fillStyle='#fff';c.fillRect(0,0,OUTW,OUTH);}
function siguro(f){ // no perder cambios sin guardar
  if(!PL.sucio||!PL.img)return f();
  const d=$('dlg');d.innerHTML='<form><h2>Hay cambios sin guardar</h2><p>Si continúas, se pierden los cambios del plano actual.</p><div class="fila pie"><button type="button" data-a="cerrar">Seguir editando</button><button type="button" class="pri" id="plSi">Continuar</button></div></form>';d.showModal();$('plSi').onclick=()=>{d.close();f();};
  $('plAbrir').value=PL.id||'';
}
function nuevo(p){monta();siguro(()=>{turno++;limpia();PL.p=p||'';const o=G.D.portafolios[p];PL.d.fecha=G.hoy();if(o)Object.assign(PL.d,{titulo:'Plano de parcela',l1:o.nombre||'',l2:o.sector||'',cliente:o.propietario||''});PL.nombre=o?'Plano '+o.nombre:'';setFields();info();setMode('');PL.sucio=false;estado();});}
function carga(id){monta();if(id===PL.id&&PL.img)return;siguro(async()=>{
  const o=G.D.planos[id];if(!o)return;const t=++turno;estado('Abriendo plano…');
  const get=async i=>loadImg(await (await fetch('/_blob/'+i)).blob());
  try{const im=await get(o.fotoId),cx=await Promise.all([0,1].map(i=>{const k=G.arr(o.ctx)[i];return k?get(k).then(m=>({src:m,w:m.naturalWidth,h:m.naturalHeight,id:k})).catch(()=>null):null;}));
    if(t!==turno)return;limpia();Object.assign(PL,JSON.parse(JSON.stringify(o.cfg)),{id,p:o.p||'',nombre:o.nombre||'',fotoId:o.fotoId,ctx:cx});setImage(im,true);setMode('');PL.sucio=false;estado();
  }catch(e){if(t===turno){estado();toast('No se pudo abrir el plano. Inténtalo otra vez.');}}});}
async function guardar(){
  if(ocupado)return;if(!PL.img)return toast('Primero elige una foto aérea.');
  const as=G.assets();if(!as||!G.listo())return toast('No se puede guardar en esta vista.');
  if(!PL.nombre.trim()){toast('Ponle un nombre al plano.');return $('plNombre').focus();}
  ocupado=true;const b=$('plGuardar'),t=turno;b.disabled=true;estado('Guardando…');
  try{readFields();render();PL.sucio=false;
    const cfg=JSON.parse(JSON.stringify(Object.fromEntries(CAMPOS.map(k=>[k,PL[k]])))),nom=PL.nombre.trim(),p=PL.p,ctx=PL.ctx,foto=PL.foto,id=PL.id||'g'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),ant=G.D.planos[id];
    const lam=await new Promise(r=>out.toBlob(r,'image/jpeg',.9));
    let fid=PL.fotoId;if(!fid){fid=(await as.upload(foto)).id;if(PL.foto===foto)PL.fotoId=fid;}
    for(const c of ctx)if(c&&!c.id){let f=c.foto;if(!/^image\/(jpeg|png|webp)$/.test(f.type)){const k=document.createElement('canvas');k.width=c.w;k.height=c.h;k.getContext('2d').drawImage(c.src,0,0);f=await new Promise(r=>k.toBlob(r,'image/jpeg',.9));}c.id=(await as.upload(f)).id;}
    const lid=(await as.upload(lam)).id;
    await G.crea('planos/'+id,{nombre:nom,p,cfg,fotoId:fid,ctx:ctx.map(c=>c?c.id:''),laminaId:lid,creado:ant?.creado||new Date().toISOString()});
    if(ant){const usa=[fid,lid,...ctx.map(c=>c&&c.id)];[ant.laminaId,ant.fotoId,...G.arr(ant.ctx)].filter(x=>x&&!usa.includes(x)).forEach(x=>as.delete(x).catch(()=>{}));}
    if(t===turno)PL.id=id;lista();estado();toast('Plano guardado');
  }catch(e){PL.sucio=true;estado();toast(e?.code==='too_large'?'La foto supera 32 MB.':e?.code==='quota_or_state'?'No queda espacio para guardar.':'No se pudo guardar el plano. Inténtalo otra vez.');}
  finally{ocupado=false;b.disabled=false;}
}
function monta(){if(!cv){mount();limpia();setFields();info();PL.sucio=false;estado();}}
Object.assign(G,{nuevo,carga,olvida:id=>{if(PL.id===id){PL.id=null;ensucia();}},abrir(){monta();const a=document.activeElement;if(!a||!/^pl(Abrir|Parc)$/.test(a.id))lista();if(PL.img)drawSrc();}});
if(location.hash==='#plano')G.pinta();
})();
