
import { getClient } from './supabase-client.js';
import { prepareImageForUpload, MB } from './lib/image-optimizer.js';
import {
  auth as firebaseAuth,
  db as firebaseDb,
} from './lib/firebase.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { collection, getDocs } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const db = await getClient();
const $ = (s) => document.querySelector(s);

const types = [
  ['resource', 'Resource'],
  ['collection', 'Collection'],
  ['service', 'Creative service'],
  ['testimonial', 'Testimonial'],
  ['milestone', 'Milestone / achievement'],
  ['exploring', 'Currently exploring'],
  ['experiment', 'Creative experiment'],
];

const slugify = (s) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);

  Object.entries(attrs).forEach(([k, v]) => {
    if (k === 'text') n.textContent = v;
    else if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== false && v != null)
      n.setAttribute(k, v === true ? '' : v);
  });

  children
    .flat()
    .filter(Boolean)
    .forEach((c) => n.append(c));

  return n;
}

const typeSelect = () =>
  el(
    'select',
    {},
    ...types.map(([v, l]) => el('option', { value: v, text: l })),
  );

function contentManager() {
  const root = $('#platform-content-manager');
  if (!root) return;

  root.replaceChildren();

  const selector = typeSelect();
  const form = el('form', { class: 'form-grid' });

  const fields = {
    title: el('input', { required: true, placeholder: 'Title' }),
    slug: el('input', { required: true, placeholder: 'Clean URL slug' }),
    category: el('input', { placeholder: 'Category' }),
    excerpt: el('textarea', { placeholder: 'Short description' }),
    body: el('textarea', {
      placeholder: 'Full content / service details / testimonial text',
    }),
    image_url: el('input', { placeholder: 'Image URL (optional)' }),
    file: el('input', { type: 'file', accept: 'image/*' }),
    download_file: el('input', {
      type: 'file',
      accept:
        '.pdf,.zip,.doc,.docx,.ppt,.pptx,.xlsx,.csv,application/pdf,application/zip',
    }),
    item_kind: el(
      'select',
      {},
      ...[
        'book',
        'digital publication',
        'digital product',
        'creative collection',
        'template',
        'guide',
        'other',
      ].map((v) => el('option', { value: v, text: v })),
    ),
    entry_format: el(
      'select',
      {},
      ...[
        'article',
        'short thought',
        'quote',
        'reflection',
        'note',
        'image with text',
        'link',
      ].map((v) => el('option', { value: v, text: v })),
    ),
    access_type: el(
      'select',
      {},
      el('option', { value: 'free', text: 'Free' }),
      el('option', { value: 'paid', text: 'Paid' }),
    ),
    external_url: el('input', {
      type: 'url',
      placeholder: 'External URL',
    }),
    download_url: el('input', {
      type: 'url',
      placeholder: 'Download URL',
    }),
    price_text: el('input', { placeholder: 'Price (optional)' }),
    item_date: el('input', { type: 'date' }),
    tags: el('input', { placeholder: 'Tags, separated by commas' }),
    sort_order: el('input', { type: 'number', value: '0' }),
    status: el(
      'select',
      {},
      el('option', { value: 'draft', text: 'Draft' }),
      el('option', { value: 'published', text: 'Published' }),
    ),
    featured: el('input', { type: 'checkbox' }),
    comments_enabled: el('input', { type: 'checkbox' }),
  };

  const label = (name, node, full = false) =>
    el('label', { class: full ? 'full' : '' }, name, node);

  Object.entries(fields).forEach(([k, v]) => {
    if (k === 'file') form.append(label('Upload cover image', v));
    else if (k === 'download_file')
      form.append(label('Upload downloadable file (optional)', v));
    else if (k === 'featured') form.append(label('Featured', v));
    else if (k === 'comments_enabled')
      form.append(label('Allow comments on this entry', v));
    else
      form.append(
        label(k.replaceAll('_', ' '), v, ['body', 'excerpt'].includes(k)),
      );
  });

  const listSearch = el('input', {
    type: 'search',
    placeholder: 'Search entries in this content type…',
  });

  const save = el('button', {
    type: 'submit',
    class: 'full',
    text: 'Save content item',
  });

  const cancel = el('button', {
    type: 'button',
    text: 'Clear form',
    onclick: () => reset(),
  });

  const status = el('p', { class: 'platform-status full' });
  form.append(save, cancel, status);

  const list = el('div', { class: 'platform-admin' });

  root.append(
    el(
      'div',
      { class: 'platform-controls' },
      el('label', {}, 'Content type', selector),
    ),
    form,
    el('h3', { text: 'Existing items' }),
    listSearch,
    list,
  );

  listSearch.addEventListener('input', () => {
    const q = listSearch.value.trim().toLowerCase();

    [...list.children].forEach((row) => {
      row.hidden = !row.textContent.toLowerCase().includes(q);
    });
  });

  let editing = null;

  function reset() {
    editing = null;
    form.reset();
    fields.sort_order.value = '0';
    fields.comments_enabled.checked = selector.value === 'journal';
    save.textContent = 'Save content item';
  }

  async function load() {
    list.replaceChildren(el('p', { text: 'Loading…' }));

    try {
      const { data, error } = await db
        .from('content_items')
        .select(
          'id,title,slug,category,excerpt,body,image_url,external_url,download_url,price_text,item_date,tags,sort_order,status,featured,metadata',
        )
        .eq('content_type', selector.value)
        .order('sort_order')
        .order('created_at', { ascending: false });

      if (error) throw error;

      list.replaceChildren();

      (data || []).forEach((row) => {
        const info = el(
          'div',
          {},
          el('strong', { text: row.title }),
          el('p', {
            text: `${row.status} · ${row.category || 'Uncategorised'}${row.featured ? ' · Featured' : ''}`,
          }),
        );

        const actions = el(
          'div',
          { class: 'admin-actions' },
          el('button', {
            type: 'button',
            text: 'Edit',
            onclick: () => edit(row),
          }),
          el('button', {
            type: 'button',
            text: row.status === 'published' ? 'Unpublish' : 'Publish',
            onclick: () =>
              change(row, {
                status: row.status === 'published' ? 'draft' : 'published',
              }),
          }),
          el('button', {
            type: 'button',
            class: 'danger',
            text: 'Delete',
            onclick: () => remove(row),
          }),
        );

        list.append(el('article', { class: 'admin-record' }, info, actions));
      });

      if (!data?.length)
        list.append(
          el('p', { text: 'No items in this content type yet.' }),
        );
    } catch (e) {
      list.replaceChildren(el('p', { text: e.message }));
    }
  }

  function edit(r) {
    editing = r.id;

    for (const [k, v] of Object.entries(fields)) {
      if (v.type === 'file') continue;

      if (k === 'featured') v.checked = !!r.featured;
      else if (k === 'tags') v.value = (r.tags || []).join(', ');
      else if (k === 'item_kind')
        v.value = r.metadata?.item_kind || 'other';
      else if (k === 'entry_format')
        v.value = r.metadata?.entry_format || 'article';
      else if (k === 'access_type')
        v.value = r.metadata?.access_type || 'free';
      else if (k === 'comments_enabled')
        v.checked = r.metadata?.comments_enabled !== false;
      else v.value = r[k] ?? '';
    }

    save.textContent = 'Update content item';
    status.textContent = 'Editing ' + r.title;

    window.scrollTo({ top: root.offsetTop, behavior: 'smooth' });
  }

  async function change(r, patch) {
    const { error } = await db
      .from('content_items')
      .update(patch)
      .eq('id', r.id);

    if (error) alert(error.message);
    else load();
  }

  async function remove(r) {
    if (!confirm(`Delete “${r.title}”? This cannot be undone.`)) return;

    const { error } = await db
      .from('content_items')
      .delete()
      .eq('id', r.id);

    if (error) alert(error.message);
    else load();
  }

  selector.addEventListener('change', () => {
    reset();
    load();
  });

  reset();

  fields.title.addEventListener('input', () => {
    if (!editing) fields.slug.value = slugify(fields.title.value);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    save.disabled = true;
    status.textContent = 'Saving…';

    try {
      let image = fields.image_url.value.trim();
      const file = fields.file.files[0];

      if (file) {
        if (!file.type.startsWith('image/'))
          throw new Error('Choose an image file.');

        const { file: optimized } = await prepareImageForUpload(file, {
          maxBytes: 8 * MB,
          label: 'Cover image',
        });

        const path = `content/${crypto.randomUUID()}-${optimized.name.replace(/[^a-z0-9.-]/gi, '-')}`;

        const up = await db.storage
          .from('portfolio-images')
          .upload(path, optimized, {
            upsert: false,
            contentType: optimized.type,
          });

        if (up.error) throw up.error;

        image = db.storage
          .from('portfolio-images')
          .getPublicUrl(path).data.publicUrl;
      }

      let download = fields.download_url.value.trim();
      const downloadFile = fields.download_file.files[0];

      if (downloadFile && fields.access_type.value === 'paid') {
        throw new Error(
          'For paid materials, use your external checkout/download platform. Direct uploads are publicly accessible.',
        );
      }

      if (downloadFile) {
        if (downloadFile.size > 20 * 1024 * 1024)
          throw new Error('Download files must be 20 MB or smaller.');

        const path = `downloads/${crypto.randomUUID()}-${downloadFile.name.replace(/[^a-z0-9.-]/gi, '-')}`;

        const up = await db.storage
          .from('site-downloads')
          .upload(path, downloadFile, {
            upsert: false,
            contentType:
              downloadFile.type || 'application/octet-stream',
          });

        if (up.error) throw up.error;

        download = db.storage
          .from('site-downloads')
          .getPublicUrl(path).data.publicUrl;
      }

      const row = {
        content_type: selector.value,
        title: fields.title.value.trim(),
        slug: slugify(fields.slug.value || fields.title.value),
        category: fields.category.value.trim(),
        excerpt: fields.excerpt.value.trim(),
        body: fields.body.value.trim(),
        image_url: image,
        external_url: fields.external_url.value.trim(),
        download_url: download,
        price_text: fields.price_text.value.trim(),
        item_date: fields.item_date.value || null,
        tags: fields.tags.value
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
        sort_order: Number(fields.sort_order.value) || 0,
        status: fields.status.value,
        featured: fields.featured.checked,
        metadata: {
          item_kind: fields.item_kind.value,
          entry_format: fields.entry_format.value,
          access_type: fields.access_type.value,
          comments_enabled: fields.comments_enabled.checked,
        },
      };

      if (editing) {
        const { error } = await db
          .from('content_items')
          .update(row)
          .eq('id', editing);

        if (error) throw error;
      } else {
        const { error } = await db.from('content_items').insert(row);
        if (error) throw error;
      }

      reset();
      status.textContent = 'Saved successfully.';
      await load();
    } catch (err) {
      status.textContent = err.message;
    }

    save.disabled = false;
  });

  load();
}

function moderationManager(table, rootSelector, mode) {
  const root = $(rootSelector);
  if (!root) return;

  async function load() {
    root.replaceChildren(el('p', { text: 'Loading…' }));

    const columns =
      mode === 'inquiries'
        ? 'id,name,email,organisation,project_type,description,budget,timeline,reference_urls,status,created_at'
        : 'id,name,message,status,created_at';

    const { data, error } = await db
      .from(table)
      .select(columns)
      .order('created_at', { ascending: false });

    if (error) {
      root.textContent = error.message;
      return;
    }

    root.replaceChildren();

    (data || []).forEach((r) => {
      const info = el(
        'div',
        {},
        el('strong', {
          text:
            mode === 'inquiries'
              ? `${r.name} — ${r.project_type || 'Project enquiry'}`
              : r.name,
        }),
        el('p', {
          text:
            mode === 'inquiries'
              ? `${r.email} · ${r.organisation} · ${r.description}`
              : r.message,
        }),
        el('small', {
          text: new Date(r.created_at).toLocaleString(),
        }),
      );

      const actions = el('div', { class: 'admin-actions' });

      const states =
        mode === 'inquiries'
          ? ['new', 'reviewed', 'in_progress', 'completed', 'archived']
          : ['pending', 'approved', 'rejected'];

      states.forEach((state) =>
        actions.append(
          el('button', {
            type: 'button',
            text: state.replaceAll('_', ' '),
            onclick: async () => {
              const { error } = await db
                .from(table)
                .update({ status: state })
                .eq('id', r.id);

              if (error) alert(error.message);
              else load();
            },
          }),
        ),
      );

      actions.append(
        el('button', {
          type: 'button',
          class: 'danger',
          text: 'Delete',
          onclick: async () => {
            if (confirm('Delete this submission?')) {
              const { error } = await db
                .from(table)
                .delete()
                .eq('id', r.id);

              if (error) alert(error.message);
              else load();
            }
          },
        }),
      );

      root.append(
        el('article', { class: 'admin-record' }, info, actions),
      );
    });

    if (!data?.length)
      root.append(el('p', { text: 'No submissions yet.' }));
  }

  load();
}

async function analytics() {
  const root = $('#platform-analytics');
  if (!root) return;

  root.replaceChildren();

  const filter = el(
    'select',
    {},
    ...['today', '7', '30', '90', 'custom'].map((v) =>
      el('option', {
        value: v,
        text: {
          today: 'Today',
          7: 'Last 7 days',
          30: 'Last 30 days',
          90: 'Last 90 days',
          custom: 'Custom range',
        }[v],
      }),
    ),
  );

  const from = el('input', { type: 'date' });
  const to = el('input', { type: 'date' });
  const run = el('button', {
    type: 'button',
    text: 'Apply dates',
  });
  const results = el('div');

  root.append(
    el('div', { class: 'platform-controls' }, filter, from, to, run),
    results,
  );

  function range() {
    const end = new Date();
    let start = new Date();

    if (filter.value === 'today') {
      start.setHours(0, 0, 0, 0);
    } else if (filter.value === 'custom') {
      if (from.value) start = new Date(`${from.value}T00:00:00`);
      if (to.value)
        end.setTime(
          new Date(`${to.value}T23:59:59.999`).getTime(),
        );
    } else {
      start.setDate(start.getDate() - Number(filter.value));
    }

    return { start, end };
  }

  async function load() {
    results.textContent = 'Loading Firebase analytics…';

    try {
      const snapshot = await getDocs(
        collection(firebaseDb, 'analyticsEvents'),
      );

      const { start, end } = range();

      const rows = snapshot.docs
        .map((document) => {
          const data = document.data();

          const date = data.created_at?.toDate
            ? data.created_at.toDate()
            : new Date(data.created_at);

          return { ...data, date };
        })
        .filter(
          (item) =>
            !Number.isNaN(item.date.getTime()) &&
            item.date >= start &&
            item.date <= end,
        );

      const count = (name) =>
        rows.filter((item) => item.event_name === name).length;

      const unique = new Set(
        rows.map((item) => item.session_id).filter(Boolean),
      ).size;

      const stats = [
        ['Tracked events', rows.length],
        ['Unique sessions', unique],
        ['Page views', count('page_view')],
        ['Journal views', count('journal_view')],
        ['Project inquiries', count('inquiry_submit')],
        ['Resource link clicks', count('resource_link_click')],
        ['Downloads', count('resource_download')],
        ['External clicks', count('external_click')],
      ];

      const grid = el(
        'div',
        { class: 'platform-stat-grid' },
        ...stats.map(([label, value]) =>
          el(
            'div',
            { class: 'platform-stat' },
            el('strong', { text: value.toLocaleString() }),
            el('span', { text: label }),
          ),
        ),
      );

      const pageCounts = Object.entries(
        rows
          .filter((item) =>
            ['page_view', 'journal_view'].includes(item.event_name),
          )
          .reduce((acc, item) => {
            const path = item.path || '/';
            acc[path] = (acc[path] || 0) + 1;
            return acc;
          }, {}),
      )
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10);

      const max = Math.max(
        1,
        ...pageCounts.map((item) => item[1]),
      );

      const top = el(
        'div',
        { class: 'platform-admin analytics-chart' },
        el('h3', { text: 'Most viewed pages' }),
        ...pageCounts.map(([path, number]) => {
          const track = el('div', {
            class: 'analytics-track',
          });

          track.append(
            el('span', {
              class: 'analytics-fill',
              style: `width:${Math.round((number / max) * 100)}%`,
            }),
          );

          return el(
            'div',
            { class: 'analytics-chart-row' },
            el('strong', { text: path }),
            el('span', { text: `${number} views` }),
            track,
          );
        }),
      );

      const daily = Object.entries(
        rows
          .filter((item) =>
            ['page_view', 'journal_view'].includes(item.event_name),
          )
          .reduce((acc, item) => {
            const day = item.date.toISOString().slice(0, 10);
            acc[day] = (acc[day] || 0) + 1;
            return acc;
          }, {}),
      ).sort((a, b) => a[0].localeCompare(b[0]));

      const dayMax = Math.max(
        1,
        ...daily.map((item) => item[1]),
      );

      const trend = el(
        'div',
        { class: 'platform-admin analytics-chart' },
        el('h3', { text: 'Page-view trend' }),
        ...daily.map(([day, number]) => {
          const track = el('div', {
            class: 'analytics-track',
          });

          track.append(
            el('span', {
              class: 'analytics-fill',
              style: `width:${Math.round((number / dayMax) * 100)}%`,
            }),
          );

          return el(
            'div',
            { class: 'analytics-chart-row' },
            el('strong', { text: day }),
            el('span', { text: String(number) }),
            track,
          );
        }),
      );

      const devices = Object.entries(
        rows
          .filter((item) => item.device)
          .reduce((acc, item) => {
            acc[item.device] = (acc[item.device] || 0) + 1;
            return acc;
          }, {}),
      );

      const deviceBox = el(
        'div',
        { class: 'platform-admin' },
        el('h3', { text: 'Devices' }),
        ...devices.map(([device, number]) =>
          el(
            'article',
            { class: 'admin-record' },
            el('strong', { text: device }),
            el('span', { text: number.toLocaleString() }),
          ),
        ),
      );

      const sources = Object.entries(
        rows
          .map((item) => item.referrer_host)
          .filter(Boolean)
          .reduce((acc, host) => {
            acc[host] = (acc[host] || 0) + 1;
            return acc;
          }, {}),
      )
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8);

      const sourceBox = el(
        'div',
        { class: 'platform-admin' },
        el('h3', { text: 'Referring websites' }),
        ...sources.map(([host, number]) =>
          el(
            'article',
            { class: 'admin-record' },
            el('strong', { text: host }),
            el('span', { text: number.toLocaleString() }),
          ),
        ),
      );

      const downloads = Object.entries(
        rows
          .filter(
            (item) =>
              item.event_name === 'resource_download' &&
              item.label,
          )
          .reduce((acc, item) => {
            acc[item.label] = (acc[item.label] || 0) + 1;
            return acc;
          }, {}),
      )
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8);

      const rankings = el(
        'div',
        { class: 'platform-admin' },
        el('h3', { text: 'Most downloaded resources' }),
        ...downloads.map(([name, number]) =>
          el(
            'article',
            { class: 'admin-record' },
            el('strong', { text: name }),
            el('span', { text: number.toLocaleString() }),
          ),
        ),
      );

      results.replaceChildren(
        grid,
        top,
        trend,
        rankings,
        deviceBox,
        sourceBox,
      );
    } catch (error) {
      results.textContent =
        `Could not load Firebase analytics: ${error.message}`;
    }
  }

  filter.addEventListener('change', () => {
    const custom = filter.value === 'custom';
    from.hidden = !custom;
    to.hidden = !custom;
  });

  from.hidden = true;
  to.hidden = true;

  run.addEventListener('click', load);
  load();
}

let lastOverviewAt = 0;

async function overview() {
  const root = $('#platform-overview');
  if (!root) return;

  lastOverviewAt = Date.now();

  const queries = [
    [
      'Projects',
      db
        .from('portfolio_projects')
        .select('id', { count: 'exact', head: true }),
    ],
    [
      'Resources',
      db
        .from('content_items')
        .select('id', { count: 'exact', head: true })
        .eq('content_type', 'resource')
        .eq('status', 'published'),
    ],
    [
      'Collections',
      db
        .from('content_items')
        .select('id', { count: 'exact', head: true })
        .eq('content_type', 'collection')
        .eq('status', 'published'),
    ],
    [
      'Pending feedback',
      db
        .from('public_feedback')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending'),
    ],
    [
      'New inquiries',
      db
        .from('project_inquiries')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'new'),
    ],
  ];

  const results = await Promise.all(
    queries.map(async ([name, q]) => [name, await q]),
  );

  const cards = results.map(([name, r]) =>
    el(
      'div',
      { class: 'platform-stat' },
      el('strong', { text: r.count ?? '—' }),
      el('span', { text: name }),
    ),
  );

  root.replaceChildren(
    el('div', { class: 'platform-stat-grid' }, ...cards),
  );
}

// Existing admin authentication controls the page;
// load only after a valid session exists.
let initialized = false;

function waitForFirebaseUser() {
  return new Promise((resolve) => {
    const unsubscribe = onAuthStateChanged(firebaseAuth, (user) => {
      unsubscribe();
      resolve(user);
    });
  });
}

async function init() {
  const {
    data: { session },
  } = await db.auth.getSession();

  if (!session || initialized) return;

  const firebaseUser = await waitForFirebaseUser();

  if (
    !firebaseUser ||
    !firebaseUser.emailVerified ||
    firebaseUser.email?.toLowerCase() !==
      'inoblechibueze@gmail.com' ||
    initialized
  ) {
    return;
  }

  initialized = true;

  const { data: privateSetting } = await db
    .from('admin_settings')
    .select('value')
    .eq('key', 'inquiry_notification_email')
    .maybeSingle();

  const emailInput = $('#private-inquiry-email');

  if (emailInput)
    emailInput.value = privateSetting?.value || '';

  $('#save-private-inquiry-email')?.addEventListener(
    'click',
    async () => {
      const status = $('#private-email-status');

      const { error } = await db
        .from('admin_settings')
        .upsert(
          {
            key: 'inquiry_notification_email',
            value: emailInput.value.trim(),
          },
          { onConflict: 'key' },
        );

      status.textContent = error
        ? error.message
        : 'Private notification email saved.';
    },
  );

  overview();
  contentManager();

  moderationManager(
    'project_inquiries',
    '#platform-inquiries',
    'inquiries',
  );

  moderationManager(
    'public_feedback',
    '#platform-feedback',
    'feedback',
  );

  analytics();
}

init();

window.addEventListener('admin-auth-ready', (event) => {
  if (event.detail?.signedIn) init();
  else initialized = false;
});

db.auth.onAuthStateChange((_event, session) => {
  if (session) init();
  else initialized = false;
});

document
  .querySelectorAll('.admin-tabs button[data-tab]')
  .forEach((button) =>
    button.addEventListener('click', () => {
      if (
        [
          'overview',
          'content',
          'inquiries',
          'feedback',
          'analytics',
        ].includes(button.dataset.tab)
      ) {
        if (
          button.dataset.tab === 'overview' &&
          Date.now() - lastOverviewAt > 30_000
        ) {
          overview();
        }

        init();
      }
    }),
  );
