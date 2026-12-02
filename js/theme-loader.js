import { supabase } from './lib/supabase.js';

const CACHE_KEY = 'nobleigwe-published-themes';

function selectedMode() {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

function assignThemeKeys() {
  let index = 0;
  const assign = (element) => {
    if (!element.matches || ['SCRIPT', 'STYLE', 'LINK', 'META'].includes(element.tagName)) return;
    if (!element.dataset.themeKey) {
      const id = element.id ? element.id.toLowerCase().replace(/[^a-z0-9]+/g, '-') : '';
      element.dataset.themeKey = id ? `id-${id}` : `auto-${String(++index).padStart(4, '0')}`;
    }
  };
  document.querySelectorAll('body *').forEach(assign);
  const observer = new MutationObserver((records) => records.forEach((record) =>
    record.addedNodes.forEach((node) => {
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      assign(node);
      node.querySelectorAll?.('*').forEach(assign);
    }),
  ));
  observer.observe(document.body, { childList: true, subtree: true });
}

function colorWithOpacity(color, opacity = 100) {
  if (opacity >= 100) return color;
  const match = /^#([\da-f]{6})$/i.exec(color || '');
  if (!match) return color;
  const value = Number.parseInt(match[1], 16);
  return `rgba(${value >> 16}, ${(value >> 8) & 255}, ${value & 255}, ${opacity / 100})`;
}

function applyTheme(theme) {
  if (!theme || typeof theme !== 'object') return;
  const root = document.documentElement;
  Object.entries(theme).forEach(([key, value]) => {
    if (key === 'elements' || key === 'logo_url' || key.endsWith('-opacity') || typeof value !== 'string' || !value) return;
    root.style.setProperty(`--theme-${key}`, colorWithOpacity(value, theme[`${key}-opacity`] ?? 100));
  });
  const elements = theme.elements || {};
  let style = document.getElementById('published-theme-element-overrides');
  if (!style) {
    style = document.createElement('style');
    style.id = 'published-theme-element-overrides';
    document.head.append(style);
  }
  const rules = [];
  const safeColor = (value) => /^#[\da-f]{6}$/i.test(value || '') ? value : '';
  Object.entries(elements).forEach(([key, colors]) => {
    const themeSelector = selectedMode() === 'light' ? "html[data-theme='light']" : "html:not([data-theme='light'])";
    const selector = `${themeSelector} body [data-theme-key="${key.replace(/[^a-zA-Z0-9_-]/g, '')}"]`;
    const text = safeColor(colors.text);
    const background = safeColor(colors.background);
    const border = safeColor(colors.border);
    const hover = safeColor(colors.hover);
    if (text) rules.push(`${selector}{--theme-element-text:${text};color:var(--theme-element-text) !important;-webkit-text-fill-color:var(--theme-element-text) !important;}`);
    if (background) rules.push(`${selector}{--theme-element-background:${background};background-color:var(--theme-element-background) !important;}`);
    if (border) rules.push(`${selector}{--theme-element-border:${border};border-color:var(--theme-element-border) !important;}`);
    if (hover) rules.push(`${selector}{--theme-element-hover:${hover};}${selector}:hover{color:var(--theme-element-hover) !important;border-color:var(--theme-element-hover) !important;}`);
    const hoverBackground = safeColor(colors.hoverBackground);
    if (hoverBackground) rules.push(`${selector}{--theme-element-hover-background:${hoverBackground};}${selector}:hover{background-color:var(--theme-element-hover-background) !important;}`);

  });
  style.textContent = rules.join('\n');
}

async function loadPublishedThemes() {
  const { data, error } = await supabase
    .from('site_themes')
    .select('mode,tokens')
    .eq('status', 'published');
  if (error) throw error;
  const themes = {};
  (data || []).forEach((row) => { themes[row.mode] = row.tokens; });
  return themes;
}

let cachedThemes = {};

window.addEventListener('site-theme-change', (event) => {
  const mode = event.detail?.mode;
  if (mode && cachedThemes[mode]) applyTheme(cachedThemes[mode]);
});

async function start() {
  assignThemeKeys();
  let themes = {};
  try {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) themes = JSON.parse(cached);
  } catch {}
  cachedThemes = themes;
  const mode = selectedMode();
  if (themes[mode]) applyTheme(themes[mode]);
  try {
    const fresh = await loadPublishedThemes();
    themes = { ...themes, ...fresh };
    cachedThemes = themes;
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(themes)); } catch {}
    const activeMode = selectedMode();
    if (themes[activeMode]) applyTheme(themes[activeMode]);
    window.dispatchEvent(new CustomEvent('site-theme-assets-refresh', { detail: { mode: activeMode } }));
    window.dispatchEvent(new CustomEvent('site-theme-assets-refresh', { detail: { mode: activeMode } }));
  } catch {
    // Keep the cached or CSS theme when Supabase is unavailable.
  }
}

const isEditorPreview = new URLSearchParams(window.location.search).has('theme-editor-preview');
if (!isEditorPreview) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
}
