-- Public read access for the editable Library copy, navigation labels and visual palette.
-- Run once in Supabase SQL Editor. Existing admin access is unchanged.
drop policy if exists "Public can view library and theme settings" on public.site_settings;
create policy "Public can view library and theme settings"
  on public.site_settings
  for select
  to anon, authenticated
  using (key in (
    'library_kicker','library_title','library_intro',
    'library_search_placeholder','library_category_label','library_empty_message',
    'library_footer_text','library_footer_link',
    'nav_home','nav_about','nav_work','nav_library','nav_experience','nav_contact',
    'palette_blue','palette_red',
    'palette_dark_bg','palette_dark_panel','palette_dark_text',
    'palette_light_bg','palette_light_panel','palette_light_text'
  ));
