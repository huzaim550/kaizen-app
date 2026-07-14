// React core hooks for state management and component lifecycle
import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from "react";

// Supabase authentication service + client
import { authService } from '../lib/supabase';
import type { User } from '@supabase/supabase-js';

// Notification service for push notifications
import { notificationService } from '../lib/notificationService';

// AsyncStorage for local cache management
import AsyncStorage from '@react-native-async-storage/async-storage';

// Sync engine for local-first architecture
import syncEngine from '../lib/syncEngine';

interface GlobalContextType {
  isLogged: boolean;
  setIsLogged: (value: boolean) => void;
  user: User | null;
  setUser: (user: User | null) => void;
  loading: boolean;
  /** Email/password sign up. When needsVerification is true the UI must route to the OTP screen. */
  signUp: (email: string, password: string, username: string) => Promise<{ user: User | null; needsVerification: boolean }>;
  signIn: (email: string, password: string) => Promise<{ user: User | null }>;
  /** Verify the 6-digit signup code and log the user in. */
  verifySignupOtp: (email: string, code: string) => Promise<{ user: User | null }>;
  /** Re-send the signup confirmation code. */
  resendSignupOtp: (email: string) => Promise<void>;
  /** Start password recovery (emails a 6-digit code). */
  requestPasswordReset: (email: string) => Promise<void>;
  /** Verify the recovery code (creates a session, but does NOT flip isLogged yet). */
  verifyRecoveryOtp: (email: string, code: string) => Promise<void>;
  /** Set the new password after a verified recovery code, then log the user in. */
  completePasswordReset: (newPassword: string) => Promise<{ user: User | null }>;
  logout: () => Promise<void>;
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

  const userStateUpdateInProgress = useRef(false);
  const initialAuthCheckCompleted = useRef(false);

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

  const checkAuth = async () => {
    if (initialAuthCheckCompleted.current) return;

    try {
      console.log('Checking authentication status...');
      const { isValid, user: sessionUser } = await authService.checkSession();

      if (isValid && sessionUser) {
        console.log(`Authentication valid, user: ${sessionUser.id}`);
        setUser(sessionUser);
        setIsLogged(true);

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

  /** Mark the given user as logged in and kick off device registration. */
  const completeLogin = (loggedInUser: User) => {
    setUser(loggedInUser);
    setIsLogged(true);
    notificationService.registerDevice(loggedInUser.id).catch(err => {
      console.error('Failed to register device for notifications:', err);
    });
  };

  /**
   * Email/password sign up. With email confirmation enabled in Supabase,
   * no session is returned yet — the caller must route to the OTP screen.
   */
  const signUp = async (email: string, password: string, username: string) => {
    setLoading(true);
    try {
      userStateUpdateInProgress.current = true;

      const { user: newUser, session, needsVerification } = await authService.signUpWithPassword(email, password, username);

      if (!needsVerification && newUser && session) {
        // Email confirmation disabled server-side: user is logged in immediately
        completeLogin(newUser);
      }

      return { user: newUser, needsVerification };
    } catch (error) {
      console.error('Sign up error:', error);
      throw error;
    } finally {
      setLoading(false);
      userStateUpdateInProgress.current = false;
    }
  };

  /** Email/password sign in. */
  const signIn = async (email: string, password: string) => {
    setLoading(true);
    try {
      userStateUpdateInProgress.current = true;

      const { user: authenticatedUser } = await authService.signInWithPassword(email, password);

      if (!authenticatedUser) {
        throw new Error('Sign in succeeded but no user was returned.');
      }

      completeLogin(authenticatedUser);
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

  /** Verify the signup confirmation code; on success the user is logged in. */
  const verifySignupOtp = async (email: string, code: string) => {
    setLoading(true);
    try {
      userStateUpdateInProgress.current = true;

      const { user: verifiedUser } = await authService.verifySignupOtp(email, code);

      if (!verifiedUser) {
        throw new Error('Verification succeeded but no user was returned.');
      }

      completeLogin(verifiedUser);
      console.log('Signup verification complete');
      return { user: verifiedUser };
    } catch (error) {
      console.error('Signup verification error:', error);
      throw error;
    } finally {
      setLoading(false);
      userStateUpdateInProgress.current = false;
    }
  };

  const resendSignupOtp = async (email: string) => {
    await authService.resendSignupOtp(email);
  };

  const requestPasswordReset = async (email: string) => {
    await authService.requestPasswordReset(email);
  };

  /**
   * Verify the recovery code. This creates a Supabase session, but we
   * intentionally do NOT flip isLogged yet — the auth layout would redirect
   * away before the user can type their new password.
   */
  const verifyRecoveryOtp = async (email: string, code: string) => {
    await authService.verifyRecoveryOtp(email, code);
  };

  /** Set the new password (requires a verified recovery session), then log in. */
  const completePasswordReset = async (newPassword: string) => {
    setLoading(true);
    try {
      userStateUpdateInProgress.current = true;

      const { user: updatedUser } = await authService.updatePassword(newPassword);

      if (!updatedUser) {
        throw new Error('Password update succeeded but no user was returned.');
      }

      completeLogin(updatedUser);
      console.log('Password reset complete, user logged in');
      return { user: updatedUser };
    } catch (error) {
      console.error('Password reset error:', error);
      throw error;
    } finally {
      setLoading(false);
      userStateUpdateInProgress.current = false;
    }
  };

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
        verifySignupOtp,
        resendSignupOtp,
        requestPasswordReset,
        verifyRecoveryOtp,
        completePasswordReset,
        logout,
      }}
    >
      {children}
    </GlobalContext.Provider>
  );
};

export default GlobalProvider;
