import { supabase } from '../lib/supabase.js';
import { sharedQuery } from '../lib/data-cache.js';

const CONTENT_TABLES = Object.freeze({
  settings: 'site_settings',
  experience: 'experience',
  skills: 'skills',
  tools: 'tools',
});

// Every public script that needs site settings, skills or tools goes through these helpers,
// so each table is requested once per page load no matter how many scripts need it.
export const fetchSiteSettings = () =>
  sharedQuery('site_settings', () => supabase.from(CONTENT_TABLES.settings).select('key,value'));

export const fetchExperience = () =>
  sharedQuery('experience', () =>
    supabase
      .from(CONTENT_TABLES.experience)
      .select('company,role,period_label,description,tag,sort_order')
      .order('sort_order', { ascending: true }),
  );

export const fetchSkills = () =>
  sharedQuery('skills', () =>
    supabase
      .from(CONTENT_TABLES.skills)
      .select('kind,title,description,sort_order,is_visible')
      .order('sort_order', { ascending: true }),
  );

export const fetchVisibleTools = () =>
  sharedQuery('tools', () =>
    supabase
      .from(CONTENT_TABLES.tools)
      .select('name,skill_category,sort_order,is_visible')
      .eq('is_visible', true)
      .order('sort_order', { ascending: true }),
  );

export async function fetchPublicSiteContent() {
  const [settings, experience, skills, tools] = await Promise.all([
    fetchSiteSettings(),
    fetchExperience(),
    fetchSkills(),
    fetchVisibleTools(),
  ]);

  return { settings, experience, skills, tools };
}
