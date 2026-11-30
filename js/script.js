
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

// Reveal content as it enters the viewport. Dynamically loaded cards are
// observed too, so Supabase content receives the same motion as static content.
(() => {
  const revealSelectors = [
    '.hero-index',
    '.work-websites-block',
    '.work-subheading',
    '.platform-home-teasers .section-heading',
    '.platform-home-teasers .platform-grid',
    '.platform-panel',
    '.footer-top',
    '.footer-bottom',
    '.dynamic-grid > *',
    '.platform-grid > *'
  ].join(',');

  const prepareReveal = root => {
    if (root.nodeType !== 1) return;
    if (root.matches(revealSelectors)) root.classList.add('reveal');
    root.querySelectorAll?.(revealSelectors).forEach(element => {
      element.classList.add('reveal');
    });
  };

  prepareReveal(document.body);

  if (!('IntersectionObserver' in window)) {
    document.querySelectorAll('.reveal').forEach(element => {
      element.classList.add('is-visible');
    });
    return;
  }

  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    });
  }, {
    threshold: 0.12,
    rootMargin: '0px 0px -6% 0px'
  });

  const observeReveals = root => {
    if (root.nodeType !== 1) return;
    if (root.matches('.reveal') && !root.classList.contains('is-visible')) {
      revealObserver.observe(root);
    }
    root.querySelectorAll?.('.reveal:not(.is-visible)').forEach(element => {
      revealObserver.observe(element);
    });
  };

  observeReveals(document.body);

  const contentObserver = new MutationObserver(mutations => {
    mutations.forEach(mutation => {
      mutation.addedNodes.forEach(node => {
        if (node.nodeType !== 1) return;
        prepareReveal(node);
        observeReveals(node);
      });
    });
  });

  contentObserver.observe(document.body, { childList: true, subtree: true });
})();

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


// Homepage about carousel: manual controls plus gentle autoplay.
(() => {
  const carousel = document.querySelector('#about-carousel');
  if (!carousel) return;
  const slides = [...carousel.querySelectorAll('.about-slide')];
  const status = carousel.querySelector('.about-carousel-status');
  const previous = carousel.querySelector('.about-carousel-prev');
  const next = carousel.querySelector('.about-carousel-next');
  if (slides.length < 2 || !previous || !next || !status) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let active = 0;
  let timer = null;

  const show = index => {
    active = (index + slides.length) % slides.length;
    slides.forEach((slide, i) => {
      slide.classList.toggle('is-active', i === active);
      slide.setAttribute('aria-hidden', i === active ? 'false' : 'true');
    });
    status.textContent = String(active + 1).padStart(2, '0') + ' — ' + String(slides.length).padStart(2, '0');
  };
  const stop = () => { if (timer) window.clearInterval(timer); timer = null; };
  const start = () => {
    stop();
    if (!reduceMotion && !document.hidden) timer = window.setInterval(() => show(active + 1), 4800);
  };

  previous.addEventListener('click', () => { show(active - 1); start(); });
  next.addEventListener('click', () => { show(active + 1); start(); });
  carousel.addEventListener('mouseenter', stop);
  carousel.addEventListener('mouseleave', start);
  carousel.addEventListener('focusin', stop);
  carousel.addEventListener('focusout', event => {
    if (!carousel.contains(event.relatedTarget)) start();
  });
  document.addEventListener('visibilitychange', () => document.hidden ? stop() : start());
  show(0);
  start();
})();
