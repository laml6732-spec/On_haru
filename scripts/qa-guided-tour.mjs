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
      await page.locator('#startGuidedTour').click();
      const next = page.locator('#tourNext');
      await page.locator('#morningPrayerPrompt button.guided-target').click();
      await page.locator('#focusDurations [data-time="2"]').click();
      await page.locator('#focusStart').click();
      await page.locator('#focusEnd').waitFor();
      assert.equal(await page.evaluate(() => localStorage.getItem(ACTIVE_SESSION_KEY)), null);
      await page.screenshot({ path: output + '/' + width + '-prayer.png' });
      await page.waitForTimeout(1150);
      await page.locator('#focusEnd').click();
      await page.locator('#choiceModal').waitFor();
      assert.match(await page.locator('#choiceTitle').innerText(), lang === 'ko' ? /아침기도/ : /Morning prayer/);
      await page.screenshot({ path: output + '/' + width + '-prayer-complete.png' });
      await page.locator('#choiceList .morning-prayer-primary').click();
      const anchor = lang === 'ko'
        ? '마음이 급해질 때, 잠깐 멈추고 하나님을 떠올리자.'
        : 'When I feel rushed, I’ll pause and turn my thoughts back to God.';
      const sampleAnchor = lang === 'ko' ? '일단 씻고 아침부터 먹자.' : 'First, I’ll wash up and get some breakfast.';
      assert.equal(await page.locator('#dayHeadline').inputValue(), sampleAnchor);
      if (width < 500) await page.setViewportSize({ width, height: 480 });
      await assertEditorClear(page, '#dayHeadline');
      if (width !== 320) {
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
      await page.getByRole('slider', { name: lang === 'ko' ? '기분' : 'Mood', exact: true }).press('ArrowRight');
      await next.click();
      await page.locator('#pinRow .task-overview-actions button:first-child').click();
      assert.equal(await page.locator('#guidedTour').isVisible(), false);
      assert.equal(await page.locator('#taskTitle').inputValue(), lang === 'ko' ? '10분 걷기' : 'Take a 10-minute walk');
      await page.screenshot({ path: output + '/' + width + '-plan.png' });
      await page.locator('#taskSave').click();
      assert.equal(await page.evaluate(() => db.tasks.length), 1);
      await next.click();
      await assertEditorClear(page, '#qc-text');
      assert.match(await page.locator('#qc-text').inputValue(), /점심 먹고 잠깐 걸었다|short walk after lunch/);
      if (width !== 320) await page.locator('#qc-text').fill('Practice note from the walk');
      await page.locator('#qc-v2 [data-tag="meaning_listening"]').click();
      await page.locator('#qc-submit').click();
      assert(await page.evaluate(() => day(date).quickCaptureEntries.some(
        note => note.time === '12:40' && note.tags.includes('meaning_listening'),
      )));
      await next.click();
      await page.locator('#focusLibraryOpen').click();
      const prayerName = lang === 'ko' ? '힘이 필요한 날' : 'Days when I need strength';
      assert.ok((await page.locator('#tourCopy').innerText()).includes(prayerName));
      await page.locator('.prayer-row-main').filter({hasText: prayerName}).click();
      assert(await page.locator('.prayer-record-text').count() >= 2);
      await next.click();
      await page.locator('.rv-timeline img.kona-sheep-icon').first().waitFor();
      assert.equal(await page.locator('.rv-anchor-text').first().innerText(), width === 320 ? sampleAnchor : anchor);
      assert.match(await page.locator('#tourCopy').innerText(), /오늘도 힘 주셔서 감사해요|giving me strength today/);
      await page.screenshot({ path: output + '/' + width + '-review.png' });
      await next.click();
      await next.click();
      assert.equal(await page.locator('#guidedTour').isVisible(), false);
      assert.equal(await page.evaluate(anchorText => Object.keys(localStorage).some(key => {
        const value = String(localStorage.getItem(key));
        return value.includes(anchorText) || /tour-appointment|tour-prayer-session|Practice scripture reflection|Practice note from the walk/.test(value);
      }), anchor), false);
      assert.deepEqual(errors, []);
      console.log('PASS', width, lang, colorScheme);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
