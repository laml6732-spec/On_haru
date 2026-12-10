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
const oldNav=nav;
nav=function(p,opt={}){
 // Keep the original record/editor route available; avoid the removed planning/check-in tabs.
 if(['today','schedule','checkin'].includes(p))p='capture';
 if(p==='focus'&&!sess.started)opt={...opt,kind:'prayer'};
 return oldNav.call(this,p,opt);
};
const backToNotes=button(tr('‹ 기록','‹ Notes'),()=>nav('capture'),'lite-record-back');
$('page-records').prepend(backToNotes);
const list=node('section','lite-note-list'),head=node('div','lite-list-head');
head.append(node('h2','',tr('기록','Records')));
const search=node('input','field lite-note-search');
search.type='search';search.placeholder=tr('기록 검색','Search notes');search.setAttribute('aria-label',search.placeholder);
const results=node('div','lite-note-results');list.append(head,search,results);capture.append(list);
let query='',limit=40;
function drawNotes(){
 results.replaceChildren();
 const all=[];
 for(const [d,v] of Object.entries(db.days||{})){
  for(const q of v.quickCaptureEntries||[])all.push({date:d,time:q.time||'',title:q.title||'',body:q.text||'',type:'note',tags:q.tags||[],open:()=>window.konaOpenArchiveRecord?.(d,q.id,true)});
  for(const s of v.sessions||[])if(s.kind==='prayer')all.push({date:d,time:s.start||s.at||'',title:s.task||tr('개인 기도','Personal prayer'),body:s.note||'',type:'prayer',tags:[],open:()=>openSessionNote(d,s)});
 }
 for(const p of db.prayers||[])for(const r of p.responseLogs||[])all.push({date:r.date||p.since||'',time:'',title:p.title,body:r.text||'',type:'response',tags:[],open:()=>window.konaOpenPrayerRequest?.(p.id)});
 const q=query.trim().toLocaleLowerCase();
 const rows=all.filter(x=>!q||(x.title+' '+x.body).toLocaleLowerCase().includes(q)).sort((a,b)=>b.date.localeCompare(a.date)||b.time.localeCompare(a.time));
 if(!rows.length){results.append(node('p','lite-empty',q?tr('검색 결과가 없어요.','No matching records.'):tr('마음에 남은 순간을 위에 적어 보세요.','Capture a thought above.')));return}
 let last='';
 for(const r of rows.slice(0,limit)){
  if(last!==r.date){last=r.date;const label=r.date===nowLocal()?tr('오늘','Today'):r.date===dayAdd(nowLocal(),-1)?tr('어제','Yesterday'):r.date;results.append(node('h3','lite-date',label))}
  const b=button('',r.open,'lite-note-row'),copy=node('span','lite-note-copy'),first=r.title||r.body.trim().split('\n')[0]||tr('기도 기록','Prayer record');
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
routine.id='litePrayerRoutines';focus.append(routine);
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
 if(page==='capture')drawNotes();
 if(page==='focus'){
  if(!sess.started&&sessKind!=='prayer'){sessKind='prayer';sessDurMin=db.settings.timerPresets?.prayer??10;renderFocus()}
  drawRoutine();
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
const oldOpen=window.konaOpenPrayerRequest;
if(typeof oldOpen==='function')window.konaOpenPrayerRequest=id=>{if(!sess.started){sessKind='prayer';sessDurMin=db.settings.timerPresets?.prayer??10}return oldOpen(id)};
const library=$('focusLibraryOpen');library.addEventListener('click',()=>{if(!sess.started)sessKind='prayer'},true);
const initial=()=>{const t=$('tutorialModal');if(t&&!t.hidden&&typeof closeTutorial==='function')closeTutorial();if(!['capture','focus','records'].includes(page))nav('capture',{skipHistory:true});else render();};
initial();
window.addEventListener('load',()=>{if(page!=='capture'&&page!=='focus'&&page!=='records')nav('capture',{skipHistory:true});});
})();
