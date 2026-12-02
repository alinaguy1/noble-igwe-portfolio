import { getClient } from './supabase-client.js';
const db = await getClient();
const $ = (s) => document.querySelector(s);
async function teaser(type, target) {
  const root = $(target);
  if (!root) return;
  let query = db
    .from('content_items')
    .select('title,slug,excerpt,body,image_url,category,content_type,created_at')
    .eq('content_type', type)
    .eq('status', 'published')
    .order('featured', { ascending: false })
    .order('sort_order');
  if (type === 'testimonial') query = query.eq('featured', true);
  const { data, error } = await query.limit(type === 'testimonial' ? 1 : 3);
  if (error || !data?.length) {
    root.closest('section')?.setAttribute('hidden', '');
    return;
  }
  root.closest('section')?.removeAttribute('hidden');
  root.replaceChildren(
    ...data.map((x) => {
      const a = document.createElement(
        type === 'testimonial' || type === 'exploring' ? 'article' : 'a',
      );
      a.className = 'platform-card';
      a.href =
        type === 'testimonial' || type === 'exploring'
          ? '#contact'
          : `/${type === 'journal' ? 'journal' : type === 'service' ? 'services' : 'resources'}/${encodeURIComponent(x.slug)}`;
      if (x.image_url) {
        const im = document.createElement('img');
        im.src = x.image_url;
        im.alt = x.title;
        im.loading = 'lazy';
        a.append(im);
      }
      const box = document.createElement('div');
      box.className = 'platform-card-meta';
      const small = document.createElement('small');
      small.textContent = x.category || type.toUpperCase();
      const h = document.createElement('h2');
      h.textContent = x.title;
      const p = document.createElement('p');
      p.textContent =
        type === 'testimonial' ? `“${x.body || x.excerpt || ''}”` : x.excerpt || x.body || '';
      box.append(small, h, p);
      if (type === 'testimonial' && x.excerpt) {
        const company = document.createElement('small');
        company.textContent = x.excerpt;
        box.append(company);
      }
      a.append(box);
      return a;
    }),
  );
}

async function applyHomepageVisibility() {
  const { data, error } = await db
    .from('site_settings')
    .select('key,value')
    .like('key', 'homepage_show_%');
  if (error) return;
  const settings = Object.fromEntries((data || []).map((x) => [x.key, x.value]));
  const map = {
    journal: 'journal-preview',
    services: 'services-preview',
    resources: 'resource-preview',
    exploring: 'exploring-preview',
    testimonials: 'testimonial-preview',
  };
  Object.entries(map).forEach(([key, id]) => {
    if (settings[`homepage_show_${key}`] === 'false') {
      const section = document.getElementById(id);
      if (section) section.hidden = true;
    }
  });
}
applyHomepageVisibility();
[
  ['journal', '#home-journal-grid'],
  ['service', '#home-services-grid'],
  ['resource', '#home-resources-grid'],
  ['exploring', '#home-exploring-grid'],
  ['testimonial', '#home-testimonial-grid'],
].forEach(([t, r]) => teaser(t, r));
function session() {
  let id = sessionStorage.getItem('ni-session');
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem('ni-session', id);
  }
  return id;
}
async function track(event_name, label) {
  await db.from('analytics_events').insert({
    event_name,
    path: location.pathname,
    label,
    session_id: session(),
    device: /ipad|tablet/i.test(navigator.userAgent)
      ? 'tablet'
      : /mobile|android|iphone/i.test(navigator.userAgent)
        ? 'mobile'
        : 'desktop',
    referrer_host: '',
  });
}
function wire(formId, table, kind) {
  const form = $(formId);
  if (!form) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const status = form.querySelector('.platform-status'),
      button = form.querySelector('button[type="submit"]'),
      fd = new FormData(form);
    if (fd.get('website')) {
      status.textContent = 'Thank you.';
      form.reset();
      return;
    }
    button.disabled = true;
    status.textContent = 'Submitting…';
    try {
      let payload;
      if (kind === 'inquiry') {
        payload = {
          name: String(fd.get('name')).trim(),
          email: String(fd.get('email')).trim(),
          organisation: String(fd.get('organisation') || '').trim(),
          project_type: String(fd.get('project_type') || ''),
          description: String(fd.get('description')).trim(),
          budget: String(fd.get('budget') || ''),
          timeline: String(fd.get('timeline') || ''),
          reference_urls: String(fd.get('reference_urls') || ''),
        };
      } else
        payload = {
          name: String(fd.get('name')).trim(),
          message: String(fd.get('message')).trim(),
        };
      if (kind === 'inquiry') {
        const waLines = [
          'Hello Noble, I would like to discuss a project.',
          '',
          `Name: ${payload.name}`,
          `Email: ${payload.email}`,
          `Company: ${payload.organisation || 'Not provided'}`,
          `Project type: ${payload.project_type}`,
          `Description: ${payload.description}`,
          `Budget: ${payload.budget || 'Not provided'}`,
          `Timeline: ${payload.timeline || 'Not provided'}`,
          `Reference link: ${payload.reference_urls || 'Not provided'}`,
        ];
        const waUrl = `https://wa.me/2349036431940?text=${encodeURIComponent(waLines.join('\n'))}`;
        window.open(waUrl, '_blank', 'noopener,noreferrer');
      }
      let inquiryId = null;
      if (kind === 'inquiry') {
        const { data, error } = await db.rpc('submit_project_inquiry', {
          p_name: payload.name,
          p_email: payload.email,
          p_organisation: payload.organisation,
          p_project_type: payload.project_type,
          p_description: payload.description,
          p_budget: payload.budget,
          p_timeline: payload.timeline,
          p_reference_urls: payload.reference_urls,
        });
        if (error) throw error;
        if (typeof data !== 'string') throw new Error('Inquiry was not saved.');
        inquiryId = data;
      } else {
        const { error } = await db.from(table).insert(payload);
        if (error) throw error;
      }
      form.reset();
      status.textContent =
        kind === 'inquiry'
          ? 'Your enquiry is ready in WhatsApp. Review it there and tap Send to message me.'
          : 'Thank you. Your feedback has been submitted for moderation.';
      await track(kind === 'inquiry' ? 'inquiry_submit' : 'feedback_submit', kind);
      if (kind === 'inquiry' && inquiryId) {
        db.functions.invoke('notify-inquiry', { body: { inquiry_id: inquiryId } }).catch(() => {});
      }
    } catch {
      status.textContent = 'Your submission could not be sent. Please try again later.';
    }
    button.disabled = false;
  });
}
wire('#project-inquiry-form', 'project_inquiries', 'inquiry');
wire('#public-feedback-form', 'public_feedback', 'feedback');
const feedback = $('#approved-feedback');
if (feedback) {
  const { data } = await db
    .from('public_feedback')
    .select('name,message,created_at')
    .eq('status', 'approved')
    .order('created_at', { ascending: false })
    .limit(4);
  if (data?.length) {
    const heading = document.createElement('p');
    heading.className = 'eyebrow';
    heading.textContent = 'RECENT FEEDBACK';
    feedback.append(
      heading,
      ...data.map((x) => {
        const item = document.createElement('article');
        item.className = 'platform-feedback-item';
        const p = document.createElement('p');
        p.textContent = `“${x.message}”`;
        const b = document.createElement('small');
        b.textContent = x.name;
        item.append(p, b);
        return item;
      }),
    );
  }
}
