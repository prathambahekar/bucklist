import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Search,
  X,
  Loader2,
  Plus,
  Check,
  Film,
  Tv,
  Sparkles,
  Flame,
  CheckCircle2,
  Gamepad2,
  Trophy,
  Swords,
  Shield,
  Layers,
} from "lucide-react";
import type { SearchResult, AppMode } from "../types";
import { searchMovies, fetchCategorySuggestions, getPosterUrl } from "../lib/api";
import { searchGames, fetchGameCategorySuggestions } from "../lib/rawgApi";
import { OttBadge } from "./OttBadge";

interface SearchAddDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onToggleWatchlist: (item: SearchResult) => Promise<void> | void;
  onToggleWatched: (item: SearchResult) => Promise<void> | void;
  onAddToWatchlist?: (item: SearchResult) => Promise<void> | void;
  onAddToWatched?: (item: SearchResult) => Promise<void> | void;
  existingWatchlistIds: Set<number>;
  existingWatchedIds: Set<number>;
  addingId: number | null;
  onSelectMovie?: (item: SearchResult) => void;
  appMode?: AppMode;
}

function isAnimeItem(item: SearchResult): boolean {
  const genres = item.genres || [];
  const hasAnimation = genres.some((g) => g.toLowerCase().includes("anim"));
  const onCrunchyroll = (item.platforms || []).some((p) => p.toLowerCase().includes("crunchy"));
  return hasAnimation || onCrunchyroll;
}

const FALLBACK_CINEMA_POSTER =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300"><rect width="200" height="300" fill="#e5e5ea"/><circle cx="100" cy="135" r="28" fill="none" stroke="#8e8e93" stroke-width="4"/><polygon points="93,122 117,135 93,148" fill="#8e8e93"/><text x="100" y="195" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="14" font-weight="600" fill="#6e6e73">No Poster</text></svg>`
  );

const FALLBACK_GAME_POSTER =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300"><rect width="200" height="300" fill="#e5e5ea"/><rect x="64" y="118" width="72" height="44" rx="16" fill="none" stroke="#8e8e93" stroke-width="4"/><circle cx="84" cy="140" r="5" fill="#8e8e93"/><circle cx="116" cy="134" r="3" fill="#8e8e93"/><circle cx="122" cy="146" r="3" fill="#8e8e93"/><text x="100" y="195" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="14" font-weight="600" fill="#6e6e73">No Cover</text></svg>`
  );

export function SearchAddDrawer({
  isOpen,
  onClose,
  onToggleWatchlist,
  onToggleWatched,
  onAddToWatchlist,
  onAddToWatched,
  existingWatchlistIds,
  existingWatchedIds,
  addingId,
  onSelectMovie,
  appMode = "cinema",
}: SearchAddDrawerProps) {
  const handleWatchlistAction = onToggleWatchlist || onAddToWatchlist;
  const handleWatchedAction = onToggleWatched || onAddToWatched;
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [categorySuggestions, setCategorySuggestions] = useState<
    Partial<Record<string, SearchResult[]>>
  >({});
  const [loading, setLoading] = useState(false);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [fetchError, setFetchError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const requestIdRef = useRef(0);

  const isGaming = appMode === "gaming";

  useEffect(() => {
    setActiveCategory("all");
    setSearchResults([]);
    setQuery("");
  }, [appMode]);

  useEffect(() => {
    if (isOpen) {
      const isMobileOrTouch =
        typeof window !== "undefined" &&
        (window.innerWidth < 768 ||
          window.matchMedia("(pointer: coarse)").matches ||
          "ontouchstart" in window);

      if (!isMobileOrTouch) {
        setTimeout(() => {
          inputRef.current?.focus();
        }, 100);
      }
    } else {
      setQuery("");
      setSearchResults([]);
      setFetchError(null);
    }
  }, [isOpen]);

  const loadSuggestions = (cat: string) => {
    setSuggestionsLoading(true);
    setFetchError(null);

    const promise = isGaming
      ? fetchGameCategorySuggestions(cat as any)
      : fetchCategorySuggestions(cat as any);

    promise
      .then((res) => {
        const cacheKey = `${appMode}_${cat}`;
        setCategorySuggestions((prev) => ({ ...prev, [cacheKey]: res }));
      })
      .catch((err) => {
        console.warn("Category suggestions fetch failed:", err);
        setFetchError(`Unable to load trending ${isGaming ? "games" : "titles"}. Tap retry to reload.`);
      })
      .finally(() => setSuggestionsLoading(false));
  };

  useEffect(() => {
    if (!isOpen) return;
    if (query.trim().length >= 2) return;

    const cacheKey = `${appMode}_${activeCategory}`;
    if (!categorySuggestions[cacheKey]) {
      loadSuggestions(activeCategory);
    }
  }, [isOpen, activeCategory, query, categorySuggestions, appMode]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setLoading(false);
      setFetchError(null);
      return;
    }

    setLoading(true);
    setFetchError(null);
    const curId = ++requestIdRef.current;
    const timer = setTimeout(async () => {
      try {
        const res = isGaming
          ? await searchGames(trimmed)
          : await searchMovies(trimmed);

        if (curId === requestIdRef.current) {
          setSearchResults(res);
        }
      } catch (err) {
        console.error("Search failed:", err);
        if (curId === requestIdRef.current) {
          setSearchResults([]);
          setFetchError("Search request timed out. Tap retry to try again.");
        }
      } finally {
        if (curId === requestIdRef.current) {
          setLoading(false);
        }
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [query, isGaming]);

  const isSearching = query.trim().length >= 2;
  const currentSuggestions = categorySuggestions[`${appMode}_${activeCategory}`] || [];

  const filteredList = useMemo(() => {
    if (!isSearching) return currentSuggestions;
    if (activeCategory === "all") return searchResults;

    if (isGaming) {
      if (activeCategory === "top") {
        return [...searchResults].sort((a, b) => (b.metacritic || 0) - (a.metacritic || 0));
      }
      if (activeCategory === "rpg") {
        return searchResults.filter((item) => (item.genres || []).some((g) => g.toLowerCase().includes("rpg") || g.toLowerCase().includes("role")));
      }
      if (activeCategory === "action") {
        return searchResults.filter((item) => (item.genres || []).some((g) => g.toLowerCase().includes("action") || g.toLowerCase().includes("shooter")));
      }
      if (activeCategory === "indie") {
        return searchResults.filter((item) => (item.genres || []).some((g) => g.toLowerCase().includes("indie")));
      }
      if (activeCategory === "strategy") {
        return searchResults.filter((item) => (item.genres || []).some((g) => g.toLowerCase().includes("strat") || g.toLowerCase().includes("puzzle")));
      }
      return searchResults;
    }

    if (activeCategory === "anime") {
      return searchResults.filter((item) => isAnimeItem(item));
    }
    if (activeCategory === "tv") {
      return searchResults.filter((item) => item.media_type === "tv" && !isAnimeItem(item));
    }
    if (activeCategory === "movie") {
      return searchResults.filter((item) => item.media_type === "movie" && !isAnimeItem(item));
    }
    return searchResults;
  }, [isSearching, currentSuggestions, searchResults, activeCategory, isGaming]);

  if (!isOpen) return null;

  const currentLoading = isSearching ? loading : suggestionsLoading;

  const chipStyle = (active: boolean): React.CSSProperties =>
    active
      ? {
          backgroundColor: "var(--brand)",
          color: "var(--brand-fg)",
          borderColor: "var(--brand)",
        }
      : {
          backgroundColor: "var(--surface)",
          color: "var(--text-2)",
          borderColor: "var(--border)",
        };

  return (
    <div
      id="search-add-drawer-root"
      className="fixed inset-0 z-[60] flex flex-col justify-end sm:justify-center items-center sm:p-4 animate-in fade-in duration-200"
    >
      <div
        id="search-drawer-backdrop"
        onClick={onClose}
        className="fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity cursor-pointer"
        aria-hidden="true"
      />

      <div
        id="search-add-drawer-panel"
        className="relative w-full max-w-xl md:max-w-2xl lg:max-w-3xl h-[88dvh] max-h-[88dvh] sm:h-[85vh] sm:max-h-[85vh] apple-glass-strong border-t sm:border rounded-t-[28px] sm:rounded-3xl flex flex-col z-10 overflow-hidden animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-300"
        style={{
          borderColor: "var(--border)",
          boxShadow: "var(--shadow-lg)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-2.5 pb-1 flex justify-center shrink-0 sm:hidden">
          <div className="w-10 h-1 rounded-full" style={{ backgroundColor: "var(--surface3)" }} />
        </div>

        {/* Drawer Header */}
        <div className="px-4 pt-3 pb-2 sm:px-5 sm:pt-4 sm:pb-2 flex items-center justify-between shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold leading-tight tracking-tight" style={{ color: "var(--text)" }}>
                {isGaming ? "Add Game to Bucklist" : "Add to Bucklist"}
              </h2>
              {isGaming && (
                <span
                  className="text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1"
                  style={{
                    backgroundColor: "var(--brand-soft)",
                    color: "var(--brand-text)",
                    borderColor: "var(--brand-border)",
                  }}
                >
                  <Gamepad2 className="w-3 h-3" />
                  GAMING
                </span>
              )}
            </div>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-3)" }}>
              {isGaming
                ? "Search 500,000+ video games across PC, PlayStation, Xbox, and Switch"
                : "Search movies, TV series, or anime on TMDB"}
            </p>
          </div>

          <button
            id="close-search-drawer-btn"
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: "var(--surface2)",
              color: "var(--text-2)",
            }}
            title="Close Drawer (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search Input Bar & Category Filter Chips */}
        <div className="px-4 py-2 sm:px-5 space-y-2.5 shrink-0">
          <div
            className="relative flex items-center border rounded-2xl px-3.5 py-2.5 transition-colors"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              boxShadow: "var(--shadow-xs)",
            }}
          >
            <Search className="w-4 h-4 mr-2.5 shrink-0" style={{ color: "var(--text-3)" }} />
            <input
              ref={inputRef}
              id="search-drawer-input"
              type="text"
              className="w-full bg-transparent text-sm outline-none"
              style={{ color: "var(--text)" }}
              placeholder={
                isGaming
                  ? "Search games, e.g. Elden Ring, The Witcher 3, Cyberpunk 2077..."
                  : "Search title, e.g. Oppenheimer, Breaking Bad, Jujutsu Kaisen..."
              }
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {loading && (
              <Loader2 className="w-4 h-4 animate-spin mr-1.5 shrink-0" style={{ color: "var(--brand-text)" }} />
            )}
            {query.length > 0 && !loading && (
              <button
                type="button"
                id="search-drawer-clear-btn"
                onClick={() => {
                  setQuery("");
                  setSearchResults([]);
                  setFetchError(null);
                  inputRef.current?.focus();
                }}
                className="p-1 transition-colors cursor-pointer"
                style={{ color: "var(--text-3)" }}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
            {isGaming ? (
              <>
                {(
                  [
                    { id: "all", label: "All Games", icon: null },
                    { id: "top", label: "Top Rated", icon: Trophy },
                    { id: "rpg", label: "RPG", icon: Shield },
                    { id: "action", label: "Action", icon: Swords },
                    { id: "indie", label: "Indie", icon: Sparkles },
                    { id: "strategy", label: "Strategy", icon: Layers },
                  ] as const
                ).map((cat) => {
                  const Icon = cat.icon;
                  const active = activeCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveCategory(cat.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer"
                      style={chipStyle(active)}
                    >
                      {Icon && <Icon className="w-3 h-3" />}
                      <span>{cat.label}</span>
                    </button>
                  );
                })}
              </>
            ) : (
              <>
                {(
                  [
                    { id: "all", label: "All", icon: null },
                    { id: "movie", label: "Movies", icon: Film },
                    { id: "tv", label: "Series", icon: Tv },
                    { id: "anime", label: "Anime", icon: Sparkles },
                  ] as const
                ).map((cat) => {
                  const Icon = cat.icon;
                  const active = activeCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveCategory(cat.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer"
                      style={chipStyle(active)}
                    >
                      {Icon && <Icon className="w-3 h-3" />}
                      <span>{cat.label}</span>
                    </button>
                  );
                })}
              </>
            )}
          </div>
        </div>

        {/* Section Label */}
        <div
          className="px-4 py-2 sm:px-5 flex items-center justify-between text-xs shrink-0"
          style={{ color: "var(--text-3)" }}
        >
          <span className="flex items-center gap-1.5 font-semibold" style={{ color: "var(--text)" }}>
            {isSearching ? (
              <>
                <Search className="w-3 h-3" style={{ color: "var(--brand-text)" }} />
                <span>Search results ({filteredList.length})</span>
              </>
            ) : (
              <>
                <Flame
                  className="w-3.5 h-3.5"
                  style={{ color: "var(--brand)", fill: "var(--brand)" }}
                />
                <span>
                  {isGaming
                    ? activeCategory === "top"
                      ? "Highest Metascore video games"
                      : activeCategory === "rpg"
                      ? "Top Role-Playing Games"
                      : activeCategory === "action"
                      ? "Popular Action & Shooter games"
                      : activeCategory === "indie"
                      ? "Acclaimed Indie titles"
                      : activeCategory === "strategy"
                      ? "Top Strategy & Puzzle games"
                      : "Trending & Popular video games"
                    : activeCategory === "anime"
                    ? "Popular Anime series & movies"
                    : activeCategory === "movie"
                    ? "Trending Movies this week"
                    : activeCategory === "tv"
                    ? "Trending TV Series this week"
                    : "Trending & Popular this week"}
                </span>
              </>
            )}
          </span>
          <span className="text-[11px]">{isGaming ? "RAWG Powered" : "TMDB Powered"}</span>
        </div>

        {/* Content List Area */}
        <div
          id="search-drawer-results-list"
          className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-2.5"
        >
          {fetchError ? (
            <div className="py-16 flex flex-col items-center justify-center text-center px-4">
              <div
                className="w-12 h-12 rounded-2xl border flex items-center justify-center mb-3"
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)",
                  color: "var(--brand-text)",
                }}
              >
                {isGaming ? <Gamepad2 className="w-6 h-6" /> : <Film className="w-6 h-6" />}
              </div>
              <h4 className="text-sm font-semibold mb-1" style={{ color: "var(--text)" }}>
                Unable to load results
              </h4>
              <p className="text-xs max-w-xs mb-3" style={{ color: "var(--text-3)" }}>
                {fetchError}
              </p>
              <button
                type="button"
                onClick={() => {
                  if (isSearching) {
                    const q = query;
                    setQuery("");
                    setTimeout(() => setQuery(q), 50);
                  } else {
                    loadSuggestions(activeCategory);
                  }
                }}
                className="px-4 py-1.5 border text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)",
                  color: "var(--text)",
                }}
              >
                Retry
              </button>
            </div>
          ) : currentLoading ? (
            <div className="py-16 flex flex-col items-center justify-center text-center">
              <Loader2 className="w-7 h-7 animate-spin mb-3" style={{ color: "var(--brand-text)" }} />
              <p className="text-sm font-medium" style={{ color: "var(--text-2)" }}>
                {isGaming ? "Finding games..." : "Finding titles..."}
              </p>
            </div>
          ) : filteredList.length === 0 ? (
            <div className="py-16 flex flex-col items-center justify-center text-center px-4">
              <div
                className="w-12 h-12 rounded-2xl border flex items-center justify-center mb-3"
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)",
                  color: "var(--text-3)",
                }}
              >
                <Search className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-semibold mb-1" style={{ color: "var(--text)" }}>
                {isSearching ? `No results for "${query}"` : isGaming ? "No games found" : "No titles found"}
              </h4>
              <p className="text-xs max-w-xs mb-3" style={{ color: "var(--text-3)" }}>
                Try searching with another title or switch category.
              </p>
              {isSearching && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setActiveCategory("all");
                    inputRef.current?.focus();
                  }}
                  className="px-4 py-1.5 border text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                  style={{
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--border)",
                    color: "var(--text)",
                  }}
                >
                  Clear search & Reset
                </button>
              )}
            </div>
          ) : (
            filteredList.map((item) => {
              const poster = isGaming ? item.poster_path : getPosterUrl(item.poster_path);
              const fallback = isGaming ? FALLBACK_GAME_POSTER : FALLBACK_CINEMA_POSTER;
              const isWatchlist = existingWatchlistIds.has(item.tmdb_id);
              const isWatched = existingWatchedIds.has(item.tmdb_id);
              const isTv = item.media_type === "tv";
              const isAnime = isAnimeItem(item);
              const isProcessing = addingId === item.tmdb_id;

              return (
                <div
                  key={`${item.media_type || (isGaming ? "game" : "movie")}-${item.tmdb_id}`}
                  id={`drawer-result-${item.tmdb_id}`}
                  onClick={() => onSelectMovie?.(item)}
                  className="p-2.5 sm:p-3 rounded-2xl apple-card-interactive flex gap-3.5 group cursor-pointer"
                  title="Click to view details"
                >
                  <div
                    className="relative w-16 sm:w-20 aspect-[2/3] rounded-xl overflow-hidden border shrink-0"
                    style={{
                      backgroundColor: "var(--surface2)",
                      borderColor: "var(--hairline)",
                    }}
                  >
                    <img
                      src={poster || fallback}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const target = e.currentTarget;
                        if (!target.dataset.failed) {
                          target.dataset.failed = "true";
                          target.src = fallback;
                        }
                      }}
                    />
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <h3 className="text-sm font-bold leading-snug line-clamp-1" style={{ color: "var(--text)" }}>
                        {item.title}
                      </h3>

                      <div className="flex items-center gap-1.5 mt-1 flex-wrap text-[11px]" style={{ color: "var(--text-3)" }}>
                        {isGaming ? (
                          <span
                            className="flex items-center gap-1 px-2 py-0.5 rounded-md border font-semibold text-[10px]"
                            style={{
                              backgroundColor: "var(--brand-soft)",
                              borderColor: "var(--brand-border)",
                              color: "var(--brand-text)",
                            }}
                          >
                            <Gamepad2 className="w-2.5 h-2.5" />
                            <span>Game</span>
                          </span>
                        ) : isAnime ? (
                          <span className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-500/12 border border-purple-500/25 text-purple-700 dark:text-purple-300 font-semibold text-[10px]">
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>Anime</span>
                          </span>
                        ) : isTv ? (
                          <span className="inline-flex items-center gap-1 h-[19px] px-2 rounded-full bg-sky-500/[0.14] dark:bg-sky-400/[0.20] ring-1 ring-inset ring-sky-500/25 dark:ring-sky-400/30 text-sky-700 dark:text-sky-200 font-semibold text-[10px] leading-none">
                            <Tv className="w-2.5 h-2.5" />
                            <span>Series</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 h-[19px] px-2 rounded-full bg-amber-500/[0.14] dark:bg-amber-400/[0.20] ring-1 ring-inset ring-amber-600/22 dark:ring-amber-400/28 text-amber-800 dark:text-amber-200 font-semibold text-[10px] leading-none">
                            <Film className="w-2.5 h-2.5" />
                            <span>Movie</span>
                          </span>
                        )}

                        {item.metacritic && (
                          <span
                            className={`inline-flex items-center h-[19px] px-2 rounded-full font-bold text-[10px] ring-1 ring-inset tabular-nums leading-none ${
                              item.metacritic >= 85
                                ? "bg-emerald-500/[0.14] dark:bg-emerald-400/[0.20] text-emerald-700 dark:text-emerald-200 ring-emerald-500/25 dark:ring-emerald-400/30"
                                : item.metacritic >= 75
                                ? "bg-amber-500/[0.15] dark:bg-amber-400/[0.20] text-amber-800 dark:text-amber-200 ring-amber-500/26 dark:ring-amber-400/30"
                                : "ring-black/[0.06] dark:ring-white/[0.09] bg-[var(--surface2)] text-[var(--text-2)]"
                            }`}
                          >
                            {item.metacritic} Meta
                          </span>
                        )}

                        {item.release_year && (
                          <span className="font-medium tabular-nums">{item.release_year}</span>
                        )}

                        {isGaming && item.playtime_hours && (
                          <span className="font-medium tabular-nums">~{item.playtime_hours}h</span>
                        )}

                        {item.genres && item.genres.length > 0 && (
                          <span className="truncate text-[10px] max-w-[130px]">
                            {item.genres.slice(0, 2).join(" • ")}
                          </span>
                        )}
                      </div>

                      {item.platforms && item.platforms.length > 0 && (
                        <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                          {item.platforms.slice(0, 3).map((p) => (
                            <OttBadge key={p} platform={p} />
                          ))}
                          {item.platforms.length > 3 && (
                            <span className="text-[10px] tabular-nums" style={{ color: "var(--text-3)" }}>
                              +{item.platforms.length - 3}
                            </span>
                          )}
                        </div>
                      )}

                      {item.overview && (
                        <p className="text-[11px] line-clamp-2 mt-1.5 leading-relaxed" style={{ color: "var(--text-3)" }}>
                          {item.overview}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 mt-2.5 pt-1 flex-wrap">
                      <button
                        type="button"
                        id={`btn-add-watchlist-${item.tmdb_id}`}
                        disabled={isProcessing}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleWatchlistAction?.(item);
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer active:scale-95"
                        style={
                          isWatchlist
                            ? {
                                backgroundColor: "var(--brand-soft)",
                                color: "var(--brand-text)",
                                borderColor: "var(--brand-border)",
                              }
                            : isWatched
                            ? {
                                backgroundColor: "var(--surface2)",
                                color: "var(--text-2)",
                                borderColor: "var(--hairline)",
                              }
                            : {
                                backgroundColor: "var(--brand)",
                                color: "var(--brand-fg)",
                                borderColor: "var(--brand)",
                              }
                        }
                      >
                        {isProcessing ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : isWatchlist ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>{isGaming ? "In Backlog" : "In Watchlist"}</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" />
                            <span>{isGaming ? "To Play" : "To Watch"}</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        id={`btn-add-watched-${item.tmdb_id}`}
                        disabled={isProcessing}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleWatchedAction?.(item);
                        }}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer active:scale-95 ${
                          isWatched
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                            : ""
                        }`}
                        style={
                          !isWatched
                            ? {
                                backgroundColor: "var(--surface2)",
                                color: "var(--text)",
                                borderColor: "var(--hairline)",
                              }
                            : undefined
                        }
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>{isWatched ? (isGaming ? "Played" : "Watched") : (isGaming ? "Mark Played" : "Mark Watched")}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
