import { getClient } from './supabase-client.js';
const db = await getClient();
const root = document.querySelector('#about-milestone-grid');
if (root) {
  const { data, error } = await db
    .from('content_items')
    .select('title,excerpt,body,item_date,category')
    .eq('content_type', 'milestone')
    .eq('status', 'published')
    .order('sort_order')
    .order('item_date', { ascending: false });
  if (!error && data?.length) {
    root.replaceChildren(
      ...data.map((x) => {
        const card = document.createElement('article');
        card.className = 'platform-card';
        const meta = document.createElement('div');
        meta.className = 'platform-card-meta';
        const small = document.createElement('small');
        small.textContent = [x.category, x.item_date].filter(Boolean).join(' / ');
        const h = document.createElement('h2');
        h.textContent = x.title;
        const p = document.createElement('p');
        p.textContent = x.body || x.excerpt;
        meta.append(small, h, p);
        card.append(meta);
        return card;
      }),
    );
  } else document.querySelector('#about-milestones').hidden = true;
}
