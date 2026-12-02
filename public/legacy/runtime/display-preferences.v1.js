/* Shared by the initial paint, Settings, and device-settings backups. */
const KonaDisplay = (() => {
  const key = 'kona.legacy.v1.kona.display.v1';
  const choices = {
    theme: ['system', 'light', 'dark'],
    size: ['13.5', '15', '17', '19'],
    spacing: ['compact', 'standard', 'relaxed'],
    skin: ['original', 'sand', 'mist'],
    font: ['pretendard', 'system', 'batang', 'gaegu'],
  };
  const defaults = {theme: 'system', size: '13.5', spacing: 'compact', motion: false, skin: 'original', font: 'pretendard'};

  function normalize(value) {
    const result = {...defaults};
    for (const [name, options] of Object.entries(choices)) {
      if (options.includes(value?.[name])) result[name] = value[name];
    }
    result.motion = value?.motion === true;
    return result;
  }

  function valid(value) {
    return !!value && typeof value.motion === 'boolean' &&
      choices.theme.includes(value.theme) && choices.size.includes(value.size) &&
      choices.spacing.includes(value.spacing) &&
      ['skin', 'font'].every(name => !Object.hasOwn(value, name) || choices[name].includes(value[name]));
  }

  function read() {
    try {
      return normalize(JSON.parse(window.localStorage.getItem(key)));
    } catch {
      return {...defaults};
    }
  }

  return {key, defaults, normalize, valid, read};
})();

(() => {
  const media = matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  const colors = {
    original: ['#faf8f3', '#18231f'],
    sand: ['#f7eee3', '#26201b'],
    mist: ['#edf2f8', '#1c2330'],
  };
  function apply() {
    const prefs = KonaDisplay.read();
    const dark = prefs.theme === 'dark' || (prefs.theme === 'system' && media.matches);
    root.dataset.appearance = dark ? 'dark' : 'light';
    root.dataset.skin = prefs.skin;
    root.dataset.uiFont = prefs.font;
    root.dataset.reducedMotion = String(prefs.motion);
    root.dataset.uiEnlarged = String(prefs.size !== '13.5');
    root.style.colorScheme = dark ? 'dark' : 'light';
    // Gaegu's handwriting has smaller glyphs at the same CSS size.
    const textSize = Number(prefs.size);
    const opticalSize = prefs.font === 'gaegu' ? Math.min(textSize * 1.12, 19) : textSize;
    root.style.setProperty('--kona-ui-scale', String(opticalSize / 13.5));
    root.style.setProperty('--reading-line', String({compact: 1.225, standard: 1.45, relaxed: 1.7}[prefs.spacing]));
    document.querySelector('meta[name="theme-color"]').content = colors[prefs.skin][Number(dark)];
  }
  apply();
  media.addEventListener('change', apply);
  window.addEventListener('storage', event => {
    if (event.storageArea === window.localStorage && (event.key === KonaDisplay.key || event.key === null)) apply();
  });
})();
