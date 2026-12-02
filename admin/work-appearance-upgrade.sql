-- Add editable presentation settings without changing existing work records.
-- Run once in Supabase SQL Editor; safe to re-run.
alter table public.categories
  add column if not exists design_settings jsonb not null default '{}'::jsonb;

alter table public.portfolio_projects
  add column if not exists design_settings jsonb not null default '{}'::jsonb;

comment on column public.categories.design_settings is
  'Admin-managed category presentation settings for the public Work category view.';
comment on column public.portfolio_projects.design_settings is
  'Admin-managed per-project image presentation settings for Work tiles and project previews.';
