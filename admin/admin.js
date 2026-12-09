import { supabase } from '../js/lib/supabase.js';
import { prepareImageForUpload, MB } from '../js/lib/image-optimizer.js';

const BUCKET = 'portfolio-images';
const $ = (selector) => document.querySelector(selector);

// ---------- helpers ----------
function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([key, value]) => {
    if (value === undefined || value === null || value === false) return;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  });
  children.flat().forEach((child) => {
    if (child !== null && child !== undefined) node.append(child);
  });
  return node;
}
const must = ({ error }) => {
  if (error) throw error;
};
function showMessage(node, message, isError = false) {
  node.textContent = message;
  node.classList.toggle('error', isError);
}
const slugify = (text) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

// A starter library shown as checkboxes when assigning tools to an expertise.
// Existing tools saved in Supabase are also shown, including custom tool names.
const EXPERTISE_TOOL_LIBRARY = [
  'Adobe Photoshop',
  'Adobe Illustrator',
  'Adobe InDesign',
  'Adobe Premiere Pro',
  'Adobe After Effects',
  'Adobe Audition',
  'Adobe Express',
  'Adobe Firefly',
  'CorelDRAW',
  'Canva',
  'Figma',
  'FigJam',
  'Framer',
  'Sketch',
  'Blender',
  'Cinema 4D',
  'DaVinci Resolve',
  'CapCut',
  'Alight Motion',
  'Lottie',
  'HTML',
  'CSS',
  'JavaScript',
  'TypeScript',
  'React',
  'Next.js',
  'Tailwind CSS',
  'Node.js',
  'WordPress',
  'Webflow',
  'Supabase',
  'Git',
  'GitHub',
  'VS Code',
  'ChatGPT',
  'Midjourney',
  'DALL·E',
  'Leonardo AI',
  'Ideogram',
  'Google Ads',
  'Meta Ads Manager',
];

// Every image goes through the shared optimiser (resize, WebP, size check) before it is uploaded.
// SVG, animated images and non-image files pass through unchanged.
const IMAGE_UPLOAD_LIMIT = 5 * MB;

async function uploadFile(rawFile, prefix = '', imageOptions = {}) {
  const { file } = await prepareImageForUpload(rawFile, {
    maxBytes: IMAGE_UPLOAD_LIMIT,
    ...imageOptions,
  });
  const safeName = file.name.toLowerCase().replace(/[^a-z0-9.-]+/g, '-');
  const path = `${prefix}${crypto.randomUUID()}-${safeName}`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { cacheControl: '31536000', upsert: false, contentType: file.type });
  if (error) throw error;
  return { path, url: supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl };
}

async function uploadToBucket(rawFile, bucket) {
  if (!rawFile) return '';
  const { file } = await prepareImageForUpload(rawFile, { maxBytes: IMAGE_UPLOAD_LIMIT });
  const safeName = file.name.toLowerCase().replace(/[^a-z0-9.-]+/g, '-');
  const path = `${crypto.randomUUID()}-${safeName}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: '31536000',
    upsert: false,
    contentType: file.type,
  });
  if (error) throw error;
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

// ---------- state ----------
let categories = [];
let projects = [];

const loginPanel = $('#login-panel');
const workspace = $('#workspace');
function setSignedIn(isSignedIn) {
  loginPanel.hidden = isSignedIn;
  workspace.hidden = !isSignedIn;
  window.dispatchEvent(new CustomEvent('admin-auth-ready', { detail: { signedIn: isSignedIn } }));
}

// ---------- tabs ----------
document.querySelectorAll('.admin-tabs button').forEach((button) => {
  button.addEventListener('click', () => {
    document
      .querySelectorAll('.admin-tabs button')
      .forEach((b) => b.classList.toggle('active', b === button));
    document.querySelectorAll('.admin-tab').forEach((tab) => {
      tab.hidden = tab.id !== `tab-${button.dataset.tab}`;
    });
  });
});

// ---------- generic add / edit / reorder / delete list ----------
function makeCrud({
  root,
  table,
  eyebrow,
  noun,
  fields,
  filter = {},
  defaults = {},
  summary,
  beforeInsert,
  beforeDelete,
  onChange,
  extraColumns = [],
}) {
  let rows = [];
  let editing = null;
  let selectedExpertiseTools = new Set();
  // Only the columns this list renders, edits and saves (plus any `extraColumns` a table needs).
  const selectColumns = [
    ...new Set([
      'id',
      'sort_order',
      ...fields.filter((f) => f.type !== 'tool-picker').map((f) => f.name),
      ...extraColumns,
    ]),
  ].join(',');

  const form = h('form', { class: 'admin-form' });
  const controls = {};
  fields.forEach((field) => {
    let control;
    if (field.type === 'textarea')
      control = h('textarea', {
        rows: field.rows || 3,
        maxlength: field.maxlength,
        placeholder: field.placeholder,
      });
    else if (field.type === 'select')
      control = h(
        'select',
        {},
        field.options.map(([value, label]) => h('option', { value, text: label })),
      );
    else if (field.type === 'checkbox') control = h('input', { type: 'checkbox' });
    else if (field.type === 'file')
      control = h('input', { type: 'file', accept: field.accept || 'image/*' });
    else if (field.type === 'tool-picker') {
      control = h('div', { class: 'expertise-tool-picker' });
      const pickerList = h('div', {
        class: 'expertise-tool-options',
        role: 'group',
        'aria-label': 'Select tools for this expertise',
      });
      const customInput = h('input', {
        type: 'text',
        class: 'expertise-tool-custom-input',
        placeholder: 'Add another tool (e.g. DaVinci Resolve)',
        maxlength: 70,
      });
      const addCustom = h('button', {
        type: 'button',
        class: 'button button-outline expertise-tool-add',
        text: 'Add tool',
      });
      const customRow = h('div', { class: 'expertise-tool-custom' }, customInput, addCustom);
      const selectedCount = h('p', { class: 'expertise-tool-count', text: '0 tools selected' });
      const renderOptions = () => {
        const names = [...new Set([...EXPERTISE_TOOL_LIBRARY, ...selectedExpertiseTools])].sort(
          (a, b) => a.localeCompare(b),
        );
        pickerList.replaceChildren(
          ...names.map((name) => {
            const checkbox = h('input', { type: 'checkbox', value: name });
            checkbox.checked = selectedExpertiseTools.has(name);
            checkbox.addEventListener('change', () => {
              if (checkbox.checked) selectedExpertiseTools.add(name);
              else selectedExpertiseTools.delete(name);
              selectedCount.textContent = `${selectedExpertiseTools.size} tool${selectedExpertiseTools.size === 1 ? '' : 's'} selected`;
            });
            return h(
              'label',
              { class: 'expertise-tool-option' },
              checkbox,
              h('span', { text: name }),
            );
          }),
        );
        selectedCount.textContent = `${selectedExpertiseTools.size} tool${selectedExpertiseTools.size === 1 ? '' : 's'} selected`;
      };
      addCustom.addEventListener('click', () => {
        const names = customInput.value
          .split(/[\n,;]/)
          .map((value) => value.trim())
          .filter(Boolean);
        if (!names.length) return;
        names.forEach((name) => selectedExpertiseTools.add(name));
        customInput.value = '';
        renderOptions();
      });
      customInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          addCustom.click();
        }
      });
      control.append(
        h('p', {
          class: 'expertise-tool-help',
          text: 'Tick every tool you use for this expertise. You can add your own tools below, then save everything together.',
        }),
        pickerList,
        customRow,
        selectedCount,
      );
      control.renderOptions = renderOptions;
    } else
      control = h('input', {
        type: field.type === 'url' ? 'url' : 'text',
        maxlength: field.maxlength,
        placeholder: field.placeholder,
      });
    if (field.required) control.required = true;
    controls[field.name] = control;
    form.append(
      h(
        'label',
        {},
        field.label,
        field.hint ? h('span', { class: 'field-hint', text: field.hint }) : null,
        control,
      ),
    );
  });
  const submit = h('button', { class: 'button button-dark', type: 'submit', text: `Add ${noun}` });
  const cancel = h('button', {
    class: 'crud-cancel',
    type: 'button',
    hidden: true,
    text: 'Cancel',
    onclick: () => resetForm(),
  });
  const message = h('p', { class: 'form-message', role: 'status' });
  form.append(h('div', { class: 'crud-form-actions' }, submit, cancel), message);

  const formTitle = h('h2', { text: `Add a ${noun}` });
  const list = h('div', { class: 'admin-project-list' });
  root.replaceChildren(
    h(
      'div',
      { class: 'admin-columns' },
      h(
        'section',
        { class: 'admin-panel' },
        h('p', { class: 'eyebrow', text: eyebrow }),
        formTitle,
        form,
      ),
      h(
        'section',
        { class: 'admin-panel' },
        h('p', { class: 'eyebrow', text: 'YOUR CONTENT' }),
        h('h2', { text: `Existing ${noun}s` }),
        list,
      ),
    ),
  );

  async function syncExpertiseTools(previousTitle, nextTitle) {
    const selected = [...selectedExpertiseTools];
    const categoriesToRead = [...new Set([previousTitle, nextTitle].filter(Boolean))];
    let existing = [];
    if (categoriesToRead.length) {
      const { data, error } = await supabase
        .from('tools')
        .select('id,name,skill_category')
        .in('skill_category', categoriesToRead);
      if (error) throw error;
      existing = data || [];
    }
    const selectedKeys = new Set(selected.map((name) => name.trim().toLowerCase()));
    const kept = new Set();
    const removeIds = [];
    for (const row of existing) {
      const key = row.name.trim().toLowerCase();
      if (!selectedKeys.has(key) || kept.has(key)) removeIds.push(row.id);
      else kept.add(key);
    }
    if (removeIds.length) {
      const { error } = await supabase.from('tools').delete().in('id', removeIds);
      if (error) throw error;
    }
    for (const row of existing) {
      const key = row.name.trim().toLowerCase();
      if (
        selectedKeys.has(key) &&
        kept.has(key) &&
        !removeIds.includes(row.id) &&
        row.skill_category !== nextTitle
      ) {
        const { error } = await supabase
          .from('tools')
          .update({ skill_category: nextTitle })
          .eq('id', row.id);
        if (error) throw error;
      }
    }
    const missing = selected.filter((name) => !kept.has(name.trim().toLowerCase()));
    if (missing.length) {
      const { error } = await supabase.from('tools').insert(
        missing.map((name, index) => ({
          name,
          skill_category: nextTitle,
          sort_order: index + 1,
          is_visible: true,
        })),
      );
      if (error) throw error;
    }
  }

  function resetForm() {
    editing = null;
    form.reset();
    fields.forEach((f) => {
      if (f.type === 'select') controls[f.name].selectedIndex = 0;
      if (f.type === 'checkbox') controls[f.name].checked = f.defaultChecked ?? false;
      if (f.type === 'file') controls[f.name].value = '';
    });
    if (fields.some((f) => f.type === 'tool-picker')) {
      selectedExpertiseTools = new Set();
      controls.tools.renderOptions();
    }
    formTitle.textContent = `Add a ${noun}`;
    submit.textContent = `Add ${noun}`;
    cancel.hidden = true;
  }

  resetForm();

  async function startEdit(row) {
    editing = row;
    fields.forEach((f) => {
      if (f.type === 'checkbox') controls[f.name].checked = Boolean(row[f.name]);
      else if (f.type !== 'file' && f.type !== 'tool-picker')
        controls[f.name].value =
          f.type === 'tags' ? (row[f.name] || []).join(', ') : (row[f.name] ?? '');
    });
    if (fields.some((f) => f.type === 'tool-picker')) {
      submit.disabled = true;
      showMessage(message, 'Loading tools for this expertise…');
      const { data, error } = await supabase
        .from('tools')
        .select('name')
        .eq('skill_category', row.title)
        .order('sort_order', { ascending: true });
      if (error) {
        submit.disabled = false;
        showMessage(message, `Could not load assigned tools: ${error.message}`, true);
        return;
      }
      selectedExpertiseTools = new Set((data || []).map((tool) => tool.name));
      controls.tools.renderOptions();
      submit.disabled = false;
    }
    formTitle.textContent = `Edit ${noun}`;
    submit.textContent = 'Save changes';
    cancel.hidden = false;
    showMessage(message, '');
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  async function load() {
    let query = supabase.from(table).select(selectColumns).order('sort_order', { ascending: true });
    Object.entries(filter).forEach(([key, value]) => {
      query = query.eq(key, value);
    });
    const { data, error } = await query;
    if (error) {
      list.textContent = `Could not load: ${error.message}`;
      return;
    }
    rows = data;
    render();
    if (onChange) onChange(rows);
  }

  async function move(index, direction) {
    const target = index + direction;
    if (target < 0 || target >= rows.length) return;
    const reordered = [...rows];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    try {
      await Promise.all(
        reordered.map((row, i) =>
          row.sort_order === i + 1
            ? null
            : supabase
                .from(table)
                .update({ sort_order: i + 1 })
                .eq('id', row.id)
                .then(must),
        ),
      );
      await load();
    } catch (error) {
      alert(error.message);
    }
  }

  function render() {
    list.replaceChildren();
    if (!rows.length) {
      list.append(
        h('p', {
          class: 'admin-muted',
          text: `No ${noun}s yet. Add your first one using the form.`,
        }),
      );
      return;
    }
    rows.forEach((row, index) => {
      const [title, sub] = summary(row);
      list.append(
        h(
          'article',
          { class: 'crud-row' },
          h(
            'div',
            {},
            h('strong', { text: title }),
            sub ? h('small', { text: sub }) : null,
            h('small', { text: row.is_visible === false ? 'HIDDEN' : 'VISIBLE' }),
          ),
          h(
            'div',
            { class: 'crud-actions' },
            h('button', {
              type: 'button',
              text: '↑',
              title: 'Move up',
              'aria-label': 'Move up',
              disabled: index === 0,
              onclick: () => move(index, -1),
            }),
            h('button', {
              type: 'button',
              text: '↓',
              title: 'Move down',
              'aria-label': 'Move down',
              disabled: index === rows.length - 1,
              onclick: () => move(index, 1),
            }),
            ...(fields.some((f) => f.name === 'is_visible')
              ? [
                  h('button', {
                    type: 'button',
                    text: row.is_visible === false ? 'Show' : 'Hide',
                    onclick: async () => {
                      try {
                        must(
                          await supabase
                            .from(table)
                            .update({ is_visible: row.is_visible === false })
                            .eq('id', row.id),
                        );
                        await load();
                      } catch (error) {
                        alert(error.message);
                      }
                    },
                  }),
                ]
              : []),
            h('button', { type: 'button', text: 'Edit', onclick: () => startEdit(row) }),
            h('button', {
              type: 'button',
              class: 'danger',
              text: 'Delete',
              onclick: async () => {
                if (!confirm(`Delete "${title}"?`)) return;
                try {
                  if (beforeDelete) await beforeDelete(row);
                  must(await supabase.from(table).delete().eq('id', row.id));
                  if (editing && editing.id === row.id) resetForm();
                  await load();
                } catch (error) {
                  alert(error.message);
                }
              },
            }),
          ),
        ),
      );
    });
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    submit.disabled = true;
    const values = {};
    fields.forEach((f) => {
      if (f.type === 'tool-picker') return;
      if (f.type === 'checkbox') values[f.name] = controls[f.name].checked;
      else if (f.type === 'file') values[f.name] = editing?.[f.name] || null;
      else if (f.type === 'tags')
        values[f.name] = controls[f.name].value
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean);
      else values[f.name] = controls[f.name].value.trim();
    });
    try {
      for (const f of fields.filter((x) => x.type === 'url')) {
        try {
          const parsed = new URL(values[f.name]);
          if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error();
        } catch {
          throw new Error(`Please enter a valid https:// or http:// link for ${f.label}.`);
        }
      }
      for (const f of fields.filter((x) => x.type === 'file')) {
        const file = controls[f.name].files[0];
        if (file) values[f.name] = await uploadToBucket(file, f.bucket);
      }
      const previousTitle = editing?.title || '';
      if (editing) {
        must(await supabase.from(table).update(values).eq('id', editing.id));
      } else {
        const nextOrder = rows.reduce((max, r) => Math.max(max, r.sort_order || 0), 0) + 1;
        let record = { is_visible: true, ...defaults, ...filter, ...values, sort_order: nextOrder };
        if (beforeInsert) record = await beforeInsert(record, rows);
        must(await supabase.from(table).insert(record));
      }
      if (fields.some((f) => f.type === 'tool-picker'))
        await syncExpertiseTools(previousTitle, values.title);
      showMessage(message, editing ? 'Expertise and tools saved.' : 'Expertise and tools added.');
      resetForm();
      await load();
    } catch (error) {
      showMessage(message, error.message, true);
    }
    submit.disabled = false;
  });

  return { load, render };
}

// ---------- categories ----------
function fillCategorySelects() {
  const options = categories.map((c) => [c.slug, c.name]);
  const fill = (select, list, keep) => {
    const previous = keep ? select.value : '';
    select.replaceChildren(...list.map(([value, label]) => h('option', { value, text: label })));
    if (previous && list.some(([value]) => value === previous)) select.value = previous;
  };
  fill($('#project-category'), options, true);
  fill($('#project-edit-form select[name=category]'), options, true);
  fill($('#work-filter'), [['all', 'All categories'], ...options], true);
}

const categoryCrud = makeCrud({
  root: $('#crud-categories'),
  table: 'categories',
  eyebrow: 'NEW CATEGORY',
  noun: 'category',
  extraColumns: ['slug', 'design_settings'],
  fields: [
    { name: 'name', label: 'Name', required: true, maxlength: 40, placeholder: 'e.g. Packaging' },
    {
      name: 'blurb',
      label: 'Short description',
      type: 'textarea',
      rows: 3,
      maxlength: 200,
      placeholder: 'One line shown at the top of the category page.',
    },
    {
      name: 'fit',
      label: 'How pieces are displayed',
      type: 'select',
      options: [
        ['cover', 'Natural shape — flyers, posters, mockups'],
        ['contain', 'Light square tiles — logos, lettering, marks'],
      ],
    },
  ],
  summary: (row) => [
    row.name,
    `${row.fit === 'contain' ? 'SQUARE TILES' : 'NATURAL SHAPE'} · ${projects.filter((p) => p.category === row.slug).length} PIECES`,
  ],
  beforeInsert: async (record, rows) => {
    let slug = slugify(record.name);
    if (!slug) throw new Error('Please use letters or numbers in the name.');
    const taken = new Set(rows.map((r) => r.slug));
    const base = slug;
    for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;
    return { ...record, slug };
  },
  beforeDelete: async (row) => {
    const { count, error } = await supabase
      .from('portfolio_projects')
      .select('id', { count: 'exact', head: true })
      .eq('category', row.slug);
    if (error) throw error;
    if (count > 0)
      throw new Error(
        `"${row.name}" still has ${count} piece${count === 1 ? '' : 's'} in it. Move or delete them first (Work tab).`,
      );
  },
  onChange: (rows) => {
    categories = rows;
    fillCategorySelects();
    renderProjects();
  },
});

// ---------- experience & skills ----------
const experienceCrud = makeCrud({
  root: $('#crud-experience'),
  table: 'experience',
  eyebrow: 'NEW ROLE',
  noun: 'role',
  fields: [
    {
      name: 'company',
      label: 'Company / client',
      required: true,
      maxlength: 80,
      placeholder: 'e.g. Crestwood Estate',
    },
    { name: 'role', label: 'Your title', maxlength: 100, placeholder: 'e.g. Graphic Designer' },
    { name: 'period_label', label: 'Dates', maxlength: 40, placeholder: 'e.g. 2025 – Present' },
    {
      name: 'description',
      label: 'What you did',
      type: 'textarea',
      rows: 5,
      maxlength: 700,
      hint: 'One bullet point per line.',
    },
    {
      name: 'tag',
      label: 'Location (right side)',
      maxlength: 30,
      placeholder: 'e.g. Rivers, Nigeria',
    },
  ],
  summary: (row) => [row.company, [row.role, row.period_label].filter(Boolean).join(' · ')],
});

const capabilityCrud = makeCrud({
  root: $('#crud-capabilities'),
  table: 'skills',
  eyebrow: 'CAPABILITIES',
  noun: 'capability',
  filter: { kind: 'capability' },
  fields: [
    {
      name: 'title',
      label: 'Capability',
      required: true,
      maxlength: 80,
      placeholder: 'e.g. Motion graphics',
    },
    { name: 'description', label: 'One-line description', maxlength: 140 },
    { name: 'tools', label: 'Tools for this expertise', type: 'tool-picker' },
    { name: 'is_visible', label: 'Show in blue ticker', type: 'checkbox', defaultChecked: true },
  ],
  summary: (row) => [row.title, row.description],
});

// ---------- new showcase content ----------
const websitesCrud = makeCrud({
  root: $('#crud-websites'),
  table: 'websites',
  eyebrow: 'WEB PROJECT',
  noun: 'website',
  fields: [
    { name: 'title', label: 'Website title', required: true, maxlength: 100 },
    { name: 'description', label: 'Short description', type: 'textarea', rows: 3, maxlength: 500 },
    {
      name: 'url',
      label: 'Live website URL',
      type: 'url',
      required: true,
      placeholder: 'https://example.com',
    },
    {
      name: 'image_url',
      label: 'Screenshot',
      type: 'file',
      bucket: 'website-images',
      accept: 'image/png,image/jpeg,image/webp',
    },
    {
      name: 'tech_tags',
      label: 'Tech tags (comma separated)',
      type: 'tags',
      placeholder: 'HTML, CSS, JavaScript, Supabase',
    },
    { name: 'is_featured', label: 'Featured website', type: 'checkbox' },
    { name: 'is_visible', label: 'Visible on website', type: 'checkbox', defaultChecked: true },
  ],
  summary: (row) => [row.title, row.url],
});

const productsCrud = makeCrud({
  root: $('#crud-products'),
  table: 'products',
  eyebrow: 'SHOP PRODUCT',
  noun: 'product',
  fields: [
    { name: 'title', label: 'Product title', required: true, maxlength: 100 },
    { name: 'description', label: 'Description', type: 'textarea', rows: 3, maxlength: 500 },
    {
      name: 'cover_url',
      label: 'Cover image',
      type: 'file',
      bucket: 'product-images',
      accept: 'image/png,image/jpeg,image/webp',
    },
    {
      name: 'product_type',
      label: 'Product type',
      type: 'select',
      options: [
        ['book', 'Book'],
        ['material', 'Material'],
      ],
    },
    { name: 'price_text', label: 'Optional price text', maxlength: 40, placeholder: '₦5,000' },
    {
      name: 'buy_url',
      label: 'Buy URL',
      type: 'url',
      required: true,
      placeholder: 'https://selar.com/...',
    },
    { name: 'is_visible', label: 'Visible on website', type: 'checkbox', defaultChecked: true },
  ],
  summary: (row) => [row.title, `${row.product_type || ''} · ${row.price_text || 'No price'}`],
});
const tutorialsCrud = makeCrud({
  root: $('#crud-tutorials'),
  table: 'tutorials',
  eyebrow: 'TUTORIAL LINK',
  noun: 'tutorial',
  fields: [
    { name: 'title', label: 'Tutorial title', required: true, maxlength: 100 },
    { name: 'description', label: 'Description', type: 'textarea', rows: 3, maxlength: 500 },
    {
      name: 'video_url',
      label: 'Video URL',
      type: 'url',
      required: true,
      placeholder: 'https://youtube.com/watch?v=...',
    },
    {
      name: 'thumbnail_url',
      label: 'Optional thumbnail image',
      type: 'file',
      bucket: 'tutorial-thumbnails',
      accept: 'image/png,image/jpeg,image/webp',
    },
    {
      name: 'category',
      label: 'Category / tag',
      maxlength: 60,
      placeholder: 'Branding, Photoshop, Web design...',
    },
    { name: 'is_visible', label: 'Visible on website', type: 'checkbox', defaultChecked: true },
  ],
  summary: (row) => [row.title, row.category || row.video_url],
});

// ---------- work (pieces) ----------
const projectList = $('#project-list');
const projectForm = $('#project-form');
const projectMessage = $('#project-message');
const categoryName = (slug) => categories.find((c) => c.slug === slug)?.name || slug;

const assetDialog = $('#project-assets-dialog');
const assetGroupsList = $('#project-asset-groups');
const assetGroupForm = $('#asset-group-form');
const assetGroupMessage = $('#asset-group-message');
let assetProject = null;
async function loadProjectAssetGroups() {
  assetGroupsList.replaceChildren();
  const { data: groups, error } = await supabase
    .from('portfolio_asset_groups')
    .select('id,title,sort_order')
    .eq('project_id', assetProject.id)
    .order('sort_order')
    .order('created_at');
  if (error) {
    assetGroupsList.textContent = error.message;
    return;
  }
  if (!groups.length)
    assetGroupsList.append(
      h('p', { class: 'admin-muted', text: 'No groups yet. Add your first group above.' }),
    );
  // One query for the images of every group, instead of one query per group.
  const assetsByGroup = new Map();
  if (groups.length) {
    const { data: allAssets, error: assetsError } = await supabase
      .from('portfolio_assets')
      .select('id,group_id,title,image_url,image_path,sort_order')
      .in(
        'group_id',
        groups.map((group) => group.id),
      )
      .order('sort_order')
      .order('created_at');
    if (assetsError) {
      assetGroupsList.textContent = assetsError.message;
      return;
    }
    (allAssets || []).forEach((asset) => {
      if (!assetsByGroup.has(asset.group_id)) assetsByGroup.set(asset.group_id, []);
      assetsByGroup.get(asset.group_id).push(asset);
    });
  }
  for (const group of groups) {
    const assets = assetsByGroup.get(group.id) || [];
    const groupIndex = groups.findIndex((item) => item.id === group.id);
    const heading = h(
      'div',
      { class: 'project-asset-group-heading' },
      h('strong', { text: group.title }),
      h(
        'div',
        { class: 'project-asset-group-actions' },
        h('button', {
          type: 'button',
          text: 'Rename',
          onclick: async () => {
            const title = prompt('Group name', group.title);
            if (!title || !title.trim()) return;
            const { error } = await supabase
              .from('portfolio_asset_groups')
              .update({ title: title.trim() })
              .eq('id', group.id);
            if (error) alert(error.message);
            else loadProjectAssetGroups();
          },
        }),
        h('button', {
          type: 'button',
          text: '↑',
          title: 'Move group up',
          disabled: groupIndex === 0,
          onclick: async () => {
            const other = groups[groupIndex - 1];
            const { error } = await supabase
              .from('portfolio_asset_groups')
              .update({ sort_order: other.sort_order ?? groupIndex })
              .eq('id', group.id);
            if (error) alert(error.message);
            else {
              await supabase
                .from('portfolio_asset_groups')
                .update({ sort_order: group.sort_order ?? groupIndex - 1 })
                .eq('id', other.id);
              loadProjectAssetGroups();
            }
          },
        }),
        h('button', {
          type: 'button',
          text: '↓',
          title: 'Move group down',
          disabled: groupIndex === groups.length - 1,
          onclick: async () => {
            const other = groups[groupIndex + 1];
            const { error } = await supabase
              .from('portfolio_asset_groups')
              .update({ sort_order: other.sort_order ?? groupIndex + 1 })
              .eq('id', group.id);
            if (error) alert(error.message);
            else {
              await supabase
                .from('portfolio_asset_groups')
                .update({ sort_order: group.sort_order ?? groupIndex })
                .eq('id', other.id);
              loadProjectAssetGroups();
            }
          },
        }),
        h('button', {
          type: 'button',
          text: 'Delete group',
          onclick: async () => {
            if (!confirm('Delete this group and all its images?')) return;
            const { error } = await supabase
              .from('portfolio_asset_groups')
              .delete()
              .eq('id', group.id);
            if (error) alert(error.message);
            else loadProjectAssetGroups();
          },
        }),
      ),
    );
    const cards = h('div', { class: 'project-asset-admin-grid' });
    (assets || []).forEach((asset, assetIndex) =>
      cards.append(
        h(
          'article',
          { class: 'project-asset-admin-card' },
          h('img', { src: asset.image_url, alt: asset.title || group.title }),
          h(
            'div',
            {},
            h('small', { text: asset.title || 'Untitled image' }),
            h(
              'div',
              { class: 'project-asset-card-actions' },
              h('button', {
                type: 'button',
                text: '↑',
                title: 'Move image up',
                disabled: assetIndex === 0,
                onclick: async () => {
                  const other = assets[assetIndex - 1];
                  const { error } = await supabase
                    .from('portfolio_assets')
                    .update({ sort_order: other.sort_order ?? assetIndex })
                    .eq('id', asset.id);
                  if (error) alert(error.message);
                  else {
                    await supabase
                      .from('portfolio_assets')
                      .update({ sort_order: asset.sort_order ?? assetIndex - 1 })
                      .eq('id', other.id);
                    loadProjectAssetGroups();
                  }
                },
              }),
              h('button', {
                type: 'button',
                text: '↓',
                title: 'Move image down',
                disabled: assetIndex === assets.length - 1,
                onclick: async () => {
                  const other = assets[assetIndex + 1];
                  const { error } = await supabase
                    .from('portfolio_assets')
                    .update({ sort_order: other.sort_order ?? assetIndex + 1 })
                    .eq('id', asset.id);
                  if (error) alert(error.message);
                  else {
                    await supabase
                      .from('portfolio_assets')
                      .update({ sort_order: asset.sort_order ?? assetIndex })
                      .eq('id', other.id);
                    loadProjectAssetGroups();
                  }
                },
              }),
              h('button', {
                type: 'button',
                text: 'Remove image',
                onclick: async () => {
                  if (!confirm('Remove this image?')) return;
                  const { error } = await supabase
                    .from('portfolio_assets')
                    .delete()
                    .eq('id', asset.id);
                  if (error) alert(error.message);
                  else {
                    if (asset.image_path)
                      await supabase.storage.from(BUCKET).remove([asset.image_path]);
                    loadProjectAssetGroups();
                  }
                },
              }),
            ),
          ),
        ),
      ),
    );
    const addMore = h(
      'label',
      { class: 'project-asset-add' },
      'Add more images',
      h('input', {
        type: 'file',
        accept: 'image/png,image/jpeg,image/webp',
        multiple: true,
        onchange: async (event) => {
          const files = [...event.target.files];
          if (!files.length) return;
          event.target.disabled = true;
          try {
            for (const file of files) {
              if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
                throw new Error(file.name + ' must be a JPG, PNG or WebP image.');
              const uploaded = await uploadFile(file, 'project-assets/');
              const { error } = await supabase.from('portfolio_assets').insert({
                group_id: group.id,
                title: file.name.replace(/\.[^.]+$/, ''),
                image_url: uploaded.url,
                image_path: uploaded.path,
                sort_order: (assets || []).length,
              });
              if (error) {
                await supabase.storage.from(BUCKET).remove([uploaded.path]);
                throw error;
              }
            }
            loadProjectAssetGroups();
          } catch (error) {
            alert(error.message);
          } finally {
            event.target.disabled = false;
            event.target.value = '';
          }
        },
      }),
    );
    assetGroupsList.append(
      h('section', { class: 'project-asset-admin-group' }, heading, cards, addMore),
    );
  }
}
function openProjectAssets(project) {
  assetProject = project;
  $('#project-assets-heading').textContent = 'Manage: ' + project.title;
  assetGroupForm.reset();
  showMessage(assetGroupMessage, '');
  loadProjectAssetGroups();
  assetDialog.showModal();
}
$('#project-assets-close').addEventListener('click', () => assetDialog.close());
assetGroupForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const title = $('#asset-group-title').value.trim(),
    files = [...$('#asset-group-files').files],
    button = $('#asset-group-save');
  if (!files.length) return showMessage(assetGroupMessage, 'Choose at least one image.', true);
  button.disabled = true;
  try {
    const { data: existing, error: readError } = await supabase
      .from('portfolio_asset_groups')
      .select('id')
      .eq('project_id', assetProject.id);
    if (readError) throw readError;
    const { data: group, error } = await supabase
      .from('portfolio_asset_groups')
      .insert({ project_id: assetProject.id, title, sort_order: existing.length })
      .select('id')
      .single();
    if (error) throw error;
    for (const [index, file] of files.entries()) {
      showMessage(assetGroupMessage, 'Uploading ' + (index + 1) + ' of ' + files.length + '…');
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
        throw new Error(file.name + ' must be a JPG, PNG or WebP image.');
      const uploaded = await uploadFile(file, 'project-assets/');
      const { error: insertError } = await supabase.from('portfolio_assets').insert({
        group_id: group.id,
        title: file.name.replace(/\.[^.]+$/, ''),
        image_url: uploaded.url,
        image_path: uploaded.path,
        sort_order: index,
      });
      if (insertError) {
        await supabase.storage.from(BUCKET).remove([uploaded.path]);
        throw insertError;
      }
    }
    assetGroupForm.reset();
    showMessage(assetGroupMessage, 'Group and images saved.');
    await loadProjectAssetGroups();
  } catch (error) {
    showMessage(assetGroupMessage, error.message, true);
  }
  button.disabled = false;
});

// Columns the Work tab renders, edits, reorders and publishes (no unused fields).
const PROJECT_COLUMNS =
  'id,title,slug,category,year,client,description,image_url,image_path,gallery_urls,published,featured,is_selected,sort_order,display_mode,role,tools,project_url,case_study_enabled,case_study_overview,case_study_challenge,case_study_approach,case_study_process,case_study_outcome,design_settings,created_at';

async function refreshProjects() {
  const { data, error } = await supabase
    .from('portfolio_projects')
    .select(PROJECT_COLUMNS)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });
  if (error) {
    projectList.textContent = `Could not load work: ${error.message}`;
    return;
  }
  projects = data;
  $('#total-count').textContent = data.length;
  $('#published-count').textContent = data.filter((p) => p.published).length;
  renderProjects();
}

function renderCategoryAppearance() {
  const panel = $('#work-category-appearance');
  const slug = $('#work-filter').value || 'all';
  const category = categories.find((item) => item.slug === slug);
  if (!panel || !category || slug === 'all') {
    if (panel) panel.hidden = true;
    return;
  }
  panel.hidden = false;
  $('#work-category-appearance-title').textContent = `${category.name} appearance`;
  $('#work-category-fit').value = category.fit || 'cover';
  const settings = category.design_settings || {};
  $('#work-category-ratio').value = settings.tileAspectRatio || 'auto';
  $('#work-category-background').value = /^#[0-9a-f]{6}$/i.test(settings.tileBackground || '') ? settings.tileBackground : '#0b0b0b';
  const mode = $('#work-category-theme-mode').value || 'dark';
  const defaults = mode === 'light'
    ? { canvas: '#f7f7f5', text: '#171717', muted: '#666666', header: '#f7f7f5', border: '#dededb', accent: '#0097dc' }
    : { canvas: '#050505', text: '#f7f7f5', muted: '#a3a3a3', header: '#050505', border: '#292929', accent: '#0097dc' };
  const colors = { ...defaults, ...(settings.themeColors?.[mode] || {}) };
  Object.entries({ canvas: 'work-category-canvas', text: 'work-category-text', muted: 'work-category-muted', header: 'work-category-header', border: 'work-category-border', accent: 'work-category-accent' })
    .forEach(([key, id]) => { $('#' + id).value = colors[key]; });
  $('#work-category-gap').value = String(Math.min(36, Math.max(8, Number(settings.tileGap) || 18)));
  $('#work-category-gap-value').textContent = `${$('#work-category-gap').value} px`;
  renderCategoryAppearancePreview(category);
}

function renderCategoryAppearancePreview(category = categories.find((item) => item.slug === ($('#work-filter').value || 'all'))) {
  const preview = $('#work-category-appearance-preview');
  if (!preview || !category) return;
  const items = projects.filter((item) => item.category === category.slug).slice(0, 3);
  const fit = $('#work-category-fit').value || category.fit || 'cover';
  const ratio = $('#work-category-ratio').value || 'auto';
  const background = $('#work-category-background').value || '#0b0b0b';
  const pageBackground = $('#work-category-canvas').value || '#050505';
  const headingColor = $('#work-category-text').value || '#f7f7f5';
  const gap = Number($('#work-category-gap').value) || 18;
  preview.replaceChildren();
  preview.style.gap = `${gap}px`;
  preview.style.background = pageBackground;
  preview.style.color = headingColor;
  if (!items.length) {
    preview.append(h('p', { class: 'admin-muted', text: 'Add a project to this category to preview its artwork layout.' }));
    return;
  }
  items.forEach((project) => {
    const image = h('img', { src: project.image_url, alt: project.title || category.name });
    image.style.objectFit = project.design_settings?.imageFit || fit;
    image.style.objectPosition = project.design_settings?.imagePosition || 'center';
    image.style.backgroundColor = project.design_settings?.imageBackground || background;
    const tile = h('article', { class: 'work-category-preview-tile' }, image);
    tile.style.backgroundColor = project.design_settings?.imageBackground || background;
    if (project.design_settings?.imageAspectRatio && project.design_settings.imageAspectRatio !== 'auto')
      tile.style.aspectRatio = project.design_settings.imageAspectRatio;
    else if (ratio !== 'auto') tile.style.aspectRatio = ratio;
    preview.append(tile);
  });
}

$('#work-category-theme-mode').addEventListener('change', () => renderCategoryAppearance());
['work-category-fit','work-category-ratio','work-category-background','work-category-gap','work-category-canvas','work-category-text','work-category-muted','work-category-header','work-category-border','work-category-accent'].forEach((id) => {
  const control = $('#' + id);
  control.addEventListener('input', () => renderCategoryAppearancePreview());
  control.addEventListener('change', () => renderCategoryAppearancePreview());
});

$('#work-category-gap').addEventListener('input', (event) => {
  $('#work-category-gap-value').textContent = `${event.target.value} px`;
  renderCategoryAppearancePreview();
});

$('#save-work-category-appearance').addEventListener('click', async () => {
  const slug = $('#work-filter').value || 'all';
  const category = categories.find((item) => item.slug === slug);
  if (!category) return;
  const button = $('#save-work-category-appearance');
  const message = $('#work-category-appearance-message');
  button.disabled = true;
  showMessage(message, 'Saving category appearance…');
  const mode = $('#work-category-theme-mode').value || 'dark';
  const design_settings = {
    ...(category.design_settings || {}),
    tileAspectRatio: $('#work-category-ratio').value,
    tileBackground: $('#work-category-background').value,
    tileGap: Number($('#work-category-gap').value) || 18,
    themeColors: {
      ...(category.design_settings?.themeColors || {}),
      [mode]: {
        canvas: $('#work-category-canvas').value,
        text: $('#work-category-text').value,
        muted: $('#work-category-muted').value,
        header: $('#work-category-header').value,
        border: $('#work-category-border').value,
        accent: $('#work-category-accent').value,
      },
    },
  };
  const fit = $('#work-category-fit').value;
  const { error } = await supabase.from('categories').update({ fit, design_settings }).eq('slug', slug);
  if (error) {
    showMessage(message, error.message, true);
  } else {
    Object.assign(category, { fit, design_settings });
    showMessage(message, 'Category appearance saved.');
  }
  button.disabled = false;
});

function renderProjects() {
  const filter = $('#work-filter').value || 'all';
  const shown = projects.filter((p) => filter === 'all' || p.category === filter);
  renderCategoryAppearance();
  projectList.replaceChildren();
  if (!shown.length) {
    projectList.append(
      h('p', {
        class: 'admin-muted',
        text: projects.length
          ? 'Nothing in this category yet.'
          : 'No work yet. Upload your first pieces using the form.',
      }),
    );
    return;
  }
  const toggle = (project, patch) => async () => {
    const { error } = await supabase.from('portfolio_projects').update(patch).eq('id', project.id);
    if (error) alert(error.message);
    else refreshProjects();
  };
  const moveProject = async (project, direction) => {
    const categoryProjects = shown.filter((item) => item.category === project.category);
    const index = categoryProjects.findIndex((item) => item.id === project.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= categoryProjects.length) return;
    [categoryProjects[index], categoryProjects[target]] = [
      categoryProjects[target],
      categoryProjects[index],
    ];
    try {
      for (const [position, item] of categoryProjects.entries()) {
        const { error } = await supabase
          .from('portfolio_projects')
          .update({ sort_order: position + 1 })
          .eq('id', item.id);
        if (error) throw error;
      }
      await refreshProjects();
    } catch (error) {
      alert('Could not reorder work: ' + error.message);
    }
  };
  shown.forEach((project) => {
    const categoryProjects = shown.filter((item) => item.category === project.category);
    const categoryIndex = categoryProjects.findIndex((item) => item.id === project.id);
    projectList.append(
      h(
        'article',
        { class: 'admin-project' },
        h('img', { src: project.image_url, alt: '', loading: 'lazy' }),
        h(
          'div',
          {},
          h('strong', { text: project.title }),
          h('small', {
            text: `${categoryName(project.category).toUpperCase()} · ${project.published ? 'PUBLISHED' : 'DRAFT'}${project.featured ? ' · FEATURED' : ''}${project.is_selected ? ' · SELECTED' : ''}${project.case_study_enabled ? ' · CASE STUDY' : ''}`,
          }),
        ),
        h(
          'div',
          { class: 'admin-actions' },
          h('button', {
            type: 'button',
            text: '↑',
            title: 'Move up in this category',
            'aria-label': 'Move up in this category',
            disabled: categoryIndex === 0,
            onclick: () => moveProject(project, -1),
          }),
          h('button', {
            type: 'button',
            text: '↓',
            title: 'Move down in this category',
            'aria-label': 'Move down in this category',
            disabled: categoryIndex === categoryProjects.length - 1,
            onclick: () => moveProject(project, 1),
          }),
          h('button', { type: 'button', text: 'Edit', onclick: () => openEdit(project) }),
          ...(project.display_mode === 'folder'
            ? [
                h('button', {
                  type: 'button',
                  text: 'Manage folder',
                  onclick: () => openProjectAssets(project),
                }),
              ]
            : []),
          h('button', {
            type: 'button',
            text: project.published ? 'Unpublish' : 'Publish',
            onclick: toggle(project, { published: !project.published }),
          }),
          h('button', {
            type: 'button',
            text: project.featured ? 'Unfeature' : 'Feature',
            onclick: toggle(project, { featured: !project.featured }),
          }),
          h('button', {
            type: 'button',
            text: project.is_selected ? 'Remove from Selected' : 'Select project',
            onclick: toggle(project, { is_selected: !project.is_selected }),
          }),
          h('button', {
            type: 'button',
            text: 'Delete',
            onclick: async () => {
              if (!confirm(`Delete "${project.title}" permanently?`)) return;
              const { error } = await supabase
                .from('portfolio_projects')
                .delete()
                .eq('id', project.id);
              if (error) return alert(error.message);
              if (project.image_path)
                await supabase.storage.from(BUCKET).remove([project.image_path]);
              refreshProjects();
            },
          }),
        ),
      ),
    );
  });
}
$('#work-filter').addEventListener('change', renderProjects);

// edit dialog
const editDialog = $('#project-edit');
const editForm = $('#project-edit-form');
const editMessage = $('#project-edit-message');
let editingProject = null;
function updateProjectAppearancePreview() {
  const preview = $('#project-edit-appearance-preview');
  if (!preview || !editingProject) return;
  const form = editForm.elements;
  preview.src = editingProject.image_url || '';
  preview.style.objectFit = form.design_image_fit.value;
  preview.style.objectPosition = form.design_image_position.value;
  preview.style.aspectRatio = form.design_image_aspect_ratio.value === 'auto' ? 'auto' : form.design_image_aspect_ratio.value;
  preview.style.backgroundColor = form.design_image_background.value;
  preview.style.transform = `scale(${Number(form.design_image_scale.value || 100) / 100})`;
  $('#project-edit-scale-value').textContent = `${form.design_image_scale.value}%`;
}
['design_image_fit','design_image_position','design_image_aspect_ratio','design_image_background','design_image_scale'].forEach((name) => {
  editForm.elements[name]?.addEventListener('input', updateProjectAppearancePreview);
  editForm.elements[name]?.addEventListener('change', updateProjectAppearancePreview);
});
function openEdit(project) {
  editingProject = project;
  editForm.elements.title.value = project.title || '';
  editForm.elements.category.value = project.category;
  editForm.elements.year.value = project.year ?? '';
  editForm.elements.client.value = project.client || '';
  editForm.elements.description.value = project.description || '';
  editForm.elements.sort_order.value = project.sort_order ?? 0;
  editForm.elements.display_mode.value = project.display_mode || 'image';
  for (const key of [
    'role',
    'tools',
    'project_url',
    'case_study_overview',
    'case_study_challenge',
    'case_study_approach',
    'case_study_process',
    'case_study_outcome',
  ])
    editForm.elements[key].value = project[key] || '';
  editForm.elements.is_selected.checked = Boolean(project.is_selected);
  editForm.elements.case_study_enabled.checked = Boolean(project.case_study_enabled);
  const appearance = project.design_settings || {};
  const projectCategory = categories.find((item) => item.slug === project.category);
  editForm.elements.design_image_fit.value = appearance.imageFit || projectCategory?.fit || 'cover';
  editForm.elements.design_image_position.value = appearance.imagePosition || 'center';
  editForm.elements.design_image_aspect_ratio.value = appearance.imageAspectRatio || 'auto';
  const categoryBackground = projectCategory?.design_settings?.tileBackground || '#0b0b0b';
  editForm.elements.design_image_background.value = /^#[0-9a-f]{6}$/i.test(appearance.imageBackground || '') ? appearance.imageBackground : categoryBackground;
  editForm.elements.design_image_scale.value = String(appearance.imageScale || 100);
  $('#project-edit-scale-value').textContent = `${editForm.elements.design_image_scale.value}%`;
  updateProjectAppearancePreview();
  showMessage(editMessage, '');
  editDialog.showModal();
}
$('#project-edit-cancel').addEventListener('click', () => editDialog.close());
editForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const patch = {
    title: editForm.elements.title.value.trim(),
    category: editForm.elements.category.value,
    year: Number(editForm.elements.year.value) || null,
    client: editForm.elements.client.value.trim(),
    description: editForm.elements.description.value.trim(),
    sort_order: Number(editForm.elements.sort_order.value) || 0,
    display_mode: editForm.elements.display_mode.value || 'image',
    role: editForm.elements.role.value.trim(),
    tools: editForm.elements.tools.value.trim(),
    project_url: editForm.elements.project_url.value.trim(),
    case_study_overview: editForm.elements.case_study_overview.value.trim(),
    case_study_challenge: editForm.elements.case_study_challenge.value.trim(),
    case_study_approach: editForm.elements.case_study_approach.value.trim(),
    case_study_process: editForm.elements.case_study_process.value.trim(),
    case_study_outcome: editForm.elements.case_study_outcome.value.trim(),
    is_selected: editForm.elements.is_selected.checked,
    case_study_enabled: editForm.elements.case_study_enabled.checked,
    design_settings: {
      ...(editingProject.design_settings || {}),
      imageFit: editForm.elements.design_image_fit.value,
      imagePosition: editForm.elements.design_image_position.value,
      imageAspectRatio: editForm.elements.design_image_aspect_ratio.value,
      imageBackground: editForm.elements.design_image_background.value,
      imageScale: Number(editForm.elements.design_image_scale.value) || 100,
    },
    slug: `${slugify(editForm.elements.title.value.trim())}-${editingProject.id}`,
  };
  const coverFile = editForm.elements.cover_file?.files?.[0];
  if (coverFile) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(coverFile.type))
      return showMessage(editMessage, 'Cover image must be a JPG, PNG or WebP image.', true);
    try {
      showMessage(editMessage, 'Optimising and uploading cover image…');
      const replacement = await uploadFile(coverFile, '', { label: 'Cover image' });
      patch.image_url = replacement.url;
      patch.image_path = replacement.path;
    } catch (error) {
      return showMessage(editMessage, error.message, true);
    }
  }
  const galleryFiles = [...(editForm.elements.gallery_files?.files || [])];
  if (galleryFiles.length) {
    const uploadedUrls = [];
    for (const file of galleryFiles) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
        return showMessage(editMessage, `${file.name}: use a JPG, PNG or WebP image.`, true);
      try {
        const uploaded = await uploadFile(file, 'gallery/', { label: file.name });
        uploadedUrls.push(uploaded.url);
      } catch (error) {
        return showMessage(editMessage, error.message, true);
      }
    }
    patch.gallery_urls = [...(editingProject.gallery_urls || []), ...uploadedUrls];
  }
  const { error } = await supabase
    .from('portfolio_projects')
    .update(patch)
    .eq('id', editingProject.id);
  if (error) return showMessage(editMessage, error.message, true);
  if (coverFile && editingProject.image_path)
    await supabase.storage.from(BUCKET).remove([editingProject.image_path]);
  editDialog.close();
  refreshProjects();
});

// upload (one or many)
projectForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const submit = $('#save-project');
  const files = [...$('#project-image').files];
  if (!files.length) return showMessage(projectMessage, 'Choose at least one image first.', true);
  if (!categories.length)
    return showMessage(projectMessage, 'Create a category first (Categories tab).', true);

  const baseTitle = $('#project-title').value.trim();
  const shared = {
    category: $('#project-category').value,
    year: Number($('#project-year').value) || new Date().getFullYear(),
    client: $('#project-client').value.trim(),
    description: $('#project-description').value.trim(),
    sort_order: Number($('#project-sort-order').value) || 0,
    display_mode: $('#project-display-mode').value || 'image',
    published: $('#project-published').checked,
    featured: $('#project-featured').checked,
    is_selected: $('#project-selected').checked,
    role: $('#project-role').value.trim(),
    tools: $('#project-tools').value.trim(),
    project_url: $('#project-url').value.trim(),
    case_study_enabled: $('#project-case-study').checked,
    case_study_overview: $('#project-overview').value.trim(),
    case_study_challenge: $('#project-challenge').value.trim(),
    case_study_approach: $('#project-approach').value.trim(),
    case_study_process: $('#project-process').value.trim(),
    case_study_outcome: $('#project-outcome').value.trim(),
    design_settings: {},
  };

  submit.disabled = true;
  const failures = [];
  const uploadedFiles = [];
  for (const [index, file] of files.entries()) {
    showMessage(projectMessage, `Uploading image ${index + 1} of ${files.length}…`);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      failures.push(`${file.name}: not a JPG, PNG or WebP`);
      continue;
    }
    try {
      uploadedFiles.push({
        file,
        uploaded: await uploadFile(file, index ? 'gallery/' : '', { label: file.name }),
      });
    } catch (error) {
      failures.push(`${file.name}: ${error.message}`);
    }
  }
  let done = 0;
  if (uploadedFiles.length) {
    const first = uploadedFiles[0];
    const title =
      baseTitle ||
      first.file.name
        .replace(/\.[^.]+$/, '')
        .replace(/[-_]+/g, ' ')
        .trim();
    const gallery_urls = uploadedFiles.slice(1).map((x) => x.uploaded.url);
    const { error } = await supabase.from('portfolio_projects').insert({
      ...shared,
      title,
      slug: `${slugify(title)}-${Date.now()}`,
      image_url: first.uploaded.url,
      image_path: first.uploaded.path,
      gallery_urls,
    });
    if (error) {
      await supabase.storage.from(BUCKET).remove(uploadedFiles.map((x) => x.uploaded.path));
      failures.push(error.message);
    } else done = 1;
  }

  const keepCategory = shared.category;
  projectForm.reset();
  $('#project-category').value = keepCategory;
  $('#project-published').checked = true;
  $('#project-featured').checked = false;
  $('#project-selected').checked = false;
  $('#project-case-study').checked = false;
  const summary = done
    ? `Project saved with ${uploadedFiles.length} image(s).`
    : `No project was saved.`;
  showMessage(
    projectMessage,
    failures.length ? `${summary} Problems: ${failures.join('; ')}` : summary,
    failures.length > 0,
  );
  submit.disabled = false;
  await refreshProjects();
});

// ---------- site content ----------
const SITE_GROUPS = [
  {
    title: 'Hero (top of the page)',
    fields: [
      {
        key: 'site_name',
        label: 'Your name',
        hint: 'Shown large in the hero, in the footer and as your initials when no logo is set.',
      },
      {
        key: 'hero_greeting',
        label: 'Greeting above your name',
        hint: 'e.g. Hey, I’m. Leave empty to hide it.',
      },
      {
        key: 'hero_label',
        label: 'Top-right label',
        hint: 'e.g. PORTFOLIO / 2026. Leave empty to hide it.',
      },
      {
        key: 'hero_roles',
        label: 'Rotating roles after “&” (one per line)',
        type: 'textarea',
        rows: 9,
        hint: 'These change one after another under your name, switching between blue and red.',
      },
      {
        key: 'hero_tagline',
        label: 'Tagline',
        hint: 'Put *asterisks* around a word to highlight it in red.',
      },
      { key: 'hero_intro', label: 'Intro paragraph', type: 'textarea', rows: 3 },
    ],
  },
  {
    title: 'Library page & navigation',
    fields: [
      {
        key: 'library_kicker',
        label: 'Library eyebrow / small heading',
        hint: 'Small uppercase text above the Library title.',
      },
      { key: 'library_title', label: 'Library page title' },
      { key: 'library_intro', label: 'Library introduction', type: 'textarea', rows: 3 },
      { key: 'library_search_placeholder', label: 'Search box placeholder' },
      { key: 'library_category_label', label: 'Category filter default label' },
      { key: 'library_empty_message', label: 'No-results message' },
      { key: 'library_footer_text', label: 'Footer copyright text' },
      { key: 'library_footer_link', label: 'Footer link label' },
      { key: 'nav_home', label: 'Navigation: Home' },
      { key: 'nav_about', label: 'Navigation: About' },
      { key: 'nav_work', label: 'Navigation: Work' },
      { key: 'nav_library', label: 'Navigation: Library' },
      { key: 'nav_experience', label: 'Navigation: Experience' },
      { key: 'nav_contact', label: 'Navigation: Contact' },
      {
        key: 'nav_order',
        label: 'Navigation order',
        type: 'nav-order',
        default: 'home\\nabout\\nwork\\nlibrary\\nexperience\\ncontact',
        hint: 'Use the arrows to move links into the order visitors should see.',
      },
    ],
  },
  {
    title: 'Website colour palette',
    fields: [
      {
        key: 'palette_blue',
        label: 'Primary accent (blue)',
        type: 'color',
        default: '#0097dc',
        hint: 'Used for links, highlights and focus states.',
      },
      {
        key: 'palette_red',
        label: 'Secondary accent (red)',
        type: 'color',
        default: '#dd052c',
        hint: 'Used for emphasis and primary actions.',
      },
      { key: 'palette_dark_bg', label: 'Website background', type: 'color', default: '#000000' },
      {
        key: 'palette_dark_panel',
        label: 'Cards / panels background',
        type: 'color',
        default: '#0b0b0b',
      },
      { key: 'palette_dark_text', label: 'Main text colour', type: 'color', default: '#ffffff' },
    ],
  },
  {
    title: 'Personal status area',
    fields: [
      {
        key: 'current_focus',
        label: 'Currently working on',
        hint: 'A short update about your current project or focus. Leave empty to hide.',
      },
      {
        key: 'currently_learning',
        label: 'Currently exploring',
        hint: 'A skill, tool or creative subject you are exploring. Leave empty to hide.',
      },
    ],
  },
  {
    title: 'Homepage About teaser',
    fields: [
      {
        key: 'about_heading',
        label: 'Heading',
        type: 'textarea',
        rows: 2,
        hint: 'Put *asterisks* around the words to highlight in blue.',
      },
      { key: 'about_text_1', label: 'First paragraph', type: 'textarea', rows: 4 },
      {
        key: 'about_text_2',
        label: 'Second paragraph (optional)',
        type: 'textarea',
        rows: 3,
        hint: 'Leave empty to show only the first paragraph.',
      },
    ],
  },
  {
    title: 'About page',
    fields: [
      {
        key: 'about_stat_projects',
        label: 'Projects completed (+)',
        type: 'number',
        default: '200',
        min: '0',
        step: '1',
        hint: 'The number displayed in the About page statistics.',
      },
      {
        key: 'about_stat_clients',
        label: 'Satisfied clients (+)',
        type: 'number',
        default: '50',
        min: '0',
        step: '1',
        hint: 'The number displayed in the About page statistics.',
      },
      {
        key: 'about_stat_years',
        label: 'Years of experience (+)',
        type: 'number',
        default: '5',
        min: '0',
        step: '1',
        hint: 'The number displayed in the About page statistics.',
      },
      {
        key: 'about_page_heading',
        label: 'Heading',
        type: 'textarea',
        rows: 2,
        hint: 'A new line makes a line break. *Asterisks* highlight in blue.',
      },
      {
        key: 'about_page_text',
        label: 'Your story',
        type: 'textarea',
        rows: 12,
        hint: 'Leave a blank line between paragraphs.',
      },
    ],
    files: [
      {
        key: 'signature_url',
        label: 'Website signature',
        accept: 'image/svg+xml,image/png,image/webp',
        types: ['image/svg+xml', 'image/png', 'image/webp'],
        maxMb: 2,
        image: true,
        contain: true,
        hint: 'Used on dark backgrounds. Upload a white or light version.',
      },
    ],
  },
  {
    title: 'Homepage sections',
    fields: [
      { key: 'homepage_show_featured_work', label: 'Show Featured Work', type: 'checkbox' },
      { key: 'homepage_show_services', label: 'Show Creative Services preview', type: 'checkbox' },
      { key: 'homepage_show_resources', label: 'Show Resources preview', type: 'checkbox' },
      { key: 'homepage_show_exploring', label: 'Show Currently Exploring', type: 'checkbox' },
      { key: 'homepage_show_testimonials', label: 'Show Featured Testimonials', type: 'checkbox' },
    ],
  },
  {
    title: 'Contact',
    fields: [
      {
        key: 'contact_heading',
        label: 'Big heading',
        type: 'textarea',
        rows: 2,
        hint: 'A new line makes a line break. *Asterisks* highlight in blue. The full stop is added for you.',
      },
      { key: 'contact_text', label: 'Short message', type: 'textarea', rows: 2 },
      { key: 'email', label: 'Email address', hint: 'Used for every “contact” button and link.' },
    ],
  },
  {
    title: 'Social links',
    fields: [
      {
        key: 'linkedin_url',
        label: 'LinkedIn URL',
        hint: 'These appear in the footer of every page. Leave a link empty to hide it.',
      },
      {
        key: 'instagram_url',
        label: 'Instagram URL',
        hint: 'e.g. https://instagram.com/yourhandle',
      },
      {
        key: 'whatsapp_url',
        label: 'WhatsApp link',
        hint: 'Format: https://wa.me/234XXXXXXXXXX (country code, no + or spaces).',
      },
      { key: 'facebook_url', label: 'Facebook URL' },
      { key: 'pinterest_url', label: 'Pinterest URL' },
      { key: 'x_url', label: 'X (Twitter) URL', hint: 'e.g. https://x.com/yourhandle' },
    ],
  },
  {
    title: 'Browser tab & search results',
    fields: [
      { key: 'page_title', label: 'Page title' },
      { key: 'page_description', label: 'Page description', type: 'textarea', rows: 2 },
    ],
  },
  {
    title: 'Homepage page appearance',
    fields: [
      {
        key: 'page_home_custom_palette',
        label: 'Enable custom colours for this page',
        type: 'checkbox',
        default: false,
        hint: 'Turn this on to use the colours below as this page’s custom palette.',
      },
      { key: 'page_home_bg', label: 'Background colour', type: 'color', default: '#000000' },
      { key: 'page_home_text', label: 'Body text colour', type: 'color', default: '#ffffff' },
      { key: 'page_home_heading', label: 'Heading colour', type: 'color', default: '#ffffff' },
      {
        key: 'page_home_panel',
        label: 'Cards / boxes background',
        type: 'color',
        default: '#0b0b0b',
      },
      {
        key: 'page_home_accent',
        label: 'Links / highlights / buttons',
        type: 'color',
        default: '#0097dc',
      },
      {
        key: 'page_home_header',
        label: 'Header / navigation background',
        type: 'color',
        default: '#000000',
      },
      {
        key: 'page_home_muted',
        label: 'Secondary / small text',
        type: 'color',
        default: '#a3a3a3',
      },
      {
        key: 'page_home_border',
        label: 'Outlines and dividers',
        type: 'color',
        default: '#262626',
      },
      { key: 'page_home_button_bg', label: 'Button background', type: 'color', default: '#dd052c' },
      { key: 'page_home_button_text', label: 'Button text', type: 'color', default: '#ffffff' },
      {
        key: 'page_home_input_bg',
        label: 'Search / form field background',
        type: 'color',
        default: '#0b0b0b',
      },
      {
        key: 'page_home_input_text',
        label: 'Search / form field text',
        type: 'color',
        default: '#ffffff',
      },
    ],
    files: [
      {
        key: 'page_home_background_image',
        label: 'Page background image (optional)',
        accept: 'image/png,image/jpeg,image/webp',
        types: ['image/jpeg', 'image/png', 'image/webp'],
        maxMb: 5,
        image: true,
        contain: false,
        hint: 'Upload a background image for this page. Leave empty to use its colour.',
      },
    ],
  },
  {
    title: 'About page appearance',
    fields: [
      {
        key: 'page_about_custom_palette',
        label: 'Enable custom colours for this page',
        type: 'checkbox',
        default: false,
        hint: 'Turn this on to use the colours below instead of the automatic dark / light theme palette.',
      },
      { key: 'page_about_bg', label: 'Background colour', type: 'color', default: '#000000' },
      { key: 'page_about_text', label: 'Body text colour', type: 'color', default: '#ffffff' },
      { key: 'page_about_heading', label: 'Heading colour', type: 'color', default: '#ffffff' },
      {
        key: 'page_about_panel',
        label: 'Cards / boxes background',
        type: 'color',
        default: '#0b0b0b',
      },
      {
        key: 'page_about_accent',
        label: 'Links / highlights / buttons',
        type: 'color',
        default: '#0097dc',
      },
      {
        key: 'page_about_header',
        label: 'Header / navigation background',
        type: 'color',
        default: '#000000',
      },
      {
        key: 'page_about_muted',
        label: 'Secondary / small text',
        type: 'color',
        default: '#a3a3a3',
      },
      {
        key: 'page_about_border',
        label: 'Outlines and dividers',
        type: 'color',
        default: '#262626',
      },
      {
        key: 'page_about_button_bg',
        label: 'Button background',
        type: 'color',
        default: '#dd052c',
      },
      { key: 'page_about_button_text', label: 'Button text', type: 'color', default: '#ffffff' },
      {
        key: 'page_about_input_bg',
        label: 'Search / form field background',
        type: 'color',
        default: '#0b0b0b',
      },
      {
        key: 'page_about_input_text',
        label: 'Search / form field text',
        type: 'color',
        default: '#ffffff',
      },
    ],
    files: [
      {
        key: 'page_about_background_image',
        label: 'Page background image (optional)',
        accept: 'image/png,image/jpeg,image/webp',
        types: ['image/jpeg', 'image/png', 'image/webp'],
        maxMb: 5,
        image: true,
        contain: false,
        hint: 'Upload a background image for this page. Leave empty to use its colour.',
      },
    ],
  },
  {
    title: 'Work page appearance',
    fields: [
      {
        key: 'page_work_custom_palette',
        label: 'Enable custom colours for this page',
        type: 'checkbox',
        default: false,
        hint: 'Turn this on to use the colours below instead of the automatic dark / light theme palette.',
      },
      { key: 'page_work_bg', label: 'Background colour', type: 'color', default: '#000000' },
      { key: 'page_work_text', label: 'Body text colour', type: 'color', default: '#ffffff' },
      { key: 'page_work_heading', label: 'Heading colour', type: 'color', default: '#ffffff' },
      {
        key: 'page_work_panel',
        label: 'Cards / boxes background',
        type: 'color',
        default: '#0b0b0b',
      },
      {
        key: 'page_work_accent',
        label: 'Links / highlights / buttons',
        type: 'color',
        default: '#0097dc',
      },
      {
        key: 'page_work_header',
        label: 'Header / navigation background',
        type: 'color',
        default: '#000000',
      },
      {
        key: 'page_work_muted',
        label: 'Secondary / small text',
        type: 'color',
        default: '#a3a3a3',
      },
      {
        key: 'page_work_border',
        label: 'Outlines and dividers',
        type: 'color',
        default: '#262626',
      },
      { key: 'page_work_button_bg', label: 'Button background', type: 'color', default: '#dd052c' },
      { key: 'page_work_button_text', label: 'Button text', type: 'color', default: '#ffffff' },
      {
        key: 'page_work_input_bg',
        label: 'Search / form field background',
        type: 'color',
        default: '#0b0b0b',
      },
      {
        key: 'page_work_input_text',
        label: 'Search / form field text',
        type: 'color',
        default: '#ffffff',
      },
    ],
    files: [
      {
        key: 'page_work_background_image',
        label: 'Page background image (optional)',
        accept: 'image/png,image/jpeg,image/webp',
        types: ['image/jpeg', 'image/png', 'image/webp'],
        maxMb: 5,
        image: true,
        contain: false,
        hint: 'Upload a background image for this page. Leave empty to use its colour.',
      },
    ],
  },
  {
    title: 'Library page appearance',
    fields: [
      {
        key: 'page_library_custom_palette',
        label: 'Enable custom colours for this page',
        type: 'checkbox',
        default: false,
        hint: 'Turn this on to use the colours below instead of the automatic dark / light theme palette.',
      },
      { key: 'page_library_bg', label: 'Background colour', type: 'color', default: '#000000' },
      { key: 'page_library_text', label: 'Body text colour', type: 'color', default: '#ffffff' },
      { key: 'page_library_heading', label: 'Heading colour', type: 'color', default: '#ffffff' },
      {
        key: 'page_library_panel',
        label: 'Cards / boxes background',
        type: 'color',
        default: '#0b0b0b',
      },
      {
        key: 'page_library_accent',
        label: 'Links / highlights / buttons',
        type: 'color',
        default: '#0097dc',
      },
      {
        key: 'page_library_header',
        label: 'Header / navigation background',
        type: 'color',
        default: '#000000',
      },
      {
        key: 'page_library_muted',
        label: 'Secondary / small text',
        type: 'color',
        default: '#a3a3a3',
      },
      {
        key: 'page_library_border',
        label: 'Outlines and dividers',
        type: 'color',
        default: '#262626',
      },
      {
        key: 'page_library_button_bg',
        label: 'Button background',
        type: 'color',
        default: '#dd052c',
      },
      { key: 'page_library_button_text', label: 'Button text', type: 'color', default: '#ffffff' },
      {
        key: 'page_library_input_bg',
        label: 'Search / form field background',
        type: 'color',
        default: '#0b0b0b',
      },
      {
        key: 'page_library_input_text',
        label: 'Search / form field text',
        type: 'color',
        default: '#ffffff',
      },
    ],
    files: [
      {
        key: 'page_library_background_image',
        label: 'Page background image (optional)',
        accept: 'image/png,image/jpeg,image/webp',
        types: ['image/jpeg', 'image/png', 'image/webp'],
        maxMb: 5,
        image: true,
        contain: false,
        hint: 'Upload a background image for this page. Leave empty to use its colour.',
      },
    ],
  },
  {
    title: 'Experience page appearance',
    fields: [
      {
        key: 'page_experience_custom_palette',
        label: 'Enable custom colours for this page',
        type: 'checkbox',
        default: false,
        hint: 'Turn this on to use the colours below instead of the automatic dark / light theme palette.',
      },
      { key: 'page_experience_bg', label: 'Background colour', type: 'color', default: '#000000' },
      { key: 'page_experience_text', label: 'Body text colour', type: 'color', default: '#ffffff' },
      {
        key: 'page_experience_heading',
        label: 'Heading colour',
        type: 'color',
        default: '#ffffff',
      },
      {
        key: 'page_experience_panel',
        label: 'Cards / boxes background',
        type: 'color',
        default: '#0b0b0b',
      },
      {
        key: 'page_experience_accent',
        label: 'Links / highlights / buttons',
        type: 'color',
        default: '#0097dc',
      },
      {
        key: 'page_experience_header',
        label: 'Header / navigation background',
        type: 'color',
        default: '#000000',
      },
      {
        key: 'page_experience_muted',
        label: 'Secondary / small text',
        type: 'color',
        default: '#a3a3a3',
      },
      {
        key: 'page_experience_border',
        label: 'Outlines and dividers',
        type: 'color',
        default: '#262626',
      },
      {
        key: 'page_experience_button_bg',
        label: 'Button background',
        type: 'color',
        default: '#dd052c',
      },
      {
        key: 'page_experience_button_text',
        label: 'Button text',
        type: 'color',
        default: '#ffffff',
      },
      {
        key: 'page_experience_input_bg',
        label: 'Search / form field background',
        type: 'color',
        default: '#0b0b0b',
      },
      {
        key: 'page_experience_input_text',
        label: 'Search / form field text',
        type: 'color',
        default: '#ffffff',
      },
    ],
    files: [
      {
        key: 'page_experience_background_image',
        label: 'Page background image (optional)',
        accept: 'image/png,image/jpeg,image/webp',
        types: ['image/jpeg', 'image/png', 'image/webp'],
        maxMb: 5,
        image: true,
        contain: false,
        hint: 'Upload a background image for this page. Leave empty to use its colour.',
      },
    ],
  },
  {
    title: 'Contact page appearance',
    fields: [
      {
        key: 'page_contact_custom_palette',
        label: 'Enable custom colours for this page',
        type: 'checkbox',
        default: false,
        hint: 'Turn this on to use the colours below instead of the automatic dark / light theme palette.',
      },
      { key: 'page_contact_bg', label: 'Background colour', type: 'color', default: '#000000' },
      { key: 'page_contact_text', label: 'Body text colour', type: 'color', default: '#ffffff' },
      { key: 'page_contact_heading', label: 'Heading colour', type: 'color', default: '#ffffff' },
      {
        key: 'page_contact_panel',
        label: 'Cards / boxes background',
        type: 'color',
        default: '#0b0b0b',
      },
      {
        key: 'page_contact_accent',
        label: 'Links / highlights / buttons',
        type: 'color',
        default: '#0097dc',
      },
      {
        key: 'page_contact_header',
        label: 'Header / navigation background',
        type: 'color',
        default: '#000000',
      },
      {
        key: 'page_contact_muted',
        label: 'Secondary / small text',
        type: 'color',
        default: '#a3a3a3',
      },
      {
        key: 'page_contact_border',
        label: 'Outlines and dividers',
        type: 'color',
        default: '#262626',
      },
      {
        key: 'page_contact_button_bg',
        label: 'Button background',
        type: 'color',
        default: '#dd052c',
      },
      { key: 'page_contact_button_text', label: 'Button text', type: 'color', default: '#ffffff' },
      {
        key: 'page_contact_input_bg',
        label: 'Search / form field background',
        type: 'color',
        default: '#0b0b0b',
      },
      {
        key: 'page_contact_input_text',
        label: 'Search / form field text',
        type: 'color',
        default: '#ffffff',
      },
    ],
    files: [
      {
        key: 'page_contact_background_image',
        label: 'Page background image (optional)',
        accept: 'image/png,image/jpeg,image/webp',
        types: ['image/jpeg', 'image/png', 'image/webp'],
        maxMb: 5,
        image: true,
        contain: false,
        hint: 'Upload a background image for this page. Leave empty to use its colour.',
      },
    ],
  },
  {
    title: 'Photo, logo & CV',
    files: [
      {
        key: 'photo_url',
        label: 'Your photo',
        accept: 'image/png,image/jpeg,image/webp',
        types: ['image/jpeg', 'image/png', 'image/webp'],
        maxMb: 5,
        image: true,
        hint: 'Portrait, about 4:5, works best.',
      },
      {
        key: 'logo_url',
        label: 'Website logo',
        accept: 'image/svg+xml,image/png,image/webp',
        types: ['image/svg+xml', 'image/png', 'image/webp'],
        maxMb: 2,
        image: true,
        contain: true,
        hint: 'Use the logo displayed throughout the website.',
      },
      {
        key: 'cv_url',
        label: 'CV (PDF)',
        accept: 'application/pdf',
        types: ['application/pdf'],
        maxMb: 10,
        hint: 'Adds a “Download CV” link in the contact section.',
      },
    ],
  },
];

const siteValues = {};
const pendingFiles = {};
const siteInputs = {};
const fileViews = {};

function buildSiteForm() {
  const container = $('#site-fields');
  container.replaceChildren();
  SITE_GROUPS.forEach((group) => {
    const box = h('section', { class: 'site-group' }, h('h2', { text: group.title }));
    (group.fields || []).forEach((field) => {
      const control =
        field.type === 'nav-order'
          ? (() => {
              const wrapper = h('div', { class: 'nav-order-editor' });
              const defaults = ['home', 'about', 'work', 'library', 'experience', 'contact'];
              let order = [...defaults];
              const render = () =>
                wrapper.replaceChildren(
                  ...order.map((key, index) =>
                    h(
                      'div',
                      { class: 'nav-order-row' },
                      h('strong', { text: key.charAt(0).toUpperCase() + key.slice(1) }),
                      h(
                        'span',
                        { class: 'nav-order-controls' },
                        h('button', {
                          type: 'button',
                          text: '↑',
                          title: 'Move up',
                          disabled: index === 0,
                          onclick: () => {
                            [order[index - 1], order[index]] = [order[index], order[index - 1]];
                            render();
                          },
                        }),
                        h('button', {
                          type: 'button',
                          text: '↓',
                          title: 'Move down',
                          disabled: index === order.length - 1,
                          onclick: () => {
                            [order[index + 1], order[index]] = [order[index], order[index + 1]];
                            render();
                          },
                        }),
                      ),
                    ),
                  ),
                );
              Object.defineProperty(wrapper, 'value', {
                get: () => order.join('\\n'),
                set: (value) => {
                  const chosen = String(value || '')
                    .split(/[\\r\\n,]+/)
                    .map((v) => v.trim().toLowerCase())
                    .filter((v) => defaults.includes(v));
                  order = [...new Set(chosen), ...defaults.filter((key) => !chosen.includes(key))];
                  render();
                },
              });
              render();
              return wrapper;
            })()
          : field.type === 'textarea'
            ? h('textarea', { rows: field.rows || 3 })
            : field.type === 'color'
              ? h('input', { type: 'color', class: 'site-colour-input' })
              : field.type === 'select'
                ? h(
                    'select',
                    {},
                    field.options.map(([value, label]) => h('option', { value, text: label })),
                  )
                : field.type === 'checkbox'
                  ? h('input', { type: 'checkbox' })
                  : h('input', {
                      type: field.type === 'number' ? 'number' : 'text',
                      min: field.min,
                      max: field.max,
                      step: field.step,
                    });
      siteInputs[field.key] = control;
      box.append(
        h(
          'label',
          {},
          field.label,
          field.hint ? h('span', { class: 'field-hint', text: field.hint }) : null,
          control,
        ),
      );
    });
    (group.files || []).forEach((field) => {
      const current = h('div', { class: 'file-current' });
      const input = h('input', {
        type: 'file',
        accept: field.accept,
        onchange: () => {
          const file = input.files[0];
          if (file) {
            pendingFiles[field.key] = file;
            renderFile(field);
          }
        },
      });
      const remove = h('button', {
        type: 'button',
        text: 'Remove current',
        onclick: () => {
          siteValues[field.key] = '';
          delete pendingFiles[field.key];
          input.value = '';
          renderFile(field);
        },
      });
      fileViews[field.key] = { current, remove, input };
      box.append(
        h(
          'div',
          { class: 'file-field' },
          h('strong', { text: field.label }),
          field.hint ? h('span', { class: 'field-hint', text: field.hint }) : null,
          current,
          input,
          remove,
        ),
      );
    });
    container.append(box);
  });
}

function renderFile(field) {
  const { current, remove } = fileViews[field.key];
  current.replaceChildren();
  const pending = pendingFiles[field.key];
  const url = siteValues[field.key];
  if (pending)
    current.append(
      h('span', { text: `Ready to upload: ${pending.name} — press “Save site content”.` }),
    );
  else if (url && field.image)
    current.append(
      h('img', { src: url, alt: '', class: field.contain ? 'contain' : '' }),
      h('span', { text: 'Current file' }),
    );
  else if (url)
    current.append(
      h('a', { href: url, target: '_blank', rel: 'noopener', text: 'View current file ↗' }),
    );
  else current.append(h('span', { text: 'Nothing uploaded yet.' }));
  remove.hidden = !url || Boolean(pending);
}

function updateAdminLogo(settings = siteValues) {
  const url = String(settings.logo_url || '').trim() || '/assets/images/logo.svg';
  const logo = document.querySelector('.admin-header .logo-img');
  if (!logo) return;
  const fallback = logo.previousElementSibling;
  logo.hidden = false;
  logo.alt = 'Noble Igwe logo';
  logo.onerror = () => {
    if (
      url !== '/assets/images/logo.svg' &&
      logo.getAttribute('src') !== '/assets/images/logo.svg'
    ) {
      logo.src = '/assets/images/logo.svg';
      return;
    }
    logo.hidden = true;
    if (fallback) fallback.hidden = false;
  };
  logo.onload = () => {
    logo.hidden = false;
    if (fallback) fallback.hidden = true;
  };
  if (logo.getAttribute('src') !== url) logo.src = url;
  else {
    logo.hidden = false;
    if (fallback) fallback.hidden = true;
  }
}

async function loadSite() {
  const { data, error } = await supabase.from('site_settings').select('key,value');
  if (error) {
    showMessage(
      $('#site-message'),
      `Could not load site content: ${error.message}. Have you run the latest supabase-schema.sql?`,
      true,
    );
    return;
  }
  data.forEach((row) => {
    siteValues[row.key] = row.value ?? '';
  });
  updateAdminLogo(siteValues);
  SITE_GROUPS.forEach((group) => {
    (group.fields || []).forEach((field) => {
      if (field.type === 'checkbox')
        siteInputs[field.key].checked =
          siteValues[field.key] === undefined
            ? Boolean(field.default ?? true)
            : siteValues[field.key] !== 'false';
      else siteInputs[field.key].value = siteValues[field.key] ?? field.default ?? '';
    });
    (group.files || []).forEach((field) => renderFile(field));
  });
}

$('#site-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('#save-site');
  const message = $('#site-message');
  button.disabled = true;
  showMessage(message, 'Saving…');
  try {
    for (const group of SITE_GROUPS) {
      for (const field of group.files || []) {
        const file = pendingFiles[field.key];
        if (!file) continue;
        if (!field.types.includes(file.type))
          throw new Error(`${field.label}: unsupported file type.`);
        showMessage(message, `Optimising and uploading ${field.label.toLowerCase()}…`);
        siteValues[field.key] = (
          await uploadFile(file, 'site/', {
            maxBytes: field.maxMb * MB,
            label: field.label,
            profile: /logo|signature/i.test(field.key) ? 'logo' : 'standard',
          })
        ).url;
        delete pendingFiles[field.key];
        fileViews[field.key].input.value = '';
      }
    }
    const rows = [];
    SITE_GROUPS.forEach((group) => {
      (group.fields || []).forEach((field) =>
        rows.push({
          key: field.key,
          value:
            field.type === 'checkbox'
              ? String(siteInputs[field.key].checked)
              : siteInputs[field.key].value.trim() || field.default || '',
        }),
      );
      (group.files || []).forEach((field) =>
        rows.push({ key: field.key, value: siteValues[field.key] || '' }),
      );
    });
    must(await supabase.from('site_settings').upsert(rows, { onConflict: 'key' }));
    SITE_GROUPS.forEach((group) => (group.files || []).forEach((field) => renderFile(field)));
    updateAdminLogo(siteValues);
    showMessage(message, 'Saved. Refresh your website to see the changes.');
  } catch (error) {
    showMessage(message, error.message, true);
  }
  button.disabled = false;
});

// ---------- sign in / out ----------
async function loadAll() {
  await categoryCrud.load();
  await Promise.all([
    refreshProjects(),
    experienceCrud.load(),
    capabilityCrud.load(),
    websitesCrud.load(),
    productsCrud.load(),
    tutorialsCrud.load(),
    loadSite(),
  ]);
  categoryCrud.render(); // refresh piece counts from the projects already loaded (no new request)
}

$('#login-form').addEventListener('submit', async (event) => {
  event.preventDefault();

  const loginMessage = $('#login-message');
  const email = $('#login-email').value.trim();
  const password = $('#login-password').value;

  showMessage(loginMessage, 'Signing in…');

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return showMessage(loginMessage, error.message, true);
  }

  try {
    const firebase = await import('../js/lib/firebase.js');
    const firebaseAuth = await import('https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js');

    const credential = await firebaseAuth.signInWithEmailAndPassword(
      firebase.auth,
      email,
      password,
    );

    if (
      credential.user.email?.toLowerCase() !== 'inoblechibueze@gmail.com'
    ) {
      await firebaseAuth.signOut(firebase.auth);
      throw new Error('This account is not authorised for the admin dashboard.');
    }

    if (!credential.user.emailVerified) {
      await firebaseAuth.signOut(firebase.auth);
      throw new Error('Verify your Firebase administrator email before signing in.');
    }
  } catch (error) {
    await supabase.auth.signOut();
    return showMessage(
      loginMessage,
      `Firebase sign-in failed: ${error.message}`,
      true,
    );
  }

  showMessage(loginMessage, '');
  setSignedIn(true);
  await loadAll();
});

$('#logout-button').addEventListener('click', async () => {
  const firebase = await import('../js/lib/firebase.js');
  const firebaseAuth = await import('https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js');

  await Promise.all([
    supabase.auth.signOut(),
    firebaseAuth.signOut(firebase.auth),
  ]);

  setSignedIn(false);
});

buildSiteForm();
const {
  data: { session },
} = await supabase.auth.getSession();
if (session) {
  setSignedIn(true);
  await loadAll();
} else {
  setSignedIn(false);
}
supabase.auth.onAuthStateChange((_event, sessionNow) => {
  if (!sessionNow) setSignedIn(false);
});
