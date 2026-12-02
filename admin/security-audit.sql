-- READ-ONLY production security audit for the Noble Igwe portfolio.
-- Run in the Supabase SQL Editor after migrations. These statements do not modify data.

-- 1) Confirm the administrator function currently deployed.
select pg_get_functiondef('public.is_admin()'::regprocedure) as is_admin_definition;

-- 2) Check whether Row Level Security is enabled and forced on public tables.
select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
order by c.relname;

-- 3) Inspect every public-schema policy, including command, roles,
-- USING and WITH CHECK expressions. Remember that permissive policies are OR'ed.
select
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual as using_expression,
  with_check
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

-- 4) Inspect bucket visibility and upload limits.
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
order by id;

-- 5) Inspect every Storage policy. Verify public SELECT policies are bucket-scoped
-- and every INSERT/UPDATE/DELETE policy is restricted to public.is_admin().
select
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual as using_expression,
  with_check
from pg_policies
where schemaname = 'storage'
  and tablename = 'objects'
order by policyname;

-- 6) Check that the inquiry RPC is not executable by PUBLIC and is executable
-- only by the intended visitor roles. It must remain SECURITY DEFINER.
select
  p.oid::regprocedure as function_name,
  p.prosecdef as security_definer,
  p.proconfig as function_settings,
  p.proacl as function_acl
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = 'submit_project_inquiry';

-- 7) Verify there is no browser-facing service-role credential in repository code
-- separately with the GitHub Secret History Scan workflow. The publishable/anon
-- Supabase key in supabase-config.js is expected to be public; RLS is the boundary.


-- 8) Verify notification delivery columns and the private rate-limit table.
select
  column_name,
  data_type
from information_schema.columns
where table_schema = 'public'
  and table_name = 'project_inquiries'
  and column_name in ('notification_sent_at', 'notification_claimed_at')
order by column_name;

select
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname = 'edge_rate_limits';

-- 9) Verify only the service role can execute the private rate-limit RPC.
select
  p.oid::regprocedure as function_name,
  p.prosecdef as security_definer,
  p.proconfig as function_settings,
  p.proacl as function_acl
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = 'consume_edge_rate_limit';
