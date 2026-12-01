import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';

const executablePath=[process.env.CHROME_PATH,chromium.executablePath(),'/usr/bin/chromium'].find(path=>path&&existsSync(path));
const browser=await chromium.launch({executablePath,args:['--no-sandbox']});
const url=process.env.ONHARU_URL||'http://127.0.0.1:8080/legacy/';
const cases=[
 ['no schedule',[],false,[]],
 ['regular appointment',[['work','14:00','15:00','personal']],false,[]],
 ['morning ending at noon',[['morning','08:00','12:00']],true,['morning']],
 ['evening starting at five',[['evening','17:00','18:00']],false,[]],
 ['starts at noon',[['noon','12:00','13:00']],true,['noon']],
 ['ends at five',[['late','16:00','17:00']],true,['late']],
 ['crosses noon',[['overlapping','11:30','12:30']],true,['overlapping']],
 ['skipped recurring class',[['skipped','13:00','14:00']],false,[],{skip:'skipped'}],
 ['recurring class moved to morning',[['moved','13:00','14:00']],true,['moved']],
 ['morning and afternoon classes',[['morning','08:00','09:00'],['afternoon','14:00','15:00']],true,['morning','afternoon']],
];

try{
 for(const language of ['ko','en']){
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',timezoneId:'Pacific/Honolulu'});
  try{
   await context.route('**/*',route=>new URL(route.request().url()).origin===new URL(url).origin?route.continue():route.abort());
   const page=await context.newPage(),errors=[];
   page.on('pageerror',error=>errors.push(error.message));
   await page.clock.setFixedTime(new Date('2026-11-30T14:00:00-10:00'));
   await page.goto(url);
   await page.locator(language==='ko'?'#tutorialChooseKo':'#tutorialChooseEn').click();
   await page.locator('#welcomeSkip').click();
   const openCheckin=()=>page.locator('.tabs [data-page=checkin]').click();
   await openCheckin();
   const phase=page.locator('#page-checkin [data-phase=noon]');
   assert.equal(await phase.evaluate(button=>button.classList.contains('active')),true);
   const reflection=page.locator('#lectureReflection');
   const note=page.locator('#checkNote');
   async function expectMode(classNotes,links,label){
    assert.equal(await reflection.isVisible(),classNotes,label);
    assert.equal(await page.locator('#moodCard').isVisible(),!classNotes,label);
    assert.equal(await note.isVisible(),!classNotes,label);
    const title=language==='ko'?(classNotes?'강의 노트':'잠시 돌아보기'):(classNotes?'Class notes':'Midday reflection');
    assert.equal(await page.locator('#checkFlowTitle').textContent(),title,label);
    assert.deepEqual((await page.locator('#lectureLinks button').allTextContents()).map(text=>text.split(' · ')[0]),links,label);
   }
   for(const [label,events,classNotes,links,change={}] of cases){
    await page.evaluate(({events,change})=>{
     db.events=events.map(([id,start,end,category='lecture'])=>({id,title:id,start,end,category,since:date,until:'',repeat:'daily',days:[]}));
     db.skip=change.skip?{[change.skip+'|'+date]:true}:{};
     db.overrides=change.move?{[change.move+'|'+date]:{start:'08:00',end:'09:00'}}:{};
     render();
    },{events,change});
    await expectMode(classNotes,links,label);
   }

   await reflection.fill('Before removing the schedule');
   await page.evaluate(()=>{db.events=[];save();render();});
   await page.reload();
   await openCheckin();
   await expectMode(true,[],'saved class notes on a day with no class');
   assert.equal(await reflection.inputValue(),'Before removing the schedule');

   await page.locator('#prevDay').click();
   await expectMode(false,[],'earlier date with no class');
   await note.fill('Ordinary midday note');
   await page.reload();
   await openCheckin();
   await page.locator('#prevDay').click();
   await phase.click();
   await expectMode(false,[],'saved midday check-in on the earlier date');
   assert.equal(await note.inputValue(),'Ordinary midday note');
   assert.deepEqual(errors,[]);
   console.log(`PASS ${language}: ${cases.length} schedule cases, saved class and midday notes across reloads`);
  }finally{await context.close();}
 }
}finally{await browser.close();}
