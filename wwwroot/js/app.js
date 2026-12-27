const K='arenahub-v1',SESSION='arenahub-session-v2',GAMES=['CS2','League of Legends','Valorant','Dota 2','Rocket League','FC 26'],
FORMATS=['Единични елиминации','Двойни елиминации','Всеки срещу всеки','Групи + плейофи'],
ROLE={org:'Организатор',player:'Участник',admin:'Администратор',viewer:'Зрител',moderator:'Модератор'},
SIGNUP_ROLES=['org','player','viewer','moderator'],
STREAMS=[{id:'s1',t:'CS2 Зимна купа – четвъртфинал',by:'Мария',v:128,h:200},{id:'s2',t:'Коментар на живо: Valorant лига',by:'Петър',v:64,h:310},{id:'s3',t:'Тренировъчен мач – Rocket League',by:'Мария',v:23,h:150}];
const seed=()=>({me:'u1',users:[
{id:'u1',name:'Иван',role:'org'},{id:'u2',name:'Петър',role:'player'},{id:'u3',name:'Мария',role:'player'},
{id:'u4',name:'Ана',role:'admin'},{id:'u5',name:'Георги',role:'viewer'}],
t:[{id:'t1',name:'Зимна купа CS2',game:'CS2',max:8,format:FORMATS[0],prize:'500 лв.',desc:'Отворен турнир за любители. Игрите са в събота и неделя.',rules:'1. Без чийтове и външен софтуер.\n2. Карти по вето.\n3. Закъснение над 10 мин. = служебна загуба.',owner:'u1',approval:true,players:[{uid:'u2',st:'approved'}]}],
reports:[],ev:[],chat:{}});
let db;try{db=JSON.parse(localStorage.getItem(K))}catch(e){}
db=db||seed();
db.suspicions=db.suspicions||[];
let sessionId=localStorage.getItem(SESSION);
if(!db.users.some(u=>u.id===sessionId)){sessionId=null;localStorage.removeItem(SESSION)}
if(sessionId)db.me=sessionId;
const save=()=>{try{localStorage.setItem(K,JSON.stringify(db))}catch(e){}};
const $=id=>document.getElementById(id),
esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
me=()=>db.users.find(u=>u.id===db.me),un=id=>(db.users.find(u=>u.id===id)||{name:'?'}).name,
nid=p=>p+Math.random().toString(36).slice(2,8);
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
async function hashPassword(password,saltHex){
  if(!globalThis.crypto||!globalThis.crypto.subtle)throw new Error('Web Crypto is unavailable');
  const salt=saltHex?Uint8Array.from(saltHex.match(/.{2}/g),b=>parseInt(b,16)):crypto.getRandomValues(new Uint8Array(16));
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},key,256);
  return {salt:saltHex||hex(salt),hash:hex(new Uint8Array(bits))};
}
let ui={tab:'tour',tid:null,sid:null,note:'',authMode:'login',loginName:''},shareStream=null,raf=0;

const tabsFor=r=>[['tour','Турнири'],['streams','Стриймове'],
 ...(r==='org'?[['new','Нов турнир'],['reports','Доклади']]:[]),
 ...(r==='player'?[['evid','Моите доказателства']]:[]),
 ...(r==='moderator'?[['suspicions','Сигнали за играчи']]:[]),
 ...(r==='admin'?[['mod','Модерация']]:[])];

function render(){
  if(!sessionId){
    $('account').innerHTML='';
    $('nav').hidden=true;
    $('app').innerHTML=(ui.note?`<div class="msg" role="status">${esc(ui.note)}</div>`:'')+vAuth();
    ui.note='';
    return;
  }
  const m=me();
  $('nav').hidden=false;
  $('account').innerHTML=`<span class="mu">${esc(m.name)} · ${ROLE[m.role]}</span><button class="btn g s" data-a="logout">Изход</button>`;
  if(!tabsFor(m.role).some(t=>t[0]===ui.tab))ui.tab='tour';
  $('nav').innerHTML=tabsFor(m.role).map(([k,l])=>`<button data-a="tab" data-x="${k}" class="${ui.tab===k&&!ui.tid?'on':''}">${l}</button>`).join('');
  const v={tour:vTour,streams:vStreams,new:vNew,reports:vReports,evid:vEvid,mod:vMod,suspicions:vSuspicions}[ui.tab]();
  $('app').innerHTML=(ui.note?`<div class="msg" role="status">${esc(ui.note)}</div>`:'')+v;
  ui.note='';
  const sv=$('sv');if(sv&&shareStream)sv.srcObject=shareStream;
  if($('cv')&&!raf){raf=1;anim()}
}

function vAuth(){
  const form=ui.authMode==='login'
    ?`<h2 id="auth-title">Влез в ArenaHub</h2><p class="mu">Въведи името и паролата на профила си.</p>
      <form data-f="login"><label for="auth-name">Име</label><input id="auth-name" name="name" maxlength="40" autocomplete="username" value="${esc(ui.loginName)}" required>
      <label for="auth-password">Парола</label><input id="auth-password" name="password" type="password" maxlength="128" autocomplete="current-password" required>
      <button class="btn">Вход</button></form><p><button type="button" class="btn g s" data-a="authmode" data-x="reset">Забравена парола?</button></p>`
    :ui.authMode==='signup'
    ?`<h2 id="auth-title">Създай профил</h2><p class="mu">Регистрирай име и парола, след което влез в профила.</p>
      <form data-f="signup"><label for="auth-name">Име</label><input id="auth-name" name="name" maxlength="40" autocomplete="username" required>
      <label for="auth-password">Парола (поне 8 знака)</label><input id="auth-password" name="password" type="password" minlength="8" maxlength="128" autocomplete="new-password" required>
      <label for="recovery-question">Въпрос за възстановяване</label><input id="recovery-question" name="question" maxlength="120" placeholder="Напр. Коя е любимата ти храна?" required>
      <label for="recovery-answer">Отговор за възстановяване</label><input id="recovery-answer" name="answer" maxlength="128" autocomplete="off" required>
      <label for="auth-role">Роля</label><select id="auth-role" name="role" required>${SIGNUP_ROLES.map(r=>`<option value="${r}">${ROLE[r]}</option>`).join('')}</select>
      <button class="btn">Създай профил</button></form>`
    :`<h2 id="auth-title">Възстанови паролата</h2><p class="mu">Потвърди отговора на въпроса за профила и избери нова парола.</p>
      <form data-f="reset-password"><label for="reset-name">Име на профила</label><input id="reset-name" name="name" maxlength="40" autocomplete="username" required>
      <p id="reset-question" class="mu" aria-live="polite">Въведи име, за да видиш въпроса си.</p>
      <label for="reset-answer">Отговор</label><input id="reset-answer" name="answer" maxlength="128" autocomplete="off" required>
      <label for="reset-password">Нова парола (поне 8 знака)</label><input id="reset-password" name="password" type="password" minlength="8" maxlength="128" autocomplete="new-password" required>
      <label for="reset-confirm">Повтори новата парола</label><input id="reset-confirm" name="confirmPassword" type="password" minlength="8" maxlength="128" autocomplete="new-password" required>
      <button class="btn">Запази новата парола</button></form><p><button type="button" class="btn g s" data-a="authmode" data-x="login">← Към вход</button></p>`;
  return `<section class="auth-layout"><div class="auth-intro"><span class="auth-mark">ArenaHub · Турнири и общност</span>
    <h1>Играй. Състезавай се. Побеждавай.</h1><p class="mu">Намери турнири, следи мачове и бъди част от гейминг общността.</p></div>
    <div class="card auth-card"><div class="auth-tabs" role="tablist" aria-label="Избор на достъп">
    <button type="button" role="tab" aria-selected="${ui.authMode==='login'}" class="${ui.authMode==='login'?'on':''}" data-a="authmode" data-x="login">Вход</button>
    <button type="button" role="tab" aria-selected="${ui.authMode==='signup'}" class="${ui.authMode==='signup'?'on':''}" data-a="authmode" data-x="signup">Регистрация</button></div>
    ${form}<p class="auth-disclaimer">Демонстрационен режим: профилите, хешираните пароли и отговори се пазят само в този браузър. Въпросите за възстановяване могат да се отгатнат; не използвай важна или повтаряна парола/дума. Няма сървърна автентикация.</p></div></section>`;
}

function vTour(){
  if(ui.tid)return vDetail(db.t.find(t=>t.id===ui.tid));
  if(!db.t.length)return '<div class="card">Още няма турнири. Организаторите могат да създадат първия от „Нов турнир“.</div>';
  return `<h1>Турнири</h1><div class="grid">${db.t.map(t=>{
    const n=t.players.filter(p=>p.st==='approved').length;
    return `<div class="card"><h3>${esc(t.name)}</h3><p class="mu">${esc(t.game)} · ${esc(t.format)}</p>
    <p>Награда: <b>${esc(t.prize)||'—'}</b></p>
    <div class="row"><span class="tag ${n>=t.max?'bad':'ok'}">${n}/${t.max} места</span><span class="tag">${t.approval?'С одобрение':'Свободен вход'}</span></div>
    <p><button class="btn s" data-a="open" data-x="${t.id}">Отвори</button></p></div>`}).join('')}</div>`;
}
function vNew(){
  return `<h1>Нов турнир</h1><form class="card" data-f="new">
  <label>Име</label><input name="name" required maxlength="60">
  <label>Игра</label><select name="game">${GAMES.map(g=>`<option>${g}</option>`).join('')}</select>
  <label>Формат</label><select name="format">${FORMATS.map(g=>`<option>${g}</option>`).join('')}</select>
  <label>Брой участници/отбори</label><input name="max" type="number" min="2" max="128" value="8" required>
  <label>Награда</label><input name="prize" placeholder="напр. 500 лв. или тофи за победителя">
  <label>Описание</label><textarea name="desc" rows="3"></textarea>
  <label>Правила</label><textarea name="rules" rows="5" placeholder="По един ред за правило"></textarea>
  <label><input type="checkbox" name="approval" style="width:auto"> Участието изисква моето одобрение</label>
  <p><button class="btn">Създай турнира</button></p></form>`;
}
function vDetail(t){
  const m=me(),own=t.owner===m.id,mine=t.players.find(p=>p.uid===m.id),
  n=t.players.filter(p=>p.st==='approved').length,st={approved:['Одобрен','ok'],pending:['Чака одобрение','wr'],rejected:['Отказан','bad']};
  let join='';
  if(m.role==='player'){
    join=mine?`<p>Статус: <span class="tag ${st[mine.st][1]}">${st[mine.st][0]}</span> <button class="btn g s" data-a="leave" data-x="${t.id}">Откажи участие</button></p>`
    :`<p><button class="btn" data-a="join" data-x="${t.id}">${t.approval?'Изпрати заявка':'Запиши се'}</button></p>`;
  }
  const rows=t.players.map(p=>{
    const open=db.ev.some(e=>e.tid===t.id&&e.uid===p.uid&&e.st==='requested'),u=db.users.find(x=>x.id===p.uid);
    let act='';
    if(own&&p.st==='pending')act=`<button class="btn ok s" data-a="appr" data-x="${t.id}" data-y="${p.uid}">Одобри</button> <button class="btn g s" data-a="rej" data-x="${t.id}" data-y="${p.uid}">Откажи</button>`;
    if(own&&p.st==='approved')act=open?'<span class="tag wr">Проверка в ход</span>':`<button class="btn g s" data-a="reqev" data-x="${t.id}" data-y="${p.uid}">Поискай доказателство</button>`;
    return `<tr><td>${esc(un(p.uid))}${u&&u.banned?' <span class="tag bad">блокиран</span>':''}</td><td><span class="tag ${st[p.st][1]}">${st[p.st][0]}</span></td><td>${act}</td></tr>`}).join('');
  const evs=(own||m.role==='admin')?db.ev.filter(e=>e.tid===t.id):[];
  const edit=own?`<div class="sec card"><h3>Редактирай описание и правила</h3><form data-f="edit" data-x="${t.id}">
    <label>Описание</label><textarea name="desc" rows="3">${esc(t.desc)}</textarea>
    <label>Правила</label><textarea name="rules" rows="6">${esc(t.rules)}</textarea>
    <p><button class="btn">Запази</button></p></form></div>`:'';
  const rep=m.role==='admin'&&t.players.length?`<div class="sec card"><h3>Докладвай съмнителен играч на организатора</h3><form data-f="report" data-x="${t.id}">
    <label>Играч</label><select name="uid">${t.players.map(p=>`<option value="${p.uid}">${esc(un(p.uid))}</option>`).join('')}</select>
    <label>Причина</label><textarea name="reason" rows="2" required></textarea>
    <p><button class="btn">Изпрати доклад до ${esc(un(t.owner))}</button></p></form></div>`:'';
  return `<p><button class="btn g s" data-a="back">← Всички турнири</button></p>
  <h1>${esc(t.name)}</h1>
  <div class="row"><span class="tag">${esc(t.game)}</span><span class="tag">${esc(t.format)}</span><span class="tag">Награда: ${esc(t.prize)||'—'}</span><span class="tag">${n}/${t.max} места</span><span class="tag">Организатор: ${esc(un(t.owner))}</span></div>
  ${join}
  <div class="sec card"><h3>Описание</h3><pre>${esc(t.desc)||'Няма описание.'}</pre></div>
  <div class="sec card"><h3>Правила</h3><pre>${esc(t.rules)||'Организаторът още не е добавил правила.'}</pre></div>
  <div class="sec card"><h3>Участници</h3>${t.players.length?`<table><tr><th>Играч</th><th>Статус</th><th></th></tr>${rows}</table>`:'<p class="mu">Още няма записани участници.</p>'}</div>
  ${evs.length?`<div class="sec card"><h3>Доказателства</h3>${evs.map(evCard).join('')}</div>`:''}
  ${edit}${rep}`;
}
const evCard=e=>`<p><b>${esc(un(e.uid))}</b> – ${e.st==='requested'?'<span class="tag wr">чакаме отговор</span>':`<span class="tag ok">изпратено</span> ${esc(e.file)}`}
 ${e.img?`<br><img class="pv" src="${e.img}" alt="Доказателство">`:''}</p>`;

function vReports(){
  const mine=db.reports.filter(r=>(db.t.find(t=>t.id===r.tid)||{}).owner===db.me),
  L={new:['Нов','wr'],action:['Предприети мерки','ok'],dismissed:['Отхвърлен','bad']};
  return `<h1>Доклади от администратори</h1>`+(mine.length?`<div class="card"><table><tr><th>Турнир</th><th>Играч</th><th>Причина</th><th>От</th><th>Статус</th></tr>${mine.map(r=>`<tr>
  <td>${esc(db.t.find(t=>t.id===r.tid).name)}</td><td>${esc(un(r.uid))}</td><td>${esc(r.reason)}</td><td>${esc(un(r.by))}</td>
  <td><span class="tag ${L[r.st][1]}">${L[r.st][0]}</span>${r.st==='new'?`<br><button class="btn ok s" data-a="rep" data-x="${r.id}" data-y="action">Предприех мерки</button> <button class="btn g s" data-a="rep" data-x="${r.id}" data-y="dismissed">Отхвърли</button>`:''}</td></tr>`).join('')}</table></div>`
  :'<div class="card">Няма доклади за твоите турнири.</div>');
}

function suspicionPlayers(tournamentId){
  const tournament=db.t.find(t=>t.id===tournamentId);
  if(!tournament||!tournament.players.length)return '<option value="" disabled selected>Няма записани играчи</option>';
  return '<option value="" disabled selected>Избери играч</option>'+tournament.players.map(p=>
    `<option value="${esc(p.uid)}">${esc(un(p.uid))}</option>`).join('');
}

function vSuspicions(){
  const rows=db.suspicions.map(r=>`<tr><td>${esc((db.t.find(t=>t.id===r.tid)||{name:'Турнир'}).name)}</td>
    <td>${esc(un(r.uid))}</td><td>${esc(r.reason)}</td><td>${esc(un(r.by))}</td></tr>`).join('');
  return `<h1>Сигнали за играчи</h1>
    <p class="mu">Изпрати сигнал за играч, регистриран в избрания турнир. Сигналът записва описание за преглед, без автоматично да наказва играча.</p>
    ${db.t.length?`<form class="card" data-f="suspicion">
      <label for="suspicion-tournament">Турнир</label>
      <select id="suspicion-tournament" name="tid" required>
        <option value="" disabled selected>Избери турнир</option>
        ${db.t.map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}
      </select>
      <label for="suspicion-player">Играч</label>
      <select id="suspicion-player" name="uid" required>
        <option value="" disabled selected>Първо избери турнир</option>
      </select>
      <label for="suspicion-reason">Описание на подозрението</label>
      <textarea id="suspicion-reason" name="reason" rows="4" maxlength="1000" required></textarea>
      <p><button class="btn">Изпрати сигнал</button></p>
    </form>`:'<div class="card">Няма турнири, за които да се подаде сигнал.</div>'}
    <div class="sec"><h2>Подадени сигнали</h2>${rows?
      `<div class="card"><table><tr><th>Турнир</th><th>Играч</th><th>Описание</th><th>Подал</th></tr>${rows}</table></div>`:
      '<div class="card">Все още няма подадени сигнали.</div>'}</div>`;
}

function vEvid(){
  const mine=db.ev.filter(e=>e.uid===db.me);
  return `<h1>Доказателства</h1><p class="mu">Организаторът може да поиска проверка при съмнение. Тук качваш снимка/видео или споделяш екрана си.</p>`+
  (mine.length?mine.map(e=>{const t=db.t.find(x=>x.id===e.tid);
    return `<div class="card sec"><h3>${esc(t?t.name:'Турнир')}</h3>`+(e.st==='requested'?
    `<p>Организаторът поиска проверка.</p>
     <label>Снимка или видео</label><input type="file" accept="image/*,video/*" data-up="${e.id}">
     <p class="row"><button class="btn g" data-a="share" data-x="${e.id}">Сподели екрана</button></p>
     ${shareStream&&ui.share===e.id?`<video id="sv" autoplay muted playsinline></video><p><button class="btn" data-a="stopshare" data-x="${e.id}">Приключи и изпрати</button></p>`:''}`
    :evCard(e))+'</div>'}).join(''):'<div class="card sec">Няма заявки за доказателства.</div>');
}

function vMod(){
  return `<h1>Модерация</h1><div class="card"><h3>Профили</h3><table><tr><th>Име</th><th>Роля</th><th>Статус</th><th></th></tr>${db.users.filter(u=>u.role!=='admin').map(u=>`<tr>
  <td>${esc(u.name)}</td><td>${ROLE[u.role]}</td><td>${u.banned?'<span class="tag bad">Блокиран</span>':'<span class="tag ok">Активен</span>'}</td>
  <td><button class="btn g s" data-a="ban" data-x="${u.id}">${u.banned?'Отблокирай':'Блокирай'}</button></td></tr>`).join('')}</table></div>
  <div class="card sec"><h3>Съдържание</h3>${db.t.map(t=>`<p><b>${esc(t.name)}</b> <button class="btn g s" data-a="clr" data-x="${t.id}">Изчисти описание и правила</button><br><span class="mu">${esc(t.desc).slice(0,120)||'—'}</span></p>`).join('')||'<p class="mu">Няма турнири.</p>'}
  ${db.ev.filter(e=>e.st==='submitted').map(e=>`<p>Доказателство от ${esc(un(e.uid))}: ${esc(e.file)} <button class="btn g s" data-a="delev" data-x="${e.id}">Премахни</button></p>`).join('')}</div>`;
}

function vStreams(){
  if(ui.sid){
    const s=STREAMS.find(x=>x.id===ui.sid),ch=db.chat[s.id]||[];
    return `<p><button class="btn g s" data-a="unwatch">← Всички стриймове</button></p><h2>${esc(s.t)}</h2>
    <div style="position:relative"><canvas id="cv" width="640" height="360" role="img" aria-label="Демо стрийм"></canvas><span class="live">НА ЖИВО</span></div>
    <p class="mu">${esc(s.by)} · ${s.v+ch.length} гледащи</p>
    <div class="chat" id="chat">${ch.map(c=>`<div><b>${esc(un(c.u))}:</b> ${esc(c.m)}</div>`).join('')||'<span class="mu">Чатът е тих. Напиши първото съобщение.</span>'}</div>
    <form class="row" data-f="chat" data-x="${s.id}"><input name="m" maxlength="140" placeholder="Съобщение" required style="flex:1"><button class="btn">Изпрати</button></form>`;
  }
  return `<h1>Стриймове на живо</h1><div class="grid">${STREAMS.map(s=>`<div class="card"><span class="tag bad">НА ЖИВО</span><h3 style="margin-top:.5rem">${esc(s.t)}</h3>
  <p class="mu">${esc(s.by)} · ${s.v} гледащи</p><button class="btn s" data-a="watch" data-x="${s.id}">Гледай</button></div>`).join('')}</div>
  <p class="mu sec">Стриймовете са демонстрационни; за истинско видео е нужен стрийминг сървър.</p>`;
}

window.addEventListener('storage',e=>{
  if(e.key!==K||!e.newValue)return;
  try{
    const updated=JSON.parse(e.newValue);
    if(!updated||!Array.isArray(updated.users)||!Array.isArray(updated.t))return;
    db=updated;
    db.suspicions=db.suspicions||[];
    if(!sessionId||!db.users.some(u=>u.id===sessionId))return;
    db.me=sessionId;
    render();
  }catch(error){
    console.error('Could not sync ArenaHub data from another tab.',error);
  }
});

function anim(){
  const c=$('cv');if(!c){raf=0;return}
  const x=c.getContext('2d'),t=performance.now()/1000,h=(STREAMS.findIndex(s=>s.id===ui.sid)+1)*70;
  const g=x.createLinearGradient(0,0,640,360);g.addColorStop(0,`hsl(${h+230} 50% 14%)`);g.addColorStop(1,`hsl(${h+300} 55% 22%)`);
  x.fillStyle=g;x.fillRect(0,0,640,360);
  for(let i=0;i<6;i++){x.fillStyle=`hsla(${h+i*40} 90% 62% / .55)`;x.beginPath();
    x.arc(320+Math.cos(t*.7+i*1.3)*230,180+Math.sin(t*.9+i*2)*120,18+i*5,0,7);x.fill()}
  x.fillStyle='#fff';x.font='bold 15px sans-serif';x.fillText('ДЕМО СТРИЙМ',16,344);
  requestAnimationFrame(anim);
}

const tById=id=>db.t.find(t=>t.id===id);
const A={
 tab:x=>{ui.tab=x;ui.tid=null;ui.sid=null},
 authmode:x=>{ui.authMode=x;ui.note='';if(x!=='login')ui.loginName=''},
 logout:()=>{sessionId=null;localStorage.removeItem(SESSION);ui={tab:'tour',tid:null,sid:null,note:'',authMode:'login'}},
 open:x=>{ui.tid=x},back:()=>{ui.tid=null},
 watch:x=>{ui.sid=x},unwatch:()=>{ui.sid=null},
 join:x=>{const t=tById(x),m=me();
  if(m.banned)return ui.note='Профилът ти е блокиран от администратор.';
  if(t.players.filter(p=>p.st==='approved').length>=t.max&&!t.approval)return ui.note='Турнирът е пълен.';
  t.players.push({uid:m.id,st:t.approval?'pending':'approved'});
  ui.note=t.approval?'Заявката е изпратена към организатора.':'Записан си за турнира.'},
 leave:x=>{const t=tById(x);t.players=t.players.filter(p=>p.uid!==db.me)},
 appr:(x,y)=>{const t=tById(x);
  if(t.players.filter(p=>p.st==='approved').length>=t.max)return ui.note='Няма свободни места.';
  t.players.find(p=>p.uid===y).st='approved'},
 rej:(x,y)=>{tById(x).players.find(p=>p.uid===y).st='rejected'},
 reqev:(x,y)=>{db.ev.push({id:nid('e'),tid:x,uid:y,st:'requested'});ui.note='Заявката за доказателство е изпратена.'},
 rep:(x,y)=>{db.reports.find(r=>r.id===x).st=y},
 ban:x=>{const u=db.users.find(u=>u.id===x);u.banned=!u.banned},
 clr:x=>{const t=tById(x);t.desc='';t.rules=''},
 delev:x=>{db.ev=db.ev.filter(e=>e.id!==x)},
 share:async x=>{try{shareStream=await navigator.mediaDevices.getDisplayMedia({video:true});ui.share=x;
  shareStream.getVideoTracks()[0].onended=()=>A.stopshare(x,null,true)}catch(e){ui.note='Споделянето на екрана не стартира.'}},
 stopshare:(x,_,auto)=>{if(shareStream)shareStream.getTracks().forEach(t=>t.stop());shareStream=null;ui.share=null;
  const e=db.ev.find(e=>e.id===x);if(e){e.st='submitted';e.file='Споделен екран (сесията приключи)'}if(auto){save();render()}}
};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;
  Promise.resolve(A[b.dataset.a](b.dataset.x,b.dataset.y)).then(()=>{save();render()})});
document.addEventListener('change',e=>{
  if(e.target.id==='suspicion-tournament'){
    const players=$('suspicion-player');
    if(players)players.innerHTML=suspicionPlayers(e.target.value);
    return;
  }
  const id=e.target.dataset.up,f=e.target.files&&e.target.files[0];if(!id||!f)return;
  const ev=db.ev.find(x=>x.id===id),done=img=>{ev.st='submitted';ev.file=f.name;if(img)ev.img=img;ui.note='Доказателството е изпратено.';save();render()};
  if(f.type.startsWith('image/')&&f.size<300000){const r=new FileReader();r.onload=()=>done(r.result);r.readAsDataURL(f)}else done()});
document.addEventListener('input',e=>{
  if(e.target.id!=='reset-name')return;
  const question=$('reset-question');
  if(!question)return;
  const name=String(e.target.value||'').trim().toLocaleLowerCase(),
    user=db.users.find(u=>u.name.trim().toLocaleLowerCase()===name);
  question.textContent=user&&user.recoveryQuestion
    ?user.recoveryQuestion
    :'Няма намерен въпрос за този профил.';
});
document.addEventListener('submit',async e=>{const f=e.target.dataset.f;if(!f)return;e.preventDefault();
  const d=Object.fromEntries(new FormData(e.target));
  if(f==='login'||f==='signup'){
    const name=String(d.name||'').trim(),password=String(d.password||''),normalizedName=name.toLocaleLowerCase();
    if(!name||password.length<8||password.length>128){
      ui.note='Въведи име и парола с дължина от 8 до 128 знака.';render();return;
    }
    if(f==='signup'){
      const role=String(d.role||'');
      if(!SIGNUP_ROLES.includes(role)){ui.note='Избери валидна роля.';render();return}
      const question=String(d.question||'').trim(),answer=String(d.answer||'').trim();
      if(!question||!answer){ui.note='Въведи въпрос и отговор за възстановяване.';render();return}
      if(db.users.some(u=>u.name.trim().toLocaleLowerCase()===normalizedName)){
        ui.note='Това име вече е заето.';render();return;
      }
      try{
        const credentials=await hashPassword(password),recovery=await hashPassword(answer.toLocaleLowerCase());
        db.users.push({id:nid('u'),name,role,passwordSalt:credentials.salt,passwordHash:credentials.hash,
          recoveryQuestion:question,recoverySalt:recovery.salt,recoveryHash:recovery.hash});
      }catch(error){
        ui.note='Браузърът не може да обработи паролата. Отвори сайта през localhost или HTTPS и опитай отново.';
        render();return;
      }
      ui.authMode='login';ui.loginName=name;ui.note='Профилът е създаден. Влез с името и паролата.';
      save();render();return;
    }
    const user=db.users.find(u=>u.name.trim().toLocaleLowerCase()===normalizedName&&u.passwordSalt&&u.passwordHash);
    if(!user){ui.note='Невалидно име или парола.';render();return}
    try{
      const credentials=await hashPassword(password,user.passwordSalt);
      if(credentials.hash!==user.passwordHash){ui.note='Невалидно име или парола.';render();return}
    }catch(error){
      ui.note='Браузърът не може да потвърди паролата. Отвори сайта през localhost или HTTPS и опитай отново.';
      render();return;
    }
    sessionId=user.id;db.me=user.id;localStorage.setItem(SESSION,sessionId);
    ui={tab:'tour',tid:null,sid:null,note:'',authMode:'login',loginName:''};
    save();render();return;
  }
  if(f==='reset-password'){
    const name=String(d.name||'').trim(),answer=String(d.answer||'').trim().toLocaleLowerCase(),
      password=String(d.password||''),confirmation=String(d.confirmPassword||''),
      user=db.users.find(u=>u.name.trim().toLocaleLowerCase()===name.toLocaleLowerCase());
    if(password.length<8||password.length>128){ui.note='Новата парола трябва да е между 8 и 128 знака.';render();return}
    if(password!==confirmation){ui.note='Паролите не съвпадат.';render();return}
    if(!user||!user.recoveryQuestion||!user.recoverySalt||!user.recoveryHash){
      ui.note='За този профил няма настроен въпрос за възстановяване. Създай нов профил.';
      render();return;
    }
    try{
      const recovery=await hashPassword(answer,user.recoverySalt);
      if(recovery.hash!==user.recoveryHash){ui.note='Невалиден отговор.';render();return}
      const credentials=await hashPassword(password);
      user.passwordSalt=credentials.salt;user.passwordHash=credentials.hash;
    }catch(error){
      ui.note='Браузърът не може да обработи възстановяването. Отвори сайта през localhost или HTTPS и опитай отново.';
      render();return;
    }
    ui.authMode='login';ui.loginName=name;ui.note='Паролата е сменена. Влез с новата парола.';
    save();render();return;
  }
  const x=e.target.dataset.x,m=me();
  if(f==='new'){db.t.unshift({id:nid('t'),name:d.name,game:d.game,format:d.format,max:+d.max,prize:d.prize,desc:d.desc,rules:d.rules,owner:m.id,approval:!!d.approval,players:[]});
    ui={tab:'tour',tid:null,sid:null,note:'Турнирът е създаден.'};ui.tid=db.t[0].id}
  if(f==='edit'){const t=tById(x);t.desc=d.desc;t.rules=d.rules;ui.note='Промените са запазени.'}
  if(f==='report'){db.reports.push({id:nid('r'),tid:x,uid:d.uid,reason:d.reason,by:m.id,st:'new'});ui.note='Докладът е изпратен до организатора.'}
  if(f==='suspicion'){
    if(m.role!=='moderator'){ui.note='Само модератор може да подава сигнали.';render();return}
    const tournament=db.t.find(t=>t.id===d.tid),player=tournament&&tournament.players.find(p=>p.uid===d.uid),
      reason=String(d.reason||'').trim();
    if(!player||!reason){ui.note='Избери турнир и записан играч и въведи описание.';render();return}
    db.suspicions.unshift({id:nid('s'),tid:tournament.id,uid:player.uid,reason,by:m.id});
    ui.note='Сигналът е записан.';
  }
  if(f==='chat'){if(m.banned)ui.note='Блокиран профил не може да пише в чата.';else(db.chat[x]=db.chat[x]||[]).push({u:m.id,m:d.m})}
  save();render();const c=$('chat');if(c)c.scrollTop=c.scrollHeight});
render();
