// Preview-only regression: completed Important + Daily tasks remain promoted.
// Isolated browser contexts and fabricated tasks only; never touch production data.
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';

const base='http://127.0.0.1:8080/legacy/';
const output='test-results/important-daily-preview';
await fs.mkdir(output,{recursive:true});
const executablePath=[process.env.CHROME_PATH,chromium.executablePath(),'/usr/bin/chromium','/usr/bin/google-chrome'].find(x=>x&&existsSync(x));
const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const results=[],failures=[];
const check=(row,name,pass,detail)=>{
 row.checks.push({name,pass:!!pass,detail});
 if(!pass){failures.push(row.key+': '+name);console.error('DAILY_PIN_FAIL',row.key,name,JSON.stringify(detail));}
};
const configs=[{width:320,theme:'light'},{width:320,theme:'dark'},{width:390,theme:'light'},{width:390,theme:'dark'},{width:1024,theme:'light'}];
for(const {width,theme} of configs){
 const row={key:width+'-'+theme,checks:[],errors:[]};results.push(row);
 const context=await browser.newContext({
  viewport:{width,height:844},isMobile:width<600,hasTouch:width<600,
  locale:'en-US',timezoneId:'Pacific/Honolulu',serviceWorkers:'block',
  reducedMotion:'reduce'
 });
 const page=await context.newPage();page.setDefaultTimeout(5500);
 page.on('pageerror',e=>row.errors.push(String(e)));
 page.on('dialog',d=>d.dismiss());
 const open=async name=>{await page.locator('.tabs [data-page="'+name+'"]').click();await page.waitForTimeout(100)};
 const expanded=async()=>{
  const fold=page.locator('#page-today #pinRow .task-fold');
  if(await fold.getAttribute('aria-expanded')!=='true')await fold.click();
 };
 const make=async(title,repeat,important=true)=>{
  await open('today');
  // The current Plan has an always-available Add action beside the task count.
  const add=page.locator('#page-today #pinRow .task-overview-actions .task-overview-action').first();
  await add.click();
  await page.locator('#taskTitle').fill(title);
  if(await page.locator('#taskTitle').inputValue()!==title)throw new Error('Task form truncated a QA title: '+title);
  if(important)await page.locator('#taskImportant').check();
  if(repeat!=='none'){
   await page.locator('#taskRepeatChips button').filter({hasText:repeat==='daily'?'Daily':'Weekly'}).click();
   if(repeat==='weekly'){
    // The real default repeat days are Mon–Fri. Include the selected day so
    // this regression tests a due weekly task even when CI runs on weekends.
    const weekday=await page.evaluate(()=>new Date(date+'T12:00:00Z').getUTCDay());
    await page.locator('#taskWeekdays input[type="checkbox"][value="'+weekday+'"]').check();
   }
  }
  const selected=await page.locator('#taskRepeat').inputValue();
  check(row,title+' repeat type selected',selected===repeat,{expected:repeat,selected});
  await page.locator('#taskSave').click();
  await page.locator('#taskFormModal').waitFor({state:'hidden'});
 };
 try{
  // Weekly tasks default to Monday–Friday; a fixed Thursday makes the scheduled
  // occurrence deterministic instead of depending on the CI run's day of week.
  await page.clock.setFixedTime(new Date('2026-11-12T09:00:00-10:00'));
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.locator('.tabs [data-page="capture"]').waitFor();
  const choose=page.locator('#tutorialChooseEn');
  if(await choose.isVisible())await choose.click();
  const skip=page.locator('#welcomeSkip');
  if(await skip.isVisible())await skip.click();
  await page.evaluate(theme=>{
    document.getElementById('launchScreen')?.remove();
    const tutorial=document.getElementById('tutorialModal');
    if(tutorial){tutorial.hidden=true;tutorial.style.display='none'}
    document.documentElement.dataset.appearance=theme;
    document.documentElement.style.colorScheme=theme;
  },theme);

  const longSuffix=" — Prepare today's reflection notes and review the next action for the week";
  const daily='QA Important Daily '+width+longSuffix;
  await open('capture');
  const routineAdd=page.getByRole('button',{name:'Add routine',exact:true});
  check(row,'Routine add is visible even with no routines',await routineAdd.isVisible(),daily);
  await routineAdd.click();
  check(row,'Dedicated routine form fixes daily repeat and hides task-only controls',await page.locator('#taskFormHeading').innerText()==='Add routine'&&await page.locator('#taskRepeat').inputValue()==='daily'&&!await page.locator('#taskRepeatChips').isVisible()&&!await page.locator('#taskImportant').isVisible()&&await page.locator('#taskRoutineName').isVisible(),daily);
  await page.locator('#taskTitle').fill(daily);await page.locator('#taskSave').click();await page.locator('#taskFormModal').waitFor({state:'hidden'});
  check(row,'New routine has explicit type',await page.evaluate(daily=>db.tasks.find(t=>t.title===daily)?.routine===true,daily),daily);
  const top=()=>page.locator('#page-capture #konaPriorityTask .pinned-item').filter({hasText:daily});
  check(row,'Daily Important appears above composer before completion',await top().count()===1 && await top().isVisible(),daily);
  const measure=async locator=>locator.evaluate(el=>{const s=getComputedStyle(el);return {height:el.getBoundingClientRect().height,lineHeight:parseFloat(s.lineHeight),fontSize:parseFloat(s.fontSize),whiteSpace:s.whiteSpace,clamp:s.webkitLineClamp};});
  const tightTwoLines=m=>m.clamp==='2'&&m.whiteSpace==='normal'&&m.lineHeight>=m.fontSize*1.2&&m.lineHeight<=m.fontSize*1.35&&m.height<=2*m.lineHeight+2&&(width>=600||m.height>m.lineHeight*1.6);
  // Only the Write pinned priority title changed to one line; Plan and
  // ordinary Write task titles still use the existing two-line contract.
  const captureOne=await top().locator('.task-name').evaluate(el=>{
   const s=getComputedStyle(el);
   return {height:el.getBoundingClientRect().height,lineHeight:parseFloat(s.lineHeight),
    fontSize:parseFloat(s.fontSize),whiteSpace:s.whiteSpace,overflowX:s.overflowX,
    textOverflow:s.textOverflow,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth,
    text:el.textContent};
  });
  check(row,'Pinned Write title uses one compact line and ellipsis',
   captureOne.whiteSpace==='nowrap'&&captureOne.overflowX==='hidden'&&
   captureOne.textOverflow==='ellipsis'&&captureOne.height<=captureOne.lineHeight+2&&
   captureOne.height>=captureOne.lineHeight-2&&captureOne.lineHeight>=captureOne.fontSize*1.2&&
   captureOne.lineHeight<=captureOne.fontSize*1.35&&captureOne.text===daily&&
   (width>=600||captureOne.scrollWidth>captureOne.clientWidth),captureOne);
  await top().locator('.pinned-title').click();
  await page.locator('#taskFormModal').waitFor({state:'visible'});
  check(row,'Full pinned title remains available in the edit form',
   await page.locator('#taskTitle').inputValue()===daily,daily);
  await page.locator('#taskFormModal .close[data-close]').click();
  await page.locator('#taskFormModal').waitFor({state:'hidden'});
  const week=await top().locator('.routine-day-cell').evaluateAll(cells=>cells.map(n=>({date:n.dataset.date,interactive:n.tagName==='BUTTON',inactive:n.classList.contains('is-inactive'),future:n.classList.contains('is-future'),done:n.classList.contains('is-done')})));
  check(row,'Seven day cells Monday to Sunday; only selected scheduled day editable',week.length===7&&week[0].date==='2026-11-09'&&week[6].date==='2026-11-15'&&week.filter(x=>x.interactive).length===1&&week[3].interactive&&week.slice(0,3).every(x=>x.inactive)&&week.slice(4).every(x=>x.future),week);
  const box=top().locator('.task-check');
  const square=await box.evaluate(el=>({marker:getComputedStyle(el,'::before').content,img:el.querySelector('img')!==null,checked:el.getAttribute('aria-checked')}));
  check(row,'Daily routine uses selected weekday checkbox',square.marker==='none'&&!square.img&&square.checked==='false'&&await top().locator('.routine-day-cell').count()===7,square);
  await box.click();
  await page.waitForTimeout(160);
  check(row,'Completed Daily Important stays above composer',await top().count()===1 && await top().isVisible(),daily);
  check(row,'Completed Daily Important remains checked',await top().locator('.task-check').getAttribute('aria-checked')==='true','aria-checked');
  check(row,'Daily Important has no duplicate in Write task list',
    await page.locator('#captureTasks .capture-task-row').filter({hasText:daily}).count()===0,daily);
  await page.screenshot({path:output+'/'+row.key+'-daily-complete.png',animations:'disabled',fullPage:true});
  await open('today');await expanded();
  check(row,'Checked Daily Important stays in primary Plan task list',
    await page.locator('#page-today #todayTaskList > .quicktask').filter({hasText:daily}).count()===1,daily);
  const planTwo=await measure(page.locator('#page-today #todayTaskList > .quicktask').filter({hasText:daily}).locator('.task-name'));
  check(row,'Plan task title displays two tight lines',tightTwoLines(planTwo),planTwo);
  check(row,'Checked Daily Important is excluded from Done disclosure',
    await page.locator('#page-today #todayTaskList .done-tasks .quicktask').filter({hasText:daily}).count()===0,daily);

  const once='QA Important Once '+width;
  await make(once,'none');
  await open('capture');
  const onceTop=()=>page.locator('#captureTasks > .capture-task-row').filter({hasText:once});
  check(row,'Pending one-off Important appears in pending tasks',await onceTop().count()===1,once);
  const shortOne=await measure(onceTop().locator('.task-name'));
  check(row,'Short important task stays on one line',shortOne.height<=shortOne.lineHeight+2,shortOne);
  await onceTop().locator('.task-check').click();await page.waitForTimeout(140);
  check(row,'Completed one-off Important leaves pending tasks',await onceTop().count()===0,once);
  check(row,'Completed one-off is present in Done disclosure',
    await page.locator('#captureTasks .done-tasks .capture-task-row').filter({hasText:once}).count()===1,once);

  const weekly='QA Important Weekly '+width;
  await make(weekly,'weekly');
  await open('capture');
  const weeklyTop=()=>page.locator('#captureTasks > .capture-task-row').filter({hasText:weekly});
  check(row,'Pending weekly Important appears in pending tasks',await weeklyTop().count()===1,weekly);
  await weeklyTop().locator('.task-check').click();await page.waitForTimeout(140);
  check(row,'Completed weekly Important leaves pending tasks',await weeklyTop().count()===0,weekly);
  check(row,'Completed weekly is present in Done disclosure',
    await page.locator('#captureTasks .done-tasks .capture-task-row').filter({hasText:weekly}).count()===1,weekly);
  check(row,'Completed Daily Important still visible after other changes',await top().count()===1 && await top().locator('.task-check').getAttribute('aria-checked')==='true',daily);
  const plain='QA Standard Two Line '+width+longSuffix;
  await make(plain,'none',false);
  await open('capture');
  const plainRow=page.locator('#page-capture .capture-task-row').filter({hasText:plain});
  check(row,'Nonimportant long task appears in Write task list',await plainRow.count()===1,plain);
  const writeTwo=await measure(plainRow.locator('.task-title .task-name'));
  check(row,'Write task title displays two tight lines',tightTwoLines(writeTwo),writeTwo);
  const noOverflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
  check(row,'No horizontal overflow',noOverflow<=2,noOverflow);
  await page.evaluate(({daily,plain})=>{
   db.prayers.push({id:'qa-prayer',title:'QA prayer'});
   for(const task of db.tasks.filter(t=>[daily,plain].includes(t.title)))task.linkedPrayerId='qa-prayer';
   render();
  },{daily,plain});
  const routine=page.locator('#konaPriorityTask');
  const design=await routine.evaluate(el=>{
   const heading=el.querySelector('h2'), style=getComputedStyle(el);
   return {label:heading.textContent,name:el.getAttribute('aria-label'),background:style.backgroundColor,
    border:style.borderTopWidth,shadow:style.boxShadow,margin:style.marginBottom,
    size:parseFloat(getComputedStyle(heading).fontSize)};
  });
  check(row,'Routine uses a compact label and no card chrome',
   design.label==='Routine'&&design.name===design.label&&design.background==='rgba(0, 0, 0, 0)'&&
   design.border==='0px'&&design.shadow==='none'&&design.margin==='8px'&&design.size<=14,design);
  const routinePrayer=top().getByRole('button',{name:'Open prayer: QA prayer'});
  check(row,'Routine prayer emoji precedes the name',await routinePrayer.innerText()==='🙏'&&await top().locator('.routine-name-group > :first-child').getAttribute('class')==='routine-prayer-action',daily);
  await routinePrayer.click();check(row,'Routine prayer opens selected request',await page.evaluate(()=>page==='focus'&&focusPrayerId==='qa-prayer'&&sessKind==='prayer'),daily);await open('capture');
  const prayer=plainRow.getByRole('button',{name:'Open prayer: QA prayer'});
  const icon=await prayer.evaluate(button=>{const svg=button.querySelector('svg[aria-hidden="true"]'),s=getComputedStyle(button),r=button.getBoundingClientRect();return {text:button.textContent,iconWidth:svg?.getBoundingClientRect().width,fill:svg?.getAttribute('fill'),border:s.borderTopWidth,background:s.backgroundColor,width:r.width,height:r.height}});
  check(row,'Ordinary prayer action retains outline',icon.text===''&&icon.iconWidth===20&&icon.fill==='none'&&icon.border==='0px'&&icon.background==='rgba(0, 0, 0, 0)'&&icon.width>=44&&icon.height>=28,icon);
  await prayer.click();check(row,'Ordinary prayer opens selected request',await page.evaluate(()=>page==='focus'&&focusPrayerId==='qa-prayer'&&sessKind==='prayer'),plain);await open('capture');
  await top().locator('.pinned-title').click();
  check(row,'Daily routine has visible short-name field',await page.locator('#taskRoutineName').isVisible(),daily);
  check(row,'Routine editor hides importance and repeat controls',!await page.locator('#taskImportant').isVisible()&&!await page.locator('#taskRepeatChips').isVisible(),daily);
  await page.locator('#taskRoutineName').fill('Scripture');
  await page.locator('#taskSave').click();await page.locator('#taskFormModal').waitFor({state:'hidden'});
  check(row,'Optional short name preserves full task title',await page.locator('#konaPriorityTask .pinned-item .task-name').filter({hasText:'Scripture'}).count()===1&&await page.evaluate(daily=>db.tasks.find(t=>t.title===daily)?.routineName==='Scripture',daily),daily);
  await page.locator('#konaPriorityTask .routine-week-row').filter({hasText:'Scripture'}).locator('.pinned-title').click();
  check(row,'Full and short names can be edited separately',await page.locator('#taskTitle').inputValue()===daily&&await page.locator('#taskRoutineName').inputValue()==='Scripture',daily);
  await page.locator('#taskRoutineName').fill('');
  await page.locator('#taskSave').click();await page.locator('#taskFormModal').waitFor({state:'hidden'});
  check(row,'Clearing short name restores original title',await top().count()===1&&await page.evaluate(daily=>db.tasks.find(t=>t.title===daily)?.routineName==='',daily),daily);
  const normalDaily='QA ordinary daily '+width;
  await open('capture');await page.locator('#captureTasks .capture-recent-head button').click();
  await page.locator('#taskTitle').fill(normalDaily);await page.locator('#taskImportant').check();
  await page.locator('#taskRepeatChips button').filter({hasText:'Daily'}).click();
  check(row,'Ordinary task form has no routine short-name control',!await page.locator('#taskRoutineName').isVisible(),normalDaily);
  await page.locator('#taskSave').click();await page.locator('#taskFormModal').waitFor({state:'hidden'});
  check(row,'Even an important daily task is separate from routines',await page.locator('#captureTasks .capture-task-row').filter({hasText:normalDaily}).count()===1&&await page.locator('#konaPriorityTask .routine-week-row').filter({hasText:normalDaily}).count()===0&&await page.evaluate(title=>db.tasks.find(t=>t.title===title)?.routine===false,normalDaily),normalDaily);
  await page.evaluate(()=>{db.tasks.push({id:'legacy-routine-qa',title:'Legacy routine QA',kind:'task',repeat:'daily',days:[],since:date,until:'',due:'',important:true});render()});
  check(row,'Legacy important daily task remains a routine',await page.locator('#konaPriorityTask .routine-week-row').filter({hasText:'Legacy routine QA'}).count()===1,'legacy-routine-qa');
  const rowSize=await plainRow.evaluate(n=>({row:n.getBoundingClientRect().height,checkbox:n.querySelector('.task-check').getBoundingClientRect().height,title:n.querySelector('.task-title').getBoundingClientRect().height}));
  check(row,'Write tasks use at least 44px row and control targets',rowSize.row>=44&&rowSize.checkbox>=44&&rowSize.title>=44,rowSize);
  const minimal=await page.locator('#captureTasks').evaluate(el=>{const s=getComputedStyle(el);return {border:s.borderTopWidth,padding:s.paddingTop,shadow:s.boxShadow}});
  check(row,'Ordinary tasks have no card border or extra padding',minimal.border==='0px'&&minimal.padding==='0px'&&minimal.shadow==='none',minimal);
  await page.screenshot({path:output+'/'+row.key+'-weekly-routine.png',animations:'disabled',fullPage:true});
  await page.evaluate(plain=>{
   db.tasks.find(t=>t.title===plain).due=dayAdd(date,-1);render();
  },plain);
  await plainRow.locator('.task-title').click();
  await page.locator('#taskSnooze').click();
  check(row,'Snooze moves overdue task to tomorrow',await page.evaluate(plain=>db.tasks.find(t=>t.title===plain).due===dayAdd(nowLocal(),1),plain),plain);
  await page.screenshot({path:output+'/'+row.key+'-all-types.png',animations:'disabled',fullPage:true});
 }catch(e){row.errors.push(String(e));console.error('DAILY_PIN_ABORT',row.key,String(e));}
 await context.close();
 console.log('DAILY_PIN_CONFIG',row.key,JSON.stringify({passed:row.checks.filter(x=>x.pass).length,failed:row.checks.filter(x=>!x.pass).length,errors:row.errors}));
}
await browser.close();
const summary={configs:results.length,checks:results.reduce((n,r)=>n+r.checks.length,0),failed:failures.length,errors:results.reduce((n,r)=>n+r.errors.length,0),failures};
await fs.writeFile(output+'/report.json',JSON.stringify({summary,results},null,2));
console.log('DAILY_PIN_SUMMARY',JSON.stringify(summary));
if(summary.failed||summary.errors)process.exitCode=1;
