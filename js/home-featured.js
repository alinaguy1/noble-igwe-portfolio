
import { fetchSiteSettings } from './services/site-content-service.js';
import { fetchFeaturedProjects } from './services/portfolio-service.js';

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

  if (description.textContent) {
    meta.append(description);
  }

  link.append(image, meta);

  return link;
}

function showMessage(message) {
  root.replaceChildren();

  const note = document.createElement('p');
  note.className = 'platform-empty';
  note.textContent = message;

  root.append(note);
}

async function loadFeatured() {
  if (!root || !section) return;

  try {
    const setting = await fetchSiteSettings();

    const featuredSetting = (setting.data || []).find(
      (row) => row.key === 'homepage_show_featured_work',
    );

    if (!setting.error && featuredSetting?.value === 'false') {
      section.hidden = true;
      return;
    }

    const result = await fetchFeaturedProjects();

    if (result.error) {
      throw result.error;
    }

    const projects = result.data || [];

    root.replaceChildren();

    if (!projects.length) {
      showMessage(
        'Your selected work will appear here. In Admin → Projects, publish a project and choose “Select project”.',
      );
      return;
    }

    projects.forEach((project) => {
      if (project.image_url) {
        root.append(makeCard(project));
      }
    });

    if (!root.children.length) {
      showMessage(
        'Selected projects need a cover image before they can appear here.',
      );
    }
  } catch (error) {
    console.error('Featured projects could not load:', error);

    showMessage(
      'Featured work could not load. Please check the portfolio content connection.',
    );
  }
}

loadFeatured();
