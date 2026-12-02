// Rotating role line in the hero: fades and slides between roles, alternating blue and red.
const DEFAULT_ROLES = [
  'Graphic Designer',
  'Brand Designer',
  'Creative Thinker',
  'Visual Storyteller',
  'Product Designer',
  'Video Editor',
  'Typography Designer',
  'Digital Designer',
  'Web Developer',
];
const HOLD_MS = 2600;
const FADE_MS = 450;

const wrap = document.querySelector('#hero-roles');
const word = wrap && wrap.querySelector('.role-word');
let roles = [...DEFAULT_ROLES];
let index = 0;
let timer = null;

function show(i) {
  word.textContent = roles[i];
  word.classList.toggle('is-red', i % 2 === 1); // blue, red, blue, red…
}

function step() {
  if (document.hidden || roles.length < 2) return;
  word.classList.add('is-out');
  setTimeout(() => {
    word.style.transition = 'none';
    word.classList.remove('is-out');
    word.classList.add('is-below');
    index = (index + 1) % roles.length;
    show(index);
    void word.offsetWidth; // restart the transition from below
    word.style.transition = '';
    word.classList.remove('is-below');
  }, FADE_MS);
}

function start() {
  clearInterval(timer);
  if (roles.length > 1) timer = setInterval(step, HOLD_MS + FADE_MS);
}

export function setRoles(list) {
  if (!word) return;
  const cleaned = list
    .flatMap((role) => String(role).split(/[,;|]+/))
    .map((role) => role.trim())
    .filter(Boolean);
  // A single saved line (or a legacy comma-separated value) must not freeze the rotator.
  roles = cleaned.length > 1 ? cleaned : [...DEFAULT_ROLES];
  wrap.hidden = false;
  wrap.setAttribute('aria-label', roles.join(', '));
  index = 0;
  show(0);
  start();
}

// Start when imported by the homepage content module, as in the original setup.
if (word) {
  show(0);
  start();
}
