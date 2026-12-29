/* Adaptador: ofrece a la app la misma interfaz que tenía en el artefacto
   (claude.use db, assets, downloads, user), pero guardando en Supabase. */
(()=>{
const $=s=>document.querySelector(s);
const sb=window.supabase.createClient(CONFIG.url,CONFIG.clave);
let uid=null,dueno=null,listo;window.SB=sb;
const admin=()=>window.ACCESO.rol=='admin';
/* los datos cuelgan del administrador; los lugares privados de Pointer, de cada persona */
const de=c=>c.startsWith('data/users/'+uid+'/')?uid:dueno;
const sesionLista=new Promise(r=>listo=r);
const falla=e=>{if(e)throw {code:/quota|exceeded|too large/i.test(e.message)?'quota_exceeded':'invalid_argument',message:e.message}};

/* ---- documentos ---- */
const cols={},oyentes={};
const parte=p=>{const i=p.lastIndexOf('/');return [p.slice(0,i),p.slice(i+1)]};
const copia=o=>JSON.parse(JSON.stringify(o));
function emite(c){const m=cols[c];if(!m)return;const s={docs:[...m].map(([id,d])=>({id,exists:true,data:()=>copia(d)})),metadata:{fromCache:false}};(oyentes[c]||[]).forEach(o=>o.ok(s))}
async function carga(c){
 const m=new Map;
 for(let i=0;;i+=1000){const {data,error}=await sb.from('docs').select('id,data').eq('col',c).order('id').range(i,i+999);
  if(error){(oyentes[c]||[]).forEach(o=>o.no?.(error));return}
  data.forEach(x=>m.set(x.id,x.data));if(data.length<1000)break}
 cols[c]=m;emite(c);
}
const doc=p=>{const [c,id]=parte(p);return {
 async set(o){o=copia(o);if(c=='plantas'&&!admin()&&!cols[c]?.has(id))o.autor=uid;
  const {error}=await sb.from('docs').upsert({owner:de(c),col:c,id,data:o});falla(error);cols[c]?.set(id,o);emite(c)},
 async update(o){o=copia(o);const {error}=await sb.rpc('fundir',{p_col:c,p_id:id,p_data:o});falla(error);const v=cols[c]?.get(id);if(v){cols[c].set(id,{...v,...o});emite(c)}},
 async delete(){const {error}=await sb.from('docs').delete().eq('col',c).eq('id',id);falla(error);cols[c]?.delete(id);emite(c)}
}};
const db={doc,collection:c=>({doc:id=>doc(c+'/'+(id||crypto.randomUUID().replace(/-/g,''))),
 onSnapshot(ok,no){(oyentes[c]||=[]).push({ok,no});cols[c]?emite(c):carga(c);return ()=>{}}})};
/* al volver a la pestaña se traen los cambios hechos en otro equipo */
let ultima=Date.now();
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&uid&&Date.now()-ultima>30000){ultima=Date.now();Object.keys(oyentes).forEach(carga)}});

/* ---- fotos y adjuntos ---- */
const assets={
 async upload(b,op={}){const id=crypto.randomUUID().replace(/-/g,'');const {error}=await sb.storage.from('archivos').upload(dueno+'/'+id,b,{contentType:op.type||b.type||'application/octet-stream'});falla(error);return {id,sizeBytes:b.size}},
 async delete(id){const {error}=await sb.storage.from('archivos').remove([dueno+'/'+id]);falla(error)}
};
const downloads={async save({filename,data}){const a=document.createElement('a');a.href=URL.createObjectURL(data instanceof Blob?data:new Blob([data]));a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}};
const user={id:async()=>uid,isOwner:async()=>admin()};
/* correo: un script de Google (correo.gs) envía desde el Gmail del dueño */
const correo={
 async callTool(_,__,a){const s=(await sb.auth.getSession()).data.session;let r;
  try{r=await (await fetch(CONFIG.correo,{method:'POST',body:JSON.stringify({...a,token:s?.access_token})})).json()}
  catch(e){throw {code:'sin_respuesta',message:'No hubo respuesta del script de Google'}}
  if(!r.ok)throw {code:r.code,message:r.error};return r},
 describeTool:async()=>null,listTools:async()=>[]
};
/* plantas: el mismo script de Google consulta las fuentes; aquí se arma la ficha */
const aJpeg=async blob=>{const i=await createImageBitmap(blob),k=Math.min(1,1280/Math.max(i.width,i.height)),c=document.createElement('canvas');
 c.width=Math.round(i.width*k);c.height=Math.round(i.height*k);c.getContext('2d').drawImage(i,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.85).split(',')[1]};
function ficha(respuestas){
 const todos=respuestas.flatMap(r=>r.candidatos.map(c=>({...c,fuente:r.fuente}))).sort((a,b)=>b.puntaje-a.puntaje),m=todos[0];
 if(!m)return {especie:null,nota:'Las fuentes no reconocen una planta. Prueba con una foto más cercana de la hoja o la flor.'};
 const pc=x=>Math.round(x*100)+' %';
 return {especie:m.especie,comun:m.comun,familia:m.familia,confianza:m.puntaje>=.6?'alta':m.puntaje>=.3?'media':'baja',
  rasgos:[],alternativas:todos.filter(x=>x.especie!==m.especie).slice(0,2).map(x=>({especie:x.especie,comun:x.comun,diferencia:'puntaje '+pc(x.puntaje)+' en '+x.fuente})),
  nota:m.fuente+' le asigna '+pc(m.puntaje)+'. Una foto de la flor, el fruto o la hoja de cerca ayuda a confirmar.'}}
/* segunda fuente: GBIF (pública, sin clave). Verifica el nombre y cuenta registros a 50 km.
   Las coordenadas se redondean (~10 km) antes de enviarlas. Si GBIF falla, la ficha sale igual. */
async function gbif(especie,prompt){
 const G='https://api.gbif.org/v1',pide=async u=>{const r=await fetch(G+u,{signal:AbortSignal.timeout(8000)});if(!r.ok)throw 0;return r.json()};
 try{const m=await pide('/species/match?kingdom=Plantae&name='+encodeURIComponent(especie));
  if(!m.speciesKey||!['EXACT','FUZZY'].includes(m.matchType))return 'no reconoce ese nombre; conviene revisarlo.';
  let t=m.status==='SYNONYM'?'nombre aceptado: '+m.species+' ('+especie+' es un sinónimo).':'nombre verificado.';
  const c=/lat (-?[\d.]+), lon (-?[\d.]+)/.exec(prompt||'');
  if(c){const o=await pide('/occurrence/search?limit=0&taxonKey='+m.speciesKey+'&geoDistance='+(+c[1]).toFixed(1)+','+(+c[2]).toFixed(1)+',50km');
   t+=o.count?' '+o.count.toLocaleString('es-CL')+(o.count==1?' registro':' registros')+' a menos de 50 km (incluye cultivadas).':' Sin registros a menos de 50 km: revisa la identificación.'}
  return t}
 catch(e){return 'no se pudo consultar ahora.'}}
/* bibliografía: artículo de Wikipedia en español (CC BY-SA). Solo copia frases del artículo;
   si no habla de clima o suelo, el campo queda vacío. */
async function bibliografia(nombres){
 for(const n of nombres.filter(Boolean))try{
  const u='https://es.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&format=json&origin=*&titles='+encodeURIComponent(n);
  const p=Object.values((await (await fetch(u,{signal:AbortSignal.timeout(8000)})).json()).query.pages)[0],t=p.extract||'';
  if(t.length<200||/puede referirse a/i.test(t.slice(0,300)))continue;
  const frases=x=>x.split('\n').filter(l=>!l.startsWith('=')).flatMap(l=>l.replace(/\u200b/g,'').split(/(?<=\.)\s+(?=[A-ZÁÉÍÓÚÑ])/)).map(f=>f.trim()).filter(f=>f.length>30&&f.length<500),
   verbo=/prefier|toler|resist|sensible|exig|adapta|crece|vive|habita|requier|soporta|capaz/i,
   toma=re=>frases(t).filter(f=>re.test(f)&&verbo.test(f)).slice(0,2).join(' ');
  let desc='';for(const f of frases(t.split('\n==')[0])){if(desc&&desc.length+f.length>420)break;desc+=(desc?' ':'')+f}
  return {descripcion:desc,clima:toma(/\bclimas?\b|temperatura|heladas?|sequ[ií]as?|precipitaci|mm anuales/i),
   suelo:toma(/\bsuelos?\b|drenaj|drenad|\bpH\b|sustrato|substrato|del terreno/i),
   titulo:p.title,url:'https://es.wikipedia.org/wiki/'+encodeURIComponent(p.title.replace(/ /g,'_'))}}
 catch(e){}
 return null}
const sample={
 limits:async()=>({images:{}}),
 async json(prompt,o){let foto;try{foto=await aJpeg(o.images[0])}catch(e){throw {code:'image_rejected'}}
  const s=(await sb.auth.getSession()).data.session;let r;
  try{r=await (await fetch(CONFIG.correo,{method:'POST',body:JSON.stringify({accion:'planta',foto,token:s?.access_token})})).json()}
  catch(e){throw {code:'sin_respuesta'}}
  if(!r.ok)throw {code:r.code,message:r.error};
  const f=ficha(r.respuestas);if(f.especie){f.gbif=await gbif(f.especie,prompt);
   const b=await bibliografia([f.especie,/nombre aceptado: ([A-Z][a-z]+ [a-z-]+)/.exec(f.gbif)?.[1]]);
   if(b){const {titulo,url,...campos}=b;Object.assign(f,campos,{biblio:{titulo,url}})}}
  return f}
};
window.claude={use:async n=>{await sesionLista;const s={db,assets,downloads,user,mcp:CONFIG.correo&&admin()?correo:null,sample:CONFIG.correo&&window.PERFIL.puede('plantas')?sample:null}[n];if(!s)throw new Error('no disponible');return s}};

/* Ortofoto privada para el mapa */
let orto=null;
window.ORTO=()=>orto||=sesionLista.then(async()=>{
 const b=sb.storage.from('orto'),m=await b.download(uid+'/orto.json');if(m.error)return null;
 const i=await b.download(uid+'/orto.img');if(i.error)return null;
 const c=JSON.parse(await m.data.text());if(![c.sur,c.oeste,c.norte,c.este].every(Number.isFinite))return null;
 return {url:URL.createObjectURL(i.data),limites:[[c.sur,c.oeste],[c.norte,c.este]]}}).catch(()=>null);

/* ---- entrada ---- */
const puerta=document.createElement('div');puerta.id='puerta';
puerta.innerHTML=`<style>#puerta{position:fixed;inset:0;z-index:99999;background:#f4e9db;color:#1a1410;display:flex;align-items:flex-start;justify-content:center;padding:12vh 20px 20px;font:16px/1.45 system-ui,Arial,sans-serif}#puerta[hidden]{display:none}#puerta form{display:grid;gap:10px;width:100%;max-width:380px}#puerta h1{margin:0;color:#1a1410;font-size:26px}#puerta input,#puerta button{font:inherit;padding:11px 13px;border-radius:10px;border:1px solid #bda98f;background:#fff;color:#1a1410}#puerta button{background:#e8731f;border-color:#e8731f;font-weight:bold;cursor:pointer}#cuenta{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;padding:18px 16px 110px}#cuenta label{position:relative}#cuenta label input{position:absolute;inset:0;opacity:0;cursor:pointer}#cuenta p{width:100%;text-align:center;margin:0}#cuenta form{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;width:100%}#cuenta form[hidden]{display:none}#cuenta form input{font:inherit;padding:9px 12px;border-radius:10px;border:1px solid #bda98f;background:#fff;color:#1a1410}#puerta button.enlace{background:transparent;color:#1a1410;border-color:#bda98f;font-weight:normal}</style>
<form><h1>GEOTRAZADOS</h1><p>Entra con tu clave. Si aún no tienes una, pide un enlace a tu correo.</p><input type="email" name="email" required autocomplete="username" placeholder="tu@correo.cl" aria-label="Correo"><input type="password" name="password" autocomplete="current-password" placeholder="Clave" aria-label="Clave"><button>Entrar</button><button type="button" class="enlace">Enviarme un enlace</button><p role="status"></p></form>`;
document.body.append(puerta);
const acceso=puerta.querySelector('form'),estado=t=>acceso.querySelector('[role=status]').textContent=t;
acceso.onsubmit=async e=>{e.preventDefault();const password=acceso.password.value;
 if(!password)return estado('Escribe tu clave, o toca "Enviarme un enlace".');
 estado('Entrando…');
 const {error}=await sb.auth.signInWithPassword({email:acceso.email.value.trim(),password});
 estado(!error?'':/invalid login/i.test(error.message)?'Correo o clave incorrectos.':'No se pudo entrar: '+error.message)};
acceso.querySelector('.enlace').onclick=async()=>{if(!acceso.email.reportValidity())return;estado('Enviando…');
 const {error}=await sb.auth.signInWithOtp({email:acceso.email.value.trim(),options:{emailRedirectTo:location.origin+location.pathname}});
 estado(!error?'Revisa tu correo y abre el enlace en este mismo equipo.':/rate limit/i.test(error.message)?'Se alcanzó el límite de correos por hora. Entra con tu clave o intenta más tarde.':'No se pudo enviar: '+error.message)};

const cuenta=document.createElement('div');cuenta.id='cuenta';
cuenta.innerHTML=`<label class="btn">Importar datos del artefacto<input type="file" accept=".json"></label><button type="button" class="clave">Crear o cambiar clave</button><button type="button" class="salir">Cerrar sesión</button><form hidden><input type="password" name="nueva" required minlength="8" autocomplete="new-password" placeholder="Clave nueva (mínimo 8)" aria-label="Clave nueva"><input type="password" name="otra" required minlength="8" autocomplete="new-password" placeholder="Repite la clave" aria-label="Repite la clave"><button>Guardar clave</button></form><p class="peq" role="status"></p>`;
document.body.append(cuenta);
cuenta.querySelector('.salir').onclick=async()=>{await sb.auth.signOut();location.reload()};
const dice=t=>cuenta.querySelector('[role=status]').textContent=t;
const cambio=cuenta.querySelector('form');
cuenta.querySelector('.clave').onclick=()=>{cambio.hidden=!cambio.hidden;cambio.reset();dice('')};
cambio.onsubmit=async e=>{e.preventDefault();
 if(cambio.nueva.value!==cambio.otra.value)return dice('Las dos claves no coinciden.');
 dice('Guardando…');
 const {error}=await sb.auth.updateUser({password:cambio.nueva.value});
 if(error)return dice('No se pudo guardar la clave: '+error.message);
 cambio.reset();cambio.hidden=true;dice('Clave guardada. La próxima vez puedes entrar con ella.')};

/* Importa el archivo preparado desde el artefacto. No pisa lo que ya existe. */
async function importa(f){
 const d=JSON.parse(await f.text());if(d.tipo!='geotrazados'||!Array.isArray(d.docs))throw new Error('Ese archivo no es el de datos de GEOTRAZADOS.');
 for(const [i,a] of d.archivos.entries()){dice(`Subiendo fotos ${i+1} de ${d.archivos.length}…`);
  const b=await (await fetch(`data:${a.tipo};base64,${a.b64}`)).blob(),{error}=await sb.storage.from('archivos').upload(uid+'/'+a.id,b,{contentType:a.tipo});
  if(error&&!/exist|duplicate/i.test(error.message))throw error}
 dice('Guardando datos…');
 const filas=d.docs.map(x=>({owner:uid,col:x.col,id:x.id,data:x.data}));
 /* los lugares que ya estaban en la primera versión de Pointer */
 const {data:pts,error:e1}=await sb.from('puntos').select('*');if(e1)throw e1;
 const plantas=d.docs.filter(x=>x.col=='plantas').map(x=>x.data);
 pts.filter(p=>!plantas.some(q=>Math.abs(q.lat-p.lat)<1e-4&&Math.abs(q.lon-p.lon)<1e-4)).forEach(p=>filas.push({owner:uid,col:`data/users/${uid}/geo/lugares`,id:'l'+p.id.replace(/-/g,''),data:{nombre:p.nombre,desc:p.nota,lat:p.lat,lon:p.lon,creado:p.creado}}));
 const {error}=await sb.from('docs').upsert(filas,{onConflict:'owner,col,id',ignoreDuplicates:true});if(error)throw error;
 dice('Datos importados. Actualizando…');setTimeout(()=>location.reload(),900);
}
cuenta.querySelector('label input').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)importa(f).catch(x=>dice('No se pudo importar: '+x.message))};

/* ---- sesión ---- */
const sw=navigator.serviceWorker;
sw?.addEventListener('message',async e=>{if(e.data?.pide!='sesion')return;const s=(await sb.auth.getSession()).data.session;e.ports[0].postMessage(s?{url:CONFIG.url,clave:CONFIG.clave,token:s.access_token,uid:dueno||s.user.id}:null)});
sw?.startMessages?.();
const controlada=!sw?Promise.resolve():sw.register('sw.js').then(()=>sw.controller||new Promise(r=>{sw.addEventListener('controllerchange',r,{once:true});setTimeout(r,4000)})).catch(()=>{});
async function sesion(s){
 puerta.hidden=!!s;cuenta.hidden=!s;
 if(!s){if(uid)location.reload();return}
 if(uid)return;uid=s.user.id;
 /* sin esquema3 en la base (función inexistente) todo sigue como antes: un solo dueño */
 const {data,error}=await sb.rpc('mi_acceso');
 if(error&&!/PGRST202|42883/.test(error.code)){uid=null;puerta.hidden=false;cuenta.hidden=true;return estado('No se pudo comprobar tu acceso. Revisa la conexión y recarga.')}
 if(!error&&!data){puerta.hidden=false;cuenta.hidden=true;uid=null;await sb.auth.signOut();return setTimeout(()=>estado('Esta cuenta no tiene acceso asignado. Pídelo a GEOTRAZADOS.'),300)}
 window.ACCESO=data||{rol:'admin'};dueno=window.ACCESO.owner||uid;window.PERFIL.aplica();
 await controlada;listo();
}
sb.auth.getSession().then(r=>sesion(r.data.session));
sb.auth.onAuthStateChange((_,s)=>setTimeout(()=>sesion(s),0));
})();
