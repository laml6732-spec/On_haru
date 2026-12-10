/* Local, additive plan-file import. No network, no executable input. */
const OnHaruPlanImport=(()=>{
 'use strict';
 const daysMap={sun:0,mon:1,tue:2,wed:3,thu:4,fri:5,sat:6};
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 const record=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
 const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
 const validTime=s=>typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
 const norm=s=>String(s||'').trim().normalize('NFC').replace(/\s+/g,' ').toLowerCase();
 const err=(row,field)=>{throw new Error(row+': '+field)};
 function parse(raw){
  if(typeof raw!=='string'||raw.length>512000)throw new Error('file size');
  let doc;try{doc=JSON.parse(raw.replace(/^\uFEFF/,''))}catch{throw new Error('JSON')}
  if(!record(doc)||doc.format!=='onharu-plan'||doc.version!==1||!Array.isArray(doc.items)||!doc.items.length||doc.items.length>200)throw new Error('format / version / items (1–200)');
  return doc.items.map((v,i)=>{
   const row=i+1;
   if(!record(v)||!['schedule','task','routine'].includes(v.type))err(row,'type');
   if(typeof v.title!=='string'||!v.title.trim()||v.title.trim().length>100)err(row,'title');
   if(!validDate(v.since))err(row,'since (YYYY-MM-DD)');
   const repeat=v.repeat??(v.type==='routine'?'daily':'none');
   if(!['none','daily','weekly'].includes(repeat)||(v.type==='routine'&&repeat==='none'))err(row,'repeat');
   let days=[];
   if(repeat==='weekly'){
    if(!Array.isArray(v.days)||!v.days.length||v.days.length>7)err(row,'days');
    days=[...new Set(v.days.map(d=>typeof d==='string'&&own(daysMap,d)?daysMap[d]:Number.isInteger(d)&&d>=0&&d<=6?d:-1))].sort((a,b)=>a-b);
    if(days.includes(-1))err(row,'days (mon–sun)');
   }else if(v.days!==undefined&&(!Array.isArray(v.days)||v.days.length))err(row,'days only for weekly');
   const until=v.until??'';
   if(until!==''&&(!validDate(until)||until<v.since||repeat==='none'))err(row,'until');
   const due=v.due??'';
   if(due!==''&&(!validDate(due)||due<v.since||v.type!=='task'||repeat!=='none'))err(row,'due');
   if(v.important!==undefined&&(typeof v.important!=='boolean'||v.type==='schedule'))err(row,'important');
   const shortName=v.shortName??'';
   if(typeof shortName!=='string'||shortName.trim().length>12||(shortName&&v.type!=='routine'))err(row,'shortName');
   const category=v.category??'none';
   if(typeof category!=='string'||category.length>120||(v.type!=='schedule'&&category!=='none'))err(row,'category');
   const start=v.start??'',end=v.end??'';
   if(v.type==='schedule'&&(!validTime(start)||!validTime(end)||start>=end))err(row,'start / end (HH:MM)');
   if(v.type!=='schedule'&&(start||end))err(row,'start / end only for schedule');
   const daily=repeat==='weekly'&&days.length===7;
   return {type:v.type,title:v.title.trim(),since:v.since,until,due,repeat:daily?'daily':repeat,days:daily?[]:days,important:v.important??v.type==='routine',shortName:shortName.trim(),category:category.trim()||'none',start,end};
  });
 }
 function signature(item,type){
  let repeat=item.repeat||'none',days=repeat==='weekly'?[...new Set(item.days||[])].sort((a,b)=>a-b):[];
  if(days.length===7){repeat='daily';days=[]}
  return JSON.stringify([type,norm(item.title),item.since||'',repeat,days,repeat==='none'?'':item.until||'',type==='schedule'?item.start||'':'',type==='schedule'?item.end||'':'',type==='task'&&repeat==='none'?item.due||'':'']);
 }
 function classify(items,events,tasks,isRoutine){
  const seen=new Set([...events.map(x=>signature(x,'schedule')),...tasks.map(x=>signature(x,isRoutine(x)?'routine':'task'))]);
  return items.map(item=>{const key=signature(item,item.type),duplicate=seen.has(key);seen.add(key);return {item,key,duplicate}});
 }
 return Object.freeze({parse,classify,signature});
})();
(function(){
 'use strict';
 if(typeof document==='undefined')return;
 const plan=document.getElementById('page-today');if(!plan)return;
 const tr=(ko,en)=>KonaI18n.language==='ko'?ko:en;
 const make=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt)n.textContent=txt;return n};
 const button=(label,action,cls='mini-btn')=>{const b=make('button',cls,label);b.type='button';b.onclick=action;return b};
 const typeNames=()=>({schedule:tr('일정','Schedule'),task:tr('할 일','Task'),routine:tr('루틴','Routine')});
 const entry=make('div','plan-import-entry'),importButton=button('',open);
 importButton.setAttribute('aria-label',tr('파일로 추가','Import file'));
 importButton.title=tr('파일로 추가','Import file');
 const importIcon=make('span','plan-import-icon');
 importIcon.setAttribute('aria-hidden','true');
 importIcon.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-4-4 4 4 4-4M5 15v5h14v-5"/></svg>';
 importButton.append(importIcon,make('span','',tr('가져오기','Import')));entry.append(importButton);
 const tabs=plan.querySelector('.widget-tabs'),toolbar=make('div','plan-toolbar');
 tabs.before(toolbar);toolbar.append(tabs,entry);
 const modal=make('div','modal-under');modal.id='planImportModal';modal.hidden=true;
 const sheet=make('section','sheet plan-import-sheet');sheet.setAttribute('role','dialog');sheet.setAttribute('aria-modal','true');sheet.setAttribute('aria-labelledby','planImportHeading');
 const top=make('div','top'),title=make('strong','',tr('파일로 추가','Import plan'));title.id='planImportHeading';
 top.append(title,button('×',()=>closeSheet(modal.id),'close'));sheet.append(top);
 const promptDetails=make('details','plan-import-prompt');promptDetails.append(make('summary','',tr('ChatGPT용 요청문','ChatGPT prompt')));
 const prompt=make('textarea','field');prompt.readOnly=true;prompt.rows=5;prompt.setAttribute('aria-label',tr('ChatGPT 요청문','ChatGPT prompt'));
 const copy=button(tr('요청문 복사','Copy prompt'),async()=>{try{await navigator.clipboard.writeText(prompt.value);toast(tr('복사했어요.','Copied.'))}catch{prompt.focus();prompt.select();toast(tr('선택한 문구를 복사해 주세요.','Copy the selected text.'))}});
 promptDetails.append(prompt,copy);sheet.append(promptDetails);
 const file=make('input');file.type='file';file.accept='.json,application/json';file.hidden=true;
 const choose=button(tr('JSON 파일 선택','Choose JSON file'),()=>{file.value='';file.click()},'outline wide');sheet.append(file,choose);
 const status=make('p','micro plan-import-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.hidden=true;sheet.append(status);
 const preview=make('div','plan-import-preview');sheet.append(preview);
 const commit=button(tr('추가하기','Add'),commitItems,'solid wide');commit.disabled=true;sheet.append(commit);modal.append(sheet);document.body.append(modal);
 modal.onclick=e=>{if(e.target===modal)closeSheet(modal.id)};
 let rows=[],selected=new Set(),loadToken=0,busy=false;
 const catalog=()=>scheduleCategories.ids(db.settings).map(id=>({id,name:scheduleCategories.display(id).name}));
 const categoryId=value=>{const items=catalog(),match=items.find(c=>c.id===value)||items.find(c=>c.name===value);return match?.id||'none'};
 function showStatus(message=''){status.textContent=message;status.hidden=!message}
 function open(){
  if(tutorialPractice)return;
  rows=[];selected=new Set();loadToken++;file.value='';preview.replaceChildren();commit.disabled=true;showStatus();
  promptDetails.open=false;const today=nowLocal();
  prompt.value=tr('내가 말하는 일정·할 일·루틴을 아래 온하루 JSON 형식으로 정리하고 다운로드 가능한 onharu-plan.json 파일로 만들어줘. 오늘은 '+today+'이야. 일정은 시간이 정해진 활동, 할 일은 해야 할 작업, 루틴은 반복하는 습관/기도로 분류해. 날짜·시간·요일이 불명확하면 질문하고 임의로 정하지 마. 매주 반복은 하나의 항목으로 만들어.','Convert my plans into a downloadable onharu-plan.json file using the schema below. Today is '+today+'. Use schedule for timed activities, task for to-dos, routine for recurring habits/prayer. Ask about ambiguous dates/times/days; do not invent. Use one item for each recurring series.')
   +'\n'+tr('필수: format=onharu-plan, version=1, items 배열(1~200개). 각 항목 type(schedule/task/routine), title(100자 이하), since(YYYY-MM-DD), repeat(none/daily/weekly), weekly이면 days(mon,tue,wed,thu,fri,sat,sun). 반복 종료일 until은 선택, 없으면 생략. 일정은 start/end(HH:MM, 같은 날), category는 선택. 할 일은 반복 없음일 때만 due 선택, important는 true/false 선택. 루틴은 daily/weekly만, shortName(12자 이하)과 important 선택. 나머지 키 생략.','Required: format=onharu-plan, version=1, items (1–200). Each item: type(schedule/task/routine), title(max 100), since(YYYY-MM-DD), repeat(none/daily/weekly); for weekly, days(mon,tue,wed,thu,fri,sat,sun). Optional recurrence end until; schedule requires start/end(HH:MM, same day), optional category. Non-recurring tasks may have due; task/routine may have important; routine requires daily/weekly and optional shortName(max 12). Omit other keys.')
   +'\n'+tr('사용 가능한 일정 분류: ','Available schedule categories: ')+catalog().map(c=>c.id+' ('+c.name+')').join(', ')
   +'\n'+JSON.stringify({format:'onharu-plan',version:1,items:[{type:'schedule',title:tr('영어 공부','English study'),since:today,start:'09:00',end:'09:30',repeat:'weekly',days:['mon','wed','fri'],category:catalog().some(c=>c.id==='learning')?'learning':'none'},{type:'routine',title:tr('가족을 위해 기도','Pray for family'),since:today,repeat:'daily'},{type:'task',title:tr('책 주문하기','Order a book'),since:today,repeat:'none'}]},null,2);
  openSheet(modal.id);
 }
 function updateCount(){commit.textContent=tr(selected.size+'개 추가', 'Add '+selected.size);commit.disabled=busy||!selected.size}
 function draw(){
  preview.replaceChildren();
  const groups=typeNames();
  for(const type of Object.keys(groups)){
   const subset=rows.filter(r=>r.item.type===type);
   if(!subset.length)continue;
   preview.append(make('h3','',groups[type]+' · '+subset.length));
   for(const row of subset){
    const {item,key,duplicate}=row,label=make('label','plan-import-row'),check=make('input');check.type='checkbox';check.disabled=duplicate;check.checked=!duplicate&&selected.has(key);
    check.onchange=()=>{if(check.checked)selected.add(key);else selected.delete(key);updateCount()};
    const desc=make('div','plan-import-copy');desc.append(make('strong','',item.title));
    const dayNames=tr('일월화수목금토','SMTWTFS');
    const repeat=item.repeat==='daily'?tr('매일','Daily'):item.repeat==='weekly'?tr('매주 ','Weekly ')+item.days.map(d=>dayNames[d]).join('·'):'';
    const cat=item.type==='schedule'&&item.category!=='none'?categoryId(item.category)==='none'?tr('분류 없음 (일치하는 분류 없음)','No matching category'):scheduleCategories.display(categoryId(item.category)).name:'';
    desc.append(make('small','',[item.since,item.until?'~ '+item.until:'',repeat,item.type==='schedule'?item.start+'–'+item.end:'',item.due?tr('마감 ','Due ')+item.due:'',cat,duplicate?tr('중복 · 제외','Duplicate · skipped'):''].filter(Boolean).join(' · ')));
    label.append(check,desc);preview.append(label);
   }
  }
  updateCount();
 }
 file.onchange=async()=>{
  const f=file.files?.[0];const token=++loadToken;rows=[];selected.clear();preview.replaceChildren();updateCount();if(!f)return;
  if(f.size>512000){showStatus(tr('파일은 512KB까지 가능해요.','File must be at most 512 KB.'));return}
  try{
   const data=OnHaruPlanImport.parse(await f.text());if(token!==loadToken)return;
   rows=OnHaruPlanImport.classify(data,db.events,db.tasks,isDailyRoutine);
   selected=new Set(rows.filter(r=>!r.duplicate).map(r=>r.key));
   showStatus(tr('기존 기록은 변경하지 않아요.','Existing records stay unchanged.'));draw();
  }catch(e){if(token===loadToken)showStatus(tr('파일 형식을 확인해 주세요. ','Check the file format. ')+String(e.message).slice(0,120))}
 };
 function commitItems(){
  if(busy||tutorialPractice||!selected.size)return;busy=true;updateCount();
  const picked=rows.filter(r=>!r.duplicate&&selected.has(r.key)).map(r=>r.item);
  let added=0;
  const ok=guardedMutation(()=>{
   // Recheck current records, including records added after the preview.
   for(const {item,duplicate} of OnHaruPlanImport.classify(picked,db.events,db.tasks,isDailyRoutine)){
    if(duplicate)continue;
    const common={id:uid(),title:item.title,repeat:item.repeat,days:item.days,since:item.since,until:item.until};
    if(item.type==='schedule')db.events.push({...common,start:item.start,end:item.end,base:false,...scheduleCategories.eventFields(categoryId(item.category))});
    else db.tasks.push({...common,kind:'task',due:item.due,important:item.important,routine:item.type==='routine',...(item.type==='routine'?{routineName:item.shortName}:{})});
    added++;
   }
  },tr('가져오지 못했어요. 기존 기록은 유지돼요.','Import failed. Existing records are preserved.'));
  busy=false;
  if(!ok){updateCount();return}
  closeSheet(modal.id);rows=[];selected.clear();render();toast(tr(added+'개 추가했어요.',added+' items added.'));
 }
})();
