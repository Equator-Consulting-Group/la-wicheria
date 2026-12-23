(function(){
'use strict';
const {config:C, today,addDays,price,validate,states,status,conflict,cash,formatDate,message,start}=Wich;
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const esc=s=>String(s??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const ico=n=>`<svg class="i" aria-hidden="true"><use href="#${n}"/></svg>`;
const btn=(text,act,style='red',attrs='')=>`<button type="button" class="btn ${style}" data-do="${act}" ${attrs}>${text}</button>`;
const options=(arr,selected)=>arr.map(v=>`<option ${String(selected)===String(v)?'selected':''} value="${esc(v)}">${esc(v)}</option>`).join('');
const info=()=>'<div class="warn" role="alert" id="warn" hidden></div>';
const modal=$('#modal');
const origin=new URLSearchParams(location.search).get('origen');
const channel=({instagram:'Instagram',tiktok:'TikTok',carrito:'QR del carrito',referido:'Referido'})[origin];
let busy=false,slide=0,selected=0,timer,view='',draft=null,step=1,current=null,back='mine',isAdmin=false;
let filter='all',query='',datePick='',month=today().slice(0,7),layout='list';
const offline=location.protocol==='file:'||document.documentElement.hasAttribute('data-preview')||document.documentElement.hasAttribute('data-static');
let me=null,rows=offline?Wich.examples():[],slots=[],version=0,activation='',adminMembers=[];
const read=()=>rows,canManage=()=>me?.role==='admin',staff=()=>canManage()||me?.role==='coordinator';
const roles={client:'Cliente',admin:'Administrador',coordinator:'Coordinador'};
const occupancy=()=>staff()?rows:slots.map((slot,i)=>({...slot,id:'busy-'+i,status:'confirmed'}));
function labelAccount(){
 const label=offline?'Ver agenda':staff()?'Mi carrito':me?'Mi cuenta':rows.length?'Mis eventos':'Mi cuenta';
 if(offline)$('#account use').setAttribute('href','#cal');
 $('#account span').textContent=label;$('#account').setAttribute('aria-label',label);
}
async function api(route='state',body){
 if(offline)throw Error('Usa la aplicación del ZIP para guardar cambios.');
 const n=++version;
 let res,json;
 try{
  res=await fetch('/api/'+route,{method:body?'POST':'GET',cache:'no-store',headers:body?{'Content-Type':'application/json','X-Wicheria':'1'}:{},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(14000)});
  json=await res.json();
 }catch{throw Error('No se pudo conectar al servidor. Comprueba que la aplicación siga abierta.')}
 if(n!==version)return null;
 if(!res.ok)throw Error(json.error||'No se pudo completar la operación.');
 const prev=me?.username,hadGuest=!me&&rows.length>0;
 me=json.me;rows=json.rows;slots=json.slots;labelAccount();
 if(route==='state'&&modal.open&&(prev!==me?.username||hadGuest&&!rows.length)){
  modal.close();toast('La sesión cambió. Abre tu cuenta de nuevo.');adminMembers=[];draft=null;current=null;return null;
 }
 return json;
}
async function submit(route,body,next){
 if(busy)return;
 busy=true;const origin=view;
 modal.setAttribute('aria-busy','true');
 try{
  const data=await api(route,body);
  if(data&&view===origin)next(data);
 }catch(e){
  if(view!==origin)return;
  if(['request','update','team'].includes(route)){
   try{const result=await api();if(!result)return;if(route==='update')detail();if(view==='quote'&&step===1)recalc()}catch{}
  }
  error(e.message);
 }finally{busy=false;modal.removeAttribute('aria-busy')}
}
function openAccount(teamOnly=false){
 if(offline)return admin(true);
 submit('state',undefined,()=>account(teamOnly));
}
function account(teamOnly=false){
 if(staff())return admin(true);
 if(teamOnly)return auth('login',true);
 if(me||rows.length)return myEvents();
 auth();
}
function auth(mode='login',teamOnly=false){
 const reg=mode==='register',activate=mode==='activate',changePass=mode==='password',signin=mode==='login';
 const header=reg?'Crea tu cuenta':activate?'Activa tu acceso':changePass?'Nueva contraseña':teamOnly?'Acceso del equipo':'Inicia sesión';
 const sub=reg?'Conserva tus solicitudes y revísalas desde tu cuenta.':activate?'Define tu contraseña para entrar al panel. El administrador usa el nombre de usuario admin.':changePass?'Este cambio cerrará tus otras sesiones.':teamOnly?'Usa tu cuenta de administrador o coordinador.':'Consulta tus eventos guardados o entra al panel del equipo.';
 const passwd=`<label>${signin?'Contraseña':'Nueva contraseña'}<input type="password" name="password" required autocomplete="${signin?'current':'new'}-password" minlength="12" maxlength="128" placeholder="Mínimo 12 caracteres"></label>`;
 page('auth',header,`<p class="sub">${sub}</p><form class="account-form" id="authForm">
 ${reg||activate?'<label>Nombre<input name="name" autocomplete="name" minlength="2" maxlength="60" required></label>':''}
 ${reg||signin?'<label>Usuario<input name="username" autocapitalize="none" spellcheck="false" autocomplete="username" minlength="3" maxlength="32" required placeholder="Nombre de usuario"></label>':''}
 ${changePass?'<label>Contraseña actual<input type="password" name="current" autocomplete="current-password" required></label>':''}
 ${passwd}
 ${!signin?'<label>Repite la contraseña<input type="password" name="repeat" autocomplete="new-password" maxlength="128" required></label>':''}
 ${!me&&rows.length&&!teamOnly&&(reg||signin)?'<p class="notice">Tus solicitudes de invitado se vincularán a la cuenta de cliente que abras.</p>':''}
 ${info()}<button type="submit" class="btn red">${reg?'Crear cuenta':activate?'Activar acceso':changePass?'Guardar contraseña':'Entrar'}</button>
 </form>
 ${teamOnly?'':signin?'<button class="link swap" data-do="register">Crear cuenta de cliente</button>':reg?'<button class="link swap" data-do="login">Ya tengo cuenta</button>':''}`,teamOnly||activate?'La Wichería · Equipo':'La Wichería · Mi cuenta','auth');
 $('#authForm').onsubmit=ev=>{
  ev.preventDefault();const data=Object.fromEntries(new FormData(ev.target));
  if(!signin&&data.repeat!==data.password)return error('Las contraseñas deben coincidir.');
  delete data.repeat;if(activate)data.code=activation;
  submit(mode,data,()=>{activation='';account()});
 };
}
function accessTools(){
 return `<div class="tools account-tools">${me?'<button class="link" data-do="password">Cambiar contraseña</button>':'<button class="link" data-do="register">Crear cuenta</button><button class="link" data-do="login">Iniciar sesión</button>'}<button class="link" data-do="logout">${me?'Cerrar sesión':'Salir como invitado'}</button></div>`;
}
function teamPage(code='',username=''){
 if(!canManage())return account(true);
 const link=code?location.origin+'/#activar='+code:'';
 page('team','Accesos del equipo',`<p class="sub">Los coordinadores pueden crear, apartar y reprogramar eventos. Solo tú administras cuentas, costos y pagos simulados.</p>
 ${code?`<div class="invite"><strong>Acceso para ${esc(username)}</strong><p>Enlace privado de un solo uso. Vence en una hora. Ábrelo en otro perfil del mismo equipo.</p><input aria-label="Enlace de activación" readonly id="inviteURL" value="${esc(link)}"><button class="link" data-do="copyInvite">Copiar enlace</button></div>`:''}
 <form id="memberForm"><div class="fields"><label>Nombre<input required name="name" minlength="2" maxlength="60" autocomplete="off"></label><label>Usuario<input required name="username" minlength="3" maxlength="32" autocapitalize="none" spellcheck="false" autocomplete="off"></label></div>
 <div class="formFoot"><button class="btn red">Invitar a coordinador</button></div></form>${info()}
 <div class="members">${adminMembers.map(m=>`<div class="member"><span><b>${esc(m.name)}</b><small>${esc(m.username)} · ${!m.enabled?'Sin acceso':m.active?'Activo':'Pendiente de activación'}</small></span><div><button class="link" data-member="${esc(m.username)}" data-op="reset">${m.enabled?'Renovar acceso':'Reactivar'}</button>${m.enabled?`<button class="link" data-member="${esc(m.username)}" data-op="disable">Desactivar</button>`:''}</div></div>`).join('')||'<p class="empty">Todavía no hay coordinadores.</p>'}</div>
 <div class="tools"><button class="link" data-do="admin">Volver a la agenda</button></div>`,'Administración · '+esc(me.name),'wideDialog');
 $('#memberForm').onsubmit=e=>{e.preventDefault();teamAction('create',Object.fromEntries(new FormData(e.target)))};
}
function teamAction(op='list',user={}){
 submit('team',{op,...user},data=>{adminMembers=data.members;teamPage(data.invitation,user.username)});
}
function userPrompt(op,username){
 const remove=op==='disable';
 page('member',remove?'¿Desactivar acceso?':'¿Renovar acceso?',`<p class="notice">Se cerrarán las sesiones de ${esc(username)}. ${remove?'La cuenta quedará desactivada.':'La contraseña anterior dejará de funcionar. Entrega el nuevo enlace en privado.'}</p>${info()}<div class="formFoot">${btn('Volver','team','soft')}<button class="btn red" id="goMember">Confirmar</button></div>`);
 $('#goMember').onclick=()=>teamAction(op,{username});
}
function finishSession(){
 submit('logout',{},()=>{adminMembers=[];draft=null;current=null;query='';modal.close();toast('Sesión cerrada.')});
}
function refreshSoon(){
 if(busy||offline||document.hidden)return;
 api().then(d=>{
  if(!d)return;
  if(view==='admin'&&staff()&&!$('#results :focus-visible')){
   const expanded=$('#performance')?.open;renderRows();
   if(expanded&&$('#performance'))$('#performance').open=true;
  }
  if(view==='mine'&&!staff()&&!$('#mineList :focus'))$('#mineList').innerHTML=rowsHTML([...rows],false);
  if(view==='detail'&&(!currentItem()||modal.dataset.revision!==String(currentItem().rev)||!$('.badge.'+status(currentItem()))))detail();
  if(view==='quote'&&step===1&&document.activeElement?.id!=='hour')recalc();
  if($('#warn')?.dataset.connection) silent();
 }).catch(()=>{if(['admin','mine','detail'].includes(view)){error('Se perdió la conexión. Reintentaremos la sincronización.');if($('#warn'))$('#warn').dataset.connection='1'}});
}
function toast(s){const t=$('#note');t.textContent=s;t.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>t.classList.remove('show'),4000)}
function error(s){
  const el=$('#warn');if(!el){toast(s);return}
  delete el.dataset.connection;el.textContent=s;el.hidden=false;el.scrollIntoView({block:'nearest'});
}
function silent(){if($('#warn'))$('#warn').hidden=true}
const shortDate=d=>new Date(d+'T12:00Z').toLocaleDateString('es-EC',{day:'numeric',month:'short',timeZone:'America/Guayaquil'});
const stamp=n=>new Date(n).toLocaleString('es-EC',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'America/Guayaquil'});
function page(route,title,body,top='La Wichería · Demo',size=''){
  view=route;modal.className=size;
  modal.innerHTML=`<div class="dialogHead"><div class="eyebrow">${top}</div><button aria-label="Cerrar" class="circle" data-do="close">${ico('close')}</button></div><div class="inner"><h2 id="modalTitle" tabindex="-1">${title}</h2>${body}</div>`;
  if(!modal.open){modal.showModal();document.body.classList.add('locked')}
  modal.scrollTop=0;$('#modalTitle').focus({preventScroll:true});
}
function hideNav(){ $('#nav').classList.remove('open');$('#hamb').setAttribute('aria-expanded','false');$('#hamb').setAttribute('aria-label','Abrir menú') }
$('#hamb').onclick=()=>{
  if($('#nav').classList.contains('open'))return hideNav();
  $('#nav').classList.add('open');$('#hamb').setAttribute('aria-expanded','true');$('#hamb').setAttribute('aria-label','Cerrar menú');
};
document.addEventListener('keydown',e=>{if(e.key==='Escape')hideNav()});
modal.addEventListener('close',()=>{if(modal.open)return;document.body.classList.remove('locked');view='';modal.replaceChildren();draft=null});
modal.addEventListener('click',e=>{if(e.target===modal){const {x,y,width,height}=modal.getBoundingClientRect();if(e.clientX<x||e.clientX>x+width||e.clientY<y||e.clientY>y+height)modal.close()}});

const heroVideo=$('.hero-video'),videoToggle=$('#videoToggle');
function setVideo(play){
  if(!heroVideo)return;
  if(play)heroVideo.play().catch(()=>{});else heroVideo.pause();
  videoToggle.setAttribute('aria-pressed',String(!play));videoToggle.querySelector('span').textContent=play?'Pausar video':'Reproducir video';
}
if(heroVideo){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){heroVideo.removeAttribute('autoplay');setVideo(false)}
  videoToggle.onclick=()=>setVideo(heroVideo.paused);
}
$('#flavors').innerHTML=C.flavors.map((f,i)=>`<button aria-expanded="${i===0}" data-flavor="${i}" aria-controls="desc${i}">${f.name}${ico('plus')}</button><p id="desc${i}" ${i?'hidden':''}>${f.desc}</p>`).join('');
$$('[data-flavor]').forEach((b,i)=>b.onclick=()=>{
  if(selected===i&&b.getAttribute('aria-expanded')==='true'){b.setAttribute('aria-expanded','false');$('#desc'+i).hidden=true;return}
  selected=i;$$('[data-flavor]').forEach((a,j)=>{a.setAttribute('aria-expanded',i===j);$('#desc'+j).hidden=i!==j});
  const pic=$('#dish');pic.className='dish d'+i;pic.setAttribute('aria-label','Tacos de '+C.flavors[i].name);
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)pic.animate([{opacity:.7},{opacity:1}],{duration:280});
});
function begin(flavor=null,admin=false){
  isAdmin=admin||staff();step=1;
  draft={date:'',hour:18,guests:30,type:C.types[0],zone:Object.keys(C.zones)[0],pack:0,tacos:flavor===null?[0,1]:[flavor],name:'',phone:'',note:'',source:admin?'Equipo':typeof channel==='string'?channel:'Web'};
  wizard();refreshSoon();
}
function keep(){
  const form=$('#quoteForm');if(!form)return;
  const data=new FormData(form);
  for(const k of ['date','hour','guests','type','zone','pack','name','phone','note']){
    if(data.has(k))draft[k]=['guests','hour','pack'].includes(k)?+data.get(k):data.get(k);
  }
  if(step===2)draft.tacos=data.getAll('tacos').map(Number);
}
function hours(){
  const events=occupancy();
  return '<option value="" disabled '+(!draft.hour?'selected':'')+'>Elige hora</option>'+C.hours.map(h=>{
    const busy=draft.date&&conflict({...draft,hour:h},events);
    return `<option value="${h}" ${busy?'disabled':''} ${draft.hour===h?'selected':''}>${h}:00${busy?' · Ocupado':''}</option>`;
  }).join('');
}
function totals(q,full=false){
  return `<dl class="totals">${full?`<div><dt>${q.guests} personas × ${cash(q.unit)}</dt><dd>${cash(q.food)}</dd></div><div><dt>Traslado</dt><dd>${q.delivery?cash(q.delivery):'Incluido'}</dd></div>`:''}
  <div class="total"><dt>Total estimado</dt><dd>${cash(q.total)}</dd></div><div><dt>Anticipo (${C.deposit} %)</dt><dd>${cash(q.deposit)}</dd></div></dl>`;
}
function recalc(){
  keep();
  if(step===1){
    const el=$('#hour');el.innerHTML=hours();
    if(!draft.hour||conflict(draft,occupancy())){el.value='';draft.hour=0;}
  }
  const ok=draft.guests>=C.min&&draft.guests<=C.max&&Number.isInteger(draft.guests)&&draft.tacos.length;
  $('#sum').innerHTML=ok?totals({...draft,...price(draft)},step>1):'<p class="sub">Ajusta la selección para ver tu estimado.</p>';
  if(step===2){
    $('#count').textContent=draft.tacos.length+' de 3';
    $$('input[name="tacos"]').forEach(el=>{el.disabled=!el.checked&&draft.tacos.length>=3});
  }
}
function wizard(){
  let content='';
  if(step===1){
    content=`<div class="fields">
      <label>Fecha<input name="date" required type="date" min="${addDays(today(),1)}" max="${addDays(today(),365)}" value="${draft.date}"></label>
      <label>Hora de servicio<select required id="hour" name="hour">${hours()}</select></label>
      <label>Invitados<div class="counter"><button type="button" aria-label="Quitar invitados" data-do="less">−</button><input name="guests" required aria-label="Número de invitados" type="number" min="${C.min}" max="${C.max}" value="${draft.guests}"><button type="button" aria-label="Añadir invitados" data-do="more">+</button></div></label>
      <label>Celebración<select name="type">${options(C.types,draft.type)}</select></label>
      <label class="wide">Sector<select name="zone">${options(Object.keys(C.zones),draft.zone)}</select></label></div>
      <p class="sub">De ${C.min} a ${C.max} personas. Para otros grupos o sectores, <button class="link" type="button" data-do="ask">consúltanos</button>.</p>`;
  }else if(step===2){
    content=`<fieldset><legend>Tacos por persona</legend><div class="packs">${C.options.map((p,i)=>`<label><input type="radio" name="pack" value="${i}" ${i===draft.pack?'checked':''}><span>${p.label}<small>${cash(p.rate)}</small></span></label>`).join('')}</div></fieldset>
    <fieldset><legend>Combina hasta tres sabores <span id="count"></span></legend><div class="checks">${C.flavors.map((f,i)=>`<label><input type="checkbox" name="tacos" value="${i}" ${draft.tacos.includes(i)?'checked':''}><span class="thumb d${i}"></span><span>${f.name}${f.extra?`<small>+${cash(f.extra)} por persona</small>`:''}</span></label>`).join('')}</div></fieldset>`;
  }else{
    content=`<div class="summary">${summary(draft)}<button class="link" type="button" data-do="edit">Editar evento</button></div>
    <div class="fields"><label>Nombre<input required name="name" minlength="2" maxlength="60" autocomplete="off" placeholder="Tu nombre" value="${esc(draft.name)}"></label><label>WhatsApp<input required type="tel" maxlength="22" name="phone" placeholder="09 0000 0000" autocomplete="off" value="${esc(draft.phone)}"></label>
    <label class="wide">Notas del evento (opcional)<textarea name="note" maxlength="350" rows="2" placeholder="Detalles del acceso, preferencias…">${esc(draft.note)}</textarea></label></div>
    <p class="sub">Usa datos ficticios. La solicitud se guarda en el servidor local. El equipo revisará la fecha antes de apartar el horario.</p>`;
  }
  page('quote',['Cuéntanos tu plan','Arma tu taquiza','Revisa tu solicitud'][step-1],`
  <div class="progress"><i style="width:${step*100/3}%"></i></div>
  <p class="notice">${offline?'Vista sin servidor · Estimación de prueba en USD.':'Precios de prueba en USD · Hora de Quito.'}</p>
  <form id="quoteForm">${content}<div id="sum" aria-live="polite"></div>${info()}
  <div class="formFoot">${step>1?btn('Atrás','prev','soft'):isAdmin?btn('Panel','admin','soft'):''}<button class="btn red" type="submit">${['Elegir tacos',offline?'Ver resumen':'Continuar','Guardar solicitud'][step-1]}</button></div></form>`,`Cotizar mi evento · Paso ${step} de 3`);
  recalc();
  $('#quoteForm').addEventListener('input',()=>{silent();recalc()});
  $('#quoteForm').onsubmit=e=>{
    e.preventDefault();keep();
    const msg=validate(step===1&&!draft.tacos.length?{...draft,tacos:[0]}:draft,occupancy());if(msg){error(msg);return}
    if(step===2&&offline){
      const q={...draft,...price(draft)};
      page('sample','Tu estimado','<div class="summary">'+summary(q)+'</div>'+totals(q,true)+'<p class="notice">Vista sin servidor. Para guardar la solicitud y consultar la disponibilidad, abre la aplicación del ZIP.</p><div class="formFoot">'+btn('Editar','resume','soft')+btn('Listo','close')+'</div>','La Wichería · Vista de diseño');
      return;
    }
    if(step<3){step++;wizard();return}
    submit('request',{...draft,fromTeam:staff(),account:me?.username},data=>{
      current=data.created;back=staff()?'admin':'mine';detail(true);
    });
  };
}
function summary(e){
  if(e.quoteV4)return `<div><strong>${esc(e.packLabel)} · ${e.guests} invitados</strong><p>${formatDate(e.date)} · ${e.hour}:00 · ${esc(e.zone)}</p><p>${e.flavors.map(esc).join(', ')} · Entradas: ${e.sides.map(esc).join(', ')||'Ninguna'}</p><p>${e.festive?'Fecha especial':'Fecha regular'} · Precio de referencia</p></div>`;
  return `<div><strong>${esc(e.type)} · ${e.guests} personas</strong><p>${formatDate(e.date)} · ${e.hour}:00 · ${esc(e.zone)}</p><p>${e.packLabel||C.options[e.pack].label} por persona · ${(e.flavors||e.tacos.map(i=>C.flavors[i].name)).map(esc).join(', ')}</p></div>`;
}
function chat(body,returnTo){
  const text=body||'¡Hola, La Wichería! Quisiera información sobre el carrito de tacos para un evento en Quito.';
  page('wa','Hablemos por WhatsApp',`<p class="notice">Revisa o edita tu mensaje. Tú decides cuándo abrir WhatsApp y enviarlo.</p><label>Tu mensaje<textarea id="chat" rows="${body?7:4}" maxlength="1000">${esc(text)}</textarea></label><p class="sub">Se abre el WhatsApp de La Wichería (098 827 4817).</p>
  <div class="formFoot">${btn('Volver',returnTo,'soft')}<a class="btn red" id="send" target="_blank" rel="noopener noreferrer">${ico('wa')}Abrir WhatsApp</a></div>`);
  const sync=()=>$('#send').href='https://wa.me/'+C.whatsapp+'?text='+encodeURIComponent($('#chat').value);
  $('#chat').oninput=sync;sync();
}

const badge=e=>`<span class="badge ${status(e)}">${states[status(e)]}</span>`;
const currentItem=()=>read().find(e=>e.id===current);
function rowsHTML(rows,admin){
  return rows.length?`<div class="records">${rows.sort((a,b)=>start(a)-start(b)).map(e=>`<button class="record" data-record="${e.id}"><span class="when">${shortDate(e.date)}<small>${e.hour}:00</small></span><span class="who">${esc(admin?e.name:e.type)}<small>${admin?esc(e.type)+' · ':''}${e.guests} invitados · ${esc(e.zone)}</small></span>${badge(e)}<span class="amount">${e.quoteV4?'Por confirmar':cash(e.total)}</span>${ico('right')}</button>`).join('')}</div>`:'<p class="empty">No hay eventos para mostrar.</p>';
}
function myEvents(){
 if(staff())return admin();
 back='mine';
 page('mine','Mis eventos','<p class="sub">'+(me?esc(me.name)+' · '+esc(me.username):'Acceso de invitado durante 12 horas. Crea una cuenta para conservar el acceso.')+'</p><div id="mineList">'+rowsHTML([...read()],false)+'</div>'+info()+'<div class="formFoot">'+btn('Nueva cotización','quote')+'</div>'+accessTools(),'La Wichería · '+(me?'Cuenta privada':'Invitado'),'wideDialog');
}
const fmtMonth=s=>new Date(s+'-01T12:00Z').toLocaleDateString('es-EC',{month:'long',year:'numeric',timeZone:'America/Guayaquil'});
function calendar(rows){
  const first=month+'-01',offset=(new Date(first+'T12:00Z').getUTCDay()+6)%7;
  let cells='<span></span>'.repeat(offset);
  for(let d=first;d.startsWith(month);d=addDays(d,1)){
    const rr=rows.filter(e=>e.date===d);
    cells+=`<button data-day="${d}" class="${datePick===d?'picked':''} ${d===today()?'today':''}" aria-label="${formatDate(d)}, ${rr.length} ${rr.length===1?"evento":"eventos"}" aria-pressed="${datePick===d}">${Number(d.slice(-2))}<small>${rr.length?rr.length+' ev.':''}</small></button>`;
  }
  return `<div class="month"><button data-month="-1" class="circle" aria-label="Mes anterior">${ico('left')}</button><strong>${fmtMonth(month)}</strong><button data-month="1" class="circle" aria-label="Mes siguiente">${ico('right')}</button></div><div class="calgrid">${['Lu','Ma','Mi','Ju','Vi','Sá','Do'].map(n=>`<b>${n}</b>`).join('')}${cells}</div>`;
}
function renderRows(){
  const all=read().filter(e=>(filter==='all'||status(e)===filter)&&[e.name,e.type,e.zone,e.id,e.phone,e.source].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const cal=layout==='calendar',list=cal?all.filter(e=>datePick?e.date===datePick:e.date.startsWith(month)):all;
  const booked=list.filter(e=>status(e)==='confirmed'),sum=k=>booked.reduce((n,e)=>n+e[k],0),paid=sum('paid');
  const pending=list.filter(e=>status(e)==='new').length;
  $('#results').innerHTML=`<div class="numbers">
  <div>Por revisar<b>${pending}</b></div><div>Confirmadas<b>${booked.length} de ${list.length}</b></div>
  ${canManage()||offline?`<div>Cobrado<b>${cash(paid)}</b></div><div>Por cobrar<b>${cash(sum('total')-paid)}</b></div>`:`<div>Invitados confirmados<b>${sum('guests')}</b></div>`}
  </div><div class="${cal?'calLayout':''}">
  ${cal?'<section>'+calendar(all)+'</section>':''}
  <section><div class="tools"><strong>${cal?(datePick?formatDate(datePick):fmtMonth(month)):'Eventos'} (${list.length})</strong>${datePick&&cal?'<button class="link" data-do="clearDay">Ver mes</button>':''}</div>
  ${rowsHTML(list,true)}
  ${!rows.length?`<div class="first"><p>Aquí verás las solicitudes de la web y las que guarde tu equipo.</p>${canManage()?btn('Cargar tres ejemplos','examples','soft'):''}</div>`:''}
  </section></div>
  ${canManage()||offline?metrics(list):''}`;
}
function admin(reset=false){
  if(!staff()&&!offline)return account(true);
  back='admin';
  if(reset){layout='list';query='';filter='all';datePick='';month=offline?rows[0].date.slice(0,7):today().slice(0,7)}
  const bar=offline?`<div class="tools userbar">Tres eventos de ejemplo · Solo lectura. Abre la aplicación del ZIP para usar las cuentas privadas.</div>`:
  `<div class="tools userbar"><span>${esc(me.name)} · ${roles[me.role]}</span><div>${canManage()?btn(ico('team')+'Equipo','team','soft'):''}${btn('Nuevo evento','new','red')}</div></div>`;
  const tools=offline?'':`<div class="tools export">${canManage()?'<button class="link" data-do="csv">Exportar todo a CSV</button>':''}${canManage()&&rows.some(e=>e.example)?'<button class="link" data-do="removeExamples">Quitar ejemplos</button>':''}<button class="link" data-do="sync">Actualizar</button></div>${accessTools()}`;
  page('admin','Agenda de eventos',`${bar}
  <div class="filters"><div class="tabs">${['list','calendar'].map((k,i)=>`<button data-layout="${k}" aria-pressed="${layout===k}">${['Lista','Calendario'][i]}</button>`).join('')}</div>
  <input id="query" aria-label="Buscar evento" type="search" placeholder="Buscar evento" value="${esc(query)}"><select id="filter" aria-label="Filtrar por estado"><option value="all">Todos los estados</option>${Object.entries(states).map(([k,v])=>`<option value="${k}" ${filter===k?'selected':''}>${v}</option>`).join('')}</select></div>
  ${info()}<div id="results"></div>${tools}`,'La Wichería · Equipo · Pagos simulados','panel');
  renderRows();
  $('#query').oninput=e=>{query=e.target.value;renderRows()};
  $('#filter').onchange=e=>{filter=e.target.value;renderRows()};
}
function sampleDetail(e){
 page('sample',esc(e.name),`<div class="tools">${badge(e)}<span>${esc(e.source)}</span></div><div class="summary">${summary(e)}</div>${totals(e,true)}<p class="notice">Ejemplo de lectura. Los cambios y los accesos del equipo están en la aplicación local.</p><div class="formFoot">${btn('Volver a la agenda','admin')}</div>`,'La Wichería · Agenda de prueba');
}
function detail(fresh=false){
  const e=currentItem();if(!e)return back==='admin'?admin():myEvents();
  if(offline)return sampleDetail(e);
  const adminView=staff()&&back==='admin',st=status(e),past=start(e)<=Date.now(),overlap=conflict(e,occupancy());
  let description=({
    new:overlap?'Otra reserva ocupa este horario. Acuerda una nueva fecha.':past?'El horario solicitado ya pasó.':'La fecha sigue pendiente. El equipo debe revisar el horario antes de solicitar el anticipo.',
    held:'Horario apartado hasta el '+stamp(e.expires)+' (Quito). Falta el anticipo para confirmar.',
    expired:'El apartado venció. El horario vuelve a estar disponible si no hay otra reserva.',
    confirmed:e.quoteV4?'Reserva confirmada manualmente. El pago se acuerda por WhatsApp.':'Reserva de prueba confirmada. No se realizó ningún cobro real.',
    lost:'Esta solicitud se descartó. El horario no está bloqueado.',cancelled:'Evento cancelado. Se simuló la devolución y se liberó el horario.'
  })[st];
  let acts='';
  if(adminView){
    if(['new','expired'].includes(st)&&!overlap&&!past)acts+=btn('Apartar horario','hold');
    if(['new','held','expired'].includes(st))acts+=btn('Descartar','discard','soft');
    if(canManage()&&st==='confirmed')acts+=btn('Cancelar evento','cancelEvent','soft');
  }else if(['new','expired'].includes(st))acts+=btn(ico('wa')+'Preparar WhatsApp','sendRequest');
  if(st==='held'&&e.quoteV4&&adminView)acts=btn('Confirmar manualmente','confirmManual')+acts;
  if(canManage()&&st==='held'&&!e.quoteV4)acts=btn('Simular anticipo','pay')+acts;
  if(canManage()&&st==='confirmed'&&!e.quoteV4&&e.paid<e.total)acts=btn('Simular saldo','balance')+acts;
  page('detail',fresh?'Solicitud guardada':esc(e.name),`<div class="tools statusLine">${badge(e)}<span class="sub">${e.id}${adminView?' · '+esc(e.source):''}</span></div>
  <p class="notice">${description}</p>
  <div class="summary">${summary(e)}<p>${esc(e.name)} · ${esc(e.phone)}</p>${e.note?`<p>${esc(e.note)}</p>`:''}</div>
  ${e.quoteV4?'<p class="notice">Estimado de prueba · '+cash(e.total)+'. El valor final se acuerda por WhatsApp.</p>':totals(e,true)}
  ${st==='confirmed'&&!e.quoteV4?`<div class="tools"><b>Pagado · ${cash(e.paid)}</b><b>Saldo · ${cash(e.total-e.paid)}</b></div>`:''}
  ${info()}<div class="formFoot primaryActions">${acts}</div>
  <div class="tools utilities">${adminView&&!e.quoteV4&&['new','expired','held','confirmed'].includes(st)&&!past?'<button class="link" data-do="reschedule">Cambiar horario</button>':''}${st==='confirmed'?'<button class="link" data-do="ical">Descargar calendario (.ics)</button>':''}</div>
  ${canManage()&&st==='confirmed'&&!e.quoteV4?`<details><summary>Costos y margen</summary><form id="cost"><label>Costo directo total (USD)<input name="cost" type="number" step=".01" min="0" max="1000000" required value="${e.cost==null?'':(e.cost/100).toFixed(2)}"></label><button class="btn soft">Guardar costo</button></form><p>${e.cost==null?'Incluye comida, personal y traslado.':'Margen de contribución · '+cash(e.total-e.cost)+' ('+((e.total-e.cost)/e.total*100).toFixed(1)+' %)'}</p></details>`:''}
  ${adminView?`<details><summary>Historial</summary>${e.log.map(a=>`<p class="sub">${stamp(a.at)} · ${esc(a.actor)} · ${esc(a.text)}</p>`).join('')}</details>`:''}
  <div class="tools back"><button class="link" data-do="${back}">${adminView?'Volver al panel':'Mis eventos'}</button>${!adminView&&!me?'<button class="link" data-do="register">Crear cuenta</button>':''}</div>`,'La Wichería · Demo');
  modal.dataset.revision=String(e.rev);
  if($('#cost'))$('#cost').onsubmit=ev=>{ev.preventDefault();transition('cost',Math.round(+ev.target.elements.cost.value*100))};
}
function transition(action,value){
 const e=currentItem();if(!e||!staff())return openAccount(true);
 submit('update',{action,id:e.id,rev:Number(modal.dataset.revision),value},()=>detail());
}
function checkout(advance){
  const e=currentItem();if(!e)return admin();
  const due=advance?e.deposit:e.total-e.paid;
  page('payment',advance?'Anticipo de reserva':'Liquidar el saldo',`<p class="notice">Simulación de pago. No se piden datos de tarjeta ni se mueve dinero.</p>
  <div class="summary">${summary(e)}</div>
  <dl class="totals"><div><dt>Total</dt><dd>${cash(e.total)}</dd></div><div><dt>Pagado</dt><dd>${cash(e.paid)}</dd></div><div class="total"><dt>A simular</dt><dd>${cash(due)}</dd></div></dl>
  ${info()}<div class="formFoot">${btn('Volver','detail','soft')}${btn('Simular pago de '+cash(due),advance?'deposit':'settle')}</div>`,'Pago de prueba · USD');
}
function confirmAction(label,body,action,backTo){
  page('confirm',label,`<p class="notice">${body}</p>${info()}<div class="formFoot">${btn('Volver',backTo,'soft')}${btn('Confirmar',action)}</div>`);
}
function examples(remove=false){submit('examples',{remove},()=>admin(true))}
function reschedule(){
  const e=currentItem();if(!e)return admin();
  page('move','Cambiar horario',`<div class="summary">${summary(e)}</div>
  <p class="sub">Mantendremos los importes y revisaremos que el nuevo horario esté libre. Hora de Quito.</p>
  <form id="reschedule"><div class="fields"><label>Nueva fecha<input name="date" type="date" required min="${addDays(today(),1)}" max="${addDays(today(),365)}" value="${e.date}"></label>
  <label>Nueva hora<select required name="hour">${C.hours.map(h=>`<option value="${h}" ${h===e.hour?'selected':''}>${h}:00</option>`).join('')}</select></label></div>
  ${info()}<div class="formFoot">${btn('Volver','detail','soft')}<button class="btn red">Guardar horario</button></div></form>`,'La Wichería · Equipo');
  const form=$('#reschedule');
  const update=()=>{
    const rows=read(),el=form.elements.hour;
    Array.from(el.options).forEach(o=>{
      o.disabled=conflict({...e,date:form.elements.date.value,hour:+o.value},rows);
      o.textContent=o.value+':00'+(o.disabled?' · Ocupado':'');
    });
    if(el.selectedOptions[0]?.disabled)el.value='';
  };
  update();form.elements.date.oninput=update;
  form.onsubmit=event=>{event.preventDefault();transition('move',{date:form.elements.date.value,hour:+form.elements.hour.value})};
}
function metrics(rows){
  if(!rows.length)return '';
  const channels=[...new Set(rows.map(e=>e.source))];
  const known=rows.filter(e=>status(e)==='confirmed'&&e.cost!=null);
  return `<details id="performance"><summary>Resultados por canal</summary><p class="sub">Reservas confirmadas sobre solicitudes en la selección actual. Los ejemplos se incluyen si están cargados.</p>
  <div class="sources">${channels.map(s=>{
    const group=rows.filter(e=>e.source===s),sold=group.filter(e=>status(e)==='confirmed');
    return `<div><strong>${esc(s)}</strong><span>${sold.length} de ${group.length} · ${Math.round(100*sold.length/group.length)} %</span><b>${cash(sold.reduce((sum,e)=>sum+e.total,0))}</b></div>`;
  }).join('')}</div>
  <p class="sub">${known.length?`Margen de contribución · ${cash(known.reduce((sum,e)=>sum+e.total-e.cost,0))} en ${known.length} ${known.length===1?'evento':'eventos'} con costos registrados.`:'Registra costos en un evento confirmado para calcular el margen.'}</p></details>`;
}
function download(blob,name){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
function ical(){
  const e=currentItem();if(!e||status(e)!=='confirmed')return;
  const utc=ms=>new Date(ms).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//ECG//La Wicheria Demo//ES','CALSCALE:GREGORIAN','BEGIN:VEVENT',
    'UID:'+e.id+'@demo.wicheria.invalid','SEQUENCE:'+e.rev,'DTSTAMP:'+utc(Date.now()),'DTSTART:'+utc(start(e)),
    'DTEND:'+utc(start(e)+C.slotHours*36e5),'SUMMARY:La Wichería (demo) - '+e.type,'LOCATION:'+e.zone,
    'DESCRIPTION:'+e.guests+' personas - '+e.packLabel+' por persona - '+e.id,'END:VEVENT','END:VCALENDAR',''];
  download(new Blob([lines.join('\r\n')],{type:'text/calendar;charset=utf-8;'}),'Evento-'+e.id+'.ics');
}

function csv(){
  const table=[['Código','Canal','Fecha de solicitud','Cliente','Teléfono','Fecha','Hora','Zona','Evento','Personas','Paquete','Sabores','Estado','Total USD','Pagado USD','Pendiente USD','Costo USD','Margen USD','Notas','Ejemplo']];
  const num=c=>(c/100).toFixed(2);
  read().forEach(e=>{const active=status(e)==='confirmed';table.push([e.id,e.source,today(e.created),e.name,e.phone,e.date,e.hour+':00',e.zone,e.type,e.guests,e.packLabel,e.flavors.join(', '),states[status(e)],num(e.total),num(e.paid),active?num(e.total-e.paid):'',e.cost==null?'':num(e.cost),!active||e.cost==null?'':num(e.total-e.cost),e.note,e.example?'Sí':'No'])});
  const quote=v=>'"'+String(v).replace(/^\s*[=+@\-\t\r]/,m=>"'"+m).replace(/"/g,'""')+'"';
  const blob=new Blob(['\ufeff'+table.map(r=>r.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8;'});
  download(blob,'La-Wicheria-'+today()+'.csv');
}
const actions={
  reschedule,ical,close:()=>modal.close(),quote:()=>begin(),new:()=>begin(null,true),flavor:()=>begin(selected),
  account:()=>openAccount(),staff:()=>openAccount(true),admin:()=>admin(),mine:myEvents,detail:()=>detail(),
  register:()=>auth('register'),login:()=>auth(),logout:finishSession,password:()=>auth('password'),team:()=>teamAction(),sync:refreshSoon,
  copyInvite:async()=>{const input=$('#inviteURL');input.select();try{await navigator.clipboard.writeText(input.value);$('[data-do=copyInvite]').textContent='Copiado'}catch{error('Copia el enlace seleccionado con el teclado.')}},
  less:()=>guests(-5),more:()=>guests(5),prev:()=>{keep();step--;wizard()},edit:()=>{keep();step=1;wizard()},
  wa:()=>chat(null,'close'),ask:()=>{keep();chat('¡Hola, La Wichería! Me interesa cotizar un evento con un grupo o sector especial. ¿Me pueden ayudar?','resume')},resume:wizard,
  sendRequest:()=>chat(message(currentItem()),'detail'),
  hold:()=>transition('hold'),confirmManual:()=>transition('confirm_manual'),pay:()=>checkout(true),balance:()=>checkout(false),deposit:()=>transition('deposit'),settle:()=>transition('settle'),
  discard:()=>confirmAction('¿Descartar solicitud?','Se liberará el horario si estaba apartado. La solicitud seguirá en el historial.','release','detail'),
  cancelEvent:()=>confirmAction('¿Cancelar evento?','Se liberará el horario y se simulará la devolución de lo pagado.','cancel','detail'),
  release:()=>transition('release'),cancel:()=>transition('cancel'),
  clearDay:()=>{datePick='';renderRows()},examples,csv,
  removeExamples:()=>confirmAction('¿Quitar ejemplos?','Se quitarán únicamente los eventos ficticios de la agenda compartida.','removeConfirmed','admin'),
  removeConfirmed:()=>examples(true)
};
function guests(delta){
  const input=$('input[name="guests"]');input.value=Math.max(C.min,Math.min(C.max,Math.round(+input.value)+delta));silent();recalc();
}
document.addEventListener('click',event=>{
  if(!event.target.closest('#hamb'))hideNav();
  const el=event.target.closest('button');if(!el||el.disabled||busy)return;
  const d=el.dataset;
  if(d.do&&Object.hasOwn(actions,d.do)){actions[d.do]()}
  else if(d.member)userPrompt(d.op,d.member);
  else if(d.record){current=d.record;detail()}
  else if(d.layout){layout=d.layout;datePick='';admin()}
  else if(d.day){datePick=datePick===d.day?'':d.day;renderRows()}
  else if(d.month){month=addDays(month+'-01',d.month==='1'?32:-1).slice(0,7);datePick='';renderRows()}
});
const track=$('.track');
function progress(){track.style.transform='scaleX('+(scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight))+')'}
window.addEventListener('scroll',progress,{passive:true});progress();
labelAccount();
if(!offline){
 const hash=location.hash;
 if(hash.startsWith('#activar='))activation=hash.slice(9);
 if(activation||hash==='#cuenta')history.replaceState({},'',location.pathname+location.search);
 api().then(()=>{if(activation)auth('activate');else if(hash==='#cuenta')account()}).catch(e=>toast(e.message));
 window.addEventListener('wicheria-saved',refreshSoon);
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshSoon()});
 setInterval(()=>{if(modal.open&&view!=='auth')refreshSoon()},15000);
}
})();
