// Types for the self-hosted movies/series catalog (Supabase + CDN)

export type CatalogType = 'movie' | 'series';

export interface CatalogTitle {
  id: string;
  slug: string;
  type: CatalogType;
  name: string;
  overview: string | null;
  genres: string[];
  year: number | null;
  rating: number | null;
  poster_path: string | null;
  backdrop_path: string | null;
  video_path: string | null; // movies only
  published: boolean;
  created_at: string;
  updated_at: string;
}

export interface CatalogEpisode {
  id: string;
  title_id: string;
  season: number;
  episode: number;
  name: string | null;
  overview: string | null;
  video_path: string;
  duration_minutes: number | null;
  created_at: string;
}
