const preloader = document.querySelector('.site-preloader');
const finish = () => {
  document.documentElement.classList.add('is-ready');
  preloader?.setAttribute('aria-hidden', 'true');
};

if (document.readyState === 'loading') {
  document.addEventListener(
    'DOMContentLoaded',
    () => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) finish();
      else window.setTimeout(() => requestAnimationFrame(finish), 280);
    },
    { once: true },
  );
} else {
  finish();
}
