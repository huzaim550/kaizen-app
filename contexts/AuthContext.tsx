import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import type { User } from '@supabase/supabase-js';
import syncEngine from '../lib/syncEngine';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface AuthContextProps {
  user: User | null;
  isAuthenticated: boolean;
  loading: boolean;
  handleLogout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextProps | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error || !data.session) throw error ?? new Error('No session');
        setUser(data.session.user);
        setIsAuthenticated(true);
        console.log('AuthContext: User authenticated, SyncManager will handle data sync');
      } catch (error) {
        setUser(null);
        setIsAuthenticated(false);
      } finally {
        setLoading(false);
      }
    };

    fetchUser();

    // Keep state in sync with token refreshes / sign-outs elsewhere in the app
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setIsAuthenticated(!!session);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  const handleLogout = async () => {
    try {
      setLoading(true);
      await supabase.auth.signOut();
      setUser(null);

      await Promise.all([
        syncEngine.clearOnLogout(),
        clearSearchCache(),
      ]);

      setIsAuthenticated(false);
    } catch (error) {
      console.error('Error during logout:', error);
    } finally {
      setLoading(false);
    }
  };

  const clearSearchCache = async () => {
    console.log('AuthContext: Clearing app cache data...');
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

        console.log(`AuthContext: Clearing ${allCacheKeys.length} app cache items...`);
        await Promise.all(allCacheKeys.map(key => AsyncStorage.removeItem(key)));
        console.log('AuthContext: App cache cleared successfully');
      } catch (storageError) {
        console.error('AuthContext: Error accessing all storage keys:', storageError);
        const fallbackKeys = [...searchCacheKeys, ...animeDataCacheKeys, ...userDataCacheKeys];
        await Promise.all(fallbackKeys.map(key => AsyncStorage.removeItem(key)));
      }
    } catch (error) {
      console.error('AuthContext: Error clearing app cache:', error);
    }
  };

  return (
    <AuthContext.Provider value={{ user, isAuthenticated, loading, handleLogout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};