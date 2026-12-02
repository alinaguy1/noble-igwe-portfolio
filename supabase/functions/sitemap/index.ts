import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const DEFAULT_SITE_URL = 'https://nobleigwe.vercel.app';
const PAGE_SIZE = 1000;
const MAX_DYNAMIC_URLS = 49990;

type SitemapEntry = {
  loc: string;
  lastmod?: string;
};

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function validLastmod(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function makeUrl(base: URL, path: string): string {
  return new URL(path.replace(/^\/+/, ''), base).toString();
}

async function fetchAll<T>(
  queryFactory: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; offset < MAX_DYNAMIC_URLS; offset += PAGE_SIZE) {
    const { data, error } = await queryFactory(offset, offset + PAGE_SIZE - 1);
    if (error) throw error;
    const page = data || [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
  throw new Error('Sitemap contains more dynamic records than the supported limit.');
}

function xmlResponse(body: string, status: number, head = false): Response {
  return new Response(head ? null : body, {
    status,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': status === 200
        ? 'public, max-age=300, s-maxage=300, stale-while-revalidate=60'
        : 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

Deno.serve(async (request) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed.', {
      status: 405,
      headers: { Allow: 'GET, HEAD', 'Cache-Control': 'no-store' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
  if (!supabaseUrl || !anonKey) {
    return xmlResponse('Sitemap service is not configured.', 503, request.method === 'HEAD');
  }

  let base: URL;
  try {
    base = new URL(Deno.env.get('SITEMAP_SITE_URL') || DEFAULT_SITE_URL);
    if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash) {
      throw new Error('Invalid canonical site URL.');
    }
    base.pathname = base.pathname.replace(/\/$/, '') + '/';
  } catch {
    return xmlResponse('Sitemap canonical URL is invalid.', 503, request.method === 'HEAD');
  }

  try {
    const db = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const [projects, items] = await Promise.all([
      fetchAll((from, to) =>
        db
          .from('portfolio_projects')
          .select('id,slug,created_at')
          .eq('published', true)
          .not('slug', 'is', null)
          .order('id', { ascending: true })
          .range(from, to),
      ),
      fetchAll((from, to) =>
        db
          .from('content_items')
          .select('id,content_type,slug,updated_at')
          .eq('status', 'published')
          .not('slug', 'is', null)
          .order('id', { ascending: true })
          .range(from, to),
      ),
    ]);

    if (projects.length + items.length > MAX_DYNAMIC_URLS) {
      throw new Error('Sitemap exceeds the 50,000 URL protocol limit.');
    }

    const entries = new Map<string, SitemapEntry>();
    const add = (path: string, lastmod?: unknown) => {
      const loc = makeUrl(base, path);
      const normalizedLastmod = validLastmod(lastmod);
      const existing = entries.get(loc);
      if (!existing || (normalizedLastmod && (!existing.lastmod || normalizedLastmod > existing.lastmod))) {
        entries.set(loc, { loc, ...(normalizedLastmod ? { lastmod: normalizedLastmod } : {}) });
      }
    };

    ['', 'about', 'projects', 'resources', 'collections', 'services'].forEach((path) => add(path));

    for (const project of projects) {
      if (typeof project.slug !== 'string' || !project.slug.trim()) continue;
      add(`work/${encodeURIComponent(project.slug.trim())}`, project.created_at);
    }

    const routes: Record<string, string> = {
      resource: 'resources',
      collection: 'collections',
      service: 'services',
    };

    for (const item of items) {
      const route = routes[item.content_type];
      if (!route || typeof item.slug !== 'string' || !item.slug.trim()) continue;
      add(`${route}/${encodeURIComponent(item.slug.trim())}`, item.updated_at);
    }

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...Array.from(entries.values(), (entry) => {
        const lastmod = entry.lastmod ? `<lastmod>${xmlEscape(entry.lastmod)}</lastmod>` : '';
        return `<url><loc>${xmlEscape(entry.loc)}</loc>${lastmod}</url>`;
      }),
      '</urlset>',
    ].join('');

    return xmlResponse(xml, 200, request.method === 'HEAD');
  } catch {
    return xmlResponse('Unable to generate sitemap.', 500, request.method === 'HEAD');
  }
});
