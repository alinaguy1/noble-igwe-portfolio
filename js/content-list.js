import { getClient } from './supabase-client.js';
const db = await getClient();
const configs = {
  journal: {
    title: 'The Journal.',
    kicker: 'NOTES / THOUGHTS / REFLECTIONS',
    intro: 'A personal space for ideas, observations, questions and things worth keeping.',
  },
  resources: {
    title: 'The Library.',
    kicker: 'BOOKS / ASSETS / TUTORIALS',
    intro: 'Books, useful assets, tutorials and resources gathered in one place.',
  },
  collections: {
    title: 'The Library.',
    kicker: 'BOOKS / ASSETS / TUTORIALS',
    intro: 'Books, useful assets, tutorials and resources gathered in one place.',
  },
  services: {
    title: 'Ways to work together.',
    kicker: 'CREATIVE SERVICES',
    intro: 'Thoughtful creative support, from the first idea to the final detail.',
  },
};
const pathType =
  location.pathname
    .split('/')
    .filter(Boolean)
    .pop()
    ?.replace(/\.html$/i, '') || 'journal';
const type = new URLSearchParams(location.search).get('type') || pathType;
const cfg = configs[type] || configs.journal;
const isLibrary = type === 'resources' || type === 'collections';
let pageCopy = cfg;
if (isLibrary) {
  try {
    const { data, error } = await db
      .from('site_settings')
      .select('key,value')
      .in('key', [
        'library_kicker',
        'library_title',
        'library_intro',
        'library_search_placeholder',
        'library_category_label',
        'library_empty_message',
        'library_footer_text',
        'library_footer_link',
      ]);
    if (!error) {
      const saved = Object.fromEntries((data || []).map((row) => [row.key, row.value || '']));
      pageCopy = {
        ...cfg,
        kicker: saved.library_kicker || cfg.kicker,
        title: saved.library_title || cfg.title,
        intro: saved.library_intro || cfg.intro,
        searchPlaceholder: saved.library_search_placeholder || 'Search this collection…',
        categoryLabel: saved.library_category_label || 'All categories',
        emptyMessage: saved.library_empty_message || 'Nothing here matches your search yet.',
        footerText: saved.library_footer_text || '',
        footerLink: saved.library_footer_link || 'BACK HOME ↑',
      };
    }
  } catch (_) {}
}
document.title = `${pageCopy.title.replace('.', '')} | Noble Igwe`;
const setMeta = (selector, attr, value) => {
  let el = document.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(
      attr,
      selector.includes('og:')
        ? selector.match(/og:[^\]]+/)?.[0]
        : selector.match(/name="([^"]+)/)?.[1],
    );
    document.head.append(el);
  }
  el.content = value;
};
document.querySelector('#listing-title').textContent = pageCopy.title;
document.querySelector('#listing-kicker').textContent = pageCopy.kicker;
document.querySelector('#listing-intro').textContent = pageCopy.intro;
if (isLibrary) {
  const footerText = document.querySelector('.site-footer p');
  const footerLink = document.querySelector('.site-footer .back-top');
  if (footerText && pageCopy.footerText) {
    const year = document.createElement('span');
    year.id = 'year';
    year.textContent = String(new Date().getFullYear());
    footerText.replaceChildren(document.createTextNode(pageCopy.footerText.trim() + ' '), year);
  }
  if (footerLink && pageCopy.footerLink) footerLink.textContent = pageCopy.footerLink;
}
const desc = document.querySelector('meta[name="description"]');
if (desc) desc.content = pageCopy.intro;
const grid = document.querySelector('#listing-grid');
const search = document.querySelector('#listing-search');
const category = document.querySelector('#listing-category');
if (isLibrary) search.placeholder = pageCopy.searchPlaceholder || 'Search this collection…';
let items = [];
const route = {
  journal: '/journal/',
  resource: '/resources/',
  collection: '/resources/',
  service: '/services/',
};
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
};
function libraryLabel(x) {
  if (x.is_tutorial) return 'Tutorial';
  const kind = String(x.product_type || x.metadata?.item_kind || x.category || '').toLowerCase();
  const access = String(x.metadata?.access_type || '').toLowerCase();
  if (kind.includes('book')) return 'Book';
  if (x.price_text || access === 'paid') return 'Paid Asset';
  if ((x.is_product && kind.includes('material')) || access === 'free') return 'Free Asset';
  return 'Other Resource';
}
function ytId(value) {
  try {
    const u = new URL(value);
    if (u.hostname === 'youtu.be') return u.pathname.slice(1).split('/')[0];
    if (u.hostname.includes('youtube'))
      return (
        u.searchParams.get('v') || u.pathname.match(/\/(?:embed|shorts|live)\/([^/?]+)/)?.[1] || ''
      );
  } catch (_) {}
  return '';
}
function action(parent, href, label) {
  if (!href) return;
  const a = el('a', 'library-action', label);
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  parent.append(a);
}
function libraryCard(x) {
  const card = el(
    'article',
    `platform-card library-card${x.is_tutorial ? ' library-tutorial-card' : ''}`,
  );
  if (x.is_product) card.id = `library-product-${x.id}`;
  if (x.is_tutorial) card.id = `library-tutorial-${x.id}`;
  const label = x.displayCategory || libraryLabel(x);
  if (x.is_tutorial) {
    const id = ytId(x.external_url);
    if (id) {
      const poster = el('div', 'library-video-poster');
      const img = el('img');
      img.src = x.image_url || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
      img.alt = `Play tutorial: ${x.title}`;
      img.loading = 'lazy';
      const play = el('button', 'library-play-button', '▶');
      play.type = 'button';
      play.setAttribute('aria-label', `Play ${x.title}`);
      const startVideo = () => {
        if (!poster.isConnected) return;
        const frame = el('iframe', 'library-video-frame');
        frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0`;
        frame.title = x.title;
        frame.allow =
          'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
        frame.allowFullscreen = true;
        frame.loading = 'lazy';
        poster.replaceWith(frame);
      };
      play.addEventListener('click', startVideo);
      poster.addEventListener('click', startVideo);
      poster.append(img, play);
      card.append(poster);
    } else if (x.image_url) {
      const img = el('img');
      img.src = x.image_url;
      img.alt = x.title;
      img.loading = 'lazy';
      card.append(img);
    }
  } else if (x.image_url) {
    const img = el('img');
    img.src = x.image_url;
    img.alt = x.title || 'Library item';
    img.loading = 'lazy';
    card.append(img);
  }
  const meta = el('div', 'platform-card-meta');
  meta.append(el('span', 'library-type-label', label), el('h2', '', x.title || 'Untitled'));
  const summary = el(
    'p',
    'library-card-description',
    x.excerpt || String(x.body || '').slice(0, 160),
  );
  if (summary.textContent) meta.append(summary);
  if (x.is_tutorial)
    meta.append(el('span', 'library-action library-action-secondary', 'Watch Tutorial'));
  else {
    const href = x.external_url || x.download_url;
    const isPaid = (label === 'Book' || label === 'Paid Asset') && Boolean(x.price_text);
    if (isPaid) {
      const purchaseRow = el('div', 'library-purchase-row');
      if (href) action(purchaseRow, href, 'Get Now');
      purchaseRow.append(el('span', 'library-price-box', x.price_text));
      meta.append(purchaseRow);
    } else {
      const text = label === 'Free Asset' ? 'Get Now' : 'Open Resource';
      if (href) action(meta, href, text);
      else if (!x.is_product && x.slug) {
        const a = el('a', 'library-action', 'View Resource');
        a.href = (route[x.content_type] || '/resources/') + encodeURIComponent(x.slug);
        meta.append(a);
      }
    }
  }
  card.append(meta);
  return card;
}
function standardCard(x) {
  const format = x.metadata?.entry_format || '';
  const quote = type === 'journal' && ['short thought', 'quote'].includes(format);
  const a = el('a', `platform-card${quote ? ' platform-quote-card' : ''}`);
  a.href =
    (route[x.content_type] || '/journal/') +
    encodeURIComponent(x.slug) +
    (x.content_type === 'collection' ? '?type=collection' : '');
  if (x.image_url && !quote) {
    const img = el('img');
    img.src = x.image_url;
    img.alt = x.title || '';
    img.loading = 'lazy';
    a.append(img);
  }
  const meta = el('div', 'platform-card-meta');
  meta.append(
    el(
      'small',
      '',
      [x.category, x.item_date || (x.created_at ? new Date(x.created_at).toLocaleDateString() : '')]
        .filter(Boolean)
        .join(' / '),
    ),
  );
  meta.append(el('h2', '', x.title || 'Untitled'));
  meta.append(
    el(
      'p',
      '',
      quote ? `“${x.body || x.excerpt || ''}”` : x.excerpt || String(x.body || '').slice(0, 150),
    ),
  );
  a.append(meta);
  return a;
}
function render() {
  const q = search.value.trim().toLowerCase(),
    selected = category.value;
  const list = items.filter(
    (x) =>
      (!selected || (isLibrary ? x.displayCategory : x.category) === selected) &&
      `${x.title || ''} ${x.excerpt || ''} ${x.body || ''} ${x.displayCategory || ''}`
        .toLowerCase()
        .includes(q),
  );
  grid.replaceChildren();
  if (!list.length) {
    grid.append(
      el('p', 'platform-empty', pageCopy.emptyMessage || 'Nothing here matches your search yet.'),
    );
    return;
  }
  list.forEach((x) => grid.append(isLibrary ? libraryCard(x) : standardCard(x)));
}
try {
  if (isLibrary) {
    const [c, p, t] = await Promise.all([
      db
        .from('content_items')
        .select('*')
        .in('content_type', ['resource', 'collection'])
        .eq('status', 'published')
        .order('featured', { ascending: false })
        .order('sort_order')
        .order('created_at', { ascending: false }),
      db
        .from('products')
        .select('id,title,description,cover_url,product_type,price_text,buy_url,created_at')
        .eq('is_visible', true)
        .order('sort_order')
        .order('created_at', { ascending: false }),
      db
        .from('tutorials')
        .select('id,title,description,video_url,thumbnail_url,category,created_at')
        .eq('is_visible', true)
        .order('sort_order')
        .order('created_at', { ascending: false }),
    ]);
    if (c.error) throw c.error;
    const content = (c.data || []).map((x) => ({ ...x, displayCategory: libraryLabel(x) }));
    const products = (p.data || []).map((x) => {
      const item = {
        title: x.title,
        excerpt: x.description,
        image_url: x.cover_url,
        product_type: x.product_type,
        category: x.product_type,
        price_text: x.price_text,
        external_url: x.buy_url,
        created_at: x.created_at,
        is_product: true,
        id: x.id,
      };
      item.displayCategory = libraryLabel(item);
      return item;
    });
    const tutorials = (t.data || []).map((x) => ({
      title: x.title,
      excerpt: x.description,
      image_url: x.thumbnail_url,
      category: x.category || 'Tutorial',
      external_url: x.video_url,
      created_at: x.created_at,
      is_tutorial: true,
      displayCategory: 'Tutorial',
      id: x.id,
    }));
    items = [...content, ...products, ...tutorials].sort(
      (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0),
    );
  } else {
    const { data, error } = await db
      .from('content_items')
      .select('*')
      .eq('content_type', type === 'services' ? 'service' : 'journal')
      .eq('status', 'published')
      .order('featured', { ascending: false })
      .order('sort_order')
      .order('created_at', { ascending: false });
    if (error) throw error;
    items = data || [];
  }
  category.replaceChildren(el('option', '', pageCopy.categoryLabel || 'All categories'));
  category.options[0].value = '';
  [...new Set(items.map((x) => (isLibrary ? x.displayCategory : x.category)).filter(Boolean))]
    .sort()
    .forEach((v) => {
      const o = el('option', '', v);
      o.value = v;
      category.append(o);
    });
  render();
  if (isLibrary) {
    const openFromHash = () => {
      let hashId = '';
      try {
        hashId = decodeURIComponent(location.hash.slice(1));
      } catch (_) {
        return;
      }
      if (!hashId.startsWith('library-product-') && !hashId.startsWith('library-tutorial-')) return;

      search.value = '';
      category.value = '';
      render();

      const target = document.getElementById(hashId);
      if (!target) return;
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (target.classList.contains('library-tutorial-card')) {
        target.querySelector('.library-video-poster')?.click();
      }
      target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    };

    requestAnimationFrame(openFromHash);
    if (!window.__libraryHashChangeBound) {
      window.addEventListener('hashchange', openFromHash);
      window.__libraryHashChangeBound = true;
    }
  }
} catch {
  grid.textContent = 'This section is temporarily unavailable. Please try again later.';
}
search.addEventListener('input', render);
category.addEventListener('change', render);
