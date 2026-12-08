import { supabase } from '../../js/lib/supabase.js';
import { prepareImageForUpload, MB } from '../../js/lib/image-optimizer.js';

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
    .upsert(
      {
        mode,
        status: 'draft',
        tokens,
        updated_at: new Date().toISOString(),
        updated_by: (await supabase.auth.getUser()).data.user?.id || null,
      },
      { onConflict: 'mode,status' },
    )
    .select('mode,tokens,status,updated_at')
    .single();
  if (error) throw error;
  return data;
}

export async function publishTheme(mode, tokens) {
  const { data, error } = await supabase
    .from('site_themes')
    .upsert(
      {
        mode,
        status: 'published',
        tokens,
        updated_at: new Date().toISOString(),
        updated_by: (await supabase.auth.getUser()).data.user?.id || null,
      },
      { onConflict: 'mode,status' },
    )
    .select('mode,tokens,status,updated_at')
    .single();
  if (error) throw error;
  return data;
}

const LOGO_BUCKET = 'portfolio-images';

export async function uploadThemeLogo(chosenFile) {
  if (!chosenFile) throw new Error('Choose a logo file first.');
  const extension = chosenFile.name.split('.').pop()?.toLowerCase() || '';
  const mime = chosenFile.type || (extension === 'svg' ? 'image/svg+xml' : '');
  const allowed = ['image/svg+xml', 'image/png', 'image/jpeg', 'image/webp'];
  if (!allowed.includes(mime)) throw new Error('Use an SVG, PNG, JPG or WebP logo file.');
  // Logos keep more detail than photos: 1400 px maximum at higher quality. SVG stays SVG.
  const { file } = await prepareImageForUpload(chosenFile, {
    profile: 'logo',
    maxBytes: 5 * MB,
    label: 'Logo file',
  });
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
      return {
        name: file.name,
        url: supabase.storage.from(LOGO_BUCKET).getPublicUrl(path).data.publicUrl,
      };
    });
}
