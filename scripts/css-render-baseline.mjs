// Read-only rendered CSS baseline. Local server and isolated fake records only.
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';
const pairedPath=process.env.ONHARU_INPLACE_BASELINE;
const paired=Boolean(pairedPath);
const output=process.env.ONHARU_ARTIFACTS||'test-results/css-render-baseline';
const dir=paired?output+'/before':output;
const mainCssPath='public/legacy/app.7cb1b71d4eb6.css';
const baseCss=paired?await fs.readFile(pairedPath,'utf8'):null;
const candidateCss=paired?await fs.readFile(mainCssPath,'utf8'):null;
const extraResults={after:[],control:[]};
const url=process.env.ONHARU_URL||'http://127.0.0.1:8080/legacy/';
if(!['127.0.0.1','localhost'].includes(new URL(url).hostname))throw Error('Use a local test server only');
const widths=process.env.ONHARU_WIDTH?[Number(process.env.ONHARU_WIDTH)]:[320,360,390,430,768,1024];
await fs.mkdir(dir,{recursive:true});
if(paired)for(const side of Object.keys(extraResults))await fs.mkdir(output+'/'+side,{recursive:true});
const executablePath=[process.env.CHROME_PATH,chromium.executablePath(),'/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>p&&existsSync(p));
// Give every comparison side the same raster path without reusing pixels
// retained from an earlier paint. Keep the exact screenshot comparisons.
const args=['--no-sandbox','--disable-dev-shm-usage','--disable-partial-raster'];
const browser=await chromium.launch({headless:true,executablePath,args});
console.log(JSON.stringify({chromium:browser.version(),args}));
const targets={
 capture:['#konaCarryToday','#qc-v2','#qc-note-title','#qc-text','.kona-capture-tag-row','.kona-tag-tray-toggle','#sm-write-cue','.capture-tasks','.capture-recent','.capture-recent-note'],
 today:['#page-today','#quickAddEvent','#quickAddTask','#pinRow','#kx-summary'],
 checkin:['#page-checkin','#morningPrayerPrompt','#checkFeelingSummary'],
 focus:['#page-focus','#focusTarget','#focusDurations','#focusStart','.focus-clock-area'],
 records:['#page-records','#new-reflect-page','#archive-search','.rv-daily-book-card'],
 settings:['#kx-settings','.settings-panel-body','.display-settings','#konaApplySettings']
};
const results=[];
try{
 for(const width of widths)for(const theme of ['light','dark'])for(const language of ['en','ko'])for(const size of ['13.5','19']){
 const name=[width,theme,language,size].join('-');
 const context=await browser.newContext({viewport:{width,height:844},isMobile:width<600,hasTouch:width<600,deviceScaleFactor:1,locale:language==='ko'?'ko-KR':'en-US',colorScheme:theme,timezoneId:'Pacific/Honolulu',serviceWorkers:'block',reducedMotion:'reduce'});
 const row={name,width,theme,language,size,screens:{},errors:[],checks:[]};results.push(row);
 const sideRows={};
 if(paired)for(const side of Object.keys(extraResults)){
  const sideRow={name,width,theme,language,size,screens:{},errors:row.errors,checks:[]};
  sideRows[side]=sideRow;extraResults[side].push(sideRow);
 }
 const page=await context.newPage();page.setDefaultTimeout(12000);
 // Do not send metrics, font requests, or any app traffic to real services.
 await context.route('**/*',r=>{
  const requestUrl=new URL(r.request().url());
  if(requestUrl.origin!==new URL(url).origin)return r.abort();
  if(paired&&requestUrl.pathname.endsWith('/app.7cb1b71d4eb6.css'))return r.fulfill({status:200,contentType:'text/css; charset=utf-8',body:baseCss});
  return r.continue();
 });
 page.on('pageerror',e=>row.errors.push(String(e)));
 const prefs={theme,size,spacing:'compact',motion:true};
 await context.addInitScript(({prefs})=>{let seed=123456789;Math.random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296};if(!localStorage.getItem('kona.legacy.v1.kona.display.v1'))localStorage.setItem('kona.legacy.v1.kona.display.v1',JSON.stringify(prefs));if(!localStorage.getItem('kona.display.v1'))localStorage.setItem('kona.display.v1',JSON.stringify(prefs));},{prefs});
 const cdp=await context.newCDPSession(page),sheets=new Map();
 cdp.on('CSS.styleSheetAdded',({header})=>sheets.set(header.styleSheetId,header));
 cdp.on('CSS.styleSheetRemoved',({styleSheetId})=>sheets.delete(styleSheetId));
 try{
 await page.clock.setFixedTime(new Date('2026-11-25T09:30:00-10:00'));
 await cdp.send('DOM.enable');await cdp.send('CSS.enable');
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.locator('.tabs [data-page="capture"]').waitFor({state:'attached'});
 await page.evaluate(()=>document.querySelector('#launchScreen')?.remove());
 await page.locator(language==='ko'?'#tutorialChooseKo':'#tutorialChooseEn').click();
 await page.locator('#welcomeSkip').click();
 await page.locator('.tabs [data-page="capture"]').click();
 await page.locator('#qc-text').fill('QA baseline sample — 테스트 기록');
 await page.locator('#qc-submit').click();
 await page.locator('.capture-recent-body').first().waitFor({state:'visible'});
 row.checks.push({name:'sample saved',ok:(await page.locator('.capture-recent-body').first().innerText()).includes('QA baseline sample')});
 row.appearance=await page.evaluate(()=>({theme:document.documentElement.dataset.appearance,enlarged:document.documentElement.dataset.uiEnlarged,scale:getComputedStyle(document.documentElement).getPropertyValue('--kona-ui-scale'),lang:document.documentElement.lang,release:document.querySelector('meta[name=kona-release]')?.content}));
 row.checks.push({name:'theme and scale match',ok:row.appearance.theme===theme&&Math.abs(Number(row.appearance.scale)-Number(size)/13.5)<.01});
 row.checks.push({name:'language matches',ok:row.appearance.lang.toLowerCase().startsWith(language)});
 if(paired)for(const side of Object.keys(sideRows)){sideRows[side].appearance=row.appearance;sideRows[side].checks=[...row.checks];}
 async function capture(tab,captureRow=row,captureDir=dir){
  // The saved-message toast expires after 1.8s. Capture a comparable settled UI,
  // rather than treating a transient confirmation as a CSS difference.
  await page.waitForFunction(()=>!document.querySelector('#toast.show'));
  await page.evaluate(async()=>{document.activeElement?.blur();await document.fonts.ready;window.scrollTo(0,0);});
  await page.mouse.move(0,0);
  // Allow delayed tab repaint, image decoding and input feedback to settle.
  await page.waitForTimeout(700);
  await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].filter(i=>i.complete&&i.naturalWidth).map(i=>i.decode().catch(()=>{})));});
  // Compare multiple captures of the same state; do not silently accept unstable images.
  let previous=await page.screenshot({animations:'disabled',caret:'hide'});
  let stable=false;
  for(let retry=0;retry<4;retry++){
   await page.waitForTimeout(120);
   const next=await page.screenshot({animations:'disabled',caret:'hide'});
   if(previous.equals(next)){stable=true;break}previous=next;
  }
  captureRow.checks.push({name:tab+' stable screenshot',ok:stable});
  const file=name+'-'+tab+'.png';
  await fs.writeFile(captureDir+'/'+file,previous);
  const selectors=[...targets[tab.split('-')[0]],'header.pagehead','.brand-name','#dock .tabs'];
  const geometry=await page.evaluate(sel=>({viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth,items:sel.map(selector=>{let e=document.querySelector(selector);if(!e)return {selector,missing:true};let r=e.getBoundingClientRect(),s=getComputedStyle(e);return {selector,visible:!!(r.width&&r.height),x:r.x,y:r.y,w:r.width,h:r.height,styles:Object.fromEntries(['display','position','box-sizing','padding-left','padding-right','margin-top','margin-bottom','gap','align-items','font-family','font-size','line-height','color','background-color','border-color','border-radius','grid-template-columns'].map(p=>[p,s.getPropertyValue(p)]))}})}),selectors);
  // Compare resolved custom properties at all sampled visible nodes, including scoped theme tokens.
  const tokens=await page.evaluate(sel=>{
   const nodes=[[':root',document.documentElement],['body',document.body],['.app',document.querySelector('.app')],...sel.map(s=>[s,document.querySelector(s)])];
   return Object.fromEntries(nodes.filter(([,e])=>e&&(e===document.documentElement||e===document.body||e.getClientRects().length)).map(([s,e])=>{
    const style=getComputedStyle(e);
    return [s,Object.fromEntries(Array.from(style).filter(p=>p.startsWith('--')).sort().map(p=>[p,style.getPropertyValue(p).trim()]))];
   }));
  },selectors);
  const matched={};
  for(const target of geometry.items.filter(x=>x.visible)){
   for(let retry=0;retry<3;retry++)try{
    const doc=await cdp.send('DOM.getDocument',{depth:0});
    const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:doc.root.nodeId,selector:target.selector});if(!nodeId)throw Error('Node not found during CSS inspection');
    const {matchedCSSRules=[],inlineStyle,attributesStyle,inherited=[]}=await cdp.send('CSS.getMatchedStylesForNode',{nodeId});
    const compact=({rule,matchingSelectors})=>({source:sheets.get(rule.styleSheetId)?.sourceURL||'inline/UA',selector:rule.selectorList.text,matchingSelectors,line:rule.style.range?.startLine,origin:rule.origin,media:rule.media?.map(x=>x.text),properties:rule.style.cssProperties.filter(p=>p.parsedOk!==false&&!p.disabled&&p.range).map(p=>({name:p.name,value:p.value,important:!!p.important}))});
    matched[target.selector]={inlineStyle:inlineStyle?.cssText,attributesStyle:attributesStyle?.cssText,rules:matchedCSSRules.map(compact),inherited:inherited.map(x=>({inlineStyle:x.inlineStyle?.cssText,rules:x.matchedCSSRules?.map(compact)}))};
    break;
   }catch(e){if(retry===2){matched[target.selector]={error:String(e)};captureRow.errors.push('CSS inspection '+target.selector+': '+String(e))}else await page.waitForTimeout(100);}
  }
  await fs.writeFile(captureDir+'/'+name+'-'+tab+'.json',JSON.stringify({geometry,tokens,matched},null,2));
  captureRow.screens[tab]={file,geometry:geometry.items,tokens};
  captureRow.checks.push({name:tab+' no horizontal overflow',ok:geometry.scrollWidth<=geometry.viewport+2});
 }
 async function captureState(tab){
  await capture(tab);
  if(!paired)return;
  // CDP can retain more than one registration for a URL. Resolve the owner
  // of the live stylesheet link in this document before editing any sheet.
  const {root:{nodeId:documentId}}=await cdp.send('DOM.getDocument',{depth:0});
  const {nodeIds:owners}=await cdp.send('DOM.querySelectorAll',{
   nodeId:documentId,selector:'link[rel="stylesheet"][href*="app.7cb1b71d4eb6.css"]'
  });
  if(owners.length!==1)throw Error('Expected exactly one main stylesheet link; got '+owners.length);
  const {node:{backendNodeId}}=await cdp.send('DOM.describeNode',{nodeId:owners[0]});
  const matches=[...sheets.values()].filter(h=>h.ownerNode===backendNodeId&&!h.disabled&&!h.loadingFailed);
  if(matches.length!==1)throw Error('Expected exactly one live main stylesheet; got '+matches.length);
  const styleSheetId=matches[0].styleSheetId;
  const readText=async()=>(await cdp.send('CSS.getStyleSheetText',{styleSheetId})).text;
  if(await readText()!==baseCss)throw Error('Baseline stylesheet was not restored or served exactly');
  try{
   await cdp.send('CSS.setStyleSheetText',{styleSheetId,text:candidateCss});
   if(await readText()!==candidateCss)throw Error('Candidate stylesheet text mismatch');
   await capture(tab,sideRows.after,output+'/after');
  }finally{
   await cdp.send('CSS.setStyleSheetText',{styleSheetId,text:baseCss});
  }
  if(await readText()!==baseCss)throw Error('Round-trip baseline stylesheet text mismatch');
  await capture(tab,sideRows.control,output+'/control');
 }
 for(const tab of ['capture','today','checkin','focus','records','settings']){
  if(tab==='settings'){await page.locator('.app-settings-shortcut').click();await page.locator('#kx-settings').waitFor({state:'visible'});}
  else {await page.locator('.tabs [data-page="'+tab+'"]').click();await page.locator('#page-'+tab).waitFor({state:'visible'});}
  await captureState(tab);
  if(tab==='capture'){await page.locator('#qc-v2 .kona-tag-tray-toggle').click();await captureState('capture-expanded');await page.locator('#qc-v2 .kona-tag-tray-toggle').click();}
 }
 }catch(e){row.errors.push(String(e));try{await page.screenshot({path:dir+'/'+name+'-error.png'});}catch{}}
 finally{await context.close();console.log(JSON.stringify({name,appearance:row.appearance,checks:row.checks,errors:row.errors,screens:Object.keys(row.screens)}));}
 }
}finally{
 await browser.close();
 await fs.writeFile(dir+'/report.json',JSON.stringify(results,null,2));
 if(paired)for(const [side,rows] of Object.entries(extraResults))await fs.writeFile(output+'/'+side+'/report.json',JSON.stringify(rows,null,2));
}
const allRows=paired?results.concat(extraResults.after,extraResults.control):results;
if(allRows.some(r=>r.errors.length||r.checks.some(c=>!c.ok)||Object.keys(r.screens).length!==7))process.exitCode=1;
