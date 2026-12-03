// Isolated appearance regression: preview all 24 theme/skin/font combinations,
// apply a nondefault choice, reload, preserve records, reset to defaults.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';
const dir='test-results/appearance-presets';await fs.mkdir(dir,{recursive:true});
const executablePath=[process.env.CHROME_PATH,chromium.executablePath(),'/usr/bin/chromium','/usr/bin/google-chrome'].find(x=>x&&existsSync(x));
const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const key='kona.legacy.v1.kona.display.v1',report=[];
try{
 for(const cfg of [{width:320,lang:'ko',theme:'light'},{width:390,lang:'en',theme:'dark'},{width:1024,lang:'en',theme:'light'}]){
  const row={...cfg,previews:0,pass:false,errors:[]};report.push(row);
  const ctx=await browser.newContext({viewport:{width:cfg.width,height:844},isMobile:cfg.width<600,hasTouch:cfg.width<600,locale:cfg.lang==='ko'?'ko-KR':'en-US',colorScheme:cfg.theme,timezoneId:'Pacific/Honolulu',serviceWorkers:'block',reducedMotion:'reduce'});
  const page=await ctx.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>row.errors.push(String(e)));
  const settings=page.locator('#kx-settings'),field=k=>settings.locator('[data-kona-setting="'+k+'"]');
  const open=async()=>{await page.locator('.app-settings-shortcut').click();await settings.waitFor({state:'visible'});await page.waitForFunction(()=>document.querySelector('#kx-settings').open)};
  const reload=async()=>{await page.waitForFunction(()=>typeof save==='function');await page.evaluate(()=>{document.getElementById('launchScreen')?.remove();const t=document.getElementById('tutorialModal');if(t){t.hidden=true;t.style.display='none'}})};
  const shot=async name=>page.screenshot({path:dir+'/'+cfg.width+'-'+cfg.theme+'-'+name+'.png',animations:'disabled',fullPage:true});
  try{
   await page.clock.setFixedTime(new Date('2026-12-02T08:42:00-10:00'));
   await page.goto('http://127.0.0.1:8080/legacy/',{waitUntil:'domcontentloaded'});
   const choose=page.locator(cfg.lang==='ko'?'#tutorialChooseKo':'#tutorialChooseEn');if(await choose.isVisible().catch(()=>false))await choose.click();const skip=page.locator('#welcomeSkip');if(await skip.isVisible().catch(()=>false))await skip.click();await reload();
   await page.evaluate(()=>{const d=day(date);d.headline='QA keep anchor';d.headlineCreatedAt='2026-12-02T18:42:00.000Z';d.quickCaptureEntries=[{id:'qa-notebook',title:'Keep',text:'QA keep notebook',notebook:true,createdAt:d.headlineCreatedAt,date,tags:[]}];if(!save())throw Error('fixture save failed');render()});
   const record=()=>page.evaluate(()=>JSON.stringify(db.days));
   const before=await record();
   await open();
   assert.equal(await field('skin').locator('option').count(),3);assert.equal(await field('font').locator('option').count(),4);
   const preview=settings.locator('.display-reading-preview');
   const fonts={pretendard:'Pretendard',system:'system-ui',batang:'Gowun Batang',gaegu:'Gaegu'};
   for(const theme of ['light','dark'])for(const skin of ['original','sand','mist'])for(const font of Object.keys(fonts)){
    await field('theme').selectOption(theme);await field('skin').selectOption(skin);await field('font').selectOption(font);
    const p=await preview.evaluate(el=>({theme:el.dataset.appearance,skin:el.dataset.skin,font:el.dataset.uiFont,family:getComputedStyle(el).fontFamily,background:getComputedStyle(el).backgroundColor}));
    assert.equal(p.theme,theme);assert.equal(p.skin,skin);assert.equal(p.font,font);assert.ok(p.family.includes(fonts[font]),JSON.stringify(p));assert.notEqual(p.background,'rgba(0, 0, 0, 0)');row.previews++;
   }
   assert.equal(await record(),before,'Preview altered records');
   await field('theme').selectOption(cfg.theme);await field('skin').selectOption('sand');await field('font').selectOption('batang');await shot('preview');
   await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.locator('#konaApplySettings').click()]);await reload();
   assert.equal(await page.evaluate(()=>document.documentElement.dataset.skin),'sand');
   assert.equal(await page.evaluate(()=>document.documentElement.dataset.uiFont),'batang');
   const saved=await page.evaluate(k=>JSON.parse(window.localStorage.getItem(k)),key);assert.equal(saved.skin,'sand');assert.equal(saved.font,'batang');
   assert.equal(await record(),before,'Apply altered records');
   await page.locator('.tabs [data-page="capture"]').click();assert.match(await page.locator('#dayHeadline').evaluate(el=>getComputedStyle(el).fontFamily),/Gowun Batang/);await shot('sand-batang');
   await page.reload({waitUntil:'domcontentloaded'});await reload();assert.equal(await page.evaluate(()=>document.documentElement.dataset.skin),'sand');assert.equal(await record(),before);
   await open();await settings.locator('.display-settings-reset').click();assert.equal(await field('skin').inputValue(),'original');assert.equal(await field('font').inputValue(),'pretendard');
   await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.locator('#konaApplySettings').click()]);await reload();assert.equal(await page.evaluate(()=>document.documentElement.dataset.skin),'original');assert.equal(await page.evaluate(()=>document.documentElement.dataset.uiFont),'pretendard');assert.equal(await record(),before);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2),true);assert.deepEqual(row.errors,[]);row.pass=true;
  }catch(e){row.error=e.stack||String(e);console.error('APPEARANCE_FAIL',cfg,row.error)}
  await ctx.close();
 }
}finally{await browser.close();await fs.writeFile(dir+'/report.json',JSON.stringify(report,null,2));console.log('APPEARANCE_RESULTS',JSON.stringify(report))}
if(report.some(x=>!x.pass))process.exitCode=1;
