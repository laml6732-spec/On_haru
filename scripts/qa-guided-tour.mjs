import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const destination = process.env.ONHARU_URL || 'http://127.0.0.1:8080/legacy/';
const output = 'test-results/guided-tour';
await fs.mkdir(output, { recursive: true });

async function assertEditorClear(page, selector) {
  await page.locator(selector).focus();
  const clear = await page.evaluate(id => {
    const guide = document.querySelector('#guidedTour');
    const editor = document.querySelector(id);
    const card = guide.getBoundingClientRect();
    const field = editor.getBoundingClientRect();
    return guide.dataset.position === 'inline' && card.bottom <= field.top;
  }, selector);
  assert.equal(clear, true, `${selector} is below the tutorial card while focused`);
}

async function assertGuideContrast(page) {
  const ratios=await page.evaluate(()=>{
    const card=document.querySelector('#guidedTour');
    const luminance=color=>{
      const channels=color.match(/[\d.]+/g).slice(0,3).map(Number).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
      return .2126*channels[0]+.7152*channels[1]+.0722*channels[2];
    };
    const bg=luminance(getComputedStyle(card).backgroundColor);
    return ['#tourHeading','#tourCopy','#tourPracticeNotice','#tourVerseText','#tourVerseRef'].filter(id=>document.querySelector(id).getClientRects().length).map(id=>{
      const fg=luminance(getComputedStyle(document.querySelector(id)).color);
      return {id,ratio:(Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05)};
    });
  });
  for(const item of ratios) assert(item.ratio>=4.5, item.id+' contrast '+item.ratio.toFixed(2));
}

try {
  for (const [width, lang, colorScheme] of [
    [320, 'ko', 'light'], [390, 'ko', 'dark'], [1024, 'en', 'light'],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height: 844 },
      locale: lang === 'ko' ? 'ko-KR' : 'en-US',
      timezoneId: 'Pacific/Honolulu',
      serviceWorkers: 'block',
      isMobile: width < 500,
      hasTouch: width < 500,
      colorScheme,
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(12000);
    try {
      await page.route('**/legacy/nlt?*', route => route.fulfill({
        contentType: 'text/html',
        body: '<p>Sample passage for a local test.</p>',
      }));
      await page.goto(destination);
      await page.locator(lang === 'ko' ? '#tutorialChooseKo' : '#tutorialChooseEn').click();
      assert.equal(await page.locator('#startMorningPrayerGuide').count(), 0);
      const featureGuide = page.locator('#showFeatureGuides');
      const overview = page.locator('#tutorialOverview');
      const overviewNext = overview.locator('#tutorialOverviewNext');
      await featureGuide.click();
      assert.equal(await overview.locator('#tutorialOverviewProgress').innerText(), '1 / 2');
      assert.equal(await overview.locator('#tutorialTabMap li').count(), 5);
      assert.match(await overview.locator('#tutorialTabMap').innerText(), /루틴 추가|Add routine/);
      await overviewNext.click();
      assert.equal(await overview.locator('#tutorialOverviewProgress').innerText(), '2 / 2');
      assert.equal(await overview.locator('#tutorialDailyFlow li').count(), 6);
      assert.match(await overview.locator('#tutorialDailyFlow').innerText(), /응답·감사|Response \/ gratitude/);
      await page.screenshot({ path: output + '/' + width + '-feature-guide.png' });
      await overview.locator('#tutorialOverviewBack').click();
      assert.equal(await overview.locator('#tutorialTabMap').isVisible(), true);
      await overviewNext.click();
      await overview.locator('#tutorialOverviewDetails').click();
      assert.equal(await page.locator('#tutorialGuidePanel').isVisible(), true);
      await page.locator('#backToTourWelcome').click();
      await featureGuide.click();
      await overviewNext.click();
      await overviewNext.click();
      assert.equal(await page.locator('#tutorialModal').isVisible(), false);
      assert.equal(await page.locator('#guidedTour').isVisible(), false);
      await page.locator('#revisitWelcome').evaluate(el=>el.click());
      const start = page.locator('#startGuidedTour');
      const skip = page.locator('#tourSkip');
      const exit = page.locator('#tourExit');
      assert.match(await page.locator('#tutorialHeading').innerText(), /하나님과 함께하는 하루|A day with God/);
      const next = page.locator('#tourNext');
      await start.click();
      await page.locator('#focusStart.guided-target').waitFor();
      await exit.click();
      await page.locator('.onharu-dialog-cancel').click();
      await page.locator('#focusStart').click();
      await page.locator('#focusEnd.guided-target').waitFor();
      assert.equal(await page.evaluate(() => localStorage.getItem(ACTIVE_SESSION_KEY)), null);
      await page.waitForTimeout(1150);
      await page.locator('#focusEnd').click();
      const anchor = page.locator('#dayHeadline');
      const example = page.locator('#tourInsertExample');
      await anchor.waitFor();
      assert.equal(await anchor.inputValue(), '');
      assert.equal(await next.isEnabled(), false);
      if(colorScheme==='dark') await assertGuideContrast(page);
      if(width<500) await page.setViewportSize({width,height:480});
      await assertEditorClear(page,'#dayHeadline');
      await example.click();
      assert.ok(await anchor.inputValue());
      await anchor.fill('Practice morning line');
      await next.click();
      assert.match(await page.locator('#tourHeading').innerText(), /한 줄을 남겼어요|Your line is saved/);
      if(width<500) await page.setViewportSize({width,height:844});
      await next.click();
      await page.locator('.routine-add.guided-target').click();
      assert.match(await page.locator('#taskTitle').inputValue(), /엄마의 건강|Mom’s health/);
      assert.equal(await page.locator('#taskLinkedPrayerTarget').inputValue(),'tour-prayer');
      await page.screenshot({path:output+'/'+width+'-routine.png'});
      await page.locator('#taskSave.guided-target').click();
      assert.equal(await page.evaluate(()=>db.tasks.filter(task=>task.linkedPrayerId==='tour-prayer'&&task.routine&&task.repeat==='daily').length),1);
      assert.equal(await page.locator('#konaPriorityTask [role="checkbox"][aria-checked="true"]').count(),0);
      await next.click();
      const note=page.locator('#qc-text');
      assert.equal(await note.inputValue(),'');
      await assertEditorClear(page,'#qc-text');
      await example.click();
      await note.fill('Practice daytime note');
      await page.locator('#qc-submit').click();
      assert.equal(await page.evaluate(()=>practiceLunchNote()?.scheduleId),'tour-appointment');
      assert.match(await page.locator('#tourCopy').innerText(), /친구 만나기|Meet a friend/);
      await next.click();
      assert.equal(await page.locator('#tourExample').isVisible(),false);
      assert.match(await page.locator('#tourReviewRecords').innerText(),/Practice morning line/);
      assert.match(await page.locator('#tourReviewRecords').innerText(), /Practice daytime note/);
      await page.screenshot({path:output+'/'+width+'-review.png'});
      await page.locator('#tourBack').click();
      await note.fill('Updated practice note');
      await page.locator('#qc-submit').click();
      assert.equal(await page.evaluate(()=>day(date).quickCaptureEntries.length),1);
      await next.click();
      assert.match(await page.locator('#tourReviewRecords').innerText(), /Updated practice note/);
      await next.click();
      await next.click();
      assert.equal(await page.locator('#guidedTour').isVisible(),false);
      assert.equal(await page.evaluate(()=>Object.values(localStorage).some(value=>/Practice morning line|Updated practice note|tour-appointment/.test(value))),false);
      assert.equal(await page.evaluate(()=>db.tasks.some(task=>/엄마의 건강|Mom’s health/.test(task.title))),false);

      await page.locator('#revisitWelcome').evaluate(el=>el.click());
      await start.click();
      assert.match(await page.locator('#tourCount').innerText(), /^1 \/ 5/);
      await skip.click();
      await anchor.fill('Unsaved practice draft');
      await skip.click();
      await page.locator('.routine-add.guided-target').click();
      await page.locator('#tourTaskSkip').click();
      await skip.click();
      assert.equal(await page.locator('#tourReviewRecords dd').count(),0);
      assert.equal(await page.locator('#tourExample').isVisible(),true);
      await next.click();
      await next.click();
      assert.deepEqual(errors, []);
      console.log('PASS', width, lang, colorScheme);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
