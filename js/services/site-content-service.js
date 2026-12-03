import { supabase } from '../lib/supabase.js';

const CONTENT_TABLES = Object.freeze({
  settings: 'site_settings',
  experience: 'experience',
  skills: 'skills',
  tools: 'tools',
});

export async function fetchPublicSiteContent() {
  const [settings, experience, skills, tools] = await Promise.all([
    supabase.from(CONTENT_TABLES.settings).select('key,value'),

    supabase.from(CONTENT_TABLES.experience).select('company,role,period_label,description,tag,sort_order').order('sort_order', { ascending: true }),

    supabase.from(CONTENT_TABLES.skills).select('title,description,kind,is_visible,sort_order').order('sort_order', { ascending: true }),

    supabase
      .from(CONTENT_TABLES.tools)
      .select('name,skill_category,sort_order,is_visible')
      .eq('is_visible', true)
      .order('sort_order', { ascending: true }),
  ]);

  return { settings, experience, skills, tools };
}
