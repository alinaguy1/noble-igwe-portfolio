import { getClient } from './supabase-client.js';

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

function showBlock(id, selector, value) {
  const block = $(id);
  const text = $(selector);
  const clean = String(value ?? '').trim();
  if (!block || !text || !clean) return;
  text.textContent = clean;
  block.hidden = false;
}
function addGalleryImage(grid, url, alt) {
  if (!url || typeof url !== 'string') return;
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
      number.textContent = String(index + 1).padStart(2, '0');
      const paragraph = document.createElement('p');
      paragraph.textContent = line;
      item.append(number, paragraph);
      list.append(item);
    });
    copy.replaceWith(list);
  } else {
    copy.textContent = clean;
  }
  $('#case-study-process-block').hidden = false;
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

async function loadProject() {
  $('#case-study-year').textContent = String(new Date().getFullYear());
  const status = $('#case-study-status');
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
  const db = await getClient();
  if (!db) {
    status.textContent = 'The project could not be loaded right now.';
    return;
  }
  const { data: project, error } = await db
    .from('portfolio_projects')
    .select(
      'id,title,category,year,client,description,image_url,gallery_urls,role,tools,project_url,case_study_overview,case_study_challenge,case_study_approach,case_study_process,case_study_outcome,design_settings',
    )
    .eq('id', id)
    .eq('published', true)
    .maybeSingle();
  if (error || !project) {
    status.textContent = 'This project is unavailable or is no longer published.';
    return;
  }

  const { data: category } = await db
    .from('categories')
    .select('name,fit,design_settings')
    .eq('slug', project.category)
    .maybeSingle();
  const title = project.title || 'Project case study';
  const description =
    project.description ||
    project.case_study_overview ||
    'A closer look at the thinking and process behind this project.';
  document.title = title + ' | Noble Igwe';
  $('meta[name="description"]').content = description.slice(0, 155);
  $('meta[property="og:title"]').content = title + ' | Noble Igwe';
  $('meta[property="og:description"]').content = description.slice(0, 200);
  if (project.image_url) $('meta[property="og:image"]').content = project.image_url;
  setText(
    '#case-study-category',
    [category?.name, project.year, 'CASE STUDY'].filter(Boolean).join(' / ').toUpperCase(),
  );
  setText('#case-study-name', title);
  setText('#case-study-description', description);
  const facts = $('#case-study-facts');
  [project.client, project.role, project.tools].filter(Boolean).forEach((value) => {
    const tag = document.createElement('span');
    tag.textContent = value;
    facts.append(tag);
  });
  const cover = $('#case-study-cover-image');
  cover.src = project.image_url || '';
  cover.alt = title + ' project artwork';
  const appearance = project.design_settings || {};
  cover.style.objectFit = appearance.imageFit || category?.fit || 'cover';
  cover.style.objectPosition = appearance.imagePosition || 'center';
  cover.style.backgroundColor =
    appearance.imageBackground || category?.design_settings?.tileBackground || 'transparent';
  if (appearance.imageAspectRatio && appearance.imageAspectRatio !== 'auto') {
    cover.style.aspectRatio = appearance.imageAspectRatio;
  }
  cover.style.transform = `scale(${Math.min(120, Math.max(80, Number(appearance.imageScale) || 100)) / 100})`;
  if (!project.image_url) cover.closest('figure').hidden = true;

  showBlock('#case-study-overview-block', '#case-study-overview', project.case_study_overview);
  showBlock('#case-study-challenge-block', '#case-study-challenge', project.case_study_challenge);
  renderProcess(project.case_study_process);
  showBlock('#case-study-approach-block', '#case-study-approach', project.case_study_approach);
  showBlock('#case-study-outcome-block', '#case-study-outcome', project.case_study_outcome);

  const gallery = $('#case-study-gallery');
  (Array.isArray(project.gallery_urls) ? project.gallery_urls : []).forEach((url, index) =>
    addGalleryImage(gallery, url, title + ' visual ' + (index + 1)),
  );
  try {
    const { data: groups } = await db
      .from('portfolio_asset_groups')
      .select('id,title,sort_order')
      .eq('project_id', project.id)
      .order('sort_order')
      .order('created_at');
    if (groups?.length) {
      // One request for every group's images instead of one request per group.
      const { data: allAssets } = await db
        .from('portfolio_assets')
        .select('group_id,title,image_url')
        .in(
          'group_id',
          groups.map((group) => group.id),
        )
        .order('sort_order')
        .order('created_at');
      for (const group of groups) {
        (allAssets || [])
          .filter((asset) => asset.group_id === group.id)
          .forEach((asset) =>
            addGalleryImage(gallery, asset.image_url, asset.title || group.title || title),
          );
      }
    }
  } catch {}
  if (gallery.children.length) $('#case-study-gallery-block').hidden = false;

  const liveUrl = safeExternal(project.project_url);
  if (liveUrl) {
    const link = document.createElement('a');
    link.className = 'text-link';
    link.href = liveUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Visit live project ↗';
    $('.case-study-page-footer').append(link);
  }
  status.hidden = true;
  $('#case-study-article').hidden = false;
}
loadProject().catch(() => {
  $('#case-study-status').textContent = 'Something went wrong while loading this project.';
});
