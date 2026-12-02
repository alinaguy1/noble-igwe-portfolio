const ROUTES = Object.freeze({
  '/': null,
  '/home': null,
  '/work': 'work',
  '/collections': 'shop',
  '/tutorials': 'tutorials',
  '/experience': 'experience',
  '/contact': 'contact',
});
const PROJECT_QUERY_PARAMETER = 'project';
const ROUTE_RETRY_DELAYS = [300, 900];
const HEADER_SCROLL_GAP = 20;

const normalisePath = (path) =>
  path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;

function scrollToSection(path, smooth = false) {
  const normalisedPath = normalisePath(path);

  if (!(normalisedPath in ROUTES)) return;

  const hashId = window.location.hash
    ? decodeURIComponent(window.location.hash.slice(1))
    : '';
  const sectionId = hashId || ROUTES[normalisedPath];

  if (!sectionId) {
    window.scrollTo({
      top: 0,
      behavior: smooth ? 'smooth' : 'instant',
    });
    return;
  }

  const section = document.getElementById(sectionId);

  if (!section) return;

  const header = document.querySelector('.site-header');
  const headerHeight = header ? header.offsetHeight : 0;
  const position =
    section.getBoundingClientRect().top +
    window.scrollY -
    headerHeight -
    HEADER_SCROLL_GAP;

  window.scrollTo({
    top: Math.max(0, position),
    behavior: smooth ? 'smooth' : 'instant',
  });
}

function closeMobileNavigation() {
  const menuToggle = document.querySelector('.menu-toggle');
  const mainNav = document.querySelector('.main-nav');

  if (!menuToggle || !mainNav) return;

  menuToggle.setAttribute('aria-expanded', 'false');
  menuToggle.setAttribute('aria-label', 'Open navigation');
  mainNav.classList.remove('is-open', 'open', 'active');
}

function handleNavigationClick(event) {
  const link = event.target.closest('a');

  if (
    !link ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    (link.target && link.target !== '_self')
  ) {
    return;
  }

  const url = new URL(link.href, window.location.origin);

  if (url.origin !== window.location.origin) return;

  const path = normalisePath(url.pathname);

  if (
    url.searchParams.has(PROJECT_QUERY_PARAMETER) ||
    !(path in ROUTES)
  ) {
    return;
  }

  event.preventDefault();

  if (
    normalisePath(window.location.pathname) !== path ||
    window.location.hash !== url.hash
  ) {
    window.history.pushState({}, '', path + url.hash);
  }

  scrollToSection(path, true);
  closeMobileNavigation();
}

function initialiseRoute() {
  const path = normalisePath(window.location.pathname);

  if (!(path in ROUTES)) return;

  scrollToSection(path, false);
  ROUTE_RETRY_DELAYS.forEach((delay) => {
    window.setTimeout(() => scrollToSection(path, false), delay);
  });
}

document.addEventListener('click', handleNavigationClick);
window.addEventListener('popstate', () => {
  scrollToSection(window.location.pathname, true);
});
window.addEventListener('hashchange', () => {
  scrollToSection(window.location.pathname, true);
});

if (document.readyState === 'complete') {
  initialiseRoute();
} else {
  window.addEventListener('load', initialiseRoute, { once: true });
}
