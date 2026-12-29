'use strict';
/* ================= ЭКРАНЫ ================= */
const SCREENS=['library','path','adv','diary','quotes','vocab','shop','profile','quests','stats','calendar','achievements','shelfScreen','settings','look','reader','summary'];
const DRAWER={library:'dLib',path:'dPath',adv:'dAdv',diary:'dDiary',quotes:'dDiary',vocab:'dDiary',profile:'dProf',quests:'dQuests',stats:'dProf',calendar:'dProf',achievements:'dProf',shelfScreen:'dProf',look:'dLook',settings:'dSet'};
let __navAllow=false; /* drawer / bottom bar may open sections that MVP otherwise folds into the library */
function show(id){
  /* Keep confetti on summary; clear on every other screen change */
  clearToasts();
  if(id!=='summary')clearConfetti();
  try{hidePinchHint();if(id!=='reader'){pinch0=null;pinchTarget=0;}}catch(e){} /* «Aa N» never survives a screen change */
  if(id==='library'){try{libGoldRender();}catch(e){}} /* balance is a pure read of S.gold on every visit */
  if(id==='profile'){try{renderGoalCard();renderMvpProfile();}catch(e){}} /* 18.10: the goal and quests are drawn however «Профиль» is reached (back from «Настройки» left «Квесты» empty) */
  if(id!=='library'&&__bootGold){__bootGold=0;const gl=el('libGoldLine');if(gl)gl.classList.add('hidden');}
  if(isMvp() && !__navAllow && ['quotes','vocab','shop','quests','stats','calendar','achievements','shelfScreen'].indexOf(id)>=0){
    id = 'library';
  }
  SCREENS.forEach(s=>el(s).classList.toggle('hidden',s!==id));
  if(typeof dyBotSync==='function')dyBotSync();
  const tgt=DRAWER[id];
  Array.from(new Set(Object.values(DRAWER))).forEach(di=>{const e=el(di);if(e)e.classList.toggle('on',di===tgt);});
  if(el('dRew'))el('dRew').classList.remove('on');
  const hideNav = (id==='reader'||id==='summary');
  if(el('botnav'))el('botnav').style.display = (isMvp()&&!hideNav)?'flex':'none';
  applyMvpChrome();
}
/* ===== Нижняя панель и боковое меню: NS_set.nav (контракт Архитектора 14.10) =====
   One catalog for the drawer and the bottom bar; nav = ids from it, order = display order, 1..5, library first.
   Read is forgiving and NEVER writes back; write = one saveSet() through the write gate (passive window refused). */
const NAV_CATALOG=[
  {id:'library',t:'Библиотека',ic:'book-open',sub:'Главный экран'},
  {id:'rewards',t:'Награды',ic:'gift'},
  {id:'profile',t:'Профиль',ic:'user-round'},
  {id:'path',t:'Путь читателя',s:'Путь',ic:'map'},
  {id:'adv',t:'Приключения',ic:'compass'}, /* Джессика 18.10: free books from open libraries (js/adv.js) */
  {id:'diary',t:'Дневники',ic:'notebook'}, /* Джессика 25.10: дневники и блокноты (js/diary.js); «Только в меню» — не в NAV_DEF */
  {id:'home',t:'Домик',ic:'paw-print'}, /* Джессика 10.11: питомец и домик (js/home.js) — в боковом меню, не в профиле */
  {id:'quests',t:'Квесты',ic:'target'},
  {id:'look',t:'Внешний вид',s:'Вид',ic:'palette'}]; /* Джессика 17.10: тема, скин, анимации — own item (was a block in «Общие настройки») */
/* 18.10 (Джессика, как в Habitica): левое меню по разделам с заголовками; нижняя панель и её настройка берут порядок NAV_CATALOG */
const DRAWER_SECTIONS=[{t:'Чтение',ids:['library','adv','path','diary']},{t:'Герой',ids:['profile','home','quests']},{t:'Магазины',ids:['rewards','look']}];
const NAV_ALIAS={notes:'diary',vocab:'diary',stats:'diary'}; /* stored NS_set.nav from before 17.10; 26.10 (Джессика): «Инвентарь» слит с «Дневниками» */
/* 20.10 (Джессика: «5 вкладок базой, количество менять нельзя, только что в них»): the bar always has NAV_N tabs around «Читать»
   (2 + 2, as in Habitica); stored lists that are short get the defaults / catalog appended, long ones are cut — in memory, never written back */
const NAV_N=4, NAV_DEF=['library','path','rewards','profile'], NAV_MAX=NAV_N;
/* ONE flag: in MVP mode, show the extra sections (quests, «Инвентарь», «Внешний вид») in the drawer, bottom bar and «Нижняя панель».
   false → MVP shows only library/rewards/profile (+ settings); stored NS_set.nav is never rewritten by this. Outside MVP they always show. */
const RQ_MVP_DRAWER_EXTRAS=true;
function navAvail(id){
  return !isMvp()||RQ_MVP_DRAWER_EXTRAS||['library','rewards','profile'].indexOf(id)>=0||id==='settings';}
function navFill(out,ok){NAV_DEF.concat(NAV_CATALOG.map(function(it){return it.id;})).forEach(function(x){if(out.length<NAV_N&&out.indexOf(x)<0&&ok(x))out.push(x);});return out;}
function navShown(){return navFill(navGet().filter(navAvail),navAvail);} /* view only: what the bar shows now (a hidden section's slot is filled from the shown ones) */
const NAV_BN={library:'bnLib',path:'bnPath',adv:'bnAdv',diary:'bnDiary',rewards:'bnRew',profile:'bnProf',quests:'bnQuests',stats:'bnStats',look:'bnLook',home:'bnHome'};
const NAV_DI={library:'dLib',path:'dPath',adv:'dAdv',diary:'dDiary',rewards:'dRew',profile:'dProf',quests:'dQuests',stats:'dStats',look:'dLook',home:'dHome'};
function navItem(id){return NAV_CATALOG.find(function(x){return x.id===id;})||null;}
function navRead(v){
  const out=[];if(Array.isArray(v))v.forEach(function(x){if(typeof x==='string'&&NAV_ALIAS[x])x=NAV_ALIAS[x];if(typeof x==='string'&&navItem(x)&&out.indexOf(x)<0)out.push(x);});
  const i=out.indexOf('library');if(i>0)out.splice(i,1);if(i!==0)out.unshift('library');
  navFill(out,function(){return true;});
  return out.slice(0,NAV_N);
}
function navGet(){return navRead(typeof SET!=='undefined'&&SET?SET.nav:null);}
function navSave(arr){
  if(window.__rqWriter&&!window.__rqWriter.mayWrite())return false; /* passive window: never write */
  SET.nav=navRead(arr);saveSet();renderNav();return true;
}
function navGo(id){
  closeDrawer();if(!navAvail(id))id='library';
  if(id==='rewards'){openRewardsSheet();return;}
  try{closeRewardsSheet();}catch(e){}
  if(id==='home'){if(typeof openHome==='function')openHome();return;} /* 10.11 «Домик» открывается поверх текущего экрана */
  __navAllow=true;
  try{
    if(id==='library'){renderLibrary();show('library');}
    else if(id==='profile'){renderProfile();show('profile');}
    else if(id==='path'){show('path');renderPath();}
    else if(id==='adv')openAdv();
    else if(id==='diary')openDiary();
    else if(id==='quests')openJournal('quests');
    else if(id==='notes')openProgress('quotes');
    else if(id==='vocab')openProgress('vocab');
    else if(id==='stats')openProgress('quotes'); /* 18.10: «Инвентарь» = цитаты и словарь; статистика в «Профиле» */
    else if(id==='look')openLook();
    else if(id==='settings'){renderSettings();show('settings');}
  }finally{__navAllow=false;}
}
/* «Читать»: the book from «Продолжить чтение» (last opened, not finished); none → the library to pick one */
function navReadBook(){const lid=S.lastRead;return lid&&!S.finished.includes(lid)&&allBooks().some(function(x){return x.id===lid;})?lid:null;}
function navReadNow(){const id=navReadBook();
  if(id){closeDrawer();try{closeRewardsSheet();}catch(e){}openBook(id);return;}
  navGo('library');flashMsg('Выберите книгу в библиотеке',{kind:'info',icon:'book-open'});}
function renderNav(){
  const nav=navShown();
  const bn=el('botnav');
  if(bn){const tab=function(id){const it=navItem(id);
      return '<button class="botnav-btn" id="'+NAV_BN[id]+'" data-nav="'+id+'" type="button">'+rqIcon(it.ic,22)+'<span>'+esc(it.s||it.t)+'</span></button>';};
    /* 20.10 (Джессика, как в Habitica): big «Читать» in the middle, the chosen sections split left / right of it; the odd one goes right, so «Библиотека» (always first, the longest label) keeps a wide slot at 360 */
    const half=Math.floor(nav.length/2)||nav.length;
    bn.innerHTML='<div class="botnav-side">'+nav.slice(0,half).map(tab).join('')+'</div>'+
      '<div class="botnav-mid"><button class="botnav-read" id="bnRead" type="button"><span class="brd">'+rqIcon('book-marked',28)+'</span><span class="brl">Читать</span></button></div>'+
      '<div class="botnav-side">'+nav.slice(half).map(tab).join('')+'</div>';
    bn.dataset.n=nav.length;
    bn.querySelectorAll('.botnav-btn').forEach(function(b){b.onclick=function(){navGo(b.dataset.nav);};});
    el('bnRead').onclick=navReadNow;
    try{applyMvpChrome();}catch(e){}}
  const list=el('dList');
  if(list){
    const di=function(it){return '<button class="ditem" type="button" id="'+NAV_DI[it.id]+'" data-nav="'+it.id+'">'+rqIcon(it.ic,22)+'<span class="dlab">'+esc(it.t)+'</span>'+(nav.indexOf(it.id)>=0?'<span class="dpin">в панели</span>':'')+'</button>';};
    const seen={};let h='';
    DRAWER_SECTIONS.forEach(function(sec){const its=sec.ids.map(navItem).filter(function(it){return it&&navAvail(it.id);});if(!its.length)return;
      h+='<div class="dsec" role="presentation">'+esc(sec.t)+'</div>'+its.map(function(it){seen[it.id]=1;return di(it);}).join('');});
    h+=NAV_CATALOG.filter(function(it){return !seen[it.id]&&navAvail(it.id);}).map(di).join(''); /* anything new and unsorted still shows */
    list.innerHTML=h+
      '<div class="dsep"></div><button class="ditem" type="button" id="dSet" data-nav="settings">'+rqIcon('settings',22)+'<span class="dlab">Настройки</span></button>';
    list.querySelectorAll('.ditem').forEach(function(b){b.onclick=function(){navGo(b.dataset.nav);};});
    const cur=SCREENS.find(function(s){return el(s)&&!el(s).classList.contains('hidden');});const tgt=DRAWER[cur];if(tgt&&el(tgt))el(tgt).classList.add('on');
  }
}
/* drawer header: read-only view of the SAME sources as «Награды» and toasts — S.gold (coinsP) and S.xp (10 × floor dayMinutes via applySessionAwards), level()/lvlBounds(). No own counter, no save(). */
function drawerStats(){const xp=S.xp||0,lv=level(xp),b=lvlBounds(lv);return {lv:lv,xp:xp,lo:b[0],hi:b[1],gold:goldDisp(S.gold)};}
function renderDrawerHead(){const d=drawerStats();if(!el('dLvl'))return d;const nm=(S.heroName||'Читатель');el('dName').textContent=nm;{const a=el('dAva');let hs='';try{if(typeof heroSvg==='function')hs=heroSvg();}catch(e){} /* 18.10: the hero in the menu header, as in Habitica */
    if(hs){a.innerHTML=hs;a.classList.add('dhero');}else{a.classList.remove('dhero');a.textContent=nm.trim().charAt(0).toUpperCase()||'Ч';}}
  el('dLvl').textContent='Уровень '+d.lv;el('dXp').textContent=(d.xp-d.lo)+' / '+(d.hi-d.lo)+' XP';el('dXpBar').style.width=Math.max(0,Math.min(100,(d.xp-d.lo)/(d.hi-d.lo)*100))+'%';if(el('dGold'))el('dGold').textContent=coinsP(d.gold); /* 18.10 (Джессика): balance only in «Профиль» and the shops, not in the drawer / library header */try{libGoldRender();}catch(e){}return d;}
function openDrawer(){try{renderDrawerHead();renderNav();syncNightSwitch();}catch(e){console.warn('[rq] drawer',e);}el('drawer').classList.add('open');el('scrim').classList.remove('hidden');}
/* the menu's day/night switch mirrors the page: night = the skin's own night (or the dark page in the default look) */
/* 18.10 (Джессика: «ночной режим не работает»): in the default look the switch only flipped the book page, the light app screens stayed light.
   Night = a skin's own night, or (no skin) a dark app theme together with a dark page; day brings back the light app theme it came from. */
function appIsNight(){const t=activeTheme();if(t.skin)return !isLightBg(t.bg);const a=APP_THEMES[resolveAppTheme()]||APP_THEMES.teal;return !isLightBg(a.bg);}
function toggleAppNight(){
  if(activeTheme().skin){toggleDayNight();return;}
  const nt=!appIsNight(),lt=k=>!!(APP_THEMES[k]&&isLightBg(APP_THEMES[k].bg));
  if(nt){S.dayAppTheme=S.appTheme||'auto';S.appTheme='dark';}
  else{const d=S.dayAppTheme;S.appTheme=(d==='auto'&&lt(((h)=>(h>=7&&h<21)?'light':'dark')(new Date().getHours())))||lt(d)?d:'light';}
  save();applyAppTheme();
  if(isLightBg(activeTheme().bg)===nt)toggleDayNight();
  else flashMsg(nt?'Ночной режим':'Дневной режим',{kind:'info',icon:nt?'moon':'sun'});
}
function syncNightSwitch(){const b=el('dNight');if(!b)return;const nt=appIsNight();
  b.setAttribute('aria-checked',nt?'true':'false');el('dNightL').textContent='Ночной режим';b.querySelector('use').setAttribute('href',nt?'#i-sun':'#i-moon');}
if(el('dNight'))el('dNight').onclick=()=>{toggleAppNight();syncNightSwitch();};
function closeDrawer(){el('drawer').classList.remove('open');el('scrim').classList.add('hidden');}
el('scrim').onclick=closeDrawer;
['menuLib','menuRew','menuQuotes','menuVocab','menuShop','menuProf','menuQst','menuStats','menuCal','menuShelf','menuSet','menuPath','menuLook','menuAdv'].forEach(m=>{if(el(m))el(m).onclick=openDrawer;});

let jrnLast='quests';
/* tabs inside a drawer section: same MVP pass as the drawer item itself (the tabs used to bounce to the library in MVP) */
function navShowSub(id){const own={quotes:'diary',stats:'profile',vocab:'diary',quests:'quests'}[id];const prev=__navAllow;__navAllow=prev||!own||navAvail(own);try{show(id);}finally{__navAllow=prev;}}
function openLook(toShop){try{closeRewardsSheet();}catch(e){}renderSettings();try{renderShopPane();}catch(e){}__navAllow=true;try{show('look');}finally{__navAllow=false;}closeDrawer();
  if(toShop===true){const h=el('rewPaneShop');if(h)h.scrollIntoView({block:'start'});}}
function openJournal(sub){
  if(sub!=='quests'){openProgress(sub==='vocab'?'vocab':'quotes');return;} /* 17.10: quotes and vocab live in «Инвентарь» */
  renderQuests();
  jrnLast=sub;navShowSub(sub);
  closeDrawer();
}
if(el('dJournal'))el('dJournal').onclick=()=>openJournal(jrnLast);
/* ===== Словарь-копилка + флешкарты ===== */
let vocabMode='list',vcIdx=0,vcFlip=false;
function renderVocab(){
  if(el('btnVocabCards'))el('btnVocabCards').innerHTML=(vocabMode==='cards')?rqIcon('list',16)+' Список':rqIcon('layers',16)+' Карточки';
  const box=el('vocabBody');if(!box)return;
  const list=S.vocab||[];
  if(!list.length){vocabMode='list';box.innerHTML='<div style="color:var(--muted);text-align:center;padding:46px 0">Пока пусто.<br>Выделите слово в книге и нажмите '+rqIcon('book-open',16)+' «В словарь» — оно попадёт сюда.<br><br>Потом повторяйте карточками</div>';return;}
  if(vocabMode==='cards'){renderVocabCards();return;}
  const known=list.filter(v=>(v.box||0)>=4).length;
  box.innerHTML='<div style="font-size:13px;color:var(--muted);margin-bottom:10px">Слов: <b>'+list.length+'</b> · выучено: <b>'+known+'</b></div>'+
    list.map(function(v,i){return '<div class="qcard"><div class="row"><b style="font-size:15px">'+esc(v.w)+'</b><div class="spacer"></div><span class="chip">'+(((v.box||0)>=4)?rqIcon('check',14):(v.box||0)+'/4')+'</span><button class="lnk danger" style="margin-left:8px" onclick="delWord('+i+')">✕</button></div>'+
      (typeof v.d==='string'&&v.d?'<div class="qnote vex">'+rqIcon('book-marked',14)+' '+esc(v.d)+'</div>':'')+
      (v.ctx?'<div class="qnote">«'+esc(v.ctx)+'»</div>':'')+
      (typeof v.ex==='string'&&v.ex?'<div class="qnote vex">'+rqIcon('sparkles',14)+' '+esc(v.ex)+'</div>':'')+
      '<div class="qmeta"><span>'+esc(v.book||'')+'</span><div class="spacer"></div><span>'+(v.date||'')+'</span></div></div>';}).join('');
}
function delWord(i){if(!S.vocab||!S.vocab[i])return;S.vocab.splice(i,1);save();renderVocab();}
function dueCards(){return (S.vocab||[]).map(function(v,i){return {v:v,i:i};}).filter(function(o){return (o.v.box||0)<5;});}
function renderVocabCards(){
  const box=el('vocabBody');const due=dueCards();
  if(!due.length){box.innerHTML='<div style="text-align:center;padding:50px 0">Все карточки повторены!<br><br><button class="buy" onclick="vocabMode=\'list\';renderVocab()">К списку</button></div>';return;}
  if(vcIdx>=due.length)vcIdx=0;
  const o=due[vcIdx],v=o.v;
  box.innerHTML='<div style="text-align:center;font-size:12px;color:var(--muted);margin:6px 0 12px">Карточка '+(vcIdx+1)+' из '+due.length+'</div>'+
    '<div class="flashcard" onclick="vcFlip=!vcFlip;renderVocabCards()">'+
    (vcFlip?'<div class="fc-back">'+(typeof v.d==='string'&&v.d?'<div class="vex">'+esc(v.d)+'</div>':'')+(typeof v.ex==='string'&&v.ex?'<div class="vex">'+esc(v.ex)+'</div>':'')+(v.ctx?'«'+esc(v.ctx)+'»':(v.ex||v.d?'':'<span style="color:var(--muted)">нет контекста — добавьте перевод сами</span>'))+'<div style="font-size:12px;color:var(--muted);margin-top:12px">'+esc(v.book||'')+'</div></div>'
           :'<div class="fc-front">'+esc(v.w)+'<div style="font-size:12px;color:var(--muted);font-weight:400;margin-top:12px">тап — показать контекст</div></div>')+
    '</div>'+
    '<div class="row" style="gap:10px;margin-top:14px"><button class="buy" style="flex:1;background:#e0445b" onclick="gradeCard('+o.i+',false)">Повторить</button><button class="buy owned" style="flex:1" onclick="gradeCard('+o.i+',true)">Знаю</button></div>';
}
function gradeCard(i,known){const v=(S.vocab||[])[i];if(!v)return;v.box=known?Math.min(5,(v.box||0)+1):0;save();vcFlip=false;vcIdx++;renderVocabCards();}
if(el('btnVocabCards'))el('btnVocabCards').onclick=function(){vocabMode=(vocabMode==='cards')?'list':'cards';vcIdx=0;vcFlip=false;renderVocab();};
if(el('dShop'))el('dShop').onclick=()=>{renderShop();show('shop');closeDrawer();};

/* Квесты живут на экране «Квесты» (openJournal) */
let progLast='calendar';
function openProgress(sub){
  if(isMvp()&&!__navAllow&&['calendar','achievements','shelf'].indexOf(sub)>=0)sub='stats'; /* MVP folds these into the library; their tabs are hidden there */
  if(sub==='stats')renderStats();else if(sub==='quotes')renderQuotes();else if(sub==='vocab')renderVocab();else if(sub==='achievements')renderAchievements();else if(sub==='shelf')renderShelf();else{sub='calendar';renderCalendar();}
  progLast=sub;navShowSub(sub==='shelf'?'shelfScreen':sub);
  document.querySelectorAll('.progtab').forEach(b=>b.classList.toggle('on',b.dataset.sub===sub));
  closeDrawer();
}
if(el('dProg'))el('dProg').onclick=()=>openProgress(progLast);


/* ================= БИБЛИОТЕКА ================= */
/* gold auto-paid at boot for a session recovered after a kill: one quiet line on the library, once
   (runtime only — gone after any screen change or reload; never shown in the reader) */
let __bootGold=0;
function renderLibrary(){
  mountReadingPlans();
  rollDay();
  if(!renderLibrary._bk){renderLibrary._bk=true;
    /* 29.10 «Напоминать о копии» (arch.md backupNag / backupNagAt): at most once a week, only with own books or read minutes, copy older than 7 days */
    const ub=(S.userBooks||[]).length,day=864e5,ago=function(d){return d?(Date.now()-new Date(d).getTime())/day:Infinity;};
    const due=S.backupNag!==false&&(ub>0||(S.totalMin||0)>=1)&&ago(S.lastBackup)>=7&&ago(S.backupNagAt)>=7;
    if(due)setTimeout(()=>{if(el('library').classList.contains('hidden'))return;S.backupNagAt=today();save();flashMsg(S.lastBackup?'Резервной копии уже '+Math.floor(ago(S.lastBackup))+' '+plural(Math.floor(ago(S.lastBackup)),'день','дня','дней')+'. Настройки → Данные':'Сделайте резервную копию книг и прогресса: Настройки → Данные',{kind:'info',icon:'info',ms:4000});},1400);
  }
  libSortSync();libGoldRender(); /* balance as text, floor(S.gold), same source as the drawer; no writes */
  const gl=el('libGoldLine');if(gl){gl.textContent='';if(__bootGold)gl.textContent='+'+coinsP(__bootGold)+' за прошлую сессию';gl.classList.toggle('hidden',!__bootGold);}
  renderGoalCard();
  renderLibChips();
  // карточка «Продолжить чтение»
  const cc=el('continueCard');
  if(cc){const lid=S.lastRead,lb=lid&&allBooks().find(x=>x.id===lid);
    if(lb&&!S.finished.includes(lid)){const pr=Math.round(rqPos(lid)*100);
      cc.innerHTML='<button class="continuecard" onclick="openBook(\''+lid+'\')"><div class="cover">'+coverHtml(lb)+'</div><div style="flex:1;min-width:0;text-align:left"><div style="font-size:11px;color:var(--muted)">ПРОДОЛЖИТЬ ЧТЕНИЕ</div><b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(lb.title)+'</b><div class="pbar" style="margin-top:6px"><i style="width:'+pr+'%"></i></div></div><span style="font-size:22px;opacity:.6">›</span></button>';}
    else cc.innerHTML='';}
  if(typeof qDayRender==='function')qDayRender(); /* 28.10 «Цитата дня» (js/quotes.js) */
  const dc=el('dailyCard');
  if(dc){if(S.dailyClaim!==today()){const rew=dailyReward();dc.innerHTML='<button class="dailycard" onclick="claimDaily()">'+rqIcon('gift',18)+'<b style="margin:0 4px">Ежедневный бонус</b>+'+rew+' монет'+'<span style="margin-left:auto;font-size:12px">забрать ›</span></button>';}else dc.innerHTML='';}
  const shelf=el('shelf');shelf.innerHTML='';shelf.className='grid v-'+libViewGet();
  let list=allBooks();
  if(LIB.q)list=list.filter(b=>(b.title+' '+b.author).toLowerCase().includes(LIB.q));
  const shCur=LIB.f.indexOf('sh:')===0?shelvesGet().find(x=>'sh:'+x.id===LIB.f):null;if(LIB.f.indexOf('sh:')===0&&!shCur)LIB.f='all';
  shelfBarRender(shCur);
  if(shCur)list=list.filter(b=>shCur.b.indexOf(b.id)>=0);
  else if(LIB.f==='fav')list=list.filter(b=>S.favs.includes(b.id));
  else if(LIB.f==='web')list=list.filter(rqIsWebBook);
  else if(LIB.f!=='all')list=list.filter(b=>bookStatus(b.id)===LIB.f);
  if(LIB.author)list=list.filter(b=>b.author===LIB.author);
  LIB.sort=libSortGet();
  if(LIB.sort==='title')list.sort((a,b)=>a.title.localeCompare(b.title));
  else if(LIB.sort==='author')list.sort((a,b)=>(a.author||'').localeCompare(b.author||'')||a.title.localeCompare(b.title));
  else if(LIB.sort==='progress')list.sort((a,b)=>rqPos(b.id)-rqPos(a.id)); /* 1б-144: by current position */
  else{const lo=S.lastOpen||{};list.sort((a,b)=>(lo[b.id]||0)-(lo[a.id]||0));}
  if(!list.length)shelf.innerHTML='<div class="pempty" style="grid-column:1/-1">'+(shCur&&!LIB.q&&!LIB.author?'На этой полке пока нет книг. Положить книгу можно через значок «О книге» на её обложке.':LIB.q?'Ничего не найдено по «'+esc(LIB.q)+'»<br><button type="button" class="ghostbtn" style="margin-top:12px" onclick="libSearchOpen(false)">Сбросить поиск</button>':'Ничего не найдено')+'</div>'; /* audit 19.10 FR-02: one tap back to the full list */
  list.forEach(b=>{
    const p={ratio:rqPos(b.id)}; /* card % = current position (farthest stays for finish / stats) */
    const done=S.finished.includes(b.id),zero=!done&&Math.round(p.ratio*100)===0; /* 18.10: 0 % reads «Не начато» */
    const card=document.createElement('button');card.className='bookcard';
    card.innerHTML='<div class="cover">'+coverHtml(b)+'</div><div class="bmeta">'+
      '<div class="btitle">'+(S.favs.includes(b.id)?'<span style="color:var(--accent2)">★</span> ':'')+esc(b.title)+'</div><div class="bauthor">'+esc(bookAuthor(b))+'</div><div class="bfmt">'+bookFmt(b)+'</div>'+
      '<div class="pbar'+(zero?' pbar0':'')+'"><i style="width:'+Math.round((done?1:p.ratio)*100)+'%;'+(done?'background:#4cd97b':'')+'"></i></div>'+
      '<div class="bpct">'+(done?'Прочитано':zero?'Не начато':Math.round(p.ratio*100)+'%')+' · качает '+statOf(b)+'</div></div>'+
      '<span class="infobtn" role="button" aria-label="О книге" onclick="event.stopPropagation();bookInfo(\''+b.id+'\')">'+rqIcon('info',20)+'</span>';
    card.onclick=()=>openBook(b.id);
    shelf.appendChild(card);
  });
  /* 18.10 (Джессика, «Карандашный»): the empty grid under a short shelf gets an «Добавь книгу» tile (shown by the skin CSS) */
  if(LIB.f==='all'&&!LIB.q&&!LIB.author){const a=document.createElement('button');a.type='button';a.className='addhint';
    a.innerHTML='<span class="cover">'+rqIcon('plus',22)+'</span><span>Добавить книгу</span>';
    a.onclick=e=>{e.stopPropagation();el('btnAdd').click();};shelf.appendChild(a);}
  libChipsFade();
  if(isMvp()){
    document.querySelectorAll('#shelf .bpct').forEach(function(n){
      n.textContent=n.textContent.replace(/\s·\sкачает.*$/,'');
    });
  }
  applyMvpChrome();
}
/* 17.10: the day goal card (ring, today, streak) lives in «Профиль»; drawn from the library and the profile */
function renderGoalCard(){if(!el('ringFg'))return;
  el('goalTitle').textContent=isMvp()?('Цель '+goalMin()+' мин'):('Цель дня: '+S.goal+' мин');
  const _mt=isMvp()?minTodaySess():S.minToday;
  el('goalSub').textContent='Сегодня: '+Math.floor(_mt)+' мин';
  el('streakTxt').innerHTML=rqIcon('flame',16)+'<span></span>';el('streakTxt').lastChild.textContent=S.streak+' '+plural(S.streak,'день','дня','дней');
  el('lvlTxt').innerHTML=rqIcon('star',16)+'<span></span>';el('lvlTxt').lastChild.textContent='Ур. '+level(S.xp);
  const pct=Math.min(1,_mt/goalMin());
  el('ringFg').style.strokeDashoffset=207*(1-pct);
  el('ringFg').style.stroke=pct>=1?'var(--good)':'var(--accent)';
  el('ringTxt').textContent=Math.floor(pct*100)+'%';
  bbHatchRender(pct);
}
/* 1в: «N монет» — число и слово из одного n; '∞' (devMoney) → «монет» */
function coinsP(n){return n+' '+(typeof n==='number'?plural(n,'монета','монеты','монет'):'монет');}
/* «Бабочковый» goal row: 10 cocoons, each tenth of the goal wakes a butterfly; newly woken ones play bb-hatch once (off with reduced motion) */
let __bbHatched=-1;
/** «Бабочковый» goal row: 10 cocoons, each tenth of pct hatches a butterfly. id 'bbHatch' = library goal card (new ones animate), 'sumHatch' = session summary (static) */
function bbHatchRender(pct,id){const lib=!id||id==='bbHatch',h=el(id||'bbHatch');if(!h)return;
  if(document.documentElement.dataset.skin!=='babochkovyi'){if(h.firstChild)h.innerHTML='';if(lib)__bbHatched=-1;return;}
  const n=Math.min(10,Math.floor(pct*10+1e-9)),was=!lib||__bbHatched<0?n:__bbHatched;let s='';
  for(let k=0;k<10;k++)s+='<i class="'+(k<n?'on'+(k>=was?' new':''):'')+'"></i>';
  s+='<b class="bbcap">'+n+' из 10 бабочек</b>'; /* 18.10 (отзыв): the cocoons are labelled */
  h.innerHTML=s;if(!lib)return;__bbHatched=n;
  if(n>=10)el('goalSub').textContent='Все бабочки проснулись';}
function plural(n,a,b,c){const m=n%10,h=n%100;if(h>=11&&h<=14)return c;if(m===1)return a;if(m>=2&&m<=4)return b;return c;}
/* --- поиск и фильтры библиотеки --- */
let LIB={q:'',f:'all',author:null,sort:'recent'};
el('libSearch').oninput=e=>{LIB.q=e.target.value.toLowerCase().trim();renderLibrary();};
/* balance: «N монет»; if the header overflows, the number alone */
function libGoldRender(){const c=el('goldChip');if(!c)return;const g=goldDisp();c.textContent=coinsP(g);
  const h=el('libHead'),t=el('libTitle');if(!h||!h.offsetParent)return;
  if(h.scrollWidth>h.clientWidth+1||(t&&t.scrollWidth>t.clientWidth+1))c.textContent=String(g);} /* 18.10: «⋮» joined the header — a clipped title (any skin) also drops the word */ /* else only a real header overflow; a squeezed title is the skin's job (16.10: «104» bare on other fonts) */ /* only a real header overflow; a squeezed title is the skin's job (16.10: «104» bare on other fonts) */
addEventListener('resize',function(){if(!el('library').classList.contains('hidden'))libGoldRender();});
if(document.fonts&&document.fonts.addEventListener)document.fonts.addEventListener('loadingdone',function(){libGoldRender();}); /* skin fonts arrive later and widen the header */
/* sort (15.10): NS_set.libSort = string id from LIB_SORTS. Read is forgiving and never writes; a DIFFERENT pick → one gated saveSet
   (rqSaveSetGated: deferred until __rqReady, only if the gate allows). Opening / closing / re-picking the current one writes nothing. */
const LIB_SORTS=[{k:'recent',t:'Недавние'},{k:'title',t:'По названию'},{k:'author',t:'По автору'},{k:'progress',t:'По прогрессу'}];
/* 18.10 (Джессика, как в ReadEra): вид полки. NS_set.libView, по умолчанию сетка по три */
const LIB_VIEWS=[{k:'grid',t:'Сетка'},{k:'covers',t:'Эскизы'},{k:'short',t:'Краткий'},{k:'full',t:'Полный'}];
function libViewGet(){const v=typeof SET!=='undefined'&&SET?SET.libView:null;return LIB_VIEWS.some(function(o){return o.k===v;})?v:'grid';}
function libViewPick(k){libSortMenu(false);if(!LIB_VIEWS.some(function(o){return o.k===k;})||k===libViewGet())return false;
  SET.libView=k;rqSaveSetGated();try{renderLibrary();}catch(e){}return true;}
function libSortRead(v){return (typeof v==='string'&&LIB_SORTS.some(function(o){return o.k===v;}))?v:'recent';}
function libSortGet(){return libSortRead(typeof SET!=='undefined'&&SET?SET.libSort:null);}
function libSortLabel(k){return (LIB_SORTS.find(function(o){return o.k===k;})||LIB_SORTS[0]).t;}
function libSortPick(k){k=libSortRead(k);libSortMenu(false);if(k===libSortGet()){LIB.sort=k;return false;}
  SET.libSort=k;LIB.sort=k;rqSaveSetGated();try{renderLibrary();}catch(e){}return true;}
/* 18.10 (Джессика, как в ReadEra): фильтр живёт в «⋮» шапки, а не строкой под ней. LIB.f: all|reading|want|done|fav|sh:<id>; LIB.author — автор.
   Заголовок экрана называет активный фильтр («Читаю сейчас», имя полки, автор), «Библиотека» — когда показаны все книги. */
const LIB_FILTERS=[{k:'all',t:'Все книги'},{k:'reading',t:'Читаю сейчас'},{k:'want',t:'Хочу прочитать'},{k:'done',t:'Прочитано'},{k:'fav',t:'Избранное'},{k:'web',t:'Сайты'}]; /* 13.11: страницы сайтов (js/web.js) */
function libFilterLabel(){if(LIB.author)return LIB.author;
  if(LIB.f.indexOf('sh:')===0){const sh=shelvesGet().find(function(x){return 'sh:'+x.id===LIB.f;});return sh?sh.n:'Библиотека';}
  if(LIB.f==='all')return 'Библиотека';return (LIB_FILTERS.find(function(o){return o.k===LIB.f;})||{t:'Библиотека'}).t;}
function libTitleSync(){const t=el('libTitle');if(t)t.textContent=libFilterLabel();}
function libFilterPick(f,a){libSortMenu(false);LIB.f=f||'all';LIB.author=a||null;renderLibrary();}
function libFilterItems(){const it=function(attr,v,t,on){return '<button type="button" class="lso" role="menuitemradio" data-'+attr+'="'+esc(v)+'" aria-checked="'+(on?'true':'false')+'"><span>'+esc(t)+'</span>'+rqIcon('check',20)+'</button>';};
  let h=LIB_FILTERS.map(function(o){return it('f',o.k,o.t,!LIB.author&&LIB.f===o.k);}).join('');
  h+='<div class="lsoh lsosep">Мои полки</div>'+shelvesGet().map(function(sh){return it('f','sh:'+sh.id,sh.n,!LIB.author&&LIB.f==='sh:'+sh.id);}).join('')+
    '<button type="button" class="lso lsoadd" role="menuitem" id="libShelfAdd"><span>Новая полка</span>'+rqIcon('plus',20)+'</button>';
  const au=Array.from(new Set(allBooks().map(function(b){return b.author;}).filter(Boolean))).sort(function(x,y){return x.localeCompare(y);});
  if(au.length)h+='<div class="lsoh lsosep">Авторы</div>'+au.map(function(a){return it('a',a,a,LIB.author===a);}).join('');
  return h;}
let __libPane='root';
function libMenuRender(){const m=el('libSortMenu');if(!m)return;const k=libSortGet(),v=libViewGet();
  const it=function(a,o,on){return '<button type="button" class="lso" role="menuitemradio" data-'+a+'="'+o.k+'" aria-checked="'+(on?'true':'false')+'"><span>'+esc(o.t)+'</span>'+rqIcon('check',20)+'</button>';};
  const nav=function(p,t,val){return '<button type="button" class="lso lsonav" role="menuitem" data-pane="'+p+'"><span>'+t+'</span><span class="lsov">'+esc(val)+'</span>'+rqIcon('chevron-right',18)+'</button>';};
  const back=function(t){return '<button type="button" class="lso lsoback" data-pane="root">'+rqIcon('chevron-left',18)+'<span>'+t+'</span></button>';};
  const fl=LIB.author||LIB.f!=='all'?libFilterLabel():'Все книги';
  m.innerHTML='<div class="lsopane" data-p="root"'+(__libPane==='root'?'':' hidden')+'>'+nav('f','Фильтр',fl)+nav('s','Сортировка',libSortLabel(k))+nav('v','Вид',(LIB_VIEWS.find(function(o){return o.k===v;})||LIB_VIEWS[0]).t)+
    '<button type="button" class="lso" role="menuitem" id="libCovAll"><span>Подобрать обложки</span>'+rqIcon('image',20)+'</button>'+
    '<button type="button" class="lso" role="menuitem" id="libCovMany"><span>Обложки из файлов</span>'+rqIcon('folder',20)+'</button></div>'+
    '<div class="lsopane" data-p="f"'+(__libPane==='f'?'':' hidden')+'>'+back('Фильтр')+libFilterItems()+'</div>'+
    '<div class="lsopane" data-p="s"'+(__libPane==='s'?'':' hidden')+'>'+back('Сортировка')+LIB_SORTS.map(function(o){return it('k',o,o.k===k);}).join('')+'</div>'+
    '<div class="lsopane" data-p="v"'+(__libPane==='v'?'':' hidden')+'>'+back('Вид')+LIB_VIEWS.map(function(o){return it('v',o,o.k===v);}).join('')+'</div>';}
function libSortSync(){libTitleSync();libMenuRender();}
function libSortMenu(open){const m=el('libSortMenu'),b=el('libSortBtn');if(!m||!b)return;if(open){__libPane='root';libMenuRender();
  const w=m.offsetParent||m.parentElement,wr=w.getBoundingClientRect(),br=b.getBoundingClientRect();m.style.top=Math.round(br.bottom-wr.top+4)+'px';m.style.right=Math.max(0,Math.round(wr.right-br.right))+'px';}m.hidden=!open;b.setAttribute('aria-expanded',open?'true':'false');}
(function(){const m=el('libSortMenu'),b=el('libSortBtn');if(!m||!b)return;libMenuRender();
  m.addEventListener('click',function(e){const o=e.target.closest('.lso');if(!o)return;e.stopPropagation();
    if(o.dataset.pane){__libPane=o.dataset.pane;libMenuRender();m.scrollTop=0;return;}
    if(o.id==='libShelfAdd'){libSortMenu(false);shelfNew();return;}
    if(o.id==='libCovAll'){libSortMenu(false);covAll();return;} /* 10.11 js/covers.js */
    if(o.id==='libCovMany'){libSortMenu(false);covManyPick();return;}
    if(o.dataset.a!==undefined)libFilterPick('all',o.dataset.a);else if(o.dataset.f)libFilterPick(o.dataset.f);else if(o.dataset.v)libViewPick(o.dataset.v);else if(o.dataset.k)libSortPick(o.dataset.k);});
  b.onclick=function(e){e.stopPropagation();libSortMenu(m.hidden);};
  document.addEventListener('click',function(e){if(!m.hidden&&!m.contains(e.target)&&!b.contains(e.target))libSortMenu(false);});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!m.hidden)libSortMenu(false);});})();
function libFlashNew(){const ub=S.userBooks||[],b=ub[ub.length-1];if(!b)return;const c=[...document.querySelectorAll('#shelf .bookcard')].find(function(x){return (x.getAttribute('onclick')||'').indexOf(b.id)>=0||(x.querySelector('.infobtn')&&x.querySelector('.infobtn').getAttribute('onclick').indexOf(b.id)>=0);});
  if(!c)return;try{c.scrollIntoView({block:'nearest',behavior:rqStill()?'auto':'smooth'});}catch(e){}c.classList.add('rq-new');setTimeout(function(){c.classList.remove('rq-new');},1500);}
/* search: hidden by default; the icon swaps the header for the field (focus); ✕ closes and clears */
function libSearchOpen(open){const bar=el('libSearchBar'),h=el('libHead'),i=el('libSearch');if(!bar||!h)return;bar.hidden=!open;h.hidden=!!open;el('libSearchBtn').setAttribute('aria-expanded',open?'true':'false');
  if(open){i.focus();}else{i.value='';LIB.q='';renderLibrary();}}
if(el('libSearchBtn'))el('libSearchBtn').onclick=function(){libSearchOpen(true);};
if(el('libSearchClose'))el('libSearchClose').onclick=function(){libSearchOpen(false);};
function bookStatus(id){
  if(S.finished.includes(id))return 'done';
  if(S.status[id]==='want')return 'want';
  if(((S.progress[id]||{}).ratio||0)>0)return 'reading';
  return 'new';
}
/* --- сложность книг и привязка характеристик --- */
const DIFFS=[{n:'На вечер',m:1},{n:'Лёгкая',m:1.2},{n:'Средняя',m:1.5},{n:'Сложная',m:2},{n:'Демоническая',m:3}];
function diffOf(id){
  const man=S.bookDiff[id];
  if(man>0)return man-1;
  if(S.autoDiff===false)return 2;
  const b=allBooks().find(x=>x.id===id);if(!b)return 2;
  const len=b.text&&b.text.length?b.text.length:(b.pages||60)*1800;
  let lvl=0;
  if(len>30000)lvl++;
  if(len>100000)lvl++;
  if(len>250000)lvl++;
  if(len>500000)lvl++;
  if(/нон-фикшн|наук|учеб|справ|филос/i.test(b.genre))lvl++; // прикладная литература ценнее
  if(/юмор|рассказ/i.test(b.genre))lvl--;
  return Math.max(0,Math.min(4,lvl));
}
/* «Карандашный»: emoji cover → hatched tile with a Lucide icon and the format on a clean plate (picture covers stay pictures) */
const PC_COVER_ICONS=['book-open','moon','star','heart','compass','sparkles','flame','gift'];
/* 18.10 (Джессика: «сгенерированные обложки из названия и автора»): on the shelf the cover is a sketched title page,
   a hatched band in one of three pencil inks, the title in handwriting and the author on clean paper; small covers keep icon + format */
const PC_INKS=['accent','margin','hatch'];
function pencilCover(b){
  let h=0;const k=String(b.id||b.title||'');for(let i=0;i<k.length;i++)h=(h*31+k.charCodeAt(i))>>>0;
  return lucideCover(b,'pc-cover pc-'+PC_INKS[h%PC_INKS.length]).replace('<span class="pc-cover pc-'+PC_INKS[h%PC_INKS.length]+'">',
    '$&<b class="pc-t">'+esc(b.title||'')+'</b><small class="pc-a">'+esc(bookAuthor(b))+'</small>');
}
/* the filter row fades at the right edge while chips are hidden past it */
function libChipsFade(){const c=el('libChips');if(!c)return;
  if(!c.dataset.fade){c.dataset.fade='1';c.addEventListener('scroll',libChipsFade,{passive:true});addEventListener('resize',libChipsFade);}
  c.classList.toggle('more',c.scrollLeft+c.clientWidth<c.scrollWidth-2);}
function lucideCover(b,cls){
  const fmt=b.type==='pdf'?'PDF':(/\.fb2$/i.test(b.fname||'')||b.genre==='FB2'?'FB2':(/\.epub$/i.test(b.fname||'')?'EPUB':'TXT'));
  let ic=fmt==='PDF'?'file-text':fmt==='FB2'?'book-marked':null;
  if(!ic){let h=0;const k=String(b.id||b.title||'');for(let i=0;i<k.length;i++)h=(h*31+k.charCodeAt(i))>>>0;ic=PC_COVER_ICONS[h%PC_COVER_ICONS.length];}
  return '<span class="'+cls+'">'+rqIcon(ic,20)+'<i>'+fmt+'</i></span>';
}
/* audit 19.10 LIB-01: base cover = title (3 lines) + author on a colour picked by a hash of the title, format as a chip in the corner.
   Eight deep tones, each ≥ 4.5:1 with the white type; a small cover (lists) keeps only the colour and the chip (container query). */
const GEN_COVER_TONES=['#2f5d62','#5b3a6e','#7a4b2a','#2e4a7a','#6b2f3a','#3d5a3a','#4a4a6a','#6a5320'];
function genCover(b){
  const fmt=bookFmt(b);let h=0;const k=String(b.title||b.id||'');for(let i=0;i<k.length;i++)h=(h*31+k.charCodeAt(i))>>>0;
  return '<span class="rq-cover rq-gen" style="--cv:'+GEN_COVER_TONES[h%GEN_COVER_TONES.length]+'"><i class="rq-cf">'+fmt+'</i><b class="rq-ct">'+esc(b.title||'')+'</b><small class="rq-ca">'+esc(bookAuthor(b))+'</small></span>';
}
/* «Эллада»: emoji cover → vase-painting tile (handoff/skins/ellada, our own profile figures). Kind and figure by a hash of the id.
   red = black glaze + terracotta figure, black = light label over a terracotta field with a black figure, marble, aegean.
   The format label never sits on terracotta (README «Правило терракоты»). Picture covers stay pictures. */
const EL_FIG={
 ship:'<path d="M6 34H54L48 42H14z"/><path d="M30 34V8M30 10L46 30H30zM30 12L16 30H30z"/>',
 dolphin:'<path d="M8 32Q14 14 34 16Q48 17 54 26Q46 24 40 28Q46 34 44 40Q38 32 30 32Q20 34 14 40Q14 34 8 32z"/><path d="M30 17l4-8 3 9z"/>',
 runner:'<circle cx="34" cy="9" r="5"/><path d="M33 14L28 28 18 34 22 37 31 31 34 40 26 48 29 50 38 41 36 29 44 22 48 26 51 24 44 16z"/>',
 horse:'<path d="M14 46Q18 30 26 22Q24 14 30 8L34 14Q44 14 50 24L46 28Q40 24 38 28Q42 38 40 46z"/>',
 owl:'<path d="M20 14L24 8 28 12Q30 11 32 12L36 8 40 14Q44 24 40 36Q36 46 30 46Q24 46 20 36Q16 24 20 14z"/>',
 vine:'<circle cx="20" cy="36" r="4"/><circle cx="26" cy="38" r="4"/><circle cx="23" cy="43" r="4"/><circle cx="42" cy="22" r="4"/><circle cx="47" cy="27" r="4"/><path d="M10 44Q20 20 30 30T50 14" fill="none" stroke-width="2.6"/>'};
const EL_KINDS=['red','black','marble','aegean'];
function bookFmt(b){return b.type==='pdf'?'PDF':(/\.fb2$/i.test(b.fname||'')||b.genre==='FB2'?'FB2':(/\.epub$/i.test(b.fname||'')?'EPUB':'TXT'));}
function elladaCover(b){
  let h=0;const k=String(b.id||b.title||'');for(let i=0;i<k.length;i++)h=(h*31+k.charCodeAt(i))>>>0;
  const kind=EL_KINDS[h%EL_KINDS.length],figs=Object.keys(EL_FIG),fig=figs[(h>>3)%figs.length];
  return '<span class="el-cover el-'+kind+'"><i>'+bookFmt(b)+'</i><svg viewBox="0 0 60 52" aria-hidden="true" focusable="false"><g>'+EL_FIG[fig]+'</g></svg></span>';
}
/* «Бабочковый»: emoji cover → pastel iridescent tile with a butterfly (handoff/skins/babochkovyi; our curves, no real species);
   «moon» = night cover with a pale moth and the moon, «cocoon» = a cocoon. Kind by a hash of the id; format label in ink on the pastel. */
const BB_KINDS=[['a','#8fd3d8','#b9a7ec'],['b','#f3b4cf','#c5b3f1'],['moon'],['cocoon'],['c','#8fd3d8','#b5e3c4'],['d','#a996e6','#f3b4cf']];
/* 17.10 (Джессика: «большее разнообразие бабочек»): 5 wing shapes × 8 palettes, same drawings as tools/bb_species.py (python3 tools/gen-bb-decor.py --js) */
const BB_SP={"morpho":{"up":"M20 19C23 8 33 3 37 8C40 14 33 20 21 21z","lo":"M21 22C29 22 35 27 32 33C29 37 23 32 21 24z","spot":[31,11,2.2]},"swallow":{"up":"M20 18C23 7 34 3 38 6C39 11 33 19 21 21z","lo":"M21 22C28 21 33 25 31 30L33 38 28.5 32.5C25 31 22 27 21 24z","spot":[32,9,1.8]},"round":{"up":"M20 19C20 10 29 6 34 10C37 15 31 20 21 21z","lo":"M21 22C28 21 33 26 30 31C27 34 22 29 21 24z","spot":[29,12,2.4]},"long":{"up":"M20 19C25 12 35 8 39 10C39 15 30 19 21 21z","lo":"M21 22C26 22 31 25 29 29C26 31 22 27 21 24z","spot":[34,11,1.6]},"scallop":{"up":"M20 19C22 9 30 4 35 6Q38 8 37 11Q39 14 36 16Q35 19 21 21z","lo":"M21 22C27 21 33 24 33 28Q33 31 30 31Q29 35 25 33C23 31 21 27 21 24z","spot":[30,10,2]}};
const BB_PAL=[["#8fd3d8","#b9a7ec","#ffffff","#3a3f6a"],["#f3b4cf","#c5b3f1","#ffffff","#5b4f7a"],["#f6e27a","#f9f0b8","#f2a65a","#6b5a2a"],["#8ec5f2","#cfe6fb","#ffffff","#2f4f7a"],["#9fdcb6","#d6f2c8","#ffffff","#2f5a44"],["#f7c39b","#fbe0c8","#ffffff","#7a4a2a"],["#f0a04b","#f6c27a","#5b3a1e","#5b3a1e"],["#a996e6","#e2dbf7","#8fd3d8","#3a3f6a"]];
function bbWings(shape,pal){const S=BB_SP[shape]||BB_SP.morpho,P=BB_PAL[pal]||BB_PAL[0],sp=S.spot;
  const half='<path d="'+S.up+'" fill="'+P[0]+'" stroke="'+P[3]+'" stroke-width=".9"/><path d="'+S.lo+'" fill="'+P[1]+'" stroke="'+P[3]+'" stroke-width=".9"/><circle cx="'+sp[0]+'" cy="'+sp[1]+'" r="'+sp[2]+'" fill="'+P[2]+'" opacity=".85"/>';
  return half+'<g transform="translate(40 0) scale(-1 1)">'+half+'</g><path d="M20 15Q18 9 15 7M20 15Q22 9 25 7" fill="none" stroke="#2b2f4f" stroke-width=".9"/><ellipse cx="20" cy="22" rx="1.6" ry="7" fill="#2b2f4f"/>';}
function bbCover(b){
  let h=0;const k=String(b.id||b.title||'');for(let i=0;i<k.length;i++)h=(h*31+k.charCodeAt(i))>>>0;
  const K=BB_KINDS[h%BB_KINDS.length];let art;
  if(K[0]==='moon')art='<circle cx="30" cy="9" r="6" fill="#f1ecd2"/><g transform="translate(4 8) scale(.9)"><path d="M20 19C24 10 34 8 37 12C38 17 31 21 21 21zM21 22C27 23 31 28 30 33L33 39 28 34C25 31 22 27 21 24z" fill="#dfeee4" stroke="#8fb7a0" stroke-width=".9"/><g transform="translate(40 0) scale(-1 1)"><path d="M20 19C24 10 34 8 37 12C38 17 31 21 21 21zM21 22C27 23 31 28 30 33L33 39 28 34C25 31 22 27 21 24z" fill="#dfeee4" stroke="#8fb7a0" stroke-width=".9"/></g><ellipse cx="20" cy="22" rx="2" ry="6.5" fill="#f3f6ee"/></g>';
  else if(K[0]==='cocoon')art='<path d="M20 2V9" stroke="#6b5a3e"/><path d="M20 9C11 15 12 33 20 40C28 33 29 15 20 9z" fill="#e7d9a6" stroke="#8a6a2c" stroke-width="1.2"/><path d="M14 18Q20 21 26 18M13 25Q20 28 27 25M14 32Q20 35 26 32" stroke="#b39a5a" fill="none" stroke-width=".8"/>';
  else{const sh=Object.keys(BB_SP),m=Math.imul(h^(h>>>15),2654435761)>>>0; /* mixed: similar ids still get different kinds */
    art='<g transform="translate(0 2) rotate('+((h>>4)%21-10)+' 20 20)">'+bbWings(sh[m%sh.length],(m>>>8)%BB_PAL.length)+'</g>';}
  return '<span class="bb-cover bb-'+K[0]+'"><i>'+bookFmt(b)+'</i><svg viewBox="0 0 40 42" aria-hidden="true" focusable="false">'+art+'</svg></span>';
}
/* «Небесный»: emoji cover → night-sky tile in one of five inks with a gold emblem (sun, crescent, star, cloud, comet); light gold format label
   on the dark ink (contrast ≥ 7). Ink by the id hash (consecutive ids get neighbouring inks), emblem by a mixed hash. */
const CL_INKS=['plum','blue','green','gold','brick','sky'];
const CL_EMB={
 sun:'<circle cx="15" cy="15" r="5.5" fill="#f1d28a"/><path d="M15 3v4M15 23v4M3 15h4M23 15h4M6.5 6.5l2.8 2.8M20.7 20.7l2.8 2.8M6.5 23.5l2.8-2.8M20.7 9.3l2.8-2.8" stroke="#f1d28a" stroke-width="1.6" stroke-linecap="round"/>',
 moon:'<path d="M18 4a11 11 0 1 0 8 17.5A9 9 0 1 1 18 4z" fill="#f1d28a"/><path d="M24 6l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7z" fill="#fff3c4"/>',
 star:'<path d="M15 3l3.5 8 8.5.7-6.5 5.6 2 8.4L15 21.2l-7.5 4.5 2-8.4L3 11.7l8.5-.7z" fill="#f1d28a"/>',
 cloud:'<circle cx="21" cy="9" r="4.5" fill="#f1d28a"/><path d="M6 24a5 5 0 0 1 1-9.9A7 7 0 0 1 20 13a5 5 0 0 1 4 9.5V24z" fill="#fff3d1"/>',
 comet:'<circle cx="21" cy="9" r="4" fill="#f1d28a"/><path d="M18 12L5 25M19.5 14.5L9 25M15.5 10.5L5 21" stroke="#f1d28a" stroke-width="1.4" stroke-linecap="round" opacity=".8"/>'};
function celCover(b){
  let h=0;const k=String(b.id||b.title||'');for(let i=0;i<k.length;i++)h=(h*31+k.charCodeAt(i))>>>0;
  const m=Math.imul(h^(h>>>15),2654435761)>>>0,em=Object.keys(CL_EMB);
  /* the title and author are printed on the cover (the shelf grid shows them, small covers hide them) */
  return '<span class="cl-cover cl-'+CL_INKS[h%CL_INKS.length]+'"><i>'+bookFmt(b)+'</i><b class="cl-t">'+esc(b.title||'')+'</b><small class="cl-a">'+esc(bookAuthor(b))+'</small><svg viewBox="0 0 30 30" aria-hidden="true" focusable="false">'+CL_EMB[em[(m>>>8)%em.length]]+'</svg></span>';
}
/* «Страна чудес» (04.11, пак handoff/skins/strana-chudes): обложка = игральная карта. Пять «рубашек»: бумага, черва, сад, нора (ночная синь),
   шахматная доска; в углах индекс (ранг + масть), на сетке полки — название (Playfair Display SC) и автор, на маленьких обложках — крупная масть.
   Рубашка по хешу id, ранг и масть по смешанному хешу. Цвета = токены пака (--sc-*), текст на заливках с контрастом ≥ 7. */
const AL_KINDS=['paper','red','garden','night','chess'];
const AL_RANKS=['7','8','9','10','В','Д','К','Т'];
const AL_SUITS={h:'M12 21C3 15 2.5 8.5 7 7c2.4-.8 4.2.6 5 2.6C12.8 7.6 14.6 6.2 17 7c4.5 1.5 4 8-5 14z',d:'M12 2 19 12 12 22 5 12z',
  s:'M12 2.5C3 9 3.5 15 7.6 15.6c2 .3 3.3-.6 4.1-1.8L10 21h4l-1.7-7.2c.8 1.2 2.1 2.1 4.1 1.8C20.5 15 21 9 12 2.5z',
  c:'M12 3a3.6 3.6 0 0 0-2.6 6.1A3.6 3.6 0 1 0 10.6 15L9.6 21h4.8l-1-6A3.6 3.6 0 1 0 14.6 9.1 3.6 3.6 0 0 0 12 3z'};
function alisaCover(b){
  let h=0;const k=String(b.id||b.title||'');for(let i=0;i<k.length;i++)h=(h*31+k.charCodeAt(i))>>>0;
  const m=Math.imul(h^(h>>>15),2654435761)>>>0,kind=AL_KINDS[h%AL_KINDS.length],sk=Object.keys(AL_SUITS),su=sk[(m>>>8)%sk.length],rk=AL_RANKS[(m>>>13)%AL_RANKS.length];
  const red=su==='h'||su==='d',ix='<b class="al-r">'+rk+'</b><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="'+AL_SUITS[su]+'"/></svg>';
  return '<span class="al-cover al-'+kind+(red?' al-redsuit':'')+'"><span class="al-ix">'+ix+'</span><span class="al-ix al-ix2">'+ix+'</span><i>'+bookFmt(b)+'</i>'+
    '<b class="al-t">'+esc(b.title||'')+'</b><small class="al-a">'+esc(bookAuthor(b))+'</small><svg class="al-big" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="'+AL_SUITS[su]+'"/></svg></span>';
}
function statOf(b){return S.bookStat[b.id]||b.stat;}
/* 10.11 (Джессика: «чтобы можно было подгрузить обложки книг, которые сам загружаешь»; js/covers.js).
   S.covers[id] = a small JPEG (88×116, data:) — draws at once and goes into the export; the sharp copy (up to 480 px tall, the picture's own
   proportions) is a blob in IDB «cov:<id>», swapped in once read (COV_HI = id → object URL, '' = no sharp copy / still reading).
   A web cover the site would not let us copy is kept as its https address (shown only online; the drawn cover stays under it). */
const COV_HI={};
function covHiSrc(id){
  if(Object.prototype.hasOwnProperty.call(COV_HI,id))return COV_HI[id];
  COV_HI[id]='';
  try{idbGet('cov:'+id).then(function(v){
    if(!(v instanceof Blob)||COV_HI[id])return;
    COV_HI[id]=URL.createObjectURL(v);
    document.querySelectorAll('img[data-cv]').forEach(function(im){if(im.dataset.cv===id)im.src=COV_HI[id];});
  }).catch(function(){});}catch(e){}
  return '';
}
function covDrawn(b){
  if(typeof isPencil==='function'&&isPencil())return pencilCover(b);
  const sk=document.documentElement.dataset.skin;
  if(sk==='ellada')return elladaCover(b);
  if(sk==='babochkovyi')return bbCover(b);
  if(sk==='celestial')return celCover(b);
  if(sk==='alisa')return alisaCover(b);
  return genCover(b); /* no emoji covers in any theme (old emoji / emoji picks in S.covers are ignored) */
}
function coverHtml(b){
  const cv=S.covers[b.id];
  if(cv&&cv.indexOf('data:')===0)return '<img src="'+(covHiSrc(b.id)||cv)+'" data-cv="'+esc(b.id)+'" alt="" decoding="async">';
  if(cv&&/^https:\/\//.test(cv))return '<img class="cv-net" src="'+esc(cv)+'" alt="" referrerpolicy="no-referrer" onerror="this.remove()">'+covDrawn(b);
  return covDrawn(b);
}
/* 18.10: the filter row under the header is gone (filters live in «⋮», libFilterItems); #libChips stays empty and hidden */
function renderLibChips(){const box=el('libChips');if(box){box.innerHTML='';box.hidden=true;}}
/* 18.10 (Джессика): свои полки, как «Коллекции» в ReadEra: темы, авторы, жанры. S.shelves=[{id,n,b:[id книги]}];
   поля нет, пока не создана первая полка. Книга может лежать на нескольких полках; кладётся из ⓘ книги */
function shelvesGet(){return Array.isArray(S.shelves)?S.shelves:[];}
function shelfById(id){return shelvesGet().find(function(x){return x.id===id;})||null;}
function shelfNew(bookId){const n=prompt('Название полки (тема, автор, жанр…):');if(!n||!n.trim())return null;
  if(!Array.isArray(S.shelves))S.shelves=[];
  const sh={id:'sh'+Date.now().toString(36)+Math.floor(Math.random()*1296).toString(36),n:n.trim().slice(0,40),b:bookId?[bookId]:[]};S.shelves.push(sh);save();
  if(bookId)bookInfo(bookId);else{LIB.f='sh:'+sh.id;LIB.author=null;}
  renderLibrary();return sh;}
function shelfRename(id){const sh=shelfById(id);if(!sh)return;const n=prompt('Новое название полки:',sh.n);if(!n||!n.trim())return;sh.n=n.trim().slice(0,40);save();renderLibrary();}
async function shelfDelete(id){const sh=shelfById(id);if(!sh)return;if(!await rqAsk({t:'Удалить полку «'+sh.n+'»?',p:'Книги останутся в библиотеке.',ok:'Удалить',danger:true}))return;
  S.shelves=shelvesGet().filter(function(x){return x.id!==id;});save();if(LIB.f==='sh:'+id)LIB.f='all';renderLibrary();}
function shelfToggle(bookId,id){const sh=shelfById(id);if(!sh)return;const i=sh.b.indexOf(bookId);if(i>-1)sh.b.splice(i,1);else sh.b.push(bookId);save();bookInfo(bookId);renderLibrary();}
function shelfBarRender(sh){const bar=el('libShelfBar');if(!bar)return;bar.hidden=!sh;if(!sh){bar.innerHTML='';return;}
  bar.innerHTML=rqIcon('library',18)+'<b></b><span class="spacer"></span><button type="button" class="shbtn" aria-label="Переименовать полку" title="Переименовать" onclick="shelfRename(\''+sh.id+'\')">'+rqIcon('pencil',18)+'</button><button type="button" class="shbtn" aria-label="Удалить полку" title="Удалить" onclick="shelfDelete(\''+sh.id+'\')">'+rqIcon('trash-2',18)+'</button>';
  bar.querySelector('b').textContent=sh.n+' · '+sh.b.filter(function(x){return allBooks().some(function(k){return k.id===x;});}).length;}
function esc(s){return String(s).replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));}

/* Добавление книг (Джессика 15.10): несколько файлов за раз, папка (Android Chrome), «Поделиться → ReadQuest» (share target в sw.js).
   One path for all: files go one by one through importBookFile (same book card and IDB writes as a single add). In a batch (2+ files)
   a file already on the shelf (same fname + size) is skipped, so picking the same folder twice adds nothing; a single picked file is
   added as before (savetext contract). Unsupported extensions are ignored, a broken file does not stop the rest, the batch result is one
   toast (arch.md «1в: импорт пачкой»); a single file keeps its old alert. */
const BOOK_EXT=/\.(txt|epub|fb2|pdf|zip|html?|mht|mhtml)$/i; /* 28.10: + .fb2.zip (a .zip with an FB2 inside); 13.11: + сохранённая страница сайта (js/web.js) */
let bookIdN=0;
function newBookId(){try{if(crypto&&crypto.randomUUID)return 'u'+crypto.randomUUID();}catch(e){}return 'u'+Date.now()+'-'+(++bookIdN);} /* arch.md 1в: id is never parsed as time */
function importToast(t,err){flashMsg(t,{kind:err?'error':'info',ms:6000});const d=document.querySelector('.rq-toast');if(d)d.classList.add('imp');}
/* binary check (bug 16.10, an .mp3 on the shelf): NUL bytes or many U+FFFD / control chars in the first 64K = not text */
function looksLikeText(t){const h=String(t||'').slice(0,65536);if(!h)return true;let bad=0;
  for(let i=0;i<h.length;i++){const c=h.charCodeAt(i);if(c===0)return false;if(c===0xFFFD||(c<32&&c!==9&&c!==10&&c!==13&&c!==12))bad++;}
  return bad/h.length<0.02;}
/* 28.10: «Книга.fb2.zip» (how most Russian sites give FB2): the first .fb2 inside; JSZip is vendored (js/content.js loadJSZip) */
async function fb2FromZip(f){
  await loadJSZip();const zip=await window.JSZip.loadAsync(f);
  const e=Object.keys(zip.files).find(function(n){return /\.fb2$/i.test(n)&&!zip.files[n].dir;});
  if(!e)throw new Error('в архиве нет книги FB2');
  return new File([await zip.file(e).async('uint8array')],e.split('/').pop());
}
/* 28.10: the pictures of an FB2 / EPUB, once, before the book reaches the shelf (IDB «img:<id>:<n>», js/reader.js rqBookImgs) */
async function bookImgsPut(id,imgs){
  for(let i=0;i<(imgs||[]).length;i++){const x=imgs[i];if(!x)continue;try{await idbPut('img:'+id+':'+i,new Blob([x.data],{type:x.type}));}catch(e){console.warn('[rq] img',e);}}
}
async function importBookFile(f,setBusy){
  let b,cov=null; /* 10.11: the book's own cover (EPUB / FB2 picture, PDF page 1) → covSetBlob after the book is on the shelf */
  if(/\.pdf$/i.test(f.name)){
    setBusy('Загружаю PDF...');
    await loadPdfJs();
    const buf=await f.arrayBuffer();
    const doc=await window.pdfjsLib.getDocument({data:buf.slice(0)}).promise;
    const nPages=doc.numPages;
    let lt;if(typeof lvlOn==='function'&&lvlOn()){setBusy('Определяю сложность...');try{lt=await pdfTextLevel(doc);}catch(_){}} /* 19.10: arch.md lvlText; 23.10 {l, w} */
    try{cov=await covPdfPage(doc,1);}catch(_){}
    try{doc.destroy();}catch(_){}
    const id=newBookId();
    await idbPut('pdf:'+id,buf);
    b={id:id,title:f.name.replace(/\.pdf$/i,''),author:'PDF',genre:'PDF',stat:'Воля',cover:'📄',type:'pdf',pages:nPages,text:'',fname:f.name,size:f.size};
    if(lt&&Number.isInteger(lt.l)){b.lvlText=lt.l;b.lvlWords=lt.w;b.lvlV=window.__rqGame.LVL_ALGO;}
  }else if(/\.(fb2|zip)$/i.test(f.name)){
    setBusy('Разбираю FB2...');
    const r=await parseFb2(/\.zip$/i.test(f.name)?await fb2FromZip(f):f);
    b={id:newBookId(),title:r.title,author:r.author,genre:'FB2',stat:'Воображение',cover:'📕',text:r.text,toc:r.toc,lang:r.lang||undefined,fname:f.name,size:f.size};
    await bookImgsPut(b.id,r.imgs);cov=r.cover||null;
  }else if(/\.(html?|mht|mhtml)$/i.test(f.name)&&typeof webFileBook==='function'){
    setBusy('Разбираю страницу...');
    b=await webFileBook(f); /* 13.11 «Страница сайта»: сохранённая страница → текст, заголовки в оглавление */
  }else if(/\.epub$/i.test(f.name)){
    setBusy('Распаковываю EPUB...');
    const r=await parseEpub(f);
    b={id:newBookId(),title:r.title,author:r.author,genre:'EPUB',stat:'Воля',cover:'📘',text:r.text,toc:r.toc,lang:r.lang||undefined,fname:f.name,size:f.size};
    await bookImgsPut(b.id,r.imgs);cov=r.cover||null;
  }else{
    let txt=await f.text();
    if(!looksLikeText(txt)&&txt.indexOf('\u0000')<0){try{const t2=new TextDecoder('windows-1251').decode(await f.arrayBuffer());if(looksLikeText(t2))txt=t2;}catch(e){}} /* old Russian .txt in cp1251 */
    if(!looksLikeText(txt))throw new Error('это не текстовый файл'); /* 16.10: music / binary under .txt never becomes a book */
    b={id:newBookId(),title:f.name.replace(/\.txt$/i,''),author:'Моя книга',genre:'Своя книга',stat:'Воля',cover:'📜',text:txt,fname:f.name,size:f.size};
  }
  if(b.type!=='pdf'&&(!b.text||b.text.length<20))throw new Error('текст пустой');
  /* the text body goes to IDB once, here (saveFlat writes only the envelope) — before the book appears on the shelf */
  const nb=await rqAddBook(b);
  if(cov){try{await covSetBlob(nb.id,cov instanceof Blob?cov:new Blob([cov.data],{type:cov.type}),{quiet:true});}catch(e){console.warn('[rq] cover',e);}}
  return nb;
}
/* one way a new book reaches the shelf (file import and «Путь читателя»): text body to IDB once, then the card, then save() */
async function rqAddBook(b){
  if(b.type!=='pdf'){
    if(window.__rqWriter&&!window.__rqWriter.mayWrite())throw new Error('книга открыта в другом окне');
    if(!__rq||!__rq.upsertUserBook)throw new Error('хранилище ещё не готово — обновите страницу');
    await __rq.upsertUserBook(null,b,{text:b.text});
  }
  S.userBooks.push(b);
  if(!(typeof achV2==='function'&&achV2())&&!S.badges.includes('collector'))S.badges.push('collector'); /* v2: «Коллекционер» needs 10 min in the book */
  save();
  return b;
}
let bookImportBusy=false;
async function importBookFiles(list){
  const all=Array.from(list||[]);
  const files=all.filter(function(f){return BOOK_EXT.test(f.name);});
  if(!files.length){if(all.length)importToast('Этот формат не поддерживается. Подходят TXT, EPUB, FB2 и PDF',true);return {added:0};}
  if(bookImportBusy){importToast('Подождите, предыдущие книги ещё добавляются');return {added:0};}
  bookImportBusy=true;
  const btn=el('btnAdd'),many=files.length>1;
  let added=0,skipped=0;const failed=[];
  for(let i=0;i<files.length;i++){
    const f=files[i];
    const setBusy=function(t){btn.setAttribute('aria-busy','true');btn.setAttribute('aria-label',many?('Добавляю '+(i+1)+' из '+files.length+'...'):t);};
    setBusy('Добавляю...');
    if(many&&S.userBooks.some(function(b){return b&&b.fname===f.name&&b.size===f.size;})){skipped++;continue;}
    try{await importBookFile(f,setBusy);added++;}catch(err){failed.push({n:f.name,m:String(err&&err.message||err)});}
  }
  btn.removeAttribute('aria-busy');btn.setAttribute('aria-label','Добавить книгу'); /* icon button: progress via aria-label, icon stays */
  bookImportBusy=false;
  if(added){if(LIB.q||(el('libSearchBar')&&!el('libSearchBar').hidden))libSearchOpen(false);renderLibrary();libFlashNew();} /* audit 19.10 LIB-08: the new book is in view, lit for 1.5 s */
  if(!many){if(failed.length){console.warn('[rq] import',failed); /* audit 19.10 LIB-ERR-01: library text (JSZip, pdf.js…) stays in the log, the toast speaks Russian */
    const fx=failed[0],ext=(/\.(\w+)$/.exec(fx.n)||[])[1]||'';
    importToast(/[а-яё]/i.test(fx.m)?'Не получилось открыть «'+fx.n+'»: '+fx.m:'Не получилось открыть «'+fx.n+'»: файл повреждён или это не '+(ext?ext.toUpperCase():'книга'),true);}}
  else{
    const m=['Добавлено книг: '+added+' из '+files.length+'.'];
    if(skipped)m.push('Уже были в библиотеке: '+skipped+'.');
    if(failed.length)m.push('Не открылись: '+failed.slice(0,2).map(function(x){return x.n;}).join(', ')+(failed.length>2?' и ещё '+(failed.length-2):'')+'.');
    if(failed.length)console.warn('[rq] import',failed);
    importToast(m.join(' '),failed.length>0);
  }
  return {added:added,skipped:skipped,failed:failed.length};
}
el('fileInp').onchange=function(e){const fs=Array.from(e.target.files||[]);e.target.value='';if(fs.length)importBookFiles(fs);};
if(el('dirInp'))el('dirInp').onchange=function(e){const fs=Array.from(e.target.files||[]);e.target.value='';if(fs.length)importBookFiles(fs);};
/* «+»: a menu «Выбрать файлы» / «Выбрать папку». The folder row only where a folder can be picked (not on iPhone / iPad). */
function addFolderOk(){const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  return !ios&&('webkitdirectory' in document.createElement('input'));}
function addMenu(open){const m=el('addMenu'),b=el('btnAdd');if(!m||!b)return;m.hidden=!open;b.setAttribute('aria-expanded',open?'true':'false');}
(function(){const m=el('addMenu'),b=el('btnAdd');
  if(!m){b.onclick=function(){el('fileInp').click();};return;}
  const rows=[{k:'files',t:'Выбрать файлы',i:'file-text'}];if(addFolderOk())rows.push({k:'folder',t:'Выбрать папку',i:'folder'});
  rows.push({k:'web',t:'Страница сайта',i:'compass'}); /* 13.11: читать сайт как книгу (js/web.js, грузится позже) */
  m.innerHTML=rows.map(function(o){return '<button type="button" class="lso" role="menuitem" data-k="'+o.k+'">'+rqIcon(o.i,20)+'<span>'+esc(o.t)+'</span></button>';}).join('');
  m.addEventListener('click',function(e){const o=e.target.closest('.lso');if(!o)return;e.stopPropagation();addMenu(false);if(o.dataset.k==='web'){if(typeof webSheet==='function')webSheet();return;}el(o.dataset.k==='folder'?'dirInp':'fileInp').click();});
  b.onclick=function(e){e.stopPropagation();if(b.getAttribute('aria-busy')==='true')return;if(rows.length===1){el('fileInp').click();return;}addMenu(m.hidden);};
  document.addEventListener('click',function(e){if(!m.hidden&&!m.contains(e.target)&&e.target!==b)addMenu(false);});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!m.hidden)addMenu(false);});})();
/* «Поделиться → ReadQuest» (Android, installed app): sw.js keeps the POSTed files in the cache `<ns>_share` and opens `?share=1`.
   Called once after boot: take the files, empty the cache, clean the URL, add them through the same path. */
async function importSharedBooks(){
  if(!/[?&]share=1(&|$)/.test(location.search))return;
  try{history.replaceState(null,'',location.pathname+location.hash);}catch(e){}
  if(!('caches' in window))return;
  const name=(window.RQ_NS||'rq')+'_share';let files=[],web=null;
  try{const c=await caches.open(name);const reqs=await c.keys();
    for(const r of reqs){const res=await c.match(r);if(!res)continue;
      if(res.headers.get('X-RQ-Web')){try{web=await res.json();}catch(e){}continue;} /* 13.11: поделились ссылкой или текстом (js/web.js) */
      const blob=await res.blob();
      let fn='';try{fn=decodeURIComponent(res.headers.get('X-RQ-Name')||'');}catch(e){}
      if(!BOOK_EXT.test(fn)){const t=blob.type||'';const ext=/pdf/.test(t)?'.pdf':/epub/.test(t)?'.epub':/fictionbook/.test(t)?'.fb2':/zip/.test(t)?'.fb2.zip':/^text\/plain/.test(t)?'.txt':'';
        if(ext)fn=(fn||'Книга')+ext;} /* a shared file may come without its extension: the type tells which */
      files.push(new File([blob],fn||'book',{type:blob.type}));}
    await caches.delete(name);
  }catch(e){console.warn('[rq] share',e);}
  if(files.length){try{show('library');}catch(e){}await importBookFiles(files);}
  else if(web&&typeof webFromShare==='function')webFromShare(web);
}

/* drawer gestures (spec): swipe right from the left edge (20px) opens it — not in the reader (edge = page turns); swipe left on the drawer closes it. Nothing is written. */
(function(){let sx=null,sy=0,mode='';
  document.addEventListener('touchstart',function(e){const t=e.touches[0];if(!t)return;const open=el('drawer').classList.contains('open');
    const inReader=!el('reader').classList.contains('hidden')||!el('summary').classList.contains('hidden');
    if(open){sx=t.clientX;sy=t.clientY;mode='close';}else if(t.clientX<=20&&!inReader&&(!el('navCfg')||el('navCfg').hidden)){sx=t.clientX;sy=t.clientY;mode='open';}else sx=null;},{passive:true});
  document.addEventListener('touchend',function(e){if(sx===null)return;const t=e.changedTouches[0];const dx=t.clientX-sx,dy=Math.abs(t.clientY-sy);sx=null;
    if(dy>60)return;if(mode==='open'&&dx>50)openDrawer();else if(mode==='close'&&dx<-50)closeDrawer();},{passive:true});})();

/* Reading plans are ordered references, separate from the shelf and XP ledger. */
function mountReadingPlans(){
  const anchor=el('libShelfBar');
  if(!anchor || el('rqPlansButton'))return;
  const btn=document.createElement('button');
  btn.id='rqPlansButton';
  btn.type='button';
  btn.className='ghostbtn';
  btn.style.cssText='display:flex;align-items:center;gap:8px;margin:0 0 14px;min-height:44px';
  btn.innerHTML=rqIcon('bookmark',19)+' Мои списки чтения';
  btn.onclick=openReadingPlans;
  anchor.before(btn);
}

function openReadingPlans(){
  const plans=Array.isArray(S.readingPlans)?S.readingPlans:[];
  const books=new Map(allBooks().map(b=>[b.id,b]));
  const done=b=>books.has(b.id)?S.finished.includes(b.id):b.done;
  const count=p=>p.items.filter(done).length+' из '+p.items.length;
  const norm=s=>s.trim().replace(/\s+/g,' ').toLowerCase();
  const dialog=document.createElement('dialog');
  dialog.setAttribute('aria-labelledby','rqPlansTitle');
  dialog.style.cssText='width:min(94vw,530px);max-height:85dvh;border:0;border-radius:20px;padding:18px;background:var(--card);color:var(--txt);overscroll-behavior:contain;box-shadow:0 0 0 100vmax #0008';
  document.body.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  function node(parent,tag,text,style){
    const n=document.createElement(tag);
    if(text!=null)n.textContent=text;
    if(style)n.style.cssText=style;
    parent.append(n);
    return n;
  }
  const row=parent=>node(parent,'div',null,'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0');
  function button(parent,label,fn,primary=false){
    const b=node(parent,'button',label,'padding:10px 12px;min-height:44px;overflow-wrap:anywhere;border:0;border-radius:12px;font:inherit;color:var(--txt);background:var(--card2)');
    b.type='button';
    if(primary){b.style.background='var(--accent)';b.style.color='var(--on-accent,#111)';}
    b.onclick=fn;
    return b;
  }
  function field(parent,label,max){
    const input=node(parent,'input',null,'width:100%;margin:5px 0;padding:12px;font-size:16px;border:1px solid var(--muted);border-radius:12px;background:var(--bg);color:var(--txt);box-sizing:border-box');
    input.placeholder=label;
    input.setAttribute('aria-label',label);
    input.maxLength=max;
    return input;
  }
  const hint=(parent,text)=>node(parent,'p',text,'font-size:14px;color:var(--muted);overflow-wrap:anywhere');
  function page(title,back){
    dialog.replaceChildren();
    dialog.scrollTop=0;
    const nav=row(dialog);
    if(back)button(nav,'Назад',back);
    button(nav,'Закрыть',()=>dialog.close()).style.marginLeft='auto';
    const h=node(dialog,'h2',title,'overflow-wrap:anywhere;margin:12px 0');
    h.id='rqPlansTitle';
    h.tabIndex=-1;
    h.focus();
  }
  function change(fn,after){
    if(window.__rqWriter&&!window.__rqWriter.mayWrite()){
      alert('Изменения доступны в активной вкладке ReadQuest.');
      return;
    }
    fn();
    S.readingPlans=plans;
    save();
    after();
  }
  function overview(){
    page('Мои списки чтения');
    button(dialog,'Создать список',()=>namePlan(null),true);
    if(!plans.length)hint(dialog,'Составьте план на месяц или соберите книги по теме. Файлы можно добавить позже.');
    for(const p of plans){
      const b=button(dialog,p.name+' · '+count(p),()=>detail(p));
      b.style.cssText+=';width:100%;text-align:left;margin-top:12px';
    }
  }
  function namePlan(p){
    page(p?'Переименовать список':'Новый список',p?()=>detail(p):overview);
    const input=field(dialog,'Например, «На январь»',80);
    input.value=p?p.name:'';
    const error=hint(dialog,'');
    function submit(){
      const name=input.value.trim();
      if(!name){error.textContent='Введите название.';return;}
      if(plans.some(q=>q!==p&&norm(q.name)===norm(name))){error.textContent='Такой список уже есть.';return;}
      const target=p||{items:[]};
      change(()=>{target.name=name;if(!p)plans.push(target);},()=>detail(target));
    }
    input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();submit();}};
    button(dialog,p?'Сохранить':'Создать',submit,true);
    input.focus();
  }
  function detail(p){
    const refresh=()=>detail(p);
    page(p.name,overview);
    hint(dialog,'Прочитано · '+count(p));
    const actions=row(dialog);
    button(actions,'Добавить книгу',()=>picker(p),true);
    button(actions,'Переименовать',()=>namePlan(p));
    if(!p.items.length)hint(dialog,'Пока пусто. Выберите книгу из библиотеки или впишите название.');
    p.items.forEach((b,i)=>{
      const item=node(dialog,'section',null,'border-top:1px solid var(--muted);padding:14px 0;overflow-wrap:anywhere');
      const linked=books.has(b.id);
      node(item,'strong',(i+1)+'. '+b.title);
      const status=done(b)?'Прочитано':linked&&bookStatus(b.id)==='reading'?'Читаю':'В планах';
      hint(item,[b.author,status,linked?'':'Без файла'].filter(Boolean).join(' · '));
      const tools=row(item);
      if(linked)button(tools,'Читать',()=>{dialog.close();openBook(b.id);});
      else{
        button(tools,'Связать с книгой',()=>picker(p,b));
        button(tools,b.done?'Вернуть в планы':'Уже прочитано',()=>change(()=>{b.done=!b.done;},refresh));
      }
      for(const step of [-1,1]){
        const j=i+step;
        if(!p.items[j])continue;
        button(tools,step<0?'Выше':'Ниже',()=>change(()=>{
          [p.items[i],p.items[j]]=[p.items[j],b];
        },refresh));
      }
      button(tools,'Убрать',()=>{
        if(confirm('Убрать «'+b.title+'» из этого списка?'))change(()=>p.items.splice(i,1),refresh);
      });
    });
    button(dialog,'Удалить список',()=>{
      if(confirm('Удалить список «'+p.name+'»? Книги в библиотеке и другие списки сохранятся.'))
        change(()=>plans.splice(plans.indexOf(p),1),overview);
    });
  }
  function picker(p,target){
    const back=()=>detail(p);
    page(target?'Связать с книгой':'Добавить книгу',back);
    function add(b){
      if(p.items.some(x=>x!==target&&(b.id!=null&&b.id===x.id||
          norm(b.title)===norm(x.title)&&norm(b.author)===norm(x.author)))){
        alert('Эта книга уже в списке.');
        return;
      }
      change(()=>{if(target)Object.assign(target,b);else p.items.push(b);},back);
    }
    if(!target){
      button(dialog,'Вписать вручную',()=>{
        page('Книга без файла',()=>picker(p));
        const title=field(dialog,'Название',500),author=field(dialog,'Автор (необязательно)',250);
        button(dialog,'Добавить в список',()=>{
          if(!title.value.trim()){title.focus();return;}
          add({title:title.value.trim(),author:author.value.trim(),id:null,done:false});
        },true);
        title.focus();
      });
    }else hint(dialog,'Для «'+target.title+'» будет использоваться прогресс выбранной книги в ReadQuest.');
    const search=field(dialog,'Поиск в библиотеке',500);
    search.type='search';
    search.value=target?target.title:'';
    const results=node(dialog,'div');
    function draw(){
      results.replaceChildren();
      const q=norm(search.value);
      for(const b of books.values()){
        const title=String(b.title||'Без названия'),author=String(b.author||'');
        if(!norm(title+' '+author).includes(q))continue;
        const pick=button(results,[title,author].filter(Boolean).join(' · '),()=>{
          add({title,author,id:b.id,done:false});
        });
        pick.style.cssText+=';width:100%;text-align:left;margin:4px 0';
      }
      if(!results.childElementCount)hint(results,'В библиотеке ничего не найдено.');
    }
    search.oninput=draw;
    draw();
  }
  overview();
  dialog.showModal();
}
