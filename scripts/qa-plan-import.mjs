import {chromium} from 'playwright-core';
import {existsSync} from 'node:fs';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source=await fs.readFile('public/legacy/runtime/plan-import.v1.js','utf8');
const box=vm.createContext({});vm.runInContext(source+';globalThis.parser=OnHaruPlanImport;',box);
const {parse,classify}=box.parser;
const schedule={type:'schedule',title:'QA English',since:'2026-12-09',start:'09:00',end:'09:30',repeat:'weekly',days:['mon','fri'],category:'learning'};
const routine={type:'routine',title:'QA Prayer',shortName:'Prayer',since:'2026-12-09',repeat:'weekly',days:['mon','fri']};
const task={type:'task',title:'QA Pack',since:'2026-12-09',repeat:'none',due:'2026-12-12'};
const raw=items=>JSON.stringify({format:'onharu-plan',version:1,items});
assert.equal(parse(raw([schedule]))[0].days.join(','),'1,5');
assert.throws(()=>parse(raw([{...schedule,since:'2026-02-30'}])));
assert.throws(()=>parse(raw([{...schedule,start:'22:00',end:'02:00'}])));
assert.throws(()=>parse(raw([{...routine,days:[]}])));assert.throws(()=>parse('{"items":[]}'));
assert.equal(classify(parse(raw([schedule,schedule])),[],[],()=>false)[1].duplicate,true);
const out='test-results/plan-import';await fs.mkdir(out,{recursive:true});
const executablePath=[process.env.CHROME_PATH,chromium.executablePath(),'/usr/bin/chromium','/usr/bin/google-chrome'].find(p=>p&&existsSync(p));
const browser=await chromium.launch({headless:true,executablePath,args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];
try{
 for(const width of [320,390])for(const theme of ['light','dark']){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,locale:'en-US',timezoneId:'Pacific/Honolulu',serviceWorkers:'block'});
  const page=await ctx.newPage();page.setDefaultTimeout(8000);const runtime=[];page.on('pageerror',e=>runtime.push(String(e)));
  try{
   await page.clock.setFixedTime(new Date('2026-12-09T10:15:00-10:00'));
   await page.goto(process.env.ONHARU_URL||'http://127.0.0.1:8080/legacy/',{waitUntil:'domcontentloaded'});
   if(await page.locator('#tutorialChooseEn').isVisible()){await page.locator('#tutorialChooseEn').click();await page.locator('#welcomeSkip').click()}
   await page.evaluate(theme=>{document.getElementById('launchScreen')?.remove();const t=document.getElementById('tutorialModal');if(t){t.hidden=true;t.style.display='none'}document.documentElement.dataset.appearance=theme;date='2026-12-09';db.events=[];db.tasks=[];db.checks={};db.skip={};db.overrides={};localStorage.setItem('onharu.writeWidgets.v1',JSON.stringify({masks:{capture:7,anchor:7,routine:7,bible:7}}));day(date).headline='QA daily thought · all text stays visible';nav('capture')},theme);
   const edit=page.locator('.widget-add-entry');await edit.click();
   await page.locator('[data-control="anchorsettings"]').click();
   const swatches=await page.locator('.widget-color-swatches').evaluate(el=>{const r=[...el.querySelectorAll('button')].map(b=>b.getBoundingClientRect());return {count:r.length,oneRow:r.every(x=>Math.abs(x.top-r[0].top)<1&&x.height>=44),inside:r.every(x=>x.right<=innerWidth)}});
   assert(swatches.count===5&&swatches.oneRow&&swatches.inside);
   assert.equal(await page.locator('.widget-design-choices').count(),0);
   assert.equal(await page.locator('[data-control="anchorslot0"]').count(),0);
   await page.locator('[data-control="anchor-style-title"]').fill('하나님이 내게 주신 말');
   const boldTitle=page.locator('[data-control="anchor-style-titleBold"]'),borderToggle=page.locator('[data-control="anchor-style-border"]');
   const titleAppearance=()=>page.locator('#konaCarryToday .carry-label').evaluate(el=>{const s=getComputedStyle(el);return {weight:s.fontWeight,size:s.fontSize,background:s.backgroundColor,image:s.backgroundImage}});
   const ordinary=await titleAppearance();
   await boldTitle.check();const emphasized=await titleAppearance();
   assert.equal(emphasized.weight,'700');assert.equal(emphasized.size,ordinary.size);assert.equal(emphasized.background,ordinary.background);assert.equal(emphasized.image,'none');
   await boldTitle.uncheck();assert.equal((await titleAppearance()).weight,'400');await boldTitle.check();
   await borderToggle.uncheck();
   assert.equal(await page.locator('#konaCarryToday').evaluate(el=>getComputedStyle(el).borderTopColor),'rgba(0, 0, 0, 0)');
   assert.equal(await page.locator('.widget-anchor-preview').evaluate(el=>getComputedStyle(el).borderTopColor),'rgba(0, 0, 0, 0)');
   await borderToggle.check();
   assert.notEqual(await page.locator('#konaCarryToday').evaluate(el=>getComputedStyle(el).borderTopColor),'rgba(0, 0, 0, 0)');
   assert.equal(await page.locator('.widget-anchor-preview small').textContent(),'하나님이 내게 주신 말');
   await page.locator('[data-control="anchor-style-tone-sky"]').click();
   assert.equal(await page.locator('#konaCarryToday').getAttribute('data-tone'),'sky');
   await page.locator('[data-control="anchor-style-tone-deep"]').click();
   const weight=page.locator('[data-control="anchor-style-weight"]'),size=page.locator('[data-control="anchor-style-size"]');
   await weight.selectOption('bold');await size.selectOption('large');
   assert.equal(await page.locator('.widget-anchor-preview').getAttribute('data-weight'),'bold');
   assert.equal(await page.locator('.widget-anchor-preview').getAttribute('data-size'),'large');
   const typeRow=await page.locator('.widget-typography-row').evaluate(el=>{const [a,b]=[...el.querySelectorAll('select')].map(n=>n.getBoundingClientRect());return {aligned:Math.abs(a.top-b.top)<2&&a.right<=b.left,visible:a.height>=44&&b.height>=44,inside:b.right<=innerWidth}});
   assert(typeRow.aligned&&typeRow.visible&&typeRow.inside);
   await page.locator('#writeWidgetModal').getByRole('button',{name:'Done',exact:true}).click();
   assert.equal(await page.locator('#konaCarryToday').getAttribute('data-tone'),'deep');
   assert.equal(await page.locator('#konaCarryToday .carry-label').textContent(),'하나님이 내게 주신 말');
   assert.equal(await page.locator('#konaCarryToday').getAttribute('data-title-bold'),'true');
   assert.equal(await page.locator('#konaCarryToday').getAttribute('data-border'),'true');
   assert.equal(await page.locator('#konaCarryToday').getAttribute('data-design'),null);
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('onharu.writeWidgets.v1')).anchorStyle.title),'하나님이 내게 주신 말');
   assert.equal(await page.evaluate(()=>day(date).headline),'QA daily thought · all text stays visible');
   assert.equal(await page.locator('#dayHeadline').evaluate(el=>getComputedStyle(el).fontWeight),'700');
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('onharu.writeWidgets.v1')).anchorStyle.size),'large');
   const cards=await page.evaluate(()=>['qc-v2','konaCarryToday','konaPriorityTask','writeBibleWidget'].map(id=>{const e=document.getElementById(id),r=e.getBoundingClientRect(),s=getComputedStyle(e);return {visible:r.height>0,left:r.left,right:r.right,border:s.borderTopWidth}}));
   const headingXs=await page.evaluate(()=>['#konaPriorityTask .routine-heading','#konaCarryToday .carry-label','#writeBibleWidget span'].map(sel=>document.querySelector(sel).getBoundingClientRect().left));
   assert(headingXs.every(x=>Math.abs(x-headingXs[0])<=1));
   assert(cards.every(c=>c.visible&&parseFloat(c.border)>0));assert(cards.every(c=>Math.abs(c.left-cards[0].left)<=2&&Math.abs(c.right-cards[0].right)<=2));
   await page.screenshot({path:out+'/'+width+'-'+theme+'-widgets.png'});
   await page.locator('.tabs [data-page="today"]').click();
   for(const view of ['schedule','tasks','routine']){
     await page.locator('[data-view="'+view+'"]').click();
     const layout=await page.locator('.plan-toolbar').evaluate(bar=>{
       const action=bar.querySelector('.plan-import-entry button').getBoundingClientRect();
       return {height:action.height,inside:action.right<=innerWidth,aligned:[...bar.querySelectorAll('[data-view]')].every(b=>{const r=b.getBoundingClientRect();return r.right<=action.left&&Math.abs((r.top+r.bottom-action.top-action.bottom)/2)<2})};
     });
     assert(layout.height>=44&&layout.inside&&layout.aligned);
   }
   await page.locator('[data-view="schedule"]').click();
   await page.locator('.plan-import-entry button').click();
   const file=page.locator('#planImportModal input[type=file]');
   const importFile=items=>file.setInputFiles({name:'onharu-plan.json',mimeType:'application/json',buffer:Buffer.from(raw(items))});
   await importFile([schedule,routine,task,schedule]);
   await page.locator('.plan-import-row').last().waitFor();
   assert.equal(await page.locator('.plan-import-row input:disabled').count(),1);
   assert.equal(await page.locator('.plan-import-row input:checked').count(),3);
   await page.screenshot({path:out+'/'+width+'-'+theme+'-preview.png'});
   await page.locator('#planImportModal .solid.wide').click();
   const stored=await page.evaluate(()=>({event:db.events.find(e=>e.title==='QA English'),routine:db.tasks.find(t=>t.title==='QA Prayer'),task:db.tasks.find(t=>t.title==='QA Pack'),events:db.events.length,tasks:db.tasks.length}));
   assert.equal(stored.events,1);assert.equal(stored.tasks,2);assert.equal(stored.event.days.join(','),'1,5');assert(stored.routine.routine);assert.equal(stored.task.routine,false);
   await page.locator('[data-view="routine"]').click();
   assert.equal(await page.locator('.plan-import-entry button').isVisible(),true);
   await page.locator('.plan-import-entry button').click();
   await importFile([schedule,routine,task]);await page.locator('.plan-import-row').last().waitFor();
   assert.equal(await page.locator('.plan-import-row input:disabled').count(),3);
   assert(await page.locator('#planImportModal .solid.wide').isDisabled());
   await importFile([{...schedule,since:'invalid'}]);await page.locator('.plan-import-status').waitFor({state:'visible'});
   assert(await page.locator('#planImportModal .solid.wide').isDisabled());
   assert.equal(await page.evaluate(()=>db.events.length+db.tasks.length),3);
   await page.locator('#planImportModal .close').click();
   await page.locator('.tabs [data-page="capture"]').click();
   assert.equal(await page.locator('#konaPriorityTask [data-routine-id] .routine-day-cell').count(),7);
   assert(await page.locator('#konaPriorityTask .routine-day-cell[data-date="2026-12-09"]').evaluate(el=>el.classList.contains('is-inactive')));
   // Names edit; prayer icons open the linked prayer. Both plan and write use routineWeekRow.
   await page.evaluate(()=>{const t=db.tasks.find(x=>x.title==='QA Prayer');db.prayers.push({id:'qa-linked-prayer',title:'QA Prayer',note:'',since:date,answered:null,lastPrayed:null,count:0});t.linkedPrayerId='qa-linked-prayer';render()});
   for(const view of ['capture','today']){
     await page.evaluate(view=>nav(view),view);
     if(view==='today')await page.locator('[data-view="routine"]').click();
     const row=page.locator('#page-'+view+' .routine-week-row').filter({has:page.locator('.routine-prayer-action')}).first();
     await row.locator('.pinned-title').click();
     assert(await page.locator('#taskFormModal').isVisible());
     assert.equal(await page.locator('#taskTitle').inputValue(),'QA Prayer');
     if(view==='capture'){
       const wed=page.locator('#taskWeekdays label').filter({has:page.locator('input[value="3"]')});
       assert.equal(await page.locator('#routineSelectAll').textContent(),'Set every day');
       assert.equal(await page.locator('#routineWeekdaySummary').textContent(),'Mon, Fri');
       await page.locator('#routineSelectAll').click();
       assert.equal(await page.locator('#taskWeekdays input:checked').count(),7);
       assert.equal(await page.locator('#routineWeekdaySummary').textContent(),'Mon, Tue, Wed, Thu, Fri, Sat, Sun');
       for(const d of [2,3,4,6,0])await page.locator('#taskWeekdays label').filter({has:page.locator('input[value="'+d+'"]')}).click();
       assert.equal(await page.locator('#routineWeekdaySummary').textContent(),'Mon, Fri');
       const before=await wed.evaluate(el=>getComputedStyle(el).backgroundColor);
       await wed.click();
       assert(await wed.locator('input').isChecked());
       assert.equal(await page.locator('#routineWeekdaySummary').textContent(),'Mon, Wed, Fri');
       const after=await wed.evaluate(el=>getComputedStyle(el).backgroundColor);
       assert.notEqual(before,after);
       assert.equal(after,theme==='dark'?'rgb(145, 182, 154)':'rgb(56, 102, 81)');
       await page.locator('#taskForm').evaluate(el=>el.requestSubmit());
       assert(await page.evaluate(()=>db.tasks.find(t=>t.title==='QA Prayer').days.includes(3)));
     }else await page.evaluate(()=>closeSheet('taskFormModal'));
     await row.locator('.routine-prayer-action').click();
     assert.equal(await page.evaluate(()=>page),'focus');
     assert.equal(await page.evaluate(()=>focusPrayerId),'qa-linked-prayer');
   }
   await page.evaluate(()=>nav('capture'));
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
   assert.deepEqual(runtime,[]);console.log('PLAN_IMPORT_PASS',width,theme);
  }catch(e){errors.push({width,theme,error:String(e),runtime});console.error('PLAN_IMPORT_FAIL',width,theme,e);await page.screenshot({path:out+'/'+width+'-'+theme+'-failure.png'}).catch(()=>{})}
  finally{await ctx.close()}
 }
}finally{await browser.close()}
await fs.writeFile(out+'/results.json',JSON.stringify(errors,null,2));if(errors.length)process.exitCode=1;
