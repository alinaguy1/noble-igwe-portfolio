import { sanityClient } from './lib/sanity.js';

const theme = window.NobleTheme;
const isEditorPreview = !theme || theme.isEditorPreview;

function assignThemeKeys() {
  let index = 0;

  const assign = (element) => {
    if (
      !element.matches ||
      ['SCRIPT', 'STYLE', 'LINK', 'META'].includes(element.tagName)
    ) return;

    if (!element.dataset.themeKey) {
      const id = element.id
        ? element.id.toLowerCase().replace(/[^a-z0-9]+/g, '-')
        : '';

      element.dataset.themeKey = id
        ? `id-${id}`
        : `auto-${String(++index).padStart(4, '0')}`;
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

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });
}

async function loadPublishedThemes() {
  const data = await sanityClient.fetch(
    `*[_type == "siteTheme" && status == "published"] {
      mode,
      tokensJson
    }`,
  );

  const themes = {};

  (data || []).forEach((item) => {
    if (!item.mode || !item.tokensJson) return;

    try {
      themes[item.mode] =
        typeof item.tokensJson === 'string'
          ? JSON.parse(item.tokensJson)
          : item.tokensJson;
    } catch (error) {
      console.error(`Invalid theme tokens for ${item.mode}:`, error);
    }
  });

  return themes;
}

async function start() {
  assignThemeKeys();

  try {
    const fresh = await loadPublishedThemes();

    theme.setThemes(fresh);

    const mode = theme.currentMode();

    theme.applyTokens(fresh[mode], mode);

    window.dispatchEvent(
      new CustomEvent('site-theme-assets-refresh', {
        detail: { mode },
      }),
    );
  } catch (error) {
    console.error('Could not load published themes:', error);
  }
}

if (!isEditorPreview) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
}