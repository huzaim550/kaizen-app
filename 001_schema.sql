-- ============================================================================
-- Kaizen: Appwrite -> Supabase schema
-- Run this in the Supabase Dashboard: SQL Editor -> New query -> Run
-- ============================================================================

-- ── watchlist ────────────────────────────────────────────────────────────
create table if not exists watchlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  anime_id text not null,
  english_name text,
  thumbnail_url text,
  date_added bigint not null,          -- epoch ms, matches your app's dateAdded
  unique (user_id, anime_id)
);

-- ── watch_history ────────────────────────────────────────────────────────
create table if not exists watch_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  anime_id text not null,
  episode_number text not null,
  audio_type text not null check (audio_type in ('sub', 'dub')),
  english_name text,
  thumbnail_url text,
  watched_at bigint not null,          -- epoch ms
  position integer default 0,
  duration integer default 0,
  unique (user_id, anime_id, episode_number, audio_type)
);

-- ── readlist ─────────────────────────────────────────────────────────────
create table if not exists readlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  manga_id text not null,
  title text,
  thumbnail_url text,
  date_added bigint not null,          -- epoch ms
  unique (user_id, manga_id)
);

-- ── read_history ─────────────────────────────────────────────────────────
create table if not exists read_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  manga_id text not null,
  chapter_number numeric not null default 0,
  title text,
  thumbnail_url text,
  page integer default 0,
  total_pages integer default 0,
  read_at bigint not null,             -- epoch ms
  unique (user_id, manga_id, chapter_number)
);

-- ── Row Level Security ──────────────────────────────────────────────────
-- Each user can only ever see/write their own rows. This replaces the
-- Permission.read/update/delete(Role.user(userId)) calls you did manually
-- per-document in syncEngine.ts — Postgres now enforces it on every query.

alter table watchlist enable row level security;
alter table watch_history enable row level security;
alter table readlist enable row level security;
alter table read_history enable row level security;

create policy "own rows only" on watchlist
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own rows only" on watch_history
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own rows only" on readlist
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own rows only" on read_history
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ── Helpful indexes ─────────────────────────────────────────────────────
create index if not exists idx_watchlist_user on watchlist(user_id);
create index if not exists idx_watch_history_user on watch_history(user_id);
create index if not exists idx_readlist_user on readlist(user_id);
create index if not exists idx_read_history_user on read_history(user_id);
