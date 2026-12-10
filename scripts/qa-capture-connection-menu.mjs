// Isolated browser QA for Write > note connection menu; never touches production data.
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';
const out='test-results/capture-connection';
await fs.mkdir(out,{recursive:true});
const executablePath=[process.env.CHROME_PATH,chromium.executablePath(),'/usr/bin/chromium','/usr/bin/google-chrome'].find(p=>p&&existsSync(p));
const browser=await chromium.launch({headless:true,executablePath,args:['--no-sandbox','--disable-dev-shm-usage']});
const results=[];
const check=(condition,message)=>{if(!condition)throw Error(message)};
try{
for(const width of [320,390,1024])for(const appearance of ['light','dark']){
  const context=await browser.newContext({viewport:{width,height:844},isMobile:width<600,hasTouch:width<600,locale:'en-US',timezoneId:'Pacific/Honolulu',serviceWorkers:'block',reducedMotion:'reduce'});
  const page=await context.newPage();page.setDefaultTimeout(7000);
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  try{
    await page.clock.setFixedTime(new Date('2026-11-21T10:15:00-10:00'));
    await page.goto(process.env.ONHARU_URL||'http://127.0.0.1:8080/legacy/',{waitUntil:'domcontentloaded'});
    await page.waitForSelector('.tabs [data-page="capture"]');
    if(await page.locator('#tutorialChooseEn').isVisible().catch(()=>false)){
      await page.locator('#tutorialChooseEn').click();
      await page.locator('#welcomeSkip').click();
    }
    await page.evaluate(appearance=>{
      document.getElementById('launchScreen')?.remove();
      const tutorial=document.getElementById('tutorialModal');
      if(tutorial){tutorial.hidden=true;tutorial.style.display='none'}
      document.documentElement.dataset.appearance=appearance;
      document.documentElement.style.colorScheme=appearance;
    },appearance);
    await page.locator('.tabs [data-page="capture"]').click({force:true});
    // Fabricate all schedule data in a fresh browser context (never the user's account).
    await page.evaluate(()=>{
      date='2026-11-21';
      db.events=[];
      delete day(date).qcDraft;
      render();
    });
    const summary=page.locator('#captureScheduleLink>summary');
    const text=page.locator('#captureScheduleLink>summary span');
    const menu=page.locator('#captureScheduleMenu');
    check(await menu.count()===1,'Connection menu must initialize once');
    check((await text.innerText()).trim()==='Personal note','No matching event must show Personal note');
    check((await summary.locator('img').getAttribute('src'))?.endsWith('/calendar-note-personal.v1.svg')|| (await summary.locator('img').getAttribute('src'))?.endsWith('calendar-note-personal.v1.svg'),'Personal note must have the plain calendar icon');
    check(await page.locator('#qc-view').count()===0,'The redundant Open control must not exist');
    check(await summary.locator('img').evaluate(async el=>{try{await el.decode();return el.complete&&el.naturalWidth>0}catch{return false}}),'Personal calendar SVG asset must load');
    check(await page.locator('#qc-select').inputValue()==='__auto__','No matching event should preserve default automatic mode');

    await page.evaluate(()=>{
      db.events.push(
        {id:'qa-active',title:'QA Morning prayer',since:date,until:date,start:'09:00',end:'11:00',repeat:'none'},
        {id:'qa-other',title:'QA Other event very long name to check truncation on a narrow screen',since:date,until:date,start:'12:00',end:'13:00',repeat:'none'}
      );
      render();
    });
    check((await text.innerText()).trim()==='QA Morning prayer','Automatic match must display actual event title');
    check((await summary.locator('img').getAttribute('src'))?.endsWith('calendar-note-linked.v1.svg'),'Linked event must show the checked calendar icon');
    check(await summary.locator('img').evaluate(async el=>{try{await el.decode();return el.complete&&el.naturalWidth>0}catch{return false}}),'Checked calendar SVG asset must load');
    check(await page.locator('#qc-select').inputValue()==='__auto__','Auto-picked event must not be marked manual');
    check(!await summary.isVisible(),'Duplicate linked schedule should be hidden when current activity matches');
    const modal=page.locator('#captureActivityModal'),choice=page.locator('#captureActivityChoice'),name=page.locator('#captureActivityName'),saveActivity=page.locator('#captureActivitySave'),personal=page.locator('#captureActivityPersonal');
    const box=page.locator('#captureActivity .capture-activity-button');
    check((await box.innerText()).includes('QA Morning prayer'),'Live activity must display current schedule');
    await box.click();
    await modal.waitFor({state:'visible'});
    check(await choice.inputValue()==='qa-active','Active event must prefill form');
    check(await name.inputValue()==='QA Morning prayer','Existing name must prefill');
    const menuInfo=await modal.locator('.sheet').evaluate(el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,width:innerWidth,scroll:el.scrollWidth,client:el.clientWidth}});
    check(menuInfo.left>=-1&&menuInfo.right<=width+1&&menuInfo.scroll<=menuInfo.client+2,'Sheet clipped: '+JSON.stringify(menuInfo));
    await page.screenshot({path:`${out}/${width}-${appearance}-activity.png`,animations:'disabled',caret:'hide'});
    await personal.click();
    check((await text.innerText()).trim()==='Personal note','Explicit personal must show personal');
    check(await summary.isVisible(),'A different note connection must remain visible');
    await page.locator('#qc-text').fill('Draft remains private');
    check(await page.locator('#qc-select').inputValue()==='','Typing cannot override explicit no-link');
    await summary.click();
    check(await choice.inputValue()==='','Personal connection opens without preselected event');
    await choice.selectOption('qa-other');
    await saveActivity.click();
    check(await page.locator('#qc-select').inputValue()==='qa-other','Manual schedule selection failed');
    check(await page.evaluate(()=>day(date).qcDraft.eventId==='qa-other'&&day(date).qcDraft.manual),'Manual connection not persisted');
    await page.locator('#qc-submit').click();
    const stored=await page.evaluate(()=>day(date).quickCaptureEntries.at(-1));
    check(stored.scheduleId==='qa-other','Saved note lost manual link');
    await box.click();
    await choice.selectOption('');
    check(await page.locator('#captureActivityStart').inputValue()==='10:15'&&await page.locator('#captureActivityEnd').inputValue()==='10:25','New activity must default to now plus ten minutes');
    check(await page.locator('#captureActivityCategory').inputValue()==='none','Category must be optional');
    await name.fill('QA new activity');
    await saveActivity.click();
    const created=await page.evaluate(()=>db.events.find(e=>e.title==='QA new activity'));
    check(created&&created.start==='10:15'&&created.end==='10:25'&&created.repeat==='none','Activity not saved as ordinary schedule');
    await page.locator('#qc-text').fill('QA new activity note');
    await page.clock.setFixedTime(new Date('2026-11-21T12:10:00-10:00'));
    await page.evaluate(()=>render());
    check((await box.innerText()).includes('QA Other event'),'Live activity must update while writing');
    check(await page.locator('#qc-select').inputValue()===created.id,'Writing across schedule boundary changed the draft link');
    await page.locator('#qc-submit').click();
    check(await page.evaluate(id=>day(date).quickCaptureEntries.at(-1).scheduleId===id,created.id),'Frozen link was not saved');
    await box.click();await choice.selectOption('qa-active');await name.fill('QA renamed today');await saveActivity.click();
    check(await page.evaluate(()=>db.events.find(e=>e.id==='qa-active').title==='QA Morning prayer'&&dayEvents(date).find(e=>e.id==='qa-active').title==='QA renamed today'),'Occurrence edit changed original series');
    // Empty explicit selection must expire when the actual activity changes.
    await page.clock.setFixedTime(new Date('2026-11-21T14:00:00-10:00'));
    await page.evaluate(()=>render());
    check(await page.locator('#qc-select').inputValue()==='__auto__','Empty manual selection must expire after schedule change');
    await page.clock.setFixedTime(new Date('2026-11-21T12:10:00-10:00'));
    await page.evaluate(()=>render());
    check(!await summary.isVisible(),'Auto-linked event must not be repeated');
    await box.click();await personal.click();await page.locator('#qc-text').fill('QA personal');await page.locator('#qc-submit').click();
    check(await page.evaluate(()=>day(date).quickCaptureEntries.at(-1).scheduleId===''),'Personal note must save without schedule');
    await page.locator('.tabs [data-page="today"]').click();
    await page.locator('[data-view="routine"]').click();
    await page.locator('.plan-routines > button').click();
    check(await page.locator('#taskWeekdays input:checked').count()===7,'New routine must select all weekdays');
    await page.locator('#taskTitle').fill('QA MWF routine');
    for(const d of ['2','4','6','0'])await page.locator('#taskWeekdays input[value="'+d+'"]').uncheck();
    await page.locator('#taskSave').click();
    const routine=await page.evaluate(()=>db.tasks.find(t=>t.title==='QA MWF routine'));
    check(routine?.repeat==='weekly'&&JSON.stringify(routine.days)==='[1,3,5]','Weekday routine did not save');
    check(await page.locator('.plan-routines [data-routine-id="'+routine.id+'"] .routine-day-cell').count()===7,'Routine week must show seven cells');
    check(await page.locator('.plan-routines [data-routine-id="'+routine.id+'"] .is-inactive .routine-day-mark').first().innerText()==='×','Inactive weekdays must use X');
    await page.locator('.tabs [data-page="capture"]').click();
    await page.locator('.widget-add-entry').click();
    const editor=page.locator('#writeWidgetModal');
    await editor.waitFor({state:'visible'});
    await editor.getByRole('button',{name:'Routines Add',exact:true}).click();
    check(await page.evaluate(()=>JSON.parse(localStorage.getItem('onharu.writeWidgets.v1')).masks.routine===7),'Routine widget not saved');
    await editor.getByRole('button',{name:'Done',exact:true}).click();
    check(await page.locator('#konaPriorityTask').isVisible(),'Added routine widget is hidden');
    check(await page.locator('.tabs [data-page]').count()===5,'Five navigation tabs must remain');
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Page overflows viewport');
    check(errors.length===0,'Runtime errors: '+errors.join('; '));
    results.push({width,appearance,ok:true,menuInfo,savedSchedule:stored.scheduleId});
    console.log('CAPTURE_CONNECTION_PASS',width,appearance);
  }catch(error){
    results.push({width,appearance,ok:false,error:String(error),errors});
    console.error('CAPTURE_CONNECTION_FAIL',width,appearance,String(error));
    await page.screenshot({path:`${out}/${width}-${appearance}-failure.png`,animations:'disabled'}).catch(()=>{});
  }finally{await context.close()}
}
}finally{await browser.close()}
await fs.writeFile(out+'/results.json',JSON.stringify(results,null,2));
if(results.some(r=>!r.ok))process.exitCode=1;
