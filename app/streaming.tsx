// React hooks for state management, lifecycle, reducers, and refs
import { useEffect, useState, useRef, useReducer } from 'react';

// React Native core components for UI rendering and device interaction
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  BackHandler,
  Image,
  Platform,
  Modal,
  ToastAndroid,
  Share,
  useWindowDimensions
} from 'react-native';

import { VideoView, useVideoPlayer } from 'expo-video';
import { useEventListener } from 'expo';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { showErrorAlert, showConfirmAlert, showSuccessAlert } from '../components/CustomAlert';
import Colors from '../constants/Colors';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as NavigationBar from 'expo-navigation-bar';
import Slider from '@react-native-community/slider';
import { useDownloads } from '../contexts/DownloadsContext';
import { useWatchHistory } from '../contexts/WatchHistoryContext';
import { styles } from '../styles/streaming.styles';

// Ads shown around playback (pre-roll before the first play, mid-roll at halfway)
import { canShowInterstitial, showInterstitial } from '../lib/adsService';
import { getReferrer, getThumbnailUrl } from '../lib/referrer';
import { catalogApi, isCatalogId, slugFromCatalogId } from '../lib/catalogApi';

/**
 * TypeScript Interfaces
 * 
 * Type definitions for streaming API responses
 * to ensure type safety throughout the streaming component.
 */
// Interface for streaming API response structure
interface StreamingResponse {
  direct?: string;              // Direct streaming URL
  episodes?: {                  // Available episodes from API
    sub: string[];              // Available sub episodes
    dub: string[];              // Available dub episodes
  };
  error?: string;               // Error message if request failed
}

type PlayerUiState = {
  showControls: boolean;
  isFullscreen: boolean;
  showBufferingLoader: boolean;
  seeking: boolean;
  showSpeedModal: boolean;
};

type StreamState = {
  episodes: string[];
  currentEpisodeIndex: number;
  loading: boolean;
  error: string | null;
  streamingUrl: string | null;
  referrerHeader: string;
};

const PLAYBACK_SPEEDS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0] as const;
type PlaybackSpeed = typeof PLAYBACK_SPEEDS[number];

/** Videos shorter than this get no mid-roll — an ad inside a short clip is all cost, no revenue. */
const MID_ROLL_MIN_DURATION_MS = 10 * 60 * 1000;

interface StreamingResponse {
  direct?: string;
  episodes?: {
    sub: string[];
    dub: string[];
  };
  error?: string;
}

/**
 * StreamingPage Component
 * 
 * Comprehensive video streaming interface that provides:
 * - High-quality video playback with custom controls
 * - Custom playback speeds with persistent settings
 * - Fullscreen support with orientation handling
 * - Progress tracking and automatic resume functionality
 * - Download capability for offline viewing
 * - Watch history tracking (saved locally, synced daily)
 * - Skip forward/backward controls (10-second intervals)
 * - Auto-hiding controls with touch interaction
 * - Share functionality for episodes
 * - Android hardware back button support
 */
export default function StreamingPage() {
  // Extract route parameters for episode information
  const params = useLocalSearchParams();
  const { id, audioType, episode, title, thumbnail } = params;
  const router = useRouter();

  // Catalog (CDN) content has no sub/dub variants and movies have no episode number
  const isCdnContent = isCatalogId(id as string);
  const episodeDisplay = isCdnContent && episode === 'movie' ? '' : ` ${episode}`;
  const audioLabel = isCdnContent ? '' : ` (${audioType === 'sub' ? 'Subbed' : 'Dubbed'})`;
  
  const [streamState, patchStreamState] = useReducer(
    (state: StreamState, action: Partial<StreamState>) => ({ ...state, ...action }),
    {
      episodes: [],
      currentEpisodeIndex: 0,
      loading: true,
      error: null,
      streamingUrl: null,
      referrerHeader: ''
    }
  );

  const { episodes, currentEpisodeIndex, loading, error, streamingUrl, referrerHeader } = streamState;
  
  // Video player state management (expo-video)
  const [isPlaying, setIsPlaying] = useState(false); // Whether video is currently playing
  const [showPoster, setShowPoster] = useState(true); // Poster overlay until first frame renders
  const [currentTime, setCurrentTime] = useState(0); // Current playback position (milliseconds)
  const [duration, setDuration] = useState(0); // Total video duration (milliseconds)

  const [selectedSpeed, setSelectedSpeed] = useState<PlaybackSpeed>(1.0); // Currently selected playback speed

  const [playerUi, patchPlayerUi] = useReducer(
    (state: PlayerUiState, action: Partial<PlayerUiState>) => ({ ...state, ...action }),
    {
      showControls: true,
      isFullscreen: false,
      showBufferingLoader: false,
      seeking: false,
      showSpeedModal: false
    }
  );

  const { showControls, isFullscreen, showBufferingLoader, seeking, showSpeedModal } = playerUi;

  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;

  const bufferingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null); // Timeout for buffering delay
  const controlsTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null); // Timeout for auto-hiding controls
  const hasCreatedInitialEntryRef = useRef(false); // Whether initial watch entry was created
  const isCreatingInitialEntryRef = useRef(false); // Lock to prevent concurrent initial entry creation

  // Context integrations for downloads and watch history
  const { 
    startDownload, 
    downloadPermissionGranted, 
    requestDownloadPermissions
  } = useDownloads();
  
  const { addToHistory } = useWatchHistory();
  
  // Ref for throttling save operations to prevent spam
  const lastSaveTimeRef = useRef<number>(0);
  
  // Ref for tracking significant position changes
  const lastSavedPositionRef = useRef<number>(0);

  // Refs mirroring playback state so timers/listeners always read fresh values (milliseconds)
  const currentTimeRef = useRef(0);
  const durationRef = useRef(0);

  // Ad gating — one pre-roll and one mid-roll per loaded video
  const preRollDoneRef = useRef(false);
  const midRollDoneRef = useRef(false);
  const showingAdRef = useRef(false);

  // expo-video player instance; source is attached once the streaming URL is fetched
  const player = useVideoPlayer(null, (p) => {
    p.timeUpdateEventInterval = 0.5;
  });

  // Attach/replace the video source when the streaming URL becomes available
  useEffect(() => {
    if (!streamingUrl) return;
    setShowPoster(true);
    // A new video gets its own pre-roll/mid-roll
    preRollDoneRef.current = false;
    midRollDoneRef.current = false;
    player
      .replaceAsync({
        uri: streamingUrl,
        headers: referrerHeader ? { Referer: referrerHeader } : undefined
      })
      .then(() => {
        player.playbackRate = selectedSpeed;
      })
      .catch((err: unknown) => console.error('Error loading video source:', err));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streamingUrl, referrerHeader, player]);

  // Playback status: buffering indicator, duration, and playback errors
  useEventListener(player, 'statusChange', ({ status: playerStatus, error: playerError }) => {
    handleBufferingState(playerStatus === 'loading');
    if (playerStatus === 'readyToPlay' && player.duration > 0) {
      const durationMs = player.duration * 1000;
      durationRef.current = durationMs;
      setDuration(durationMs);
    }
    if (playerStatus === 'error') {
      console.error('Video playback error:', playerError);
      patchStreamState({ error: 'Failed to play this episode. Please try again.' });
    }
  });

  useEventListener(player, 'playingChange', ({ isPlaying: nowPlaying }) => {
    setIsPlaying(nowPlaying);
    // Save on pause/stop after significant playback
    const pos = currentTimeRef.current;
    if (!nowPlaying && pos > 30000 && Math.abs(pos - lastSavedPositionRef.current) > 10000) {
      lastSavedPositionRef.current = pos;
      savePlaybackPosition();
    }
  });

  useEventListener(player, 'timeUpdate', ({ currentTime: timeSec }) => {
    const positionMs = timeSec * 1000;
    currentTimeRef.current = positionMs;
    // Only push the position into state while the seek bar is on screen —
    // otherwise every tick re-renders the whole player for nothing.
    if (!seeking && showControls) {
      setCurrentTime(positionMs);
    }
    if (player.duration > 0) {
      const durationMs = player.duration * 1000;
      if (durationMs !== durationRef.current) {
        durationRef.current = durationMs;
        setDuration(durationMs);
      }
      // Create initial watch history entry once real duration is known
      if (!hasCreatedInitialEntryRef.current) {
        createInitialWatchEntry();
      }
    }
    // Save on significant position changes (like seeking or after long pause)
    if (Math.abs(positionMs - lastSavedPositionRef.current) > 30000 && positionMs > 10000) {
      lastSavedPositionRef.current = positionMs;
      savePlaybackPosition();
    }
    maybeShowMidRoll(positionMs);
  });

  useEventListener(player, 'playToEnd', () => {
    savePlaybackPosition(true); // Force save on completion
  });

  /**
   * Skip Backward Function
   * 
   * Rewinds video by 10 seconds with boundary checking.
   * Ensures position doesn't go below 0.
   * Shows buffering indicator during seek operation.
   */
  // Skip backward 10 seconds
  const skipBackward = () => {
    if (durationRef.current > 0) {
      const newPosition = Math.max(0, currentTimeRef.current - 10000);
      player.currentTime = newPosition / 1000;
      currentTimeRef.current = newPosition;
      setCurrentTime(newPosition);
    }
  };

  /**
   * Skip Forward Function
   * 
   * Fast forwards video by 10 seconds with boundary checking.
   * Ensures position doesn't exceed video duration.
   * Shows buffering indicator during seek operation.
   */
  // Skip forward 10 seconds
  const skipForward = () => {
    if (durationRef.current > 0) {
      const newPosition = Math.min(durationRef.current, currentTimeRef.current + 10000);
      player.currentTime = newPosition / 1000;
      currentTimeRef.current = newPosition;
      setCurrentTime(newPosition);
    }
  };

  /**
   * Time Formatting Utility
   * 
   * Converts milliseconds to human-readable time format.
   * Supports both MM:SS and HH:MM:SS formats based on duration.
   * 
   * @param timeInMillis - Time value in milliseconds
   * @returns Formatted time string
   */
  // Format time to display as MM:SS or HH:MM:SS
  const formatTime = (timeInMillis: number) => {
    if (!timeInMillis) return '00:00';
    
    const totalSeconds = Math.floor(timeInMillis / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    
    if (hours > 0) {
      return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
    
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  /**
   * Episode Navigation Functions
   * 
   * Handle previous and next episode navigation with boundary checking.
   * Saves current progress before switching episodes and navigates to new episode.
   */

  /**
   * Navigate to Previous Episode
   * 
   * Switches to the previous episode in the episode list.
   * Saves current progress before navigation and includes boundary checking.
   */
  const goToPreviousEpisode = async () => {
    if (currentEpisodeIndex > 0 && episodes.length > 1) {
      // Save current progress before switching episodes
      await savePlaybackPosition(true);
      
      const previousEpisode = episodes[currentEpisodeIndex - 1];
      
      // Show feedback to user
      if (Platform.OS === 'android') {
        ToastAndroid.show(`Fetching Episode ${previousEpisode}`, ToastAndroid.SHORT);
      }
      
      // Navigate to previous episode
      router.replace({
        pathname: '/streaming',
        params: {
          id: id,
          audioType: audioType,
          episode: previousEpisode,
          title: title,
          thumbnail: thumbnail
        }
      });
    }
  };

  /**
   * Navigate to Next Episode
   * 
   * Switches to the next episode in the episode list.
   * Saves current progress before navigation and includes boundary checking.
   */
  const goToNextEpisode = async () => {
    if (currentEpisodeIndex < episodes.length - 1 && episodes.length > 1) {
      // Save current progress before switching episodes
      await savePlaybackPosition(true);
      
      const nextEpisode = episodes[currentEpisodeIndex + 1];
      
      // Show feedback to user
      if (Platform.OS === 'android') {
        ToastAndroid.show(`Fetching Episode ${nextEpisode}`, ToastAndroid.SHORT);
      }
      
      // Navigate to next episode
      router.replace({
        pathname: '/streaming',
        params: {
          id: id,
          audioType: audioType,
          episode: nextEpisode,
          title: title,
          thumbnail: thumbnail
        }
      });
    }
  };

  /**
   * Smart Buffering Handler
   * 
   * Implements delayed buffering indication to prevent flickering.
   * Only shows buffering UI after a threshold delay (800ms) to avoid
   * displaying loader for brief buffering events that resolve quickly.
   * 
   * @param isCurrentlyBuffering - Current buffering state from video player
   */
  const handleBufferingState = (isCurrentlyBuffering: boolean) => {
    // Clear any existing timeout
    if (bufferingTimeoutRef.current) {
      clearTimeout(bufferingTimeoutRef.current);
      bufferingTimeoutRef.current = null;
    }

    if (isCurrentlyBuffering) {
      // Start a timer - only show buffering UI after 300ms delay
      bufferingTimeoutRef.current = setTimeout(() => {
        patchPlayerUi({ showBufferingLoader: true });
      }, 300); // 300ms delay before showing buffer loader
    } else {
      // Immediately hide buffering UI when not buffering
      patchPlayerUi({ showBufferingLoader: false });
    }
  };

  /**
   * Auto-Hide Controls Effect
   * 
   * Automatically hides video controls after 5 seconds of inactivity.
   * Prevents hiding when modals are open to maintain usability.
   * Uses timeout management to prevent memory leaks.
   */
  // Auto-hide controls after inactivity
  useEffect(() => {
    if (showControls && !showSpeedModal) {
      // Clear any existing timeout
      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
      }
      
      // Set a new timeout
      controlsTimeoutRef.current = setTimeout(() => {
        patchPlayerUi({ showControls: false });
      }, 5000);
      
      return () => {
        if (controlsTimeoutRef.current) {
          clearTimeout(controlsTimeoutRef.current);
        }
      };
    }
  }, [showControls, showSpeedModal]);

  /**
   * Fullscreen Toggle Function
   * 
   * Handles orientation changes for fullscreen video experience.
   * Locks orientation to landscape for fullscreen, portrait for normal view.
   * Updates component state to adjust UI layout accordingly.
   */
  // Handle fullscreen toggle
  const toggleFullscreen = async () => {
    if (isFullscreen) {
      await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT);
      if (Platform.OS === 'android') {
        await NavigationBar.setVisibilityAsync('visible');
      }
      patchPlayerUi({ isFullscreen: false });
    } else {
      await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
      if (Platform.OS === 'android') {
        await NavigationBar.setVisibilityAsync('hidden');
        await NavigationBar.setBehaviorAsync('overlay-swipe');
      }
      patchPlayerUi({ isFullscreen: true });
    }
  };

  /**
   * Orientation Cleanup Effect
   * 
   * Ensures orientation is reset to portrait when component unmounts.
   * Prevents orientation lock issues when navigating away from streaming.
   */
  // Reset orientation when component unmounts
  useEffect(() => {
    return () => {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT);
      if (Platform.OS === 'android') {
        NavigationBar.setVisibilityAsync('visible');
      }
    };
  }, []);

  /**
   * Streaming URL Fetch Effect
   * 
  * Fetches video streaming URL and episode list from API on component mount.
  * Handles parameter validation, API error responses, and episode list setup.
   * Automatically loads saved playback position after successful URL fetch.
   */
  // Fetch the streaming URL and episodes when component mounts
  useEffect(() => {
    // Reset initial entry flag and lock for new episode
  hasCreatedInitialEntryRef.current = false;
    isCreatingInitialEntryRef.current = false;
    patchStreamState({ loading: true, error: null, streamingUrl: null });
    
    const fetchStreamingUrl = async () => {
      if (!id || !audioType || !episode) {
        patchStreamState({
          error: 'Missing required parameters',
          loading: false
        });
        return;
      }

      // Self-hosted catalog content (movies/series on the CDN): resolve the
      // video URL from Supabase instead of the anime API. No Referer needed.
      if (isCatalogId(id as string)) {
        try {
          const resolved = await catalogApi.resolveStream(slugFromCatalogId(id as string), episode as string);

          if (!resolved) {
            throw new Error('Video not found in catalog');
          }

          patchStreamState({ streamingUrl: resolved.videoUrl, referrerHeader: '' });

          if (resolved.episodeLabels.length > 0) {
            const currentIndex = resolved.episodeLabels.findIndex((label) => label === episode);
            patchStreamState({
              episodes: resolved.episodeLabels,
              currentEpisodeIndex: currentIndex >= 0 ? currentIndex : 0
            });
          } else {
            patchStreamState({ episodes: [episode as string], currentEpisodeIndex: 0 });
          }

          handleBufferingState(true);
          loadPlaybackPosition();
        } catch (err) {
          console.error('Error resolving catalog stream:', err);
          patchStreamState({ error: 'Failed to load this video. Please try again.' });
        } finally {
          patchStreamState({ loading: false });
        }
        return;
      }

      try {
        console.log(`Fetching streaming URL for anime ${id}, ${audioType}, episode ${episode}`);
        const referrer = await getReferrer();
        patchStreamState({ referrerHeader: referrer });
        const response = await fetch(
          `https://heavenscape.vercel.app/api/anime/search/${id}/${audioType}/${episode}`,
          { headers: { Referer: referrer } }
        );

        if (!response.ok) {
          throw new Error(`API error: ${response.status}`);
        }

        const data: StreamingResponse = await response.json();

        if (!data.direct) {
          throw new Error(data.error || 'No streaming URL returned');
        }

        console.log('Streaming URL fetched successfully');
        patchStreamState({ streamingUrl: data.direct });
        
        // Process episode list from API response
        if (data.episodes && data.episodes[audioType as 'sub' | 'dub']) {
          const apiEpisodes = data.episodes[audioType as 'sub' | 'dub'];
          patchStreamState({ episodes: apiEpisodes });
          
          // Find current episode index
          const currentIndex = apiEpisodes.findIndex((ep: string) => ep === episode);
          patchStreamState({ currentEpisodeIndex: currentIndex >= 0 ? currentIndex : 0 });
          
          console.log(`Loaded ${apiEpisodes.length} episodes from API for ${audioType}`);
        } else {
          // Fallback: single episode if no episode list in API response
          patchStreamState({ episodes: [episode as string], currentEpisodeIndex: 0 });
          console.log('No episode list in API response, using single episode');
        }
        
        // Set initial buffering state when starting to load video
        handleBufferingState(true);
        
        // Load saved playback position
        loadPlaybackPosition();
        
      } catch (err) {
        console.error('Error fetching streaming URL:', err);
        patchStreamState({ error: 'Failed to load streaming URL. Please try again.' });
      } finally {
        patchStreamState({ loading: false });
      }
    };

    fetchStreamingUrl();
  }, [id, audioType, episode]);

  /**
   * Auto-Save and Cleanup Effect
   * 
   * Sets up automatic saving of playback position every 2 minutes.
   * Saves at a fixed interval to persist progress locally.
   * Handles cleanup when component unmounts to save final position.
   */
  // Set up auto-save interval and save playback position when the component unmounts
  useEffect(() => {
    // Save playback position every 2 minutes (120 seconds)
    const autoSaveInterval = setInterval(() => {
      // Force save for interval - this is our intended 2-minute save
      savePlaybackPosition(true);
    }, 120000); // Changed from 15000ms (15s) to 120000ms (2 minutes)
    
    // Cleanup function - only runs when component unmounts
    return () => {
      clearInterval(autoSaveInterval);
      savePlaybackPosition(true); // Force save on cleanup
    };
  }, []); // Remove dependencies to prevent frequent re-runs

  /**
   * Hardware Back Button Effect
   * 
   * Handles Android hardware back button behavior:
   * - Exits fullscreen mode if currently fullscreen
   * - Saves playback position before navigation
   * - Navigates back to previous screen
   */
  // Handle Android back button
  useEffect(() => {
    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isFullscreen) {
        toggleFullscreen();
        return true;
      }
      
      // Save playback position before navigating back
      savePlaybackPosition(true); // Force save on navigation
      router.back();
      return true;
    });

    return () => backHandler.remove();
  }, [router, isFullscreen, currentTime]);

  /**
   * Cleanup Effect
   * 
   * Cleans up timers and resources when component unmounts
   * to prevent memory leaks and unnecessary operations.
   */
  useEffect(() => {
    return () => {
      // Clean up buffering timeout
      if (bufferingTimeoutRef.current) {
        clearTimeout(bufferingTimeoutRef.current);
      }
      // Clean up controls timeout (handled by existing effect but good to be safe)
      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
      }
    };
  }, []);

  // Get the watch history context
  const { getWatchedEpisodes } = useWatchHistory();
  
  /**
   * Load Playback Position Function
   * 
   * Retrieves saved watch progress from local history and offers resume option.
   * Checks watch history for matching episode and audio type.
   * Shows resume dialog for significant progress (>30 seconds).
   * Automatically seeks to saved position if user chooses to resume.
   */
  // Load saved playback position from local history
  const loadPlaybackPosition = async () => {
    try {
      // Check if we have this episode in watch history
      const watchedEpisodes = getWatchedEpisodes(id as string);
  const watchedEpisode = watchedEpisodes.find((ep) => 
        ep.episodeNumber === episode && 
        ep.audioType === (audioType as 'sub' | 'dub')
      );
      
      let position = 0;
      let foundPosition = false;
      
      // If found in watch history, use that position
      if (watchedEpisode && watchedEpisode.position) {
        position = watchedEpisode.position;
        foundPosition = true;
        console.log(`Found watch history position for ${id} episode ${episode}: ${position}ms`);
      } 
      
      // If we found a position and it's significant enough, ask to resume
      if (foundPosition && position > 30000) { // Only ask if more than 30 seconds in
        showConfirmAlert(
          "Resume Playback",
          "Do you want to continue where you left off?",
          async () => {
            // Resume
            player.currentTime = position / 1000;
            currentTimeRef.current = position;
            setCurrentTime(position);
          },
          undefined // Start Over (default behavior - do nothing)
        );
      }
    } catch (err) {
      console.error('Error loading playback position:', err);
    }
  };

  /**
   * Save Playback Position Function
   * 
   * Saves current playback progress to local watch history.
   * Records position and duration for accurate resume functionality.
   * Uses low threshold (5%) to track progress from early viewing.
   * Handles errors gracefully to prevent streaming interruption.
   */
  // Save current playback position to local watch history (with smart throttling)
  const savePlaybackPosition = async (force: boolean = false) => {
    try {
      // Smart throttling: allow manual saves every 10 seconds, but forced saves bypass entirely
      const now = Date.now();
      const timeSinceLastSave = now - lastSaveTimeRef.current;
      const isInitialSave = lastSaveTimeRef.current === 0;
      
      // Only throttle non-forced saves, and allow more frequent saves (10 seconds)
      if (timeSinceLastSave < 10000 && !isInitialSave && !force) {
        console.log(`Skipping save - too soon (${Math.floor(timeSinceLastSave / 1000)}s since last save)`);
        return;
      }
      
      // Read from refs so timers/listeners always see the latest position
      const positionMs = currentTimeRef.current;
      const durationMs = durationRef.current;

      // Validate that video has actually loaded with real duration (not 1ms placeholder)
      // Minimum threshold of 1000ms (1 second) ensures video data is valid
      if (positionMs > 0 && durationMs > 1000) {
        // Update timestamp for all successful saves
        lastSaveTimeRef.current = now;

        // Always add to history with current position, even if below threshold
        // This allows tracking progress from the beginning
        await addToHistory({
          id: id as string,
          episodeNumber: episode as string,
          audioType: audioType as 'sub' | 'dub',
          englishName: title as string || 'Unknown Anime',
          thumbnailUrl: thumbnail as string || '',
          position: Math.floor(positionMs), // Convert to integer (milliseconds)
          duration: Math.floor(durationMs)  // Convert to integer (milliseconds)
        });

        // Update the last saved position reference
        lastSavedPositionRef.current = positionMs;

        // Log that we've saved watch history (for debugging)
        console.log(`Saved watch history: ${id}, ep ${episode}, position: ${Math.floor(positionMs)}ms / ${Math.floor(durationMs)}ms`);
      }
    } catch (err) {
      console.error('Error saving playback position:', err);
    }
  };

  /**
   * Create Initial Watch History Entry
   * 
   * Creates an immediate watch history entry when episode starts playing.
   * This ensures the episode is tracked even if user stops watching quickly.
   * Only runs once per episode to avoid duplicates.
   */
  const createInitialWatchEntry = async () => {
    // Prevent concurrent executions with ref-based lock
    // Also validate that video has actually loaded with real duration (not 1ms placeholder)
    if (hasCreatedInitialEntryRef.current || isCreatingInitialEntryRef.current || durationRef.current <= 1000 || !id || !episode) return;

    // Set lock immediately to prevent race conditions
    isCreatingInitialEntryRef.current = true;

    try {
      console.log(`Creating initial watch history entry for: ${id}, ep ${episode}`);

      await addToHistory({
        id: id as string,
        episodeNumber: episode as string,
        audioType: audioType as 'sub' | 'dub',
        englishName: title as string || 'Unknown Anime',
        thumbnailUrl: thumbnail as string || '',
        position: Math.max(0, Math.floor(currentTimeRef.current)), // Start from current position (could be resume point)
        duration: Math.floor(durationRef.current)
      });

      hasCreatedInitialEntryRef.current = true;
      lastSavedPositionRef.current = currentTimeRef.current;
      
      console.log(`Initial watch history entry created: ${id}, ep ${episode}`);
    } catch (err) {
      console.error('Error creating initial watch entry:', err);
    } finally {
      // Always release the lock, even if there was an error
      isCreatingInitialEntryRef.current = false;
    }
  };

  /**
   * Back Navigation Handler
   * 
   * Handles manual back navigation with progress saving.
   * Ensures watch progress is preserved before leaving streaming screen.
   */
  const handleGoBack = () => {
    // Save playback position before navigating back
    savePlaybackPosition();
    router.back();
  };

  /**
   * Play/Pause Toggle Function
   *
   * Toggles video playback state between playing and paused.
   * The first play of a video runs the pre-roll ad ahead of playback.
   */
  // Toggle play/pause
  const togglePlayPause = () => {
    if (player.playing) {
      player.pause();
    } else {
      playWithPreRoll();
    }
  };

  /**
   * Pre-Roll Handler
   *
   * Runs one interstitial before the first play of a video, then starts
   * playback. Later plays (resuming after a pause) go straight through.
   * If no ad is loaded or the frequency cap blocks it, playback is not delayed.
   */
  const playWithPreRoll = async () => {
    if (preRollDoneRef.current || showingAdRef.current) {
      player.play();
      return;
    }
    preRollDoneRef.current = true;

    if (canShowInterstitial()) {
      showingAdRef.current = true;
      await showInterstitial('pre-roll');
      showingAdRef.current = false;
    }

    try {
      player.play();
    } catch {
      // Screen was left while the ad was up; the player is already released.
    }
  };

  /**
   * Mid-Roll Handler
   *
   * Pauses at the halfway mark for one interstitial, then resumes. Only fires
   * inside a 50–70% window so seeking near the end doesn't trigger a late ad,
   * and never on anything shorter than MID_ROLL_MIN_DURATION_MS.
   *
   * @param positionMs - Current playback position in milliseconds
   */
  const maybeShowMidRoll = async (positionMs: number) => {
    if (midRollDoneRef.current || showingAdRef.current) return;

    const durationMs = durationRef.current;
    if (durationMs < MID_ROLL_MIN_DURATION_MS) return;
    if (positionMs < durationMs * 0.5 || positionMs > durationMs * 0.7) return;
    if (!canShowInterstitial()) return;

    // Claim the slot before awaiting — timeUpdate fires twice a second.
    midRollDoneRef.current = true;
    showingAdRef.current = true;

    const wasPlaying = player.playing;
    player.pause();
    await showInterstitial('mid-roll');
    showingAdRef.current = false;

    try {
      if (wasPlaying) player.play();
    } catch {
      // Screen was left while the ad was up; the player is already released.
    }
  };

  /**
   * Video Seeking Handler
   * 
   * Handles programmatic seeking to specific video position.
   * Sets seeking state to prevent UI conflicts during seek operation.
   * Shows buffering state during seek for better user feedback.
   * 
   * @param value - Target position in milliseconds
   */
  // Handle video seeking (when user releases the slider)
  const handleSeek = (value: number) => {
    try {
      player.currentTime = value / 1000;
      currentTimeRef.current = value;
      setCurrentTime(value);
    } catch (err) {
      console.error('Error seeking video:', err);
    } finally {
      patchPlayerUi({ seeking: false });
      // Note: buffering state will be updated by the statusChange listener
    }
  };

  /**
   * Slider Seeking Handler
   * 
   * Handles real-time position updates during slider dragging.
   * Updates current time state without affecting video position.
   * Used for smooth slider interaction feedback.
   * 
   * @param value - New position value from slider
   */
  // Handle slider seeking (when user is actively dragging the slider)
  const handleSeeking = (value: number) => {
    setCurrentTime(value);
  };

  /**
   * Playback Speed Change Function
   * 
   * Changes video playback speed using Expo AV's rate control.
   * Updates selected speed state and closes speed selection modal.
   * 
   * @param speed - Target playback speed multiplier
   */
  // Change playback speed
  const changePlaybackSpeed = (speed: PlaybackSpeed) => {
    try {
      player.playbackRate = speed;
      setSelectedSpeed(speed);
      patchPlayerUi({ showSpeedModal: false });
    } catch (err) {
      console.error('Error changing playback speed:', err);
      showErrorAlert('Error', 'Failed to change playback speed');
    }
  };

  /**
   * Download Process Initiator
   * 
   * Handles episode download with comprehensive permission and confirmation flow:
   * - Validates streaming URL availability
   * - Requests storage permissions if needed
   * - Shows confirmation dialog with episode details
   * - Initiates download through context with unique ID
   * - Provides user feedback on success/failure
   */
  /**
   * In-App Download Process
   * 
   * Handles downloading through the app's download manager:
   * - Validates streaming URL availability
   * - Requests storage permissions if needed
   * - Shows confirmation dialog with episode details
   * - Initiates download through context with unique ID
   * - Provides user feedback on success/failure
   */
  // Start in-app download process
  const startAppDownload = async () => {
    if (!streamingUrl) {
      showErrorAlert('Error', 'No video URL available to download');
      return;
    }

    // First check permissions
    if (!downloadPermissionGranted) {
      const granted = await requestDownloadPermissions();
      if (!granted) {
        showErrorAlert('Permission Required', 'Storage permission is required to download videos');
        return;
      }
    }

    const episodeTitle = isCdnContent
      ? `${title || 'Video'}${episodeDisplay}`
      : (title ? `${title} - Episode ${episode}${audioLabel}` : `Episode ${episode}${audioLabel}`);
    
    try {
      // Generate a unique ID for this download
      const downloadId = `dl_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      
      await startDownload({
        id: downloadId,
        animeId: id as string,
        episodeNumber: episode as string,
        audioType: audioType as 'sub' | 'dub',
        title: episodeTitle,
        downloadUrl: streamingUrl!,
        thumbnail: '',
      });
      
      showSuccessAlert('Download Started', `${episodeTitle} has been added to your downloads`);
    } catch (error) {
      console.error('Download error:', error);
      showErrorAlert('Download Failed', 'There was an error starting the download. Please try again.');
    }
  };

  // Request media library permission and start download (in-app only —
  // videos must never be handed to the browser)
  const startDownloadProcess = async () => {
    await startAppDownload();
  };

  /**
   * Share Video Function
   * 
   * Opens native share dialog with episode information.
   * Shares episode title and streaming URL when available.
   * Handles share errors gracefully without interrupting playback.
   */
  // Share the video link
  const shareVideo = async () => {
    try {
      await Share.share({
        message: isCdnContent
          ? `Check out ${title || 'this'}${episodeDisplay} on Manzar!`
          : `Check out ${title ? title + ' - ' : ''}Episode ${episode} on Manzar!`,
        url: streamingUrl || ''
      });
    } catch (err) {
      console.error('Error sharing video:', err);
    }
  };

  /**
   * Render Playback Speed Grid
   *
   * Compact, orientation-aware speed selector that mirrors native video players.
   */
  const renderSpeedGrid = () => {
    const optionWidthStyle = isLandscape ? styles.speedChipLandscape : styles.speedChipPortrait;
    const containerStyle = [
      styles.speedGridContainer,
      isLandscape && styles.speedGridContainerLandscape
    ];

    return (
      <View style={containerStyle}>
        {PLAYBACK_SPEEDS.map((speed) => {
          const isSelected = selectedSpeed === speed;
          return (
            <TouchableOpacity
              key={speed}
              style={[
                styles.speedChip,
                optionWidthStyle,
                isSelected && styles.selectedSpeedGridItem
              ]}
              onPress={() => changePlaybackSpeed(speed)}
            >
              <Text style={[
                styles.speedChipText,
                isSelected && styles.selectedSpeedGridItemText
              ]}>
                {speed}x
              </Text>
              {isSelected && (
                <MaterialCommunityIcons
                  name="check"
                  size={16}
                  color={Colors.dark.buttonBackground}
                  style={styles.speedChipIcon}
                />
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  return (
    <View style={[
      styles.container, 
      isFullscreen && styles.fullscreenContainer
    ]}>
      <StatusBar style="light" translucent={true} hidden={isFullscreen} />

      {/* Header - hidden in fullscreen mode */}
      {!isFullscreen && (
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={handleGoBack}>
            <MaterialCommunityIcons name="arrow-left" size={24} color={Colors.dark.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {title ? `${title}` : 'Episode'}{episodeDisplay}
            {episodes.length > 1 && (
              <Text style={styles.episodeCounter}> ({currentEpisodeIndex + 1}/{episodes.length})</Text>
            )}
          </Text>
          <TouchableOpacity style={styles.shareButton} onPress={shareVideo}>
            <MaterialCommunityIcons name="share-variant" size={24} color={Colors.dark.text} />
          </TouchableOpacity>
        </View>
      )}

      {/* Main video content area with touch interaction for control toggle */}
      <TouchableOpacity 
        activeOpacity={1}
        style={styles.videoContainer}
        onPress={() => {
          if (!showControls) {
            // Sync the seek bar to the live position before revealing controls
            setCurrentTime(currentTimeRef.current);
          }
          patchPlayerUi({ showControls: !showControls });
        }}
      >
        {loading ? (
          // Loading state with spinner and message
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={Colors.dark.buttonBackground} />
            <Text style={styles.loadingText}>Loading stream...</Text>
          </View>
        ) : error ? (
          // Error state with retry option
          <View style={styles.errorContainer}>
            <MaterialCommunityIcons name="alert-circle-outline" size={48} color={Colors.dark.buttonBackground} />
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryButton} onPress={() => router.replace({ pathname: '/streaming', params: params })}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          // Main video player container
          <View style={styles.playerContainer}>
            {streamingUrl ? (
              <>
                {/* expo-video player with custom controls */}
                <VideoView
                  player={player}
                  style={styles.video}
                  contentFit="contain"
                  nativeControls={false}
                  fullscreenOptions={{ enable: false }}
                  onFirstFrameRender={() => setShowPoster(false)}
                />

                {/* Poster overlay shown until the first video frame renders */}
                {showPoster && thumbnail ? (
                  <Image
                    source={{ uri: getThumbnailUrl(thumbnail as string) }}
                    style={[styles.poster, { position: 'absolute', top: 0, left: 0 }]}
                  />
                ) : null}
                
                {/* Buffering loader overlay - integrated into the video player */}
                {showBufferingLoader && (
                  <View style={styles.bufferingOverlay}>
                    <ActivityIndicator 
                      size="large" 
                      color={Colors.dark.buttonBackground} 
                    />
                  </View>
                )}
                
                {/* Custom controls overlay with conditional visibility */}
                {showControls && (
                  <View style={styles.controlsOverlay}>
                    {/* Top controls bar - title and navigation in fullscreen */}
                    <View style={styles.topControlsBar}>
                      {isFullscreen && (
                        <TouchableOpacity style={styles.topButton} onPress={handleGoBack}>
                          <MaterialCommunityIcons name="arrow-left" size={24} color="white" />
                        </TouchableOpacity>
                      )}
                      <Text style={styles.videoTitle} numberOfLines={1}>
                        {isCdnContent
                          ? `${title || 'Now playing'}${episodeDisplay}`
                          : `${title ? `${title} - ` : ''}Episode ${episode}${audioLabel}`}
                      </Text>
                      {isFullscreen && (
                        <TouchableOpacity style={styles.topButton} onPress={shareVideo}>
                          <MaterialCommunityIcons name="share-variant" size={24} color="white" />
                        </TouchableOpacity>
                      )}
                    </View>
                    
                    {/* Restructured center controls - single row for better landscape experience */}
                    <View style={styles.centerControlsContainer}>
                      <View style={styles.allControlsRow}>
                        {/* Previous Episode button - only show if available */}
                        {episodes.length > 1 && (
                          <TouchableOpacity 
                            style={[
                              styles.controlIcon,
                              currentEpisodeIndex <= 0 && styles.disabledButton
                            ]}
                            onPress={goToPreviousEpisode}
                            disabled={currentEpisodeIndex <= 0}
                          >
                            <MaterialCommunityIcons 
                              name="skip-previous" 
                              size={28} 
                              color={currentEpisodeIndex <= 0 ? "rgba(255, 255, 255, 0.3)" : "white"}
                            />
                          </TouchableOpacity>
                        )}
                        
                        {/* Backward 10s button */}
                        <TouchableOpacity 
                          style={styles.controlIcon} 
                          onPress={skipBackward}
                        >
                          <MaterialCommunityIcons 
                            name="rewind-10" 
                            size={28} 
                            color="white" 
                          />
                        </TouchableOpacity>
                        
                        {/* Center play/pause button */}
                        <TouchableOpacity 
                          style={styles.playPauseIcon} 
                          onPress={togglePlayPause}
                        >
                          <MaterialCommunityIcons
                            name={isPlaying ? "pause" : "play"}
                            size={42}
                            color="white"
                          />
                        </TouchableOpacity>
                        
                        {/* Forward 10s button */}
                        <TouchableOpacity 
                          style={styles.controlIcon} 
                          onPress={skipForward}
                        >
                          <MaterialCommunityIcons 
                            name="fast-forward-10" 
                            size={28} 
                            color="white" 
                          />
                        </TouchableOpacity>
                        
                        {/* Next Episode button - only show if available */}
                        {episodes.length > 1 && (
                          <TouchableOpacity 
                            style={[
                              styles.controlIcon,
                              currentEpisodeIndex >= episodes.length - 1 && styles.disabledButton
                            ]}
                            onPress={goToNextEpisode}
                            disabled={currentEpisodeIndex >= episodes.length - 1}
                          >
                            <MaterialCommunityIcons 
                              name="skip-next" 
                              size={28} 
                              color={currentEpisodeIndex >= episodes.length - 1 ? "rgba(255, 255, 255, 0.3)" : "white"}
                            />
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                    
                    {/* Bottom controls bar with progress and action buttons */}
                    <View style={styles.bottomControlsBar}>
                      {/* Progress slider and timestamps */}
                      <View style={styles.progressContainer}>
                        <Text style={[styles.timeText, styles.timeLabel]}>{formatTime(currentTime)}</Text>
                        <Slider
                          style={styles.progressSlider}
                          minimumValue={0}
                          maximumValue={duration || 1}
                          value={currentTime}
                          onSlidingStart={() => patchPlayerUi({ seeking: true })}
                          onValueChange={handleSeeking}
                          onSlidingComplete={handleSeek}
                          minimumTrackTintColor={Colors.dark.buttonBackground}
                          maximumTrackTintColor="rgba(255, 255, 255, 0.3)"
                          thumbTintColor={Colors.dark.buttonBackground}
                        />
                        <Text style={[styles.timeText, styles.timeLabel, styles.timeLabelRight]}>{formatTime(duration)}</Text>
                      </View>
                      
                      {/* Bottom buttons row with all video controls */}
                      <View style={styles.bottomButtonsRow}>
                        {/* Play/Pause button */}
                        <TouchableOpacity 
                          style={styles.controlButton} 
                          onPress={togglePlayPause}
                        >
                          <MaterialCommunityIcons
                            name={isPlaying ? "pause" : "play"}
                            size={24}
                            color="white"
                          />
                        </TouchableOpacity>
                        
                        {/* Playback speed button */}
                        <TouchableOpacity 
                          style={styles.controlButton} 
                          onPress={() => patchPlayerUi({ showSpeedModal: true })}
                        >
                          <MaterialCommunityIcons name="fast-forward" size={24} color="white" />
                          <Text style={styles.buttonLabel}>{selectedSpeed}x</Text>
                        </TouchableOpacity>
                        
                        {/* Download button */}
                        <TouchableOpacity 
                          style={styles.controlButton} 
                          onPress={startDownloadProcess}
                        >
                          <MaterialCommunityIcons name="download" size={24} color="white" />
                        </TouchableOpacity>
                        
                        {/* Fullscreen toggle button */}
                        <TouchableOpacity 
                          style={styles.controlButton} 
                          onPress={toggleFullscreen}
                        >
                          <MaterialCommunityIcons 
                            name={isFullscreen ? "fullscreen-exit" : "fullscreen"} 
                            size={24} 
                            color="white" 
                          />
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                )}
              </>
            ) : (
              // Fallback thumbnail container when no streaming URL
              <View style={styles.thumbnailContainer}>
                {thumbnail ? (
                  <Image 
                    source={{ uri: getThumbnailUrl(thumbnail as string) }} 
                    style={styles.thumbnail} 
                    resizeMode="cover" 
                  />
                ) : (
                  <View style={styles.placeholderContainer}>
                    <MaterialCommunityIcons name="video-off" size={48} color={Colors.dark.secondaryText} />
                    <Text style={styles.placeholderText}>Video preview not available</Text>
                  </View>
                )}
              </View>
            )}
          </View>
        )}
      </TouchableOpacity>

      {/* Speed selection modal with predefined speed options */}
      <Modal
        visible={showSpeedModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => patchPlayerUi({ showSpeedModal: false })}
      >
        <TouchableOpacity 
          style={styles.modalOverlay} 
          activeOpacity={1}
          onPress={() => patchPlayerUi({ showSpeedModal: false })}
        >
          <View style={styles.modalContent} onStartShouldSetResponder={() => true}>
            {renderSpeedGrid()}
            <TouchableOpacity 
              style={styles.modalCloseButton}
              onPress={() => patchPlayerUi({ showSpeedModal: false })}
            >
              <Text style={styles.modalCloseButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}