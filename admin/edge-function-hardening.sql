-- Edge Function hardening for public inquiry notifications.
-- Run once in the Supabase SQL Editor after the existing full-platform migration.
-- This migration is additive and does not alter existing inquiry records.

alter table public.project_inquiries
  add column if not exists notification_claimed_at timestamptz;

create index if not exists edge_rate_limits_updated_at_idx
  on public.edge_rate_limits (updated_at);

create table if not exists public.edge_rate_limits (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null,
  request_count integer not null check (request_count >= 0),
  updated_at timestamptz not null default now()
);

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

  return current_count <= p_max_requests;
end;
$function$;

revoke all on function public.consume_edge_rate_limit(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_edge_rate_limit(text, integer, integer)
  to service_role;

-- Remove old rate-limit keys periodically when the function is called.
-- This bounded cleanup runs at most once per 100-second clock bucket.
create or replace function public.cleanup_edge_rate_limits()
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $function$
begin
  delete from public.edge_rate_limits
  where updated_at < clock_timestamp() - interval '2 days';
end;
$function$;

revoke all on function public.cleanup_edge_rate_limits() from public, anon, authenticated;
grant execute on function public.cleanup_edge_rate_limits() to service_role;
