import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  Bookmark,
  Search,
  X,
  Plus,
  Check,
  ChevronRight,
  Film,
  CheckCircle2,
  Trash2,
  Star,
  PlayCircle,
  SlidersHorizontal,
  Loader2,
  Tv,
  ListOrdered,
  Edit3,
  List,
  Grid2X2,
  Sparkles,
  Clapperboard,
  FileJson,
  Calendar,
  CalendarDays,
  CalendarRange,
  Clock,
  Settings,
  CheckSquare,
  Layers,
  FolderPlus,
  Flame,
  ArrowUpDown,
  Users,
  Shuffle,
} from "lucide-react";
import {
  getStoredTheme,
  saveStoredTheme,
  applyTheme,
  type AppTheme,
} from "./lib/theme";
import {
  getLocalWatchlist,
  saveLocalWatchlist,
  getLocalTvProgress,
  getSeriesSeasonRatings,
  getLocalWatchedViewMode,
  saveLocalWatchedViewMode,
  getLocalToWatchViewMode,
  saveLocalToWatchViewMode,
  getLocalTimelinePeriod,
  saveLocalTimelinePeriod,
  ViewMode,
  WatchedViewMode,
  ToWatchViewMode,
  TimelinePeriod,
  getLocalWatchedCategory,
  saveLocalWatchedCategory,
  WatchedCategory,
  TvProgressMap,
} from "./lib/storage";
import {
  searchMovies,
  getPosterUrl,
  getBackdropUrl,
  detectMediaType,
  normalizePlatformsList,
  fetchTmdbTitleDetails,
  fetchRecommendations,
} from "./lib/api";
import { EpisodeDrawer } from "./components/EpisodeDrawer";
import { StarRating } from "./components/StarRating";
import { OttBadge, getPlatformAccentTheme } from "./components/OttBadge";
import { DatePickerPopover, formatHumanDate } from "./components/DatePickerPopover";
import { WatchVenuePopover, WatchVenueType } from "./components/WatchVenuePopover";
import { SettingsView } from "./components/SettingsView";
import { BlendView } from "./components/BlendView";
import { WatchedTimelineView } from "./components/WatchedTimelineView";
import { WatchedTogetherBadge } from "./components/WatchedTogetherBadge";
import { SearchAddDrawer } from "./components/SearchAddDrawer";
import { UniversalSearchDrawer } from "./components/UniversalSearchDrawer";
import { SetPriorityModal } from "./components/SetPriorityModal";
import { SwipeableMovieCard } from "./components/SwipeableMovieCard";
import { BatchManagementBar } from "./components/BatchManagementBar";
import { PriorityBadge } from "./components/PriorityBadge";
import { FilterDrawer } from "./components/FilterDrawer";
import { SoloPickModal, type SoloPickFilter } from "./components/SoloPickModal";
import {
  type WatchlistMovie,
  type SearchResult,
  type MovieDetailExtra,
  type TabType,
  type PriorityLevel,
  type BlendSnapshotItem,
  type BlendPick,
  PRIORITY_CONFIGS,
  PRIORITY_ORDER,
  getPriorityConfig,
  getPriorityLabel,
  normalizePriority,
} from "./types";
import {
  auth,
  loginWithGoogle,
  logoutUser,
  onAuthStateChanged,
  testFirestoreConnection,
  type User,
} from "./lib/firebase";
import {
  syncUserDataOnLogin,
  pullFromCloud,
  pushToCloud,
  syncThemeToCloud,
  syncWatchlistItemToCloud,
  removeWatchlistItemFromCloud,
  syncTvProgressToCloud,
  type SyncStatus,
} from "./lib/firebaseSync";
import {
  syncMySnapshotToAllBlends,
  toggleBlendPickWatched,
  subscribeToMyBlends,
  subscribeToBlendPicks,
  getBlendPartnerInfo,
} from "./lib/firebaseBlend";
import { getBlendNicknames, BLEND_NICKNAMES_EVENT } from "./lib/blendNicknames";

function getLocalTodayString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function App() {
  const [theme, setTheme] = useState<AppTheme>(() => getStoredTheme());
  const [initialBlendId, setInitialBlendId] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const id = params.get("blend");
      return id && /^[a-zA-Z0-9_-]{1,128}$/.test(id) ? id : null;
    } catch {
      return null;
    }
  });
  const [tab, setTab] = useState<TabType>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get("blend") ? "blend" : "towatch";
    } catch {
      return "towatch";
    }
  });
  const [movies, setMovies] = useState<WatchlistMovie[]>([]);
  const [watched, setWatched] = useState<WatchlistMovie[]>([]);
  const [loading, setLoading] = useState(true);

  // Firebase Auth & Cloud Sync State
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("idle");
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const userRef = useRef<User | null>(null);
  const syncedUidRef = useRef<string | null>(null);
  userRef.current = user;

  useEffect(() => {
    applyTheme(theme);
    if (theme !== "system" || typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => {
      applyTheme("system");
    };
    mq.addEventListener?.("change", listener);
    return () => mq.removeEventListener?.("change", listener);
  }, [theme]);

  const syncItemIfSignedIn = useCallback((item: WatchlistMovie) => {
    const uid = userRef.current?.uid;
    if (!uid) return;
    setSyncStatus("syncing");
    syncWatchlistItemToCloud(uid, item)
      .then(() => {
        setSyncStatus("synced");
        setLastSyncedAt(new Date());
      })
      .catch(() => {
        setSyncStatus("error");
      });
  }, []);

  const removeItemIfSignedIn = useCallback((itemId: string) => {
    const uid = userRef.current?.uid;
    if (!uid) return;
    setSyncStatus("syncing");
    removeWatchlistItemFromCloud(uid, itemId)
      .then(() => {
        setSyncStatus("synced");
        setLastSyncedAt(new Date());
      })
      .catch(() => {
        setSyncStatus("error");
      });
  }, []);

  const handleSetTheme = useCallback((next: AppTheme) => {
    setTheme(next);
    saveStoredTheme(next);
    applyTheme(next);
    const uid = userRef.current?.uid;
    if (uid) {
      setSyncStatus("syncing");
      syncThemeToCloud(uid, next)
        .then(() => {
          setSyncStatus("synced");
          setLastSyncedAt(new Date());
        })
        .catch(() => {
          setSyncStatus("error");
        });
    }
  }, []);
  const [knownTvTmdbIds, setKnownTvTmdbIds] = useState<Set<number>>(() => new Set());

  // TV Episode Drawer State & Progress Tracking
  const [activeTvDrawerMovie, setActiveTvDrawerMovie] = useState<
    WatchlistMovie | SearchResult | null
  >(null);
  const [tvProgressMap, setTvProgressMap] = useState<TvProgressMap>({});

  // Search & Add Drawer state
  const [isSearchDrawerOpen, setIsSearchDrawerOpen] = useState(false);
  const [isUniversalSearchOpen, setIsUniversalSearchOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [addingId, setAddingId] = useState<number | null>(null);

  // Modal states
  const [watchedModalMovie, setWatchedModalMovie] = useState<WatchlistMovie | null>(null);
  const pendingTogetherWatchedRef = useRef<{ blendId: string; pickId: string } | null>(null);
  const [userRating, setUserRating] = useState<number>(5);
  const [userWatchedDate, setUserWatchedDate] = useState<string>(() =>
    getLocalTodayString()
  );
  const [userWatchedVenue, setUserWatchedVenue] = useState<WatchVenueType>("ott");
  const [userWatchedPlatform, setUserWatchedPlatform] = useState<string>("");
  const [blendPartners, setBlendPartners] = useState<{ id: string; name: string; photo: string }[]>([]);
  const [pendingBlendInviteCount, setPendingBlendInviteCount] = useState<number>(0);
  const [userWatchedWith, setUserWatchedWith] = useState<{ name: string; photo: string } | null>(null);
  const [detailMovie, setDetailMovie] = useState<WatchlistMovie | SearchResult | null>(null);
  const [genreModalOpen, setGenreModalOpen] = useState(false);
  const [detailExtraLoading, setDetailExtraLoading] = useState(false);
  const [detailExtra, setDetailExtra] = useState<MovieDetailExtra | null>(null);
  const [detailRecommendations, setDetailRecommendations] = useState<SearchResult[]>([]);
  const [detailRecsLoading, setDetailRecsLoading] = useState(false);
  const detailScrollRef = useRef<HTMLDivElement | null>(null);
  const [soloPickMovie, setSoloPickMovie] = useState<WatchlistMovie | null>(null);
  const [soloPickFilter, setSoloPickFilter] = useState<SoloPickFilter>("all");

  // Filter & Sort
  const [selectedGenre, setSelectedGenre] = useState<string | null>(null);
  const [selectedPlatform, setSelectedPlatform] = useState<string | null>(null);
  const [selectedPriorityFilter, setSelectedPriorityFilter] = useState<PriorityLevel | "all">("all");
  const [selectedFriendFilter, setSelectedFriendFilter] = useState<string | null>(null);
  const [needsRatingOnly, setNeedsRatingOnly] = useState<boolean>(false);
  const [toWatchSortBy, setToWatchSortBy] = useState<"priority" | "newest" | "release" | "title">("priority");
  const [watchedSortBy, setWatchedSortBy] = useState<"newest" | "rating" | "priority" | "release" | "title">("newest");
  const [sortBy] = useState<"newest" | "rating" | "release">("newest");
  const [toWatchViewMode, setToWatchViewMode] = useState<ToWatchViewMode>(() => {
    const saved = getLocalToWatchViewMode();
    return saved === "cards" ? "cards" : "compact";
  });
  const [watchedViewMode, setWatchedViewMode] = useState<WatchedViewMode>(() => {
    const saved = getLocalWatchedViewMode();
    return saved === "cards" ? "cards" : "timeline";
  });

  // Global keyboard shortcut for universal search (Cmd+K / Ctrl+K / slash)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsUniversalSearchOpen((prev) => !prev);
      } else if (
        e.key === "/" &&
        !["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement)?.tagName) &&
        !(e.target as HTMLElement)?.isContentEditable
      ) {
        e.preventDefault();
        setIsUniversalSearchOpen(true);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const [timelinePeriod, setTimelinePeriod] = useState<TimelinePeriod>(() =>
    getLocalTimelinePeriod()
  );
  const [watchedCategory, setWatchedCategory] = useState<WatchedCategory>(() =>
    getLocalWatchedCategory()
  );

  // Priority modal state when adding to watchlist
  const [priorityModalMovie, setPriorityModalMovie] = useState<SearchResult | WatchlistMovie | null>(null);
  const [priorityModalInitial, setPriorityModalInitial] = useState<PriorityLevel>("wanna_see");

  // Batch Multi-Select Mode State
  const [isBatchMode, setIsBatchMode] = useState(false);
  const [selectedMovieIds, setSelectedMovieIds] = useState<string[]>([]);
  const longPressTimerRef = useRef<number | null>(null);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);

  const handleLongPressStart = useCallback((id: string, touchEvent?: React.TouchEvent) => {
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    if (touchEvent && touchEvent.touches.length > 0) {
      touchStartPosRef.current = {
        x: touchEvent.touches[0].clientX,
        y: touchEvent.touches[0].clientY,
      };
    }
    longPressTimerRef.current = window.setTimeout(() => {
      setIsBatchMode(true);
      setSelectedMovieIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(50);
      }
    }, 500);
  }, []);

  const handleLongPressMove = useCallback((e: React.TouchEvent) => {
    if (touchStartPosRef.current && e.touches.length > 0) {
      const diffX = Math.abs(e.touches[0].clientX - touchStartPosRef.current.x);
      const diffY = Math.abs(e.touches[0].clientY - touchStartPosRef.current.y);
      if (diffX > 10 || diffY > 10) {
        if (longPressTimerRef.current) {
          clearTimeout(longPressTimerRef.current);
          longPressTimerRef.current = null;
        }
      }
    }
  }, []);

  const handleLongPressStop = useCallback(() => {
    touchStartPosRef.current = null;
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const handleSetToWatchViewMode = useCallback((mode: ToWatchViewMode) => {
    setToWatchViewMode(mode);
    saveLocalToWatchViewMode(mode);
  }, []);

  const handleSetWatchedViewMode = useCallback((mode: WatchedViewMode) => {
    setWatchedViewMode(mode);
    saveLocalWatchedViewMode(mode);
  }, []);

  const handleSetTimelinePeriod = useCallback((period: TimelinePeriod) => {
    setTimelinePeriod(period);
    saveLocalTimelinePeriod(period);
  }, []);

  const handleSetWatchedCategory = useCallback((cat: WatchedCategory) => {
    setWatchedCategory(cat);
    saveLocalWatchedCategory(cat);
  }, []);

  const getActiveWatchlist = useCallback(() => {
    return getLocalWatchlist();
  }, []);

  const saveActiveWatchlist = useCallback((data: WatchlistMovie[]) => {
    saveLocalWatchlist(data);
  }, []);

  // Load TV progress
  useEffect(() => {
    setTvProgressMap(getLocalTvProgress());
  }, []);

  const isItemAnime = useCallback(
    (item: WatchlistMovie | SearchResult | null | undefined): boolean => {
      if (!item) return false;
      const genres = item.genres || [];
      const hasAnimationGenre = genres.some(
        (g) =>
          g.toLowerCase().includes("animation") ||
          g.toLowerCase().includes("anime")
      );
      const platforms = item.platforms || [];
      const onCrunchyroll = platforms.some((p) =>
        p.toLowerCase().includes("crunchyroll")
      );
      const titleLower = (item.title || "").toLowerCase();
      const animeKeywords = [
        "anime",
        "naruto",
        "bleach",
        "one piece",
        "attack on titan",
        "shingeki",
        "jujutsu kaisen",
        "demon slayer",
        "kimetsu",
        "dragon ball",
        "death note",
        "my hero academia",
        "boku no hero",
        "chainsaw man",
        "hunter x hunter",
        "solo leveling",
        "fullmetal alchemist",
        "vinland saga",
        "spy x family",
        "tokyo ghoul",
        "steins;gate",
        "sword art online",
        "evangelion",
        "haikyuu",
        "frieren",
        "dandadan",
        "spirited away",
        "princess mononoke",
        "your name",
        "suzume",
        "weathering with you",
      ];
      const matchAnimeTitle = animeKeywords.some((k) => titleLower.includes(k));
      return (hasAnimationGenre && (onCrunchyroll || matchAnimeTitle)) || (hasAnimationGenre && item.media_type === "tv") || onCrunchyroll || matchAnimeTitle;
    },
    []
  );

  const isItemTv = useCallback(
    (item: WatchlistMovie | SearchResult | null | undefined): boolean => {
      if (!item) return false;
      // Strictly respect media_type
      if (item.media_type === "tv") return true;
      if (item.media_type === "movie") return false;

      // If media_type is not yet set, check known IDs only if verified
      if (knownTvTmdbIds.has(item.tmdb_id)) return true;

      // Common TV shows quick detection fallback
      const lower = (item.title || "").toLowerCase();
      if (
        lower.includes("house of the dragon") ||
        lower.includes("game of thrones") ||
        lower.includes("breaking bad") ||
        lower.includes("stranger things") ||
        lower.includes("the last of us") ||
        lower.includes("succession") ||
        lower.includes("the bear") ||
        lower.includes("shogun")
      ) {
        return true;
      }
      return false;
    },
    [knownTvTmdbIds]
  );

  const fetchAll = useCallback(async () => {
    try {
      const all = getLocalWatchlist();

      // Collect known TV IDs only from items that are verified as TV
      const tvIds = new Set<number>();
      all.forEach((m) => {
        if (m.media_type === "tv") tvIds.add(m.tmdb_id);
      });
      setKnownTvTmdbIds(tvIds);

      // Auto-detect missing media types in background
      const missingMedia = all.filter((m) => !m.media_type);
      if (missingMedia.length > 0) {
        Promise.all(
          missingMedia.map(async (item) => {
            const detected = await detectMediaType(item.tmdb_id, item.title, item.release_year);
            return { id: item.id, tmdb_id: item.tmdb_id, media_type: detected };
          })
        ).then((results) => {
          let hasNewTv = false;
          const updatedTvIds = new Set(tvIds);
          results.forEach((r) => {
            if (r.media_type === "tv") {
              updatedTvIds.add(r.tmdb_id);
              hasNewTv = true;
            }
          });

          if (hasNewTv) {
            setKnownTvTmdbIds(updatedTvIds);
          }

          // Update local state with accurately detected types
          setMovies((prev) =>
            prev.map((m) => {
              const res = results.find((r) => r.id === m.id);
              return res ? { ...m, media_type: res.media_type } : m;
            })
          );
          setWatched((prev) =>
            prev.map((m) => {
              const res = results.find((r) => r.id === m.id);
              return res ? { ...m, media_type: res.media_type } : m;
            })
          );

          // Also persist back to local storage
          const current = getLocalWatchlist();
          const updatedLocal = current.map((m) => {
            const res = results.find((r) => r.id === m.id);
            return res ? { ...m, media_type: res.media_type } : m;
          });
          saveLocalWatchlist(updatedLocal);
        });
      }

      setMovies(all.filter((m) => !m.watched));
      setWatched(
        all
          .filter((m) => m.watched)
          .sort((a, b) => (b.watched_date || "").localeCompare(a.watched_date || ""))
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Startup Firestore connectivity check & Auth readiness gate
  useEffect(() => {
    testFirestoreConnection().catch(() => {});
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        syncedUidRef.current = null;
        setSyncStatus("idle");
        return;
      }

      if (syncedUidRef.current === nextUser.uid) return;
      syncedUidRef.current = nextUser.uid;
      setSyncStatus("syncing");
      try {
        const res = await syncUserDataOnLogin(nextUser);
        setTheme(res.syncedTheme);
        setTvProgressMap(res.mergedTvProgress);
        const activeList = getLocalWatchlist();
        setMovies(activeList.filter((m) => !m.watched));
        setWatched(
          activeList
            .filter((m) => m.watched)
            .sort((a, b) => (b.watched_date || "").localeCompare(a.watched_date || ""))
        );
        setSyncStatus("synced");
        setLastSyncedAt(new Date());
      } catch (err) {
        console.error("[Firebase] Initial sync failed:", err);
        syncedUidRef.current = null;
        setSyncStatus("error");
      }
    });
    return unsubscribe;
  }, []);

  // Keep accepted Blend snapshots refreshed in the background (debounced)
  const blendSyncTimerRef = useRef<number | null>(null);
  const blendInitSkippedRef = useRef(true);
  useEffect(() => {
    if (!user) {
      blendInitSkippedRef.current = true;
      return;
    }
    if (blendInitSkippedRef.current) {
      blendInitSkippedRef.current = false;
      return;
    }
    if (blendSyncTimerRef.current) {
      window.clearTimeout(blendSyncTimerRef.current);
    }
    blendSyncTimerRef.current = window.setTimeout(() => {
      syncMySnapshotToAllBlends(user.uid, getLocalWatchlist()).catch(() => {});
    }, 1800);
    return () => {
      if (blendSyncTimerRef.current) {
        window.clearTimeout(blendSyncTimerRef.current);
      }
    };
  }, [user, movies, watched]);

  // Keep accepted Blend partners available for "Watched with" tagging
  useEffect(() => {
    if (!user) {
      setBlendPartners([]);
      setPendingBlendInviteCount(0);
      return;
    }
    let latestList: Parameters<Parameters<typeof subscribeToMyBlends>[1]>[0] = [];
    const applyPartners = (list: typeof latestList) => {
      const nicknames = getBlendNicknames(user.uid);
      const myEmail = (user.email || "").trim().toLowerCase();
      const incomingCount = list.filter(
        (b) =>
          b.status === "pending" &&
          (b.recipientEmail || "").trim().toLowerCase() === myEmail
      ).length;
      setPendingBlendInviteCount(incomingCount);

      const partners = list
        .filter((b) => b.status === "accepted")
        .map((b) => {
          const p = getBlendPartnerInfo(b, user.uid);
          const rawName = (nicknames[b.id] || p.name || "").trim();
          const niceName =
            rawName && !rawName.includes(" ") && rawName === rawName.toLowerCase()
              ? rawName.charAt(0).toUpperCase() + rawName.slice(1)
              : rawName || "Friend";
          return { id: b.id, name: niceName, photo: p.photo || "" };
        });
      setBlendPartners(partners);
    };

    const unsub = subscribeToMyBlends(
      user,
      (list) => {
        latestList = list;
        applyPartners(list);
      },
      () => {}
    );
    const onNicknamesChanged = () => applyPartners(latestList);
    window.addEventListener(BLEND_NICKNAMES_EVENT, onNicknamesChanged);
    return () => {
      unsub();
      window.removeEventListener(BLEND_NICKNAMES_EVENT, onNicknamesChanged);
    };
  }, [user?.uid, user?.email]);

  // Auto-move any Together pick marked watched by partner into my Watched tab (unrated -> red mark)
  useEffect(() => {
    if (!user || blendPartners.length === 0) return;
    const PROCESSED_KEY = "bucklist_synced_together_picks_v1";

    const readProcessed = (): Set<string> => {
      try {
        const raw = localStorage.getItem(PROCESSED_KEY);
        return new Set<string>(raw ? JSON.parse(raw) : []);
      } catch {
        return new Set<string>();
      }
    };

    const writeProcessed = (set: Set<string>) => {
      try {
        const arr = Array.from(set).slice(-500);
        localStorage.setItem(PROCESSED_KEY, JSON.stringify(arr));
      } catch {
        // ignore storage quota errors
      }
    };

    const unsubs = blendPartners.map((partner) =>
      subscribeToBlendPicks(partner.id, (picks) => {
        const watchedPicks = picks.filter((p) => p.watched);
        if (watchedPicks.length === 0) return;

        const processed = readProcessed();
        let processedDirty = false;
        let cinemaItems: WatchlistMovie[] | null = null;
        let cinemaDirty = false;
        const newlyAddedForActiveMode: WatchlistMovie[] = [];

        for (const pick of watchedPicks) {
          if ((pick.media_type as string) === "game") continue;
          const syncKey = `${partner.id}:${pick.id}:${pick.watchedDate || "1"}`;
          if (processed.has(syncKey)) continue;

          if (!cinemaItems) cinemaItems = getLocalWatchlist();
          const existingWatched = cinemaItems.find(
            (m) => m.tmdb_id === pick.tmdb_id && m.watched
          );

          processed.add(syncKey);
          processedDirty = true;

          if (existingWatched) {
            // Already watched (e.g., the user who clicked & rated it)
            continue;
          }

          const existingToWatch = cinemaItems.find(
            (m) => m.tmdb_id === pick.tmdb_id && !m.watched
          );

          const promoted: WatchlistMovie = existingToWatch
            ? {
                ...existingToWatch,
                watched: true,
                watched_date: pick.watchedDate || getLocalTodayString(),
                rating: null,
                watched_with_name: partner.name,
                watched_with_photo: partner.photo || null,
              }
            : {
                id: "wl_" + Date.now() + "_" + Math.random().toString(36).substr(2, 6),
                tmdb_id: pick.tmdb_id,
                title: pick.title,
                poster_path: pick.poster_path,
                release_year: pick.release_year,
                media_type: pick.media_type === "tv" || pick.media_type === "anime" ? pick.media_type : "movie",
                genres: pick.genres || [],
                platforms: normalizePlatformsList(pick.platforms || []),
                watched: true,
                watched_date: pick.watchedDate || getLocalTodayString(),
                watched_with_name: partner.name,
                watched_with_photo: partner.photo || null,
                rating: null,
                created_at: new Date().toISOString(),
              };

          cinemaItems = [
            promoted,
            ...cinemaItems.filter((m) => m.tmdb_id !== pick.tmdb_id),
          ];
          cinemaDirty = true;

          syncWatchlistItemToCloud(user.uid, promoted).catch(() => {});
          newlyAddedForActiveMode.push(promoted);
        }

        if (processedDirty) writeProcessed(processed);
        if (cinemaDirty && cinemaItems) saveLocalWatchlist(cinemaItems);

        if (newlyAddedForActiveMode.length > 0) {
          const addedTmdbSet = new Set(newlyAddedForActiveMode.map((m) => m.tmdb_id));
          setMovies((prev) => prev.filter((m) => !addedTmdbSet.has(m.tmdb_id)));
          setWatched((prev) => [
            ...newlyAddedForActiveMode,
            ...prev.filter((m) => !addedTmdbSet.has(m.tmdb_id)),
          ]);
        }
      })
    );

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [user?.uid, blendPartners]);

  const handleSignIn = useCallback(async () => {
    const signedIn = await loginWithGoogle();
    if (signedIn) {
      syncedUidRef.current = signedIn.uid;
      setSyncStatus("syncing");
      const res = await syncUserDataOnLogin(signedIn);
      setTheme(res.syncedTheme);
      setTvProgressMap(res.mergedTvProgress);
      fetchAll();
      setSyncStatus("synced");
      setLastSyncedAt(new Date());
    }
  }, [fetchAll]);

  const handleSignOut = useCallback(async () => {
    await logoutUser();
    syncedUidRef.current = null;
    setSyncStatus("idle");
    setLastSyncedAt(null);
  }, []);

  const handlePullCloud = useCallback(async () => {
    const current = userRef.current;
    if (!current) return;
    setSyncStatus("syncing");
    try {
      const res = await pullFromCloud(current);
      setTheme(res.theme);
      setTvProgressMap(res.tvProgress);
      fetchAll();
      setSyncStatus("synced");
      setLastSyncedAt(new Date());
    } catch (err) {
      setSyncStatus("error");
      throw err;
    }
  }, [fetchAll]);

  const handlePushCloud = useCallback(async () => {
    const current = userRef.current;
    if (!current) return;
    setSyncStatus("syncing");
    try {
      await pushToCloud(current);
      setSyncStatus("synced");
      setLastSyncedAt(new Date());
    } catch (err) {
      setSyncStatus("error");
      throw err;
    }
  }, []);

  // Fetch extra details & recommendations when detail modal opens
  useEffect(() => {
    if (!detailMovie?.tmdb_id) {
      setDetailExtra(null);
      setDetailExtraLoading(false);
      setDetailRecommendations([]);
      setDetailRecsLoading(false);
      return;
    }

    let cancelled = false;
    const tmdbId = detailMovie.tmdb_id;
    const primaryType = detailMovie.media_type === "tv" ? "tv" : "movie";
    const secondaryType = primaryType === "tv" ? "movie" : "tv";

    if (detailScrollRef.current) {
      detailScrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
    setDetailRecommendations([]);
    setDetailRecsLoading(true);

    (async () => {
      setDetailExtraLoading(true);
      try {
        let data = await fetchTmdbTitleDetails(primaryType, tmdbId);
        let resolvedType: "tv" | "movie" = primaryType;
        if (!data || (!data.overview && !data.backdrop_path)) {
          const fallbackData = await fetchTmdbTitleDetails(secondaryType, tmdbId);
          if (fallbackData) {
            data = fallbackData;
            resolvedType = secondaryType;
          }
        }

        if (cancelled) return;

        if (data) {
          const isTv = data.number_of_seasons !== undefined || resolvedType === "tv";
          resolvedType = isTv ? "tv" : "movie";
          let runtimeStr = "";
          if (isTv) {
            if (data.number_of_seasons) {
              runtimeStr = `${data.number_of_seasons} Season${data.number_of_seasons > 1 ? "s" : ""}`;
              if (data.number_of_episodes) {
                runtimeStr += ` • ${data.number_of_episodes} Ep`;
              }
            }
          } else if (data.runtime) {
            const hrs = Math.floor(data.runtime / 60);
            const mins = data.runtime % 60;
            runtimeStr = hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
          }

          const castList = (data.credits?.cast || [])
            .slice(0, 5)
            .map((c: { name: string }) => c.name);

          const directorObj = (data.credits?.crew || []).find(
            (c: { job: string }) => c.job === "Director"
          );
          const creatorObj = data.created_by?.[0];
          const directorName = directorObj?.name || creatorObj?.name;

          const videos = data.videos?.results || [];
          const trailer =
            videos.find(
              (v: { type: string; site: string }) =>
                v.type === "Trailer" && v.site === "YouTube"
            ) || videos[0];

          const storedOverview =
            detailMovie && "overview" in detailMovie ? detailMovie.overview : null;
          setDetailExtra({
            overview: data.overview || storedOverview,
            tagline: data.tagline,
            voteAverage: data.vote_average
              ? Number(data.vote_average.toFixed(1))
              : undefined,
            voteCount: data.vote_count,
            runtime: runtimeStr,
            cast: castList,
            director: directorName,
            trailerKey: trailer?.key,
            backdropPath: data.backdrop_path,
          });
        } else {
          setDetailExtra(null);
        }

        setDetailExtraLoading(false);

        const recs = await fetchRecommendations(resolvedType, tmdbId);
        if (!cancelled) {
          setDetailRecommendations(recs);
        }
      } catch (e) {
        if (!cancelled) {
          console.error("Detail fetch error:", e);
        }
      } finally {
        if (!cancelled) {
          setDetailExtraLoading(false);
          setDetailRecsLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [detailMovie]);

  const handleSelectPriorityAndAdd = useCallback(
    (priority: PriorityLevel, item: SearchResult | WatchlistMovie) => {
      const current = getActiveWatchlist();
      const existingInWatchlist = current.find((m) => m.tmdb_id === item.tmdb_id && !m.watched);
      const existingInWatched = current.find((m) => m.tmdb_id === item.tmdb_id && m.watched);

      if (existingInWatchlist) {
        const updatedMovie: WatchlistMovie = {
          ...existingInWatchlist,
          priority,
        };
        const updated = current.map((m) => (m.id === existingInWatchlist.id ? updatedMovie : m));
        saveActiveWatchlist(updated);
        setMovies((prev) => prev.map((m) => (m.id === existingInWatchlist.id ? updatedMovie : m)));
        syncItemIfSignedIn(updatedMovie);
      } else if (existingInWatched) {
        const unwatchedMovie: WatchlistMovie = {
          ...existingInWatched,
          watched: false,
          watched_date: null,
          priority,
        };
        const updated = current.map((m) => (m.id === existingInWatched.id ? unwatchedMovie : m));
        saveActiveWatchlist(updated);
        setWatched((prev) => prev.filter((m) => m.id !== existingInWatched.id));
        setMovies((prev) => [unwatchedMovie, ...prev.filter((m) => m.id !== existingInWatched.id)]);
        syncItemIfSignedIn(unwatchedMovie);
      } else {
        const newRecord: WatchlistMovie = {
          id: "wl_" + Date.now() + "_" + Math.random().toString(36).substr(2, 6),
          tmdb_id: item.tmdb_id,
          title: item.title,
          poster_path: item.poster_path,
          release_year: item.release_year,
          media_type: item.media_type || "movie",
          genres: item.genres || [],
          platforms: normalizePlatformsList(item.platforms || []),
          priority,
          watched: false,
          watched_date: null,
          rating: null,
          created_at: new Date().toISOString(),
        };
        const updated = [newRecord, ...current];
        saveActiveWatchlist(updated);
        setMovies((prev) => [newRecord, ...prev]);
        syncItemIfSignedIn(newRecord);
      }
      setPriorityModalMovie(null);
      setAddingId(null);
    },
    [getActiveWatchlist, saveActiveWatchlist, syncItemIfSignedIn]
  );

  async function handleAdd(item: SearchResult) {
    handlePromptAddToWatchlist(item);
  }

  const handlePromptAddToWatchlist = useCallback(
    (item: SearchResult | WatchlistMovie) => {
      const current = getActiveWatchlist();
      const existingInWatchlist = current.find((m) => m.tmdb_id === item.tmdb_id && !m.watched);
      if (existingInWatchlist) {
        // Re-clicking "In Watchlist" in drawer removes/undoes
        const updated = current.filter((m) => m.id !== existingInWatchlist.id);
        saveActiveWatchlist(updated);
        setMovies((prev) => prev.filter((m) => m.id !== existingInWatchlist.id));
        removeItemIfSignedIn(existingInWatchlist.id);
      } else {
        // Open priority picker modal
        setPriorityModalMovie(item);
        setPriorityModalInitial(
          normalizePriority(("priority" in item && item.priority) ? item.priority : "wanna_see")
        );
      }
    },
    [getActiveWatchlist, saveActiveWatchlist, removeItemIfSignedIn]
  );

  const handleAddToWatchlist = useCallback(
    async (item: SearchResult) => {
      handlePromptAddToWatchlist(item);
    },
    [handlePromptAddToWatchlist]
  );

  const handleToggleWatchlist = useCallback(
    async (item: SearchResult) => {
      handlePromptAddToWatchlist(item);
    },
    [handlePromptAddToWatchlist]
  );

  const handleAddFromBlend = useCallback(
    (item: BlendSnapshotItem | BlendPick) => {
      handleSelectPriorityAndAdd("wanna_see", {
        tmdb_id: item.tmdb_id,
        title: item.title,
        poster_path: item.poster_path,
        release_year: item.release_year,
        media_type: item.media_type === "tv" || item.media_type === "anime" ? item.media_type : "movie",
        overview: null,
        genres: item.genres || [],
        platforms: item.platforms || [],
      });
    },
    [handleSelectPriorityAndAdd]
  );

  const handleOpenDetailFromBlend = useCallback(
    (item: BlendSnapshotItem | BlendPick) => {
      const existing = [...movies, ...watched].find((m) => m.tmdb_id === item.tmdb_id);
      if (existing) {
        setDetailMovie(existing);
        return;
      }
      setDetailMovie({
        tmdb_id: item.tmdb_id,
        title: item.title,
        poster_path: item.poster_path,
        release_year: item.release_year,
        media_type: item.media_type === "tv" || item.media_type === "anime" ? item.media_type : "movie",
        overview: null,
        genres: item.genres || [],
        platforms: item.platforms || [],
      });
    },
    [movies, watched]
  );

  const handleOpenWatchedModal = useCallback(
    (movie: WatchlistMovie, defaultRating?: number) => {
      setWatchedModalMovie(movie);
      setUserRating(defaultRating ?? movie.rating ?? 5);
      setUserWatchedDate(movie.watched_date || getLocalTodayString());

      // Determine initial venue & platform
      const existingVenue = (movie.watched_source as WatchVenueType) || (
        movie.platforms?.some((p) => {
          const lower = p.toLowerCase();
          return lower.includes("theatre") || lower.includes("cinema") || lower.includes("imax");
        })
          ? "theatre"
          : "ott"
      );
      setUserWatchedVenue(existingVenue);
      setUserWatchedPlatform(
        movie.watched_platform ||
          (movie.platforms && movie.platforms.length > 0 ? movie.platforms[0] : "")
      );
      setUserWatchedWith(
        movie.watched_with_name
          ? { name: movie.watched_with_name, photo: movie.watched_with_photo || "" }
          : null
      );
    },
    []
  );

  const handleMarkTogetherWatched = useCallback(
    (
      pick: BlendPick,
      partnerInfo: { name: string; photo: string },
      blendId: string
    ) => {
      pendingTogetherWatchedRef.current = { blendId, pickId: pick.id };
      const current = getActiveWatchlist();
      const existing = current.find((m) => m.tmdb_id === pick.tmdb_id);

      const targetMovie: WatchlistMovie = existing
        ? {
            ...existing,
            watched_with_name: partnerInfo.name,
            watched_with_photo: partnerInfo.photo || null,
          }
        : {
            id: "wl_" + Date.now() + "_" + Math.random().toString(36).substr(2, 6),
            tmdb_id: pick.tmdb_id,
            title: pick.title,
            poster_path: pick.poster_path,
            release_year: pick.release_year,
            media_type: pick.media_type === "tv" || pick.media_type === "anime" ? pick.media_type : "movie",
            genres: pick.genres || [],
            platforms: normalizePlatformsList(pick.platforms || []),
            watched: false,
            watched_date: getLocalTodayString(),
            watched_with_name: partnerInfo.name,
            watched_with_photo: partnerInfo.photo || null,
            rating: 5,
            created_at: new Date().toISOString(),
          };

      handleOpenWatchedModal(targetMovie, existing?.rating ?? 5);
    },
    [getActiveWatchlist, handleOpenWatchedModal]
  );

  const handleToggleWatched = useCallback(
    (item: SearchResult) => {
      const current = getActiveWatchlist();
      const existingInWatched = current.find((m) => m.tmdb_id === item.tmdb_id && m.watched);
      const existingInWatchlist = current.find((m) => m.tmdb_id === item.tmdb_id && !m.watched);

      if (existingInWatched) {
        // Re-clicking "Watched" / "Mark Watched" undoes the watched task: remove from watched
        const updated = current.filter((m) => m.id !== existingInWatched.id);
        saveActiveWatchlist(updated);
        setWatched((prev) => prev.filter((m) => m.id !== existingInWatched.id));
        removeItemIfSignedIn(existingInWatched.id);
      } else if (existingInWatchlist) {
        handleOpenWatchedModal(existingInWatchlist, 5);
      } else {
        const todayDate = getLocalTodayString();
        const newRecord: WatchlistMovie = {
          id: "wl_" + Date.now() + "_" + Math.random().toString(36).substr(2, 6),
          tmdb_id: item.tmdb_id,
          title: item.title,
          poster_path: item.poster_path,
          release_year: item.release_year,
          media_type: item.media_type || "movie",
          genres: item.genres || [],
          platforms: normalizePlatformsList(item.platforms || []),
          watched: false,
          watched_date: todayDate,
          rating: 5,
          created_at: new Date().toISOString(),
        };
        handleOpenWatchedModal(newRecord, 5);
      }
    },
    [getActiveWatchlist, saveActiveWatchlist, handleOpenWatchedModal, removeItemIfSignedIn]
  );

  const handleAddToWatched = useCallback(
    (item: SearchResult) => {
      handleToggleWatched(item);
    },
    [handleToggleWatched]
  );

  async function handleSaveWatched() {
    if (!watchedModalMovie) return;
    const watchedDate = userWatchedDate || watchedModalMovie.watched_date || getLocalTodayString();

    // Prepare platform list and selected venue:
    let finalPlatform = "";
    if (userWatchedVenue === "theatre") {
      finalPlatform = "Theatre";
    } else if (userWatchedVenue === "other") {
      finalPlatform = userWatchedPlatform.trim() || "Other";
    } else {
      // OTT platform
      finalPlatform =
        userWatchedPlatform.trim() ||
        (watchedModalMovie.platforms && watchedModalMovie.platforms[0]) ||
        "OTT";
    }

    const updatedPlatforms = [finalPlatform];

    const updatedMovie: WatchlistMovie = {
      ...watchedModalMovie,
      watched: true,
      watched_date: watchedDate,
      rating: userRating,
      watched_source: userWatchedVenue,
      watched_platform: finalPlatform,
      watched_with_name: userWatchedWith?.name ?? null,
      watched_with_photo: userWatchedWith?.name ? (userWatchedWith.photo || null) : null,
      platforms: updatedPlatforms,
    };

    setMovies((prev) => prev.filter((m) => m.tmdb_id !== watchedModalMovie.tmdb_id));
    setWatched((prev) => [
      updatedMovie,
      ...prev.filter((m) => m.tmdb_id !== watchedModalMovie.tmdb_id),
    ]);
    setDetailMovie((prev) =>
      prev && prev.tmdb_id === watchedModalMovie.tmdb_id ? updatedMovie : prev
    );

    setWatchedModalMovie(null);

    const pendingTogether = pendingTogetherWatchedRef.current;
    pendingTogetherWatchedRef.current = null;

    // Save to local storage
    const current = getActiveWatchlist();
    const filtered = current.filter((m) => m.tmdb_id !== watchedModalMovie.tmdb_id);
    const updatedList = [updatedMovie, ...filtered];
    saveActiveWatchlist(updatedList);
    syncItemIfSignedIn(updatedMovie);

    if (pendingTogether) {
      try {
        await toggleBlendPickWatched(
          pendingTogether.blendId,
          pendingTogether.pickId,
          true,
          watchedDate
        );
      } catch {
        // Keep personal watched save even if blend pick sync fails transiently
      }
    }
  }

  async function handleMarkSeriesWatched(series: WatchlistMovie, rating: number = 5) {
    const todayDate = new Date().toISOString().split("T")[0];
    const updatedMovie: WatchlistMovie = {
      ...series,
      watched: true,
      watched_date: todayDate,
      rating,
    };

    setMovies((prev) => prev.filter((m) => m.id !== series.id));
    setWatched((prev) => [updatedMovie, ...prev.filter((m) => m.id !== series.id)]);
    setActiveTvDrawerMovie(null);

    const current = getActiveWatchlist();
    const updatedList = current.map((m) => (m.id === series.id ? updatedMovie : m));
    saveActiveWatchlist(updatedList);
    syncItemIfSignedIn(updatedMovie);
  }

  async function handleTvProgressUpdated(tmdbId: number, watchedCount: number, totalCount: number) {
    const localProgress = getLocalTvProgress()[tmdbId];
    setTvProgressMap((prev) => ({
      ...prev,
      [tmdbId]: {
        watchedEpisodes: localProgress?.watchedEpisodes || [],
        totalEpisodes: totalCount,
        lastUpdated: new Date().toISOString(),
      },
    }));
    const uid = userRef.current?.uid;
    if (uid) {
      syncTvProgressToCloud(uid, tmdbId, {
        watchedEpisodes: localProgress?.watchedEpisodes || [],
        totalEpisodes: totalCount,
        seasonRatings: localProgress?.seasonRatings || {},
      }).catch(() => setSyncStatus("error"));
    }

    // Auto mark series as completed when all episodes are watched
    if (totalCount > 0 && watchedCount >= totalCount) {
      const targetMovie = movies.find((m) => m.tmdb_id === tmdbId);
      if (targetMovie && !targetMovie.watched) {
        const seasonRatings = getSeriesSeasonRatings(tmdbId);
        const ratedVals = Object.values(seasonRatings).filter(
          (r): r is number => typeof r === "number" && r > 0
        );
        let finalRating = targetMovie.rating || 5;
        if (ratedVals.length > 0) {
          finalRating =
            Math.round((ratedVals.reduce((a, b) => a + b, 0) / ratedVals.length) * 2) / 2;
        }

        const todayDate = new Date().toISOString().split("T")[0];
        const updatedMovie: WatchlistMovie = {
          ...targetMovie,
          watched: true,
          watched_date: todayDate,
          rating: finalRating,
        };

        setMovies((prev) => prev.filter((m) => m.tmdb_id !== tmdbId));
        setWatched((prev) => [updatedMovie, ...prev.filter((m) => m.tmdb_id !== tmdbId)]);

        const current = getActiveWatchlist();
        const updatedList = current.map((m) => (m.tmdb_id === tmdbId ? updatedMovie : m));
        saveActiveWatchlist(updatedList);
        syncItemIfSignedIn(updatedMovie);
      }
    } else if (totalCount > 0 && watchedCount < totalCount) {
      // Revert if user unchecks an episode from 100%
      const targetWatched = watched.find((m) => m.tmdb_id === tmdbId);
      if (targetWatched && targetWatched.watched) {
        const unwatchedMovie: WatchlistMovie = {
          ...targetWatched,
          watched: false,
          watched_date: null,
        };

        setWatched((prev) => prev.filter((m) => m.tmdb_id !== tmdbId));
        setMovies((prev) => [unwatchedMovie, ...prev.filter((m) => m.tmdb_id !== tmdbId)]);

        const current = getActiveWatchlist();
        const updatedList = current.map((m) => (m.tmdb_id === tmdbId ? unwatchedMovie : m));
        saveActiveWatchlist(updatedList);
        syncItemIfSignedIn(unwatchedMovie);
      }
    }
  }

  async function handleRatingUpdated(tmdbId: number, newRating: number) {
    setMovies((prev) =>
      prev.map((m) => (m.tmdb_id === tmdbId ? { ...m, rating: newRating } : m))
    );
    setWatched((prev) =>
      prev.map((m) => (m.tmdb_id === tmdbId ? { ...m, rating: newRating } : m))
    );

    const current = getActiveWatchlist();
    const updatedList = current.map((m) =>
      m.tmdb_id === tmdbId ? { ...m, rating: newRating } : m
    );
    saveActiveWatchlist(updatedList);
    const updatedItem = updatedList.find((m) => m.tmdb_id === tmdbId);
    if (updatedItem) syncItemIfSignedIn(updatedItem);
  }

  async function handleDelete(id: string) {
    setMovies((prev) => prev.filter((m) => m.id !== id));
    setWatched((prev) => prev.filter((m) => m.id !== id));
    setSelectedMovieIds((prev) => prev.filter((selectedId) => selectedId !== id));

    const current = getActiveWatchlist();
    saveActiveWatchlist(current.filter((m) => m.id !== id));
    removeItemIfSignedIn(id);
  }

  // Batch Multi-Select Handlers
  const handleToggleSelectMovie = useCallback((id: string) => {
    setSelectedMovieIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const handleSelectAllInView = useCallback((itemIds: string[]) => {
    setSelectedMovieIds(itemIds);
  }, []);

  const handleDeselectAll = useCallback(() => {
    setSelectedMovieIds([]);
  }, []);

  const handleBatchDelete = useCallback(() => {
    if (selectedMovieIds.length === 0) return;
    const idsToDelete = new Set(selectedMovieIds);

    setMovies((prev) => prev.filter((m) => !idsToDelete.has(m.id)));
    setWatched((prev) => prev.filter((m) => !idsToDelete.has(m.id)));

    const current = getActiveWatchlist();
    const updatedList = current.filter((m) => !idsToDelete.has(m.id));
    saveActiveWatchlist(updatedList);
    selectedMovieIds.forEach((id) => removeItemIfSignedIn(id));

    setSelectedMovieIds([]);
    setIsBatchMode(false);
  }, [selectedMovieIds, getActiveWatchlist, saveActiveWatchlist, removeItemIfSignedIn]);

  const handleBatchMarkWatched = useCallback(
    (rating: number = 5) => {
      if (selectedMovieIds.length === 0) return;
      const idsToMark = new Set(selectedMovieIds);
      const today = getLocalTodayString();

      const moviesToMove = movies.filter((m) => idsToMark.has(m.id));
      const newlyWatched: WatchlistMovie[] = moviesToMove.map((m) => ({
        ...m,
        watched: true,
        rating: rating || m.rating || 5,
        watched_date: today,
      }));

      setMovies((prev) => prev.filter((m) => !idsToMark.has(m.id)));
      setWatched((prev) => [...newlyWatched, ...prev.filter((m) => !idsToMark.has(m.id))]);

      const current = getActiveWatchlist();
      const updatedList = current.map((m) => {
        if (idsToMark.has(m.id)) {
          return {
            ...m,
            watched: true,
            rating: rating || m.rating || 5,
            watched_date: today,
          };
        }
        return m;
      });
      saveActiveWatchlist(updatedList);
      newlyWatched.forEach((item) => syncItemIfSignedIn(item));

      setSelectedMovieIds([]);
      setIsBatchMode(false);
    },
    [selectedMovieIds, movies, getActiveWatchlist, saveActiveWatchlist, syncItemIfSignedIn]
  );

  const handleBatchMoveToWatchlist = useCallback(() => {
    if (selectedMovieIds.length === 0) return;
    const idsToMove = new Set(selectedMovieIds);

    const watchedToMove = watched.filter((m) => idsToMove.has(m.id));
    const newlyUnwatched: WatchlistMovie[] = watchedToMove.map((m) => ({
      ...m,
      watched: false,
      watched_date: null,
    }));

    setWatched((prev) => prev.filter((m) => !idsToMove.has(m.id)));
    setMovies((prev) => [...newlyUnwatched, ...prev.filter((m) => !idsToMove.has(m.id))]);

    const current = getActiveWatchlist();
    const updatedList = current.map((m) => {
      if (idsToMove.has(m.id)) {
        return {
          ...m,
          watched: false,
          watched_date: null,
        };
      }
      return m;
    });
    saveActiveWatchlist(updatedList);
    newlyUnwatched.forEach((item) => syncItemIfSignedIn(item));

    setSelectedMovieIds([]);
    setIsBatchMode(false);
  }, [selectedMovieIds, watched, getActiveWatchlist, saveActiveWatchlist, syncItemIfSignedIn]);

  const handleBatchAddGenre = useCallback(
    (newGenre: string) => {
      if (selectedMovieIds.length === 0 || !newGenre) return;
      const targetIds = new Set(selectedMovieIds);

      const updateItemGenres = (item: WatchlistMovie) => {
        if (!targetIds.has(item.id)) return item;
        const currentGenres = item.genres || [];
        if (currentGenres.includes(newGenre)) return item;
        return { ...item, genres: [...currentGenres, newGenre] };
      };

      setMovies((prev) => prev.map(updateItemGenres));
      setWatched((prev) => prev.map(updateItemGenres));

      const current = getActiveWatchlist();
      const updatedList = current.map(updateItemGenres);
      saveActiveWatchlist(updatedList);
      updatedList.filter((m) => targetIds.has(m.id)).forEach((item) => syncItemIfSignedIn(item));
    },
    [selectedMovieIds, getActiveWatchlist, saveActiveWatchlist, syncItemIfSignedIn]
  );

  const handleUpdatePriority = useCallback(
    (movieOrId: WatchlistMovie | string, newPriority: PriorityLevel) => {
      const movieId = typeof movieOrId === "string" ? movieOrId : movieOrId.id;

      setMovies((prev) =>
        prev.map((m) => (m.id === movieId ? { ...m, priority: newPriority } : m))
      );
      setWatched((prev) =>
        prev.map((m) => (m.id === movieId ? { ...m, priority: newPriority } : m))
      );
      if (detailMovie && "id" in detailMovie && detailMovie.id === movieId) {
        setDetailMovie((prev) => (prev ? { ...prev, priority: newPriority } : null));
      }

      const current = getActiveWatchlist();
      const updatedList = current.map((m) =>
        m.id === movieId ? { ...m, priority: newPriority } : m
      );
      saveActiveWatchlist(updatedList);
      const updatedItem = updatedList.find((m) => m.id === movieId);
      if (updatedItem) syncItemIfSignedIn(updatedItem);
    },
    [detailMovie, getActiveWatchlist, saveActiveWatchlist, syncItemIfSignedIn]
  );

  const handleBatchSetPriority = useCallback(
    (priority: PriorityLevel) => {
      if (selectedMovieIds.length === 0) return;
      const targetIds = new Set(selectedMovieIds);

      setMovies((prev) =>
        prev.map((m) => (targetIds.has(m.id) ? { ...m, priority } : m))
      );
      setWatched((prev) =>
        prev.map((m) => (targetIds.has(m.id) ? { ...m, priority } : m))
      );

      const current = getActiveWatchlist();
      const updatedList = current.map((m) =>
        targetIds.has(m.id) ? { ...m, priority } : m
      );
      saveActiveWatchlist(updatedList);
      updatedList.filter((m) => targetIds.has(m.id)).forEach((item) => syncItemIfSignedIn(item));

      setSelectedMovieIds([]);
      setIsBatchMode(false);
    },
    [selectedMovieIds, getActiveWatchlist, saveActiveWatchlist, syncItemIfSignedIn]
  );

  const handleMoveToWatchlist = useCallback(
    (item: WatchlistMovie) => {
      const unwatchedMovie: WatchlistMovie = {
        ...item,
        watched: false,
        watched_date: null,
        priority: normalizePriority(item.priority),
      };
      setWatched((prev) => prev.filter((m) => m.id !== item.id));
      setMovies((prev) => [unwatchedMovie, ...prev.filter((m) => m.id !== item.id)]);

      const current = getActiveWatchlist();
      const updatedList = current.map((m) => (m.id === item.id ? unwatchedMovie : m));
      saveActiveWatchlist(updatedList);
      syncItemIfSignedIn(unwatchedMovie);
    },
    [getActiveWatchlist, saveActiveWatchlist, syncItemIfSignedIn]
  );

  const handleUpdateWatchedDate = useCallback(
    (item: WatchlistMovie, newDate: string) => {
      const updatedMovie: WatchlistMovie = {
        ...item,
        watched_date: newDate,
      };
      setWatched((prev) => prev.map((m) => (m.id === item.id ? updatedMovie : m)));
      const current = getActiveWatchlist();
      const updatedList = current.map((m) => (m.id === item.id ? updatedMovie : m));
      saveActiveWatchlist(updatedList);
      syncItemIfSignedIn(updatedMovie);
    },
    [getActiveWatchlist, saveActiveWatchlist, syncItemIfSignedIn]
  );

  const existingTmdbIds = useMemo(
    () => new Set<number>([...movies.map((m) => m.tmdb_id), ...watched.map((m) => m.tmdb_id)]),
    [movies, watched]
  );

  const existingWatchlistIds = useMemo(
    () => new Set<number>(movies.map((m) => m.tmdb_id)),
    [movies]
  );

  const existingWatchedIds = useMemo(
    () => new Set<number>(watched.map((m) => m.tmdb_id)),
    [watched]
  );

  const allGenres = useMemo(() => {
    const set = new Set<string>();
    [...movies, ...watched].forEach((m) => (m.genres || []).forEach((g) => set.add(g)));
    return Array.from(set).sort();
  }, [movies, watched]);

  const allPlatforms = useMemo(() => {
    const set = new Set<string>();
    [...movies, ...watched].forEach((m) => (m.platforms || []).forEach((p) => set.add(p)));
    return Array.from(set).sort();
  }, [movies, watched]);

  const priorityCounts = useMemo(() => {
    let mustWatch = 0;
    let veryInterested = 0;
    let wannaSee = 0;
    let maybeLater = 0;

    let baseList = movies;
    if (selectedGenre) baseList = baseList.filter((m) => (m.genres || []).includes(selectedGenre));
    if (selectedPlatform) baseList = baseList.filter((m) => (m.platforms || []).includes(selectedPlatform));

    baseList.forEach((m) => {
      const p = normalizePriority(m.priority);
      if (p === "must_watch") mustWatch++;
      else if (p === "very_interested") veryInterested++;
      else if (p === "maybe_later") maybeLater++;
      else wannaSee++;
    });

    return {
      all: baseList.length,
      must_watch: mustWatch,
      very_interested: veryInterested,
      wanna_see: wannaSee,
      maybe_later: maybeLater,
    };
  }, [movies, selectedGenre, selectedPlatform]);

  const processList = useCallback(
    (list: WatchlistMovie[], isWatchlistTab: boolean = false) => {
      let filtered = list;
      if (selectedGenre) filtered = filtered.filter((m) => (m.genres || []).includes(selectedGenre));
      if (selectedPlatform) filtered = filtered.filter((m) => (m.platforms || []).includes(selectedPlatform));
      if (isWatchlistTab && selectedPriorityFilter !== "all") {
        filtered = filtered.filter((m) => normalizePriority(m.priority) === selectedPriorityFilter);
      }
      if (!isWatchlistTab && selectedFriendFilter) {
        filtered = filtered.filter(
          (m) => (m.watched_with_name || "").trim().toLowerCase() === selectedFriendFilter
        );
      }
      if (!isWatchlistTab && needsRatingOnly) {
        filtered = filtered.filter((m) => !m.rating);
      }

      const PRIORITY_RANK: Record<PriorityLevel, number> = {
        must_watch: 4,
        very_interested: 3,
        wanna_see: 2,
        maybe_later: 1,
      };

      return [...filtered].sort((a, b) => {
        if (isWatchlistTab) {
          if (toWatchSortBy === "priority") {
            const rankA = PRIORITY_RANK[normalizePriority(a.priority)] || 2;
            const rankB = PRIORITY_RANK[normalizePriority(b.priority)] || 2;
            if (rankB !== rankA) return rankB - rankA;
            return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
          }
          if (toWatchSortBy === "release") return (b.release_year || "").localeCompare(a.release_year || "");
          if (toWatchSortBy === "title") return (a.title || "").localeCompare(b.title || "");
          return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
        }

        if (watchedSortBy === "rating") {
          const ratingA = a.rating ?? -1;
          const ratingB = b.rating ?? -1;
          if (ratingB !== ratingA) return ratingB - ratingA;
          const dateA = a.watched_date ? new Date(a.watched_date).getTime() : new Date(a.created_at || 0).getTime();
          const dateB = b.watched_date ? new Date(b.watched_date).getTime() : new Date(b.created_at || 0).getTime();
          return dateB - dateA;
        }
        if (watchedSortBy === "priority") {
          const rankA = PRIORITY_RANK[normalizePriority(a.priority)] || 2;
          const rankB = PRIORITY_RANK[normalizePriority(b.priority)] || 2;
          if (rankB !== rankA) return rankB - rankA;
          const dateA = a.watched_date ? new Date(a.watched_date).getTime() : new Date(a.created_at || 0).getTime();
          const dateB = b.watched_date ? new Date(b.watched_date).getTime() : new Date(b.created_at || 0).getTime();
          return dateB - dateA;
        }
        if (watchedSortBy === "release") return (b.release_year || "").localeCompare(a.release_year || "");
        if (watchedSortBy === "title") return (a.title || "").localeCompare(b.title || "");

        const dateA = a.watched_date ? new Date(a.watched_date).getTime() : new Date(a.created_at || 0).getTime();
        const dateB = b.watched_date ? new Date(b.watched_date).getTime() : new Date(b.created_at || 0).getTime();
        return dateB - dateA;
      });
    },
    [selectedGenre, selectedPlatform, selectedPriorityFilter, selectedFriendFilter, needsRatingOnly, toWatchSortBy, watchedSortBy]
  );

  const displayMovies = useMemo(() => processList(movies, true), [movies, processList]);

  // Grouped by priority in vertical order: Must Watch -> Very Interested -> Wanna See -> Maybe Later
  const toWatchGroupedByPriority = useMemo(() => {
    if (selectedPriorityFilter !== "all") {
      const config = PRIORITY_CONFIGS[selectedPriorityFilter as PriorityLevel] || PRIORITY_CONFIGS.wanna_see;
      return [
        {
          level: selectedPriorityFilter as PriorityLevel,
          config,
          items: displayMovies,
        },
      ];
    }

    return PRIORITY_ORDER.map((level) => {
      const items = displayMovies.filter((m) => normalizePriority(m.priority) === level);
      return {
        level,
        config: PRIORITY_CONFIGS[level],
        items,
      };
    }).filter((group) => group.items.length > 0);
  }, [displayMovies, selectedPriorityFilter]);

  const soloPickPoolCounts = useMemo(() => {
    let mustWatch = 0;
    let movieCount = 0;
    let tvCount = 0;
    for (const item of displayMovies) {
      if (normalizePriority(item.priority) === "must_watch") mustWatch += 1;
      if (isItemTv(item)) tvCount += 1;
      else movieCount += 1;
    }
    return {
      all: displayMovies.length,
      must_watch: mustWatch,
      movie: movieCount,
      tv: tvCount,
    };
  }, [displayMovies, isItemTv]);

  const pickSoloTonight = useCallback(
    (filterOverride?: SoloPickFilter) => {
      if (displayMovies.length === 0) return;
      const activeFilter = filterOverride ?? soloPickFilter;
      let pool = displayMovies;
      if (activeFilter === "must_watch") {
        pool = displayMovies.filter((m) => normalizePriority(m.priority) === "must_watch");
      } else if (activeFilter === "movie") {
        pool = displayMovies.filter((m) => !isItemTv(m));
      } else if (activeFilter === "tv") {
        pool = displayMovies.filter((m) => isItemTv(m));
      }
      if (pool.length === 0) {
        pool = displayMovies;
        setSoloPickFilter("all");
      }
      const candidates =
        pool.length > 1 && soloPickMovie
          ? pool.filter((m) => m.id !== soloPickMovie.id)
          : pool;
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      if (chosen) {
        setSoloPickMovie(chosen);
      }
    },
    [displayMovies, soloPickFilter, soloPickMovie, isItemTv]
  );

  const handleOpenSoloPick = useCallback(() => {
    setSoloPickFilter("all");
    pickSoloTonight("all");
  }, [pickSoloTonight]);
  
  const watchedFriendOptions = useMemo(() => {
    const map = new Map<string, { key: string; name: string; firstName: string; photo: string; count: number }>();
    watched.forEach((item) => {
      const rawName = (item.watched_with_name || "").trim();
      if (!rawName) return;
      const key = rawName.toLowerCase();
      const firstName = rawName.split(" ")[0] || rawName;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        if (!existing.photo && item.watched_with_photo) {
          existing.photo = item.watched_with_photo;
        }
      } else {
        map.set(key, {
          key,
          name: rawName,
          firstName,
          photo: item.watched_with_photo || "",
          count: 1,
        });
      }
    });
    return Array.from(map.values()).sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name)
    );
  }, [watched]);

  const unratedWatchedCount = useMemo(
    () => watched.filter((m) => !m.rating).length,
    [watched]
  );

  useEffect(() => {
    if (needsRatingOnly && unratedWatchedCount === 0) {
      setNeedsRatingOnly(false);
    }
  }, [needsRatingOnly, unratedWatchedCount]);

  useEffect(() => {
    if (
      selectedFriendFilter &&
      !watchedFriendOptions.some((f) => f.key === selectedFriendFilter)
    ) {
      setSelectedFriendFilter(null);
    }
  }, [selectedFriendFilter, watchedFriendOptions]);

  const processedWatchedAll = useMemo(() => processList(watched, false), [watched, processList]);

  // Watched category counts
  const watchedCounts = useMemo(() => {
    let moviesCount = 0;
    let seriesCount = 0;
    let animeCount = 0;

    processedWatchedAll.forEach((item) => {
      const isAnime = isItemAnime(item);
      const isTv = isItemTv(item);

      if (isAnime) {
        animeCount++;
      } else if (isTv) {
        seriesCount++;
      } else {
        moviesCount++;
      }
    });

    return {
      all: processedWatchedAll.length,
      movies: moviesCount,
      series: seriesCount,
      anime: animeCount,
    };
  }, [processedWatchedAll, isItemAnime, isItemTv]);

  // Final display list for watched tab based on selected category tab
  const displayWatched = useMemo(() => {
    if (watchedCategory === "all") return processedWatchedAll;
    if (watchedCategory === "anime") {
      return processedWatchedAll.filter((item) => isItemAnime(item));
    }
    if (watchedCategory === "series") {
      return processedWatchedAll.filter((item) => !isItemAnime(item) && isItemTv(item));
    }
    if (watchedCategory === "movies") {
      return processedWatchedAll.filter((item) => !isItemAnime(item) && !isItemTv(item));
    }
    return processedWatchedAll;
  }, [processedWatchedAll, watchedCategory, isItemAnime, isItemTv]);

  const isAnyModalOpen =
    isSearchDrawerOpen ||
    Boolean(activeTvDrawerMovie) ||
    Boolean(detailMovie) ||
    Boolean(watchedModalMovie) ||
    Boolean(soloPickMovie) ||
    genreModalOpen;

  const renderMovieCard = (item: WatchlistMovie) => {
    const poster = getPosterUrl(item.poster_path);
    const isTv = isItemTv(item);
    const isWatchedTab = tab === "watched";
    const progressData = tvProgressMap[item.tmdb_id];
    const watchedEpCount = progressData?.watchedEpisodes?.length || 0;
    const totalEpCount = progressData?.totalEpisodes;
    const progressPercent =
      totalEpCount && totalEpCount > 0
        ? Math.min(100, Math.round((watchedEpCount / totalEpCount) * 100))
        : watchedEpCount > 0
        ? 25
        : 0;

    const isSelected = selectedMovieIds.includes(item.id);
    const activeViewMode =
      tab === "towatch"
        ? toWatchViewMode === "cards"
          ? "cards"
          : "compact"
        : watchedViewMode === "cards"
        ? "cards"
        : "timeline";

    // Swipe actions
    const handleCardSwipeRight = () => {
      if (isWatchedTab) {
        handleOpenWatchedModal(item, item.rating || 5);
      } else {
        handleOpenWatchedModal(item, 5);
      }
    };

    const handleCardSwipeLeft = () => {
      handleDelete(item.id);
    };

    const itemPriority = normalizePriority(item.priority);
    // User request: "only show badges for must watch on the card"
    const showCardPriorityBadge = !isWatchedTab && itemPriority === "must_watch";

    const defaultFallbackPoster =
      "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 450'%3E%3Crect width='300' height='450' fill='%231c1c1e'/%3E%3Ccircle cx='150' cy='210' r='44' fill='%23f5c518' fill-opacity='0.14'/%3E%3Crect x='122' y='184' width='56' height='52' rx='8' stroke='%23f5c518' stroke-width='4' fill='none'/%3E%3Cpath d='M134 184v52M166 184v52M122 200h12M122 220h12M166 200h12M166 220h12' stroke='%23f5c518' stroke-width='3'/%3E%3C/svg%3E";

    const handleImgError = (e: React.SyntheticEvent<HTMLImageElement>) => {
      const target = e.currentTarget;
      if (!target.dataset.failed) {
        target.dataset.failed = "true";
        target.src = defaultFallbackPoster;
      }
    };

    /* OPTION 0: Card / Thumbnail-only View Mode (Only small thumbnail poster, no details text) */
    if (activeViewMode === "cards") {
      return (
        <SwipeableMovieCard
          key={item.id}
          id={`swipeable-card-${item.id}`}
          isWatched={isWatchedTab}
          disabled={isBatchMode}
          onSwipeRight={handleCardSwipeRight}
          onSwipeLeft={handleCardSwipeLeft}
          rightActionLabel={isWatchedTab ? "Rate" : "Watched"}
          leftActionLabel="Delete"
          className="h-full"
        >
          <div
            id={`movie-card-${item.id}`}
            onClick={() => {
              if (isBatchMode) {
                handleToggleSelectMovie(item.id);
              } else {
                setDetailMovie(item);
              }
            }}
            onTouchStart={(e) => handleLongPressStart(item.id, e)}
            onTouchEnd={handleLongPressStop}
            onTouchMove={handleLongPressMove}
            onTouchCancel={handleLongPressStop}
            onMouseDown={() => handleLongPressStart(item.id)}
            onMouseUp={handleLongPressStop}
            onMouseLeave={handleLongPressStop}
            className={`group relative aspect-[2/3] w-full rounded-2xl overflow-hidden bg-[var(--surface2)] border transition-all duration-200 cursor-pointer ${
              isSelected
                ? "border-[var(--brand)] ring-2 ring-[var(--brand)]/45 scale-[0.98]"
                : "border-[var(--border)] shadow-[var(--shadow-xs)] hover:shadow-[var(--shadow)] hover:border-[var(--brand-border)] hover:scale-[1.02]"
            }`}
            title={item.title}
          >
            {/* Small Thumbnail Image */}
            <img
              src={poster || defaultFallbackPoster}
              alt={item.title}
              className="w-full h-full object-cover group-hover:brightness-105 transition-all duration-300"
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={handleImgError}
            />

            {/* Subtle Gradient vignette on hover for depth */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

            {/* Batch Selection Checkbox */}
            {isBatchMode && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleSelectMovie(item.id);
                }}
                className={`absolute top-1.5 left-1.5 w-6 h-6 rounded-full flex items-center justify-center shadow-lg backdrop-blur-md transition-all cursor-pointer ${
                  isSelected
                    ? "bg-[var(--brand)] text-[var(--brand-fg)] ring-2 ring-[var(--brand)]/50"
                    : "bg-black/55 text-white/85 hover:text-white border border-white/30"
                }`}
              >
                <Check className={`w-3.5 h-3.5 ${isSelected ? "stroke-[3]" : "opacity-60"}`} />
              </button>
            )}
          </div>
        </SwipeableMovieCard>
      );
    }

    /* OPTION 2: Compact Card View Mode - Sleek, Ambient-Themed & Decluttered */
    if (activeViewMode === "compact") {
      const firstOtt = isWatchedTab
        ? (item.watched_platform || (item.platforms || [])[0])
        : (item.platforms || [])[0];

      return (
        <SwipeableMovieCard
          key={item.id}
          id={`swipeable-compact-${item.id}`}
          isWatched={isWatchedTab}
          disabled={isBatchMode}
          onSwipeRight={handleCardSwipeRight}
          onSwipeLeft={handleCardSwipeLeft}
          rightActionLabel={isWatchedTab ? "Rate" : "Watched"}
          leftActionLabel="Delete"
        >
          <div
            id={`movie-card-${item.id}`}
            onClick={() => {
              if (isBatchMode) {
                handleToggleSelectMovie(item.id);
              } else {
                setDetailMovie(item);
              }
            }}
            onTouchStart={(e) => handleLongPressStart(item.id, e)}
            onTouchEnd={handleLongPressStop}
            onTouchMove={handleLongPressMove}
            onTouchCancel={handleLongPressStop}
            onMouseDown={() => handleLongPressStart(item.id)}
            onMouseUp={handleLongPressStop}
            onMouseLeave={handleLongPressStop}
            className={`group bg-[var(--surface)] rounded-2xl p-2.5 sm:p-3 flex items-center justify-between gap-3 sm:gap-4 transition-all duration-200 cursor-pointer relative ${
              isSelected
                ? "ring-2 ring-[var(--brand)] bg-[var(--brand-soft)]"
                : "shadow-[var(--shadow-xs)] hover:shadow-[var(--shadow)] hover:bg-[var(--card-hover)]"
            }`}
          >
            {/* Left Content Area: Thumbnail + Info */}
            <div className="relative z-10 flex items-center gap-3.5 min-w-0 flex-1">
              {/* Compact Poster Thumbnail */}
              <div className="w-12 h-[68px] sm:w-[52px] sm:h-[74px] rounded-[11px] overflow-hidden bg-[var(--surface2)] shrink-0 shadow-[0_2px_8px_rgba(0,0,0,0.08)]">
                <img
                  src={poster || defaultFallbackPoster}
                  alt={item.title}
                  className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  onError={handleImgError}
                />
              </div>

              {/* Title & Refined Minimal Metadata */}
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center gap-2 min-w-0">
                  <h3
                    className="font-semibold text-[14.5px] sm:text-[15px] text-[var(--text)] truncate group-hover:text-[var(--brand-text)] transition-colors leading-snug tracking-[-0.02em]"
                    title={item.title}
                  >
                    {item.title}
                  </h3>
                  {showCardPriorityBadge && (
                    <PriorityBadge
                      priority="must_watch"
                      size="xs"
                      interactive={!isBatchMode}
                      onSelectPriority={(newP) => handleUpdatePriority(item, newP)}
                    />
                  )}
                </div>

                {/* Refined Type + Year Line */}
                <div className="flex items-center gap-2 text-[12.5px] leading-tight">
                  <span className="font-medium text-[var(--text-2)]">
                    {isItemAnime(item)
                      ? "Anime"
                      : isTv
                      ? "TV Series"
                      : "Movie"}
                  </span>

                  {item.release_year && (
                    <span className="text-[var(--text-3)] tabular-nums font-normal">
                      {item.release_year}
                    </span>
                  )}

                  {isWatchedTab && item.watched_with_name && (
                    <WatchedTogetherBadge
                      name={item.watched_with_name}
                      photo={item.watched_with_photo}
                      showLabel={false}
                      size="xs"
                    />
                  )}
                </div>

                {/* Quiet Platform & Episode Line */}
                {(firstOtt || isTv) && (
                  <div className="flex items-center gap-2 text-[11.5px] leading-tight pt-0.5 min-w-0">
                    {firstOtt && (
                      <span className="text-[var(--brand-text)] font-medium truncate max-w-[130px] sm:max-w-[160px]">
                        {firstOtt}
                      </span>
                    )}

                    {firstOtt && isTv && (
                      <span aria-hidden="true" className="text-[var(--text-3)]/50">·</span>
                    )}

                    {isTv && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveTvDrawerMovie({ ...item, media_type: "tv" });
                        }}
                        className="inline-flex items-center gap-1 text-[var(--text-3)] hover:text-[var(--brand-text)] font-medium transition-colors cursor-pointer tabular-nums shrink-0"
                        title="Track episodes"
                      >
                        <ListOrdered className="w-3 h-3 shrink-0" />
                        <span>{watchedEpCount}{totalEpCount ? `/${totalEpCount}` : ""} Ep</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right Control: Batch Checkbox or Subtle Disclosure Chevron */}
            <div className="relative z-10 flex items-center shrink-0">
              {isBatchMode ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggleSelectMovie(item.id);
                  }}
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                    isSelected
                      ? "bg-[var(--brand)] text-[var(--brand-fg)] shadow-[0_2px_8px_var(--brand-shadow)]"
                      : "bg-[var(--surface2)] text-[var(--text-3)]"
                  }`}
                >
                  <Check className={`w-3.5 h-3.5 ${isSelected ? "stroke-[3]" : "opacity-50"}`} />
                </button>
              ) : (
                <div className="flex items-center gap-2 shrink-0">
                  {isWatchedTab && !item.rating && (
                    <span
                      className="w-2 h-2 rounded-full bg-rose-500 shrink-0"
                      title="Add your rating & details"
                      aria-label="Needs rating"
                    />
                  )}
                  <ChevronRight className="w-4 h-4 text-[var(--text-3)]/45 group-hover:text-[var(--text-2)] group-hover:translate-x-0.5 transition-all shrink-0" />
                </div>
              )}
            </div>
          </div>
        </SwipeableMovieCard>
      );
    }

    /* OPTION 3: Detailed Horizontal Cards */
    return (
      <SwipeableMovieCard
        key={item.id}
        id={`swipeable-detailed-${item.id}`}
        isWatched={isWatchedTab}
        disabled={isBatchMode}
        onSwipeRight={handleCardSwipeRight}
        onSwipeLeft={handleCardSwipeLeft}
        rightActionLabel={isWatchedTab ? "Rate" : "Watched"}
        leftActionLabel="Delete"
      >
        <div
          id={`movie-card-${item.id}`}
          onClick={() => {
            if (isBatchMode) {
              handleToggleSelectMovie(item.id);
            } else {
              setDetailMovie(item);
            }
          }}
          onTouchStart={(e) => handleLongPressStart(item.id, e)}
          onTouchEnd={handleLongPressStop}
          onTouchMove={handleLongPressMove}
          onTouchCancel={handleLongPressStop}
          onMouseDown={() => handleLongPressStart(item.id)}
          onMouseUp={handleLongPressStop}
          onMouseLeave={handleLongPressStop}
          className={`group bg-[var(--surface)] rounded-2xl p-3.5 sm:p-4 flex gap-3.5 sm:gap-4 transition-all duration-200 cursor-pointer relative ${
            isSelected
              ? "ring-2 ring-[var(--brand)] bg-[var(--brand-soft)]"
              : "shadow-[var(--shadow-xs)] hover:shadow-[var(--shadow)] hover:bg-[var(--card-hover)]"
          }`}
        >
          {/* Thumbnail - Cinematic 2:3 aspect ratio with proportional width */}
          <div className="relative rounded-xl overflow-hidden bg-[var(--surface2)] shrink-0 w-24 sm:w-28 md:w-30 aspect-[2/3] self-start">
            <img
              src={poster || defaultFallbackPoster}
              alt={item.title}
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
              referrerPolicy="no-referrer"
              onError={handleImgError}
            />
          </div>

          <div className="flex-1 min-w-0 flex flex-col justify-between">
            <div>
              {/* Header: Title & Delete / Select Checkbox */}
              <div className="flex items-start justify-between gap-2">
                <h3
                  className="font-semibold text-[var(--text)] line-clamp-1 group-hover:text-[var(--brand-text)] transition-colors text-sm sm:text-[15px] tracking-[-0.015em]"
                  title={item.title}
                >
                  {item.title}
                </h3>
                {isBatchMode ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleSelectMovie(item.id);
                    }}
                    className={`w-7 h-7 rounded-full flex items-center justify-center transition-all shrink-0 cursor-pointer ${
                      isSelected
                        ? "bg-[var(--brand)] text-[var(--brand-fg)] shadow-[0_2px_8px_var(--brand-shadow)]"
                        : "bg-[var(--surface2)] text-[var(--text-3)]"
                    }`}
                  >
                    <Check className={`w-3.5 h-3.5 ${isSelected ? "stroke-[3]" : "opacity-50"}`} />
                  </button>
                ) : (
                  <button
                    id={`delete-btn-${item.id}`}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(item.id);
                    }}
                    className="p-1.5 rounded-full text-[var(--text-3)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors shrink-0 cursor-pointer"
                    title="Delete title"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Clean unboxed metadata row */}
              <div className="flex items-center gap-1.5 mt-1 flex-wrap text-xs text-[var(--text-3)]">
                {showCardPriorityBadge && (
                  <PriorityBadge
                    priority="must_watch"
                    size="xs"
                    interactive={!isBatchMode}
                    onSelectPriority={(newP) => handleUpdatePriority(item, newP)}
                  />
                )}

                <span>
                  {isItemAnime(item)
                    ? isTv ? "Anime Series" : "Anime Film"
                    : isTv
                    ? "TV Series"
                    : "Movie"}
                </span>

                {item.release_year && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{item.release_year}</span>
                  </>
                )}

                {isWatchedTab && item.watched_with_name && (
                  <WatchedTogetherBadge
                    name={item.watched_with_name}
                    photo={item.watched_with_photo}
                    size="xs"
                  />
                )}

                {isWatchedTab && item.watched_date && (
                  <span className="inline-flex items-center gap-1 h-[20px] px-2 rounded-full bg-[var(--surface2)] ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.08] text-[10.5px] font-medium text-[var(--text-2)] tabular-nums ml-auto hidden sm:inline-flex leading-none whitespace-nowrap">
                    <Calendar className="w-2.5 h-2.5 text-[var(--brand-text)] shrink-0" />
                    <span>{formatHumanDate(item.watched_date)}</span>
                  </span>
                )}
              </div>

              {/* Platforms - Top 3 max */}
              {(() => {
                const rawPlatforms = isWatchedTab
                  ? [item.watched_platform || (item.platforms && item.platforms[0])].filter(Boolean) as string[]
                  : (item.platforms || []);
                if (!rawPlatforms.length) return null;
                const displayPlatforms = rawPlatforms.slice(0, 3);
                return (
                  <div className="flex flex-wrap gap-1.5 mt-2.5">
                    {displayPlatforms.map((p) => (
                      <OttBadge key={p} platform={p} size="sm" />
                    ))}
                  </div>
                );
              })()}
            </div>

            {/* Bottom Action / Episode Tracker / Rating */}
            {!isBatchMode && (
              <div className="mt-auto pt-3">
                {!item.watched ? (
                  isTv ? (
                    <button
                      id={`track-episodes-btn-${item.id}`}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveTvDrawerMovie({ ...item, media_type: "tv" });
                      }}
                      className="w-full flex items-center justify-between gap-2 bg-[var(--surface2)]/85 hover:bg-[var(--surface3)] rounded-full text-xs font-semibold text-[var(--text)] transition-all duration-200 active:scale-[0.98] py-2 px-3.5 cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <ListOrdered className="w-3.5 h-3.5 text-[var(--brand-text)] shrink-0" />
                        <span className="truncate">Track Ep</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                        <span className="text-[11px] font-medium text-[var(--text-3)]">
                          {watchedEpCount}{totalEpCount ? `/${totalEpCount}` : ""} Ep
                        </span>
                        {progressPercent > 0 && (
                          <span
                            className={`inline-flex items-center h-[19px] text-[10px] font-semibold px-2 rounded-full leading-none ${
                              progressPercent === 100
                                ? "bg-emerald-500/[0.12] dark:bg-emerald-400/[0.14] text-emerald-700 dark:text-emerald-300"
                                : "bg-[var(--brand-soft)] text-[var(--brand-text)]"
                            }`}
                          >
                            {progressPercent}%
                          </span>
                        )}
                      </div>
                    </button>
                  ) : (
                    <button
                      id={`mark-watched-btn-${item.id}`}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenWatchedModal(item, 5);
                      }}
                      className="w-full flex items-center justify-center gap-1.5 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-200 active:scale-[0.98] shadow-[0_2px_10px_var(--brand-shadow)] py-2 px-3 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
                      <span className="whitespace-nowrap">Mark as Watched</span>
                    </button>
                  )
                ) : (
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenWatchedModal(item, item.rating || 5);
                      }}
                      className={`inline-flex items-center gap-1.5 h-[30px] hover:opacity-90 px-3 rounded-full transition-all active:scale-95 cursor-pointer ${
                        item.rating
                          ? "bg-[var(--brand-soft)]"
                          : "bg-rose-500/12 text-rose-600 dark:bg-rose-400/16 dark:text-rose-400 ring-1 ring-inset ring-rose-500/25"
                      }`}
                      title={item.rating ? "Click to edit rating & date" : "Add your rating & details"}
                    >
                      {item.rating ? (
                        <StarRating
                          value={item.rating}
                          readOnly={true}
                          size="xs"
                          allowHalf={true}
                          showValueText={true}
                        />
                      ) : (
                        <>
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" aria-hidden="true" />
                          <span className="text-[11.5px] font-semibold leading-none">Add Rating</span>
                        </>
                      )}
                    </button>

                    <div className="flex items-center gap-1.5">

                      {isTv && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveTvDrawerMovie({ ...item, media_type: "tv" });
                          }}
                          className="inline-flex items-center gap-1 h-[30px] text-[11px] text-[var(--brand-text)] bg-[var(--brand-soft)] hover:opacity-90 px-2.5 rounded-full font-medium transition-all whitespace-nowrap tabular-nums active:scale-95 cursor-pointer"
                        >
                          <Tv className="w-3 h-3 shrink-0" />
                          <span>{watchedEpCount}{totalEpCount ? `/${totalEpCount}` : ""} Ep</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenWatchedModal(item, item.rating || 5);
                        }}
                        className="inline-flex items-center gap-1 h-[30px] text-[11px] text-[var(--text-2)] hover:text-[var(--text)] bg-[var(--surface2)] hover:opacity-90 px-2.5 rounded-full transition-all shrink-0 active:scale-95 cursor-pointer"
                        title="Edit rating & date"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span className="hidden sm:inline font-medium">Edit</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </SwipeableMovieCard>
    );
  };

  return (
    <div
      id="bucklist-app"
      className="min-h-screen w-full max-w-full overflow-x-clip bg-transparent text-[var(--text)] flex flex-col items-center pb-44 sm:pb-28 transition-colors duration-200"
    >
      <div className="w-full max-w-6xl xl:max-w-7xl px-4 py-4 sm:px-6 lg:px-8 overflow-x-clip">
        {/* Apple HIG Translucent Header Bar */}
        <header id="app-header" className="flex items-center justify-between gap-2 sm:gap-4 py-2 sm:py-3 mb-4 sm:mb-5 w-full min-w-0">
          <div className="flex items-center gap-2.5 sm:gap-3 select-none min-w-0 shrink">
            <div
              id="logo-badge"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-[13px] bg-[var(--brand)] text-[var(--brand-fg)] flex items-center justify-center shadow-[0_4px_14px_var(--brand-shadow)] transition-all duration-300 shrink-0"
            >
              <Bookmark className="w-5 h-5 fill-current stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold tracking-[-0.025em] text-[var(--text)] shrink-0 whitespace-nowrap">
                Bucklist
              </h1>
            </div>
          </div>

          {/* Top Actions */}
          <div id="header-actions" className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              id="open-universal-search-btn"
              type="button"
              onClick={() => setIsUniversalSearchOpen(true)}
              className="flex items-center justify-center gap-1.5 h-10 w-10 sm:h-9 sm:w-auto sm:px-3.5 rounded-full text-xs font-medium bg-[var(--surface)] hover:bg-[var(--card-hover)] text-[var(--text)] shadow-[var(--shadow-xs)] active:scale-95 transition-all duration-150 cursor-pointer shrink-0 whitespace-nowrap"
              title="Universal Search (⌘K)"
              aria-label="Universal Search"
            >
              <Search className="w-4 h-4 shrink-0 text-[var(--brand-text)]" />
              <span className="hidden sm:inline">Search</span>
            </button>

            <button
              id="open-settings-page-btn"
              type="button"
              onClick={() => setTab(tab === "settings" ? "towatch" : "settings")}
              className={`flex items-center justify-center gap-1.5 h-10 w-10 sm:h-9 sm:w-auto sm:px-3.5 rounded-full text-xs font-medium transition-all duration-150 cursor-pointer shadow-[var(--shadow-xs)] active:scale-95 shrink-0 whitespace-nowrap ${
                tab === "settings"
                  ? "bg-[var(--brand-soft)] text-[var(--brand-text)] font-semibold"
                  : "bg-[var(--surface)] hover:bg-[var(--card-hover)] text-[var(--text-2)] hover:text-[var(--text)]"
              }`}
              title="Settings & Data Management"
              aria-label="Settings & Data Management"
            >
              <Settings className={`w-4 h-4 shrink-0 transition-transform duration-200 ${tab === "settings" ? "rotate-90" : ""}`} />
              <span className="hidden sm:inline">Settings</span>
            </button>
          </div>
        </header>

        {tab === "settings" ? (
          <SettingsView
            onDataUpdated={() => {
              fetchAll();
              setTvProgressMap(getLocalTvProgress());
            }}
            theme={theme}
            onThemeChange={handleSetTheme}
            user={user}
            authReady={authReady}
            syncStatus={syncStatus}
            lastSyncedAt={lastSyncedAt}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onPullCloud={handlePullCloud}
            onPushCloud={handlePushCloud}
          />
        ) : tab === "blend" ? (
          <BlendView
            user={user}
            authReady={authReady}
            allLocalItems={getLocalWatchlist()}
            initialBlendId={initialBlendId}
            onConsumeInitialBlendId={() => {
              setInitialBlendId(null);
              try {
                const url = new URL(window.location.href);
                if (url.searchParams.has("blend")) {
                  url.searchParams.delete("blend");
                  window.history.replaceState({}, "", url.pathname + url.search + url.hash);
                }
              } catch {
                // ignore
              }
            }}
            onSignIn={handleSignIn}
            onAddToMyWatchlist={handleAddFromBlend}
            onOpenDetail={handleOpenDetailFromBlend}
            onMarkTogetherWatched={handleMarkTogetherWatched}
          />
        ) : (
          <>
            {/* Section Header & Apple Segmented View Switcher */}
            <div className="flex items-center justify-between gap-2 mb-4 flex-nowrap overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden -mx-4 px-4 sm:mx-0 sm:px-0 py-0.5">
              <div className="flex items-center gap-2 shrink-0">
                <button
                  id="filter-toggle-btn"
                  type="button"
                  onClick={() => setShowFilters(!showFilters)}
                  className={`flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3.5 sm:px-3 rounded-full text-xs font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 active:scale-95 ${
                    showFilters || selectedGenre || selectedPlatform || (tab === "towatch" && selectedPriorityFilter !== "all")
                      ? "bg-[var(--brand-soft)] text-[var(--brand-text)] font-semibold"
                      : "bg-[var(--surface)] text-[var(--text-2)] hover:text-[var(--text)] shadow-[var(--shadow-xs)]"
                  }`}
                  title="Filter by Priority, OTT & Genre"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span>Filters</span>
                </button>

                <button
                  id="batch-mode-toggle-btn"
                  type="button"
                  onClick={() => {
                    if (isBatchMode) {
                      setIsBatchMode(false);
                      setSelectedMovieIds([]);
                    } else {
                      setIsBatchMode(true);
                    }
                  }}
                  className={`${isBatchMode ? "flex" : "hidden sm:flex"} items-center justify-center gap-1.5 min-h-[40px] min-w-[40px] sm:min-h-[34px] sm:min-w-0 px-2.5 sm:px-3 rounded-full text-xs font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 active:scale-95 ${
                    isBatchMode
                      ? "bg-[var(--brand)] text-[var(--brand-fg)] font-semibold shadow-[0_3px_10px_var(--brand-shadow)]"
                      : "bg-[var(--surface)] text-[var(--text-2)] hover:text-[var(--text)] shadow-[var(--shadow-xs)]"
                  }`}
                  title="Batch manage items"
                  aria-label="Select items"
                >
                  <CheckSquare className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Select</span>
                  {selectedMovieIds.length > 0 && (
                    <span className="text-[10px] bg-black/15 px-1.5 rounded-full font-semibold tabular-nums">
                      {selectedMovieIds.length}
                    </span>
                  )}
                </button>

                {tab === "towatch" && displayMovies.length > 0 && (
                  <button
                    id="pick-for-tonight-btn"
                    type="button"
                    onClick={handleOpenSoloPick}
                    className="flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 active:scale-95 bg-[var(--brand-soft)] text-[var(--brand-text)] hover:brightness-95"
                    title="Pick something for tonight"
                    aria-label="Pick for tonight"
                  >
                    <Shuffle className="w-3.5 h-3.5 shrink-0" />
                    <span>Pick</span>
                  </button>
                )}
              </div>

              {/* Classic Apple iOS Capsule Segmented Control */}
              <div
                id={`${tab}-view-switcher`}
                className="flex items-center gap-0.5 bg-[var(--surface2)]/90 p-1 rounded-full shrink-0"
              >
                {tab === "towatch" ? (
                  <>
                    <button
                      type="button"
                      id="view-opt-compact"
                      onClick={() => handleSetToWatchViewMode("compact")}
                      className={`flex items-center justify-center gap-1.5 min-h-[32px] sm:min-h-[28px] px-2.5 sm:px-3 rounded-full text-xs font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        toWatchViewMode !== "cards"
                          ? "bg-[var(--surface)] text-[var(--text)] font-semibold shadow-[var(--shadow-xs)]"
                          : "text-[var(--text-3)] hover:text-[var(--text)]"
                      }`}
                      title="Compact View"
                      aria-label="Compact View"
                    >
                      <List className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden sm:inline">Compact</span>
                    </button>

                    <button
                      type="button"
                      id="view-opt-cards"
                      onClick={() => handleSetToWatchViewMode("cards")}
                      className={`flex items-center justify-center gap-1.5 min-h-[32px] sm:min-h-[28px] px-2.5 sm:px-3 rounded-full text-xs font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        toWatchViewMode === "cards"
                          ? "bg-[var(--surface)] text-[var(--text)] font-semibold shadow-[var(--shadow-xs)]"
                          : "text-[var(--text-3)] hover:text-[var(--text)]"
                      }`}
                      title="Card View (Posters only)"
                      aria-label="Card View"
                    >
                      <Grid2X2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden sm:inline">Cards</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      id="view-opt-cards"
                      onClick={() => handleSetWatchedViewMode("cards")}
                      className={`flex items-center justify-center gap-1.5 min-h-[32px] sm:min-h-[28px] px-2.5 sm:px-3 rounded-full text-xs font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        watchedViewMode === "cards"
                          ? "bg-[var(--surface)] text-[var(--text)] font-semibold shadow-[var(--shadow-xs)]"
                          : "text-[var(--text-3)] hover:text-[var(--text)]"
                      }`}
                      title="Card View (Posters only)"
                      aria-label="Card View"
                    >
                      <Grid2X2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden sm:inline">Cards</span>
                    </button>

                    <button
                      type="button"
                      id="view-opt-timeline"
                      onClick={() => handleSetWatchedViewMode("timeline")}
                      className={`flex items-center justify-center gap-1.5 min-h-[32px] sm:min-h-[28px] px-2.5 sm:px-3 rounded-full text-xs font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        watchedViewMode !== "cards"
                          ? "bg-[var(--surface)] text-[var(--text)] font-semibold shadow-[var(--shadow-xs)]"
                          : "text-[var(--text-3)] hover:text-[var(--text)]"
                      }`}
                      title="Timeline View"
                      aria-label="Timeline View"
                    >
                      <CalendarDays className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden sm:inline">Timeline</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Watched Quick Filter Chips (Friends & Needs Rating) */}
            {tab === "watched" && (watchedFriendOptions.length > 0 || unratedWatchedCount > 0) && (
              <div
                id="watched-quick-filters"
                className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden -mx-4 px-4 sm:mx-0 sm:px-0 pb-0.5 mb-3.5"
              >
                <button
                  type="button"
                  id="watched-filter-all"
                  onClick={() => {
                    setSelectedFriendFilter(null);
                    setNeedsRatingOnly(false);
                  }}
                  className={`inline-flex items-center gap-1.5 h-[32px] px-3.5 rounded-full text-[12px] font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer active:scale-95 ${
                    !selectedFriendFilter && !needsRatingOnly
                      ? "bg-[var(--brand)] text-[var(--brand-fg)] shadow-[0_2px_8px_var(--brand-shadow)]"
                      : "bg-[var(--surface2)] text-[var(--text-2)] hover:text-[var(--text)]"
                  }`}
                >
                  All
                </button>

                {unratedWatchedCount > 0 && (
                  <button
                    type="button"
                    id="watched-filter-needs-rating"
                    onClick={() => setNeedsRatingOnly((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 h-[32px] px-3 rounded-full text-[12px] font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer active:scale-95 ${
                      needsRatingOnly
                        ? "bg-rose-500 text-white shadow-[0_2px_10px_rgba(244,63,94,0.35)]"
                        : "bg-rose-500/12 text-rose-600 dark:bg-rose-500/18 dark:text-rose-300 hover:bg-rose-500/20"
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        needsRatingOnly ? "bg-white" : "bg-rose-500"
                      }`}
                    />
                    <span>Needs Rating</span>
                    <span className="tabular-nums opacity-85">{unratedWatchedCount}</span>
                  </button>
                )}

                {watchedFriendOptions.map((friend) => {
                  const active = selectedFriendFilter === friend.key;
                  const initial = (friend.firstName || "?").charAt(0).toUpperCase();
                  return (
                    <button
                      key={friend.key}
                      type="button"
                      id={`watched-filter-friend-${friend.key.replace(/\s+/g, "-")}`}
                      onClick={() =>
                        setSelectedFriendFilter((prev) =>
                          prev === friend.key ? null : friend.key
                        )
                      }
                      className={`inline-flex items-center gap-1.5 h-[32px] pl-1.5 pr-3 rounded-full text-[12px] font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer active:scale-95 ${
                        active
                          ? "bg-[var(--brand)] text-[var(--brand-fg)] shadow-[0_2px_8px_var(--brand-shadow)]"
                          : "bg-[var(--surface2)] text-[var(--text-2)] hover:text-[var(--text)]"
                      }`}
                    >
                      {friend.photo ? (
                        <img
                          src={friend.photo}
                          alt={friend.name}
                          referrerPolicy="no-referrer"
                          className={`w-5 h-5 rounded-full object-cover shrink-0 ${
                            active
                              ? "ring-[1.5px] ring-black/20"
                              : "ring-[1.5px] ring-[var(--brand)]"
                          }`}
                        />
                      ) : (
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                            active
                              ? "bg-black/15 text-[var(--brand-fg)]"
                              : "bg-[var(--brand-soft)] text-[var(--brand-text)]"
                          }`}
                        >
                          {initial}
                        </span>
                      )}
                      <span>{friend.firstName}</span>
                      <span className="tabular-nums opacity-70">{friend.count}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Active Filter Reset Bar */}
            {(selectedGenre ||
              selectedPlatform ||
              (tab === "towatch" && selectedPriorityFilter !== "all") ||
              (tab === "watched" && watchedCategory !== "all")) && (
              <div id="active-filter-chips" className="flex items-center gap-1.5 flex-wrap mb-4 px-0.5 text-xs">
                {tab === "towatch" && selectedPriorityFilter !== "all" && (
                  <button
                    type="button"
                    onClick={() => setSelectedPriorityFilter("all")}
                    className="inline-flex items-center gap-1.5 h-[28px] pl-3 pr-2 rounded-full text-[11px] font-medium bg-[var(--brand-soft)] text-[var(--brand-text)] cursor-pointer transition-colors hover:opacity-90 active:scale-95"
                  >
                    <span>{getPriorityLabel(selectedPriorityFilter)}</span>
                    <X className="w-3 h-3 opacity-70" />
                  </button>
                )}
                {tab === "watched" && watchedCategory !== "all" && (
                  <button
                    type="button"
                    onClick={() => handleSetWatchedCategory("all")}
                    className="inline-flex items-center gap-1.5 h-[28px] pl-3 pr-2 rounded-full text-[11px] font-medium bg-[var(--brand-soft)] text-[var(--brand-text)] cursor-pointer transition-colors hover:opacity-90 active:scale-95"
                  >
                    <span>{watchedCategory.charAt(0).toUpperCase() + watchedCategory.slice(1)}</span>
                    <X className="w-3 h-3 opacity-70" />
                  </button>
                )}
                {selectedPlatform && (
                  <button
                    type="button"
                    onClick={() => setSelectedPlatform(null)}
                    className="inline-flex items-center gap-1.5 h-[28px] pl-3 pr-2 rounded-full text-[11px] font-medium bg-[var(--surface2)] text-[var(--text)] cursor-pointer transition-colors hover:opacity-90 active:scale-95"
                  >
                    <span>{selectedPlatform}</span>
                    <X className="w-3 h-3 opacity-60" />
                  </button>
                )}
                {selectedGenre && (
                  <button
                    type="button"
                    onClick={() => setSelectedGenre(null)}
                    className="inline-flex items-center gap-1.5 h-[28px] pl-3 pr-2 rounded-full text-[11px] font-medium bg-[var(--surface2)] text-[var(--text)] cursor-pointer transition-colors hover:opacity-90 active:scale-95"
                  >
                    <span>{selectedGenre}</span>
                    <X className="w-3 h-3 opacity-60" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedGenre(null);
                    setSelectedPlatform(null);
                    setSelectedPriorityFilter("all");
                    setSelectedFriendFilter(null);
                    setNeedsRatingOnly(false);
                    handleSetWatchedCategory("all");
                  }}
                  className="text-[11px] text-[var(--text-3)] hover:text-[var(--text)] font-medium ml-1 cursor-pointer px-1.5 py-1 transition-colors"
                >
                  Clear
                </button>
              </div>
            )}

            {/* Main Movie List or Timeline */}
            {loading ? (
              <div className="flex flex-col items-center justify-center py-20 gap-3 text-[var(--brand-text)]">
                <Loader2 className="w-7 h-7 animate-spin" />
                <p className="text-sm text-[var(--text-3)]">Loading your watchlist...</p>
              </div>
            ) : tab === "watched" && watchedViewMode !== "cards" ? (
              <WatchedTimelineView
                items={displayWatched}
                timelinePeriod={timelinePeriod}
                onPeriodChange={handleSetTimelinePeriod}
                onItemClick={(item) => setDetailMovie(item)}
                onRateClick={(item, rating) => handleOpenWatchedModal(item, rating)}
                onDeleteClick={handleDelete}
                onMoveToWatchlistClick={handleMoveToWatchlist}
                onUpdateWatchedDate={handleUpdateWatchedDate}
                onOpenTvDrawer={(item) => setActiveTvDrawerMovie({ ...item, media_type: "tv" })}
                tvProgressMap={tvProgressMap}
              />
            ) : (tab === "towatch" ? displayMovies : displayWatched).length === 0 ? (
              <div
                id="empty-state"
                className="w-full py-20 flex flex-col items-center justify-center text-center px-4"
              >
                <div className="w-16 h-16 rounded-[22px] brand-ambient-card flex items-center justify-center mb-4 text-[var(--brand-text)]">
                  <Film className="w-8 h-8" />
                </div>
                <h3 className="text-base font-semibold tracking-tight text-[var(--text)] mb-1">
                  {selectedGenre || selectedPlatform
                    ? "No matching titles found"
                    : tab === "towatch"
                    ? "Your watchlist is empty"
                    : watchedCategory === "movies"
                    ? "No watched movies yet"
                    : watchedCategory === "series"
                    ? "No watched series yet"
                    : watchedCategory === "anime"
                    ? "No watched anime yet"
                    : "No watched titles yet"}
                </h3>
                <p className="text-sm text-[var(--text-3)] max-w-sm mb-5 leading-relaxed">
                  {selectedGenre || selectedPlatform
                    ? "Try adjusting or resetting your active filters."
                    : tab === "towatch"
                    ? "Search for any movie or TV series to start your watchlist."
                    : "Mark a title as Watched to log your rating and date."}
                </p>

                {selectedGenre || selectedPlatform ? (
                  <button
                    id="empty-state-reset-filters-btn"
                    type="button"
                    onClick={() => {
                      setSelectedGenre(null);
                      setSelectedPlatform(null);
                    }}
                    className="px-5 py-2.5 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] font-semibold text-xs rounded-full shadow-[0_4px_14px_var(--brand-shadow)] transition-all active:scale-95 cursor-pointer"
                  >
                    Reset all filters
                  </button>
                ) : tab === "towatch" ? (
                  <button
                    id="empty-state-add-btn"
                    type="button"
                    onClick={() => setIsSearchDrawerOpen(true)}
                    className="px-5 py-2.5 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] font-semibold text-xs rounded-full shadow-[0_4px_14px_var(--brand-shadow)] transition-all active:scale-95 cursor-pointer flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span>Add your first title</span>
                  </button>
                ) : null}
              </div>
            ) : tab === "towatch" ? (
              <div id="movie-priority-sections" className="space-y-7 sm:space-y-9">
                {toWatchGroupedByPriority.map((group) => {
                  const effectiveMode = toWatchViewMode === "cards" ? "cards" : "compact";
                  const gridClass =
                    effectiveMode === "cards"
                      ? "grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 gap-2.5 sm:gap-3"
                      : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3";

                  return (
                    <section key={group.level} className="space-y-3">
                      <div className="flex items-baseline gap-2">
                        <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--text)]">
                          {getPriorityLabel(group.level)}
                        </h3>
                        <span className="text-xs font-medium text-[var(--text-3)] tabular-nums">
                          {group.items.length}
                        </span>
                      </div>

                      <div className={`grid ${gridClass}`}>
                        {group.items.map(renderMovieCard)}
                      </div>
                    </section>
                  );
                })}
              </div>
            ) : (
              <div
                id="movie-grid"
                className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 gap-2.5 sm:gap-3"
              >
                {displayWatched.map(renderMovieCard)}
              </div>
            )}
          </>
        )}

        {/* Apple Floating Glass Tab Bar or Batch Management Bar */}
        {isBatchMode ? (
          <BatchManagementBar
            selectedIds={selectedMovieIds}
            totalCount={(tab === "towatch" ? displayMovies : displayWatched).length}
            isWatchedTab={tab === "watched"}
            allGenres={allGenres}
            onSelectAll={() =>
              handleSelectAllInView(
                (tab === "towatch" ? displayMovies : displayWatched).map((m) => m.id)
              )
            }
            onDeselectAll={handleDeselectAll}
            onBatchMarkWatched={handleBatchMarkWatched}
            onBatchMoveToWatchlist={handleBatchMoveToWatchlist}
            onBatchDelete={handleBatchDelete}
            onBatchAddGenre={handleBatchAddGenre}
            onBatchSetPriority={handleBatchSetPriority}
            onExitBatchMode={() => {
              setIsBatchMode(false);
              setSelectedMovieIds([]);
            }}
          />
        ) : (
          <div id="floating-navigation" className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:bottom-6 left-0 right-0 flex justify-center px-4 z-40 pointer-events-none">
            <div className="flex items-center gap-1 apple-glass-strong border border-[var(--border)] p-1.5 rounded-full shadow-[var(--shadow-bar)] max-w-md w-full pointer-events-auto">
              <button
                id="nav-tab-towatch"
                type="button"
                onClick={() => setTab("towatch")}
                className={`flex-1 min-h-[46px] sm:min-h-[40px] flex items-center justify-center gap-1.5 py-2.5 px-2.5 sm:px-3 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap active:scale-[0.98] ${
                  tab === "towatch"
                    ? "bg-[var(--brand)] text-[var(--brand-fg)] shadow-sm"
                    : "text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--surface2)]/60"
                }`}
              >
                <Film className="w-4 h-4 shrink-0" />
                <span className="truncate tabular-nums">
                  {`To Watch (${movies.length})`}
                </span>
              </button>

              <button
                id="nav-tab-watched"
                type="button"
                onClick={() => setTab("watched")}
                className={`flex-1 min-h-[46px] sm:min-h-[40px] flex items-center justify-center gap-1.5 py-2.5 px-2 sm:px-3 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap active:scale-[0.98] ${
                  tab === "watched"
                    ? "bg-[var(--brand)] text-[var(--brand-fg)] shadow-sm"
                    : "text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--surface2)]/60"
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span className="truncate tabular-nums">
                  {`Watched (${watched.length})`}
                </span>
              </button>

              <button
                id="nav-tab-blend"
                type="button"
                aria-label={
                  pendingBlendInviteCount > 0
                    ? `Blend (${pendingBlendInviteCount} pending invite${pendingBlendInviteCount === 1 ? "" : "s"})`
                    : "Blend"
                }
                onClick={() => setTab("blend")}
                className={`relative flex-1 min-h-[46px] sm:min-h-[40px] flex items-center justify-center gap-1.5 py-2.5 px-2 sm:px-3 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap active:scale-[0.98] ${
                  tab === "blend"
                    ? "bg-[var(--brand)] text-[var(--brand-fg)] shadow-sm"
                    : "text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--surface2)]/60"
                }`}
              >
                <Users className="w-4 h-4 shrink-0" />
                <span className="truncate">Blend</span>
                {pendingBlendInviteCount > 0 && (
                  <span
                    id="nav-tab-blend-badge"
                    className="inline-flex items-center justify-center min-w-[17px] h-[17px] px-1 rounded-full bg-[#ff3b30] text-white text-[10px] font-bold tabular-nums leading-none shrink-0"
                  >
                    {pendingBlendInviteCount > 9 ? "9+" : pendingBlendInviteCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Movie & TV Details Apple Sheet */}
      {detailMovie && (() => {
        const isDetailInWatched = watched.find((m) => m.tmdb_id === detailMovie.tmdb_id);
        const isDetailInWatchlist = movies.find((m) => m.tmdb_id === detailMovie.tmdb_id);
        const detailFallback =
          "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 450'%3E%3Crect width='300' height='450' fill='%231c1c1e'/%3E%3Ccircle cx='150' cy='210' r='44' fill='%23f5c518' fill-opacity='0.14'/%3E%3C/svg%3E";

        return (
          <div
            id="detail-modal-backdrop"
            className="fixed inset-0 bg-black/45 dark:bg-black/75 backdrop-blur-md z-[70] flex flex-col justify-end sm:justify-center sm:items-center sm:p-4 md:p-6 transition-opacity duration-200"
            onClick={() => setDetailMovie(null)}
          >
            <div
              id="detail-modal"
              className="w-full max-w-xl md:max-w-2xl lg:max-w-3xl mx-auto apple-sheet border-t sm:border border-[var(--border)] rounded-t-[30px] sm:rounded-[30px] max-h-[92dvh] h-[92dvh] sm:h-auto sm:max-h-[85dvh] flex flex-col overflow-hidden relative animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-250"
              onClick={(e) => e.stopPropagation()}
            >
              <div ref={detailScrollRef} className="flex-1 overflow-y-auto overscroll-contain relative">
                {detailExtra?.backdropPath ? (
                  <div className="relative h-44 sm:h-56 w-full overflow-hidden bg-[var(--surface2)] shrink-0">
                    <img
                      src={getBackdropUrl(detailExtra.backdropPath) || ""}
                      alt={detailMovie.title}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                    <div
                      className="absolute inset-0"
                      style={{
                        background:
                          "linear-gradient(to top, var(--drawer-bg) 4%, color-mix(in srgb, var(--drawer-bg) 52%, transparent) 46%, rgba(0,0,0,0.18) 100%)",
                      }}
                    />
                  </div>
                ) : (
                  <div className="h-24 w-full brand-ambient-header shrink-0" />
                )}

                {/* Floating Drag Handle & Close Button */}
                <div className="absolute top-0 inset-x-0 pt-2.5 pb-2 px-4 flex items-center justify-between pointer-events-none z-30">
                  <div className="w-10" />
                  <div className="w-10 h-1 bg-white/60 rounded-full pointer-events-auto shadow-sm sm:hidden" />
                  <button
                    id="close-detail-modal-btn"
                    type="button"
                    onClick={() => setDetailMovie(null)}
                    className="w-9 h-9 rounded-full flex items-center justify-center bg-black/48 hover:bg-black/68 text-white backdrop-blur-md transition-colors pointer-events-auto cursor-pointer active:scale-95"
                    aria-label="Close details"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className={`px-5 sm:px-6 pb-[max(1.75rem,env(safe-area-inset-bottom))] ${detailExtra?.backdropPath ? "-mt-16 sm:-mt-20 relative z-10" : "-mt-12 relative z-10"}`}>
                  <div className="flex gap-4 items-start mb-5">
                    <img
                      src={getPosterUrl(detailMovie.poster_path) || detailFallback}
                      alt={detailMovie.title}
                      className="w-20 sm:w-26 aspect-[2/3] object-cover rounded-2xl bg-[var(--surface2)] shadow-[var(--shadow-lg)] shrink-0"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const target = e.currentTarget;
                        if (!target.dataset.failed) {
                          target.dataset.failed = "true";
                          target.src = detailFallback;
                        }
                      }}
                    />
                    <div className="flex-1 min-w-0">
                      <>
                        <div className="flex items-center gap-1.5 mb-1.5 flex-wrap text-xs text-[var(--text-3)]">
                          <span className="font-medium">
                            {isItemAnime(detailMovie)
                              ? isItemTv(detailMovie) ? "Anime Series" : "Anime Film"
                              : isItemTv(detailMovie)
                              ? "TV Series"
                              : "Movie"}
                          </span>
                          {detailMovie.release_year && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{detailMovie.release_year}</span>
                            </>
                          )}
                          {detailExtra?.runtime && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{detailExtra.runtime}</span>
                            </>
                          )}
                        </div>

                        <h2 className="text-lg sm:text-2xl font-bold tracking-[-0.025em] text-[var(--text)] leading-tight">
                          {detailMovie.title}
                        </h2>

                        <div className="flex items-center gap-2 mt-1.5 flex-wrap tabular-nums">
                          {detailExtra?.voteAverage && detailExtra.voteAverage > 0 && (
                            <div className="flex items-center gap-1.5">
                              <Star className="w-4 h-4 text-[var(--brand)] fill-[var(--brand)]" />
                              <span className="text-xs font-semibold text-[var(--brand-text)]">
                                {detailExtra.voteAverage} / 10
                              </span>
                              {detailExtra.voteCount && (
                                <span className="text-xs text-[var(--text-3)]">
                                  ({detailExtra.voteCount.toLocaleString()} votes)
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {isDetailInWatched ? (
                          <div className="flex items-center gap-2 mt-3 flex-wrap">
                            <div className="inline-flex items-center gap-1.5 h-[26px] px-2.5 rounded-full bg-emerald-500/[0.13] dark:bg-emerald-400/[0.18] ring-1 ring-inset ring-emerald-600/20 dark:ring-emerald-400/25 text-emerald-700 dark:text-emerald-200 text-xs font-semibold leading-none">
                              <Check className="w-3.5 h-3.5 shrink-0" />
                              <span className="tabular-nums">
                                Watched {isDetailInWatched.rating ? `· ${isDetailInWatched.rating}★` : ""}
                              </span>
                            </div>
                            {isDetailInWatched.watched_date && (
                              <span className="inline-flex items-center gap-1 h-[26px] px-2.5 rounded-full bg-[var(--surface2)] ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.08] text-[var(--text-2)] text-xs font-medium tabular-nums leading-none">
                                <Calendar className="w-3 h-3 text-[var(--brand-text)] shrink-0" />
                                <span>{formatHumanDate(isDetailInWatched.watched_date, { short: false })}</span>
                              </span>
                            )}
                            {isDetailInWatched.watched_with_name ? (
                              <button
                                type="button"
                                onClick={() => handleOpenWatchedModal(isDetailInWatched, isDetailInWatched.rating || 5)}
                                className="cursor-pointer transition-transform active:scale-95"
                                title="Change who you watched with"
                              >
                                <WatchedTogetherBadge
                                  name={isDetailInWatched.watched_with_name}
                                  photo={isDetailInWatched.watched_with_photo}
                                  size="sm"
                                />
                              </button>
                            ) : blendPartners.length > 0 ? (
                              <button
                                type="button"
                                onClick={() => handleOpenWatchedModal(isDetailInWatched, isDetailInWatched.rating || 5)}
                                className="inline-flex items-center gap-1 h-[26px] text-xs font-medium text-[var(--text-2)] bg-[var(--surface2)]/70 hover:bg-[var(--surface2)] px-2.5 rounded-full transition-colors cursor-pointer leading-none"
                                title="Mark as watched together"
                              >
                                <Users className="w-3 h-3 shrink-0" />
                                <span>With?</span>
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => handleOpenWatchedModal(isDetailInWatched, isDetailInWatched.rating || 5)}
                              className={`inline-flex items-center gap-1.5 h-[26px] text-xs font-semibold hover:brightness-95 px-2.5 rounded-full transition-all cursor-pointer leading-none ${
                                isDetailInWatched.rating
                                  ? "text-[var(--brand-text)] bg-[var(--brand-soft)]"
                                  : "bg-rose-500/14 text-rose-600 dark:bg-rose-400/18 dark:text-rose-400 ring-1 ring-inset ring-rose-500/25"
                              }`}
                            >
                              {!isDetailInWatched.rating && (
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" aria-hidden="true" />
                              )}
                              <Edit3 className="w-3 h-3" />
                              <span>{isDetailInWatched.rating ? "Edit Rating" : "Add Details"}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveToWatchlist(isDetailInWatched)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-2)] bg-[var(--surface2)]/70 hover:bg-[var(--surface2)] px-2.5 py-1 rounded-full transition-colors cursor-pointer"
                              title="Move back to To Watch"
                            >
                              <Bookmark className="w-3 h-3" />
                              <span>Undo Watched</span>
                            </button>
                          </div>
                        ) : isDetailInWatchlist ? (
                          <div className="mt-3 flex items-center gap-2 flex-wrap">
                            {!isItemTv(detailMovie) && (
                              <button
                                type="button"
                                onClick={() => handleOpenWatchedModal(isDetailInWatchlist, 5)}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] font-semibold text-xs transition-all shadow-[0_3px_12px_var(--brand-shadow)] active:scale-95 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                <span>Mark as Watched</span>
                              </button>
                            )}
                            <PriorityBadge
                              priority={isDetailInWatchlist.priority || "wanna_see"}
                              size="md"
                              interactive={true}
                              showDropdownArrow={true}
                              onSelectPriority={(lvl) => handleUpdatePriority(isDetailInWatchlist, lvl)}
                              className="rounded-full"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                handleDelete(isDetailInWatchlist.id);
                                setDetailMovie(null);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--surface2)]/70 hover:bg-rose-500/15 text-[var(--text-2)] hover:text-rose-500 text-xs font-medium transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          </div>
                        ) : (
                          <div className="mt-3 flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={async () => {
                                const itemAsSearch: SearchResult = {
                                  tmdb_id: detailMovie.tmdb_id,
                                  title: detailMovie.title,
                                  poster_path: detailMovie.poster_path,
                                  release_year: detailMovie.release_year,
                                  media_type: isItemTv(detailMovie) ? "tv" : "movie",
                                  genres: detailMovie.genres || [],
                                  platforms: detailMovie.platforms || [],
                                  overview: "overview" in detailMovie ? detailMovie.overview : detailExtra?.overview || "",
                                };
                                await handleToggleWatchlist(itemAsSearch);
                              }}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] font-semibold text-xs transition-all shadow-[0_3px_12px_var(--brand-shadow)] cursor-pointer active:scale-95"
                            >
                              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                              <span>To Watch</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const itemAsSearch: SearchResult = {
                                  tmdb_id: detailMovie.tmdb_id,
                                  title: detailMovie.title,
                                  poster_path: detailMovie.poster_path,
                                  release_year: detailMovie.release_year,
                                  media_type: isItemTv(detailMovie) ? "tv" : "movie",
                                  genres: detailMovie.genres || [],
                                  platforms: detailMovie.platforms || [],
                                  overview: "overview" in detailMovie ? detailMovie.overview : detailExtra?.overview || "",
                                };
                                handleToggleWatched(itemAsSearch);
                              }}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--surface2)]/80 hover:bg-[var(--surface2)] text-[var(--text)] text-xs font-semibold transition-all cursor-pointer active:scale-95"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              <span>Mark Watched</span>
                            </button>
                          </div>
                        )}
                      </>

                      {isItemTv(detailMovie) && (
                        <button
                          id="detail-open-episode-drawer-btn"
                          type="button"
                          onClick={() => {
                            const target = { ...detailMovie, media_type: "tv" as const };
                            setDetailMovie(null);
                            setActiveTvDrawerMovie(target);
                          }}
                          className="mt-2.5 inline-flex items-center gap-2 h-[34px] px-4 rounded-full bg-[var(--brand-soft)] hover:brightness-95 text-[var(--brand-text)] text-xs font-semibold transition-all active:scale-95 cursor-pointer"
                        >
                          <Tv className="w-3.5 h-3.5" />
                          <span>Track Seasons & Episodes</span>
                        </button>
                      )}
                    </div>
                  </div>

                {detailExtraLoading ? (
                  <div className="flex items-center justify-center py-10 text-[var(--brand-text)] gap-2">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span className="text-xs text-[var(--text-3)]">Loading details...</span>
                  </div>
                ) : (
                  <div className="space-y-5 pr-1 pb-6">
                    {detailExtra?.tagline && (
                      <p className="text-sm text-[var(--text-2)] italic leading-relaxed">
                        “{detailExtra.tagline}”
                      </p>
                    )}

                    <div>
                      <h4 className="text-xs font-semibold text-[var(--text-3)] mb-1.5">
                        Synopsis
                      </h4>
                      <p className="text-sm text-[var(--text-2)] leading-relaxed">
                        {detailExtra?.overview ||
                          (detailMovie && "overview" in detailMovie ? detailMovie.overview : null) ||
                          "No synopsis available for this title."}
                      </p>
                    </div>

                    {(detailExtra?.director || (detailExtra?.cast && detailExtra.cast.length > 0)) && (
                      <div className="space-y-3 pt-1">
                        {detailExtra.director && (
                          <div>
                            <h4 className="text-xs font-semibold text-[var(--text-3)] mb-1">
                              Director / Creator
                            </h4>
                            <p className="text-sm text-[var(--text)] font-medium">{detailExtra.director}</p>
                          </div>
                        )}

                        {detailExtra.cast && detailExtra.cast.length > 0 && (
                          <div>
                            <h4 className="text-xs font-semibold text-[var(--text-3)] mb-1">
                              Cast
                            </h4>
                            <p className="text-sm text-[var(--text-2)] leading-relaxed">
                              {detailExtra.cast.join(" · ")}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {detailMovie.genres && detailMovie.genres.length > 0 && (
                      <div className="pt-1">
                        <h4 className="text-xs font-semibold text-[var(--text-3)] mb-1">
                          Genres
                        </h4>
                        <p className="text-sm text-[var(--text-2)]">
                          {detailMovie.genres.join(" · ")}
                        </p>
                      </div>
                    )}

                    {detailMovie.platforms && detailMovie.platforms.length > 0 && (
                      <div className="pt-1">
                        <h4 className="text-xs font-semibold text-[var(--brand-text)] mb-2 flex items-center gap-1.5">
                          <Tv className="w-3.5 h-3.5" />
                          <span>Available to Stream On</span>
                        </h4>
                        <div className="flex flex-wrap gap-2">
                          {detailMovie.platforms.map((p) => (
                            <OttBadge key={p} platform={p} size="md" />
                          ))}
                        </div>
                      </div>
                    )}

                    {detailExtra?.trailerKey && (
                      <div className="pt-2">
                        <a
                          id="watch-trailer-btn"
                          href={`https://www.youtube.com/watch?v=${detailExtra.trailerKey}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 h-[42px] px-4 rounded-full bg-rose-500/[0.12] hover:bg-rose-500/[0.18] text-rose-600 dark:text-rose-400 text-xs font-semibold transition-colors w-full justify-center"
                        >
                          <PlayCircle className="w-4 h-4" />
                          <span>Watch Official Trailer on YouTube</span>
                        </a>
                      </div>
                    )}

                    {(detailRecsLoading || detailRecommendations.length > 0) && (
                      <div className="pt-3 border-t border-[var(--border)]/60">
                        <h4 className="text-xs font-semibold text-[var(--text-3)] mb-2.5">
                          More Like This
                        </h4>
                        {detailRecsLoading ? (
                          <div className="flex gap-2.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden -mx-5 sm:-mx-6 px-5 sm:px-6">
                            {Array.from({ length: 5 }).map((_, idx) => (
                              <div
                                key={idx}
                                className="w-24 sm:w-28 shrink-0 space-y-1.5 animate-pulse"
                              >
                                <div className="w-full aspect-[2/3] rounded-xl bg-[var(--surface2)]" />
                                <div className="h-3 w-4/5 rounded bg-[var(--surface2)]" />
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div
                            id="detail-more-like-this-row"
                            className="flex gap-2.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden -mx-5 sm:-mx-6 px-5 sm:px-6 pb-1"
                          >
                            {detailRecommendations.map((rec) => {
                              const recInWatched = watched.some((m) => m.tmdb_id === rec.tmdb_id);
                              const recInWatchlist = !recInWatched && movies.some((m) => m.tmdb_id === rec.tmdb_id);
                              return (
                                <button
                                  key={`${rec.media_type}_${rec.tmdb_id}`}
                                  type="button"
                                  onClick={() => setDetailMovie(rec)}
                                  className="w-24 sm:w-28 shrink-0 text-left group cursor-pointer active:scale-[0.97] transition-transform"
                                >
                                  <div className="relative w-full aspect-[2/3] rounded-xl overflow-hidden bg-[var(--surface2)] shadow-[var(--shadow-xs)]">
                                    <img
                                      src={getPosterUrl(rec.poster_path) || detailFallback}
                                      alt={rec.title}
                                      loading="lazy"
                                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                                      referrerPolicy="no-referrer"
                                      onError={(e) => {
                                        const target = e.currentTarget;
                                        if (!target.dataset.failed) {
                                          target.dataset.failed = "true";
                                          target.src = detailFallback;
                                        }
                                      }}
                                    />
                                    {(recInWatched || recInWatchlist) && (
                                      <span
                                        className={`absolute top-1.5 right-1.5 w-5 h-5 rounded-full flex items-center justify-center shadow-sm backdrop-blur-sm ${
                                          recInWatched
                                            ? "bg-emerald-600/90 text-white"
                                            : "bg-[var(--brand)]/95 text-[var(--brand-fg)]"
                                        }`}
                                        title={recInWatched ? "Watched" : "In To Watch"}
                                      >
                                        {recInWatched ? (
                                          <Check className="w-3 h-3 stroke-[2.75]" />
                                        ) : (
                                          <Bookmark className="w-2.5 h-2.5 fill-current" />
                                        )}
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-1.5 text-[11.5px] font-semibold text-[var(--text)] leading-tight line-clamp-2">
                                    {rec.title}
                                  </p>
                                  <p className="mt-0.5 text-[10.5px] text-[var(--text-3)] tabular-nums flex items-center gap-1">
                                    {rec.release_year && <span>{rec.release_year}</span>}
                                    {rec.release_year && rec.rating ? <span>·</span> : null}
                                    {rec.rating ? (
                                      <span className="inline-flex items-center gap-0.5">
                                        <Star className="w-2.5 h-2.5 text-[var(--brand)] fill-[var(--brand)]" />
                                        {rec.rating}
                                      </span>
                                    ) : null}
                                  </p>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Genre Dropdown Picker Modal */}
      {genreModalOpen && (
        <div
          id="genre-modal-backdrop"
          className="fixed inset-0 bg-black/45 dark:bg-black/75 backdrop-blur-md z-50 flex items-center justify-center p-4"
          onClick={() => setGenreModalOpen(false)}
        >
          <div
            id="genre-modal"
            className="apple-sheet border border-[var(--border)] rounded-[28px] max-w-sm w-full p-5 relative max-h-[80vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3">
              <h3 className="text-sm font-bold tracking-[-0.01em] text-[var(--text)]">Filter by Genre</h3>
              <button
                type="button"
                onClick={() => setGenreModalOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--surface2)] hover:bg-[var(--surface3)] text-[var(--text-2)] cursor-pointer transition-colors"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto rounded-2xl bg-[var(--surface)] shadow-[var(--shadow-xs)] p-1.5 space-y-0.5 flex-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedGenre(null);
                  setGenreModalOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                  selectedGenre === null
                    ? "bg-[var(--brand-soft)] text-[var(--brand-text)] font-semibold"
                    : "text-[var(--text-2)] hover:bg-[var(--surface2)]/70"
                }`}
              >
                <span>All Genres</span>
                {selectedGenre === null && <Check className="w-4 h-4 stroke-[2.5]" />}
              </button>

              {allGenres.map((g) => {
                const isSelected = selectedGenre === g;
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => {
                      setSelectedGenre(g);
                      setGenreModalOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[var(--brand-soft)] text-[var(--brand-text)] font-semibold"
                        : "text-[var(--text-2)] hover:bg-[var(--surface2)]/70"
                    }`}
                  >
                    <span>{g}</span>
                    {isSelected && <Check className="w-4 h-4 stroke-[2.5]" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TV Series Episode & Season Drawer */}
      <EpisodeDrawer
        movie={activeTvDrawerMovie}
        isOpen={Boolean(activeTvDrawerMovie)}
        onClose={() => setActiveTvDrawerMovie(null)}
        onMarkSeriesWatched={handleMarkSeriesWatched}
        onProgressUpdated={handleTvProgressUpdated}
        onRatingUpdated={handleRatingUpdated}
      />

      {/* Solo Pick for Tonight Sheet */}
      <SoloPickModal
        pickedMovie={soloPickMovie}
        onClose={() => setSoloPickMovie(null)}
        onOpenDetail={(movie) => setDetailMovie(movie)}
        onPickAnother={(filter) => pickSoloTonight(filter)}
        onMarkWatched={(movie) => handleOpenWatchedModal(movie, 5)}
        onTrackEpisodes={(movie) => setActiveTvDrawerMovie({ ...movie, media_type: "tv" })}
        activeFilter={soloPickFilter}
        onChangeFilter={(filter) => setSoloPickFilter(filter)}
        poolCounts={soloPickPoolCounts}
        isTv={soloPickMovie ? isItemTv(soloPickMovie) : false}
        isAnime={soloPickMovie ? isItemAnime(soloPickMovie) : false}
        hasExternalFilter={Boolean(selectedGenre || selectedPlatform || selectedPriorityFilter !== "all")}
      />

      {/* Top Filter & Sorting Drawer */}
      <FilterDrawer
        isOpen={showFilters}
        onClose={() => setShowFilters(false)}
        tab={tab}
        selectedPriorityFilter={selectedPriorityFilter}
        onSelectPriority={(p) => setSelectedPriorityFilter(p)}
        priorityCounts={priorityCounts}
        toWatchSortBy={toWatchSortBy}
        onChangeToWatchSortBy={(sort) => setToWatchSortBy(sort)}
        watchedSortBy={watchedSortBy}
        onChangeWatchedSortBy={(sort) => setWatchedSortBy(sort)}
        watchedCategory={watchedCategory}
        onSelectWatchedCategory={handleSetWatchedCategory}
        watchedCounts={watchedCounts}
        timelinePeriod={timelinePeriod}
        onChangeTimelinePeriod={handleSetTimelinePeriod}
        allPlatforms={allPlatforms}
        selectedPlatform={selectedPlatform}
        onSelectPlatform={(platform) => setSelectedPlatform(platform)}
        allGenres={allGenres}
        selectedGenre={selectedGenre}
        onSelectGenre={(genre) => setSelectedGenre(genre)}
        onResetFilters={() => {
          setSelectedGenre(null);
          setSelectedPlatform(null);
          setSelectedPriorityFilter("all");
          handleSetWatchedCategory("all");
        }}
        hasActiveFilters={Boolean(
          selectedGenre ||
            selectedPlatform ||
            (tab === "towatch" && selectedPriorityFilter !== "all") ||
            (tab === "watched" && watchedCategory !== "all")
        )}
        isBatchMode={isBatchMode}
        selectedCount={selectedMovieIds.length}
        onToggleBatchMode={() => {
          if (isBatchMode) {
            setIsBatchMode(false);
            setSelectedMovieIds([]);
          } else {
            setIsBatchMode(true);
          }
        }}
      />

      {/* Floating Action Button (FAB) */}
      {tab !== "settings" && tab !== "blend" && !isAnyModalOpen && (
        <button
          id="open-search-drawer-fab"
          type="button"
          onClick={() => setIsSearchDrawerOpen(true)}
          className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] right-4 sm:bottom-6 sm:right-6 md:right-8 z-40 flex items-center justify-center gap-2 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] w-[52px] h-[52px] sm:w-auto sm:h-12 sm:px-5 rounded-full shadow-[0_8px_28px_var(--brand-shadow)] font-semibold text-sm tracking-tight cursor-pointer transition-all duration-200 hover:scale-[1.04] active:scale-95 group"
          title="Search & Add to Bucklist"
          aria-label="Add Movie or Series"
        >
          <Plus className="w-5 h-5 stroke-[2.5] group-hover:rotate-90 transition-transform duration-200 shrink-0" />
          <span className="font-semibold text-xs sm:text-sm hidden sm:inline whitespace-nowrap">
            Add Title
          </span>
        </button>
      )}

      {/* Set Priority Modal when adding movie to Watchlist */}
      <SetPriorityModal
        isOpen={Boolean(priorityModalMovie)}
        movie={priorityModalMovie}
        initialPriority={priorityModalInitial}
        onClose={() => setPriorityModalMovie(null)}
        onSelectPriority={handleSelectPriorityAndAdd}
      />

      {/* Search & Add Drawer */}
      <SearchAddDrawer
        isOpen={isSearchDrawerOpen}
        onClose={() => setIsSearchDrawerOpen(false)}
        onToggleWatchlist={handleToggleWatchlist}
        onToggleWatched={handleToggleWatched}
        onAddToWatchlist={handleAddToWatchlist}
        onAddToWatched={handleAddToWatched}
        existingWatchlistIds={existingWatchlistIds}
        existingWatchedIds={existingWatchedIds}
        addingId={addingId}
        onSelectMovie={(item) => {
          setDetailMovie(item);
        }}
      />

      {/* Dedicated Universal Search Drawer / Spotlight */}
      <UniversalSearchDrawer
        isOpen={isUniversalSearchOpen}
        onClose={() => setIsUniversalSearchOpen(false)}
        movies={movies}
        watched={watched}
        existingWatchlistIds={existingWatchlistIds}
        existingWatchedIds={existingWatchedIds}
        onSelectMovie={(item) => {
          setDetailMovie(item);
        }}
        onToggleWatchlist={handleAddToWatchlist}
        onToggleWatched={handleAddToWatched}
      />

      {/* Rate & Mark Watched Sheet */}
      {watchedModalMovie && (
        <div
          id="mark-watched-modal-backdrop"
          className="fixed inset-0 bg-black/45 dark:bg-black/75 backdrop-blur-md z-[100] flex flex-col justify-end sm:items-center sm:justify-center p-0 sm:p-4 transition-opacity duration-200"
          onClick={() => {
            pendingTogetherWatchedRef.current = null;
            setWatchedModalMovie(null);
          }}
        >
          <div
            id="mark-watched-modal"
            className="w-full max-w-md mx-auto apple-sheet border-t sm:border border-[var(--border)] rounded-t-[30px] sm:rounded-[30px] overflow-hidden text-center relative animate-in slide-in-from-bottom sm:zoom-in-95 duration-200 max-h-[90dvh] overflow-y-auto overscroll-contain"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="brand-ambient-header px-6 pt-3 sm:pt-6 pb-2">
              <div className="w-10 h-1 bg-[var(--surface3)] rounded-full mx-auto mb-4 sm:hidden" />
              <h3 className="text-lg font-bold tracking-[-0.02em] text-[var(--text)]">
                {watchedModalMovie.watched
                  ? "Edit Your Rating"
                  : "Rate & Mark Watched"}
              </h3>
              <p className="text-sm text-[var(--text-3)] mt-1 mb-3 truncate">
                {watchedModalMovie.title}
              </p>
              {userWatchedWith?.name && (
                <div className="flex items-center justify-center mb-2">
                  <WatchedTogetherBadge
                    name={userWatchedWith.name}
                    photo={userWatchedWith.photo}
                    size="sm"
                  />
                </div>
              )}
            </div>
            <div className="px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">

            <div className="flex flex-col items-center justify-center gap-3 mb-5">
              <StarRating
                value={userRating}
                onChange={setUserRating}
                size="xl"
                allowHalf={true}
                showValueText={true}
              />

              <div className="flex flex-wrap items-center justify-center gap-1.5 mt-1">
                {[1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setUserRating(val)}
                    className={`text-xs min-h-[34px] px-3 py-1 rounded-full font-medium tabular-nums transition-colors cursor-pointer ${
                      userRating === val
                        ? "bg-[var(--brand)] text-[var(--brand-fg)] font-semibold shadow-sm"
                        : "bg-[var(--surface2)]/70 hover:bg-[var(--surface2)] text-[var(--text-2)]"
                    }`}
                  >
                    {val}★
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-center gap-2 mb-5 flex-wrap">
              <DatePickerPopover
                value={userWatchedDate}
                onChange={setUserWatchedDate}
              />
              <WatchVenuePopover
                venue={userWatchedVenue}
                platform={userWatchedPlatform}
                moviePlatforms={watchedModalMovie.platforms}
                onChange={(v, p) => {
                  setUserWatchedVenue(v);
                  setUserWatchedPlatform(p);
                }}
              />
            </div>

            {blendPartners.length > 0 && (
              <div className="mb-5 flex flex-col items-center gap-2">
                <span className="text-[11.5px] font-medium text-[var(--text-3)]">
                  Watched with
                </span>
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setUserWatchedWith(null)}
                    className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold transition-all cursor-pointer active:scale-95 ${
                      !userWatchedWith
                        ? "bg-[var(--brand)] text-[var(--brand-fg)] shadow-sm"
                        : "bg-[var(--surface2)]/75 hover:bg-[var(--surface2)] text-[var(--text-2)]"
                    }`}
                  >
                    Just me
                  </button>
                  {blendPartners.map((p) => {
                    const selected =
                      userWatchedWith?.name?.toLowerCase() === p.name.toLowerCase();
                    const firstName = p.name.split(" ")[0] || p.name;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          setUserWatchedWith(selected ? null : { name: p.name, photo: p.photo })
                        }
                        className={`inline-flex items-center gap-1.5 min-h-[34px] pl-1.5 pr-3 rounded-full text-xs font-semibold transition-all cursor-pointer active:scale-95 ${
                          selected
                            ? "bg-[var(--brand)] text-[var(--brand-fg)] shadow-sm"
                            : "bg-[var(--surface2)]/75 hover:bg-[var(--surface2)] text-[var(--text-2)]"
                        }`}
                      >
                        {p.photo ? (
                          <img
                            src={p.photo}
                            alt={firstName}
                            referrerPolicy="no-referrer"
                            className="w-5 h-5 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <span
                            className={`w-5 h-5 rounded-full text-[10px] font-bold inline-flex items-center justify-center shrink-0 ${
                              selected
                                ? "bg-black/15 text-[var(--brand-fg)]"
                                : "bg-[var(--surface3)] text-[var(--text)]"
                            }`}
                          >
                            {firstName.charAt(0).toUpperCase()}
                          </span>
                        )}
                        <span className="truncate max-w-[100px]">{firstName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <button
                id="save-rating-btn"
                type="button"
                onClick={handleSaveWatched}
                className="w-full min-h-[44px] py-2.5 rounded-full bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] font-semibold text-sm transition-all shadow-[0_4px_14px_var(--brand-shadow)] active:scale-[0.98] cursor-pointer"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => {
                  pendingTogetherWatchedRef.current = null;
                  setWatchedModalMovie(null);
                }}
                className="w-full min-h-[40px] py-2 rounded-full text-[var(--text-3)] hover:text-[var(--text)] text-xs font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
