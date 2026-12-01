-- Add Creative Experiments to the existing content library.
-- Run once in Supabase SQL Editor after the platform content_items table exists.
-- Safe to re-run; no existing content is deleted or changed.
alter table public.content_items
  drop constraint if exists content_items_content_type_check;

alter table public.content_items
  add constraint content_items_content_type_check
  check (content_type in (
    'journal',
    'resource',
    'collection',
    'service',
    'testimonial',
    'milestone',
    'exploring',
    'experiment'
  ));

-- Expose only the non-sensitive homepage status fields to public visitors.
-- Existing admin policies and other site settings remain unchanged.
drop policy if exists "Public can view portfolio homepage status" on public.site_settings;
create policy "Public can view portfolio homepage status"
  on public.site_settings for select to anon, authenticated
  using (key in ('hero_intro_label','current_focus','currently_learning','availability'));
