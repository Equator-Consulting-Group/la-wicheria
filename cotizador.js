(function(root){
'use strict';
const catalog={packs:[100,150,200],flavors:['Campechano','Pollo','Bistec','Carnitas','Gobernador'],sides:['Esquite','Papitas mexicanas']};
function build(input){
 if(!catalog.packs.includes(Number(input.pack)))throw Error('Elige un paquete.');
 if(!Array.isArray(input.flavors)||!input.flavors.length||input.flavors.length>3||new Set(input.flavors).size!==input.flavors.length||input.flavors.some(x=>!catalog.flavors.includes(x)))throw Error('Elige de uno a tres sabores.');
 if(!Array.isArray(input.sides)||new Set(input.sides).size!==input.sides.length||input.sides.some(x=>!catalog.sides.includes(x)))throw Error('Revisa las entradas.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(input.date)||!Number.isFinite(Date.parse(input.date+'T12:00:00Z'))||new Date(input.date+'T12:00:00Z').toISOString().slice(0,10)!==input.date)throw Error('Elige una fecha válida.');
 if(input.guests!==''&&input.guests!=null&&(!Number.isInteger(Number(input.guests))||Number(input.guests)<1||Number(input.guests)>2000))throw Error('Indica una cantidad válida de invitados.');
 const zone=String(input.zone||'').trim();if(zone.length>100)throw Error('Revisa el sector del evento.');
 return {pack:Number(input.pack),flavors:input.flavors,sides:input.sides,date:input.date,guests:input.guests===''||input.guests==null?null:Number(input.guests),zone,festive:input.festive===true};
}
function estimate(q){
 const rates={Campechano:180,Pollo:170,Bistec:180,Carnitas:190,Gobernador:250};
 const each=Math.max(...q.flavors.map(x=>rates[x]));
 const food=q.pack*each, sides=q.sides.length*q.guests*150;
 const demand=q.festive?Math.round((food+sides)*.15):0;
 const size=q.guests>100?2500:0;
 return {food,sides,demand,size,total:food+sides+demand+size};
}
const fecha=d=>new Date(d+'T12:00Z').toLocaleDateString('es-EC',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'America/Guayaquil'});
function message(input){
 const q=build(input),name=String(input.name||'').trim(),hour=Number(input.hour);
 if(name.length<2||name.length>60)throw Error('Escribe tu nombre.');
 if(!Number.isInteger(hour)||hour<0||hour>23)throw Error('Elige una hora válida.');
 return ['Hola, Tomás. Soy '+name+'. Quisiera consultar la disponibilidad de La Wichería para mi evento.','Fecha: '+fecha(q.date),'Hora: '+String(hour).padStart(2,'0')+':00','Paquete: '+q.pack+' tacos','Sabores: '+q.flavors.join(', '),'Entradas: '+(q.sides.join(', ')||'Sin entradas'),...(q.guests?['Invitados: '+q.guests]:[]),...(q.zone?['Sector: '+q.zone]:[]),'¿Tienen disponibilidad en esa fecha y hora? Podemos acordar el precio y los detalles por aquí.'].join('\n');
}
root.WichQuote={catalog,build,estimate,message};
if(typeof document==='undefined')return;
const $=s=>document.querySelector(s);
let chosen=[],quoteOpener=null;
function openQuote(prefill){
 const dialog=$('#quote-new');if(!dialog)return;
 const f=$('#newquote');f.reset();chosen=prefill?[prefill]:[];
 f.querySelectorAll('[name=flavor]').forEach(x=>x.checked=chosen.includes(x.value));
 f.elements.date.min=new Date(Date.now()-5*3600000).toISOString().slice(0,10);
 $('#quote-error').textContent='';$('#quote-result').hidden=true;$('#quote-fields').hidden=false;
 dialog.showModal();$('#quote-title').focus({preventScroll:true});dialog.scrollTop=0;
}
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-do="quote"],[data-do="flavor"]');
 if(!button||button.closest('#quote-new'))return;
 const parent=button.closest('dialog');if(parent?.open)parent.close();
 e.stopImmediatePropagation();e.preventDefault();
 quoteOpener=button;
 const expanded=document.querySelector('#flavors [aria-expanded="true"]');
 openQuote(button.dataset.do==='flavor'?expanded?.textContent.trim():null);
},true);
$('#quote-new').addEventListener('close',()=>{(quoteOpener?.isConnected?quoteOpener:$('#account'))?.focus({preventScroll:true})});
$('#quote-close').addEventListener('click',()=>$('#quote-new').close());
$('#quote-edit').addEventListener('click',()=>{$('#quote-result').hidden=true;$('#quote-fields').hidden=false;$('#quote-title').focus({preventScroll:true});$('#quote-new').scrollTop=0});
$('#quote-message').addEventListener('input',e=>{$('#quote-link').href='https://wa.me/'+(root.Wich?.config.whatsapp||'593988274817')+'?text='+encodeURIComponent(e.target.value)});
$('#newquote').addEventListener('input',e=>{
 const fd=new FormData(e.currentTarget),f=fd.getAll('flavor'),n=Number(fd.get('guests'));
 const target=$('#quote-live');
 if(!f.length){target.textContent='Elige sabores para ver un estimado provisional.';return}
 const val=estimate({pack:Number(fd.get('pack')),flavors:f,sides:fd.getAll('side'),guests:n,festive:fd.get('festive')==='on'});
 target.textContent='Estimado de prueba · $'+(val.total/100).toFixed(2)+' USD';
});
$('#newquote').addEventListener('submit',async e=>{
 e.preventDefault();const f=e.currentTarget,fd=new FormData(f);
 try{
  const q=build({pack:fd.get('pack'),flavors:fd.getAll('flavor'),sides:fd.getAll('side'),date:fd.get('date'),guests:fd.get('guests'),zone:fd.get('zone'),festive:fd.get('festive')==='on'});
  const today=new Date(Date.now()-5*3600000).toISOString().slice(0,10);if(q.date<=today)throw Error('Elige una fecha futura.');
  const body=message({...q,name:fd.get('name'),hour:fd.get('hour')});
  $('#quote-summary').textContent=[q.pack+' tacos',q.guests?q.guests+' invitados':null,q.flavors.join(', '),fecha(q.date),fd.get('hour')+':00',q.zone||null].filter(Boolean).join(' · ');
  const est=estimate(q);
  $('#quote-estimate').textContent='$'+(est.total/100).toFixed(2)+' USD · estimado provisional';
  $('#quote-message').value=body;
  $('#quote-link').href='https://wa.me/'+(root.Wich?.config.whatsapp||'593988274817')+'?text='+encodeURIComponent(body);
  $('#quote-fields').hidden=true;$('#quote-result').hidden=false;$('#quote-error').textContent='';
  $('#quote-message').focus({preventScroll:true});$('#quote-new').scrollTop=0;
 }catch(err){$('#quote-error').textContent=err.message;$('#quote-error').focus({preventScroll:true})}
});
})(globalThis);
