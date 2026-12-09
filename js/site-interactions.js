
import { sanityClient } from './lib/sanity.js';
import { fetchSiteSettings } from './services/site-content-service.js';
import { getClient } from './supabase-client.js';

const $ = (selector) => document.querySelector(selector);

// HOMEPAGE CONTENT TEASERS
async function teaser(type, target) {
  const root = $(target);
  if (!root) return;

  try {
    const data = await sanityClient.fetch(
      `*[_type == "contentItem" &&
        contentType == $type &&
        status == "published"]
        | order(sortOrder asc, createdAt desc)[0...3] {
          title,
          "slug": slug.current,
          excerpt,
          body,
          category,
          "image_url": imageUrl,
          "created_at": createdAt
        }`,
      { type },
    );

    if (!data?.length) {
      root.closest('section')?.setAttribute('hidden', '');
      return;
    }

    root.closest('section')?.removeAttribute('hidden');

    root.replaceChildren(
      ...data.map((item) => {
        const element = document.createElement(
          type === 'testimonial' || type === 'exploring'
            ? 'article'
            : 'a',
        );

        element.className = 'platform-card';

        if (type === 'testimonial' || type === 'exploring') {
          element.href = '#contact';
        } else {
          const section =
            type === 'journal'
              ? 'journal'
              : type === 'service'
                ? 'services'
                : 'resources';

          element.href = `/${section}/${encodeURIComponent(item.slug || '')}`;
        }

        if (item.image_url) {
          const image = document.createElement('img');
          image.src = item.image_url;
          image.alt = item.title || '';
          image.loading = 'lazy';
          element.append(image);
        }

        const box = document.createElement('div');
        box.className = 'platform-card-meta';

        const category = document.createElement('small');
        category.textContent = item.category || type.toUpperCase();

        const heading = document.createElement('h2');
        heading.textContent = item.title || '';

        const paragraph = document.createElement('p');
        paragraph.textContent =
          type === 'testimonial'
            ? `“${item.body || item.excerpt || ''}”`
            : item.excerpt || item.body || '';

        box.append(category, heading, paragraph);

        element.append(box);
        return element;
      }),
    );
  } catch (error) {
    console.error(`Could not load ${type} teasers:`, error);
    root.closest('section')?.setAttribute('hidden', '');
  }
}

// HOMEPAGE SECTION VISIBILITY
async function applyHomepageVisibility() {
  const { data, error } = await fetchSiteSettings();

  if (error || !data) return;

  const settings = Object.fromEntries(
    data
      .filter(
        (item) =>
          typeof item.key === 'string' &&
          item.key.startsWith('homepage_show_'),
      )
      .map((item) => [item.key, item.value]),
  );

  const sectionMap = {
    journal: 'journal-preview',
    services: 'services-preview',
    resources: 'resource-preview',
    exploring: 'exploring-preview',
    testimonials: 'testimonial-preview',
  };

  Object.entries(sectionMap).forEach(([key, id]) => {
    const section = document.getElementById(id);

    if (section && settings[`homepage_show_${key}`] === 'false') {
      section.hidden = true;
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

// ANALYTICS
function track(eventName, label) {
  window.dispatchEvent(
    new CustomEvent('portfolio:analytics', {
      detail: {
        event_name: eventName,
        label: label || '',
      },
    }),
  );
}

// FORM HANDLING
function wireInquiryForm() {
  const form = $('#project-inquiry-form');
  if (!form) return;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const status = form.querySelector('.platform-status');
    const button = form.querySelector('button[type="submit"]');
    const formData = new FormData(form);

    // Honeypot protection
    if (formData.get('website')) {
      if (status) status.textContent = 'Thank you.';
      form.reset();
      return;
    }

    if (button) button.disabled = true;
    if (status) status.textContent = 'Submitting…';

    try {
      const payload = {
        name: String(formData.get('name') || '').trim(),
        email: String(formData.get('email') || '').trim(),
        organisation: String(formData.get('organisation') || '').trim(),
        project_type: String(formData.get('project_type') || ''),
        description: String(formData.get('description') || '').trim(),
        budget: String(formData.get('budget') || ''),
        timeline: String(formData.get('timeline') || ''),
        reference_urls: String(formData.get('reference_urls') || ''),
      };

      if (
        !payload.name ||
        !payload.email ||
        !payload.description ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)
      ) {
        throw new Error('Please complete the required fields correctly.');
      }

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
          whatsappLines.join('\n'),
        )}`;

      const db = await getClient();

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

      if (typeof data !== 'string') {
        throw new Error('Your enquiry could not be saved.');
      }

      form.reset();

      track('inquiry_submit', 'inquiry');

      if (status) {
        status.textContent =
          'Your enquiry has been saved. WhatsApp is opening so you can also send me the details directly.';
      }

      window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
    } catch (error) {
      console.error('Inquiry submission failed:', error);

      if (status) {
        status.textContent =
          error.message || 'Your enquiry could not be submitted. Please try again.';
      }
    } finally {
      if (button) button.disabled = false;
    }
  });
}

wireInquiryForm();

// PUBLIC FEEDBACK SUBMISSION
function wireFeedbackForm() {
  const form = $('#public-feedback-form');
  if (!form) return;

  form.addEventListener('submit', (event) => {
    event.preventDefault();

    const status = form.querySelector('.platform-status');

    if (status) {
      status.textContent =
        'Feedback submissions are temporarily unavailable while the new secure submission service is being connected.';
    }
  });
}

wireFeedbackForm();

// APPROVED PUBLIC FEEDBACK
async function loadApprovedFeedback() {
  const feedback = $('#approved-feedback');
  if (!feedback) return;

  try {
    const db = await getClient();

    const { data, error } = await db
      .from('public_feedback')
      .select('name,message,created_at')
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(4);

    if (error || !data?.length) return;

    const heading = document.createElement('p');
    heading.className = 'eyebrow';
    heading.textContent = 'RECENT FEEDBACK';

    feedback.replaceChildren(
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
      }),
    );
  } catch (error) {
    console.error('Could not load approved feedback:', error);
  }
}

loadApprovedFeedback();
