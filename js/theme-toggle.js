/* Persistent visitor theme switch shared by all public pages. */
(() => {
  const KEY = 'nobleigwe-theme';
  const root = document.documentElement;
  const LIGHT_LOGO = '/assets/images/logo-light.svg?v=20261202-supplied';
  const LIGHT_SIGNATURE = '/assets/images/signature-light.svg?v=20261202-supplied';
  const DARK_LOGO = '/assets/images/logo.svg';
  const DARK_SIGNATURE = '/assets/images/signature.svg';

  function preferredMode() {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {}
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }

  function updateBrandAssets(light) {
    document.querySelectorAll('.logo-img').forEach((img) => {
      if (!img.dataset.darkThemeSrc && img.getAttribute('src') !== LIGHT_LOGO) {
        img.dataset.darkThemeSrc = img.getAttribute('src') || DARK_LOGO;
      }
      const target = light ? LIGHT_LOGO : img.dataset.darkThemeSrc || DARK_LOGO;
      if (img.getAttribute('src') !== target) img.setAttribute('src', target);
    });
    const signature = document.querySelector('#signature');
    if (signature) {
      if (!signature.dataset.darkThemeSrc && signature.getAttribute('src') !== LIGHT_SIGNATURE) {
        signature.dataset.darkThemeSrc = signature.getAttribute('src') || DARK_SIGNATURE;
      }
      const target = light ? LIGHT_SIGNATURE : signature.dataset.darkThemeSrc || DARK_SIGNATURE;
      if (signature.getAttribute('src') !== target) signature.setAttribute('src', target);
      const fallback = signature.previousElementSibling;
      if (fallback?.classList.contains('signature-fallback')) fallback.hidden = true;
    }
  }

  function applyMode(mode, persist = false) {
    if (mode === 'light') root.dataset.theme = 'light';
    else root.removeAttribute('data-theme');
    window.dispatchEvent(new CustomEvent('site-theme-change', { detail: { mode } }));
    if (persist) {
      try { localStorage.setItem(KEY, mode); } catch {}
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = mode === 'light' ? '#f7f7f5' : '#000000';
    updateBrandAssets(mode === 'light');
  }

  function mount() {
    const nav = document.querySelector('.main-nav');
    const host = nav || document.querySelector('.site-header');
    if (!host) return;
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
      if (root.dataset.theme !== 'light') return;
      for (const record of records) {
        const img = record.target;
        const current = img.getAttribute('src');
        const lightAsset = img.matches('.logo-img') ? LIGHT_LOGO : LIGHT_SIGNATURE;
        if (current && current !== lightAsset) {
          img.dataset.darkThemeSrc = current;
          img.setAttribute('src', lightAsset);
        }
      }
    });
    document.querySelectorAll('.logo-img, #signature').forEach((img) => {
      observer.observe(img, { attributes: true, attributeFilter: ['src'] });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
