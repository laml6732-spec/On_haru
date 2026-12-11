/* Give each open overlay one browser history entry, without changing the app URL. */
(() => {
  const session = String(performance.timeOrigin);
  const visible = element => !!element?.getClientRects().length;
  const closeDetails = element => { element.open = false; };
  const click = element => element.click();
  const prayerPanel = '.prayer-response-form:not([hidden]),.prayer-inline-edit:not([hidden]),.prayer-inline-confirm:not([hidden])';
  const pageMenus = '.rv-entry-menu[open],.kona-more[open],#captureScheduleLink[open],.archive-filter-disclosure[open],.kona-note-schedule[open]';

  function layers() {
    const result = [];
    const add = (element, close) => { if (visible(element)) result.push(() => close(element)); };
    const find = selector => document.querySelector(selector);

    add(find('#page-capture.lite-composing .lite-compose-back'), click);
    add(find('body.morning-prayer-setup .lite-morning-back:not([hidden])'), click);
    add(find('#page-capture.lite-composing .kona-capture-tags button[aria-expanded="true"]'), click);
    add(find('.archive-detail .archive-back'), click);
    add(find('#recordPreview:not([hidden])'), closeRecordPreview);
    add(find('#rv-review-filter-panel:not([hidden])'),
      element => find('[aria-controls="'+element.id+'"]')?.click());
    document.querySelectorAll(pageMenus).forEach(element => { if (!element.closest('.modal-under')) add(element, closeDetails); });
    add(find('#kx-settings[open]'), closeDetails);

    for (const sheet of konaVisibleSheets()) {
      add(sheet, element => {
        const close = [...element.querySelectorAll('.sheet .top .close,[data-close]')].find(visible);
        if (close) close.click();
        else if (element.id === 'tutorialModal') closeTutorial();
        else closeSheet(element.id);
      });
      sheet.querySelectorAll(pageMenus).forEach(element => add(element, closeDetails));
      sheet.querySelectorAll('.kona-emoji-more[aria-expanded="true"]').forEach(element => add(element, click));
      sheet.querySelectorAll('details[open]').forEach(element=>{if(!element.matches(pageMenus)&&!element.matches('.prayer-detail-more'))add(element,closeDetails)});
      if (sheet.id !== 'focusLibraryModal') continue;
      add(sheet.querySelector('.prayer-back:not([hidden])'), click);
      sheet.querySelectorAll(prayerPanel).forEach(element => {
        add(element, panel => {
          if (panel.matches('.prayer-response-form')) sheet.querySelector('.prayer-detail-toolbar .prayer-add-response')?.click();
          else {
            const cancel = panel.querySelector('button');
            cancel?.click();
          }
        });
      });
      add(sheet.querySelector('.prayer-detail-more[open]'), closeDetails);
    }

    const scripture = find('.sm-overlay[data-back-depth]:not([hidden])');
    if (visible(scripture)) {
      for (let step = 0; step < Number(scripture.dataset.backDepth); step++) {
        add(scripture, element => element.querySelector('.sm-back').click());
      }
    }
    document.querySelectorAll('dialog.onharu-native-replacement[open]').forEach(dialog => {
      add(dialog, element => element.querySelector('.onharu-dialog-cancel').click());
    });
    return result;
  }

  const depthAt = state => state?.konaOverlay?.session === session ? state.konaOverlay.depth : 0;
  let depth = 0;
  let cleaning = false;
  const pageEntries = [];

  function sync() {
    if (cleaning) return;
    const wanted = layers().length;
    if (wanted < depth) {
      cleaning = true;
      history.go(wanted - depth);
      return;
    }
    while (depth < wanted) {
      const next = depth + 1;
      history.pushState({...history.state, konaOverlay: {session, depth: next}}, '', location.href);
      depth = next;
    }
  }

  // A sheet can close and navigate to another tab in the same click. Put the
  // new tab after the underlying page entry, so closed sheets don't leave Back steps.
  window.konaPushPageHistory = state => {
    if (!depth && !cleaning) {
      history.pushState(state, '', location.href);
      return;
    }
    pageEntries.push(state);
    if (!cleaning) {
      cleaning = true;
      history.go(-depth);
    }
  };

  window.konaConsumeOverlayBack = state => {
    const previous = depth;
    depth = depthAt(state);
    if (!previous && !depth && !cleaning) return false;
    if (cleaning) {
      cleaning = false;
      if (pageEntries.length) {
        if (depth) {
          cleaning = true;
          history.go(-depth);
          return true;
        }
        pageEntries.splice(0).forEach(state => history.pushState(state, '', location.href));
      }
    } else if (depth < previous) {
      // Resolve from the current UI after each close. A parent can disappear
      // with its children, or re-render into a new element.
      for (let count = previous - depth; count > 0; count--) {
        const current = layers();
        if (current.length <= depth) break;
        current.at(-1)();
      }
    }
    sync();
    return true;
  };

  document.addEventListener('click', event => {
    document.querySelectorAll('.rv-entry-menu[open]').forEach(menu => {
      if (!menu.contains(event.target)) closeDetails(menu);
    });
  }, true);
  new MutationObserver(sync).observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['hidden','open','data-back-depth','aria-expanded']
  });
  sync();
})();
