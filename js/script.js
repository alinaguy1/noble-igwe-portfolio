
const menuToggle = document.querySelector('.menu-toggle');
const nav = document.querySelector('.main-nav');

// Mobile navigation
if (menuToggle && nav) {
  menuToggle.addEventListener('click', () => {
    const isOpen = menuToggle.getAttribute('aria-expanded') === 'true';

    menuToggle.setAttribute('aria-expanded', String(!isOpen));
    menuToggle.setAttribute(
      'aria-label',
      isOpen ? 'Open navigation' : 'Close navigation'
    );

    nav.classList.toggle('open', !isOpen);
  });

  nav.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
      nav.classList.remove('open');
      menuToggle.setAttribute('aria-expanded', 'false');
      menuToggle.setAttribute('aria-label', 'Open navigation');
    });
  });
}

// Reveal elements as they enter the viewport
if ('IntersectionObserver' in window) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });

  document.querySelectorAll('.reveal').forEach(element => {
    revealObserver.observe(element);
  });
} else {
  document.querySelectorAll('.reveal').forEach(element => {
    element.classList.add('is-visible');
  });
}

// Keep copyright year current
const year = document.querySelector('#year');

if (year) {
  year.textContent = new Date().getFullYear();
}

// Placeholder social links
document.querySelectorAll('[data-placeholder-link]').forEach(link => {
  link.addEventListener('click', event => {
    if (link.getAttribute('href') !== '#') return;

    event.preventDefault();

    alert(
      `Add your ${link.dataset.placeholderLink} profile URL in the admin dashboard (Site content) before publishing.`
    );
  });
});


// Active navigation: underline the current page and the homepage section in view.
(() => {
  const nav = document.querySelector('.main-nav');
  if (!nav) return;

  const links = [...nav.querySelectorAll('a[href]')];
  const cleanPath = value => value.replace(/\\/$/, '') || '/';
  const currentPath = cleanPath(window.location.pathname);
  const isHome = currentPath === '/';

  links.forEach(link => {
    const url = new URL(link.href, window.location.origin);
    const path = cleanPath(url.pathname);
    let current = false;

    if (isHome) {
      current = path === '/' && !url.hash;
    } else if (path === currentPath) {
      current = true;
    } else if (currentPath.startsWith('/journal/') && path === '/journal') {
      current = true;
    } else if ((currentPath.startsWith('/resources/') || currentPath.startsWith('/collections/')) && path === '/resources') {
      current = true;
    } else if (currentPath.startsWith('/services/') && path === '/services') {
      current = true;
    }

    if (current) {
      link.classList.add('is-active');
      link.setAttribute('aria-current', 'page');
    }
  });

  if (!isHome || !('IntersectionObserver' in window)) return;

  const sectionLinks = links.filter(link => {
    const url = new URL(link.href, window.location.origin);
    return cleanPath(url.pathname) === '/' && url.hash;
  });
  const sections = sectionLinks
    .map(link => ({ link, section: document.querySelector(decodeURIComponent(new URL(link.href).hash)) }))
    .filter(item => item.section);

  if (!sections.length) return;

  const activate = link => {
    sectionLinks.forEach(item => {
      const active = item === link;
      item.classList.toggle('is-active', active);
      if (active) item.setAttribute('aria-current', 'location');
      else item.removeAttribute('aria-current');
    });
  };

  const observer = new IntersectionObserver(entries => {
    const visible = entries
      .filter(entry => entry.isIntersecting)
      .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (!visible) return;
    const match = sections.find(item => item.section === visible.target);
    if (match) activate(match.link);
  }, { rootMargin: '-22% 0px -58% 0px', threshold: [0, 0.1, 0.25, 0.5] });

  sections.forEach(item => observer.observe(item.section));

  const hashMatch = sections.find(item => item.link.hash === window.location.hash);
  if (hashMatch) activate(hashMatch.link);
})();
