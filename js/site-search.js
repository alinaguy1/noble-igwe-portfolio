
import { sanityClient } from './lib/sanity.js';
import { searchPortfolioProjects } from './services/portfolio-service.js';

// Keep the search control responsive without depending on Supabase.
const header = document.querySelector('.main-nav');

if (header) {
  let trigger = header.querySelector('[data-site-search]');

  if (!trigger) {
    trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'site-search-trigger';
    trigger.textContent = 'SEARCH →';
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

  const resultCache = new Map();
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
    const link = document.createElement('a');
    link.href = item.url;

    if (item.external) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }

    const title = document.createElement('strong');
    title.textContent = item.title;

    const description = document.createElement('p');
    description.textContent = item.description || '';

    link.append(title, description);
    link.addEventListener('click', () => dialog.close?.());

    results.append(link);
  }

  async function safeFetch(query, params = {}) {
    try {
      return {
        data: await sanityClient.fetch(query, params),
        error: null,
      };
    } catch (error) {
      return {
        data: null,
        error,
      };
    }
  }

  async function fetchSearchRows(term) {
    const wildcard = `*${term}*`;

    return Promise.all([
      safeFetch(
        `*[
          _type == "contentItem" &&
          status == "published" &&
          contentType != "journal" &&
          (
            title match $term ||
            excerpt match $term ||
            body match $term
          )
        ][0...20] {
          title,
          "slug": slug.current,
          excerpt,
          body,
          "content_type": contentType
        }`,
        { term: wildcard },
      ),

      searchPortfolioProjects(term),

      safeFetch(
        `*[
          _type == "product" &&
          isVisible == true &&
          (
            title match $term ||
            description match $term ||
            productType match $term
          )
        ][0...20] {
          "id": legacyId,
          title,
          description,
          "product_type": productType,
          "price_text": priceText
        }`,
        { term: wildcard },
      ),

      safeFetch(
        `*[
          _type == "tutorial" &&
          isVisible == true &&
          (
            title match $term ||
            description match $term ||
            category match $term
          )
        ][0...20] {
          "id": legacyId,
          title,
          description,
          category
        }`,
        { term: wildcard },
      ),
    ]);
  }

  async function runSearch() {
    const query = input.value.trim();
    const currentRequest = ++requestId;

    results.replaceChildren();

    if (query.length < 2) {
      results.textContent = 'Type at least two characters to search.';
      return;
    }

    const safe = query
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
        rows = await fetchSearchRows(safe);

        if (currentRequest !== requestId) return;

        if (rows.every((result) => !result.error)) {
          resultCache.set(cacheKey, rows);
        }
      }

      if (currentRequest !== requestId) return;

      const [
        contentResult,
        projectResult,
        productResult,
        tutorialResult,
      ] = rows;

      const links = [];

      if (!contentResult.error) {
        (contentResult.data || []).forEach((item) => {
          const prefix = {
            resource: 'resources',
            collection: 'resources',
            service: 'services',
          }[item.content_type];

          if (prefix && item.slug) {
            links.push({
              title: item.title,
              description: item.excerpt || item.body,
              url: `/${prefix}/${encodeURIComponent(item.slug)}${
                item.content_type === 'collection' ? '?type=collection' : ''
              }`,
            });
          }
        });
      }

      if (!projectResult.error) {
        (projectResult.data || []).forEach((item) => {
          links.push({
            title: item.title,
            description: item.description || item.category,
            url: `/?project=${encodeURIComponent(item.id)}#work`,
          });
        });
      }

      if (!productResult.error) {
        (productResult.data || []).forEach((item) => {
          if (!item.id) return;

          links.push({
            title: item.title,
            description: [
              item.product_type,
              item.price_text,
              item.description,
            ]
              .filter(Boolean)
              .join(' · '),
            url: `/resources#library-product-${encodeURIComponent(item.id)}`,
          });
        });
      }

      if (!tutorialResult.error) {
        (tutorialResult.data || []).forEach((item) => {
          if (!item.id) return;

          links.push({
            title: item.title,
            description: [
              item.category || 'Tutorial',
              item.description,
            ]
              .filter(Boolean)
              .join(' · '),
            url: `/resources#library-tutorial-${encodeURIComponent(item.id)}`,
          });
        });
      }

      results.replaceChildren();

      if (!links.length) {
        results.textContent =
          contentResult.error &&
          projectResult.error &&
          productResult.error &&
          tutorialResult.error
            ? 'Search is temporarily unavailable. Please try again shortly.'
            : 'No matching results. Try another keyword.';

        return;
      }

      links.forEach(addResult);
    } catch (error) {
      if (currentRequest !== requestId) return;

      console.error('Website search failed:', error);
      results.textContent =
        'Search is temporarily unavailable. Please try again shortly.';
    }
  }
}
