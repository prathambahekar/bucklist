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
  if (lower.includes("lionsgate") || lower.includes("lions gate")) {
    return null;
  }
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
    this.cache.delete(key);
    this.cache.set(key, item);
    return item.value;
  }

  set(key: K, value: V): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.max) {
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

const providersCache = new SimpleLRU<string, string[]>(150, 30);
const searchCache = new SimpleLRU<string, SearchResult[]>(80, 10);
const categoryCache = new SimpleLRU<string, SearchResult[]>(30, 15);
const tvDetailsCache = new SimpleLRU<number, any>(100, 20);
const seasonEpisodesCache = new SimpleLRU<string, any>(150, 20);
const recommendationsCache = new SimpleLRU<string, SearchResult[]>(80, 20);
let cachedGenreMap: Map<number, string> | null = null;

// ==========================================
// PROXY ROUTING CONFIGURATION (NO API KEYS IN CLIENT)
// ==========================================
const DEFAULT_TMDB_PROXY_BASE = "/api/tmdb";
const FETCH_TIMEOUT_MS = 10000;
const API_MODE_STORAGE_KEY = "bucklist_api_mode_v1";
const CUSTOM_API_BASE_STORAGE_KEY = "bucklist_custom_api_base_v1";

export type ApiConnectionMode = "proxy" | "custom";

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
  recommendationsCache.clear();
  cachedGenreMap = null;
}

export function getApiConnectionMode(): ApiConnectionMode {
  if (typeof window === "undefined") return "proxy";
  try {
    const val = localStorage.getItem(API_MODE_STORAGE_KEY);
    if (val === "custom") return "custom";
  } catch {
    // ignore storage errors
  }
  return "proxy";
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

function getActiveTmdbProxyBase(): string {
  if (getApiConnectionMode() === "custom") {
    const custom = getCustomApiBaseUrl();
    if (custom) return custom;
  }
  return DEFAULT_TMDB_PROXY_BASE;
}

function buildProxyUrl(path: string, params?: Record<string, string | number | boolean | undefined>, baseOverride?: string): string {
  const base = (baseOverride || getActiveTmdbProxyBase()).replace(/\/+$/, "");
  const cleanPath = path.replace(/^\/+/, "");
  const search = new URLSearchParams();
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && String(v).length > 0) {
        search.set(k, String(v));
      }
    }
  }
  const qs = search.toString();
  return qs ? `${base}/${cleanPath}?${qs}` : `${base}/${cleanPath}`;
}

async function fetchWithTimeout(
  url: string,
  timeoutMs = FETCH_TIMEOUT_MS,
  options?: { cache?: RequestCache }
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      cache: options?.cache,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTmdbJson<T = any>(
  path: string,
  params?: Record<string, string | number | boolean | undefined>,
  retries = 2,
  delayMs = 350
): Promise<T> {
  const url = buildProxyUrl(path, params);

  let res: Response;
  try {
    res = await fetchWithTimeout(url, FETCH_TIMEOUT_MS);
  } catch (err) {
    if (retries > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      return fetchTmdbJson<T>(path, params, retries - 1, delayMs * 2);
    }
    throw new Error(formatCheckError(err));
  }

  if (res.status === 429 && retries > 0) {
    const retryAfterHeader = res.headers.get("retry-after");
    const retrySeconds = retryAfterHeader ? Number(retryAfterHeader) : NaN;
    const waitMs = Number.isFinite(retrySeconds) && retrySeconds > 0
      ? Math.min(retrySeconds * 1000, 3000)
      : delayMs;
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    return fetchTmdbJson<T>(path, params, retries - 1, delayMs * 2);
  }

  const contentType = res.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new Error(
      `Proxy returned non-JSON response (${contentType || "unknown content"}, HTTP ${res.status}). Verify /api/tmdb is deployed.`
    );
  }

  let data: any;
  try {
    data = await res.json();
  } catch {
    throw new Error(`Proxy returned invalid JSON (HTTP ${res.status}).`);
  }

  if (!res.ok) {
    const msg = data?.error || data?.status_message || `TMDB request failed (HTTP ${res.status})`;
    const error = new Error(msg) as Error & { status?: number };
    error.status = res.status;
    throw error;
  }

  return data as T;
}

async function getGenresMap(): Promise<Map<number, string>> {
  if (cachedGenreMap && cachedGenreMap.size > 0) {
    return cachedGenreMap;
  }

  const genreMap = new Map<number, string>();
  try {
    const [movieGenres, tvGenres] = await Promise.all([
      fetchTmdbJson<{ genres?: { id: number; name: string }[] }>("genre/movie/list", { language: "en-US" }, 1).catch(
        () => null
      ),
      fetchTmdbJson<{ genres?: { id: number; name: string }[] }>("genre/tv/list", { language: "en-US" }, 1).catch(
        () => null
      ),
    ]);

    for (const g of movieGenres?.genres || []) genreMap.set(g.id, g.name);
    for (const g of tvGenres?.genres || []) genreMap.set(g.id, g.name);
    if (genreMap.size > 0) {
      cachedGenreMap = genreMap;
    }
  } catch {
    // ignore optional genre lookup errors
  }

  return genreMap;
}

export async function searchMovies(query: string): Promise<SearchResult[]> {
  const cleanQuery = query.trim().toLowerCase();
  if (!cleanQuery) return [];

  const cached = searchCache.get(cleanQuery);
  if (cached) {
    return cached;
  }

  const data = await fetchTmdbJson<{ results?: any[] }>(
    "search/multi",
    {
      query: query.trim(),
      include_adult: false,
      language: "en-US",
      page: 1,
    },
    2
  );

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
            const provData = await fetchTmdbJson<{ results?: Record<string, { flatrate?: { provider_name: string }[] }> }>(
              `${endpoint}/${m.id}/watch/providers`,
              undefined,
              1
            );
            const regions = provData.results || {};
            const platformSet = new Set<string>();

            for (const regionCode of ["IN", "US", "GB", "CA"]) {
              const region = regions[regionCode];
              if (region?.flatrate) {
                for (const p of region.flatrate) {
                  platformSet.add(p.provider_name);
                }
              }
            }

            if (platformSet.size === 0) {
              const firstRegion = Object.values(regions)[0];
              if (firstRegion?.flatrate) {
                for (const p of firstRegion.flatrate) {
                  platformSet.add(p.provider_name);
                }
              }
            }

            rawPlatforms = Array.from(platformSet);
            providersCache.set(providerCacheKey, rawPlatforms);
          } catch {
            // Optional provider fetch fallback
          }
        }

        return {
          tmdb_id: m.id,
          title: (isTv ? m.name : m.title) || "Untitled",
          poster_path: m.poster_path,
          release_year: releaseDate ? releaseDate.substring(0, 4) : null,
          media_type: (isTv ? "tv" : "movie") as "tv" | "movie",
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

  let data: { results?: any[] };
  if (category === "anime") {
    data = await fetchTmdbJson<{ results?: any[] }>(
      "discover/tv",
      {
        language: "en-US",
        sort_by: "popularity.desc",
        with_genres: 16,
        with_original_language: "ja",
        page: 1,
      },
      2
    );
  } else if (category === "movie") {
    data = await fetchTmdbJson<{ results?: any[] }>(
      "trending/movie/week",
      { language: "en-US", page: 1 },
      2
    );
  } else if (category === "tv") {
    data = await fetchTmdbJson<{ results?: any[] }>(
      "trending/tv/week",
      { language: "en-US", page: 1 },
      2
    );
  } else {
    data = await fetchTmdbJson<{ results?: any[] }>(
      "trending/all/week",
      { language: "en-US", page: 1 },
      2
    );
  }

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
            const provData = await fetchTmdbJson<{ results?: Record<string, { flatrate?: { provider_name: string }[] }> }>(
              `${provEndpoint}/${m.id}/watch/providers`,
              undefined,
              1
            );
            const regions = provData.results || {};
            const platformSet = new Set<string>();

            for (const regionCode of ["IN", "US", "GB", "CA"]) {
              const region = regions[regionCode];
              if (region?.flatrate) {
                for (const p of region.flatrate) {
                  platformSet.add(p.provider_name);
                }
              }
            }

            if (platformSet.size === 0) {
              const firstRegion = Object.values(regions)[0];
              if (firstRegion?.flatrate) {
                for (const p of firstRegion.flatrate) {
                  platformSet.add(p.provider_name);
                }
              }
            }

            rawPlatforms = Array.from(platformSet);
            providersCache.set(providerCacheKey, rawPlatforms);
          } catch {
            // Optional provider fetch
          }
        }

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
          media_type: (isTv ? "tv" : "movie") as "tv" | "movie",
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

// Direct TMDB image CDN (works across Android Chrome, Samsung Internet, and desktop)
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

  // Upgrade legacy proxied image paths back to direct TMDB CDN URLs
  const proxiedMatch = cleanPath.match(/^\/api\/tmdb-img\/(w\d+|original)\/([a-zA-Z0-9._-]+\.(?:jpg|jpeg|png|webp))$/i);
  if (proxiedMatch) {
    return `${base}/${proxiedMatch[2]}`;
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
  try {
    return await fetchTmdbJson(
      `${type}/${tmdbId}`,
      { append_to_response: "credits,videos", language: "en-US" },
      1
    );
  } catch {
    return null;
  }
}

export async function fetchRecommendations(
  type: "tv" | "movie",
  tmdbId: number
): Promise<SearchResult[]> {
  const cacheKey = `${type}_${tmdbId}`;
  const cached = recommendationsCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  type RawRec = {
    id: number;
    media_type?: string;
    title?: string;
    name?: string;
    poster_path?: string | null;
    release_date?: string | null;
    first_air_date?: string | null;
    overview?: string | null;
    genre_ids?: number[];
    vote_average?: number;
  };

  try {
    const recData = await fetchTmdbJson<{ results?: RawRec[] }>(
      `${type}/${tmdbId}/recommendations`,
      { language: "en-US", page: 1 },
      1
    ).catch(() => ({ results: [] as RawRec[] }));

    let combined: RawRec[] = Array.isArray(recData.results) ? [...recData.results] : [];

    // Fall back to /similar when recommendations are sparse (common for anime & newer titles)
    if (combined.length < 6) {
      const simData = await fetchTmdbJson<{ results?: RawRec[] }>(
        `${type}/${tmdbId}/similar`,
        { language: "en-US", page: 1 },
        1
      ).catch(() => ({ results: [] as RawRec[] }));
      if (Array.isArray(simData.results)) {
        combined = [...combined, ...simData.results];
      }
    }

    const seen = new Set<number>([tmdbId]);
    const filtered = combined.filter((item) => {
      if (!item || typeof item.id !== "number" || seen.has(item.id)) return false;
      if (item.media_type && item.media_type !== "movie" && item.media_type !== "tv") return false;
      if (!item.poster_path) return false;
      seen.add(item.id);
      return true;
    }).slice(0, 12);

    const genreMap = await getGenresMap();
    const mapped: SearchResult[] = filtered.map((m) => {
      const resolvedType: "tv" | "movie" =
        m.media_type === "tv" || m.media_type === "movie" ? m.media_type : type;
      const isTv = resolvedType === "tv";
      const releaseDate = isTv ? m.first_air_date : m.release_date;
      return {
        tmdb_id: m.id,
        title: (isTv ? m.name : m.title) || "Untitled",
        poster_path: m.poster_path || null,
        release_year: releaseDate ? releaseDate.substring(0, 4) : null,
        media_type: resolvedType,
        overview: m.overview || null,
        genres: (m.genre_ids || [])
          .map((id) => genreMap.get(id))
          .filter((g): g is string => Boolean(g)),
        platforms: [],
        rating:
          typeof m.vote_average === "number" && m.vote_average > 0
            ? Number(m.vote_average.toFixed(1))
            : null,
      };
    });

    recommendationsCache.set(cacheKey, mapped);
    return mapped;
  } catch {
    return [];
  }
}

export async function fetchTvSeriesDetails(tmdbId: number) {
  const cached = tvDetailsCache.get(tmdbId);
  if (cached) {
    return cached;
  }

  try {
    const data = await fetchTmdbJson(`tv/${tmdbId}`, { language: "en-US" }, 2);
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
  try {
    const [movieData, tvData] = await Promise.all([
      fetchTmdbJson(`movie/${tmdbId}`, { language: "en-US" }, 1).catch(() => null),
      fetchTmdbJson(`tv/${tmdbId}`, { language: "en-US" }, 1).catch(() => null),
    ]);

    if (movieData && !tvData) return "movie";
    if (tvData && !movieData) return "tv";

    if (movieData && tvData) {
      if (title) {
        const titleLower = title.toLowerCase().trim();
        const movieTitleLower = (movieData.title || "").toLowerCase().trim();
        const tvNameLower = (tvData.name || "").toLowerCase().trim();

        if (movieTitleLower === titleLower && tvNameLower !== titleLower) return "movie";
        if (tvNameLower === titleLower && movieTitleLower !== titleLower) return "tv";
      }

      if (releaseYear) {
        const movieYear = (movieData.release_date || "").substring(0, 4);
        const tvYear = (tvData.first_air_date || "").substring(0, 4);
        if (movieYear === releaseYear && tvYear !== releaseYear) return "movie";
        if (tvYear === releaseYear && movieYear !== releaseYear) return "tv";
      }

      const movieVotes = movieData.vote_count || 0;
      const tvVotes = tvData.vote_count || 0;
      if (movieVotes > tvVotes * 2) return "movie";
      if (tvVotes > movieVotes * 2) return "tv";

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

  try {
    const data = await fetchTmdbJson(
      `tv/${tmdbId}/season/${seasonNumber}`,
      { language: "en-US" },
      2
    );
    seasonEpisodesCache.set(cacheKey, data);
    return data;
  } catch {
    try {
      const fallbackData = await fetchTmdbJson(`tv/${tmdbId}/season/${seasonNumber}`, undefined, 1);
      seasonEpisodesCache.set(cacheKey, fallbackData);
      return fallbackData;
    } catch (err) {
      console.warn(`[TMDB] fetchTvSeasonEpisodes failed for tv/${tmdbId}/season/${seasonNumber}:`, err);
      return { episodes: [] };
    }
  }
}

// ==========================================
// API DIAGNOSTIC CHECKS
// ==========================================
export interface ApiCheckItem {
  id: "proxy" | "tmdb-proxy" | "tmdb-custom" | "images";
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
      return `Timed out after ${Math.round(timeoutMs / 1000)}s (slow network or blocked route).`;
    }
    if (err.name === "TypeError" && /fetch|network/i.test(err.message)) {
      return "Network error — request blocked or unreachable (check connection or CORS).";
    }
    return err.message || err.name;
  }
  return "Unknown network error.";
}

async function readErrorMessageFromResponse(res: Response): Promise<string> {
  try {
    const contentType = res.headers.get("content-type") || "";
    if (contentType.toLowerCase().includes("application/json")) {
      const data = (await res.json()) as { status_message?: string; error?: string; message?: string };
      const msg = data.error || data.status_message || data.message;
      if (msg) return `HTTP ${res.status}: ${msg}`;
    } else if (contentType.toLowerCase().includes("text/html")) {
      return `HTTP ${res.status}: Received HTML instead of JSON — serverless /api route is missing or rewritten to index.html.`;
    }
  } catch {
    // ignore parse failures
  }
  return `HTTP ${res.status}${res.statusText ? `: ${res.statusText}` : ""}`;
}

export async function checkApiConnection(): Promise<ApiCheckReport> {
  const online = typeof navigator === "undefined" ? true : navigator.onLine;
  const activeMode = getApiConnectionMode();
  const customBase = getCustomApiBaseUrl();

  const testProxyHealth = async (): Promise<ApiCheckItem> => {
    const start = performance.now();
    try {
      const res = await fetchWithTimeout("/api/health", 6000, { cache: "no-store" });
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
      if (!contentType.toLowerCase().includes("application/json")) {
        return {
          id: "proxy",
          label: "Server Proxy",
          ok: false,
          statusCode: res.status,
          latencyMs,
          error: "Proxy backend not detected (received HTML instead of JSON).",
        };
      }
      let data: { ok?: boolean; tmdbKeyConfigured?: boolean };
      try {
        data = (await res.json()) as { ok?: boolean; tmdbKeyConfigured?: boolean };
      } catch {
        return {
          id: "proxy",
          label: "Server Proxy",
          ok: false,
          statusCode: res.status,
          latencyMs,
          error: "Proxy health endpoint returned malformed JSON.",
        };
      }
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
      if (data.tmdbKeyConfigured === false) {
        return {
          id: "proxy",
          label: "Server Proxy",
          ok: false,
          statusCode: res.status,
          latencyMs,
          error: "Proxy is running, but TMDB_API_KEY is not set in server environment variables.",
        };
      }
      return { id: "proxy", label: "Server Proxy", ok: true, statusCode: res.status, latencyMs };
    } catch (err) {
      return {
        id: "proxy",
        label: "Server Proxy",
        ok: false,
        latencyMs: Math.round(performance.now() - start),
        error: formatCheckError(err, 6000),
      };
    }
  };

  const testTmdbEndpoint = async (
    id: "tmdb-proxy" | "tmdb-custom",
    label: string,
    baseOverride?: string
  ): Promise<ApiCheckItem> => {
    const start = performance.now();
    try {
      const url = buildProxyUrl(
        "trending/all/week",
        { language: "en-US", page: 1 },
        baseOverride || DEFAULT_TMDB_PROXY_BASE
      );
      const res = await fetchWithTimeout(url, FETCH_TIMEOUT_MS, { cache: "no-store" });
      const latencyMs = Math.round(performance.now() - start);
      const contentType = res.headers.get("content-type") || "";
      if (!res.ok) {
        return {
          id,
          label,
          ok: false,
          statusCode: res.status,
          latencyMs,
          error: await readErrorMessageFromResponse(res),
        };
      }
      if (!contentType.toLowerCase().includes("application/json")) {
        return {
          id,
          label,
          ok: false,
          statusCode: res.status,
          latencyMs,
          error: "Received HTML or non-JSON instead of TMDB JSON — serverless route unavailable.",
        };
      }
      let data: { results?: unknown[]; status_message?: string; error?: string };
      try {
        data = (await res.json()) as { results?: unknown[]; status_message?: string; error?: string };
      } catch {
        return {
          id,
          label,
          ok: false,
          statusCode: res.status,
          latencyMs,
          error: "Proxy returned malformed JSON.",
        };
      }
      if (!Array.isArray(data.results) || data.results.length === 0) {
        return {
          id,
          label,
          ok: false,
          statusCode: res.status,
          latencyMs,
          error: data.error || data.status_message || "TMDB returned invalid or empty results JSON.",
        };
      }
      return { id, label, ok: true, statusCode: res.status, latencyMs };
    } catch (err) {
      return {
        id,
        label,
        ok: false,
        latencyMs: Math.round(performance.now() - start),
        error: formatCheckError(err),
      };
    }
  };

  const testPosterImageCdn = async (): Promise<ApiCheckItem> => {
    const start = performance.now();
    const imgUrl = "https://image.tmdb.org/t/p/w342/wwemzKWzjKYJFfCeiB57q3r4Bcm.png";
    try {
      const res = await fetchWithTimeout(imgUrl, FETCH_TIMEOUT_MS, { cache: "no-store" });
      const latencyMs = Math.round(performance.now() - start);
      if (!res.ok) {
        return {
          id: "images",
          label: "Poster Images (CDN)",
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
          label: "Poster Images (CDN)",
          ok: false,
          statusCode: res.status,
          latencyMs,
          error: `Expected image but received ${contentType || "unknown content"}.`,
        };
      }
      return {
        id: "images",
        label: "Poster Images (CDN)",
        ok: true,
        statusCode: res.status,
        latencyMs,
      };
    } catch (err) {
      return {
        id: "images",
        label: "Poster Images (CDN)",
        ok: false,
        latencyMs: Math.round(performance.now() - start),
        error: formatCheckError(err),
      };
    }
  };

  const [proxyRes, tmdbProxyRes, customRes, imgRes] = await Promise.all([
    testProxyHealth(),
    testTmdbEndpoint("tmdb-proxy", "TMDB via Proxy", DEFAULT_TMDB_PROXY_BASE),
    customBase ? testTmdbEndpoint("tmdb-custom", "Custom API Endpoint", customBase) : Promise.resolve(null),
    testPosterImageCdn(),
  ]);

  const items: ApiCheckItem[] = [proxyRes, tmdbProxyRes];
  if (customRes) items.push(customRes);
  items.push(imgRes);

  const proxyOk = proxyRes.ok && tmdbProxyRes.ok;
  const customOk = customRes?.ok ?? false;
  const imagesOk = imgRes.ok;

  let overall: "ok" | "partial" | "error";
  let summary: string;

  if (!online) {
    overall = "error";
    summary = "Your device is offline. Reconnect to the internet and try again.";
  } else if (activeMode === "custom") {
    if (!customBase) {
      overall = "error";
      summary = "Custom mode is selected, but no custom proxy URL is saved.";
    } else if (customOk && imagesOk) {
      overall = "ok";
      summary = "Custom proxy endpoint and TMDB image CDN are working.";
    } else if (customOk) {
      overall = "partial";
      summary = "Custom proxy works, but TMDB poster images failed to load.";
    } else {
      overall = "error";
      summary = "Custom proxy endpoint failed. See the error below.";
    }
  } else if (proxyOk && imagesOk) {
    overall = "ok";
    summary = "TMDB proxy and image CDN are working properly.";
  } else if (tmdbProxyRes.ok && !imagesOk) {
    overall = "partial";
    summary = "Movie data loads via proxy, but poster images failed to load.";
  } else if (!tmdbProxyRes.ok && imagesOk) {
    overall = "error";
    summary = "Poster CDN works, but TMDB proxy failed. See the errors below.";
  } else {
    overall = "error";
    summary = "Unable to reach TMDB proxy. See the errors below.";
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
