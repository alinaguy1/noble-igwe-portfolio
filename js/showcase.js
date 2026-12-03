import { getClient } from './supabase-client.js';
import { fetchSkills, fetchVisibleTools } from './services/site-content-service.js';

const $ = (s) => document.querySelector(s);
const node = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};
const safeUrl = (value) => {
  try {
    const u = new URL(value);
    return ['http:', 'https:'].includes(u.protocol) ? u.href : '';
  } catch {
    return '';
  }
};
const empty = (grid, text) => {
  const p = node('p', 'dynamic-empty', text);
  grid.replaceChildren(p);
};

function renderTicker(selector, labels) {
  const root = $(selector);
  if (!root) return;
  const track = root.querySelector('.ticker-track');
  if (!track) return;
  track.replaceChildren();

  const cleanLabels = [
    ...new Set(labels.map((value) => String(value || '').trim()).filter(Boolean)),
  ];
  if (!cleanLabels.length) {
    root.hidden = true;
    return;
  }

  root.hidden = false;
  const stage = root.closest('.ticker-stage');
  if (stage) stage.hidden = false;
  const makeGroup = (hidden = false) => {
    const group = node('div', 'ticker-group');
    if (hidden) group.setAttribute('aria-hidden', 'true');
    cleanLabels.forEach((label) => {
      const item = node('span', 'ticker-item', label);
      const divider = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      divider.setAttribute('viewBox', '0 0 24 24');
      divider.setAttribute('aria-hidden', 'true');
      divider.setAttribute('focusable', 'false');
      divider.innerHTML = '<path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9 4.9 19.1" />';
      item.append(divider);
      group.append(item);
    });
    return group;
  };

  // Two identical groups make the -50% animation loop seamless without a blank frame.
  track.append(makeGroup(), makeGroup(true));
}

function cardImage(url, alt) {
  const media = node('div', 'dynamic-card-media');
  if (url) {
    const img = node('img');
    img.src = url;
    img.alt = alt || '';
    img.loading = 'lazy';
    img.decoding = 'async';
    media.append(img);
  } else media.append(node('div', 'dynamic-placeholder'));
  return media;
}
function makeCard({ image, title, description, tags, actions }) {
  const article = node('article', 'dynamic-card');
  article.append(cardImage(image, title));
  const body = node('div', 'dynamic-card-body');
  body.append(node('h3', '', title));
  if (description) body.append(node('p', '', description));
  if (tags?.length) {
    const tagBox = node('div', 'dynamic-tags');
    tags.forEach((t) => tagBox.append(node('span', '', t)));
    body.append(tagBox);
  }
  if (actions?.length) {
    const actionBox = node('div', 'dynamic-card-actions');
    actions.forEach((a) => actionBox.append(a));
    body.append(actionBox);
  }
  article.append(body);
  return article;
}
function linkButton(label, url, cls = 'button button-dark') {
  const a = node('a', cls, label + ' ↗');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}
function showEmptyIfNone(grid, text) {
  if (!grid.children.length) empty(grid, text);
}

function youtubeId(url) {
  try {
    const u = new URL(url);
    if (u.hostname === 'youtu.be') return u.pathname.slice(1).split('/')[0];
    if (u.hostname.endsWith('youtube.com')) {
      if (u.pathname === '/watch') return u.searchParams.get('v');
      if (u.pathname.startsWith('/shorts/')) return u.pathname.split('/')[2];
      if (u.pathname.startsWith('/embed/')) return u.pathname.split('/')[2];
    }
  } catch {}
  return null;
}
function videoEmbed(url) {
  const id = youtubeId(url);
  if (id) return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1`;
  try {
    const u = new URL(url);
    if (u.hostname === 'vimeo.com' || u.hostname.endsWith('.vimeo.com')) {
      const id = u.pathname.split('/').filter(Boolean).pop();
      if (/^\d+$/.test(id)) return `https://player.vimeo.com/video/${id}?autoplay=1`;
    }
  } catch {}
  return '';
}
function openPlayer(url) {
  const dlg = $('#tutorial-player'),
    frame = dlg.querySelector('iframe'),
    embed = videoEmbed(url);
  if (!embed) return false;
  frame.src = embed;
  dlg.showModal();
  return true;
}
$('#tutorial-player .preview-close')?.addEventListener('click', () => {
  const d = $('#tutorial-player');
  d.close();
  d.querySelector('iframe').src = '';
});
$('#tutorial-player')?.addEventListener('close', () => {
  $('#tutorial-player iframe').src = '';
});
$('#site-preview .preview-close')?.addEventListener('click', () => {
  const d = $('#site-preview');
  d.close();
  d.querySelector('iframe').src = '';
});
$('#site-preview')?.addEventListener('close', () => {
  $('#site-preview iframe').src = '';
});
function previewSite(url) {
  const dlg = $('#site-preview'),
    frame = dlg.querySelector('iframe'),
    fallback = dlg.querySelector('.preview-fallback'),
    open = dlg.querySelector('.preview-open');
  fallback.hidden = true;
  frame.hidden = false;
  frame.src = url;
  open.href = url;
  dlg.showModal();
  let failed = false;
  const timer = setTimeout(() => {
    if (!failed) {
      fallback.hidden = false;
      frame.hidden = true;
    }
  }, 4500);
  frame.onload = () => {
    clearTimeout(
      timer,
    ); /* Some cross-origin frame denials still dispatch load; browsers do not expose a reliable failure signal. */
  };
  frame.onerror = () => {
    failed = true;
    clearTimeout(timer);
    fallback.hidden = false;
    frame.hidden = true;
  };
}
function renderFilters(root, values, callback) {
  root.replaceChildren();
  const all = ['All', ...values];
  all.forEach((v, i) => {
    const b = node('button', '', v);
    b.type = 'button';
    if (i === 0) b.classList.add('active');
    b.addEventListener('click', () => {
      root.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
      callback(i === 0 ? 'all' : v);
    });
    root.append(b);
  });
}
const DEFAULT_SKILL_TICKER = [
  'Brand Identity & Logo Design',
  'Marketing & Advertising',
  'Social Media Design',
  'Digital Design',
  'Typography',
  'Print Design',
  'Web Development',
];
const DEFAULT_TOOL_TICKER = [
  'Adobe Photoshop',
  'Adobe Illustrator',
  'Figma',
  'After Effects',
  'Affinity Designer',
  'Adobe InDesign',
  'CorelDRAW',
  'HTML',
  'CSS',
  'JavaScript',
  'React',
  'Supabase',
];

async function loadShowcase() {
  // Render real text immediately. Supabase data replaces these defaults when available.
  // This prevents blank/hidden ticker bars if the database is empty or temporarily unavailable.
  renderTicker('#skills-ticker', DEFAULT_SKILL_TICKER);
  renderTicker('#tools-ticker', DEFAULT_TOOL_TICKER);
  const db = await getClient();
  if (!db) return;
  try {
    // Skills and tools are shared with site-content.js, so they are requested once per page.
    const [skills, tools, websites, products, tutorials] = await Promise.all([
      fetchSkills(),
      fetchVisibleTools(),
      db
        .from('websites')
        .select('title,description,url,image_url,tech_tags,is_featured')
        .eq('is_visible', true)
        .order('sort_order'),
      db
        .from('products')
        .select('title,description,cover_url,product_type,price_text,buy_url')
        .eq('is_visible', true)
        .order('sort_order'),
      db
        .from('tutorials')
        .select('title,description,video_url,thumbnail_url,category')
        .eq('is_visible', true)
        .order('sort_order'),
    ]);
    const skillLabels = (skills.data || [])
      .filter((x) => x.kind === 'capability' && x.is_visible === true)
      .map((x) => x.title)
      .filter(Boolean);
    const toolLabels = (tools.data || []).map((x) => x.name).filter(Boolean);
    if (skillLabels.length) renderTicker('#skills-ticker', skillLabels);
    if (toolLabels.length) renderTicker('#tools-ticker', toolLabels);
    const wg = $('#websites-grid');
    if (wg) {
      wg.replaceChildren();
      (websites.data || []).forEach((w) => {
        const url = safeUrl(w.url);
        if (!url) return;
        const preview = node('button', 'text-link', 'Preview ↗');
        preview.type = 'button';
        preview.addEventListener('click', () => previewSite(url));
        wg.append(
          makeCard({
            image: w.image_url,
            title: w.title,
            description: w.description,
            tags: [...(w.tech_tags || []), ...(w.is_featured ? ['FEATURED'] : [])],
            actions: [linkButton('Visit Live Site', url), preview],
          }),
        );
      });
      const block = $('#work-websites-block');
      if (block) block.hidden = wg.children.length === 0;
      showEmptyIfNone(wg, 'No websites published yet.');
    }
    const pg = $('#products-grid');
    if (pg) {
      const rows = products.data || [];
      const draw = (f) => {
        pg.replaceChildren();
        rows
          .filter((x) => f === 'all' || x.product_type === f)
          .forEach((x) => {
            const url = safeUrl(x.buy_url);
            const tags = [x.product_type === 'book' ? 'BOOK' : 'MATERIAL', x.price_text].filter(
              Boolean,
            );
            pg.append(
              makeCard({
                image: x.cover_url,
                title: x.title,
                description: x.description,
                tags,
                actions: url ? [linkButton('Buy Now', url)] : [],
              }),
            );
          });
        showEmptyIfNone(pg, 'No products available yet.');
      };
      renderFilters($('#product-filters'), ['Books', 'Materials'], (f) =>
        draw(f === 'Books' ? 'book' : f === 'Materials' ? 'material' : 'all'),
      );
      draw('all');
    }
    const tg = $('#tutorials-grid');
    if (tg) {
      const rows = tutorials.data || [];
      const cats = [...new Set(rows.map((x) => x.category).filter(Boolean))];
      const draw = (f) => {
        tg.replaceChildren();
        rows
          .filter((x) => f === 'all' || x.category === f)
          .forEach((x) => {
            const url = safeUrl(x.video_url);
            if (!url) return;
            const embed = videoEmbed(url);
            const action = embed
              ? (() => {
                  const b = node('button', 'button button-dark', 'Watch ↗');
                  b.type = 'button';
                  b.addEventListener('click', () => openPlayer(url));
                  return b;
                })()
              : linkButton('Watch', url);
            tg.append(
              makeCard({
                image:
                  x.thumbnail_url ||
                  (youtubeId(url)
                    ? `https://img.youtube.com/vi/${youtubeId(url)}/hqdefault.jpg`
                    : ''),
                title: x.title,
                description: x.description,
                tags: x.category ? [x.category] : [],
                actions: [action],
              }),
            );
          });
        showEmptyIfNone(tg, 'No tutorials published yet.');
      };
      renderFilters($('#tutorial-filters'), cats, (f) => draw(f));
      draw('all');
    }
  } catch {}
}
loadShowcase();
