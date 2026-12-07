import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';

const executablePath=[process.env.CHROME_PATH,chromium.executablePath(),'/usr/bin/chromium'].find(path=>path&&existsSync(path));
const browser=await chromium.launch({executablePath,args:['--no-sandbox']});
const url=process.env.ONHARU_URL||'http://127.0.0.1:8080/legacy/';
try{
 for(const language of ['ko','en']){
  const ko=language==='ko';
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Pacific/Honolulu'});
  try{
   await context.route('**/*',route=>new URL(route.request().url()).origin===new URL(url).origin?route.continue():route.abort());
   await context.route('**/legacy/nlt?*',route=>route.fulfill({contentType:'text/html',body:'<p>Sample NLT text for QA.</p>'}));
   await context.addInitScript(()=>{
    localStorage.setItem('kona.scripture-memory.v1',JSON.stringify({schema_version:1,passages:{},daily_passages:{'2026-12-01':'1-corinthians-13-4-5'}}));
   });
   const page=await context.newPage(),errors=[];
   page.setDefaultTimeout(8000);
   page.on('pageerror',error=>errors.push(error.message));
   await page.clock.setFixedTime(new Date('2026-12-01T14:00:00-10:00'));
   await page.goto(url);
   await page.locator(ko?'#tutorialChooseKo':'#tutorialChooseEn').click();
   await page.locator('#welcomeSkip').click();
   // UX copy: preserve deletion scope, storage meaning and consistent daily labels in both locales.
   const copy=await page.evaluate(()=>({
    protection:KonaI18n.t('Protected'),
    unprotected:KonaI18n.t('Not protected · export a backup'),
    restore:KonaI18n.t('Records backup scope'),
    remove:KonaI18n.t('Delete from this day onward'),
    scope:KonaI18n.format('Earlier events remain · ⟪0⟫ onward',['12/01'],false),
    headline:KonaI18n.t('Your one-line note will appear here'),
    wrap:KonaI18n.t('Day wrap-up'),
    checkin:KonaI18n.t('Day wrap-up check-in'),
    empty:KonaI18n.t('No notes match. Clear the search or date range.')
   }));
   assert.equal(copy.protection,ko?'브라우저 자동 정리 방지 허용됨':'Persistent storage granted');
   assert.match(copy.unprotected,ko?/백업 권장/:/Export a backup/);
   assert.match(copy.restore,ko?/기존 기록과 기록 관련 설정은 백업 내용으로 바뀌어요/:/replaces those records and preferences/);
   assert.equal(copy.remove,ko?'이날부터 삭제':'Delete from this day (inclusive)');
   assert.match(copy.scope,ko?/12\/01부터 삭제해요. 이전 일정은 그대로예요./:/Delete from 12\/01, including that day. Earlier events remain./);
   assert.equal(copy.headline,ko?'오늘의 한 줄이 여기에 표시돼요.':'Your one-line note will appear here');
   assert.equal(copy.wrap,ko?'하루 마무리':'Day wrap-up');
   assert.equal(copy.checkin,ko?'하루 마무리 체크인':'Day wrap-up check-in');
   assert.match(copy.empty,ko?/검색어나 기간을 초기화/:/Clear the search or date range/);

   await page.evaluate(()=>{
    const start='2026-12-01';
    db.events=[
     {id:'class-qa',title:'Morning Class',start:'09:00',end:'11:00',category:'lecture',repeat:'none',since:start,until:'',days:[],base:true},
     {id:'user-qa',title:'My English title',start:'13:00',end:'15:00',category:'personal',repeat:'none',since:start,until:'',days:[],base:false},
    ];
    render();
   });
   const morningClass=ko?'오전 강의':'Morning Class';
   const scripture=ko?'고린도전서 13:4-5':'1 Corinthians 13:4-5';
   await page.locator('#captureScheduleLink summary').click();
   const options=page.locator('#captureScheduleMenu [role=menuitemradio]');
   const labels=await options.allTextContents();
   assert.ok(labels.some(label=>label.includes(ko?'개인 메모':'Personal note')));
   assert.ok(labels.some(label=>label.includes(morningClass)));
   assert.ok(labels.some(label=>label.includes('My English title')));
   await options.filter({hasText:morningClass}).click();
   assert.match(await page.locator('#captureScheduleLink summary').innerText(),new RegExp(morningClass));
   const tagLabel=ko?'메모 태그. 여러 개를 선택할 수 있어요.':'Note tags; choose any';
   assert.equal(await page.locator('#konaCaptureTagTray').getAttribute('aria-label'),tagLabel);
   assert.match(await page.locator('#konaCaptureTagTray [data-tag=meaning_prayer]').getAttribute('aria-label'),ko?/기도 태그 추가$/:/^Add .*Prayer tag$/);
   await page.locator('#qc-text').fill('QA memo');
   await page.locator('#qc-submit').click();
   assert.equal(await page.locator('.capture-recent-label').first().textContent(),morningClass);
   assert.equal(await page.evaluate(()=>day(date).quickCaptureEntries.at(-1).scheduleTitle),'Morning Class');
   assert.match(await page.locator('#sm-write-cue').innerText(),new RegExp(scripture));
   await page.locator('#sm-write-cue').click();
   await page.locator('.sm-reference').first().waitFor();
   assert.match(await page.locator('.sm-reference').first().innerText(),new RegExp(scripture));
   assert.equal(await page.locator('.sm-back').getAttribute('aria-label'),ko?'뒤로':'Back');
   assert.equal(await page.locator('#sm-eyebrow').innerText(),ko?'집중 · 묵상':'FOCUS · DEVOTION');
   await page.locator('.sm-back').click();
   await page.locator('.tabs [data-page=checkin]').click();
   assert.match(await page.locator('#lectureLinks').innerText(),new RegExp(morningClass));
   await page.locator('.tabs [data-page=today]').click();
   const event=page.locator('#page-today .kona-rich-event').filter({hasText:'My English title'}).first();
   assert.match(await event.getAttribute('aria-label'),ko?/현재|지금/ : /^Now/);
   assert.match(await event.getAttribute('aria-label'),ko?/My English title 일정 수정, 13:00~15:00/ : /Edit My English title schedule, 13:00 to 15:00/);
   assert.deepEqual(errors,[]);
   console.log(`PASS ${language}: schedule labels, memo links, note tags, class, scripture, and plan accessibility`);
  }finally{await context.close();}
 }
}finally{await browser.close();}
