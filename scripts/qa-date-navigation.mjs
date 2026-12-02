import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';

const executablePath=[process.env.CHROME_PATH,chromium.executablePath(),'/usr/bin/chromium'].find(path=>path&&existsSync(path));
const browser=await chromium.launch({executablePath,args:['--no-sandbox']});
const url=process.env.ONHARU_URL||'http://127.0.0.1:8080/legacy/';
const withFonts=process.env.ONHARU_TEST_WEBFONTS==='1';
const fontHosts=['fonts.googleapis.com','fonts.gstatic.com','cdn.jsdelivr.net'];
const configurations=[
 [320,'ko','dark','13.5'],[320,'en','light','19'],
 [375,'en','dark','19'],[390,'en','dark','13.5'],[390,'en','light','19'],[430,'ko','light','19'],
 [768,'en','dark','19'],[1024,'en','light','13.5'],
];
try{
 for(const [width,language,theme,size] of configurations){
  const context=await browser.newContext({viewport:{width,height:844},isMobile:width<=430,hasTouch:width<=430,
   colorScheme:theme,serviceWorkers:'block',timezoneId:'Pacific/Honolulu',locale:language==='ko'?'ko-KR':'en-US'});
  try{
   await context.addInitScript(({theme,size})=>{
    const prefs=JSON.stringify({theme,size,spacing:'compact',motion:true});
    localStorage.setItem('kona.legacy.v1.kona.display.v1',prefs);
    localStorage.setItem('kona.display.v1',prefs);
   },{theme,size});
   await context.route('**/*',route=>{
    const request=new URL(route.request().url());
    return request.origin===new URL(url).origin||withFonts&&fontHosts.includes(request.hostname)?route.continue():route.abort();
   });
   const page=await context.newPage(),errors=[];
   page.setDefaultTimeout(8000);
   page.on('pageerror',error=>errors.push(error.message));
   await page.clock.setFixedTime(new Date('2026-11-25T09:30:00-10:00'));
   await page.goto(url);
   await page.evaluate(()=>document.querySelector('#launchScreen')?.remove());
   await page.locator(language==='ko'?'#tutorialChooseKo':'#tutorialChooseEn').click();
   await page.locator('#welcomeSkip').click();
   await page.locator('.tabs [data-page=today]').click();
   if(withFonts){
    const weights=await page.evaluate(async()=>{
     const latin=await document.fonts.load('16px Pretendard','Wednesday');
     const korean=await document.fonts.load('16px Pretendard','온하루');
     return [latin.length,korean.length];
    });
    assert.ok(weights.every(count=>count>0),'Expected the actual CDN font in both scripts');
   }
   async function verifyHeader(expected){
    assert.equal(await page.locator('#datePicker').inputValue(),expected);
    const failures=await page.evaluate(()=>{
     const boxes=['#brandName','#relativeDay','#dateLabel','#prevDay','#nextDay','#todayChip','.app-settings-shortcut'].flatMap(selector=>{
      const element=document.querySelector(selector),rect=element.getBoundingClientRect();
      const visible=rect.width>1&&rect.height>1&&getComputedStyle(element).visibility==='visible';
      return visible?[{selector,rect,element}]:[];
     });
     const issues=[];
     const row=boxes.find(box=>box.selector==='#prevDay').rect;
     const brand=boxes.find(box=>box.selector==='#brandName').rect;
     const settings=boxes.find(box=>box.selector==='.app-settings-shortcut').rect;
     const dateGroup=document.querySelector('.datecontrol').getBoundingClientRect();
     const brandGap=dateGroup.left-brand.right,settingsGap=settings.left-dateGroup.right;
     if(Math.abs(brandGap-settingsGap)>2)issues.push('Date group is not centered between logo and settings');
     const date=boxes.find(box=>box.selector==='#dateLabel').rect;
     const next=boxes.find(box=>box.selector==='#nextDay').rect;
     const status=boxes.find(box=>box.selector==='#todayChip'||box.selector==='#relativeDay');
     if(row.right>date.left+.1||date.right>next.left+.1)issues.push('Date must sit between previous and next');
     if(!status||status.rect.left<next.right-.1||Math.abs(status.rect.width-44)>1)issues.push('Status/return action must share the trailing 44px slot');
     const centerY=(row.top+row.bottom)/2;
     const mark=document.querySelector('.brand-mark');
     if(!mark?.complete||mark.naturalWidth!==384||mark.getBoundingClientRect().width<64)issues.push('Brand mark missing');
     if(mark&&mark.getBoundingClientRect().right>document.querySelector('#brandName').getBoundingClientRect().right+.1)issues.push('Brand mark clipped');
     for(const {selector,rect,element} of boxes){
      if(Math.abs((rect.top+rect.bottom)/2-centerY)>2)issues.push(selector+' is on a different row');
      if(rect.left<0||rect.right>innerWidth+.1)issues.push(selector+' clipped');
      if(!['#prevDay','#nextDay','.app-settings-shortcut'].includes(selector))continue;
      if(rect.width<44||rect.height<44)issues.push(selector+' below 44px');
      for(const x of [rect.left+4,(rect.left+rect.right)/2,rect.right-4]){
       if(!element.contains(document.elementFromPoint(x,(rect.top+rect.bottom)/2)))issues.push(selector+' occluded');
      }
     }
     const today=boxes.find(box=>box.selector==='#todayChip');
     if(today){
      const labelRange=document.createRange();
      labelRange.selectNodeContents(today.element);
      const textBox=labelRange.getBoundingClientRect();
      if(labelRange.getClientRects().length!==1)issues.push('Today label wraps');
      if(textBox.left<today.rect.left||textBox.right>today.rect.right)issues.push('Today label clipped');
     }
     const label=document.querySelector('#dateLabel');
     if(label.scrollWidth>label.clientWidth+1)issues.push('Date label clipped');
     for(let i=0;i<boxes.length;i++)for(const b of boxes.slice(i+1)){
      const a=boxes[i];
      if(a.rect.left<b.rect.right&&a.rect.right>b.rect.left&&a.rect.top<b.rect.bottom&&a.rect.bottom>b.rect.top){
       issues.push(a.selector+' overlaps '+b.selector);
      }
     }
     if(document.documentElement.scrollWidth>innerWidth)issues.push('Horizontal overflow');
     return issues;
    });
    assert.deepEqual(failures,[],`${width}px ${language} ${theme} ${size} ${expected}`);
   }
   await verifyHeader('2026-11-25');
   await page.locator('#prevDay').click();
   await verifyHeader('2026-11-24');
   await page.locator('#nextDay').focus();
   await page.keyboard.press('Enter');
   await verifyHeader('2026-11-25');
   await page.locator('#nextDay').click();
   await verifyHeader('2026-11-26');
   await page.locator('#todayChip').click();
   await verifyHeader('2026-11-25');
   if(width===320&&language==='en'){
    for(const tab of ['capture','records','today']){
     await page.locator(`.tabs [data-page=${tab}]`).click();
     await verifyHeader('2026-11-25');
    }
   }
   if(width===390&&theme==='dark'){
    await page.locator('#brandName').click();
    await page.locator('#brandInput').fill('My renamed app');
    await page.locator('#brandForm button[type=submit]').click();
    assert.equal(await page.locator('#brandLabel').textContent(),'My renamed app');
    await page.reload();
    await page.locator('#launchScreen').waitFor({state:'hidden'});
    assert.equal(await page.locator('#brandLabel').textContent(),'My renamed app');
    await verifyHeader('2026-11-25');
   }
   if(process.env.ONHARU_HEADER_SCREENSHOTS){
    await page.locator('#nextDay').click();
    await page.locator('header.pagehead').screenshot({path:`${process.env.ONHARU_HEADER_SCREENSHOTS}/${width}-${language}-${theme}-${size}.png`});
   }
   assert.deepEqual(errors,[]);
   console.log(`PASS ${width}px ${language} ${theme} ${size} · single row, brand mark, targets, previous/next/today, keyboard`);
  }finally{await context.close();}
 }
}finally{await browser.close();}
