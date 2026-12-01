
// Applies text, images, links, experience and skills saved in the admin dashboard (Supabase).

/**
 * In light appearance, invert only near-neutral (black/white/grey) signature
 * pixels. Chromatic pixels are left untouched. The source image is cached so
 * switching appearance never compounds the effect.
 */
function applySelectiveSignatureNegative(img, source, invertNeutral) {
  if (!img || !source) return;
  if (invertNeutral && img.dataset.signatureProcessed === source) return;
  img.dataset.signatureSource = source;
  img.crossOrigin = 'anonymous';
  const render = () => {
    if (img.dataset.signatureSource !== source) return;
    if (!invertNeutral) {
      delete img.dataset.signatureProcessed;
      if (img.src !== source) img.src = source;
      return;
    }
    try {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(img, 0, 0);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      const data = pixels.data;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] === 0) continue;
        const max = Math.max(data[i], data[i + 1], data[i + 2]);
        const min = Math.min(data[i], data[i + 1], data[i + 2]);
        // Treat only genuinely black/white/grey pixels as monochrome.
        if (max - min <= 18) {
          data[i] = 255 - data[i];
          data[i + 1] = 255 - data[i + 1];
          data[i + 2] = 255 - data[i + 2];
        }
      }
      context.putImageData(pixels, 0, 0);
      img.dataset.signatureProcessed = source;
      img.src = canvas.toDataURL('image/png');
    } catch (error) {
      // A host that blocks cross-origin canvas access keeps the original art.
      console.info('Selective signature negative unavailable for this image.', error);
      img.src = source;
    }
  };
  if (img.complete && img.naturalWidth) render();
  else {
    img.addEventListener('load', render, { once: true });
    if (img.getAttribute('src') !== source) img.src = source;
  }
}


// Works on every page: anything a page doesn't have is simply skipped.
// If Supabase is not configured, the built-in HTML content stays unchanged.

import { getClient } from './supabase-client.js';
import { setRoles } from './roles.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];

const has = (settings, key) =>
  Object.prototype.hasOwnProperty.call(settings, key);

// Rich text: *word* highlights a word.
// A new line becomes a line break.
function renderRich(element, text, tag) {
  if (!element) return;

  element.replaceChildren();

  String(text).split('\n').forEach((line, lineIndex) => {
    if (lineIndex) {
      element.append(document.createElement('br'));
    }

    line.split(/(\*[^*]+\*)/g).forEach(part => {
      if (!part) return;

      if (
        part.startsWith('*') &&
        part.endsWith('*') &&
        part.length > 2
      ) {
        const mark = document.createElement(tag);
        mark.textContent = part.slice(1, -1);
        element.append(mark);
      } else {
        element.append(document.createTextNode(part));
      }
    });
  });
}

function setText(selector, settings, key) {
  const element = $(selector);

  if (!element || !has(settings, key)) return;

  const value = String(settings[key] ?? '');

  element.textContent = value;
  element.hidden = !value.trim();
}

const initials = name =>
  name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(word => word[0].toUpperCase())
    .join('');

function applyName(name) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const [first = '', ...rest] = words;

  const h1 = $('#hero-name');

  if (h1) {
    h1.replaceChildren();

    const firstName = document.createElement('span');
    firstName.className = 'name-part';
    firstName.textContent = first;

    const otherNames = document.createElement('span');
    otherNames.className = 'name-part';
    otherNames.textContent = rest.join(' ');

    const dot = document.createElement('span');
    dot.className = 'period';
    dot.textContent = '.';

    h1.append(
      firstName,
      document.createTextNode(' '),
      otherNames,
      dot
    );
  }

  const mark = initials(name);

  [...$$('.wm-text'), ...$$('.js-initials')].forEach(node => {
    node.replaceChildren(document.createTextNode(mark));

    const period = document.createElement('span');
    period.textContent = '.';

    node.append(period);
  });

  $$('.js-name, #footer-name').forEach(node => {
    node.textContent = name.toUpperCase();
  });

  $$('.wordmark[aria-label]').forEach(link => {
    link.setAttribute('aria-label', `${name} home`);
  });

  $$('.js-photo').forEach(img => {
    img.alt = `Portrait of ${name}`;
  });

  $$('.logo-img').forEach(img => {
    img.alt = `${name} logo`;
  });

  const signature = $('#signature');

  if (signature) {
    signature.alt = `Signature of ${name}`;
  }

  const fallback = $('.signature-fallback');

  if (fallback) {
    fallback.textContent = name;
  }
}

function animateAboutCounters() {
  const counters = $$('[data-about-counter]');
  if (!counters.length) return;
  const run = counter => {
    if (counter.dataset.counted === 'true') return;
    counter.dataset.counted = 'true';
    const target = Math.max(0, Number.parseInt(counter.dataset.target || '0', 10) || 0);
    const suffix = document.createElement('span');
    suffix.textContent = '+';
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || target === 0) {
      counter.replaceChildren(document.createTextNode(String(target)), suffix);
      return;
    }
    const duration = 1500;
    const start = performance.now();
    const tick = now => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      counter.replaceChildren(document.createTextNode(String(Math.round(target * eased))), suffix);
      if (progress < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  if (!('IntersectionObserver' in window)) { counters.forEach(run); return; }
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) { run(entry.target); observer.unobserve(entry.target); }
    });
  }, { threshold: 0.35 });
  counters.forEach(counter => observer.observe(counter));
}

function applySettings(s) {
  // Give each route its own editable visual settings, including background artwork.
  const route = (location.pathname.replace(/\/$/, '') || '/');
  const pageKey = route === '/' ? 'home' : route === '/about' ? 'about' :
    (route === '/work' || route === '/collections') ? 'work' :
    (route === '/resources' || route.startsWith('/resources/')) ? 'library' :
    route === '/experience' ? 'experience' : route === '/contact' ? 'contact' : 'home';
  document.body.classList.add('page-' + pageKey);
  const pageSettings = {
    bg: s['page_' + pageKey + '_bg'],
    text: s['page_' + pageKey + '_text'],
    heading: s['page_' + pageKey + '_heading'],
    panel: s['page_' + pageKey + '_panel'],
    accent: s['page_' + pageKey + '_accent'],
    header: s['page_' + pageKey + '_header'],
    muted: s['page_' + pageKey + '_muted'],
    border: s['page_' + pageKey + '_border'],
    buttonBg: s['page_' + pageKey + '_button_bg'],
    buttonText: s['page_' + pageKey + '_button_text'],
    inputBg: s['page_' + pageKey + '_input_bg'],
    inputText: s['page_' + pageKey + '_input_text']
  };
  const useCustomPagePalette = String(s['page_' + pageKey + '_custom_palette']) === 'true';
  Object.entries(pageSettings).forEach(([name,value]) => {
    const cssName = name.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase());
    if (useCustomPagePalette && /^#[0-9a-f]{6}$/i.test(String(value || ''))) {
      document.body.style.setProperty('--page-' + cssName, value);
    } else {
      document.body.style.removeProperty('--page-' + cssName);
    }
  });
  const pageImage = String(s['page_' + pageKey + '_background_image'] || '').trim();
  if (pageImage) document.body.style.backgroundImage = 'linear-gradient(rgba(0,0,0,.24),rgba(0,0,0,.24)), url("' + pageImage.replace(/["\\\\]/g, '') + '")';
  else document.body.style.backgroundImage = '';

  // The nav order is editable in the Site Content tab. Unknown/duplicate keys are ignored.
  const nav = $('.main-nav');
  if (nav) {
    const order = String(s.nav_order || '').split(/[,\r\n]+/).map(v => v.trim().toLowerCase()).filter(Boolean);
    const paths = { home: '/', about: '/about', work: '/work', library: '/resources', experience: '/experience', contact: '/contact' };
    const links = [...nav.querySelectorAll('a')];
    const keyFor = link => {
      try {
        const u = new URL(link.href, location.origin);
        if (u.origin !== location.origin) return '';
        if (u.pathname === '/' && u.hash === '#contact') return 'contact';
        return Object.keys(paths).find(k => paths[k] === u.pathname.replace(/\/$/, '') || (k === 'home' && u.pathname === '/')) || '';
      } catch (_) { return ''; }
    };
    const byKey = new Map();
    links.forEach(link => { const key = keyFor(link); if (key && !byKey.has(key)) byKey.set(key, link); });
    const sorted = [...new Set(order)].filter(k => paths[k] && byKey.has(k));
    if (sorted.length) {
      const ordered = [...sorted.map(k => byKey.get(k)), ...links.filter(link => !sorted.includes(keyFor(link)))];
      ordered.forEach(link => nav.append(link));
    }
  }
  const navLabels = {'/':s.nav_home,'/about':s.nav_about,'/work':s.nav_work,'/resources':s.nav_library,'/experience':s.nav_experience,'/contact':s.nav_contact};
  Object.entries(navLabels).forEach(([href,label]) => {
    if (!String(label || '').trim()) return;
    $$('.main-nav a').filter(link => {
      try {
        const url = new URL(link.href, location.origin);
        const path = url.pathname.replace(/\/$/, '');
        return url.origin === location.origin &&
          ((path === href.replace(/\/$/, '') && !url.hash) ||
           (href === '/contact' && url.hash === '#contact'));
      } catch (_) { return false; }
    }).forEach(link => {
      const arrow = link.querySelector('span');
      if (arrow) {
        const value = arrow.textContent;
        link.textContent = label.trim() + ' ';
        const next = document.createElement('span');
        next.textContent = value;
        link.append(next);
      } else link.textContent = label.trim();
    });
  });
  if ($('#listing-kicker') && has(s,'library_kicker')) $('#listing-kicker').textContent=s.library_kicker;
  if ($('#listing-title') && has(s,'library_title')) $('#listing-title').textContent=s.library_title;
  if ($('#listing-intro') && has(s,'library_intro')) $('#listing-intro').textContent=s.library_intro;
  const root=document.documentElement, light=window.matchMedia('(prefers-color-scheme: light)').matches;
  const applyPalette=useLight=>{
    const pairs=[['--blue',s.palette_blue],['--red',s.palette_red],['--bg',useLight?s.palette_light_bg:s.palette_dark_bg],['--panel',useLight?s.palette_light_panel:s.palette_dark_panel],['--ink',useLight?s.palette_light_text:s.palette_dark_text]];
    pairs.forEach(([property,value])=>{if(/^#[0-9a-f]{6}$/i.test(String(value||'')))root.style.setProperty(property,value);});
  };
  applyPalette(light);
  if(!window.__portfolioPaletteListenerAdded){window.matchMedia('(prefers-color-scheme: light)').addEventListener?.('change',event=>applyPalette(event.matches));window.__portfolioPaletteListenerAdded=true;}
  const isHome = Boolean($('#hero-name'));

  // Site name
  if (has(s, 'site_name') && s.site_name.trim()) {
    applyName(s.site_name);
  }

  // Homepage metadata
  if (isHome) {
    if (has(s, 'page_title') && s.page_title.trim()) {
      document.title = s.page_title;
    }

    if (has(s, 'page_description')) {
      document
        .querySelector('meta[name="description"]')
        ?.setAttribute('content', s.page_description);
    }
  }

  // Homepage hero
  setText('#hero-greeting', s, 'hero_greeting');
  setText('#hero-label', s, 'hero_label');

  if (has(s, 'hero_roles') && s.hero_roles.trim()) {
    setRoles(s.hero_roles.split('\n'));
  }

  const tagline = $('#hero-tagline');

  if (tagline && has(s, 'hero_tagline')) {
    renderRich(tagline, s.hero_tagline, 'b');
    tagline.hidden = !s.hero_tagline.trim();
  }

  setText('#hero-intro', s, 'hero_intro');

  // Homepage About teaser
  if (has(s, 'about_heading')) {
    renderRich($('#about-heading'), s.about_heading, 'em');
  }

  setText('#about-text-1', s, 'about_text_1');
  setText('#about-text-2', s, 'about_text_2');

  // About page
  if (
    has(s, 'about_page_heading') &&
    s.about_page_heading.trim()
  ) {
    renderRich(
      $('#about-page-heading'),
      s.about_page_heading,
      'em'
    );
  }

  const pageText = $('#about-page-text');

  if (
    pageText &&
    has(s, 'about_page_text') &&
    s.about_page_text.trim()
  ) {
    pageText.replaceChildren();

    s.about_page_text
      .split(/\n\s*\n/)
      .map(paragraph => paragraph.trim())
      .filter(Boolean)
      .forEach(paragraph => {
        const p = document.createElement('p');
        p.textContent = paragraph;
        pageText.append(p);
      });
  }

  // About page statistics: values are managed from Admin > Site content.
  const statDefaults = { about_stat_projects: 200, about_stat_clients: 50, about_stat_years: 5 };
  $$('[data-about-counter]').forEach(counter => {
    const key = counter.dataset.aboutCounter;
    const raw = has(s, key) ? s[key] : statDefaults[key];
    const target = Math.max(0, Number.parseInt(raw, 10) || 0);
    counter.dataset.target = String(target);
    counter.setAttribute('aria-label', `${target}+`);
    const suffix = document.createElement('span');
    suffix.textContent = '+';
    counter.replaceChildren(document.createTextNode('0'), suffix);
  });
  animateAboutCounters();

  // Switch between separately uploaded signature artwork for each device theme.
  const signature = $('#signature');
  const updateSignatureForAppearance = () => {
    if (!signature) return;
    const prefersLight = window.matchMedia('(prefers-color-scheme: light)').matches;
    const darkSignature = String(s.signature_url || '').trim();
    const lightSignature = String(s.light_signature_url || '').trim() || '/assets/images/signature-light.svg';
    const chosenSignature = prefersLight ? lightSignature : (darkSignature || '/assets/images/signature.svg');
    if (chosenSignature) {
      signature.hidden = false;
      signature.classList.remove('is-dark');
      if (prefersLight && chosenSignature === lightSignature) {
        signature.dataset.signatureSource = chosenSignature;
        signature.src = chosenSignature;
      } else {
        applySelectiveSignatureNegative(signature, chosenSignature, false);
      }
    } else {
      signature.hidden = true;
    }
    const fallback = $('.signature-fallback');
    if (fallback) fallback.hidden = Boolean(chosenSignature);
  };
  updateSignatureForAppearance();
  if (!window.__portfolioSignatureAppearanceListenerAdded) {
    window.matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', updateSignatureForAppearance);
    window.__portfolioSignatureAppearanceListenerAdded = true;
  }

  // Contact
  const contactHeading = $('#contact-heading');

  if (contactHeading && has(s, 'contact_heading')) {
    renderRich(contactHeading, s.contact_heading, 'em');

    const dot = document.createElement('span');
    dot.className = 'period';
    dot.textContent = '.';

    contactHeading.append(dot);
  }

  setText('#contact-text', s, 'contact_text');

  // Email
  if (has(s, 'email') && s.email.trim()) {
    const email = s.email.trim();

    $$('a[href^="mailto:"]').forEach(link => {
      const query = link.getAttribute('href').split('?')[1];

      link.setAttribute(
        'href',
        `mailto:${email}${query ? '?' + query : ''}`
      );
    });

    const label = $('#contact-email-link');

    if (label) {
      label.replaceChildren(
        document.createTextNode(email.toUpperCase() + ' ')
      );

      const arrow = document.createElement('span');
      arrow.textContent = '↗';

      label.append(arrow);
    }
  }

  // Footer and social links
  // Hidden until a URL is saved in the admin dashboard.
  $$('[data-social]').forEach(link => {
    const url = String(s[link.dataset.social] || '').trim();

    link.hidden = !url;

    if (url) {
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
  });

  // CV link
  const cv = $('#cv-link');

  if (cv && has(s, 'cv_url') && s.cv_url.trim()) {
    cv.href = s.cv_url.trim();
    cv.target = '_blank';
    cv.rel = 'noopener noreferrer';
    cv.hidden = false;
  }

  // Profile photo
  if (has(s, 'photo_url') && s.photo_url.trim()) {
    $$('.js-photo').forEach(img => {
      img.style.visibility = '';
      img.src = s.photo_url.trim();
    });
  }

  // Select the uploaded logo variant for the visitor's current device theme.
  // Use querySelectorAll (the $ helper returns only one element), and recover
  // correctly when the HTML's initial image request failed before this module ran.
  const darkLogo = String(s.logo_url || '').trim() || '/assets/images/logo.svg';
  const lightLogo = String(s.light_logo_url || '').trim() || '/assets/images/logo-light.svg';
  const appearance = window.matchMedia('(prefers-color-scheme: light)');
  const updateLogoForAppearance = () => {
    const localLogo = appearance.matches ? '/assets/images/logo-light.svg' : '/assets/images/logo.svg';
    const chosenLogo = appearance.matches ? lightLogo : darkLogo;

    document.querySelectorAll('.logo-img').forEach(img => {
      const fallback = img.previousElementSibling;
      img.alt = `${String(s.site_name || 'Noble Igwe')} logo`;
      img.hidden = false;
      if (fallback) fallback.hidden = true;

      img.onerror = () => {
        // Try the matching bundled SVG once if an admin-uploaded logo fails.
        if (chosenLogo !== localLogo && img.dataset.localFallback !== 'true') {
          img.dataset.localFallback = 'true';
          img.src = localLogo;
          return;
        }
        img.hidden = true;
        if (fallback) fallback.hidden = false;
      };

      img.onload = () => {
        img.hidden = false;
        img.dataset.localFallback = 'false';
        if (fallback) fallback.hidden = true;
      };

      // A broken image may already have fired the HTML onerror handler before
      // this module attaches its handlers. Retry it instead of hiding its fallback.
      const failedBeforeHandler = img.complete && img.naturalWidth === 0;
      if (img.getAttribute('src') !== chosenLogo || failedBeforeHandler || img.hidden) {
        img.dataset.localFallback = 'false';
        img.src = chosenLogo;
      }
    });
  };
  updateLogoForAppearance();
  if (!window.__portfolioLogoAppearanceListenerAdded) {
    appearance.addEventListener?.('change', updateLogoForAppearance);
    window.__portfolioLogoAppearanceListenerAdded = true;
  }
}

// Creates HTML elements safely.
function makeEl(tag, className, text) {
  const node = document.createElement(tag);

  if (className) {
    node.className = className;
  }

  if (text !== undefined) {
    node.textContent = text;
  }

  return node;
}

// Render experience from Supabase.
function renderExperience(rows) {
  const list = $('.experience-list');

  if (!list) return;

  list.replaceChildren();

  rows.forEach(row => {
    const article = makeEl(
      'article',
      'experience-item reveal is-visible'
    );

    const body = makeEl('div');

    body.append(
      makeEl('h3', '', row.company || ''),
      makeEl('p', 'role', row.role || '')
    );

    const lines = (row.description || '')
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean);

    if (lines.length > 1) {
      const points = makeEl('ul', 'experience-points');

      lines.forEach(line => {
        points.append(makeEl('li', '', line));
      });

      body.append(points);
    } else {
      body.append(
        makeEl('p', '', lines[0] || '')
      );
    }

    article.append(
      makeEl('span', 'experience-date', row.period_label || ''),
      body,
      makeEl('span', 'experience-type', row.tag || '')
    );

    list.append(article);
  });

  const section = $('#experience');

  if (section) {
    section.hidden = rows.length === 0;
  }
}

// Render skill categories with their associated tools underneath each category.
function renderSkills(rows, toolRows = []) {
  const list = $('.capability-list');
  if (!list) return;

  const capabilities = rows.filter(row => row.kind === 'capability' && row.is_visible !== false);
  const visibleTools = toolRows.filter(row => row.is_visible !== false);

  // Keep the expertise section useful even when the tools table has not yet
  // been migrated, is empty, or its public read policy is not configured.
  // Supabase-managed tools are merged with these starter associations.
  const starterTools = {
    'brand identity & logo design': ['Adobe Illustrator', 'CorelDRAW', 'Figma'],
    'marketing & advertising': ['Adobe Photoshop', 'Adobe Illustrator', 'Canva'],
    'social media & digital design': ['Adobe Photoshop', 'Canva', 'Figma'],
    'typography & print design': ['Adobe InDesign', 'CorelDRAW', 'Adobe Illustrator'],
    'web development': ['HTML', 'CSS', 'JavaScript', 'React', 'Supabase']
  };

  list.replaceChildren();

  capabilities.forEach((row, index) => {
    const item = makeEl('article', 'capability-item reveal is-visible');
    const heading = makeEl('div', 'capability-row');
    heading.append(
      makeEl('span', '', String(index + 1).padStart(2, '0')),
      makeEl('h3', '', row.title || ''),
      makeEl('p', '', row.description || ''),
      makeEl('b', '', '↗')
    );
    item.append(heading);

    const categoryKey = String(row.title || '').trim().toLowerCase();
    const databaseTools = visibleTools
      .filter(tool => String(tool.skill_category || '').trim().toLowerCase() === categoryKey)
      .map(tool => String(tool.name || '').trim())
      .filter(Boolean);
    const names = [...new Set([...(starterTools[categoryKey] || []), ...databaseTools])];

    if (names.length) {
      const toolLine = makeEl('div', 'capability-tools');
      toolLine.setAttribute('aria-label', `Tools used for ${row.title || 'this skill'}`);
      names.forEach(name => toolLine.append(makeEl('span', 'capability-tool', name)));
      item.append(toolLine);
    }
    if (index >= 5) item.hidden = true;
    list.append(item);
  });

  if (capabilities.length > 5) {
    let expanded = false;
    const toggle = makeEl('button', 'skills-expand-toggle', 'See More');
    toggle.type = 'button';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.addEventListener('click', () => {
      expanded = !expanded;
      [...list.querySelectorAll('.capability-item')].forEach((item, index) => { if (index >= 5) item.hidden = !expanded; });
      toggle.textContent = expanded ? 'See Less' : 'See More';
      toggle.setAttribute('aria-expanded', String(expanded));
    });
    list.after(toggle);
  }

  list.hidden = capabilities.length === 0;
  const section = $('#capabilities');
  if (section) section.hidden = capabilities.length === 0;
}

// Load content from Supabase.
async function loadSiteContent() {
  const supabase = await getClient();

  if (!supabase) { applySettings({}); return; }

  try {
    const [settings, experience, skills, tools] = await Promise.all([
      supabase
        .from('site_settings')
        .select('key,value'),

      supabase
        .from('experience')
        .select('*')
        .order('sort_order', { ascending: true }),

      supabase
        .from('skills')
        .select('*')
        .order('sort_order', { ascending: true }),

      supabase
        .from('tools')
        .select('name,skill_category,sort_order,is_visible')
        .eq('is_visible', true)
        .order('sort_order', { ascending: true })
    ]);

    if (settings.error) {
      throw settings.error;
    }

    const savedSettings = Object.fromEntries(
      (settings.data || []).map(row => [row.key, row.value ?? ''])
    );
    applySettings(savedSettings);

    if (!experience.error && experience.data) {
      renderExperience(experience.data);
    }

    if (!skills.error && skills.data) {
      renderSkills(skills.data, tools.data || []);
    }

  } catch (error) {
    console.info(
      'Could not load saved site content. Showing built-in content.',
      error
    );
    applySettings({});
  }
}

loadSiteContent();
