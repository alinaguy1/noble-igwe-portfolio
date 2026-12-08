/* Intro: greetings in 15 languages, then a circle opens from the bottom-centre onto the site.
 * Classic blocking script in <head> so the page never flashes first. */
(() => {
  const KEY = 'pl-intro-seen';
  const STEP = 400; // ms per greeting
  const REVEAL = 1200;
  const GREETINGS = [
    ['en', 'Hello'],
    ['ig', 'Ndewo'],
    ['yo', 'Ẹ káàbọ̀'],
    ['ha', 'Sannu'],
    ['fr', 'Bonjour'],
    ['es', 'Hola'],
    ['pt', 'Olá'],
    ['de', 'Hallo'],
    ['it', 'Ciao'],
    ['ja', 'こんにちは'],
    ['ko', '안녕하세요'],
    ['zh', '你好'],
    ['ar', 'مرحباً'],
    ['sw', 'Jambo'],
    ['hi', 'नमस्ते'],
  ];
  const root = document.documentElement;
  if (!['/', '/index.html'].includes(location.pathname)) return; // home page only
  try {
    if (window.self !== window.top || sessionStorage.getItem(KEY)) return;
    sessionStorage.setItem(KEY, '1');
  } catch {
    // Storage or frame access blocked: still safe to play.
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const overlay = document.createElement('div');
  overlay.className = 'pl-root';
  overlay.setAttribute('aria-hidden', 'true');
  const word = document.createElement('span');
  word.className = 'pl-word';
  overlay.append(word);
  root.classList.add('pl-lock');
  root.append(overlay);

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const done = () => {
    overlay.remove();
    root.classList.remove('pl-lock');
  };
  const ready = new Promise((resolve) => {
    if (document.readyState !== 'loading') resolve();
    else document.addEventListener('DOMContentLoaded', resolve, { once: true });
  });
  const failsafe = setTimeout(done, 12000);

  const show = ([lang, text]) => {
    word.lang = lang;
    word.textContent = text;
    // Alternate strictly between brand red and brand blue.
    const index = GREETINGS.findIndex((g) => g[0] === lang);
    word.style.color = index % 2 ? '#0097dc' : '#dd052c';
  };

  // A transparent hole grows in the overlay, so the real page shows through it.
  const open = () =>
    new Promise((resolve) => {
      const max = Math.hypot(overlay.offsetWidth / 2, overlay.offsetHeight) + 2;
      let start;
      const frame = (now) => {
        start ??= now;
        const t = Math.min(1, (now - start) / REVEAL);
        const eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
        const r = eased * max;
        const mask = `radial-gradient(circle at 50% 100%, transparent ${r}px, #000 ${r + 1}px)`;
        overlay.style.maskImage = mask;
        overlay.style.webkitMaskImage = mask;
        if (t < 1) requestAnimationFrame(frame);
        else resolve();
      };
      requestAnimationFrame(frame);
    });

  async function run() {
    // Reduced motion: one static greeting, no movement.
    for (const greeting of reduced ? GREETINGS.slice(0, 1) : GREETINGS) {
      show(greeting);
      if (!reduced) {
        word.animate(
          [
            { opacity: 0, transform: 'translateY(0.35em)' },
            { opacity: 1, transform: 'none', offset: 0.25 },
            { opacity: 1, transform: 'none', offset: 0.8 },
            { opacity: 0, transform: 'translateY(-0.25em)' },
          ],
          { duration: STEP, easing: 'ease-out', fill: 'both' },
        );
      }
      await sleep(reduced ? 800 : STEP);
    }
    await Promise.race([ready.then(() => document.fonts?.ready), sleep(3000)]);
    if (!reduced) await open();
    clearTimeout(failsafe);
    done();
  }
  run().catch(done);
})();
