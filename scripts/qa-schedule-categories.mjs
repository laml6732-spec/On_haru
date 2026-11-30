import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';

const executablePath=[process.env.CHROME_PATH,chromium.executablePath(),'/usr/bin/chromium'].find(path=>path&&existsSync(path));
const browser=await chromium.launch({executablePath,args:['--no-sandbox','--disable-partial-raster']});
const url=process.env.ONHARU_URL||'http://127.0.0.1:8080/legacy/';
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
   await openForm();
   assert.deepEqual(await ids(),['none','work','learning','faith','social','health','meals','dailyLife','rest']);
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
   assert.deepEqual(await ids(),['none','lecture','dtsPrayer','oneOnOne','smallGroup','duty','meals','personal']);
   await page.keyboard.press('Escape');
   await settings();await preset.selectOption('outreach');await apply();
   await openForm();
   assert.deepEqual(await ids(),['none','ministry','preparation','team','dtsPrayer','travel','meals','dailyLife','rest']);
   await page.keyboard.press('Escape');
   const afterSwitch=await records();
   assert.deepEqual(afterSwitch.events,initial.events);
   assert.deepEqual(afterSwitch.days,initial.days);
   await page.evaluate(()=>openEventMemo(dayEvents(date).find(event=>event.id==='class-qa')));
   assert.equal(await page.locator('#ovCategory').inputValue(),'lecture');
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
   await editor.locator('select').selectOption('outreach');
   await editor.getByRole('button',{name:/프리셋 복사|Copy preset/}).click();
   await editor.getByRole('button',{name:/분류 추가|Add category/}).click();
   await editor.locator('[data-category-name]').last().fill('QA custom');
   await editor.locator('input[aria-label^="이모지"],input[aria-label^="Emoji"]').last().fill('⭐');
   await editor.getByRole('button',{name:/위로 이동 9|Move up 9/,exact:true}).click();
   const customId=await editor.locator('[data-category-name]').nth(7).getAttribute('data-category-name');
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
   assert.deepEqual(errors,[]);
   console.log(`PASS ${width}px ${theme} ${language} · presets, legacy links, custom list and archived category`);
  }finally{await context.close();}
 }
}finally{await browser.close();}
