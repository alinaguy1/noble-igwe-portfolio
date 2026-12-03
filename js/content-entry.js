import { getClient } from './supabase-client.js';
const db = await getClient(),
  root = document.querySelector('#content-entry');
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
    : typeMap[parts[0]] || 'journal',
  slug = decodeURIComponent(parts.at(-1) || '');
try {
  const { data, error } = await db
    .from('content_items')
    .select(
      'id,content_type,title,slug,excerpt,body,image_url,category,external_url,download_url,price_text,item_date,metadata,created_at',
    )
    .eq('content_type', type)
    .eq('slug', slug)
    .eq('status', 'published')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('This item could not be found.');
  document.title = `${data.title} | Noble Igwe`;
  let canonical = document.querySelector('link[rel=canonical]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.rel = 'canonical';
    document.head.append(canonical);
  }
  canonical.href = `https://nobleigwe.vercel.app/${parts[0]}/${encodeURIComponent(data.slug)}`;
  let og = document.querySelector('meta[property="og:title"]');
  if (!og) {
    og = document.createElement('meta');
    og.setAttribute('property', 'og:title');
    document.head.append(og);
  }
  og.content = `${data.title} | Noble Igwe`;
  if (data.image_url) {
    let ogImage = document.querySelector('meta[property="og:image"]');
    if (!ogImage) {
      ogImage = document.createElement('meta');
      ogImage.setAttribute('property', 'og:image');
      document.head.append(ogImage);
    }
    ogImage.content = data.image_url;
  }
  const desc = document.querySelector('meta[name="description"]');
  if (desc) desc.content = data.excerpt || data.title;
  const kicker = document.createElement('p');
  kicker.className = 'platform-kicker';
  kicker.textContent = [
    data.category,
    data.item_date || new Date(data.created_at).toLocaleDateString(),
  ]
    .filter(Boolean)
    .join(' / ');
  const h = document.createElement('h1');
  h.textContent = data.title;
  const intro = document.createElement('p');
  intro.className = 'platform-intro';
  intro.textContent = data.excerpt;
  root.replaceChildren(kicker, h, intro);
  if (data.image_url) {
    const img = document.createElement('img');
    img.className = 'entry-cover';
    img.src = data.image_url;
    img.alt = data.title;
    root.append(img);
  }
  const body = document.createElement('div');
  body.className = 'entry-body';
  body.textContent = data.body;
  root.append(body);
  db.from('analytics_events')
    .insert({
      event_name: type === 'journal' ? 'journal_view' : 'page_view',
      path: location.pathname,
      label: data.title,
      session_id: sessionId(),
      device: device(),
      referrer_host: '',
    })
    .then(() => {});
  const paid = data.metadata?.access_type === 'paid';
  const destination = paid ? data.external_url : data.download_url || data.external_url;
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
    root.append(link);
  }
  if (data.content_type === 'journal' && data.metadata?.comments_enabled !== false) {
    const feedback = document.createElement('section');
    feedback.className = 'platform-panel entry-feedback';
    const title = document.createElement('h2');
    title.textContent = 'Share a response';
    const form = document.createElement('form');
    form.className = 'platform-form';
    form.innerHTML =
      '<label>Your name<input name="name" required maxlength="100"></label><label>Your comment<textarea name="message" required minlength="5" maxlength="2000"></textarea></label><button type="submit">Submit for review</button><p class="platform-status" role="status"></p>';
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const b = form.querySelector('button'),
        status = form.querySelector('.platform-status');
      b.disabled = true;
      try {
        const fd = new FormData(form);
        const { error } = await db.from('public_feedback').insert({
          name: String(fd.get('name')).trim(),
          message: String(fd.get('message')).trim(),
        });
        if (error) throw error;
        form.reset();
        status.textContent = 'Thank you. Your response has been submitted for moderation.';
        track('feedback_submit', location.pathname, data.title);
      } catch {
        status.textContent = 'Your response could not be submitted. Please try again.';
      }
      b.disabled = false;
    });
    feedback.append(title, form);
    root.append(feedback);
  }
} catch (e) {
  root.textContent = e.message || 'This item is unavailable.';
}
function track(event_name, path, label) {
  db.from('analytics_events')
    .insert({
      event_name,
      path,
      label,
      session_id: sessionId(),
      device: device(),
      referrer_host: location.hostname,
    })
    .then(() => {});
}
function sessionId() {
  let x = sessionStorage.getItem('ni-session');
  if (!x) {
    x = crypto.randomUUID();
    sessionStorage.setItem('ni-session', x);
  }
  return x;
}
function device() {
  return /ipad|tablet/i.test(navigator.userAgent)
    ? 'tablet'
    : /mobile|android|iphone/i.test(navigator.userAgent)
      ? 'mobile'
      : 'desktop';
}
