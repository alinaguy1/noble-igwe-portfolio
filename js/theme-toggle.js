/* Persistent icon-only light/dark switch for every public page. */
(() => {
  const KEY = 'nobleigwe-theme';
  const root = document.documentElement;
  const LIGHT_LOGO = '/assets/images/logo-light.svg?v=20261202-supplied';
  const LIGHT_SIGNATURE = '/assets/images/signature-light.svg?v=20261202-supplied';
  const DARK_LOGO = '/assets/images/logo.svg';
  const DARK_SIGNATURE = '/assets/images/signature.svg';

  let saved = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch (_) {}
  if (saved === 'light') root.dataset.theme = 'light';
  else delete root.dataset.theme;

  function setBrandAssets(light) {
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
      if (fallback && fallback.classList.contains('signature-fallback')) fallback.hidden = true;
    }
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
        const light = root.dataset.theme !== 'light';
        if (light) root.dataset.theme = 'light';
        else delete root.dataset.theme;
        try {
          localStorage.setItem(KEY, light ? 'light' : 'dark');
        } catch (_) {}
        updateButton();
        setBrandAssets(light);
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.content = light ? '#f7f7f5' : '#000000';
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
    updateButton();
    setBrandAssets(root.dataset.theme === 'light');

    // Supabase can set the logo/signature after this script starts. Preserve those
    // dark-mode URLs while keeping the supplied high-contrast assets in light mode.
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
    document
      .querySelectorAll('.logo-img, #signature')
      .forEach((img) => observer.observe(img, { attributes: true, attributeFilter: ['src'] }));
  }

  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
