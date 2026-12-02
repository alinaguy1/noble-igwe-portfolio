-- Edge Function hardening for public inquiry notifications.
-- Run once in the Supabase SQL Editor after the existing full-platform migration.
-- This migration is additive and does not alter existing inquiry records.

alter table public.project_inquiries
  add column if not exists notification_claimed_at timestamptz;

create table if not exists public.edge_rate_limits (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null,
  request_count integer not null check (request_count >= 0),
  updated_at timestamptz not null default now()
);

create index if not exists edge_rate_limits_updated_at_idx
  on public.edge_rate_limits (updated_at);

alter table public.edge_rate_limits enable row level security;
revoke all on public.edge_rate_limits from public, anon, authenticated;
grant all on public.edge_rate_limits to service_role;

create or replace function public.consume_edge_rate_limit(
  p_key_hash text,
  p_max_requests integer default 10,
  p_window_seconds integer default 600
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog
as $function$
declare
  current_count integer;
  current_time timestamptz := clock_timestamp();
begin
  if p_key_hash !~ '^[0-9a-f]{64}$'
    or p_max_requests not between 1 and 100
    or p_window_seconds not between 60 and 3600 then
    raise exception 'Invalid rate limit parameters.';
  end if;

  insert into public.edge_rate_limits (
    key_hash, window_started_at, request_count, updated_at
  )
  values (p_key_hash, current_time, 1, current_time)
  on conflict (key_hash) do update
  set
    window_started_at = case
      when public.edge_rate_limits.window_started_at
        <= current_time - make_interval(secs => p_window_seconds)
      then current_time
      else public.edge_rate_limits.window_started_at
    end,
    request_count = case
      when public.edge_rate_limits.window_started_at
        <= current_time - make_interval(secs => p_window_seconds)
      then 1
      else public.edge_rate_limits.request_count + 1
    end,
    updated_at = current_time
  returning request_count into current_count;

  delete from public.edge_rate_limits
  where updated_at < current_time - interval '2 days';

  return current_count <= p_max_requests;
end;
$function$;

revoke all on function public.consume_edge_rate_limit(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_edge_rate_limit(text, integer, integer)
  to service_role;


-- The public inquiry RPC can be called without loading the website. Add a modest
-- per-email submission limit as a second layer alongside the form honeypot.
create index if not exists project_inquiries_email_created_idx
  on public.project_inquiries (lower(email), created_at desc);

create or replace function public.submit_project_inquiry(
  p_name text,
  p_email text,
  p_organisation text default '',
  p_project_type text default '',
  p_description text default '',
  p_budget text default '',
  p_timeline text default '',
  p_reference_urls text default ''
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog
as $function$
declare
  new_id uuid;
  recent_count integer;
begin
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 100 then
    raise exception 'Please provide a valid name.';
  end if;

  if char_length(trim(coalesce(p_email, ''))) < 5
    or p_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then
    raise exception 'Please provide a valid email address.';
  end if;

  if char_length(trim(coalesce(p_description, ''))) not between 10 and 5000 then
    raise exception 'Please provide a project description.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(lower(trim(p_email)), 0));

  select count(*) into recent_count
  from public.project_inquiries
  where lower(email) = lower(trim(p_email))
    and created_at > now() - interval '15 minutes';

  if recent_count >= 3 then
    raise exception 'Please wait before submitting another inquiry.';
  end if;

  insert into public.project_inquiries (
    name, email, organisation, project_type, description, budget, timeline, reference_urls
  )
  values (
    trim(p_name),
    trim(p_email),
    left(coalesce(p_organisation, ''), 150),
    left(coalesce(p_project_type, ''), 100),
    trim(p_description),
    left(coalesce(p_budget, ''), 100),
    left(coalesce(p_timeline, ''), 100),
    left(coalesce(p_reference_urls, ''), 1000)
  )
  returning id into new_id;

  return new_id;
end;
$function$;

revoke all on function public.submit_project_inquiry(text, text, text, text, text, text, text, text)
  from public;
grant execute on function public.submit_project_inquiry(text, text, text, text, text, text, text, text)
  to anon, authenticated;
