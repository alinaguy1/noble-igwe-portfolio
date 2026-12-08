import { getClient } from './supabase-client.js';
import { fetchSiteSettings } from './services/site-content-service.js';

const db = await getClient();
const $ = (selector) => document.querySelector(selector);

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function renderStatus(settings) {
  const section = $('#personal-status');
  const grid = $('#personal-status-grid');
  if (!section || !grid) return;

  const entries = [
    ['CURRENTLY WORKING ON', settings.current_focus, 'status-focus'],
    ['CURRENTLY EXPLORING', settings.currently_learning, 'status-learning'],
  ].filter(([, value]) => String(value || '').trim());

  grid.replaceChildren();
  entries.forEach(([label, value, modifier]) => {
    const item = element('article', 'personal-status-card ' + modifier);
    item.append(element('p', 'personal-status-label', label));
    item.append(element('p', 'personal-status-value', value));
    grid.append(item);
  });
  section.hidden = entries.length === 0;
}

function renderCards(rootSelector, rows, sectionSelector, emptyText) {
  const root = $(rootSelector);
  const section = $(sectionSelector);
  if (!root || !section) return;

  root.replaceChildren();
  (rows || []).forEach((row) => {
    const card = element('article', 'platform-card home-extra-card');
    if (row.image_url) {
      const image = element('img');
      image.src = row.image_url;
      image.alt = row.title ? row.title + ' — visual' : 'Portfolio visual';
      image.loading = 'lazy';
      image.decoding = 'async';
      card.append(image);
    }
    const meta = element('div', 'platform-card-meta');
    const detail = [row.category, row.item_date].filter(Boolean).join(' / ');
    if (detail) meta.append(element('small', '', detail));
    meta.append(element('h2', '', row.title || 'Untitled'));
    const copy = row.excerpt || row.body || '';
    if (copy) meta.append(element('p', '', copy));
    if (row.external_url) {
      try {
        const url = new URL(row.external_url);
        if (url.protocol === 'https:' || url.protocol === 'http:') {
          const link = element('a', 'home-extra-link', 'Explore ↗');
          link.href = url.href;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          meta.append(link);
        }
      } catch {
        /* Ignore invalid optional links. */
      }
    }
    card.append(meta);
    root.append(card);
  });
  section.hidden = !(rows && rows.length);
  if (!rows?.length && emptyText) root.append(element('p', 'platform-empty', emptyText));
}

async function loadHomeExtras() {
  if (!db) return;
  try {
    const [settingsResult, experimentsResult, achievementsResult] = await Promise.all([
      fetchSiteSettings(),
      db
        .from('content_items')
        .select('title,excerpt,body,image_url,category,item_date,external_url')
        .eq('content_type', 'experiment')
        .eq('status', 'published')
        .order('sort_order')
        .order('created_at', { ascending: false })
        .limit(6),
      db
        .from('content_items')
        .select('title,excerpt,body,image_url,category,item_date,external_url')
        .eq('content_type', 'milestone')
        .eq('status', 'published')
        .order('sort_order')
        .order('item_date', { ascending: false })
        .limit(6),
    ]);

    if (!settingsResult.error) {
      const settings = Object.fromEntries(
        (settingsResult.data || [])
          .filter((row) =>
            ['current_focus', 'currently_learning', 'availability'].includes(row.key),
          )
          .map((row) => [row.key, row.value || '']),
      );
      renderStatus(settings);
    }
    if (!experimentsResult.error) {
      renderCards('#home-experiments-grid', experimentsResult.data || [], '#experiments-preview');
    }
    if (!achievementsResult.error) {
      renderCards(
        '#home-achievements-grid',
        achievementsResult.data || [],
        '#achievements-preview',
      );
    }
  } catch {}
}

loadHomeExtras();
