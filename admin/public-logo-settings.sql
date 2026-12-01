-- Allow public pages to read only the two non-sensitive logo URLs.
-- This is required for the visitor-facing logo switcher to use logos uploaded
-- from Admin > Site content. Existing admin policies are unchanged.
drop policy if exists "Public can view portfolio appearance settings" on public.site_settings;

create policy "Public can view portfolio appearance settings"
  on public.site_settings
  for select
  to anon, authenticated
  using (key in ('logo_url', 'light_logo_url', 'signature_url', 'light_signature_url'));
