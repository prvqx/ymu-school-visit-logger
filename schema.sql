-- =========================================================
-- YMU School Visit Logger — Supabase schema
-- Run this once in the Supabase SQL editor (or via the CLI)
-- =========================================================

-- 1. Table -------------------------------------------------
create table if not exists public.visits (
  id               bigint generated always as identity primary key,
  created_at       timestamp with time zone not null default now(),
  school           text not null,
  date             date not null,
  visit_type       text not null,
  notes            text,
  next_action      text,
  needs_follow_up  boolean not null default false
);

comment on table public.visits is 'One row per school visit logged by a YMU field rep.';

-- 2. Row Level Security -------------------------------------
-- RLS is OFF by default on new tables, but Supabase projects
-- created after Aug 2023 turn it ON by default. We enable it
-- explicitly and add permissive policies so the anon key
-- (used directly from the browser) can read and write.
--
-- ⚠️ These policies are intentionally open for a prototype/
-- internal tool. Before using this for anything sensitive,
-- replace them with policies scoped to an authenticated user
-- (see README.md, "Hardening the database").

alter table public.visits enable row level security;

drop policy if exists "Allow public read" on public.visits;
create policy "Allow public read"
  on public.visits
  for select
  to anon
  using (true);

drop policy if exists "Allow public insert" on public.visits;
create policy "Allow public insert"
  on public.visits
  for insert
  to anon
  with check (true);

-- 3. Helpful index for the "needs follow-up" filter ----------
create index if not exists visits_needs_follow_up_idx
  on public.visits (needs_follow_up);

create index if not exists visits_date_idx
  on public.visits (date desc);
