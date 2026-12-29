import { Capacitor } from "@capacitor/core";
import type { SearchResult } from "../types";

export const POPULAR_OTT_RULES: Array<{ match: string; name: string }> = [
  { match: "netflix", name: "Netflix" },
  { match: "prime video", name: "Prime Video" },
  { match: "amazon prime", name: "Prime Video" },
  { match: "amazon", name: "Prime Video" },
  { match: "jiohotstar", name: "JioHotstar" },
  { match: "disney+ hotstar", name: "JioHotstar" },
  { match: "disney plus hotstar", name: "JioHotstar" },
  { match: "hotstar", name: "JioHotstar" },
  { match: "jiocinema", name: "JioHotstar" },
  { match: "jio cinema", name: "JioHotstar" },
  { match: "jio", name: "JioHotstar" },
  { match: "disney+", name: "JioHotstar" },
  { match: "disney plus", name: "JioHotstar" },
  { match: "disney", name: "JioHotstar" },
  { match: "hbo max", name: "JioHotstar" },
  { match: "hbo", name: "JioHotstar" },
  { match: "max", name: "JioHotstar" },
  { match: "hulu", name: "JioHotstar" },
  { match: "apple tv", name: "Apple TV+" },
  { match: "apple", name: "Apple TV+" },
  { match: "zee5", name: "ZEE5" },
  { match: "zee", name: "ZEE5" },
  { match: "sonyliv", name: "SonyLIV" },
  { match: "sony liv", name: "SonyLIV" },
  { match: "sony", name: "SonyLIV" },
  { match: "paramount", name: "Paramount+" },
  { match: "peacock", name: "Peacock" },
  { match: "crunchyroll", name: "Crunchyroll" },
  { match: "mubi", name: "MUBI" },
];

export function normalizePlatformName(p: string): string | null {
  const lower = (p || "").toLowerCase().trim();
  // Remove Lionsgate
  if (lower.includes("lionsgate") || lower.includes("lions gate")) {
    return null;
  }
  // Hulu, HBO Max / Max, Disney+, Hotstar, JioCinema -> JioHotstar
  if (
    lower.includes("disney") ||
    lower.includes("hotstar") ||
    lower.includes("jio") ||
    lower.includes("hbo") ||
    lower.includes("max") ||
    lower.includes("hulu")
  ) {
    return "JioHotstar";
  }
  if (lower.includes("prime") || lower.includes("amazon")) return "Prime Video";
  if (lower.includes("apple")) return "Apple TV+";
  if (lower.includes("sony") || lower.includes("liv")) return "SonyLIV";
  if (lower.includes("zee")) return "ZEE5";
  if (lower.includes("netflix")) return "Netflix";
  if (lower.includes("paramount")) return "Paramount+";
  if (lower.includes("peacock")) return "Peacock";
  if (lower.includes("crunchyroll")) return "Crunchyroll";
  if (lower.includes("mubi")) return "MUBI";
  return p;
}

export function normalizePlatformsList(platforms: string[] = []): string[] {
  const result = new Set<string>();
  for (const raw of platforms) {
    const norm = normalizePlatformName(raw);
    if (norm) result.add(norm);
  }
  return Array.from(result);
}

export function filterPopularPlatforms(rawPlatforms: string[]): string[] {
  const result = new Set<string>();
  for (const raw of rawPlatforms) {
    const lower = raw.toLowerCase().trim();
    for (const rule of POPULAR_OTT_RULES) {
      if (lower.includes(rule.match)) {
        result.add(rule.name);
        break;
      }
    }
  }
  return Array.from(result);
}

export const getTmdbApiKey = (): string => {
  return (
    import.meta.env.VITE_TMDB_API_KEY ||
    "9869c47c4b6c6a4990c1c71057aaaf5a"
  );
};

// ==========================================
// LIGHTWEIGHT IN-MEMORY LRU CACHE
// ==========================================
class SimpleLRU<K, V> {
  private max: number;
  private cache = new Map<K, { value: V; expiry: number }>();
  private ttlMs: number;

  constructor(max = 120, ttlMinutes = 15) {
    this.max = max;
    this.ttlMs = ttlMinutes * 60 * 1000;
  }

  get(key: K): V | undefined {
    const item = this.cache.get(key);
    if (!item) return undefined;
    if (Date.now() > item.expiry) {
      this.cache.delete(key);
      return undefined;
    }
    // Refresh position for LRU
    this.cache.delete(key);
    this.cache.set(key, item);
    return item.value;
  }

  set(key: K, value: V): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.max) {
      // Evict oldest item
      const firstKey = this.cache.keys().next().value;
      if (firstKey !== undefined) {
        this.cache.delete(firstKey);
      }
    }
    this.cache.set(key, { value, expiry: Date.now() + this.ttlMs });
  }

  clear(): void {
    this.cache.clear();
  }
}

// Caches for TMDB API endpoints to avoid rate limiting
const providersCache = new SimpleLRU<string, string[]>(150, 30);
const searchCache = new SimpleLRU<string, SearchResult[]>(80, 10);
const categoryCache = new SimpleLRU<string, SearchResult[]>(30, 15);
const tvDetailsCache = new SimpleLRU<number, any>(100, 20);
const seasonEpisodesCache = new SimpleLRU<string, any>(150, 20);
let cachedGenreMap: Map<number, string> | null = null;

const FETCH_TIMEOUT_MS = 8000;
const TMDB_API_ORIGIN = "https://api.themoviedb.org/3/";
const API_MODE_STORAGE_KEY = "bucklist_api_mode_v1";
const CUSTOM_API_BASE_STORAGE_KEY = "bucklist_custom_api_base_v1";
let tmdbProxyState: "unknown" | "available" | "unavailable" = "unknown";

export type ApiConnectionMode = "auto" | "proxy" | "direct" | "custom";

export function validateCustomApiBaseUrl(
  raw: string
): { valid: boolean; normalized?: string; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, normalized: "" };
  }

  // Allow safe relative proxy path like /api/tmdb
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    if (trimmed.includes("?") || trimmed.includes("#") || trimmed.includes("..")) {
      return { valid: false, error: "Relative path cannot include ?, #, or .." };
    }
    return { valid: true, normalized: trimmed.replace(/\/+$/, "") };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: "Enter a valid URL starting with https://" };
  }

  const isLocalHttp =
    parsed.protocol === "http:" &&
    (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
  if (parsed.protocol !== "https:" && !isLocalHttp) {
    return { valid: false, error: "Only https:// URLs are allowed (or http://localhost)." };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, error: "URL cannot contain embedded credentials." };
  }
  if (parsed.search || parsed.hash) {
    return { valid: false, error: "URL cannot contain query strings or fragments." };
  }

  return { valid: true, normalized: parsed.toString().replace(/\/+$/, "") };
}

export function clearApiCaches(): void {
  providersCache.clear();
  searchCache.clear();
  categoryCache.clear();
  tvDetailsCache.clear();
  seasonEpisodesCache.clear();
  cachedGenreMap = null;
  tmdbProxyState = "unknown";
}

export function getApiConnectionMode(): ApiConnectionMode {
  if (typeof window === "undefined") return "auto";
  try {
    const val = localStorage.getItem(API_MODE_STORAGE_KEY);
    if (val === "auto" || val === "proxy" || val === "direct" || val === "custom") {
      return val;
    }
  } catch {
    // ignore storage errors
  }
  return "auto";
}

export function setApiConnectionMode(mode: ApiConnectionMode): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(API_MODE_STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
  clearApiCaches();
}

export function getCustomApiBaseUrl(): string {
  if (typeof window === "undefined") return "";
  try {
    const raw = localStorage.getItem(CUSTOM_API_BASE_STORAGE_KEY) || "";
    const check = validateCustomApiBaseUrl(raw);
    return check.valid && check.normalized ? check.normalized : "";
  } catch {
    return "";
  }
}

export function setCustomApiBaseUrl(raw: string): { valid: boolean; normalized?: string; error?: string } {
  const check = validateCustomApiBaseUrl(raw);
  if (!check.valid) return check;
  if (typeof window !== "undefined") {
    try {
      if (check.normalized) {
        localStorage.setItem(CUSTOM_API_BASE_STORAGE_KEY, check.normalized);
      } else {
        localStorage.removeItem(CUSTOM_API_BASE_STORAGE_KEY);
      }
    } catch {
      return { valid: false, error: "Could not save setting on this device." };
    }
  }
  clearApiCaches();
  return check;
}

function isWebProxyHost(): boolean {
  if (typeof window === "undefined" || Capacitor.isNativePlatform()) return false;
  const mode = getApiConnectionMode();
  if (mode === "direct") return false;
  if (mode === "proxy") return true;
  if (tmdbProxyState === "available") return true;
  if (tmdbProxyState === "unavailable") return false;
  const host = window.location.hostname;
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host.endsWith(".run.app")
  );
}

function toProxyTmdbUrl(url: string): string | null {
  if (!url.startsWith(TMDB_API_ORIGIN)) return null;
  return `/api/tmdb/${url.slice(TMDB_API_ORIGIN.length)}`;
}

function toCustomTmdbUrl(url: string, base: string): string | null {
  if (!base || !url.startsWith(TMDB_API_ORIGIN)) return null;
  return `${base.replace(/\/+$/, "")}/${url.slice(TMDB_API_ORIGIN.length)}`;
}

async function fetchWithTimeout(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// Safe fetch with timeout, custom endpoint/mode routing, server-proxy bypass, and retry
async function fetchWithRetry(url: string, retries = 2, delayMs = 300): Promise<Response> {
  const mode = getApiConnectionMode();

  if (mode === "custom") {
    const customBase = getCustomApiBaseUrl();
    const customUrl = toCustomTmdbUrl(url, customBase);
    if (customUrl) {
      try {
        const customRes = await fetchWithTimeout(customUrl, FETCH_TIMEOUT_MS);
        if (customRes.status === 429 && retries > 0) {
          await new Promise((resolve) => setTimeout(resolve, delayMs));
          return fetchWithRetry(url, retries - 1, delayMs * 2);
        }
        return customRes;
      } catch (err) {
        if (retries > 0) {
          await new Promise((resolve) => setTimeout(resolve, delayMs));
          return fetchWithRetry(url, retries - 1, delayMs * 2);
        }
        throw err;
      }
    }
  }

  const canTryProxy =
    typeof window !== "undefined" &&
    !Capacitor.isNativePlatform() &&
    mode !== "direct" &&
    (mode === "proxy" || tmdbProxyState !== "unavailable");
  const proxyUrl = canTryProxy ? toProxyTmdbUrl(url) : null;

  if (proxyUrl) {
    try {
      const proxyRes = await fetchWithTimeout(proxyUrl, FETCH_TIMEOUT_MS);
      const contentType = proxyRes.headers.get("content-type") || "";
      if (proxyRes.status !== 404 && !contentType.includes("text/html")) {
        tmdbProxyState = "available";
        if (proxyRes.status === 429 && retries > 0) {
          await new Promise((resolve) => setTimeout(resolve, delayMs));
          return fetchWithRetry(url, retries - 1, delayMs * 2);
        }
        return proxyRes;
      }
      // Static host without Express backend (e.g., Vercel rewrite returning HTML)
      tmdbProxyState = "unavailable";
      if (mode === "proxy") {
        return proxyRes;
      }
    } catch (err) {
      if (mode === "proxy") {
        if (retries > 0) {
          await new Promise((resolve) => setTimeout(resolve, delayMs));
          return fetchWithRetry(url, retries - 1, delayMs * 2);
        }
        throw err;
      }
      // Auto mode: proxy failed or timed out — fall through to direct request
    }
  }

  try {
    const res = await fetchWithTimeout(url, FETCH_TIMEOUT_MS);
    if (res.status === 429 && retries > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      return fetchWithRetry(url, retries - 1, delayMs * 2);
    }
    return res;
  } catch (err) {
    if (retries > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      return fetchWithRetry(url, retries - 1, delayMs * 2);
    }
    throw err;
  }
}

async function getGenresMap(): Promise<Map<number, string>> {
  if (cachedGenreMap && cachedGenreMap.size > 0) {
    return cachedGenreMap;
  }

  const tmdbKey = getTmdbApiKey();
  const genreMap = new Map<number, string>();

  try {
    const [movieGenresRes, tvGenresRes] = await Promise.all([
      fetchWithRetry(
        `https://api.themoviedb.org/3/genre/movie/list?api_key=${tmdbKey}&language=en-US`,
        1
      ).catch(() => null),
      fetchWithRetry(
        `https://api.themoviedb.org/3/genre/tv/list?api_key=${tmdbKey}&language=en-US`,
        1
      ).catch(() => null),
    ]);

    if (movieGenresRes && movieGenresRes.ok) {
      const gData = await movieGenresRes.json();
      for (const g of gData.genres || []) genreMap.set(g.id, g.name);
    }
    if (tvGenresRes && tvGenresRes.ok) {
      const gData = await tvGenresRes.json();
      for (const g of gData.genres || []) genreMap.set(g.id, g.name);
    }
    cachedGenreMap = genreMap;
  } catch {
    // ignore
  }

  return genreMap;
}

export async function searchMovies(query: string): Promise<SearchResult[]> {
  const cleanQuery = query.trim().toLowerCase();
  if (!cleanQuery) return [];

  // Check LRU Cache
  const cached = searchCache.get(cleanQuery);
  if (cached) {
    return cached;
  }

  const tmdbKey = getTmdbApiKey();

  const searchRes = await fetchWithRetry(
    `https://api.themoviedb.org/3/search/multi?api_key=${tmdbKey}&query=${encodeURIComponent(
      query
    )}&include_adult=false&language=en-US&page=1`,
    2
  );

  if (!searchRes.ok) {
    throw new Error(`TMDB search failed (${searchRes.status})`);
  }

  const data = await searchRes.json();
  const rawResults = (data.results || [])
    .filter(
      (item: { media_type?: string }) =>
        item.media_type === "movie" || item.media_type === "tv"
    )
    .slice(0, 12);

  const genreMap = await getGenresMap();

  const results = await Promise.all(
    rawResults.map(
      async (m: {
        id: number;
        media_type: "movie" | "tv";
        title?: string;
        name?: string;
        poster_path: string | null;
        release_date?: string | null;
        first_air_date?: string | null;
        overview: string | null;
        genre_ids?: number[];
      }) => {
        const isTv = m.media_type === "tv";
        const releaseDate = isTv ? m.first_air_date : m.release_date;
        const endpoint = isTv ? "tv" : "movie";
        const providerCacheKey = `${endpoint}_${m.id}`;

        let rawPlatforms: string[] = providersCache.get(providerCacheKey) || [];
        if (rawPlatforms.length === 0) {
          try {
            const provRes = await fetchWithRetry(
              `https://api.themoviedb.org/3/${endpoint}/${m.id}/watch/providers?api_key=${tmdbKey}`,
              1
            );
            if (provRes && provRes.ok) {
              const provData = await provRes.json();
              const regions = provData.results || {};
              const platformSet = new Set<string>();

              for (const regionCode of ["IN", "US", "GB", "CA"]) {
                const region = regions[regionCode];
                if (region?.flatrate) {
                  for (const p of region.flatrate as { provider_name: string }[]) {
                    platformSet.add(p.provider_name);
                  }
                }
              }

              if (platformSet.size === 0) {
                const firstRegion = Object.values(regions)[0] as
                  | { flatrate?: { provider_name: string }[] }
                  | undefined;
                if (firstRegion?.flatrate) {
                  for (const p of firstRegion.flatrate) {
                    platformSet.add(p.provider_name);
                  }
                }
              }

              rawPlatforms = Array.from(platformSet);
              providersCache.set(providerCacheKey, rawPlatforms);
            }
          } catch {
            // Optional provider fetch fallback
          }
        }

        return {
          tmdb_id: m.id,
          title: (isTv ? m.name : m.title) || "Untitled",
          poster_path: m.poster_path,
          release_year: releaseDate ? releaseDate.substring(0, 4) : null,
          media_type: isTv ? "tv" : "movie",
          overview: m.overview || null,
          genres: (m.genre_ids || [])
            .map((id) => genreMap.get(id))
            .filter((g): g is string => Boolean(g)),
          platforms: filterPopularPlatforms(rawPlatforms),
        };
      }
    )
  );

  searchCache.set(cleanQuery, results);
  return results;
}

export async function fetchCategorySuggestions(
  category: "all" | "movie" | "tv" | "anime" = "all"
): Promise<SearchResult[]> {
  const cached = categoryCache.get(category);
  if (cached && cached.length > 0) {
    return cached;
  }

  const tmdbKey = getTmdbApiKey();
  let url = "";

  if (category === "anime") {
    // TMDB discover with Japanese animation genre 16
    url = `https://api.themoviedb.org/3/discover/tv?api_key=${tmdbKey}&language=en-US&sort_by=popularity.desc&with_genres=16&with_original_language=ja&page=1`;
  } else if (category === "movie") {
    url = `https://api.themoviedb.org/3/trending/movie/week?api_key=${tmdbKey}&language=en-US&page=1`;
  } else if (category === "tv") {
    url = `https://api.themoviedb.org/3/trending/tv/week?api_key=${tmdbKey}&language=en-US&page=1`;
  } else {
    url = `https://api.themoviedb.org/3/trending/all/week?api_key=${tmdbKey}&language=en-US&page=1`;
  }

  const searchRes = await fetchWithRetry(url, 2);

  if (!searchRes.ok) {
    throw new Error(`TMDB suggestions failed (${searchRes.status})`);
  }

  const data = await searchRes.json();
  const rawResults = (data.results || [])
    .filter(
      (item: { media_type?: string }) =>
        category === "anime" ||
        category === "tv" ||
        category === "movie" ||
        item.media_type === "movie" ||
        item.media_type === "tv"
    )
    .slice(0, 16);

  const genreMap = await getGenresMap();

  const results = await Promise.all(
    rawResults.map(
      async (m: {
        id: number;
        media_type?: "movie" | "tv";
        title?: string;
        name?: string;
        poster_path: string | null;
        release_date?: string | null;
        first_air_date?: string | null;
        overview: string | null;
        genre_ids?: number[];
      }) => {
        const itemType =
          m.media_type || (category === "anime" || category === "tv" ? "tv" : "movie");
        const isTv = itemType === "tv";
        const releaseDate = isTv ? m.first_air_date : m.release_date;
        const provEndpoint = isTv ? "tv" : "movie";
        const providerCacheKey = `${provEndpoint}_${m.id}`;

        let rawPlatforms: string[] = providersCache.get(providerCacheKey) || [];
        if (rawPlatforms.length === 0) {
          try {
            const provRes = await fetchWithRetry(
              `https://api.themoviedb.org/3/${provEndpoint}/${m.id}/watch/providers?api_key=${tmdbKey}`,
              1
            );
            if (provRes && provRes.ok) {
              const provData = await provRes.json();
              const regions = provData.results || {};
              const platformSet = new Set<string>();

              for (const regionCode of ["IN", "US", "GB", "CA"]) {
                const region = regions[regionCode];
                if (region?.flatrate) {
                  for (const p of region.flatrate as { provider_name: string }[]) {
                    platformSet.add(p.provider_name);
                  }
                }
              }

              if (platformSet.size === 0) {
                const firstRegion = Object.values(regions)[0] as
                  | { flatrate?: { provider_name: string }[] }
                  | undefined;
                if (firstRegion?.flatrate) {
                  for (const p of firstRegion.flatrate) {
                    platformSet.add(p.provider_name);
                  }
                }
              }

              rawPlatforms = Array.from(platformSet);
              providersCache.set(providerCacheKey, rawPlatforms);
            }
          } catch {
            // Optional provider fetch
          }
        }

        // If anime, ensure "Animation" is in genres
        const itemGenres = (m.genre_ids || [])
          .map((id) => genreMap.get(id))
          .filter((g): g is string => Boolean(g));

        if (category === "anime" && !itemGenres.includes("Animation")) {
          itemGenres.unshift("Animation");
        }

        return {
          tmdb_id: m.id,
          title: (isTv ? m.name : m.title) || "Untitled",
          poster_path: m.poster_path,
          release_year: releaseDate ? releaseDate.substring(0, 4) : null,
          media_type: isTv ? "tv" : "movie",
          overview: m.overview || null,
          genres: itemGenres,
          platforms: filterPopularPlatforms(rawPlatforms),
        };
      }
    )
  );

  categoryCache.set(category, results);
  return results;
}

export async function fetchTrendingTitles(
  mediaType: "all" | "movie" | "tv" = "all"
): Promise<SearchResult[]> {
  return fetchCategorySuggestions(mediaType);
}

export const POSTER_BASE = "https://image.tmdb.org/t/p/w342";
export const BACKDROP_BASE = "https://image.tmdb.org/t/p/w780";
export const STILL_BASE = "https://image.tmdb.org/t/p/w300";

function formatTmdbImageUrl(rawPath: string | null | undefined, size: "w300" | "w342" | "w780"): string | null {
  if (!rawPath) return null;
  let cleanPath = rawPath.trim();
  const base = `https://image.tmdb.org/t/p/${size}`;
  if (cleanPath.includes(`${base}http`)) {
    cleanPath = cleanPath.replace(base, "");
  }
  if (cleanPath.includes(`http://image.tmdb.org/t/p/${size}http`)) {
    cleanPath = cleanPath.replace(`http://image.tmdb.org/t/p/${size}`, "");
  }

  // If already a full TMDB image URL, extract the filename so we can proxy on blocked mobile networks
  const tmdbImgMatch = cleanPath.match(/^https?:\/\/image\.tmdb\.org\/t\/p\/(w\d+|original)\/([a-zA-Z0-9._-]+\.(?:jpg|jpeg|png|webp))$/i);
  if (tmdbImgMatch) {
    return isWebProxyHost() ? `/api/tmdb-img/${size}/${tmdbImgMatch[2]}` : cleanPath;
  }

  if (
    cleanPath.startsWith("http://") ||
    cleanPath.startsWith("https://") ||
    cleanPath.startsWith("data:") ||
    cleanPath.startsWith("blob:")
  ) {
    return cleanPath;
  }

  const normalized = cleanPath.replace(/^\/+/, "");
  if (isWebProxyHost() && /^[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(normalized)) {
    return `/api/tmdb-img/${size}/${normalized}`;
  }
  return `${base}/${normalized}`;
}

export function getPosterUrl(posterPath?: string | null): string | null {
  return formatTmdbImageUrl(posterPath, "w342");
}

export function getBackdropUrl(backdropPath?: string | null): string | null {
  return formatTmdbImageUrl(backdropPath, "w780");
}

export function getStillUrl(stillPath?: string | null): string | null {
  return formatTmdbImageUrl(stillPath, "w300");
}

export async function fetchTmdbTitleDetails(type: "tv" | "movie", tmdbId: number) {
  const tmdbKey = getTmdbApiKey();
  const res = await fetchWithRetry(
    `https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${tmdbKey}&append_to_response=credits,videos&language=en-US`,
    1
  );
  if (!res.ok) return null;
  return res.json();
}

export async function fetchTvSeriesDetails(tmdbId: number) {
  const cached = tvDetailsCache.get(tmdbId);
  if (cached) {
    return cached;
  }

  const tmdbKey = getTmdbApiKey();
  try {
    const res = await fetchWithRetry(
      `https://api.themoviedb.org/3/tv/${tmdbId}?api_key=${tmdbKey}&language=en-US`,
      2
    );
    if (!res.ok) throw new Error(`TV details HTTP ${res.status}`);
    const data = await res.json();
    tvDetailsCache.set(tmdbId, data);
    return data;
  } catch (err) {
    console.warn(`[TMDB] fetchTvSeriesDetails failed for ${tmdbId}:`, err);
    throw err;
  }
}

export async function detectMediaType(
  tmdbId: number,
  title?: string,
  releaseYear?: string | null
): Promise<"tv" | "movie"> {
  const tmdbKey = getTmdbApiKey();
  try {
    // Check both movie and tv endpoints concurrently to accurately determine the media type
    const [movieRes, tvRes] = await Promise.all([
      fetchWithRetry(
        `https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${tmdbKey}&language=en-US`,
        1
      ).catch(() => null),
      fetchWithRetry(
        `https://api.themoviedb.org/3/tv/${tmdbId}?api_key=${tmdbKey}&language=en-US`,
        1
      ).catch(() => null),
    ]);

    const isMovieValid = movieRes && movieRes.ok;
    const isTvValid = tvRes && tvRes.ok;

    if (isMovieValid && !isTvValid) {
      return "movie";
    }
    if (isTvValid && !isMovieValid) {
      return "tv";
    }

    if (isMovieValid && isTvValid) {
      // Both exist with this ID (TMDB IDs overlap between movies and tv series!)
      const movieData = await movieRes.json();
      const tvData = await tvRes.json();

      // If a title was provided, match against titles
      if (title) {
        const titleLower = title.toLowerCase().trim();
        const movieTitleLower = (movieData.title || "").toLowerCase().trim();
        const tvNameLower = (tvData.name || "").toLowerCase().trim();

        if (movieTitleLower === titleLower && tvNameLower !== titleLower) {
          return "movie";
        }
        if (tvNameLower === titleLower && movieTitleLower !== titleLower) {
          return "tv";
        }
      }

      // Match against release year if available
      if (releaseYear) {
        const movieYear = (movieData.release_date || "").substring(0, 4);
        const tvYear = (tvData.first_air_date || "").substring(0, 4);
        if (movieYear === releaseYear && tvYear !== releaseYear) {
          return "movie";
        }
        if (tvYear === releaseYear && movieYear !== releaseYear) {
          return "tv";
        }
      }

      // Default to movie if vote count is significantly higher on movie
      const movieVotes = movieData.vote_count || 0;
      const tvVotes = tvData.vote_count || 0;
      if (movieVotes > tvVotes * 2) {
        return "movie";
      }
      if (tvVotes > movieVotes * 2) {
        return "tv";
      }

      // Check if tvData actually has regular seasons and episodes
      if (tvData.number_of_episodes && tvData.number_of_episodes > 0 && !movieData.runtime) {
        return "tv";
      }
      return "movie";
    }
  } catch {
    // fallback
  }
  return "movie";
}

export async function fetchTvSeasonEpisodes(tmdbId: number, seasonNumber: number) {
  const cacheKey = `${tmdbId}_${seasonNumber}`;
  const cached = seasonEpisodesCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const tmdbKey = getTmdbApiKey();
  try {
    const res = await fetchWithRetry(
      `https://api.themoviedb.org/3/tv/${tmdbId}/season/${seasonNumber}?api_key=${tmdbKey}&language=en-US`,
      2
    );
    if (!res.ok) {
      // If 404 or other status, try without language
      const fallbackRes = await fetchWithRetry(
        `https://api.themoviedb.org/3/tv/${tmdbId}/season/${seasonNumber}?api_key=${tmdbKey}`,
        1
      );
      if (!fallbackRes.ok) {
        throw new Error(`TMDB season ${seasonNumber} HTTP ${res.status}`);
      }
      const fallbackData = await fallbackRes.json();
      seasonEpisodesCache.set(cacheKey, fallbackData);
      return fallbackData;
    }
    const data = await res.json();
    seasonEpisodesCache.set(cacheKey, data);
    return data;
  } catch (err) {
    console.warn(`[TMDB] fetchTvSeasonEpisodes failed for tv/${tmdbId}/season/${seasonNumber}:`, err);
    return { episodes: [] };
  }
}

export interface ApiCheckItem {
  id: "proxy" | "tmdb-proxy" | "tmdb-direct" | "tmdb-custom" | "images";
  label: string;
  ok: boolean;
  statusCode?: number;
  latencyMs: number;
  error?: string;
}

export interface ApiCheckReport {
  overall: "ok" | "partial" | "error";
  summary: string;
  checkedAt: string;
  online: boolean;
  items: ApiCheckItem[];
}

function formatCheckError(err: unknown, timeoutMs = FETCH_TIMEOUT_MS): string {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "Device appears to be offline.";
  }
  if (err instanceof Error) {
    if (err.name === "AbortError") {
      return `Timed out after ${Math.round(timeoutMs / 1000)}s (may be blocked by ISP or slow network).`;
    }
    if (err.name === "TypeError" && /fetch|network/i.test(err.message)) {
      return "Network error — request blocked or unreachable (possible ISP/DNS block or CORS issue).";
    }
    return err.message || err.name;
  }
  return "Unknown network error.";
}

async function readErrorMessageFromResponse(res: Response): Promise<string> {
  try {
    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const data = (await res.json()) as { status_message?: string; error?: string; message?: string };
      const msg = data.status_message || data.error || data.message;
      if (msg) return `HTTP ${res.status}: ${msg}`;
    } else if (contentType.includes("text/html")) {
      return `HTTP ${res.status}: Received HTML instead of JSON (server route missing).`;
    }
  } catch {
    // ignore parse failures
  }
  return `HTTP ${res.status}${res.statusText ? `: ${res.statusText}` : ""}`;
}

export async function checkApiConnection(): Promise<ApiCheckReport> {
  const isNative = Capacitor.isNativePlatform();
  const online = typeof navigator === "undefined" ? true : navigator.onLine;
  const tmdbKey = getTmdbApiKey();
  const items: ApiCheckItem[] = [];

  const testProxyHealth = async (): Promise<ApiCheckItem> => {
    const start = performance.now();
    try {
      const res = await fetchWithTimeout("/api/health", 5000);
      const latencyMs = Math.round(performance.now() - start);
      const contentType = res.headers.get("content-type") || "";
      if (!res.ok) {
        return {
          id: "proxy",
          label: "Server Proxy",
          ok: false,
          statusCode: res.status,
          latencyMs,
          error: await readErrorMessageFromResponse(res),
        };
      }
      if (!contentType.includes("application/json")) {
        return {
          id: "proxy",
          label: "Server Proxy",
          ok: false,
          statusCode: res.status,
          latencyMs,
          error: "Proxy backend not detected (static hosting mode).",
        };
      }
      const data = (await res.json()) as { ok?: boolean };
      if (!data.ok) {
        return {
          id: "proxy",
          label: "Server Proxy",
          ok: false,
          statusCode: res.status,
          latencyMs,
          error: "Server returned unexpected health response.",
        };
      }
      return { id: "proxy", label: "Server Proxy", ok: true, statusCode: res.status, latencyMs };
    } catch (err) {
      return {
        id: "proxy",
        label: "Server Proxy",
        ok: false,
        latencyMs: Math.round(performance.now() - start),
        error: formatCheckError(err, 5000),
      };
    }
  };

  const testTmdbViaProxy = async (): Promise<ApiCheckItem> => {
    const start = performance.now();
    try {
      const url = `/api/tmdb/trending/all/week?api_key=${encodeURIComponent(tmdbKey)}&language=en-US&page=1`;
      const res = await fetchWithTimeout(url, FETCH_TIMEOUT_MS);
      const latencyMs = Math.round(performance.now() - start);
      const contentType = res.headers.get("content-type") || "";
      if (!res.ok) {
        return {
          id: "tmdb-proxy",
          label: "TMDB via Proxy",
          ok: false,
          statusCode: res.status,
          latencyMs,
          error: await readErrorMessageFromResponse(res),
        };
      }
      if (!contentType.includes("application/json")) {
        return {
          id: "tmdb-proxy",
          label: "TMDB via Proxy",
          ok: false,
          statusCode: res.status,
          latencyMs,
          error: "Received HTML instead of JSON — server proxy route unavailable.",
        };
      }
      const data = (await res.json()) as { results?: unknown[]; status_message?: string };
      if (!Array.isArray(data.results)) {
        return {
          id: "tmdb-proxy",
          label: "TMDB via Proxy",
          ok: false,
          statusCode: res.status,
          latencyMs,
          error: data.status_message || "TMDB returned unexpected data format.",
        };
      }
      return { id: "tmdb-proxy", label: "TMDB via Proxy", ok: true, statusCode: res.status, latencyMs };
    } catch (err) {
      return {
        id: "tmdb-proxy",
        label: "TMDB via Proxy",
        ok: false,
        latencyMs: Math.round(performance.now() - start),
        error: formatCheckError(err),
      };
    }
  };

  const testTmdbDirect = async (): Promise<ApiCheckItem> => {
    const start = performance.now();
    try {
      const url = `https://api.themoviedb.org/3/trending/all/week?api_key=${encodeURIComponent(tmdbKey)}&language=en-US&page=1`;
      const res = await fetchWithTimeout(url, FETCH_TIMEOUT_MS);
      const latencyMs = Math.round(performance.now() - start);
      if (!res.ok) {
        return {
          id: "tmdb-direct",
          label: "TMDB Direct",
          ok: false,
          statusCode: res.status,
          latencyMs,
          error: await readErrorMessageFromResponse(res),
        };
      }
      const data = (await res.json()) as { results?: unknown[]; status_message?: string };
      if (!Array.isArray(data.results)) {
        return {
          id: "tmdb-direct",
          label: "TMDB Direct",
          ok: false,
          statusCode: res.status,
          latencyMs,
          error: data.status_message || "TMDB returned unexpected data format.",
        };
      }
      return { id: "tmdb-direct", label: "TMDB Direct", ok: true, statusCode: res.status, latencyMs };
    } catch (err) {
      return {
        id: "tmdb-direct",
        label: "TMDB Direct",
        ok: false,
        latencyMs: Math.round(performance.now() - start),
        error: formatCheckError(err),
      };
    }
  };

  const testPosterImage = async (useProxy: boolean): Promise<ApiCheckItem> => {
    const start = performance.now();
    const imgUrl = useProxy
      ? "/api/tmdb-img/w342/wwemzKWzjKYJFfCeiB57q3r4Bcm.png"
      : "https://image.tmdb.org/t/p/w342/wwemzKWzjKYJFfCeiB57q3r4Bcm.png";
    try {
      const res = await fetchWithTimeout(imgUrl, FETCH_TIMEOUT_MS);
      const latencyMs = Math.round(performance.now() - start);
      if (!res.ok) {
        return {
          id: "images",
          label: useProxy ? "Poster Images (Proxy)" : "Poster Images (Direct)",
          ok: false,
          statusCode: res.status,
          latencyMs,
          error: `HTTP ${res.status}${res.statusText ? `: ${res.statusText}` : ""}`,
        };
      }
      const contentType = res.headers.get("content-type") || "";
      if (!contentType.startsWith("image/")) {
        return {
          id: "images",
          label: useProxy ? "Poster Images (Proxy)" : "Poster Images (Direct)",
          ok: false,
          statusCode: res.status,
          latencyMs,
          error: `Expected image but received ${contentType || "unknown content"}.`,
        };
      }
      return {
        id: "images",
        label: useProxy ? "Poster Images (Proxy)" : "Poster Images (Direct)",
        ok: true,
        statusCode: res.status,
        latencyMs,
      };
    } catch (err) {
      return {
        id: "images",
        label: useProxy ? "Poster Images (Proxy)" : "Poster Images (Direct)",
        ok: false,
        latencyMs: Math.round(performance.now() - start),
        error: formatCheckError(err),
      };
    }
  };

  const testCustomEndpoint = async (base: string): Promise<ApiCheckItem> => {
    const start = performance.now();
    try {
      const url = `${base.replace(/\/+$/, "")}/trending/all/week?api_key=${encodeURIComponent(tmdbKey)}&language=en-US&page=1`;
      const res = await fetchWithTimeout(url, FETCH_TIMEOUT_MS);
      const latencyMs = Math.round(performance.now() - start);
      const contentType = res.headers.get("content-type") || "";
      if (!res.ok) {
        return {
          id: "tmdb-custom",
          label: "Custom API Endpoint",
          ok: false,
          statusCode: res.status,
          latencyMs,
          error: await readErrorMessageFromResponse(res),
        };
      }
      if (!contentType.includes("application/json")) {
        return {
          id: "tmdb-custom",
          label: "Custom API Endpoint",
          ok: false,
          statusCode: res.status,
          latencyMs,
          error: "Expected JSON response from custom endpoint.",
        };
      }
      const data = (await res.json()) as { results?: unknown[]; status_message?: string };
      if (!Array.isArray(data.results)) {
        return {
          id: "tmdb-custom",
          label: "Custom API Endpoint",
          ok: false,
          statusCode: res.status,
          latencyMs,
          error: data.status_message || "Custom endpoint returned unexpected data format.",
        };
      }
      return { id: "tmdb-custom", label: "Custom API Endpoint", ok: true, statusCode: res.status, latencyMs };
    } catch (err) {
      return {
        id: "tmdb-custom",
        label: "Custom API Endpoint",
        ok: false,
        latencyMs: Math.round(performance.now() - start),
        error: formatCheckError(err),
      };
    }
  };

  const activeMode = getApiConnectionMode();
  const customBase = getCustomApiBaseUrl();

  if (isNative) {
    const checks: Promise<ApiCheckItem>[] = [testTmdbDirect(), testPosterImage(false)];
    if (customBase) checks.push(testCustomEndpoint(customBase));
    items.push(...(await Promise.all(checks)));
  } else {
    const [proxyRes, tmdbProxyRes, tmdbDirectRes, customRes] = await Promise.all([
      testProxyHealth(),
      testTmdbViaProxy(),
      testTmdbDirect(),
      customBase ? testCustomEndpoint(customBase) : Promise.resolve(null),
    ]);
    const useProxyImages = activeMode === "direct" ? false : proxyRes.ok;
    const imgRes = await testPosterImage(useProxyImages);
    items.push(proxyRes, tmdbProxyRes, tmdbDirectRes);
    if (customRes) items.push(customRes);
    items.push(imgRes);
  }

  const tmdbProxyOk = items.find((i) => i.id === "tmdb-proxy")?.ok ?? false;
  const tmdbDirectOk = items.find((i) => i.id === "tmdb-direct")?.ok ?? false;
  const tmdbCustomOk = items.find((i) => i.id === "tmdb-custom")?.ok ?? false;
  const imagesOk = items.find((i) => i.id === "images")?.ok ?? false;

  let overall: "ok" | "partial" | "error";
  let summary: string;

  if (!online) {
    overall = "error";
    summary = "Your device is offline. Reconnect to the internet and try again.";
  } else if (activeMode === "custom") {
    if (!customBase) {
      overall = "error";
      summary = "Custom mode is selected, but no custom API URL is saved.";
    } else if (tmdbCustomOk && imagesOk) {
      overall = "ok";
      summary = "Custom API endpoint and images are working.";
    } else if (tmdbCustomOk) {
      overall = "partial";
      summary = "Custom API endpoint works, but poster images failed to load.";
    } else {
      overall = "error";
      summary = "Custom API endpoint failed. See the error below.";
    }
  } else if ((tmdbProxyOk || tmdbDirectOk || tmdbCustomOk) && imagesOk) {
    if (!isNative && !tmdbDirectOk && tmdbProxyOk) {
      overall = "partial";
      summary = "Direct TMDB is blocked on this network, but the server proxy is working.";
    } else if (!isNative && !tmdbProxyOk && tmdbDirectOk) {
      overall = "partial";
      summary = "Direct TMDB is working, but the server proxy is unavailable.";
    } else {
      overall = "ok";
      summary = "All API checks passed.";
    }
  } else if (tmdbProxyOk || tmdbDirectOk || tmdbCustomOk) {
    overall = "partial";
    summary = "Movie data loads, but poster images failed to load.";
  } else {
    overall = "error";
    summary = "Unable to reach TMDB. See the errors below.";
  }

  return {
    overall,
    summary,
    checkedAt: new Date().toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
    }),
    online,
    items,
  };
}

