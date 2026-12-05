// Rotates the hero "Hey, I'm" greeting through 6 languages, changing every 5 seconds.
// Only the greeting phrase animates; the name below it is never touched.

const GREETINGS = [
  { lang: 'en', text: null }, // English: uses the text already in the page (editable in admin).
  { lang: 'es', text: 'Hola, soy' },
  { lang: 'fr', text: 'Salut, je suis' },
  { lang: 'ig', text: 'Ndewo, abụ m' },
  { lang: 'yo', text: 'Ẹ káàbọ̀, èmi ni' },
  { lang: 'ha', text: 'Sannu, ni ne' },
];

const FADE_MS = 420; // must match --greeting-fade in style.css
const CHANGE_MS = 5000; // one phrase replaces the next every 5 seconds
const HOLD_MS = CHANGE_MS - FADE_MS * 2;

const root = document.getElementById('hero-greeting');

if (root) {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let english = root.textContent.trim();
  let phrase = null;
  let index = 0;
  let timer = 0;
  let onScreen = true;

  const canRun = () =>
    !reduceMotion.matches &&
    !document.hidden &&
    onScreen &&
    !root.hidden &&
    Boolean(phrase) &&
    Boolean(english);

  const entry = (i) => GREETINGS[i];
  const textOf = (item) => item.text ?? english;

  const paint = (item) => {
    phrase.textContent = textOf(item);
    phrase.lang = item.lang;
    phrase.dir = item.dir || 'ltr';
  };

  const stop = () => {
    window.clearTimeout(timer);
    timer = 0;
  };

  const step = () => {
    timer = 0;
    if (!canRun()) return;

    phrase.classList.add('is-leaving');

    timer = window.setTimeout(() => {
      index = (index + 1) % GREETINGS.length;
      paint(entry(index));

      // Park the new text below, then slide it up into place.
      phrase.classList.remove('is-leaving');
      phrase.classList.add('is-entering');
      void phrase.offsetWidth;
      phrase.classList.remove('is-entering');

      timer = window.setTimeout(step, FADE_MS + HOLD_MS);
    }, FADE_MS);
  };

  const start = () => {
    if (timer || !canRun()) return;
    timer = window.setTimeout(step, HOLD_MS + FADE_MS);
  };

  const restart = () => {
    stop();
    start();
  };

  const build = () => {
    english = root.textContent.trim();
    stop();

    if (!english) return;

    // Screen readers get the stable English phrase; the rotating text is decorative.
    const label = document.createElement('span');
    label.className = 'greeting-sr';
    label.textContent = english;

    phrase = document.createElement('span');
    phrase.className = 'greeting-phrase';
    phrase.setAttribute('aria-hidden', 'true');

    index = 0;
    paint(entry(0));
    root.replaceChildren(label, phrase);
    start();
  };

  build();

  // site-content.js overwrites the greeting after settings load; rebuild when that happens.
  new MutationObserver(() => {
    if (phrase && root.contains(phrase)) {
      if (root.hidden) stop();
      else start();
      return;
    }
    build();
  }).observe(root, { childList: true, attributes: true, attributeFilter: ['hidden'] });

  document.addEventListener('visibilitychange', restart);
  reduceMotion.addEventListener('change', () => {
    if (phrase) {
      index = 0;
      paint(entry(0));
      phrase.classList.remove('is-leaving', 'is-entering');
    }
    restart();
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1].isIntersecting;
      restart();
    }).observe(root);
  }
}
