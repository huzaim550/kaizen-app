// Expo Router components for navigation structure and routing
import { Stack, router, useRootNavigationState } from "expo-router";

// React hooks for side effects and lifecycle management
import { useEffect } from 'react';

// React Navigation theming for consistent dark mode styling
import { ThemeProvider, DarkTheme } from "@react-navigation/native";

// Status bar component for controlling appearance
import { StatusBar } from 'expo-status-bar';

// System UI configuration for navigation bar theming
import * as SystemUI from 'expo-system-ui';

// Navigation bar configuration for proper theming
import * as NavigationBar from 'expo-navigation-bar';

// Expo splash screen utilities for app initialization
import * as SplashScreen from 'expo-splash-screen';

// React Native core components for user feedback
import { Alert } from 'react-native';

// Expo linking utilities for deep link handling and URL parsing
import * as Linking from 'expo-linking';

// Expo web browser for OAuth authentication flows
import * as WebBrowser from 'expo-web-browser';

// Expo constants for app configuration and environment info
import Constants from 'expo-constants';

// URL polyfill for React Native environment compatibility
import 'react-native-url-polyfill/auto';

// Auth client and authentication service initialization (Supabase)
import { supabase as client, authService } from '../lib/supabase';

// Global context provider for user authentication and app state
import GlobalProvider from '../context/GlobalProvider';

// Watchlist context for managing user's saved anime
import { WatchlistProvider } from '../contexts/WatchlistContext';

// Downloads context for managing offline content
import DownloadsProvider from '../contexts/DownloadsContext';

// Watch history context for tracking viewed episodes
import { WatchHistoryProvider } from '../contexts/WatchHistoryContext';

// Authentication synchronization service for data consistency
import { AuthSyncService } from '../context/AuthSyncService';

// Sync manager for coordinating data synchronization across contexts
import SyncManager from '../context/SyncManager';

// Version service for automatic update checking
import { checkForUpdates } from '../lib/versionService';

// Notification service for push notifications
import { notificationService } from '../lib/notificationService';

// AdMob service for banner and interstitial ads
import { initAds } from '../lib/adsService';

// Custom alert component for dark-themed alerts
import { CustomAlert, showErrorAlert } from '../components';

// Application color constants for consistent theming
import Colors from '../constants/Colors';

/**
 * OAuth Session Initialization
 * 
 * Critical setup for handling OAuth callbacks from Supabase authentication.
 * Ensures proper session completion when users return from external auth providers.
 */
// Initialize web browser for OAuth sessions - critical for handling callbacks from Supabase
WebBrowser.maybeCompleteAuthSession();

/**
 * Splash Screen Configuration
 * 
 * Prevents automatic hiding of splash screen to allow for proper app initialization.
 * Provides smooth transition from splash to main app content.
 */
// Prevent the splash screen from auto-hiding
SplashScreen.preventAutoHideAsync().catch(() => {
  /* reloading the app might trigger some race conditions, ignore them */
});

/**
 * RootLayout Component
 * 
 * The root component that wraps the entire application with:
 * - Context providers for global state management
 * - Navigation theming and structure
 * - Deep link handling for OAuth and app navigation
 * - Splash screen management and app initialization
 * - Error handling for initialization failures
 */
export default function RootLayout() {
  // Create URL prefix for deep link parsing
  const prefix = Linking.createURL('/');

  // Root navigation state — used to gate any initial navigation until the
  // Root Layout (Stack navigator) has actually mounted. Navigating before
  // `rootNavigationState?.key` is defined throws
  // "Attempted to navigate before mounting the Root Layout component."
  const rootNavigationState = useRootNavigationState();

  /**
   * App Initialization Effect
   * 
   * Handles critical app startup tasks:
   * - Router parameter reset for clean navigation state
   * - Supabase client initialization
   * - Splash screen management with proper timing
   * - Deep link listener setup and initial URL handling
   * - Error handling with user feedback
   */
  useEffect(() => {
    async function prepare() {
      try {
        console.log('Auth client initialized in _layout');
        
        // Configure system UI to match app background exactly
        await SystemUI.setBackgroundColorAsync(Colors.dark.background);
        
        // Configure navigation bar to match app background
        await NavigationBar.setBackgroundColorAsync(Colors.dark.background);
        await NavigationBar.setButtonStyleAsync('light');

        // Check for app updates after initialization
        setTimeout(() => {
          checkForUpdates();
        }, 1000); // Delay to ensure app is fully loaded

        // Setup notification listeners on app start
        notificationService.setupNotificationListeners();

        // Initialise ads early so the first pre-roll is preloaded before playback
        initAds();
        
        // Add artificial delay to improve initial rendering
        await new Promise(resolve => setTimeout(resolve, 300));
        
        // Hide splash screen after initialization
        await SplashScreen.hideAsync();
      } catch (e) {
        console.warn('Error initializing app:', e);
        showErrorAlert(
          'Initialization Error',
          'There was an error initializing the app. Please try again.'
        );
        
        // Hide splash screen even if there's an error
        await SplashScreen.hideAsync().catch(console.warn);
      }
    }

    // Set up deep link handling for the app. This live listener only fires
    // post-mount (in response to real OS URL events), so it is safe to attach
    // immediately without waiting for navigation readiness.
    const subscription = Linking.addEventListener('url', handleDeepLink);

    prepare();

    // Cleanup subscriptions
    return () => {
      subscription.remove();
    };
  }, []);

  /**
   * Initial URL Navigation (mount-safe)
   *
   * The cold-start URL that launched the app can trigger a `router.replace(...)`.
   * That must NOT run before the Root Layout's <Stack> navigator has mounted,
   * otherwise Expo Router throws "Attempted to navigate before mounting the
   * Root Layout component." We gate it on `rootNavigationState?.key`, which is
   * only defined once the root navigator is ready.
   */
  useEffect(() => {
    if (!rootNavigationState?.key) return;

    Linking.getInitialURL().then(url => {
      if (url) {
        handleDeepLink({ url });
      }
    });
  }, [rootNavigationState?.key]);

  /**
   * Deep Link Handler
   * 
   * Processes incoming deep links for:
   * - OAuth authentication callbacks from Supabase
   * - Direct navigation to specific app screens
   * - Session token handling and validation
   * - Immediate navigation to prevent "not found" flashes
   * 
   * @param url - The incoming deep link URL to process
   */
  // Handle deep links
  const handleDeepLink = ({ url }: { url: string }) => {
    console.log('Deep link detected:', url);
    const { path, queryParams } = Linking.parse(url);
    console.log('Parsed deep link path:', path);
    console.log('Parsed query params:', queryParams);

    // Immediately navigate to auth-callback for any authentication-related paths
    if (path === 'auth/callback' || 
        url.includes('auth/callback') || 
        url.includes('session') || 
        url.includes('token')) {
      console.log('Auth callback deep link detected. Navigating to auth-callback loading screen immediately.');
      
      // Use immediate navigation without setTimeout to prevent "not found" flash
      router.replace('/(auth)/auth-callback');
      
    } else if (path === '(tabs)/explore') {
      // Direct navigation to explore tab
      router.replace('/(tabs)/explore');
    } else if (path === '(auth)/sign-in') {
      // Direct navigation to sign-in screen
      router.replace('/(auth)/sign-in');
    }
    // Add more specific path handling if needed
  };

  /**
   * Context Provider Hierarchy
   * 
   * Establishes the context provider hierarchy for global state management:
   * 1. DownloadsProvider - Manages offline content and download states
   * 2. WatchlistProvider - Manages user's saved anime collection
   * 3. WatchHistoryProvider - Tracks episode viewing history
   * 4. GlobalProvider - Handles user authentication and global app state
   * 5. AuthSyncService & SyncManager - Coordinate data synchronization
   * 
   * Order is important: data contexts first, then auth, then sync services.
   */
  return (
    <DownloadsProvider>
      <WatchlistProvider>
        <WatchHistoryProvider>
          <GlobalProvider>
            {/* Include both sync services for redundancy */}
            <AuthSyncService />
            <SyncManager />
            <ThemeProvider value={DarkTheme}>
              <StatusBar style="light" backgroundColor="#161622" />
              {/* Root navigation stack with dark theme configuration */}
              <Stack
                screenOptions={{
                  headerShown: false, // Hide headers by default for custom navigation
                  headerStyle: {
                    backgroundColor: '#161622', // Dark header background
                  },
                  headerTintColor: '#FFFFFF', // White header text
                  contentStyle: {
                    backgroundColor: '#161622', // Dark screen background
                  },
                }}
              />
              {/* Custom Alert Component for dark-themed alerts */}
              <CustomAlert />
            </ThemeProvider>
          </GlobalProvider>
        </WatchHistoryProvider>
      </WatchlistProvider>
    </DownloadsProvider>
  );
}
