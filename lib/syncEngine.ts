/**
 * Sync Engine (Supabase version)
 *
 * The ONLY module that talks to Supabase for user-data tables.
 * Every other part of the app reads/writes through localStorage.ts.
 *
 * Same responsibilities and same public API as the Appwrite version:
 *   1. Daily automatic sync (push local -> cloud, pull cloud -> local)
 *   2. Manual sync triggered by user (sync buttons)
 *   3. Initial bootstrap on first login (pull cloud -> local)
 *   4. Pending-change tracking so nothing is lost between syncs
 *
 * What changed vs. the Appwrite version:
 *   - No manual per-document Permission.read/update/delete calls — Row
 *     Level Security on each table handles that automatically based on
 *     auth.uid(), for every query, with zero code here.
 *   - No manual cursor pagination loop — Supabase's default query is
 *     fine for personal per-user data. (Add .range() if a user's history
 *     ever grows past ~1000 rows and you want to page it.)
 *   - No manual dedup pass after the fact — each table has a UNIQUE
 *     constraint on the natural key (e.g. user_id+anime_id+episode+audio),
 *     so `upsert(..., { onConflict: '...' })` makes duplicates structurally
 *     impossible instead of cleaning them up after the fact.
 *   - Merge strategy is unchanged: most-recent-timestamp wins.
 */

import { supabase } from './supabase';
import localStorage, { PendingChange } from './localStorage';
import type { WatchHistoryItem } from '../contexts/WatchHistoryContext';
import type { WatchlistItem } from '../contexts/WatchlistContext';
import type { ReadlistItem } from '../contexts/ReadlistContext';
import type { ReadHistoryItem } from '../contexts/ReadHistoryContext';

// ── Configuration ──────────────────────────────────────────────────────

/** Minimum milliseconds between automatic syncs (24 hours). */
const AUTO_SYNC_INTERVAL = 24 * 60 * 60 * 1000;

// ── Types ──────────────────────────────────────────────────────────────

type CollectionName = 'watchlist' | 'watchHistory' | 'readlist' | 'readHistory';

interface SyncResult {
  collection: CollectionName;
  success: boolean;
  pulled: number;
  pushed: number;
  deleted: number;
  errors: string[];
}

interface FullSyncResult {
  results: SyncResult[];
  syncTime: number;
}

// ── Row <-> local item mapping ───────────────────────────────────────────
// Each collection needs: table name, the columns used for onConflict,
// a row->item mapper, an item->row payload builder, a unique-key
// extractor (for merging), and a timestamp extractor (for merge conflicts).

function watchlistRowToItem(row: any): WatchlistItem {
  return {
    id: row.anime_id,
    englishName: row.english_name,
    thumbnailUrl: row.thumbnail_url,
    dateAdded: row.date_added,
    documentId: row.id,
  };
}
function watchlistItemToRow(item: WatchlistItem, userId: string) {
  return {
    user_id: userId,
    anime_id: item.id,
    english_name: item.englishName,
    thumbnail_url: item.thumbnailUrl || '',
    date_added: item.dateAdded,
  };
}

function watchHistoryRowToItem(row: any): WatchHistoryItem {
  return {
    id: row.anime_id,
    episodeNumber: row.episode_number,
    audioType: row.audio_type,
    englishName: row.english_name,
    thumbnailUrl: row.thumbnail_url,
    watchedAt: row.watched_at,
    position: row.position ?? 0,
    duration: row.duration ?? 0,
    documentId: row.id,
  };
}
function watchHistoryItemToRow(item: WatchHistoryItem, userId: string) {
  return {
    user_id: userId,
    anime_id: item.id,
    episode_number: item.episodeNumber,
    audio_type: item.audioType,
    english_name: item.englishName,
    thumbnail_url: item.thumbnailUrl,
    watched_at: item.watchedAt,
    position: Math.floor(item.position),
    duration: Math.floor(item.duration),
  };
}

function readlistRowToItem(row: any): ReadlistItem {
  return {
    id: row.manga_id,
    title: row.title,
    thumbnailUrl: row.thumbnail_url,
    dateAdded: row.date_added,
    documentId: row.id,
  };
}
function readlistItemToRow(item: ReadlistItem, userId: string) {
  return {
    user_id: userId,
    manga_id: item.id,
    title: item.title || 'Unknown Manga',
    thumbnail_url: item.thumbnailUrl || '',
    date_added: item.dateAdded,
  };
}

function readHistoryRowToItem(row: any): ReadHistoryItem {
  return {
    id: row.manga_id,
    chapter: String(row.chapter_number ?? ''),
    title: row.title,
    thumbnailUrl: row.thumbnail_url,
    page: row.page ?? 0,
    totalPages: row.total_pages ?? 0,
    readAt: row.read_at,
    documentId: row.id,
  };
}
function readHistoryItemToRow(item: ReadHistoryItem, userId: string) {
  const chapterNumber = parseFloat(item.chapter);
  return {
    user_id: userId,
    manga_id: item.id,
    chapter_number: Number.isFinite(chapterNumber) ? chapterNumber : 0,
    title: item.title || 'Unknown Manga',
    thumbnail_url: item.thumbnailUrl || '',
    page: item.page ?? 0,
    total_pages: item.totalPages ?? 0,
    read_at: item.readAt,
  };
}

// ── Generic sync core ────────────────────────────────────────────────────

interface CollectionConfig<T> {
  table: string;
  onConflict: string; // matches the UNIQUE constraint, e.g. 'user_id,anime_id'
  rowToItem: (row: any) => T;
  itemToRow: (item: T, userId: string) => Record<string, any>;
  itemKey: (item: T) => string; // for pending-change matching
  itemTimestamp: (item: T) => number; // for merge conflict resolution
  getLocal: () => Promise<T[]>;
  setLocal: (items: T[]) => Promise<void>;
  sortLocal: (items: T[]) => T[];
}

async function syncGeneric<T>(
  name: CollectionName,
  cfg: CollectionConfig<T>,
  userId: string,
  pendingChanges: PendingChange[],
): Promise<SyncResult> {
  const result: SyncResult = { collection: name, success: false, pulled: 0, pushed: 0, deleted: 0, errors: [] };

  try {
    const myPending = pendingChanges.filter(p => p.collection === name);
    const upserts = myPending.filter(p => p.action === 'upsert' && p.payload);
    const deletes = myPending.filter(p => p.action === 'delete');

    // 1. Push local changes to Supabase
    if (upserts.length > 0) {
      const rows = upserts.map(p => cfg.itemToRow(p.payload as T, userId));
      const { error } = await supabase.from(cfg.table).upsert(rows, { onConflict: cfg.onConflict });
      if (error) {
        result.errors.push(`Push ${name}: ${error.message}`);
      } else {
        result.pushed = rows.length;
      }
    }

    // 2. Push local deletes to Supabase
    for (const del of deletes) {
      // itemKey encodes the natural key (see key extractors below); we
      // delete by matching those columns rather than needing a stored id.
      const parts = del.itemKey.split('_');
      let query = supabase.from(cfg.table).delete().eq('user_id', userId);
      // Each collection's key format is handled by its own delete-matcher
      // passed in via closures below (see collection-specific wrappers).
      const { error } = await (del as any).__deleteQuery
        ? await (del as any).__deleteQuery(query)
        : { error: null };
      if (error) result.errors.push(`Delete ${name}: ${error.message}`);
      else result.deleted++;
    }

    // 3. Pull everything from Supabase for this user
    const { data: rows, error: fetchError } = await supabase
      .from(cfg.table)
      .select('*')
      .eq('user_id', userId);

    if (fetchError) {
      result.errors.push(`Pull ${name}: ${fetchError.message}`);
      return result;
    }

    const cloudItems = (rows || []).map(cfg.rowToItem);
    const localItems = await cfg.getLocal();

    // 4. Merge: most-recent-timestamp wins, keyed by natural key
    const merged = new Map<string, T>();
    for (const item of cloudItems) merged.set(cfg.itemKey(item), item);
    for (const item of localItems) {
      const key = cfg.itemKey(item);
      const existing = merged.get(key);
      if (!existing || cfg.itemTimestamp(item) >= cfg.itemTimestamp(existing)) {
        merged.set(key, item);
      }
    }

    // Remove anything that was locally deleted (pending delete already
    // sent above, but exclude it from the merge result immediately too)
    for (const del of deletes) merged.delete(del.itemKey);

    const mergedList = cfg.sortLocal(Array.from(merged.values()));
    await cfg.setLocal(mergedList);
    await localStorage.clearPendingChangesForCollection(name);
    await localStorage.setSyncMeta({ [name]: Date.now() } as any);

    result.pulled = cloudItems.length;
    result.success = true;
  } catch (err: any) {
    result.errors.push(`${name} sync failed: ${err.message}`);
  }

  return result;
}

// ── Collection-specific delete matchers ──────────────────────────────────
// itemKey formats (must match the *Context.tsx files):
//   watchlist:    animeId
//   watchHistory: animeId_episodeNumber_audioType
//   readlist:     mangaId
//   readHistory:  mangaId_chapter

function attachDeleteQuery(pending: PendingChange[], name: CollectionName) {
  return pending
    .filter(p => p.collection === name && p.action === 'delete')
    .map(p => {
      const parts = p.itemKey.split('_');
      let deleteQuery: (q: any) => Promise<{ error: any }>;
      if (name === 'watchlist') {
        deleteQuery = q => q.eq('anime_id', parts[0]);
      } else if (name === 'watchHistory') {
        deleteQuery = q => q.eq('anime_id', parts[0]).eq('episode_number', parts[1]).eq('audio_type', parts[2]);
      } else if (name === 'readlist') {
        deleteQuery = q => q.eq('manga_id', parts[0]);
      } else {
        deleteQuery = q => q.eq('manga_id', parts[0]).eq('chapter_number', parseFloat(parts[1]));
      }
      return { ...p, __deleteQuery: deleteQuery } as any;
    });
}

// ── Per-collection wrappers ──────────────────────────────────────────────

async function syncWatchlist(userId: string, pending: PendingChange[]) {
  return syncGeneric<WatchlistItem>('watchlist', {
    table: 'watchlist',
    onConflict: 'user_id,anime_id',
    rowToItem: watchlistRowToItem,
    itemToRow: watchlistItemToRow,
    itemKey: item => item.id,
    itemTimestamp: item => item.dateAdded,
    getLocal: () => localStorage.getWatchlist(),
    setLocal: items => localStorage.setWatchlist(items),
    sortLocal: items => [...items].sort((a, b) => b.dateAdded - a.dateAdded),
  }, userId, attachDeleteQuery(pending, 'watchlist'));
}

async function syncWatchHistory(userId: string, pending: PendingChange[]) {
  return syncGeneric<WatchHistoryItem>('watchHistory', {
    table: 'watch_history',
    onConflict: 'user_id,anime_id,episode_number,audio_type',
    rowToItem: watchHistoryRowToItem,
    itemToRow: watchHistoryItemToRow,
    itemKey: item => `${item.id}_${item.episodeNumber}_${item.audioType}`,
    itemTimestamp: item => item.watchedAt,
    getLocal: () => localStorage.getWatchHistory(),
    setLocal: items => localStorage.setWatchHistory(items),
    sortLocal: items => [...items].sort((a, b) => b.watchedAt - a.watchedAt),
  }, userId, attachDeleteQuery(pending, 'watchHistory'));
}

async function syncReadlist(userId: string, pending: PendingChange[]) {
  return syncGeneric<ReadlistItem>('readlist', {
    table: 'readlist',
    onConflict: 'user_id,manga_id',
    rowToItem: readlistRowToItem,
    itemToRow: readlistItemToRow,
    itemKey: item => item.id,
    itemTimestamp: item => item.dateAdded,
    getLocal: () => localStorage.getReadlist(),
    setLocal: items => localStorage.setReadlist(items),
    sortLocal: items => [...items].sort((a, b) => b.dateAdded - a.dateAdded),
  }, userId, attachDeleteQuery(pending, 'readlist'));
}

async function syncReadHistory(userId: string, pending: PendingChange[]) {
  return syncGeneric<ReadHistoryItem>('readHistory', {
    table: 'read_history',
    onConflict: 'user_id,manga_id,chapter_number',
    rowToItem: readHistoryRowToItem,
    itemToRow: readHistoryItemToRow,
    itemKey: item => `${item.id}_${item.chapter}`,
    itemTimestamp: item => item.readAt,
    getLocal: () => localStorage.getReadHistory(),
    setLocal: items => localStorage.setReadHistory(items),
    sortLocal: items => [...items].sort((a, b) => b.readAt - a.readAt),
  }, userId, attachDeleteQuery(pending, 'readHistory'));
}

// ── Public API (unchanged signatures — SyncManager.tsx needs no edits) ──

async function shouldAutoSync(): Promise<boolean> {
  const lastSync = await localStorage.getLastSyncTime();
  return Date.now() - lastSync >= AUTO_SYNC_INTERVAL;
}

async function getCurrentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

async function performFullSync(): Promise<FullSyncResult> {
  const syncTime = Date.now();
  const results: SyncResult[] = [];

  const userId = await getCurrentUserId();
  if (!userId) {
    console.log('[SyncEngine] No authenticated user, skipping sync');
    return { results: [], syncTime };
  }

  console.log('[SyncEngine] Starting full sync for user:', userId);
  await localStorage.setStoredUserId(userId);

  const pendingChanges = await localStorage.getPendingChanges();
  console.log(`[SyncEngine] ${pendingChanges.length} pending changes to process`);

  results.push(await syncWatchlist(userId, pendingChanges));
  results.push(await syncWatchHistory(userId, pendingChanges));
  results.push(await syncReadlist(userId, pendingChanges));
  results.push(await syncReadHistory(userId, pendingChanges));

  await localStorage.setLastSyncTime(syncTime);

  for (const r of results) {
    if (r.success) {
      console.log(`[SyncEngine] ${r.collection}: pushed=${r.pushed}, pulled=${r.pulled}, deleted=${r.deleted}`);
    } else {
      console.error(`[SyncEngine] ${r.collection} FAILED:`, r.errors);
    }
  }

  return { results, syncTime };
}

async function syncCollection(collection: CollectionName): Promise<SyncResult> {
  const userId = await getCurrentUserId();
  if (!userId) {
    return { collection, success: false, pulled: 0, pushed: 0, deleted: 0, errors: ['Not authenticated'] };
  }

  console.log(`[SyncEngine] Syncing ${collection} for user:`, userId);
  await localStorage.setStoredUserId(userId);

  const pendingChanges = await localStorage.getPendingChanges();

  let result: SyncResult;
  switch (collection) {
    case 'watchlist':
      result = await syncWatchlist(userId, pendingChanges);
      break;
    case 'watchHistory':
      result = await syncWatchHistory(userId, pendingChanges);
      break;
    case 'readlist':
      result = await syncReadlist(userId, pendingChanges);
      break;
    case 'readHistory':
      result = await syncReadHistory(userId, pendingChanges);
      break;
  }

  if (result.success) {
    console.log(`[SyncEngine] ${collection} sync: pushed=${result.pushed}, pulled=${result.pulled}, deleted=${result.deleted}`);
  } else {
    console.error(`[SyncEngine] ${collection} sync FAILED:`, result.errors);
  }

  return result;
}

async function bootstrapFromCloud(): Promise<void> {
  const userId = await getCurrentUserId();
  if (!userId) return;

  console.log('[SyncEngine] Checking if bootstrap from cloud is needed...');
  await localStorage.setStoredUserId(userId);

  const [localWatchlist, localWatchHistory, localReadlist, localReadHistory] = await Promise.all([
    localStorage.getWatchlist(),
    localStorage.getWatchHistory(),
    localStorage.getReadlist(),
    localStorage.getReadHistory(),
  ]);

  const hasLocalData = localWatchlist.length > 0 || localWatchHistory.length > 0 ||
    localReadlist.length > 0 || localReadHistory.length > 0;

  if (hasLocalData) {
    console.log('[SyncEngine] Local data exists, skipping bootstrap');
    return;
  }

  console.log('[SyncEngine] No local data found, bootstrapping from cloud...');

  try {
    const [{ data: wl }, { data: wh }, { data: rl }, { data: rh }] = await Promise.all([
      supabase.from('watchlist').select('*').eq('user_id', userId),
      supabase.from('watch_history').select('*').eq('user_id', userId),
      supabase.from('readlist').select('*').eq('user_id', userId),
      supabase.from('read_history').select('*').eq('user_id', userId),
    ]);

    const watchlistItems = (wl || []).map(watchlistRowToItem).sort((a, b) => b.dateAdded - a.dateAdded);
    await localStorage.setWatchlist(watchlistItems);
    console.log(`[SyncEngine] Bootstrapped ${watchlistItems.length} watchlist items`);

    const watchHistoryItems = (wh || []).map(watchHistoryRowToItem).sort((a, b) => b.watchedAt - a.watchedAt);
    await localStorage.setWatchHistory(watchHistoryItems);
    console.log(`[SyncEngine] Bootstrapped ${watchHistoryItems.length} watch history items`);

    const readlistItems = (rl || []).map(readlistRowToItem).sort((a, b) => b.dateAdded - a.dateAdded);
    await localStorage.setReadlist(readlistItems);
    console.log(`[SyncEngine] Bootstrapped ${readlistItems.length} readlist items`);

    const readHistoryItems = (rh || []).map(readHistoryRowToItem).sort((a, b) => b.readAt - a.readAt);
    await localStorage.setReadHistory(readHistoryItems);
    console.log(`[SyncEngine] Bootstrapped ${readHistoryItems.length} read history items`);

    await localStorage.setLastSyncTime(Date.now());
    console.log('[SyncEngine] Bootstrap complete');
  } catch (err: any) {
    console.error('[SyncEngine] Bootstrap failed:', err.message);
  }
}

async function clearOnLogout(): Promise<void> {
  console.log('[SyncEngine] Clearing local data on logout');
  await localStorage.clearAllUserData();
}

// ── Export ──────────────────────────────────────────────────────────────

const syncEngine = {
  shouldAutoSync,
  performFullSync,
  syncCollection,
  bootstrapFromCloud,
  clearOnLogout,
  getCurrentUserId,
};

export default syncEngine;
export type { SyncResult, FullSyncResult, CollectionName };