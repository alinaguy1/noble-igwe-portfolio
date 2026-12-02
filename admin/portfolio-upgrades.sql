-- Noble Igwe portfolio upgrades
-- Run AFTER the existing admin/supabase-schema.sql.
-- Reuses public.is_admin() from the existing portfolio setup.

-- Existing skills table drives the blue skills ticker.
alter table public.skills add column if not exists sort_order integer not null default 0;
alter table public.skills add column if not exists is_visible boolean not null default true;

-- Hidden skills stay available to the administrator but are not publicly readable.
drop policy if exists "Public can view skills" on public.skills;
create policy "Public can view skills" on public.skills
  for select to anon, authenticated using (is_visible = true);

create table if not exists public.tools (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  sort_order integer not null default 0,
  is_visible boolean not null default true,
  name text not null,
  icon_url text,
  skill_category text not null default ''
);

alter table public.tools add column if not exists skill_category text not null default '';

-- Ensure the five public-facing expertise categories exist.
insert into public.skills (kind, title, description, level, sort_order, is_visible)
select seed.kind, seed.title, seed.description, '', seed.sort_order, true
from (values
  ('capability','Brand identity & logo design','Building recognisable visual foundations for brands.',1),
  ('capability','Marketing & advertising','Creating clear, compelling campaign communication.',2),
  ('capability','Social media & digital design','Designing consistent visuals for digital touchpoints.',3),
  ('capability','Typography & print design','Using hierarchy, layout and detail to make messages land.',4),
  ('capability','Web development','Building responsive, accessible websites and interactive digital experiences.',5)
) as seed(kind,title,description,sort_order)
where not exists (
  select 1 from public.skills existing
  where existing.kind = seed.kind and lower(trim(existing.title)) = lower(trim(seed.title))
);

-- Repair older tool rows that were created before skill_category existed or
-- were saved without a category. This keeps them associated with the right skill.
update public.tools as existing
set skill_category = seed.skill_category
from (values
  ('Adobe Illustrator','Brand identity & logo design'),
  ('CorelDRAW','Brand identity & logo design'),
  ('Figma','Brand identity & logo design'),
  ('Adobe Photoshop','Marketing & advertising'),
  ('Adobe Illustrator','Marketing & advertising'),
  ('Canva','Marketing & advertising'),
  ('Adobe Photoshop','Social media & digital design'),
  ('Canva','Social media & digital design'),
  ('Figma','Social media & digital design'),
  ('Adobe InDesign','Typography & print design'),
  ('CorelDRAW','Typography & print design'),
  ('Adobe Illustrator','Typography & print design'),
  ('HTML','Web development'),
  ('CSS','Web development'),
  ('JavaScript','Web development'),
  ('React','Web development'),
  ('Supabase','Web development')
) as seed(name, skill_category)
where lower(trim(existing.name)) = lower(trim(seed.name))
  and coalesce(trim(existing.skill_category), '') = '';

-- Associate practical starter tools with each expertise category. Re-running this
-- migration will not create duplicate name/category pairs.
insert into public.tools (name, skill_category, sort_order, is_visible)
select seed.name, seed.skill_category, seed.sort_order, true
from (values
  ('Adobe Illustrator','Brand identity & logo design',1),
  ('CorelDRAW','Brand identity & logo design',2),
  ('Figma','Brand identity & logo design',3),
  ('Adobe Photoshop','Marketing & advertising',1),
  ('Adobe Illustrator','Marketing & advertising',2),
  ('Canva','Marketing & advertising',3),
  ('Adobe Photoshop','Social media & digital design',1),
  ('Canva','Social media & digital design',2),
  ('Figma','Social media & digital design',3),
  ('Adobe InDesign','Typography & print design',1),
  ('CorelDRAW','Typography & print design',2),
  ('Adobe Illustrator','Typography & print design',3),
  ('HTML','Web development',1),
  ('CSS','Web development',2),
  ('JavaScript','Web development',3),
  ('React','Web development',4),
  ('Supabase','Web development',5)
) as seed(name,skill_category,sort_order)
where not exists (
  select 1 from public.tools existing
  where lower(trim(existing.name)) = lower(trim(seed.name))
    and lower(trim(existing.skill_category)) = lower(trim(seed.skill_category))
);

-- Move legacy tools that were stored in public.skills into the dedicated tools table.
-- The NOT EXISTS check makes this safe to run more than once.
insert into public.tools (name, sort_order, is_visible, skill_category)
select old.title, old.sort_order, coalesce(old.is_visible, true), ''
from public.skills old
where old.kind = 'tool'
  and nullif(trim(old.title), '') is not null
  and not exists (
    select 1 from public.tools current_tool
    where lower(trim(current_tool.name)) = lower(trim(old.title))
  );

create table if not exists public.websites (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  sort_order integer not null default 0,
  is_visible boolean not null default true,
  title text not null,
  description text not null default '',
  url text not null,
  image_url text,
  tech_tags text[] not null default '{}',
  is_featured boolean not null default false
);

create table if not exists public.tech_stack (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  sort_order integer not null default 0,
  is_visible boolean not null default true,
  name text not null,
  icon_url text,
  description text not null default ''
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  sort_order integer not null default 0,
  is_visible boolean not null default true,
  title text not null,
  description text not null default '',
  cover_url text,
  product_type text not null default 'material' check (product_type in ('book','material')),
  price_text text,
  buy_url text not null
);

create table if not exists public.tutorials (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  sort_order integer not null default 0,
  is_visible boolean not null default true,
  title text not null,
  description text not null default '',
  video_url text not null,
  thumbnail_url text,
  category text not null default ''
);

-- Seed the requested starter stack without duplicating entries on re-runs.
insert into public.tech_stack (name, sort_order, is_visible)
select seed.name, seed.sort_order, true
from (values ('HTML',1),('CSS',2),('JavaScript',3),('Node.js',4),('Supabase',5)) as seed(name,sort_order)
where not exists (select 1 from public.tech_stack existing where lower(existing.name)=lower(seed.name));

-- Enable RLS on all new tables. Public can read; the same designated admin
-- used by the existing dashboard can insert, update and delete.
alter table public.tools enable row level security;
alter table public.websites enable row level security;
alter table public.tech_stack enable row level security;
alter table public.products enable row level security;
alter table public.tutorials enable row level security;

do $$
declare t text;
begin
  foreach t in array array['tools','websites','tech_stack','products','tutorials'] loop
    execute format('drop policy if exists %I on public.%I', t || '_public_read', t);
    execute format('create policy %I on public.%I for select to anon, authenticated using (is_visible = true)', t || '_public_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_admin())', t || '_admin_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_insert', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_admin())', t || '_admin_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_update', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())', t || '_admin_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_delete', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_admin())', t || '_admin_delete', t);
  end loop;
end $$;

-- Public image buckets. The bucket is public for image display; writes remain
-- restricted to the administrator account configured in public.is_admin().
insert into storage.buckets (id, name, public)
values
  ('website-images','website-images',true),
  ('tech-icons','tech-icons',true),
  ('product-images','product-images',true),
  ('tutorial-thumbnails','tutorial-thumbnails',true)
on conflict (id) do update set public = excluded.public;

drop policy if exists "Public can view website images" on storage.objects;
create policy "Public can view website images" on storage.objects
  for select to anon, authenticated using (bucket_id = 'website-images');
drop policy if exists "Admin can upload website images" on storage.objects;
create policy "Admin can upload website images" on storage.objects
  for insert to authenticated with check (bucket_id = 'website-images' and public.is_admin());
drop policy if exists "Admin can update website images" on storage.objects;
create policy "Admin can update website images" on storage.objects
  for update to authenticated using (bucket_id = 'website-images' and public.is_admin())
  with check (bucket_id = 'website-images' and public.is_admin());
drop policy if exists "Admin can delete website images" on storage.objects;
create policy "Admin can delete website images" on storage.objects
  for delete to authenticated using (bucket_id = 'website-images' and public.is_admin());

drop policy if exists "Public can view tech icons" on storage.objects;
create policy "Public can view tech icons" on storage.objects
  for select to anon, authenticated using (bucket_id = 'tech-icons');
drop policy if exists "Admin can upload tech icons" on storage.objects;
create policy "Admin can upload tech icons" on storage.objects
  for insert to authenticated with check (bucket_id = 'tech-icons' and public.is_admin());
drop policy if exists "Admin can update tech icons" on storage.objects;
create policy "Admin can update tech icons" on storage.objects
  for update to authenticated using (bucket_id = 'tech-icons' and public.is_admin())
  with check (bucket_id = 'tech-icons' and public.is_admin());
drop policy if exists "Admin can delete tech icons" on storage.objects;
create policy "Admin can delete tech icons" on storage.objects
  for delete to authenticated using (bucket_id = 'tech-icons' and public.is_admin());

drop policy if exists "Public can view product images" on storage.objects;
create policy "Public can view product images" on storage.objects
  for select to anon, authenticated using (bucket_id = 'product-images');
drop policy if exists "Admin can upload product images" on storage.objects;
create policy "Admin can upload product images" on storage.objects
  for insert to authenticated with check (bucket_id = 'product-images' and public.is_admin());
drop policy if exists "Admin can update product images" on storage.objects;
create policy "Admin can update product images" on storage.objects
  for update to authenticated using (bucket_id = 'product-images' and public.is_admin())
  with check (bucket_id = 'product-images' and public.is_admin());
drop policy if exists "Admin can delete product images" on storage.objects;
create policy "Admin can delete product images" on storage.objects
  for delete to authenticated using (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "Public can view tutorial thumbnails" on storage.objects;
create policy "Public can view tutorial thumbnails" on storage.objects
  for select to anon, authenticated using (bucket_id = 'tutorial-thumbnails');
drop policy if exists "Admin can upload tutorial thumbnails" on storage.objects;
create policy "Admin can upload tutorial thumbnails" on storage.objects
  for insert to authenticated with check (bucket_id = 'tutorial-thumbnails' and public.is_admin());
drop policy if exists "Admin can update tutorial thumbnails" on storage.objects;
create policy "Admin can update tutorial thumbnails" on storage.objects
  for update to authenticated using (bucket_id = 'tutorial-thumbnails' and public.is_admin())
  with check (bucket_id = 'tutorial-thumbnails' and public.is_admin());
drop policy if exists "Admin can delete tutorial thumbnails" on storage.objects;
create policy "Admin can delete tutorial thumbnails" on storage.objects
  for delete to authenticated using (bucket_id = 'tutorial-thumbnails' and public.is_admin());
