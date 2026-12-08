/*
 * Shared theme runtime. Loaded as a classic (blocking) script in the <head> of EVERY public page,
 * before any stylesheet paints. It is the single place that:
 *   - decides the mode (saved choice -> prefers-color-scheme -> dark) and sets it on <html>,
 *   - applies / clears published theme tokens (--theme-*) and per-element overrides,
 *   - fills the two logo slots (.logo-for-dark / .logo-for-light) with their custom artwork.
 * theme-toggle.js, theme-loader.js and the admin preview all call window.NobleTheme instead of
 * keeping their own copies of this logic.
 */
(() => {
  const root = document.documentElement;
  const MODE_KEY = 'nobleigwe-theme';
  const CACHE_KEY = 'nobleigwe-published-themes';
  const SITE_LOGO_KEY = 'nobleigwe-site-logo';
  const OVERRIDE_STYLE_ID = 'noble-element-overrides';
  const HEX = /^#[\da-f]{6}$/i;
  const MODES = ['dark', 'light'];
  const isEditorPreview = new URLSearchParams(window.location.search).has('theme-editor-preview');

  root.classList.add('js');

  const prefersLight = () => {
    try {
      return window.matchMedia('(prefers-color-scheme: light)').matches;
    } catch {
      return false;
    }
  };

  function readSavedMode() {
    try {
      const saved = localStorage.getItem(MODE_KEY);
      return MODES.includes(saved) ? saved : '';
    } catch {
      return '';
    }
  }

  function readCache() {
    try {
      const parsed = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  // Published themes: kept in memory too, so toggling still works when localStorage is blocked.
  let memoryThemes = null;
  const getThemes = () => memoryThemes || readCache();
  function setThemes(themes) {
    memoryThemes = themes && typeof themes === 'object' ? themes : {};
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(memoryThemes));
    } catch {
      /* ignore */
    }
  }

  const currentMode = () => (root.dataset.theme === 'light' ? 'light' : 'dark');

  function setMode(mode, persist = false) {
    const next = mode === 'light' ? 'light' : 'dark';
    root.dataset.theme = next;
    root.style.colorScheme = next;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = next === 'light' ? '#f7f7f5' : '#000000';
    if (persist) {
      try {
        localStorage.setItem(MODE_KEY, next);
      } catch {
        /* Private mode: the choice just will not persist. */
      }
    }
    return next;
  }

  function withOpacity(color, opacity) {
    const match = HEX.exec(color);
    if (!match || !(opacity < 100)) return color;
    const value = Number.parseInt(match[0].slice(1), 16);
    return `rgba(${value >> 16}, ${(value >> 8) & 255}, ${value & 255}, ${opacity / 100})`;
  }

  // Every --theme-* property this script has put on <html>, so the next apply can remove them.
  // Without this, tokens of the previous mode stay behind as inline styles (which beat the
  // stylesheet) whenever the new mode has no published tokens.
  let appliedProperties = [];

  function clearTokens() {
    appliedProperties.forEach((property) => root.style.removeProperty(property));
    appliedProperties = [];
    document.getElementById(OVERRIDE_STYLE_ID)?.remove();
  }

  function elementRules(elements, mode) {
    const scope = mode === 'light' ? "html[data-theme='light']" : "html:not([data-theme='light'])";
    const rules = [];
    Object.entries(elements || {}).forEach(([key, colors]) => {
      if (!colors || typeof colors !== 'object') return;
      const safeKey = key.replace(/[^a-zA-Z0-9_-]/g, '');
      const selector = `${scope} body [data-theme-key="${safeKey}"]`;
      const pick = (name) => (HEX.test(colors[name] || '') ? colors[name] : '');
      const text = pick('text');
      const background = pick('background');
      const border = pick('border');
      const hover = pick('hover');
      const hoverBackground = pick('hoverBackground');
      if (text)
        rules.push(
          `${selector}{color:${text} !important;-webkit-text-fill-color:${text} !important;}`,
        );
      if (background) rules.push(`${selector}{background-color:${background} !important;}`);
      if (border) rules.push(`${selector}{border-color:${border} !important;}`);
      if (hover)
        rules.push(
          `${selector}:hover{color:${hover} !important;border-color:${hover} !important;}`,
        );
      if (hoverBackground)
        rules.push(`${selector}:hover{background-color:${hoverBackground} !important;}`);
    });
    return rules;
  }

  function applyTokens(tokens, mode = currentMode()) {
    clearTokens();
    if (!tokens || typeof tokens !== 'object') return;
    Object.entries(tokens).forEach(([key, value]) => {
      if (key === 'elements' || key === 'logo_url' || key.endsWith('-opacity')) return;
      if (typeof value !== 'string' || !value) return;
      const property = `--theme-${key}`;
      root.style.setProperty(property, withOpacity(value, Number(tokens[`${key}-opacity`] ?? 100)));
      appliedProperties.push(property);
    });
    const rules = elementRules(tokens.elements, mode);
    if (rules.length) {
      const style = document.createElement('style');
      style.id = OVERRIDE_STYLE_ID;
      style.textContent = rules.join('\n');
      document.head.append(style);
    }
  }

  // ----- Logos -----
  // Both logos are in the markup. CSS shows the one that matches <html data-theme>. A custom logo
  // (uploaded in the admin) only ever goes into the slot of its own mode, so a dark-background
  // logo can never be displayed on a light page, whatever order the scripts finish in.
  function customLogos(themes = getThemes(), siteLogo = readSiteLogo()) {
    const own = (mode) => {
      const value = themes?.[mode]?.logo_url;
      return typeof value === 'string' ? value.trim() : '';
    };
    return { dark: own('dark') || siteLogo, light: own('light') };
  }

  let memorySiteLogo = null;

  function readSiteLogo() {
    if (memorySiteLogo !== null) return memorySiteLogo;
    try {
      return (localStorage.getItem(SITE_LOGO_KEY) || '').trim();
    } catch {
      return '';
    }
  }

  function saveSiteLogo(url) {
    memorySiteLogo = String(url || '').trim();
    try {
      if (memorySiteLogo) localStorage.setItem(SITE_LOGO_KEY, memorySiteLogo);
      else localStorage.removeItem(SITE_LOGO_KEY);
    } catch {
      /* ignore */
    }
  }

  let logosSettled = false;
  function settleLogos() {
    logosSettled = true;
    root.classList.add('logos-ready');
  }

  function applyLogos(logos = customLogos()) {
    const slots = [
      ['dark', '.logo-img.logo-for-dark'],
      ['light', '.logo-img.logo-for-light'],
    ];
    const pending = [];
    slots.forEach(([mode, selector]) => {
      document.querySelectorAll(selector).forEach((image) => {
        const builtIn = image.dataset.builtinSrc || image.getAttribute('src') || '';
        const target = logos[mode] || builtIn;
        if (image.getAttribute('src') === target) return;
        image.onerror = () => {
          image.onerror = null;
          if (image.getAttribute('src') !== builtIn) image.setAttribute('src', builtIn);
        };
        if (mode === currentMode()) {
          pending.push(
            new Promise((resolve) => {
              image.addEventListener('load', resolve, { once: true });
              image.addEventListener('error', resolve, { once: true });
            }),
          );
        }
        image.setAttribute('src', target);
      });
    });
    if (!pending.length) {
      settleLogos();
      return;
    }
    // Never leave the logo hidden: reveal after the custom image loads, or after 1.5 s at most.
    Promise.race([
      Promise.all(pending),
      new Promise((resolve) => window.setTimeout(resolve, 1500)),
    ]).then(settleLogos);
  }

  // ----- Boot (runs before first paint) -----
  const mode = setMode(readSavedMode() || (prefersLight() ? 'light' : 'dark'));
  if (!isEditorPreview) applyTokens(readCache()[mode], mode);
  const initialLogos = customLogos();
  // While a custom logo for the active mode is still being swapped in, hide that slot so the
  // built-in artwork never flashes first.
  if (initialLogos[mode]) root.classList.add('has-custom-logo');
  else root.classList.add('logos-ready');
  // Failsafe: whatever happens to the scripts, the logo is never left hidden.
  window.setTimeout(settleLogos, 3000);

  window.NobleTheme = Object.freeze({
    MODES,
    isEditorPreview,
    currentMode,
    setMode,
    applyTokens,
    clearTokens,
    getThemes,
    setThemes,
    customLogos,
    applyLogos,
    saveSiteLogo,
    get logosSettled() {
      return logosSettled;
    },
  });
})();
