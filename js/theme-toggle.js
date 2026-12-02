/* Keep brand assets in sync with the active theme before revealing them. */
(() => {
  const KEY = 'nobleigwe-theme';
  const root = document.documentElement;
  const LIGHT_LOGO = '/assets/images/logo-light.svg?v=20261202-supplied';
  const LIGHT_SIGNATURE = '/assets/images/signature-light.svg?v=20261202-supplied';
  const DARK_LOGO = '/assets/images/logo.svg';
  const DARK_SIGNATURE = '/assets/images/signature.svg';
  const changingSources = new WeakSet();
  const assetRequestIds = new WeakMap();

  function preferredMode() {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {}
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }

  function configuredLogo(mode) {
    try {
      const themes = JSON.parse(localStorage.getItem('nobleigwe-published-themes') || '{}');
      const value = themes[mode]?.logo_url;
      return typeof value === 'string' && value.trim() ? value.trim() : '';
    } catch {
      return '';
    }
  }

  function revealWhenReady(image, isSignature = false, expectedSource = image.getAttribute('src')) {
    const requestId = (assetRequestIds.get(image) || 0) + 1;
    assetRequestIds.set(image, requestId);

    const isCurrentRequest = () =>
      assetRequestIds.get(image) === requestId &&
      image.getAttribute('src') === expectedSource;

    const reveal = () => {
      if (!isCurrentRequest()) return;
      image.classList.add('is-theme-ready');
      image.style.visibility = '';
      if (isSignature) {
        image.hidden = false;
        const fallback = image.previousElementSibling;
        if (fallback?.classList.contains('signature-fallback')) fallback.hidden = true;
      }
    };

    const fail = () => {
      if (!isCurrentRequest()) return;
      if (isSignature) {
        image.hidden = true;
        const fallback = image.previousElementSibling;
        if (fallback?.classList.contains('signature-fallback')) fallback.hidden = false;
      } else {
        image.classList.remove('is-theme-ready');
        image.style.visibility = 'hidden';
      }
    };

    if (image.complete) {
      if (image.naturalWidth > 0) reveal();
      else fail();
      return;
    }

    image.addEventListener('load', reveal, { once: true });
    image.addEventListener('error', fail, { once: true });
  }

  function setBrandAsset(image, light, kind) {
    const isSignature = kind === 'signature';
    const darkSource = image.dataset.darkThemeSrc || (isSignature ? DARK_SIGNATURE : DARK_LOGO);
    const lightSource = image.dataset.lightThemeSrc || (isSignature ? LIGHT_SIGNATURE : LIGHT_LOGO);
    const customLogo = !isSignature ? configuredLogo(light ? 'light' : 'dark') : '';
    const target = customLogo || (light ? lightSource : darkSource);

    if (image.getAttribute('src') !== target) {
      image.classList.remove('is-theme-ready');
      image.style.visibility = 'hidden';
      changingSources.add(image);
      image.setAttribute('src', target);
      revealWhenReady(image, isSignature, target);
      return;
    }
    revealWhenReady(image, isSignature, target);
  }

  function updateBrandAssets(light) {
    document.querySelectorAll('.logo-img').forEach((image) => setBrandAsset(image, light, 'logo'));
    document.querySelectorAll('.site-preloader-logo').forEach((image) => setBrandAsset(image, light, 'logo'));
    const signature = document.querySelector('#signature');
    if (signature) setBrandAsset(signature, light, 'signature');
  }

  window.addEventListener('site-theme-assets-refresh', () => updateBrandAssets(root.dataset.theme === 'light'));

  function applyMode(mode, persist = false) {
    const light = mode === 'light';
    if (light) root.dataset.theme = 'light';
    else root.removeAttribute('data-theme');

    updateBrandAssets(light);
    window.dispatchEvent(new CustomEvent('site-theme-change', { detail: { mode: light ? 'light' : 'dark' } }));

    if (persist) {
      try { localStorage.setItem(KEY, light ? 'light' : 'dark'); } catch {}
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = light ? '#f7f7f5' : '#000000';
  }

  function mount() {
    const nav = document.querySelector('.main-nav');
    const host = nav || document.querySelector('.site-header');
    if (!host) {
      applyMode(preferredMode());
      return;
    }

    let button = host.querySelector('[data-theme-toggle]');
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.className = 'theme-toggle';
      button.setAttribute('data-theme-toggle', '');
      button.innerHTML = '<span class="theme-toggle-icon" aria-hidden="true"></span>';
      button.addEventListener('click', () => {
        const next = root.dataset.theme === 'light' ? 'dark' : 'light';
        applyMode(next, true);
        updateButton();
      });
      const contactLink = nav && nav.querySelector('.nav-cta');
      if (contactLink) contactLink.after(button);
      else host.append(button);
    }

    function updateButton() {
      const light = root.dataset.theme === 'light';
      button.querySelector('.theme-toggle-icon').textContent = light ? '☾' : '☼';
      button.setAttribute('aria-label', light ? 'Switch to dark mode' : 'Switch to light mode');
      button.title = light ? 'Switch to dark mode' : 'Switch to light mode';
    }

    applyMode(preferredMode());
    updateButton();

    const observer = new MutationObserver((records) => {
      if (new URLSearchParams(window.location.search).has('theme-editor-preview')) return;
      if (root.dataset.theme !== 'light') return;
      for (const record of records) {
        const image = record.target;
        if (changingSources.has(image)) {
          changingSources.delete(image);
          continue;
        }
        const current = image.getAttribute('src');
        if (current && current !== image.dataset.lightThemeSrc) {
          image.dataset.darkThemeSrc = current;
          setBrandAsset(image, true, image.matches('#signature') ? 'signature' : 'logo');
        }
      }
    });
    document.querySelectorAll('.logo-img, #signature').forEach((image) => {
      observer.observe(image, { attributes: true, attributeFilter: ['src'] });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();