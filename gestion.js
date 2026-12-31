/* Gestión de tareas por parcela: colección "gestion", un documento por parcela y herramienta */
{
const G=window.GEST,{esc,arr,hoy,D}=G;
const css=document.createElement('style');
css.textContent=`.gh{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,160px),1fr));gap:10px;margin-bottom:18px}.gh button{flex-direction:column;align-items:flex-start;text-align:left;padding:12px;background:var(--arena);border-color:transparent}.gh button[aria-pressed=true]{border-color:var(--nar);border-width:2.5px}.gh small{font-weight:normal;color:var(--mut)}
.gt{border-radius:12px;padding:12px;margin-bottom:8px;background:var(--arena);border-left:6px solid var(--lin)}.gt.mal{border-left-color:#c0392b}.gt.pronto{border-left-color:var(--nar)}.gt.bien{border-left-color:#4a6b3a}.gt .fila{margin-top:8px}.gt select,.gt input,.gr select{width:auto}
.gf{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,180px),1fr));gap:10px;align-items:end;margin-bottom:12px}.gf label{display:grid;gap:4px;font-weight:bold;font-size:14px}
.gr{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;justify-content:space-between;padding:10px 12px;border-bottom:1px solid var(--lin)}.gr>div{flex:1 1 220px;overflow-wrap:anywhere}.al{color:light-dark(#b3261e,#ff9b91);font-weight:bold}
.gi{width:100%;min-height:260px;white-space:pre-wrap;background:var(--caja);border:1.5px solid var(--lin);border-radius:12px;padding:14px;margin:0 0 10px;font:14px/1.5 Arial,sans-serif;overflow-wrap:anywhere}`;
document.head.append(css);

const EST=['Bueno','Regular','Malo'];
/* Campo: [clave, etiqueta, tipo, opciones]. Tipos: texto, num, fecha, sel */
const HERR={
 piscina:{n:'Piscina',i:'swimmer',
  log:{t:'Control del agua y limpieza',b:'Guardar control',f:[['cloro','Cloro libre (ppm)','num'],['ph','pH','num'],['nivel','Nivel de agua','sel',['Normal','Bajo','Alto']],['agua','Estado del agua','sel',['Clara','Turbia','Verde']],['hecho','Trabajo hecho','sel',['Limpieza completa','Solo superficie','Lavado de filtro','Aplicación de químicos','Solo control']],['nota','Observación','texto']]},
  items:{t:'Equipos de la piscina',b:'Agregar equipo',f:[['n','Equipo','texto'],['m','Marca y modelo','texto'],['e','Estado','sel',EST]]}},
 riego:{n:'Riego',i:'tint',
  log:{t:'Prueba de sectores',b:'Guardar prueba',f:[['sector','Sector','texto'],['caudal','Caudal (L/min)','num'],['fuga','¿Hay fugas?','sel',['No','Sí']],['ctrl','Controlador','sel',['Funciona','Con fallas','No revisado']],['nota','Observación','texto']]},
  items:{t:'Programa de riego y equipos',b:'Agregar sector o equipo',f:[['n','Sector o equipo','texto'],['v','Verano (min / veces por semana)','texto'],['m','Otoño y primavera','texto'],['inv','Invierno','texto'],['mm','Marca y modelo','texto']]}},
 jardin:{n:'Jardín y parque',i:'tree',
  log:{t:'Labores realizadas',b:'Guardar labor',f:[['labor','Labor','sel',['Desmalezado','Retiro de hojas y restos','Poda de lavandas','Poda de árboles','Despeje por incendio','Reposición de plantas','Fertilización']],['sector','Sector','texto'],['nota','Observación','texto']]},
  items:{t:'Riesgo de incendio y reposiciones',b:'Agregar punto',f:[['n','Sector o planta','texto'],['r','Prioridad','sel',['Alta','Media','Baja']],['a','Acción necesaria','texto'],['e','Estado','sel',['Pendiente','En curso','Resuelto']]]}},
 casa:{n:'Casa y bodega',i:'home',
  log:{t:'Desperfectos y revisiones',b:'Registrar',f:[['que','Qué se revisó o falló','texto'],['lugar','Lugar','sel',['Techumbre','Canaletas','Drenajes','Humedad','Electricidad','Bodega','Otro']],['pri','Prioridad','sel',['Baja','Media','Alta']],['estado','Estado','sel',['Pendiente','En curso','Resuelto']]]},
  items:{t:'Inventario de bodega',b:'Agregar objeto',f:[['n','Objeto','texto'],['c','Cantidad','num'],['e','Estado','sel',EST]]}},
 gas:{n:'Sala de gas',i:'fire',
  log:{t:'Inspecciones',b:'Guardar inspección',f:[['vent','Ventilación','sel',['Correcta','Obstruida']],['calor','Fuentes de calor cerca','sel',['No','Sí']],['sen','Señalética','sel',['Visible','Falta o dañada']],['tec','Técnico o proveedor','texto'],['nota','Observación','texto']]},
  items:{t:'Proveedor, componentes y vencimientos',b:'Agregar',f:[['n','Elemento o proveedor','texto'],['vence','Vence o próxima revisión','fecha'],['tel','Teléfono de la empresa','texto'],['nota','Detalle','texto']]}},
 quincho:{n:'Quincho',i:'umbrella-beach',
  log:{t:'Limpiezas y revisiones',b:'Guardar',f:[['que','Trabajo','sel',['Limpieza de parrilla','Limpieza de chimenea','Revisión de mobiliario','Limpieza general']],['nota','Observación','texto']]},
  items:{t:'Parrilla, chimenea y mobiliario',b:'Agregar elemento',f:[['n','Elemento','texto'],['e','Estado','sel',EST],['nota','Detalle','texto']]}},
 gastos:{n:'Gastos extra',i:'tools',
  log:{t:'Insumos, reparaciones y terceros',b:'Agregar gasto',f:[['que','Concepto','texto'],['monto','Monto ($)','num'],['estado','Autorización','sel',['Por autorizar','Autorizado','Ejecutado','Rechazado']],['doc','Boleta o factura','texto']]}},
 informe:{n:'Informe mensual',i:'box'}};

/* Frecuencia sugerida en días según el texto de la tarea */
const sug=t=>/cloro|periódicamente|superficie|jardín|malezas|frecuencia de limpieza/i.test(t)?7:/filtros|circulación|fugas|sector|programar/i.test(t)?15:/drenajes|ventilación|señalética|parrilla|bodega/i.test(t)?90:/gas|manguera|despeje|reposición|fotos/i.test(t)?180:/poda|techumbre|invierno|eléctric|censo|georreferenciar|plano|marca|proveedor|identificar/i.test(t)?365:30;
const FREC=[[0,'Sin frecuencia'],[7,'Semanal'],[15,'Cada 15 días'],[30,'Mensual'],[90,'Cada 3 meses'],[180,'Cada 6 meses'],[365,'Anual']];
const ICONOS={home:'casa',tint:'riego',fire:'gas','umbrella-beach':'quincho',tree:'jardin'};
const AGUA=/piscina(?!.*parrilla)|cloro|circulación/i;

let sel={},mes=hoy().slice(0,7);
const fd=s=>s?s.split('-').reverse().join('-'):'';
const suma=(f,n)=>{const d=new Date(f+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const gid=(p,k)=>p+'_'+k.replace(/[^\w-]/g,'');
const doc=(p,k)=>D.gestion[gid(p,k)]||{p,h:k,tareas:[],log:[],items:[]};
function guarda(p,k,campo,valor){const id=gid(p,k);if(!D.gestion[id]){G.crea('gestion/'+id,{...doc(p,k),[campo]:valor}).catch(()=>G.aviso('No se pudo guardar.'))}else{D.gestion[id][campo]=valor;G.marca('gestion/'+id,campo)}}
const clp=n=>'$'+String(Math.round(n||0)).replace(/\B(?=(\d{3})+(?!\d))/g,'.');

/* Herramientas de la parcela y las tareas de cada una */
function herramientas(p){
 const h={};for(const k in HERR)h[k]={...HERR[k],k,tareas:[],ref:[]};
 for(const a of G.areasDe(p)){let k=ICONOS[a.icono];
  if(!k){k='a'+a.id;h[k]={k,n:a.nombre,i:a.icono,tareas:[],ref:[],log:{t:'Registro de trabajos',b:'Guardar',f:[['que','Trabajo realizado','texto'],['nota','Observación','texto']]}}}
  arr(a.tareas).forEach((t,i)=>{const d=k=='quincho'&&AGUA.test(t.t)?'piscina':k;h[d].tareas.push(t.t);h[d].ref.push(['areas/'+a.id,i,t])})}
 const {informe,gastos,...r}=h;return {...r,gastos,informe}}

function estadoT(p,k,t){const r=arr(doc(p,k).tareas).find(x=>x.t==t)||{},d=r.d??sug(t),u=r.u||'',prox=u&&d?suma(u,d):'';
 let c='',txt=u?'Hecha el '+fd(u):'Sin registro todavía';
 if(prox){c=prox<hoy()?'mal':prox<=suma(hoy(),7)?'pronto':'bien';txt+=' · '+(c=='mal'?'Vencida desde el ':'Toca el ')+fd(prox)}else if(u)c='bien';
 return {r,d,u,c,txt}}
function ponTarea(p,k,t,cambio){const l=arr(doc(p,k).tareas).map(x=>({...x})),i=l.findIndex(x=>x.t==t);if(i<0)l.push({t,...cambio});else Object.assign(l[i],cambio);guarda(p,k,'tareas',l)}

/* Alertas propias de cada herramienta */
function alerta(k,x,todos){const a=[];
 if(k=='piscina'){const c=parseFloat(x.cloro),h=parseFloat(x.ph);if(c<1)a.push('Cloro bajo: ideal 1 a 3 ppm');if(c>3)a.push('Cloro alto: esperar antes de usar');if(h<7.2)a.push('pH bajo: ideal 7,2 a 7,6');if(h>7.6)a.push('pH alto: ideal 7,2 a 7,6');if(x.agua&&x.agua!='Clara')a.push('Agua '+x.agua.toLowerCase())}
 if(k=='riego'){if(x.fuga=='Sí')a.push('Fuga por reparar');const base=todos?.filter(y=>y.sector&&y.sector==x.sector&&+y.caudal).at(-1);if(base&&base!==x&&+x.caudal&&Math.abs(x.caudal/base.caudal-1)>.2)a.push('Caudal '+(x.caudal<base.caudal?'menor':'mayor')+' en más de 20% que la primera medición')}
 if(k=='gas'){if(x.vent=='Obstruida')a.push('Ventilación obstruida');if(x.calor=='Sí')a.push('Fuente de calor cercana');if(x.vence&&x.vence<=suma(hoy(),30))a.push(x.vence<hoy()?'Vencido':'Vence en menos de 30 días')}
 return a}

const campo=([k,n,t,o])=>`<label>${esc(n)}${t=='sel'?`<select name="${k}">${o.map(v=>`<option>${esc(v)}</option>`).join('')}</select>`:`<input name="${k}" ${t=='num'?'type="number" step="any" min="0" inputmode="decimal"':t=='fecha'?'type="date"':'autocomplete="off"'}>`}</label>`;
function fila(p,k,def,lista,x,i,solo,todos){
 const al=alerta(k,x,todos);
 const partes=def.f.filter(f=>x[f[0]]!==''&&x[f[0]]!=null&&!(f[0]=='estado'||(lista=='items'&&f[0]=='e'))).map(([c,n,t])=>`<span class="mut">${esc(n)}:</span> ${esc(t=='fecha'?fd(x[c]):c=='monto'?clp(x[c]):x[c])}`).join(' · ');
 const est=def.f.find(f=>f[0]=='estado'||(lista=='items'&&f[0]=='e'));
 return `<div class="gr"><div>${lista=='log'?`<b>${fd(x.fecha)}</b> · `:''}${partes}${al.length?`<div class="al">⚠ ${al.map(esc).join(' · ')}</div>`:''}</div>${est?(solo?`<span class="chip">${esc(x[est[0]]||est[3][0])}</span>`:`<select aria-label="${esc(est[1])}" data-gs="${lista}" data-i="${i}" data-c="${est[0]}">${est[3].map(v=>`<option ${v==x[est[0]]?'selected':''}>${esc(v)}</option>`).join('')}</select>`):''}${solo?'':`<button class="x" data-g="quitar" data-l="${lista}" data-i="${i}" aria-label="Eliminar registro">×</button>`}</div>`}
function bloque(p,h,lista,solo){const def=h[lista];if(!def)return '';const d=doc(p,h.k),l=arr(d[lista]);
 const orden=l.map((x,i)=>[x,i]);if(lista=='log')orden.sort((a,b)=>(b[0].fecha||'').localeCompare(a[0].fecha||'')||b[1]-a[1]);
 const todos=orden.map(o=>o[0]),filas=orden.map(([x,i])=>fila(p,h.k,def,lista,x,i,solo,todos));
 let res='';if(h.k=='gastos'){const s=e=>l.filter(x=>x.estado==e).reduce((a,x)=>a+(+x.monto||0),0);res=`<p style="margin-bottom:10px">Por autorizar: <b>${clp(s('Por autorizar'))}</b> · Autorizado: <b>${clp(s('Autorizado'))}</b> · Ejecutado: <b>${clp(s('Ejecutado'))}</b></p>`}
 return `<section><div class="sec"><h2>${esc(def.t)}</h2></div>${res}${solo?'':`<form class="gf" data-g="alta" data-l="${lista}">${lista=='log'?`<label>Fecha<input type="date" name="fecha" value="${hoy()}" max="${hoy()}" required></label>`:''}${def.f.map(campo).join('')}<button class="pri">${esc(def.b)}</button></form>`}${filas.length?filas.slice(0,8).join('')+(filas.length>8?`<details><summary style="cursor:pointer;min-height:44px;padding:12px">Ver ${filas.length-8} anteriores</summary>${filas.slice(8).join('')}</details>`:''):'<p class="mut">Sin registros todavía.</p>'}</section>`}

function informe(p){const o=D.portafolios[p],H=herramientas(p),en=f=>String(f||'').startsWith(mes),L=[`INFORME MENSUAL · ${o.nombre}${o.sector?' · '+o.sector:''}`,`Mes: ${mes.split('-').reverse().join('-')}`,'GEOTRAZADOS',''];
 const vs=G.visitasDe(p).filter(v=>en(v.fecha));L.push(`Visitas realizadas: ${vs.length}`);for(const v of vs.slice().reverse())L.push(`- ${fd(v.fecha)}: ${v.titulo||''}${v.detalle?'. '+v.detalle:''}`);
 const alertas=[];
 for(const h of Object.values(H)){if(h.k=='informe')continue;const d=doc(p,h.k),s=[];
  for(const t of arr(d.tareas))for(const f of arr(t.h))if(en(f))s.push(`- ${fd(f)}: ${t.t}`);
  if(h.log)for(const x of arr(d.log).filter(x=>en(x.fecha))){s.push(`- ${fd(x.fecha)}: ${h.log.f.filter(f=>x[f[0]]).map(f=>f[1]+': '+(f[0]=='monto'?clp(x[f[0]]):x[f[0]])).join(', ')}`);for(const a of alerta(h.k,x,arr(d.log)))alertas.push(h.n+': '+a+' ('+fd(x.fecha)+')')}
  if(s.length)L.push('',h.n.toUpperCase(),...s);
  if(h.k=='gas')for(const x of arr(d.items))for(const a of alerta('gas',x))alertas.push(h.n+': '+(x.n||'elemento')+', '+a.toLowerCase());
  const v=h.tareas.filter(t=>estadoT(p,h.k,t).c=='mal');for(const t of v)alertas.push(h.n+': tarea vencida, '+t)}
 L.push('','OBSERVACIONES Y PENDIENTES',...(alertas.length?alertas.map(a=>'- '+a):['- Sin observaciones.']));return L.join('\n')}

let actual=null;
G.vista=(p,solo)=>{
 if(!G.listo())return '<p class="mut">Cargando herramientas…</p>';
 const H=herramientas(p),k=H[sel[p]]?sel[p]:'piscina',h=H[k];actual={p,k};
 const cuenta=x=>{const c={mal:0,pronto:0};for(const t of x.tareas){const e=estadoT(p,x.k,t).c;if(e in c)c[e]++}return c};
 let v=0,pr=0;for(const x of Object.values(H)){const c=cuenta(x);v+=c.mal;pr+=c.pronto}
 const menu=Object.values(H).map(x=>{const c=cuenta(x);return `<button data-g="abrir" data-k="${esc(x.k)}" aria-pressed="${x.k==k}"><span class="gic">${G.ic(x.i)}</span>${esc(x.n)}<small>${x.k=='informe'?'Resumen para el cliente':x.k=='gastos'?'Con autorización previa':c.mal?`<span class="al">${c.mal} vencida${c.mal>1?'s':''}</span>`:c.pronto?c.pronto+' por vencer':x.tareas.length+(x.tareas.length==1?' tarea':' tareas')}</small></button>`}).join('');
 let cuerpo='';
 if(k=='informe')cuerpo=`<section><div class="sec"><h2>Informe mensual</h2><input type="month" id="g-mes" value="${mes}" aria-label="Mes del informe" style="width:auto"></div><pre class="gi" id="g-inf">${esc(informe(p))}</pre><div class="fila"><button class="pri" data-g="copiar">Copiar texto</button><button data-g="bajar" ${G.downloads()?'':'hidden'}>Descargar</button></div></section>`;
 else{
  if(h.tareas.length)cuerpo+=`<section><div class="sec"><h2>Tareas de ${esc(h.n.toLowerCase())}</h2></div>${h.tareas.map((t,i)=>{const e=estadoT(p,k,t);return `<div class="gt ${e.c}" data-gt="${i}"><b>${esc(t)}</b><p class="peq mut">${esc(e.txt)}</p>${solo?'':`<div class="fila"><button class="pri" data-g="hecho" data-t="${i}" ${e.u==hoy()?'disabled':''}>${e.u==hoy()?'Hecha hoy ✓':'Hecha hoy'}</button><select data-gf="${i}" aria-label="Frecuencia">${FREC.map(([d,n])=>`<option value="${d}" ${d==e.d?'selected':''}>${n}</option>`).join('')}</select><label class="peq">Última vez <input type="date" data-gu="${i}" value="${e.u}" max="${hoy()}"></label></div>`}${G.subtareas(...h.ref[i],solo||!!window.PERFIL?.soloLectura(p,'areas'))}</div>`}).join('')}</section>`;
  cuerpo+=(k=='gas'&&!solo?'<p class="peq mut" style="margin-bottom:12px">Esta página es pública: anote solo teléfonos de empresas, no datos personales.</p>':'')+bloque(p,h,'log',solo)+bloque(p,h,'items',solo);
  if(k=='jardin')cuerpo+=`<p><a href="#${esc(p)}-plantas">Ver el censo de plantas de la parcela</a></p>`}
 return `<section><div class="sec"><h2>Gestión de tareas</h2>${solo?'<button class="pri" data-g="editar">Registrar trabajos</button>':''}</div><p class="mut" style="margin-bottom:12px">${v?`<span class="al">${v} tarea${v>1?'s':''} vencida${v>1?'s':''}</span>`:'Sin tareas vencidas'}${pr?` · ${pr} por vencer esta semana`:''}</p><div class="gh">${menu}</div></section>${cuerpo}`};

const tarea=i=>herramientas(actual.p)[actual.k].tareas[i];
const marcaHecha=(t,f)=>{const {p,k}=actual,r=arr(doc(p,k).tareas).find(x=>x.t==t);ponTarea(p,k,t,{u:f,h:[...new Set([...arr(r?.h),f].filter(Boolean))].slice(-40)})};
document.addEventListener('click',async e=>{const b=e.target.closest('[data-g]');if(!b||b.tagName=='FORM'||!actual)return;const a=b.dataset.g,{p,k}=actual;
 if(a=='abrir'){sel[p]=b.dataset.k;G.pinta()}
 if(a=='editar')G.editar();
 if(a=='hecho'){marcaHecha(tarea(+b.dataset.t),hoy());G.pinta();G.aviso('Tarea registrada')}
 if(a=='quitar'){const l=b.dataset.l,antes=arr(doc(p,k)[l]);guarda(p,k,l,antes.filter((_,i)=>i!=b.dataset.i));G.pinta();G.aviso('Registro eliminado',()=>{guarda(p,k,l,antes);G.pinta()})}
 if(a=='copiar'){try{await navigator.clipboard.writeText(informe(p));G.aviso('Informe copiado')}catch(x){G.aviso('No se pudo copiar. Selecciona el texto y cópialo.')}}
 if(a=='bajar'){try{await G.downloads().save({filename:'Informe_'+D.portafolios[p].nombre.replace(/[^\w-]+/g,'_')+'_'+mes+'.txt',data:informe(p)})}catch(x){if(x?.code!='declined')G.aviso('No se pudo descargar.')}}});
document.addEventListener('change',e=>{const t=e.target;if(!actual)return;const {p,k}=actual;
 if(t.id=='g-mes'&&t.value){mes=t.value;G.pinta()}
 if(t.dataset.gf!=null){ponTarea(p,k,tarea(+t.dataset.gf),{d:+t.value});G.pinta()}
 if(t.dataset.gu!=null){t.value?marcaHecha(tarea(+t.dataset.gu),t.value):ponTarea(p,k,tarea(+t.dataset.gu),{u:''});t.blur();G.pinta()}
 if(t.dataset.gs){const l=arr(doc(p,k)[t.dataset.gs]).map(x=>({...x}));l[+t.dataset.i][t.dataset.c]=t.value;guarda(p,k,t.dataset.gs,l);t.blur();G.pinta()}});
/* al completar todas las subtareas, la tarea queda hecha hoy */
document.addEventListener('change',e=>{const t=e.target,c=t.dataset.sc!=null&&t.checked&&t.closest('[data-gt]');if(!c||!actual)return;
 if(G.D.areas[t.dataset.p.split('/')[1]]?.tareas[+t.dataset.i]?.h){marcaHecha(tarea(+c.dataset.gt),hoy());G.pinta();G.aviso('Tarea registrada')}});
document.addEventListener('submit',e=>{const f=e.target;if(f.dataset.g!='alta'||!actual)return;e.preventDefault();const {p,k}=actual,l=f.dataset.l,x={};
 for(const [n,v] of new FormData(f))x[n]=String(v).trim();
 const def=herramientas(p)[k][l];const [c1,n1,t1]=def.f[0];if(t1=='texto'&&!x[c1])return G.aviso('Completa el campo «'+n1+'» antes de guardar.');
 guarda(p,k,l,[...arr(doc(p,k)[l]),x].slice(-300));G.pinta();G.aviso('Guardado')});
/* Si la página se pintó antes de cargar este archivo, repinta */
if(/-gestion$/.test(location.hash))G.pinta();
}
