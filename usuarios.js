/* Panel «Usuarios y permisos» (Tools → Administrador) y pantalla según el perfil.
   Lo que de verdad protege los datos son las reglas de la base (esquema3.sql); esto ordena la pantalla. */
(()=>{
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const A=()=>window.ACCESO||{rol:'admin'};
/* qué permiso necesita cada pestaña de una parcela */
const DE_TAB={ficha:'ficha',calendario:'ficha',pasos:'ficha',areas:'areas',gestion:'areas',visitas:'visitas',plantas:'plantas',planos:'planos'};
window.PERFIL={
 puede:k=>{const a=A();return a.rol=='admin'||(a.rol=='tecnico'&&!!a.permisos?.[k])},
 soloLectura(p,tab){const a=A();return a.rol=='cliente'||(a.rol=='tecnico'&&!!p&&!this.puede(DE_TAB[tab]))}
};

const PERMISOS=[['visitas','Registrar y editar visitas'],['plantas','Agregar plantas, fotos e identificarlas'],['areas','Editar áreas y gestión'],['ficha','Editar la ficha de la parcela']];
let lista=null,editando=null,aviso='';

const parcelas=()=>Object.entries(window.GEO?.D.portafolios||{});
const nombreP=id=>window.GEO?.D.portafolios[id]?.nombre||'Parcela eliminada';

/* cuenta y clave: la función «crear-usuario» de Supabase crea la cuenta (o cambia la clave) y el
   correo sale del Gmail del administrador por el mismo script (correo.gs) */
const claveNueva=()=>{const l='abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
 return [...crypto.getRandomValues(new Uint32Array(12))].map(n=>l[n%l.length]).join('')};

async function darClave(u){
 const clave=claveNueva();
 const {data,error}=await window.SB.functions.invoke('crear-usuario',{body:{correo:u.correo,clave}});
 if(error||!data?.ok)return 'Guardado, pero no se pudo crear la cuenta: '+(data?.error||'la función «crear-usuario» no respondió')+'. Usa «Enviar clave nueva» para reintentar.';
 return await avisa(u,clave,data.nueva)?(data.nueva?'Cuenta creada':'Clave cambiada')+' y enviada a '+u.correo+'.'
  :'La cuenta quedó lista, pero el correo no salió. Entrégale tú esta clave: '+clave;
}

async function avisa(u,clave,nueva){
 if(!window.CONFIG.correo)return false;
 const texto=['Hola'+(u.nombre?' '+u.nombre.split(/\s+/)[0]:'')+':','',
  nueva?'Se creó tu cuenta en la plataforma GEOTRAZADOS.':'Tienes una clave nueva para la plataforma GEOTRAZADOS.','',
  'Perfil: '+(u.rol=='tecnico'?'Técnico':'Cliente'),
  ...(u.parcelas.length?['Parcelas: '+u.parcelas.map(nombreP).join(', ')]:[]),
  'Dirección: '+location.origin+location.pathname,
  'Usuario: '+u.correo,
  'Clave: '+clave,'',
  'Te recomendamos cambiarla al entrar, al final de la página, en «Crear o cambiar clave», y luego borrar este correo.',
  '','Saludos,','GEOTRAZADOS','Del terreno a la solución.'].join('\n');
 try{const s=(await window.SB.auth.getSession()).data.session;
  const r=await (await fetch(window.CONFIG.correo,{method:'POST',body:JSON.stringify({to:[u.correo],subject:nueva?'Tu cuenta en la plataforma GEOTRAZADOS':'Tu clave nueva de GEOTRAZADOS',body:texto,token:s?.access_token})})).json();
  return !!r.ok}catch(e){return false}
}

/* mensaje para WhatsApp: sin la clave, que ya va en el correo */
const mensaje=u=>['Hola'+(u.nombre?' '+u.nombre.split(/\s+/)[0]:'')+' 👋','',
 'Te creamos una cuenta en la plataforma *GEOTRAZADOS*.','',
 '🔗 '+location.origin+location.pathname,
 '👤 Usuario: '+u.correo,'',
 'La clave te llegó a ese correo (revisa también Spam). Al entrar puedes cambiarla al final de la página.','',
 'GEOTRAZADOS · Del terreno a la solución.'].join('\n');

async function trae(){const {data,error}=await window.SB.from('miembros').select('*').order('correo');
 lista=error?[]:data;aviso=error?'Falta activar los perfiles en la base de datos.':aviso;pinta(true)}

function formulario(u){
 const m=u||{rol:'cliente',parcelas:[],permisos:{},activo:true};
 return `<form class="card" id="u-form" style="margin-top:14px;display:grid;gap:12px">
 <h3>${u?'Cambiar privilegios':'Nuevo usuario'}</h3>
 <label class="peq">Correo<input type="email" name="correo" required value="${esc(m.correo)}" ${u?'readonly':''} autocomplete="off"></label>
 <label class="peq">Nombre<input name="nombre" value="${esc(m.nombre)}" autocomplete="off"></label>
 <label class="peq">Perfil<select name="rol"><option value="cliente" ${m.rol=='cliente'?'selected':''}>Cliente: solo ver</option><option value="tecnico" ${m.rol=='tecnico'?'selected':''}>Técnico: ver y trabajar en terreno</option></select></label>
 <fieldset style="border:0;padding:0;margin:0"><legend class="peq"><b>Parcelas</b></legend>${parcelas().map(([id,o])=>`<label style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" name="parcela" value="${esc(id)}" ${m.parcelas.includes(id)?'checked':''} style="width:auto"> ${esc(o.nombre)}</label>`).join('')}</fieldset>
 <fieldset id="u-perm" ${m.rol=='tecnico'?'':'hidden'} style="border:0;padding:0;margin:0"><legend class="peq"><b>Puede además de ver</b></legend>${PERMISOS.map(([k,n])=>`<label style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" name="permiso" value="${k}" ${(u?m.permisos[k]:k!='ficha')?'checked':''} style="width:auto"> ${n}</label>`).join('')}</fieldset>
 <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="activo" ${m.activo?'checked':''} style="width:auto"> Cuenta activa</label>
 <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="avisar" ${u?'':'checked'} style="width:auto"> ${u?'Enviarle una clave nueva por correo':'Crear su cuenta y enviarle la clave por correo'}</label>
 <div class="fila"><button class="pri">Guardar</button><button type="button" data-u="cancelar">Cancelar</button></div></form>`}

function pinta(forzar){
 const v=document.querySelector('#vista');
 if(location.hash!='#admin'||A().rol!='admin'||!v)return;
 let s=v.querySelector('#usuarios');if(s&&!forzar)return;
 if(!s){s=document.createElement('section');s.id='usuarios';v.prepend(s)}
 if(lista===null){s.innerHTML='<div class="sec"><h2>Usuarios y permisos</h2></div><p class="mut">Cargando…</p>';trae();return}
 s.innerHTML=`<div class="sec"><h2>Usuarios y permisos</h2>${editando===null?'<button class="pri" data-u="nuevo">Agregar usuario</button>':''}</div>
 ${aviso?`<p role="status" style="margin-bottom:10px">${esc(aviso)}</p>`:''}
 ${editando===null?(lista.length?lista.map(u=>`<div class="paso" style="margin-top:10px"><div><b>${esc(u.nombre||u.correo)}</b> · ${u.rol=='tecnico'?'Técnico':'Cliente'}${u.activo?'':' · desactivado'}<p class="peq mut">${esc(u.correo)} · ${u.parcelas.map(nombreP).map(esc).join(', ')||'sin parcelas'}</p></div><div class="fila"><button data-u="editar" data-c="" data-id="${esc(u.correo)}">Cambiar</button><button data-u="wsp" data-id="${esc(u.correo)}">Copiar WhatsApp</button><button data-u="aviso" data-id="${esc(u.correo)}">Enviar clave nueva</button><button data-u="quitar" data-id="${esc(u.correo)}">Quitar</button></div></div>`).join(''):'<p class="mut">Todavía no hay usuarios además de ti.</p>'):formulario(lista.find(u=>u.correo==editando))}
 <p class="peq mut" style="margin-top:12px">Aquí se define qué puede ver y hacer cada correo. Al agregar a alguien se crea su cuenta y le llega la clave por correo. «Quitar» le corta el acceso a los datos.</p>`;
}

document.addEventListener('click',async e=>{const b=e.target.closest('[data-u]');if(!b)return;const a=b.dataset.u;aviso='';
 if(a=='nuevo')editando='';
 if(a=='editar')editando=b.dataset.id;
 if(a=='cancelar')editando=null;
 if(a=='aviso'){if(b.textContent!='Confirmar'){b.textContent='Confirmar';return}
  const u=lista.find(x=>x.correo==b.dataset.id);b.disabled=true;b.textContent='Enviando…';aviso=await darClave(u)}
 if(a=='wsp'){const t=mensaje(lista.find(x=>x.correo==b.dataset.id));
  try{await navigator.clipboard.writeText(t);aviso='Mensaje copiado. Pégalo en el chat de WhatsApp.'}catch(x){prompt('Copia el mensaje:',t)}}
 if(a=='quitar'){if(b.textContent!='Confirmar'){b.textContent='Confirmar';return}
  const {error}=await window.SB.from('miembros').delete().eq('correo',b.dataset.id);aviso=error?'No se pudo quitar.':'Usuario sin acceso.';return trae()}
 pinta(true)});
document.addEventListener('change',e=>{if(e.target.closest('#u-form')&&e.target.name=='rol')document.querySelector('#u-perm').hidden=e.target.value!='tecnico'});
document.addEventListener('submit',async e=>{if(e.target.id!='u-form')return;e.preventDefault();const f=e.target,d=new FormData(f);
 const u={correo:String(d.get('correo')).trim().toLowerCase(),nombre:String(d.get('nombre')).trim(),rol:d.get('rol'),parcelas:d.getAll('parcela'),
  permisos:d.get('rol')=='tecnico'?Object.fromEntries(d.getAll('permiso').map(k=>[k,true])):{},activo:!!d.get('activo')};
 const {error}=await window.SB.from('miembros').upsert(u);
 if(error){aviso='No se pudo guardar: '+error.message;return pinta(true)}
 aviso='Guardado.';
 if(d.get('avisar')&&u.activo){f.querySelector('.pri').disabled=true;aviso=await darClave(u)}
 editando=null;trae()});

/* lo que no corresponde a cada perfil no se muestra */
const oculta={
 comun:'a[href="#clientes"],[data-a=nuevo],[data-a=borrap],[data-a=eliminarp],[data-a=archivar],[data-a=restaurar],[data-a=borrarea],[data-a=borrav],[data-a=borrapl],#cuenta label',
 cliente:'.modo,[data-a=visita],[data-a=editar],[data-a=reident],[data-a=ident],[data-a=nplanta],[data-a=eligep],[data-a=asignar],#asigna,[data-a=nplano],[data-a=abrepl],label:has([data-cf]),[data-f=coord] button'
};
window.PERFIL.aplica=()=>{const a=A();if(a.rol=='admin')return;
 const x=[oculta.comun];if(a.rol=='cliente')x.push(oculta.cliente);
 else{if(!a.permisos?.visitas)x.push('[data-a=visita]');if(!a.permisos?.plantas)x.push('[data-a=reident],[data-a=ident],[data-a=nplanta],[data-a=eligep],[data-a=asignar],#asigna,label:has([data-cf])')}
 const c=document.createElement('style');c.textContent=x.join(',')+'{display:none!important}';document.head.append(c)};
const vigila=()=>{if(A().rol!='admin'&&/^#(clientes|admin)$/.test(location.hash))location.hash='';if(location.hash!='#admin'){editando=null;lista=null;aviso=''}else pinta()};
addEventListener('hashchange',vigila);
document.addEventListener('DOMContentLoaded',()=>{const v=document.querySelector('#vista');if(v)new MutationObserver(()=>pinta()).observe(v,{childList:true})});
})();
