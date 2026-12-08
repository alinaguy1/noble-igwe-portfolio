// "Graphic Designer" stays put in the HTML; only the role after "&" rotates.
const DEFAULT_ROLES = [
  'Brand Designer',
  'Design Engineer',
  'Creative Thinker',
  'Visual Storyteller',
  'Product Designer',
  'Video Editor',
  'Typography Designer',
  'Digital Designer',
  'Web Developer',
];
const wrap = document.querySelector('#hero-roles');
const word = wrap && wrap.querySelector('.role-word');
const still = matchMedia('(prefers-reduced-motion: reduce)');
let roles = DEFAULT_ROLES;
let index = 0;

function step() {
  if (document.hidden || still.matches) return;
  word.classList.add('is-out');
  setTimeout(() => {
    index = (index + 1) % roles.length;
    word.textContent = roles[index];
    word.classList.remove('is-out');
  }, 400);
}

export function setRoles(list) {
  if (!word) return;
  const others = list
    .flatMap((role) => String(role).split(/[,;|]+/))
    .map((role) => role.trim())
    .filter((role) => role && role.toLowerCase() !== 'graphic designer');
  roles = others.length ? others : DEFAULT_ROLES;
  index = 0;
  word.textContent = roles[0];
  wrap.hidden = false;
}

if (word) setInterval(step, 2800);
