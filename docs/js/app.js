'use strict';
{
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fold=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ñ/g,'ñ');
const cleanW=w=>String(w).toLowerCase().trim().replace(/^[^\p{L}\p{N}¿¡]+|[^\p{L}\p{N}?!]+$/gu,'').replace(/\s+/g,' ');
const nat=new Intl.Collator('es').compare;
const lsGet=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const clip=(v,n)=>String(v||'').trim().replace(/\s+/g,' ').slice(0,n);
let tT;const toast=m=>{const t=$('#toast');t.textContent=m;t.hidden=false;clearTimeout(tT);tT=setTimeout(()=>t.hidden=true,1800)};

let DIC=null,HIS=lsGet('dic-historial',[]),FAV=lsGet('dic-favoritos',[]),BEST=lsGet('dic-records',{});
const S={view:'buscar',word:'',tema:'',pais:''};

/* ---------- carga con progreso ---------- */
async function load(){
  const bar=$('#load i');
  try{
    const r=await fetch('datos/diccionario-es.json');if(!r.ok)throw 0;
    const total=3300000;let got=0;const parts=[];const rd=r.body.getReader();
    for(;;){const{done,value}=await rd.read();if(done)break;parts.push(value);got+=value.length;bar.style.width=Math.min(98,got/total*100)+'%'}
    const d=JSON.parse(await new Blob(parts).text());
    build(d);$('#load').hidden=true;offline();
  }catch(e){$('#tip').textContent='No pude cargar el diccionario. Revisa tu conexión y vuelve a abrir la página.';$('#load').hidden=true}
}
function build(d){
  const prop=new Map(),add=(k,e)=>{k=String(k).toLowerCase();if(!prop.has(k))prop.set(k,[]);if(!prop.get(k).includes(e))prop.get(k).push(e)};
  const P=d.propias||[];
  for(const e of P){add(e.palabra,e);(e.variantes||[]).forEach(v=>add(v,e))}
  const wik=d.wikcionario||{},fw=new Map();
  for(const k of Object.keys(wik)){const f=fold(k);if(!fw.has(f))fw.set(f,k)}
  const idx=[];const seen=new Set();
  for(const e of P){const k=e.palabra.toLowerCase();if(!seen.has(k)){seen.add(k);idx.push({k,f:fold(k),h:e.definicion,p:1})}
    for(const v of e.variantes||[]){const vk=v.toLowerCase();if(!seen.has(vk)){seen.add(vk);idx.push({k:vk,f:fold(vk),h:'Variante de '+e.palabra,p:1})}}}
  for(const k of Object.keys(wik))if(!seen.has(k)){seen.add(k);idx.push({k,f:fold(k),h:wik[k].cats?.[0]?.defs?.[0]||'',p:0})}
  for(const e of P){const t=etq(e.etiqueta);e._tema=t.tema;e._paises=t.paises;e._ono=t.ono}
  const X=(d.externos||[]).map(e=>({...e,definicion:e.definicion||(e.sentidos||[]).join(' / '),_tema:e.etiqueta,_paises:[],_ext:1}));
  for(const e of X){add(e.palabra,e);(e.variantes||[]).forEach(v=>add(v,e));const k=e.palabra.toLowerCase();if(!seen.has(k)){seen.add(k);idx.push({k,f:fold(k),h:e.definicion,p:1})}}
  DIC={wik,formas:d.formas||{},ej:d.ejemplos||{},prop,fw,idx,P,X,ALL:P.concat(X),ver:d.meta?.version||''};
  $('#ver').textContent=`Versión de los datos: ${DIC.ver}. ${Object.keys(wik).length.toLocaleString('es')} palabras generales, ${P.length} propias, ${X.length} en japonés y coreano y ${Object.keys(DIC.formas).length.toLocaleString('es')} formas conjugadas.`;
  renderInicio();renderExplorar();
  if(S.word)show(S.word,false);
}
function etq(s){
  const p=String(s||'').split(' · ').map(x=>x.trim());
  let tema=p[0]||'Otras',paises=[],ono=p.includes('onomatopeya');
  if(tema==='Jerga'||tema==='Chat'){if(p[1])paises=p[1].split(/,\s*/)}
  if(ono)tema='Onomatopeya';
  return{tema,paises,ono};
}

/* ---------- búsqueda ---------- */
function lookup(raw){
  const w=cleanW(raw),res={w,prop:[],wik:[]};if(!w)return res;
  res.prop=DIC.prop.get(w)||DIC.prop.get(w.replace(/^[¿¡]|[?!]$/g,''))||[];
  const seen=new Set(),addW=(k,via)=>{if(seen.has(k)||!DIC.wik[k])return;seen.add(k);res.wik.push({k,via,e:DIC.wik[k],ej:DIC.ej[k]||[]})};
  addW(w);[].concat(DIC.formas[w]||[]).forEach(b=>addW(b,w));
  if(!res.wik.length&&!res.prop.length){
    const f=fold(w);for(const e of DIC.ALL){if(fold(e.palabra)===f||(e.variantes||[]).some(v=>fold(v)===f)){res.prop.push(e)}}
    const k=DIC.fw.get(f);if(k)addW(k);
    if(!res.wik.length){const fk=Object.keys(DIC.formas).find(x=>fold(x)===f);if(fk)[].concat(DIC.formas[fk]).forEach(b=>addW(b,w))}
  }
  return res;
}
function suggest(q){
  const f=fold(q);if(!f)return[];
  const a=[],b=[];
  for(const x of DIC.idx){if(x.f===f)a.unshift(x);else if(x.f.startsWith(f))a.push(x);else if(f.length>2&&x.f.includes(f))b.push(x)}
  a.sort((x,y)=>(x.f===f?-1:0)-(y.f===f?-1:0)||x.k.length-y.k.length||y.p-x.p||nat(x.k,y.k));
  const out=a.concat(b).slice(0,8);
  const base=DIC.formas[cleanW(q)];
  if(base)[].concat(base).reverse().forEach(k=>{if(!out.some(o=>o.k===k))out.unshift({k,h:`«${cleanW(q)}» es una forma de ${k}`})});
  return out.slice(0,8);
}
let sel=-1,sugT;
function drawSug(){
  const q=$('#q').value,box=$('#sug');
  if(!DIC||!cleanW(q)){box.hidden=true;$('.sbox').setAttribute('aria-expanded','false');return}
  const L=suggest(q);sel=-1;
  box.innerHTML=L.map((x,i)=>`<button role="option" data-w="${esc(x.k)}" id="o${i}"><span>${esc(x.k)}</span><small>${esc(x.h)}</small></button>`).join('');
  box.hidden=!L.length;$('.sbox').setAttribute('aria-expanded',String(!!L.length));
}
$('#q').addEventListener('input',()=>{clearTimeout(sugT);sugT=setTimeout(drawSug,90)});
$('#q').addEventListener('keydown',e=>{
  const o=[...$('#sug').children];
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){if(!o.length)return;e.preventDefault();sel=(sel+(e.key==='ArrowDown'?1:-1)+o.length)%o.length;o.forEach((b,i)=>b.classList.toggle('sel',i===sel))}
  else if(e.key==='Enter'){e.preventDefault();const w=sel>=0?o[sel].dataset.w:$('#q').value;go(w)}
  else if(e.key==='Escape'){$('#sug').hidden=true}
});
document.addEventListener('click',e=>{if(!e.target.closest('.sbox'))$('#sug').hidden=true});

/* ---------- buscar al revés ---------- */
function reverse(w,skip=[]){
  if(!DIC)return[];const f=fold(w).replace(/[^a-z0-9ñ ]/g,'').trim();if(f.length<3)return[];
  const re=new RegExp('(^|[^a-z0-9ñ])'+f.replace(/ /g,'\\s+')+'(s|es)?(?![a-z0-9ñ])');
  return DIC.ALL.filter(e=>!skip.includes(e)&&fold(e.palabra)!==f&&re.test(fold(e.definicion)))
    .sort((a,b)=>(fold(a.definicion).search(re))-(fold(b.definicion).search(re))||nat(a.palabra,b.palabra)).slice(0,40);
}

/* ---------- voz ---------- */
const TTS='speechSynthesis' in window&&'SpeechSynthesisUtterance' in window;
const IC={say:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
share:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>'};
function say(w,lang='es'){
  try{
    const u=new SpeechSynthesisUtterance(w),vs=speechSynthesis.getVoices();
    const v=lang==='es'?(vs.find(v=>/^es[-_](419|MX|US|CO)/i.test(v.lang))||vs.find(v=>/^es/i.test(v.lang))):vs.find(v=>v.lang.toLowerCase().startsWith(lang));
    u.lang=v?.lang||({es:'es-419',ja:'ja-JP',ko:'ko-KR'}[lang]);if(v)u.voice=v;u.rate=.9;
    speechSynthesis.cancel();speechSynthesis.speak(u);
    if(!v&&vs.length)toast(`Tu dispositivo no tiene voz en ${({es:'español',ja:'japonés',ko:'coreano'})[lang]}`);
  }catch{toast('Tu dispositivo no puede leer en voz alta')}
}

/* ---------- racha ---------- */
let RACHA=lsGet('dic-racha',{last:0,n:0,best:0});
function tick(){
  const d=dayN();if(RACHA.last===d)return;
  RACHA.n=RACHA.last===d-1?RACHA.n+1:1;RACHA.last=d;RACHA.best=Math.max(RACHA.best||0,RACHA.n);lsSet('dic-racha',RACHA);
  if(RACHA.n>1)toast(`¡Racha de ${RACHA.n} días!`);
  renderRacha();
}
function renderRacha(){
  const d=dayN(),vivo=RACHA.last>=d-1&&RACHA.n>0,n=vivo?RACHA.n:0,hoy=RACHA.last===d;
  $('#racha').hidden=false;$('#racha').classList.toggle('off',!hoy);
  $('#rachaN').textContent=n?(n===1?'1 día de racha':`${n} días seguidos`):'Empieza tu racha';
  $('#rachaT').textContent=hoy?`Ya sumaste hoy.${RACHA.best>1?` Tu récord: ${RACHA.best} días.`:''}`:n?'Busca una palabra, abre la del día o juega para no perderla.':'Busca una palabra, abre la del día o juega una partida cada día.';
}

/* ---------- compartir como imagen ---------- */
let CUR=null,shBlob=null,shTxt='';
function wrapT(c,t,maxW){const out=[];let line='';for(const w of String(t).split(/\s+/)){const x=line?line+' '+w:w;if(c.measureText(x).width>maxW&&line){out.push(line);line=w}else line=x}if(line)out.push(line);return out}
async function shareCard(){
  const r=CUR;if(!r)return;
  const e=r.prop[0],x=r.wik[0];
  const head=e?r.w:(x?.k||r.w);
  const tag=e?e.etiqueta:(x?.e.cats?.[0]?.cat||'');
  const def=e?e.definicion:(x?.e.cats?.[0]?.defs?.[0]||'');
  const ej=e?e.ejemplo:(x?.ej?.[0]?.texto||'');
  const cred=e?'Definición propia':'Definición: Wikcionario · CC BY-SA 4.0'+(!e&&x?.ej?.[0]?` · Ejemplo: Tatoeba, ${x.ej[0].autor}`:'');
  try{await Promise.all(['800 120px Outfit','700 120px Literata','400 44px Literata','italic 400 40px Literata','600 34px Outfit'].map(f=>document.fonts.load(f)))}catch{}
  const W=1080,H=1350,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
  g.fillStyle='#2a2050';g.fillRect(0,0,W,H);
  g.fillStyle='#5b3df5';g.fillRect(0,0,W,190);
  g.fillStyle='#fff';g.font='800 56px Outfit, sans-serif';g.fillText("Pa'labra",80,118);
  const bw=g.measureText("Pa'labra").width;g.fillStyle='#ffcf4a';g.fillText('.',80+bw,118);
  let fs=140;g.font=`700 ${fs}px Literata, serif`;while(g.measureText(head).width>W-160&&fs>60){fs-=6;g.font=`700 ${fs}px Literata, serif`}
  g.font='400 50px Literata, serif';const dl=wrapT(g,def,W-160).slice(0,7);
  g.font='italic 400 42px Literata, serif';const el=ej?wrapT(g,'«'+ej+'»',W-160).slice(0,4):[];
  const hh=fs+40+50+44+dl.length*72+(el.length?40+el.length*60:0)+(e?.vulgar?70:0);
  let y=Math.max(300,190+(H-190-200-hh)/2)+fs*.8;
  g.fillStyle='#ffffff';g.font=`700 ${fs}px Literata, serif`;g.fillText(head,80,y);
  y+=fs*.2+60;g.font='600 34px Outfit, sans-serif';const tw=g.measureText(tag).width;
  g.fillStyle='#4a3a8a';g.beginPath();g.roundRect?.(80,y-42,tw+44,58,29);g.fill();g.fillStyle='#e3dcff';g.fillText(tag,102,y);
  y+=100;g.fillStyle='#f3f1f8';g.font='400 50px Literata, serif';for(const l of dl){g.fillText(l,80,y);y+=72}
  if(el.length){y+=30;g.fillStyle='#b3a1ff';g.font='italic 400 42px Literata, serif';for(const l of el){g.fillText(l,80,y);y+=60}}
  if(e?.vulgar){y+=40;g.fillStyle='#ffcf5c';g.font='600 34px Outfit, sans-serif';g.fillText('⚠ vulgar',80,y)}
  g.fillStyle='#ffcf4a';g.fillRect(80,H-170,90,8);
  g.fillStyle='#a29db0';g.font='600 28px Outfit, sans-serif';
  for(const[i,l]of wrapT(g,cred,W-160).slice(0,2).entries())g.fillText(l,80,H-110+i*38);
  shBlob=await new Promise(res=>c.toBlob(res,'image/png'));
  shTxt=`${head} (${tag}): ${def}${ej?` Ejemplo: «${ej}»`:''}${e?'':' — Wikcionario, CC BY-SA 4.0'}`;
  $('#shImg').src=c.toDataURL('image/png');
  const can=!!navigator.canShare?.({files:[shFile()]});
  $('#shGo').hidden=!can;$('#shSave').classList.toggle('pri',!can);
  $('#share').hidden=false;(can?$('#shGo'):$('#shSave')).focus();
}
$('#shX').onclick=()=>{$('#share').hidden=true};
$('#share').addEventListener('click',e=>{if(e.target.id==='share')$('#share').hidden=true});
addEventListener('keydown',e=>{if(e.key==='Escape')$('#share').hidden=true});
const shFile=()=>new File([shBlob],`${CUR.w.replace(/[^\p{L}\p{N}]+/gu,'-')}-palabra.png`,{type:'image/png'});
$('#shGo').onclick=async()=>{
  try{await navigator.share({files:[shFile()],text:shTxt})}
  catch(err){if(err?.name!=='AbortError')toast('No pude compartirla. Guarda la imagen y envíala.')}
};
$('#shSave').onclick=()=>{
  if(!shBlob)return;
  const f=shFile(),a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);toast('Imagen guardada');
};
$('#shCopy').onclick=async()=>{try{await navigator.clipboard.writeText(shTxt);toast('Texto copiado')}catch{toast('No pude copiar el texto')}};

/* ---------- ficha ---------- */
const wBtn=w=>`<button class="lnk" data-w="${esc(w)}">${esc(w)}</button>`;
function fichaHTML(r){
  const any=r.prop.length||r.wik.length,fav=FAV.includes(r.w);
  const rv=reverse(r.w,r.prop);
  let h=`<div class="fh"><h3>${esc(r.w)}</h3>${any?`<div class="fact">${TTS?`<button class="ico" data-say="${esc(r.w)}" aria-label="Escuchar ${esc(r.w)}">${IC.say}Escuchar</button>`:''}<button class="ico" id="shBtn">${IC.share}Compartir</button><button class="star${fav?' on':''}" data-fav="${esc(r.w)}" aria-pressed="${fav}">${fav?'★ En favoritos':'☆ Guardar'}</button></div>`:''}</div>`;
  if(rv.length&&any)h+=`<p class="sm" style="margin:4px 0 0"><a href="#rev" id="toRev">Ver ${rv.length} ${rv.length===1?'palabra que significa':'palabras que significan'} «${esc(r.w)}»</a></p>`;
  for(const e of r.prop){
    const LNG=e._ext?(e.fuente==='JMdict'?'ja':'ko'):'';
    const SRC=e._ext?(e.fuente==='JMdict'?'<a href="https://www.edrdg.org/jmdict/j_jmdict.html" target="_blank" rel="noopener">JMdict (EDRDG)</a>, CC BY-SA 4.0':'<a href="https://krdict.korean.go.kr/spa" target="_blank" rel="noopener">diccionario básico de coreano (NIKL)</a>, CC BY-SA 2.0 KR'):'';
    h+=`<div class="ent"><p class="lab"><span class="tag">${esc(e.etiqueta)}</span>${e.escritura?`<span class="pron" lang="${LNG}">${esc(e.escritura)}</span>`:''}${e.vulgar?'<span class="vul">⚠ vulgar</span>':''}${LNG&&TTS?`<button class="lnk" data-say="${esc(LNG==='ja'?e.escritura.split(' · ').pop():e.escritura.replace(/\s*\(.*\)$/,''))}" data-lang="${LNG}">Escuchar en ${LNG==='ja'?'japonés':'coreano'}</button>`:''}</p>`;
    if(e.palabra.toLowerCase()!==r.w)h+=`<p class="sm">Forma de escribir ${wBtn(e.palabra)}</p>`;
    h+=`<p class="def">${esc(e.definicion)}</p>`;
    if(e.ejemplo)h+=`<p class="ej">«${esc(e.ejemplo)}»</p>`;
    if(e.variantes?.length)h+=`<p class="sm">También se escribe: ${e.variantes.map(esc).join(', ')}</p>`;
    if(e.relacionadas?.length)h+=`<p class="sm">Relacionadas: ${e.relacionadas.map(wBtn).join(' ')}</p>`;
    h+=`<p class="src">${e._ext?`Definición propia · escritura original de ${SRC}`:'Definición propia'}</p></div>`;
  }
  for(const x of r.wik){
    if(x.via&&x.via!==x.k)h+=`<p class="via">«${esc(x.via)}» es una forma de <b>${esc(x.k)}</b></p>`;
    h+=`<div class="ent"><p class="lab">${esc(x.k)}${x.e.pron?` <span class="pron">${esc(x.e.pron)}</span>`:''}</p>`;
    for(const c of x.e.cats||[])h+=`<p class="cat">${esc(c.cat)}</p><ol>${(c.defs||[]).slice(0,5).map(d=>`<li>${esc(d)}</li>`).join('')}</ol>`;
    for(const j of x.ej.slice(0,2))h+=`<p class="ej">«${esc(j.texto)}» <a href="https://tatoeba.org/es/sentences/show/${encodeURIComponent(String(j.id))}" target="_blank" rel="noopener">Tatoeba · ${esc(j.autor)}</a></p>`;
    h+=`<p class="src">Definición de <a href="https://es.wiktionary.org/wiki/${encodeURIComponent(x.k)}" target="_blank" rel="noopener">Wikcionario</a> · CC BY-SA 4.0</p></div>`;
  }
  if(rv.length)h+=`<div class="rev" id="revBox"><h4>Palabras que significan «${esc(r.w)}»</h4><ul class="list">${rv.map(e=>`<li><button data-w="${esc(e.palabra)}"><b>${esc(e.palabra)} <span class="tag">${esc(e.etiqueta)}</span>${e.vulgar?' <span class="vul">⚠</span>':''}</b><small>${esc(e.definicion)}</small></button></li>`).join('')}</ul></div>`;
  if(!any&&!rv.length){
    const s=suggest(r.w).slice(0,6);
    h+=`<p class="meta" style="font-size:17px">Todavía no tengo «${esc(r.w)}». Prueba sin conjugar (por ejemplo, «correr» en vez de «corrimos»).</p>${s.length?`<p class="sm">¿Quisiste decir? ${s.map(x=>wBtn(x.k)).join(' ')}</p>`:''}<p><button class="pri" data-propose="${esc(r.w)}">Proponer «${esc(r.w)}»</button></p>`;
  }
  h+=`<p style="margin-top:22px"><button id="volver">← Volver al inicio</button></p>`;
  return h;
}
function show(w,rec){
  if(!DIC){S.word=w;return}
  const r=lookup(w);S.word=r.w;
  CUR=r;
  $('#ficha').innerHTML=fichaHTML(r);$('#ficha').hidden=false;$('#inicio').hidden=true;
  if(rec&&(r.prop.length||r.wik.length||reverse(r.w,r.prop).length))tick();
  if(rec&&(r.prop.length||r.wik.length)){HIS=HIS.filter(h=>h.w!==r.w);HIS.unshift({w:r.w,t:Date.now()});HIS=HIS.slice(0,300);lsSet('dic-historial',HIS)}
}
/* Cada palabra tiene su enlace (#palabra/parcero): sirve para compartir y para el botón Atrás. */
let REC=false;
function go(w){
  w=cleanW(w);if(!w)return;
  $('#sug').hidden=true;$('#q').blur();
  const h='#palabra/'+encodeURIComponent(w);REC=true;
  if(location.hash===h)route();else location.hash=h;
}
function home(){S.word='';$('#ficha').hidden=true;$('#inicio').hidden=false;$('#q').value='';renderInicio()}

/* ---------- inicio ---------- */
function dayN(){const d=new Date();return Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/864e5)}
function renderInicio(){
  if(!DIC)return;
  const pool=DIC.P.filter(e=>!e.vulgar),e=pool[(dayN()*7919)%pool.length];
  renderRacha();
  const b=$('#pdd');b.dataset.w=e.palabra;b.hidden=false;
  b.innerHTML=`<small>Palabra del día · ${esc(e.etiqueta)}</small><b>${esc(e.palabra)}</b><span>${esc(e.definicion)}</span>${e.ejemplo?`<em>«${esc(e.ejemplo)}»</em>`:''}`;
  $('#hisH').hidden=!HIS.length;$('#hisMini').innerHTML=HIS.slice(0,10).map(h=>`<button class="chip" data-w="${esc(h.w)}">${esc(h.w)}</button>`).join('');
  const seeds=['fui','dámelo','senpai','parcero','dantian','manhwa','xq','isekai','chévere','tsundere','hyung','boludo'].filter(w=>{const r=lookup(w);return(r.prop.length||r.wik.length)&&!r.prop.some(e=>e.vulgar)});
  $('#semillas').innerHTML=seeds.map(w=>`<button class="chip" data-w="${esc(w)}">${esc(w)}</button>`).join('');
}

/* ---------- explorar ---------- */
function vis(){return DIC.ALL.filter(e=>!($('#ocVul').checked&&e.vulgar))}
function renderExplorar(){
  if(!DIC)return;
  const P=vis(),tc=new Map(),pc=new Map();
  for(const e of P){tc.set(e._tema,(tc.get(e._tema)||0)+1);for(const p of e._paises)pc.set(p,(pc.get(p)||0)+1)}
  const chip=(k,n,type,on)=>`<button class="chip${on?' on':''}" data-${type}="${esc(k)}" aria-pressed="${on}">${esc(k)}<b>${n}</b></button>`;
  $('#temas').innerHTML=[...tc].sort((a,b)=>b[1]-a[1]).map(([k,n])=>chip(k,n,'tema',S.tema===k)).join('');
  $('#paises').innerHTML=[...pc].sort((a,b)=>b[1]-a[1]||nat(a[0],b[0])).map(([k,n])=>chip(k,n,'pais',S.pais===k)).join('');
  let L=P;
  if(S.tema)L=L.filter(e=>e._tema===S.tema);
  if(S.pais)L=L.filter(e=>e._paises.includes(S.pais));
  const any=S.tema||S.pais;
  $('#exH').hidden=!any;$('#exH').textContent=any?`${[S.tema,S.pais].filter(Boolean).join(' · ')}: ${L.length} palabras`:'';
  $('#exList').innerHTML=any?L.slice().sort((a,b)=>nat(a.palabra,b.palabra)).map(e=>`<li><button data-w="${esc(e.palabra)}"><b>${esc(e.palabra)}${e.vulgar?' <span class="vul">⚠</span>':''}</b><small>${esc(e.definicion)}</small></button></li>`).join(''):'';
}
$('#ocVul').checked=lsGet('dic-ocultar-vulgares',false);
$('#ocVul').addEventListener('change',()=>{lsSet('dic-ocultar-vulgares',$('#ocVul').checked);renderExplorar()});

/* ---------- mis palabras ---------- */
let clrArm=0;
function renderMis(){
  const it=(w,sub)=>`<li><button data-w="${esc(w)}"><b>${esc(w)}</b>${sub?`<small>${esc(sub)}</small>`:''}</button></li>`;
  const def=w=>{if(!DIC)return'';const r=lookup(w);return r.prop[0]?.definicion||r.wik[0]?.e.cats?.[0]?.defs?.[0]||''};
  $('#favList').innerHTML=FAV.length?FAV.map(w=>it(w,def(w))).join(''):'<li class="meta">Toca «☆ Guardar» en una palabra para tenerla aquí y repasarla.</li>';
  const fm=new Intl.DateTimeFormat('es',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});
  $('#hisList').innerHTML=HIS.length?HIS.slice(0,100).map(h=>it(h.w,fm.format(h.t))).join(''):'<li class="meta">Aquí verás lo último que buscaste.</li>';
  $('#hisClr').hidden=!HIS.length;$('#hisClr').textContent='Borrar historial';clrArm=0;
}
$('#hisClr').onclick=()=>{
  if(!clrArm){clrArm=1;$('#hisClr').textContent='Toca otra vez para borrar todo';return}
  HIS=[];lsSet('dic-historial',HIS);renderMis();toast('Historial borrado');
};

/* ---------- juego ---------- */
const G={};let BEST2=lsGet('dic-records2',{});
const GKEYS=['pais','ono','def'],QMS=10000;
const shuf=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
function bestTxt(){for(const k of GKEYS)$('#best-'+k).textContent=BEST2[k]!=null?`Tu mejor marca: ${BEST2[k]} puntos`:''}
function startGame(kind){
  if(!DIC)return;
  const P=DIC.P.filter(e=>!e.vulgar);let qs=[];
  if(kind==='pais'){
    const one=P.filter(e=>e._tema==='Jerga'&&e._paises.length===1);
    const all=[...new Set(one.map(e=>e._paises[0]))];
    qs=shuf(one).slice(0,10).map(e=>({q:e.palabra,sub:e.definicion,ok:e._paises[0],opts:shuf([e._paises[0],...shuf(all.filter(p=>p!==e._paises[0])).slice(0,3)]),w:e.palabra,hide:true}));
  }else if(kind==='ono'){
    const on=P.filter(e=>e._ono);
    qs=shuf(on).slice(0,10).map(e=>({q:'',sub:e.definicion.replace(new RegExp(e.palabra.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'),'…'),ok:e.palabra,opts:shuf([e.palabra,...shuf(on.filter(x=>x!==e).map(x=>x.palabra)).slice(0,3)]),w:e.palabra}));
  }else{
    qs=shuf(P).slice(0,10).map(e=>{const o=shuf(P.filter(x=>x!==e&&x._tema!==e._tema)).slice(0,3);return{q:e.palabra,ok:e.definicion,opts:shuf([e.definicion,...o.map(x=>x.definicion)]),w:e.palabra,long:true}});
  }
  stopT();Object.assign(G,{kind,qs,i:0,pts:0,hits:0,done:false});
  $('#gMenu').hidden=true;$('#gPlay').hidden=false;drawQ();
}
const gTitle={pais:'¿De qué país es?',ono:'¿Qué onomatopeya es?',def:'¿Qué significa?'};
function stopT(){if(G.tm){clearInterval(G.tm);G.tm=null}}
function drawQ(){
  const x=G.qs[G.i];G.ans=null;
  $('#gPlay').innerHTML=`<div class="gcard"><div class="row" style="justify-content:space-between"><b>${gTitle[G.kind]}</b><span class="meta">${G.i+1} de ${G.qs.length} · ${G.pts} puntos</span></div>
  <div class="bar"><i style="width:${G.i/G.qs.length*100}%"></i></div>
  <div class="timer" id="gT" role="timer" aria-label="Tiempo"><i style="width:100%"></i></div><p class="meta" id="gTs" style="margin:0;text-align:end">10 s</p>
  ${x.q?`<p class="gq">${esc(x.q)}</p>`:''}${x.sub&&!x.hide?`<p class="gdef">${esc(x.sub)}</p>`:''}
  <div class="opts" ${x.long?'style="grid-template-columns:minmax(0,1fr)"':''}>${x.opts.map((o,i)=>`<button data-opt="${i}" ${x.long?'style="text-align:start;padding:12px 18px;font-weight:500;line-height:1.35"':''}>${esc(o)}</button>`).join('')}</div>
  <div id="gFb"></div></div><p style="margin-top:14px"><button class="lnk" id="gSalir">Salir del juego</button></p>`;
  G.t0=Date.now();stopT();
  G.tm=setInterval(()=>{
    const left=Math.max(0,QMS-(Date.now()-G.t0)),t=$('#gT');if(!t){stopT();return}
    t.firstElementChild.style.width=(left/QMS*100)+'%';t.classList.toggle('low',left<3000);$('#gTs').textContent=Math.ceil(left/1000)+' s';
    if(left<=0)answer(-1);
  },100);
}
function answer(i){
  if(G.ans!=null)return;stopT();
  const x=G.qs[G.i];G.ans=i;const left=Math.max(0,QMS-(Date.now()-G.t0));
  const good=i>=0&&x.opts[i]===x.ok,gain=good?100+Math.round(left/100):0;G.pts+=gain;if(good)G.hits++;
  document.querySelectorAll('[data-opt]').forEach((b,j)=>{b.disabled=true;if(x.opts[j]===x.ok)b.classList.add('ok');else if(j===i)b.classList.add('no')});
  const last=G.i===G.qs.length-1;
  $('#gFb').innerHTML=`<p style="margin:16px 0 8px;font-weight:700;color:${good?'var(--ok)':'var(--bad)'}">${good?`¡Bien! +${gain} puntos`:i<0?'¡Se acabó el tiempo!':'Casi.'}</p>${x.hide?`<p class="gdef">${esc(x.sub)}</p>`:''}<div class="row"><button class="pri" id="gNext">${last?'Ver resultado':'Siguiente'}</button><button data-w="${esc(x.w)}">Ver ficha de ${esc(x.w)}</button></div>`;
  $('#gNext').focus();
}
function next(){
  if(G.i<G.qs.length-1){G.i++;drawQ();return}
  stopT();tick();
  const prev=BEST2[G.kind],rec=prev==null||G.pts>prev;if(rec){BEST2[G.kind]=G.pts;lsSet('dic-records2',BEST2)}
  $('#gPlay').innerHTML=`<div class="gcard"><p class="meta">${gTitle[G.kind]}</p><p class="gq">${G.pts} puntos</p><p class="meta">${G.hits} de ${G.qs.length} aciertos</p><p>${rec&&prev!=null?'¡Nueva mejor marca!':G.hits>=8?'Te la sabes.':G.hits>=5?'Nada mal.':'Sigue jugando y vas a aprender un montón.'}</p>
  <div class="row"><button class="pri" data-game="${G.kind}">Jugar otra vez</button><button id="gSalir">Ver los juegos</button></div></div>`;
  bestTxt();
}
/* ---------- clicks ---------- */
document.addEventListener('click',e=>{
  const t=e.target;
  const w=t.closest('[data-w]');if(w){go(w.dataset.w);return}
  const f=t.closest('[data-fav]');if(f){const k=f.dataset.fav;FAV=FAV.includes(k)?FAV.filter(x=>x!==k):[k,...FAV];lsSet('dic-favoritos',FAV);const on=FAV.includes(k);f.classList.toggle('on',on);f.setAttribute('aria-pressed',on);f.textContent=on?'★ En favoritos':'☆ Guardar';toast(on?'Guardada en favoritos':'Quitada de favoritos');return}
  const tm=t.closest('[data-tema]');if(tm){S.tema=S.tema===tm.dataset.tema?'':tm.dataset.tema;renderExplorar();return}
  const ps=t.closest('[data-pais]');if(ps){S.pais=S.pais===ps.dataset.pais?'':ps.dataset.pais;renderExplorar();return}
  const sy=t.closest('[data-say]');if(sy){say(sy.dataset.say,sy.dataset.lang||'es');return}
  const pr=t.closest('[data-propose]');if(pr){openProp(pr.dataset.propose);return}
  if(t.closest('#shBtn')){shareCard();return}
  if(t.id==='toRev'){e.preventDefault();$('#revBox').scrollIntoView({behavior:'smooth'});return}
  const g=t.closest('[data-game]');if(g){startGame(g.dataset.game);return}
  const o=t.closest('[data-opt]');if(o){answer(+o.dataset.opt);return}
  if(t.id==='gNext'){next();return}
  if(t.id==='gSalir'){stopT();$('#gPlay').hidden=true;$('#gMenu').hidden=false;bestTxt();return}
  if(t.id==='volver'){location.hash='buscar';scrollTo({top:0});return}
  if(t.id==='pdd'||t.closest('#pdd')){tick();go($('#pdd').dataset.w);return}
});
$('#goCred').onclick=()=>{location.hash='creditos';scrollTo({top:0})};
$('nav.tabs').addEventListener('click',e=>{if(e.target.closest('a'))scrollTo({top:0})});

/* ---------- propuestas de lectores (por correo, hasta que haya servidor) ---------- */
const PAISES=['Argentina','Bolivia','Chile','Colombia','Costa Rica','Cuba','Ecuador','El Salvador','España','Guatemala','Honduras','México','Nicaragua','Panamá','Paraguay','Perú','Puerto Rico','Rep. Dominicana','Uruguay','Venezuela','Latinoamérica'];
$('#pP').innerHTML=PAISES.map(p=>`<option>${esc(p)}</option>`).join('');
$('#pT').addEventListener('change',()=>{$('#pPw').hidden=$('#pT').value!=='Jerga'});
function openProp(w){
  $('#pForm').reset();$('#pPw').hidden=true;$('#pW').value=w||'';$('#pMsg').textContent='';$('#pSend').disabled=false;
  $('#prop').hidden=false;setTimeout(()=>(w?$('#pD'):$('#pW')).focus(),30);
}
$('#pX').onclick=()=>{$('#prop').hidden=true};
$('#prop').addEventListener('click',e=>{if(e.target.id==='prop'){$('#prop').hidden=true}});
addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#prop').hidden){$('#prop').hidden=true}});
const CORREO='contacto@beltec.me';
$('#pForm').addEventListener('submit',e=>{
  e.preventDefault();const msg=$('#pMsg');
  const it={palabra:clip($('#pW').value,40),definicion:clip($('#pD').value,300),etiqueta:$('#pT').value==='Jerga'?'Jerga · '+$('#pP').value:$('#pT').value,ejemplo:clip($('#pE').value,160),obra:clip($('#pO').value,80),vulgar:$('#pV').checked};
  if(!it.palabra||it.definicion.length<3){msg.textContent='Escribe la palabra y qué significa.';return}
  if(!$('#pOk').checked){msg.textContent='Marca la casilla para aceptar que se use tu texto.';return}
  const cuerpo=[`Palabra: ${it.palabra}`,`Significado: ${it.definicion}`,`Etiqueta: ${it.etiqueta}`,...(it.ejemplo?[`Ejemplo: ${it.ejemplo}`]:[]),...(it.obra?[`Vista en: ${it.obra}`]:[]),`Vulgar: ${it.vulgar?'sí':'no'}`,'','Acepto que mi texto se use en el diccionario.'].join('\r\n');
  location.href=`mailto:${CORREO}?subject=${encodeURIComponent('Propuesta para Pa\'labra: '+it.palabra)}&body=${encodeURIComponent(cuerpo)}`;
  msg.textContent=`Se abre tu correo con la propuesta lista: solo dale a enviar. Si no se abre, escríbenos a ${CORREO}.`;
});

/* ---------- vistas ---------- */
const VIEWS=['buscar','explorar','jugar','mis-palabras','creditos'];
function route(){
  const raw=location.hash.slice(1),rec=REC;REC=false;
  let w='';if(raw.startsWith('palabra/')){try{w=cleanW(decodeURIComponent(raw.slice(8)))}catch{}}
  const v=VIEWS.includes(raw)?raw:'buscar';
  S.view=v;
  for(const x of VIEWS)$('#v-'+x).hidden=x!==v;
  document.querySelectorAll('nav.tabs a').forEach(a=>{if(a.dataset.v===v)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  if(v==='mis-palabras')renderMis();
  if(v==='jugar')bestTxt();else if(G.tm){stopT();$('#gPlay').hidden=true;$('#gMenu').hidden=false}
  if(v==='explorar')renderExplorar();
  if(w){$('#q').value=w;show(w,rec);if(rec)scrollTo({top:0})}else if(v==='buscar')home();
  document.title=w?`${w} · Pa'labra`:"Pa'labra: diccionario pa' leer";
}
addEventListener('hashchange',route);

/* ---------- sin internet ---------- */
/* Se registra cuando el diccionario ya cargó, para no descargarlo dos veces.
   En la app de Android no hace falta: los archivos ya van dentro. */
function offline(){if('serviceWorker' in navigator&&!window.Capacitor)navigator.serviceWorker.register('sw.js').catch(()=>{})}

route();load();
}
