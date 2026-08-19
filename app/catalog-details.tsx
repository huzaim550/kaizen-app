// Details screen for self-hosted movies & series (Supabase catalog + CDN)
import { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Colors from '../constants/Colors';
import { catalogApi, cdnUrl, CDN_ID_PREFIX, episodeLabel } from '../lib/catalogApi';
import { CatalogTitle, CatalogEpisode } from '../types/catalog';
import AdBanner from '../components/AdBanner';

export default function CatalogDetails() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();

  const [title, setTitle] = useState<CatalogTitle | null>(null);
  const [episodes, setEpisodes] = useState<CatalogEpisode[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      if (!slug) {
        setError('Missing title');
        setLoading(false);
        return;
      }
      try {
        const fetched = await catalogApi.fetchTitleBySlug(slug);
        if (cancelled) return;
        if (!fetched) {
          setError('Title not found');
          return;
        }
        setTitle(fetched);

        if (fetched.type === 'series') {
          const eps = await catalogApi.fetchEpisodes(fetched.id);
          if (cancelled) return;
          setEpisodes(eps);
          if (eps.length > 0) setSelectedSeason(eps[0].season);
        }
      } catch (err) {
        console.error('Error loading catalog title:', err);
        if (!cancelled) setError('Could not load this title. Please try again.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const seasons = useMemo(
    () => Array.from(new Set(episodes.map((e) => e.season))).sort((a, b) => a - b),
    [episodes]
  );
  const seasonEpisodes = useMemo(
    () => episodes.filter((e) => e.season === selectedSeason),
    [episodes, selectedSeason]
  );

  /** Open the shared streaming screen for this title/episode. */
  const play = (episode?: CatalogEpisode) => {
    if (!title) return;
    router.push({
      pathname: '/streaming',
      params: {
        id: `${CDN_ID_PREFIX}${title.slug}`,
        audioType: 'sub', // unused for catalog content, kept for shared param shape
        episode: episode ? episodeLabel(episode.season, episode.episode) : 'movie',
        title: title.name,
        thumbnail: cdnUrl(title.poster_path || title.backdrop_path),
      },
    });
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <StatusBar style="light" />
        <ActivityIndicator size="large" color={Colors.dark.buttonBackground} />
      </View>
    );
  }

  if (error || !title) {
    return (
      <View style={styles.center}>
        <StatusBar style="light" />
        <MaterialCommunityIcons name="alert-circle-outline" size={44} color={Colors.dark.buttonBackground} />
        <Text style={styles.errorText}>{error || 'Something went wrong'}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => router.back()}>
          <Text style={styles.retryButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const backdrop = cdnUrl(title.backdrop_path || title.poster_path);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <StatusBar style="light" translucent />
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Backdrop header */}
        <View style={styles.backdropContainer}>
          {backdrop ? (
            <Image source={{ uri: backdrop }} style={styles.backdrop} resizeMode="cover" />
          ) : (
            <View style={[styles.backdrop, styles.backdropPlaceholder]}>
              <MaterialCommunityIcons name="movie-open" size={54} color={Colors.dark.secondaryText} />
            </View>
          )}
          <LinearGradient
            colors={['transparent', 'rgba(22, 22, 34, 0.75)', '#161622']}
            style={styles.backdropGradient}
          />
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <MaterialCommunityIcons name="arrow-left" size={26} color="#fff" />
          </TouchableOpacity>
        </View>

        <View style={styles.content}>
          <Text style={styles.title}>{title.name}</Text>

          {/* Meta row */}
          <View style={styles.metaRow}>
            <Text style={styles.metaBadge}>{title.type === 'movie' ? 'Movie' : 'Series'}</Text>
            {title.year ? <Text style={styles.metaText}>{title.year}</Text> : null}
            {typeof title.rating === 'number' ? (
              <View style={styles.ratingRow}>
                <MaterialCommunityIcons name="star" size={15} color="#FFD700" />
                <Text style={styles.metaText}>{Number(title.rating).toFixed(1)}</Text>
              </View>
            ) : null}
          </View>

          {title.genres?.length > 0 && (
            <Text style={styles.genres}>{title.genres.join('  •  ')}</Text>
          )}

          {/* Movie: play button */}
          {title.type === 'movie' && (
            <TouchableOpacity style={styles.playButton} onPress={() => play()}>
              <MaterialCommunityIcons name="play" size={24} color="#fff" />
              <Text style={styles.playButtonText}>Play</Text>
            </TouchableOpacity>
          )}

          {title.overview ? <Text style={styles.overview}>{title.overview}</Text> : null}

          {/* Banner below the synopsis — clear of the Play button */}
          <AdBanner />

          {/* Series: season selector + episode list */}
          {title.type === 'series' && (
            <>
              {seasons.length > 1 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.seasonRow}>
                  {seasons.map((season) => (
                    <TouchableOpacity
                      key={season}
                      style={[styles.seasonChip, season === selectedSeason && styles.seasonChipActive]}
                      onPress={() => setSelectedSeason(season)}
                    >
                      <Text
                        style={[
                          styles.seasonChipText,
                          season === selectedSeason && styles.seasonChipTextActive,
                        ]}
                      >
                        Season {season}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}

              <Text style={styles.sectionTitle}>
                {seasons.length > 1 ? `Season ${selectedSeason}` : 'Episodes'}
              </Text>

              {seasonEpisodes.length === 0 ? (
                <Text style={styles.emptyText}>No episodes yet.</Text>
              ) : (
                seasonEpisodes.map((episode) => (
                  <TouchableOpacity
                    key={episode.id}
                    style={styles.episodeRow}
                    onPress={() => play(episode)}
                  >
                    <View style={styles.episodeNumber}>
                      <Text style={styles.episodeNumberText}>{episode.episode}</Text>
                    </View>
                    <View style={styles.episodeInfo}>
                      <Text style={styles.episodeName} numberOfLines={1}>
                        {episode.name || `Episode ${episode.episode}`}
                      </Text>
                      {episode.duration_minutes ? (
                        <Text style={styles.episodeMeta}>{episode.duration_minutes} min</Text>
                      ) : null}
                    </View>
                    <MaterialCommunityIcons name="play-circle-outline" size={30} color={Colors.dark.buttonBackground} />
                  </TouchableOpacity>
                ))
              )}
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.dark.background,
  },
  center: {
    flex: 1,
    backgroundColor: Colors.dark.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  errorText: {
    color: Colors.dark.text,
    fontSize: 16,
    marginTop: 12,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 20,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: Colors.dark.buttonBackground,
  },
  retryButtonText: {
    color: '#fff',
    fontWeight: '600',
  },
  backdropContainer: {
    height: 240,
    width: '100%',
  },
  backdrop: {
    width: '100%',
    height: '100%',
  },
  backdropPlaceholder: {
    backgroundColor: '#1E1E2D',
    justifyContent: 'center',
    alignItems: 'center',
  },
  backdropGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 140,
  },
  backButton: {
    position: 'absolute',
    top: 48,
    left: 16,
    backgroundColor: 'rgba(22, 22, 34, 0.6)',
    borderRadius: 20,
    padding: 6,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  title: {
    color: Colors.dark.text,
    fontSize: 26,
    fontWeight: '700',
    marginTop: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    gap: 12,
  },
  metaBadge: {
    color: '#fff',
    backgroundColor: Colors.dark.buttonBackground,
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    fontSize: 12,
    fontWeight: '700',
    overflow: 'hidden',
  },
  metaText: {
    color: Colors.dark.secondaryText,
    fontSize: 14,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  genres: {
    color: Colors.dark.secondaryText,
    fontSize: 13,
    marginTop: 8,
  },
  playButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.dark.buttonBackground,
    borderRadius: 10,
    paddingVertical: 12,
    marginTop: 18,
    gap: 6,
  },
  playButtonText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
  },
  overview: {
    color: Colors.dark.text,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 16,
    opacity: 0.9,
  },
  seasonRow: {
    marginTop: 18,
  },
  seasonChip: {
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: '#1E1E2D',
    marginRight: 8,
  },
  seasonChipActive: {
    backgroundColor: Colors.dark.buttonBackground,
  },
  seasonChipText: {
    color: Colors.dark.secondaryText,
    fontSize: 13,
    fontWeight: '600',
  },
  seasonChipTextActive: {
    color: '#fff',
  },
  sectionTitle: {
    color: Colors.dark.text,
    fontSize: 18,
    fontWeight: '700',
    marginTop: 20,
    marginBottom: 8,
  },
  emptyText: {
    color: Colors.dark.secondaryText,
    fontSize: 14,
    marginTop: 6,
  },
  episodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E1E2D',
    borderRadius: 10,
    padding: 12,
    marginTop: 8,
    gap: 12,
  },
  episodeNumber: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(194, 59, 34, 0.18)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  episodeNumberText: {
    color: Colors.dark.buttonBackground,
    fontWeight: '700',
  },
  episodeInfo: {
    flex: 1,
  },
  episodeName: {
    color: Colors.dark.text,
    fontSize: 15,
    fontWeight: '600',
  },
  episodeMeta: {
    color: Colors.dark.secondaryText,
    fontSize: 12,
    marginTop: 2,
  },
});
