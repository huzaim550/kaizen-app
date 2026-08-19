// React hooks for state management and side effects
import { useState, useEffect } from "react";

// Image component that attaches the anime API Referer header when needed
// (it detects our own CDN and skips the header automatically).
import Image from '../../components/RefererImage';

// React Native core components for UI rendering and device interaction
import { View, Text, ScrollView, Dimensions, TouchableOpacity } from 'react-native';

// Icon libraries for visual elements
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';

// Linear gradient component for the hero fade-into-page effect
import { LinearGradient } from 'expo-linear-gradient';

// Expo Router for navigation
import { router } from "expo-router";

// Status bar component for controlling appearance
import { StatusBar } from "expo-status-bar";

// Application color constants for consistent theming
import Colors from "../../constants/Colors";

// Component-specific styles
import { styles } from "../../styles/explore.styles";

// API utilities for fetching anime data
import { animeApi } from "../../lib/api";

// Self-hosted movies/series catalog (Supabase + CDN)
import {
  catalogApi,
  cdnUrl,
  CDN_ID_PREFIX,
  isCatalogId,
  slugFromCatalogId,
} from "../../lib/catalogApi";

// TypeScript interfaces for type safety
import { AnimeItem } from "../../types/anime";
import { CatalogTitle } from "../../types/catalog";

// Watchlist ("My List") + watch-history ("Continue Watching") contexts
import { useWatchlist } from '../../contexts/WatchlistContext';
import { useWatchHistory } from '../../contexts/WatchHistoryContext';
import { getThumbnailUrl } from '../../lib/referrer';
import AdBanner from '../../components/AdBanner';

// Device dimensions for a responsive, full-bleed hero banner
const { width, height } = Dimensions.get('window');
const HERO_HEIGHT = height * 0.58;

/**
 * Maps a raw anime API response into our AnimeItem shape so the various
 * endpoints (top/trending) stay consistent across the screen.
 */
const mapAnimeData = (item: any): AnimeItem => ({
  id: item.id?.toString() || item._id?.toString() || String(Math.random()),
  englishName: item.englishName || item.title || item.name || "Unknown Anime",
  thumbnail: item.thumbnail || item.image || item.coverImage || "",
  score: item.score || item.rating || 0,
  genres: item.genres || [],
  format: item.format || "",
  status: item.status || "",
  episodes: item.episodes || 0,
  duration: item.duration || 0,
  startDate: item.startDate || { year: 0, month: 0, day: 0 },
});

/** The title used to seed the hero banner: a catalog movie/series, else anime. */
type Featured =
  | { kind: 'catalog'; item: CatalogTitle }
  | { kind: 'anime'; item: AnimeItem };

/**
 * Explore Component — Netflix-style home screen.
 *
 * A single vertical ScrollView with a full-bleed hero banner followed by
 * horizontally-scrolling poster rows (Continue Watching, Trending, Movies,
 * Series, Anime, My List). Rows with no data render nothing so an unpopulated
 * catalog simply hides those sections.
 */
export default function Explore() {
  // Anime sections
  const [topAnime, setTopAnime] = useState<AnimeItem[]>([]);
  const [trendingAnime, setTrendingAnime] = useState<AnimeItem[]>([]);

  // Self-hosted movies/series catalog (sections stay hidden while empty)
  const [movies, setMovies] = useState<CatalogTitle[]>([]);
  const [series, setSeries] = useState<CatalogTitle[]>([]);

  // Loading flag for the anime-backed rows (used for lightweight skeletons)
  const [animeLoading, setAnimeLoading] = useState(true);

  // Watchlist ("My List") + watch history ("Continue Watching")
  const { isInWatchlist, toggleWatchlist, watchlist } = useWatchlist();
  const { history } = useWatchHistory();

  /**
   * Fetch anime data (top + trending) in parallel. A single failure just
   * leaves those rows empty rather than breaking the page.
   */
  useEffect(() => {
    const fetchAnime = async () => {
      setAnimeLoading(true);
      try {
        const [topData, trendingData] = await Promise.all([
          animeApi.fetchTopAnime(),
          animeApi.fetchTrendingAnime(),
        ]);
        if (topData?.length) setTopAnime(topData.map(mapAnimeData).slice(0, 20));
        if (trendingData?.length) setTrendingAnime(trendingData.map(mapAnimeData).slice(0, 20));
      } catch (err) {
        console.warn('Failed to load anime data for explore:', err);
      } finally {
        setAnimeLoading(false);
      }
    };
    fetchAnime();
  }, []);

  /**
   * Fetch the self-hosted movies/series catalog. Failures are silent: the
   * sections simply don't render until the catalog is set up and populated.
   */
  useEffect(() => {
    const fetchCatalog = async () => {
      try {
        const [movieData, seriesData] = await Promise.all([
          catalogApi.fetchLatestMovies(20),
          catalogApi.fetchLatestSeries(20),
        ]);
        setMovies(movieData);
        setSeries(seriesData);
      } catch (err) {
        console.warn('Catalog not available yet (movies/series sections hidden):', err);
      }
    };
    fetchCatalog();
  }, []);

  // Pick the featured title: prefer a catalog movie, then a series, then anime.
  const featured: Featured | null = movies[0]
    ? { kind: 'catalog', item: movies[0] }
    : series[0]
      ? { kind: 'catalog', item: series[0] }
      : trendingAnime[0]
        ? { kind: 'anime', item: trendingAnime[0] }
        : null;

  // ── Navigation / playback helpers ─────────────────────────────────────

  /** Open the shared player for a catalog title (mirrors catalog-details). */
  const playCatalog = (item: CatalogTitle) => {
    // Movies stream immediately; series open their details/episode list so the
    // viewer can choose an episode (matching catalog-details' own branching).
    if (item.type === 'movie') {
      router.push({
        pathname: '/streaming',
        params: {
          id: `${CDN_ID_PREFIX}${item.slug}`,
          audioType: 'sub', // unused for catalog content, kept for shared param shape
          episode: 'movie',
          title: item.name,
          thumbnail: cdnUrl(item.poster_path || item.backdrop_path),
        },
      });
    } else {
      router.push({ pathname: '/catalog-details', params: { slug: item.slug } });
    }
  };

  /** Open anime details (episode picker + player entry). */
  const openAnime = (item: AnimeItem) => {
    router.push({
      pathname: '/(tabs)/details',
      params: { id: item.id, title: item.englishName || item.title || 'Unknown Anime', source: 'explore' },
    });
  };

  /** Open a catalog details screen from a "My List" / catalog id. */
  const openCatalogById = (id: string) => {
    router.push({ pathname: '/catalog-details', params: { slug: slugFromCatalogId(id) } });
  };

  /** Resume a watch-history entry directly in the player. */
  const resumeHistory = (item: (typeof history)[number]) => {
    router.push({
      pathname: '/streaming',
      params: {
        id: item.id,
        audioType: item.audioType,
        episode: item.episodeNumber,
        title: item.englishName,
        thumbnail: item.thumbnailUrl,
      },
    });
  };

  // ── Hero banner ───────────────────────────────────────────────────────

  const renderHero = () => {
    if (!featured) {
      // Placeholder while the featured title resolves.
      return (
        <View style={[styles.hero, styles.heroPlaceholder]}>
          <MaterialCommunityIcons name="movie-open-outline" size={54} color={Colors.dark.secondaryText} />
        </View>
      );
    }

    const isCatalog = featured.kind === 'catalog';
    const heroTitle = isCatalog
      ? featured.item.name
      : featured.item.englishName || featured.item.title || 'Featured';

    const backdropUri = isCatalog
      ? cdnUrl(featured.item.backdrop_path) || cdnUrl(featured.item.poster_path)
      : getThumbnailUrl(featured.item.thumbnail);

    // Meta line — catalog: genre • year • ⭐rating; anime: genre • format • ⭐score
    const metaParts: string[] = [];
    if (isCatalog) {
      const c = featured.item;
      if (c.genres?.[0]) metaParts.push(c.genres[0]);
      if (c.year) metaParts.push(String(c.year));
      if (typeof c.rating === 'number' && c.rating > 0) metaParts.push(`⭐ ${c.rating.toFixed(1)}`);
    } else {
      const a = featured.item;
      if (a.genres?.[0]) metaParts.push(a.genres[0]);
      if (a.format) metaParts.push(a.format);
      if (typeof a.score === 'number' && a.score > 0) metaParts.push(`⭐ ${a.score.toFixed(1)}`);
    }

    // My List identity — catalog uses the cdn:<slug> id so it matches streaming/history.
    const listId = isCatalog ? `${CDN_ID_PREFIX}${featured.item.slug}` : featured.item.id;
    const listThumb = isCatalog
      ? cdnUrl(featured.item.poster_path || featured.item.backdrop_path)
      : featured.item.thumbnail || '';
    const saved = isInWatchlist(listId);

    return (
      <View style={styles.hero}>
        {backdropUri ? (
          <Image source={{ uri: backdropUri }} style={styles.heroImage} resizeMode="cover" />
        ) : (
          <View style={[styles.heroImage, styles.heroPlaceholder]}>
            <MaterialCommunityIcons name="movie-open-outline" size={54} color={Colors.dark.secondaryText} />
          </View>
        )}

        {/* Fade the artwork into the page background */}
        <LinearGradient
          colors={['transparent', 'rgba(22, 22, 34, 0.6)', Colors.dark.background]}
          style={styles.heroGradient}
        />

        <View style={styles.heroContent}>
          <Text style={styles.heroTitle} numberOfLines={2}>{heroTitle}</Text>

          {metaParts.length > 0 && (
            <Text style={styles.heroMeta} numberOfLines={1}>{metaParts.join('   •   ')}</Text>
          )}

          <View style={styles.heroButtons}>
            {/* Play (filled/white) */}
            <TouchableOpacity
              style={styles.playButton}
              activeOpacity={0.85}
              onPress={() => (isCatalog ? playCatalog(featured.item) : openAnime(featured.item))}
            >
              <Ionicons name="play" size={22} color="#000" />
              <Text style={styles.playButtonText}>Play</Text>
            </TouchableOpacity>

            {/* My List (translucent) */}
            <TouchableOpacity
              style={styles.myListButton}
              activeOpacity={0.85}
              onPress={() => toggleWatchlist(listId, heroTitle, listThumb)}
            >
              <MaterialCommunityIcons
                name={saved ? 'check' : 'plus'}
                size={22}
                color={Colors.dark.text}
              />
              <Text style={styles.myListButtonText}>My List</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  // ── Reusable poster row ───────────────────────────────────────────────

  interface PosterRowConfig {
    title: string;
    data: any[];
    loading?: boolean;
    keyExtractor: (item: any) => string;
    getImageUri: (item: any) => string;
    getLabel: (item: any) => string;
    onPressItem: (item: any) => void;
    // Optional inline "My List" toggle for the poster card
    getListId?: (item: any) => string;
    getListName?: (item: any) => string;
    getListThumb?: (item: any) => string;
    // Optional 0..1 progress bar (used by Continue Watching)
    getProgress?: (item: any) => number;
  }

  /**
   * Renders a section header + horizontal ScrollView of poster cards.
   * Returns null when there's no data (and we're done loading) so empty
   * sections disappear entirely.
   */
  const renderPosterRow = (config: PosterRowConfig) => {
    const {
      title, data, loading, keyExtractor, getImageUri, getLabel, onPressItem,
      getListId, getListName, getListThumb, getProgress,
    } = config;

    if (loading && data.length === 0) {
      return (
        <View style={styles.row}>
          <View style={styles.rowHeader}>
            <Text style={styles.rowTitle}>{title}</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rowContent}>
            {Array.from({ length: 5 }).map((_, i) => (
              <View key={`skeleton-${i}`} style={styles.posterCard}>
                <View style={[styles.posterThumb, styles.posterSkeleton]} />
              </View>
            ))}
          </ScrollView>
        </View>
      );
    }

    if (data.length === 0) return null;

    return (
      <View style={styles.row}>
        <View style={styles.rowHeader}>
          <Text style={styles.rowTitle}>{title}</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rowContent}>
          {data.map((item) => {
            const listId = getListId?.(item);
            const saved = listId ? isInWatchlist(listId) : false;
            const progress = getProgress?.(item);
            const imageUri = getImageUri(item);
            return (
              <TouchableOpacity
                key={keyExtractor(item)}
                style={styles.posterCard}
                activeOpacity={0.85}
                onPress={() => onPressItem(item)}
              >
                <View style={styles.posterThumb}>
                  {imageUri ? (
                    <Image source={{ uri: imageUri }} style={styles.posterImage} resizeMode="cover" />
                  ) : (
                    <View style={[styles.posterImage, styles.posterFallback]}>
                      <MaterialCommunityIcons name="image" size={34} color={Colors.dark.secondaryText} />
                    </View>
                  )}

                  {/* Inline My List toggle */}
                  {listId && (
                    <TouchableOpacity
                      style={styles.posterOverlayIcon}
                      onPress={(e) => {
                        e.stopPropagation();
                        toggleWatchlist(listId, getListName?.(item), getListThumb?.(item));
                      }}
                    >
                      <MaterialCommunityIcons
                        name={saved ? 'bookmark' : 'bookmark-outline'}
                        size={22}
                        color={saved ? Colors.dark.buttonBackground : Colors.dark.text}
                      />
                    </TouchableOpacity>
                  )}

                  {/* Progress bar (Continue Watching) */}
                  {typeof progress === 'number' && progress > 0 && (
                    <View style={styles.progressTrack}>
                      <View style={[styles.progressFill, { width: `${Math.min(100, progress * 100)}%` }]} />
                    </View>
                  )}
                </View>
                <Text style={styles.posterCardTitle} numberOfLines={2}>{getLabel(item)}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    );
  };

  // ── Landscape "Continue Watching" row ─────────────────────────────────

  const renderContinueWatching = () => {
    // Defensive: only render when we actually have history entries.
    const items = Array.isArray(history) ? history.filter((h) => h && h.id) : [];
    if (items.length === 0) return null;

    return (
      <View style={styles.row}>
        <View style={styles.rowHeader}>
          <Text style={styles.rowTitle}>Continue Watching</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rowContent}>
          {items.map((item) => {
            const progress =
              item.duration > 0 ? Math.min(1, item.position / item.duration) : 0;
            const thumb = getThumbnailUrl(item.thumbnailUrl);
            return (
              <TouchableOpacity
                key={`${item.id}-${item.episodeNumber}`}
                style={styles.landscapeCard}
                activeOpacity={0.85}
                onPress={() => resumeHistory(item)}
              >
                <View style={styles.landscapeThumb}>
                  {thumb ? (
                    <Image source={{ uri: thumb }} style={styles.landscapeImage} resizeMode="cover" />
                  ) : (
                    <View style={[styles.landscapeImage, styles.posterFallback]}>
                      <MaterialCommunityIcons name="play-circle-outline" size={34} color={Colors.dark.secondaryText} />
                    </View>
                  )}

                  {/* Center play affordance */}
                  <View style={styles.landscapePlayBadge}>
                    <Ionicons name="play" size={20} color="#fff" />
                  </View>

                  {/* Resume progress */}
                  <View style={styles.progressTrack}>
                    <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
                  </View>
                </View>
                <Text style={styles.landscapeTitle} numberOfLines={1}>{item.englishName}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    );
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.heroScrollContent}
      showsVerticalScrollIndicator={false}
    >
      <StatusBar style="light" translucent />

      {/* 1. Hero / featured banner */}
      {renderHero()}

      {/* 2. Continue Watching (hidden when empty) */}
      {renderContinueWatching()}

      {/* 3. Trending Now — anime → /(tabs)/details */}
      {renderPosterRow({
        title: 'Trending Now',
        data: trendingAnime,
        loading: animeLoading,
        keyExtractor: (a: AnimeItem) => `trending-${a.id}`,
        getImageUri: (a: AnimeItem) => getThumbnailUrl(a.thumbnail),
        getLabel: (a: AnimeItem) => a.englishName || a.title || 'Unknown Anime',
        onPressItem: (a: AnimeItem) => openAnime(a),
        getListId: (a: AnimeItem) => a.id,
        getListName: (a: AnimeItem) => a.englishName || a.title || 'Unknown Anime',
        getListThumb: (a: AnimeItem) => a.thumbnail || '',
      })}

      {/* 4. Movies — catalog → /catalog-details (hidden until populated) */}
      {renderPosterRow({
        title: 'Movies',
        data: movies,
        keyExtractor: (c: CatalogTitle) => `movie-${c.id}`,
        getImageUri: (c: CatalogTitle) => cdnUrl(c.poster_path || c.backdrop_path),
        getLabel: (c: CatalogTitle) => c.name,
        onPressItem: (c: CatalogTitle) => router.push({ pathname: '/catalog-details', params: { slug: c.slug } }),
        getListId: (c: CatalogTitle) => `${CDN_ID_PREFIX}${c.slug}`,
        getListName: (c: CatalogTitle) => c.name,
        getListThumb: (c: CatalogTitle) => cdnUrl(c.poster_path || c.backdrop_path),
      })}

      {/* 5. Series — catalog → /catalog-details (hidden until populated) */}
      {renderPosterRow({
        title: 'Series',
        data: series,
        keyExtractor: (c: CatalogTitle) => `series-${c.id}`,
        getImageUri: (c: CatalogTitle) => cdnUrl(c.poster_path || c.backdrop_path),
        getLabel: (c: CatalogTitle) => c.name,
        onPressItem: (c: CatalogTitle) => router.push({ pathname: '/catalog-details', params: { slug: c.slug } }),
        getListId: (c: CatalogTitle) => `${CDN_ID_PREFIX}${c.slug}`,
        getListName: (c: CatalogTitle) => c.name,
        getListThumb: (c: CatalogTitle) => cdnUrl(c.poster_path || c.backdrop_path),
      })}

      {/* Inline banner — mid-scroll so the top of the page stays clean */}
      <AdBanner />

      {/* 6. Anime — top anime → /(tabs)/details */}
      {renderPosterRow({
        title: 'Anime',
        data: topAnime,
        loading: animeLoading,
        keyExtractor: (a: AnimeItem) => `top-${a.id}`,
        getImageUri: (a: AnimeItem) => getThumbnailUrl(a.thumbnail),
        getLabel: (a: AnimeItem) => a.englishName || a.title || 'Unknown Anime',
        onPressItem: (a: AnimeItem) => openAnime(a),
        getListId: (a: AnimeItem) => a.id,
        getListName: (a: AnimeItem) => a.englishName || a.title || 'Unknown Anime',
        getListThumb: (a: AnimeItem) => a.thumbnail || '',
      })}

      {/* 7. My List — watchlist items (hidden when empty) */}
      {renderPosterRow({
        title: 'My List',
        data: watchlist,
        keyExtractor: (w) => `mylist-${w.id}`,
        getImageUri: (w) => (isCatalogId(w.id) ? cdnUrl(w.thumbnailUrl) : getThumbnailUrl(w.thumbnailUrl)),
        getLabel: (w) => w.englishName,
        onPressItem: (w) =>
          isCatalogId(w.id)
            ? openCatalogById(w.id)
            : openAnime({ id: w.id, englishName: w.englishName } as AnimeItem),
      })}
    </ScrollView>
  );
}
