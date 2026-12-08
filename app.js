const K='arenahub-v1',GAMES=['CS2','League of Legends','Valorant','Dota 2','Rocket League','FC 26'],
FORMATS=['Единични елиминации','Двойни елиминации','Всеки срещу всеки','Групи + плейофи'],
ROLE={org:'Организатор',player:'Участник',admin:'Администратор',viewer:'Зрител',commentator:'Коментатор'},
STREAMS=[{id:'s1',t:'CS2 Зимна купа – четвъртфинал',by:'Мария',v:128,h:200},{id:'s2',t:'Коментар на живо: Valorant лига',by:'Петър',v:64,h:310},{id:'s3',t:'Тренировъчен мач – Rocket League',by:'Мария',v:23,h:150}];
// Данните идват от сървъра (SQLite база). Тук пазим само копие за показване.
const ME_KEY='arenahub-me';
let db={me:localStorage.getItem(ME_KEY)||'u1',users:[],t:[],reports:[],ev:[],chat:{},matches:[],comments:[],votes:[]};

// Всички заявки към сървъра минават оттук. При грешка показваме съобщението от API-то.
async function api(method,url,body){
  try{
    const response=await fetch(API_URL+url,{method,headers:{'Content-Type':'application/json','X-User-Id':db.me},body:body?JSON.stringify(body):undefined});
    const text=await response.text();
    const data=text?JSON.parse(text):{};
    if(!response.ok){ui.note=data.error||'Грешка при заявката.';return null}
    return data;
  }catch(error){
    ui.note='Няма връзка със сървъра. Провери дали ArenaHub.Api работи.';
    return null;
  }
}
async function loadState(){
  const state=await fetch(API_URL+'/api/state').then(r=>r.json());
  Object.assign(db,state);
}
async function refresh(){await loadState();render()}
const $=id=>document.getElementById(id),
esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
me=()=>db.users.find(u=>u.id===db.me),un=id=>(db.users.find(u=>u.id===id)||{name:'?'}).name,
nid=p=>p+Math.random().toString(36).slice(2,8);
let ui={tab:'tour',tid:null,sid:null,note:''},shareStream=null,raf=0;

const tabsFor=r=>[['tour','Турнири'],['streams','Стриймове'],['matches','Мачове'],
 ...(r==='org'?[['new','Нов турнир'],['reports','Доклади']]:[]),
 ...(r==='player'?[['evid','Моите доказателства']]:[]),
 ...(r==='admin'?[['mod','Модерация']]:[])];

function render(){
  const m=me();
  $('me').innerHTML=db.users.map(u=>`<option value="${u.id}" ${u.id===m.id?'selected':''}>${esc(u.name)} – ${ROLE[u.role]}${u.banned?' (блокиран)':''}</option>`).join('');
  if(!tabsFor(m.role).some(t=>t[0]===ui.tab))ui.tab='tour';
  $('nav').innerHTML=tabsFor(m.role).map(([k,l])=>`<button data-a="tab" data-x="${k}" class="${ui.tab===k&&!ui.tid?'on':''}">${l}</button>`).join('');
  const v={tour:vTour,streams:vStreams,new:vNew,reports:vReports,evid:vEvid,mod:vMod,matches:vMatches}[ui.tab]();
  $('app').innerHTML=(ui.note?`<div class="msg" role="status">${esc(ui.note)}</div>`:'')+v;
  ui.note='';
  const sv=$('sv');if(sv&&shareStream)sv.srcObject=shareStream;
  if($('cv')&&!raf){raf=1;anim()}
}

/* ---------- US01 + US03: списък и детайли на турнири ---------- */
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
  ${vTourMatches(t,own)}${edit}${rep}`;
}
const evCard=e=>`<p><b>${esc(un(e.uid))}</b> – ${e.st==='requested'?'<span class="tag wr">чакаме отговор</span>':`<span class="tag ok">изпратено</span> ${esc(e.file)}`}
 ${e.img?`<br><img class="pv" src="${e.img}" alt="Доказателство">`:''}</p>`;

/* ---------- US06: доклади (организатор) ---------- */
function vReports(){
  const mine=db.reports.filter(r=>(db.t.find(t=>t.id===r.tid)||{}).owner===db.me),
  L={new:['Нов','wr'],action:['Предприети мерки','ok'],dismissed:['Отхвърлен','bad']};
  return `<h1>Доклади от администратори</h1>`+(mine.length?`<div class="card"><table><tr><th>Турнир</th><th>Играч</th><th>Причина</th><th>От</th><th>Статус</th></tr>${mine.map(r=>`<tr>
  <td>${esc(db.t.find(t=>t.id===r.tid).name)}</td><td>${esc(un(r.uid))}</td><td>${esc(r.reason)}</td><td>${esc(un(r.by))}</td>
  <td><span class="tag ${L[r.st][1]}">${L[r.st][0]}</span>${r.st==='new'?`<br><button class="btn ok s" data-a="rep" data-x="${r.id}" data-y="action">Предприех мерки</button> <button class="btn g s" data-a="rep" data-x="${r.id}" data-y="dismissed">Отхвърли</button>`:''}</td></tr>`).join('')}</table></div>`
  :'<div class="card">Няма доклади за твоите турнири.</div>');
}

/* ---------- US04: доказателства (участник) ---------- */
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

/* ---------- US05: модерация (администратор) ---------- */
function vMod(){
  return `<h1>Модерация</h1><div class="card"><h3>Профили</h3><table><tr><th>Име</th><th>Роля</th><th>Статус</th><th></th></tr>${db.users.filter(u=>u.role!=='admin').map(u=>`<tr>
  <td>${esc(u.name)}</td><td>${ROLE[u.role]}</td><td>${u.banned?'<span class="tag bad">Блокиран</span>':'<span class="tag ok">Активен</span>'}</td>
  <td><button class="btn g s" data-a="ban" data-x="${u.id}">${u.banned?'Отблокирай':'Блокирай'}</button></td></tr>`).join('')}</table></div>
  <div class="card sec"><h3>Съдържание</h3>${db.t.map(t=>`<p><b>${esc(t.name)}</b> <button class="btn g s" data-a="clr" data-x="${t.id}">Изчисти описание и правила</button><br><span class="mu">${esc(t.desc).slice(0,120)||'—'}</span></p>`).join('')||'<p class="mu">Няма турнири.</p>'}
  ${db.ev.filter(e=>e.st==='submitted').map(e=>`<p>Доказателство от ${esc(un(e.uid))}: ${esc(e.file)} <button class="btn g s" data-a="delev" data-x="${e.id}">Премахни</button></p>`).join('')}</div>`;
}

/* ---------- US08: стриймове (зрител) ---------- */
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

/* ---------- US07 + US09: мачове, коментатор и анкети ---------- */
const MATCH_ST={upcoming:['Предстои','wr'],live:['На живо','bad'],finished:['Приключил','ok']};
const COMMENT_KINDS=['Коментар','Ключов момент','Спорен момент','Статистика'];

// Организаторът управлява мачовете вътре в турнира
function vTourMatches(t,own){
  const list=db.matches.filter(x=>x.tid===t.id);
  const players=t.players.filter(p=>p.st==='approved');
  const options=players.map(p=>`<option value="${p.uid}">${esc(un(p.uid))}</option>`).join('');
  const addForm=own&&players.length>1
    ?`<form class="row" data-f="match" data-x="${t.id}"><select name="a" style="width:auto">${options}</select><span>срещу</span><select name="b" style="width:auto">${options}</select>
      <input name="round" placeholder="Рунд, напр. Полуфинал" style="flex:1"><button class="btn s">Добави мач</button></form>`:'';
  if(!list.length&&!addForm)return '';
  const rows=list.map(x=>{
    const [label,cls]=MATCH_ST[x.st];
    let action='';
    if(own&&x.st==='upcoming')action=`<button class="btn ok s" data-a="mstart" data-x="${x.id}">Започни</button>`;
    if(own&&x.st==='live')action=`<form class="row" data-f="finish" data-x="${x.id}">
      <input name="sa" type="number" min="0" value="${x.sa}" style="width:70px" aria-label="Резултат на ${esc(un(x.a))}"> : 
      <input name="sb" type="number" min="0" value="${x.sb}" style="width:70px" aria-label="Резултат на ${esc(un(x.b))}"><button class="btn s">Приключи</button></form>`;
    return `<p><b>${esc(x.round)}:</b> ${esc(un(x.a))} срещу ${esc(un(x.b))} <span class="tag ${cls}">${label}</span> ${action}</p>`;
  }).join('');
  return `<div class="sec card"><h3>Мачове</h3>${addForm}${rows}</div>`;
}

function vMatches(){
  const me_=me();
  const order={live:0,upcoming:1,finished:2};
  const list=[...db.matches].sort((a,b)=>order[a.st]-order[b.st]);
  return '<h1>Мачове</h1>'+(list.length?list.map(x=>matchCard(x,me_)).join(''):'<div class="card">Още няма мачове. Организаторите ги добавят от страницата на турнира.</div>');
}

function matchCard(x,viewer){
  const tournament=db.t.find(t=>t.id===x.tid),[label,cls]=MATCH_ST[x.st];
  const votes=db.votes.filter(v=>v.mid===x.id);
  const votesA=votes.filter(v=>v.pick==='a').length,votesB=votes.length-votesA;
  const myVote=votes.find(v=>v.uid===viewer.id);
  const percent=n=>votes.length?Math.round(n*100/votes.length):0;

  let poll='';
  if(x.st==='upcoming'){
    const canVote=viewer.role==='viewer'&&!viewer.banned&&!myVote;
    poll=`<h3>Анкета: кой ще спечели?</h3>`+
      [['a',x.a,votesA],['b',x.b,votesB]].map(([pick,player,count])=>
        `<div>${esc(un(player))}: ${count} гласа (${percent(count)}%)${myVote&&myVote.pick===pick?' ✔ твоят избор':''}</div><div class="bar"><i style="width:${percent(count)}%"></i></div>`).join('')+
      (canVote?`<div class="row"><button class="btn s" data-a="vote" data-x="${x.id}" data-y="a">Гласувам за ${esc(un(x.a))}</button><button class="btn s" data-a="vote" data-x="${x.id}" data-y="b">Гласувам за ${esc(un(x.b))}</button></div>`
        :viewer.role==='viewer'?'':'<p class="mu">Само зрителите гласуват в анкетите.</p>');
  }

  const feed=db.comments.filter(c=>c.mid===x.id);
  const commentForm=x.st==='live'&&viewer.role==='commentator'
    ?`<form class="row" data-f="comment" data-x="${x.id}"><select name="kind" style="width:auto" aria-label="Тип коментар">${COMMENT_KINDS.map(k=>`<option>${k}</option>`).join('')}</select>
      <input name="text" maxlength="280" required placeholder="Твоят коментар към мача" style="flex:1"><button class="btn s">Публикувай</button></form>`:'';
  const commentary=(x.st!=='upcoming'||feed.length)
    ?`<h3>Коментари</h3><div class="feed">${feed.map(c=>`<div><span class="tag">${esc(c.kind)}</span> <b>${esc(un(c.uid))}:</b> ${esc(c.text)}</div>`).join('')||'<span class="mu">Още няма коментари.</span>'}</div>${commentForm}`:'';

  return `<div class="card sec"><div class="row"><h2 style="margin:0">${esc(un(x.a))} ${x.st==='upcoming'?'срещу':`${x.sa} : ${x.sb}`} ${esc(un(x.b))}</h2><span class="tag ${cls}">${label}</span></div>
    <p class="mu">${esc(x.round)} · ${esc(tournament?tournament.name:'')}</p>${poll}${commentary}</div>`;
}

/* ---------- действия: всяко променя данните през API и после обновява екрана ---------- */
const findTournament=id=>db.t.find(t=>t.id===id);

const actions={
  tab:x=>{ui.tab=x;ui.tid=null;ui.sid=null},
  open:x=>{ui.tid=x},
  back:()=>{ui.tid=null},
  watch:x=>{ui.sid=x},
  unwatch:()=>{ui.sid=null},
  join:async x=>{
    const t=findTournament(x);
    if(await api('POST',`/api/tournaments/${x}/join`))
      ui.note=t.approval?'Заявката е изпратена към организатора.':'Записан си за турнира.';
  },
  leave:x=>api('DELETE',`/api/tournaments/${x}/join`),
  appr:(x,y)=>api('POST',`/api/tournaments/${x}/players/${y}/status`,{status:'approved'}),
  rej:(x,y)=>api('POST',`/api/tournaments/${x}/players/${y}/status`,{status:'rejected'}),
  reqev:async (x,y)=>{
    if(await api('POST',`/api/tournaments/${x}/evidence-requests/${y}`))ui.note='Заявката за доказателство е изпратена.';
  },
  rep:(x,y)=>api('POST',`/api/reports/${x}/status`,{status:y}),
  ban:x=>api('POST',`/api/users/${x}/ban`),
  clr:x=>api('POST',`/api/tournaments/${x}/clear`),
  delev:x=>api('DELETE',`/api/evidence/${x}`),
  mstart:x=>api('POST',`/api/matches/${x}/status`,{status:'live',scoreA:0,scoreB:0}),
  vote:async (x,y)=>{
    if(await api('POST',`/api/matches/${x}/vote`,{pick:y}))ui.note='Гласът ти е записан.';
  },
  share:async x=>{
    try{
      shareStream=await navigator.mediaDevices.getDisplayMedia({video:true});
      ui.share=x;
      shareStream.getVideoTracks()[0].onended=()=>actions.stopshare(x,null,true);
    }catch(e){ui.note='Споделянето на екрана не стартира.'}
  },
  stopshare:async (x,_,auto)=>{
    if(shareStream)shareStream.getTracks().forEach(track=>track.stop());
    shareStream=null;ui.share=null;
    await api('POST',`/api/evidence/${x}/submit`,{file:'Споделен екран (сесията приключи)'});
    if(auto)await refresh();
  }
};

document.addEventListener('click',event=>{
  const button=event.target.closest('[data-a]');
  if(!button)return;
  Promise.resolve(actions[button.dataset.a](button.dataset.x,button.dataset.y)).then(refresh);
});

$('me').addEventListener('change',event=>{
  db.me=event.target.value;
  localStorage.setItem(ME_KEY,db.me);
  ui={tab:'tour',tid:null,sid:null,note:''};
  refresh();
});

// Качване на файл като доказателство
document.addEventListener('change',async event=>{
  const evidenceId=event.target.dataset.up,file=event.target.files&&event.target.files[0];
  if(!evidenceId||!file)return;
  const send=async image=>{
    if(await api('POST',`/api/evidence/${evidenceId}/submit`,{file:file.name,img:image}))ui.note='Доказателството е изпратено.';
    refresh();
  };
  if(file.type.startsWith('image/')&&file.size<300000){
    const reader=new FileReader();
    reader.onload=()=>send(reader.result);
    reader.readAsDataURL(file);
  }else send(null);
});

document.addEventListener('submit',async event=>{
  const form=event.target.dataset.f;
  if(!form)return;
  event.preventDefault();
  const d=Object.fromEntries(new FormData(event.target)),x=event.target.dataset.x;

  if(form==='new'){
    const created=await api('POST','/api/tournaments',{...d,max:+d.max,approval:!!d.approval});
    if(created)ui={tab:'tour',tid:created.id,sid:null,note:'Турнирът е създаден.'};
  }
  if(form==='edit'&&await api('PUT',`/api/tournaments/${x}`,d))ui.note='Промените са запазени.';
  if(form==='report'&&await api('POST','/api/reports',{tournamentId:x,userId:d.uid,reason:d.reason}))ui.note='Докладът е изпратен до организатора.';
  if(form==='match'&&await api('POST',`/api/tournaments/${x}/matches`,d))ui.note='Мачът е добавен.';
  if(form==='finish'&&await api('POST',`/api/matches/${x}/status`,{status:'finished',scoreA:+d.sa,scoreB:+d.sb}))ui.note='Мачът е приключен.';
  if(form==='comment'&&await api('POST',`/api/matches/${x}/comments`,{kind:d.kind,text:d.text}))ui.note='Коментарът е публикуван.';
  if(form==='chat')await api('POST',`/api/streams/${x}/chat`,{text:d.m});

  await refresh();
  const chat=$('chat');
  if(chat)chat.scrollTop=chat.scrollHeight;
});

loadState().then(render).catch(()=>{
  $('app').innerHTML='<div class="msg">Няма връзка със сървъра. Стартирай ArenaHub.Api и провери адреса в config.js.</div>';
});
