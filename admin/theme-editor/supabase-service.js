import { supabase } from '../../js/lib/supabase.js';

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
    .select()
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
    .select()
    .single();
  if (error) throw error;
  return data;
}
