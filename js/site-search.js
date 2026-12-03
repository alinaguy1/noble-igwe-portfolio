import { getClient } from './supabase-client.js';

// Keep the search control responsive even if Supabase is temporarily unavailable.
const header = document.querySelector('.main-nav');
if (header) {
  let trigger = header.querySelector('[data-site-search]');
  if (!trigger) {
    trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'site-search-trigger';
    trigger.textContent = 'SEARCH ↗';
    trigger.setAttribute('aria-label', 'Search website');
    trigger.dataset.siteSearch = '';
    header.append(trigger);
  }

  const dialog = document.createElement('dialog');
  dialog.className = 'platform-search-dialog';
  dialog.innerHTML =
    '<form method="dialog" class="platform-search-head"><label for="platform-search-input">Search the website</label><button type="submit" aria-label="Close search">×</button></form><input id="platform-search-input" type="search" placeholder="Search work, journal and library…" autocomplete="off"><div id="platform-search-results" aria-live="polite"></div>';
  document.body.append(dialog);

  const input = dialog.querySelector('input');
  const results = dialog.querySelector('#platform-search-results');
  let timer;
  let requestId = 0;
  let controller = null; // aborts the previous in-flight search when a newer one starts
  const resultCache = new Map(); // normalised term -> fetched rows, so repeated terms cost nothing
  const SEARCH_DEBOUNCE_MS = 250;

  trigger.addEventListener('click', () => {
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    input.focus();
  });

  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(runSearch, SEARCH_DEBOUNCE_MS);
  });

  function addResult(item) {
    const a = document.createElement('a');
    a.href = item.url;
    if (item.external) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    const title = document.createElement('strong');
    title.textContent = item.title;
    const description = document.createElement('p');
    description.textContent = item.description || '';
    a.append(title, description);
    a.addEventListener('click', () => dialog.close?.());
    results.append(a);
  }

  async function fetchSearchRows(safe, signal) {
    const db = await getClient();
    const pattern = `%${safe}%`;
    return Promise.all([
      db
        .from('content_items')
        .select('title,slug,excerpt,body,content_type')
        .eq('status', 'published')
        .neq('content_type', 'journal')
        .or(`title.ilike.${pattern},excerpt.ilike.${pattern},body.ilike.${pattern}`)
        .limit(20)
        .abortSignal(signal),
      db
        .from('portfolio_projects')
        .select('id,title,description,category')
        .eq('published', true)
        .or(`title.ilike.${pattern},description.ilike.${pattern},category.ilike.${pattern}`)
        .limit(20)
        .abortSignal(signal),
      db
        .from('products')
        .select('id,title,description,product_type,price_text')
        .eq('is_visible', true)
        .or(`title.ilike.${pattern},description.ilike.${pattern},product_type.ilike.${pattern}`)
        .limit(20)
        .abortSignal(signal),
      db
        .from('tutorials')
        .select('id,title,description,category')
        .eq('is_visible', true)
        .or(`title.ilike.${pattern},description.ilike.${pattern},category.ilike.${pattern}`)
        .limit(20)
        .abortSignal(signal),
    ]);
  }

  async function runSearch() {
    const q = input.value.trim();
    const currentRequest = ++requestId;
    controller?.abort();
    controller = null;
    results.replaceChildren();
    if (q.length < 2) {
      results.textContent = 'Type at least two characters to search.';
      return;
    }

    const safe = q
      .replace(/[%,_(),]/g, ' ')
      .replace(/[^a-z0-9\s-]/gi, ' ')
      .trim()
      .replace(/\s+/g, ' ');
    if (safe.length < 2) return;
    results.textContent = 'Searching…';

    try {
      const cacheKey = safe.toLowerCase();
      let rows = resultCache.get(cacheKey);
      if (!rows) {
        controller = new AbortController();
        rows = await fetchSearchRows(safe, controller.signal);
        if (currentRequest !== requestId) return;
        // Only complete, successful lookups are remembered.
        if (rows.every((result) => !result.error)) resultCache.set(cacheKey, rows);
      }
      const [contentResult, projectResult, productResult, tutorialResult] = rows;

      const links = [];
      if (!contentResult.error) {
        (contentResult.data || []).forEach((item) => {
          const prefix = { resource: 'resources', collection: 'resources', service: 'services' }[
            item.content_type
          ];
          if (prefix && item.slug)
            links.push({
              title: item.title,
              description: item.excerpt || item.body,
              url: `/${prefix}/${encodeURIComponent(item.slug)}${item.content_type === 'collection' ? '?type=collection' : ''}`,
            });
        });
      }
      if (!projectResult.error) {
        (projectResult.data || []).forEach((item) =>
          links.push({
            title: item.title,
            description: item.description || item.category,
            url: `/?project=${encodeURIComponent(item.id)}#work`,
          }),
        );
      }
      if (!productResult.error) {
        (productResult.data || []).forEach((item) =>
          links.push({
            title: item.title,
            description: [item.product_type, item.price_text, item.description]
              .filter(Boolean)
              .join(' · '),
            url: `/resources#library-product-${encodeURIComponent(item.id)}`,
          }),
        );
      }
      if (!tutorialResult.error) {
        (tutorialResult.data || []).forEach((item) =>
          links.push({
            title: item.title,
            description: [item.category || 'Tutorial', item.description]
              .filter(Boolean)
              .join(' · '),
            url: `/resources#library-tutorial-${encodeURIComponent(item.id)}`,
          }),
        );
      }

      results.replaceChildren();
      if (!links.length) {
        results.textContent =
          contentResult.error && projectResult.error && productResult.error && tutorialResult.error
            ? 'Search is temporarily unavailable. Please try again shortly.'
            : 'No matching results. Try another keyword.';
        return;
      }
      links.forEach(addResult);
    } catch {
      if (currentRequest !== requestId) return;
      results.textContent = 'Search is temporarily unavailable. Please try again shortly.';
    }
  }
}
