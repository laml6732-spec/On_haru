import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';

const url = process.env.ONHARU_URL || 'http://127.0.0.1:8080/legacy/';
const executablePath = [process.env.CHROME_PATH, chromium.executablePath(), '/usr/bin/chromium'].find(path => path && existsSync(path));
const browser = await chromium.launch({executablePath, args: ['--no-sandbox']});
try {
  for (const [width, language] of [[390, 'ko'], [1024, 'en']]) {
    const context = await browser.newContext({
      viewport: {width, height: 844}, isMobile: width < 600, hasTouch: width < 600,
      timezoneId: 'Pacific/Honolulu', serviceWorkers: 'block'
    });
    await context.addInitScript(lang => localStorage.setItem('kona.legacy.v1.kona.language.v1', lang), language);
    const page = await context.newPage();
    page.setDefaultTimeout(6500);
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    await page.route('**/*', route => new URL(route.request().url()).origin === new URL(url).origin ? route.continue() : route.abort());
    await page.goto(url, {waitUntil: 'domcontentloaded'});
    await page.waitForFunction(() => typeof window.konaPushPageHistory === 'function');
    await page.evaluate(() => {
      document.querySelector('#launchScreen')?.remove();
      document.querySelector('#tutorialModal').hidden = true;
      db.prayers.push({id: 'qa-prayer-back', title: 'QA prayer', since: date, count: 0, responseLogs: []});
      day(date).quickCaptureEntries = [{id: 'qa-back-note', date, title: 'QA note',
        text: 'Example', createdAt: date+'T12:00:00Z', tags: []}];
      render();
    });
    const node = selector => page.locator(selector);
    const open = selector => node(selector).click();
    const wait = (selector, state = 'visible') => node(selector).waitFor({state});
    const tab = name => open('.tabs [data-page="'+name+'"]');
    const expectDepth = depth => page.waitForFunction(wanted => (history.state?.konaOverlay?.depth || 0) === wanted, depth);
    const back = async depth => {
      await page.goBack();
      await expectDepth(depth);
    };

    await open('#captureScheduleLink summary');
    await expectDepth(1);
    await back(0);
    assert.equal(await node('#captureScheduleLink').evaluate(el => el.open), false);
    await wait('#page-capture.active');

    await tab('focus');
    await open('#kindSeg [data-kind=prayer]');
    await open('#focusLibraryOpen');
    await open('#focusLibraryModal .prayer-row-main');
    await expectDepth(2);
    await open('#focusLibraryModal .prayer-add-response');
    await expectDepth(3);
    await back(2);
    await wait('#prayerDetailResponseForm', 'hidden');
    await wait('#prayerDetailHeading');
    await back(1);
    await wait('#focusLibraryModal .prayer-row-main');
    await back(0);
    await wait('#focusLibraryModal', 'hidden');
    await wait('#page-focus.active');
    await back(0);
    await wait('#page-capture.active');

    await tab('today');
    await open('#quickAddEvent');
    await expectDepth(1);
    await back(0);
    await wait('#eventFormModal', 'hidden');
    await wait('#page-today.active');
    await open('#quickAddEvent');
    await expectDepth(1);
    await open('#eventFormModal .close');
    await expectDepth(0);
    await back(0);
    await wait('#page-capture.active');

    await tab('records');
    await open('#rev-notebook');
    await open('.notebook-add');
    await node('#konaActionInputField').fill('Draft survives Back');
    await expectDepth(1);
    await back(0);
    await wait('#konaActionInputModal', 'hidden');
    await open('.notebook-add');
    assert.equal(await node('#konaActionInputField').inputValue(), 'Draft survives Back');
    await open('.notebook-draft-discard');
    await wait('dialog.onharu-native-replacement[open]');
    await expectDepth(2);
    await back(1);
    await wait('dialog.onharu-native-replacement', 'hidden');
    assert.equal(await node('#konaActionInputField').inputValue(), 'Draft survives Back');
    await back(0);
    await wait('#new-notebook-page');
    await back(0);
    await wait('#page-capture.active');

    await open('.app-settings-shortcut');
    await expectDepth(1);
    await open('.reflection-settings-open');
    await expectDepth(2);
    await back(1);
    await wait('#weeklyReflectionSettingsModal', 'hidden');
    await wait('#kx-settings[open]');
    await back(0);
    await wait('#kx-settings[open]', 'hidden');
    await wait('#page-capture.active');
    await open('.app-settings-shortcut');
    await expectDepth(1);
    await page.evaluate(() => window.konaNavigateFromSettings('records'));
    await expectDepth(0);
    await wait('#page-records.active');
    await back(0);
    await wait('#page-capture.active');

    await tab('records');
    await open('#rev-archive');
    await open('.archive-filter-disclosure summary');
    await expectDepth(1);
    await back(0);
    await wait('.archive-filter-disclosure[open]', 'hidden');
    await page.evaluate(() => window.konaOpenArchiveRecord(date, 'qa-back-note'));
    await wait('.archive-back');
    await expectDepth(1);
    await back(0);
    await wait('.archive-back', 'hidden');
    await wait('#archive-search-results .archive-search-result');
    await open('#sm-library-entry');
    await wait('#sm-list');
    await open('#sm-list button:first-child');
    await expectDepth(2);
    await back(1);
    await wait('#sm-list');
    await back(0);
    await wait('#sm-overlay', 'hidden');
    await wait('#page-records.active');
    await back(0);
    await wait('#page-capture.active');

    assert.deepEqual(errors, []);
    console.log('PASS', width, language, 'prayer, schedule, archive, notebook draft, confirmation, settings, scripture and tab history');
    await context.close();
  }
} finally {
  await browser.close();
}
