-- Production security hardening for the existing Noble Igwe portfolio.
-- Run this AFTER the existing schema and platform migrations.
-- This does not delete rows or change admin write permissions.

-- RLS policies are permissive by default (they are OR'ed together). Remove every
-- standalone SELECT policy on site_settings so older broad policies cannot widen
-- access beyond the allowlist below. The admin ALL policy is deliberately retained.
do $$
declare
  policy_row record;
begin
  for policy_row in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'site_settings'
      and cmd = 'SELECT'
  loop
    execute format('drop policy if exists %I on public.site_settings', policy_row.policyname);
  end loop;
end
$$;

create policy "Public can view approved site settings"
  on public.site_settings
  for select
  to anon, authenticated
  using (
    key in (
      'site_name','page_title','page_description','availability',
      'hero_label','hero_greeting','hero_roles','hero_tagline','hero_intro','hero_intro_label',
      'about_heading','about_text_1','about_text_2','about_page_heading','about_page_text',
      'contact_heading','contact_text','email',
      'linkedin_url','instagram_url','facebook_url','pinterest_url','x_url','whatsapp_url',
      'photo_url','logo_url','signature_url','signature_style','cv_url',
      'current_focus','currently_learning','about_stat_projects','about_stat_clients','about_stat_years',
      'homepage_show_featured_work','nav_order'
    )
    or left(key, 5) = 'page_'
    or left(key, 4) = 'nav_'
    or left(key, 7) = 'palette'
    or left(key, 8) = 'library_'
    or left(key, 14) = 'homepage_show_'
  );

-- Keep administrator access constrained to the existing is_admin() function.
-- Never place a Supabase service-role key in browser code or SQL committed to Git.
