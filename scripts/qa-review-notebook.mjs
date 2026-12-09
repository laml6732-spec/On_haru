// Isolated browser regression for Review anchor timestamps and date-free notebook.
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
const dir='test-results/review-notebook';
await fs.mkdir(dir,{recursive:true});
const executablePath=[process.env.CHROME_PATH,chromium.executablePath(),'/usr/bin/chromium','/usr/bin/google-chrome'].find(x=>x&&existsSync(x));
const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const report=[];
try{
 for(const cfg of [{width:320,theme:'light',lang:'ko'},{width:390,theme:'dark',lang:'en'},{width:1024,theme:'light',lang:'en'}]){
  const row={...cfg,pass:false,errors:[]};report.push(row);
  const ctx=await browser.newContext({viewport:{width:cfg.width,height:844},isMobile:cfg.width<600,hasTouch:cfg.width<600,locale:cfg.lang==='ko'?'ko-KR':'en-US',colorScheme:cfg.theme,timezoneId:'Pacific/Honolulu',serviceWorkers:'block',acceptDownloads:true,reducedMotion:'reduce'});
  await ctx.addInitScript(()=>localStorage.setItem('onharu.writeWidgets.v1',JSON.stringify({masks:{capture:7,anchor:7}})));
  const page=await ctx.newPage();page.setDefaultTimeout(8000);page.on('pageerror',e=>row.errors.push(String(e)));
  const review=async()=>{await page.locator('.tabs [data-page="records"]').click();await page.locator('#rev-reflect').click()};
  const archive=async()=>{await page.locator('.tabs [data-page="records"]').click();await page.locator('#rev-archive').click()};
  const notebook=async()=>{await page.locator('.tabs [data-page="records"]').click();await page.locator('#rev-notebook').click();assert.equal(await page.locator('#rev-notebook').getAttribute('aria-pressed'),'true');assert.equal(await page.locator('#archive-search').isVisible(),false);assert.equal(await page.locator('#new-reflect-page').isVisible(),false);await page.locator('#new-notebook-page').waitFor({state:'visible'});};
  const shot=async name=>page.screenshot({path:dir+'/'+cfg.width+'-'+cfg.theme+'-'+name+'.png',animations:'disabled',fullPage:true});
  try{
   await page.clock.setFixedTime(new Date('2026-12-02T08:42:00-10:00'));
   await page.goto('http://127.0.0.1:8080/legacy/',{waitUntil:'domcontentloaded'});
   const choose=page.locator(cfg.lang==='ko'?'#tutorialChooseKo':'#tutorialChooseEn');if(await choose.isVisible().catch(()=>false))await choose.click();
   const skip=page.locator('#welcomeSkip');if(await skip.isVisible().catch(()=>false))await skip.click();
   await page.evaluate(theme=>{document.getElementById('launchScreen')?.remove();const t=document.getElementById('tutorialModal');if(t){t.hidden=true;t.style.display='none'}document.documentElement.dataset.appearance=theme;document.documentElement.style.colorScheme=theme;date='2026-12-02';day(date).headline='Legacy anchor';delete day(date).headlineCreatedAt;save();render()},cfg.theme);
   await review();assert.equal(await page.locator('.rv-anchor-time').count(),0,'Legacy anchor must not have a timestamp');
   await page.locator('.tabs [data-page="capture"]').click();
   const anchor=page.locator('#dayHeadline');await anchor.fill('');await anchor.fill('QA anchor first');
   const first=await page.evaluate(()=>day(date).headlineCreatedAt);assert.equal(first,'2026-12-02T18:42:00.000Z');
   await page.clock.setFixedTime(new Date('2026-12-02T09:15:00-10:00'));await anchor.fill('QA anchor edited');
   assert.equal(await page.evaluate(()=>day(date).headlineCreatedAt),first);
   await review();assert.equal(await page.locator('.rv-anchor-time').getAttribute('datetime'),first);
   assert.match(await page.locator('.rv-anchor-time').innerText(),/^\d{2}:\d{2}$/);
   assert.match(await page.locator('.rv-anchor-date').innerText(),cfg.lang==='ko'?/\(수\)/:/\(Wed\)/);
   await shot('anchor');
   await archive();assert.equal(await page.locator('#new-notebook-page').isVisible(),false);await notebook();
   const section=page.locator('#notebookSection');await section.waitFor({state:'visible'});
   const add=section.locator('.notebook-add'),modal=page.locator('#konaActionInputModal'),field=page.locator('#konaActionInputField'),titleField=page.locator('#konaInputNoteTitle');
   await add.click();await modal.waitFor({state:'visible'});await field.fill('QA independent note');const tag=modal.locator('.notebook-tag-editor .kona-tag-chip').first();const tagId=await tag.getAttribute('data-tag');await tag.click();assert.equal(await tag.getAttribute('aria-pressed'),'true');
   assert.equal(await page.evaluate(()=>Object.values(db.days).flatMap(v=>v.quickCaptureEntries||[]).filter(q=>q.notebook===true).length),0);assert.deepEqual(await page.evaluate(()=>db.notebookDrafts?.new?.tags),[tagId]);
   await page.locator('#konaInputCancel').click();await page.reload({waitUntil:'domcontentloaded'});await notebook();await add.click();assert.equal(await field.inputValue(),'QA independent note');assert.equal(await tag.getAttribute('aria-pressed'),'true');await page.locator('#konaInputSubmit').click();await modal.waitFor({state:'hidden'});
   assert.equal(await section.locator('.notebook-row').count(),1);assert.equal(await section.locator('.notebook-tag').count(),1);assert.deepEqual(await page.evaluate(()=>Object.values(db.days).flatMap(v=>v.quickCaptureEntries||[]).find(q=>q.notebook===true)?.tags),[tagId]);assert.equal(await page.evaluate(()=>db.notebookDrafts?.new??null),null);
   await archive();assert.equal(await page.locator('#new-notebook-page').isVisible(),false);assert.equal(await page.locator('#archive-search-results').getByText('QA independent note',{exact:true}).count(),0,'Notebook must not duplicate in dated archive results');await notebook();
   const label=(ko,en)=>cfg.lang==='ko'?ko:en;
   const edit=()=>section.locator('.notebook-edit-target').click();
   const chooseOption=async(ko,en)=>{await section.locator('.notebook-menu').click();await page.locator('#choiceList').getByRole('button',{name:label(ko,en),exact:true}).click()};
   assert.equal(await section.locator('.notebook-actions').count(),0);
   assert.equal(await section.locator('.notebook-menu').count(),1);
   await edit();assert.equal(await modal.locator('.notebook-tag-editor .kona-tag-chip').first().getAttribute('aria-pressed'),'true');assert.equal(await titleField.inputValue(),'');assert.equal(await field.inputValue(),'QA independent note');await titleField.fill('QA title');await field.fill('QA edited note');await page.locator('#konaInputSubmit').click();await modal.waitFor({state:'hidden'});
   assert.equal(await section.locator('.notebook-row strong').innerText(),'QA title');
   assert.equal(await section.locator('.notebook-title-line').evaluate(n=>n.firstElementChild.classList.contains('notebook-tags')),true,'Tags must precede title');
   const view=async(ko,en)=>{await section.locator('.notebook-view').click();await page.locator('#choiceList').getByRole('button',{name:label(ko,en),exact:true}).click()};
   assert.equal(await section.getAttribute('data-note-view'),'five');
   assert.equal(await section.locator('.notebook-preview').evaluate(n=>getComputedStyle(n).webkitLineClamp),'4');
   await view('제목만','Title only');assert.equal(await section.getAttribute('data-note-view'),'title');assert.equal(await section.locator('.notebook-preview').count(),0);
   await page.reload({waitUntil:'domcontentloaded'});await notebook();assert.equal(await section.getAttribute('data-note-view'),'title');
   await view('전체 보기','Full view');assert.equal(await section.locator('.notebook-preview').innerText(),'QA edited note');assert.equal(await section.locator('.notebook-preview').evaluate(n=>getComputedStyle(n).webkitLineClamp),'none');
   await view('5줄 보기','5 lines');assert.equal(await section.getAttribute('data-note-view'),'five');
   await chooseOption('수정','Edit');assert.equal(await titleField.inputValue(),'QA title');assert.equal(await field.inputValue(),'QA edited note');await shot('editor');await page.locator('#konaInputCancel').click();
   assert.equal(await section.locator('.notebook-preview').innerText(),'QA edited note');
   const search=section.locator('input[type="search"]');await search.fill('no match');assert.equal(await section.locator('.notebook-row').count(),0);await search.fill('QA title');assert.equal(await section.locator('.notebook-row').count(),1);await search.fill('');
   await shot('notebook');
   // Real write-denial path, not a mock of the app's mutation functions.
   const key='kona.legacy.v1.dayframe';
   let stored,before;const snapshot=async()=>{stored=await page.evaluate(k=>window.localStorage.getItem(k),key);before=await page.evaluate(()=>JSON.stringify(db))};
   const deny=()=>page.evaluate(k=>{window.__qaOriginalSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(n,v){if(n===k)throw new DOMException('Synthetic quota failure','QuotaExceededError');return window.__qaOriginalSetItem.call(this,n,v)}},key);
   const allow=()=>page.evaluate(()=>{if(window.__qaOriginalSetItem){Storage.prototype.setItem=window.__qaOriginalSetItem;delete window.__qaOriginalSetItem}});
   const unchanged=async()=>{assert.equal(await page.evaluate(k=>window.localStorage.getItem(k),key),stored,'Failed save changed disk');assert.equal(await page.evaluate(()=>JSON.stringify(db)),before,'Failed save changed in-memory data')};
   await add.click();await field.fill('QA failed new note');await snapshot();await deny();
   try{
    await field.fill('QA autosave denied');assert.equal(await modal.locator('.notebook-draft-actions [data-failed="true"]').count(),1);
    await page.locator('#konaInputCancel').click();assert.equal(await modal.isVisible(),true,'Failed draft must not silently close');
    assert.equal(await field.inputValue(),'QA autosave denied');await unchanged();
    await field.fill('QA failed new note');
   }finally{await allow()}
   await deny();
   try{await page.locator('#konaInputSubmit').click();assert.equal(await modal.isVisible(),true);assert.equal(await field.inputValue(),'QA failed new note');await unchanged()}finally{await allow()}
   await page.locator('#konaInputCancel').click();
   await edit();await titleField.fill('QA failed title');await field.fill('QA failed edit');await snapshot();await deny();
   try{await page.locator('#konaInputSubmit').click();assert.equal(await modal.isVisible(),true);assert.equal(await field.inputValue(),'QA failed edit');assert.equal(await titleField.inputValue(),'QA failed title');await unchanged()}finally{await allow()}
   await page.locator('#konaInputCancel').click();
   await edit();assert.equal(await field.inputValue(),'QA failed edit');assert.equal(await titleField.inputValue(),'QA failed title');await page.locator('.notebook-draft-discard').click();await page.locator('dialog[open] .onharu-dialog-accept').click();await modal.waitFor({state:'hidden'});assert.equal(await page.evaluate(()=>db.notebookDrafts?.['note:'+Object.values(db.days).flatMap(v=>v.quickCaptureEntries||[]).find(q=>q.notebook===true)?.id]??null),null);assert.equal(await section.locator('.notebook-preview').innerText(),'QA edited note');
   await chooseOption('삭제','Delete');await snapshot();await deny();
   try{await page.locator('dialog[open] .onharu-dialog-accept').click();await page.waitForFunction(()=>!document.querySelector('dialog[open]'));await unchanged();assert.equal(await section.locator('.notebook-preview').innerText(),'QA edited note')}finally{await allow()}
   await page.locator('.tabs [data-page="capture"]').click();
   await snapshot();await deny();
   try{await anchor.fill('QA failed anchor');assert.equal(await anchor.inputValue(),'QA failed anchor');await unchanged()}finally{await allow()}
   // Replace unsaved text with the previously saved value before leaving.
   await anchor.fill('QA anchor edited');await notebook();
   assert.equal(await page.evaluate(()=>day(date).headlineCreatedAt),first);
   const backupEvent=page.waitForEvent('download');
   await page.evaluate(()=>backupJson());
   const backup=await backupEvent,backupPath=await backup.path();
   const backupRaw=await fs.readFile(backupPath,'utf8'),backupData=JSON.parse(backupRaw);
   assert.equal(backupData.days['2026-12-02'].headlineCreatedAt,first);assert.equal(backupData.notebookDrafts.new.text,'QA failed new note');
   assert.equal(backupData.days['2026-12-02'].quickCaptureEntries.filter(q=>q.notebook===true)[0].text,'QA edited note');assert.deepEqual(backupData.days['2026-12-02'].quickCaptureEntries.filter(q=>q.notebook===true)[0].tags,[tagId]);
   row.quotaRollback=true;row.backupExport=true;
   await add.click();await titleField.fill('cancelled title');await field.fill('cancelled');await page.locator('#konaInputCancel').click();assert.equal(await section.locator('.notebook-row').count(),1);
   await review();assert.equal(await page.locator('#new-reflect-page').getByText('QA edited note',{exact:true}).count(),0,'Notebook note must not appear in dated review');assert.equal(await page.locator('#notebookSection').isVisible(),false,'Notebook must be hidden on daily review');
   await page.reload({waitUntil:'domcontentloaded'});await review();assert.equal(await page.locator('.rv-anchor-time').getAttribute('datetime'),first);
   await notebook();
   assert.equal(await section.locator('.notebook-preview').innerText(),'QA edited note');
   await chooseOption('삭제','Delete');await page.locator('dialog[open] .onharu-dialog-cancel').click();assert.equal(await section.locator('.notebook-row').count(),1);
   await chooseOption('삭제','Delete');await page.locator('dialog[open] .onharu-dialog-accept').click();assert.equal(await section.locator('.notebook-row').count(),0);
   assert.equal(await page.evaluate(()=>Object.values(db.days).flatMap(v=>v.quickCaptureEntries||[]).filter(q=>q.notebook===true).length),0);
   // Restore the real JSON downloaded above, through the app's own FileReader
   // and confirmation flow. Cancellation must leave the deleted note deleted.
   const restore=()=>page.evaluate(raw=>restoreJson(new File([raw],'qa-backup.json',{type:'application/json'})),backupRaw);
   await restore();await page.locator('dialog[open] .onharu-dialog-cancel').click();
   assert.equal(await page.evaluate(()=>Object.values(db.days).flatMap(v=>v.quickCaptureEntries||[]).filter(q=>q.notebook===true).length),0);
   await restore();await page.locator('dialog[open] .onharu-dialog-accept').click();
   await page.waitForFunction(()=>Object.values(db.days).flatMap(v=>v.quickCaptureEntries||[]).filter(q=>q.notebook===true).length===1);
   assert.equal(await page.evaluate(()=>Object.values(db.days).flatMap(v=>v.quickCaptureEntries||[]).find(q=>q.notebook===true)?.text),'QA edited note');
   assert.equal(await page.evaluate(()=>day('2026-12-02').headlineCreatedAt),first);
   await page.reload({waitUntil:'domcontentloaded'});await notebook();
   assert.equal(await page.evaluate(()=>Object.values(db.days).flatMap(v=>v.quickCaptureEntries||[]).find(q=>q.notebook===true)?.text),'QA edited note');
   assert.equal(await page.evaluate(()=>day('2026-12-02').headlineCreatedAt),first);
   row.backupRestore=true;
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2),true);
   assert.deepEqual(row.errors,[]);row.pass=true;
  }catch(e){row.error=String(e);row.stack=e.stack;console.error('REVIEW_NOTEBOOK_FAIL',cfg,e.stack||row.error)}
  await ctx.close();
 }
}finally{await browser.close();await fs.writeFile(dir+'/report.json',JSON.stringify(report,null,2));console.log('REVIEW_NOTEBOOK_RESULTS',JSON.stringify(report))}
if(report.some(x=>!x.pass))process.exitCode=1;
