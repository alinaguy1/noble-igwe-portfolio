
import { sanityClient } from './lib/sanity.js';

const root = document.querySelector('#content-entry');

const parts = location.pathname.split('/').filter(Boolean);

const typeMap = {
  journal: 'journal',
  resources: 'resource',
  collections: 'collection',
  services: 'service',
};

const requestedType = new URLSearchParams(location.search).get('type');

const type = ['journal', 'resource', 'collection', 'service'].includes(requestedType)
  ? requestedType
  : typeMap[parts[0]] || 'journal';

const slug = decodeURIComponent(parts.at(-1) || '');

function sessionId() {
  let id = sessionStorage.getItem('ni-session');

  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem('ni-session', id);
  }

  return id;
}

function device() {
  return /ipad|tablet/i.test(navigator.userAgent)
    ? 'tablet'
    : /mobile|android|iphone/i.test(navigator.userAgent)
      ? 'mobile'
      : 'desktop';
}

function track(eventName, path, label) {
  // Analytics will be connected to Firebase in the next migration stage.
  window.dispatchEvent(
    new CustomEvent('portfolio:analytics', {
      detail: {
        event_name: eventName,
        path,
        label,
        session_id: sessionId(),
        device: device(),
        referrer_host: location.hostname,
      },
    }),
  );
}

function addMeta(selector, attribute, value) {
  let element = document.querySelector(selector);

  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, selector.includes('property=') ? selector.match(/property="([^"]+)"/)[1] : selector.match(/name="([^"]+)"/)[1]);
    document.head.append(element);
  }

  element.content = value;
}

function addCanonical(url) {
  let canonical = document.querySelector('link[rel="canonical"]');

  if (!canonical) {
    canonical = document.createElement('link');
    canonical.rel = 'canonical';
    document.head.append(canonical);
  }

  canonical.href = url;
}

try {
  const data = await sanityClient.fetch(
    `*[
      _type == "contentItem" &&
      contentType == $type &&
      slug.current == $slug &&
      status == "published"
    ][0] {
      title,
      "slug": slug.current,
      "content_type": contentType,
      excerpt,
      body,
      "image_url": imageUrl,
      category,
      "external_url": externalUrl,
      "download_url": downloadUrl,
      "price_text": priceText,
      "item_date": itemDate,
      metadata,
      "created_at": createdAt
    }`,
    { type, slug },
  );

  if (!data) {
    throw new Error('This item could not be found.');
  }

  document.title = `${data.title} | Noble Igwe`;

  addCanonical(
    `https://nobleigwe.vercel.app/${parts[0]}/${encodeURIComponent(data.slug)}`,
  );

  addMeta('meta[property="og:title"]', 'property', `${data.title} | Noble Igwe`);

  if (data.image_url) {
    addMeta('meta[property="og:image"]', 'property', data.image_url);
  }

  const description = document.querySelector('meta[name="description"]');

  if (description) {
    description.content = data.excerpt || data.title;
  }

  const kicker = document.createElement('p');
  kicker.className = 'platform-kicker';

  kicker.textContent = [
    data.category,
    data.item_date ||
      (data.created_at
        ? new Date(data.created_at).toLocaleDateString()
        : ''),
  ]
    .filter(Boolean)
    .join(' / ');

  const heading = document.createElement('h1');
  heading.textContent = data.title;

  const intro = document.createElement('p');
  intro.className = 'platform-intro';
  intro.textContent = data.excerpt || '';

  root.replaceChildren(kicker, heading, intro);

  if (data.image_url) {
    const img = document.createElement('img');
    img.className = 'entry-cover';
    img.src = data.image_url;
    img.alt = data.title;
    root.append(img);
  }

  const body = document.createElement('div');
  body.className = 'entry-body';
  body.textContent = data.body || '';
  root.append(body);

  track(
    type === 'journal' ? 'journal_view' : 'page_view',
    location.pathname,
    data.title,
  );

  const paid = data.metadata?.access_type === 'paid';

  const destination = paid
    ? data.external_url
    : data.download_url || data.external_url;

  if (destination) {
    const link = document.createElement('a');

    link.className = 'button button-dark';
    link.href = destination;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.dataset.analyticsLabel = data.title;

    link.textContent = paid
      ? data.price_text
        ? `Purchase — ${data.price_text} ↗`
        : 'Purchase / visit ↗'
      : data.download_url
        ? 'Download resource ↗'
        : 'Visit link ↗';

    link.addEventListener('click', () => {
      track('resource_link_click', location.pathname, data.title);
    });

    root.append(link);
  }

  if (
    data.content_type === 'journal' &&
    data.metadata?.comments_enabled !== false
  ) {
    const feedback = document.createElement('section');
    feedback.className = 'platform-panel entry-feedback';

    const title = document.createElement('h2');
    title.textContent = 'Share a response';

    const form = document.createElement('form');
    form.className = 'platform-form';

    form.innerHTML =
      '<label>Your name<input name="name" required maxlength="100"></label><label>Your comment<textarea name="message" required minlength="5" maxlength="2000"></textarea></label><button type="submit">Submit for review</button><p class="platform-status" role="status"></p>';

    form.addEventListener('submit', async (event) => {
      event.preventDefault();

      const button = form.querySelector('button');
      const status = form.querySelector('.platform-status');

      button.disabled = true;

      status.textContent =
        'Public responses are temporarily unavailable while the new submission service is being connected.';

      button.disabled = false;
    });

    feedback.append(title, form);
    root.append(feedback);
  }
} catch (error) {
  console.error('Content entry could not load:', error);

  root.textContent = error.message || 'This item is unavailable.';
}
