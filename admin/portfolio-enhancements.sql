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
