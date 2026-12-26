import type { MediaItem, MediaType } from "@kinetix/core";
import { fetchTrendingAniList, searchAniList } from "./anilist";
import { DEMO_CATALOG } from "./demo-catalog";
import { fetchTrendingTmdb, searchTmdb } from "./tmdb";

export { DEMO_CATALOG } from "./demo-catalog";
export { fetchTrendingAniList, searchAniList } from "./anilist";
export { fetchTrendingTmdb, searchTmdb } from "./tmdb";

export interface SearchOptions {
  query: string;
  mediaType?: MediaType | "all";
  tmdbToken?: string;
  limit?: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX_ENTRIES = 80;
const responseCache = new Map<string, { expiresAt: number; items: MediaItem[] }>();
const inflightRequests = new Map<string, Promise<MediaItem[]>>();

function readCache(key: string): MediaItem[] | null {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    responseCache.delete(key);
    return null;
  }
  // Refresh insertion order for lightweight LRU behavior
  responseCache.delete(key);
  responseCache.set(key, entry);
  return entry.items;
}

function writeCache(key: string, items: MediaItem[]): void {
  if (responseCache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey !== undefined) responseCache.delete(oldestKey);
  }
  responseCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, items });
}

/**
 * Unified search across TMDB (Movies/TV) and AniList (Anime),
 * falling back to DEMO_CATALOG matches when offline or unconfigured.
 * Includes in-memory TTL caching and request coalescing.
 */
export async function searchUnifiedMedia({
  query,
  mediaType = "all",
  tmdbToken,
  limit = 16,
}: SearchOptions): Promise<MediaItem[]> {
  const q = query.trim();
  if (!q) return [];

  const lower = q.toLowerCase();
  const cacheKey = `search:${mediaType}:${limit}:${tmdbToken ? "1" : "0"}:${lower}`;
  const cached = readCache(cacheKey);
  if (cached) return cached;

  const inflight = inflightRequests.get(cacheKey);
  if (inflight) return inflight;

  const task = (async () => {
    const tasks: Promise<MediaItem[]>[] = [];
    if (mediaType === "all" || mediaType === "movie" || mediaType === "tv") {
      tasks.push(searchTmdb(q, tmdbToken, limit));
    }
    if (mediaType === "all" || mediaType === "anime") {
      tasks.push(searchAniList(q, limit));
    }

    const settled = await Promise.all(tasks);
    let combined = settled.flat();

    if (mediaType !== "all") {
      combined = combined.filter((m) => m.mediaType === mediaType);
    }

    // Always include matching local demo items if live TMDB isn't configured
    const demoMatches = DEMO_CATALOG.filter((item) => {
      if (mediaType !== "all" && item.mediaType !== mediaType) return false;
      return (
        item.title.toLowerCase().includes(lower) ||
        item.titleRomaji?.toLowerCase().includes(lower) ||
        item.genres.some((g) => g.toLowerCase().includes(lower))
      );
    });

    const seen = new Set<string>();
    const deduped: MediaItem[] = [];
    for (const item of [...combined, ...demoMatches]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        deduped.push(item);
      }
    }

    const result = deduped.slice(0, limit);
    writeCache(cacheKey, result);
    return result;
  })();

  inflightRequests.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inflightRequests.delete(cacheKey);
  }
}

export async function getTrendingMedia(tmdbToken?: string): Promise<MediaItem[]> {
  const cacheKey = `trending:${tmdbToken ? "1" : "0"}`;
  const cached = readCache(cacheKey);
  if (cached) return cached;

  const inflight = inflightRequests.get(cacheKey);
  if (inflight) return inflight;

  const task = (async () => {
    const [tmdb, anilist] = await Promise.all([
      fetchTrendingTmdb(tmdbToken, 8),
      fetchTrendingAniList(8),
    ]);

    const seen = new Set<string>();
    const merged: MediaItem[] = [];
    for (const item of [...tmdb, ...anilist, ...DEMO_CATALOG]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }
    const result = merged.slice(0, 18);
    writeCache(cacheKey, result);
    return result;
  })();

  inflightRequests.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inflightRequests.delete(cacheKey);
  }
}
