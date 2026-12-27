export type AppMode = "cinema" | "gaming";

export type PriorityLevel = "must_watch" | "very_interested" | "wanna_see" | "maybe_later";

export interface PriorityConfig {
  id: PriorityLevel;
  label: string;
  shortLabel: string;
  rank: number; // 4 = must_watch, 3 = very_interested, 2 = wanna_see, 1 = maybe_later
  description: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  dotBg: string;
  hoverBg: string;
  activeBg: string;
}

export const PRIORITY_CONFIGS: Record<PriorityLevel, PriorityConfig> = {
  must_watch: {
    id: "must_watch",
    label: "Must Watch",
    shortLabel: "Must Watch",
    rank: 4,
    description: "Highest priority • Watch next",
    badgeBg: "bg-rose-500/[0.09] dark:bg-rose-400/[0.12]",
    badgeBorder: "ring-1 ring-inset ring-rose-500/16 dark:ring-rose-400/20",
    badgeText: "text-rose-700 dark:text-rose-300",
    dotBg: "bg-rose-500 dark:bg-rose-400",
    hoverBg: "hover:bg-rose-500/[0.15] dark:hover:bg-rose-400/[0.18]",
    activeBg: "bg-rose-500/[0.16] text-rose-800 dark:text-rose-200 ring-1 ring-inset ring-rose-500/25",
  },
  very_interested: {
    id: "very_interested",
    label: "Very Interested",
    shortLabel: "Very Interested",
    rank: 3,
    description: "Strong interest • High priority",
    badgeBg: "bg-amber-500/[0.10] dark:bg-amber-400/[0.12]",
    badgeBorder: "ring-1 ring-inset ring-amber-600/18 dark:ring-amber-400/20",
    badgeText: "text-amber-800 dark:text-amber-300",
    dotBg: "bg-amber-500 dark:bg-amber-400",
    hoverBg: "hover:bg-amber-500/[0.16] dark:hover:bg-amber-400/[0.18]",
    activeBg: "bg-amber-500/[0.18] text-amber-900 dark:text-amber-200 ring-1 ring-inset ring-amber-500/28",
  },
  wanna_see: {
    id: "wanna_see",
    label: "Wanna See",
    shortLabel: "Wanna See",
    rank: 2,
    description: "Standard watchlist item",
    badgeBg: "bg-black/[0.045] dark:bg-white/[0.07]",
    badgeBorder: "ring-1 ring-inset ring-black/[0.07] dark:ring-white/[0.10]",
    badgeText: "text-[var(--text-2)]",
    dotBg: "bg-[var(--text-3)]",
    hoverBg: "hover:bg-black/[0.08] dark:hover:bg-white/[0.12]",
    activeBg: "bg-black/[0.09] dark:bg-white/[0.14] text-[var(--text)] ring-1 ring-inset ring-black/[0.12] dark:ring-white/[0.18]",
  },
  maybe_later: {
    id: "maybe_later",
    label: "Maybe Later",
    shortLabel: "Maybe Later",
    rank: 1,
    description: "Low priority • If in the mood",
    badgeBg: "bg-sky-500/[0.09] dark:bg-sky-400/[0.12]",
    badgeBorder: "ring-1 ring-inset ring-sky-600/16 dark:ring-sky-400/20",
    badgeText: "text-sky-700 dark:text-sky-300",
    dotBg: "bg-sky-500 dark:bg-sky-400",
    hoverBg: "hover:bg-sky-500/[0.15] dark:hover:bg-sky-400/[0.18]",
    activeBg: "bg-sky-500/[0.16] text-sky-800 dark:text-sky-200 ring-1 ring-inset ring-sky-500/25",
  },
};

export const PRIORITY_ORDER: PriorityLevel[] = [
  "must_watch",
  "very_interested",
  "wanna_see",
  "maybe_later",
];

export function normalizePriority(raw?: any): PriorityLevel {
  if (raw === "must_watch") return "must_watch";
  if (raw === "very_interested" || raw === "high") return "very_interested";
  if (raw === "wanna_see" || raw === "normal") return "wanna_see";
  if (raw === "maybe_later" || raw === "maybe") return "maybe_later";
  return "wanna_see";
}

export function getPriorityConfig(priority?: PriorityLevel | string | null): PriorityConfig {
  const norm = normalizePriority(priority);
  return PRIORITY_CONFIGS[norm] || PRIORITY_CONFIGS.wanna_see;
}

export function getPriorityLabel(priority?: PriorityLevel | string | null, mode: AppMode = "cinema"): string {
  const norm = normalizePriority(priority);
  if (mode === "gaming") {
    switch (norm) {
      case "must_watch":
        return "Must Play";
      case "very_interested":
        return "Very Interested";
      case "wanna_see":
        return "Wanna Play";
      case "maybe_later":
        return "Maybe Later";
    }
  }
  return PRIORITY_CONFIGS[norm]?.label || "Wanna See";
}

export function getPriorityDescription(priority?: PriorityLevel | string | null, mode: AppMode = "cinema"): string {
  const norm = normalizePriority(priority);
  if (mode === "gaming") {
    switch (norm) {
      case "must_watch":
        return "Highest priority • Play next";
      case "very_interested":
        return "High priority • Hyped to play";
      case "wanna_see":
        return "Standard backlog item";
      case "maybe_later":
        return "Low priority • When on sale / mood";
    }
  }
  return PRIORITY_CONFIGS[norm]?.description || "Standard watchlist item";
}

export type GamePlayStatus = "backlog" | "playing" | "beaten" | "dropped";

export interface WatchlistMovie {
  id: string;
  tmdb_id: number;
  title: string;
  poster_path: string | null;
  release_year: string | null;
  media_type?: "movie" | "tv" | "game" | "anime";
  genres: string[];
  platforms: string[];
  priority?: PriorityLevel;
  watched: boolean;
  watched_date: string | null;
  watched_source?: "ott" | "theatre" | "other" | string;
  watched_platform?: string | null;
  watched_with_name?: string | null;
  watched_with_photo?: string | null;
  rating: number | null;
  created_at: string;
  metacritic?: number | null;
  play_status?: GamePlayStatus;
  hours_played?: number | null;
  playtime_hours?: number | null;
}

export interface SearchResult {
  tmdb_id: number;
  title: string;
  poster_path: string | null;
  release_year: string | null;
  media_type?: "movie" | "tv" | "game" | "anime";
  overview: string | null;
  genres: string[];
  platforms: string[];
  metacritic?: number | null;
  rating?: number | null;
  playtime_hours?: number | null;
}

export interface MovieDetailExtra {
  overview?: string | null;
  tagline?: string;
  voteAverage?: number;
  voteCount?: number;
  runtime?: string;
  cast?: string[];
  director?: string;
  trailerKey?: string;
  backdropPath?: string;
  metacritic?: number | null;
  esrbRating?: string | null;
  publishers?: string | null;
  website?: string | null;
  stores?: string[];
  playtimeHours?: number | null;
}

export interface TvEpisode {
  id: number;
  episode_number: number;
  season_number: number;
  name: string;
  overview: string | null;
  air_date: string | null;
  runtime: number | null;
  still_path: string | null;
  vote_average: number;
}

export interface TvSeason {
  id: number;
  season_number: number;
  name: string;
  overview: string | null;
  episode_count: number;
  air_date: string | null;
  poster_path: string | null;
  episodes?: TvEpisode[];
}

export interface TvSeriesDetails {
  id: number;
  name: string;
  overview: string;
  backdrop_path: string | null;
  poster_path: string | null;
  number_of_seasons: number;
  number_of_episodes: number;
  seasons: TvSeason[];
}

export type TabType = "towatch" | "watched" | "blend" | "settings";
export type SortByType = "newest" | "rating" | "release";
export type ViewMode = "detailed" | "compact" | "grid" | "cards" | "timeline";
export type WatchedViewMode = "detailed" | "compact" | "grid" | "cards" | "timeline";
export type ToWatchViewMode = "detailed" | "compact" | "grid" | "cards";
export type TimelinePeriod = "month" | "week" | "year";
export type WatchedCategory = "all" | "movies" | "series" | "anime";

export interface BlendRecord {
  id: string;
  status: "pending" | "accepted";
  memberUids: string[];
  createdBy: string;
  senderEmail: string;
  senderName: string;
  senderPhoto: string;
  recipientEmail: string;
  recipientUid: string;
  recipientName: string;
  recipientPhoto: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BlendSnapshotItem {
  id: string;
  tmdb_id: number;
  title: string;
  poster_path: string | null;
  release_year: string | null;
  media_type: "movie" | "tv" | "game" | "anime";
  priority: PriorityLevel;
  genres: string[];
  platforms: string[];
}

export interface BlendSnapshot {
  blendId: string;
  userId: string;
  items: BlendSnapshotItem[];
  watchedTmdbIds: number[];
  watchedRatings?: Record<string, number>;
  updatedAt?: unknown;
}

export interface BlendPick {
  id: string;
  blendId: string;
  tmdb_id: number;
  title: string;
  poster_path: string | null;
  release_year: string | null;
  media_type: "movie" | "tv" | "game" | "anime";
  genres: string[];
  platforms: string[];
  addedByUid: string;
  addedByName: string;
  watched: boolean;
  watchedDate?: string | null;
  note?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MovieCollection {
  id: string;
  name: string;
  description?: string;
  movie_ids: string[]; // references WatchlistMovie.id
  created_at: string;
  updated_at: string;
  is_custom?: boolean;
  cover_poster?: string | null;
}

export interface BucklistBackupData {
  version: string;
  appName?: string;
  exportedAt: string;
  watchlist: WatchlistMovie[];
  gamesWatchlist?: WatchlistMovie[];
  appMode?: AppMode;
  collections?: MovieCollection[];
  tvProgress?: Record<
    number,
    {
      watchedEpisodes: string[];
      totalEpisodes?: number;
      seasonRatings?: Record<number, number>;
      lastUpdated?: string;
    }
  >;
  preferences?: {
    toWatchViewMode?: ToWatchViewMode;
    watchedViewMode?: WatchedViewMode;
    watchedCategory?: "all" | "movies" | "series" | "anime";
    timelinePeriod?: TimelinePeriod;
  };
  stats?: {
    totalItems: number;
    toWatchCount: number;
    watchedCount: number;
    tvTrackedCount: number;
    collectionsCount?: number;
  };
}

export interface ImportValidationResult {
  valid: boolean;
  error?: string;
  data?: BucklistBackupData;
  summary?: {
    totalItems: number;
    toWatchCount: number;
    watchedCount: number;
    tvSeriesCount: number;
    tvProgressItemsCount: number;
  };
}
