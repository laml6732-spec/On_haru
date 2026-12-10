/* Independent Lite shell. The original prayer, capture and guarded storage engines are unchanged. */
(function(){
'use strict';
const tr=(ko,en)=>KonaI18n.language==='ko'?ko:en;
const node=(tag,cls='',text='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n};
const button=(text,fn,cls='mini-btn')=>{const b=node('button',cls,text);b.type='button';b.onclick=fn;return b};
document.documentElement.dataset.lite='true';
const capture=$('page-capture'),focus=$('page-focus');
if(!capture||!focus)return;
const titleFor={capture:tr('기록','Notes'),focus:tr('기도','Prayer'),records:tr('기록','Notes')};
Object.assign(PAGE_TITLE,titleFor);
const bar=document.querySelector('.tabs');
function sizeTabs(){bar.style.setProperty('grid-template-columns','repeat(2,minmax(0,1fr))','important')}
sizeTabs();
const allowed=new Set(['capture','focus']);
const icons={capture:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8m-8 4h8m-8 4h5"/></svg>',focus:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m0-12c-1-1-2.5 0-3 1.5L6 12l-2 3 5 5 3-3 3 3 5-5-2-3-3-7.5c-.5-1.5-2-2.5-3-1.5ZM3 16l5 5m13-5-5 5"/></svg>'};
for(const b of bar.querySelectorAll('button[data-page]')){
 const id=b.dataset.page;
 if(!allowed.has(id)){b.classList.add('lite-hidden-nav');b.setAttribute('aria-hidden','true');b.tabIndex=-1;continue}
 const label=titleFor[id],ico=node('span','navico');ico.innerHTML=icons[id];b.replaceChildren(ico,document.createTextNode(label));b.setAttribute('aria-label',label);
 b.onclick=e=>{e.preventDefault();e.stopImmediatePropagation();nav(id,id==='focus'?{kind:'prayer'}:{});};
}
let prayerDate=sess.started&&sess.kind==='prayer'?sess.startDate:nowLocal();
const oldNav=nav;
nav=function(p,opt={}){
 // Keep the original record/editor route available; avoid the removed planning/check-in tabs.
 if(['today','schedule','checkin'].includes(p))p='capture';
 if(page==='capture'&&p==='capture'&&!opt.skipHistory)return;
 if(page==='capture'&&p!=='capture'){
  if(composing){if(!finishCompose(false))return;}else listScroll=window.scrollY;
  detailReturn=null;
 }
 if(page==='focus'&&p!=='focus')prayerDate=date;
 if(p==='focus'){
  if(!sess.started)opt={...opt,kind:'prayer'};
  if(page!=='focus'){
   const target=sess.started&&sess.kind==='prayer'?sess.startDate:prayerDate;
   if(date!==target)changeDate(target);
  }
 }
 const previous=page,result=oldNav.call(this,p,opt);
 if(p==='capture'&&previous!=='capture')restoreList(listScroll);
 return result;
};
const backToNotes=button(tr('‹ 기록','‹ Notes'),()=>nav('capture'),'lite-record-back');
$('page-records').prepend(backToNotes);
const list=node('section','lite-note-list'),head=node('div','lite-list-head');
const heading=node('h2','',tr('기록','Records'));
const modes=node('div','lite-period-modes');modes.setAttribute('role','group');modes.setAttribute('aria-label',tr('기록 보기 기간','Record period'));
const pref='onharu.prayer.recordPeriod.v1';
let mode='day',selected=nowLocal(),query='',limit=40,composing=false,scrollBefore=0,listScroll=0,detailReturn=null;
try{history.scrollRestoration='manual'}catch{}
function restoreList(y,key){requestAnimationFrame(()=>{if(page!=='capture'||composing)return;const row=key&&[...results.querySelectorAll('.lite-note-row')].find(x=>x.dataset.liteRecordKey===key);if(row)row.focus({preventScroll:true});window.scrollTo(0,y)})}
try{const p=localStorage.getItem(pref);if(['day','week','month','all'].includes(p))mode=p}catch{}
const names={day:tr('일','D'),week:tr('주','W'),month:tr('월','M'),all:tr('전체','All')};
for(const k of Object.keys(names)){const b=button(names[k],()=>{mode=k;limit=40;try{localStorage.setItem(pref,k)}catch{}drawNotes()},'lite-mode');b.dataset.mode=k;b.setAttribute('aria-label',{day:tr('일간','Daily'),week:tr('주간','Weekly'),month:tr('월간','Monthly'),all:tr('전체','All records')}[k]);modes.append(b)}
head.append(heading,modes);
const period=node('div','lite-period');
const dateWrap=node('label','lite-date-pick'),dateText=node('span','lite-range'),chev=node('span','lite-date-chevron','⌄'),picker=node('input','lite-native-date');picker.type='date';picker.setAttribute('aria-label',tr('기록 날짜 선택','Choose record date'));dateWrap.append(dateText,chev,picker);
const prev=button('‹',()=>movePeriod(-1),'lite-period-arrow'),next=button('›',()=>movePeriod(1),'lite-period-arrow');prev.setAttribute('aria-label',tr('이전 기간','Previous period'));next.setAttribute('aria-label',tr('다음 기간','Next period'));
const jump=button('',()=>{selected=nowLocal();limit=40;drawNotes()},'lite-period-now');const jumpInk=node('span','lite-now-ink');jump.append(jumpInk);period.append(dateWrap,prev,jump,next);
const search=node('input','field lite-note-search');search.type='search';search.placeholder=tr('기록 검색','Search notes');search.setAttribute('aria-label',search.placeholder);
const results=node('div','lite-note-results');list.append(head,period,search,results);capture.append(list);
const composer=$('qc-v2'),composeBar=node('div','lite-compose-bar'),composeDate=node('span','lite-compose-date');
composeBar.hidden=true;
const closeCompose=button(tr('‹ 기록','‹ Records'),()=>finishCompose(),'lite-compose-back');composeBar.append(closeCompose,composeDate);composer.before(composeBar);
const fab=button('',()=>openCompose(),'lite-compose-fab');fab.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';fab.setAttribute('aria-label',tr('새 메모','New note'));capture.append(fab);
function bounds(){if(mode==='all')return ['0000-00-00','9999-12-31'];if(mode==='week'){const a=monday(selected);return [a,dayAdd(a,6)]}if(mode==='month'){const a=selected.slice(0,7)+'-01';return [a,dayAdd(monthAdd(a,1),-1)]}return [selected,selected]}
function monthAdd(d,n){const [y,m,day]=d.split('-').map(Number),a=new Date(Date.UTC(y,m-1+n,1)),last=new Date(Date.UTC(a.getUTCFullYear(),a.getUTCMonth()+1,0)).getUTCDate();a.setUTCDate(Math.min(day,last));return a.toISOString().slice(0,10)}
function movePeriod(n){selected=mode==='month'?monthAdd(selected,n):dayAdd(selected,n*(mode==='week'?7:1));limit=40;drawNotes()}
picker.addEventListener('change',()=>{if(/^\d{4}-\d{2}-\d{2}$/.test(picker.value)){selected=picker.value;limit=40;drawNotes()}});
function showPeriod(){const [a,b]=bounds(),today=nowLocal(),on=today>=a&&today<=b;
 for(const el of modes.children)el.setAttribute('aria-pressed',String(el.dataset.mode===mode));period.hidden=mode==='all';
 const md=d=>Number(d.slice(5,7))+'/'+Number(d.slice(8,10));
 const kday=['일','월','화','수','목','금','토'][weekday(selected)];
 dateText.textContent=mode==='day'?tr(Number(selected.slice(5,7))+'월 '+Number(selected.slice(8,10))+'일 '+kday,fmt(selected)):mode==='week'?(a.slice(0,4)!==today.slice(0,4)?a.slice(0,4)+'. ':'')+md(a)+' – '+md(b):tr(selected.slice(0,4)+'년 '+Number(selected.slice(5,7))+'월',selected.slice(0,7));
 picker.value=selected;jumpInk.textContent={day:tr('오늘','Today'),week:tr('이번 주','This week'),month:tr('이번 달','This month'),all:''}[mode];jump.classList.toggle('is-current',on);jump.setAttribute('aria-label',jumpInk.textContent);
}
function composeTarget(){return mode==='all'?nowLocal():selected}
function openCompose(){if(composing)return;scrollBefore=window.scrollY;listScroll=scrollBefore;const d=composeTarget();composing=true;capture.classList.add('lite-composing');composeBar.hidden=false;if(date!==d)changeDate(d);else render();composeDate.textContent=fmt(d);window.scrollTo(0,0);$('qc-text').focus()}
function finishCompose(restore=true){if(!composing)return true;if(window.konaLiteFlushCaptureDraft?.()===false){toast(tr('임시 저장에 실패했어요. 내용을 복사하거나 다시 저장해 주세요.','Draft was not saved. Copy your text or retry.'));return false}
 const more=composer.querySelector('.kona-capture-tags button[aria-expanded="true"]');if(more)more.click();
 composing=false;capture.classList.remove('lite-composing');composeBar.hidden=true;drawNotes();listScroll=scrollBefore;if(restore){fab.focus({preventScroll:true});restoreList(scrollBefore)}return true}
function openListDetail(r){detailReturn={y:window.scrollY,key:r.key,seen:false};r.open();}
const detailObserver=new MutationObserver(()=>{if(!detailReturn)return;const open=konaVisibleSheets().some(x=>x.getClientRects().length)||!!document.querySelector('dialog[open]');if(open){detailReturn.seen=true;return}if(detailReturn.seen){const {y,key}=detailReturn;detailReturn=null;restoreList(y,key)}});
detailObserver.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','open']});
$('qc-submit').addEventListener('click',()=>{if(!composing)return;const q=db.days[date]?.qcDraft;const saved=(!q?.text?.trim()&&!q?.title?.trim()&&!q?.tags?.length)&&!$('qc-text').value.trim()&&!$('qc-note-title').value.trim();if(saved){finishCompose()}});
function drawNotes(){
 showPeriod();results.replaceChildren();
 const all=[],[lo,hi]=bounds();
 for(const [d,v] of Object.entries(db.days||{})){
  if(d<lo||d>hi)continue;
  for(const q of v.quickCaptureEntries||[])all.push({date:d,time:q.time||'',title:q.title||'',body:q.text||'',type:'note',key:'note:'+d+':'+q.id,tags:q.tags||[],open:()=>konaOpenReviewEditor(d,'q-'+q.id)});
  for(const s of v.sessions||[])if(s.kind==='prayer')all.push({date:d,time:s.start||s.at||'',title:s.task||tr('개인 기도','Personal prayer'),body:s.note||'',type:'prayer',key:'prayer:'+d+':'+(s.id||s.start),tags:[],open:()=>openSessionNote(d,s)});
 }
 for(const p of db.prayers||[])for(const r of p.responseLogs||[]){const d=r.date||p.since||'';if(d>=lo&&d<=hi)all.push({date:d,time:'',title:p.title,body:r.text||'',type:'response',key:'response:'+d+':'+p.id+':'+(r.id||r.text||''),tags:[],open:()=>window.konaOpenPrayerRequest?.(p.id)})}
 const q=query.trim().toLocaleLowerCase();
 const rows=all.filter(x=>!q||(x.title+' '+x.body).toLocaleLowerCase().includes(q)).sort((a,b)=>b.date.localeCompare(a.date)||b.time.localeCompare(a.time));
 const target=composeTarget(),draft=db.days[target]?.qcDraft;const pending=Boolean(draft&&(draft.text?.trim()||draft.title?.trim()||draft.tags?.length));fab.classList.toggle('has-draft',pending);fab.setAttribute('aria-label',pending?tr('작성 중인 메모 이어 쓰기','Continue draft'):tr('새 메모','New note'));
 if(!rows.length){results.append(node('p','lite-empty',q?tr('검색 결과가 없어요.','No matching records.'):tr('아직 남긴 기록이 없어요.','No records yet.')));return}
 let last='';
 for(const r of rows.slice(0,limit)){
  if(last!==r.date){last=r.date;if(mode!=='day'){const label=r.date===nowLocal()?tr('오늘','Today'):r.date===dayAdd(nowLocal(),-1)?tr('어제','Yesterday'):r.date;results.append(node('h3','lite-date',label))}}
  const b=button('',()=>openListDetail(r),'lite-note-row'),copy=node('span','lite-note-copy'),first=r.title||r.body.trim().split('\n')[0]||tr('기도 기록','Prayer record');b.dataset.liteRecordKey=r.key;
  copy.append(node('strong','lite-note-title',first));
  if(r.title&&r.body)copy.append(node('span','lite-note-body',r.body));
  const type=r.type==='prayer'?tr('기도','Prayer'):r.type==='response'?tr('응답·감사','Response / gratitude'):'';
  if(type)copy.append(node('span','lite-note-kind',type));
  if(r.tags.length&&typeof konaApplyNoteTagIcon==='function')konaApplyNoteTagIcon(copy.firstChild,r.tags);
  b.append(copy,node('span','lite-note-time',r.time));results.append(b);
 }
 if(rows.length>limit)results.append(button(tr('더 보기','More'),()=>{limit+=40;drawNotes()},'lite-more'));
}
search.addEventListener('input',()=>{query=search.value;limit=40;drawNotes()});
const routine=node('section','lite-routine-card card');
routine.id='litePrayerRoutines';
const undoBar=node('div','lite-routine-undo'),undoText=node('span','lite-routine-undo-copy');
undoBar.hidden=true;undoBar.setAttribute('role','status');let undoInfo=null;
function refreshUndo(){if(!undoInfo||db.checks[undoInfo.key]?.prayerSessionId!==undoInfo.id){undoInfo=null;undoBar.hidden=true}else undoBar.hidden=false}
const undoButton=button(tr('실행 취소','Undo'),()=>{
 const info=undoInfo;if(!info||db.checks[info.key]?.prayerSessionId!==info.id){refreshUndo();return}
 if(guardedMutation(()=>{if(db.checks[info.key]?.prayerSessionId===info.id)delete db.checks[info.key]},tr('완료 취소를 저장하지 못했어요.','Could not undo completion.'))){undoInfo=null;refreshUndo();render();toast(tr('루틴 완료만 취소했어요.','Routine completion undone.'))}
},'lite-routine-undo-button');
const dismissUndo=button('×',()=>{undoInfo=null;refreshUndo()},'lite-routine-undo-dismiss');dismissUndo.setAttribute('aria-label',tr('안내 닫기','Dismiss notice'));
undoBar.append(undoText,undoButton,dismissUndo);focus.append(undoBar,routine);
window.konaLiteRoutineCompleted=info=>{undoInfo=info;undoText.textContent=tr('루틴 완료: ','Routine completed: ')+info.title;refreshUndo()};
const oldOpenRoutine=openRoutineForm;
openRoutineForm=function(){
 oldOpenRoutine.apply(this,arguments);
 const link=$('taskAlsoPrayer');
 link.checked=true;link.dispatchEvent(new Event('change',{bubbles:true}));
 $('taskFormHeading').textContent=tr('기도 루틴 추가','Add prayer routine');
};
const oldBeginEdit=beginEditTask;
beginEditTask=function(t){
 oldBeginEdit(t);
 if(isDailyRoutine(t)&&t.linkedPrayerId)$('taskFormHeading').textContent=tr('기도 루틴 수정','Edit prayer routine');
};
function drawRoutine(){
 routine.replaceChildren();
 const h=node('div','lite-routine-head');
 h.append(node('h2','',tr('기도 루틴','Prayer routines')),button(tr('＋ 추가','＋ Add'),()=>openRoutineForm(),'mini-btn lite-routine-add'));routine.append(h);
 const tasks=db.tasks.filter(t=>isDailyRoutine(t)&&db.prayers.some(p=>p.id===t.linkedPrayerId&&!p.answered)&&routineWeekDates(date).some(d=>routineDayState(t,d,date).active));
 if(!tasks.length){routine.append(node('p','lite-empty',tr('반복해서 기도하고 싶은 제목을 추가해 보세요.','Add a prayer you want to repeat.')));return}
 routine.append(routineWeekHeader(),...tasks.map(routineWeekRow));
}
const oldRender=render;
render=function(){
 const result=oldRender.apply(this,arguments);
 document.body.classList.toggle('lite-record-page',page==='capture');
 if(page==='capture')drawNotes();else if(composing){composing=false;capture.classList.remove('lite-composing');composeBar.hidden=true}
 if(page==='focus'){
  if(!sess.started&&sessKind!=='prayer'){sessKind='prayer';sessDurMin=db.settings.timerPresets?.prayer??10;renderFocus()}
  drawRoutine();refreshUndo();
  const total=$('focusTotal');if(total){const secs=(db.days[date]?.sessions||[]).filter(s=>s.kind==='prayer').reduce((a,s)=>a+Number(s.seconds||0),0);total.textContent=tr('기도 ','Prayer ')+formatSessionDuration(secs);total.hidden=!secs}
 }
 sizeTabs();
 for(const b of bar.querySelectorAll('button[data-page]')){
  const on=b.dataset.page===(page==='records'?'capture':page);
  b.classList.toggle('active',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
 }
 return result;
};
// Route from prayer requests to the original weekly recurrence editor without exposing Plan.
// Session details can jump to the record day without reviving the hidden Plan route.
const oldSessionActions=renderSessionActions;
renderSessionActions=function(){const out=oldSessionActions.apply(this,arguments);const root=$('sessionActions');if(root&&activeSessionNote){for(const b of root.querySelectorAll('button')){if(b.getAttribute('aria-label')===KonaI18n.t('Go to record date')){const d=activeSessionNote.d;b.onclick=()=>{closeSheet('sessionNoteModal');detailReturn=null;selected=d;mode='day';try{localStorage.setItem(pref,mode)}catch{}limit=40;nav('capture');drawNotes();restoreList(0)}}else if(b.getAttribute('aria-label')===KonaI18n.t('Focus on linked task'))b.hidden=true}}return out};
const oldOpen=window.konaOpenPrayerRequest;
if(typeof oldOpen==='function')window.konaOpenPrayerRequest=id=>{if(!sess.started){sessKind='prayer';sessDurMin=db.settings.timerPresets?.prayer??10}return oldOpen(id)};
const library=$('focusLibraryOpen');library.addEventListener('click',()=>{if(!sess.started)sessKind='prayer'},true);
const initial=()=>{const t=$('tutorialModal');if(t&&!t.hidden&&typeof closeTutorial==='function')closeTutorial();if(!['capture','focus','records'].includes(page))nav('capture',{skipHistory:true});else render();};
initial();
window.addEventListener('load',()=>{if(page!=='capture'&&page!=='focus'&&page!=='records')nav('capture',{skipHistory:true});});
})();
