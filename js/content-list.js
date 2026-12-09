
import { sanityClient } from './lib/sanity.js';
import { fetchSiteSettings } from './services/site-content-service.js';

const configs = {
  journal: {
    title: 'The Journal.',
    kicker: 'NOTES / THOUGHTS / REFLECTIONS',
    intro: 'A personal space for ideas, observations, questions and things worth keeping.',
  },
  resources: {
    title: 'Resources.',
    kicker: 'BOOKS / ASSETS / TUTORIALS',
    intro: 'Books, useful assets, tutorials and resources gathered in one place.',
  },
  collections: {
    title: 'Resources.',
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

const renameLibrary = (text) =>
  String(text || '')
    .replace(/The Library/gi, 'Resources')
    .replace(/Library/gi, 'Resources');

const isLibrary = type === 'resources' || type === 'collections';

let pageCopy = cfg;

if (isLibrary) {
  try {
    const { data, error } = await fetchSiteSettings();

    if (!error) {
      const saved = Object.fromEntries(
        (data || []).map((row) => [row.key, row.value || '']),
      );

      pageCopy = {
        ...cfg,
        kicker: renameLibrary(saved.library_kicker) || cfg.kicker,
        title: renameLibrary(saved.library_title) || cfg.title,
        intro: renameLibrary(saved.library_intro) || cfg.intro,
        searchPlaceholder: saved.library_search_placeholder || 'Search this collection…',
        categoryLabel: saved.library_category_label || 'All categories',
        emptyMessage: saved.library_empty_message || 'Nothing here matches your search yet.',
        footerText: saved.library_footer_text || '',
        footerLink: saved.library_footer_link || 'BACK HOME ↑',
      };
    }
  } catch (error) {
    console.error('Resource page settings could not load:', error);
  }
}

document.title = `${pageCopy.title.replace('.', '')} | Noble Igwe`;
document.querySelector('#listing-title').textContent = pageCopy.title;
document.querySelector('#listing-kicker').textContent = pageCopy.kicker;
document.querySelector('#listing-intro').textContent = pageCopy.intro;

document.documentElement.classList.add('listing-copy-ready');

if (isLibrary) {
  const footerText = document.querySelector('.site-footer p');
  const footerLink = document.querySelector('.site-footer .back-top');

  if (footerText && pageCopy.footerText) {
    const year = document.createElement('span');
    year.id = 'year';
    year.textContent = String(new Date().getFullYear());

    footerText.replaceChildren(
      document.createTextNode(pageCopy.footerText.trim() + ' '),
      year,
    );
  }

  if (footerLink && pageCopy.footerLink) {
    footerLink.textContent = pageCopy.footerLink;
  }
}

const desc = document.querySelector('meta[name="description"]');
if (desc) desc.content = pageCopy.intro;

const grid = document.querySelector('#listing-grid');
const search = document.querySelector('#listing-search');
const category = document.querySelector('#listing-category');

if (isLibrary) {
  search.placeholder = pageCopy.searchPlaceholder || 'Search this collection…';
}

let items = [];

const route = {
  journal: '/journal/',
  resource: '/resources/',
  collection: '/resources/',
  service: '/services/',
};

const el = (tag, cls, text) => {
  const node = document.createElement(tag);

  if (cls) node.className = cls;
  if (text !== undefined && text !== null) node.textContent = String(text);

  return node;
};

function libraryLabel(item) {
  if (item.is_tutorial) return 'Tutorial';

  const kind = String(
    item.product_type ||
      item.metadata?.item_kind ||
      item.category ||
      '',
  ).toLowerCase();

  const access = String(item.metadata?.access_type || '').toLowerCase();

  if (kind.includes('book')) return 'Book';
  if (item.price_text || access === 'paid') return 'Paid Asset';

  if (
    (item.is_product && kind.includes('material')) ||
    access === 'free'
  ) {
    return 'Free Asset';
  }

  return 'Other Resource';
}

function ytId(value) {
  try {
    const url = new URL(value);

    if (url.hostname === 'youtu.be') {
      return url.pathname.slice(1).split('/')[0];
    }

    if (url.hostname.includes('youtube')) {
      return (
        url.searchParams.get('v') ||
        url.pathname.match(/\/(?:embed|shorts|live)\/([^/?]+)/)?.[1] ||
        ''
      );
    }
  } catch {}

  return '';
}

function action(parent, href, label) {
  if (!href) return;

  const link = el('a', 'library-action', label);
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';

  parent.append(link);
}

function libraryCard(item) {
  const card = el(
    'article',
    `platform-card library-card${item.is_tutorial ? ' library-tutorial-card' : ''}`,
  );

  if (item.is_product) card.id = `library-product-${item.id}`;
  if (item.is_tutorial) card.id = `library-tutorial-${item.id}`;

  const label = item.displayCategory || libraryLabel(item);

  if (item.is_tutorial) {
    const id = ytId(item.external_url);

    if (id) {
      const poster = el('div', 'library-video-poster');
      const img = el('img');

      img.src = item.image_url || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
      img.alt = `Play tutorial: ${item.title}`;
      img.loading = 'lazy';

      const play = el('button', 'library-play-button', '▶');
      play.type = 'button';
      play.setAttribute('aria-label', `Play ${item.title}`);

      const startVideo = () => {
        if (!poster.isConnected) return;

        const frame = el('iframe', 'library-video-frame');

        frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0`;
        frame.title = item.title;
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
    } else if (item.image_url) {
      const img = el('img');
      img.src = item.image_url;
      img.alt = item.title;
      img.loading = 'lazy';
      card.append(img);
    }
  } else if (item.image_url) {
    const img = el('img');
    img.src = item.image_url;
    img.alt = item.title || 'Resource item';
    img.loading = 'lazy';
    card.append(img);
  }

  const meta = el('div', 'platform-card-meta');

  meta.append(
    el('span', 'library-type-label', label),
    el('h2', '', item.title || 'Untitled'),
  );

  const summary = el(
    'p',
    'library-card-description',
    item.excerpt || String(item.body || '').slice(0, 160),
  );

  if (summary.textContent) meta.append(summary);

  if (item.is_tutorial) {
    meta.append(
      el('span', 'library-action library-action-secondary', 'Watch Tutorial'),
    );
  } else {
    const href = item.external_url || item.download_url;
    const isPaid =
      (label === 'Book' || label === 'Paid Asset') &&
      Boolean(item.price_text);

    if (isPaid) {
      const purchaseRow = el('div', 'library-purchase-row');

      if (href) action(purchaseRow, href, 'Get Now');

      purchaseRow.append(
        el('span', 'library-price-box', item.price_text),
      );

      meta.append(purchaseRow);
    } else {
      const text = label === 'Free Asset' ? 'Get Now' : 'Open Resource';

      if (href) {
        action(meta, href, text);
      } else if (!item.is_product && item.slug) {
        const link = el('a', 'library-action', 'View Resource');

        link.href =
          (route[item.content_type] || '/resources/') +
          encodeURIComponent(item.slug);

        meta.append(link);
      }
    }
  }

  card.append(meta);

  return card;
}

function standardCard(item) {
  const format = item.metadata?.entry_format || '';
  const quote =
    type === 'journal' &&
    ['short thought', 'quote'].includes(format);

  const link = el(
    'a',
    `platform-card${quote ? ' platform-quote-card' : ''}`,
  );

  link.href =
    (route[item.content_type] || '/journal/') +
    encodeURIComponent(item.slug) +
    (item.content_type === 'collection' ? '?type=collection' : '');

  if (item.image_url && !quote) {
    const img = el('img');
    img.src = item.image_url;
    img.alt = item.title || '';
    img.loading = 'lazy';
    link.append(img);
  }

  const meta = el('div', 'platform-card-meta');

  meta.append(
    el(
      'small',
      '',
      [
        item.category,
        item.item_date ||
          (item.created_at
            ? new Date(item.created_at).toLocaleDateString()
            : ''),
      ]
        .filter(Boolean)
        .join(' / '),
    ),
  );

  meta.append(el('h2', '', item.title || 'Untitled'));

  meta.append(
    el(
      'p',
      '',
      quote
        ? `“${item.body || item.excerpt || ''}”`
        : item.excerpt || String(item.body || '').slice(0, 150),
    ),
  );

  link.append(meta);

  return link;
}

function render() {
  const query = search.value.trim().toLowerCase();
  const selected = category.value;

  const list = items.filter(
    (item) =>
      (!selected ||
        (isLibrary ? item.displayCategory : item.category) === selected) &&
      `${item.title || ''} ${item.excerpt || ''} ${item.body || ''} ${item.displayCategory || ''}`
        .toLowerCase()
        .includes(query),
  );

  grid.replaceChildren();

  if (!list.length) {
    grid.append(
      el(
        'p',
        'platform-empty',
        pageCopy.emptyMessage || 'Nothing here matches your search yet.',
      ),
    );
    return;
  }

  list.forEach((item) => {
    grid.append(isLibrary ? libraryCard(item) : standardCard(item));
  });
}

async function fetchSanity(query, params = {}) {
  return sanityClient.fetch(query, params);
}

function contentItemFields() {
  return `
    "id": legacyId,
    "content_type": contentType,
    title,
    "slug": slug.current,
    excerpt,
    body,
    "image_url": imageUrl,
    category,
    featured,
    "sort_order": sortOrder,
    "external_url": externalUrl,
    "download_url": downloadUrl,
    "price_text": priceText,
    "item_date": itemDate,
    metadata,
    "created_at": createdAt
  `;
}

async function loadLibraryItems() {
  const [content, products, tutorials] = await Promise.all([
    fetchSanity(
      `*[
        _type == "contentItem" &&
        status == "published" &&
        contentType in ["resource", "collection"]
      ] | order(featured desc, sortOrder asc, createdAt desc) {
        ${contentItemFields()}
      }`,
    ),

    fetchSanity(
      `*[
        _type == "product" &&
        isVisible == true
      ] | order(sortOrder asc, createdAt desc) {
        "id": legacyId,
        title,
        "excerpt": description,
        "image_url": coverUrl,
        "product_type": productType,
        "price_text": priceText,
        "external_url": buyUrl,
        "created_at": createdAt
      }`,
    ),

    fetchSanity(
      `*[
        _type == "tutorial" &&
        isVisible == true
      ] | order(sortOrder asc, createdAt desc) {
        "id": legacyId,
        title,
        "excerpt": description,
        "image_url": thumbnailUrl,
        "category",
        "external_url": videoUrl,
        "created_at": createdAt
      }`,
    ),
  ]);

  const contentItems = (content || []).map((item) => ({
    ...item,
    displayCategory: libraryLabel(item),
  }));

  const productItems = (products || []).map((item) => {
    const product = {
      ...item,
      is_product: true,
    };

    product.displayCategory = libraryLabel(product);

    return product;
  });

  const tutorialItems = (tutorials || []).map((item) => ({
    ...item,
    is_tutorial: true,
    displayCategory: 'Tutorial',
  }));

  return [...contentItems, ...productItems, ...tutorialItems].sort(
    (a, b) =>
      new Date(b.created_at || 0) - new Date(a.created_at || 0),
  );
}

async function loadStandardItems() {
  const contentType = type === 'services' ? 'service' : 'journal';

  return fetchSanity(
    `*[
      _type == "contentItem" &&
      contentType == $contentType &&
      status == "published"
    ] | order(featured desc, sortOrder asc, createdAt desc) {
      ${contentItemFields()}
    }`,
    { contentType },
  );
}

try {
  if (isLibrary) {
    items = await loadLibraryItems();
  } else {
    items = await loadStandardItems();
  }

  category.replaceChildren(
    el('option', '', pageCopy.categoryLabel || 'All categories'),
  );

  category.options[0].value = '';

  [
    ...new Set(
      items
        .map((item) =>
          isLibrary ? item.displayCategory : item.category,
        )
        .filter(Boolean),
    ),
  ]
    .sort()
    .forEach((value) => {
      const option = el('option', '', value);
      option.value = value;
      category.append(option);
    });

  render();

  if (isLibrary) {
    const openFromHash = () => {
      let hashId = '';

      try {
        hashId = decodeURIComponent(location.hash.slice(1));
      } catch {
        return;
      }

      if (
        !hashId.startsWith('library-product-') &&
        !hashId.startsWith('library-tutorial-')
      ) {
        return;
      }

      search.value = '';
      category.value = '';
      render();

      const target = document.getElementById(hashId);
      if (!target) return;

      target.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });

      if (target.classList.contains('library-tutorial-card')) {
        target.querySelector('.library-video-poster')?.click();
      }

      target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    };

    requestAnimationFrame(openFromHash);
    window.addEventListener('hashchange', openFromHash);
  }
} catch (error) {
  console.error('Content listing could not load:', error);

  grid.textContent =
    'This section is temporarily unavailable. Please try again later.';
}

search.addEventListener('input', render);
category.addEventListener('change', render);
