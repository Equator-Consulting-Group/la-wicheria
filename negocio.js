/* Configuración provisional. Importes en centavos de USD. La fecha comercial es la de Quito. */
(function(root) {
  'use strict';
  const config = {
    whatsapp:'593988274817', min:15, max:150, deposit:30, slotHours:4, holdHours:24,
    hours:[11,12,13,14,15,16,17,18,19,20,21],
    types:['Cumpleaños','Boda','Evento corporativo','Graduación','Reunión familiar','Otra celebración'],
    zones:{'Quito urbano':0,'Cumbayá / Tumbaco':2500,'Valle de los Chillos':3000,'Puembo / Tababela':4000},
    options:[{label:'3 tacos',rate:750},{label:'4 tacos',rate:950},{label:'5 tacos',rate:1100}],
    flavors:[
      {name:'Campechano',desc:'Carne y chorizo, con su cebolla y cilantro.'},
      {name:'Pollo',desc:'Pollo a la plancha, con cebolla y cilantro.'},
      {name:'Carnitas',desc:'Cerdo suave por dentro y crujiente por fuera. En el menú desde noviembre de 2025.'},
      {name:'Gobernador',desc:'Pulpo y camarón. Llegó en abril de 2026 para subir el nivel.',extra:150},
      {name:'Bistec',desc:'Bistec a la plancha, con cebolla y cilantro.'}
    ]
  };
  const today = (now=Date.now())=>new Date(now-5*36e5).toISOString().slice(0,10);
  const addDays = (day,n)=>new Date(Date.parse(day+'T12:00Z')+864e5*n).toISOString().slice(0,10);
  const start = e=>Date.parse(e.date+'T'+String(e.hour).padStart(2,'0')+':00:00-05:00');
  const price = d=>{
    const unit=config.options[d.pack].rate+d.tacos.reduce((n,i)=>n+(config.flavors[i].extra||0),0);
    const delivery=config.zones[d.zone],food=unit*d.guests,total=food+delivery;
    return {unit,food,delivery,total,deposit:Math.round(total*config.deposit/100)};
  };
  const states={new:'Solicitud',held:'Apartada',confirmed:'Confirmada',expired:'Vencida',lost:'Descartada',cancelled:'Cancelada'};
  const status=(e,now=Date.now())=>e.status==='held'&&now>=e.expires?'expired':e.status;
  function conflict(d,events,now=Date.now()){
    return events.some(e=>e.id!==d.id&&['held','confirmed'].includes(status(e,now))&&Math.abs(start(d)-start(e))<config.slotHours*36e5);
  }
  function validate(d,events,now=Date.now()){
    if(!config.types.includes(d.type)||!Object.hasOwn(config.zones,d.zone))return 'Revisa el tipo y la zona del evento.';
    if(!Number.isInteger(d.guests)||d.guests<config.min||d.guests>config.max)return 'Elige entre '+config.min+' y '+config.max+' invitados.';
    if(!/^\d{4}-\d{2}-\d{2}$/.test(d.date)||!Number.isFinite(start(d))||today(start(d))!==d.date||d.date<=today(now)||d.date>addDays(today(now),365)||!config.hours.includes(d.hour))return 'Elige una fecha y hora disponibles en los próximos 12 meses.';
    if(!Number.isInteger(d.pack)||!config.options[d.pack]||d.tacos.length===0||d.tacos.length>3||new Set(d.tacos).size!==d.tacos.length||d.tacos.some(i=>!Number.isInteger(i)||!config.flavors[i]))return 'Elige un paquete y entre uno y tres sabores.';
    if(conflict(d,events,now))return 'Ya se apartó ese horario. Prueba con otra hora o fecha.';
    return '';
  }
  function create(d,events,id,now=Date.now()){
    const error=validate(d,events,now); if(error)throw Error(error);
    if(d.name.trim().length<2||!/^\+?[\d\s()-]+$/.test(d.phone.trim())||!/^\d{9,15}$/.test(d.phone.replace(/\D/g,'')))throw Error('Completa tu nombre y un teléfono de 9 a 15 dígitos.');
    const duplicate=events.find(e=>e.date===d.date&&e.hour===d.hour&&e.phone.replace(/\D/g,'')===d.phone.replace(/\D/g,'')&&status(e,now)==='new');
    if(duplicate)throw Error('Ya guardaste una solicitud para este teléfono y horario. Revísala en Mis eventos.');
    return {...d,id,created:now,packLabel:config.options[d.pack].label,flavors:d.tacos.map(i=>config.flavors[i].name),...price(d),paid:0,status:'new',log:[{at:now,text:'Solicitud guardada'}]};
  }
  function change(item,action,events,now=Date.now(),value){
    const e={...item, log:[...item.log]},st=status(e,now);
    const block=m=>{throw Error(m||'Esta acción ya no está disponible. Actualiza la agenda.')};
    let text;
    if(action==='hold'){
      if(!['new','expired'].includes(st)||start(e)<=now)block('Solo puedes apartar solicitudes futuras sin confirmar.');
      if(conflict(e,events,now))block('Hay otro evento en ese horario. Acuerda una nueva fecha antes de apartar.');
      e.expires=Math.min(now+config.holdHours*36e5,start(e));e.status='held';text='Horario apartado';
    }else if(action==='confirm_manual'){
      if(st!=='held')block('Primero aparta el horario.');
      if(conflict(e,events,now))block('El horario ya está ocupado.');
      e.status='confirmed';text='Reserva confirmada manualmente por el equipo';
    }else if(action==='deposit'){
      if(st!=='held'||e.paid!==0)block('El apartado ya no está activo. Revisa la agenda.');
      if(conflict(e,events,now))block('El horario ya está ocupado.');
      e.status='confirmed';e.paid=e.deposit;text='Anticipo simulado y reserva confirmada';
    }else if(action==='settle'){
      if(st!=='confirmed'||e.paid>=e.total)block();
      e.paid=e.total;text='Saldo simulado';
     }else if(action==='move'){
      if(!['new','held','confirmed','expired'].includes(st)||start(e)<=now)block('Solo puedes mover eventos futuros y activos.');
      const candidate={...e,date:value.date,hour:value.hour};
      const issue=validate(candidate,events,now);if(issue)block(issue);
      if(start(candidate)===start(e))block('Elige un horario diferente.');
      text='Cambio del '+formatDate(e.date)+' a las '+e.hour+':00 al '+formatDate(candidate.date)+' a las '+candidate.hour+':00';
      if(st==='held')e.expires=Math.min(e.expires,start(candidate));
      if(st==='expired')e.status='new';
      e.date=candidate.date;e.hour=candidate.hour;
    }else if(action==='release'){
      if(!['held','new','expired'].includes(st))block();
      e.status='lost';text='Solicitud descartada';
    }else if(action==='cancel'){
      if(st!=='confirmed')block();
      e.status='cancelled';text='Evento cancelado y devolución simulada';e.paid=0;
    }else if(action==='cost'){
      if(!Number.isSafeInteger(value)||value<0||value>1e8||st!=='confirmed')block('Revisa el costo.');
      e.cost=value;text='Costo directo actualizado';
    }else block();
    e.log.push({at:now,text});return e;
  }
  const cash=n=>'$'+(n/100).toFixed(2);
  const formatDate=d=>new Date(d+'T12:00Z').toLocaleDateString('es-EC',{day:'numeric',month:'long',year:'numeric',timeZone:'America/Guayaquil'});
  function message(e){
    return ['¡Hola, La Wichería! Quisiera cotizar un evento.','Referencia '+e.id+' · demo',e.type+' · '+formatDate(e.date)+' a las '+e.hour+':00',e.zone+' · '+e.guests+' invitados',e.packLabel+' por persona · '+e.flavors.join(', '),'Estimado de prueba: '+cash(e.total)+' USD. ¿Me confirman disponibilidad y precio?'].join('\n');
  }
  function examples(){
    return ['Andrea Demo','Martín Demo','Laura Demo'].map((name,i)=>{
      let e=create({date:addDays(today(),[2,5,8][i]),hour:17+i,guests:25+10*i,type:config.types[i],zone:Object.keys(config.zones)[i],pack:i,tacos:[0,i+1],name,phone:'0000000000',note:'Ejemplo ficticio',source:['Instagram','QR del carrito','TikTok'][i],example:true},[],'LW-DEMO-'+(i+1));
      if(i>0)e=change(e,'hold',[]);
      if(i>1)e=change(e,'deposit',[]);
      return e;
    });
  }
  root.Wich={examples,config,today,addDays,start,price,states,status,conflict,validate,create,change,cash,formatDate,message};
})(globalThis);
