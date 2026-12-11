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
 b.onclick=e=>{e.preventDefault();e.stopImmediatePropagation();if(page!==id)nav(id,id==='focus'?{kind:'prayer'}:{});};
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
const names={day:tr('일간','Day'),week:tr('주간','Week'),month:tr('월간','Month'),all:tr('전체','All')};
for(const k of Object.keys(names)){const b=button(names[k],()=>{mode=k;limit=40;try{localStorage.setItem(pref,k)}catch{}drawNotes()},'lite-mode');b.dataset.mode=k;b.setAttribute('aria-label',{day:tr('일간','Daily'),week:tr('주간','Weekly'),month:tr('월간','Monthly'),all:tr('전체','All records')}[k]);modes.append(b)}
head.append(heading);
const period=node('div','lite-period');
const dateWrap=node('label','lite-date-pick'),dateText=node('span','lite-range'),chev=node('span','lite-date-chevron','⌄'),picker=node('input','lite-native-date');picker.type='date';picker.setAttribute('aria-label',tr('기록 날짜 선택','Choose record date'));dateWrap.append(dateText,chev,picker);
const prev=button('‹',()=>movePeriod(-1),'lite-period-arrow'),next=button('›',()=>movePeriod(1),'lite-period-arrow');prev.setAttribute('aria-label',tr('이전 기간','Previous period'));next.setAttribute('aria-label',tr('다음 기간','Next period'));
const jump=button('',()=>chooseDate(nowLocal()),'lite-period-now');const jumpInk=node('span','lite-now-ink');jump.append(jumpInk);period.append(prev,dateWrap,next);const returnRow=node('div','lite-return-row');returnRow.append(jump);
const calendar=node('div','calendar lite-calendar');
const search=node('input','field lite-note-search');search.type='search';search.id='liteSearch';
search.placeholder=tr('제목·본문·태그 검색','Search titles, text and tags');search.setAttribute('aria-label',search.placeholder);
const searchRow=node('div','lite-search-row');searchRow.hidden=true;
const searchToggle=button('',()=>setSearch(searchRow.hidden),'lite-tool-button');
searchToggle.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/></svg>';
const searchLabel=tr('기록 검색','Search records');searchToggle.setAttribute('aria-label',searchLabel);searchToggle.setAttribute('aria-expanded','false');
searchRow.id='liteSearchRow';searchToggle.setAttribute('aria-controls',searchRow.id);
const clearSearch=button('×',()=>{search.value='';updateSearch();search.focus()},'lite-tool-button');
clearSearch.setAttribute('aria-label',tr('검색어 초기화','Clear search'));searchRow.append(search,clearSearch);
function setSearch(open){
 searchRow.hidden=!open;searchToggle.setAttribute('aria-expanded',String(open));
 searchToggle.setAttribute('aria-label',open?tr('검색 접기','Close search'):searchLabel);
 (open?search:searchToggle).focus({preventScroll:true});
}
const typeLabels={note:tr('메모','Note'),schedule:tr('일정 메모','Schedule note'),headline:tr('오늘의 한 줄','One-line note'),morning:tr('아침기도','Morning prayer'),prayer:tr('기도','Prayer'),response:tr('응답·감사','Response / gratitude')};
const filters=node('details','archive-filter-disclosure lite-filters');
const filterToggle=node('summary','lite-tool-button');filterToggle.setAttribute('aria-label',tr('기록 필터','Record filters'));
filterToggle.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M7 12h10m-7 5h4"/></svg>';
const filterPanel=node('div','archive-filter-row lite-filter-panel');
const importance=node('input');importance.type='checkbox';
const typeFilter=node('select','field'),scheduleFilter=node('select','field');
typeFilter.append(new Option(tr('모든 유형','All types'),''),...Object.entries(typeLabels).map(([key,label])=>new Option(label,key)));
for(const [label,control] of [[tr('중요 기록만','Important only'),importance],[tr('기록 유형','Record type'),typeFilter],[tr('관련 일정','Related event'),scheduleFilter]]){
 const field=node('label','review-filter lite-filter-field',label);field.append(control);filterPanel.append(field);
 control.addEventListener('change',()=>{limit=40;drawNotes()});
}
filters.append(filterToggle,filterPanel);document.addEventListener('pointerdown',e=>{if(filters.open&&!filters.contains(e.target))filters.open=false});
const tools=node('div','lite-list-tools');tools.append(searchToggle,filters);head.append(tools);
const addHeadline=button(tr('＋ 오늘의 한 줄','＋ One-line note'),()=>openHeadline(selected),'lite-headline-add');
const results=node('div','lite-note-results');
const resultHead=node('div','lite-results-head'),resultTitle=node('h3','',tr('남긴 기록','Records')),resultCount=node('span','lite-results-count');resultHead.append(resultTitle,resultCount);list.append(head,modes,searchRow,period,returnRow,calendar,addHeadline,resultHead,results);capture.append(list);
const composer=$('qc-v2'),composeBar=node('div','lite-compose-bar'),composeDate=node('span','lite-compose-date');
composeBar.hidden=true;
const closeCompose=button(tr('‹ 뒤로','‹ Back'),()=>finishCompose(),'lite-compose-back');
const saveNote=$('qc-submit');
composeBar.append(closeCompose,composeDate,saveNote);composer.before(composeBar);
saveNote.classList.add('lite-compose-done');
const fab=button('',()=>openCompose(),'lite-compose-fab');fab.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';const fabText=node('span','lite-fab-label',tr('새 메모','New note'));fab.append(fabText);fab.setAttribute('aria-label',tr('새 메모','New note'));capture.append(fab);
function bounds(){if(mode==='all')return ['0000-00-00','9999-12-31'];if(mode==='week'){const a=monday(selected);return [a,dayAdd(a,6)]}if(mode==='month'){const a=selected.slice(0,7)+'-01';return [a,dayAdd(monthAdd(selected.slice(0,7),1)+'-01',-1)]}return [selected,selected]}
function moveMonth(d,n){
 const target=monthAdd(d.slice(0,7),n),last=dayAdd(monthAdd(target,1)+'-01',-1);
 return target+'-'+(d.slice(-2)<last.slice(-2)?d.slice(-2):last.slice(-2));
}
function chooseDate(d){selected=d;limit=40;drawNotes()}
function movePeriod(n){chooseDate(mode==='month'?moveMonth(selected,n):dayAdd(selected,n*(mode==='week'?7:1)))}
picker.addEventListener('change',()=>{if(/^\d{4}-\d{2}-\d{2}$/.test(picker.value))chooseDate(picker.value)});
function drawCalendar(recordDates){
 calendar.hidden=!['week','month'].includes(mode);
 if(calendar.hidden)return;
 const today=nowLocal(),week=monday(selected),month=selected.slice(0,7);
 const dates=mode==='week'?Array.from({length:7},(_,i)=>dayAdd(week,i)):calendarMonthDates(month);
 calendar.replaceChildren(...KORDER.map(label=>node('span','weekday',label)));
 for(const d of dates){
  const has=recordDates.has(d),cell=button('',()=>{chooseDate(d);calendar.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true})},'daycell compact');
  cell.classList.toggle('dim',mode==='month'&&!d.startsWith(month));
  cell.classList.toggle('active',d===selected);cell.classList.toggle('today',d===today);
  if(d===today)cell.setAttribute('aria-current','date');
  cell.setAttribute('aria-pressed',String(d===selected));
  cell.setAttribute('aria-label',fmt(d)+(has?tr(' · 기록 있음',' · Records saved'):''));
  cell.append(node('span','num',String(Number(d.slice(-2)))));
  if(has)cell.append(node('i','calendar-dot'));
  calendar.append(cell);
 }
}
function showPeriod(){const [a,b]=bounds(),today=nowLocal(),on=today>=a&&today<=b;
 for(const el of modes.children)el.setAttribute('aria-pressed',String(el.dataset.mode===mode));period.hidden=mode==='all';returnRow.hidden=period.hidden;
 const md=d=>Number(d.slice(5,7))+'/'+Number(d.slice(8,10));
 const kday=['일','월','화','수','목','금','토'][weekday(selected)];
 dateText.textContent=mode==='day'?tr(Number(selected.slice(5,7))+'월 '+Number(selected.slice(8,10))+'일 '+kday+'요일',fmt(selected)):mode==='week'?(a.slice(0,4)!==today.slice(0,4)?a.slice(0,4)+'. ':'')+md(a)+' – '+md(b):tr(selected.slice(0,4)+'년 '+Number(selected.slice(5,7))+'월',selected.slice(0,7));
 picker.value=selected;const current=on&&selected===today;const currentLabels={day:tr('오늘','Today'),week:tr('이번 주','This week'),month:tr('이번 달','This month'),all:''},returnLabels={day:tr('오늘로 돌아가기','Back to today'),week:tr('이번 주로 돌아가기','Back to this week'),month:tr('이번 달로 돌아가기','Back to this month'),all:''};jumpInk.textContent=(current?currentLabels:returnLabels)[mode];jump.classList.toggle('is-current',current);jump.disabled=current;jump.setAttribute('aria-label',jumpInk.textContent);
}
function composeTarget(){return mode==='all'?nowLocal():selected}
function openCompose(){if(composing)return;scrollBefore=window.scrollY;listScroll=scrollBefore;const d=composeTarget();composing=true;capture.classList.add('lite-composing');document.body.classList.add('lite-writing');composeBar.hidden=false;if(date!==d)changeDate(d);else render();composeDate.textContent=fmt(d);window.scrollTo(0,0);$('qc-text').focus()}
function finishCompose(restore=true){if(!composing)return true;if(window.konaLiteFlushCaptureDraft?.()===false){toast(tr('임시 저장에 실패했어요. 내용을 복사하거나 다시 저장해 주세요.','Draft was not saved. Copy your text or retry.'));return false}
 const more=composer.querySelector('.kona-capture-tags button[aria-expanded="true"]');if(more)more.click();
 composing=false;capture.classList.remove('lite-composing');document.body.classList.remove('lite-writing');composeBar.hidden=true;drawNotes();listScroll=scrollBefore;if(restore){fab.focus({preventScroll:true});restoreList(scrollBefore)}return true}
function openListDetail(r){detailReturn={y:window.scrollY,key:r.key,seen:false};r.open();}
const detailObserver=new MutationObserver(()=>{if(!detailReturn)return;const open=konaVisibleSheets().some(x=>x.getClientRects().length)||!!document.querySelector('dialog[open]');if(open){detailReturn.seen=true;return}if(detailReturn.seen){const {y,key}=detailReturn;detailReturn=null;restoreList(y,key)}});
detailObserver.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','open']});
$('qc-submit').addEventListener('click',()=>{if(!composing)return;const q=db.days[date]?.qcDraft;const saved=(!q?.text?.trim()&&!q?.title?.trim()&&!q?.tags?.length)&&!$('qc-text').value.trim()&&!$('qc-note-title').value.trim();if(saved){finishCompose()}});
function openHeadline(d){
 openListDetail({key:'headline:'+d,open:()=>konaOpenReviewEditor(d,'headline')});
}
function collectRecords(){
 const entries=[];
 for(const [d,v] of Object.entries(db.days||{})){
  if(v.headline?.trim())entries.push({date:d,time:'',title:typeLabels.headline,body:v.headline,type:'headline',key:'headline:'+d,tags:v.headlineTags||[],open:()=>konaOpenReviewEditor(d,'headline')});
  const events=new Map(dayEvents(d).map(event=>[event.id,event]));
  for(const q of v.quickCaptureEntries||[]){
   const event=events.get(q.scheduleId);
   entries.push({date:d,time:q.time||'',title:q.title||'',body:q.text||'',type:'note',
    key:'note:'+d+':'+q.id,tags:q.tags||[],important:!!q.important||(v.important||[]).includes(q.id),
    scheduleId:q.scheduleId||'',schedule:KonaI18n.eventLabel(event)||(q.scheduleId?q.scheduleTitle:''),
    open:()=>konaOpenReviewEditor(d,'q-'+q.id,{preview:true})});
  }
  const noteIds=new Set([...Object.keys(v.eventNotes||{}),...Object.keys(v.eventNoteTitles||{}),...Object.keys(v.eventNoteTags||{})]);
  for(const id of noteIds){
   if(id.startsWith('__'))continue;
   const body=eventMemoText(d,id),title=eventNoteTitle(d,id),tags=v.eventNoteTags?.[id]||[];
   if(konaReviewLinkedMirror(v,id,body)||(!body.trim()&&!title&&!tags.length))continue;
   const event=events.get(id)||db.events.find(e=>e.id===id);
   entries.push({date:d,time:event?.start||'',title,body,type:'schedule',key:'event:'+d+':'+id,tags,
    important:(v.important||[]).includes(id),scheduleId:id,schedule:KonaI18n.eventLabel(event)||tr('이전 일정','Previous event'),
    open:()=>konaOpenReviewEditor(d,'event-'+id)});
  }
  for(const s of v.sessions||[]){
   if(s.kind!=='prayer')continue;
   const morning=s.origin==='morning-checkin';
   entries.push({date:d,time:s.start||s.at||'',title:morning?typeLabels.morning:s.task||tr('개인 기도','Personal prayer'),body:s.note||'',
    type:morning?'morning':'prayer',key:'prayer:'+d+':'+(s.id||s.start),tags:s.tags||[],open:()=>openSessionNote(d,s)});
  }
 }
 for(const p of db.prayers||[])for(const r of p.responseLogs||[]){
  const d=r.date||p.since;if(!d)continue;
  entries.push({date:d,time:'',title:p.title,body:r.text||'',type:'response',key:'response:'+d+':'+p.id+':'+(r.id||r.text||''),tags:[],open:()=>window.konaOpenPrayerRequest?.(p.id)});
 }
 return entries;
}
function drawNotes(){
 showPeriod();results.replaceChildren();
 const all=collectRecords(),[lo,hi]=bounds(),q=query.trim().toLocaleLowerCase();
 drawCalendar(new Set(all.map(x=>x.date)));
 const headlineText=db.days[selected]?.headline?.trim()||'';addHeadline.hidden=mode==='all'||!!(q||importance.checked||typeFilter.value||scheduleFilter.value);addHeadline.replaceChildren();const headlineLabel=node('span','lite-headline-label',tr(selected===nowLocal()?'오늘의 한 줄':'이날의 한 줄','One-line note'));headlineLabel.append(node('span','lite-headline-action',headlineText?'›':'＋'));addHeadline.append(headlineLabel,node('span','lite-headline-copy',headlineText||tr('마음에 남은 한 줄을 적어 보세요.','Write a line to remember.')));addHeadline.classList.toggle('is-empty',!headlineText);
 const activeSchedule=scheduleFilter.value;
 const schedules=new Map(all.filter(x=>x.scheduleId).map(x=>[x.scheduleId,x.schedule||tr('이전 일정','Previous event')]));
 scheduleFilter.replaceChildren(new Option(tr('모든 일정','All events'),''),new Option(tr('연결된 일정 있음','Linked to an event'),'linked'),new Option(tr('일정 연결 없음','No linked event'),'unlinked'),...[...schedules].sort((a,b)=>a[1].localeCompare(b[1])).map(([id,label])=>new Option(label,id)));
 scheduleFilter.value=[...scheduleFilter.options].some(x=>x.value===activeSchedule)?activeSchedule:'';
 const schedule=scheduleFilter.value,filtered=!!(q||importance.checked||typeFilter.value||schedule);
 filters.classList.toggle('is-active',!!(importance.checked||typeFilter.value||schedule));
 searchToggle.classList.toggle('is-active',!!q);
 const rows=all.filter(x=>{
  if(x.date<lo||x.date>hi||importance.checked&&!x.important||typeFilter.value&&x.type!==typeFilter.value)return false;
  if(schedule&&(schedule==='linked'?!x.scheduleId:schedule==='unlinked'?!!x.scheduleId:x.scheduleId!==schedule))return false;
  if(!q)return true;
  const tags=x.tags.flatMap(id=>[id,KONA_NOTE_TAGS.find(([key])=>key===id)?.[1]]);
  return [x.title,x.body,...tags].join(' ').toLocaleLowerCase().includes(q);
 }).sort((a,b)=>b.date.localeCompare(a.date)||b.time.localeCompare(a.time)).filter(x=>addHeadline.hidden||x.type!=='headline'||x.date!==selected);
 const target=composeTarget(),draft=db.days[target]?.qcDraft;
 const pending=Boolean(draft&&(draft.text?.trim()||draft.title?.trim()||draft.tags?.length));fab.classList.toggle('has-draft',pending);
 fab.setAttribute('aria-label',pending?tr('작성 중인 메모 이어 쓰기','Continue draft'):tr('새 메모','New note'));
 resultTitle.textContent=mode==='all'?tr('모든 기록','All records'):tr('남긴 기록','Records');resultCount.textContent=tr(rows.length+'개',String(rows.length));fabText.textContent=pending?tr('이어 쓰기','Continue draft'):tr('새 메모','New note');if(!rows.length){
  const empty=node('div','lite-record-empty');const mark=node('span','lite-empty-icon');mark.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>';empty.append(mark,node('strong','',filtered?tr('검색 결과가 없어요.','No matching records.'):tr('아직 남긴 기록이 없어요.','No records yet.')));if(!filtered)empty.append(node('p','',tr('마음에 남은 순간을 기록해 보세요.','Capture a moment to remember.')));results.append(empty);
  return;
 }
 let last='';
 for(const r of rows.slice(0,limit)){
  if(last!==r.date){last=r.date;if(mode!=='day')results.append(node('h3','lite-date',r.date===nowLocal()?tr('오늘','Today'):r.date===dayAdd(nowLocal(),-1)?tr('어제','Yesterday'):fmt(r.date)))}
  const b=button('',()=>openListDetail(r),'lite-note-row'),copy=node('span','lite-note-copy');const meta=node('span','lite-note-meta');if(r.time)meta.append(node('span','lite-note-time',r.time));meta.append(node('span','lite-note-kind',typeLabels[r.type]));if(r.important){const star=node('span','lite-note-star','★');star.setAttribute('aria-label',tr('중요','Important'));meta.append(star)}copy.append(meta);
  b.dataset.liteRecordKey=r.key;b.classList.toggle('review-is-important',!!r.important);
  const bodyLine=r.body.trim().split(/\r?\n/),first=r.title||bodyLine.shift()||typeLabels[r.type];
  const needsBody=r.title?r.body:bodyLine.join('\n').trim();
  const title=node(r.title?'strong':'span','lite-note-title',konaNoteDisplay(first,r.tags));
  title.classList.add('rv-user-note-title');
  if(!r.title)title.classList.add('lite-note-first-line');
  konaApplyNoteTagIcon(title,r.tags);copy.append(title);
  if(needsBody)copy.append(node('span','lite-note-body',needsBody));
  if(r.schedule)copy.append(node('span','lite-note-kind',r.schedule));
  b.append(copy);results.append(b);
 }
 if(rows.length>limit)results.append(button(tr('더 보기','More'),()=>{limit+=40;drawNotes()},'lite-more'));
}
function updateSearch(){query=search.value;limit=40;drawNotes()}
search.addEventListener('input',updateSearch);
const morningPrompt=$('morningPrayerPrompt');
const morningBack=button(tr('‹ 기도','‹ Prayer'),()=>{
 morningCheckinPrayerLaunchDate='';render();
},'lite-compose-back lite-morning-back');
const prayerHeading=node('h2','lite-prayer-heading',tr('기도','Prayer'));focus.prepend(prayerHeading,morningPrompt,morningBack);
function refreshMorning(){
 const setup=document.body.classList.contains('morning-prayer-setup');
 const completed=(db.days[date]?.sessions||[]).some(s=>s.kind==='prayer'&&s.origin==='morning-checkin');
 morningPrompt.hidden=setup||!!sess.started;morningBack.hidden=!setup;prayerHeading.hidden=setup||!!sess.started;
 morningPrompt.classList.toggle('morning-prayer-completed',completed);
 const flower=morningPrompt.querySelector('img');
 flower.src='./assets/hibiscus-task-'+(completed?'done':'off')+'.png';
 flower.alt=completed?tr('완료','Complete'):'';
}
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
 saveNote.textContent=tr('완료','Done');saveNote.setAttribute('aria-label',saveNote.textContent);
 document.body.classList.toggle('lite-record-page',page==='capture');
 if(page==='capture')drawNotes();else if(composing){composing=false;capture.classList.remove('lite-composing');document.body.classList.remove('lite-writing');composeBar.hidden=true}
 if(page==='focus'){
  if(!sess.started&&sessKind!=='prayer'){sessKind='prayer';sessDurMin=db.settings.timerPresets?.prayer??10;renderFocus()}
  refreshMorning();drawRoutine();refreshUndo();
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
