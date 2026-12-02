// Release rehearsal: real immutable Pages assets, isolated browser and same-origin local proxy.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {workerStartupVariant} from './verify-live-release.mjs';

const builds={
 old:{url:'https://68a0fabc.on-haru-pages.pages.dev',release:'koreancopy1'},
 candidate:{url:'https://f73c442a.on-haru-pages.pages.dev',release:'schedulem5v1',sha:'f83621e76cd8434122920af95cd5e182f8667566'},
 rollback:{url:'https://38e55752.on-haru-pages.pages.dev',release:'schedulerollbackv1',sha:'35099512f166e0876421fb67d3b2898bfa59c5d0'},
};
const startup='https://on-haru.laml6732.workers.dev';
const key='kona.legacy.v1.dayframe';
const dir='test-results/release-rehearsal';
await mkdir(dir,{recursive:true});
const report={checks:[],errors:[],scope:'Immutable Pages assets + local same-origin simulation of documented Worker startup rewrites; not a production Worker deployment.'};
function pass(name){report.checks.push(name);console.log('PASS',name)}
const immutableDownloads=new Map();
const download=async url=>{
 if(!immutableDownloads.has(url)){
  const pending=(async()=>{
   const response=await fetch(url,{signal:AbortSignal.timeout(30000),cache:'no-store'});
   assert.equal(response.status,200,url);
   assert.equal(new URL(response.url).origin,new URL(url).origin,'Unexpected origin redirect: '+url);
   return {response,bytes:Buffer.from(await response.arrayBuffer())};
  })();
  immutableDownloads.set(url,pending);
  pending.catch(()=>{if(immutableDownloads.get(url)===pending)immutableDownloads.delete(url)});
 }
 return immutableDownloads.get(url);
};
function coreList(sw){const match=sw.match(/const CORE=(\[[^\n]*\]);/);assert.ok(match,'CORE list missing');return JSON.parse(match[1])}
let active=builds.old,browser;
const server=createServer(async(req,res)=>{
 try{
  const local=new URL(req.url,'http://127.0.0.1');
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return}
  if(local.pathname==='/legacy'){res.writeHead(302,{location:'/legacy/'+local.search});res.end();return}
  let path=local.pathname.startsWith('/legacy/')?local.pathname:'/legacy'+local.pathname;
  if(path.endsWith('/'))path+='index.html';
  const build=active;
  const art=/^\/legacy\/onharu-startup-20261109\/launch-(morning|day|sunset|night)\.webp$/.test(path);
  const {response,bytes}=await download((art?startup:build.url)+path+local.search);
  const variant=path==='/legacy/index.html'?workerStartupVariant('',bytes):path==='/legacy/sw.js'?workerStartupVariant('sw.js',bytes):null;
  const body=variant||bytes;
  res.writeHead(200,{'content-type':response.headers.get('content-type')||'application/octet-stream','cache-control':'no-store','x-on-haru-release':build.release});
  res.end(req.method==='HEAD'?undefined:body);
 }catch(e){res.writeHead(502);res.end(String(e))}
});
try{
 // Exact bytes for every core asset, including HTML, stylesheet, category script and service worker.
 for(const name of ['candidate','rollback']){
  const b=builds[name];
  const sw=(await download(b.url+'/legacy/sw.js')).bytes;
  assert.ok(sw.toString().includes("const RELEASE='"+b.release+"'"));
  const paths=[...new Set(['./sw.js',...coreList(sw.toString())])];
  for(let i=0;i<paths.length;i+=4)await Promise.all(paths.slice(i,i+4).map(async path=>{
   const u=new URL(path,b.url+'/legacy/');
   const file=u.pathname.endsWith('/')?'index.html':u.pathname.slice('/legacy/'.length);
   const expected=execFileSync('git',['show',b.sha+':public/legacy/'+file],{maxBuffer:32*1024*1024});
   const actual=(await download(u.href)).bytes;
   assert.ok(actual.equals(expected),name+' byte mismatch '+file);
  }));
  pass(name+' exact core bytes: '+paths.length+' URL references');
 }
 // Prime immutable published resources (not browser caches) to separate CDN latency from service-worker lifecycle assertions.
 for(const build of Object.values(builds)){
  const sw=await download(build.url+'/legacy/sw.js');
  const paths=[...new Set(['./index.html','./sw.js',...coreList(sw.bytes.toString())])];
  for(let i=0;i<paths.length;i+=4)await Promise.all(paths.slice(i,i+4).map(path=>{
   const u=new URL(path,build.url+'/legacy/');if(u.pathname.endsWith('/'))u.pathname+='index.html';return download(u.href);
  }));
 }
 await Promise.all(['morning','day','sunset','night'].map(p=>download(startup+'/legacy/onharu-startup-20261109/launch-'+p+'.webp')));
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 const url='http://127.0.0.1:'+server.address().port+'/';
 browser=await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const width of [390,1024]){
  active=builds.old;
  const context=await browser.newContext({viewport:{width,height:844},isMobile:width<600,hasTouch:width<600,serviceWorkers:'allow',timezoneId:'Pacific/Honolulu'});
  const page=await context.newPage();page.setDefaultTimeout(20000);
  const exceptions=[];page.on('pageerror',e=>exceptions.push(e.message));
  // Only same-origin app resources, no real metrics or external services.
  await context.route('**/*',route=>new URL(route.request().url()).origin===new URL(url).origin?route.continue():route.abort());
  const data=()=>page.evaluate(k=>JSON.parse(window.localStorage.getItem(k)),key);
  const state=async()=>{
   const d=await data();return {categories:d.settings.scheduleCategories,events:d.events,days:d.days};
  };
  const note=async text=>{
   await page.locator('.tabs [data-page="capture"]').click();
   await page.locator('#qc-text').fill(text);
   await page.locator('#qc-submit').click();
   await page.waitForFunction(({key,text})=>Object.values(JSON.parse(window.localStorage.getItem(key)||'{}').days||{}).some(day=>day.quickCaptureEntries?.some(entry=>entry.text===text)),{key,text});
  };
  const installed=async b=>{
   const core=coreList((await download(b.url+'/legacy/sw.js')).bytes.toString());
   const required=[...core,...['morning','day','sunset','night'].map(p=>'./onharu-startup-20261109/launch-'+p+'.webp')].map(path=>new URL(path,url).href);
   const expectCache=async()=>{
    try{
     await page.waitForFunction(async ({release,required})=>{
      const reg=await navigator.serviceWorker.getRegistration();
      if(reg?.active?.state!=='activated'||navigator.serviceWorker.controller?.state!=='activated'||reg.installing||reg.waiting)return false;
      const name='kona-legacy-shell-'+release,names=await caches.keys();
      if(!names.includes(name)||names.some(n=>n.startsWith('kona-legacy-shell-')&&!n.includes('media-')&&n!==name))return false;
      const keys=(await (await caches.open(name)).keys()).map(r=>r.url);
      return required.every(path=>keys.includes(path));
     },{release:b.release,required},{timeout:120000});
    }catch(error){
     const diagnostic=await page.evaluate(async ()=>{
      const reg=await navigator.serviceWorker.getRegistration();
      const names=await caches.keys();
      return {scope:reg?.scope,active:reg?.active?.state,installing:reg?.installing?.state,waiting:reg?.waiting?.state,controller:navigator.serviceWorker.controller?.state,caches:await Promise.all(names.map(async n=>({name:n,keys:(await (await caches.open(n)).keys()).map(r=>r.url)})))};
     });
     console.error('Cache readiness failure',b.release,JSON.stringify(diagnostic));
     throw error;
    }
   };
   await expectCache();
   await page.reload({waitUntil:'domcontentloaded',timeout:60000});
   await page.locator('.tabs [data-page="capture"]').waitFor({state:'visible'});
   assert.equal(await page.locator('meta[name="kona-release"]').getAttribute('content'),b.release);
   await expectCache();
  };
  const switchTo=async name=>{
   active=builds[name];
   // Update the existing registration without clearing storage or caches.
   await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();assertRegistration(r);await r.update();function assertRegistration(x){if(!x)throw Error('Registration missing')}});
   await installed(active);
  };
  try{
   await page.goto(url);
   await page.locator('#tutorialChooseEn').click();
   await page.locator('#welcomeSkip').click();
   await installed(active);
   await note('QA pre-upgrade note '+width);
   const old=await data();
   await switchTo('candidate');
   assert.ok(JSON.stringify(await data()).includes('QA pre-upgrade note '+width));
   assert.deepEqual((await data()).events,old.events);
   pass(width+' old -> candidate preserves note and schedules');
   // Seed only synthetic records, including metadata introduced by the new version.
   await page.evaluate(()=>{
    db.settings.scheduleCategories={mode:'custom',customInitialized:true,qaUnknown:{version:1},custom:[{id:'user-release-qa',name:'QA category',emoji:'🙏',kind:'worship',cls:'purple',hidden:false,sourceCategoryId:'prayer',qaUnknown:'keep'}]};
    db.events.push({id:'qa-release-prayer',title:'QA Prayer',category:'worship',scheduleCategory:'prayer',start:'13:00',end:'13:30',since:date,until:'',repeat:'none',days:[]},{id:'qa-release-custom',title:'QA Custom',category:'worship',scheduleCategory:'user-release-qa',start:'14:00',end:'14:30',since:date,until:'',repeat:'none',days:[]});
    if(!save())throw Error('Synthetic fixture save failed');
   });
   await page.reload();
   await note('QA candidate note '+width);
   const before=await state();
   assert.equal(before.categories.customInitialized,true);
   await switchTo('rollback');
   assert.deepEqual(await state(),before);
   await page.locator('.app-settings-shortcut').click();
   await page.locator('[data-kona-setting="theme"]').selectOption('dark');
   await page.locator('#konaApplySettings').click();
   await page.waitForFunction(()=>document.documentElement.dataset.appearance==='dark');
   assert.deepEqual(await state(),before);
   pass(width+' compatible rollback settings Apply preserves category metadata and records');
   await context.setOffline(true);
   await page.reload({waitUntil:'domcontentloaded'});
   await note('QA rollback offline note '+width);
   const offline=await state();
   pass(width+' rollback offline save');
   await context.setOffline(false);
   await switchTo('candidate');
   assert.deepEqual(await state(),offline);
   assert.ok(JSON.stringify(await data()).includes('QA rollback offline note '+width));
   assert.deepEqual(exceptions,[]);
   pass(width+' re-upgrade retains offline note and all category metadata');
   await page.screenshot({path:dir+'/'+width+'-restored.png',animations:'disabled'});
  }finally{await context.close()}
 }
}catch(e){report.errors.push(String(e.stack||e));throw e}
finally{await browser?.close();if(server.listening)await new Promise(resolve=>server.close(resolve));await writeFile(dir+'/report.json',JSON.stringify(report,null,2))}
