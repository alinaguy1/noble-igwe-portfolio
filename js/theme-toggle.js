/* Theme switch button + brand assets. The mode itself is owned by theme-prepaint.js (NobleTheme). */
(() => {
  const theme = window.NobleTheme;
  if (!theme) return;

  // The signature is a single <img>, so it still swaps its source per mode.
  // (Logos are different: both are in the markup and CSS shows the right one.)
  const DARK_SIGNATURE = '/assets/images/signature.svg';
  const LIGHT_SIGNATURE = '/assets/images/signature-light.svg?v=20261202-supplied';

  function updateSignature() {
    const image = document.querySelector('#signature');
    if (!image) return;
    const light = theme.currentMode() === 'light';
    const target = light
      ? image.dataset.lightThemeSrc || LIGHT_SIGNATURE
      : image.dataset.darkThemeSrc || DARK_SIGNATURE;
    const sibling = image.previousElementSibling;
    const fallback = sibling?.classList.contains('signature-fallback') ? sibling : null;
    const show = () => {
      if (image.getAttribute('src') !== target) return;
      image.hidden = false;
      if (fallback) fallback.hidden = true;
    };
    const fail = () => {
      if (image.getAttribute('src') !== target) return;
      image.hidden = true;
      if (fallback) fallback.hidden = false;
    };
    if (image.getAttribute('src') !== target) image.setAttribute('src', target);
    if (image.complete) {
      if (image.naturalWidth > 0) show();
      else fail();
      return;
    }
    image.addEventListener('load', show, { once: true });
    image.addEventListener('error', fail, { once: true });
  }

  let syncButton = () => {};

  function applyMode(mode, persist = false) {
    const next = theme.setMode(mode, persist);
    // Re-apply the published tokens of THIS mode and drop the other mode's, even when this mode
    // has none (then the stylesheet defaults apply). The admin preview drives its own tokens.
    if (!theme.isEditorPreview) theme.applyTokens(theme.getThemes()[next], next);
    updateSignature();
    syncButton();
    window.dispatchEvent(new CustomEvent('site-theme-change', { detail: { mode: next } }));
    return next;
  }

  window.addEventListener('site-theme-assets-refresh', () => {
    theme.applyLogos();
    updateSignature();
  });

  function mount() {
    theme.applyLogos();
    const nav = document.querySelector('.main-nav');
    const host = nav || document.querySelector('.site-header');
    applyMode(theme.currentMode());
    if (!host) return;

    let button = host.querySelector('[data-theme-toggle]');
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.className = 'theme-toggle';
      button.setAttribute('data-theme-toggle', '');
      button.innerHTML = '<span class="theme-toggle-icon" aria-hidden="true"></span>';
      const contactLink = nav && nav.querySelector('.nav-cta');
      if (contactLink) contactLink.after(button);
      else host.append(button);
    }

    syncButton = () => {
      const light = theme.currentMode() === 'light';
      button.querySelector('.theme-toggle-icon').textContent = light ? '☾' : '☼';
      const label = light ? 'Switch to dark mode' : 'Switch to light mode';
      button.setAttribute('aria-label', label);
      button.title = label;
    };
    button.addEventListener('click', () => {
      applyMode(theme.currentMode() === 'light' ? 'dark' : 'light', true);
    });
    syncButton();
  }

  // Keep every open tab on the same mode when it is changed in another one.
  window.addEventListener('storage', (event) => {
    if (event.key !== 'nobleigwe-theme' || !event.newValue) return;
    applyMode(event.newValue);
  });

  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
