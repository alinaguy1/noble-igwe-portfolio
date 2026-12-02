import { supabase } from './lib/supabase.js';

const CACHE_KEY = 'nobleigwe-published-themes';

function selectedMode() {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

function assignThemeKeys() {
  let index = 0;
  document.querySelectorAll('body *').forEach((element) => {
    if (['SCRIPT', 'STYLE', 'LINK', 'META'].includes(element.tagName)) return;
    if (!element.dataset.themeKey) {
      const id = element.id ? element.id.toLowerCase().replace(/[^a-z0-9]+/g, '-') : '';
      element.dataset.themeKey = id ? `id-${id}` : `auto-${String(++index).padStart(4, '0')}`;
    }
  });
}

function colorWithOpacity(color, opacity = 100) {
  if (opacity >= 100) return color;
  const match = /^#([\\da-f]{6})$/i.exec(color || '');
  if (!match) return color;
  const value = Number.parseInt(match[1], 16);
  return `rgba(${value >> 16}, ${(value >> 8) & 255}, ${value & 255}, ${opacity / 100})`;
}

function applyTheme(theme) {
  if (!theme || typeof theme !== 'object') return;
  const root = document.documentElement;
  Object.entries(theme).forEach(([key, value]) => {
    if (key === 'elements' || key.endsWith('-opacity') || typeof value !== 'string' || !value) return;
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
  Object.entries(elements).forEach(([key, colors]) => {
    const selector = `[data-theme-key="${key.replace(/[^a-zA-Z0-9_-]/g, '')}"]`;
    if (colors.text) rules.push(`${selector}{color:${colors.text} !important;-webkit-text-fill-color:${colors.text} !important;}`);
    if (colors.background) rules.push(`${selector}{background-color:${colors.background} !important;}`);
    if (colors.border) rules.push(`${selector}{border-color:${colors.border} !important;}`);
    if (colors.hover) rules.push(`${selector}:hover{color:${colors.hover} !important;border-color:${colors.hover} !important;}`);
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
    if (themes[mode]) applyTheme(themes[mode]);
  } catch {
    // Keep the cached or CSS theme when Supabase is unavailable.
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start, { once: true });
} else {
  start();
}
