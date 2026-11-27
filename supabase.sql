-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.

create extension if not exists pgcrypto;

create table if not exists public.campaigns (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  summary      text not null default '',
  description  text not null default '',
  payout       text not null default '',
  platforms    text[] not null default '{}',
  requirements text not null default '',
  deadline     date,
  image_url    text not null default '',
  status       text not null default 'draft' check (status in ('draft', 'published')),
  created_at   timestamptz not null default now()
);

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

alter table public.campaigns enable row level security;
alter table public.admins    enable row level security;

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;

-- Everyone (logged out too) can read published campaigns only.
create policy "public reads published" on public.campaigns
  for select using (status = 'published');

-- Only admins can read drafts and change anything.
create policy "admin reads all" on public.campaigns
  for select to authenticated using (public.is_admin());
create policy "admin inserts" on public.campaigns
  for insert to authenticated with check (public.is_admin());
create policy "admin updates" on public.campaigns
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin deletes" on public.campaigns
  for delete to authenticated using (public.is_admin());

-- A signed-in user can see whether they themselves are an admin.
create policy "read own admin row" on public.admins
  for select to authenticated using (user_id = auth.uid());

-- AFTER you create your admin user (see README step 3), run this with YOUR email:
-- insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';
