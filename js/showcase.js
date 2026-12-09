
import { sanityClient } from './lib/sanity.js';
import { fetchSkills, fetchVisibleTools } from './services/site-content-service.js';

const $ = (s) => document.querySelector(s);

const node = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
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
      divider.innerHTML =
        '<path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9 4.9 19.1" />';

      item.append(divider);
      group.append(item);
    });

    return group;
  };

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
  } else {
    media.append(node('div', 'dynamic-placeholder'));
  }

  return media;
}

function makeCard({ image, title, description, tags, actions }) {
  const article = node('article', 'dynamic-card');
  article.append(cardImage(image, title));

  const body = node('div', 'dynamic-card-body');
  body.append(node('h3', '', title || 'Untitled'));

  if (description) body.append(node('p', '', description));

  if (tags?.length) {
    const tagBox = node('div', 'dynamic-tags');
    tags.forEach((tag) => tagBox.append(node('span', '', tag)));
    body.append(tagBox);
  }

  if (actions?.length) {
    const actionBox = node('div', 'dynamic-card-actions');
    actions.forEach((action) => actionBox.append(action));
    body.append(actionBox);
  }

  article.append(body);
  return article;
}

function linkButton(label, url, cls = 'button button-dark') {
  const a = node('a', cls, `${label} ↗`);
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

    if (u.hostname === 'youtu.be') {
      return u.pathname.slice(1).split('/')[0];
    }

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

  if (id) {
    return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1`;
  }

  try {
    const u = new URL(url);

    if (u.hostname === 'vimeo.com' || u.hostname.endsWith('.vimeo.com')) {
      const videoId = u.pathname.split('/').filter(Boolean).pop();

      if (/^\d+$/.test(videoId)) {
        return `https://player.vimeo.com/video/${videoId}?autoplay=1`;
      }
    }
  } catch {}

  return '';
}

function openPlayer(url) {
  const dlg = $('#tutorial-player');
  if (!dlg) return false;

  const frame = dlg.querySelector('iframe');
  const embed = videoEmbed(url);

  if (!frame || !embed) return false;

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
  const dlg = $('#site-preview');
  if (!dlg) return;

  const frame = dlg.querySelector('iframe');
  const fallback = dlg.querySelector('.preview-fallback');
  const open = dlg.querySelector('.preview-open');

  if (!frame || !fallback || !open) return;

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
    clearTimeout(timer);
  };

  frame.onerror = () => {
    failed = true;
    clearTimeout(timer);
    fallback.hidden = false;
    frame.hidden = true;
  };
}

function renderFilters(root, values, callback) {
  if (!root) return;

  root.replaceChildren();

  const all = ['All', ...values];

  all.forEach((value, index) => {
    const button = node('button', '', value);
    button.type = 'button';

    if (index === 0) button.classList.add('active');

    button.addEventListener('click', () => {
      root.querySelectorAll('button').forEach((item) => {
        item.classList.toggle('active', item === button);
      });

      callback(index === 0 ? 'all' : value);
    });

    root.append(button);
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
  'HTML',
  'CSS',
  'JavaScript',
  'React',
];

async function loadShowcase() {
  renderTicker('#skills-ticker', DEFAULT_SKILL_TICKER);
  renderTicker('#tools-ticker', DEFAULT_TOOL_TICKER);

  try {
    const [skills, tools, websites, products, tutorials] = await Promise.all([
      fetchSkills(),
      fetchVisibleTools(),

      sanityClient.fetch(
        `*[_type == "website" && isVisible == true] | order(sortOrder asc) {
          title,
          description,
          url,
          "image_url": imageUrl,
          "tech_tags": techTags,
          "is_featured": isFeatured
        }`,
      ),

      sanityClient.fetch(
        `*[_type == "product" && isVisible == true] | order(sortOrder asc) {
          title,
          description,
          "cover_url": coverUrl,
          "product_type": productType,
          "price_text": priceText,
          "buy_url": buyUrl
        }`,
      ),

      sanityClient.fetch(
        `*[_type == "tutorial" && isVisible == true] | order(sortOrder asc) {
          title,
          description,
          "video_url": videoUrl,
          "thumbnail_url": thumbnailUrl,
          category
        }`,
      ),
    ]);

    const skillLabels = (skills.data || [])
      .filter((item) => item.kind === 'capability' && item.is_visible === true)
      .map((item) => item.title)
      .filter(Boolean);

    const toolLabels = (tools.data || [])
      .map((item) => item.name)
      .filter(Boolean);

    if (skillLabels.length) {
      renderTicker('#skills-ticker', skillLabels);
    }

    if (toolLabels.length) {
      renderTicker('#tools-ticker', toolLabels);
    }

    const websiteGrid = $('#websites-grid');

    if (websiteGrid) {
      websiteGrid.replaceChildren();

      (websites || []).forEach((website) => {
        const url = safeUrl(website.url);
        if (!url) return;

        const preview = node('button', 'text-link', 'Preview ↗');
        preview.type = 'button';
        preview.addEventListener('click', () => previewSite(url));

        websiteGrid.append(
          makeCard({
            image: website.image_url,
            title: website.title,
            description: website.description,
            tags: [
              ...(website.tech_tags || []),
              ...(website.is_featured ? ['FEATURED'] : []),
            ],
            actions: [linkButton('Visit Live Site', url), preview],
          }),
        );
      });

      const block = $('#work-websites-block');
      if (block) block.hidden = websiteGrid.children.length === 0;

      showEmptyIfNone(websiteGrid, 'No websites published yet.');
    }

    const productGrid = $('#products-grid');

    if (productGrid) {
      const rows = products || [];

      const draw = (filter) => {
        productGrid.replaceChildren();

        rows
          .filter((item) => filter === 'all' || item.product_type === filter)
          .forEach((item) => {
            const url = safeUrl(item.buy_url);

            const tags = [
              item.product_type === 'book' ? 'BOOK' : 'MATERIAL',
              item.price_text,
            ].filter(Boolean);

            productGrid.append(
              makeCard({
                image: item.cover_url,
                title: item.title,
                description: item.description,
                tags,
                actions: url ? [linkButton('Buy Now', url)] : [],
              }),
            );
          });

        showEmptyIfNone(productGrid, 'No products available yet.');
      };

      renderFilters($('#product-filters'), ['Books', 'Materials'], (filter) => {
        draw(
          filter === 'Books'
            ? 'book'
            : filter === 'Materials'
              ? 'material'
              : 'all',
        );
      });

      draw('all');
    }

    const tutorialGrid = $('#tutorials-grid');

    if (tutorialGrid) {
      const rows = tutorials || [];
      const categories = [...new Set(rows.map((item) => item.category).filter(Boolean))];

      const draw = (filter) => {
        tutorialGrid.replaceChildren();

        rows
          .filter((item) => filter === 'all' || item.category === filter)
          .forEach((item) => {
            const url = safeUrl(item.video_url);
            if (!url) return;

            const embed = videoEmbed(url);

            const action = embed
              ? (() => {
                  const button = node('button', 'button button-dark', 'Watch ↗');
                  button.type = 'button';
                  button.addEventListener('click', () => openPlayer(url));
                  return button;
                })()
              : linkButton('Watch', url);

            tutorialGrid.append(
              makeCard({
                image:
                  item.thumbnail_url ||
                  (youtubeId(url)
                    ? `https://img.youtube.com/vi/${youtubeId(url)}/hqdefault.jpg`
                    : ''),
                title: item.title,
                description: item.description,
                tags: item.category ? [item.category] : [],
                actions: [action],
              }),
            );
          });

        showEmptyIfNone(tutorialGrid, 'No tutorials published yet.');
      };

      renderFilters($('#tutorial-filters'), categories, draw);
      draw('all');
    }
  } catch (error) {
    console.error('Showcase content could not load:', error);
  }
}

loadShowcase();
