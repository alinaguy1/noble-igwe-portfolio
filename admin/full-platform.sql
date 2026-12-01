-- Noble Igwe complete platform extension. Additive and re-runnable; preserves existing records.
-- Run after admin/supabase-schema.sql and admin/portfolio-upgrades.sql.

-- Existing portfolio project enhancements are consolidated here for one final migration.
-- Selected projects and reusable case-study content.
-- Safe to run repeatedly. Existing portfolio rows and image paths are preserved.
alter table public.portfolio_projects
  add column if not exists slug text,
  add column if not exists is_selected boolean not null default false,
  add column if not exists role text not null default '',
  add column if not exists tools text not null default '',
  add column if not exists project_url text not null default '',
  add column if not exists case_study_enabled boolean not null default false,
  add column if not exists case_study_overview text not null default '',
  add column if not exists case_study_challenge text not null default '',
  add column if not exists case_study_approach text not null default '',
  add column if not exists case_study_process text not null default '',
  add column if not exists case_study_outcome text not null default '';

-- Give existing rows stable clean URL identifiers without changing their content.
update public.portfolio_projects
set slug = trim(both '-' from regexp_replace(lower(coalesce(title, 'project')) || '-' || id::text, '[^a-z0-9]+', '-', 'g'))
where slug is null or slug = '';

create unique index if not exists portfolio_projects_slug_uidx
  on public.portfolio_projects (slug);
create index if not exists portfolio_projects_selected_published_idx
  on public.portfolio_projects (is_selected, published, created_at desc);

-- Public visitors can read only published work. Existing admin policy remains in force.

-- Additional platform content tables and policies.

create table if not exists public.content_items (
  id uuid primary key default gen_random_uuid(),
  content_type text not null check (content_type in ('journal','resource','collection','service','testimonial','milestone','exploring','experiment')),
  title text not null,
  slug text not null,
  excerpt text not null default '',
  body text not null default '',
  image_url text not null default '',
  category text not null default '',
  tags text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft','published')),
  featured boolean not null default false,
  sort_order integer not null default 0,
  external_url text not null default '',
  download_url text not null default '',
  price_text text not null default '',
  item_date date,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(content_type, slug)
);
alter table public.content_items drop constraint if exists content_items_content_type_check;
alter table public.content_items add constraint content_items_content_type_check
  check (content_type in ('journal','resource','collection','service','testimonial','milestone','exploring','experiment'));
create index if not exists content_items_public_idx on public.content_items(content_type,status,featured,sort_order,created_at desc);
create index if not exists content_items_slug_idx on public.content_items(content_type,slug);
alter table public.content_items enable row level security;
drop policy if exists content_items_public_read on public.content_items;
create policy content_items_public_read on public.content_items for select to anon, authenticated using (status='published');
drop policy if exists content_items_admin_all on public.content_items;
create policy content_items_admin_all on public.content_items for all to authenticated using (public.is_admin()) with check (public.is_admin());

create table if not exists public.public_feedback (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  email text not null default '',
  message text not null check (char_length(message) between 5 and 2000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);
alter table public.public_feedback enable row level security;
drop policy if exists feedback_public_submit on public.public_feedback;
create policy feedback_public_submit on public.public_feedback for insert to anon,authenticated with check (status='pending' and email='');
drop policy if exists feedback_public_approved on public.public_feedback;
create policy feedback_public_approved on public.public_feedback for select to anon,authenticated using (status='approved');
drop policy if exists feedback_admin_all on public.public_feedback;
create policy feedback_admin_all on public.public_feedback for all to authenticated using (public.is_admin()) with check (public.is_admin());

create table if not exists public.project_inquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  organisation text not null default '',
  project_type text not null default '',
  description text not null,
  budget text not null default '',
  timeline text not null default '',
  reference_urls text not null default '',
  status text not null default 'new' check (status in ('new','reviewed','in_progress','completed','archived')),
  created_at timestamptz not null default now()
);
alter table public.project_inquiries enable row level security;
drop policy if exists inquiries_public_submit on public.project_inquiries; -- submissions go through the validated SECURITY DEFINER RPC below
drop policy if exists inquiries_admin_all on public.project_inquiries;
create policy inquiries_admin_all on public.project_inquiries for all to authenticated using (public.is_admin()) with check (public.is_admin());

create table if not exists public.analytics_events (
  id bigint generated always as identity primary key,
  event_name text not null check (event_name in ('page_view','project_view','journal_view','resource_download','external_click','inquiry_submit','feedback_submit')),
  path text not null default '/',
  label text not null default '',
  session_id text not null,
  device text not null default 'unknown' check (device in ('mobile','tablet','desktop','unknown')),
  referrer_host text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists analytics_events_created_idx on public.analytics_events(created_at desc);
create index if not exists analytics_events_name_idx on public.analytics_events(event_name,created_at desc);
alter table public.analytics_events enable row level security;
drop policy if exists analytics_public_insert on public.analytics_events;
create policy analytics_public_insert on public.analytics_events for insert to anon,authenticated with check (char_length(session_id) between 8 and 80);
drop policy if exists analytics_admin_read on public.analytics_events;
create policy analytics_admin_read on public.analytics_events for select to authenticated using (public.is_admin());

-- Keep visitor contact details private. No public SELECT policies exist for inquiries.
-- Reuse the existing portfolio-images bucket; do not create duplicate buckets.

alter table public.portfolio_projects add column if not exists gallery_urls text[] not null default '{}';


-- Expose only non-sensitive homepage status settings to public visitors.
drop policy if exists "Public can view portfolio homepage status" on public.site_settings;
create policy "Public can view portfolio homepage status"
  on public.site_settings for select to anon, authenticated
  using (key in ('hero_intro_label','current_focus','currently_learning','availability'));

-- Private admin-only configuration. Do not store private recipient addresses in public site_settings.
create table if not exists public.admin_settings (key text primary key, value text not null default '', updated_at timestamptz not null default now());
alter table public.admin_settings enable row level security;
drop policy if exists admin_settings_admin_only on public.admin_settings;
create policy admin_settings_admin_only on public.admin_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Insert inquiries through a narrow RPC so anonymous visitors can receive a
-- confirmation response without gaining SELECT access to private inquiry rows.
create or replace function public.submit_project_inquiry(
  p_name text, p_email text, p_organisation text default '', p_project_type text default '',
  p_description text default '', p_budget text default '', p_timeline text default '', p_reference_urls text default ''
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare new_id uuid;
begin
  if char_length(trim(coalesce(p_name,''))) not between 2 and 100 then raise exception 'Please provide a valid name.'; end if;
  if char_length(trim(coalesce(p_email,''))) < 5 or p_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then raise exception 'Please provide a valid email address.'; end if;
  if char_length(trim(coalesce(p_description,''))) not between 10 and 5000 then raise exception 'Please provide a project description.'; end if;
  insert into public.project_inquiries(name,email,organisation,project_type,description,budget,timeline,reference_urls)
  values(trim(p_name),trim(p_email),left(coalesce(p_organisation,''),150),left(coalesce(p_project_type,''),100),trim(p_description),left(coalesce(p_budget,''),100),left(coalesce(p_timeline,''),100),left(coalesce(p_reference_urls,''),1000))
  returning id into new_id;
  return new_id;
end; $$;
revoke all on function public.submit_project_inquiry(text,text,text,text,text,text,text,text) from public;
grant execute on function public.submit_project_inquiry(text,text,text,text,text,text,text,text) to anon, authenticated;

-- Dedicated public-download bucket; portfolio imagery remains in portfolio-images.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('site-downloads','site-downloads',true,20971520,array[
  'application/pdf','application/zip','application/x-zip-compressed','text/csv',
  'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation'
])
on conflict (id) do update set public=true,file_size_limit=20971520,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists site_downloads_public_read on storage.objects;
create policy site_downloads_public_read on storage.objects for select to anon,authenticated using (bucket_id='site-downloads');
drop policy if exists site_downloads_admin_insert on storage.objects;
create policy site_downloads_admin_insert on storage.objects for insert to authenticated with check (bucket_id='site-downloads' and public.is_admin());
drop policy if exists site_downloads_admin_update on storage.objects;
create policy site_downloads_admin_update on storage.objects for update to authenticated using (bucket_id='site-downloads' and public.is_admin()) with check (bucket_id='site-downloads' and public.is_admin());
drop policy if exists site_downloads_admin_delete on storage.objects;
create policy site_downloads_admin_delete on storage.objects for delete to authenticated using (bucket_id='site-downloads' and public.is_admin());

alter table public.project_inquiries add column if not exists notification_sent_at timestamptz;


create or replace function public.set_content_item_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end; $$;
drop trigger if exists content_items_updated_at on public.content_items;
create trigger content_items_updated_at before update on public.content_items for each row execute function public.set_content_item_updated_at();

alter table public.portfolio_projects add column if not exists sort_order integer not null default 0;

-- Reusable folders and grouped assets inside every portfolio project.
create table if not exists public.portfolio_asset_groups (
  id uuid primary key default gen_random_uuid(),
  project_id bigint not null references public.portfolio_projects(id) on delete cascade,
  title text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists portfolio_asset_groups_project_idx on public.portfolio_asset_groups(project_id, sort_order, created_at);
create table if not exists public.portfolio_assets (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.portfolio_asset_groups(id) on delete cascade,
  title text not null default '',
  image_url text not null,
  image_path text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists portfolio_assets_group_idx on public.portfolio_assets(group_id, sort_order, created_at);
alter table public.portfolio_asset_groups enable row level security;
alter table public.portfolio_assets enable row level security;
drop policy if exists portfolio_asset_groups_public_read on public.portfolio_asset_groups;
create policy portfolio_asset_groups_public_read on public.portfolio_asset_groups for select to anon, authenticated
using (exists (select 1 from public.portfolio_projects p where p.id=project_id and p.published=true));
drop policy if exists portfolio_asset_groups_admin_all on public.portfolio_asset_groups;
create policy portfolio_asset_groups_admin_all on public.portfolio_asset_groups for all to authenticated
using (public.is_admin()) with check (public.is_admin());
drop policy if exists portfolio_assets_public_read on public.portfolio_assets;
create policy portfolio_assets_public_read on public.portfolio_assets for select to anon, authenticated
using (exists (
  select 1 from public.portfolio_asset_groups g
  join public.portfolio_projects p on p.id=g.project_id
  where g.id=group_id and p.published=true
));
drop policy if exists portfolio_assets_admin_all on public.portfolio_assets;
create policy portfolio_assets_admin_all on public.portfolio_assets for all to authenticated
using (public.is_admin()) with check (public.is_admin());

 
-- Let each portfolio project choose between a normal image and a grouped folder.
alter table public.portfolio_projects
  add column if not exists display_mode text not null default 'image';

alter table public.portfolio_projects
  drop constraint if exists portfolio_projects_display_mode_check;
alter table public.portfolio_projects
  add constraint portfolio_projects_display_mode_check
  check (display_mode in ('image', 'folder'));
