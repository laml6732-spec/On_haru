/* Schedule labels are saved separately from the event kind used by record tools. */
const scheduleCategories = (() => {
 const definitions={
  none:['분류 없음','No category','','gray','personal'],
  work:['일','Work','💼','blue','personal'],
  learning:['배움','Learning','📚','blue','personal'],
  faith:['신앙','Faith','🙏','purple','personal'],
  social:['만남','Social','🫶','coral','group'],
  health:['건강','Health','🌿','green','personal'],
  meals:['식사','Meals','🍽️','orange','meal'],
  dailyLife:['생활','Daily life','🏠','gray','personal'],
  rest:['휴식','Rest','☕','green','personal'],
  dtsPrayer:['예배·기도','Worship & prayer','🙏','purple','worship'],
  oneOnOne:['원온원','One-on-one','🤝','coral','group'],
  smallGroup:['소그룹','Small group','🫶','coral','group'],
  ministry:['현장 사역','Field ministry','🤲','purple','personal'],
  preparation:['사역 준비','Ministry prep','📝','blue','personal'],
  team:['팀 모임','Team meeting','👥','coral','group'],
  travel:['이동','Travel','🚌','gray','personal'],
 };
 const presets={
  everyday:['work','learning','faith','social','health','meals','dailyLife','rest'],
  dts:['lecture','dtsPrayer','oneOnOne','smallGroup','duty','meals','personal'],
  outreach:['ministry','preparation','team','dtsPrayer','travel','meals','dailyLife','rest'],
 };
 const modeLabels={everyday:['일상','Everyday'],dts:['DTS','DTS'],outreach:['아웃리치','Outreach'],custom:['내 분류','My categories']};
 const text=(ko,en)=>KonaI18n.language==='ko'?ko:en;
 function read(settings){
  const saved=settings?.scheduleCategories;
  const mode=Object.hasOwn(modeLabels,saved?.mode)?saved.mode:settings?.dtsStart?'dts':'everyday';
  const seen=new Set();
  const custom=[];
  for(const entry of Array.isArray(saved?.custom)?saved.custom:[]){
   if(typeof entry?.id!=='string'||!/^user-[\w-]+$/.test(entry.id)||seen.has(entry.id))continue;
   if(typeof entry.name!=='string'||!entry.name.trim())continue;
   seen.add(entry.id);
   custom.push({id:entry.id,name:entry.name.trim().slice(0,24),emoji:typeof entry.emoji==='string'?entry.emoji.trim().slice(0,16):'',
    cls:Object.hasOwn(CAT_HEX,entry.cls)?entry.cls:'gray',
    kind:Object.hasOwn(CATEGORY,entry.kind)?entry.kind:'personal',hidden:entry.hidden===true});
  }
  return {mode,custom};
 }
 const builtin=(id)=>{
  if(Object.hasOwn(CATEGORY,id))return {...CATEGORY[id],kind:id};
  if(!Object.hasOwn(definitions,id))return null;
  const [ko,en,emoji,cls,kind]=definitions[id];
  return {name:text(ko,en),emoji,cls,kind};
 };
 const get=(id,settings=db.settings)=>builtin(id)||read(settings).custom.find(entry=>entry.id===id);
 const eventId=event=>event.scheduleCategory||event.category||'none';
 const eventMeta=event=>get(eventId(event))||builtin(event.category)||builtin('none');
 function eventFields(id,event){
  if(event&&id===eventId(event))return {category:event.category,scheduleCategory:event.scheduleCategory||''};
  const meta=get(id);
  const kind=['lecture','meal','worship'].includes(event?.category)?event.category:meta?.kind||'personal';
  const scheduleCategory=meta&&Object.hasOwn(CATEGORY,id)&&kind===id?'':meta?id:'none';
  return {category:kind,scheduleCategory};
 }
 function ids(settings,selected,all=false){
  const {mode,custom}=read(settings);
  const visible=custom.filter(entry=>!entry.hidden).map(entry=>entry.id);
  const primary=mode==='custom'?visible:presets[mode];
  return [...new Set(['none',...primary,...(all?[...Object.keys(definitions),...Object.keys(CATEGORY),...visible]:[]),...(selected?[selected]:[])])];
 }
 function fill(select,selected){
  const entries=ids(db.settings,selected,true).map(id=>{
   const meta=get(id)||builtin('none');
   return new Option([meta.emoji,meta.name].filter(Boolean).join(' '),id);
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
  let draft=read(db.settings);
  const hint=make('p',text('새 일정을 추가할 때 먼저 보이는 분류를 골라요.','Choose which categories appear first when you add an event.'));
  hint.className='micro';
  const mode=make('select');mode.className='field';mode.setAttribute('aria-label',text('일정 분류 프리셋','Schedule category preset'));
  for(const [key,label] of Object.entries(modeLabels))mode.add(new Option(text(...label),key));
  const edit=make('details');edit.className='schedule-category-editor';
  edit.append(make('summary',text('내 분류 편집','Edit my categories')));
  const list=make('div');list.className='schedule-category-list';
  const copy=make('select');copy.className='field';copy.setAttribute('aria-label',text('복사할 프리셋','Preset to copy'));
  for(const key of Object.keys(presets))copy.add(new Option(text(...modeLabels[key]),key));
  const actions=make('div');actions.className='schedule-category-actions';
  function add(meta={}){
   draft.custom.push({id:'user-'+(globalThis.crypto?.randomUUID?.()||uid()),name:meta.name||'',emoji:meta.emoji||'',kind:meta.kind||'personal',cls:meta.cls||'gray',hidden:false});
  }
  function update({focus}={}){
   mode.value=draft.mode;
   const visible=draft.custom.filter(entry=>!entry.hidden);
   list.replaceChildren();
   if(!visible.length)list.append(make('p',text('아직 내 분류가 없어요. 프리셋을 복사하거나 직접 추가해 보세요.','Copy a preset or add your first category.')));
   for(const [index,entry] of visible.entries()){
    const row=make('div');row.className='schedule-category-row';
    const name=make('input');name.className='field';name.maxLength=24;name.value=entry.name;name.placeholder=text('분류 이름','Category name');
    name.setAttribute('aria-label',text('분류 이름','Category name')+' '+(index+1));
    name.dataset.categoryName=entry.id;
    const emoji=make('input');emoji.className='field';emoji.maxLength=16;emoji.value=entry.emoji;emoji.placeholder='🏷️';
    emoji.setAttribute('aria-label',text('이모지','Emoji')+' '+(index+1));
    name.addEventListener('input',()=>{entry.name=name.value;changed();});
    emoji.addEventListener('input',()=>{entry.emoji=emoji.value;changed();});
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
   const hidden=draft.custom.filter(entry=>entry.hidden);
   if(hidden.length){
    const archived=make('details');
    archived.append(make('summary',text('숨긴 분류','Hidden categories')));
    for(const entry of hidden){
     const row=make('div');row.className='schedule-category-actions';
     row.append(make('span',[entry.emoji,entry.name].filter(Boolean).join(' ')),
      button(text('다시 표시','Show again'),()=>{entry.hidden=false;update({focus:entry.id});changed();}));
     archived.append(row);
    }
    list.append(archived);
   }
   if(focus)[...list.querySelectorAll('[data-category-name]')].find(input=>input.dataset.categoryName===focus)?.focus();
  }
  actions.append(copy,button(text('프리셋 복사','Copy preset'),()=>{
   for(const id of presets[copy.value]){
    const meta=builtin(id);
    if(!draft.custom.some(entry=>!entry.hidden&&entry.name.trim()===meta.name))add(meta);
   }
   draft.mode='custom';update();changed();
  }),button(text('분류 추가','Add category'),()=>{
   add();draft.mode='custom';update({focus:draft.custom.at(-1).id});changed();
  }));
  mode.addEventListener('change',()=>{draft.mode=mode.value;if(draft.mode==='custom')edit.open=true;changed();});
  edit.append(actions,list);
  section.append(hint,mode,edit);
  update();
  return {
   reset(){draft=read(db.settings);edit.open=false;update();},
   changed:()=>JSON.stringify(draft)!==JSON.stringify(read(db.settings)),
   value(){
    if(draft.custom.some(entry=>!entry.hidden&&!entry.name.trim())){
     edit.open=true;
     [...list.querySelectorAll('[data-category-name]')].find(input=>!input.value.trim())?.focus();
     throw new Error(text('분류 이름을 입력해 주세요.','Enter a category name.'));
    }
    return read({scheduleCategories:draft});
   }
  };
 }
 return {get,eventId,eventMeta,eventFields,fill,ids,editor};
})();
