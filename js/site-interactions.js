
import { getClient } from './supabase-client.js';
import { fetchSiteSettings } from './services/site-content-service.js';

const db = await getClient();
const $ = (selector) => document.querySelector(selector);

// ==========================================
// HOMEPAGE CONTENT TEASERS
// ==========================================

async function teaser(type, target) {
  const root = $(target);
  if (!root) return;

  let query = db
    .from('content_items')
    .select(
      'title,slug,excerpt,body,image_url,category,content_type,created_at'
    )
    .eq('content_type', type)
    .eq('status', 'published')
    .order('featured', { ascending: false })
    .order('sort_order');

  if (type === 'testimonial') {
    query = query.eq('featured', true);
  }

  const { data, error } = await query.limit(
    type === 'testimonial' ? 1 : 3
  );

  if (error || !data?.length) {
    root.closest('section')?.setAttribute('hidden', '');
    return;
  }

  root.closest('section')?.removeAttribute('hidden');

  root.replaceChildren(
    ...data.map((item) => {
      const element = document.createElement(
        type === 'testimonial' || type === 'exploring'
          ? 'article'
          : 'a'
      );

      element.className = 'platform-card';

      element.href =
        type === 'testimonial' || type === 'exploring'
          ? '#contact'
          : `/${
              type === 'journal'
                ? 'journal'
                : type === 'service'
                  ? 'services'
                  : 'resources'
            }/${encodeURIComponent(item.slug)}`;

      if (item.image_url) {
        const image = document.createElement('img');
        image.src = item.image_url;
        image.alt = item.title;
        image.loading = 'lazy';
        element.append(image);
      }

      const box = document.createElement('div');
      box.className = 'platform-card-meta';

      const category = document.createElement('small');
      category.textContent = item.category || type.toUpperCase();

      const heading = document.createElement('h2');
      heading.textContent = item.title;

      const paragraph = document.createElement('p');
      paragraph.textContent =
        type === 'testimonial'
          ? `“${item.body || item.excerpt || ''}”`
          : item.excerpt || item.body || '';

      box.append(category, heading, paragraph);

      if (type === 'testimonial' && item.excerpt) {
        const company = document.createElement('small');
        company.textContent = item.excerpt;
        box.append(company);
      }

      element.append(box);

      return element;
    })
  );
}

// ==========================================
// HOMEPAGE SECTION VISIBILITY
// ==========================================

async function applyHomepageVisibility() {
  const { data, error } = await fetchSiteSettings();

  if (error) return;

  const settings = Object.fromEntries(
    (data || [])
      .filter((item) => item.key.startsWith('homepage_show_'))
      .map((item) => [item.key, item.value])
  );

  const sectionMap = {
    journal: 'journal-preview',
    services: 'services-preview',
    resources: 'resource-preview',
    exploring: 'exploring-preview',
    testimonials: 'testimonial-preview',
  };

  Object.entries(sectionMap).forEach(([key, id]) => {
    if (settings[`homepage_show_${key}`] === 'false') {
      const section = document.getElementById(id);

      if (section) {
        section.hidden = true;
      }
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
].forEach(([type, target]) => {
  teaser(type, target);
});

// ==========================================
// ANALYTICS SESSION
// ==========================================

function session() {
  let id = sessionStorage.getItem('ni-session');

  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem('ni-session', id);
  }

  return id;
}

// ==========================================
// ANALYTICS TRACKING
// ==========================================

async function track(eventName, label) {
  await db.from('analytics_events').insert({
    event_name: eventName,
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

// ==========================================
// FORM HANDLING
// ==========================================

function wire(formId, table, kind) {
  const form = $(formId);

  if (!form) return;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const status = form.querySelector('.platform-status');
    const button = form.querySelector('button[type="submit"]');
    const formData = new FormData(form);

    if (formData.get('website')) {
      if (status) status.textContent = 'Thank you.';
      form.reset();
      return;
    }

    if (button) button.disabled = true;
    if (status) status.textContent = 'Submitting…';

    try {
      let payload;

      if (kind === 'inquiry') {
        payload = {
          name: String(formData.get('name')).trim(),
          email: String(formData.get('email')).trim(),
          organisation: String(
            formData.get('organisation') || ''
          ).trim(),
          project_type: String(
            formData.get('project_type') || ''
          ),
          description: String(
            formData.get('description')
          ).trim(),
          budget: String(formData.get('budget') || ''),
          timeline: String(formData.get('timeline') || ''),
          reference_urls: String(
            formData.get('reference_urls') || ''
          ),
        };
      } else {
        payload = {
          name: String(formData.get('name')).trim(),
          message: String(formData.get('message')).trim(),
        };
      }

      // ======================================
      // WHATSAPP REDIRECTION
      // ======================================

      if (kind === 'inquiry') {
        const whatsappLines = [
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

        const whatsappUrl =
          `https://wa.me/2349036431940?text=${encodeURIComponent(
            whatsappLines.join('\n')
          )}`;

        window.open(
          whatsappUrl,
          '_blank',
          'noopener,noreferrer'
        );
      }

      // ======================================
      // SAVE INQUIRY TO SUPABASE
      // ======================================

      if (kind === 'inquiry') {
        const { data, error } = await db.rpc(
          'submit_project_inquiry',
          {
            p_name: payload.name,
            p_email: payload.email,
            p_organisation: payload.organisation,
            p_project_type: payload.project_type,
            p_description: payload.description,
            p_budget: payload.budget,
            p_timeline: payload.timeline,
            p_reference_urls: payload.reference_urls,
          }
        );

        if (error) throw error;

        if (typeof data !== 'string') {
          throw new Error('Inquiry was not saved.');
        }

      } else {
        // ====================================
        // SAVE FEEDBACK TO SUPABASE
        // ====================================

        const { error } = await db
          .from(table)
          .insert(payload);

        if (error) throw error;
      }

      // ======================================
      // SUCCESS MESSAGE
      // ======================================

      form.reset();

      if (status) {
        status.textContent =
          kind === 'inquiry'
            ? 'Your enquiry is ready in WhatsApp. Review it there and tap Send to message me.'
            : 'Thank you. Your feedback has been submitted for moderation.';
      }

      // ======================================
      // TRACK SUBMISSION
      // ======================================

      try {
        await track(
          kind === 'inquiry'
            ? 'inquiry_submit'
            : 'feedback_submit',
          kind
        );
      } catch (analyticsError) {
        // eslint-disable-next-line no-console
        console.error(
          'Analytics tracking failed:',
          analyticsError
        );
      }

    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Form submission failed:', error);

      if (status) {
        status.textContent =
          'Your submission could not be saved. Please try again later.';
      }
    } finally {
      if (button) button.disabled = false;
    }
  });
}

// ==========================================
// CONNECT FORMS
// ==========================================

wire(
  '#project-inquiry-form',
  'project_inquiries',
  'inquiry'
);

wire(
  '#public-feedback-form',
  'public_feedback',
  'feedback'
);

// ==========================================
// APPROVED PUBLIC FEEDBACK
// ==========================================

const feedback = $('#approved-feedback');

if (feedback) {
  const { data, error } = await db
    .from('public_feedback')
    .select('name,message,created_at')
    .eq('status', 'approved')
    .order('created_at', { ascending: false })
    .limit(4);

  if (!error && data?.length) {
    const heading = document.createElement('p');

    heading.className = 'eyebrow';
    heading.textContent = 'RECENT FEEDBACK';

    feedback.append(
      heading,
      ...data.map((item) => {
        const element = document.createElement('article');
        element.className = 'platform-feedback-item';

        const paragraph = document.createElement('p');
        paragraph.textContent = `“${item.message}”`;

        const author = document.createElement('small');
        author.textContent = item.name;

        element.append(paragraph, author);

        return element;
      })
    );
  }
}