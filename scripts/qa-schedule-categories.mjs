import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';

const executablePath=[process.env.CHROME_PATH,chromium.executablePath(),'/usr/bin/chromium'].find(path=>path&&existsSync(path));
const browser=await chromium.launch({executablePath,args:['--no-sandbox','--disable-partial-raster']});
const url=process.env.ONHARU_URL||'http://127.0.0.1:8080/legacy/';
async function verifyScheduleRecordEdits(page, records){
 const past='2026-11-24', current='2026-11-25', future='2026-11-26';
 const id='qa-series-records', alias='qa-legacy-lecture';
 const maps=['eventNotes','eventInfo','meals','eventNoteTitles','eventNoteTags','eventNoteReflections','eventMoods'];
 const initial=await page.evaluate(({id,alias,past,current,future})=>{
  const make=(id,category,extra={})=>({id,title:id,category,start:'13:00',end:'14:00',since:past,until:'',repeat:'daily',days:[],...extra});
  db.events.push(make(id,'duty',{base:true,source:{revision:4}}),make('qa-lecture-meta','lecture'),
   make('qa-personal-kind','personal',{repeat:'none',since:current,base:true,source:{revision:2}}));
  db.settings.morningLectureAliases??={};
  db.settings.morningLectureAliases[id]=[alias];
  db.overrides[id+'|'+current]={start:'13:15',source:{detail:'dated'},category:'group'};
  db.overrides[id+'|'+future]={title:'Future exception',source:{detail:'future'}};
  db.skip[id+'|2026-11-27']=true;
  db.overrides[id+'|other|'+current]={title:'Unrelated legacy ID'};
  db.skip[id+'|other|'+future]=true;
  for(const d of [past,current,future]){
   const row=day(d);
   for(const [key,value] of Object.entries({
    eventNotes:'Event memo',eventInfo:{speaker:'Guest',topic:'Topic',source:true},meals:'Meal memo',
    eventNoteTitles:'Title',eventNoteTags:['gratitude'],eventNoteReflections:[{id:'refl',text:'Reflection'}],eventMoods:'peace',
   }))(row[key]??={})[id]=value;
   row.timeNotes={13:{free:{text:'Unlinked'},[id]:{text:'Time note',extra:1},[alias]:'Legacy note'}};
   row.important=[id,'unrelated'];
   row.legacyMergedIds=[id];
   row.unifiedNotesSaved=d===future?[]:[id];
   row.sessions.push({id:'session-'+d,eventId:id,kind:'prayer',prayerId:'',start:'13:20',seconds:60});
   row.quickCaptureEntries=[{id:'note-'+d,scheduleId:id,scheduleTitle:'Original title',scheduleTime:'13:00–14:00',text:'Linked memo'}];
   row.qcDraft={text:'Draft memo',eventId:id,manual:true};
  }
  day(current).eventInfo['qa-lecture-meta']={speaker:' Speaker ',topic:'Topic',individual:false,source:{id:'legacy'}};
  if(!save())throw Error('Fixture not saved');
  changeDate(current);nav('schedule',{sub:'events'});
  return JSON.parse(window.localStorage.getItem('kona.legacy.v1.dayframe'));
 },{id,alias,past,current,future});
 const choice=()=>page.locator('#choiceList .choice');
 const edit=async(title,scope)=>{
  await page.locator('#eventManageList [role=button]').filter({hasText:title}).click();
  await choice().nth(scope).click();
 };
 const saveDay=async()=>{
  await page.locator('#saveEventMemo').click();
  await page.locator('#eventModal').waitFor({state:'hidden'});
 };
 await edit(id,0);
 await page.locator('#ovTitle').fill('QA dated edit');
 await page.locator('#ovCategory').selectOption('work');
 await saveDay();
 const dated=(await records()).overrides[id+'|'+current];
 assert.deepEqual(dated,{...initial.overrides[id+'|'+current],title:'QA dated edit',scheduleCategory:'work'},'day-only edit preserves functional kind, metadata and inherited fields');

 await edit('qa-lecture-meta',0);
 await page.locator('#ovTitle').fill('QA renamed lecture');
 await saveDay();
 assert.deepEqual((await records()).days[current].eventInfo['qa-lecture-meta'],initial.days[current].eventInfo['qa-lecture-meta'],'renaming an occurrence preserves lecture metadata');

 await edit('qa-personal-kind',1);
 await page.locator('#catChips [data-category-id=social]').click();
 await page.locator('#eventSave').click();
 await page.locator('#eventFormModal').waitFor({state:'hidden'});
 assert.deepEqual((await records()).events.find(event=>event.id==='qa-personal-kind'),
  {...initial.events.find(event=>event.id==='qa-personal-kind'),scheduleCategory:'social'},'a social label alone preserves the existing personal feature and template metadata');

 await edit('QA dated edit',1);
 await page.locator('#eventTitle').fill('QA whole series');
 await page.locator('#catChips [data-category-id=rest]').click();
 await page.locator('#eventSave').click();
 await choice().nth(1).click();
 const whole=(await records()).events.find(event=>event.id===id);
 assert.deepEqual(whole,{...initial.events.find(event=>event.id===id),title:'QA whole series',base:false,scheduleCategory:'rest'},'series edit preserves functional kind and prior fields');

 await page.locator('.tabs [data-page=capture]').click();
 await page.evaluate(()=>nav('schedule',{sub:'events'}));
 await edit('QA dated edit',1);
 await page.locator('#eventTitle').fill('QA from this date');
 await page.locator('#eventSave').click();
 const beforeSplit=await records();
 await page.evaluate(()=>{
  const original=Storage.prototype.setItem;
  Storage.prototype.setItem=function(key,value){
   if(key==='kona.legacy.v1.dayframe'){
    Storage.prototype.setItem=original;
    throw new DOMException('Synthetic quota error','QuotaExceededError');
   }
   return original.call(this,key,value);
  };
 });
 await choice().first().click();
 assert.deepEqual(await records(),beforeSplit,'a failed write leaves storage intact');
 assert.deepEqual(await page.evaluate(()=>JSON.parse(JSON.stringify(db))),beforeSplit,'a failed write restores in-memory links too');
 await page.keyboard.press('Escape');
 await page.locator('.tabs [data-page=capture]').click();
 await page.evaluate(()=>nav('schedule',{sub:'events'}));
 await edit('QA dated edit',1);
 await page.locator('#eventTitle').fill('QA from this date');
 await page.locator('#eventSave').click();
 await choice().first().click();
 const updated=await records(),next=updated.events.find(event=>event.title==='QA from this date');
 assert.equal(next.category,'duty');
 assert.deepEqual(next.source,whole.source);
 assert.equal(next.since,current);
 assert.deepEqual(updated.events.find(event=>event.id===id),{...whole,until:past});
 assert.deepEqual(updated.days[past],beforeSplit.days[past]);
 assert.deepEqual(updated.overrides[next.id+'|'+current],beforeSplit.overrides[id+'|'+current]);
 assert.deepEqual(updated.overrides[next.id+'|'+future],beforeSplit.overrides[id+'|'+future]);
 assert.equal(updated.skip[next.id+'|2026-11-27'],true);
 assert.deepEqual(updated.overrides[id+'|other|'+current],beforeSplit.overrides[id+'|other|'+current]);
 assert.equal(updated.skip[id+'|other|'+future],true);
 for(const d of [current,future]){
  const before=beforeSplit.days[d],after=updated.days[d];
  for(const field of maps){
   assert.deepEqual(after[field][next.id],before[field][id],field);
   assert.equal(Object.hasOwn(after[field],id),false,field);
  }
  assert.deepEqual(after.timeNotes[13],{free:before.timeNotes[13].free,[next.id]:before.timeNotes[13][id],[alias]:before.timeNotes[13][alias]});
  for(const field of ['important','legacyMergedIds','unifiedNotesSaved'])assert.deepEqual(after[field],before[field].map(value=>value===id?next.id:value),field);
  assert.deepEqual(after.sessions,before.sessions.map(session=>session.eventId===id?{...session,eventId:next.id}:session));
  assert.deepEqual(after.quickCaptureEntries,before.quickCaptureEntries.map(entry=>({...entry,scheduleId:next.id})));
  assert.deepEqual(after.qcDraft,{...before.qcDraft,eventId:next.id});
 }
 await page.locator('.tabs [data-page=capture]').click();
 assert.equal(await page.locator('#qc-text').inputValue(),'Draft memo');
 await page.locator('#qc-submit').click();
 const savedDraft=(await records()).days[current].quickCaptureEntries.find(entry=>entry.text==='Draft memo');
 assert.equal(savedDraft.scheduleId,next.id,'the open Capture editor follows the new series ID');
 await page.reload();
 assert.equal(await page.evaluate(({future,nextId})=>eventMemoText(future,nextId).includes('Legacy note'),{future,nextId:next.id}),true);
 assert.equal(await page.evaluate(({future,nextId})=>dayEvents(future).find(event=>event.id===nextId)?.title,{future,nextId:next.id}),'Future exception');
}

try{
 for(const [width,theme,language] of [[320,'dark','ko'],[430,'light','en']]){
  const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,colorScheme:theme,serviceWorkers:'block',timezoneId:'Pacific/Honolulu'});
  try{
   const page=await context.newPage(),errors=[];
   page.on('pageerror',error=>errors.push(error.message));
   await context.route('**/*',route=>new URL(route.request().url()).origin===new URL(url).origin?route.continue():route.abort());
   await page.clock.setFixedTime(new Date('2026-11-25T09:30:00-10:00'));
   await page.goto(url);
   await page.locator(language==='ko'?'#tutorialChooseKo':'#tutorialChooseEn').click();
   await page.locator('#welcomeSkip').click();
   const preset=page.locator('select[aria-label="Schedule category preset"],select[aria-label="일정 분류 프리셋"]');
   const panel=page.locator('#kx-settings');
   const editor=panel.locator('.schedule-category-editor');
   const apply=async()=>{
    await Promise.all([page.waitForEvent('load'),page.locator('#konaApplySettings').click()]);
    await page.locator('.app-settings-shortcut').waitFor({state:'visible'});
   };
   const applyButton=panel.locator('#konaApplySettings');
   const settings=async()=>{
    await page.locator('.app-settings-shortcut').click();
    await panel.locator('.settings-panel-body').waitFor({state:'visible'});
   };
   const plan=()=>page.locator('.tabs [data-page=today]').click();
   const openForm=async()=>{await plan();await page.locator('#quickAddEvent').click();};
   const ids=()=>page.locator('#catChips button').evaluateAll(nodes=>nodes.map(node=>node.dataset.categoryId));
   const records=()=>page.evaluate(()=>JSON.parse(window.localStorage.getItem('kona.legacy.v1.dayframe')));
   const saveEvent=async(title,id)=>{
    await page.locator('#eventTitle').fill(title);
    await page.locator(`#catChips [data-category-id="${id}"]`).click();
    await page.locator('#eventSave').click();
    await page.locator('#eventFormModal').waitFor({state:'hidden'});
   };
   assert.deepEqual((await records()).events,[]);
   await openForm();
   assert.deepEqual(await ids(),['none','work','learning','faith','social','health','meals','dailyLife','rest','travel']);
   assert.equal(await page.locator('#eventCategory').inputValue(),'none');
   await saveEvent('QA work','work');
   assert.equal((await records()).events.find(event=>event.title==='QA work').scheduleCategory,'work');

   await page.evaluate(()=>{
    const legacy=[
     ['class-qa','QA class','lecture','08:00','09:00'],
     ['prayer-qa','QA prayer','worship','09:00','10:00'],
     ['meal-qa','QA lunch','meal','11:00','12:00'],
    ];
    for(const [id,title,category,start,end] of legacy)db.events.push({id,title,category,start,end,since:date,until:'',repeat:'none',days:[]});
    const entry=day(date);
    entry.eventInfo['class-qa']={speaker:'QA speaker',topic:'QA subject'};
    entry.sessions.push({kind:'prayer',eventId:'prayer-qa',seconds:3600,prayerId:''});
    entry.meals={'meal-qa':'QA food'};
    entry.quickCaptureEntries=[{id:'linked-qa',scheduleId:'class-qa',title:'QA linked memo',text:'QA linked memo'}];
    save();render();
   });
   const initial=await records();
   await settings();await preset.selectOption('dts');await apply();
   await openForm();
   assert.deepEqual(await ids(),['none','lecture','worshipService','prayer','oneOnOne','smallGroup','duty','meals','dailyLife','rest','travel']);
   await page.keyboard.press('Escape');
   await settings();await preset.selectOption('outreach');await apply();
   await openForm();
   assert.deepEqual(await ids(),['none','ministry','preparation','team','worshipService','prayer','travel','meals','dailyLife','rest']);
   assert.deepEqual(await page.locator('#eventCategory option').evaluateAll(options=>options.map(o=>o.value)),await ids());
   await page.keyboard.press('Escape');
   const afterSwitch=await records();
   assert.deepEqual(afterSwitch.events,initial.events);
   assert.deepEqual(afterSwitch.days,initial.days);
   await page.evaluate(()=>openEventMemo(dayEvents(date).find(event=>event.id==='class-qa')));
   assert.equal(await page.locator('#ovCategory').inputValue(),'lecture');
   assert.equal(await page.locator('#ovCategory option[value=personal]').count(),0);
   assert.equal(await page.locator('#evSpeaker').inputValue(),'QA speaker');
   await page.keyboard.press('Escape');
   await page.evaluate(()=>openEventMemo(dayEvents(date).find(event=>event.id==='prayer-qa')));
   assert.equal(await page.locator('#evPray').isVisible(),true);
   await page.keyboard.press('Escape');
   await page.evaluate(()=>openEventMemo(dayEvents(date).find(event=>event.id==='meal-qa')));
   assert.equal(await page.locator('#eventMemo').inputValue(),'QA food');
   await page.keyboard.press('Escape');

   await settings();await preset.selectOption('custom');
   assert.equal(await editor.locator('[data-category-name]').count(),0);
   await apply();
   await openForm();
   assert.deepEqual(await ids(),['none']);
   await page.keyboard.press('Escape');
   await settings();await editor.locator('summary').first().click();
   assert.equal(await editor.locator('[data-category-name]').count(),0);
   await editor.locator('select').selectOption('outreach');
   const copyPreset=editor.getByRole('button',{name:/프리셋 복사|Copy preset/});
   await copyPreset.click();
   await copyPreset.click();
   assert.equal(await editor.locator('[data-category-name]').count(),9);
   await editor.getByRole('button',{name:/분류 추가|Add category/}).click();
   await editor.locator('[data-category-name]').last().fill('QA custom');
   await editor.locator('input[aria-label^="이모지"],input[aria-label^="Emoji"]').last().fill('⭐');
   await editor.getByRole('button',{name:/위로 이동 10|Move up 10/,exact:true}).click();
   const customId=await editor.locator('[data-category-name]').nth(8).getAttribute('data-category-name');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await apply();
   await openForm();
   assert.equal((await ids()).at(-2),customId);
   await saveEvent('QA customized event',customId);

   await settings();await editor.locator('summary').first().click();
   await editor.locator(`[data-category-name="${customId}"]`).fill('QA renamed label');
   await apply();
   await settings();await editor.locator('summary').first().click();
   await editor.locator(`[data-category-name="${customId}"]`).locator('..').getByRole('button',{name:/Hide|숨기기/}).click();
   await apply();
   await openForm();
   assert.ok(!(await ids()).includes(customId));
   assert.equal(await page.locator(`#eventCategory option[value="${customId}"]`).count(),0);
   await page.keyboard.press('Escape');
   await page.evaluate(()=>beginEditEvent(db.events.find(event=>event.title==='QA customized event')));
   assert.equal(await page.locator('#eventCategory').inputValue(),customId);
   assert.match(await page.locator('#catChips .active').textContent(),/⭐ QA renamed label/);
   assert.equal((await records()).events.find(event=>event.title==='QA customized event').scheduleCategory,customId);

   await page.keyboard.press('Escape');
   await settings();await editor.locator('summary').first().click();
   const archived=editor.locator('.schedule-category-list details');
   await archived.locator('summary').click();
   await archived.getByRole('button',{name:/다시 표시|Show again/}).click();
   await apply();
   const restored=await records();
   const customList=restored.settings.scheduleCategories.custom;
   assert.equal(restored.settings.scheduleCategories.customInitialized,true);
   assert.deepEqual(customList.filter(entry=>entry.id!==customId).map(entry=>entry.sourceCategoryId),
    ['ministry','preparation','team','worshipService','prayer','travel','meals','dailyLife','rest']);
   assert.deepEqual(customList.find(entry=>entry.id===customId),{
    id:customId,name:'QA renamed label',emoji:'⭐',kind:'personal',cls:'gray',hidden:false,
   });

   // Closing a draft discards the change. A failed Apply keeps it available for retry.
   const closeSettings=async()=>{
    await panel.locator('.settings-close').click();
    await panel.locator('.settings-panel-body').waitFor({state:'hidden'});
    await page.waitForFunction(()=>!history.state?.konaUILayer);
   };
   await settings();
   await preset.selectOption('everyday');
   await closeSettings();
   assert.deepEqual(await records(),restored);
   await settings();
   assert.equal(await preset.inputValue(),'custom');
   assert.equal(await applyButton.isDisabled(),true);
   await preset.selectOption('dts');
   const rawSnapshot=await page.evaluate(()=>localStorage.getItem('kona.legacy.v1.dayframe'));
   await page.evaluate(()=>{
    const setItem=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
     if(key==='kona.legacy.v1.dayframe'){
      Storage.prototype.setItem=setItem;
      throw new DOMException('Synthetic quota error','QuotaExceededError');
     }
     return setItem.call(this,key,value);
    };
   });
   await applyButton.click();
   await panel.locator('.settings-apply-actions [role=status]').filter({hasText:/저장|saved|save/i}).waitFor();
   assert.equal(await page.evaluate(()=>localStorage.getItem('kona.legacy.v1.dayframe')),rawSnapshot);
   assert.equal(await page.evaluate(()=>db.settings.scheduleCategories.mode),'custom');
   assert.equal(await preset.inputValue(),'dts');
   assert.equal(await applyButton.isEnabled(),true);
   await apply();

   const expectedIds={
    everyday:['none','work','learning','faith','social','health','meals','dailyLife','rest','travel'],
    dts:['none','lecture','worshipService','prayer','oneOnOne','smallGroup','duty','meals','dailyLife','rest','travel'],
    outreach:['none','ministry','preparation','team','worshipService','prayer','travel','meals','dailyLife','rest'],
    custom:['none',...customList.map(entry=>entry.id)],
   };
   // Visit every ordered pair once, including reopening each current mode.
   const modes=['custom','dts','dts','outreach','dts','custom','outreach','outreach','custom',
    'custom','everyday','everyday','dts','everyday','outreach','everyday','custom'];
   const checkedPairs=new Set();
   const assertMode=async mode=>{
    assert.deepEqual(await records(),{
     ...restored,settings:{
      ...restored.settings,scheduleCategories:{...restored.settings.scheduleCategories,mode},
     },
    });
    await openForm();
    assert.deepEqual(await ids(),expectedIds[mode]);
    assert.equal(await page.locator('#eventCategory').inputValue(),'none');
    await page.keyboard.press('Escape');
   };
   await assertMode('dts');
   checkedPairs.add('custom:dts');
   for(let index=2;index<modes.length;index++){
    const from=modes[index-1],to=modes[index];
    await settings();
    assert.equal(await preset.inputValue(),from);
    await preset.selectOption(to);
    if(from===to){
     assert.equal(await applyButton.isDisabled(),true);
     await closeSettings();
    }else await apply();
    await assertMode(to);
    checkedPairs.add(from+':'+to);
   }
   assert.equal(checkedPairs.size,16);
   console.log(`PASS ${width}px ${theme} ${language} · 16/16 mode pairs, empty custom list, restore, discard and failed Apply retry`);

   await settings();
   await editor.locator('summary').first().click();
   const customName=editor.locator(`[data-category-name="${customId}"]`);
   const savedModeState=await records();
   const formStatus=panel.locator('.settings-apply-actions [role=status]');
   await customName.fill(customList[0].name.normalize('NFD'));
   await applyButton.click();
   assert.match(await formStatus.textContent(),/같은 이름|already exists/);
   await customName.fill('👩🏽‍🤝‍👩🏻'.repeat(25));
   await applyButton.click();
   assert.match(await formStatus.textContent(),/24/);
   assert.deepEqual(await records(),savedModeState);
   await closeSettings();

   // Older backups can carry values outside the limits for new input.
   const original=await page.evaluate(()=>{
    const saved={
     mode:'custom',sourceVersion:17,
     custom:[
      {id:'user-old',name:'  '+('기존 이름 '.repeat(8))+'  ',emoji:'👩🏽‍🤝‍👩🏻'.repeat(2),kind:'lecture',cls:'purple',source:{id:'original'}},
      {id:'user-old',name:'Duplicate definition',hidden:true},
      {id:'user-blank',name:'  ',emoji:'📝'},
      {id:'nonstandard:id',name:'Older ID format'},
      null,
     ],
    };
    db.settings.scheduleCategories=saved;
    const make=(id,fields={})=>({id,title:id,category:'lecture',start:'14:00',end:'15:00',since:date,until:'',repeat:'none',days:[],...fields});
    db.events.push(make('older-unknown',{scheduleCategory:'missing:id'}),make('older-none',{scheduleCategory:'none'}),
     make('older-legacy'),make('older-empty',{scheduleCategory:''}),make('older-null',{scheduleCategory:null}),
     make('older-kind',{category:'missing-kind'}),make('older-malformed',{scheduleCategory:42}),make('older-override',{scheduleCategory:'missing:id'}),
     make('older-inherited',{scheduleCategory:'user-old'}),make('older-null-override',{scheduleCategory:'user-old'}),
     make('older-empty-override',{scheduleCategory:'user-old'}));
    db.overrides['older-override|'+date]={scheduleCategory:'none'};
    db.overrides['older-inherited|'+date]={title:'Dated title'};
    db.overrides['older-null-override|'+date]={scheduleCategory:null};
    db.overrides['older-empty-override|'+date]={scheduleCategory:''};
    if(!save())throw Error('Fixture not saved');
    return saved;
   });
   await page.reload();
   await settings();await preset.selectOption('everyday');await apply();
   assert.deepEqual((await records()).settings.scheduleCategories,{...original,mode:'everyday'});
   await settings();await editor.locator('summary').first().click();
   assert.match(await editor.locator('.schedule-category-list .micro').textContent(),/그대로 보관|is kept/);
   assert.equal(await editor.locator('[data-category-name=user-old]').inputValue(),original.custom[0].name);
   assert.equal(await editor.locator('input[aria-label^="이모지"],input[aria-label^="Emoji"]').first().inputValue(),original.custom[0].emoji);
   await editor.locator('input[aria-label^="이모지"],input[aria-label^="Emoji"]').first().fill('⭐');
   await apply();
   original.custom[0].emoji='⭐';
   assert.deepEqual((await records()).settings.scheduleCategories,{...original,mode:'everyday'});

   const cases=[
    ['older-unknown','missing:id',/이전 분류|Previous category/],
    ['older-none','none',/분류 없음|No category/],
    ['older-legacy','lecture'],
    ['older-empty','lecture'],
    ['older-null','lecture'],
    ['older-kind','missing-kind',/이전 분류|Previous category/],
    ['older-malformed','',/이전 분류|Previous category/],
   ];
   for(const [id,category,label] of cases){
    const before=(await records()).events.find(event=>event.id===id);
    await page.evaluate(id=>beginEditEvent(db.events.find(event=>event.id===id)),id);
    assert.equal(await page.locator('#eventCategory').inputValue(),category);
    if(label)assert.match(await page.locator('#catChips .active').textContent(),label);
    await page.locator('#eventTitle').fill(id+' edited');
    await page.locator('#eventSave').click();
    await page.locator('#eventFormModal').waitFor({state:'hidden'});
    const after=(await records()).events.find(event=>event.id===id);
    assert.equal(after.category,before.category);
    assert.equal(Object.hasOwn(after,'scheduleCategory'),Object.hasOwn(before,'scheduleCategory'));
    assert.equal(after.scheduleCategory,before.scheduleCategory);
   }
   await page.evaluate(()=>beginEditEvent(db.events.find(event=>event.id==='older-unknown')));
   await page.locator('#catChips [data-category-id="none"]').click();
   await page.locator('#eventSave').click();
   await page.locator('#eventFormModal').waitFor({state:'hidden'});
   assert.equal((await records()).events.find(event=>event.id==='older-unknown').scheduleCategory,'none');
   for(const [id,value,own,raw] of [
    ['older-override','none',true,'none'],
    ['older-inherited','user-old',false,undefined],
    ['older-null-override','user-old',true,null],
    ['older-empty-override','lecture',true,''],
   ]){
    const key=await page.evaluate(id=>{openEventMemo(dayEvents(date).find(event=>event.id===id));return id+'|'+date},id);
    assert.equal(await page.locator('#ovCategory').inputValue(),value);
    await page.locator('#ovTitle').fill('Edited '+id);
    await page.locator('#saveEventMemo').click();
    await page.locator('#eventModal').waitFor({state:'hidden'});
    const override=(await records()).overrides[key];
    assert.equal(Object.hasOwn(override,'scheduleCategory'),own);
    assert.equal(override.scheduleCategory,raw);
    assert.equal(Object.hasOwn(override,'category'),false);
   }
   await verifyScheduleRecordEdits(page,records);
   await page.evaluate(()=>{
    db.settings.scheduleCategories={
     mode:'custom',customInitialized:true,
     custom:Array.from({length:32},(_,index)=>({id:'user-limit-'+index,name:'Limit '+index,hidden:index===31})),
    };
    if(!save())throw Error('Capacity fixture not saved');
   });
   await page.reload();
   const legacyAboveLimit=await records();
   await settings();await editor.locator('summary').first().click();
   assert.equal(await editor.locator('[data-category-name]').count(),31);
   await editor.getByRole('button',{name:/분류 추가|Add category/}).click();
   assert.match(await editor.getByRole('status').textContent(),/30/);
   await editor.locator('.schedule-category-list details summary').click();
   await editor.getByRole('button',{name:/다시 표시|Show again/}).click();
   assert.match(await editor.getByRole('status').textContent(),/30/);
   await closeSettings();
   assert.deepEqual(await records(),legacyAboveLimit);
   assert.deepEqual(errors,[]);
   console.log(`PASS ${width}px ${theme} ${language} · presets, legacy links, custom list, archived category and lossless legacy settings/event edits, recurring record references and save retry`);
  }finally{await context.close();}
 }
}finally{await browser.close();}
