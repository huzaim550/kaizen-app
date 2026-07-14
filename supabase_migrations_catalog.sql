-- ============================================================
-- Manzar catalog migration — movies & series stored on your CDN
-- Run this in the Supabase SQL editor (Dashboard → SQL Editor).
--
-- Video/image columns store PATHS relative to the CDN root
-- (e.g. 'movies/inception-2010/video.mp4'); the app prefixes
-- https://cdn.manzaronline.site/ at runtime.
-- ============================================================

create extension if not exists pgcrypto;

-- Movies and series
create table if not exists public.titles (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,             -- 'inception-2010', 'breaking-bad'
  type        text not null check (type in ('movie', 'series')),
  name        text not null,
  overview    text,
  genres      text[] default '{}',
  year        int,
  rating      numeric(3,1),                     -- e.g. 8.7 (optional)
  poster_path text,                             -- 'posters/inception-2010.jpg'
  backdrop_path text,                           -- 'backdrops/inception-2010.jpg'
  video_path  text,                             -- movies only: 'movies/inception-2010/video.mp4'
  published   boolean not null default true,    -- hide a title without deleting it
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Episodes (series only)
create table if not exists public.episodes (
  id          uuid primary key default gen_random_uuid(),
  title_id    uuid not null references public.titles(id) on delete cascade,
  season      int not null default 1,
  episode     int not null,
  name        text,
  overview    text,
  video_path  text not null,                    -- 'series/breaking-bad/s01/e01.mp4'
  duration_minutes int,
  created_at  timestamptz not null default now(),
  unique (title_id, season, episode)
);

create index if not exists idx_titles_type_created on public.titles (type, created_at desc);
create index if not exists idx_episodes_title on public.episodes (title_id, season, episode);

-- RLS: anyone (including logged-out users) can read published content;
-- writes only via the service role / SQL editor.
alter table public.titles enable row level security;
alter table public.episodes enable row level security;

drop policy if exists "Public can read published titles" on public.titles;
create policy "Public can read published titles"
  on public.titles for select
  using (published = true);

drop policy if exists "Public can read episodes of published titles" on public.episodes;
create policy "Public can read episodes of published titles"
  on public.episodes for select
  using (exists (select 1 from public.titles t where t.id = episodes.title_id and t.published));

-- keep updated_at fresh
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_titles_touch on public.titles;
create trigger trg_titles_touch before update on public.titles
  for each row execute function public.touch_updated_at();
