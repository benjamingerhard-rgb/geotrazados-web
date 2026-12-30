/* Panel de negocio (solo administrador). Los datos viven en privado/_negocio, que solo lee el administrador. */
(()=>{
const G=window.NEGO,{D,esc,hoy,arr,clp,fdate,lleno}=G,$=s=>document.querySelector(s);
const TABS=[['tablero','Tablero'],['parcelas','Parcelas'],['finanzas','Finanzas'],['ventas','Ventas'],['precios','Precios'],['exp','Experiencia'],['sim','Simulador'],['estilo','Apariencia']];
const ETAPAS={contacto:['Contacto',.1],visita:['Visita de evaluación',.3],propuesta:['Propuesta enviada',.6],ganada:['Ganada',1],perdida:['Perdida',0]};
let tab='tablero',apariencia='',sim=null,ia='',iaEnCurso=false,cola=Promise.resolve();

/* Datos */
const vacio=()=>({meta:0,parc:{},movs:[],opor:[],opin:[]});
const N=()=>({...vacio(),...G.estado().PRIV._negocio});
function guarda(cambia,msg){const e=G.estado();if(!e.privOk||!e.db)return G.aviso('Los datos aún no cargan. Intenta de nuevo.');
 const n=JSON.parse(JSON.stringify(N()));cambia(n);e.PRIV._negocio=n;G.pinta();
 cola=cola.then(()=>e.db.doc('privado/_negocio').set(JSON.parse(JSON.stringify(n)))).then(()=>{msg&&G.aviso(msg)}).catch(()=>G.aviso('No se pudo guardar. Revisa tu conexión.'))}
const id=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const num=v=>Math.max(0,Math.round(+String(v).replace(/[^\d]/g,'')||0));
const mesDe=f=>String(f||'').slice(0,7),mesHoy=()=>hoy().slice(0,7);
const dias=f=>Math.round((new Date(hoy())-new Date(f))/864e5);
const suma=(l,f=x=>x.monto)=>l.reduce((s,x)=>s+(+f(x)||0),0);
const plata=n=>(n<0?'−':'')+clp(Math.abs(n));
const nombre=p=>D.portafolios[p]?.nombre||'Sin parcela';

/* Cálculos */
function deParcela(p,n){const c=n.parc[p]||{},v=G.visitasDe(p),hechas=v.filter(x=>x.fecha&&x.fecha<=hoy()),ult=hechas[0]?.fecha,v30=hechas.filter(x=>dias(x.fecha)<30).length,
  deuda=n.movs.filter(m=>m.tipo=='ingreso'&&m.p==p&&!m.pagado),vencido=deuda.filter(m=>m.fecha<hoy()),op=n.opin.filter(o=>o.p==p).sort((a,b)=>b.fecha.localeCompare(a.fecha))[0],correo=G.estado().PRIV[p]?.correo;
 const riesgos=[];let salud=100;const resta=(k,t)=>{salud-=k;riesgos.push(t)};
 if(!ult)resta(30,'sin visitas registradas');else if(dias(ult)>30)resta(25,dias(ult)+' días sin visita');
 if(vencido.length)resta(25,'cobro vencido por '+clp(suma(vencido)));
 if(op&&op.nota<=6)resta(30,'última opinión '+op.nota+'/10');
 if(!correo)resta(10,'sin correo del cliente');
 return {c,ult,v30,deuda:suma(deuda),vencido:suma(vencido),op,correo,riesgos,salud:Math.max(0,salud),margen:(c.cuota||0)-(c.costoVisita||0)*v30}}
/* Servicios que la parcela puede contratar según sus áreas y aún no tiene marcados */
function ofertas(p,n){const iconos=new Set(G.areasDe(p).map(a=>a.icono)),ya=new Set(n.parc[p]?.contrato||[]);
 return Object.values(G.SERV).filter(s=>iconos.has(s[1])).flatMap(s=>s[2]).filter(t=>!ya.has(t)&&!n.opor.some(o=>o.p==p&&o.serv==t&&o.etapa!='perdida')).map(t=>({t,v:G.precio(t)[0]||0,u:G.precio(t)[1]||''}))}
function kpis(n){const ps=G.parcelas(),m=mesHoy(),ing=n.movs.filter(x=>x.tipo=='ingreso'),cobrado=suma(ing.filter(x=>x.pagado&&mesDe(x.fecha)==m)),gasto=suma(n.movs.filter(x=>x.tipo=='gasto'&&mesDe(x.fecha)==m)),
  abiertas=n.opor.filter(o=>!['ganada','perdida'].includes(o.etapa)),cerr=n.opor.filter(o=>['ganada','perdida'].includes(o.etapa)),o=n.opin;
 return {ps,mrr:suma(ps,([p])=>n.parc[p]?.cuota),cobrado,gasto,margen:cobrado-gasto,porCobrar:suma(ing.filter(x=>!x.pagado)),
  embudo:suma(abiertas,x=>x.monto*ETAPAS[x.etapa][1]),abiertas,conversion:cerr.length?Math.round(cerr.filter(x=>x.etapa=='ganada').length/cerr.length*100):null,
  nps:o.length?Math.round((o.filter(x=>x.nota>=9).length-o.filter(x=>x.nota<=6).length)/o.length*100):null,
  visitas:ps.reduce((s,[p])=>s+G.visitasDe(p).filter(v=>mesDe(v.fecha)==m).length,0)}}
/* Acciones ordenadas por impacto en ingresos y en la experiencia */
function acciones(n){const l=[];const add=(p,t,d,tab)=>l.push({p,t,d,tab});
 for(const [p] of G.parcelas()){const x=deParcela(p,n),nom=nombre(p);
  if(x.vencido)add(1,'Cobrar '+clp(x.vencido)+' a '+nom,'Hay cobros con fecha pasada sin pagar.','finanzas');
  if(x.op&&x.op.nota<=6)add(1,'Llamar al cliente de '+nom,'Calificó '+x.op.nota+'/10. Resolver antes de la próxima visita.','exp');
  if(x.ult&&dias(x.ult)>30)add(2,'Agendar visita a '+nom,'Última visita hace '+dias(x.ult)+' días.','parcelas');
  if(!x.c.cuota)add(2,'Definir la cuota mensual de '+nom,'Sin cuota no se puede medir ingreso ni margen.','parcelas');
  else if(x.margen<x.c.cuota*.3)add(2,'Revisar el precio de '+nom,'El margen estimado de 30 días es '+plata(x.margen)+', bajo el 30 % de la cuota.','parcelas');
  if(!x.correo)add(3,'Registrar el correo de '+nom,'Sin correo no recibe avisos de visita.','parcelas');
  const o=ofertas(p,n);if(o.length)add(3,'Ofrecer servicios a '+nom,o.length+(o.length==1?' servicio posible':' servicios posibles')+' según sus áreas.','parcelas')}
 for(const o of n.opor)if(!['ganada','perdida'].includes(o.etapa)&&o.prox&&o.prox<=hoy())add(1,'Seguimiento: '+o.n,ETAPAS[o.etapa][0]+' · '+clp(o.monto),'ventas');
 return l.sort((a,b)=>a.p-b.p)}

/* Presupuesto oficial y oferta por correo */
const correoDe=o=>o.correo||(o.p&&G.estado().PRIV[o.p]?.correo)||'';
const IVAS={mas:'Valores netos, se agrega IVA 19 %',incl:'Valores con IVA incluido',sin:'Sin IVA (exento)'};
const emisor=()=>({nombre:'GEOTRAZADOS',rut:'',fono:'',correo:'',cond:'Los valores son referenciales hasta la visita de evaluación. La programación se coordina una vez aceptado el presupuesto.',...N().emisor});
const siguiente=n=>'COT-'+hoy().slice(0,4)+'-'+String((n.folio||0)+1).padStart(3,'0');
const clienteDe=o=>{const p=String(D.portafolios[o.p]?.propietario||'').trim();return lleno(p)?p:o.n};
const leeItems=t=>String(t).split('\n').map(l=>l.split(';')).filter(a=>a[0]?.trim()).map(a=>({d:a[0].trim(),c:Math.max(1,num(a.length>2?a[1]:1)),v:num(a.length>2?a[2]:a[1]||0)}));
function totales(items,iva){const suma0=items.reduce((s,i)=>s+Math.round(i.c*i.v),0);
 if(iva=='mas'){const t=Math.round(suma0*.19);return {neto:suma0,iva:t,total:suma0+t}}
 if(iva=='incl'){const neto=Math.round(suma0/1.19);return {neto,iva:suma0-neto,total:suma0}}
 return {neto:suma0,iva:0,total:suma0}}
async function haceCot(q){const J=await window.GEO.jspdf(),d=new J({unit:'pt',format:'a4',compress:true}),E=emisor(),N0='#1a1410',O='#e8731f',A='#f4e9db',M='#5b5148',W=595.28;
 const limpia=s=>String(s??'').replace(/[^\n\x20-\xff€–—‘’“”•…]/g,'');
 const tx=(s,x,y,z=10,b=false,c=N0,op)=>{d.setFont('helvetica',b?'bold':'normal');d.setFontSize(z);d.setTextColor(c);d.text(typeof s=='string'?limpia(s):s,x,y,op)};
 const parte=(s,w,z)=>{d.setFont('helvetica','normal');d.setFontSize(z);return d.splitTextToSize(limpia(s),w)};
 const der=(s,x,y,z,b,c)=>tx(s,x,y,z,b,c,{align:'right'});
 d.setFillColor(N0);d.rect(0,0,W,108,'F');d.setFillColor(O);d.rect(0,108,W,5,'F');
 try{const im=new Image;im.src='logo.png';await im.decode();const c=document.createElement('canvas');c.width=c.height=150;const x=c.getContext('2d');x.fillStyle=N0;x.fillRect(0,0,150,150);x.drawImage(im,0,0,150,150);d.addImage(c.toDataURL('image/jpeg',.7),'JPEG',40,24,60,60)}catch(e){}
 tx(E.nombre,112,52,20,true,'#ffffff');tx('Del terreno a la solución.',112,70,10,false,A);
 der('PRESUPUESTO',W-40,48,17,true,O);der('N° '+q.num,W-40,66,11,true,'#ffffff');der('Fecha: '+fdate(q.fecha),W-40,82,9,false,A);der('Válido hasta: '+fdate(q.hasta),W-40,95,9,false,A);
 let y=142;tx('CLIENTE',40,y,8,true,M);tx('EMITIDO POR',320,y,8,true,M);y+=16;
 const izq=[q.cliente,...(q.parcela?[q.parcela]:[]),...(q.correo?[q.correo]:[])],dch=[E.nombre,...(E.rut?['RUT '+E.rut]:[]),...(E.fono?[E.fono]:[]),...(E.correo?[E.correo]:[])];
 izq.forEach((t,i)=>tx(parte(t,250,10)[0]||'',40,y+i*14,10,i==0));dch.forEach((t,i)=>tx(parte(t,230,10)[0]||'',320,y+i*14,10,i==0));
 y+=Math.max(izq.length,dch.length)*14+18;
 if(q.trabajo){const t=parte(q.trabajo,515,10);tx('TRABAJO A REALIZAR',40,y,8,true,M);y+=15;t.forEach(l=>{if(y>760){d.addPage();y=60}tx(l,40,y,10);y+=13});y+=10}
 const cab=()=>{d.setFillColor(N0);d.rect(40,y,515,22,'F');tx('Detalle',50,y+15,9,true,'#ffffff');der('Cant.',385,y+15,9,true,'#ffffff');der('Valor unitario',470,y+15,9,true,'#ffffff');der('Total',545,y+15,9,true,'#ffffff');y+=22};cab();
 const orden=q.items.some(x=>x.cat)?[...q.items].sort((a,b)=>PARTIDAS.indexOf(a.cat)-PARTIDAS.indexOf(b.cat)):q.items;let cat='';
 orden.forEach((it,i)=>{const l=parte(it.d,270,10),h=Math.max(24,l.length*13+11);if(y+h+(it.cat&&it.cat!=cat?22:0)>760){d.addPage();y=50;cab()}
  if(it.cat&&it.cat!=cat){cat=it.cat;tx(cat.toUpperCase(),50,y+16,8.5,true,O);der(clp(q.items.filter(x=>x.cat==cat).reduce((s,x)=>s+Math.round(x.c*x.v),0)),545,y+16,8.5,true,M);y+=22}
  if(i%2==0){d.setFillColor(A);d.rect(40,y,515,h,'F')}tx(l,50,y+16,10);der(String(it.c).replace('.',',')+(it.u&&it.u!='global'?' '+it.u:''),385,y+16,10);der(clp(it.v),470,y+16,10);der(clp(Math.round(it.c*it.v)),545,y+16,10,true);y+=h});
 const t=totales(q.items,q.iva);if(y>640){d.addPage();y=50}y+=18;
 const fila=(k,v)=>{tx(k,360,y,10,false,M);der(v,545,y,10);y+=16};
 fila('Neto',clp(t.neto));fila(q.iva=='sin'?'IVA (exento)':'IVA 19 %',clp(t.iva));
 d.setFillColor(O);d.rect(350,y-6,205,26,'F');tx('TOTAL',360,y+11,11,true);der(clp(t.total),545,y+11,13,true);y+=44;
 const cond=[IVAS[q.iva]+'. '+E.cond,q.plazo&&'Plazo de ejecución: '+q.plazo,q.pago&&'Forma de pago: '+q.pago,q.notas&&'Observaciones: '+q.notas].filter(Boolean);
 tx('CONDICIONES',40,y,8,true,M);y+=14;cond.forEach(s=>parte(s,515,9).forEach(l=>{if(y>770){d.addPage();y=60}tx(l,40,y,9);y+=12}));y+=44;
 if(y>780){d.addPage();y=80}d.setDrawColor(M);d.setLineWidth(.6);d.line(40,y,230,y);d.line(365,y,555,y);tx(E.nombre,40,y+13,9,false,M);tx('Aceptación del cliente',365,y+13,9,false,M);
 tx('Este presupuesto no es un documento tributario.',40,815,8,false,M);
 return d}
/* Presupuesto estructurado: cliente, trabajo, ítems por partida y condiciones. Solo administrador. */
const PARTIDAS=['Mano de obra','Materiales','Equipos y maquinaria','Traslado y otros'];
const UNIDADES=['global','jornada','hora','unidad','m','m²','m³','kg','ha','viaje'];
let pc=null;
const dec=v=>Math.max(0,+String(v).replace(',','.').replace(/[^\d.]/g,'')||0);
const itemNuevo=cat=>({cat,d:'',u:'global',c:1,v:''});
function abreCot(p,vid,cid){const n=N(),g=$('#dlg');
 if(!G.estado().privOk)return G.aviso('Los datos aún no cargan. Intenta de nuevo.');
 const ya=(n.cots||[]).find(c=>c.id==cid);
 if(ya)pc=JSON.parse(JSON.stringify(ya));
 else{const o=D.portafolios[p],v=D.visitas[vid],prop=String(o?.propietario||'').trim();
  pc={id:'',num:siguiente(n),p:p||'',cliente:lleno(prop)?prop:'',correo:G.estado().PRIV[p]?.correo||'',trabajo:v?[v.titulo,v.detalle].filter(Boolean).join('. '):'',items:[itemNuevo('Mano de obra')],iva:'mas',dias:30,plazo:'',pago:'50 % al aceptar y 50 % al terminar',notas:''}}
 pintaCot();if(!g.open)g.showModal()}
function pintaCot(){const g=$('#dlg'),op=(l,s)=>l.map(x=>`<option ${x==s?'selected':''}>${x}</option>`).join('');
 g.innerHTML=`<form id="fc" novalidate><h2>Presupuesto ${esc(pc.num)}</h2>
 ${campo('Parcela (opcional)',`<select name="p">${opcParc(pc.p,'Sin parcela')}</select>`)}${campo('Cliente',`<input name="cliente" value="${esc(pc.cliente)}">`)}${campo('Correo (opcional)',`<input type="email" name="correo" value="${esc(pc.correo)}">`)}${campo('Trabajo a realizar',`<textarea name="trabajo" rows="3" placeholder="Ej.: Limpieza y poda del acceso">${esc(pc.trabajo)}</textarea>`)}
 ${PARTIDAS.map(cat=>`<fieldset class="pc-c"><legend>${cat}</legend>${pc.items.map((it,i)=>it.cat!=cat?'':`<div class="pc-i" data-i="${i}"><input data-k="d" value="${esc(it.d)}" placeholder="Descripción" aria-label="Descripción"><div><label>Unidad<select data-k="u">${op(UNIDADES,it.u)}</select></label><label>Cantidad<input data-k="c" inputmode="decimal" value="${esc(it.c)}"></label><label>Valor unitario<input data-k="v" inputmode="numeric" value="${esc(it.v)}" placeholder="$"></label></div><button type="button" data-n="pcq" data-i="${i}">Quitar ítem</button></div>`).join('')}<button type="button" data-n="pcmas" data-v="${cat}">+ Agregar ítem</button></fieldset>`).join('')}
 <div class="dos">${campo('Impuesto',`<select name="iva">${Object.entries(IVAS).map(([k,t])=>`<option value="${k}" ${k==pc.iva?'selected':''}>${t}</option>`).join('')}</select>`)}${campo('Validez (días)',`<input type="number" name="dias" min="1" value="${esc(pc.dias)}">`)}</div>${campo('Plazo de ejecución',`<input name="plazo" value="${esc(pc.plazo)}" placeholder="Ej.: 3 días hábiles">`)}${campo('Forma de pago',`<input name="pago" value="${esc(pc.pago)}">`)}${campo('Observaciones',`<textarea name="notas" rows="2">${esc(pc.notas)}</textarea>`)}
 <p class="pc-t" id="pc-tot" role="status"></p><div class="fila"><button type="button" data-n="pcg">Guardar</button><button type="button" data-n="pcd">Descargar PDF</button><button type="button" data-n="pcw">Por WhatsApp</button><button type="button" data-n="pcm">Enviar por correo</button></div>${pc.enviado?`<p class="peq mut">Último envío: ${fdate(pc.enviado)} a ${esc(pc.enviadoA||'')}</p>`:''}<div id="pc-pv" class="pv" aria-live="polite"></div><p class="err" id="pc-err" role="alert"></p>
 <div class="fila pie"><button type="button" data-a="cerrar">Cerrar</button><button type="button" class="pri" data-n="pcpv">Vista previa PDF</button></div></form>`;
 totalCot()}
function leeCot(){const f=$('#fc');if(!f||!pc)return;for(const k of ['p','cliente','correo','trabajo','iva','dias','plazo','pago','notas'])pc[k]=f.elements[k].value;
 f.querySelectorAll('.pc-i').forEach(x=>{const it=pc.items[+x.dataset.i];x.querySelectorAll('[data-k]').forEach(c=>it[c.dataset.k]=c.value)})}
const limpios=()=>pc.items.filter(i=>i.d.trim()||num(i.v)).map(i=>({cat:i.cat,d:i.d.trim(),u:i.u,c:dec(i.c),v:num(i.v)}));
function totalCot(){leeCot();const t=totales(limpios(),pc.iva),e=$('#pc-tot');if(e)e.textContent='Neto '+clp(t.neto)+' · IVA '+clp(t.iva)+' · Total '+clp(t.total)}
/* Datos para el PDF; null si falta algo */
function datos(){leeCot();const items=limpios(),err=$('#pc-err'),mal=!pc.cliente.trim()?'Indica el nombre del cliente.':!items.length?'Agrega al menos un ítem con descripción y valor.':items.some(i=>!i.d||!i.v||!i.c)?'Cada ítem necesita descripción, cantidad y valor.':'';
 if(err)err.textContent=mal;if(mal)return null;
 const f=pc.fecha||hoy(),d=new Date(f+'T12:00');d.setDate(d.getDate()+(+pc.dias||30));
 return {num:pc.num,fecha:f,hasta:d.toISOString().slice(0,10),cliente:pc.cliente.trim(),parcela:pc.p?nombre(pc.p):'',correo:pc.correo.trim(),iva:pc.iva,items,trabajo:pc.trabajo.trim(),plazo:pc.plazo.trim(),pago:pc.pago.trim(),notas:pc.notas.trim()}}
/* Guarda el presupuesto y reserva el folio la primera vez */
function guardaCot(msg){const q=datos();if(!q)return null;
 guarda(n=>{n.cots=n.cots||[];if(!pc.id){pc.id=id();pc.num=q.num=siguiente(n);pc.fecha=q.fecha;n.folio=(n.folio||0)+1}
  const x={...pc,total:totales(q.items,q.iva).total},i=n.cots.findIndex(c=>c.id==pc.id);i<0?n.cots.unshift(x):n.cots[i]=x},msg);
 const h=$('#fc h2');if(h)h.textContent='Presupuesto '+pc.num;return q}
const archivo=q=>('Presupuesto_'+q.num+'_'+q.cliente).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w-]+/g,'_').replace(/_+$/,'')+'.pdf';
async function accionCot(a,b){
 if(a=='pcg'){guardaCot('Presupuesto guardado');return}
 if(a=='pcm')return correoCot(b);
 const q=guardaCot();if(!q)return;
 if(a=='pcw'){G.wsp(['Hola '+q.cliente.split(/\s+/)[0]+':','','Le enviamos el presupuesto N° '+q.num+(q.parcela?' para '+q.parcela:'')+'.','Total: '+clp(totales(q.items,q.iva).total)+'. Válido hasta el '+fdate(q.hasta)+'.','','Podemos enviarle el detalle en PDF.','','Saludos,','GEOTRAZADOS','Del terreno a la solución.'].join('\n'),pc.p);return}
 b.disabled=true;
 try{const bl=(await haceCot(q)).output('blob');
  if(a=='pcd'){const d=G.estado().downloads;await d.save({filename:archivo(q),data:bl});G.aviso('PDF listo')}
  else{const pv=$('#pc-pv');pv.innerHTML='<p class="mut">Preparando la vista previa…</p>';try{await G.muestra(bl,pv);pv.scrollIntoView({block:'nearest'})}catch(x){pv.innerHTML='<p class="mut">No se pudo mostrar la vista previa. Igual puedes descargar el PDF.</p>'}}}
 catch(x){if(x?.code!='declined'){const e=$('#pc-err');if(e)e.textContent='No se pudo crear el PDF. Inténtalo otra vez.'}}
 b.disabled=false}
/* Envía el PDF al correo del cliente desde la cuenta de Google conectada; pide confirmar */
async function correoCot(b){const gm=G.estado().gm,q=datos(),err=$('#pc-err');if(!q)return;
 const para=q.correo,dice=t=>{if(err)err.textContent=t};
 if(!/^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/.test(para))return dice('Escribe el correo del cliente en la casilla "Correo".');
 if(!gm)return dice('El envío por correo no está disponible en esta cuenta.');
 if(b.dataset.ok!=para){b.dataset.ok=para;b.textContent='Confirmar envío a '+para;return}
 delete b.dataset.ok;b.disabled=true;b.textContent='Enviando…';const fin=()=>{b.disabled=false;b.textContent='Enviar por correo'};
 const g=guardaCot();if(!g)return fin();
 let pdf;try{pdf=(await haceCot(g)).output('datauristring').split(',')[1]}catch(x){fin();return dice('No se pudo crear el PDF. No se envió nada.')}
 try{await gm.callTool('Gmail','send_message',{to:[para],subject:'Presupuesto '+g.num+' · GEOTRAZADOS',body:['Hola '+g.cliente.split(/\s+/)[0]+':','','Adjuntamos el presupuesto N° '+g.num+' en PDF'+(g.parcela?' para '+g.parcela:'')+'.','Total: '+clp(totales(g.items,g.iva).total)+'. Válido hasta el '+fdate(g.hasta)+'.','','Si le interesa, responda este correo y coordinamos una visita.','','Saludos,','GEOTRAZADOS','Del terreno a la solución.'].join('\n'),attachments:[{filename:archivo(g),mimeType:'application/pdf',content:pdf}]})}
 catch(x){fin();return dice('No se confirmó el envío. Revisa "Enviados" en tu correo antes de reintentar.')}
 const cid=pc.id;pc.enviado=hoy();pc.enviadoA=para;guarda(n=>{const c=(n.cots||[]).find(c=>c.id==cid);if(c){c.enviado=hoy();c.enviadoA=para}},'Presupuesto '+g.num+' enviado a '+para);
 b.disabled=false;b.textContent='Enviado ✓'}
const listaCots=n=>sec('Presupuestos',(n.cots||[]).length?n.cots.map(c=>`<div class="neg-fila"><span><b>${esc(c.num)}</b> · ${esc(c.cliente)} · ${clp(c.total)}<br><span class="peq mut">${fdate(c.fecha)}${c.p?' · '+esc(nombre(c.p)):''}${c.enviado?' · enviado '+fdate(c.enviado):''}</span></span><span><button class="pri" data-n="cotver" data-id="${esc(c.id)}">Abrir</button><button data-n="borra" data-l="cots" data-id="${esc(c.id)}">Eliminar</button></span></div>`).join(''):nada('Aún no hay presupuestos guardados.'),'<button class="pri" data-n="cotnueva">Nuevo presupuesto</button>');
document.addEventListener('input',e=>{if(e.target.closest('#fc'))totalCot()});
document.addEventListener('submit',e=>{if(e.target.id=='fc')e.preventDefault()});
document.addEventListener('click',e=>{const b=e.target.closest('[data-n]');if(!b)return;const a=b.dataset.n;
 if(a=='cotnueva'){abreCot(b.dataset.p,b.dataset.v);return}
 if(a=='cotver'){abreCot('','',b.dataset.id);return}
 if(!/^pc(mas|q|g|pv|d|w|m)$/.test(a)||!pc)return;
 if(a=='pcmas'||a=='pcq'){leeCot();const y=$('#dlg').scrollTop;if(a=='pcmas')pc.items.push(itemNuevo(b.dataset.v));else pc.items.splice(+b.dataset.i,1);pintaCot();$('#dlg').scrollTop=y;return}
 accionCot(a,b)});
function dlgOferta(i){const n=N(),o=n.opor.find(o=>o.id==i),g=$('#dlg');if(!o)return;
 const num0=o.cot||siguiente(n),prop=String(D.portafolios[o.p]?.propietario||'').trim().split(/\s+/)[0];
 const items=o.items?o.items.map(x=>x.d+' ; '+x.c+' ; '+x.v).join('\n'):o.serv+' ; 1 ; '+(o.monto||'');
 const texto=[lleno(prop)?'Hola '+prop+':':'Hola:','','Adjuntamos el presupuesto N° '+num0+' en PDF'+(o.p?' para '+nombre(o.p):'')+', por: '+o.serv+'.','','Si le interesa, responda este correo y coordinamos una visita.','','Saludos,','GEOTRAZADOS','Del terreno a la solución.'].join('\n');
 g.innerHTML=`<form data-nf="oferta" data-id="${esc(o.id)}" data-num="${esc(num0)}"><h2>Presupuesto ${esc(num0)}</h2>${o.enviado?`<p class="peq">Ya se envió una oferta el ${fdate(o.enviado)}.</p>`:''}${campo('Cliente',`<input name="cliente" value="${esc(clienteDe(o))}" required>`)}${campo('Detalle: una línea por ítem (descripción ; cantidad ; valor unitario)',`<textarea name="items" rows="4" required style="overflow:auto">${esc(items)}</textarea>`)}<div class="dos">${campo('Impuesto',`<select name="iva">${Object.entries(IVAS).map(([k,t])=>`<option value="${k}" ${k==(o.iva||'mas')?'selected':''}>${t}</option>`).join('')}</select>`)}${campo('Validez (días)','<input type="number" name="dias" min="1" value="30" required>')}</div><p class="peq" id="neg-tot"></p>${campo('Para',`<input type="email" name="para" value="${esc(correoDe(o))}" placeholder="correo@cliente.cl">`)}${campo('Asunto',`<input name="asunto" value="${esc('Presupuesto '+num0+' · GEOTRAZADOS')}" required>`)}${campo('Mensaje',`<textarea name="texto" rows="7" required style="overflow:auto">${esc(texto)}</textarea>`)}<p class="peq mut">${G.estado().gm?'Se envía desde tu Gmail con el PDF adjunto.':'El envío no está disponible aquí. Falta activar el envío desde tu cuenta de Google.'}</p><div class="fila pie"><button type="button" data-a="cerrar">Cerrar</button><button type="button" data-n="wspcot">Por WhatsApp</button>${G.estado().downloads?'<button type="button" data-n="bajacot">Descargar PDF</button>':''}${G.estado().gm?'<button class="pri">Enviar con PDF</button>':''}</div></form>`;
 if(!g.open)g.showModal();muestraTotal(g.querySelector('form'))}
function muestraTotal(f){const t=totales(leeItems(f.items.value),f.iva.value),p=f.querySelector('#neg-tot');p.textContent='Neto '+clp(t.neto)+' · IVA '+clp(t.iva)+' · Total '+clp(t.total)}
/* Lee el formulario y arma los datos del presupuesto; null si falta algo */
function datosCot(f){const v=Object.fromEntries(new FormData(f)),items=leeItems(v.items),o=N().opor.find(o=>o.id==f.dataset.id);
 if(!o)return null;if(!v.cliente.trim()||!items.length||items.some(i=>!i.v)){G.aviso('Indica el cliente y un valor para cada ítem.');return null}
 const d=new Date(hoy()+'T12:00');d.setDate(d.getDate()+(+v.dias||30));
 return {v,o,q:{num:f.dataset.num,fecha:hoy(),hasta:d.toISOString().slice(0,10),cliente:v.cliente.trim(),parcela:o.p?nombre(o.p):'',correo:v.para.trim(),iva:v.iva,items}}}
/* Guarda el número y el detalle usados, para que el folio no se repita */
function anota(q,mas,msg){guarda(n=>{const o=n.opor.find(o=>o.id==mas.id);if(!o)return;if(!o.cot){n.folio=(n.folio||0)+1;o.cot=q.num}o.items=q.items;o.iva=q.iva;o.monto=totales(q.items,q.iva).neto;mas.cambia?.(o)},msg)}
async function bajaCot(f){const x=datosCot(f),d=G.estado().downloads;if(!x||!d)return;
 try{const doc=await haceCot(x.q);await d.save({filename:'Presupuesto_'+x.q.num+'.pdf',data:doc.output('blob')});anota(x.q,{id:x.o.id})}
 catch(e){if(e?.code!='declined')G.aviso('No se pudo crear o descargar el PDF.')}}
function wspCot(f){const x=datosCot(f);if(!x)return;const {o,q}=x,t=totales(q.items,q.iva),n=q.cliente.split(/\s+/)[0];
 G.wsp(['Hola '+n+':','','Le preparamos el presupuesto N° '+q.num+(q.parcela?' para '+q.parcela:'')+', por: '+o.serv+'.','Total: '+clp(t.total)+'. Válido hasta el '+fdate(q.hasta)+'.','','Si le interesa, respóndanos por aquí y coordinamos una visita. Podemos enviarle el detalle en PDF.','','Saludos,','GEOTRAZADOS','Del terreno a la solución.'].join('\n'),o.p);
 anota(q,{id:o.id})}
function wspOpinion(p){const n=String(D.portafolios[p]?.propietario||'').trim().split(/\s+/)[0];
 G.wsp([lleno(n)?'Hola '+n+':':'Hola:','','Queremos mejorar el servicio en '+nombre(p)+'. Del 0 al 10, ¿qué tan probable es que recomiende GEOTRAZADOS? ¿Qué podríamos hacer mejor?','','Basta con responder este mensaje.','','Saludos,','GEOTRAZADOS','Del terreno a la solución.'].join('\n'),p)}
async function enviaOferta(f){const e=G.estado(),b=f.querySelector('.pri');if(!e.gm||!b||b.disabled)return;
 const x=datosCot(f);if(!x)return;const {v,o,q}=x,para=v.para.trim();if(!para)return G.aviso('Escribe el correo del destinatario.');
 b.disabled=true;b.textContent='Enviando…';
 let pdf;try{pdf=(await haceCot(q)).output('datauristring').split(',')[1]}catch(z){b.disabled=false;b.textContent='Enviar con PDF';return G.aviso('No se pudo crear el PDF. No se envió nada.')}
 try{await e.gm.callTool('Gmail','send_message',{to:[para],subject:v.asunto.trim(),body:v.texto,attachments:[{filename:'Presupuesto_'+q.num+'.pdf',mimeType:'application/pdf',content:pdf}]})}
 catch(z){b.disabled=false;b.textContent='Enviar con PDF';return G.aviso('Gmail no confirmó el envío'+(z?.code?' ('+z.code+')':'')+'. Revisa "Enviados" antes de reintentar.')}
 $('#dlg').close();
 anota(q,{id:o.id,cambia:r=>{r.enviado=hoy();if(para!=e.PRIV[r.p]?.correo)r.correo=para;if(['contacto','visita'].includes(r.etapa))r.etapa='propuesta';const d=new Date(hoy()+'T12:00');d.setDate(d.getDate()+7);r.prox=d.toISOString().slice(0,10)}},'Presupuesto '+q.num+' enviado a '+para)}
const datosEmisor=()=>{const E=emisor();return `<details class="card"><summary><b>Datos que aparecen en el presupuesto</b></summary><form class="neg-f" data-nf="emisor" style="margin-top:10px"><div class="dos">${campo('Nombre o razón social',`<input name="nombre" value="${esc(E.nombre)}" required>`)}${campo('RUT',`<input name="rut" value="${esc(E.rut)}">`)}</div><div class="dos">${campo('Teléfono',`<input name="fono" value="${esc(E.fono)}">`)}${campo('Correo de contacto',`<input type="email" name="correo" value="${esc(E.correo)}">`)}</div>${campo('Condiciones',`<textarea name="cond" rows="3">${esc(E.cond)}</textarea>`)}<button class="pri">Guardar datos</button></form></details>`};

/* Vistas */
function precios(){if(!G.preciosListos())return nada('Cargando precios…');
 const grupos=[['Para empezar',G.BASE_CL],...Object.values(G.SERV).map(s=>[s[0],s[2]])];
 return sec('Precios de servicios',`<p class="peq mut" style="margin-bottom:12px">Se guardan al salir de cada casilla y se usan en Clientes, en los servicios para ofrecer y en las oportunidades nuevas. Lo ya cotizado o registrado no cambia. Deja el valor vacío para usar la referencia; con 0 queda «por cotizar».</p>`
  +grupos.map(([g,l])=>`<div class="card neg-pr"><h3>${esc(g)}</h3>${l.map(t=>{const [rv,ru]=G.PRECIO[t]||[0,''],[v,u]=G.precio(t),mio=v!=rv||u!=ru;return `<div class="neg-pf"><span>${esc(t)}<br><span class="peq mut">Referencia: ${rv?clp(rv)+' '+esc(ru):'por cotizar'}${mio?' · <b>ajustado</b>':''}</span></span><div>${campo('Valor ($)',`<input inputmode="numeric" data-precio="${esc(t)}" data-k="v" value="${v!=rv?v:''}" placeholder="${rv}">`)}${campo('Unidad',`<input data-precio="${esc(t)}" data-k="u" value="${esc(u)}" placeholder="${esc(ru)}" maxlength="30">`)}</div>${mio?`<button data-n="ref" data-s="${esc(t)}">Usar referencia</button>`:''}</div>`}).join('')}</div>`).join(''))}
/* Guarda solo lo que difiere de la referencia */
function ponPrecio(t,v,u){const [rv,ru]=G.PRECIO[t]||[0,''],items=(D.ajustes.precios?.items||[]).filter(x=>x.t!=t);
 if(v!=rv||u!=ru)items.push({t,v,u});G.ponPrecios(items).then(()=>G.aviso('Precio guardado'))}

const sec=(t,h,extra='')=>`<section><div class="sec"><h2>${t}</h2>${extra}</div>${h}</section>`;
const kpi=(v,t,s='')=>`<div class="card"><span class="num">${v}</span><b>${t}</b>${s?`<p class="peq mut">${s}</p>`:''}</div>`;
const nada=t=>`<p class="mut">${t}</p>`;
const opcParc=(sel='',vacia='Sin parcela')=>`<option value="">${vacia}</option>`+G.parcelas().map(([p,o])=>`<option value="${esc(p)}" ${p==sel?'selected':''}>${esc(o.nombre)}</option>`).join('');
const campo=(t,h)=>`<label>${t}${h}</label>`;
function tablero(n){const k=kpis(n),a=acciones(n),meses=[...Array(6)].map((_,i)=>{const d=new Date(hoy().slice(0,7)+'-15');d.setMonth(d.getMonth()-5+i);return d.toISOString().slice(0,7)});
 const serie=meses.map(m=>({m,i:suma(n.movs.filter(x=>x.tipo=='ingreso'&&x.pagado&&mesDe(x.fecha)==m)),g:suma(n.movs.filter(x=>x.tipo=='gasto'&&mesDe(x.fecha)==m))})),max=Math.max(1,...serie.flatMap(x=>[x.i,x.g]));
 const av=n.meta?Math.min(100,Math.round(k.mrr/n.meta*100)):0;
 return sec('Indicadores',`<div class="neg-k">${kpi(plata(k.mrr),'Ingreso mensual contratado',k.ps.length+(k.ps.length==1?' parcela':' parcelas'))}${kpi(plata(k.cobrado),'Cobrado este mes')}${kpi(plata(k.margen),'Margen del mes','Gastos '+plata(k.gasto))}${kpi(plata(k.porCobrar),'Por cobrar')}${kpi(plata(k.embudo),'Embudo ponderado',k.abiertas.length+(k.abiertas.length==1?' oportunidad':' oportunidades'))}${kpi(k.nps??'—','NPS del cliente',n.opin.length+(n.opin.length==1?' opinión':' opiniones'))}${kpi(k.conversion==null?'—':k.conversion+'%','Conversión de ventas')}${kpi(k.visitas,'Visitas este mes')}</div>`)
 +sec('Meta de ingreso mensual',`<form class="nueva" data-nf="meta"><input inputmode="numeric" name="meta" value="${n.meta||''}" placeholder="Meta en pesos" aria-label="Meta de ingreso mensual"><button>Guardar meta</button></form>${n.meta?`<div class="barra" style="margin-top:10px"><i style="width:${av}%"></i></div><p class="peq mut" style="margin-top:6px">${av}% de ${clp(n.meta)}. Faltan ${clp(Math.max(0,n.meta-k.mrr))}.</p>`:''}`)
 +sec('Qué hacer ahora',a.length?a.slice(0,8).map(x=>`<button class="neg-acc p${x.p}" data-n="tab" data-v="${x.tab}"><b>${esc(x.t)}</b><span class="peq mut">${esc(x.d)}</span></button>`).join(''):nada('No hay acciones pendientes.'))
 +sec('Ingresos y gastos, últimos 6 meses',`<div class="neg-g">${serie.map(x=>`<div><div class="b"><i style="height:${x.i/max*100}%" title="Ingresos ${clp(x.i)}"></i><i class="g" style="height:${x.g/max*100}%" title="Gastos ${clp(x.g)}"></i></div><span class="peq">${x.m.slice(5)}/${x.m.slice(2,4)}</span></div>`).join('')}</div><p class="peq mut"><b style="color:#e8731f">■</b> Ingresos cobrados &nbsp; <b style="color:#7a6e64">■</b> Gastos</p>`)
 +sec('Análisis estratégico con Claude',`<p class="peq mut" style="margin-bottom:10px">Envía a Claude solo cifras agregadas, sin nombres ni correos.</p><button class="pri" data-n="ia" ${iaEnCurso?'disabled':''}>${iaEnCurso?'Analizando…':'Analizar mi negocio'}</button><div class="card" id="neg-ia" style="margin-top:12px;white-space:pre-wrap" ${ia?'':'hidden'}>${esc(ia)}</div>`)}
function parcelas(n){const ps=G.parcelas();return sec('Rentabilidad y salud por parcela',ps.length?`<div class="cards">${ps.map(([p])=>{const x=deParcela(p,n),o=ofertas(p,n),ya=x.c.contrato||[];return `<div class="card neg-p"><h3>${esc(nombre(p))}</h3><p class="peq"><b class="neg-s ${x.salud>=75?'bien':x.salud>=50?'medio':'mal'}">Salud ${x.salud}/100</b> ${esc(x.riesgos.join(' · ')||'sin alertas')}</p>
  <div class="dos">${campo('Cuota mensual',`<input inputmode="numeric" data-par="${esc(p)}" data-k="cuota" value="${x.c.cuota||''}" placeholder="$">`)}${campo('Costo por visita',`<input inputmode="numeric" data-par="${esc(p)}" data-k="costoVisita" value="${x.c.costoVisita||''}" placeholder="$">`)}</div>
  <p class="peq">Visitas en 30 días: <b>${x.v30}</b> · Margen estimado: <b>${plata(x.margen)}</b> · Por cobrar: <b>${clp(x.deuda)}</b></p>
  ${o.length?`<details><summary>Servicios para ofrecer (${o.length})</summary>${o.map(s=>`<div class="neg-o"><span>${esc(s.t)}<br><b>${s.v?clp(s.v)+' '+esc(s.u):'por cotizar'}</b></span><span><button data-n="opor" data-p="${esc(p)}" data-s="${esc(s.t)}" data-v="${s.v}">Crear oportunidad</button><button data-n="tiene" data-p="${esc(p)}" data-s="${esc(s.t)}">Ya lo tiene</button></span></div>`).join('')}</details>`:''}
  ${ya.length?`<details><summary>Contratados (${ya.length})</summary>${ya.map(t=>`<div class="neg-o"><span>${esc(t)}</span><button data-n="quita" data-p="${esc(p)}" data-s="${esc(t)}">Quitar</button></div>`).join('')}</details>`:''}
  <p class="peq" style="margin-top:10px"><a href="#${esc(p)}-ficha">Abrir portafolio</a></p></div>`}).join('')}</div>`:nada('Aún no hay parcelas.'))}
function finanzas(n){const l=n.movs.slice().sort((a,b)=>b.fecha.localeCompare(a.fecha));
 return sec('Registrar movimiento',`<form class="card neg-f" data-nf="mov"><div class="dos">${campo('Tipo','<select name="tipo"><option value="ingreso">Cobro a cliente</option><option value="gasto">Gasto</option></select>')}${campo('Fecha',`<input type="date" name="fecha" value="${hoy()}" required>`)}</div><div class="dos">${campo('Monto','<input inputmode="numeric" name="monto" required placeholder="$">')}${campo('Parcela',`<select name="p">${opcParc()}</select>`)}</div>${campo('Concepto','<input name="concepto" required placeholder="Ej.: mantención de enero, combustible">')}<label class="neg-ch"><input type="checkbox" name="pagado"> Ya está pagado</label><button class="pri">Guardar</button></form>`)
 +sec('Movimientos',l.length?l.map(m=>`<div class="neg-fila"><span><b>${m.tipo=='gasto'?'−':'+'}${clp(m.monto)}</b> ${esc(m.concepto)}<br><span class="peq mut">${fdate(m.fecha)} · ${esc(nombre(m.p))} · ${m.tipo=='gasto'?'Gasto':m.pagado?'Pagado':m.fecha<hoy()?'Vencido':'Por cobrar'}</span></span><span>${m.tipo=='ingreso'?`<button data-n="pago" data-id="${m.id}">${m.pagado?'Marcar impago':'Marcar pagado'}</button>`:''}<button data-n="borra" data-l="movs" data-id="${m.id}">Eliminar</button></span></div>`).join(''):nada('Sin movimientos todavía.'),`<button data-n="csv">Exportar CSV</button>`)}
function ventas(n){const orden={propuesta:0,visita:1,contacto:2,ganada:3,perdida:4},l=n.opor.slice().sort((a,b)=>orden[a.etapa]-orden[b.etapa]);
 return listaCots(n)+sec('Presupuesto oficial',datosEmisor())+sec('Embudo',`<div class="neg-k">${Object.entries(ETAPAS).map(([k,[t]])=>{const q=n.opor.filter(o=>o.etapa==k);return kpi(q.length,t,clp(suma(q)))}).join('')}</div>`)
 +sec('Nueva oportunidad',`<form class="card neg-f" data-nf="opor"><div class="dos">${campo('Cliente o prospecto','<input name="n" required>')}${campo('Correo (opcional)','<input type="email" name="correo">')}</div><div class="dos">${campo('Servicio','<input name="serv" required>')}${campo('Monto estimado','<input inputmode="numeric" name="monto" required placeholder="$">')}</div><div class="dos">${campo('Etapa',`<select name="etapa">${Object.entries(ETAPAS).map(([k,[t]])=>`<option value="${k}">${t}</option>`).join('')}</select>`)}${campo('Próximo seguimiento','<input type="date" name="prox">')}</div><button class="pri">Agregar</button></form>`)
 +sec('Oportunidades',l.length?l.map(o=>`<div class="neg-fila"><span><b>${esc(o.n)}</b> · ${clp(o.monto)}<br><span class="peq mut">${esc(o.serv)}${o.prox?' · seguimiento '+fdate(o.prox):''}${o.enviado?' · oferta enviada '+fdate(o.enviado):''}</span></span><span><select data-etapa="${o.id}" aria-label="Etapa">${Object.entries(ETAPAS).map(([k,[t]])=>`<option value="${k}" ${k==o.etapa?'selected':''}>${t}</option>`).join('')}</select>${['ganada','perdida'].includes(o.etapa)?'':`<button class="pri" data-n="ofrece" data-id="${o.id}">${o.enviado?'Volver a enviar':'Presupuesto y envío'}</button>`}<button data-n="borra" data-l="opor" data-id="${o.id}">Eliminar</button></span></div>`).join(''):nada('Sin oportunidades. Créalas aquí o desde los servicios sugeridos de cada parcela.'))}
function exp(n){const k=kpis(n),g=G.estado().gm,l=n.opin.slice().sort((a,b)=>b.fecha.localeCompare(a.fecha));
 return sec('Satisfacción',`<div class="neg-k">${kpi(k.nps??'—','NPS','de −100 a 100')}${kpi(l.length?(suma(l,x=>x.nota)/l.length).toFixed(1):'—','Nota promedio','de 0 a 10')}${kpi(l.filter(x=>x.nota<=6).length,'Opiniones de 6 o menos')}</div>`)
 +sec('Pedir opinión',G.parcelas().map(([p])=>{const c=G.estado().PRIV[p]?.correo;return `<div class="neg-fila"><span><b>${esc(nombre(p))}</b><br><span class="peq mut">${esc(c||'Sin correo registrado')}</span></span><span class="fila">${g&&c?`<button data-n="pide" data-p="${esc(p)}">Enviar pregunta por correo</button>`:''}<button data-n="wspop" data-p="${esc(p)}">Preguntar por WhatsApp</button></span></div>`}).join('')||nada('Aún no hay parcelas.'))
 +sec('Registrar respuesta',`<form class="card neg-f" data-nf="opin"><div class="dos">${campo('Parcela',`<select name="p" required>${opcParc('','Elegir…')}</select>`)}${campo('Nota de 0 a 10','<input type="number" name="nota" min="0" max="10" required>')}</div>${campo('Comentario','<textarea name="com" rows="2"></textarea>')}<button class="pri">Guardar opinión</button></form>`)
 +sec('Opiniones',l.length?l.map(o=>`<div class="neg-fila"><span><b>${o.nota}/10</b> · ${esc(nombre(o.p))}<br><span class="peq mut">${fdate(o.fecha)}${o.com?' · '+esc(o.com):''}</span></span><button data-n="borra" data-l="opin" data-id="${o.id}">Eliminar</button></div>`).join(''):nada('Sin opiniones todavía.'))}
const SIM=[['clientes','Clientes actuales'],['cuota','Cuota mensual promedio'],['nuevos','Clientes nuevos por mes'],['baja','Bajas al mes (%)'],['costo','Costo mensual por cliente'],['fijo','Costos fijos al mes']];
function calcula(){const s=sim;let c=s.clientes,ti=0,tu=0,f=[];for(let m=1;m<=12;m++){c=c*(1-s.baja/100)+s.nuevos;const i=c*s.cuota,u=i-c*s.costo-s.fijo;ti+=i;tu+=u;f.push([m,c,i,u])}
 const eq=s.cuota>s.costo?Math.ceil(s.fijo/(s.cuota-s.costo)):null;
 return `<div class="neg-k">${kpi(plata(ti),'Ingresos a 12 meses')}${kpi(plata(tu),'Utilidad a 12 meses')}${kpi(c.toFixed(1),'Clientes al mes 12')}${kpi(eq??'—','Clientes para cubrir costos')}</div><table class="neg-t"><tr><th>Mes</th><th>Clientes</th><th>Ingreso</th><th>Utilidad</th></tr>${f.map(([m,cl,i,u])=>`<tr><td>${m}</td><td>${cl.toFixed(1)}</td><td>${plata(i)}</td><td>${plata(u)}</td></tr>`).join('')}</table>`}
function simulador(n){if(!sim){const k=kpis(n),con=k.ps.filter(([p])=>n.parc[p]?.cuota).length;sim={clientes:k.ps.length,cuota:con?Math.round(k.mrr/con):420000,nuevos:1,baja:3,costo:150000,fijo:300000}}
 return sec('Simulador de crecimiento',`<p class="peq mut" style="margin-bottom:10px">Proyección con supuestos que tú cambias. No es una garantía de resultados.</p><div class="card"><div class="neg-in">${SIM.map(([k,t])=>campo(t,`<input type="number" min="0" data-sim="${k}" value="${sim[k]}">`)).join('')}</div></div><div id="neg-sim" style="margin-top:14px">${calcula()}</div>`)}

G.pintaNeg=(av,ap)=>{apariencia=ap;const e=G.estado();
 const nav=`<div class="neg-tabs" role="tablist">${TABS.map(([k,t])=>`<button role="tab" data-n="tab" data-v="${k}" aria-selected="${k==tab}">${t}</button>`).join('')}</div>`;
 let h=apariencia;if(tab=='precios')h=precios();else if(tab!='estilo'){if(!e.privOk||!e.listo)h=nada('Cargando datos del negocio…');else{const n=N();h={tablero,parcelas,finanzas,ventas,exp,sim:simulador}[tab](n)}}
 const abiertos=[...document.querySelectorAll('.neg-p details[open] summary')].map(s=>s.closest('.neg-p').querySelector('h3').textContent+s.textContent[0]);
 const a=document.activeElement,foco=a?.dataset?.precio?[a.dataset.precio,a.dataset.k]:null;
 $('#vista').innerHTML=av+nav+h;
 if(foco)[...document.querySelectorAll('[data-precio]')].find(x=>x.dataset.precio==foco[0]&&x.dataset.k==foco[1])?.focus({preventScroll:true});
 document.querySelectorAll('.neg-p details').forEach(d=>{if(abiertos.includes(d.closest('.neg-p').querySelector('h3').textContent+d.querySelector('summary').textContent[0]))d.open=true})};

/* Acciones */
async function analiza(){const a=window.claude?.use?await claude.use('sample').catch(()=>null):null;if(!a)return G.aviso('El análisis con Claude no está disponible aquí.');
 const n=N(),k=kpis(n),datos={mes:mesHoy(),meta:n.meta,ingresoContratado:k.mrr,cobradoMes:k.cobrado,gastoMes:k.gasto,porCobrar:k.porCobrar,embudoPonderado:k.embudo,conversion:k.conversion,nps:k.nps,visitasMes:k.visitas,
  parcelas:k.ps.map(([p],i)=>{const x=deParcela(p,n);return {parcela:'P'+(i+1),cuota:x.c.cuota||0,costoVisita:x.c.costoVisita||0,visitas30:x.v30,salud:x.salud,contratados:x.c.contrato||[],ofrecibles:ofertas(p,n).map(o=>({s:o.t,precio:o.v,unidad:o.u}))}}),
  oportunidades:n.opor.map(o=>({etapa:o.etapa,monto:o.monto}))};
 iaEnCurso=true;ia='';G.pinta();
 const pinta=t=>{ia=t;const c=$('#neg-ia');if(c){c.hidden=false;c.textContent=t}};
 try{const r=await a('Eres consultor de negocios de una empresa chilena pequeña que administra y mantiene parcelas (riego, piscina, jardín, drones). Con estas cifras en pesos chilenos entrega un diagnóstico breve y 5 acciones priorizadas para mejorar la experiencia del cliente y los ingresos, con impacto estimado y cómo medirlo. Di qué datos faltan; no inventes cifras. Texto plano, sin markdown, máximo 300 palabras.\n'+JSON.stringify(datos),{onText:x=>pinta(x.text),cache:false});ia=r.text}
 catch(e){ia=e?.code=='rate_limited'?'Hay muchas solicitudes. Intenta más tarde.':'No se pudo completar el análisis'+(e?.code?' ('+e.code+')':'')+'.'}
 iaEnCurso=false;G.pinta()}
async function csv(){const d=G.estado().downloads;if(!d)return G.aviso('La descarga no está disponible aquí.');
 const c=v=>{let s=String(v??'');if(/^[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
 const f=[['Fecha','Tipo','Parcela','Concepto','Monto','Pagado'],...N().movs.map(m=>[m.fecha,m.tipo,nombre(m.p),m.concepto,m.monto,m.pagado?'sí':'no'])];
 try{await d.save({filename:'Movimientos_GEOTRAZADOS_'+hoy()+'.csv',data:new Blob(['\ufeff'+f.map(r=>r.map(c).join(';')).join('\r\n')],{type:'text/csv'})})}catch(e){if(e?.code!='declined')G.aviso('No se pudo descargar.')}}
async function pide(p,b){const e=G.estado(),c=e.PRIV[p]?.correo;if(!e.gm||!c)return;
 if(!b.dataset.ok){b.dataset.ok=1;b.textContent='Confirmar envío';return}
 b.disabled=true;b.textContent='Enviando…';
 try{await e.gm.callTool('Gmail','send_message',{to:[c],subject:'¿Cómo lo estamos haciendo en '+nombre(p)+'?',body:'Hola:\n\nQueremos mejorar el servicio en su parcela. Del 0 al 10, ¿qué tan probable es que recomiende GEOTRAZADOS? ¿Qué podríamos hacer mejor?\n\nBasta con responder este correo.\n\nSaludos,\nGEOTRAZADOS\nDel terreno a la solución.'});b.textContent='Enviado ✓';G.aviso('Pregunta enviada a '+c)}
 catch(x){b.disabled=false;delete b.dataset.ok;b.textContent='Enviar pregunta por correo';G.aviso('Gmail no confirmó el envío. Revisa "Enviados" antes de reintentar.')}}
const cambiaParc=(n,p)=>n.parc[p]||(n.parc[p]={});
document.addEventListener('click',e=>{const b=e.target.closest('[data-n]');if(!b)return;const a=b.dataset.n,{p,s,v,l}=b.dataset,i=b.dataset.id;
 if(a=='tab'){tab=v;G.pinta();return}
 if(a=='wspcot'){wspCot(b.closest('form'));return}
 if(a=='wspop'){wspOpinion(p);return}
 if(a=='ia')analiza();
 if(a=='ref'){const [rv,ru]=G.PRECIO[s]||[0,''];ponPrecio(s,rv,ru)}

 if(a=='csv')csv();
 if(a=='ofrece')dlgOferta(i);
 if(a=='bajacot')bajaCot(b.form);
 if(a=='pide')pide(p,b);
 if(a=='opor')guarda(n=>n.opor.push({id:id(),p,n:nombre(p),serv:s,monto:+v||0,etapa:'contacto',prox:hoy()}),'Oportunidad creada en Ventas');
 if(a=='tiene')guarda(n=>{const c=cambiaParc(n,p);c.contrato=[...new Set([...(c.contrato||[]),s])]});
 if(a=='quita')guarda(n=>{const c=cambiaParc(n,p);c.contrato=(c.contrato||[]).filter(t=>t!=s)});
 if(a=='pago')guarda(n=>{const m=n.movs.find(m=>m.id==i);if(m)m.pagado=!m.pagado});
 if(a=='borra'){if(!b.dataset.ok){b.dataset.ok=1;b.textContent='Confirmar';return}guarda(n=>{n[l]=n[l].filter(x=>x.id!=i)},'Eliminado')}});
document.addEventListener('change',e=>{const t=e.target;
 if(t.dataset.precio){const k=t.dataset.precio,[rv,ru]=G.PRECIO[k]||[0,''],[v,u]=G.precio(k),x=t.value.trim();
  if(t.dataset.k=='v')ponPrecio(k,/\d/.test(x)?num(x):rv,u);else ponPrecio(k,v,x||ru)}
 if(t.dataset.par)guarda(n=>{cambiaParc(n,t.dataset.par)[t.dataset.k]=num(t.value)},'Guardado');
 if(t.dataset.etapa)guarda(n=>{const o=n.opor.find(o=>o.id==t.dataset.etapa);if(o)o.etapa=t.value},'Etapa actualizada')});
document.addEventListener('input',e=>{const fo=e.target.closest?.('[data-nf=oferta]');if(fo)muestraTotal(fo);const k=e.target.dataset?.sim;if(!k||!sim)return;sim[k]=Math.max(0,+e.target.value||0);$('#neg-sim').innerHTML=calcula()});
document.addEventListener('submit',e=>{const f=e.target,t=f.dataset.nf;if(!t)return;e.preventDefault();if(t=='oferta')return enviaOferta(f);if(!G.estado().privOk)return G.aviso('Los datos aún no cargan.');
 const o=Object.fromEntries(new FormData(f));document.activeElement?.blur();
 if(t=='emisor')guarda(n=>{n.emisor={nombre:o.nombre.trim(),rut:o.rut.trim(),fono:o.fono.trim(),correo:o.correo.trim(),cond:o.cond.trim()}},'Datos guardados');
 if(t=='meta')guarda(n=>{n.meta=num(o.meta)},'Meta guardada');
 if(t=='mov')guarda(n=>n.movs.push({id:id(),tipo:o.tipo,fecha:o.fecha,monto:num(o.monto),p:o.p,concepto:o.concepto.trim(),pagado:o.tipo=='gasto'||!!o.pagado}),'Movimiento guardado');
 if(t=='opor')guarda(n=>n.opor.push({id:id(),p:'',n:o.n.trim(),serv:o.serv.trim(),monto:num(o.monto),etapa:o.etapa,prox:o.prox,correo:o.correo.trim()}),'Oportunidad agregada');
 if(t=='opin')guarda(n=>n.opin.push({id:id(),p:o.p,nota:Math.min(10,num(o.nota)),com:o.com.trim(),fecha:hoy()}),'Opinión guardada')});

const st=document.createElement('style');st.textContent=`
.pc-c{border:1.5px solid var(--lin);border-radius:12px;padding:10px;margin:10px 0;min-width:0}.pc-c legend{font-weight:700;padding:0 6px}.pc-i{display:grid;gap:8px;padding:8px 0;border-bottom:1px solid var(--lin);margin-bottom:8px}.pc-i>div{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.pc-i input,.pc-i select{width:100%;min-width:0}.pc-i button{justify-self:start}.pc-t{font-weight:700;font-size:17px;margin:12px 0}
.neg-tabs{display:flex;gap:6px;overflow-x:auto;padding:2px 0 12px;margin-bottom:12px}.neg-tabs button{flex:none}.neg-tabs [aria-selected=true]{background:#e8731f;border-color:#e8731f;color:#1a1410}
.neg-k{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:10px;margin-bottom:12px}html body .neg-k>.card{padding:12px;min-height:0}html body .neg-k .num{font-size:24px;overflow-wrap:anywhere}.neg-k b{font-size:13px}
html body button.neg-acc{display:block;width:100%;text-align:left;border-radius:14px;margin-bottom:8px;border-left:6px solid var(--lin);white-space:normal}.neg-acc b,.neg-acc span{display:block}html body button.neg-acc.p1{border-left-color:#c0392b}html body button.neg-acc.p2{border-left-color:#e8731f}
.neg-g{display:flex;gap:10px;align-items:flex-end;margin-bottom:8px}.neg-g>div{flex:1;text-align:center}.neg-g .b{height:120px;display:flex;align-items:flex-end;justify-content:center;gap:3px;border-bottom:1px solid var(--lin)}.neg-g i{width:40%;max-width:26px;background:#e8731f;border-radius:4px 4px 0 0}.neg-g i.g{background:#7a6e64}
.neg-p>*+*{margin-top:8px}.neg-s{padding:2px 8px;border-radius:99px;color:#fff;background:#c0392b}.neg-s.medio{background:#a85a10}.neg-s.bien{background:#4a6b3a}.neg-p summary{cursor:pointer;font-weight:700;padding:6px 0}
.neg-o,.neg-fila{display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--lin)}.neg-o>span:first-child,.neg-fila>span:first-child{flex:1 1 200px;min-width:0;overflow-wrap:anywhere}.neg-o>span+span,.neg-fila>span+span{display:flex;gap:6px;flex-wrap:wrap}.neg-fila select{width:auto}
.neg-f>*+*{margin-top:10px}.neg-ch{display:flex;gap:8px;align-items:center}.neg-ch input{width:auto}
.neg-in{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:10px}
.neg-pr{margin-bottom:12px}.neg-pf{display:grid;gap:8px;padding:12px 0;border-bottom:1px solid var(--lin)}.neg-pf>div{display:grid;grid-template-columns:1fr 1fr;gap:8px}.neg-pf input{width:100%;min-width:0}.neg-pf button{justify-self:start}
.neg-t{width:100%;border-collapse:collapse;font-size:13px}.neg-t th,.neg-t td{text-align:right;padding:6px 4px;border-bottom:1px solid var(--lin)}.neg-t th:first-child,.neg-t td:first-child{text-align:left}`;
document.head.append(st);
if(location.hash=='#admin')G.pinta();
})();
