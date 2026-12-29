/* Pointer: plantas y lugares de terreno en una sola herramienta, con coordenadas UTM WGS84.
   Las plantas son la colección compartida "plantas" (la misma que usan los portafolios).
   Los lugares son privados de cada persona: db.collection('data/users/<id>/geo/lugares').
   En ambos se guardan latitud y longitud WGS84; utm.js las convierte al mostrarlas. */
(()=>{
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const aviso=t=>{try{window.GEO?.aviso?.(t)}catch(e){}};
const CATS=['Punto de interés','Acceso o camino','Hito o deslinde','Agua o riego','Árbol o vegetación','Construcción','Problema por resolver','Otro'];
const L={col:null,recs:[],ok:false,err:'',dl:null,nuevo:null,borrar:null,fil:'',bus:''};
const M={h:19,x:362000,y:6377000,s:.5,clave:'',hit:[]},minis={};
const enRuta=()=>/^#(pointer|plantas|herbario|lugares|lugar-[a-z0-9]+)$/.test(location.hash);
const repinta=()=>{if(enRuta())window.GEO?.pinta?.()};
const conU=o=>typeof o.lat=='number'&&typeof o.lon=='number';
const fmt=o=>UTM.txt(o.lat,o.lon);
const fdate=s=>{const d=new Date(s);return !s||isNaN(d)?'':d.toLocaleDateString('es-CL',{day:'numeric',month:'short',year:'numeric'})};
const okimg=u=>typeof u=='string'&&u.length<400000&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(u);
const nid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const coords=s=>UTM.lee(s);

/* Estilos propios de esta herramienta */
const st=document.createElement('style');
st.textContent=`#mapa-l{width:100%;height:min(62vh,560px);background:#1a1410;border-radius:14px;display:block;z-index:0}
.lug img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:10px;display:block;margin-bottom:12px;background:var(--lin)}
.lug h3{margin-bottom:4px}.lugf{display:grid;gap:12px}.lugf label:not(.btn){display:grid;gap:5px;font-weight:bold;font-size:14px}
a.btn{text-decoration:none}a.btn.pri-l{background:var(--nar);border-color:var(--nar);color:var(--neg)}
.lugnota{margin-top:28px}.lugnota p+p{margin-top:8px}
.pto{display:grid;gap:10px;align-content:start}.pto>a.cuerpo{display:grid;grid-template-columns:72px minmax(0,1fr);gap:14px;color:inherit;text-decoration:none}
.pto img,.pto .sinfo{width:72px;height:72px;border-radius:12px;object-fit:cover;background:var(--arena);display:grid;place-items:center;font-weight:bold}
.pto .utm{font-variant-numeric:tabular-nums;font-weight:bold;overflow-wrap:anywhere}.pto>.btn{justify-self:start}`;
document.head.append(st);

/* Sesión y datos */
async function init(){
 const use=n=>window.claude?.use?claude.use(n).catch(()=>null):Promise.resolve(null);
 const [db,user,dl]=await Promise.all([use('db'),use('user'),use('downloads')]);
 L.dl=dl;
 let uid=null;try{uid=db&&user?await user.id():null}catch(e){}
 if(!db||!uid){L.err='Para ver y guardar tus lugares privados, entra a esta página con tu cuenta. Puedes crearla con “Continuar con Google”.';L.ok=true;repinta();return}
 L.col=db.collection('data/users/'+uid+'/geo/lugares');
 L.col.onSnapshot(s=>{L.recs=s.docs.filter(d=>d.exists).map(d=>({id:d.id,...d.data()})).sort((a,b)=>String(b.creado||'').localeCompare(String(a.creado||'')));L.ok=true;L.err='';repinta()},
  ()=>{L.err='Se perdió la conexión con tus lugares. Recarga la página.';L.ok=true;repinta()});
}
const errMsg=e=>/grant|permission|denied|forbid|not.?found|writer/i.test(String(e?.code||e?.message||''))
 ?'Tu acceso a GEOTRAZADOS es de solo lectura. Pide al dueño que te comparta la página con permiso para contribuir.'
 :'No se pudo guardar. Revisa la conexión e inténtalo otra vez.';

/* Puntos: plantas (compartidas) y lugares (privados) en una sola lista */
const plantas=()=>Object.entries(window.GEO?.D.plantas||{}).map(([id,o])=>({...o,id,tipo:'planta',href:'#planta-'+id,sub:o.especie||'Especie por identificar',img:GEO.fsrc(o)}));
const lugares=()=>L.recs.map(o=>({...o,tipo:'lugar',href:'#lugar-'+o.id,sub:o.cat||'Lugar',img:okimg(o.mini)?o.mini:''}));
const todos=()=>[...plantas(),...lugares()].sort((a,b)=>(a.nombre||'').localeCompare(b.nombre||'','es'));
const parcelas=()=>Object.entries(window.GEO?.D.portafolios||{}).filter(x=>!x[1].archivado).sort((a,b)=>(a[1].nombre||'').localeCompare(b[1].nombre||'','es'));
function filtrados(){const f=L.bus.toLowerCase().trim(),v=L.fil;
 return todos().filter(o=>(!v||(v=='planta'||v=='lugar'?o.tipo==v:o.tipo=='planta'&&(o.parcelas||[]).some(x=>x.p==v)))&&(!f||[o.nombre,o.sub,o.comun,o.familia,o.descripcion,o.desc,conU(o)?fmt(o):''].join(' ').toLowerCase().includes(f)))}
function lista(){const l=filtrados();
 if(!l.length)return `<p class="mut">${!L.ok||!window.GEO?.listo.plantas?'Cargando puntos…':todos().length?'Ningún punto coincide con la búsqueda.':'Todavía no hay puntos. Agrega el primero con una foto tomada en terreno.'}</p>`;
 return `<div class="cards">${l.map(o=>`<div class="card pto"><a class="cuerpo" href="${esc(o.href)}">${o.img?`<img src="${o.img}" alt="" loading="lazy">`:`<span class="sinfo">${o.tipo=='planta'?'Planta':'Lugar'}</span>`}<div><h3>${esc(o.nombre)}</h3><p class="peq mut">${o.tipo=='planta'?'Planta':'Lugar'} · ${esc(o.sub)}</p><p class="peq utm">${conU(o)?esc(fmt(o)):'Sin ubicación'}</p></div></a></div>`).join('')}</div>`}
function pinta(av=''){
 const m=location.hash.match(/^#lugar-([a-z0-9]+)$/),o=m&&L.recs.find(x=>x.id==m[1]);
 if(o)return ficha(o,av);
 document.title='Pointer · GEOTRAZADOS';
 const n=todos(),hayU=n.some(conU),foco=document.activeElement?.id;
 $('#cab').innerHTML=`<h1>Pointer</h1><p>Plantas y lugares con coordenadas UTM WGS84</p><div class="fila"><button class="pri" data-l="punto">Nuevo punto</button><button data-l="exp" ${L.dl&&n.length?'':'hidden'}>Exportar</button></div>`;
 const op=(v,t)=>`<option value="${v}" ${L.fil==v?'selected':''}>${esc(t)}</option>`;
 $('#vista').innerHTML=av+(L.err?`<p class="peq mut" style="margin-bottom:14px">${esc(L.err)}</p>`:'')+
  `<div class="dos" style="margin-bottom:14px"><input type="search" id="pt-bus" placeholder="Buscar punto" aria-label="Buscar punto" value="${esc(L.bus)}"><select id="pt-fil" aria-label="Filtrar puntos">${op('','Todos los puntos')}${op('planta','Solo plantas')}${op('lugar','Solo lugares')}${parcelas().map(([id,x])=>op(id,'Plantas de '+x.nombre)).join('')}</select></div>`+
  `<div class="fila" style="margin-bottom:10px"><button data-l="z" data-z="1.6">Acercar</button><button data-l="z" data-z=".625">Alejar</button><button data-l="z" data-z="0">Ver todos</button></div><div id="mapa-l" aria-label="Mapa satelital con los puntos"></div><p class="peq mut" style="margin:8px 0 18px">${hayU?'Toca un punto para abrirlo, o el mapa para ver sus coordenadas.':'Todavía no hay puntos con ubicación.'}</p>`+
  `<div id="pt-lista">${lista()}</div><section class="lugnota"><p class="peq mut">Las plantas son parte de GEOTRAZADOS y se ven en los portafolios. Los lugares son privados: solo tú los ves con tu cuenta.</p></section>`;
 iniMapa();
 if(foco=='pt-fil')$('#pt-fil').focus({preventScroll:true});
 if(foco=='pt-bus'){const i=$('#pt-bus');i.focus({preventScroll:true});i.setSelectionRange(i.value.length,i.value.length)}
}
function dlgPunto(){
 if(!window.GEO?.dueno()){if(L.col)dlgNuevo();else aviso('Entra con tu cuenta para agregar puntos');return}
 const g=$('#dlg');g.innerHTML=`<form class="lugf"><h2>Nuevo punto</h2><button type="button" class="pri" data-a="nplanta">Planta (se identifica por foto)</button><button type="button" data-l="nuevo">Lugar (acceso, agua, deslinde…)</button><div class="fila pie"><button type="button" data-a="cerrar">Cancelar</button></div></form>`;g.showModal();
}
function dlgExp(){const g=$('#dlg');g.innerHTML=`<form class="lugf"><h2>Exportar puntos</h2><p>Se exporta lo que muestra el filtro. El archivo para Excel trae huso, este y norte UTM. El KML sirve para Google My Maps y Google Earth e incluye solo los puntos con ubicación.</p><div class="fila pie"><button type="button" data-a="cerrar">Cancelar</button><button type="button" data-l="csv">Para Excel</button><button type="button" class="pri" data-l="kml">KML para Google</button></div></form>`;g.showModal()}

function ficha(o,av){
 document.title=(o.nombre||'Lugar')+' · GEOTRAZADOS';
 $('#cab').innerHTML=`<h1>${esc(o.nombre)}</h1><p>${esc(o.cat||'Lugar')}</p><div class="fila"><a class="btn" href="#pointer"><span aria-hidden="true">←</span> Todos los puntos</a></div>`;
 $('#vista').innerHTML=av+`<div class="ficha"><div>${okimg(o.foto)?`<div class="grande"><img src="${o.foto}" alt="Foto de ${esc(o.nombre)}"></div>`:'<p class="mut">Este lugar no tiene foto.</p>'}</div>
 <form id="fl-ed" class="lugf" data-id="${esc(o.id)}">
 <label>Nombre<input id="le-nom" value="${esc(o.nombre)}" required></label>
 <label>Categoría<select id="le-cat">${CATS.map(c=>`<option ${c==o.cat?'selected':''}>${esc(c)}</option>`).join('')}</select></label>
 <label>Descripción<textarea id="le-desc" rows="4">${esc(o.desc||'')}</textarea></label>
 <label>Coordenadas UTM WGS84<input id="le-coord" value="${conU(o)?fmt(o):''}" placeholder="19H 362180 E 6376950 N"></label>
 <p class="peq mut">${conU(o)?(o.fuente=='gps'?'Ubicación tomada del GPS del celular.':o.fuente=='foto'?'Ubicación tomada del GPS de la foto.':'Ubicación ingresada a mano.'):'Sin ubicación: escribe las UTM o pega latitud y longitud desde Google Maps.'}${o.fecha?' Registrado el '+esc(fdate(o.fecha))+'.':''}</p>
 <div class="fila"><button type="button" data-l="gps-ed">Usar mi ubicación actual</button></div>
 <p class="err" id="le-err" role="alert"></p>
 <div class="fila"><button class="pri">Guardar cambios</button>${conU(o)?'<button type="button" data-l="copia">Copiar coordenadas</button>':''}<button type="button" data-l="borra">${L.borrar==o.id?'Toca de nuevo para eliminar':'Eliminar lugar'}</button></div></form></div>`;
}

/* Foto: GPS y fecha del EXIF, copia comprimida y miniatura */
function exif(buf){const out={};try{const v=new DataView(buf);if(v.getUint16(0)!=0xFFD8)return out;let f=2;while(f<v.byteLength-10){const m=v.getUint16(f),z=v.getUint16(f+2);if(m==0xFFE1&&v.getUint32(f+4)==0x45786966){const t=f+10,le=v.getUint16(t)==0x4949,a=o=>v.getUint16(t+o,le),b=o=>v.getUint32(t+o,le),en=d=>{const r={};for(let i=0;i<a(d);i++)r[a(d+2+i*12)]=d+10+i*12;return r},e=en(b(4));
 if(e[0x8825]){const g=en(b(e[0x8825])),dm=o=>[1,60,3600].reduce((s,k,i)=>s+b(b(o)+i*8)/(b(b(o)+i*8+4)||1)/k,0),rf=o=>String.fromCharCode(v.getUint8(t+o));if(g[2]&&g[4]){const la=dm(g[2])*(g[1]&&rf(g[1])=='S'?-1:1),lo=dm(g[4])*(g[3]&&rf(g[3])=='W'?-1:1);if((la||lo)&&Math.abs(la)<=90&&Math.abs(lo)<=180){out.lat=la;out.lon=lo}}}
 if(e[0x8769]){const x=en(b(e[0x8769]))[0x9003];if(x){let s='';for(let i=0;i<19;i++)s+=String.fromCharCode(v.getUint8(t+b(x)+i));const d=new Date(s.replace(/^(\d{4}):(\d\d):(\d\d) /,'$1-$2-$3T'));if(!isNaN(d))out.fecha=d.toISOString()}}break}
 if((m&0xFF00)!=0xFF00)break;f+=2+z}}catch(e){}return out}
function lienzo(src,sx,sy,sw,sh,W,H){let c=src,x=sx,y=sy,w=sw,h=sh;
 while(w/2>=W&&h/2>=H){const t=document.createElement('canvas');t.width=Math.round(w/2);t.height=Math.round(h/2);const g=t.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(c,x,y,w,h,0,0,t.width,t.height);c=t;x=0;y=0;w=t.width;h=t.height}
 const o=document.createElement('canvas');o.width=W;o.height=H;const g=o.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(c,x,y,w,h,0,0,W,H);return o}
function ajusta(im,max,lim){const W=im.naturalWidth,H=im.naturalHeight;let m=max,q=.82,d='';
 for(let i=0;i<10;i++){const k=Math.min(1,m/Math.max(W,H));d=lienzo(im,0,0,W,H,Math.round(W*k),Math.round(H*k)).toDataURL('image/jpeg',q);if(d.length<=lim)return d;if(q>.62)q-=.08;else m*=.82}return d}
function cuadro(im,n){const W=im.naturalWidth,H=im.naturalHeight,m=Math.min(W,H);return lienzo(im,(W-m)/2,(H-m)/2,m,m,n,n).toDataURL('image/jpeg',.78)}
async function procesa(f){const ex=exif(await f.arrayBuffer()),u=URL.createObjectURL(f),im=new Image;im.src=u;try{await im.decode()}finally{URL.revokeObjectURL(u)}
 return {...ex,foto:ajusta(im,1280,190000),mini:cuadro(im,240)}}

/* Ubicación actual del GPS del celular */
const gpsAhora=()=>new Promise((ok,no)=>navigator.geolocation?navigator.geolocation.getCurrentPosition(p=>ok(p.coords),no,{enableHighAccuracy:true,timeout:15000,maximumAge:0}):no({}));
const gpsMal=e=>e?.code==1?'el permiso de ubicación está bloqueado':'el GPS no respondió';
function ubicaNuevo(n){const antes=$('#ln-coord').value,pon=t=>{$('#ln-gps').textContent=t;$('#ln-defoto').hidden=!n.desdeFoto||$('#ln-coord').value==n.desdeFoto};
 pon('Buscando tu ubicación actual…');
 return n.gpsP=gpsAhora().then(g=>{if(L.nuevo!==n)return;if($('#ln-coord').value!=antes)return pon('');
   $('#ln-coord').value=UTM.txt(g.latitude,g.longitude);n.ahora=[g.latitude,g.longitude];n.desdeGps=$('#ln-coord').value;pon(`Ubicación actual del GPS (±${Math.round(g.accuracy)} m).`)},
  e=>{if(L.nuevo!==n)return;if($('#ln-coord').value==antes&&n.desdeFoto)$('#ln-coord').value=n.desdeFoto;pon(`No se usó el GPS: ${gpsMal(e)}. ${n.desdeFoto?'Se usa la ubicación de la foto.':'Puedes escribir las coordenadas.'}`)})}
async function ubicaEd(b){const f=$('#fl-ed');b.disabled=true;b.textContent='Buscando…';
 try{const g=await gpsAhora();if($('#fl-ed')!==f)return;$('#le-coord').value=UTM.txt(g.latitude,g.longitude);f.dataset.txt=$('#le-coord').value;f.dataset.gps=JSON.stringify([g.latitude,g.longitude]);aviso(`Ubicación actual (±${Math.round(g.accuracy)} m). Toca «Guardar cambios».`)}
 catch(e){aviso('No se pudo ubicar: '+gpsMal(e)+'.')}
 b.disabled=false;b.textContent='Usar mi ubicación actual'}

/* Agregar */
function dlgNuevo(){
 let g=$('#dlg-l');if(!g){g=document.createElement('dialog');g.id='dlg-l';document.body.append(g)}
 L.nuevo={};
 g.innerHTML=`<form id="fl-new" class="lugf"><h2>Agregar lugar</h2>
 <div class="grande" id="ln-prev" hidden></div>
 <label class="btn" style="margin:0">Tomar o elegir foto<input type="file" id="ln-foto" accept="image/*" aria-label="Foto del lugar"></label>
 <p class="peq mut" id="ln-gps" role="status">Al elegir la foto se usa la ubicación actual del GPS.</p>
 <div class="fila"><button type="button" data-l="gps-new">Usar mi ubicación actual</button><button type="button" data-l="foto-new" id="ln-defoto" hidden>Usar la de la foto</button></div>
 <label>Nombre<input id="ln-nom" required placeholder="Ej.: Portón norte" autocomplete="off"></label>
 <label>Categoría<select id="ln-cat">${CATS.map(c=>`<option>${esc(c)}</option>`).join('')}</select></label>
 <label>Descripción<textarea id="ln-desc" rows="3" placeholder="Qué hay, en qué estado está, cómo llegar"></textarea></label>
 <label>Coordenadas UTM WGS84<input id="ln-coord" placeholder="19H 362180 E 6376950 N" autocomplete="off"></label>
 <p class="peq mut">Para un lugar donde no estás: en Google Maps mantén presionado el punto, copia la latitud y longitud y pégalas aquí; se convierten a UTM.</p>
 <p class="err" id="ln-err" role="alert"></p>
 <div class="fila pie"><button type="button" data-l="cerrar">Cancelar</button><button class="pri" id="ln-ok">Guardar lugar</button></div></form>`;
 g.showModal();
}
async function fotoElegida(inp){
 const f=inp.files[0];if(!f)return;inp.value='';
 const ok=$('#ln-ok');ok.disabled=true;$('#ln-err').textContent='';$('#ln-gps').textContent='Preparando la foto…';
 try{const r=await procesa(f);Object.assign(L.nuevo,r);
  $('#ln-prev').innerHTML=`<img src="${r.foto}" alt="Foto elegida">`;$('#ln-prev').hidden=false;
  const n=L.nuevo;n.gps=r.lat!=null?[r.lat,r.lon]:null;n.desdeFoto=r.lat!=null?UTM.txt(r.lat,r.lon):'';ubicaNuevo(n);
 }catch(e){$('#ln-gps').textContent='';$('#ln-err').textContent='No se pudo leer la foto. Prueba con otra en formato JPG o PNG.'}
 ok.disabled=false;
}
async function guardaNuevo(){
 const n=L.nuevo||{};if(n.gpsP){const g=$('#ln-ok');g.disabled=true;await n.gpsP;if(L.nuevo!==n)return;g.disabled=false}
 const nom=$('#ln-nom').value.trim(),cv=$('#ln-coord').value.trim(),c=cv?(cv==n.desdeGps?n.ahora:cv==n.desdeFoto?n.gps:coords(cv)):null,err=$('#ln-err');
 if(!nom){err.textContent='Ponle un nombre al lugar.';return}
 if(cv&&!c){err.textContent='Coordenadas no válidas. Usa UTM, por ejemplo 19H 362180 E 6376950 N';return}
 if(!c&&!n.foto){err.textContent='Agrega una foto o las coordenadas del lugar.';return}
 const now=new Date().toISOString(),id=nid(),o={nombre:nom,cat:$('#ln-cat').value,desc:$('#ln-desc').value.trim(),lat:c?c[0]:null,lon:c?c[1]:null,
  fuente:c&&cv==n.desdeGps?'gps':c&&cv==n.desdeFoto?'foto':'manual',fecha:n.fecha||now,creado:now,foto:n.foto||'',mini:n.mini||''};
 const b=$('#ln-ok');b.disabled=true;err.textContent='';
 try{await L.col.doc(id).set(o);$('#dlg-l').close();L.nuevo=null;aviso('Lugar guardado');location.hash='#lugar-'+id}
 catch(e){err.textContent=errMsg(e);b.disabled=false}
}

/* Editar, copiar, eliminar, exportar */
async function guardaEd(f){
 const id=f.dataset.id,nom=$('#le-nom').value.trim(),cv=$('#le-coord').value.trim(),err=$('#le-err'),o=L.recs.find(x=>x.id==id),delGps=!!cv&&cv==f.dataset.txt,c=cv?(delGps?JSON.parse(f.dataset.gps):o&&conU(o)&&cv==fmt(o)?[o.lat,o.lon]:coords(cv)):null;
 if(!o)return;if(!nom){err.textContent='Ponle un nombre al lugar.';return}
 if(cv&&!c){err.textContent='Coordenadas no válidas. Usa UTM, por ejemplo 19H 362180 E 6376950 N';return}
 const mov=!c||!conU(o)||Math.abs(c[0]-o.lat)>1e-7||Math.abs(c[1]-o.lon)>1e-7;
 try{await L.col.doc(id).update({nombre:nom,cat:$('#le-cat').value,desc:$('#le-desc').value.trim(),lat:c?c[0]:null,lon:c?c[1]:null,...(mov?{fuente:delGps?'gps':'manual'}:{})});aviso('Cambios guardados')}
 catch(e){err.textContent=errMsg(e)}
}
async function copia(){const i=$('#le-coord');try{await navigator.clipboard.writeText(i.value);aviso('Coordenadas copiadas')}catch(e){i.focus();i.select();aviso('Selecciona y copia las coordenadas')}}
async function borra(id){
 if(L.borrar!=id){L.borrar=id;repinta();return}
 try{await L.col.doc(id).delete();L.borrar=null;aviso('Lugar eliminado');location.hash='#pointer'}catch(e){L.borrar=null;aviso(errMsg(e));repinta()}
}
async function guarda(filename,data){try{await L.dl.save({filename,data});$('#dlg').close();aviso('Archivo listo')}catch(e){if(e?.code!='declined')aviso('No se pudo descargar el archivo')}}
function kml(){
 const x=s=>String(s??'').replace(/[<>&]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;'}[c])),l=filtrados().filter(conU);
 if(!l.length)return aviso('No hay puntos con ubicación.');
 guarda('pointer-geotrazados.kml',`<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Pointer GEOTRAZADOS</name>\n`+
  l.map(o=>`<Placemark><name>${x(o.nombre)}</name><description>${x([o.tipo=='planta'?'Planta':'Lugar',o.sub,'UTM WGS84 '+fmt(o),o.descripcion||o.desc].filter(Boolean).join(' · '))}</description><Point><coordinates>${o.lon},${o.lat},0</coordinates></Point></Placemark>`).join('\n')+'\n</Document></kml>');
}
function csv(){
 const l=filtrados();if(!l.length)return aviso('No hay puntos para exportar.');
 const ce=v=>`"${String(v??'').replace(/^([=+\-@])/,"'$1").replace(/"/g,'""')}"`,dec=v=>v.toFixed(6).replace('.',',');
 const filas=l.map(o=>{const u=conU(o)&&UTM.de(o.lat,o.lon);return [o.tipo=='planta'?'Planta':'Lugar',o.nombre,o.sub,u?u.h+u.b:'',u?Math.round(u.e):'',u?Math.round(u.n):'',u?'WGS84':'',u?dec(o.lat):'',u?dec(o.lon):'',fdate(o.fecha),(o.parcelas||[]).map(y=>window.GEO?.D.portafolios[y.p]?.nombre||'').filter(Boolean).join(' / '),o.descripcion||o.desc||'']});
 guarda('pointer-geotrazados.csv','\ufeff'+[['tipo','nombre','especie o categoría','huso','este (m)','norte (m)','datum','latitud','longitud','fecha','parcelas','descripción'],...filas].map(r=>r.map(v=>typeof v=='string'&&/^-?\d+,\d+$/.test(v)?v:ce(v)).join(';')).join('\r\n'));
}

/* Croquis en cuadrícula UTM (metros), todos proyectados al huso del primer punto */
const color=n=>{const s=document.createElement('i');s.style.color=`var(--${n})`;document.body.append(s);const c=getComputedStyle(s).color;s.remove();return c};
const LF=window.L;let mapa=null,ultimo=null,fondo=null;
window.ORTO?.().then(o=>{fondo=o;if(o&&enRuta()){ultimo=null;M.clave='';repinta()}});
function encuadra(todo){if(!mapa)return;const l=filtrados().filter(conU).map(o=>[o.lat,o.lon]);
 /* la vista inicial muestra la ortofoto; "Ver todos" incluye además los puntos lejanos */
 if(fondo&&!todo)return mapa.fitBounds(fondo.limites);
 if(fondo&&todo)l.push(...fondo.limites);
 if(l.length)mapa.fitBounds(l,{padding:[45,45],maxZoom:19})}
function dibuja(){mapa?.invalidateSize()}
function iniMapa(){const c=$('#mapa-l');if(!c||!LF)return;
 const k=filtrados().filter(conU).map(o=>o.id+o.lat+o.lon).join('|');
 if(mapa&&mapa.getContainer()!==c){if(mapa._loaded)ultimo=[mapa.getCenter(),mapa.getZoom()];mapa.remove();mapa=null}
 if(!mapa){mapa=LF.map(c,{maxZoom:22,zoomSnap:.25}).setView([-32.7326,-70.4774],16);
  LF.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxNativeZoom:18,maxZoom:22,attribution:'Imagen © Esri, Maxar, Earthstar Geographics'}).addTo(mapa);
  LF.control.scale({imperial:false,position:'topright'}).addTo(mapa);
  mapa.capa=LF.layerGroup().addTo(mapa);
  mapa.on('click',e=>LF.popup().setLatLng(e.latlng).setContent(esc(UTM.txt(e.latlng.lat,e.latlng.lng))).openOn(mapa))}
 if(fondo&&!mapa.foto)mapa.foto=LF.imageOverlay(fondo.url,fondo.limites).addTo(mapa);
 mapa.capa.clearLayers();
 filtrados().filter(conU).forEach(o=>LF.circleMarker([o.lat,o.lon],{radius:10,color:'#fff',weight:3,fillColor:o.tipo=='planta'?'#3f7d3a':'#e8731f',fillOpacity:1,bubblingMouseEvents:false})
  .bindTooltip(esc(o.nombre||''),{permanent:true,direction:'top',offset:[0,-9]}).on('click',()=>location.hash=o.href).addTo(mapa.capa));
 if(k!=M.clave){encuadra();M.clave=k}else if(ultimo){mapa.setView(ultimo[0],ultimo[1])}else encuadra();
 ultimo=null}

/* Eventos */
document.addEventListener('click',e=>{const b=e.target.closest('[data-l]');if(!b)return;const a=b.dataset.l;
 if(a=='punto')dlgPunto();
 if(a=='nuevo'){$('#dlg')?.open&&$('#dlg').close();if(L.col)dlgNuevo();else aviso('Entra con tu cuenta para agregar lugares')}
 if(a=='cerrar'){$('#dlg-l')?.close();L.nuevo=null}
 if(a=='z'){const z=+b.dataset.z;z?(z>1?mapa?.zoomIn(1):mapa?.zoomOut(1)):encuadra(true)}
 if(a=='exp'&&L.dl)dlgExp();
 if(a=='kml'&&L.dl)kml();
 if(a=='csv'&&L.dl)csv();
 if(a=='gps-new')ubicaNuevo(L.nuevo);
 if(a=='foto-new'){$('#ln-coord').value=L.nuevo.desdeFoto;$('#ln-gps').textContent='Ubicación tomada de la foto.';b.hidden=true}
 if(a=='gps-ed')ubicaEd(b);
 if(a=='copia')copia();
 if(a=='borra'){const f=$('#fl-ed');if(f)borra(f.dataset.id)}
});
document.addEventListener('submit',e=>{const f=e.target;if(f.id=='fl-new'){e.preventDefault();guardaNuevo()}if(f.id=='fl-ed'){e.preventDefault();guardaEd(f)}},true);
document.addEventListener('change',e=>{if(e.target.id=='ln-foto')fotoElegida(e.target);if(e.target.id=='pt-fil'){L.fil=e.target.value;repinta()}});
document.addEventListener('input',e=>{if(e.target.id=='pt-bus'){L.bus=e.target.value;$('#pt-lista').innerHTML=lista();iniMapa()}});
addEventListener('hashchange',()=>{if(!/^#lugar-/.test(location.hash))L.borrar=null});

window.POINTER={pinta,dibuja,parcela:()=>enRuta()&&!['planta','lugar'].includes(L.fil)?L.fil:''};
if(enRuta())repinta();
init();
})();
