// Task deletion regression: isolated browser contexts, synthetic data only.
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
const dir='test-results/task-delete-scope';
await fs.mkdir(dir,{recursive:true});
const executablePath=[process.env.CHROME_PATH,chromium.executablePath(),'/usr/bin/chromium','/usr/bin/google-chrome'].find(x=>x&&existsSync(x));
const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const report=[];
try{
 for(const cfg of [{width:320,theme:'light',lang:'ko'},{width:390,theme:'dark',lang:'en'},{width:1024,theme:'light',lang:'en'}]){
  const row={...cfg,pass:false,errors:[]};report.push(row);
  const ctx=await browser.newContext({viewport:{width:cfg.width,height:844},isMobile:cfg.width<600,hasTouch:cfg.width<600,locale:cfg.lang==='ko'?'ko-KR':'en-US',colorScheme:cfg.theme,timezoneId:'Pacific/Honolulu',serviceWorkers:'block',reducedMotion:'reduce'});
  const page=await ctx.newPage();page.setDefaultTimeout(8000);page.on('pageerror',e=>row.errors.push(String(e)));
  try{
   await page.clock.setFixedTime(new Date('2026-12-02T10:15:00-10:00'));
   await page.goto(process.env.ONHARU_URL||'http://127.0.0.1:8080/legacy/',{waitUntil:'domcontentloaded'});
   const choose=page.locator(cfg.lang==='ko'?'#tutorialChooseKo':'#tutorialChooseEn');
   if(await choose.isVisible().catch(()=>false))await choose.click();
   const skip=page.locator('#welcomeSkip');if(await skip.isVisible().catch(()=>false))await skip.click();
   await page.evaluate(theme=>{
    document.getElementById('launchScreen')?.remove();
    const tutorial=document.getElementById('tutorialModal');if(tutorial){tutorial.hidden=true;tutorial.style.display='none'}
    document.documentElement.dataset.appearance=theme;document.documentElement.style.colorScheme=theme;
    db.tasks=['daily','weekly','none','cancel','whole'].map(id=>({id:'qa-'+id,title:'QA '+id,kind:'task',repeat:id==='weekly'?'weekly':id==='none'?'none':'daily',days:[3],since:'2026-11-25',until:'',due:'',important:true}));
    db.checks={'qa-daily|2026-12-01':{date:'2026-12-01'},'qa-weekly|2026-11-25':{date:'2026-11-25'}};
    db.skip={};date='2026-12-02';if(!save())throw Error('fixture save failed');render();
   },cfg.theme);
   const editor=page.locator('#taskFormModal'),remove=page.locator('#taskDelete'),choices=page.locator('#choiceModal');
   const select=async(id,d='2026-12-02')=>{await page.evaluate(({id,d})=>{date=d;beginEditTask(db.tasks.find(t=>t.id==='qa-'+id))},{id,d});await editor.waitFor({state:'visible'});await remove.waitFor({state:'visible'})};
   const pick=async(ko,en)=>{await choices.getByRole('button',{name:cfg.lang==='ko'?ko:en,exact:false}).click()};
   const confirm=async yes=>{
    const dialog=page.locator('dialog[open]');
    assert.equal(await dialog.locator('.onharu-dialog-accept').textContent(),cfg.lang==='ko'?'삭제':'Delete');
    await dialog.locator(yes?'.onharu-dialog-accept':'.onharu-dialog-cancel').click();
   };
   const due=(id,d)=>page.evaluate(({id,d})=>itemsDue(d).some(t=>t.id==='qa-'+id),{id,d});
   const shot=async name=>{await page.screenshot({path:dir+'/'+cfg.width+'-'+cfg.theme+'-'+cfg.lang+'-'+name+'.png',animations:'disabled'})};
   await page.evaluate(()=>{clearTaskForm();openSheet('taskFormModal')});await editor.waitFor({state:'visible'});assert.equal(await remove.isVisible(),false);await page.evaluate(()=>closeSheet('taskFormModal'));
   await select('daily');await shot('editor');await remove.click();await choices.waitFor({state:'visible'});await shot('scope');await pick('오늘만 삭제','Delete today only');await editor.waitFor({state:'hidden'});
   assert.equal(await due('daily','2026-12-01'),true);assert.equal(await due('daily','2026-12-02'),false);assert.equal(await due('daily','2026-12-03'),true);
   await select('weekly');await remove.click();await pick('오늘부터 삭제','Delete from today onward');await editor.waitFor({state:'hidden'});
   assert.equal(await due('weekly','2026-11-25'),true);assert.equal(await due('weekly','2026-12-02'),false);assert.equal(await due('weekly','2026-12-09'),false);
   await select('cancel');await remove.click();await pick('취소','Cancel');await choices.waitFor({state:'hidden'});assert.equal(await editor.isVisible(),true);assert.equal(await due('cancel','2026-12-02'),true);await page.evaluate(()=>closeSheet('taskFormModal'));
   await select('none');await remove.click();await confirm(false);assert.equal(await editor.isVisible(),true);assert.equal(await due('none','2026-12-02'),true);
   await remove.click();await confirm(true);await editor.waitFor({state:'hidden'});assert.equal(await due('none','2026-12-02'),false);
   await select('whole');await remove.click();await pick('반복 할 일 전체 삭제','Delete entire recurring task');await confirm(false);assert.equal(await due('whole','2026-12-02'),true);
   await remove.click();await pick('반복 할 일 전체 삭제','Delete entire recurring task');await confirm(true);await editor.waitFor({state:'hidden'});assert.equal(await due('whole','2026-11-25'),false);
   await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>typeof itemsDue==='function');
   assert.equal(await due('daily','2026-12-02'),false);assert.equal(await due('daily','2026-12-03'),true);assert.equal(await due('weekly','2026-12-09'),false);
   assert.equal(await page.evaluate(()=>Boolean(db.checks['qa-daily|2026-12-01']&&db.checks['qa-weekly|2026-11-25'])),true);
   assert.deepEqual(row.errors,[]);row.pass=true;
  }catch(e){row.error=String(e);console.error('TASK_DELETE_FAIL',cfg,row.error)}
  await ctx.close();
 }
}finally{await browser.close();await fs.writeFile(dir+'/report.json',JSON.stringify(report,null,2));console.log('TASK_DELETE_RESULTS',JSON.stringify(report));}
if(report.some(x=>!x.pass))process.exitCode=1;
