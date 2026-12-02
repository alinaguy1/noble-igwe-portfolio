import { createDefaultThemes, TOKEN_GROUPS, TOKEN_LABELS } from './token-defaults.js';
import { TokenStore } from './token-store.js';
import { PreviewBridge } from './preview-bridge.js';
import { renderInspector } from './inspector.js';
import { loadThemeRows, saveThemeDraft, publishTheme } from './supabase-service.js';

const root = document.querySelector('#tab-themes');
if (!root) throw new Error('Site Contents editor markup is missing.');

const $ = (selector) => root.querySelector(selector);
const baseDefaults = createDefaultThemes();
const defaults = createDefaultThemes();
const frame = $('#theme-preview-frame');
const status = $('#theme-editor-status');
const tokenList = $('#theme-token-groups');
const inspector = $('#theme-editor-inspector');
let selected = null;
let saveTimer;
let store;

function setStatus(message, isError = false) {
  status.textContent = message;
  status.classList.toggle('error', isError);
}

function contrastRatio(first, second) {
  const luminance = (hex) => {
    const values = hex.replace('#', '').match(/.{2}/g).map((part) => parseInt(part, 16) / 255)
      .map((value) => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    return .2126 * values[0] + .7152 * values[1] + .0722 * values[2];
  };
  const a = luminance(first), b = luminance(second);
  return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
}

function updateContrast(tokens, selection = null) {
  const warning = $('#theme-contrast-warning');
  const pairs = [
    ['Primary text', 'text-primary', 'page-bg'],
    ['Muted text', 'text-muted', 'page-bg'],
    ['Navigation', 'nav-text', 'nav-bg'],
    ['Hero title', 'hero-title', 'hero-bg'],
    ['Hero copy', 'hero-copy', 'hero-bg'],
    ['Contact copy', 'contact-copy', 'contact-bg'],
    ['About copy', 'about-copy', 'about-bg'],
    ['Form text', 'form-text', 'form-bg'],
    ['Button text', 'button-text', 'button-bg'],
    ['Footer text', 'footer-text', 'footer-bg'],
    ['Heading text', 'heading-text', 'page-bg'],
    ['Body text', 'body-text', 'page-bg'],
  ];
  const failures = pairs.flatMap(([label, foreground, background]) => {
    const textColor = tokens[foreground];
    const backgroundColor = tokens[background];
    if (!/^#[\da-f]{6}$/i.test(textColor || '') || !/^#[\da-f]{6}$/i.test(backgroundColor || '')) return [];
    const ratio = contrastRatio(textColor, backgroundColor);
    return ratio < 4.5 ? [`${label} ${ratio.toFixed(2)}:1`] : [];
  });
  if (selection) {
    const colors = tokens.elements?.[selection.key] || {};
    const textColor = colors.text || selection.text;
    const backgroundColor = colors.background || selection.background;
    if (/^#[\da-f]{6}$/i.test(textColor || '') && /^#[\da-f]{6}$/i.test(backgroundColor || '')) {
      const ratio = contrastRatio(textColor, backgroundColor);
      if (ratio < 4.5) failures.push(`${selection.name} ${ratio.toFixed(2)}:1`);
    }
  }
  warning.textContent = failures.length
    ? `WCAG AA warning: low contrast for ${failures.join(', ')}. Aim for at least 4.5:1.`
    : 'WCAG AA contrast checks pass for the configured text and background pairs.';
  warning.classList.toggle('theme-editor-warning', failures.length > 0);
}

function scheduleSave() {
  clearTimeout(saveTimer);
  setStatus('Draft changes pending…');
  saveTimer = setTimeout(async () => {
    try {
      await saveThemeDraft(store.mode, store.current);
      setStatus('Draft saved automatically.');
    } catch (error) {
      setStatus(`Draft could not be saved: ${error.message}`, true);
    }
  }, 650);
}

async function saveBothDrafts() {
  clearTimeout(saveTimer);
  try {
    await Promise.all(['light', 'dark'].map((mode) => saveThemeDraft(mode, store.themes[mode])));
    setStatus('Light and Dark drafts saved.');
  } catch (error) {
    setStatus(`Draft could not be saved: ${error.message}`, true);
  }
}

function refresh(tokens, mode) {
  frame.dataset.mode = mode;
  bridge.apply(tokens, mode);
  updateContrast(tokens, selected);
  scheduleSave();
}

const bridge = new PreviewBridge(frame, (selection) => {
  selected = selection;
  renderSelected();
});

function renderTokens() {
  tokenList.replaceChildren();
  TOKEN_GROUPS.forEach((group) => {
    const section = document.createElement('section');
    section.className = 'theme-token-group';
    const title = document.createElement('h3');
    title.textContent = group.label;
    section.append(title);
    group.tokens.forEach((key) => {
      const row = document.createElement('label');
      row.className = 'theme-token-control';
      const name = document.createElement('span');
      name.textContent = TOKEN_LABELS[key];
      const picker = document.createElement('input');
      picker.type = 'color';
      picker.value = store.current[key] || '#000000';
      picker.setAttribute('aria-label', `${TOKEN_LABELS[key]} color`);
      const hex = document.createElement('input');
      hex.type = 'text';
      hex.value = store.current[key] || '';
      hex.maxLength = 7;
      hex.setAttribute('aria-label', `${TOKEN_LABELS[key]} hex value`);
      picker.addEventListener('input', () => { hex.value = picker.value; store.updateToken(key, picker.value); });
      hex.addEventListener('change', () => {
        if (/^#[\da-f]{6}$/i.test(hex.value)) { picker.value = hex.value; store.updateToken(key, hex.value); }
      });
      const opacity = document.createElement('input');
      opacity.type = 'range';
      opacity.min = '0';
      opacity.max = '100';
      opacity.value = String(store.current[`${key}-opacity`] ?? 100);
      opacity.className = 'theme-editor-opacity';
      opacity.setAttribute('aria-label', `${TOKEN_LABELS[key]} opacity`);
      const opacityLabel = document.createElement('span');
      opacityLabel.className = 'theme-token-opacity-label';
      opacityLabel.textContent = 'Opacity';
      const opacityValue = document.createElement('output');
      opacityValue.className = 'theme-token-opacity-value';
      opacityValue.textContent = `${opacity.value}%`;
      opacity.addEventListener('input', () => {
        opacityValue.textContent = `${opacity.value}%`;
        store.updateToken(`${key}-opacity`, Number(opacity.value));
      });
      const reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'theme-token-reset';
      reset.textContent = 'Reset';
      reset.addEventListener('click', () => {
        store.resetToken(key, baseDefaults[store.mode][key], baseDefaults[store.mode][`${key}-opacity`] ?? 100);
        renderTokens();
      });
      row.append(name, picker, hex, opacityLabel, opacity, opacityValue, reset);
      section.append(row);
    });
    tokenList.append(section);
  });
}

function renderSelected() {
  if (!selected) {
    renderInspector(inspector, null, {}, () => {});
    return;
  }
  const colors = store.current.elements?.[selected.key] || {
    text: selected.text,
    background: selected.background,
    border: selected.border,
    hover: '',
  };
  renderInspector(inspector, selected, colors, (property, value) => {
    store.updateElement(selected.key, property, value);
  });
  updateContrast(store.current, selected);
}

store = new TokenStore(defaults, refresh);

async function initialize() {
  try {
    const rows = await loadThemeRows();
    rows
      .sort((first, second) => (first.status === 'published' ? -1 : 1) - (second.status === 'published' ? -1 : 1))
      .forEach((row) => {
        if (!row.tokens || !defaults[row.mode]) return;
        const merged = { ...defaults[row.mode], ...row.tokens };
        merged.elements = { ...defaults[row.mode].elements, ...row.tokens.elements };
        defaults[row.mode] = merged;
      });
  } catch (error) {
    setStatus(`Could not load saved themes: ${error.message}. Defaults remain available.`, true);
  }
  store = new TokenStore(defaults, refresh);
  renderTokens();
  bridge.navigate('home');
  bridge.apply(store.current, store.mode);
  updateContrast(store.current);
  $('#theme-mode').addEventListener('change', (event) => {
    store.setMode(event.target.value);
    renderTokens();
    renderSelected();
  });
  $('#theme-page').addEventListener('change', (event) => bridge.navigate(event.target.value));
  $('#theme-device').addEventListener('change', (event) => {
    const widths = { desktop: '100%', tablet: '768px', mobile: '390px' };
    $('.theme-editor-frame-wrap').style.width = widths[event.target.value];
  });
  $('#theme-zoom').addEventListener('input', (event) => {
    $('.theme-editor-frame-wrap').style.transform = `scale(${Number(event.target.value) / 100})`;
  });
  $('#theme-undo').addEventListener('click', async () => { store.undo(); renderTokens(); renderSelected(); await saveBothDrafts(); });
  $('#theme-redo').addEventListener('click', async () => { store.redo(); renderTokens(); renderSelected(); await saveBothDrafts(); });
  $('#duplicate-light-dark').addEventListener('click', async () => { store.duplicate('light', 'dark'); renderTokens(); await saveBothDrafts(); });
  $('#duplicate-dark-light').addEventListener('click', async () => { store.duplicate('dark', 'light'); renderTokens(); await saveBothDrafts(); });
  $('#theme-reset').addEventListener('click', () => {
    if (window.confirm(`Reset the ${store.mode} theme to its original defaults?`)) { store.resetMode(createDefaultThemes()[store.mode]); renderTokens(); }
  });
  $('#theme-publish').addEventListener('click', async () => {
    const button = $('#theme-publish');
    button.disabled = true;
    try {
      clearTimeout(saveTimer);
      await saveThemeDraft(store.mode, store.current);
      await publishTheme(store.mode, store.current);
      setStatus(`${store.mode[0].toUpperCase() + store.mode.slice(1)} theme published. New page loads will use these colors.`);
    } catch (error) {
      setStatus(`Publish failed: ${error.message}`, true);
    } finally {
      button.disabled = false;
    }
  });
  $('#theme-preview-reload').addEventListener('click', () => bridge.navigate($('#theme-page').value));
  renderInspector(inspector, null, {}, () => {});
}

window.addEventListener('admin-auth-ready', (event) => {
  if (event.detail?.signedIn && !root.dataset.initialized) {
    root.dataset.initialized = 'true';
    initialize();
  }
});
if (!document.querySelector('#login-panel')?.hidden) {
  window.addEventListener('admin-auth-ready', (event) => {
    if (!event.detail?.signedIn) root.dataset.initialized = '';
  });
} else {
  initialize();
}
