document.addEventListener(
  'DOMContentLoaded',
  () => {
    document.documentElement.classList.add('is-ready');
    document.querySelector('.site-preloader')?.setAttribute('aria-hidden', 'true');
  },
  { once: true },
);