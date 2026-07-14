// React core hooks for state management and component lifecycle
import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from "react";

// Supabase authentication service + client
import { authService, supabase } from '../lib/supabase';
import type { User } from '@supabase/supabase-js';

// React Native and Expo utilities for user interaction and authentication
import * as Google from 'expo-auth-session/providers/google';
import { makeRedirectUri } from 'expo-auth-session';

// Custom alert components for dark-themed alerts
import { showErrorAlert } from '../components/CustomAlert';

// Notification service for push notifications
import { notificationService } from '../lib/notificationService';

// AsyncStorage for local cache management
import AsyncStorage from '@react-native-async-storage/async-storage';

// Sync engine for local-first architecture
import syncEngine from '../lib/syncEngine';

/**
 * Password-based authentication - Custom login system
 * All users are stored in the 'profiles' table in Supabase
 */
interface PasswordAuthInfo {
  email: string;
  password?: string;
}

/*
 * ── Commented out OTP information structure ──────────────────
 * Original OTP interface for reference. Keeping for future use.
 */

/*
interface OTPInfo {
  email: string;
  expiresAt: Date;
  name?: string;
}

const OTP_EXPIRY_MINUTES = 10;
*/

interface GlobalContextType {
  isLogged: boolean;
  setIsLogged: (value: boolean) => void;
  user: User | null;
  setUser: (user: User | null) => void;
  loading: boolean;
  // Custom password-based auth methods
  signUp: (email: string, password: string, username: string) => Promise<{ user: User | null }>;
  signIn: (email: string, password: string) => Promise<{ user: User | null }>;
  // Commented out methods
  // signUpOTP: (email: string, name: string) => Promise<OTPInfo>;
  // signInOTP: (email: string) => Promise<OTPInfo>;
  // signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  // sendOTP: (email: string, name?: string) => Promise<OTPInfo>;
  // verifyOTP: (code: string) => Promise<void>;
  // otpInfo: OTPInfo | null;
  // setOtpInfo: (info: OTPInfo | null) => void;
}

const GlobalContext = createContext<GlobalContextType | undefined>(undefined);

export const useGlobalContext = () => {
  const context = useContext(GlobalContext);
  if (!context) {
    throw new Error('useGlobalContext must be used within a GlobalProvider');
  }
  return context;
};

interface GlobalProviderProps {
  children: ReactNode;
}

const GlobalProvider = ({ children }: GlobalProviderProps) => {
  const [isLogged, setIsLogged] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  // const [otpInfo, setOtpInfo] = useState<OTPInfo | null>(null);

  /*
   * ── Commented out Google OAuth Configuration ─────────────────
   * Original Google OAuth setup. Keeping for future use.
   */

  /*
  const googleClientIdWeb = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB as string;
  const googleClientIdAndroid = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID as string;
  const googleClientIdIos = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_IOS as string;

  if (!googleClientIdWeb || !googleClientIdAndroid || !googleClientIdIos) {
    console.error("Missing Google Client ID configuration in .env");
  }

  const redirectUri = makeRedirectUri({
    scheme: 'kaizen',
    path: 'auth/callback',
  });
  console.log("Using Redirect URI:", redirectUri);

  const [request, response, promptAsync] = Google.useAuthRequest({
    webClientId: googleClientIdWeb,
    androidClientId: googleClientIdAndroid,
    iosClientId: googleClientIdIos,
    scopes: ['profile', 'email'],
  });
  */

  // ── Initial auth check ────────────────────────────────────────────────
  useEffect(() => {
    if (!initialAuthCheckCompleted.current) {
      checkAuth();
    }
  }, []);

  useEffect(() => {
    if (isLogged && user && !userStateUpdateInProgress.current) {
      console.log('GlobalProvider: User logged in, SyncManager will handle data sync');
    }
  }, [isLogged, user]);

  /*
   * ── Commented out Google OAuth response handler ───────────────────
   * Original Google auth response handling. Keeping for future use.
   */

  /*
  const userStateUpdateInProgress = useRef(false);

  useEffect(() => {
    const handleGoogleResponse = async () => {
      if (response?.type === 'success') {
        setLoading(true);
        const { authentication } = response;
        if (authentication?.idToken) {
          console.log('Google Auth Success - Received ID Token.');
          try {
            userStateUpdateInProgress.current = true;

            const { user: supaUser } = await authService.signInWithGoogleIdToken(authentication.idToken);

            if (supaUser) {
              console.log('Supabase session created. User:', supaUser.id);
              setUser(supaUser);
              setIsLogged(true);
              console.log('GlobalProvider: setIsLogged(true) called.');

              notificationService.registerDevice(supaUser.id).catch(err => {
                console.error('Failed to register device for notifications:', err);
              });

              console.log('Google sign-in complete, SyncManager will handle data sync');
            } else {
              throw new Error('Supabase session created, but failed to get user data.');
            }
          } catch (error) {
            console.error('Error verifying token/creating session with Supabase:', error);
            showErrorAlert('Authentication Failed', error instanceof Error ? error.message : 'Could not sign in with Google.');
            setUser(null);
            setIsLogged(false);
          } finally {
            setLoading(false);
            userStateUpdateInProgress.current = false;
          }
        } else {
          console.warn('Google Auth Success but no ID Token received.');
          showErrorAlert('Authentication Failed', 'Could not retrieve necessary information from Google.');
          setLoading(false);
        }
      } else if (response?.type === 'error') {
        console.error('Google Auth Error:', response.error);
        showErrorAlert('Authentication Failed', response.error?.message || 'Google authentication failed.');
        setLoading(false);
      } else if (response?.type === 'cancel') {
        console.log('Google Auth Cancelled by user.');
        setLoading(false);
      }
    };

    handleGoogleResponse();
  }, [response]);
  */

  const userStateUpdateInProgress = useRef(false);

  const initialAuthCheckCompleted = useRef(false);

  const checkAuth = async () => {
    if (initialAuthCheckCompleted.current) return;

    try {
      console.log('Checking authentication status...');
      const { isValid, user: sessionUser } = await authService.checkSession();

      if (isValid && sessionUser) {
        console.log(`Authentication valid, user: ${sessionUser.id}`);
        setUser(sessionUser);
        setIsLogged(true);
        console.log('GlobalProvider: Authentication complete, user is logged in');

        notificationService.registerDevice(sessionUser.id).catch(err => {
          console.error('Failed to register device for notifications:', err);
        });
      } else {
        console.log('Authentication invalid or no user');
        setUser(null);
        setIsLogged(false);
      }
    } catch (error) {
      console.error('Auth check error:', error);
      setUser(null);
      setIsLogged(false);
    } finally {
      setLoading(false);
      initialAuthCheckCompleted.current = true;
    }
  };

  /**
   * Custom password-based sign up
   * Creates user in Supabase Auth and saves profile to database
   */
  const signUp = async (email: string, password: string, username: string) => {
    setLoading(true);
    try {
      userStateUpdateInProgress.current = true;

      const { user: newUser } = await authService.signUpWithPassword(email, password, username);

      if (!newUser) {
        throw new Error('Sign up succeeded but no user was returned.');
      }

      setUser(newUser);
      setIsLogged(true);

      notificationService.registerDevice(newUser.id).catch(err => {
        console.error('Failed to register device for notifications:', err);
      });

      console.log('Sign up complete, user profile saved to database');
      return { user: newUser };
    } catch (error) {
      console.error('Sign up error:', error);
      throw error;
    } finally {
      setLoading(false);
      userStateUpdateInProgress.current = false;
    }
  };

  /**
   * Custom password-based sign in
   */
  const signIn = async (email: string, password: string) => {
    setLoading(true);
    try {
      userStateUpdateInProgress.current = true;

      const { user: authenticatedUser } = await authService.signInWithPassword(email, password);

      if (!authenticatedUser) {
        throw new Error('Sign in succeeded but no user was returned.');
      }

      setUser(authenticatedUser);
      setIsLogged(true);

      notificationService.registerDevice(authenticatedUser.id).catch(err => {
        console.error('Failed to register device for notifications:', err);
      });

      console.log('Sign in complete, SyncManager will handle data sync');
      return { user: authenticatedUser };
    } catch (error) {
      console.error('Sign in error:', error);
      throw error;
    } finally {
      setLoading(false);
      userStateUpdateInProgress.current = false;
    }
  };

  /*
   * ── Commented out OTP-based authentication methods ───────────────────
   * Original OTP sign up, sign in, and verification. Keeping for future use.
   */

  /*
  const signUp = async (email: string, name: string) => {
    setLoading(true);
    try {
      await authService.sendOTP(email);

      const expiresAt = new Date();
      expiresAt.setMinutes(expiresAt.getMinutes() + OTP_EXPIRY_MINUTES);

      const otpData: OTPInfo = { email, expiresAt, name };
      setOtpInfo(otpData);
      return otpData;
    } catch (error) {
      console.error('Signup error:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const sendOTP = async (email: string, name?: string) => {
    setLoading(true);
    try {
      await authService.sendOTP(email);

      const expiresAt = new Date();
      expiresAt.setMinutes(expiresAt.getMinutes() + OTP_EXPIRY_MINUTES);

      const otpData: OTPInfo = { email, expiresAt, name };
      setOtpInfo(otpData);
      return otpData;
    } catch (error) {
      console.error('Send OTP error:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const verifyOTP = async (code: string) => {
    setLoading(true);
    try {
      if (!otpInfo) {
        throw new Error('Missing OTP information. Please request a new verification code.');
      }

      const { email, name } = otpInfo;

      userStateUpdateInProgress.current = true;

      const { user: verifiedUser } = await authService.verifyEmailToken(email, code, name);

      if (!verifiedUser) {
        throw new Error('Verification succeeded but no user was returned.');
      }

      setUser(verifiedUser);

      console.log('OTP verification successful, updating authentication state');
      setIsLogged(true);

      notificationService.registerDevice(verifiedUser.id).catch(err => {
        console.error('Failed to register device for notifications:', err);
      });

      console.log('OTP verification complete, SyncManager will handle data sync');

      setOtpInfo(null);
    } catch (error) {
      console.error('OTP verification error:', error);
      throw error;
    } finally {
      setLoading(false);
      userStateUpdateInProgress.current = false;
    }
  };

  const signInOTP = async (email: string) => {
    setLoading(true);
    try {
      await authService.sendOTP(email);

      const expiresAt = new Date();
      expiresAt.setMinutes(expiresAt.getMinutes() + OTP_EXPIRY_MINUTES);

      const otpData: OTPInfo = { email, expiresAt };
      setOtpInfo(otpData);
      return otpData;
    } catch (error) {
      console.error('Login error:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const signInWithGoogle = async (): Promise<void> => {
    setLoading(true);
    try {
      await promptAsync();
    } catch (error) {
      console.error('Error initiating Google prompt:', error);
      showErrorAlert('Error', 'Could not start Google sign-in process.');
      setLoading(false);
    }
  };
  */

  const logout = async () => {
    setLoading(true);
    try {
      console.log('Starting logout process...');
      userStateUpdateInProgress.current = true;

      setUser(null);
      setIsLogged(false);

      const syncClearPromise = syncEngine.clearOnLogout();
      const cacheClearPromise = clearAppCache();
      const logoutPromise = authService.logout();

      await Promise.all([syncClearPromise, cacheClearPromise, logoutPromise]);

      console.log('Logout process complete');
    } catch (error) {
      console.error('Logout error:', error);
      setUser(null);
      setIsLogged(false);
    } finally {
      setLoading(false);
      userStateUpdateInProgress.current = false;
    }
  };

  const clearAppCache = async () => {
    console.log('Clearing app cache data...');
    try {
      const searchCacheKeys = ['search_results_cache', 'search_params_cache', 'recent_searches'];
      const animeDataCacheKeys = [
        'anime_details_cache', 'trending_anime_cache', 'top_anime_cache',
        'seasonal_anime_cache', 'carousel_anime_cache', 'related_anime_cache',
      ];
      const userDataCacheKeys = [
        'user_preferences', 'last_view_position', 'playback_settings',
        'filter_preferences', 'last_selected_tabs',
      ];

      try {
        const allStorageKeys = await AsyncStorage.getAllKeys();
        const additionalKeys = allStorageKeys.filter(key =>
          key !== '@kaizen_downloads' &&
          !searchCacheKeys.includes(key) &&
          !animeDataCacheKeys.includes(key) &&
          !userDataCacheKeys.includes(key) &&
          !key.includes('download'),
        );

        const allCacheKeys = [...searchCacheKeys, ...animeDataCacheKeys, ...userDataCacheKeys, ...additionalKeys];

        console.log(`Clearing ${allCacheKeys.length} app cache items...`);
        await Promise.all(allCacheKeys.map(key => AsyncStorage.removeItem(key)));

        console.log('App cache cleared successfully');
      } catch (storageError) {
        console.error('Error accessing all storage keys:', storageError);
        const fallbackKeys = [...searchCacheKeys, ...animeDataCacheKeys, ...userDataCacheKeys];
        console.log(`Falling back to clearing ${fallbackKeys.length} known cache keys...`);
        await Promise.all(fallbackKeys.map(key => AsyncStorage.removeItem(key)));
      }
    } catch (error) {
      console.error('Error clearing app cache:', error);
    }
  };

  return (
    <GlobalContext.Provider
      value={{
        isLogged,
        setIsLogged,
        user,
        setUser,
        loading,
        signUp,
        signIn,
        logout,
        // Commented out methods for future use
        // signInWithGoogle,
        // sendOTP,
        // verifyOTP,
        // otpInfo,
        // setOtpInfo,
      }}
    >
      {children}
    </GlobalContext.Provider>
  );
};

export default GlobalProvider;