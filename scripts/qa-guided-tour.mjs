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
      assert.equal(await overview.locator('#tutorialDailyFlow li').count(), 7);
      assert.match(await overview.locator('#tutorialDailyFlow').innerText(), /기도제목에도 추가|Add to prayer requests/);
      assert.match(await overview.locator('#tutorialDailyFlow').innerText(), /응답·감사|Response \/ gratitude/);
      await page.screenshot({ path: output + '/' + width + '-feature-guide.png' });
      await overview.locator('#tutorialOverviewBack').click();
      assert.equal(await overview.locator('#tutorialTabMap').isVisible(), true);
      await overviewNext.click();
      await overview.locator('#tutorialOverviewDetails').click();
      assert.equal(await page.locator('#tutorialGuidePanel').isVisible(), true);
      await page.locator('#tutorialTopics').selectOption({label:lang==='ko'?'8. 루틴과 기도제목':'8. Routines and prayer requests'});
      assert.match(await page.locator('#tutorialList').innerText(), /기도제목에도 추가|Add to prayer requests/);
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
      const practiceLabel = lang === 'ko' ? '체험용 · 실제 기록에 저장되지 않음' : 'Sample day · Not saved to your journal';
      assert.match(await page.locator('#tutorialHeading').innerText(),lang==='ko'?/하나님이 함께하신 거/:/noticed God with you/);
      assert.match(await page.locator('#tutorialBody').innerText(),lang==='ko'?/기억하는 것도 쉽지 않아요/:/hard to turn to God/);
      await start.click();
      assert.match(await page.locator('#tourCopy').innerText(),lang==='ko'?/오늘 할 일부터 생각날/:/plans for the day come to mind/);
      assert.equal(await page.locator('#tourPracticeNotice').innerText(), practiceLabel);
      assert.equal(await skip.innerText(), lang === 'ko' ? '이 단계 건너뛰기' : 'Skip this step');
      await exit.click();
      await page.locator('.onharu-dialog-cancel').click();
      assert.equal(await page.locator('#guidedTour').isVisible(), true);
      const next = page.locator('#tourNext');
      assert.equal(await page.locator('#tourBack').isVisible(), false);
      await page.locator('#morningPrayerPrompt button.guided-target').click();
      assert.equal(await page.locator('#focusStart.guided-target').count(), 1);
      assert.match(await page.locator('#tourCopy').innerText(), /원하는 시간을|Choose how long/);
      await page.locator('#focusDurations [data-time="2"]').click();
      await page.locator('#focusStart').click();
      await page.locator('#focusEnd.guided-target').waitFor();
      assert.match(await page.locator('#tourCopy').innerText(), /종료|Finish/);
      assert.equal(await page.evaluate(() => localStorage.getItem(ACTIVE_SESSION_KEY)), null);
      await page.screenshot({ path: output + '/' + width + '-prayer.png' });
      await page.waitForTimeout(1150);
      await page.locator('#focusEnd').click();
      await next.waitFor();
      assert.equal(await page.locator('#choiceModal').isVisible(), false);
      assert.equal(await page.locator('#focusStart').isVisible(), false);
      assert.equal(await skip.isVisible(), false);
      assert.match(await page.locator('#tourHeading').innerText(), /아침 기도를 마쳤어요|Morning prayer is complete/);
      assert.match(await page.locator('#tourCopy').innerText(), /한 줄로 남겨|in one line/);
      await page.screenshot({ path: output + '/' + width + '-prayer-complete.png' });
      await next.click();
      const anchor = lang === 'ko'
        ? '마음이 급해질 때, 잠깐 멈추고 하나님을 떠올리자.'
        : 'When I feel rushed, I’ll pause and turn my thoughts back to God.';
      const sampleAnchor = lang === 'ko' ? '하나님, 오늘은 마음이 좀 평안했으면 좋겠어요.' : 'God, I’d like to feel a little more at peace today.';
      assert.equal(await page.locator('#dayHeadline').inputValue(), sampleAnchor);
      await page.locator('#tourVerse').waitFor({state:'visible'});
      if(colorScheme==='dark') await assertGuideContrast(page);
      assert.match(await page.locator('#tourVerseRef').innerText(),lang==='ko'?/데살로니가전서 5:17/:/1 Thessalonians 5:17/);
      await page.screenshot({path:output+'/'+width+'-anchor-verse.png'});
      if (width < 500) await page.setViewportSize({ width, height: 480 });
      await assertEditorClear(page, '#dayHeadline');
      await page.locator('#dayHeadline').focus();
      await page.locator('#tourVerse').waitFor({state:'hidden'});
      if (width === 390) {
        await page.locator('#dayHeadline').fill(anchor);
        assert.equal(await page.evaluate(() => day(date).headline), anchor);
        await page.screenshot({ path: output + '/' + width + '-anchor.png' });
        await page.locator('#morningPrayerReadAfterAnchor').click();
        await page.locator('#sm-overlay .sm-verse').waitFor();
        await page.locator('#sm-content .sm-primary').click();
        await assertEditorClear(page, '#qc-text');
        await page.locator('#qc-text').fill('Practice scripture reflection');
        await page.locator('#qc-submit').click();
      }
      if (width < 500) await page.setViewportSize({ width, height: 844 });
      assert.equal(await page.evaluate(() => localStorage.getItem('kona.scripture-memory.v1')), null);
      await next.click();
      await page.locator('.routine-add.guided-target').click();
      assert.equal(await page.locator('#guidedTour').isVisible(), false);
      assert.equal(await page.locator('#tourTaskNotice').innerText(), practiceLabel);
      const prayerName=lang==='ko'?'엄마의 건강':'Mom’s health';
      assert.equal(await page.locator('#taskTitle').inputValue(),prayerName);
      assert.equal(await page.locator('#taskRepeat').inputValue(),'daily');
      await page.locator('#taskAlsoPrayer').check();
      await page.locator('#taskLinkedPrayerTarget').selectOption('tour-prayer');
      await page.locator('#taskSave.guided-target').waitFor();
      await page.screenshot({path:output+'/'+width+'-routine-form.png'});
      await page.locator('#taskSave').click();
      assert.equal(await page.evaluate(()=>db.tasks.length),1);
      assert.equal(await page.evaluate(()=>db.tasks[0].linkedPrayerId),'tour-prayer');
      assert.equal(await page.evaluate(()=>db.prayers.length),1);
      await page.locator('.routine-day-cell.guided-target.task-check').click();
      assert.equal(await page.evaluate(()=>isTaskDone(db.tasks[0],date)),true);
      await page.locator('#tourHeading').filter({hasText:/하루하루 이어가요|Keep going, day by day/}).waitFor();
      assert.equal(await page.locator('.routine-prayer-action').count(),1);
      assert.equal(await skip.isVisible(),false);
      await page.screenshot({path:output+'/'+width+'-routine-complete.png'});
      await next.click();
      await page.getByRole('slider',{name:lang==='ko'?'기분':'Mood',exact:true}).press('ArrowRight');
      await next.click();
      await page.locator('#tourVerse').waitFor({state:'visible'});
      if(colorScheme==='dark') await assertGuideContrast(page);
      assert.match(await page.locator('#tourVerseRef').innerText(),lang==='ko'?/잠언 3:6/:/Proverbs 3:6/);
      await page.screenshot({path:output+'/'+width+'-lunch-verse.png'});
      await assertEditorClear(page, '#qc-text');
      assert.match(await page.locator('#qc-text').inputValue(), /점심 먹고 잠깐 걸었더니|short walk after lunch/i);
      if (width === 390) await page.locator('#qc-text').fill('Practice note from the walk');
      await page.locator('#qc-v2 [data-tag="meaning_listening"].guided-target').click();
      await page.locator('#qc-submit.guided-target').waitFor();
      await page.locator('#tourVerse').waitFor({state:'hidden'});
      assert.match(await page.locator('#tourCopy').innerText(), /메모 저장|Save note/);
      await page.locator('#qc-submit').click();
      assert(await page.evaluate(() => day(date).quickCaptureEntries.some(
        note => note.time === '12:40' && note.tags.includes('meaning_listening'),
      )));
      await page.locator('#tourHeading').filter({hasText: /점심 메모를 남겼어요|Your lunch note is saved/}).waitFor();
      await next.click();
      assert.equal(await next.isVisible(), false);
      await page.locator('#focusLibraryOpen.guided-target').click();
      assert.ok((await page.locator('#tourCopy').innerText()).includes(prayerName));
      await page.locator('.prayer-row-main.guided-target').filter({hasText: prayerName}).click();
      assert(await page.locator('.prayer-record-text').count() >= 2);
      assert.match(await page.locator('#tourCopy').innerText(), /그 뒤에 어떤 일이|what happened afterward/);
      await next.waitFor();
      await next.click();
      await page.locator('.rv-timeline img.kona-sheep-icon').first().waitFor();
      assert.equal(await page.locator('.rv-anchor-text').first().innerText(), width === 390 ? anchor : sampleAnchor);
      assert.match(await page.locator('#tourExampleBody').innerText(), /마음이 편안했던 순간들|moments of peace/);
      if (width === 390) assert((await page.locator('.rv-timeline').innerText()).includes('Practice note from the walk'));
      assert.equal(await next.innerText(), lang === 'ko' ? '체험 마치기' : 'Finish practice');
      assert.equal(await page.locator('#tourFeedback').isVisible(), false);
      await page.screenshot({ path: output + '/' + width + '-review.png' });
      await next.click();
      await page.locator('#tourFinishArt').waitFor({state:'visible'});
      assert.equal(await page.locator('#tourVerse').isVisible(),false);
      await next.click();
      assert.equal(await page.locator('#guidedTour').isVisible(), false);
      assert.equal(await page.evaluate(anchorText => Object.keys(localStorage).some(key => {
        const value = String(localStorage.getItem(key));
        return value.includes(anchorText) || /tour-appointment|tour-prayer-session|엄마의 건강|Mom’s health|Practice scripture reflection|Practice note from the walk/.test(value);
      }), anchor), false);
      await page.locator('#revisitWelcome').evaluate(el=>el.click());
      await start.click();
      await skip.click(); // Morning prayer.
      await page.locator('#dayHeadline').fill('');
      await skip.click(); // Morning line.
      await page.locator('.routine-add.guided-target').click();
      await page.locator('#tourTaskSkip').click(); // Routine form.
      await skip.click(); // Check-in.
      await page.locator('#qc-text').fill('');
      await skip.click(); // Lunch note.
      await skip.click(); // Prayer topic.
      assert.match(await page.locator('#tourCopy').innerText(), /예시 하루의 돌아본 글|Read the reflection from the sample day/);
      assert.equal(await page.locator('.rv-anchor-text').count(), 0);
      assert.equal(await page.locator('.rv-timeline img.kona-sheep-icon').count(), 0);
      assert.equal(await page.locator('#tourExample').isVisible(), true);
      await skip.click(); // Final step.
      await next.click();
      await page.locator('#revisitWelcome').evaluate(el=>el.click());
      await start.click();
      await skip.click();
      await page.locator('#dayHeadline').fill('Practice exit isolation marker');
      await exit.click();
      await page.locator('.onharu-dialog-accept').click();
      assert.equal(await page.locator('#guidedTour').isVisible(), false);
      assert.equal(await page.evaluate(() => Object.values(localStorage).some(value=>String(value).includes('Practice exit isolation marker'))), false);
      await page.locator('#revisitWelcome').evaluate(el=>el.click());
      await start.click();
      assert.match(await page.locator('#tourCount').innerText(), /^1 \/ 7/);
      await skip.click();
      assert.equal(await page.locator('#dayHeadline').inputValue(), sampleAnchor);
      assert.deepEqual(errors, []);
      console.log('PASS', width, lang, colorScheme);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
