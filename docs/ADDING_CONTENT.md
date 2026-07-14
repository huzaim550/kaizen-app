# Adding movies & series to Manzar

Two steps for every title: **upload the files** to Backblaze B2 (they're served
via `cdn.manzaronline.site` — see [CDN_SETUP.md](CDN_SETUP.md)), then **insert a
row** in Supabase so the app can show it.

Prereqs (one-time): the CDN is set up, and you ran
`supabase_migrations_catalog.sql` in the Supabase SQL editor.

---

## Adding a movie

### 1. Upload the files

```bash
# video (MP4 / H.264 + AAC, +faststart — see CDN_SETUP.md Step 6)
rclone copy ./video.mp4 b2:manzar-media/movies/inception-2010/ --progress

# poster (2:3 portrait, ~500x750) and backdrop (16:9, ~1280x720)
rclone copy ./poster.jpg    b2:manzar-media/posters/   --progress
rclone moveto b2:manzar-media/posters/poster.jpg b2:manzar-media/posters/inception-2010.jpg
rclone copy ./backdrop.jpg  b2:manzar-media/backdrops/ --progress
rclone moveto b2:manzar-media/backdrops/backdrop.jpg b2:manzar-media/backdrops/inception-2010.jpg
```

### 2. Insert the metadata (Supabase → SQL Editor)

```sql
insert into public.titles (slug, type, name, overview, genres, year, rating, poster_path, backdrop_path, video_path)
values (
  'inception-2010',
  'movie',
  'Inception',
  'A thief who steals corporate secrets through dream-sharing technology…',
  array['Action', 'Sci-Fi', 'Thriller'],
  2010,
  8.8,
  'posters/inception-2010.jpg',
  'backdrops/inception-2010.jpg',
  'movies/inception-2010/video.mp4'
);
```

Open the app → Explore → the **Movies** row shows it immediately.

## Adding a series

### 1. Upload

```bash
rclone copy ./S01/ b2:manzar-media/series/breaking-bad/s01/ --progress
# files inside should be named e01.mp4, e02.mp4, ...
rclone copy ./poster.jpg b2:manzar-media/posters/breaking-bad.jpg
```

### 2. Insert

```sql
-- the series itself (no video_path)
insert into public.titles (slug, type, name, overview, genres, year, rating, poster_path, backdrop_path)
values (
  'breaking-bad',
  'series',
  'Breaking Bad',
  'A chemistry teacher diagnosed with cancer turns to a life of crime…',
  array['Crime', 'Drama', 'Thriller'],
  2008,
  9.5,
  'posters/breaking-bad.jpg',
  'backdrops/breaking-bad.jpg'
);

-- its episodes
insert into public.episodes (title_id, season, episode, name, video_path, duration_minutes)
select id, s.season, s.episode, s.name, s.video_path, s.duration
from public.titles t,
(values
  (1, 1, 'Pilot',                'series/breaking-bad/s01/e01.mp4', 58),
  (1, 2, 'Cat''s in the Bag…',   'series/breaking-bad/s01/e02.mp4', 48),
  (1, 3, '…And the Bag''s in the River', 'series/breaking-bad/s01/e03.mp4', 48)
) as s(season, episode, name, video_path, duration)
where t.slug = 'breaking-bad';
```

## Tips

- **Slugs** are permanent IDs — lowercase, hyphens, unique (`the-matrix-1999`).
- **Hide a title** without deleting: `update public.titles set published = false where slug = '...';`
- **Metadata source**: copy overview/rating/posters from [TMDB](https://www.themoviedb.org)
  (a later upgrade can automate this via the TMDB API).
- **Check a video plays** before inserting the row:
  `https://cdn.manzaronline.site/movies/<slug>/video.mp4` in any browser.
