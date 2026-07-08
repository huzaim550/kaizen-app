/**
 * WatchlistContext – LOCAL-FIRST
 *
 * All reads/writes go to AsyncStorage via localStorage.ts.
 * NO direct Supabase calls except reading the current session for
 * userId.  Cloud sync is handled by SyncEngine.
 *
 * The public API is identical to the old version so that no screen
 * components need to change.
 */

import React, { createContext, useState, useContext, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import localStorage from '../lib/localStorage';
import syncEngine from '../lib/syncEngine';
import { showErrorAlert, showSuccessAlert } from '../components/CustomAlert';

// ── Types ──────────────────────────────────────────────────────────────

export interface WatchlistItem {
  id: string;              // Anime ID
  englishName: string;     // Anime name
  thumbnailUrl: string;    // Thumbnail URL
  dateAdded: number;       // Timestamp when added
  documentId?: string;     // Supabase row id (populated after sync)
}

interface WatchlistContextType {
  watchlist: WatchlistItem[];
  isInWatchlist: (id: string) => boolean;
  toggleWatchlist: (id: string, name: string | undefined, thumbnailUrl: string | undefined) => Promise<void>;
  removeFromWatchlist: (id: string) => Promise<void>;
  sortWatchlist: (by: 'recent' | 'name') => void;
  isLoading: boolean;
  isSyncing: boolean;
  refreshWatchlist: () => Promise<void>;
  reloadFromLocal: () => Promise<void>;
  isAuthenticated: boolean;
}

const WatchlistContext = createContext<WatchlistContextType | undefined>(undefined);

export const WatchlistProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);

  // ── Auth check (only thing that still touches the supabase client) ──
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error || !data.session) throw error ?? new Error('No session');
        setUserId(data.session.user.id);
        setIsAuthenticated(true);
      } catch {
        setUserId(null);
        setIsAuthenticated(false);
      } finally {
        setIsLoading(false);
      }
    };
    checkAuth();
  }, []);

  // ── Load from local storage on mount / auth change ──────────────────
  useEffect(() => {
    const loadLocal = async () => {
      if (!userId) {
        setWatchlist([]);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const items = await localStorage.getWatchlist();
        setWatchlist(items);
        console.log(`[Watchlist] Loaded ${items.length} items from local storage`);
      } finally {
        setIsLoading(false);
      }
    };
    loadLocal();
  }, [userId]);

  const persistLocally = useCallback(async (items: WatchlistItem[]) => {
    await localStorage.setWatchlist(items);
  }, []);

  const isInWatchlist = useCallback(
    (id: string) => watchlist.some(item => item.id === id),
    [watchlist],
  );

  const removeFromWatchlist = useCallback(async (id: string) => {
    const updated = watchlist.filter(item => item.id !== id);
    setWatchlist(updated);
    await persistLocally(updated);

    await localStorage.addPendingChange({
      collection: 'watchlist',
      action: 'delete',
      itemKey: id,
    });

    console.log(`[Watchlist] Removed ${id} locally`);
  }, [watchlist, persistLocally]);

  const toggleWatchlist = useCallback(async (
    id: string,
    name: string | undefined,
    thumbnailUrl: string | undefined,
  ) => {
    if (watchlist.some(item => item.id === id)) {
      await removeFromWatchlist(id);
      return;
    }

    if (!userId) {
      showErrorAlert('Authentication Required', 'Please log in to add items to your watchlist.');
      return;
    }

    const newItem: WatchlistItem = {
      id,
      englishName: name || 'Unknown Anime',
      thumbnailUrl: thumbnailUrl || '',
      dateAdded: Date.now(),
    };

    const updated = [...watchlist, newItem];
    setWatchlist(updated);
    await persistLocally(updated);

    await localStorage.addPendingChange({
      collection: 'watchlist',
      action: 'upsert',
      itemKey: id,
      payload: newItem,
    });

    console.log(`[Watchlist] Added ${id} locally`);
  }, [watchlist, userId, persistLocally, removeFromWatchlist]);

  const sortWatchlist = useCallback((by: 'recent' | 'name') => {
    setWatchlist(prev => {
      const sorted = [...prev];
      if (by === 'recent') {
        sorted.sort((a, b) => b.dateAdded - a.dateAdded);
      } else {
        sorted.sort((a, b) => a.englishName.localeCompare(b.englishName));
      }
      return sorted;
    });
  }, []);

  const reloadFromLocal = useCallback(async () => {
    try {
      if (!userId) {
        const { data } = await supabase.auth.getSession();
        if (data.session) {
          setUserId(data.session.user.id);
          setIsAuthenticated(true);
        }
      }
      const items = await localStorage.getWatchlist();
      setWatchlist(items);
      console.log(`[Watchlist] Reloaded ${items.length} items from local storage`);
    } catch (err) {
      console.error('[Watchlist] Failed to reload from local storage:', err);
    }
  }, [userId]);

  const refreshWatchlist = useCallback(async () => {
    if (!userId) {
      setWatchlist([]);
      setIsAuthenticated(false);
      return;
    }

    try {
      setIsSyncing(true);
      console.log('[Watchlist] Syncing with cloud...');
      await syncEngine.syncCollection('watchlist');

      const items = await localStorage.getWatchlist();
      setWatchlist(items);
      console.log(`[Watchlist] Sync complete, ${items.length} items`);
    } catch (err) {
      console.error('[Watchlist] Sync failed:', err);
    } finally {
      setIsSyncing(false);
    }
  }, [userId]);

  return (
    <WatchlistContext.Provider
      value={{
        watchlist,
        isInWatchlist,
        toggleWatchlist,
        removeFromWatchlist,
        sortWatchlist,
        isLoading,
        isSyncing,
        refreshWatchlist,
        reloadFromLocal,
        isAuthenticated,
      }}
    >
      {children}
    </WatchlistContext.Provider>
  );
};

export const useWatchlist = () => {
  const context = useContext(WatchlistContext);
  if (context === undefined) {
    throw new Error('useWatchlist must be used within a WatchlistProvider');
  }
  return context;
};