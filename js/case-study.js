import { sanityClient } from './lib/sanity.js';
import { fetchProjectById } from './services/portfolio-service.js';

const $ = (selector) => document.querySelector(selector);

const setText = (selector, value) => {
  const node = $(selector);
  if (node) node.textContent = String(value ?? '').trim();
};

const safeExternal = (value) => {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
};

const parseSettings = (value) => {
  if (!value) return {};
  if (typeof value === 'object') return value;

  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
};

function showBlock(id, selector, value) {
  const block = $(id);
  const text = $(selector);
  const clean = String(value ?? '').trim();

  if (!block || !text || !clean) return;

  text.textContent = clean;
  block.hidden = false;
}

function addGalleryImage(grid, url, alt) {
  if (!grid || !url || typeof url !== 'string') return;

  const figure = document.createElement('figure');
  const img = document.createElement('img');

  img.src = url;
  img.alt = alt || 'Project visual';
  img.loading = 'lazy';
  img.decoding = 'async';

  figure.append(img);
  grid.append(figure);
}

function renderProcess(value) {
  const clean = String(value ?? '').trim();
  if (!clean) return;

  const copy = $('#case-study-process');
  const block = $('#case-study-process-block');

  if (!copy || !block) return;

  const lines = clean
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (lines.length > 1) {
    const list = document.createElement('ol');
    list.className = 'process-steps';

    lines.forEach((line, index) => {
      const item = document.createElement('li');
      const number = document.createElement('span');
      const paragraph = document.createElement('p');

      number.textContent = String(index + 1).padStart(2, '0');
      paragraph.textContent = line;

      item.append(number, paragraph);
      list.append(item);
    });

    copy.replaceWith(list);
  } else {
    copy.textContent = clean;
  }

  block.hidden = false;

  const rail = $('.process-rail');

  if (rail && lines.length) {
    rail.replaceChildren();

    lines.forEach((_, index) => {
      const mark = document.createElement('span');
      mark.textContent = String(index + 1).padStart(2, '0');
      rail.append(mark);
    });
  }
}

async function loadProjectGallery(project) {
  const gallery = $('#case-study-gallery');

  if (!gallery || !project?.id) return;

  try {
    const groups = await sanityClient.fetch(
      `*[
        _type == "portfolioAssetGroup" &&
        projectLegacyId == $projectId
      ]
      | order(sortOrder asc, _createdAt asc) {
        _id,
        legacyId,
        title,
        sortOrder
      }`,
      { projectId: String(project.id) },
    );

    if (!groups?.length) return;

    const groupIds = groups
      .map((group) => group.legacyId)
      .filter(Boolean);

    if (!groupIds.length) return;

    const assets = await sanityClient.fetch(
      `*[
        _type == "portfolioAsset" &&
        groupLegacyId in $groupIds
      ]
      | order(sortOrder asc, _createdAt asc) {
        groupLegacyId,
        title,
        imageUrl,
        sortOrder
      }`,
      { groupIds },
    );

    for (const group of groups) {
      (assets || [])
        .filter((asset) => asset.groupLegacyId === group.legacyId)
        .forEach((asset) => {
          addGalleryImage(
            gallery,
            asset.imageUrl,
            asset.title || group.title || project.title,
          );
        });
    }
  } catch (error) {
    console.error('Could not load additional project images from Sanity:', error);
  }
}

async function loadProject() {
  const year = $('#case-study-year');
  const status = $('#case-study-status');
  const article = $('#case-study-article');

  if (year) year.textContent = String(new Date().getFullYear());

  if (!status || !article) return;

  const lastSegment = location.pathname.split('/').filter(Boolean).pop() || '';
  const queryId = new URLSearchParams(location.search).get('id');

  const id = decodeURIComponent(
    lastSegment === 'case-study' ||
      lastSegment === 'case-study.html' ||
      lastSegment === 'index.html'
      ? queryId || ''
      : lastSegment,
  );

  if (!id) {
    status.textContent = 'This project link is incomplete.';
    return;
  }

  const { data: project, error } = await fetchProjectById(id);

  if (error || !project) {
    status.textContent = 'This project is unavailable or is no longer published.';
    return;
  }

  const category = project.category_details || {};
  const projectSettings = parseSettings(project.design_settings);
  const categorySettings = parseSettings(category.design_settings);

  const title = project.title || 'Project case study';

  const description =
    project.description ||
    project.case_study_overview ||
    'A closer look at the thinking and process behind this project.';

  document.title = title + ' | Noble Igwe';

  const descriptionMeta = $('meta[name="description"]');
  const titleMeta = $('meta[property="og:title"]');
  const socialDescriptionMeta = $('meta[property="og:description"]');
  const imageMeta = $('meta[property="og:image"]');

  if (descriptionMeta) descriptionMeta.content = description.slice(0, 155);
  if (titleMeta) titleMeta.content = title + ' | Noble Igwe';
  if (socialDescriptionMeta) {
    socialDescriptionMeta.content = description.slice(0, 200);
  }

  if (imageMeta && project.image_url) {
    imageMeta.content = project.image_url;
  }

  setText(
    '#case-study-category',
    [category.name, project.year, 'CASE STUDY']
      .filter(Boolean)
      .join(' / ')
      .toUpperCase(),
  );

  setText('#case-study-name', title);
  setText('#case-study-description', description);

  const facts = $('#case-study-facts');

  if (facts) {
    facts.replaceChildren();

    [project.client, project.role, project.tools]
      .filter(Boolean)
      .forEach((value) => {
        const tag = document.createElement('span');
        tag.textContent = value;
        facts.append(tag);
      });
  }

  const cover = $('#case-study-cover-image');

  if (cover) {
    cover.src = project.image_url || '';
    cover.alt = title + ' project artwork';

    cover.style.objectFit =
      projectSettings.imageFit || category.fit || 'cover';

    cover.style.objectPosition =
      projectSettings.imagePosition || 'center';

    cover.style.backgroundColor =
      projectSettings.imageBackground ||
      categorySettings.tileBackground ||
      'transparent';

    if (
      projectSettings.imageAspectRatio &&
      projectSettings.imageAspectRatio !== 'auto'
    ) {
      cover.style.aspectRatio = projectSettings.imageAspectRatio;
    }

    cover.style.transform =
      `scale(${Math.min(120, Math.max(80, Number(projectSettings.imageScale) || 100)) / 100})`;

    if (!project.image_url && cover.closest('figure')) {
      cover.closest('figure').hidden = true;
    }
  }

  showBlock(
    '#case-study-overview-block',
    '#case-study-overview',
    project.case_study_overview,
  );

  showBlock(
    '#case-study-challenge-block',
    '#case-study-challenge',
    project.case_study_challenge,
  );

  renderProcess(project.case_study_process);

  showBlock(
    '#case-study-approach-block',
    '#case-study-approach',
    project.case_study_approach,
  );

  showBlock(
    '#case-study-outcome-block',
    '#case-study-outcome',
    project.case_study_outcome,
  );

  const gallery = $('#case-study-gallery');

  if (gallery) {
    (Array.isArray(project.gallery_urls) ? project.gallery_urls : [])
      .forEach((url, index) => {
        addGalleryImage(gallery, url, `${title} visual ${index + 1}`);
      });

    await loadProjectGallery(project);

    if (gallery.children.length) {
      const galleryBlock = $('#case-study-gallery-block');
      if (galleryBlock) galleryBlock.hidden = false;
    }
  }

  const liveUrl = safeExternal(project.project_url);

  if (liveUrl) {
    const footer = $('.case-study-page-footer');

    if (footer) {
      const link = document.createElement('a');

      link.className = 'text-link';
      link.href = liveUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Visit live project ↗';

      footer.append(link);
    }
  }

  status.hidden = true;
  article.hidden = false;
}

loadProject().catch((error) => {
  console.error('Case study loading failed:', error);

  const status = $('#case-study-status');

  if (status) {
    status.textContent = 'Something went wrong while loading this project.';
  }
});