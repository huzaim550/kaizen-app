// Catalog API — self-hosted movies & series
//
// Metadata lives in Supabase (tables: titles, episodes — see
// supabase_migrations_catalog.sql); media files live on the CDN
// (Backblaze B2 behind Cloudflare — see docs/CDN_SETUP.md).

import { supabase } from './supabase';
import { CatalogTitle, CatalogEpisode } from '../types/catalog';

/**
 * CDN base URL. Paths stored in the DB ('movies/x/video.mp4') are appended
 * to this. Override per-environment with EXPO_PUBLIC_CDN_URL if needed.
 */
export const CDN_BASE_URL = (process.env.EXPO_PUBLIC_CDN_URL || 'https://cdn.manzaronline.site').replace(/\/$/, '');

/** Id prefix that marks catalog content in shared screens (streaming, history). */
export const CDN_ID_PREFIX = 'cdn:';

/** Build the absolute CDN URL for a stored media path. */
export function cdnUrl(path: string | null | undefined): string {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${CDN_BASE_URL}/${path.replace(/^\//, '')}`;
}

/** True when a streaming/history id refers to catalog (CDN) content. */
export function isCatalogId(id: string | null | undefined): boolean {
  return !!id && id.startsWith(CDN_ID_PREFIX);
}

/** 'cdn:breaking-bad' → 'breaking-bad' */
export function slugFromCatalogId(id: string): string {
  return id.slice(CDN_ID_PREFIX.length);
}

/** Episode label used as the `episode` route param: S1E2 ⇄ {season:1, episode:2}. */
export function episodeLabel(season: number, episode: number): string {
  return `S${season}E${episode}`;
}

export function parseEpisodeLabel(label: string): { season: number; episode: number } | null {
  const match = /^S(\d+)E(\d+)$/i.exec(label.trim());
  if (!match) return null;
  return { season: parseInt(match[1], 10), episode: parseInt(match[2], 10) };
}

export const catalogApi = {
  /** Latest published movies (newest first). */
  async fetchLatestMovies(limit = 20): Promise<CatalogTitle[]> {
    const { data, error } = await supabase
      .from('titles')
      .select('*')
      .eq('type', 'movie')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return (data as CatalogTitle[]) || [];
  },

  /** Latest published series (newest first). */
  async fetchLatestSeries(limit = 20): Promise<CatalogTitle[]> {
    const { data, error } = await supabase
      .from('titles')
      .select('*')
      .eq('type', 'series')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return (data as CatalogTitle[]) || [];
  },

  /** Search published titles by name. */
  async searchTitles(query: string, limit = 30): Promise<CatalogTitle[]> {
    const { data, error } = await supabase
      .from('titles')
      .select('*')
      .ilike('name', `%${query}%`)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return (data as CatalogTitle[]) || [];
  },

  /** A single title by its slug. Returns null when not found. */
  async fetchTitleBySlug(slug: string): Promise<CatalogTitle | null> {
    const { data, error } = await supabase
      .from('titles')
      .select('*')
      .eq('slug', slug)
      .maybeSingle();

    if (error) throw error;
    return (data as CatalogTitle) || null;
  },

  /** All episodes of a series ordered by season/episode. */
  async fetchEpisodes(titleId: string): Promise<CatalogEpisode[]> {
    const { data, error } = await supabase
      .from('episodes')
      .select('*')
      .eq('title_id', titleId)
      .order('season', { ascending: true })
      .order('episode', { ascending: true })
      .limit(1000);

    if (error) throw error;
    return (data as CatalogEpisode[]) || [];
  },

  /**
   * Resolve everything the player needs for a catalog id + episode label.
   * For movies pass label 'movie'.
   */
  async resolveStream(slug: string, label: string): Promise<{
    title: CatalogTitle;
    videoUrl: string;
    /** Ordered episode labels for prev/next navigation (empty for movies). */
    episodeLabels: string[];
  } | null> {
    const title = await this.fetchTitleBySlug(slug);
    if (!title) return null;

    if (title.type === 'movie') {
      if (!title.video_path) return null;
      return { title, videoUrl: cdnUrl(title.video_path), episodeLabels: [] };
    }

    const episodes = await this.fetchEpisodes(title.id);
    if (episodes.length === 0) return null;

    const labels = episodes.map((e) => episodeLabel(e.season, e.episode));
    const wanted = parseEpisodeLabel(label);
    const current = wanted
      ? episodes.find((e) => e.season === wanted.season && e.episode === wanted.episode)
      : episodes[0];

    if (!current) return null;
    return { title, videoUrl: cdnUrl(current.video_path), episodeLabels: labels };
  },
};

export default catalogApi;
