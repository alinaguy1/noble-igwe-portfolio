import { supabase } from '../../js/lib/supabase.js';
import { optimizeImageFile } from '../../js/image-optimizer.js';

export async function loadThemeRows() {
  const { data, error } = await supabase
    .from('site_themes')
    .select('mode,tokens,status,updated_at')
    .in('status', ['draft', 'published']);
  if (error) throw error;
  return data || [];
}

export async function saveThemeDraft(mode, tokens) {
  const { data, error } = await supabase
    .from('site_themes')
    .upsert({
      mode,
      status: 'draft',
      tokens,
      updated_at: new Date().toISOString(),
      updated_by: (await supabase.auth.getUser()).data.user?.id || null,
    }, { onConflict: 'mode,status' })
    .select('mode,status,tokens,updated_at')
    .single();
  if (error) throw error;
  return data;
}

export async function publishTheme(mode, tokens) {
  const { data, error } = await supabase
    .from('site_themes')
    .upsert({
      mode,
      status: 'published',
      tokens,
      updated_at: new Date().toISOString(),
      updated_by: (await supabase.auth.getUser()).data.user?.id || null,
    }, { onConflict: 'mode,status' })
    .select('mode,status')
    .single();
  if (error) throw error;
  return data;
}


const LOGO_BUCKET = 'portfolio-images';

export async function uploadThemeLogo(file) {
  if (!file) throw new Error('Choose a logo file first.');
  const extension = file.name.split('.').pop()?.toLowerCase() || '';
  const mime = file.type || (extension === 'svg' ? 'image/svg+xml' : '');
  const allowed = ['image/svg+xml', 'image/png', 'image/jpeg', 'image/webp'];
  if (!allowed.includes(mime)) throw new Error('Use an SVG, PNG, JPG or WebP logo file.');
  file = await optimizeImageFile(file, { maxDimension: 1400, quality: 0.9 });
  if (file.size > 5 * 1024 * 1024) throw new Error('Logo files must be 5 MB or smaller after optimization.');
  const safeName = file.name.toLowerCase().replace(/[^a-z0-9.-]+/g, '-');
  const path = `logos/${crypto.randomUUID()}-${safeName}`;
  const { error } = await supabase.storage.from(LOGO_BUCKET).upload(path, file, {
    cacheControl: '31536000',
    upsert: false,
    contentType: file.type || mime,
  });
  if (error) throw error;
  return supabase.storage.from(LOGO_BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function listThemeLogos() {
  const { data, error } = await supabase.storage.from(LOGO_BUCKET).list('logos', {
    limit: 100,
    sortBy: { column: 'created_at', order: 'desc' },
  });
  if (error) throw error;
  return (data || [])
    .filter((file) => file.name && !file.name.startsWith('.'))
    .map((file) => {
      const path = `logos/${file.name}`;
      return { name: file.name, url: supabase.storage.from(LOGO_BUCKET).getPublicUrl(path).data.publicUrl };
    });
}
