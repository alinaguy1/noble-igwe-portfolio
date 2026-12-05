/*
 * Intro preloader: flickering dot grid -> logo zoom -> circular reveal.
 *
 * Purely an intro. The page underneath is already loaded; nothing here fetches, reloads or
 * re-renders it. Everything is self-contained and namespaced with "pl-":
 *   - this file, css/pl-preloader.css, and the two tags that load them in <head>.
 * Remove those and the site is exactly as it was.
 *
 * Loaded as a classic (blocking) script right after theme-prepaint.js, because:
 *   - it needs window.NobleTheme (set by theme-prepaint.js) to read the theme and custom logos,
 *   - the overlay must exist before the first paint so the site can never flash,
 *   - the site's CSP has no 'unsafe-inline' for scripts, so this cannot be an inline <script>.
 *
 * Why a <canvas> for the grid: 1,000-2,400 flickering dots as DOM nodes would mean thousands of
 * elements with animated opacity. One canvas draws them all in a single pass per frame, with no
 * layout and a fixed memory cost, which is what keeps it smooth on low-end phones.
 *
 * Why View Transitions for the reveal: the browser snapshots the preloader (old) and the live
 * site (new) and lets us grow a clip-path: circle() on the new snapshot. The site itself is never
 * clipped, restyled or repainted, so nothing is left behind afterwards. Browsers without it
 * (or with reduced motion) get a quick fade instead.
 */
(() => {
  // =============================== SETTINGS ===============================
  // Everything you may want to tweak is in this block. Times are in milliseconds.

  const ENABLED = true; // false = the preloader never runs
  const ONCE_PER_SESSION = true; // true = only the first page of a visit plays it
  const STORAGE_KEY = 'pl-intro-seen'; // sessionStorage key used for the once-per-session check

  // 1. Flickering grid
  const GRID_DURATION = 2500; // how long the dots flicker before they exit
  const GRID_FADE_IN = 350; // the grid fades in over this time at the start
  const DOT_SHAPE = 'square'; // 'square' (pixel field, cheapest) or 'round'
  const DOT_SIZE_DESKTOP = 3; // dot size in CSS px
  const DOT_SIZE_MOBILE = 2.5;
  const DOT_SPACING_DESKTOP = 26; // distance between dot centres in CSS px
  const DOT_SPACING_MOBILE = 20;
  const DOT_MAX_COUNT = 2400; // density cap: spacing grows on huge screens to stay under this
  const DOT_MIN_ALPHA = 0.05; // dimmest a dot gets
  const DOT_MAX_ALPHA = 0.7; // brightest a dot gets (before the wave adds to it)
  const FLICKER_MIN_MS = 90; // each dot picks a new random brightness every 90-260 ms
  const FLICKER_MAX_MS = 260;
  const WAVE_ENABLED = true; // soft ripple of brightness travelling out from the centre
  const WAVE_PERIOD = 1300; // time for one ripple to cross the screen
  const WAVE_WIDTH = 0.18; // ripple thickness (0-1, as a share of the half-diagonal)
  const WAVE_BOOST = 0.55; // extra brightness at the ripple's crest
  const WAVE_TINT = true; // tint the ripple with your brand blue (left) and red (right)
  const DOT_EXIT = 'collapse'; // 'collapse' (dots pull into the centre) or 'fade'
  const EXIT_DURATION = 700; // how long the dots take to leave

  // 2. Logo
  // 'out' = starts oversized and scales DOWN to rest; 'in' = starts small and scales UP
  const LOGO_ZOOM = 'out';
  const LOGO_ZOOM_OUT_FROM = 3; // start scale for 'out' (3 = three times its resting size)
  const LOGO_ZOOM_IN_FROM = 0.35; // start scale for 'in'
  const LOGO_WIDTH_DESKTOP = 110; // resting logo width in CSS px
  const LOGO_WIDTH_MOBILE = 80;
  const LOGO_START_AT = 0.4; // logo starts this far (0-1) into the dots' exit, so they overlap
  const LOGO_DURATION = 1100; // zoom time
  const LOGO_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)'; // zoom easing
  const LOGO_HOLD = 600; // pause on the settled logo before the reveal

  // 3. Circular reveal
  const REVEAL_DURATION = 1100; // reveal speed (lower = faster)
  const REVEAL_EASING = 'cubic-bezier(0.76, 0, 0.24, 1)'; // reveal easing
  const REVEAL_ORIGIN_X = 0.5; // circle centre across the screen (0 = left, 1 = right)
  const REVEAL_ORIGIN_Y = 0.5; // circle centre down the screen (0 = top, 1 = bottom)

  // Reduced motion, and browsers without View Transitions: no flicker, no zoom, just a fade.
  const REDUCED_HOLD = 350; // brief pause on the static logo
  const FADE_DURATION = 450;

  // Colours per theme. The background follows the page-background colour set in your theme editor
  // when there is one (USE_SITE_BG); the values here are used otherwise.
  const USE_SITE_BG = true;
  const COLORS = {
    dark: { bg: '#000000', dot: '#ffffff', accentA: '#0097dc', accentB: '#dd052c' },
    light: { bg: '#f7f7f5', dot: '#0a0a0a', accentA: '#0097dc', accentB: '#dd052c' },
  };

  // Built-in logos. Dark mode gets the light-coloured artwork, light mode the dark artwork.
  // Logos uploaded in the admin (read through window.NobleTheme) take priority, exactly as they
  // do in the site header.
  const LOGOS = {
    dark: '/assets/images/logo-for-dark-bg.svg',
    light: '/assets/images/logo-for-light-bg.svg',
  };

  // Safety net: whatever happens, the overlay is removed this long after the sequence should end.
  const FAILSAFE_EXTRA = 4000;

  // ============================ SHOULD IT RUN? ============================
  // Nothing in the page is touched until every check below has passed.

  const root = document.documentElement;
  const theme = window.NobleTheme;
  const TAU = Math.PI * 2;

  const safe = (fn, fallback) => {
    try {
      return fn();
    } catch {
      return fallback;
    }
  };

  // The admin's live-preview iframe must never show an intro.
  if (!ENABLED || document.hidden || (theme && theme.isEditorPreview)) return;
  if (ONCE_PER_SESSION && safe(() => sessionStorage.getItem(STORAGE_KEY), null)) return;

  const reduced = safe(() => matchMedia('(prefers-reduced-motion: reduce)').matches, false);

  // Theme: read it from the site (data-theme on <html>, set by theme-prepaint.js), and fall back
  // to the OS preference, which is the same order the site itself uses.
  const mode = (() => {
    const attr = root.dataset.theme;
    if (attr === 'light' || attr === 'dark') return attr;
    return safe(() => matchMedia('(prefers-color-scheme: light)').matches, false)
      ? 'light'
      : 'dark';
  })();
  const palette = COLORS[mode];
  const siteBg = USE_SITE_BG
    ? safe(() => getComputedStyle(root).getPropertyValue('--theme-page-bg').trim(), '')
    : '';
  const background = siteBg || palette.bg;

  // =============================== THE LAYER ===============================
  // Appended to <html> (not <body>), so no site script or observer ever sees it, and it exists
  // from the moment this script runs, before the first paint.

  const overlay = document.createElement('div');
  overlay.className = 'pl-root';
  overlay.setAttribute('aria-hidden', 'true');
  // Minimal inline copy of the essentials, so even if the stylesheet were missing the layer could
  // never end up in the page flow.
  overlay.style.position = 'fixed';
  overlay.style.inset = '0';
  overlay.style.zIndex = '2147483647';
  overlay.style.background = background;

  const canvas = reduced ? null : document.createElement('canvas');
  if (canvas) {
    canvas.className = 'pl-canvas';
    overlay.append(canvas);
  }

  root.style.setProperty('--pl-bg', background);
  root.classList.add('pl-lock'); // locks scroll (own class; the site's `no-scroll` is untouched)
  root.append(overlay);

  // ============================== STATE & CLEANUP ==============================

  let done = false;
  let inertAdded = false;
  let failsafeId = 0;
  const cleanups = []; // everything registered here is undone in teardown()

  // Keyboard and screen-reader users must not reach the site underneath while the intro plays.
  const lockBody = () => {
    if (done || !document.body) return;
    document.body.inert = true;
    inertAdded = true;
  };
  if (document.body) {
    lockBody();
  } else {
    document.addEventListener('DOMContentLoaded', lockBody, { once: true });
    cleanups.push(() => document.removeEventListener('DOMContentLoaded', lockBody));
  }

  // Removes every trace: the layer, the classes, the custom property, the listeners.
  function teardown(keepViewTransitionClass = false) {
    if (done) return;
    done = true;
    clearTimeout(failsafeId);
    cleanups.forEach((undo) => undo());
    overlay.remove();
    root.classList.remove('pl-lock');
    root.style.removeProperty('--pl-bg');
    if (inertAdded && document.body) document.body.inert = false;
    if (!keepViewTransitionClass) root.classList.remove('pl-vt');
    safe(() => sessionStorage.setItem(STORAGE_KEY, '1'));
  }

  // ================================ HELPERS ================================

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const sleepUntil = (time) => sleep(Math.max(0, time - performance.now()));
  const isMobile = () => safe(() => matchMedia('(max-width: 767px)').matches, false);

  // Small integer hash -> number in [0, 1). Gives every dot its own repeatable randomness
  // without calling Math.random() in the render loop.
  function hash(value) {
    let n = Math.imul(value ^ (value >>> 15), 2246822507);
    n = Math.imul(n ^ (n >>> 13), 3266489909);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  // ================================= LOGOS =================================

  async function loadImage(src) {
    const image = new Image();
    image.decoding = 'async';
    image.alt = '';
    image.src = src;
    try {
      await image.decode(); // fully decoded before it is ever shown, so it cannot pop in
      return image;
    } catch {
      return null;
    }
  }

  // Preloads the logos of BOTH themes (custom upload first, built-in as the fallback for each).
  function loadLogos() {
    const custom = safe(() => (theme ? theme.customLogos() : {}), {}) || {};
    const candidates = {
      dark: [custom.dark, LOGOS.dark].filter(Boolean),
      light: [custom.light, LOGOS.light].filter(Boolean),
    };
    const sources = [...new Set([...candidates.dark, ...candidates.light])];
    const loaded = new Map();
    return Promise.all(
      sources.map(async (src) => {
        loaded.set(src, await loadImage(src));
      }),
    ).then(() => {
      const pick = (list) => list.map((src) => loaded.get(src)).find(Boolean) || null;
      return { dark: pick(candidates.dark), light: pick(candidates.light) };
    });
  }

  // =============================== THE GRID ===============================

  function createGrid() {
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Cheap check for weak devices: fewer dots and no retina canvas.
    const lowEnd = safe(
      () => (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4,
      false,
    );

    let width = 0;
    let height = 0;
    let half = 1;
    let count = 0;
    let xs;
    let ys;
    let dist; // distance from the centre, 0 (centre) to 1 (corner)
    let seed;
    let rate; // flicker steps per millisecond, per dot
    let offset;
    let px; // last drawn position and size, reused by the tint pass
    let py;
    let ps;
    let pw; // last ripple strength

    const drawDot =
      DOT_SHAPE === 'round'
        ? (x, y, h) => {
            ctx.beginPath();
            ctx.arc(x, y, h, 0, TAU);
            ctx.fill();
          }
        : (x, y, h) => ctx.fillRect(x - h, y - h, h * 2, h * 2);

    // Sizes the canvas and lays the dots out. Runs on the first frame and on resize.
    function layout() {
      width = overlay.clientWidth || window.innerWidth;
      height = overlay.clientHeight || window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, lowEnd ? 1 : 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const small = isMobile();
      half = (small ? DOT_SIZE_MOBILE : DOT_SIZE_DESKTOP) / 2;
      let spacing = small ? DOT_SPACING_MOBILE : DOT_SPACING_DESKTOP;
      const cap = lowEnd ? Math.min(DOT_MAX_COUNT, 900) : DOT_MAX_COUNT;
      const estimate = (width / spacing + 1) * (height / spacing + 1);
      if (estimate > cap) spacing *= Math.sqrt(estimate / cap);

      const cols = Math.floor(width / spacing) + 1;
      const rows = Math.floor(height / spacing) + 1;
      const startX = (width - (cols - 1) * spacing) / 2;
      const startY = (height - (rows - 1) * spacing) / 2;
      const maxDist = Math.hypot(width / 2, height / 2);

      count = cols * rows;
      xs = new Float32Array(count);
      ys = new Float32Array(count);
      dist = new Float32Array(count);
      seed = new Int32Array(count);
      rate = new Float32Array(count);
      offset = new Float32Array(count);
      px = new Float32Array(count);
      py = new Float32Array(count);
      ps = new Float32Array(count);
      pw = new Float32Array(count);

      for (let i = 0; i < count; i += 1) {
        const x = startX + (i % cols) * spacing;
        const y = startY + Math.floor(i / cols) * spacing;
        xs[i] = x;
        ys[i] = y;
        dist[i] = Math.hypot(x - width / 2, y - height / 2) / maxDist;
        seed[i] = Math.imul(i + 1, 0x9e3779b1);
        const length =
          FLICKER_MIN_MS + hash(seed[i] ^ 0x1234567) * (FLICKER_MAX_MS - FLICKER_MIN_MS);
        rate[i] = 1 / length;
        offset[i] = hash(seed[i] ^ 0x7654321) * 1000;
      }
    }

    // Draws one frame. `t` is milliseconds since the grid started; `stride` > 1 skips dots when
    // the device is struggling.
    function draw(t, stride) {
      ctx.clearRect(0, 0, width, height);
      const exit = t > GRID_DURATION ? Math.min(1, (t - GRID_DURATION) / EXIT_DURATION) : 0;
      if (exit >= 1) return;

      const visible = Math.min(1, t / GRID_FADE_IN) * (1 - exit);
      const pull = DOT_EXIT === 'collapse' ? exit * exit * exit : 0; // ease-in towards the centre
      const cx = width / 2;
      const cy = height / 2;
      const front = WAVE_ENABLED
        ? ((t % WAVE_PERIOD) / WAVE_PERIOD) * (1 + 2 * WAVE_WIDTH) - WAVE_WIDTH
        : -10;

      // Pass 1: every dot, in the base colour.
      ctx.fillStyle = palette.dot;
      for (let i = 0; i < count; i += stride) {
        // Smooth random flicker: blend between two hashed values, a new one every few ms.
        const slot = t * rate[i] + offset[i];
        const step = Math.floor(slot);
        const blend = slot - step;
        const eased = blend * blend * (3 - 2 * blend);
        const from = hash(seed[i] + Math.imul(step, 0x9e3779b1));
        const to = hash(seed[i] + Math.imul(step + 1, 0x9e3779b1));
        const level = from + (to - from) * eased;

        // Ripple: a soft bump travelling outward from the centre.
        const offsetFromFront = (dist[i] - front) / WAVE_WIDTH;
        const bump = offsetFromFront * offsetFromFront;
        const wave = bump < 1 ? (1 - bump) * (1 - bump) : 0;

        const base = DOT_MIN_ALPHA + (DOT_MAX_ALPHA - DOT_MIN_ALPHA) * level * level;
        const alpha = Math.min(1, base + wave * WAVE_BOOST) * visible;
        pw[i] = wave * visible;
        if (alpha < 0.01) {
          ps[i] = 0;
          continue;
        }
        const size = half * (0.6 + 0.6 * level + 0.5 * wave); // slight scale variation
        const x = cx + (xs[i] - cx) * (1 - pull);
        const y = cy + (ys[i] - cy) * (1 - pull);
        px[i] = x;
        py[i] = y;
        ps[i] = size;
        ctx.globalAlpha = alpha;
        drawDot(x, y, size);
      }

      // Pass 2: dots near the ripple's crest get a brand tint (blue on the left, red on the right).
      if (WAVE_ENABLED && WAVE_TINT) {
        for (let side = 0; side < 2; side += 1) {
          ctx.fillStyle = side === 0 ? palette.accentA : palette.accentB;
          for (let i = 0; i < count; i += stride) {
            if (ps[i] === 0 || pw[i] < 0.12 || xs[i] < cx !== (side === 0)) continue;
            ctx.globalAlpha = Math.min(1, pw[i] * 0.95);
            drawDot(px[i], py[i], ps[i]);
          }
        }
      }
      ctx.globalAlpha = 1;
    }

    let startTime = -1;
    let last = 0;
    let frames = 0;
    let spent = 0;
    let stride = 1;
    let rafId = 0;
    let resizePending = false;
    let announceStart = () => {};
    let announceFinish = () => {};
    const started = new Promise((resolve) => {
      announceStart = resolve;
    });
    const finished = new Promise((resolve) => {
      announceFinish = resolve;
    });

    function frame(now) {
      if (startTime < 0) {
        startTime = now;
        layout();
        announceStart(startTime);
      } else if (resizePending) {
        resizePending = false;
        layout();
      }

      // If the first ~24 frames average slower than ~38 fps, draw every second dot from then on.
      if (last) {
        frames += 1;
        spent += now - last;
        if (frames === 24 && spent / frames > 26) stride = 2;
      }
      last = now;

      const t = now - startTime;
      draw(t, stride);
      if (t >= GRID_DURATION + EXIT_DURATION) {
        ctx.clearRect(0, 0, width, height);
        announceFinish();
        return;
      }
      rafId = requestAnimationFrame(frame);
    }

    const onResize = () => {
      resizePending = true;
    };
    window.addEventListener('resize', onResize);
    cleanups.push(() => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    });

    return {
      started,
      finished,
      start: () => {
        rafId = requestAnimationFrame(frame);
      },
    };
  }

  // =============================== THE LOGO ===============================

  // Puts the logo in the layer at its resting width. The element is laid out at its LARGEST size
  // and only ever scaled down from there, so it stays sharp for the whole zoom.
  function placeLogo(image, from) {
    const rest = isMobile() ? LOGO_WIDTH_MOBILE : LOGO_WIDTH_DESKTOP;
    const largest = Math.max(1, from);
    overlay.style.setProperty('--pl-logo-w', `${rest * largest}px`);
    image.className = 'pl-logo';
    overlay.append(image);
    return largest;
  }

  async function playLogo(image) {
    if (done) return;
    const from = LOGO_ZOOM === 'in' ? LOGO_ZOOM_IN_FROM : LOGO_ZOOM_OUT_FROM;
    const largest = placeLogo(image, from);
    const zoom = image.animate(
      [
        { transform: `scale(${from / largest})`, opacity: 0 },
        { opacity: 1, offset: 0.3 },
        { transform: `scale(${1 / largest})`, opacity: 1 },
      ],
      { duration: LOGO_DURATION, easing: LOGO_EASING, fill: 'both' },
    );
    await zoom.finished.catch(() => {});
    await sleep(LOGO_HOLD);
  }

  // =============================== THE REVEAL ===============================

  // Reduced motion, or no View Transitions: the layer simply fades away.
  async function fadeOut() {
    if (done) return;
    const fade = overlay.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: FADE_DURATION,
      easing: 'ease-out',
      fill: 'forwards',
    });
    await fade.finished.catch(() => {});
    teardown();
  }

  // Circular reveal. The browser keeps the preloader as the "old" frame and shows the live site as
  // the "new" frame; we grow a clip-path: circle() on the new frame until it covers the screen.
  // The layer, scroll lock and every class are removed inside the transition callback, so the
  // site is interactive and exactly as it was the moment the circle finishes.
  async function reveal() {
    if (done) return;
    if (typeof document.startViewTransition !== 'function') {
      await fadeOut();
      return;
    }

    const w = window.innerWidth;
    const h = window.innerHeight;
    const cx = w * REVEAL_ORIGIN_X;
    const cy = h * REVEAL_ORIGIN_Y;
    // Radius that reaches the farthest corner of the screen.
    const radius = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)) + 2;

    root.classList.add('pl-vt');
    let transition;
    try {
      transition = document.startViewTransition(() => teardown(true));
    } catch {
      root.classList.remove('pl-vt');
      await fadeOut();
      return;
    }

    try {
      await transition.ready;
      root.animate(
        {
          clipPath: [`circle(0px at ${cx}px ${cy}px)`, `circle(${radius}px at ${cx}px ${cy}px)`],
        },
        {
          duration: REVEAL_DURATION,
          easing: REVEAL_EASING,
          fill: 'forwards',
          pseudoElement: '::view-transition-new(root)',
        },
      );
      await transition.finished;
    } catch {
      // Transition skipped (for example the tab was hidden): the callback has still run.
    } finally {
      teardown(); // no-op if the callback already ran
      root.classList.remove('pl-vt');
    }
  }

  // ================================ SEQUENCE ================================

  async function run() {
    const logosReady = loadLogos();
    const grid = reduced ? null : createGrid();
    // The current theme's logo, or null if it is not ready within 1.5 s (the intro skips it then).
    const waitForLogo = () =>
      Promise.race([logosReady.then((logos) => logos[mode]), sleep(1500).then(() => null)]);

    // Reduced motion (or no canvas): static logo, brief hold, quick fade.
    if (!grid) {
      const logo = await waitForLogo();
      if (logo && !done) {
        placeLogo(logo, 1);
        logo.style.opacity = '1';
        await sleep(REDUCED_HOLD);
      }
      await fadeOut();
      return;
    }

    grid.start();
    const startTime = await grid.started;

    // The logo starts while the dots are still leaving, then everything waits for both to finish.
    await sleepUntil(startTime + GRID_DURATION + EXIT_DURATION * LOGO_START_AT);
    const logo = await waitForLogo();
    if (logo) await playLogo(logo);
    await grid.finished;
    await reveal();
  }

  const totalTime =
    GRID_DURATION + EXIT_DURATION + LOGO_DURATION + LOGO_HOLD + REVEAL_DURATION + FAILSAFE_EXTRA;
  failsafeId = setTimeout(() => teardown(), totalTime);
  run().catch(() => teardown());
})();
