-- Public visitors need to read the editable page appearance values and navigation order.
-- Run once in Supabase SQL Editor. Authenticated admin permissions remain unchanged.
drop policy if exists "Public can view page appearance settings" on public.site_settings;
create policy "Public can view page appearance settings"
  on public.site_settings
  for select
  to anon, authenticated
  using (
    left(key, 5) = 'page_'
    or key = 'nav_order'
  );
