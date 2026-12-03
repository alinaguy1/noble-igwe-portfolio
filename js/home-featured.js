import { getClient } from './supabase-client.js';
import { fetchSiteSettings } from './services/site-content-service.js';

const root = document.querySelector('#home-featured-projects');
const section = document.querySelector('#featured-work');

function makeCard(project) {
  const link = document.createElement('a');
  link.className = 'platform-card home-featured-card';
  link.href = `/work/${encodeURIComponent(project.slug || project.id)}`;
  const image = document.createElement('img');
  image.src = project.image_url;
  image.alt = project.title || 'Selected portfolio project';
  image.loading = 'lazy';
  image.decoding = 'async';
  const meta = document.createElement('div');
  meta.className = 'platform-card-meta';
  const category = document.createElement('small');
  category.textContent = [project.category, project.year].filter(Boolean).join(' / ');
  const title = document.createElement('h2');
  title.textContent = project.title || 'Untitled project';
  const description = document.createElement('p');
  description.textContent = project.description || '';
  meta.append(category, title);
  if (description.textContent) meta.append(description);
  link.append(image, meta);
  return link;
}

async function loadFeatured() {
  if (!root || !section) return;
  const db = await getClient();
  if (!db) {
    root.replaceChildren();
    const note = document.createElement('p');
    note.className = 'platform-empty';
    note.textContent = 'Connect the portfolio database to display selected projects.';
    root.append(note);
    return;
  }

  try {
    const setting = await fetchSiteSettings();
    const featuredSetting = (setting.data || []).find(
      (row) => row.key === 'homepage_show_featured_work',
    );
    if (!setting.error && featuredSetting?.value === 'false') {
      section.hidden = true;
      return;
    }

    let result = await db
      .from('portfolio_projects')
      .select(
        'id,title,slug,category,year,description,image_url,is_selected,featured,published,sort_order,created_at',
      )
      .eq('published', true)
      .eq('is_selected', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false })
      .limit(6);

    // Compatibility fallback for projects flagged as Featured in older admin records.
    if (result.error) {
      result = await db
        .from('portfolio_projects')
        .select(
          'id,title,slug,category,year,description,image_url,featured,published,sort_order,created_at',
        )
        .eq('published', true)
        .eq('featured', true)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false })
        .limit(6);
    }
    if (result.error) throw result.error;

    let projects = result.data || [];
    if (!projects.length) {
      const fallback = await db
        .from('portfolio_projects')
        .select(
          'id,title,slug,category,year,description,image_url,featured,published,sort_order,created_at',
        )
        .eq('published', true)
        .eq('featured', true)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false })
        .limit(6);
      if (!fallback.error) projects = fallback.data || [];
    }

    root.replaceChildren();
    if (!projects.length) {
      const note = document.createElement('p');
      note.className = 'platform-empty';
      note.textContent =
        'Your selected work will appear here. In Admin → Projects, publish a project and choose “Select project”.';
      root.append(note);
      return;
    }
    projects.forEach((project) => {
      if (project.image_url) root.append(makeCard(project));
    });
    if (!root.children.length) {
      const note = document.createElement('p');
      note.className = 'platform-empty';
      note.textContent = 'Selected projects need a cover image before they can appear here.';
      root.append(note);
    }
  } catch {
    root.replaceChildren();
    const note = document.createElement('p');
    note.className = 'platform-empty';
    note.textContent =
      'Featured work could not load. Check the Supabase project connection and portfolio table permissions.';
    root.append(note);
  }
}

loadFeatured();
