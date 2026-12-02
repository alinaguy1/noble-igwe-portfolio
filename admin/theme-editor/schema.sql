create table if not exists public.site_themes (
  id uuid primary key default gen_random_uuid(),
  mode text not null check (mode in ('light', 'dark')),
  tokens jsonb not null default '{}'::jsonb,
  status text not null check (status in ('draft', 'published')),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  constraint site_themes_mode_status_unique unique (mode, status)
);

alter table public.site_themes enable row level security;

drop policy if exists "Anyone can read published site themes" on public.site_themes;
create policy "Anyone can read published site themes"
  on public.site_themes for select
  using (status = 'published');

drop policy if exists "Admins can manage site themes" on public.site_themes;
drop policy if exists "Admins can read all site themes" on public.site_themes;
create policy "Admins can read all site themes"
  on public.site_themes for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Admins can insert site themes" on public.site_themes;
create policy "Admins can insert site themes"
  on public.site_themes for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update site themes" on public.site_themes;
create policy "Admins can update site themes"
  on public.site_themes for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke delete on public.site_themes from anon, authenticated;
grant select on public.site_themes to anon, authenticated;
grant insert, update on public.site_themes to authenticated;

insert into public.site_themes (mode, status, tokens)
values
  ('dark', 'published', '{}'::jsonb),
  ('light', 'published', '{}'::jsonb)
on conflict (mode, status) do nothing;
