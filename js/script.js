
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


// Active navigation: keep page links active and track homepage sections while scrolling.
(() => {
  const mainNav = document.querySelector('.main-nav');
  if (!mainNav) return;

  const links = [...mainNav.querySelectorAll('a[href]')];
  const cleanPath = value => value.endsWith('/') ? (value.slice(0, -1) || '/') : value;
  const currentPath = cleanPath(window.location.pathname);

  // Preserve active states for standalone pages and nested content pages.
  links.forEach(link => {
    const url = new URL(link.href, window.location.origin);
    const path = cleanPath(url.pathname);
    const current =
      path === currentPath ||
      (currentPath.startsWith('/journal/') && path === '/journal') ||
      ((currentPath.startsWith('/resources/') || currentPath.startsWith('/collections/')) && path === '/resources') ||
      (currentPath.startsWith('/services/') && path === '/services');

    if (current && !url.hash) {
      link.classList.add('is-active');
      link.setAttribute('aria-current', 'page');
    }
  });

  // Clean URLs map to sections on the homepage. This also works when the
  // homepage is served through /work, /experience, or /contact rewrites.
  const routeSections = {
    '/work': 'work',
    '/experience': 'experience',
    '/contact': 'contact'
  };

  const sectionLinks = links.map(link => {
    const url = new URL(link.href, window.location.origin);
    const path = cleanPath(url.pathname);
    const sectionId = url.hash
      ? decodeURIComponent(url.hash.slice(1))
      : routeSections[path];

    return sectionId
      ? { link, section: document.getElementById(sectionId) }
      : null;
  }).filter(item => item && item.section);

  if (!sectionLinks.length) return;

  const activate = activeItem => {
    sectionLinks.forEach(item => {
      const active = item === activeItem;
      item.link.classList.toggle('is-active', active);
      if (active) item.link.setAttribute('aria-current', 'location');
      else item.link.removeAttribute('aria-current');
    });
  };

  let ticking = false;
  const updateActiveSection = () => {
    ticking = false;
    const header = document.querySelector('.site-header');
    const activationLine = window.scrollY +
      (header ? header.offsetHeight : 0) +
      window.innerHeight * 0.28;

    // Highlight a navigation item only while its matching section is
    // currently under the activation line. Clear the navigation between
    // tracked sections instead of leaving the last item active.
    let activeItem = null;
    sectionLinks.forEach(item => {
      const rect = item.section.getBoundingClientRect();
      const sectionTop = rect.top + window.scrollY;
      const sectionBottom = sectionTop + rect.height;

      if (sectionTop <= activationLine && sectionBottom > activationLine) {
        activeItem = item;
      }
    });

    if (activeItem) activate(activeItem);
    else sectionLinks.forEach(item => {
      item.link.classList.remove('is-active');
      item.link.removeAttribute('aria-current');
    });
  };

  const requestUpdate = () => {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(updateActiveSection);
  };

  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);
  window.addEventListener('load', requestUpdate, { once: true });
  window.addEventListener('popstate', requestUpdate);
  window.addEventListener('hashchange', requestUpdate);
  requestUpdate();
})();
