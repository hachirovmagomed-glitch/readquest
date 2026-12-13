'use strict';
/* ===== Bars + fullscreen as ONE state (Интерфейс, build 4) =====
   reading : .barsoff (our bars hidden)  + browser fullscreen (if wanted: phone / ⛶)
   chrome  : bars shown OVER the text    + fullscreen kept (16.10, Джессика «как в ReadEra»; it ends when the reader closes)
   Centre tap toggles the bars (slide/fade, the text never moves). Bars auto-hide after 3.2 s; fullscreen is re-requested
   from that timer — Chrome still accepts it while the tap's transient user activation is alive (~5 s; exit
   does not consume it). If the browser refuses, the next reading gesture in the reader (edge tap / swipe)
   re-enters fullscreen inside its own handler before the flip. Viewport resizes → relayout() with the kept
   reading anchor (no jump, page number recomputed in the same goPage). */
let chromeTimer=null;
let FSW=false;          // fullscreen wanted while reading (phone); 1в: the ⛶ button is gone, pinch zoom stays
let fsPending=false;    // timer re-entry was refused → retry on the next reading gesture
window.__rqFsLog=[];    // diagnostics (tests): {how, ok, t}
function fsActive(){return !!(document.fullscreenElement||document.webkitFullscreenElement);}
function fsRequest(how){
  if(!FSW||fsActive()){fsPending=false;return;}
  const d=document.documentElement;
  const fn=d.requestFullscreen||d.webkitRequestFullscreen||d.webkitRequestFullScreen||d.msRequestFullscreen;
  if(!fn){fsPending=false;return;}
  const ua=navigator.userActivation;
  if(how==='timer'&&ua&&!ua.isActive){fsPending=true;window.__rqFsLog.push({how:how,ok:false,why:'no-activation',t:Date.now()});return;}
  const done=function(ok,why){if(!ok&&FSW)fsPending=true;else fsPending=false;window.__rqFsLog.push({how:how,ok:ok,why:why||'',t:Date.now()});};
  try{
    const pr=fn.call(d,{navigationUI:'hide'});
    if(pr&&typeof pr.then==='function')pr.then(function(){done(true);},function(e){done(false,e&&e.name||'rejected');});
    else setTimeout(function(){done(fsActive(),'legacy');},0);
  }catch(e){done(false,e&&e.name||'throw');}
}
/** Next reading gesture: re-enter fullscreen if the timer could not (call inside the gesture handler). */
function fsResume(){if(fsPending&&FSW&&!el('reader').classList.contains('hidden')&&el('reader').classList.contains('barsoff'))fsRequest('gesture');}
function exitFullscreenSafe(){
  const fn=document.exitFullscreen||document.webkitExitFullscreen||document.msExitFullscreen;
  if(fn&&fsActive()){try{const pr=fn.call(document);if(pr&&pr.catch)pr.catch(function(){});}catch(e){}}
}
function armChromeHide(){clearTimeout(chromeTimer);chromeTimer=setTimeout(function(){const r=el('reader');if(!r||r.classList.contains('hidden'))return;if(window.__rqWriter&&__rqWriter.passive)return; /* passive window under the overlay: no relayout / fullscreen */if(!el('sheet').classList.contains('hidden')||!el('panel').classList.contains('hidden'))return;if(selText&&selText())return;if(PG.id!=null||R.slideFrom!=null)return armChromeHide(); /* 21.10: finger still on the page slider (looking through chapters) → keep the bars */concealChrome('timer');},3200);}
/** reading state: hide our bars + (re)enter fullscreen */
function concealChrome(how){
  const r=el('reader');if(!r)return;clearTimeout(chromeTimer);
  if(!r.classList.contains('barsoff')){r.classList.toggle('nobaranim',rqBarsStill());r.classList.add('barsoff');} /* 16.10: bars overlay the text → no relayout */
  fsRequest(how||'tap');
  placeJumpBack();
  armFocusAuto();
}
/** chrome state: show our bars + leave fullscreen — same handler, same frame */
function revealChrome(){if(typeof pgArtSync==='function')requestAnimationFrame(pgArtSync);
  const r=el('reader');if(!r||r.classList.contains('hidden'))return;
  fsPending=false;
  /* 16.10 (Джессика, «как в ReadEra»): fullscreen STAYS while the bars are shown — no status bar popping in, no black
     frame, no Chrome «выйти из полноэкранного режима» toast on every tap. Fullscreen ends when the reader closes (stopChrome). */
  if(r.classList.contains('focus'))setFocus(false); /* panels visible ⇒ never focus */
  if(r.classList.contains('barsoff')){r.classList.toggle('nobaranim',rqBarsStill());r.classList.remove('barsoff');if(lastUp&&Date.now()-lastUp.t<300){chromeShownAt=Date.now();chromeShownXY={x:lastUp.x,y:lastUp.y};}}
  placeJumpBack();setTimeout(placeJumpBack,300); /* again once the bottom bars have slid in */
  armChromeHide();
}
/* 1в: the tap that REVEALS the bars must not also click the button that appears under the finger
   (ghost click: touchend reveals, the synthesized click lands on e.g. «Слушать» in the top-right corner).
   Only THAT click is swallowed: same point as the revealing touch (±12 px), ≤ 450 ms, once. Any other tap
   on the bars — including a fast real tap on ← right after — goes through. */
let chromeShownAt=0,chromeShownXY=null,lastUp=null;
document.addEventListener('pointerup',function(e){lastUp={x:e.clientX,y:e.clientY,t:Date.now()};},true);
document.addEventListener('click',function(e){
  if(!chromeShownAt||!chromeShownXY)return;
  const fresh=Date.now()-chromeShownAt<=450,near=Math.abs(e.clientX-chromeShownXY.x)<=12&&Math.abs(e.clientY-chromeShownXY.y)<=12;
  if(!fresh){chromeShownAt=0;chromeShownXY=null;return;}
  if(!near)return;
  chromeShownAt=0;chromeShownXY=null; /* once */
  const tg=e.target&&e.target.closest&&e.target.closest('#reader .rhead, #reader .rfoot');
  if(tg){e.preventDefault();e.stopPropagation();}
},true);
function showChrome(){revealChrome();}
function hideChrome(){concealChrome('tap');}
/* 16.10: the bars slide in/out over the text (CSS transitions on .barsoff). Off with «Анимации» off or prefers-reduced-motion. */
function rqBarsStill(){return typeof rqStill==='function'&&rqStill();}
function toggleChrome(){const r=el('reader');if(r&&r.classList.contains('barsoff'))revealChrome();else concealChrome('tap');}
function stopChrome(){clearTimeout(chromeTimer);clearTimeout(focusAutoT);hideJumpBack();FSW=false;fsPending=false;const r=el('reader');if(r)r.classList.remove('barsoff','focus');exitFullscreenSafe();}
/* ===== 1б: focus mode (README «Режим фокуса»). Class .focus on #reader on top of .barsoff: no panels, no corner
   number, no day bar, no game counters; only the text and (SET.readCounter) «7 / 10 мин». Accounting is untouched.
   Enter: «Фокус» button (SET.focus 'button') or 10 s of reading without touching the panels ('auto').
   Leave: ONLY a centre tap (it shows the panels); side taps / swipes / corners keep focus. ===== */
let focusAutoT=null;
const FOCUS_AUTO_MS=10000; /* --rq-focus-auto-delay */
function isFocusOn(){const r=el('reader');return !!(r&&r.classList.contains('focus'));}
function setFocus(on){
  const r=el('reader');if(!r)return;
  if(on&&(SET.focus==='off'||r.classList.contains('hidden')))return;
  r.classList.toggle('focus',!!on);
  if(on){clearTimeout(focusAutoT);updFocusCount();concealChrome('tap');}
}
function armFocusAuto(){
  clearTimeout(focusAutoT);
  if(SET.focus!=='auto')return;
  focusAutoT=setTimeout(function(){
    const r=el('reader');if(!r||r.classList.contains('hidden')||!r.classList.contains('barsoff')||r.classList.contains('focus'))return;
    if(window.__rqWriter&&__rqWriter.passive)return;
    if(!el('sheet').classList.contains('hidden')||!el('panel').classList.contains('hidden')||(selText&&selText()))return armFocusAuto();
    setFocus(true);
  },FOCUS_AUTO_MS);
}
/** SET.focus / SET.readCounter → reader classes (called by applySet and the settings screen). */
function applyFocusSet(){
  const r=el('reader');if(!r)return;
  r.classList.toggle('nofocusbtn',SET.focus==='off');
  r.classList.toggle('rcnt',SET.readCounter!==false);
  if(SET.focus==='off'&&r.classList.contains('focus'))r.classList.remove('focus');
  if(SET.focus==='auto')armFocusAuto();else clearTimeout(focusAutoT);
}
/** Reader counter «7 / 10 мин»: the SAME whole minutes as the daily payout (dayMinFloor ← mvpDailyInfo).
 *  Ring = min(1, floor(dayMinutes)/goal). At the goal: check icon, accent text, no toast, no animation. */
function updFocusCount(day,live){
  const c=el('focusCount');if(!c)return;
  if(day==null){const run=!!(__tracker&&__tracker.isRunning&&__tracker.isRunning());live=run?__tracker.snapshot().minutes:0;day=(run&&__tracker.getSessionDay&&__tracker.getSessionDay())||today();}
  const g=goalMin(),m=dayMinFloor(day,live),done=m>=g,p=Math.min(1,m/g);
  const key=m+'/'+g;if(c.dataset.k===key)return;c.dataset.k=key;
  c.classList.toggle('done',done);
  c.setAttribute('aria-label',done?('Цель дня выполнена: '+m+' из '+g+' минут'):('Чтение засчитывается: '+m+' из '+g+' минут'));
  const C=40.84; /* 2π·6.5 */
  const icon=done?'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>'
    :'<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-opacity=".3" stroke-width="2.2"/><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="'+C+'" stroke-dashoffset="'+(C*(1-p)).toFixed(2)+'" transform="rotate(-90 8 8)"/></svg>';
  c.innerHTML=icon+'<span>'+mvpDailyInfo(day,live)+'</span>';
}
el('btnFocus').onclick=function(e){e.stopPropagation();if(typeof fzFocusButton==='function'&&fzFocusButton())return;setFocus(true);}; /* 25.10: with «Помодоро» it starts a round (js/focus.js) */
['.rhead','.rfoot'].forEach(function(s){const n=document.querySelector('#reader '+s);if(n)n.addEventListener('pointerdown',function(){armFocusAuto();},{passive:true});});
let IMM=false; /* legacy name kept for old callers: true ⇔ fullscreen wanted */
function goFullscreen(){FSW=true;IMM=true;fsRequest('open');}
function enterImmersive(){FSW=true;IMM=true;concealChrome('open');}
function exitImmersive(){FSW=false;IMM=false;revealChrome();}
document.addEventListener('fullscreenchange',function(){window.__rqFsLog.push({how:'change',ok:fsActive(),t:Date.now()});if(R.mode==='pdf')pdfOnResize();
  /* 1б: the SYSTEM left fullscreen (Android back / swipe) while we want it → show our panels (no separate «back» step) */
  /* not in a window that lost the writer role (thawed / background tab: mayWrite() demotes it first) — no relayout under the overlay */
  const r=el('reader');if(!fsActive()&&FSW&&r&&!r.classList.contains('hidden')&&r.classList.contains('barsoff')&&document.visibilityState!=='hidden'&&!(window.__rqWriter&&!__rqWriter.mayWrite()))revealChrome();});
function isLightBg(bg){
  const c=String(bg).replace('#','');
  const n=parseInt(c.length===3?c.split('').map(ch=>ch+ch).join(''):c,16);
  return (((n>>16)&255)+((n>>8)&255)+(n&255))>380;
}
function toggleDayNight(){
  const t=activeTheme();
  if(t.skin&&!SET.cBg)SET.theme=skinThemeKey(t.skin,!t.night); /* a skin keeps its own night («Карандашный», shop skins) */
  else SET.theme=isLightBg(SET.cBg||t.bg)?'dark':'sepia';
  SET.cBg=null;SET.cTxt=null;saveSet();applySet();
  {const lt=isLightBg(activeTheme().bg);flashMsg(lt?'Дневной режим':'Ночной режим',{kind:'info',icon:lt?'sun':'moon'});}
}
function addBookmark(){
  if(!R.book)return;
  const arr=(S.marks[R.book.id]=S.marks[R.book.id]||[]);
  const ratio=R.pageCount>1?R.page/(R.pageCount-1):0;
  /* 06.11 (Джессика: «дата закладки дублируется»): второй раз на той же странице закладку не ставим */
  if(arr.some(function(m){return m&&m.page===R.page+1;})){flashMsg('На стр. '+(R.mode==='pdf'?pdfLabel(R.page):(R.page+1))+' закладка уже есть',{kind:'info',icon:'bookmark'});return;}
  arr.push({ratio:ratio,page:R.page+1,date:today()});
  if(typeof diaryAuto==='function')diaryAuto(R.book.id); /* 25.10 «Дневники» */
  save();
  flashMsg('Закладка на стр. '+(R.mode==='pdf'?pdfLabel(R.page):(R.page+1)),{kind:'info',icon:'bookmark'});
}
/* top-right corner tap: bookmark. While read-aloud is on (Джессика 16.10) the bars hide after a few seconds and the finger goes
   to where «Слушать» was — that tap shows the bars (so the pause button can be pressed) instead of dropping a bookmark. */
function cornerTR(){if(ttsOn||speaking){const r=el('reader');if(r&&r.classList.contains('barsoff')){revealChrome();return;}}addBookmark();}
/* toast icons: rqIcon() (js/core-a.js, one Lucide sprite in app.html) */
/* legacy calls without {kind}: game wording ⇒ game */
const RQ_GAME_RE=/XP|🪙|монет|босс|квест|талант|золот|награда|Удача|питом|опыт/i;
/** flashMsg(text, ms) or flashMsg(text, {kind:'game'|'info'|'error', icon, ms}).
 *  In the reader `game` toasts are NEVER shown (focus or not); `info`/`error` are allowed. */
function flashMsg(t,o){
  const opt=(o&&typeof o==='object')?o:{ms:o};
  const kind=opt.kind||(RQ_GAME_RE.test(String(t||''))?'game':'info');
  const inReader=!!(el('reader')&&!el('reader').classList.contains('hidden'));
  if(inReader&&kind==='game')return;
  if(inReader&&kind!=='error'&&el('selpop')&&!el('selpop').classList.contains('hidden')&&!el('selpop').classList.contains('mini'))return; /* audit 19.10 RD-SEL-02: nothing over the selection bar (29.10: the folded bar is out of sight, the side menu's toasts show) */
  const ms=opt.ms;
  document.querySelectorAll('.rq-toast').forEach(function(x){x.remove();}); /* one toast at a time */
  const d=document.createElement('div');
  d.className='rq-toast';
  d.setAttribute('role',kind==='error'?'alert':'status');
  if(opt.icon){d.innerHTML=rqIcon(opt.icon,20)+'<span></span>';d.lastChild.textContent=t;}else d.textContent=t;
  d.style.cssText='position:fixed;top:60px;left:50%;transform:translateX(-50%);background:var(--sheet);color:var(--txt);padding:8px 16px;border-radius:99px;z-index:95;font-size:13px;box-shadow:0 6px 20px rgba(0,0,0,.4)';
  if(inReader){const pg=el('reader').dataset.page;d.classList.add('rd',pg==='night'?'n':'d');if(pg==='night')d.dataset.theme='night';} /* night page → night toast tokens */
  d.onclick=function(){d.remove();};
  document.body.appendChild(d);
  if(!inReader){const nb=typeof rqNavH==='function'?rqNavH():0;d.style.top='auto';d.style.bottom=nb?(nb+12+(el('bnRead')?32:0))+'px':'calc(24px + env(safe-area-inset-bottom))';} /* audit 19.10 LIB-ERR-02: above the bottom bar, never over a title; 20.10: and over the «Читать» bump */
  if(inReader){const rb=el('reader').querySelector('.rbot');if(rb&&!el('reader').classList.contains('barsoff')){const h=window.innerHeight-rb.getBoundingClientRect().top;if(rb.offsetHeight&&h>40&&h<window.innerHeight/2)d.style.setProperty('bottom',Math.round(h+12)+'px','important');}} /* audit 19.10: over the panel, not on it */
  if(d.scrollWidth>d.clientWidth+1)d.classList.add('imp'); /* long text wraps instead of running off the screen */
  if(opt.pass){d.style.pointerEvents='none'; /* 11.11: the selection's hint never takes a touch (it came up under the finger and the release dropped the selection) */
    if(inReader){const H=window.innerHeight,fy=typeof opt.fingerY==='number'?opt.fingerY:H; /* away from the finger and from ‹ ›: at the top; a finger at the top — at the bottom, above ‹ › */
      if(fy>H*0.4){d.style.setProperty('bottom','auto','important');d.style.setProperty('top','calc(56px + env(safe-area-inset-top))','important');}
      else d.style.setProperty('bottom','calc(92px + env(safe-area-inset-bottom))','important');}}
  const dur=ms!=null?ms:(inReader?3000:1600);
  setTimeout(function(){try{d.remove();}catch(e){}},dur);
}

/* audit 19.10 GL-04 / LIB-02: no system dialogs. rqAlert = a toast; rqAsk = a bottom sheet with «Отмена» (focused, Esc, tap outside) and the action.
   rqAsk({t,p,ok,danger}) → Promise<boolean>; with input:'text' a text field → Promise<string|null> (null = «Отмена») */
function rqAlert(t){flashMsg(String(t||''),{ms:4000,kind:/^Не удал|^Не хватает|не поддерж|запрещен/i.test(String(t||''))?'error':'info'});}
function rqAsk(o){return new Promise(function(res){
  let sc=el('rqAskScrim'),d=el('rqAsk');
  if(!d){sc=document.createElement('div');sc.id='rqAskScrim';d=document.createElement('div');d.id='rqAsk';d.setAttribute('role','alertdialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-labelledby','rqAskT');document.body.appendChild(sc);document.body.appendChild(d);}
  const inp=o.input!=null,col=o.color!=null;
  d.innerHTML='<div class="grab" aria-hidden="true"></div><h3 id="rqAskT"></h3><p id="rqAskP"></p>'+(inp?'<textarea id="rqAskIn" rows="3" maxlength="1000" aria-labelledby="rqAskT"></textarea>':'')+(col?hlPickHtml():'')+'<div class="rqaskb"><button type="button" class="ghostbtn" id="rqAskNo">Отмена</button><button type="button" id="rqAskOk"></button></div>';
  el('rqAskT').textContent=o.t||'';el('rqAskP').textContent=o.p||'';el('rqAskP').hidden=!o.p;el('rqAskOk').textContent=o.ok||'Да';el('rqAskOk').className=o.danger?'danger':'cta';
  const kd=function(e){if(e.key==='Escape'){e.preventDefault();e.stopPropagation();done(false);}};
  if(inp)el('rqAskIn').value=String(o.input);
  if(col)hlPickInit(o.color);
  const done=function(v){const tv=inp?(v?el('rqAskIn').value.trim().slice(0,1000):null):col?(v?el('hlPk').dataset.v:null):v;sc.hidden=true;d.hidden=true;document.removeEventListener('keydown',kd,true);res(tv);};
  el('rqAskNo').onclick=function(){done(false);};el('rqAskOk').onclick=function(){done(true);};sc.onclick=function(){done(false);};
  sc.hidden=false;d.hidden=false;document.addEventListener('keydown',kd,true);try{el(inp?'rqAskIn':'rqAskNo').focus({preventScroll:true});}catch(e){}
});}

/* --- выделение текста → цитаты --- */
function selText(){
  const s=window.getSelection&&window.getSelection();
  if(!s||s.isCollapsed)return SQ?SQ.q.text:''; /* 22.10: a tapped saved quote acts as the selection (copy, dictionary, «Объясни») */
  const t=(rqSelWhere(s)==='pdf'?rqSelPlain(s):String(s)).trim(); /* 28.10: a PDF quote is the clean text (its place is q.pdf, not the words) */
  return t.length>2?t:'';
}
/* 28.10 (Джессика: «чтобы система более умно сканировала текст… чтобы можно было корректно копировать»; «там все форматы»).
   The text that leaves the reader (copy, «Копировать», «Объясни», «Перевод») is built from the selection, not from the browser's own
   serialisation: PDF lines joined as the text layer marks them (js/pdf.js pdfReadOrder: a paragraph goes on with a space, a hyphenated
   word is glued, verse lines stay lines, a new stanza = an empty line), line / page numbers left out; a book: one line per paragraph
   and per verse line, an empty line around headings, without the title's «автор · формат» line, soft hyphens, note marks glued to
   words («слово[1]», «слово1»), pictures. A scan's OCR layer: Latin look-alike letters inside Russian words → Cyrillic. */
function rqSelWhere(s){
  if(!s||!s.rangeCount)return '';let n=s.getRangeAt(0).commonAncestorContainer;if(n&&n.nodeType===3)n=n.parentNode;if(!n||!n.closest)return '';
  if(n.closest('.textLayer')||(n.querySelector&&n.querySelector('.textLayer')&&n.closest('#pdfWrap,#pdfScroll')))return 'pdf';
  const c=el('content');return c&&c.contains(n)?'book':'';
}
const RQ_LOOK={a:'а',e:'е',o:'о',p:'р',c:'с',x:'х',y:'у',A:'А',B:'В',E:'Е',K:'К',M:'М',H:'Н',O:'О',P:'Р',C:'С',T:'Т',X:'Х'};
/* 05.11 (Джессика выбрала «старая орфография»): a copy of a pre-1918 text in modern spelling when SET.rm.orth is on. Only a text
   that has old letters (ѣ, і, ѳ, ѵ or ъ ending a word) is touched, so «низко», «благо» and a modern book never change: ѣ→е, і/ѵ→и,
   ѳ→ф, ъ at a word's end dropped, -аго/-яго → -ого/-его (not in names), -ыя → -ые, ея → её, без/воз/из/раз/чрез before a voiceless
   consonant → с. */
const RQ_ORTH_L='а-яёѣіѳѵ',RQ_ORTH_X={благо:1,наго:1,драго:1};
function rqOrth(t){
  t=String(t||'');
  if(!/[ѣѢіІѳѲѵѴ]|[бвгджзклмнпрстфхцчшщБВГДЖЗКЛМНПРСТФХЦЧШЩ][ъЪ](?![а-яёА-ЯЁѣѢіІѳѲѵѴ])/.test(t))return t;
  const W=new RegExp('[А-ЯЁа-яёѢѣІіѲѳѴѵ]+','g');
  return t.replace(W,function(w){
    let x=w.replace(/ѣ/g,'е').replace(/Ѣ/g,'Е').replace(/[іѵ]/g,'и').replace(/[ІѴ]/g,'И').replace(/ѳ/g,'ф').replace(/Ѳ/g,'Ф');
    x=x.replace(/([бвгджзклмнпрстфхцчшщБВГДЖЗКЛМНПРСТФХЦЧШЩ])[ъЪ]$/,'$1');
    const lo=x.toLowerCase(),up=x===x.toUpperCase()&&x.length>1,cap=!up&&x.charAt(0)!==lo.charAt(0);
    let y=lo;
    if(y.length>=5&&!cap&&!RQ_ORTH_X[y])y=y.replace(/аго$/,'ого').replace(/яго$/,'его');
    if(y.length>=5)y=y.replace(/ыя$/,'ые');
    if(y==='ея')y='её';
    y=y.replace(/^(без|воз|из|раз|чрез)(?=[кпстфхцчшщ])/,function(p){return p.slice(0,-1)+'с';});
    if(y===lo)return x;
    return up?y.toUpperCase():cap?y.charAt(0).toUpperCase()+y.slice(1):y;
  });
}
function rqPlainFix(t,ocr,raw){ /* raw (05.11, «Читать текстом»): the book's own text — note marks and the spelling stay */
  t=String(t||'').replace(/\u00AD/g,'').replace(/[\u00A0\u2007\u202F]/g,' ').replace(/[\uFB00-\uFB06]/g,function(c){return c.normalize('NFKC');});
  if(!raw)t=t.replace(/([^\s⁰¹²³⁴⁵⁶⁷⁸⁹])[⁰¹²³⁴⁵⁶⁷⁸⁹]{1,3}/g,'$1').replace(/(\S)[\[{]\d{1,3}[\]}]/g,'$1').replace(/([а-яё»)!?…])\d{1,3}(?=[\s.,;:!?…»)\u2013\u2014-]|$)/gi,'$1');
  if(ocr)t=t.replace(/[A-Za-zА-Яа-яЁё]+/g,function(w){return /[А-Яа-яЁё]/.test(w)&&/[A-Za-z]/.test(w)&&[...w].every(function(c){return /[А-Яа-яЁё]/.test(c)||RQ_LOOK[c];})?[...w].map(function(c){return RQ_LOOK[c]||c;}).join(''):w;});
  if(!raw&&typeof rqRm==='function'&&rqRm().orth)t=rqOrth(t);
  return t.replace(/ *\t */g,'\t').replace(/ +/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim();
}
function rqSelPlain(s){
  s=s||window.getSelection();if(!s||!s.rangeCount||s.isCollapsed)return '';
  const where=rqSelWhere(s);if(!where)return String(s).trim();
  const rg=s.getRangeAt(0);let out='';
  const brk=function(n){if(!out)return;out=out.replace(/ +$/,'');const have=(/\n*$/.exec(out)[0]||'').length;if(have<n)out+='\n'.repeat(n-have);};
  let an=rg.commonAncestorContainer;if(an.nodeType===3)an=an.parentNode;
  const vs0=!!(an&&an.closest&&an.closest('p.rq-vs')),tl0=!!(an&&an.closest&&an.closest('.textLayer'));
  const walk=function(nd,vs,tl){nd.childNodes.forEach(function(c){
    if(c.nodeType===3){if(where==='pdf'&&!tl)return; /* «Прокрутка»: page labels between the pages */
      out+=where==='book'&&!vs?c.nodeValue.replace(/\s*\n\s*/g,' '):c.nodeValue;return;}
    if(c.nodeType!==1)return;const k=c.classList,tg=c.tagName;
    if(k.contains('nc')||k.contains('pdfhls')||k.contains('endOfContent')||k.contains('meta')||k.contains('rq-img')||tg==='STYLE'||tg==='SCRIPT'||tg==='IMG')return;
    if(tg==='BR'){const j=c.dataset.j;if(j==='s')out+=' ';else if(j==='y')out=out.replace(/[-\u2010\u00AD]\s*$/,'');else brk(j==='p'?2:1);return;}
    if(k.contains('textLayer')){brk(1);walk(c,false,true);brk(1);return;}
    if(/^(P|H[1-6]|DIV|LI|BLOCKQUOTE|TR|PRE)$/.test(tg)){const big=/^H/.test(tg)||k.contains('rq-h');brk(big?2:1);walk(c,vs||k.contains('rq-vs'),tl);brk(big?2:1);return;}
    if(tg==='TD'||tg==='TH'){if(out&&!/[\n\t]$/.test(out))out+='\t';walk(c,vs,tl);return;}
    walk(c,vs,tl);});};
  walk(rg.cloneContents(),vs0,tl0);
  return rqPlainFix(out,where==='pdf');
}
/* the system «Копировать» (long press menu, Ctrl+C) gets the same clean text */
document.addEventListener('copy',function(e){
  const s=window.getSelection();if(!s||s.isCollapsed||!rqSelWhere(s)||!e.clipboardData)return;
  const t=rqSelPlain(s);if(!t)return;
  e.clipboardData.setData('text/plain',t);e.preventDefault();
});
function updSelPop(){
  const off=!selText()||el('reader').classList.contains('hidden')||(!!SQ&&!SA.bar); /* 07.11: a tapped quote has the selection's own menu (#selSide), not this bar */
  if(!off&&el('selpop').classList.contains('hidden'))renderSpColors(); /* ring on the last colour */
  el('selpop').classList.toggle('hidden',off);
  el('selpop').classList.toggle('pdf',R&&R.mode==='pdf');
  /* 27.10 (Джессика: «плашку с выбором цветов … сделать в виде маленького кружочка, чтобы она не мешала … при нажатии разворачивается и
     сворачивается»): a new selection shows the bar folded into a circle; the circle opens it, the chevron on it folds it back */
  const g=window.getSelection(),k=g&&!g.isCollapsed?g.anchorNode:null;
  if(k!==SA.key){SA.key=k;if(k)SA.mini=true;}
  selMiniApply();
  if(!off)selPlace();
}
const SA={key:null,mini:true};
function selMiniApply(){const sp=el('selpop'),m=!SQ&&!SA.bar; /* 29.10 (Джессика выбрала «Убрать, всё в меню»): while selecting, the bar is never shown, all is in #selSide (SA.bar: only the tests of the bar's own buttons) */sp.classList.toggle('mini',m);const b=el('spMini');if(b)b.setAttribute('aria-expanded',m?'false':'true');const p=el('ssPen');if(p)p.setAttribute('aria-pressed',m?'false':'true');}
/* 26.10 (Джессика: плашка закрывала строки, куда тянешь ручку): the bar goes to the top of the screen when the moving end of the selection
   is under it; while a handle is being dragged the bar waits until the end stops (selectionchange below) */
function selFwd(s){try{const a=document.createRange();a.setStart(s.anchorNode,s.anchorOffset);return a.comparePoint(s.focusNode,s.focusOffset)>=0;}catch(e){return true;}}
function selPlace(){
  const sp=el('selpop');if(sp.classList.contains('qmode')&&(rqPinOf('quote')||rqFoldOf('quote'))){qbPlace();return;}sp.classList.remove('top');
  const s=window.getSelection();if(!s||s.isCollapsed||!s.rangeCount)return;
  const W=innerWidth,H=innerHeight,rs=[...s.getRangeAt(0).getClientRects()].filter(r=>r.width&&r.right>0&&r.left<W&&r.bottom>0&&r.top<H);if(!rs.length)return;
  const end=selFwd(s)?rs[rs.length-1]:rs[0],b=sp.getBoundingClientRect();
  if(end.bottom>b.top-8&&end.top>b.height+40)sp.classList.add('top');
}
/* 26.10 (Джессика: «плашка с настройками мешает выделять текст»): the reader's bars go away as soon as text is selected in the book */
const SU={a:null,o:0};
function selUx(){
  const s=window.getSelection(),rd=el('reader');if(!rd||rd.classList.contains('hidden')){SU.a=null;return false;}
  if(!s||s.isCollapsed||!s.rangeCount){SU.a=null;if(QED&&!QED.wait)quoteReselectUndo();return false;}
  const n=s.anchorNode,e=n&&(n.nodeType===3?n.parentElement:n);if(!e||!(el('content').contains(e)||e.closest('.textLayer')))return false;
  if(!rd.classList.contains('barsoff')){clearTimeout(chromeTimer);rd.classList.toggle('nobaranim',rqBarsStill());rd.classList.add('barsoff');}
  const f=(s.focusNode.nodeValue||'')+'@'+s.focusOffset,drag=!SM.on&&SU.a===n&&SU.o===s.anchorOffset&&SU.f!==f;SU.a=n;SU.o=s.anchorOffset;SU.f=f;return drag; /* the same start, a new end = a handle is being dragged */
}
let selT=null;
document.addEventListener('selectionchange',()=>{const g=window.getSelection();if(SQ&&g&&!g.isCollapsed)quoteClose();if(selT)clearTimeout(selT);
  const drag=selUx();if(drag&&!el('selpop').classList.contains('mini'))el('selpop').classList.add('hidden');selT=setTimeout(updSelPop,drag?650:200);selEdge();selUi();});
/* 25.10 (Джессика, видео: «когда я хочу выделить текст следующей страницы, у меня начинаются казусы»): in the page modes the selection goes on
   to the next page and keeps what is already selected. The moving end (focus) entering the next page shows that page; the end held at the very
   end of the page (a handle dragged under the last line) turns after a pause; backwards the same at the start of the page. Only a drag turns:
   a fresh selection (a long press on the last word) never does, and after a turn the end must leave the page edge before the next one.
   The strip is one DOM, so the selection itself is never touched — only the page under it moves. */
const SX={t:0,at:0,armed:true,key:null,moved:false,prev:null};
/** non-space characters of #content from a point on, forwards (dir 1) or backwards (dir -1): cb(node, index, rect) → true stops */
function selWalk(n,o,dir,cb){
  const c=el('content'),w=document.createTreeWalker(c,NodeFilter.SHOW_TEXT),rg=document.createRange();
  if(n.nodeType!==3){ /* a point between elements → the text node next to it */
    const p=document.createRange();p.setStart(n,o);let x,t=null;w.currentNode=c;
    while((x=w.nextNode())){if(p.comparePoint(x,0)>=0){if(dir>0)t=x;break;}if(dir<0)t=x;}
    if(!t)return;n=t;o=dir>0?0:t.nodeValue.length;
  }
  w.currentNode=n;
  for(let i=0;n&&i<3000;i++){const v=n.nodeValue;
    for(let k=dir>0?o:o-1;dir>0?k<v.length:k>=0;k+=dir){if(/\s/.test(v[k]))continue;rg.setStart(n,k);rg.setEnd(n,k+1);const r=rg.getClientRects()[0];if(r&&cb(n,k,r))return;}
    n=dir>0?w.nextNode():w.previousNode();if(n)o=dir>0?0:n.nodeValue.length;}
}
/** the hint at the page edge while the end is held there: it turns (scrolls) when the ring is full */
function selHint(d){let h=el('selEdge');if(!h){if(!d)return;h=document.createElement('div');h.id='selEdge';h.setAttribute('aria-hidden','true');h.innerHTML=rqIcon('chevron-right',18);el('reader').appendChild(h);}
  if(d){const v=(typeof PS!=='undefined'&&PS.on?psBox():el('viewer')).getBoundingClientRect();h.style.left=(d>0?v.right-38:v.left+4)+'px';h.style.top=(d>0?v.bottom-40:v.top+6)+'px';}
  h.className=d?(d>0?'next':'prev'):'';}
function selEdge(){
  clearTimeout(SX.t);SX.t=0;selHint(0);
  if(typeof R==='undefined'||!R||!R.book||el('reader').classList.contains('hidden'))return;
  if(SM.on)return; /* 28.10: our own selection is moved by taps and our handles, never by Chrome's */
  const scroll=R.mode==='text'?rqScrollMode():!!(typeof PS!=='undefined'&&PS.on);
  if(R.mode!=='text'&&!scroll)return; /* a PDF page by page: one page's text at a time, nothing to go on to */
  const s=window.getSelection(),c=scroll?(R.mode==='text'?el('viewer'):psBox()):el('content');
  if(!s||s.isCollapsed||!s.rangeCount||!c.contains(s.anchorNode)||!c.contains(s.focusNode)){SX.key=null;SX.prev=null;return;}
  const fwd=selFwd(s),d=fwd?1:-1;
  const key=s.anchorNode,ko=s.anchorOffset,fk=(s.focusNode.nodeValue||'')+'@'+s.focusOffset;
  if(scroll){ /* 26.10: the end held at the bottom (top) edge of the scrolled text → it scrolls on by half a screen and the end follows */
    if(!SX.key||SX.key[0]!==key||SX.key[1]!==ko){SX.key=[key,ko,fk];SX.moved=false;SX.armed=true;return;}
    if(SX.key[2]!==fk){SX.key[2]=fk;SX.moved=true;}if(!SX.moved)return;
    const W=innerWidth,rs=[...s.getRangeAt(0).getClientRects()].filter(r=>r.width&&r.right>0&&r.left<W);if(!rs.length)return;
    const f=fwd?rs[rs.length-1]:rs[0],b=c.getBoundingClientRect(),lh=Math.max(14,f.height);
    const edge=fwd?f.bottom>b.bottom-lh*1.6:f.top<b.top+lh*1.6;
    if(!edge){SX.armed=true;return;}
    if(!SX.armed)return;
    selHint(d);
    SX.t=setTimeout(function(){SX.t=0;const g=window.getSelection();if(!g||g.isCollapsed||!SX.armed)return;selHint(0);SX.armed=false;
      const x=fwd?Math.max(b.left+4,f.right-2):Math.min(b.right-4,f.left+2),y=fwd?f.bottom-lh/2:f.top+lh/2,top0=c.scrollTop;
      c.scrollTop=top0+d*Math.round(c.clientHeight*0.5);if(c.scrollTop===top0)return;
      const r=document.caretRangeFromPoint&&document.caretRangeFromPoint(x,y);if(r&&c.contains(r.startContainer)){try{g.extend(r.startContainer,r.startOffset);}catch(e){}}},800);
    return;
  }
  const v=el('viewer').getBoundingClientRect(),gap=R.step-v.width;
  const pageOf=function(r){return Math.floor((r.left+r.width/2-v.left+gap/2)/R.step);};
  const near=function(n,o,dir){let q=null;selWalk(n,o,dir,function(x,k,r){q=pageOf(r);return true;});return q;};
  const inS=near(s.focusNode,s.focusOffset,-d); /* the page of the selected character at the moving end */
  if(inS==null)return;
  if(!SX.key||SX.key[0]!==key||SX.key[1]!==ko){SX.key=[key,ko,fk];SX.moved=false;SX.armed=true;SX.prev=inS===0?{n:s.focusNode,o:s.focusOffset,d:d}:null;return;} /* a new selection: not a drag */
  if(SX.key[2]!==fk){SX.key[2]=fk;SX.moved=true;}
  if(!SX.moved)return;
  if(inS!==0){
    /* 27.10 (Джессика: «перенос выделения всё ещё максимально неудобный»): the page never turns by itself while selecting — only the arrows ‹ ›
       (selNav below). An end that left this page is Chrome's hit test under the last line of a column (it lands on another page's text,
       the selection jumped) or a drag past the edge: the end goes to the edge of THIS page, on the side it was dragged towards */
    const pd=SX.prev?SX.prev.d:d,from=SX.prev||{n:s.anchorNode,o:s.anchorOffset};let e=null;
    selWalk(from.n,from.o,pd,function(x,k,r){if(pageOf(r)!==0)return true;e={n:x,o:pd>0?k+1:k};return false;});
    e=e||from;try{s.extend(e.n,e.o);}catch(er){}
    return;
  }
  SX.prev={n:s.focusNode,o:s.focusOffset,d:d};
}
/* 27.10 (Джессика, видео): «можно добавить стрелочку … ты перемещался на следующую страницу, но при этом выделение на предыдущих страницах никуда
   не исчезало … нужен какой-нибудь индикатор». While text is selected in the page modes: ‹ › at the bottom corners turn the page and the moving
   end of the selection goes on onto the new page (its first word), so its handle is right there to drag; the chip at the top says where the
   selection began («Выделено со стр. N — всё на месте»), a tap on it shows that page. In a PDF page by page the page's text is replaced on a
   turn, so the part already selected is kept aside (PQ, painted on its page) and saved together with the rest as one quote. */
let PQ=null; /* PDF «Страницы»: {bid, parts:[{p,r,v}], text, want} — the part of a selection on the pages before this one */
function selBook(){const s=window.getSelection(),rd=el('reader');if(!rd||rd.classList.contains('hidden')||!s||s.isCollapsed||!s.rangeCount)return null;
  const n=s.anchorNode,e=n&&(n.nodeType===3?n.parentElement:n);return e&&(el('content').contains(e)||e.closest('.textLayer'))?s:null;}
function selPagesOn(){return typeof R!=='undefined'&&R&&R.book&&(R.mode==='text'?!rqScrollMode():!(typeof PS!=='undefined'&&PS.on));} /* ‹ › stay in the bottom corners (Джессика 29.10); with our own selection a swipe turns too (SM below) */
function selNavEl(){let n=el('selNav');if(n)return n;n=document.createElement('div');n.id='selNav';n.hidden=true;
  n.innerHTML='<button type="button" id="selPrev" aria-label="Предыдущая страница, выделение сохранится">'+rqIcon('chevron-left',22)+'</button>'+
    '<button type="button" id="selNext" aria-label="Следующая страница, выделение продолжится">'+rqIcon('chevron-right',22)+'</button>'+
    '<div id="selFrom" role="status" aria-live="polite"><button type="button" id="selFromGo"></button><button type="button" id="selFromX" aria-label="Отменить выделение на прошлых страницах">'+rqIcon('x',16)+'</button></div>';
  el('reader').appendChild(n);
  el('selPrev').onclick=function(){selTurn(-1);};el('selNext').onclick=function(){selTurn(1);};
  el('selFromGo').onclick=function(){const g=+this.dataset.p;if(g>=0&&g!==R.page)goPage(g,true);setTimeout(selUi,60);};
  el('selFromX').onclick=function(){PQ=null;pdfHlRefresh();selUi();};
  return n;}
/** page of a client rect in a text book (the strip's columns) */
function selPageAt(r){const v=el('viewer').getBoundingClientRect(),gap=R.step-v.width;return R.page+Math.floor((r.left+r.width/2-v.left+gap/2)/R.step);}
function selUi(){
  const s=selBook(),pq=PQ&&R&&R.book&&PQ.bid===R.book.id?PQ:null;
  const on=selPagesOn()&&(s||(pq&&R.mode==='pdf'));
  const n=el('selNav');if(!on){if(n)n.hidden=true;ssUpd();return;}
  selNavEl().hidden=false;
  el('selPrev').disabled=R.page<=0;el('selNext').disabled=R.page>=R.pageCount-1;
  let from=-1;
  if(R.mode==='pdf'){if(pq)from=pq.parts[0].p;}
  else if(s){let r=null;selWalk(s.anchorNode,s.anchorOffset,selFwd(s)?1:-1,function(x,k,q){r=q;return true;});if(r)from=selPageAt(r);} /* the fixed end: where the selection began */
  const f=el('selFrom'),show=from>=0&&from!==R.page;f.hidden=!show;
  if(show){const lab=R.mode==='pdf'&&typeof pdfLabel==='function'?pdfLabel(from):String(from+1);
    el('selFromGo').dataset.p=from;el('selFromGo').innerHTML=rqIcon('layers',16)+'<span>Выделено со стр. '+esc(lab)+' — всё на месте</span>';
    el('selFromX').hidden=!(R.mode==='pdf'&&pq);}
  selNavDodge(s);ssUpd();
}
/* 28.10 (ревизия чтения, баг 10): ‹ › в нижних углах закрывали конец выделения на последней строке. Если под кнопкой выделенный текст,
   обе кнопки поднимаются выше него (ищем снизу вверх первое место, где в их колонках нет выделения). */
function selNavDodge(s){
  const n=el('selNav');if(!n)return;n.style.removeProperty('--sel-up');if(!s||!s.rangeCount)return;
  const W=innerWidth,H=innerHeight,rs=[...s.getRangeAt(0).getClientRects()].filter(r=>r.width&&r.height&&r.bottom>0&&r.top<H&&r.right>0&&r.left<W);if(!rs.length)return;
  const a=el('selPrev').getBoundingClientRect(),b=el('selNext').getBoundingClientRect(),sz=a.height||48,pad=6;
  const hit=function(bot){const t=H-bot-sz-pad,u=H-bot+pad;return rs.some(r=>r.top<u&&r.bottom>t&&((r.left<a.right+pad&&r.right>a.left-pad)||(r.left<b.right+pad&&r.right>b.left-pad)));};
  let bot=H-a.bottom;if(!hit(bot))return;
  while(bot<H*0.7&&hit(bot))bot+=8;
  if(!hit(bot))n.style.setProperty('--sel-up',Math.round(bot)+'px');
}
/* 29.10 (Джессика, скрин ReadEra: «некоторые настройки … компактно умещались в боковое меню слева, когда я выделяю текст»; внизу карандаш
   налезал на плашку «Выделено со стр. N», рядом ‹ ›. Потом: «боковое меню закрывает сам текст … перемещать то влево, то вправо … более
   прозрачным»): while text is selected the pencil, the chip and «Снять» live in one narrow half-transparent menu at a screen edge
   (‹ › stay in the bottom corners: Джессика 29.10 «эти стрелки можно убрать из бокового меню, оставив там где они были раньше»).
   A new selection shows only its tab; the grip (or the tab itself) drags it along the edge and across to the other side, it sticks to the
   nearer edge, the place is remembered (SET.selSide). The chip #selFrom and the circle #spMini stay the state behind it, out of sight. */
const SS={open:false,on:false,drag:null,moved:false};
/* 04.11 (Джессика прислала плашку с цветами сверху и значками снизу: «может сделаем боковое меню таким? Сделаем возможность выбирать в
   настройках виды бокового меню. Можно сделать ещё 3 варианта»): one menu, five looks (SET.selLook, «Чтение → Меню выделения»):
   side = the column at an edge (as before), bar = a card at the bottom, colours on top and icons under them (as on her picture),
   bubble = a small row right next to the selected words, dock = one row across the screen above ‹ ›, big = the card with captions.
   The same buttons and branches in all of them, only the CSS (#selSide[data-look]) and the place (ssPlace) differ. */
/* 10.11 (Джессика: «убери полосу снизу и с подписями … по сути, бесполезная»): three looks left; a saved «Полоса снизу» / «С подписями»
   shows as «Плашка» (also one row at the bottom). Their CSS stays unused. */
const SS_LOOKS=[['side','Сбоку'],['bar','Плашка'],['bubble','У текста']];
function ssLook(){const v=SET.selLook;if(v==='dock'||v==='big')return 'bar';return SS_LOOKS.some(function(x){return x[0]===v;})?v:'side';}
function ssPos(){const p=SET.selSide||{};return {s:p.s==='R'?'R':'L',y:typeof p.y==='number'?Math.min(.95,Math.max(.05,p.y)):.62};}
function ssEl(){let n=el('selSide');if(n)return n;n=document.createElement('div');n.id='selSide';n.hidden=true;
  const L=function(t){return '<span class="ssL" aria-hidden="true">'+t+'</span>';}; /* a caption: only in the look «С подписями» */
  const b=function(id,ic,lab,cap){return '<button type="button" id="'+id+'" aria-label="'+lab+'" title="'+lab+'">'+rqIcon(ic,21)+L(cap||lab)+'</button>';};
  n.innerHTML='<button type="button" id="ssTab" aria-label="Меню выделения" aria-expanded="false"><span class="ssChev"></span><i aria-hidden="true"></i><b id="ssN" hidden></b></button>'+
    '<div id="ssRail" role="toolbar" aria-orientation="vertical" aria-label="Выделение"><button type="button" id="ssGrip" aria-label="Свернуть меню, потянуть — перетащить" title="Свернуть / перетащить"><span class="ssChev"></span></button>'+
    '<button type="button" id="ssCol" aria-label="Цвета" title="Цвета" aria-haspopup="true" aria-expanded="false"><i aria-hidden="true"></i>'+L('Цвета')+'</button>'+
    b('ssNote','pencil','Заметка')+b('ssCopy','copy','Копировать')+b('ssDict','languages','Перевести','Перевод')+b('ssAI','sparkles','Объясни')+b('ssAsk','clipboard','Вопрос для ИИ — скопировать','Вопрос')+
    '<button type="button" id="ssMore" aria-label="Действия" title="Действия" aria-haspopup="menu" aria-expanded="false">'+rqIcon('ellipsis-vertical',21)+L('Ещё')+'</button>'+
    '<button type="button" id="ssView" aria-label="Вид меню" title="Вид меню" aria-haspopup="menu" aria-expanded="false">'+rqIcon('menu',21)+L('Вид')+'</button><hr>'+
    '<button type="button" id="ssFrom">'+rqIcon('layers',21)+'<s id="ssFromN" aria-hidden="true"></s>'+L('Начало')+'</button>'+b('ssX','x','Снять выделение','Снять')+'<hr>'+
    '<div id="ssCnt" role="button" tabindex="0"></div>'+
    '<button type="button" id="ssFold" aria-label="Свернуть меню" title="Свернуть"><span class="ssChev"></span></button></div>'+
    '<div id="ssMove" aria-hidden="true"><i></i></div><div id="ssMenu" role="menu" aria-label="Действия" hidden></div><div id="ssColBox" role="group" aria-label="Цвет цитаты" hidden></div>';
  el('reader').appendChild(n);
  n.addEventListener('mousedown',function(e){e.preventDefault();}); /* a click here never takes the selection away */
  const tap=function(f){return function(){if(SS.moved){SS.moved=false;return;}f();};};
  el('ssTab').onclick=tap(function(){SS.open=true;ssUpd();});
  el('ssFold').onclick=function(){SS.open=false;ssUpd();};
  el('ssGrip').onclick=tap(function(){SS.open=false;ssUpd();}); /* 04.11 (Джессика: «боковое меню … чуть более компактным»): the grip folds it too, no own row for «Свернуть» */
  if(typeof stBind==='function')stBind(); /* 29.10 the tools: js/sel-tools.js */
  el('ssView').onclick=function(){const open=!!el('ssMenu').querySelector('[data-look]')&&!el('ssMenu').hidden;if(typeof stCol==='function')stCol(false);if(typeof stMenu==='function')stMenu(false);this.setAttribute('aria-expanded','false');if(!open)ssLooksMenu();};
  el('ssMenu').addEventListener('click',function(e){const b=e.target.closest&&e.target.closest('button[data-look]');if(!b)return;e.stopPropagation();ssLookSet(b.dataset.look);});
  el('ssFrom').onclick=function(){if(el('selFromGo'))el('selFromGo').click();};
  el('ssX').onclick=function(){if(SQ&&window.getSelection().isCollapsed){quoteClose();el('selpop').classList.add('hidden');return;}if(PQ){PQ=null;pdfHlRefresh();}window.getSelection().removeAllRanges();selUi();};
  ['ssTab','ssGrip'].forEach(function(id){const h=el(id);
    h.addEventListener('pointerdown',function(e){if(ssLook()!=='side')return;const r=n.getBoundingClientRect();SS.drag={x:e.clientX,y:e.clientY,dx:e.clientX-r.left,dy:e.clientY-r.top,go:false};SS.moved=false;try{h.setPointerCapture(e.pointerId);}catch(er){}});
    h.addEventListener('pointermove',function(e){const d=SS.drag;if(!d)return;
      if(!d.go&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<8)return;d.go=true;n.classList.add('drag');
      n.style.left=Math.round(e.clientX-d.dx)+'px';n.style.right='auto';n.style.top=Math.round(e.clientY-d.dy)+'px';});
    const up=function(){const d=SS.drag;SS.drag=null;if(!d||!d.go)return;SS.moved=true;setTimeout(function(){SS.moved=false;},400);
      const r=n.getBoundingClientRect();n.classList.remove('drag');n.style.left=n.style.right='';
      SET.selSide={s:r.left+r.width/2<innerWidth/2?'L':'R',y:Math.round((r.top+r.height/2)/innerHeight*1000)/1000};saveSet();ssPlace();};
    h.addEventListener('pointerup',up);h.addEventListener('pointercancel',up);});
  ssMoveBind(n);
  return n;}
/* 05.11 (Джессика: «плашку … с цветами и прочими настройками можно было перемещать пальцем по экрану … намного удобнее, чем если плашка
   будет скакать то вниз, то вверх»): in the looks «Плашка», «У текста», «Полоса снизу», «С подписями» the menu is dragged by a finger from
   anywhere on it (a button under the finger is not pressed then) and stays where it was put, for this look (SET.selPin[look] = {x,y}: 0…1 of
   the free room); it no longer jumps up and down after the selection. A double tap on the strip on its top edge (#ssMove) gives the place back. */
function ssPin(){return rqPinOf(ssLook());}
function ssMoveBind(n){
  rqMoveBind(n,{key:function(){return ssLook();},can:function(e){return ssLook()!=='side'&&!(e.target.closest&&e.target.closest('#ssMenu'));},lockX:function(){return ssLook()==='dock';},
    place:ssPlace,flag:function(){SS.moved=true;setTimeout(function(){SS.moved=false;},400);}});
  let t0=0;el('ssMove').addEventListener('pointerup',function(){const t=Date.now();if(t-t0<350&&!SS.moved&&ssPin()){t0=0;const a=Object.assign({},SET.selPin);delete a[ssLook()];SET.selPin=a;saveSet();ssPlace();return;}t0=t;});
}
/* 06.11 (Джессика: «плашку с цветами … можно было сворачивать в боковое меню, если прижать её влево или вправо, или вверх, или вниз»):
   a menu dragged by a finger (the selection menu, not «Сбоку»; the bar of a tapped saved quote) stays where it is put (SET.selPin[key]);
   let go with the finger at an edge of the screen, it folds into a small round tab at that edge (SET.selFold[key] = {e:'L'|'R'|'T'|'B', p:0…1});
   a tap on the tab opens it again by that edge; the tab itself can be dragged along / to another edge, or off the edge to open there. */
const FOLD_EDGE=30;
function rqPinOf(k){const a=SET.selPin,p=a&&a[k];return p&&typeof p.x==='number'&&typeof p.y==='number'?p:null;}
function rqFoldOf(k){const a=SET.selFold,f=a&&a[k];return f&&/^[LRTB]$/.test(f.e)&&typeof f.p==='number'?f:null;}
function rqFoldSet(k,f){SET.selFold=Object.assign({},SET.selFold||{});if(f)SET.selFold[k]=f;else delete SET.selFold[k];saveSet();}
function rqFoldTab(n,k,place){let t=n.querySelector(':scope > .foldTab');if(t)return t;t=document.createElement('button');t.type='button';t.className='foldTab';
  t.setAttribute('aria-label','Развернуть меню');t.title='Развернуть';t.innerHTML=rqIcon('highlighter',20);n.appendChild(t);
  t.addEventListener('click',function(e){e.stopPropagation();if(n._moved)return;const f=rqFoldOf(k);rqFoldSet(k,null);
    if(f){SET.selPin=Object.assign({},SET.selPin||{});SET.selPin[k]=f.e==='L'?{x:0,y:f.p}:f.e==='R'?{x:1,y:f.p}:f.e==='T'?{x:f.p,y:0}:{x:f.p,y:1};saveSet();}place();});
  return t;}
/** a folded menu: only its tab, at its edge (true) */
function rqFoldPlace(n,k,place){const f=rqFoldOf(k);n.classList.toggle('folded',!!f);if(!f){delete n.dataset.fold;return false;}rqFoldTab(n,k,place);
  const W=innerWidth,H=innerHeight,sz=46;n.classList.add('pinned');n.classList.remove('attop','top');n.style.right='auto';n.style.bottom='auto';n.dataset.fold=f.e;
  let x,y;if(f.e==='L'||f.e==='R'){x=f.e==='L'?2:W-sz-2;y=Math.max(8,Math.min(H-sz-8,f.p*H-sz/2));}else{y=f.e==='T'?8:H-sz-8;x=Math.max(8,Math.min(W-sz-8,f.p*W-sz/2));}
  n.style.left=Math.round(x)+'px';n.style.top=Math.round(y)+'px';return true;}
/** put a menu where its key says: folded tab, a place by a finger, or nothing (its own CSS place); true = placed here */
function rqPinPlace(n,k,place,lockX){if(rqFoldPlace(n,k,place||function(){}))return true;const pin=rqPinOf(k);n.classList.toggle('pinned',!!pin);if(!pin)return false;
  n.classList.remove('attop','top');n.style.bottom='auto';n.style.right='';if(!lockX)n.style.left='0px';n.style.top='0px';
  const r=n.getBoundingClientRect(),W=innerWidth,H=innerHeight;if(!lockX)n.style.left=Math.round(Math.max(0,W-r.width)*pin.x)+'px';else n.style.left='';n.style.top=Math.round(Math.max(0,H-r.height)*pin.y)+'px';return true;}
function rqMoveBind(n,o){let d=null;
  n.addEventListener('pointerdown',function(e){if((e.pointerType==='mouse'&&e.button)||!o.can(e))return;
    const r=n.getBoundingClientRect();d={id:e.pointerId,x:e.clientX,y:e.clientY,dx:e.clientX-r.left,dy:e.clientY-r.top,w:r.width,h:r.height,go:false};});
  n.addEventListener('pointermove',function(e){if(!d||e.pointerId!==d.id)return;
    if(!d.go){if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<10)return;d.go=true;try{n.setPointerCapture(e.pointerId);}catch(er){}n.classList.add('drag','pinned');n.classList.remove('attop','top');n.style.bottom='auto';n.style.right='auto';}
    const W=innerWidth,H=innerHeight,lk=!n.classList.contains('folded')&&o.lockX&&o.lockX(),x=Math.max(0,Math.min(W-d.w,e.clientX-d.dx)),y=Math.max(0,Math.min(H-d.h,e.clientY-d.dy));
    if(!lk)n.style.left=Math.round(x)+'px';n.style.top=Math.round(y)+'px';
    n.classList.toggle('foldnear',!!rqEdgeAt(e.clientX,e.clientY));});
  const up=function(e){if(!d||e.pointerId!==d.id)return;const g=d;d=null;if(!g.go)return;n.classList.remove('drag','foldnear');
    n._moved=true;setTimeout(function(){n._moved=false;},400);if(o.flag)o.flag();const k=o.key();
    const ed=e.type==='pointerup'?rqEdgeAt(e.clientX,e.clientY):'';
    if(ed){rqFoldSet(k,{e:ed,p:Math.round(Math.max(0,Math.min(1,ed==='L'||ed==='R'?e.clientY/innerHeight:e.clientX/innerWidth))*1000)/1000});o.place();return;} /* let go at an edge: folds there */
    if(rqFoldOf(k))rqFoldSet(k,null); /* the tab dragged off the edge: opens where it is */
    const r=n.getBoundingClientRect(),W=innerWidth,H=innerHeight,q=function(v){return Math.round(Math.max(0,Math.min(1,v))*1000)/1000;};
    SET.selPin=Object.assign({},SET.selPin||{});SET.selPin[k]={x:q(W>g.w?r.left/(W-g.w):.5),y:q(H>g.h?r.top/(H-g.h):.5)};saveSet();o.place();};
  n.addEventListener('pointerup',up);n.addEventListener('pointercancel',up);
  ['touchstart','touchmove','touchend'].forEach(function(t){n.addEventListener(t,function(e){if(o.can(e))e.stopPropagation();},{passive:true});}); /* the bar sits in #viewer: its drag is not a page swipe / long press */
  n.addEventListener('click',function(e){if(n._moved){e.stopPropagation();e.preventDefault();}},true); /* the end of a drag is not a tap on a button */
}
function rqEdgeAt(x,y){const W=innerWidth,H=innerHeight;return x<FOLD_EDGE?'L':x>W-FOLD_EDGE?'R':y<FOLD_EDGE+16?'T':y>H-FOLD_EDGE-16?'B':'';}
/* the bar of a tapped saved quote (#selpop.qmode): the same moving and folding, key 'quote' */
function qbPlace(){const n=el('selpop');if(!n)return;if(rqPinPlace(n,'quote',qbPlace))return;n.style.left=n.style.top=n.style.bottom=n.style.right='';}
(function(){const n=el('selpop');if(!n)return;rqMoveBind(n,{key:function(){return 'quote';},can:function(){return n.classList.contains('qmode');},place:qbPlace});})();
/* 06.11 (Джессика: «чтобы все эти режимы выделения … между ними можно было переключаться в прямом режиме, не заходя постоянно в настройки»):
   «Вид» in the menu itself lists the five looks; a tap switches at once (the same SET.selLook as «Чтение → Меню выделения»), the selection stays */
function ssLooksMenu(anchor){const m=el('ssMenu'),b=anchor||el('ssView'),cur=ssLook();if(!m||!b)return;
  m.innerHTML=SS_LOOKS.map(function(l){const on=l[0]===cur;return '<button type="button" role="menuitemradio" aria-checked="'+on+'" data-look="'+l[0]+'">'+(on?rqIcon('check',18):'<span class="ic" style="display:inline-block;width:18px"></span>')+'<span>'+esc(l[1])+'</span></button>';}).join('');
  m.classList.remove('tiles'); m.hidden=false;b.setAttribute('aria-expanded','true');if(typeof stBranch==='function')stBranch(m,b);}
function ssLookSet(v){if(!SS_LOOKS.some(function(l){return l[0]===v;}))return;const m=el('ssMenu');if(m)m.hidden=true;const b=el('ssView');if(b)b.setAttribute('aria-expanded','false');
  SET.selLook=v;saveSet();SS.open=true;if(typeof stCol==='function')stCol(false); /* the card's colour row would stay over the new look's buttons */ssUpd();} /* no toast: it would lie over the menu that has just moved there */
/** the menu at its edge, its middle at the remembered height, whole on screen; the other looks: see ssPlaceLook */
function ssPlace(){const n=el('selSide');if(!n||n.hidden||SS.drag||n.classList.contains('drag'))return;const p=ssPos();n.dataset.side=p.s;
  if(ssLook()!=='side'){ssPlaceLook(n);return;}
  n.style.left=n.style.right='';n.style.bottom='';n.classList.remove('attop','pinned','folded');
  const ch=rqIcon(p.s==='L'?'chevron-right':'chevron-left',18),cf=rqIcon(p.s==='L'?'chevron-left':'chevron-right',21);
  n.querySelector('#ssTab .ssChev').innerHTML=ch;n.querySelector('#ssFold .ssChev').innerHTML=cf;n.querySelector('#ssGrip .ssChev').innerHTML=rqIcon(p.s==='L'?'chevron-left':'chevron-right',16);
  const h=n.getBoundingClientRect().height||64,H=innerHeight,top=Math.max(8,Math.min(H-h-84,p.y*H-h/2)); /* above ‹ › in the bottom corners */n.style.top=Math.round(top)+'px';}
/** the selected words on screen (the moving end last) */
function ssSelRects(){const s=window.getSelection(),W=innerWidth,H=innerHeight;
  if((!s||s.isCollapsed||!s.rangeCount)&&SQ){const v=function(r){return r.width&&r.right>0&&r.left<W&&r.bottom>0&&r.top<H;}; /* 07.11: a tapped quote — its marks */
    const ms=SQ.ms&&SQ.ms.length?SQ.ms.filter(function(m){return m.isConnected;}):[...document.querySelectorAll('.pdfhls i.qon')];
    return ms.reduce(function(a,m){return a.concat([...m.getClientRects()].filter(v));},[]);}
  if(!s||s.isCollapsed||!s.rangeCount)return [];
  return [...s.getRangeAt(0).getClientRects()].filter(function(r){return r.width&&r.right>0&&r.left<W&&r.bottom>0&&r.top<H;});}
/* the card and the row live at the bottom, above ‹ ›; they go to the top of the screen when the selection's end is under them.
   «У текста»: just above the first selected line, or under the last one when there is no room above */
function ssPlaceLook(n){
  const lk=ssLook(),rs=ssSelRects(),W=innerWidth,H=innerHeight;n.style.right='';
  if(rqFoldPlace(n,lk,ssPlace))return; /* 06.11: folded into a tab at an edge */
  const pin=ssPin();n.classList.toggle('pinned',!!pin);
  if(pin){n.classList.remove('attop');n.style.bottom='auto';if(lk!=='dock')n.style.left='0px';n.style.top='0px'; /* 05.11: put by a finger — stays there (whole on screen) */
    const r=n.getBoundingClientRect();if(lk!=='dock')n.style.left=Math.round(Math.max(0,W-r.width)*pin.x)+'px';else n.style.left='';n.style.top=Math.round(Math.max(0,H-r.height)*pin.y)+'px';return;}
  if(lk==='bubble'){n.classList.remove('attop');n.style.left='0px';n.style.top='0px';
    const r=n.getBoundingClientRect(),w=r.width,h=r.height;let x=(W-w)/2,y=H*.4;
    if(rs.length){const a=rs[0],z=rs[rs.length-1],mid=(Math.min(a.left,z.left)+Math.max(a.right,z.right))/2;x=mid-w/2;
      y=a.top-h-12>=8?a.top-h-12:(z.bottom+12+h<=H-8?z.bottom+12:Math.max(8,(H-h)/2));
      /* 11.11: never on a handle of the selection (after › it lay on the handle and the selection could not be dragged on) */
      const X=Math.max(8,Math.min(W-w-8,x)),hs=[].slice.call(document.querySelectorAll('.smh')).filter(function(q){return !q.hidden;}).map(function(q){return q.getBoundingClientRect();}).filter(function(q){return q.width>0;});
      const hit=function(yy){return hs.some(function(q){return yy<q.bottom+6&&yy+h>q.top-6&&X<q.right+6&&X+w>q.left-6;});};
      if(hs.length&&hit(y)){const tops=hs.map(function(q){return q.top;}),bots=hs.map(function(q){return q.bottom;});
        const cand=[a.top-h-12,z.bottom+12,Math.min.apply(null,tops)-h-10,Math.max.apply(null,bots)+10,Math.min(a.top,Math.min.apply(null,tops))-h-10,Math.max(z.bottom,Math.max.apply(null,bots))+10];
        for(let i=0;i<cand.length;i++)if(cand[i]>=8&&cand[i]+h<=H-8&&!hit(cand[i])){y=cand[i];break;}}}
    n.style.left=Math.round(Math.max(8,Math.min(W-w-8,x)))+'px';n.style.top=Math.round(Math.max(8,Math.min(H-h-8,y)))+'px';return;}
  n.style.left='';n.style.top='';n.classList.remove('attop');
  if(!rs.length)return;const b=n.getBoundingClientRect(),z=rs[rs.length-1];
  if(z.bottom>b.top-8&&z.top>b.height+40)n.classList.add('attop');
}
function ssUpd(){
  const rd=el('reader'),nav=el('selNav'),pg=!!nav&&!nav.hidden,on=!!rd&&!rd.classList.contains('hidden')&&!window.__rqFindOpen&&(!!SQ||!!selBook()||pg);
  if(!on){SS.on=false;SS.open=false;SS.q=null;const n=el('selSide');if(n)n.hidden=true;if(typeof stCol==='function')stCol(false);return;}
  const n=ssEl(),lk=ssLook();if(!SS.on){SS.on=true;SS.open=false;} /* a new selection: only the tab */
  if(SQ!==SS.q){SS.q=SQ;if(SQ)SS.open=true;if(typeof stMenu==='function'){stMenu(false);stCol(false);}} /* 07.11: a tapped quote — the menu open at once, a fresh branch */
  n.classList.toggle('qm',!!SQ);const x=el('ssX');if(x){const l=SQ?'Закрыть':'Снять выделение';x.setAttribute('aria-label',l);x.title=l;const c=x.querySelector('.ssL');if(c)c.textContent=SQ?'Закрыть':'Снять';}
  n.dataset.look=lk;if(lk!=='side')SS.open=true; /* 04.11: the other looks have no tab, they are open at once */
  n.hidden=false;n.classList.toggle('open',SS.open);n.classList.toggle('pgoff',!pg);
  el('ssTab').setAttribute('aria-expanded',SS.open?'true':'false');
  if(!SS.open&&typeof stMenu==='function'){stMenu(false);stCol(false);}
  if(lk==='big'&&typeof stCol==='function'&&el('ssColBox').hidden)stCol(true); /* the colours are always shown on the card (10.11: «Плашка» folds them into a button) */
  const f=el('selFrom'),from=!SQ&&pg&&f&&!f.hidden?+el('selFromGo').dataset.p:-1;
  el('ssFrom').hidden=from<0;const k=el('ssN');k.hidden=from<0;
  if(from>=0){const lab=R.mode==='pdf'&&typeof pdfLabel==='function'?pdfLabel(from):String(from+1);
    el('ssFromN').textContent=lab;el('ssFrom').setAttribute('aria-label','Выделено со стр. '+lab+' — показать');el('ssFrom').title='Начало: стр. '+lab;
    k.textContent=Math.abs(R.page-from)+1;}
  if(typeof stUpd==='function')stUpd();
  ssPlace();
}
function selTurn(d){
  const np=R.page+d;if(np<0||np>=R.pageCount)return;
  if(R.mode==='pdf'){
    const s=selBook();
    if(d>0&&s){const g=pdfSelGeo(),t=selText();
      if(g&&t){if(!PQ||PQ.bid!==R.book.id)PQ={bid:R.book.id,parts:[],text:''};
        [g].concat(g.more||[]).forEach(function(x){PQ.parts.push({p:x.p,r:x.r,v:2});});PQ.text=(PQ.text?PQ.text+' ':'')+t;PQ.want=np;SM.keep=SM.on;} /* 04.11: our selection goes on on the new page */
      s.removeAllRanges();}
    goPage(np,true);setTimeout(selUi,60);return;
  }
  const s=selBook();if(!s){goPage(np,true);return;}
  const fwd=selFwd(s);goPage(np,true);
  if((d>0)!==fwd){setTimeout(selUi,60);return;} /* towards the fixed end: only a look at that page */
  /* the moving end goes onto the new page: to the end of its first word (forward) / the start of its last word (backward) */
  const v=el('viewer').getBoundingClientRect(),gap=R.step-v.width,rel=function(r){return Math.floor((r.left+r.width/2-v.left+gap/2)/R.step);};
  let hit=null;selWalk(s.focusNode,s.focusOffset,d,function(x,k,r){const q=rel(r);if(q===0){hit=[x,k];return true;}return q*d>0;});
  if(hit){const t=hit[0].nodeValue;let k=hit[1];if(d>0){while(k<t.length&&!/\s/.test(t[k]))k++;}else{while(k>0&&!/\s/.test(t[k-1]))k--;}
    SX.prev={n:hit[0],o:k,d:d};try{s.extend(hit[0],k);}catch(e){}}
  setTimeout(selUi,60);
}
/** PDF «Страницы»: the new page is on screen — after a turn with a selection, its first word is selected (the handles are here to drag on) */
function selPdfShown(n){
  if(!PQ||R.mode!=='pdf')return;
  if(PQ.want===n){PQ.want=null;SM.keep=false;const sp=[...el('pdfText').querySelectorAll('span')].find(x=>x.firstChild&&x.firstChild.nodeType===3&&/\S/.test(x.textContent));
    if(sp){const t=sp.firstChild,v=t.nodeValue;let a=0;while(a<v.length&&/\s/.test(v[a]))a++;let z=a;while(z<v.length&&!/\s/.test(v[z]))z++;
      try{window.getSelection().setBaseAndExtent(t,a,t,z);}catch(e){}}}
  setTimeout(selUi,60);
}
/* 28.10 (Джессика, видео: «со стрелочками … сбивается, непонятно, что я скопировал … кнопки быстрого выделения»; выбрала «Все четыре»):
   our own selection in text books instead of Chrome's. A long press on a word starts it (Chrome's own selection, its handles, magnifier and
   «Копировать / Выбрать все» menu never start: selectstart / contextmenu are cancelled); then a tap on any word — on this page or on any page
   after a swipe — is where it ends (before the start — where it begins). Our round handles at both ends move the borders. The selection is the
   page's real Selection (set by code), so the bar, colours, notes, copy and «Объясни» work on it as before. Pages turn by swipe only meanwhile. */
const SM={on:false,lo:null,hi:null,set:false,ptr:'',lp:null,tapAt:0,drag:null,raf:0,prog:false};
/** 04.11 (Джессика: «чтобы можно было тянуть выделение и тапать … тонкие настройки этого процесса»): «Чтение → Выделение текста», SET.rx.sm */
function smCfg(){const x=typeof rqRx==='function'?rqRx():null;return (x&&x.sm)||{lp:'n',tap:false,t2:true,drag:'edge',lpd:true,unit:'word',edge:'off',hand:'n',vib:true,hint:true};}
function smOk(){return typeof R!=='undefined'&&R&&R.book&&(R.mode==='text'||R.mode==='pdf')&&!el('reader').classList.contains('hidden');} /* 04.11 (Джессика: «в тхт и Epub с Fb2 … выделять нужный участок … С PDF так делать нельзя, нужно тянуть»): PDF too */
/** a book's text: the column of a text book or a PDF page's text layer (not the painted quote boxes on it) */
function smInText(n){const e=n&&(n.nodeType===3?n.parentNode:n);if(!e||!e.closest||e.closest('.pdfhls'))return false;return el('content').contains(e)||!!e.closest('#viewer .textLayer');}
function smIn(r){const v=el('viewer').getBoundingClientRect();return r&&r.width>=0&&r.left>=v.left-2&&r.right<=v.right+2&&r.top>=v.top-2&&r.bottom<=v.bottom+2;}
function smCharRect(n,o){if(!n||n.nodeType!==3)return null;const v=n.nodeValue;if(!v.length)return null;const k=Math.max(0,Math.min(v.length-1,o)),r=document.createRange();r.setStart(n,k);r.setEnd(n,k+1);return r.getClientRects()[0]||null;}
/** the text point under a finger, only on the shown page (Chrome's hit test under a column's last line lands on another page) */
function smPt(x,y){
  const r=document.caretRangeFromPoint&&document.caretRangeFromPoint(x,y);if(!r)return null;const n=r.startContainer;
  if(!n||n.nodeType!==3||!smInText(n)||(n.parentNode&&n.parentNode.closest('.meta')))return null;
  const o=r.startOffset,q=smCharRect(n,o)||smCharRect(n,o-1);return q&&smIn(q)?[n,o]:null;
}
const SM_W=/[\p{L}\p{N}'’́-]/u;
function smWord(p){const t=p[0].nodeValue;let a=p[1],z=p[1];
  if(!SM_W.test(t[a]||'')&&SM_W.test(t[a-1]||''))a=z=a-1;
  while(a>0&&SM_W.test(t[a-1]))a--;while(z<t.length&&SM_W.test(t[z]))z++;
  if(a===z){if(a>=t.length||/\s/.test(t[a]||''))return a>=t.length&&a>0?[[p[0],a-1],[p[0],a]]:null;z=a+1;}return [[p[0],a],[p[0],z]];} /* 05.11: a finger right of a paragraph's last line (after its «.») — that last character, not an offset past the text (comparePoint threw, the end stopped) */
function smCmp(a,b){const r=document.createRange();r.setStart(a[0],a[1]);return r.comparePoint(b[0],b[1]);} /* 1: b after a */
/** 05.11: an end of ours on a node that left the page (a PDF page's text layer freed while scrolling) — take the ends of the live selection */
function smSync(){if(!SM.on||!SM.lo||!SM.hi)return false;if(SM.lo[0].isConnected&&SM.hi[0].isConnected)return true;
  const s=window.getSelection();if(!s||s.isCollapsed||!s.rangeCount){smOff();return false;}const rg=s.getRangeAt(0);
  SM.lo=[rg.startContainer,rg.startOffset];SM.hi=[rg.endContainer,rg.endOffset];return true;}
function smApply(){if(!SM.lo||!SM.hi)return;const s=window.getSelection();SM.prog=true;try{s.setBaseAndExtent(SM.lo[0],SM.lo[1],SM.hi[0],SM.hi[1]);}catch(e){}SM.prog=false;smDraw();}
function smStart(lo,hi){el('reader').classList.toggle('smbig',smCfg().hand==='b');SM.on=true;SM.set=false;SM.lo=lo;SM.hi=hi;SA.mini=true;smApply();const c=smCfg();if(c.hint&&(SM.hints=(SM.hints||0)+1)<=3)flashMsg(smHint(c),{kind:'info',icon:'highlighter',pass:true,fingerY:Date.now()-(SM.lpAt||0)<1500&&SM.lpXY?SM.lpXY[1]:null});if(c.vib&&navigator.vibrate)try{navigator.vibrate(12);}catch(e){}smLoop();}
function smHint(c){const a=c.tap?'Нажми на слово, где закончить':'',b=c.drag==='any'?'тяни пальцем по тексту':c.drag==='edge'?'или тяни за край выделения':'',f=c.drag==='any'?'Листать — стрелками внизу':'Листать можно свайпом';
  return ((a?a+(b?', '+b.replace(/^или /,'или '):''):b.replace(/^или /,'').replace(/^./,function(z){return z.toUpperCase();}))||'Двигай кружки на краях')+'. '+f+(c.tap?'':'. Нажатие снимает выделение');} /* 10.11 */
function smOff(){SM.keep=false;if(!SM.on)return;SM.on=false;SM.lo=SM.hi=null;SM.drag=null;cancelAnimationFrame(SM.raf);smLock(false);smDraw();}
function smFromSel(){const s=window.getSelection();if(!s||s.isCollapsed||!s.rangeCount)return false;const rg=s.getRangeAt(0);if(!smInText(rg.commonAncestorContainer))return false;
  SM.lo=[rg.startContainer,rg.startOffset];SM.hi=[rg.endContainer,rg.endOffset];if(!SM.on){SM.on=true;smLoop();}return true;}
/** a tap while selecting: the selection ends at the tapped word (or begins there, when it is before the start) */
function smTap(x,y){
  /* 10.11 (тестер: «если случайно выделить текст, режим выделения не сбрасывается просто нажатием в любую область экрана»): a tap off the text
     (an empty line, under the last line, the margins) clears the selection; with «Нажатие ставит конец» off any tap clears it */
  if(!smSync()){selDone();return;}
  const p=smPt(x,y);if(!p||!smCfg().tap||!smNear(p,x,y)){selDone();return;}const w=smCfg().unit==='char'?[p,[p[0],Math.min(p[0].nodeValue.length,p[1]+1)]]:smWord(p);if(!w)return;
  if(smCmp(SM.lo,w[0])>=0)SM.hi=w[1];else SM.lo=w[0];
  SM.set=true;smApply();setTimeout(updSelPop,30);
}
/** a tap from the reader's tap handlers while selecting — not the click Chrome may send after the long press itself */
/** the tap on a line of the text (Chrome's caret test snaps a tap on an empty place — under the last line, between paragraphs — to the nearest
    text); right of a paragraph's short last line is still that line (05.11: the end goes to the paragraph's end) */
function smNear(p,x,y){const q=smCharRect(p[0],p[1])||smCharRect(p[0],p[1]-1);if(!q)return false;const h=Math.max(12,q.bottom-q.top);
  return y>=q.top-h*0.6&&y<=q.bottom+h*0.6;}
function smTapAt(cx,cy){if(!(Date.now()-(SM.lpAt||0)<900&&SM.lpXY&&Math.abs(cx-SM.lpXY[0])<16&&Math.abs(cy-SM.lpXY[1])<16))smTap(cx,cy);}
/* long press: our timer (Chrome's own long press is cancelled below) */
function smLpStart(e){
  if(e.target&&e.target.closest&&e.target.closest('button,a,input,#selpop,.smh'))return;
  SM.tapAt=Date.now();SM.lpHeld=false;if(!smOk()||e.touches.length!==1){smLpCancel();return;}
  const t=e.touches[0];SM.grab=SM.on&&!SM.drag?smGrabAt(t.clientX,t.clientY):null;if(SM.grab)smLock(true); /* 05.11: a finger on the end in «Прокрутке» drags it, the text does not scroll away under it */
  smLpCancel();SM.lp={x:t.clientX,y:t.clientY,t:setTimeout(function(){const l=SM.lp;SM.lp=null;if(l)smLongAt(l.x,l.y);},SM_LP[smCfg().lp]||460)};
}
const SM_LP={f:300,n:460,s:700};
/** a finger put down while selecting: which end it will drag if it moves («За край выделения»: only near an end; «С любого места»: anywhere on the text) */
function smGrabAt(x,y){const c=smCfg();if(c.drag==='off'||!smSync())return null;
  const a=smCharRect(SM.lo[0],SM.lo[1]),b=smCharRect(SM.hi[0],SM.hi[1]-1),R0=c.hand==='b'?56:44;
  const da=a&&smIn(a)?Math.hypot(x-a.left,y-(a.top+a.bottom)/2):1e9,db=b&&smIn(b)?Math.hypot(x-b.right,y-(b.top+b.bottom)/2):1e9;
  if(Math.min(da,db)<=R0)return {x:x,y:y,end:db<=da?'hi':'lo',dy:0};
  if(c.drag!=='any'||(R.mode==='pdf'?(typeof PS!=='undefined'&&PS.on):(typeof rqScrollMode==='function'&&rqScrollMode())))return null; /* in «Прокрутке» a finger on the text scrolls */
  const p=smPt(x,y);if(!p)return null;
  const end=smCmp(SM.hi,p)>0?'hi':smCmp(p,SM.lo)>0?'lo':(db<=da?'hi':'lo');return {x:x,y:y,end:end,dy:22};}
function smLpCancel(){if(SM.lp){clearTimeout(SM.lp.t);SM.lp=null;}}
function smLongAt(x,y){const p=smPt(x,y);if(!p)return;const w=smWord(p);if(!w)return;SM.lpAt=Date.now();SM.lpXY=[x,y];SM.lpHeld=true;SM.fdy=null;SM.grab=null;smLock(true);quoteClose();smStart(w[0],w[1]);setTimeout(updSelPop,30);}
el('viewer').addEventListener('touchstart',smLpStart,{passive:true});
el('viewer').addEventListener('touchmove',function(e){
  /* 04.11: the finger that made the long press, moved on without lifting, drags the end of the selection (no swipe, no scroll meanwhile);
     a finger put on an end of the selection (or anywhere, by the setting) and moved drags that end. Capture: before the page's swipe sees it. */
  const t=e.touches[0];
  if(SM.on&&e.touches.length===1&&!SM.lpHeld&&SM.grab&&t&&Math.hypot(t.clientX-SM.grab.x,t.clientY-SM.grab.y)>6){SM.lpHeld=true;SM.drag=SM.grab.end;SM.fdy=SM.grab.dy;SM.grab=null;smLpCancel();}
  if(SM.lpHeld&&SM.on&&e.touches.length===1){if(e.cancelable)e.preventDefault();e.stopPropagation();if(!smCfg().lpd&&SM.fdy==null)return;if(!SM.drag)SM.drag='hi';smLock(true);smFinger(t.clientX,t.clientY,SM.fdy!=null?SM.fdy:22);smEdgeAt(t.clientX);return;}
  const l=SM.lp;if(!l)return;if(!t||Math.abs(t.clientX-l.x)>10||Math.abs(t.clientY-l.y)>10)smLpCancel();},{passive:false,capture:true});
el('viewer').addEventListener('touchend',function(e){SM.grab=null;if(!e.touches.length)smLock(false);if(SM.lpHeld&&!e.touches.length){if(SM.drag)SM.tapAt=0; /* a drag is not a tap: «Снять» right after it clears */SM.drag=null;SM.fdy=null;smEdgeOff();setTimeout(updSelPop,30);}},{passive:true});
/* «Листать у края»: a dragging finger held at the left / right edge turns the page, the selection goes on there */
function smEdgeOff(){if(SM.edge){clearTimeout(SM.edge.t);SM.edge=null;}}
function smEdgeAt(x){const c=smCfg();if(c.edge==='off'){smEdgeOff();return;}const v=el('viewer').getBoundingClientRect(),d=x<v.left+28?-1:x>v.right-28?1:0;
  if(!d||(d<0&&R.mode==='pdf')){smEdgeOff();return;} /* a PDF selection goes on forward only */if(SM.edge&&SM.edge.d===d)return;smEdgeOff();
  SM.edge={d:d,t:setTimeout(function rep(){if(!SM.edge||!SM.on)return;const dr=SM.drag;try{selTurn(d);}catch(e){}SM.drag=dr;SM.edge.t=setTimeout(rep,(c.edge==='f'?600:1000)+400);},c.edge==='f'?600:1000)};}
el('viewer').addEventListener('touchend',smLpCancel,{passive:true});
el('viewer').addEventListener('touchcancel',function(){smLpCancel();smLock(false);SM.drag=null;},{passive:true});
document.addEventListener('pointerdown',function(e){SM.ptr=e.pointerType||'';},true);
/* Chrome's own selection by touch never starts in the book text (a mouse still selects as usual) */
document.addEventListener('selectstart',function(e){
  if(SM.prog||SM.ptr==='mouse'||!smOk())return;const t=e.target,n=t&&(t.nodeType===3?t.parentNode:t);
  if(n&&smInText(n))e.preventDefault();
},true);
el('viewer').addEventListener('contextmenu',function(e){
  if(!smOk()||SM.ptr==='mouse')return;e.preventDefault();
  if(SM.lp){const l=SM.lp;smLpCancel();smLongAt(l.x,l.y);} /* Chrome's long press came first */
});
/* a tap on the text must not clear the selection while selecting (the tap moves its end instead) */
el('viewer').addEventListener('mousedown',function(e){if(SM.on&&SM.ptr!=='mouse')e.preventDefault();},true);
/* round handles at both ends: dragged, they move that border */
function smH(id){let h=el(id);if(h)return h;h=document.createElement('div');h.id=id;h.className='smh';h.setAttribute('aria-hidden','true');h.innerHTML='<i></i>';el('reader').appendChild(h);
  h.addEventListener('touchstart',function(e){e.stopPropagation();if(e.cancelable)e.preventDefault();if(!SM.on&&!quoteReselect())return;SM.drag=id==='smLo'?'lo':'hi';smLock(true);h.classList.add('on');},{passive:false});
  h.addEventListener('touchmove',function(e){if(!SM.drag)return;e.stopPropagation();if(e.cancelable)e.preventDefault();const t=e.touches[0];smFinger(t.clientX,t.clientY,0);},{passive:false});
  const end=function(e){e.stopPropagation();SM.drag=null;smLock(false);h.classList.remove('on');setTimeout(updSelPop,30);};
  h.addEventListener('touchend',end);h.addEventListener('touchcancel',end);
  h.addEventListener('mousedown',function(e){e.preventDefault();e.stopPropagation();if(!SM.on&&!quoteReselect())return;SM.drag=id==='smLo'?'lo':'hi';
    const mv=function(ev){smFinger(ev.clientX,ev.clientY,0);},up=function(){SM.drag=null;smAutoOff();document.removeEventListener('mousemove',mv);document.removeEventListener('mouseup',up);setTimeout(updSelPop,30);};
    document.addEventListener('mousemove',mv);document.addEventListener('mouseup',up);});
  return h;}
/* 05.11 (Джессика, видео: «когда я хочу продолжить выделение во время режима прокрутки, оно останавливается»): in «Прокрутке» (text and PDF)
   a finger dragging an end never scrolls the text under it (a scroll Chrome had already begun — a fling, a few pixels before our touchmove —
   took the gesture and the end stood still), and held near the top / bottom edge it scrolls the text on, the end following the finger. */
function smScroller(){if(typeof R==='undefined'||!R||!R.book)return null;if(R.mode==='text')return rqScrollMode()?el('viewer'):null;return R.mode==='pdf'&&typeof PS!=='undefined'&&PS.on?psBox():null;}
function smLock(on){const rd=el('reader');if(!rd)return;const v=!!on&&!!smScroller();if(rd.classList.contains('smlock')!==v)rd.classList.toggle('smlock',v);if(!v){smAutoOff();SM.fy=null;}}
/** a dragging finger at x,y; off: how far below the finger the end goes (smDragTo looks 22px above its point) */
function smFinger(x,y,off){SM.fx=x;SM.fy=y;SM.fo=off||0;smDragTo(x,y+SM.fo);smAuto();}
function smAutoOff(){if(SM.as){cancelAnimationFrame(SM.as);SM.as=0;}}
const SM_AZ=72; /* px from the top / bottom edge where the text scrolls by itself */
function smAuto(){if(SM.as)return;const f=function(){SM.as=0;const c=smScroller();if(!c||!SM.on||!SM.drag||SM.fy==null)return;
    const b=c.getBoundingClientRect(),y=SM.fy;let d=0;
    if(y>b.bottom-SM_AZ)d=Math.min(1,(y-(b.bottom-SM_AZ))/SM_AZ);else if(y<b.top+SM_AZ)d=-Math.min(1,(b.top+SM_AZ-y)/SM_AZ);
    if(!d)return;const t0=c.scrollTop;c.scrollTop=t0+Math.round((d>0?1:-1)*(3+17*Math.abs(d)));if(c.scrollTop===t0)return; /* the start / the end of the book */
    smDragTo(SM.fx,SM.fy+SM.fo);SM.as=requestAnimationFrame(f);};
  SM.as=requestAnimationFrame(f);}
function smDragTo(x,y){
  if(!smSync())return;let p=smPt(x,y-22);if(!p)return; /* the point just above the finger: the finger does not cover it */
  if(smCfg().unit!=='char'){const w=smWord(p);if(w)p=SM.drag==='hi'?(smCmp(SM.lo,w[1])>0?w[1]:w[0]):(smCmp(w[0],SM.hi)>0?w[0]:w[1]);} /* by whole words */
  if(SM.drag==='hi'){if(smCmp(SM.lo,p)>0)SM.hi=p;else{SM.hi=SM.lo;SM.lo=p;SM.drag='lo';}}
  else{if(smCmp(p,SM.hi)>0)SM.lo=p;else{SM.lo=SM.hi;SM.hi=p;SM.drag='hi';}}
  SM.set=true;smApply();
}
function smDraw(){
  const lo=el('smLo'),hi=el('smHi');
  /* 06.11: a tapped saved quote shows its handles too (SQ.ends); pulling one turns the quote into a selection (quoteReselect) */
  const E=SM.on&&SM.lo?[SM.lo,SM.hi]:(!SM.on&&typeof SQ!=='undefined'&&SQ&&SQ.ends&&SQ.ends[0][0].isConnected&&SQ.ends[1][0].isConnected?SQ.ends:null);
  if(!E){if(lo)lo.hidden=true;if(hi)hi.hidden=true;return;}
  const a=smCharRect(E[0][0],E[0][1]),b=smCharRect(E[1][0],E[1][1]-1);
  const put=function(h,r,left){if(!r||!smIn(r)){h.hidden=true;return;}h.hidden=false;h.style.left=Math.round(left?r.left:r.right)+'px';h.style.top=Math.round(r.bottom)+'px';};
  put(smH('smLo'),a,true);put(smH('smHi'),b,false);
}
function smLoop(){cancelAnimationFrame(SM.raf);const f=function(){smDraw();if(!SM.on&&!(typeof SQ!=='undefined'&&SQ&&SQ.ends))return;SM.raf=requestAnimationFrame(f);};SM.raf=requestAnimationFrame(f);}
/* the selection gone (a colour saved it, «Отменить», a tap outside the text): our selection ends too; a tap's own clearing is undone */
document.addEventListener('selectionchange',function(){
  if(!SM.on||SM.prog||SM.keep)return;const s=window.getSelection(); /* SM.keep: a PDF page is being turned with the selection (selTurn) */
  if(s&&!s.isCollapsed){const rg=s.rangeCount&&s.getRangeAt(0);if(rg&&smInText(rg.commonAncestorContainer)){SM.lo=[rg.startContainer,rg.startOffset];SM.hi=[rg.endContainer,rg.endOffset];}return;}
  if(Date.now()-SM.tapAt<700&&smOk()&&SM.lo&&SM.lo[0].isConnected&&SM.hi[0].isConnected){smApply();return;}
  smOff();
});

/* 06.11 (Джессика, скрин: «почему во время выделения появляются вот эти белые пятна? … не очень эстетично»): in a justified line Chrome on
   Android paints the selection word by word — the widened spaces stay unpainted, the overlaps of words darker. In the book text the selection
   is painted by us: Chrome's own colour is off (#reader.ownsel), every line of the selection is one solid band, the bands of neighbouring lines
   touch (no stripes between lines). Only the look: the selection itself (copy, colours, handles) is Chrome's as before. */
const SP={key:'',raf:0};
function spBox(){let b=el('selPaint');if(b)return b;b=document.createElement('div');b.id='selPaint';b.setAttribute('aria-hidden','true');el('reader').appendChild(b);return b;}
function spLines(rs){const ls=[];rs.forEach(function(r){const cy=(r.top+r.bottom)/2,l=ls.find(function(g){return Math.abs((g.t+g.b)/2-cy)<Math.min(g.b-g.t,r.bottom-r.top)*0.6;});
    if(l){l.l=Math.min(l.l,r.left);l.r=Math.max(l.r,r.right);l.t=Math.min(l.t,r.top);l.b=Math.max(l.b,r.bottom);}else ls.push({l:r.left,r:r.right,t:r.top,b:r.bottom});});
  ls.sort(function(a,b){return a.t-b.t;});
  for(let i=0;i+1<ls.length;i++){const a=ls[i],b=ls[i+1],gap=b.t-a.b,h=Math.min(a.b-a.t,b.b-b.t);if(gap<h*0.9&&gap>-h*0.5){const m=Math.round((a.b+b.t)/2);a.b=m;b.t=m;}} /* one whole-pixel edge: no hairline gap, no darker overlap */ /* lines of one paragraph: one band, no stripes */
  return ls;}
function spSel(){const s=window.getSelection();if(!s||s.isCollapsed||!s.rangeCount||typeof R==='undefined'||!R||(R.mode!=='text'&&R.mode!=='pdf')||el('reader').classList.contains('hidden'))return null;
  const rg=s.getRangeAt(0),ca=rg.commonAncestorContainer;
  if(R.mode==='text'){const c=el('content');return c&&c.contains(ca)?rg:null;}
  /* 06.11 (Джессика, скрин PDF в «Прокрутке»): the PDF text layer — the same bands; the ends must be in a page's text layer */
  const tl=function(x){const e=x&&(x.nodeType===3?x.parentNode:x);return !!(e&&e.closest&&e.closest('.textLayer'));};
  return el('viewer').contains(ca)&&tl(rg.startContainer)&&tl(rg.endContainer)?rg:null;}
function spPaint(){
  const rg=spSel(),rd=el('reader');
  if(!rg){if(rd.classList.contains('ownsel'))rd.classList.remove('ownsel');const b=el('selPaint');if(b&&b.firstChild)b.textContent='';SP.key='';return false;}
  /* 06.11 (видео: «текст, который я выделил, смещается в разные стороны, когда я прокручиваю»): the bands live INSIDE the scroller and
     scroll with the text natively; a fixed layer redrawn every frame lagged behind a fast finger scroll */
  const ps=R.mode==='pdf'&&typeof psBox==='function'?psBox():null,host=ps&&ps.contains(rg.commonAncestorContainer)?ps:el('viewer');
  const v=host.getBoundingClientRect(),c=el('content'),ox=v.left+host.clientLeft-host.scrollLeft,oy=v.top+host.clientTop-host.scrollTop;
  const pe=rg.startContainer.nodeType===3?rg.startContainer.parentNode:rg.startContainer,pr=pe&&pe.getBoundingClientRect?pe.getBoundingClientRect():{left:0,top:0,width:0}; /* moves with any scroller / zoom (PDF) */
  const key=[rg.startOffset,rg.endOffset,rg.toString().length,Math.round(el('viewer').scrollTop),c.style.transform,Math.round(pr.left),Math.round(pr.top),Math.round(pr.width),Math.round(v.left),Math.round(v.top),v.width,v.height].join('|');
  if(key===SP.key&&rg.startContainer===SP.a&&rg.endContainer===SP.z)return true;SP.key=key;SP.a=rg.startContainer;SP.z=rg.endContainer;
  /* the text's own boxes only (a range's getClientRects also gives whole paragraphs it crosses) */
  const rs=[],sub=document.createRange(),ca=rg.commonAncestorContainer,w=document.createTreeWalker(ca.nodeType===3?ca.parentNode:ca,NodeFilter.SHOW_TEXT);let n;
  while((n=w.nextNode())){if(!rg.intersectsNode(n)||!n.nodeValue.trim())continue;const pn=n.parentNode;if(pn&&pn.classList&&(pn.classList.contains('nc')||pn.closest('.pdfhls')))continue; /* PDF: line / page numbers are not selected */
    sub.setStart(n,n===rg.startContainer?rg.startOffset:0);sub.setEnd(n,n===rg.endContainer?rg.endOffset:n.nodeValue.length);
    const q=sub.getClientRects();for(let i=0;i<q.length;i++){const r=q[i];if(r.width>0.5&&r.height>0&&r.bottom>v.top-v.height&&r.top<v.bottom+v.height&&r.right>v.left-40&&r.left<v.right+40)rs.push(r);}
    if(rs.length>4000)break;}
  const b=spBox();if(b.parentNode!==host)host.appendChild(b);
  b.innerHTML=spLines(rs).map(function(l){const t=+(l.t-oy).toFixed(2),bt=+(l.b-oy).toFixed(2); /* top and bottom rounded alike: the next line's band starts exactly here */
    return '<i style="left:'+(l.l-ox).toFixed(1)+'px;top:'+t+'px;width:'+(l.r-l.l).toFixed(1)+'px;height:'+(bt-t).toFixed(2)+'px"></i>';}).join('');
  if(!rd.classList.contains('ownsel'))rd.classList.add('ownsel');return true;}
function spLoop(){if(SP.raf)return;const f=function(){SP.raf=0;if(spPaint())SP.raf=requestAnimationFrame(f);};SP.raf=requestAnimationFrame(f);}
document.addEventListener('selectionchange',spLoop);

/* --- quick selection (the side menu's «Действия»): «+ предложение», «+ абзац» — the end goes on by one more, also onto the next page --- */
const SM_SENT=/[.!?…]+[»"”)\]]*(?=\s|$)/g;
function smBlock(n){const e=n.nodeType===3?n.parentElement:n;return e&&e.closest?e.closest('#content p, #content h1, #content h2, #content h3, #content h4, #content li, #content blockquote'):null;}
function smOff_(b,p){const r=document.createRange();r.setStart(b,0);r.setEnd(p[0],p[1]);return r.toString().length;}
function smAt(b,k){const w=document.createTreeWalker(b,NodeFilter.SHOW_TEXT);let n,last=null;while((n=w.nextNode())){if(k<=n.nodeValue.length)return [n,k];k-=n.nodeValue.length;last=n;}return last?[last,last.nodeValue.length]:null;}
function smBlockNext(b){const all=[...el('content').querySelectorAll('p, h1, h2, h3, h4, li, blockquote')].filter(x=>!x.closest('.meta')&&x.textContent.trim());const i=all.indexOf(b);return i>-1?all[i+1]||null:null;}
function smTrim(t){return [t.length-t.replace(/^\s+/,'').length,t.replace(/\s+$/,'').length];}
function smSentEnd(t,k){let m;SM_SENT.lastIndex=0;while((m=SM_SENT.exec(t))){if(m.index+m[0].length>=k)return m.index+m[0].length;}return smTrim(t)[1];}
function smQuick(kind){
  if(!smOk())return;if(!SM.on&&!smFromSel())return;if(!SM.lo||!SM.hi)return;
  const bh=smBlock(SM.hi[0]);if(!bh)return;
  const th=bh.textContent,kh=smOff_(bh,SM.hi);
  let lo=SM.lo,hi=SM.hi;
  if(kind==='s+'){let b=bh,t=th,k=kh;while(k<t.length&&/[\s»"”)\]]/.test(t[k]))k++;
    if(k>=smTrim(t)[1]){b=smBlockNext(bh);if(!b)return;t=b.textContent;k=smTrim(t)[0];}
    hi=smAt(b,smSentEnd(t,k+1));}
  else if(kind==='p+'){let b=bh;if(kh>=smTrim(th)[1]){b=smBlockNext(bh);if(!b)return;}hi=smAt(b,smTrim(b.textContent)[1]);}
  if(!lo||!hi)return;SM.lo=lo;SM.hi=hi;SM.set=true;smApply();
  /* the end went on to another page: show it there (the start stays where it is, the side menu says how much is selected) */
  if(!rqScrollMode()){const r=smCharRect(hi[0],hi[1]-1);if(r){const pg=selPageAt(r);if(pg!==R.page&&pg>=0&&pg<R.pageCount)goPage(pg,true);}}
  else{const r=smCharRect(hi[0],hi[1]-1),v=el('viewer'),b=v.getBoundingClientRect();if(r&&r.bottom>b.bottom)v.scrollTop+=r.bottom-b.bottom+40;}
  setTimeout(updSelPop,60);
}

/* --- what is selected: «2 стр. · 1 240 знаков», a tap shows the whole text with «Копировать» / «В цитаты» --- */
function smPl(n,a,b,c){const k=n%100,j=n%10;return k>10&&k<20?c:j===1?a:j>1&&j<5?b:c;}
function selStats(){
  const s=window.getSelection();let t=s&&!s.isCollapsed?String(s):'';let pages=1;
  if(R&&R.mode==='pdf'){const pq=PQ&&R.book&&PQ.bid===R.book.id?PQ:null;if(pq){t=pq.text+' '+t;pages=new Set(pq.parts.map(x=>x.p).concat([R.page])).size;}}
  else if(s&&!s.isCollapsed&&s.rangeCount&&!rqScrollMode()){const rs=[...s.getRangeAt(0).getClientRects()].filter(r=>r.width>0&&r.height>0);
    if(rs.length){const p0=selPageAt(rs[0]),p1=selPageAt(rs[rs.length-1]);pages=Math.abs(p1-p0)+1;}}
  const raw=t.replace(/[ \t\u00a0]+/g,' ').replace(/ *\n[\s]*/g,'\n\n').trim();t=t.replace(/\s+/g,' ').trim();return {t,raw,n:t.length,pages};
}
function selInfoText(st){return (st.pages>1?st.pages+' стр. · ':'')+st.n.toLocaleString('ru-RU')+' '+smPl(st.n,'знак','знака','знаков');}
function selView(){
  const st=selStats();if(!st.t)return;let v=el('selView');
  if(!v){v=document.createElement('div');v.id='selView';v.setAttribute('role','dialog');v.setAttribute('aria-modal','true');v.setAttribute('aria-labelledby','selViewT');
    v.innerHTML='<div class="sv-card"><div class="sv-h"><b id="selViewT"></b><button type="button" id="selViewX" aria-label="Закрыть">'+rqIcon('x',20)+'</button></div><div class="sv-t" id="selViewTxt"></div>'+
      '<div class="sv-b"><button type="button" id="selViewCopy">'+rqIcon('copy',18)+'<span>Копировать</span></button><button type="button" id="selViewQ" class="pri">'+rqIcon('quote',18)+'<span>В цитаты</span></button></div></div>';
    document.body.appendChild(v);
    v.addEventListener('click',function(e){if(e.target===v)selViewClose();});
    el('selViewX').onclick=selViewClose;
    el('selViewCopy').onclick=function(){selViewClose();el('spCopy').click();};
    el('selViewQ').onclick=function(){selViewClose();addQuote(false);};
  }
  el('selViewT').textContent='Выделено: '+selInfoText(st);el('selViewTxt').textContent=st.raw;v.hidden=false;
}
function selViewClose(){const v=el('selView');if(v)v.hidden=true;}
/* Chrome reveals a selection end by scrolling even overflow:hidden boxes — the whole reader slid up and the page shifted (video 25.10).
   In the reader nothing of ours scrolls but the scroll mode's #viewer and the panels, so these boxes go straight back. */
document.addEventListener('scroll',function(e){
  const t=e.target,rd=el('reader');if(!rd||rd.classList.contains('hidden'))return;
  const a=document.activeElement;if(a&&a.matches&&a.matches('input,textarea,[contenteditable]'))return; /* the keyboard may lift a field into view */
  const fix=function(x){if(x.scrollTop)x.scrollTop=0;if(x.scrollLeft)x.scrollLeft=0;};
  if(t===document||t===document.documentElement||t===document.body)fix(document.scrollingElement||document.documentElement);
  else if(t===rd)fix(rd);
  else if(t===el('viewer')&&R.mode==='text'&&!rqScrollMode())fix(t);
  else if(t===el('viewer')&&t.scrollLeft)t.scrollLeft=0;
},true);
/* 22.10 (Джессика, как в ReadEra: «можно нажимать на текст, который ты выделил, и с ним взаимодействовать»):
   a tap on a saved highlight opens the bar for that quote — colour recolours it, «Заметка» edits its note, copy / dictionary / «Объясни» take its text,
   «Удалить» removes it, «Все цитаты» opens the list. The quote is outlined while the bar is open; the next tap elsewhere only closes the bar. */
let SQ=null; /* {bid, q, ms: its marks in a text book} */
function quoteHit(cx,cy){
  if(!R.book)return null;const bid=R.book.id,qs=S.quotes[bid]||[];
  if(R.mode!=='pdf'){const e=document.elementFromPoint(cx,cy),m=e&&e.closest&&e.closest('#content mark');if(!m)return null;
    const q=quoteOfMark(bid,m);if(!q)return null;const ms=/\n/.test(q.text)?quoteMarks(q):[m];return {bid,q,ms};}
  const bs=[...document.querySelectorAll('.pdfhls i[data-q]')];
  for(const b of bs){const r=b.getBoundingClientRect();if(cx>=r.left-3&&cx<=r.right+3&&cy>=r.top-3&&cy<=r.bottom+3){const q=qs[+b.dataset.q];if(q)return {bid,q,ms:[]};}}
  return null;
}
/** a tap on the page: a saved highlight → its bar; with the bar open → close it. true = the tap is used up (no page turn / bars) */
function quoteTapAt(cx,cy){
  const g=window.getSelection&&window.getSelection();if(g&&!g.isCollapsed)return false;
  const h=quoteHit(cx,cy);
  if(h){quoteOpen(h);return true;}
  if(SQ){quoteClose();el('selpop').classList.add('hidden');return true;}
  return false;
}
function quoteMark(on){
  if(!SQ)return;SQ.ms.forEach(m=>m.classList.toggle('qon',on));
  const i=(S.quotes[SQ.bid]||[]).indexOf(SQ.q);document.querySelectorAll('.pdfhls i[data-q="'+i+'"]').forEach(b=>b.classList.toggle('qon',on));
}
function quoteOpen(h){
  quoteMark(false);SQ=h;quoteMark(true);
  if(!SM.on){h.ends=sqEnds(h);if(h.ends)smLoop();} /* 06.11 (Джессика: «уже выделил … хочется выделить ещё раз … не появляется ползунок»): its handles */
  /* 07.11 (Джессика, видео: «две разные плашки выделения цветов … Сделай так, чтобы они были одинаковые»): a tapped saved quote opens the
     same menu as a new selection (#selSide in the chosen look, the same place, moving and folding); its colour button shows the quote's
     colour, «Ещё» has «Изменить границы», «Удалить цитату», «Все цитаты», × closes it. #selpop stays the hidden state (.qmode) behind it. */
  renderSpColors(hlKey(h.q.c));const sp=el('selpop');sp.classList.add('qmode');sp.classList.remove('mini');sp.classList.toggle('hidden',!SA.bar);if(SA.bar)qbPlace();
  ssUpd();
}
function quoteClose(){const was=!!SQ;quoteMark(false);SQ=null;const n=el('selpop');n.classList.remove('qmode','pinned','folded');n.style.left=n.style.top=n.style.bottom=n.style.right='';if(was)ssUpd();}
/** colour / note on a tapped quote */
function quoteEdit(sq,withNote,color){
  const q=sq.q,qs=S.quotes[sq.bid]||[];if(qs.indexOf(q)<0){quoteClose();return;}
  const c=hlKey(color||q.c);if(color&&SET.hlc!==c){SET.hlc=c;saveSet();}
  const put=(note)=>{q.c=c;if(note!=null)q.note=note;save();sq.ms.forEach(m=>{if(m.isConnected)hlSetMark(m,c);});pdfHlRefresh();hlFlash(sq.bid,q);};
  quoteClose();el('selpop').classList.add('hidden');
  if(withNote)return rqAsk({t:'Заметка к цитате',p:'«'+q.text.slice(0,140)+(q.text.length>140?'…':'')+'»',ok:'Сохранить',input:q.note||''}).then(v=>{if(v!==null)put(v);});
  put(null);
}
function quoteDel(){
  const sq=SQ;if(!sq)return;quoteClose();el('selpop').classList.add('hidden');quoteRemove(sq);
}
/** 28.10: removes a quote with its highlight in the text ({bid, q, ms: its marks}); from the tapped quote's bar and from «Навигация → Цитаты» */
function quoteRemove(sq){
  const qs=S.quotes[sq.bid]||[],i=qs.indexOf(sq.q);if(i<0)return;qs.splice(i,1);
  const h=S.hl[sq.bid]||[],j=h.indexOf(sq.q.text);if(j>-1)h.splice(j,1);save();
  sq.ms.forEach(m=>{if(m.isConnected){const p=m.parentNode;p.replaceChild(document.createTextNode(m.textContent),m);p.normalize();}});
  if(R.mode!=='pdf'&&typeof BF!=='undefined')BF.idx=null;pdfHlRefresh();
  flashMsg('Цитата удалена',{kind:'info',icon:'trash-2'});
}
/* 20.10 цвета цитат (Джессика, как в ReadEra): цвет — поле q.c у цитаты (нет поля или кривое = жёлтый), последний выбор — SET.hlc.
   Свой цвет (Джессика: «кастомным цветом») — q.c = '#rrggbb', последний свой — SET.hlx; прозрачность подбирается под страницу, текст книги ≥ 7:1 */
const HL_COLORS=[{k:'y',n:'Жёлтый',d:'#f5c518'},{k:'g',n:'Зелёный',d:'#5cb85c'},{k:'b',n:'Голубой',d:'#4aa3ec'},{k:'p',n:'Сиреневый',d:'#a97be0'},{k:'o',n:'Оранжевый',d:'#f39237'}];
const HL_HEX=/^#[0-9a-f]{6}$/;
const HL_NAMES={pencil:{y:'Лимонад',g:'Мята',b:'Васильки',p:'Малина',o:'Охра'},ellada:{y:'Золото',g:'Лавр',b:'Эгейское',p:'Пурпур',o:'Амфора'},babochkovyi:{y:'Лимонница',g:'Мятница',b:'Голубянка',p:'Павлиний глаз',o:'Зорька'},celestial:{y:'Рассвет',g:'Аврора',b:'Туманность',p:'Аметист',o:'Комета'},alisa:{y:'Золотой ключик',g:'Королевский сад',b:'Выпей меня',p:'Червы',o:'Чаепитие'}}; /* 22.10: the skin's own names of its two-colour combos */
function hlName(k){const s=document.documentElement.dataset.skin,m=s&&HL_NAMES[s];return (m&&m[k])||HL_COLORS.find(x=>x.k===k).n;}
function hlKey(c){if(typeof c==='string'&&HL_HEX.test(c.toLowerCase()))return c.toLowerCase();return HL_COLORS.some(x=>x.k===c)?c:'y';}
function hlDot2(c){const k=hlKey(c);return k[0]==='#'?k:'var(--dot2-'+k+','+hlDot(k)+')';} /* 22.10: the combo's second colour (no skin: the same) */
function hlDot(c){const k=hlKey(c);return k[0]==='#'?k:'var(--dot-'+k+','+HL_COLORS.find(x=>x.k===k).d+')';} /* 22.10: the skin's own dot colour */
/** colour of a highlighted string = the colour of its quote (S.hl keeps plain strings, as before) */
function quoteColor(bid,t,j){const q=hlSame(bid,t)[j||0];return hlKey(q&&q.c);}
/* 21.10 (Джессика: «нажимаю на цитату — бросает в ебеня»): the same words can stand on many pages. A text-book quote keeps q.n = which occurrence
   of its words in the book's HTML it is (0 = the first, then not stored); its mark is put there and the quote list opens that place. */
function hlSame(bid,t){return (S.quotes[bid]||[]).filter(x=>x&&x.text===t).sort((a,b)=>(a.n||0)-(b.n||0));}
function hlNth(h,k,n){let i=-1;for(let j=0;j<=(n||0);j++){const x=h.indexOf(k,i+1);if(x<0)break;i=x;}return i;} /* fewer occurrences than n (other text) → the last one */
function hlPut(h,k,n,rep){const i=hlNth(h,k,n);return i<0?h:h.slice(0,i)+rep+h.slice(i+k.length);}
/* 21.10 (Джессика: «ничего не выделяется»): a quote over several paragraphs has line breaks in its text, which never stand in the HTML —
   it is marked paragraph by paragraph: the first piece at its occurrence n, each next piece right after the previous one (only tags between) */
function hlPieces(t){return String(t||'').split(/\s*\n\s*/).filter(Boolean).map(esc);}
function hlPutQ(h,t,n,c){
  const ps=hlPieces(t);if(!ps.length)return h;let i=hlNth(h,ps[0],n),len=ps[0].length;
  if(i<0){const m=hlReNth(h,ps[0],n);if(!m)return h;i=m.index;len=m[0].length;}
  let out=h.slice(0,i),pos=i;
  for(let k=0;k<ps.length;k++){let at=k?h.indexOf(ps[k],pos):i,l=k?ps[k].length:len;
    if(k&&(at<0||!/^(\s|<[^>]*>)*$/.test(h.slice(pos,at)))){const re=hlRe(ps[k]);re.lastIndex=pos;const m=re.exec(h);if(!m)break;at=m.index;l=m[0].length;} /* the piece runs through another quote's mark */
    if(k&&!/^(\s|<[^>]*>)*$/.test(h.slice(pos,at)))break;
    const seg=h.slice(at,at+l);out+=h.slice(pos,at)+(seg.indexOf('<')<0?markHtml(seg,c):hlMarkAround(seg,c,hlDepth(h,at)));pos=at+l;}
  return out+h.slice(pos);
}
/* 26.10 (Джессика: цитата на три абзаца подсвечивалась в одном): a new quote over an older one — its words in the HTML have the older mark's tags
   between them, so a plain search missed them. The words are found with any tags between the characters, and only the text that is not
   inside an older mark gets a mark of its own (data-qf: a piece of a paragraph); the older quote keeps its colour */
function hlRe(k){return new RegExp((k.match(/&[#\w]+;|[\s\S]/g)||[]).map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('(?:<[^>]*>)*'),'g');}
function hlReNth(h,k,n){const re=hlRe(k);let m=null,x;for(let j=0;j<=(n||0);j++){x=re.exec(h);if(!x)break;m=x;}return m;}
function hlDepth(h,at){const a=h.slice(0,at);return (a.match(/<mark[\s>]/g)||[]).length-(a.match(/<\/mark>/g)||[]).length;}
function hlMarkAround(seg,c,d){let out='';seg.split(/(<[^>]*>)/).forEach(x=>{if(!x)return;if(x[0]==='<'){if(/^<mark[\s>]/.test(x))d++;else if(x==='</mark>')d--;out+=x;}
  else out+=d>0?x:markHtml(x,c).replace('<mark','<mark data-qf="1"');});return out;}
function hlHas(h,k,from){return !!k&&(h.indexOf(k,from||0)>=0||(()=>{const re=hlRe(k);re.lastIndex=from||0;return !!re.exec(h);})());}
/** text book: the book body's HTML in #content (after the title and the meta line) — marks are counted only there */
function hlBodyStart(c0,h){const m=c0.querySelector(':scope > p.meta');if(!m)return 0;const o=m.outerHTML,i=h.indexOf(o);return i<0?0:i+o.length;}
/** occurrence number of the selection's words: how many times esc(t) stands in the body's HTML before the selection starts */
function hlSelN(t){
  try{const c0=el('content'),s=window.getSelection();if(R.mode==='pdf'||!s||!s.rangeCount||!c0.contains(s.anchorNode))return 0;
    const m=c0.querySelector(':scope > p.meta'),rg=document.createRange();if(m)rg.setStartAfter(m);else rg.setStart(c0,0);
    const a=s.getRangeAt(0);rg.setEnd(a.startContainer,a.startOffset);const d=document.createElement('div');d.appendChild(rg.cloneContents());
    const h=d.innerHTML,k=hlPieces(t)[0];if(!k)return 0;let n=0,i=h.indexOf(k);while(i>=0){n++;i=h.indexOf(k,i+1);}return n;}catch(e){return 0;}
}
/** the quote behind a mark: its rank among the marks with the same words = rank among those quotes by q.n */
function quoteOfMark(bid,m){const t=m.textContent,ms=[...el('content').querySelectorAll('mark')].filter(x=>x.textContent===t);
  return hlSame(bid,t)[Math.max(0,ms.indexOf(m))]||(S.quotes[bid]||[]).find(q=>q&&/\n/.test(q.text)&&String(q.text).split(/\s*\n\s*/).includes(t))||(m.dataset.qf&&(S.quotes[bid]||[]).find(q=>q&&String(q.text).includes(t)))||null;}
/** all marks of a quote (a quote over several paragraphs has one per paragraph) */
/** 22.10: the skin's one-time effect on a just-made / recoloured quote (CSS [data-hlnew]), in the book and on PDF pages */
function hlFlash(bid,q){if(!R.book||R.book.id!==bid)return;const qi=(S.quotes[bid]||[]).indexOf(q);
  const ms=quoteMarks(q).concat([...document.querySelectorAll('.textLayer .pdfhls i[data-q="'+qi+'"]')]);
  ms.forEach(m=>{delete m.dataset.hlnew;void m.offsetWidth;m.dataset.hlnew='';setTimeout(()=>{delete m.dataset.hlnew;},1400);});} /* an attribute, not a class: className stays the colour */
function quoteMarks(q){const ps=String(q.text).split(/\s*\n\s*/).filter(Boolean);return [...el('content').querySelectorAll('mark')].filter(x=>ps.includes(x.textContent)||(x.dataset.qf&&ps.some(p=>p.includes(x.textContent))));}
function markHtml(k,c){return c&&c[0]==='#'?'<mark data-hc="'+c+'">'+k+'</mark>':'<mark'+(c&&c!=='y'?' class="hl-'+c+'"':'')+'>'+k+'</mark>';}
function hlSetMark(m,c){m.className=c[0]==='#'||c==='y'?'':'hl-'+c;if(c[0]==='#')m.dataset.hc=c;else delete m.dataset.hc;['--hc','--hc2','--hs','--hs2'].forEach(v=>m.style.removeProperty(v));hlPaintCustom();}
/** own colours: the strongest alpha (day ≤ .45, night ≤ .30) at which the book text over it stays ≥ 7:1 on this page */
function hlPaintCustom(){
  const ms=document.querySelectorAll('#content mark[data-hc]');if(!ms.length)return;
  const rgb=(s)=>{const v=(String(s).match(/[\d.]+/g)||[0,0,0]).map(Number);return /^color\(srgb/.test(s)?v.map((x,i)=>i<3?x*255:x):v;};
  const lum=(c)=>{const f=(v)=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);};return 0.2126*f(c[0])+0.7152*f(c[1])+0.0722*f(c[2]);};
  const cr=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);};
  const r=el('reader'),page=rgb(getComputedStyle(r).backgroundColor),night=r.dataset.page==='night',memo={};
  ms.forEach(m=>{const hc=hlKey(m.dataset.hc);if(hc[0]!=='#')return;const tx=rgb(getComputedStyle(m).color);
    const key=hc+tx.join();if(!(key in memo)){const c=[1,3,5].map(i=>parseInt(hc.slice(i,i+2),16));let a=night?0.30:0.45;
      while(a>0.03&&cr(tx,c.map((v,i)=>v*a+page[i]*(1-a)))<7.05)a-=0.01;memo[key]='rgba('+c.join(',')+','+a.toFixed(2)+')';}
    m.style.setProperty('--hc',memo[key]);m.style.setProperty('--hc2',memo[key]);m.style.setProperty('--hs',hlRgba(hc,night?.75:.85));m.style.setProperty('--hs2',hlRgba(hc,night?.75:.85));});
}
/* 21.10 (Джессика: «выделяю в PDF, жму цвет — ничего не происходит»): in a PDF the quote also keeps where it is —
   q.pdf = {p: page index, r: [[x,y,w,h],…] in 0…1 of the page's text layer}; the highlight is drawn as boxes in that layer */
/* 21.10 вечер (Джессика: «не очень эстетично»): one even box per line — rects of the selected TEXT only (not of the span/div boxes,
   which gave full-width bands), runs on one line joined, neighbouring lines touch instead of overlapping (no darker stripes) */
function hlLines(rs){
  const ls=[];rs.filter(k=>Array.isArray(k)&&k.length===4&&k.every(v=>typeof v==='number'&&isFinite(v))&&k[2]>0&&k[3]>0&&!(k[0]<0.02&&k[2]>0.96)) /* old data: a whole-width container box */
    .map(k=>({x0:k[0],x1:k[0]+k[2],y0:k[1],y1:k[1]+k[3]})).sort((a,b)=>(a.y0+a.y1)-(b.y0+b.y1)).forEach(r=>{
      const cy=(r.y0+r.y1)/2,l=ls.find(g=>Math.abs((g.y0+g.y1)/2-cy)<Math.min(g.y1-g.y0,r.y1-r.y0)*0.6);
      if(l){l.x0=Math.min(l.x0,r.x0);l.x1=Math.max(l.x1,r.x1);l.y0=Math.min(l.y0,r.y0);l.y1=Math.max(l.y1,r.y1);}else ls.push(Object.assign({},r));});
  ls.sort((a,b)=>a.y0-b.y0);
  for(let i=0;i+1<ls.length;i++){const a=ls[i],b=ls[i+1];if(a.y1>b.y0&&b.y0>a.y0){const m=(a.y1+b.y0)/2;a.y1=m;b.y0=m;}}
  return ls.map(g=>[g.x0,g.y0,g.x1-g.x0,g.y1-g.y0].map(v=>Math.round(v*1e4)/1e4));
}
function pdfSelGeo(){
  try{if(R.mode!=='pdf')return null;const s=window.getSelection();if(!s||!s.rangeCount)return null;const rg=s.getRangeAt(0);
    let n0=rg.startContainer;if(n0&&n0.nodeType===3)n0=n0.parentNode;const tl0=n0&&n0.closest&&n0.closest('.textLayer');if(!tl0)return null;
    /* 27.10: a selection over several pages («Прокрутка») — every page's text layer it crosses; the first is the quote's place, the rest q.pdf.more */
    const tls=[...document.querySelectorAll('.textLayer')].filter(tl=>tl===tl0||rg.intersectsNode(tl));let out=null;
    tls.forEach(tl=>{const sl=tl.closest('.psl'),p=sl?+sl.dataset.n:R.page,ls=pdfGeoLines(tl,rg);if(!ls.length)return;
      if(!out)out={p:p,r:ls,v:2};else if(p!==out.p)(out.more=out.more||[]).push({p:p,r:ls,v:2});});
    return out;}catch(e){return null;}
}
function pdfGeoLines(tl,rg){
    const b=tl.getBoundingClientRect();if(!b.width||!b.height)return [];
    const r=[],w=document.createTreeWalker(tl,NodeFilter.SHOW_TEXT),sub=document.createRange(),ky=b.height/(tl.offsetHeight||b.height);let t;
    while((t=w.nextNode())){if(!rg.intersectsNode(t)||(t.parentNode&&t.parentNode.closest('.pdfhls')))continue;
      sub.setStart(t,t===rg.startContainer?rg.startOffset:0);sub.setEnd(t,t===rg.endContainer?rg.endOffset:t.length);
      /* 21.10: an invisible span's own glyphs (fallback font) sit higher than the page's; the box follows the page's line: baseline = top + font size */
      const sp=t.parentNode,fh=parseFloat(sp.style.fontSize),top=parseFloat(sp.style.top),own=sp.tagName==='SPAN'&&!sp.classList.contains('v')&&fh>0&&!isNaN(top)&&!/rotate/.test(sp.style.transform||'');
      Array.prototype.forEach.call(sub.getClientRects(),q=>{const x0=Math.max(q.left,b.left),x1=Math.min(q.right,b.right);
        const y0=Math.max(own?b.top+(top+fh*0.15)*ky:q.top,b.top),y1=Math.min(own?b.top+(top+fh*1.25)*ky:q.bottom,b.bottom);
        if(x1-x0<1||y1-y0<1)return;r.push([(x0-b.left)/b.width,(y0-b.top)/b.height,(x1-x0)/b.width,(y1-y0)/b.height]);});}
    return hlLines(r).slice(0,200);
}
/** a PDF quote's places: q.pdf (its first page) + q.pdf.more (27.10: the next pages of a quote over a page break) */
function pdfParts(q){return q&&q.pdf?[q.pdf].concat(Array.isArray(q.pdf.more)?q.pdf.more.filter(x=>x&&Array.isArray(x.r)):[]):[];}
function hlRgba(c,a){return 'rgba('+[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)).join(',')+','+a+')';}
function pdfHlPaint(tl,p){
  if(!tl||!R.book)return;const old=tl.querySelector(':scope > .pdfhls');if(old)old.remove();
  const qs=(S.quotes[R.book.id]||[]).filter(q=>q&&q.pdf&&Array.isArray(q.pdf.r)&&pdfParts(q).some(x=>x.p===p)&&!(typeof QED!=='undefined'&&QED&&QED.q===q)),pend=PQ&&PQ.bid===R.book.id?PQ.parts.filter(x=>x.p===p):[];if(!qs.length&&!pend.length)return;
  const box=document.createElement('div');box.className='pdfhls';box.setAttribute('aria-hidden','true');
  const all=S.quotes[R.book.id];
  qs.forEach(q=>{const c=hlKey(q.c),qi=all.indexOf(q);
    pdfParts(q).filter(x=>x.p===p).forEach(x=>hlLines(x.r).forEach(k=>{const d=document.createElement('i');d.dataset.q=qi;if(SQ&&SQ.q===q)d.classList.add('qon');if(c[0]==='#'){d.style.setProperty('--hc',hlRgba(c,.35));d.style.setProperty('--hc2',hlRgba(c,.35));d.style.setProperty('--hs',hlRgba(c,.85));d.style.setProperty('--hs2',hlRgba(c,.85));}else if(c!=='y')d.classList.add('hl-'+c);
      d.style.left=k[0]*100+'%';d.style.top=(k[1]+(x.v===2?0:k[3]*0.23))*100+'%'; /* boxes saved before 21.10 evening: down to the page's line */d.style.width=k[2]*100+'%';d.style.height=k[3]*100+'%';box.appendChild(d);}));});
  pend.forEach(x=>hlLines(x.r).forEach(k=>{const d=document.createElement('i');d.className='pend';d.style.left=k[0]*100+'%';d.style.top=k[1]*100+'%';d.style.width=k[2]*100+'%';d.style.height=k[3]*100+'%';box.appendChild(d);}));
  tl.insertBefore(box,tl.firstChild);
}
function pdfHlRefresh(){
  if(!R.book||R.mode!=='pdf')return;
  document.querySelectorAll('#pdfScroll .psl .textLayer').forEach(tl=>pdfHlPaint(tl,+tl.closest('.psl').dataset.n));
  const t=el('pdfText');if(t&&t.childNodes.length)pdfHlPaint(t,R.page);
}
function markInContent(t,c,n){
  const c0=el('content'),k=hlPieces(t)[0],h=c0.innerHTML,b=hlBodyStart(c0,h);
  if(hlHas(h,k,b)){c0.innerHTML=h.slice(0,b)+hlPutQ(h.slice(b),t,n,hlKey(c));hlPaintCustom();}
}
function renderSpColors(on){
  const box=el('spColors');if(!box)return;const cur=on||hlKey(SET.hlc),own=hlKey(SET.hlx)[0]==='#'?hlKey(SET.hlx):'';
  box.innerHTML=HL_COLORS.map(x=>{const n=hlName(x.k);return '<button type="button" data-c="'+x.k+'"'+(x.k===cur?' class="on"':'')+' aria-label="Цитата, '+n.toLowerCase()+'" title="'+n+'" style="--d:'+hlDot(x.k)+';--d2:'+hlDot2(x.k)+'"><i aria-hidden="true"></i></button>';}).join('')+
    '<button type="button" id="spOwn"'+(cur[0]==='#'?' class="on"':'')+' aria-label="Цитата, свой цвет" title="Свой цвет"'+(own?' style="--d:'+own+'"':'')+'><i class="own'+(own?' set':'')+'" aria-hidden="true"></i></button>';
}
/* own colour: the system colour picker (input type=color outside the bar, so hiding the bar never closes it); the selection is taken BEFORE it opens */
let hlPick=null;
/* 22.10 (Джессика: «Свой вариант» в системном окне цвета еле влазит): our own sheet instead of the system picker —
   12 colours (no pure red: reader rule) + a «Оттенок» rainbow slider; the chosen one is shown big; «Готово» saves */
const HL_PICK=['#f5c518','#f39237','#e86fb0','#d0306a','#c77dff','#a97be0','#4aa3ec','#00b4d8','#2ec4b6','#5cb85c','#b08968','#8d99ae']; /* 12: two rows of 6, each ≥ 44 px at 360 */
function hlPickHtml(){return '<div id="hlPk"><div class="hlpk-g" role="group" aria-label="Цвета">'+HL_PICK.map(c=>'<button type="button" data-c="'+c+'" aria-label="Цвет '+c+'" style="--d:'+c+'"></button>').join('')+'</div>'+
  '<label class="hlpk-h"><span>Оттенок</span><input type="range" id="hlPkHue" min="0" max="359" step="1" aria-label="Оттенок"></label><div class="hlpk-v"><i id="hlPkDot" aria-hidden="true"></i><span>Выбранный цвет</span></div></div>';}
function hlHsl(h){const s=.72,l=.58,k=n=>(n+h/30)%12,a=s*Math.min(l,1-l),f=n=>l-a*Math.max(-1,Math.min(k(n)-3,9-k(n),1));return '#'+[f(0),f(8),f(4)].map(x=>Math.round(x*255).toString(16).padStart(2,'0')).join('');}
function hlHue(c){const r=parseInt(c.slice(1,3),16)/255,g=parseInt(c.slice(3,5),16)/255,b=parseInt(c.slice(5,7),16)/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;if(!d)return 0;
  let h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;return Math.round((h*60+360)%360);}
function hlPickInit(c){
  const box=el('hlPk'),set=(v,from)=>{box.dataset.v=v;el('hlPkDot').style.background=v;box.querySelectorAll('.hlpk-g button').forEach(b=>b.classList.toggle('on',b.dataset.c===v));if(from!=='hue')el('hlPkHue').value=hlHue(v);};
  box.querySelector('.hlpk-g').onclick=e=>{const b=e.target.closest('button');if(b)set(b.dataset.c);};
  el('hlPkHue').oninput=e=>set(hlHsl(+e.target.value),'hue');
  set(HL_HEX.test(c)?c:HL_PICK[4]);
}
function hlOwnOpen(){
  const m=selMark(),t=m?m.textContent:selText()||(PQ&&R.book&&PQ.bid===R.book.id?String(window.getSelection()).trim():'');if(!t||!R.book)return;hlPick={m,t,bid:R.book.id,geo:pdfSelGeo(),n:m?0:hlSelN(t),sq:SQ};
  const pk=hlPick;rqAsk({t:'Свой цвет',color:hlKey(SET.hlx)[0]==='#'?hlKey(SET.hlx):'#e86fb0',ok:'Готово'}).then(v=>{if(hlPick!==pk)return;hlPick=null;v=v&&hlKey(v);if(!v||v[0]!=='#')return;SET.hlx=v;addQuote(false,v,pk);});
}
/** an already highlighted quote the selection sits in (then a colour recolours it instead of adding a copy) */
function selMark(){
  try{const s=window.getSelection();if(!s||!s.rangeCount)return null;let n=s.getRangeAt(0).commonAncestorContainer;if(n&&n.nodeType===3)n=n.parentNode;
    const m=n&&n.closest&&n.closest('mark');return m&&el('content').contains(m)?m:null;}catch(e){return null;}
}
function selDone(){smOff();selViewClose();quoteClose();if(window.getSelection)window.getSelection().removeAllRanges();el('selpop').classList.add('hidden');}
function addQuote(withNote,color,pick){ /* pick = {m,t,bid} taken before the colour picker opened */
  const sq=pick?pick.sq:SQ;if(sq)return quoteEdit(sq,withNote,color); /* 22.10: a tapped saved quote */
  const pq=PQ&&R.book&&PQ.bid===R.book.id&&PQ.parts.length?PQ:null;
  const m=pick?pick.m:selMark(),t=pick?pick.t:(m?m.textContent:selText()||(pq?String(window.getSelection()).trim():''));if(!t||!R.book||(pick&&pick.bid!==R.book.id))return;
  let geo=pick?pick.geo:pdfSelGeo(),tt=t;
  if(m&&!m.isConnected)return;
  if(geo&&!m&&pq){ /* 27.10: a PDF selection carried over pages → one quote */
    const ps=PQ.parts.concat([{p:geo.p,r:geo.r,v:2}],(geo.more||[]));geo=Object.assign({},ps[0],{more:ps.slice(1)});tt=PQ.text+' '+t;PQ=null;selUi();}
  const bid=R.book.id,c=hlKey(color||SET.hlc);
  if(color&&SET.hlc!==c){SET.hlc=c;saveSet();}
  const old=m?quoteOfMark(bid,m):null,n=m?0:pick?pick.n||0:hlSelN(t);
  if(old){ /* recolour / re-note the quote under the selection */
    const put=(note)=>{old.c=c;if(note!=null)old.note=note;save();(/\n/.test(old.text)?quoteMarks(old):[m]).forEach(x=>hlSetMark(x,c));hlFlash(bid,old);};
    if(withNote){selDone();return rqAsk({t:'Заметка к цитате',p:'«'+t.slice(0,140)+(t.length>140?'…':'')+'»',ok:'Сохранить',input:old.note||''}).then(v=>{if(v!==null)put(v);});}
    put(null);selDone();return;
  }
  const ed=QED&&QED.bid===bid?QED:null;
  if(ed){ed.wait=true;const qs=S.quotes[bid]||[],i=qs.indexOf(ed.q);if(i>-1)qs.splice(i,1);const h=S.hl[bid]||[],j=h.indexOf(ed.q.text);if(j>-1)h.splice(j,1);}
  const commit=(note)=>{
    if(ed&&QED===ed)QED=null;
    const q={text:tt,note:ed&&!note?ed.q.note||'':note,date:ed?ed.q.date:today(),c};if(geo)q.pdf=geo;if(n>0)q.n=n;
    (S.quotes[bid]=S.quotes[bid]||[]).push(q);
    (S.hl[bid]=S.hl[bid]||[]).push(tt);
    if(typeof diaryAuto==='function')diaryAuto(bid); /* 25.10 «Дневники»: the book's diary on its first quote (S.diaryAuto) */
    if(!ed&&!(window.__rqWriter&&__rqWriter.noLocks)){ /* 26.10: a re-bordered quote is not a new one: no coins / XP again */
      if(!isMvp()){S.gold+=2;S.goldAllTime=(S.goldAllTime||0)+2;} /* MVP: no coins for quotes (not in the MVP economy); quote is still saved */
      addSkillXp('Аналитика',1);checkAchievements();
    } /* no locks → no coins */
    save();
    if(!R.book||R.book.id!==bid)return;
    if(!geo)markInContent(t,c,n);else pdfHlRefresh();hlFlash(bid,q);
  };
  if(withNote){ /* 20.10: our sheet instead of the system prompt; «Отмена» saves nothing */
    selDone();
    return rqAsk({t:'Заметка к цитате',p:'«'+t.slice(0,140)+(t.length>140?'…':'')+'»',ok:'Сохранить',input:ed?ed.q.note||'':''}).then(v=>{if(v!==null)commit(v);else if(ed){(S.quotes[bid]=S.quotes[bid]||[]).push(ed.q);(S.hl[bid]=S.hl[bid]||[]).push(ed.q.text);save();quoteReselectUndo();}});
  }
  commit('');selDone();
}
function copyText(t){
  try{navigator.clipboard.writeText(t);}
  catch(e){
    const ta=document.createElement('textarea');ta.value=t;
    document.body.appendChild(ta);ta.select();
    try{document.execCommand('copy');}catch(_){/* ignore */}
    ta.remove();
  }
}
el('spColors').onclick=(e)=>{const b=e.target.closest&&e.target.closest('button');if(!b)return;if(b.id==='spOwn')hlOwnOpen();else if(b.dataset.c)addQuote(false,b.dataset.c);};
el('spNote').onclick=()=>addQuote(true);
el('spDel').onclick=quoteDel;
/* 26.10 (Джессика): «Расширить» — the whole sentence around the selection, pressed again — the whole paragraph(s) */
function selGrow(){
  const s=window.getSelection();if(!s||!s.rangeCount||s.isCollapsed)return;const rg=s.getRangeAt(0),c=el('content');
  const par=function(n){const e=n.nodeType===3?n.parentElement:n;return e&&e.closest&&e.closest('#content p');};
  const p0=par(rg.startContainer),p1=par(rg.endContainer);if(!p0||!p1||!c.contains(p0))return;
  const off=function(p,n,o){const r=document.createRange();r.setStart(p,0);r.setEnd(n,o);return r.toString().length;};
  const at=function(p,k){const w=document.createTreeWalker(p,NodeFilter.SHOW_TEXT);let n,last=null;while((n=w.nextNode())){if(k<=n.nodeValue.length)return [n,k];k-=n.nodeValue.length;last=n;}return last?[last,last.nodeValue.length]:[p,0];};
  const t0=p0.textContent,t1=p1.textContent,a=off(p0,rg.startContainer,rg.startOffset),b=off(p1,rg.endContainer,rg.endOffset);
  const re=/[.!?…]+[»"”)\]]*(?=\s|$)/g;let sa=0,sb=t1.length,m;
  while((m=re.exec(t0))&&m.index+m[0].length<=a)sa=m.index+m[0].length;
  re.lastIndex=0;while((m=re.exec(t1))){if(m.index+m[0].length>=b){sb=m.index+m[0].length;break;}}
  while(sa<t0.length&&/\s/.test(t0[sa]))sa++;
  const pa=t0.length-t0.replace(/^\s+/,'').length,pb=t1.replace(/\s+$/,'').length;
  if(a<=sa&&b>=sb){sa=pa;sb=pb;} /* already the sentence → the paragraph */
  const A=at(p0,sa),B=at(p1,sb);try{s.setBaseAndExtent(A[0],A[1],B[0],B[1]);}catch(e){}
}
el('spGrow').onclick=selGrow;
el('spMini').onclick=function(){SA.mini=false;selMiniApply();selPlace();};
el('spFold').onclick=function(){SA.mini=true;selMiniApply();selPlace();};
/* 26.10 (Джессика): «Изменить границы» of a saved quote (text books) — its marks become a selection with handles; a colour or «Заметка» saves it
   in place of the old one (note, date and place kept), leaving the selection puts the old quote back as it was */
let QED=null;
/** 06.11: the two ends of a tapped quote in the text: [[node,offset],[node,offset]] (a PDF: the characters under its boxes on the drawn pages) */
function sqEnds(sq){
  if(!sq||!R.book)return null;
  if(R.mode!=='pdf'){const ms=sq.ms.filter(m=>m.isConnected);if(!ms.length)return null;
    const tn=function(m,last){const w=document.createTreeWalker(m,NodeFilter.SHOW_TEXT);let n,f=null,l=null;while((n=w.nextNode())){if(!n.nodeValue.length)continue;if(!f)f=n;l=n;}return last?l:f;};
    const a=tn(ms[0]),z=tn(ms[ms.length-1],true);return a&&z?[[a,0],[z,z.nodeValue.length]]:null;}
  let a=null,z=null;const rg=document.createRange();
  pdfParts(sq.q).slice().sort((x,y)=>x.p-y.p).forEach(function(x){
    const tl=typeof PS!=='undefined'&&PS.on?document.querySelector('#pdfScroll .psl[data-n="'+x.p+'"] > .textLayer'):(x.p===R.page?el('pdfText'):null);if(!tl)return;
    const b=tl.getBoundingClientRect();if(!b.width||!b.height)return;const bx=hlLines(x.r).map(k=>[k[0],k[1]+(x.v===2?0:k[3]*0.23),k[2],k[3]]);if(!bx.length)return;
    const w=document.createTreeWalker(tl,NodeFilter.SHOW_TEXT);let n;
    while((n=w.nextNode())){if(n.parentNode&&n.parentNode.closest('.pdfhls'))continue;const v=n.nodeValue;
      for(let i=0;i<v.length;i++){if(/\s/.test(v[i]))continue;rg.setStart(n,i);rg.setEnd(n,i+1);const r=rg.getClientRects()[0];if(!r)continue;
        const cx=(r.left+r.width/2-b.left)/b.width,cy=(r.top+r.height/2-b.top)/b.height;
        if(bx.some(k=>cx>=k[0]-0.004&&cx<=k[0]+k[2]+0.004&&cy>=k[1]-0.004&&cy<=k[1]+k[3]+0.004)){if(!a)a=[n,i];z=[n,i+1];}}}});
  return a&&z?[a,z]:null;
}
function quoteReselect(){
  const sq=SQ;if(!sq)return false;
  if(R.mode==='pdf'){ /* 06.11: a PDF quote — its boxes go, its words become the selection with handles; a colour saves it in place of the old one */
    const e=sq.ends||sqEnds(sq);if(!e)return false;quoteClose();el('selpop').classList.add('hidden');
    QED={bid:sq.bid,q:sq.q,wait:false,pdf:true};SU.a=null;pdfHlRefresh();
    const s=window.getSelection();s.removeAllRanges();SM.prog=true;try{s.setBaseAndExtent(e[0][0],e[0][1],e[1][0],e[1][1]);}catch(er){}SM.prog=false;return smFromSel();}
  const ms=sq.ms.filter(m=>m.isConnected);if(!ms.length)return false;
  quoteClose();let a=null,z=null;
  ms.forEach(m=>{const t=document.createTextNode(m.textContent);m.replaceWith(t);if(!a)a=t;z=t;});
  QED={bid:sq.bid,q:sq.q,wait:false};SU.a=null;
  const s=window.getSelection();s.removeAllRanges();SM.prog=true;s.setBaseAndExtent(a,0,z,z.nodeValue.length);SM.prog=false;return smFromSel(); /* 28.10: our handles move its borders */
}
function quoteReselectUndo(){const e=QED;QED=null;if(!e||!R.book||R.book.id!==e.bid)return;if(e.pdf){pdfHlRefresh();return;}if((S.quotes[e.bid]||[]).indexOf(e.q)<0)return;markInContent(e.q.text,hlKey(e.q.c),e.q.n||0);}
el('spEdit').onclick=quoteReselect;
el('spAll').onclick=()=>{selDone();renderPanel('qts');el('panel').classList.remove('hidden');el('sheet').classList.add('hidden');};

/* --- перевод по выделению: js/translate.js (21.10) --- */
function addWord(){
  const t=selText();if(!t)return;
  const word=t.trim().replace(/\s+/g,' ').slice(0,60);if(!word)return;
  let ctx='';
  try{const sel=window.getSelection();const full=(sel&&sel.anchorNode&&sel.anchorNode.textContent)||'';const i=full.indexOf(word);
    if(i>=0){let a=Math.max(full.lastIndexOf('.',i),full.lastIndexOf('!',i),full.lastIndexOf('?',i));let b=full.indexOf('.',i+word.length);ctx=full.slice(a+1,(b>0?b+1:i+word.length+80)).trim().slice(0,160);}}catch(e){}
  S.vocab=S.vocab||[];
  if(!S.vocab.some(v=>v.w.toLowerCase()===word.toLowerCase())){S.vocab.push({w:word,ctx:ctx,book:(R.book||{}).title||'',date:today(),box:0});save();flashMsg('«'+word+'» — в словарь');}
  else flashMsg('Уже в словаре');
  selDone();
}
if(el('spWord'))el('spWord').onclick=addWord;
el('spCopy').onclick=()=>{
  const st=selStats(),t=rqSelPlain()||(st.n>2?st.t:selText()); /* 28.10: a PDF selection over pages — all of it */
  if(t&&R.book){copyText('«'+t+'» — '+R.book.title+', '+R.book.author);flashMsg('Скопировано: '+t.length.toLocaleString('ru-RU')+' '+smPl(t.length,'знак','знака','знаков'),{kind:'info',icon:'copy'});} /* 28.10: «непонятно, что я скопировал» */
  if(PQ&&R.book&&PQ.bid===R.book.id){PQ=null;pdfHlRefresh();}
  selDone();
};
document.addEventListener('keydown',e=>{
  if(el('reader').classList.contains('hidden'))return;
  if(e.target&&e.target.closest&&e.target.closest('input,textarea,[contenteditable]'))return; /* 20.10: typing a note never turns the page */
  if(e.key==='ArrowRight'||e.key===' ')goPage(R.page+1,true);
  if(e.key==='ArrowLeft')goPage(R.page-1,true);
  if(e.key==='Escape')readerBack();
});
/* --- жесты: свайп, щипок-зум, панорамирование --- */
let tx0=null,pinch0=null,zoom0=1,panStart=null,suppressClick=false,mdrag=null,bright=null;
/* Text pinch = font size (Интерфейс): the text layer is NEVER scaled. During the gesture only a tiny
   «Aa N» hint changes; on the first finger up → ONE reflow via setFontSizeKeepPos. */
let pinchSize0=19,pinchTarget=0,pinchQuietUntil=0;
function tDist(e){const a=e.touches[0],b=e.touches[1];return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);}
function pinchSizeFor(k){if(Math.abs(k-1)<0.08)return pinchSize0;return Math.max(14,Math.min(30,Math.round(pinchSize0*k)));}
function showPinchHint(n){
  const h=el('pinchHint'),v=el('pinchHintN');if(!h)return;
  if(v&&v.textContent!==String(n))v.textContent=n;
  h.classList.toggle('pct',R.mode==='pdf'); /* pdf: «150%», text: «Aa 21» */
  if(h.classList.contains('hidden'))h.classList.remove('hidden');
}
function hidePinchHint(){const h=el('pinchHint');if(h&&!h.classList.contains('hidden'))h.classList.add('hidden');}
function endTextPinch(){
  hidePinchHint();
  const t=pinchTarget;pinchTarget=0;pinchQuietUntil=Date.now()+450;
  if(t&&t!==SET.size)setFontSizeKeepPos(t);
}
el('viewer').addEventListener('gesturestart',e=>{e.preventDefault();}); /* iOS Safari: no native page zoom in the reader */
let ty0=null,tt0=0;
el('viewer').addEventListener('touchstart',e=>{
  if(R.mode==='pdf'){pdfTouchStart(e);return;}
  if(e.touches.length===2&&!rqRx().gest.pinch){tx0=null;bright=null;return;} /* 29.10 SET.rx.gest.pinch off: two fingers do nothing */
  if(e.touches.length===2){pinch0=tDist(e);zoom0=R.zoom||1;tx0=null;bright=null;pinchSize0=SET.size;pinchTarget=SET.size;if(R.mode!=='pdf')showPinchHint(SET.size);return;}
  if(pinch0||e.touches.length>2)return;
  ty0=e.touches[0].clientY;tt0=Date.now();
  tx0=e.touches[0].clientX;
  bright=(tx0-el('viewer').getBoundingClientRect().left<28&&!rqScrollMode()&&rqRx().gest.bright)?{x0:tx0,y0:e.touches[0].clientY,d0:SET.bright==null?1:SET.bright}:null; // жест яркости у левого края (в прокрутке палец у края прокручивает); 28.10: тап и свайп оттуда тоже листают
},{passive:true});
el('viewer').addEventListener('touchmove',e=>{
  if(R.mode==='pdf'){pdfTouchMove(e);return;}
  if(bright&&SM.lpHeld)bright=null; /* 11.11: a long press at the left edge selects, it does not dim */
  if(bright&&e.touches.length===1){
    const dy=e.touches[0].clientY-bright.y0,dx=e.touches[0].clientX-bright.x0;
    if(!bright.mv){if(Math.abs(dy)>10&&Math.abs(dy)>Math.abs(dx)*1.2){bright.mv=true;tx0=null;}else{if(Math.abs(dx)>12)bright=null;return;}} /* 28.10: яркость только вертикальным ведением */
    SET.bright=Math.round(Math.max(0.3,Math.min(1,bright.d0-dy/400))*100)/100; /* 18.10: own brightness (the edge is the text column's) */
    rqLightApply();
    return;
  }
  if(e.touches.length===2&&pinch0){
    if(R.mode!=='pdf'){
      if(e.cancelable)e.preventDefault(); /* belt & braces with touch-action:none — browser must not zoom the page */
      const t=pinchSizeFor(tDist(e)/pinch0);
      if(t!==pinchTarget){pinchTarget=t;showPinchHint(t);} /* «Aa N» follows the fingers; text reflows once on touchend */
      return;
    }
    return;
  }
},{passive:false});
el('viewer').addEventListener('touchend',e=>{
  if(R.mode==='pdf'){pdfTouchEnd(e);return;}
  if(SM.lpHeld){tx0=null;bright=null;return;} /* 04.11: the end of a long press (and its drag) is not a swipe / tap; 11.11: nor does it leave the brightness gesture armed for the next swipe */
  if(bright){const mv=bright.mv;bright=null;if(mv){tx0=null;SET.bright=Math.round(SET.bright*20)/20;saveSet();applySet();flashMsg('Яркость '+Math.round(SET.bright*100)+'%',{kind:'info',icon:'sun'});return;}}
  if(pinch0){
    pinch0=null;tx0=null;
    endTextPinch(); // текст: щипок = размер шрифта, один рефлоу после жеста
    return;
  }
  if(Date.now()<pinchQuietUntil){tx0=null;return;} /* second finger lifting after a pinch is not a swipe */
  if(tx0===null)return;
  const ct=e.changedTouches[0];
  const dx=ct.clientX-tx0,dy=ct.clientY-(ty0==null?ct.clientY:ty0);tx0=null;
  if((flipGet().swipe!==false)&&Math.abs(dx)>50&&(!rqScrollMode()||Math.abs(dx)>Math.abs(dy)*1.5)){fsResume();goPage(R.page+(dx<0?1:-1),true);return;} /* 28.10: свайп не переворачивается «Поменять стороны» — палец сам показывает направление */
  /* short, still touch = tap (not on buttons / selection popup) */
  if(Math.abs(dx)<12&&Math.abs(dy)<12&&Date.now()-tt0<450&&e.touches.length===0&&
     !(e.target&&e.target.closest&&e.target.closest('button,a,input,#selpop'))){
    touchTapAt=Date.now();viewerTap(ct.clientX,ct.clientY);
  }
},{passive:true});
/* 28.10 (ревизия чтения, баг 5): поля слева и справа от колонки текста — тоже страница: тап листает, свайп листает */
let mg0=null;
function rqMarginHit(e,t){if(R.mode==='pdf'||e.target!==el('reader'))return false;const r=el('viewer').getBoundingClientRect();return t.clientY>=r.top&&t.clientY<=r.bottom&&(t.clientX<r.left||t.clientX>r.right);}
function rqMarginTap(x,y){if(SM.on||selText()){selDone();return;} /* 10.11: a tap on a margin while selecting clears the selection */const r=el('viewer').getBoundingClientRect();viewerTap(Math.max(r.left+1,Math.min(r.right-1,x)),y);}
el('reader').addEventListener('touchstart',e=>{mg0=null;if(e.touches.length===1&&rqMarginHit(e,e.touches[0]))mg0={x:e.touches[0].clientX,y:e.touches[0].clientY,t:Date.now()};},{passive:true});
el('reader').addEventListener('touchend',e=>{
  const m=mg0;mg0=null;if(!m||e.touches.length)return;
  const ct=e.changedTouches[0],dx=ct.clientX-m.x,dy=ct.clientY-m.y;
  if(flipGet().swipe!==false&&!rqScrollMode()&&Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5){touchTapAt=Date.now();fsResume();goPage(R.page+(dx<0?1:-1),true);return;}
  if(Math.abs(dx)<12&&Math.abs(dy)<12&&Date.now()-m.t<450){touchTapAt=Date.now();rqMarginTap(ct.clientX,ct.clientY);}
},{passive:true});
el('reader').addEventListener('click',e=>{if(Date.now()-touchTapAt<800||!rqMarginHit(e,e))return;rqMarginTap(e.clientX,e.clientY);});
el('viewer').addEventListener('touchcancel',()=>{if(R.mode==='pdf'){P.g=null;hidePinchHint();pdfApply();return;}if(pinch0){pinch0=null;tx0=null;if(R.mode!=='pdf')endTextPinch();}},{passive:true});
/* мышь: Ctrl+колесо — зум, колесо — листание, перетаскивание — панорама */
el('viewer').addEventListener('wheel',e=>{
  if(el('reader').classList.contains('hidden'))return;
  if(R.mode==='pdf'){pdfWheel(e);return;}
  if(e.ctrlKey){e.preventDefault();setFontSizeKeepPos(SET.size+(e.deltaY<0?1:-1));return;}
  if(rqScrollMode())return; /* scroll mode: the wheel scrolls natively */
  e.preventDefault();
  goPage(R.page+(e.deltaY>0?1:-1),true);
},{passive:false});
window.addEventListener('resize',relayout);
el('btnBack').onclick=function(){readerBack();}; /* ← = one history step; popstate closes the book */

/* --- панель: оглавление / закладки / цитаты --- */
let panelTab='toc';
el('btnPanel').onclick=()=>{renderPanel(panelTab);el('panel').classList.toggle('hidden');el('sheet').classList.add('hidden');};
el('panelClose').onclick=()=>el('panel').classList.add('hidden');
el('tabToc').onclick=()=>renderPanel('toc');
el('tabMarks').onclick=()=>renderPanel('marks');
el('tabQts').onclick=()=>renderPanel('qts');
/* 22.10 (Джессика): no «Поиск» tab in «Навигация» — search is the magnifier in the header only (js/book-find.js) */
el('btnFind').onclick=()=>bfOpen();
el('tabGrid').onclick=()=>renderPanel('grid');
/* 21.10 (Джессика: «нажимаю на цитату — бросает в ебеня»): the quote's own page, not a guess from b.text (a PDF has no b.text → page 1).
   Text book: where its words are in the laid-out text. PDF: q.pdf.p; an older PDF quote without it is looked up page by page once, then remembered. */
/* 28.10 (Джессика: «пусть там отмечается, на какой странице цитата»): the quote's page now — text book: where its highlight (or its words) stand
   in the laid-out text, so it follows the font size; PDF: q.pdf.p. -1 = not found (an older PDF quote without q.pdf until it is opened once) */
function quoteKeys(t){const a=bfNorm(String(t||'')).trim(),c=a.replace(/ {2,}/g,' ');return [a.slice(0,60),c.slice(0,60),c.replace(/-? /g,'').slice(0,30)].filter(Boolean);}
/** the quote's marks in #content (its occurrence among the same words) */
function quoteMarksOf(b,q){if(/\n/.test(q.text))return quoteMarks(q);const ms=[...el('content').querySelectorAll('mark')].filter(x=>x.textContent===q.text),m=ms[Math.max(0,hlSame(b.id,q.text).indexOf(q))];return m?[m]:[];}
function quotePage(b,q){
  if(R.mode==='pdf')return q.pdf&&Number.isInteger(q.pdf.p)&&q.pdf.p>=0&&q.pdf.p<R.pageCount?q.pdf.p:-1;
  const mk=quoteMarksOf(b,q)[0];
  if(mk&&mk.firstChild&&mk.firstChild.nodeType===3){const p=pageOfAnchor({node:mk.firstChild,offset:0});if(p>=0)return p;}
  const T=bfTextIndex(),ks=quoteKeys(q.text);let o=T.low.indexOf(ks[0]);if(o<0)o=T.low.indexOf(ks[1]);
  if(o>=0){const a=bfNodeAt(T,o,false);if(a)return Math.max(0,pageOfAnchor(a));}
  return -1;
}
function quotePageLabel(p){return R.mode==='pdf'?pdfLabel(p):String(p+1);}
async function quoteGo(i){
  const b=R.book,q=b&&(S.quotes[b.id]||[])[i];el('panel').classList.add('hidden');if(!q)return;
  const pdf=R.mode==='pdf',from=pdf&&typeof P!=='undefined'&&P.shown>=0?P.shown:R.page;let p=-1;
  p=quotePage(b,q);
  if(pdf){
    if(p<0){const ks=quoteKeys(q.text);flashMsg('Ищу цитату в книге…');const doc=R.pdf;
      for(let k=0;k<R.pageCount&&p<0;k++){const n=(from+k)%R.pageCount,tx=bfNorm(await bfPdfText(n));if(R.pdf!==doc)return;const t2=tx.replace(/ {2,}/g,' ');
        if(tx.indexOf(ks[0])>=0||t2.indexOf(ks[1])>=0||(ks[2]&&t2.replace(/-? /g,'').indexOf(ks[2])>=0))p=n;}
      if(p>=0){q.pdf={p:p,r:[]};save();}}
  }
  if(p<0){rqAlert('Не нашёл это место в книге');return;}
  rqJumpFromReading(p);
}
/** 28.10 (Джессика: «удалять цитаты прямо во время чтения»): the bin on a row in «Навигация → Цитаты» — asks, then removes the quote and its highlight */
function quoteDelAt(i){
  const b=R.book,q=b&&(S.quotes[b.id]||[])[i];if(!q)return;const t=String(q.text).replace(/\s*\n\s*/g,' ');
  rqAsk({t:'Удалить цитату?',p:'«'+t.slice(0,140)+(t.length>140?'…':'')+'»'+(q.note?' — и заметку к ней':''),ok:'Удалить',danger:true}).then(v=>{
    if(!v||(S.quotes[b.id]||[]).indexOf(q)<0)return;
    const ms=R.mode==='pdf'||!R.book||R.book.id!==b.id?[]:quoteMarksOf(b,q);
    if(SQ&&SQ.q===q){quoteClose();el('selpop').classList.add('hidden');}
    qOpen.i=-1;quoteRemove({bid:b.id,q,ms});if(panelTab==='qts')renderPanel('qts',{keep:true});
  });
}
let qOpen={bid:null,i:-1};
function quoteToggle(i){qOpen.i=qOpen.i===i?-1:i;renderPanel('qts');const on=el('panelBody').querySelector('.pq.on');if(on)try{on.scrollIntoView({block:'nearest'});}catch(e){}}
function jumpRatio(fr){rqJumpFromReading(Math.round(fr*(R.pageCount-1)));el('panel').classList.add('hidden');}
/* audit 19.10 FR-03: a TXT without a stored toc gets one from its «Глава N» / «Часть N» lines (memory only, never written) */
let __txtToc={id:null,toc:[]};
function tocOf(b){if(!b)return [];if(b.toc&&b.toc.length)return b.toc;
  if(b.type==='pdf')return (R&&R.book===b&&R.pdfToc)||[]; /* 20.10: PDF bookmarks [{t,page}], memory only (bfPdfOutline) */
  if(!b.text)return [];if(__txtToc.id===b.id)return __txtToc.toc;
  const out=[],re=/(^|\n)[ \t]*((?:Глава|ГЛАВА|Часть|ЧАСТЬ)[ \t]+[^\n]{1,60})/g;let m;
  while((m=re.exec(b.text))&&out.length<400)out.push({t:m[2].trim(),off:m.index+m[1].length});
  __txtToc={id:b.id,toc:out.length>=2?out:[]};return __txtToc.toc;}
/* 21.10: the chapter being read is marked in «Главы» (the last one that starts on or before the current page) */
function tocCur(b,toc){if(tocCur._k===b.id+'|'+R.page+'|'+R.pageCount)return tocCur._v;const pg=R.mode==='pdf'&&typeof P!=='undefined'&&P.shown>=0?P.shown:R.page;let c=-1,cp=-1;
  toc.forEach(function(x,i){const p=tocPg(b,x);if(p<=pg&&(c<0||p>=cp)){c=i;cp=p;}});
  tocCur._k=b.id+'|'+R.page+'|'+R.pageCount;tocCur._v=c;return c;}
/* 21.10 (Джессика: «вместо слова "читаете" значок»): each skin its own mark (Бабочковый / Небесный draw theirs in skins.css) */
function tocNowIcon(){const k=document.documentElement.dataset.skin||'';return k==='ellada'?'amphora':k==='pencil'?'pencil':k==='starry'?'compass':'book-open';}
/* 22.10 (Джессика: «накидай идей, как улучшить навигацию в "Главах"»): a line on top «Глава K из N · книга прочитана на P%»;
   every chapter shows its page; chapters already behind get a check; the chapter being read says how far into it you are
   and how many pages are left in it; PDF sub-bookmarks are indented. */
/* 28.10: a chapter title drawn in the text (.rq-h, js/reader.js rqBodyHtml) gives its exact page; else the share of the text */
function tocDomPage(b,x){if(R.mode!=='text'||!R.book||R.book!==b)return -1;const i=tocOf(b).indexOf(x);if(i<0)return -1;
  const e=el('content').querySelector('p[data-toc="'+i+'"]');if(!e)return -1;const r=e.getClientRects()[0];if(!r)return -1;const c=el('content').getBoundingClientRect();
  return rqScrollMode()?Math.floor((r.top-c.top+2)/R.step):Math.floor((r.left-c.left+2)/R.step);}
function tocPg(b,x){const N=Math.max(1,R.pageCount),len=b.text&&b.text.length||0,d=x.page==null?tocDomPage(b,x):-1;return Math.max(0,Math.min(N-1,x.page!=null?x.page:d>=0?d:(len?Math.round(x.off/len*(N-1)):0)));}
function tocPgLabel(p){return R.mode==='pdf'&&typeof pdfLabel==='function'?pdfLabel(p):String(p+1);}
function tocRows(b,toc){
  const cur=tocCur(b,toc),N=Math.max(1,R.pageCount),pg=R.mode==='pdf'&&typeof P!=='undefined'&&P.shown>=0?P.shown:R.page;
  const pct=function(a,z){return Math.max(0,Math.min(100,Math.round(a/Math.max(1,z)*100)));};
  let h='<div class="ptocsum">'+(cur>=0?'Глава '+(cur+1)+' из '+toc.length+' · ':'')+'книга прочитана на '+pct(pg,N-1)+'%</div>';
  toc.forEach(function(ch,i){
    const st=tocPg(b,ch),nx=i+1<toc.length?tocPg(b,toc[i+1]):N,end=Math.max(st,nx-1),on=i===cur,done=cur>=0&&i<cur;
    const lv=ch.lvl>0?' style="padding-left:'+(12+14*Math.min(3,ch.lvl))+'px"':'';
    const sub=on?tocChapterProgress(pct(pg-st+1,end-st+1),end-pg):'';
    h+='<button class="prow'+(on?' on':'')+(done?' pdone':'')+'"'+(on?' aria-current="true"':'')+lv+' onclick="jumpToc('+i+')">'+
      '<span class="pcol"><span class="ptt">'+esc(ch.t)+'</span>'+sub+'</span>'+
      (done?'<span class="pck" role="img" aria-label="Прочитано">'+rqIcon('check',14)+'</span>':'')+
      '<span class="ppg" aria-label="страница '+tocPgLabel(st)+'">'+tocPgLabel(st)+'</span>'+
      (on?'<span class="pnow" role="img" aria-label="Читаете" title="Читаете">'+rqIcon(tocNowIcon(),18)+'</span>':'')+'</button>';});
  return h;
}
function tocChapterProgress(percent,remaining){
  const pages=remaining>0?'ещё '+remaining+' стр.':'последняя страница';
  return '<small class="psub">'+percent+'% главы · '+pages+'</small>'+
    '<span class="ptocbar" aria-hidden="true"><i style="width:'+percent+'%"></i></span>';
}
function jumpToc(i){
  const b=R.book,toc=tocOf(b);if(!toc[i])return;
  /* 25.10 (Джессика: «хочу выходить из "Глав" сама»): the book moves to the chapter behind the panel; the list stays open,
     where it was, with the mark on the new chapter */
  rqJumpFromReading(tocPg(b,toc[i]));
  const redo=function(){if(el('panel').classList.contains('hidden')||panelTab!=='toc')return;const bd=el('panelBody'),y=bd.scrollTop;tocCur._k=null;renderPanel('toc',{keep:true});bd.scrollTop=y;};
  redo();setTimeout(redo,350); /* PDF: the page lands a moment later */
}
/* 28.10 (ревизия чтения, баг 14): дата закладки по-русски — «28 октября», другой год — «28 октября 2025». Хранится как была (ГГГГ-ММ-ДД). */
const RQ_MON=['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
function rqDayRu(d){const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(d||''));if(!m||+m[2]<1||+m[2]>12)return String(d||'');
  return (+m[3])+' '+RQ_MON[+m[2]-1]+(+m[1]!==new Date().getFullYear()?' '+m[1]:'');}
function delMark(i){const ms=S.marks[(R.book||{}).id]||[];ms.splice(i,1);save();renderPanel('marks');}
function renderPanel(tab,o){
  panelTab=tab;rqGridStop();
  [['tabToc','toc'],['tabMarks','marks'],['tabQts','qts'],['tabGrid','grid']]
    .forEach(([bid,t])=>el(bid).classList.toggle('on',t===tab));
  const body=el('panelBody');const b=R.book;
  if(!b){body.innerHTML='<div class="pempty">Откройте книгу</div>';return;}
  if(tab==='grid'){rqGridRender(body);return;} /* 18.10: real page thumbnails, js/page-grid.js */
  if(tab==='toc'){
    const toc=tocOf(b);
    body.innerHTML=toc.length?tocRows(b,toc):'<div class="pempty">'+rqIcon('list',32)+'<div>У этой книги нет оглавления</div></div>';
    const on=!(o&&o.keep)&&body.querySelector('.prow.on');if(on)requestAnimationFrame(function(){try{on.scrollIntoView({block:'center'});}catch(e){}}); /* 21.10: a long contents opens at the chapter being read */
  }else if(tab==='marks'){
    const ms=S.marks[b.id]||[];
    body.innerHTML='<button class="prow add" onclick="addBookmark();renderPanel(\'marks\')">'+rqIcon('plus',16)+'Закладка на текущей странице</button>'+
      ms.map((m,i)=>'<div class="prow"><button style="flex:1;text-align:left" onclick="jumpRatio('+m.ratio.toFixed(4)+')">'+rqIcon('bookmark',14)+' Стр. '+m.page+(m.t?' <span class="mkt">«'+esc(m.t)+'»</span>':'')+'</button><span style="font-size:11px;color:var(--muted)">'+esc(rqDayRu(m.date))+'</span><button onclick="delMark('+i+')" style="color:var(--muted)">✕</button></div>').join('');
  }else{
    if(qOpen.bid!==b.id)qOpen={bid:b.id,i:-1};
    /* 22.10 (Джессика: «при нажатии на цитату она будет выделяться (у каждого скина по-своему) и раскрываться полностью»):
       a tap opens the quote in the list — whole text and note, the skin's own «current» look (.prow.on), «Открыть в книге» goes there.
       28.10: search, colour filter, order, export, card, «Объясни» / «Обсудить» — js/quotes.js */
    qlPanel(body,b);
  }
}

/* --- озвучка (TTS): непрерывная, с авто-переходом по страницам --- */
let speaking=false,ttsOn=false;
/* audit 15.10 (Маня): listening is not reading — while read-aloud is on, the tracker counts no minutes (no ring, XP, coins, streak).
   Stop → counting back to the normal rule (MVP always; full UI only with the timer on). */
function ttsCount(on){if(typeof __tracker!=='undefined'&&__tracker&&__tracker.isRunning&&__tracker.isRunning())__tracker.setCounting(on&&!R.paused&&!uiCov?(isMvp()||!!R.timerOn):false);} /* 25.10: the pause (and 06.11 a sheet over the page) holds after read-aloud stops */

/* ===== Пауза (Джессика 25.10: «маленькую полупрозрачную кнопочку в виде круга, которую можно перемещать по всему экрану… в настройках её
   можно спрятать… на паузе опыт и монеты и статистика никак не меняются… если человек очень быстро листает книгу, то пауза сама включается»)
   R.paused: false | 'me' (tapped) | 'auto' (PAUSE_FAST fast turns in a row; ends by itself once a page stays on screen past the own-pace floor).
   Paused = the tracker does not count: no minutes, pages, XP, coins, streak or read spans. Test site only (honestOn). */
const PAUSE_FAST=5;let pauseIv=null;
function pauseOn(){return honestOn()&&!!R.book;}
function pauseApply(){
  if(__tracker&&__tracker.isRunning&&__tracker.isRunning())__tracker.setCounting(!R.paused&&!ttsOn&&!uiCov&&(isMvp()||!!R.timerOn));
  const b=el('rqPause');if(b){b.classList.toggle('on',!!R.paused);b.setAttribute('aria-pressed',R.paused?'true':'false');
    b.setAttribute('aria-label',R.paused?'Продолжить счёт':'Пауза');b.innerHTML=rqIcon(R.paused?'play':'pause',22);}
  const rd=el('reader');if(rd)rd.classList.toggle('paused',!!R.paused);
  clearInterval(pauseIv);pauseIv=R.paused==='auto'?setInterval(pauseCheck,1000):null;
  try{document.dispatchEvent(new CustomEvent('rq-pause',{detail:{paused:R.paused||false}}));}catch(e){} /* «Фокус»: the pomodoro circle shows «на паузе» */
}
/** 25.10: false | 'me' | 'auto' — for other features (the pomodoro circle) */
function rqPaused(){return (typeof R!=='undefined'&&R&&R.paused)||false;}
function pauseSet(mode,quiet){R.paused=mode||false;pauseApply();
  if(quiet)return;
  flashMsg(mode==='auto'?'Пауза: листаешь быстро. Задержишься на странице, и счёт пойдёт сам':mode?'Пауза: время, опыт и монеты не идут':'Счёт продолжается','info');}
function pauseReset(){R.paused=false;clearInterval(pauseIv);pauseIv=null;pauseShow();uiCov=false;covStart();pauseApply();}
/* ===== Не чтение (Джессика 06.11: «я просто листал настройки… Если человек копается в настройках, то пусть таймер не засчитывает чтение»)
   While anything covers the page — a sheet (Aa, contents, AI, translation, dictionary, search…), a dialog, the side menu or another screen —
   the tracker does not count, exactly like the pause (no minutes, pages, XP, coins, streak). Checked by what is actually on top of the
   middle of the screen (elementFromPoint), every 0.7 s and right after every tap. The thin top/bottom bars do not stop the clock. Test site only. */
let uiCov=false,covIv=null;
const READ_SURF='#viewer,#pdfScroll,#pdfWrap,#navPrev,#navNext,#rqPause,#selpop,#txtBack,#pdfBack,#jumpBack,#pgTip,#pinchHint,#timerHint';
function readerCovered(){
  const r=el('reader');if(!r||r.classList.contains('hidden')||!r.getClientRects().length)return true;
  const x=innerWidth/2;let off=0;
  [0.4,0.55,0.7].forEach(function(f){const h=document.elementFromPoint(x,innerHeight*f);
    if(!h||!r.contains(h)||!(h===r||h.closest(READ_SURF)))off++;});
  return off>=2;
}
function covCheck(){
  if(!pauseOn()||!__tracker||!__tracker.isRunning||!__tracker.isRunning()){uiCov=false;return;}
  const c=readerCovered();if(c!==uiCov){uiCov=c;pauseApply();}
}
function covStart(){clearInterval(covIv);covIv=pauseOn()?setInterval(covCheck,700):null;}
function covStop(){clearInterval(covIv);covIv=null;uiCov=false;}
document.addEventListener('click',function(){if(covIv)setTimeout(covCheck,80);},true);
/* 06.11 автолистание: a finger or a key in the open reader is a sign of life (the autoscroll rule needs one every 5 min) */
['pointerdown','keydown'].forEach(function(t){document.addEventListener(t,function(){if(covIv&&__tracker&&__tracker.touched)__tracker.touched();},true);});
/** after every page shown and every second of an auto-pause */
function pauseCheck(){
  if(!pauseOn()||!__tracker||!__tracker.isRunning||!__tracker.isRunning())return;
  const s=__tracker.snapshot();
  if(!R.paused&&s.fastRun>=PAUSE_FAST)pauseSet('auto');
  else if(R.paused==='auto'&&s.pageAgeMs>=s.minSecMs)pauseSet(false);
}
function pauseShow(){
  const b=el('rqPause');if(!b)return;
  const on=pauseOn()&&SET.pauseBtn!==false;b.hidden=!on; /* 28.10: a header button, no position (SET.pauseXY is kept, unused) */
}
(function wirePause(){const b=el('rqPause');if(!b)return;b.addEventListener('click',function(e){e.stopPropagation();pauseSet(R.paused?false:'me');});})();
/* Джессика 16.10: the bare «stop» square read as a glitch. Listening = a pause icon on a highlighted button (aria-pressed), stop = the speaker again. */
function ttsBtn(on){const b=el('btnTts');if(!b)return;b.innerHTML=rqIcon(on?'pause':'volume-2');b.classList.toggle('on',!!on);b.setAttribute('aria-pressed',on?'true':'false');
  const l=on?'Остановить озвучку':'Озвучка';b.setAttribute('aria-label',l);b.title=l;}
function ttsStop(){ttsOn=false;speaking=false;ttsCount(true);try{if(window.speechSynthesis)speechSynthesis.cancel();}catch(e){}nttsHalt();ttsBtn(false);}
/* audit 19.10 RD-TTS-01 (R4): no voice → the position never moves. A Russian voice is checked first (voiceschanged, up to 800 ms);
   none → the button looks inactive (aria-disabled) and a toast above the panel says so. The page turns when the speech STARTS
   (onstart / onboundary), never before speak(); a real error (not interrupted / canceled) or an end without a start stops the reading
   and puts the page back where listening began. */
function ttsVoices(){try{return (speechSynthesis.getVoices()||[]).filter(function(v){return /^ru/i.test(v.lang||'');});}catch(e){return [];}}
function ttsVoiceReady(){
  if(!window.speechSynthesis)return Promise.resolve(false);
  if(ttsVoices().length)return Promise.resolve(true);
  return new Promise(function(res){let done=false;const fin=function(){if(done)return;done=true;try{speechSynthesis.removeEventListener('voiceschanged',fin);}catch(e){}res(ttsVoices().length>0);};
    try{speechSynthesis.addEventListener('voiceschanged',fin);}catch(e){}setTimeout(fin,800);});
}
function ttsMarkVoice(ok){const b=el('btnTts');if(!b)return;if(ok||nttsOn())b.removeAttribute('aria-disabled');else b.setAttribute('aria-disabled','true');}
const TTS_NO_VOICE='Голос для чтения не найден. Установите его в настройках телефона';
function ttsFail(msg){if(!ttsOn)return;const p=R.ttsStartPage;ttsStop();
  if(typeof p==='number'&&p!==R.page&&R.book){R.ttsAdv=true;try{goPage(p,false);}finally{R.ttsAdv=false;}}
  flashMsg(msg?'Озвучка остановилась: '+msg:'Озвучка остановилась',msg?{ms:4000}:undefined);}

/* --- нейросетевая озвучка на своём ключе (Джессика 20.10: «нейросетевую озвучку… пользователи подключают свои ключи») ---
   Настройки → «Озвучка». Тот же ttsSay/ttsTextNext/ttsPdfNext, но кусок текста (≤ ~1700 знаков) уходит с телефона прямо в сервис,
   приходит mp3 и играет через <audio>; следующий кусок заказывается, пока играет текущий. Ключ только на устройстве, не в экспорте
   (arch.md 20.10). «Слушать» по-прежнему не считается чтением. */
const TTS_PROV={
  system:{name:'Телефон',tag:'бесплатно'},
  yandex:{name:'Яндекс',voice:'alena',voices:'alena, filipp, ermil, jane, omazh, zahar, madirus',tag:'рубли'},
  openai:{name:'OpenAI',voice:'nova',voices:'alloy, ash, coral, echo, fable, nova, onyx, sage, shimmer'},
  elevenlabs:{name:'ElevenLabs',voice:'JBFqnCBsd6RMkjVDRZzb',voices:'ID голоса из библиотеки ElevenLabs'},
  google:{name:'Google',voice:'ru-RU-Wavenet-D',voices:'ru-RU-Wavenet-A…E, ru-RU-Standard-A…E'},
  /* 05.11 Джессика: «Можем добавить сюда грок и яндекс?» — Яндекс SpeechKit (API v1) и Грок (xAI /v1/tts), тоже на своём ключе */
  xai:{name:'Грок',voice:'eve',voices:'ara, eve, leo, rex, sal'},
  custom:{name:'Другой, как OpenAI',voice:'alloy',voices:'имя голоса сервиса'}
};
function nttsCfg(){const t=S.tts||{};const p=TTS_PROV[t.prov]?t.prov:'system';
  let key=nnKeyClean(t.key);if(!key&&(p==='openai'||p==='yandex'||p==='xai')&&S.ai&&S.ai.prov===p&&S.ai.key)key=S.ai.key; /* тот же ключ, что у ИИ-помощника (OpenAI; 05.11 и Яндекс, Грок) */
  return {prov:p,key:key,voice:t.voice||(TTS_PROV[p].voice||''),base:String(t.base||'').replace(/\/+$/,'')};}
function nttsOn(){try{const c=nttsCfg();return c.prov!=='system'&&!!c.key&&(c.prov!=='custom'||!!c.base);}catch(e){return false;}}
let nttsAudio=null,nttsUrl=null,nttsGen=0;const NTTS_CACHE=new Map();
function nttsHalt(){nttsGen++;if(nttsAudio){try{nttsAudio.pause();nttsAudio.removeAttribute('src');nttsAudio.load();}catch(e){}}
  if(nttsUrl){try{URL.revokeObjectURL(nttsUrl);}catch(e){}nttsUrl=null;}}
async function nttsFetch(text){ /* → Blob mp3; ошибки понятным русским */
  const c=nttsCfg();let r;if(nnKeyBad(c.key))throw new Error(nnKeyBad(c.key));
  const net=async(u,o)=>{try{return await fetch(u,o);}catch(e){throw new Error(navigator.onLine===false?'нет интернета':'нет связи с сервисом');}};
  if(c.prov==='elevenlabs'){
    r=await net('https://api.elevenlabs.io/v1/text-to-speech/'+encodeURIComponent(c.voice)+'?output_format=mp3_44100_64',{method:'POST',
      headers:{'Content-Type':'application/json','xi-api-key':c.key},body:JSON.stringify(Object.assign({text:text,model_id:'eleven_multilingual_v2'},typeof tpVoiceOpts==='function'?tpVoiceOpts('elevenlabs'):{}))});
  }else if(c.prov==='yandex'){ /* SpeechKit v1: параметры формой; ключ сервисного аккаунта (Api-Key) или IAM-токен t1.… (Bearer) */
    r=await net('https://tts.api.cloud.yandex.net/speech/v1/tts:synthesize',{method:'POST',
      headers:{'Content-Type':'application/x-www-form-urlencoded','Authorization':(/^t1\./.test(c.key)?'Bearer ':'Api-Key ')+c.key},
      body:new URLSearchParams(Object.assign({text:text,lang:'ru-RU',voice:c.voice,format:'mp3'},typeof tpVoiceOpts==='function'?tpVoiceOpts('yandex'):{})).toString()});
  }else if(c.prov==='xai'){ /* Грок: ответ сразу mp3; язык auto — книга может быть и не на русском */
    r=await net('https://api.x.ai/v1/tts',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+c.key},
      body:JSON.stringify({text:text,voice_id:c.voice,language:'auto'})});
  }else if(c.prov==='google'){
    r=await net('https://texttospeech.googleapis.com/v1/text:synthesize?key='+encodeURIComponent(c.key),{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({input:{text:text},voice:{languageCode:'ru-RU',name:c.voice},audioConfig:{audioEncoding:'MP3'}})});
  }else{
    const base=c.prov==='custom'?c.base:'https://api.openai.com/v1';
    r=await net(base+'/audio/speech',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+c.key},
      body:JSON.stringify(Object.assign({model:c.prov==='openai'?'gpt-4o-mini-tts':'tts-1',voice:c.voice,input:text,response_format:'mp3'},
        c.prov==='openai'?{instructions:typeof tpVoiceOpts==='function'?tpVoiceOpts('openai').instructions:'Читай по-русски спокойно и выразительно, как аудиокнигу.'}:{}))});
  }
  if(!r.ok){let d=null;try{d=await r.json();}catch(e){}throw new Error(nnHttpErr(r.status,d,c.key)||('сервис ответил '+r.status));}
  if(c.prov==='google'){const d=await r.json();if(!d||!d.audioContent)throw new Error('пустой ответ');
    const bin=atob(d.audioContent),u8=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);return new Blob([u8],{type:'audio/mpeg'});}
  const b=await r.blob();if(!b||!b.size)throw new Error('пустой ответ');return b;
}
function nttsGet(text){ /* один запрос на кусок; держим текущий и следующий */
  if(!NTTS_CACHE.has(text)){const pr=nttsFetch(text);pr.catch(()=>{});NTTS_CACHE.set(text,pr);while(NTTS_CACHE.size>3)NTTS_CACHE.delete(NTTS_CACHE.keys().next().value);}
  return NTTS_CACHE.get(text);
}
function nttsSay(t,onend,onstart,onpos,next){
  const gen=++nttsGen;speaking=true;
  nttsGet(t).then(function(blob){
    if(gen!==nttsGen||!ttsOn)return;
    if(!nttsAudio){nttsAudio=new Audio();nttsAudio.preload='auto';}
    if(nttsUrl)try{URL.revokeObjectURL(nttsUrl);}catch(e){}
    nttsUrl=URL.createObjectURL(blob);const a=nttsAudio;let started=false;
    a.onplaying=function(){if(gen!==nttsGen||started)return;started=true;if(ttsOn&&onstart)onstart();if(next)nttsGet(next);};
    a.ontimeupdate=function(){if(gen!==nttsGen||!ttsOn||!onpos||!a.duration||!isFinite(a.duration))return;onpos(Math.floor(t.length*a.currentTime/a.duration));};
    a.onended=function(){if(gen!==nttsGen||!ttsOn)return;NTTS_CACHE.delete(t);if(onend)onend();};
    a.onerror=function(){if(gen!==nttsGen)return;ttsFail('телефон не смог проиграть звук');};
    a.src=nttsUrl;try{a.playbackRate=rqRx().tts.rate;a.preservesPitch=true;}catch(e){}const pp=a.play();if(pp&&pp.catch)pp.catch(function(e){if(gen===nttsGen&&ttsOn)ttsFail(e&&e.name==='NotAllowedError'?'нажмите «Слушать» ещё раз':'звук не запустился');});
  },function(e){if(gen!==nttsGen||!ttsOn)return;NTTS_CACHE.delete(t);ttsFail(e&&e.message);});
}
function ttsSay(t,onend,onstart,onpos,next){
  if(nttsOn()){nttsSay(t,onend,onstart,onpos,next);return;}
  const u=new SpeechSynthesisUtterance(t);u.lang='ru-RU';
  const v=ttsVoices(),rx=rqRx().tts;if(v.length)try{u.voice=v.find(function(x){return x.voiceURI===rx.voice;})||v[0];}catch(e){} /* 29.10 SET.rx.tts: own voice and speed */
  u.rate=rx.rate;
  let started=false;const t0=Date.now();
  u.onstart=function(){started=true;if(ttsOn&&onstart)onstart();};
  u.onboundary=function(e){if(!started){started=true;if(ttsOn&&onstart)onstart();}if(ttsOn&&onpos&&typeof e.charIndex==='number')onpos(e.charIndex);};
  u.onend=function(){if(!ttsOn)return;if(!started&&Date.now()-t0<1500){ttsFail();return;}if(onend)onend();}; /* an end with no start, at once = no voice */
  u.onerror=function(e){const k=e&&e.error;if(k==='interrupted'||k==='canceled')return;ttsFail();};
  speaking=true;speechSynthesis.speak(u);
}
function ttsPageAt(pos){const b=R.book;if(!b||!b.text||R.pageCount<=1||!rqRx().tts.follow)return; /* 29.10 SET.rx.tts.follow off: the voice reads on, the page stays */const np=Math.round((pos/b.text.length)*(R.pageCount-1));
  if(np>R.page){R.ttsAdv=true;try{goPage(np,false);}finally{R.ttsAdv=false;}}} /* 1в: via:'tts', not «reached»; forward only */
function ttsChunkEnd(text,st){let end=Math.min(text.length,st+1500);const tail=text.slice(end,end+220).search(/[.!?…\n]/);if(tail>=0)end+=tail+1;return end;}
function ttsTextNext(){
  if(!ttsOn||!R.book||R.mode==='pdf')return;
  const b=R.book;
  if((R.ttsPos||0)>=b.text.length){ttsStop();flashMsg('Книга озвучена до конца');return;}
  const st=R.ttsPos||0;
  const noImg=x=>x.replace(/\uFFFCimg:\d+/g,m=>' '.repeat(m.length)); /* 28.10 метки картинок не читаем вслух; длина та же, чтобы ci совпадал */
  const end=ttsChunkEnd(b.text,st),chunk=noImg(b.text.slice(st,end));
  const nx=end<b.text.length?noImg(b.text.slice(end,ttsChunkEnd(b.text,end))):''; /* нейроголос: следующий кусок заказывается заранее */
  ttsSay(chunk,function(){R.ttsPos=end;if(ttsOn)setTimeout(ttsTextNext,100);},function(){ttsPageAt(st);},function(ci){ttsPageAt(st+ci);},nx);
}
function ttsPdfNext(){
  if(!ttsOn||!R.book||R.mode!=='pdf'||!R.pdf)return;
  R.pdf.getPage(R.page+1).then(p=>p.getTextContent()).then(tc=>{
    if(!ttsOn)return;
    const t=tc.items.map(i=>i.str).join(' ').trim();
    const advance=function(){if(ttsOn&&R.page<R.pageCount-1){pdfGo(R.page+1,'tts');setTimeout(ttsPdfNext,120);}else{ttsStop();flashMsg('Конец документа');}};
    if(!t){advance();return;}
    const parts=[];let st=0;while(st<t.length){const e=nttsOn()?ttsChunkEnd(t,st):t.length;parts.push(t.slice(st,e));st=e;} /* нейроголос: страница кусками ≤ ~1700 */
    const sayPart=function(i){if(!ttsOn)return;if(i>=parts.length){advance();return;}ttsSay(parts[i],function(){sayPart(i+1);},null,null,parts[i+1]||'');};
    sayPart(0);
  }).catch(()=>ttsStop());
}
if(window.speechSynthesis){ttsVoiceReady().then(ttsMarkVoice);try{speechSynthesis.addEventListener('voiceschanged',function(){ttsMarkVoice(ttsVoices().length>0);});}catch(e){}}else ttsMarkVoice(false);
el('btnTts').onclick=()=>{
  if(ttsOn||speaking){ttsStop();return;}
  if(!R.book)return;
  if(!nttsOn()&&!window.speechSynthesis){ttsMarkVoice(false);flashMsg('Озвучка не поддерживается этим браузером');return;}
  (nttsOn()?Promise.resolve(true):ttsVoiceReady()).then(function(ok){
    ttsMarkVoice(ok);
    if(!ok){flashMsg(TTS_NO_VOICE,{ms:4000});return;}
    if(!R.book||ttsOn)return;
    ttsOn=true;ttsCount(false);ttsBtn(true);R.ttsStartPage=R.page;
    if(R.mode==='pdf'){ttsPdfNext();}
    else{const fr=R.pageCount>1?R.page/(R.pageCount-1):0;R.ttsPos=Math.floor(fr*R.book.text.length);ttsTextNext();}
  });
};

/* ================= СЕССИЯ И НАГРАДЫ ================= */
/* Idempotent close (Архитектор, 1б): header ←, popstate and the pwa-lock handover may fire almost together →
   ONE tracker.end (one sessions[] row, one id), one payout, one summary. Concurrent callers get the same promise;
   a caller after the close finished (reader already hidden, no book) is a no-op — it must not repaint summary → library. */
let __closingReader=null;
function closeReader(opts){
  HY.tok++;if(el('txtBack'))el('txtBack').classList.add('hidden'); /* 1в: drop a pending hyphenation relayout */
  if(window.__rqWriter&&!__rqWriter.mayWrite())return Promise.resolve(); /* passive/stolen window: no summary, no payout, no write */
  if(__closingReader)return __closingReader;
  const r=el('reader');
  const quietRun=opts&&opts.quiet&&__tracker&&__tracker.isRunning&&__tracker.isRunning();
  if(!R.book&&r&&r.classList.contains('hidden')&&!quietRun)return Promise.resolve();
  __closingReader=(async function(){try{await closeReaderImpl(opts);}finally{__closingReader=null;}})();
  return __closingReader;
}
async function closeReaderImpl(opts){
  const o=opts||{};
  if(typeof rqBgSnapRestore==='function')rqBgSnapRestore(true); /* 10.11: closed while put away in the background (handover) — the strip back, no re-layout */
  persistPageBg();
  el('chapterComplete').classList.add('hidden');
  if(R.mode==='pdf')pdfClose(); /* cancel renders, free canvases + worker document */
  if(typeof bfReset==='function'){bfReset();const fo=el('bookFind');if(fo&&!fo.hidden)bfHide();} /* 20.10: the search lives with the open book only */
  stopChrome();stopDayBar();el('sheet').classList.add('hidden');el('panel').classList.add('hidden');el('aiChat').classList.add('hidden');el('aiSheet').classList.add('hidden');el('trSheet').classList.add('hidden');el('ocrSheet').classList.add('hidden');relWake();
  try{const sl=window.getSelection&&getSelection();if(sl)sl.removeAllRanges();}catch(e){}el('selpop').classList.add('hidden'); /* audit 19.10 RD-SEL-01: no selection bar over the library */
  if(typeof fzOnClose==='function')fzOnClose(); /* 25.10 «Фокус»: rounds are already in the row (tracker.setFocus), sound off */
  if(window.speechSynthesis){speechSynthesis.cancel();speaking=false;}nttsHalt();speaking=false;ttsOn=false;ttsBtn(false);
  covStop(); /* 06.11 */
  if(R.paused||pauseIv){R.paused=false;clearInterval(pauseIv);pauseIv=null;}if(el('rqPause'))el('rqPause').hidden=true;el('reader').classList.remove('paused'); /* 25.10 */
  const b=R.book;if(!b){if(__tracker&&o.quiet){try{await stalePaid(__tracker.end());}catch(e){}}else if(!o.quiet){show('library');navAfterClose(false);}return;}
  const bLvl=bookLvlOf(b); /* 19.10: level the session was read at (for the summary lines) */
  try{rqScrollPosSync(true);}catch(e){} /* 11.11 «Прокрутка»: closed before the scroll settled — the place of this moment */
  R.book=null;PQ=null;smOff();rqOwnLeave(); /* 29.10: the common look back in SET (SET.bookSet) */if(el('selNav'))el('selNav').hidden=true;if(el('selSide'))el('selSide').hidden=true;if(el('stSheet'))el('stSheet').hidden=true;if(typeof stSayStop==='function')stSayStop();
  S.progress[b.id]=Object.assign({},S.progress[b.id],{ratio:R.maxRatio},typeof R.pos==='number'?{pos:R.pos}:{});
  const a=antiCfg();
  stopTimerTick();
  rollDay();
  /* Single source of truth: the reader-session tracker computes counted minutes (per-page cap,
     visible time only, last page capped too) and writes ONE sessions[] row with a reader-generated UUID id. */
  const lvBefore=level(S.xp);
  let row=null,liveMs=0;
  if(__tracker){
    try{liveMs=__tracker.isRunning()?__tracker.snapshot().countedMs:0;}catch(e){}
    try{row=await __tracker.end();}catch(e){console.warn('[rq] session end',e);} /* row.date = LOCAL day the session started */
    /* 25.10 честное чтение: pages credited in this session join the book's read spans (a re-read page credits nothing) */
    const cov=__tracker.coverage&&__tracker.coverage();
    if(cov&&cov.length){S.readSpans=S.readSpans||{};delete S.readSpans[b.id];S.readSpans[b.id]=cov;const ks=Object.keys(S.readSpans);if(ks.length>500)delete S.readSpans[ks[0]];}
  }
  if(!row){save();if(!o.quiet){renderLibrary();show('library');navAfterClose(false);
    /* 25.10 (Джессика, скрин: 0 страниц, 3 минуты, +30 XP): the book stood open without a single turn or touch */
    const ls=__tracker&&__tracker.lastStats&&__tracker.lastStats();
    if(honestOn()&&ls&&ls.rr>0)flashMsg('Эти страницы ты уже читал: за повтор опыт не начисляется','info');
    else if(honestOn()&&ls&&ls.au>0)flashMsg('Не засчитано: автолистание без касаний экрана дольше 5 минут','info');
    else if(honestOn()&&liveMs>=60000&&(!(ls&&ls.short)||ls.ct>=30))flashMsg('Не засчитано: без перелистывания и касаний страница считается не дольше минуты','info');
    else if(honestOn()&&ls&&ls.short)flashMsg('Меньше минуты чтения — опыт не начисляется','info');}
    return;} /* empty session (or write failed → draft recovered on next boot) */
  SESS.push(row);
  const sd=String(row.date||today()).slice(0,10); /* session day: 23:50–00:15 belongs entirely to the first day */
  const min=row.minutes;        // время сверх лимита на странице не идёт в опыт
  const pages=row.pageTurns||0; // пролистанные быстрее минимума страницы не в счёт
  // статистика по книге (накопительная, только честные минуты/страницы)
  const bs=(S.bookStats[b.id]=S.bookStats[b.id]||{min:0,pages:0});
  bs.min+=min;bs.pages+=pages;
  // честный финиш: бонус только если прочитано ≈70% страниц по анти-чит таймеру
  /* 08.11 (Джессика «делай все», анти-чит): с честными правилами книга «прочитана» только если честно засчитано ≥ 80 % её страниц
     (отрезки readSpans: свой темп, живой экран, без повторов). Прыжок в конец по оглавлению, поиску или закладке финиша не даёт. */
  const honFin=honestOn()&&!!(S.readSpans||{})[b.id];
  const fullRead=honFin?rqSpansLen((S.readSpans||{})[b.id])>=RQ_FIN_SHARE:
    bs.pages>=Math.ceil(Math.max(1,R.pageCount-1)*0.7)&&bs.min*60>=Math.max(a.minSec,(R.pageCount-1)*a.minSec*0.5);
  const justFinished=R.maxRatio>=0.999&&fullRead&&!S.finished.includes(b.id);
  const cheatFinish=R.maxRatio>=0.999&&!fullRead&&!S.finished.includes(b.id);
  if(justFinished){S.finished.push(b.id);S.shelfOrder=S.shelfOrder||[];if(S.shelfOrder.indexOf(b.id)<0)S.shelfOrder.push(b.id);shelfJustAdded=b.id;S.finishDates=S.finishDates||{};S.finishDates[b.id]=today();}
  const dIdx=diffOf(b.id);const dmul=DIFFS[dIdx].m; // множитель сложности книги
  const imMul=impMulOf(b.id);                       // важность книги → больше валюты
  let xp, gold, mult=1, questPaid={gold:0,daily:[],weekly:[]};
  if(isMvp()){
    /* MVP: XP only from reading — +10 per counted minute, derived by game from sessions[]
       and awarded once per sessionId (game.awardedSessionIds). */
    const res=awardPendingSessions();
    xp=Number(row.xp)||0; /* the paid value stored in the row (decision B) — the summary never recomputes it */
    gold=0; /* daily/weekly gold already added to S.gold inside awardPendingSessions */
    questPaid={gold:res.gold||0,daily:res.daily||[],weekly:res.weekly||[],lvlGold:res.lvlGold||0,pomoGold:res.pomoGold||0,chal:res.chal||[],lvl:bLvl,rowLvl:(window.__rqGame&&window.__rqGame.rowLevel(row))||0};
  }else{
    xp=Math.round((pages*5+min*10)*dmul)+(justFinished&&!rqIsWebBook(b)?Math.round(200*dmul):0);
    gold=Math.round((pages*2+min)*dmul*imMul)+(justFinished&&!rqIsWebBook(b)?Math.round(100*dmul*imMul):0);
    const luck=Math.random();mult=luck<0.02?3:luck<0.08?2:1;
    xp=Math.round(xp*mult*xpMultEff()*talVal('xp'));gold=Math.round(gold*mult*talVal('gold'));
  }
  const stN=statOf(b);
  const statGain=Math.max(1,Math.round((Math.round(min)+pages)*dmul*talVal('stat')));
  if(!isMvp()){S.xp+=xp;if(window.__rqGame)window.__rqGame.markAwarded(S,[row.id]);}
  S.gold+=gold;S.goldAllTime=(S.goldAllTime||0)+gold;
  S.stats[stN]=(S.stats[stN]||0)+statGain;
  if(sd===today())S.minToday+=min;S.totalMin+=min;S.totalPages+=pages;S.sessions++;
  S.hp=Math.min(S.hpMax,(S.hp==null?S.hpMax:S.hp)+15);if(justFinished)S.hp=S.hpMax; // чтение восстанавливает здоровье
  dealBossDamage(min,pages,justFinished);S.petXp=(S.petXp||0)+min; // урон боссу + рост питомца
  /* Soft streak ≥ STREAK_MIN (3 min, Маня 15.10): preserve streak when day's total minutes ≥ 3.
     Daily quest / north-star still require goal minutes (default 10) — not changed here. */
  if((isMvp()?dayMin(sd):(sd===today()?S.minToday:min))>=STREAK_MIN){
    if(!S.lastDay||sd>String(S.lastDay)){
      S.streak=(S.lastDay===addLocalDays(sd,-1)||(typeof toolsShieldUse==='function'&&toolsShieldUse(sd)))?S.streak+1:1; /* 06.11 «Щит серии» (js/tools.js) */
      S.lastDay=sd;
    }
  }
  const hour=new Date().getHours();
  S.hourHist=S.hourHist||new Array(24).fill(0);S.hourHist[hour]=(S.hourHist[hour]||0)+min; // учёт «когда читаю»
  // история по дням и навыки
  const dkey=sd;
  const h=(S.hist[dkey]=S.hist[dkey]||{min:0,pages:0,xp:0,gold:0});
  h.min+=min;h.pages+=pages;h.xp+=xp;h.gold+=gold+questPaid.gold;
  h.books=h.books||{};if(b&&min>0)h.books[b.id]=(h.books[b.id]||0)+min;
  addSkillXp('Концентрация',Math.floor(min/10));
  if(hour<9&&min>=5)addSkillXp('Дисциплина',1);
  if(min>0&&pages>=3&&pages/min>=0.8)addSkillXp('Скорочтение',1);
  const newB=[];
  const earn=id=>{if(typeof achV2==='function'&&achV2())return; /* v2: old badges are not earned any more (their ids live in the catalog) */
    if(!S.badges.includes(id)){S.badges.push(id);newB.push(BADGES.find(x=>x.id===id));}};
  earn('first');
  if(hour>=23)earn('owl');
  if(hour<8)earn('lark');
  if(min>=30)earn('marathon');
  if(S.streak>=3)earn('streak3');
  if(S.streak>=7)earn('streak7');
  if(justFinished&&!rqIsWebBook(b))earn('finisher');
  if(level(S.xp)>=5)earn('lvl5');
  const newAch=checkAchievements();
  const achNew=typeof achRun==='function'?achRun():[]; /* v2: recorded once, shown only on the summary (no toast in the reader) */
  save();
  /* sessions[] row already written above by __tracker.end (one row, UUID id) */
  /* 25.10: what the mini-check may ask about (text: the book text before the current place; PDF: the last pages read) */
  const quiz=honestOn()&&isMvp()&&min>=window.__rqGame.QUIZ_MIN&&pages>=window.__rqGame.QUIZ_PAGES&&!(S.quizPaid||{})[sd]?
    {book:b,pos:typeof R.pos==='number'?R.pos:R.maxRatio,page:R.page|0,pages:R.pageCount|0,day:sd}:null;
  const _sumArgs={bookId:b.id,xp,gold,pages,min,stat:stN,row:row,floorSec:R.floorSec||0,quiz:quiz,statGain,newB,lvBefore,justFinished,mult,flipped:R.turned,cheatFinish,dName:DIFFS[dIdx].n,dmul:dmul,newAch:newAch,achNew:achNew,day:sd,quest:questPaid,title:(b&&b.title)||''};
  if(o.quiet)return; /* closed in passing (begin() over a stale session): counted + paid, no summary, screen untouched */
  if(!summaryWanted(_sumArgs)){renderLibrary();show('library');navAfterClose(false);
    /* audit 19.10 SUM-03: a short session no longer closes silently (a blink-open, under 5 s, stays quiet) */
    if((Number(min)||0)*60>=5)flashMsg('Меньше минуты — не засчитано');return;}
  renderSummary(_sumArgs);
  show('summary');navAfterClose(true);
  if(isMvp())confettiSummary();
  else if(_sumArgs.newB.length||(_sumArgs.newAch&&_sumArgs.newAch.length)||level(S.xp)>_sumArgs.lvBefore||_sumArgs.justFinished||_sumArgs.mult>1)confetti();
}
function countUp(elm,to,fmt){
  const t0=performance.now(),dur=900,tok=elm.__cu={}; /* 25.10: a newer countUp on the same element (mini-check bonus) stops this one */
  function f(t){if(elm.__cu!==tok)return;const k=Math.min(1,(t-t0)/dur);elm.textContent=fmt(Math.round(to*(1-Math.pow(1-k,3))));if(k<1)requestAnimationFrame(f);}
  requestAnimationFrame(f);
}
/* audit 19.10 SUM-01 (R3, решение 09.10): the level is in every summary — «Уровень N · ещё K XP до N+1-го» and a 6 px bar from before to now;
   a level-up fills the bar and reads «Новый уровень: N!». level(xp)=floor(sqrt(xp/100))+1 → level L starts at 100·(L−1)² XP. */
function lvlFloor(L){return 100*(L-1)*(L-1);}
function sumLevel(lvNow,lvBefore,xpBefore){
  const t=el('sumLvlT'),bar=el('sumLvlBar');if(!t||!bar)return;
  const fr=function(x,L){return Math.max(0,Math.min(1,(x-lvlFloor(L))/(lvlFloor(L+1)-lvlFloor(L))));};
  const xp=S.xp||0,up=lvNow>lvBefore;
  t.textContent=up?'Новый уровень: '+lvNow+'!':'Уровень '+lvNow+' · ещё '+Math.max(0,lvlFloor(lvNow+1)-xp)+' XP до '+(lvNow+1)+'-го';
  t.classList.toggle('up',up);
  bar.style.transition='none';bar.style.width=Math.round(fr(Number(xpBefore)||0,up?lvBefore:lvNow)*100)+'%'; /* start: where the session began */
  void bar.offsetWidth;bar.style.transition='';
  requestAnimationFrame(function(){bar.style.width=Math.round((up?1:fr(xp,lvNow))*100)+'%';});
}
/** 25.10: «2 мин 10 с» / «40 с» */
function fmtSecs(s){s=Math.round(Number(s)||0);const m=Math.floor(s/60),r=s%60;return m?(m+' мин'+(r?' '+r+' с':'')):(r+' с');}
/** 25.10: main reason of the current honesty factor ('flip' | 'idle' | '') */
function honWhy(){try{return window.__rqGame.honestyIndex(SESS,today()).why;}catch(e){return '';}}
function renderSummary(r){
  el('sumXp').dataset.xp=r.xp;countUp(el('sumXp'),r.xp,n=>'+'+n+' XP');
  countUp(el('sumPages'),r.pages,n=>n);
  if(el('sumPagesLbl'))el('sumPagesLbl').textContent=plural(r.pages,'страница','страницы','страниц'); /* audit 19.10 SUM-02 */
  /* whole minutes (floor, the dayMinutes rule); under one minute → «меньше минуты» (decision D) */
  const wm=Math.floor((Number(r.min)||0)+1e-9);
  el('sumMin').textContent=wm<1?'меньше минуты':wm;el('sumMin').style.fontSize=wm<1?'15px':'';
  if(el('sumMinLbl'))el('sumMinLbl').classList.toggle('hidden',wm<1);
  const hl=summaryHeadline(r.quest),hd=el('sumHead');
  if(hd){hd.textContent=hl||'Сессия завершена';hd.style.color=hl?'var(--accent2)':'';hd.style.fontWeight=hl?'600':'';}
  countUp(el('sumGold'),r.gold,n=>'+'+n);
  el('sumGoldLbl').textContent=plural(r.gold,'монета','монеты','монет');
  el('sumStat').textContent='+'+r.statGain;
  el('sumStatName').textContent=r.stat;
  const notes=[];
  const rw=r.row||{};
  if(rw.fl>0&&r.floorSec)notes.push(rw.fl+' стр. пролистаны быстрее твоего темпа (меньше '+r.floorSec+' с на страницу) и не засчитаны');
  else if(!r.floorSec&&r.flipped>r.pages)notes.push(''+(r.flipped-r.pages)+' стр. пролистаны быстрее лимита и не засчитаны');
  /* 25.10 честное чтение: say why less was counted */
  if(rw.ct>=30)notes.push('Последняя страница: '+fmtSecs(rw.ct)+' без перелистывания и касаний не засчитаны');
  if(rw.rr>0)notes.push(rw.rr+' стр. ты уже читал раньше, за повтор опыт не начисляется');
  if(rw.au>0)notes.push(rw.au+' стр. автолистания без касаний экрана дольше 5 минут не засчитаны');
  if(rw.hon>0&&rw.hon<1)notes.push('Опыт ×'+String(rw.hon).replace('.',',')+': за две недели '+(honWhy()==='idle'?'много времени книга была открыта без чтения':'много страниц пролистано слишком быстро')+'. Читай как обычно, множитель вернётся сам');
  if(rw.ck===1)notes.push('Часы телефона переведены назад: эта сессия не идёт в серию дней и монеты дня, опыт начислен');
  if(r.cheatFinish)notes.push(honestOn()?'Книга не отмечена прочитанной: честно прочитано '+Math.round(rqSpansLen((S.readSpans||{})[r.bookId])*100)+'%, нужно от '+Math.round(RQ_FIN_SHARE*100)+'%':'Финиш не засчитан: для бонуса нужно честно прочитать ~70% страниц');
  el('sumNote').textContent=notes.join(' · ');
  quizRender(r);
  {const sf=el('sumFocus');if(sf){const h=typeof fzSummaryHtml==='function'?fzSummaryHtml(r.row,r.quest):'';sf.innerHTML=h;sf.classList.toggle('hidden',!h);}} /* 25.10 «Итог фокуса» */
  {const sh=el('sumHome');if(sh){let h='';try{h=typeof homeSummaryHtml==='function'?homeSummaryHtml(r.row):'';}catch(e){}sh.innerHTML=h;sh.classList.toggle('hidden',!h);}} /* 10.11 «В домике» */
  {const st=el('sumTools');if(st){const h=typeof toolsSummaryHtml==='function'?toolsSummaryHtml(r.row):'';st.innerHTML=h;st.classList.toggle('hidden',!h);}} /* 06.11 инструменты */
  if(S.ux&&S.ux.vibe!==false&&navigator.vibrate){try{navigator.vibrate(r.mult>1||r.newB.length?[60,40,60]:40);}catch(e){}}
  el('luckLbl').classList.toggle('hidden',!(r.mult>1));
  if(r.mult>1)el('luckLbl').textContent='Удача! Все награды ×'+r.mult;
  const lvNow=level(S.xp);
  el('lvlUp').classList.toggle('hidden',lvNow<=r.lvBefore);
  if(lvNow>r.lvBefore)el('lvlUp').textContent='Новый уровень: '+lvNow+'!';
  sumLevel(lvNow,r.lvBefore,S.xp-(Number(r.xp)||0));
  el('sumStreak').textContent='Стрик: '+S.streak+' '+plural(S.streak,'день','дня','дней')+
    (r.dmul>1&&!isMvp()?' · '+r.dName+' ×'+r.dmul:'')+
    '';
  /* audit 19.10 SUM-04: «Книга прочитана» is its own badge line, not glued to the streak */
  const sf=el('sumFin');if(sf){sf.classList.toggle('hidden',!r.justFinished);sf.innerHTML=r.justFinished?rqIcon('book-open',16)+'<span>'+(rqIsWebBook(allBooks().find(function(x){return x.id===r.bookId;}))?'Страница прочитана':'Книга прочитана, бонус!')+'</span>':'';}
  const bb=el('sumBadges');bb.innerHTML='';
  r.newB.forEach(b=>{const d=document.createElement('div');d.className='newbadge pop';d.textContent='Новый бейдж: «'+b.name+'»';bb.appendChild(d);});
  (r.newAch||[]).forEach(a=>{const d=document.createElement('div');d.className='newbadge pop';d.textContent='Достижение: «'+a.title+'»'+(a.prize?' — '+a.prize:'');bb.appendChild(d);});
  /* achievements v2: at most two lines + «и ещё N»; visible in MVP (#sumBadges is not) */
  const sa=el('sumAch');if(sa){const an=r.achNew||[];sa.innerHTML=an.slice(0,2).map(function(a){return '<div>'+rqIcon('trophy',14)+'<span>Новое достижение: «'+esc(a.name)+'»</span></div>';}).join('')+(an.length>2?'<div class="more">и ещё '+(an.length-2)+'</div>':'');sa.classList.toggle('hidden',!an.length);}
  /* day of THIS session (local start day), not "now": 23:50–00:15 shows the first day */
  const sday=r.day||today();
  if(el('sumDailyInfo'))el('sumDailyInfo').textContent=(dailyPaid(sday)?'✓ ':'')+mvpDailyInfo(sday)+(sday!==today()?' (вчера)':'');
  if(el('sumDailyBar'))el('sumDailyBar').style.width=Math.round(mvpDailyProg(sday)*100)+'%';
  if(typeof bbHatchRender==='function')bbHatchRender(mvpDailyProg(sday),'sumHatch');
  if(el('sumWeeklyInfo'))el('sumWeeklyInfo').textContent='Неделя: '+mvpWeeklyInfo(weekKey(sday))+(weeklyPaid(weekKey(sday))?' · ✓ неделя выполнена':'');
  /* gold lines ONLY for what was paid by THIS session (re-render with no `quest` → no lines) */
  const qp=r.quest||{daily:[],weekly:[]},ql=[];
  if(qp.daily&&qp.daily.length)ql.push('+'+coinsP(30*qp.daily.length)+' — ежедневка выполнена');
  if(qp.weekly&&qp.weekly.length)ql.push('+'+coinsP(120*qp.weekly.length)+' — неделя выполнена');
  if(qp.lvlGold>0)ql.push('+'+coinsP(qp.lvlGold)+' — бонус за сложность книги');
  const qh=ql.map(function(t){return '<div>'+rqIcon('coins',14)+'<span>'+t+'</span></div>';});
  const lt=summaryLevelLine(qp);if(lt)qh.push('<div>'+rqIcon(lt.ic,14)+'<span>'+lt.t+'</span></div>');
  const qb=el('sumQuestGold');if(qb){qb.innerHTML=qh.join('');qb.classList.toggle('hidden',!qh.length);}
  if(el('btnDone'))el('btnDone').textContent=isMvp()?'В библиотеку':'Продолжить';
  /* «Карандашный»: subtitle «книга», «минут чтения», 4 week dots (filled = goal days), emoji stripped from the text lines */
  const pc=typeof isPencil==='function'&&isPencil();
  if(el('sumSub'))el('sumSub').textContent=r.title||'';
  if(el('sumMinLbl'))el('sumMinLbl').textContent=plural(wm,'минута','минуты','минут')+(pc?' чтения':''); /* audit 19.10 SUM-02 */
  if(el('sumWeekDots')){const n=Math.min(4,daysInWeekAtGoal(goalMin(),weekKey(sday)).count);let h='';for(let i=0;i<4;i++)h+=i<n?rqIcon('circle-check',18):rqIcon('circle',18);el('sumWeekDots').innerHTML=h;}
  if(pc){const de=t=>String(t).replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F\u200D]+\s*/gu,'');
    ['sumNote','lvlUp','luckLbl'].forEach(function(k){const e=el(k);if(e)e.textContent=de(e.textContent);});
    bb.querySelectorAll('.newbadge').forEach(function(d){d.textContent=de(d.textContent);});
    if(el('sumGoldLbl'))el('sumGoldLbl').textContent=plural(r.gold,'монета','монеты','монет');}
  applyMvpChrome();
}

function confetti(opts){
  if(rqStill())return; /* «Анимации» off / prefers-reduced-motion */
  opts=opts||{};
  const count=opts.count!=null?opts.count:26;
  const avoidTop=!!opts.avoidTop; /* keep clear of summary heading */
  for(let i=0;i<count;i++){ /* own pieces per skin (CONFETTI_SKIN / confettiPiece, js/core-b.js), no emoji; colours = theme tokens */
    const s=document.createElement('div');s.className='confetti';
    const pc=confettiPiece(i);s.innerHTML=pc.html;if(pc.c){s.dataset.c=pc.c;s.dataset.f=pc.f;}
    s.style.left=(8+Math.random()*84)+'vw';
    /* start well below heading when avoidTop */
    s.style.top=avoidTop?((32+Math.random()*40)+'vh'):'-30px';
    s.style.left=avoidTop?( (5+Math.random()*40)*(i%2?1:1.4)+'vw' ): ((8+Math.random()*84)+'vw');
    if(avoidTop){ /* bias to sides */
      s.style.left=(i%2===0?(4+Math.random()*22):(74+Math.random()*22))+'vw';
    }
    s.style.animationDelay=(Math.random()*0.45)+'s';
    s.style.fontSize=(12+Math.random()*8)+'px';
    if(avoidTop)s.style.zIndex='40';
    document.body.appendChild(s);
    setTimeout(function(n){return function(){try{n.remove();}catch(e){};};}(s),2800);
  }
}
function confettiSummary(){confetti({count:10,avoidTop:true});}
function confettiReward(){confetti({count:14});}
function maybeConfetti(){if(isMvp())return;confetti();}
/* «В библиотеку» = the same as «назад» on the summary: show the library now, then drop the summary history entry
   (its popstate finds nothing open → no-op), so back from the library leaves the app. */
el('btnDone').onclick=()=>{renderLibrary();show('library');if(navState()==='summary'){try{history.back();}catch(e){}}};

/** A session row written outside closeReader (tracker.begin safety net / quiet close without a book): into SESS + paid. */
async function stalePaid(p){
  const row=await p;if(!row)return null;
  if(!SESS.some(function(x){return x.id===row.id;}))SESS.push(row);
  if(isMvp())awardPendingSessions();
  save();return row;
}

/* ===== «Назад» через историю браузера (1б; порядок — Интерфейс, контракт — Архитектор) =====
   Адрес не меняется: pushState({rq:…},'',location.href), без '#', так что SW/scope видят тот же URL.
   Открыта книга: [ … , {rq:'reader'}]. Back → popstate (state уже НЕ reader):
     1) открыта шторка (Aa / оглавление) → закрыть её, вернуть {rq:'reader'};
     2) панели на экране → спрятать их, вернуть {rq:'reader'};
     3) иначе closeReader() → итог; запись reader заменяется на {rq:'summary'}.
   На итоге back → библиотека (как «В библиотеку»). Из библиотеки back уходит из приложения.
   Кнопка ← в шапке и Escape: сразу шаг 3, запись reader заменяется на summary (см. readerBack).
   popstate при закрытой читалке и без итога (после F5 и т. п.) ничего не делает. */
function navState(){try{return (history.state&&history.state.rq)||null;}catch(e){return null;}}
function navPush(tag){try{if(navState()!==tag)history.pushState({rq:tag},'',location.href);}catch(e){}}
function readerIsOpen(){const r=el('reader');return !!(r&&!r.classList.contains('hidden')&&R.book);}
function summaryIsOpen(){const s=el('summary');return !!(s&&!s.classList.contains('hidden'));}
/** ONE place that decides whether a closed session gets the summary screen (1б, team decision D):
    shown iff the session has ≥ 1 whole minute OR it awarded something (XP > 0, daily +30, weekly +120).
    Otherwise «назад»/«закрыть» go straight to the library (the row is in sessions[] as usual). */
function summaryWanted(r){
  if(Math.floor((Number(r.min)||0)+1e-9)>=1)return true;
  if((Number(r.xp)||0)>0)return true;
  const q=r.quest||{};
  return !!((q.daily&&q.daily.length)||(q.weekly&&q.weekly.length));
}
/** 19.10: one line about the book level of THIS session (XP multiplier, or why it was not applied); null = ordinary book */
function summaryLevelLine(q){
  const L=window.__rqGame&&window.__rqGame.LEVELS;if(!L||!q||!(q.lvl>0))return null;
  const r=q.rowLvl||0,m=function(x){return String(L[x].xp).replace('.',',');};
  /* 21.10: names differ per skin (lvlName), so «Сложность «Титан»» instead of «Сложная книга» */
  if(r>=q.lvl)return {ic:'trending-up',t:'Сложность «'+lvlName(r)+'»: опыт ×'+m(r)};
  return {ic:'info',t:'Листали быстрее, чем читается книга сложности «'+lvlName(q.lvl)+'»: '+(r>0?'опыт ×'+m(r):'бонус за сложность не начислен')};
}
/** headline: the coin reward of THIS session if any (decision D), else «Сессия завершена» */
function summaryHeadline(q){
  q=q||{};const d=(q.daily||[]).length,w=(q.weekly||[]).length;
  if(!d&&!w)return '';
  const coins=30*d+120*w;
  return (d&&w?'Цель дня и недели выполнены':d?'Цель дня выполнена':'Цель недели выполнена')+' · +'+coins+' '+plural(coins,'монета','монеты','монет');
}
/** after closeReader: summary → this entry becomes {rq:'summary'}; no summary → drop a still-current reader entry */
function navAfterClose(summary){
  try{
    if(summary){if(navState()==='reader')history.replaceState({rq:'summary'},'',location.href);else navPush('summary');}
    else if(navState()==='reader')history.back(); /* its popstate: nothing open → no-op */
  }catch(e){}
}
/* header ← / Escape. Deviation from «← = history.back()» (Архитектор): history.back() is async, and a system back
   right after it (double back) went back TWO entries and left the app (back.test). Closing directly and REPLACING the
   reader entry with {rq:'summary'} (navAfterClose) leaves no stale entry either, and a back that lands mid-close finds
   nothing open (R.book already null) → no-op, then navAfterClose pushes the summary entry. */
function readerBack(){return closeReader();}
window.addEventListener('popstate',function(e){
  const st=(e.state&&e.state.rq)||null;
  if(window.__rqWriter&&__rqWriter.passive)return;
  if(readerIsOpen()){
    if(generalOverReader()){if(gsCur()&&gsPushed()&&st!=='gsec'){gsClose();if(st!=='settings')navPush('settings');return;} /* 29.10: a section → back to the list of sections */
      closeGeneralSettings();if(st!=='reader')navPush('reader');return;}
    if(st==='reader')return;
    const ac=el('aiChat'),as=el('aiSheet'),ts=el('trSheet'),os=el('ocrSheet'); /* 20.10: системный «назад» сначала закрывает окна ИИ, (22.10) «Перевод» и (28.10) «Текст страницы» */
    if(![ac,as,ts,os].every(x=>x.classList.contains('hidden'))){[ac,as,ts,os].forEach(x=>x.classList.add('hidden'));navPush('reader');return;}
    const sh=el('sheet'),pn=el('panel');
    if(!sh.classList.contains('hidden')||!pn.classList.contains('hidden')){sh.classList.add('hidden');pn.classList.add('hidden');navPush('reader');armChromeHide();return;}
    if(!el('reader').classList.contains('barsoff')){concealChrome('back');navPush('reader');return;}
    closeReader();
    return;
  }
  if(summaryIsOpen()&&st!=='summary'){renderLibrary();show('library');}
});
/* boot (F5 inside the reader / on the summary): the entry still says reader/summary, nothing is open → neutral entry */
if(navState())try{history.replaceState(null,'',location.href);}catch(e){}

