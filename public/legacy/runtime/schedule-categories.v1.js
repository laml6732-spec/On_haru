/* Schedule labels are saved separately from the event kind used by record tools. */
const scheduleCategories = (() => {
 const definitions={
  none:['분류 없음','No category','','gray','personal'],
  work:['일','Work','💼','blue','personal'],
  learning:['공부','Study','📚','blue','personal'],
  faith:['신앙생활','Faith','✝️','purple','personal'],
  social:['만남','Social','🤝','coral','group'],
  health:['건강','Health','🏃','green','personal'],
  meals:['식사','Meals','🍽️','orange','meal'],
  dailyLife:['생활','Daily life','🏠','gray','personal'],
  rest:['휴식','Rest','🌿','green','personal'],
  dtsPrayer:['예배·기도','Worship & prayer','🙏','purple','worship'],
  worshipService:['예배','Worship','🎵','purple','worship'],
  prayer:['기도','Prayer','🙏','purple','worship'],
  oneOnOne:['일대일','One-on-one','💬','coral','group'],
  smallGroup:['소그룹','Small group','👥','coral','group'],
  ministry:['현장 사역','Field ministry','🤲','purple','personal'],
  preparation:['사역 준비','Ministry prep','📝','blue','personal'],
  team:['팀 모임','Team meeting','👥','coral','group'],
  travel:['이동','Travel','🚗','gray','personal'],
 };
 const presets={
  everyday:['work','learning','faith','social','health','meals','dailyLife','rest','travel'],
  dts:['lecture','worshipService','prayer','oneOnOne','smallGroup','duty','meals','dailyLife','rest','travel'],
  outreach:['ministry','preparation','team','worshipService','prayer','travel','meals','dailyLife','rest'],
 };
 const modeLabels={everyday:['일상','Everyday'],dts:['DTS','DTS'],outreach:['아웃리치','Outreach'],custom:['내 분류','My categories']};
 const text=(ko,en)=>KonaI18n.language==='ko'?ko:en;
 const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
 const modeOf=(saved,settings)=>Object.hasOwn(modeLabels,saved?.mode)?saved.mode:settings?.dtsStart?'dts':'everyday';
 function editableEntries(saved){
  const entries=Array.isArray(saved?.custom)?saved.custom:[];
  const byId=new Map();
  for(const entry of entries){
   if(typeof entry?.id!=='string'||!/^user-[\w-]+$/.test(entry.id)||typeof entry.name!=='string')continue;
   const previous=byId.get(entry.id);
   if(!previous||(!previous.name.trim()&&entry.name.trim()))byId.set(entry.id,entry);
  }
  const editable=new Set(byId.values());
  return entries.filter(entry=>editable.has(entry));
 }
 const builtin=(id)=>{
  if(Object.hasOwn(CATEGORY,id))return {...CATEGORY[id],kind:id};
  if(!Object.hasOwn(definitions,id))return null;
  const [ko,en,emoji,cls,kind]=definitions[id];
  return {name:text(ko,en),emoji,cls,kind};
 };
 const emojiOf=entry=>typeof entry.emoji==='string'?entry.emoji.trim():'';
 function get(id,settings=db.settings){
  const system=builtin(id);
  if(system)return system;
  const entry=editableEntries(settings?.scheduleCategories).find(item=>item.id===id);
  if(!entry?.name.trim())return undefined;
  return {name:entry.name.trim(),emoji:emojiOf(entry),cls:Object.hasOwn(CAT_HEX,entry.cls)?entry.cls:'gray',
   kind:Object.hasOwn(CATEGORY,entry.kind)?entry.kind:'personal'};
 }
 const display=id=>get(id)||{name:text('이전 분류','Previous category'),emoji:'',cls:'gray'};
 // Empty strings were stored for built-in kinds. Only the explicit "none" ID means unclassified.
 // An empty option represents malformed non-string IDs without converting their stored values.
 const categoryId=value=>value==null||value===''?null:typeof value==='string'?value:'';
 const eventId=event=>categoryId(event.scheduleCategory)??categoryId(event.category)??'none';
 const eventMeta=event=>{
  const snapshot=event.categorySnapshot;
  return get(eventId(event))||(typeof snapshot?.label==='string'&&snapshot.label.trim()
   ?{name:snapshot.label,emoji:emojiOf(snapshot),cls:'gray'}:display(eventId(event)));
 };
 function eventFields(id,event,stored=event){
  if(event&&id===eventId(event)){
   const fields={};
   for(const key of ['category','scheduleCategory'])if(stored&&Object.hasOwn(stored,key))fields[key]=stored[key];
   return fields;
  }
  const meta=get(id);
  // A label may choose the feature on creation. Existing events retain their
  // stored kind, including inherited and unrecognized values.
  const kind=event?event.category:meta?.kind||'personal';
  const scheduleCategory=meta&&Object.hasOwn(CATEGORY,id)&&kind===id?'':meta?id:'none';
  return event?{scheduleCategory}:{category:kind,scheduleCategory};
 }
 function ids(settings,selected){
  const saved=settings?.scheduleCategories;
  const mode=modeOf(saved,settings);
  const visible=editableEntries(saved).filter(entry=>entry.hidden!==true&&entry.name.trim()).map(entry=>entry.id);
  const primary=mode==='custom'?visible:presets[mode];
  return [...new Set(['none',...primary,...(selected==null?[]:[selected])])];
 }
 function fill(select,selected,event){
  const entries=ids(db.settings,selected).map(id=>{
   const meta=event&&id===selected?eventMeta(event):display(id);
   const option=new Option([meta.emoji,meta.name].filter(Boolean).join(' '),id);
   Object.assign(option.dataset,meta);
   return option;
  });
  select.replaceChildren(...entries);
  select.value=selected;
 }
 function editor(section,changed){
  const make=(tag,label)=>{const element=document.createElement(tag);if(label)element.textContent=label;return element;};
  function button(caption,action,accessibleName){
   const element=make('button',caption);
   element.type='button';element.className='outline';
   if(accessibleName)element.setAttribute('aria-label',accessibleName);
   element.addEventListener('click',action);
   return element;
  }
  const saved=()=>db.settings?.scheduleCategories;
  const makeDraft=()=>isRecord(saved())?structuredClone(saved()):{};
  let draft=makeDraft();
  let baseline=JSON.stringify(draft);
  const nameChanges=new Set();
  const hasChanges=()=>JSON.stringify(draft)!==baseline;
  const hint=make('p',text('새 일정에 표시할 분류를 골라요. 기존 일정과 기록은 유지돼요.','Choose categories for new events. Existing events and notes are preserved.'));
  hint.className='micro';
  const mode=make('select');mode.className='field';mode.setAttribute('aria-label',text('일정 분류 프리셋','Schedule category preset'));
  for(const [key,label] of Object.entries(modeLabels))mode.add(new Option(text(...label),key));
  const edit=make('details');edit.className='schedule-category-editor';
  edit.append(make('summary',text('내 분류 편집','Edit my categories')));
  const list=make('div');list.className='schedule-category-list';
  const copy=make('select');copy.className='field';copy.setAttribute('aria-label',text('복사할 프리셋','Preset to copy'));
  for(const key of Object.keys(presets))copy.add(new Option(text(...modeLabels[key]),key));
  const actions=make('div');actions.className='schedule-category-actions';
  const feedback=make('p');feedback.className='micro';feedback.setAttribute('role','status');feedback.hidden=true;
  const nameKey=name=>name.trim().normalize('NFC').toLowerCase();
  const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
  const activeCount=()=>editableEntries(draft).filter(entry=>entry.hidden!==true).length;
  function showFeedback(message=''){
   feedback.textContent=message;
   feedback.hidden=!message;
  }
  function hasRoom(count){
   if(activeCount()+count<=30)return true;
   showFeedback(text('표시할 분류는 30개까지예요. 기존 분류를 숨긴 뒤 다시 시도해 주세요.','You can show up to 30 categories. Hide a category and try again.'));
   return false;
  }
  function activateCustom(){
   draft.mode='custom';
   draft.customInitialized=true;
  }
  function add(meta={},sourceCategoryId){
   draft.custom??=[];
   const entry={id:'user-'+(globalThis.crypto?.randomUUID?.()||uid()),name:meta.name||'',emoji:meta.emoji||'',kind:meta.kind||'personal',cls:meta.cls||'gray',hidden:false};
   if(sourceCategoryId)entry.sourceCategoryId=sourceCategoryId;
   draft.custom.push(entry);
   nameChanges.add(entry);
  }
  function update({focus}={}){
   showFeedback();
   mode.value=modeOf(draft,db.settings);
   mode.disabled=saved()!=null&&!isRecord(saved());
   const custom=editableEntries(draft);
   const visible=custom.filter(entry=>entry.hidden!==true);
   const archivedEntries=custom.filter(entry=>entry.hidden===true);
   const customLocked=mode.disabled||(draft.custom!=null&&!Array.isArray(draft.custom));
   for(const control of actions.children)control.disabled=customLocked;
   list.replaceChildren();
   if(customLocked||custom.length!==(draft.custom?.length??0)){
    const notice=make('p',text('편집할 수 없는 이전 분류 데이터는 그대로 보관돼요.','Older category data that cannot be edited here is kept.'));
    notice.className='micro';list.append(notice);
   }
   if(!customLocked&&!visible.length)list.append(make('p',text('아직 내 분류가 없어요. 프리셋을 복사하거나 직접 추가해 보세요.','Copy a preset or add your first category.')));
   for(const [index,entry] of visible.entries()){
    const row=make('div');row.className='schedule-category-row';
    const name=make('input');name.className='field';name.value=entry.name;name.placeholder=text('분류 이름','Category name');
    name.setAttribute('aria-label',text('분류 이름','Category name')+' '+(index+1));
    name.dataset.categoryName=entry.id;
    const emoji=make('input');emoji.className='field';emoji.maxLength=16;emoji.value=typeof entry.emoji==='string'?entry.emoji:'';emoji.placeholder='🏷️';
    emoji.setAttribute('aria-label',text('이모지','Emoji')+' '+(index+1));
    name.addEventListener('input',()=>{entry.name=name.value.trim();nameChanges.add(entry);changed();});
    emoji.addEventListener('input',()=>{entry.emoji=emoji.value.trim();changed();});
    function move(offset){
     const a=draft.custom.indexOf(entry),b=draft.custom.indexOf(visible[index+offset]);
     [draft.custom[a],draft.custom[b]]=[draft.custom[b],draft.custom[a]];
     update({focus:entry.id});changed();
    }
    const controls=make('div');controls.className='schedule-category-actions';
    const up=button('↑',()=>move(-1),text('위로 이동','Move up')+' '+(index+1));up.disabled=index===0;
    const down=button('↓',()=>move(1),text('아래로 이동','Move down')+' '+(index+1));down.disabled=index===visible.length-1;
    controls.append(up,down,button(text('숨기기','Hide'),()=>{
     entry.hidden=true;update();changed();
     list.querySelector('summary')?.focus();
    },text('숨기기','Hide')+' '+(entry.name||index+1)));
    row.append(name,emoji,controls);list.append(row);
   }
   if(archivedEntries.length){
    const archived=make('details');
    archived.append(make('summary',text('숨긴 분류','Hidden categories')));
    for(const entry of archivedEntries){
     const row=make('div');row.className='schedule-category-actions';
     row.append(make('span',[emojiOf(entry),entry.name.trim()||text('이름 없는 분류','Unnamed category')].filter(Boolean).join(' ')),
      button(text('다시 표시','Show again'),()=>{
       if(!hasRoom(1))return;
       entry.hidden=false;update({focus:entry.id});changed();
      },text('다시 표시','Show again')+' '+(entry.name.trim()||entry.id)));
     archived.append(row);
    }
    list.append(archived);
   }
   if(focus)[...list.querySelectorAll('[data-category-name]')].find(input=>input.dataset.categoryName===focus)?.focus();
  }
  actions.append(copy,button(text('프리셋 복사','Copy preset'),()=>{
   const entries=editableEntries(draft);
   const additions=presets[copy.value].map(id=>[id,builtin(id)]).filter(([id,meta])=>
    !entries.some(entry=>entry.sourceCategoryId===id||nameKey(entry.name)===nameKey(meta.name)));
   if(additions.length&&!hasRoom(additions.length))return;
   for(const [id,meta] of additions)add(meta,id);
   activateCustom();update();changed();
   if(!additions.length)showFeedback(text('이미 복사한 분류예요.','These categories are already in your list.'));
  }),button(text('분류 추가','Add category'),()=>{
   if(!hasRoom(1))return;
   add();activateCustom();update({focus:draft.custom.at(-1).id});changed();
  }));
  mode.addEventListener('change',()=>{
   const previous=modeOf(draft,db.settings);
   draft.mode=mode.value;
   if(draft.mode==='custom'){
    activateCustom();
    if(Object.hasOwn(presets,previous))copy.value=previous;
    edit.open=true;
   }
   changed();
  });
  edit.append(actions,feedback,list);
  section.append(hint,mode,edit);
  update();
  return {
   reset(){
    draft=makeDraft();baseline=JSON.stringify(draft);
    nameChanges.clear();
    edit.open=false;update();
   },
   changed:hasChanges,
   value(){
    if(!hasChanges())return saved();
    for(const entry of nameChanges){
     if(entry.hidden===true)continue;
     const name=entry.name.trim(),key=nameKey(name);
     let error;
     if(!name)error=text('분류 이름을 입력해 주세요.','Enter a category name.');
     else if((segmenter?[...segmenter.segment(name)]:Array.from(name)).length>24){
      error=text('분류 이름은 24자까지 입력할 수 있어요.','Use 24 characters or fewer for the category name.');
     }else if(editableEntries(draft).some(other=>other!==entry&&nameKey(other.name)===key)){
      error=text('같은 이름의 분류가 있어요.','A category with that name already exists.');
     }
     if(error){
      edit.open=true;
      [...list.querySelectorAll('[data-category-name]')].find(input=>input.dataset.categoryName===entry.id)?.focus();
      throw new Error(error);
     }
    }
    return structuredClone(draft);
   }
  };
 }
 return {display,eventId,eventMeta,eventFields,fill,ids,editor};
})();
