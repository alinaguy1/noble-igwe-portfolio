
// Category showcase: each card cycles through featured pieces; clicking opens the full category.
// Only published projects from Sanity are shown; no sample artwork is used.

import { fetchPortfolioData } from './services/portfolio-service.js';
import { sanityClient } from './lib/sanity.js';

const PAGE_SIZE = 24;
const CYCLE_MS = 3400;
const MAX_SLIDES = 8;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let categories = [];
const byCategory = {};

const view = document.querySelector('#category-view');
const scroller = document.querySelector('#cv-scroll');
const grid = document.querySelector('#cv-grid');
const moreWrap = document.querySelector('#cv-more-wrap');
const moreBtn = document.querySelector('#cv-more');
const emptyMsg = document.querySelector('#cv-empty');
const lightbox = document.querySelector('#lightbox');
const caseStudyButton = document.querySelector('#lb-case-study');
const caseStudyOverlay = document.querySelector('#case-study-overlay');
const caseStudyPanel = caseStudyOverlay.querySelector('.case-study-panel');
const caseStudyClose = document.querySelector('#case-study-close');
const caseStudyTitle = document.querySelector('#case-study-title');
const caseStudyMeta = document.querySelector('#case-study-meta');
const caseStudyTags = document.querySelector('#case-study-tags');
const caseStudyContent = document.querySelector('#case-study-content');
const caseStudyFooter = document.querySelector('#case-study-footer');

let current = null;
let rendered = 0;
let lbIndex = 0;

const meta = (slug) => categories.find((c) => c.slug === slug);
const countLabel = (n) => `${n} ${n === 1 ? 'PROJECT' : 'PROJECTS'}`;

function settingsObject(value) {
  if (!value) return {};
  if (typeof value === 'object') return value;

  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      return {};
    }
  }

  return {};
}

function renderWorkFilters() {
  const root = document.querySelector('#work-filters');
  if (!root) return;

  root.replaceChildren();

  const filters = [
    { slug: 'all', name: 'All work' },
    ...categories.map((category) => ({
      slug: category.slug,
      name: category.name,
    })),
  ];

  filters.forEach((filter, index) => {
    const button = el('button', 'work-filter', filter.name);
    button.type = 'button';
    button.setAttribute('aria-pressed', index === 0 ? 'true' : 'false');

    if (index === 0) button.classList.add('is-active');

    button.addEventListener('click', () => {
      root.querySelectorAll('button').forEach((item) => {
        const active = item === button;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-pressed', String(active));
      });

      cardGrid.querySelectorAll('.cat-card').forEach((card) => {
        card.hidden =
          filter.slug !== 'all' && card.dataset.category !== filter.slug;
      });
    });

    root.append(button);
  });
}

const kickerFor = (slug) =>
  `CATEGORY / ${String(
    categories.findIndex((c) => c.slug === slug) + 1
  ).padStart(2, '0')}`;

function el(tag, className, text) {
  const node = document.createElement(tag);

  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;

  return node;
}

// ---------- Cards ----------

function buildCard(cat, index) {
  const card = el('button', 'cat-card');
  card.type = 'button';
  card.dataset.category = cat.slug;
  card.dataset.fit = cat.fit;
  card.setAttribute('aria-label', `Open ${cat.name} category`);

  const stack = el('div', 'cat-stack');

  stack.append(
    el(
      'div',
      'cat-slide is-active cat-empty',
      cat.name.trim().charAt(0).toUpperCase()
    )
  );

  const top = el('div', 'cat-top');

  top.append(
    el('span', 'cat-num', String(index + 1).padStart(2, '0')),
    el('span', 'cat-now')
  );

  const info = el('div', 'cat-info');
  const text = el('div');
  const title = el('h3', '', cat.name);

  title.append(el('span', 'period', '.'));
  text.append(title, el('span', 'cat-count', ''));
  info.append(text, el('span', 'cat-go', '↗'));

  card.append(stack, el('div', 'cat-shade'), top, info);

  return card;
}

function setupCard(card, items) {
  const cat = meta(card.dataset.category);
  const count = card.querySelector('.cat-count');

  if (!items.length) {
    count.textContent = 'COMING SOON';
    return;
  }

  count.textContent = countLabel(items.length);

  const ordered = [
    ...items.filter((i) => i.featured),
    ...items.filter((i) => !i.featured),
  ].slice(0, MAX_SLIDES);

  const stack = card.querySelector('.cat-stack');
  const caption = card.querySelector('.cat-now');

  stack.replaceChildren();

  const slides = ordered.map((item, i) => {
    const slide = el(
      'div',
      'cat-slide is-photo' + (i === 0 ? ' is-active' : '')
    );

    const img = document.createElement('img');
    img.src = item.image_url;
    img.alt = `${item.title} — ${cat.name.toLowerCase()}`;
    img.decoding = 'async';

    const appearance = settingsObject(item.design_settings);

    img.style.objectFit = appearance.imageFit || cat.fit || 'cover';
    img.style.objectPosition = appearance.imagePosition || 'center';
    img.style.backgroundColor =
      appearance.imageBackground || 'transparent';

    if (
      Number(appearance.imageScale) &&
      Number(appearance.imageScale) !== 100
    ) {
      img.style.transform = `scale(${
        Math.min(120, Math.max(80, Number(appearance.imageScale))) / 100
      })`;
    }

    if (i > 0) img.loading = 'lazy';

    slide.append(img);
    stack.append(slide);

    return slide;
  });

  caption.textContent = ordered[0].title;

  if (slides.length < 2 || reducedMotion) return;

  let index = 0;
  let paused = false;

  card.addEventListener('mouseenter', () => {
    paused = true;
  });

  card.addEventListener('mouseleave', () => {
    paused = false;
  });

  const offset =
    categories.findIndex((c) => c.slug === cat.slug) * 600;

  setTimeout(
    () =>
      setInterval(() => {
        if (paused || document.hidden) return;

        slides[index].classList.remove('is-active');
        index = (index + 1) % slides.length;
        slides[index].classList.add('is-active');

        caption.textContent = ordered[index].title;
      }, CYCLE_MS),
    offset
  );
}

// ---------- Category view ----------

function makeTile(item, indexInCategory) {
  const tile = el('button', 'cv-item');
  tile.type = 'button';
  tile.setAttribute('aria-label', `View ${item.title}`);

  const img = document.createElement('img');
  img.src = item.image_url;
  img.alt = item.title;
  img.loading = 'lazy';
  img.decoding = 'async';

  const appearance = settingsObject(item.design_settings);

  img.style.objectFit =
    appearance.imageFit ||
    (meta(current)?.fit === 'contain' ? 'contain' : 'cover');

  img.style.objectPosition = appearance.imagePosition || 'center';
  img.style.backgroundColor =
    appearance.imageBackground || 'transparent';

  if (
    Number(appearance.imageScale) &&
    Number(appearance.imageScale) !== 100
  ) {
    img.style.transform = `scale(${
      Math.min(120, Math.max(80, Number(appearance.imageScale))) / 100
    })`;
  }

  if (
    appearance.imageAspectRatio &&
    appearance.imageAspectRatio !== 'auto'
  ) {
    tile.style.aspectRatio = appearance.imageAspectRatio;
    img.style.width = '100%';
    img.style.height = '100%';
  }

  if (appearance.imageBackground) {
    tile.style.backgroundColor = appearance.imageBackground;
  }

  tile.append(img, el('span', 'cv-cap', item.title.toUpperCase()));

  tile.addEventListener('click', () => {
    if (item.display_mode === 'folder') {
      openProjectFolder(indexInCategory);
    } else {
      openLightbox(indexInCategory);
    }
  });

  return tile;
}

function renderMore() {
  const items = byCategory[current] || [];

  items
    .slice(rendered, rendered + PAGE_SIZE)
    .forEach((item, i) =>
      grid.append(makeTile(item, rendered + i))
    );

  rendered = Math.min(items.length, rendered + PAGE_SIZE);

  const remaining = items.length - rendered;

  moreWrap.hidden = remaining <= 0;
  moreBtn.firstChild.textContent = `Load more (${remaining} left) `;
}

function openCategory(slug) {
  current = slug;

  const cat = meta(slug);
  const items = byCategory[slug] || [];

  if (!cat) return;

  const title = document.querySelector('#cv-title');

  title.replaceChildren(
    document.createTextNode(cat.name),
    el('span', 'period', '.')
  );

  document.querySelector('#cv-kicker').textContent = kickerFor(slug);
  document.querySelector('#cv-blurb').textContent = cat.blurb || '';
  document.querySelector('#cv-count').textContent = countLabel(items.length);

  grid.className = `cv-grid section-wrap is-${cat.fit}`;

  const categoryAppearance = settingsObject(cat.design_settings);

  const themeMode =
    document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';

  const themeColors =
    categoryAppearance.themeColors?.[themeMode] || {};

  const themeProperties = {
    '--category-canvas': themeColors.canvas,
    '--category-text': themeColors.text,
    '--category-muted': themeColors.muted,
    '--category-header': themeColors.header,
    '--category-border': themeColors.border,
    '--category-accent': themeColors.accent,
  };

  Object.entries(themeProperties).forEach(([property, value]) => {
    if (value) {
      view.style.setProperty(property, value);
    } else {
      view.style.removeProperty(property);
    }
  });

  if (categoryAppearance.tileBackground) {
    view.style.setProperty(
      '--category-tile-background',
      categoryAppearance.tileBackground
    );
  } else {
    view.style.removeProperty('--category-tile-background');
  }

  grid.style.gap = `${Math.min(
    36,
    Math.max(8, Number(categoryAppearance.tileGap) || 18)
  )}px`;

  if (
    categoryAppearance.tileAspectRatio &&
    categoryAppearance.tileAspectRatio !== 'auto'
  ) {
    grid.style.setProperty(
      '--category-tile-ratio',
      categoryAppearance.tileAspectRatio
    );
  } else {
    grid.style.removeProperty('--category-tile-ratio');
  }

  grid.replaceChildren();
  rendered = 0;

  emptyMsg.hidden = items.length > 0;
  moreWrap.hidden = true;

  if (items.length) renderMore();

  document.documentElement.classList.add('no-scroll');

  view.showModal();
  scroller.scrollTop = 0;
}

view.querySelector('.cv-back').addEventListener('click', () => view.close());

view.addEventListener('close', () => {
  document.documentElement.classList.remove('no-scroll');
  view.classList.remove('is-search-direct');
  lightbox.hidden = true;
});

moreBtn.addEventListener('click', renderMore);

// ---------- Project folders ----------

const folderDialog = document.querySelector('#project-folder-dialog');
const folderGroups = document.querySelector('#project-folder-groups');
const folderPreview = document.querySelector('#folder-image-preview');
const folderPreviewImage = document.querySelector('#folder-preview-img');
const folderPreviewCaption = document.querySelector(
  '#folder-preview-caption'
);

const folderContentsCache = new Map();

function loadFolderContents(projectId) {
  if (!folderContentsCache.has(projectId)) {
    const request = (async () => {
      try {
        const groups = await sanityClient.fetch(
          `*[_type == "portfolioAssetGroup" &&
            projectLegacyId == $projectId]
            | order(sortOrder asc, createdAt asc) {
              "id": legacyId,
              title
            }`,
          {
            projectId: String(projectId),
          }
        );

        const groupIds = (groups || [])
          .map((group) => group.id)
          .filter(Boolean);

        const assetsByGroup = new Map();

        if (groupIds.length) {
          const assets = await sanityClient.fetch(
            `*[_type == "portfolioAsset" &&
              groupLegacyId in $groupIds]
              | order(sortOrder asc, createdAt asc) {
                "group_id": groupLegacyId,
                title,
                "image_url": imageUrl
              }`,
            {
              groupIds,
            }
          );

          (assets || []).forEach((asset) => {
            if (!assetsByGroup.has(asset.group_id)) {
              assetsByGroup.set(asset.group_id, []);
            }

            assetsByGroup.get(asset.group_id).push(asset);
          });
        }

        return {
          groups: groups || [],
          assetsByGroup,
          error: null,
        };
      } catch (error) {
        console.error(
          'Could not load project folder assets from Sanity:',
          error
        );

        return {
          groups: [],
          assetsByGroup: new Map(),
          error,
        };
      }
    })();

    folderContentsCache.set(projectId, request);

    request.then((result) => {
      if (result.error) {
        folderContentsCache.delete(projectId);
      }
    });
  }

  return folderContentsCache.get(projectId);
}

async function openProjectFolder(index) {
  const project = (byCategory[current] || [])[index];

  if (!project) return;

  document.querySelector('#project-folder-title').textContent =
    project.title;

  document.querySelector('#project-folder-back').textContent =
    `← Back to ${meta(current)?.name || 'Work'}`;

  document.querySelector('#project-folder-meta').textContent = [
    meta(current)?.name,
    project.client,
    project.year,
  ]
    .filter(Boolean)
    .join(' / ')
    .toUpperCase();

  document.querySelector('#project-folder-description').textContent =
    project.description || '';

  folderGroups.replaceChildren(
    el('p', 'project-folder-loading', 'Loading project contents…')
  );

  folderDialog.showModal();

  const {
    groups,
    assetsByGroup,
    error,
  } = await loadFolderContents(project.id);

  if (error) {
    folderGroups.replaceChildren(
      el(
        'p',
        'project-folder-empty',
        'Project contents could not be loaded. Please try again later.'
      )
    );

    return;
  }

  folderGroups.replaceChildren();

  if (project.case_study_enabled) {
    const caseStudy = el('section', 'project-folder-case-study');

    caseStudy.append(
      el('p', 'eyebrow', 'PROJECT STORY'),
      el('h3', '', 'Behind the project')
    );

    const story = [
      ['OVERVIEW', project.case_study_overview],
      ['THE CHALLENGE', project.case_study_challenge],
      ['THE APPROACH', project.case_study_approach],
      ['DESIGN PROCESS', project.case_study_process],
      ['THE OUTCOME', project.case_study_outcome],
    ];

    story
      .filter(([, value]) => value && String(value).trim())
      .forEach(([label, value]) => {
        const block = el('div', 'project-folder-story-block');

        block.append(
          el('p', 'eyebrow', label),
          el('p', '', String(value).trim())
        );

        caseStudy.append(block);
      });

    if (project.role || project.tools) {
      caseStudy.append(
        el(
          'p',
          'project-folder-role',
          [project.role, project.tools].filter(Boolean).join(' · ')
        )
      );
    }

    if (caseStudy.children.length > 2) {
      folderGroups.append(caseStudy);
    }
  }

  if (!groups.length) {
    const legacy = [
      project.image_url,
      ...(project.gallery_urls || []),
    ].filter(Boolean);

    const section = el('section', 'project-folder-group');

    section.append(
      el('p', 'eyebrow', 'PROJECT GALLERY'),
      el('h3', '', 'Project gallery')
    );

    const galleryGrid = el('div', 'project-folder-grid');

    legacy.forEach((url, i) => {
      galleryGrid.append(
        makeFolderAsset(
          url,
          i === 0 ? project.title : 'Project image ' + (i + 1)
        )
      );
    });

    section.append(galleryGrid);
    folderGroups.append(section);
  } else {
    for (const group of groups) {
      const assets = assetsByGroup.get(group.id) || [];
      const section = el('section', 'project-folder-group');

      section.append(
        el('p', 'eyebrow', 'PROJECT ASSETS'),
        el('h3', '', group.title)
      );

      if (!assets.length) {
        section.append(
          el(
            'p',
            'project-folder-empty',
            'No images in this group yet.'
          )
        );
      } else {
        const galleryGrid = el('div', 'project-folder-grid');

        assets.forEach((asset) => {
          galleryGrid.append(
            makeFolderAsset(
              asset.image_url,
              asset.title || group.title
            )
          );
        });

        section.append(galleryGrid);
      }

      folderGroups.append(section);
    }
  }

  if (!folderGroups.children.length) {
    folderGroups.append(
      el(
        'p',
        'project-folder-empty',
        'No project assets have been added yet.'
      )
    );
  }
}

function makeFolderAsset(url, title) {
  const button = el('button', 'project-folder-asset');

  button.type = 'button';
  button.setAttribute('aria-label', 'View ' + title);

  const image = document.createElement('img');

  image.src = url;
  image.alt = title;
  image.loading = 'lazy';
  image.decoding = 'async';

  button.append(image, el('span', '', title));

  button.addEventListener('click', () => {
    folderPreviewImage.src = url;
    folderPreviewImage.alt = title;
    folderPreviewCaption.textContent = title;
    folderPreview.showModal();
  });

  return button;
}

document
  .querySelector('#project-folder-back')
  .addEventListener('click', () => folderDialog.close());

document
  .querySelector('#folder-image-close')
  .addEventListener('click', () => folderPreview.close());

folderPreview.addEventListener('click', (event) => {
  if (event.target === folderPreview) {
    folderPreview.close();
  }
});

// ---------- Lightbox ----------

function hideCaseStudy(immediate = true) {
  caseStudyButton.setAttribute('aria-expanded', 'false');
  caseStudyOverlay.classList.remove('is-open');

  if (immediate) {
    caseStudyOverlay.hidden = true;
  } else {
    window.setTimeout(() => {
      if (!caseStudyOverlay.classList.contains('is-open')) {
        caseStudyOverlay.hidden = true;
      }
    }, 240);
  }
}

function addCaseStudySection(label, value) {
  if (!value || !String(value).trim()) return;

  const section = el('section', 'case-study-section');

  section.append(
    el('p', 'eyebrow', label),
    el('p', 'case-study-copy', String(value).trim())
  );

  caseStudyContent.append(section);
}

function renderCaseStudy(item) {
  caseStudyTitle.textContent = item.title || 'Project case study';

  caseStudyMeta.textContent = [
    meta(current)?.name,
    item.client,
    item.year,
    'CASE STUDY',
  ]
    .filter(Boolean)
    .join(' / ')
    .toUpperCase();

  caseStudyTags.replaceChildren();
  caseStudyContent.replaceChildren();
  caseStudyFooter.replaceChildren();

  if (item.role) {
    caseStudyTags.append(
      el('span', 'case-study-tag', item.role)
    );
  }

  if (item.tools) {
    item.tools
      .split(',')
      .map((tool) => tool.trim())
      .filter(Boolean)
      .forEach((tool) => {
        caseStudyTags.append(
          el('span', 'case-study-tag', tool)
        );
      });
  }

  addCaseStudySection('OVERVIEW', item.case_study_overview);
  addCaseStudySection('THE CHALLENGE', item.case_study_challenge);
  addCaseStudySection('THE APPROACH', item.case_study_approach);
  addCaseStudySection('DESIGN PROCESS', item.case_study_process);
  addCaseStudySection('THE OUTCOME', item.case_study_outcome);

  const fullStory = el(
    'a',
    'case-study-link',
    'Open full case study ↗'
  );

  fullStory.href =
    '/case-study/' + encodeURIComponent(item.id);

  caseStudyFooter.append(fullStory);

  if (item.project_url) {
    try {
      const url = new URL(item.project_url);

      if (
        url.protocol === 'https:' ||
        url.protocol === 'http:'
      ) {
        const link = el(
          'a',
          'case-study-link',
          'View live project ↗'
        );

        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';

        caseStudyFooter.append(link);
      }
    } catch {
      // Ignore an invalid optional project URL.
    }
  }
}

function openCaseStudy() {
  const item = (byCategory[current] || [])[lbIndex];

  if (!item || !item.case_study_enabled) return;

  renderCaseStudy(item);

  caseStudyOverlay.hidden = false;
  caseStudyButton.setAttribute('aria-expanded', 'true');

  requestAnimationFrame(() => {
    caseStudyOverlay.classList.add('is-open');
    caseStudyPanel.focus();
  });
}

caseStudyButton.addEventListener('click', openCaseStudy);

caseStudyClose.addEventListener('click', () => {
  hideCaseStudy(false);
  caseStudyButton.focus();
});

caseStudyOverlay.addEventListener('click', (event) => {
  if (event.target === caseStudyOverlay) {
    hideCaseStudy(false);
    caseStudyButton.focus();
  }
});

function showLightbox() {
  hideCaseStudy(true);

  const items = byCategory[current];
  const item = items[lbIndex];

  const img = document.querySelector('#lb-image');

  img.src = item.image_url;
  img.alt = item.title;

  const appearance = settingsObject(item.design_settings);

  img.style.objectFit =
    appearance.imageFit ||
    (meta(current).fit === 'contain' ? 'contain' : 'cover');

  img.style.objectPosition = appearance.imagePosition || 'center';

  img.style.backgroundColor =
    appearance.imageBackground || 'transparent';

  img.style.transform = `scale(${
    Math.min(
      120,
      Math.max(80, Number(appearance.imageScale) || 100)
    ) / 100
  })`;

  document.querySelector('#lb-title').textContent = item.title;

  document.querySelector('#lb-meta').textContent = [
    meta(current).name,
    item.client,
    item.year,
  ]
    .filter(Boolean)
    .join(' / ')
    .toUpperCase();

  const desc = document.querySelector('#lb-desc');

  desc.textContent = item.description || '';
  desc.hidden = !item.description;

  caseStudyButton.hidden = !item.case_study_enabled;

  document.querySelector('#lb-pos').textContent =
    `${String(lbIndex + 1).padStart(2, '0')} / ${String(
      items.length
    ).padStart(2, '0')}`;

  lightbox.classList.toggle(
    'is-contain',
    meta(current).fit === 'contain'
  );
}

function openLightbox(index) {
  lbIndex = index;

  showLightbox();

  lightbox.hidden = false;
  lightbox.querySelector('.lb-close').focus();
}

function stepLightbox(direction) {
  const total = byCategory[current].length;

  lbIndex = (lbIndex + direction + total) % total;

  showLightbox();
}

lightbox
  .querySelector('.lb-close')
  .addEventListener('click', () => {
    hideCaseStudy(true);

    if (view.classList.contains('is-search-direct')) {
      view.close();
    } else {
      lightbox.hidden = true;
    }
  });

document
  .querySelector('#lb-prev')
  .addEventListener('click', () => stepLightbox(-1));

document
  .querySelector('#lb-next')
  .addEventListener('click', () => stepLightbox(1));

lightbox.addEventListener('click', (event) => {
  if (
    event.target === lightbox ||
    event.target.classList.contains('lb-stage')
  ) {
    lightbox.hidden = true;
  }
});

view.addEventListener('cancel', (event) => {
  if (!caseStudyOverlay.hidden) {
    event.preventDefault();
    hideCaseStudy(false);
    caseStudyButton.focus();
    return;
  }

  if (!lightbox.hidden) {
    event.preventDefault();
    lightbox.hidden = true;
  }
});

view.addEventListener('keydown', (event) => {
  if (!caseStudyOverlay.hidden) {
    if (event.key === 'Escape') {
      event.preventDefault();
      hideCaseStudy(false);
      caseStudyButton.focus();
    }

    return;
  }

  if (lightbox.hidden) return;

  if (event.key === 'ArrowRight') stepLightbox(1);
  if (event.key === 'ArrowLeft') stepLightbox(-1);
});

let touchX = null;

lightbox.addEventListener(
  'touchstart',
  (event) => {
    touchX = event.touches[0].clientX;
  },
  { passive: true }
);

lightbox.addEventListener('touchend', (event) => {
  if (touchX === null) return;

  const dx = event.changedTouches[0].clientX - touchX;

  if (Math.abs(dx) > 50) {
    stepLightbox(dx < 0 ? 1 : -1);
  }

  touchX = null;
});

// ---------- Start ----------

const cardGrid = document.querySelector('#cat-grid');

cardGrid.addEventListener('click', (event) => {
  const card = event.target.closest('.cat-card');

  if (card) {
    openCategory(card.dataset.category);
  }
});

let loaded = false;

try {
  const {
    categories: cats,
    projects,
  } = await fetchPortfolioData();

  if (!cats.error && cats.data) {
    categories = cats.data;

    categories.forEach((category) => {
      byCategory[category.slug] = [];
    });

    if (!projects.error) {
      (projects.data || []).forEach((project) => {
        if (byCategory[project.category]) {
          byCategory[project.category].push(project);
        }
      });
    }

    loaded = true;
  }
} catch (error) {
  console.error(
    'Could not load portfolio from Sanity:',
    error
  );
}

if (loaded) {
  cardGrid.replaceChildren();

  categories.forEach((cat, index) => {
    const card = buildCard(cat, index);

    cardGrid.append(card);
    setupCard(card, byCategory[cat.slug]);
  });

  renderWorkFilters();

  const emptyState = document.querySelector('#work-empty-state');

  if (emptyState) {
    emptyState.hidden = categories.length > 0;
  }

  // Open the exact project requested by a website search result.
  const requestedProject =
    new URLSearchParams(location.search).get('project');

  if (requestedProject) {
    const requestedId = String(requestedProject).trim();

    const category = categories.find((cat) =>
      (byCategory[cat.slug] || []).some(
        (project) =>
          String(project.id).trim() === requestedId
      )
    );

    if (category) {
      const projectIndex = byCategory[category.slug].findIndex(
        (project) =>
          String(project.id).trim() === requestedId
      );

      if (projectIndex >= 0) {
        openCategory(category.slug);

        view.classList.add('is-search-direct');

        requestAnimationFrame(() => {
          if (!view.open) {
            try {
              view.showModal();
            } catch {
              view.setAttribute('open', '');
            }
          }

          const requested =
            byCategory[category.slug][projectIndex];

          if (requested.display_mode === 'folder') {
            openProjectFolder(projectIndex);
          } else {
            openLightbox(projectIndex);
          }
        });
      }
    }
  }
} else {
  cardGrid.replaceChildren();

  const emptyState = document.querySelector('#work-empty-state');

  if (emptyState) {
    emptyState.hidden = false;
    emptyState.textContent =
      'Your published projects will appear here.';
  }

  console.error(
    'Portfolio content could not be loaded from Sanity.'
  );
}
