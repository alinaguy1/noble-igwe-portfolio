import { supabase } from './lib/supabase.js';

const theme = window.NobleTheme;

// Admin preview iframe: the theme editor injects its own draft tokens, so never fetch here.
const isEditorPreview = !theme || theme.isEditorPreview;

// Element overrides are saved against data-theme-key values, so every element needs one.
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
  const observer = new MutationObserver((records) =>
    records.forEach((record) =>
      record.addedNodes.forEach((node) => {
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        assign(node);
        node.querySelectorAll?.('*').forEach(assign);
      }),
    ),
  );
  observer.observe(document.body, { childList: true, subtree: true });
}

async function loadPublishedThemes() {
  const { data, error } = await supabase
    .from('site_themes')
    .select('mode,tokens')
    .eq('status', 'published');
  if (error) throw error;
  const themes = {};
  (data || []).forEach((row) => {
    themes[row.mode] = row.tokens;
  });
  return themes;
}

async function start() {
  assignThemeKeys();
  try {
    // The published rows are the source of truth: a mode that is no longer published must
    // lose its cached tokens instead of keeping them forever.
    const fresh = await loadPublishedThemes();
    theme.setThemes(fresh);
    const mode = theme.currentMode();
    theme.applyTokens(fresh[mode], mode);
    window.dispatchEvent(new CustomEvent('site-theme-assets-refresh', { detail: { mode } }));
  } catch {
    // Supabase unavailable: keep the cached tokens or the stylesheet defaults.
  }
}

if (!isEditorPreview) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
}
