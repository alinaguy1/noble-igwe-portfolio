import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async () => {
  const db = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!
  );
  const base = 'https://nobleigwe.vercel.app';
  const [projects, items] = await Promise.all([
    db.from('portfolio_projects').select('slug,created_at').eq('published', true),
    db.from('content_items').select('content_type,slug,updated_at').eq('status', 'published')
  ]);
  const routes: Record<string, string> = {
    resource: 'resources',
    collection: 'collections',
    service: 'services'
  };
  const contentUrls = (items.data || [])
    .filter(item => routes[item.content_type])
    .map(item => `${base}/${routes[item.content_type]}/${encodeURIComponent(item.slug)}`);
  const urls = [
    `${base}/`,
    `${base}/about`,
    `${base}/projects`,
    `${base}/resources`,
    `${base}/collections`,
    `${base}/services`,
    ...(projects.data || []).map(item => `${base}/work/${encodeURIComponent(item.slug)}`),
    ...contentUrls
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(url => `<url><loc>${url}</loc></url>`).join('')}</urlset>`;
  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300'
    }
  });
});
