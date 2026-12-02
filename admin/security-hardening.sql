-- Production security hardening for the existing Noble Igwe portfolio.
-- Run this AFTER admin/supabase-schema.sql, admin/portfolio-upgrades.sql,
-- admin/full-platform.sql, and any optional site-settings migrations.
-- This migration does not delete rows or change administrator write permissions.
--
-- RLS policies are permissive by default (they are OR'ed together). Remove every
-- standalone SELECT policy on the affected tables so an older broad policy cannot
-- widen public access. FOR ALL administrator policies are deliberately retained.

do $$
declare
  policy_row record;
begin
  for policy_row in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = any (array[
        'site_settings','skills','tools','websites','tech_stack','products','tutorials',
        'categories','portfolio_projects','content_items','public_feedback',
        'portfolio_asset_groups','portfolio_assets','analytics_events','project_inquiries','admin_settings'
      ])
      and cmd = 'SELECT'
  loop
    execute format(
      'drop policy if exists %I on %I.%I',
      policy_row.policyname,
      policy_row.schemaname,
      policy_row.tablename
    );
  end loop;
end
$$;

-- Visitors can read only the settings used to render the public website.
-- Private recipient addresses and admin configuration belong in admin_settings.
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

-- Restore the intended published/approved visibility rules for the other
-- public-facing tables. Existing FOR ALL admin policies are retained.
create policy "Public can view categories"
  on public.categories for select to anon, authenticated using (true);
create policy "Public can view published portfolio projects"
  on public.portfolio_projects for select to anon, authenticated using (published = true);
create policy content_items_public_read
  on public.content_items for select to anon, authenticated using (status = 'published');
create policy feedback_public_approved
  on public.public_feedback for select to anon, authenticated using (status = 'approved');
create policy portfolio_asset_groups_public_read
  on public.portfolio_asset_groups for select to anon, authenticated
  using (exists (
    select 1 from public.portfolio_projects p
    where p.id = project_id and p.published = true
  ));
create policy portfolio_assets_public_read
  on public.portfolio_assets for select to anon, authenticated
  using (exists (
    select 1
    from public.portfolio_asset_groups g
    join public.portfolio_projects p on p.id = g.project_id
    where g.id = group_id and p.published = true
  ));
create policy analytics_admin_read
  on public.analytics_events for select to authenticated using (public.is_admin());

-- No visitor SELECT policy is recreated for project_inquiries or admin_settings.
-- Their existing FOR ALL administrator policies remain the only read access.

-- Public listings expose visible records only. The existing FOR ALL admin
-- policies continue to grant the designated administrator full management access.
create policy "Public can view skills"
  on public.skills
  for select to anon, authenticated
  using (is_visible = true);

do $$
declare
  table_name text;
begin
  foreach table_name in array array['tools','websites','tech_stack','products','tutorials'] loop
    execute format(
      'create policy %I on public.%I for select to anon, authenticated using (is_visible = true)',
      table_name || '_public_read', table_name
    );
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.is_admin())',
      table_name || '_admin_read', table_name
    );
  end loop;
end
$$;

-- public.is_admin() remains the single authority for administrator access.
-- Its UUID is an Auth user identifier, not a password, API key, or service secret.
-- Verify the UUID against Supabase Authentication > Users before applying migrations.
-- Never put a service-role key in browser code or committed SQL.
