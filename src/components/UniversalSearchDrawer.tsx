import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Search,
  X,
  Loader2,
  Film,
  Tv,
  Gamepad2,
  Star,
  CheckCircle2,
  Bookmark,
  Check,
  Sparkles,
  ChevronRight,
} from "lucide-react";
import type { SearchResult, WatchlistMovie, AppMode } from "../types";
import { searchMovies, getPosterUrl } from "../lib/api";
import { searchGames } from "../lib/rawgApi";
import { OttBadge } from "./OttBadge";

interface UniversalSearchDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  movies: WatchlistMovie[];
  watched: WatchlistMovie[];
  onSelectMovie: (item: WatchlistMovie | SearchResult) => void;
  onToggleWatchlist?: (item: SearchResult) => Promise<void> | void;
  onToggleWatched?: (item: SearchResult) => Promise<void> | void;
  existingWatchlistIds: Set<number>;
  existingWatchedIds: Set<number>;
  appMode?: AppMode;
}

type SearchFilterScope = "all" | "library" | "movies" | "tv";

export function UniversalSearchDrawer({
  isOpen,
  onClose,
  movies,
  watched,
  onSelectMovie,
  existingWatchlistIds,
  existingWatchedIds,
  appMode = "cinema",
}: UniversalSearchDrawerProps) {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<SearchFilterScope>("all");
  const [externalResults, setExternalResults] = useState<SearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceTimerRef = useRef<number | null>(null);

  const isGaming = appMode === "gaming";

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
    } else {
      setQuery("");
      setExternalResults([]);
      setIsLoading(false);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const libraryMatches = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return [];

    const allLibrary = [
      ...movies.map((m) => ({ item: m, status: "watchlist" as const })),
      ...watched.map((m) => ({ item: m, status: "watched" as const })),
    ];

    return allLibrary.filter(({ item }) => {
      const titleMatch = (item.title || "").toLowerCase().includes(trimmed);
      const genreMatch = (item.genres || []).some((g) =>
        g.toLowerCase().includes(trimmed)
      );
      const yearMatch = (item.release_year || "").includes(trimmed);

      if (!isGaming) {
        if (scope === "movies" && item.media_type === "tv") return false;
        if (scope === "tv" && item.media_type !== "tv") return false;
      }

      return titleMatch || genreMatch || yearMatch;
    });
  }, [query, movies, watched, scope, isGaming]);

  useEffect(() => {
    const trimmed = query.trim();
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    if (!trimmed || scope === "library") {
      setExternalResults([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    debounceTimerRef.current = window.setTimeout(() => {
      if (isGaming) {
        searchGames(trimmed)
          .then((res) => setExternalResults(res))
          .catch((err) => {
            console.warn("Universal game search query failed:", err);
            setExternalResults([]);
          })
          .finally(() => setIsLoading(false));
      } else {
        searchMovies(trimmed)
          .then((res) => {
            let filtered = res;
            if (scope === "movies") {
              filtered = res.filter((item) => item.media_type !== "tv");
            } else if (scope === "tv") {
              filtered = res.filter((item) => item.media_type === "tv");
            }
            setExternalResults(filtered);
          })
          .catch((err) => {
            console.warn("Universal cinema search query failed:", err);
            setExternalResults([]);
          })
          .finally(() => setIsLoading(false));
      }
    }, 250);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [query, scope, isGaming]);

  if (!isOpen) return null;

  const handleItemClick = (item: WatchlistMovie | SearchResult) => {
    onSelectMovie(item);
    onClose();
  };

  const hasQuery = query.trim().length > 0;
  const libraryIds = new Set(libraryMatches.map((m) => m.item.tmdb_id));
  const filteredExternalResults = externalResults.filter(
    (item) => !libraryIds.has(item.tmdb_id)
  );

  const placeholderText = isGaming
    ? "Search backlog, games, genres..."
    : "Search library, movies, series...";

  return (
    <div
      id="universal-search-backdrop"
      className="fixed inset-0 bg-black/45 dark:bg-black/75 backdrop-blur-md z-[80] flex flex-col justify-end sm:justify-center items-center p-0 sm:p-4 sm:py-8 transition-opacity duration-200"
      onClick={onClose}
    >
      <div
        id="universal-search-drawer"
        className="w-full max-w-2xl apple-sheet border-t sm:border border-[var(--border)] rounded-t-[30px] sm:rounded-[30px] overflow-hidden flex flex-col max-h-[88vh] sm:max-h-[82vh] h-[88vh] sm:h-auto animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 pb-[env(safe-area-inset-bottom,16px)] sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Spotlight Search Header */}
        <div className="brand-ambient-header px-4 sm:px-5 pt-2.5 sm:pt-4 pb-3.5 shrink-0 space-y-3">
          <div className="flex justify-center sm:hidden">
            <div className="w-10 h-1 rounded-full bg-[var(--surface3)]" />
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex-1 flex items-center gap-2.5 bg-[var(--surface)] shadow-[var(--shadow-xs)] rounded-full px-4 h-[44px] transition-all">
              {isGaming ? (
                <Gamepad2 className="w-4 h-4 shrink-0 text-[var(--brand-text)]" />
              ) : (
                <Search className="w-4 h-4 shrink-0 text-[var(--brand-text)]" />
              )}
              <input
                ref={inputRef}
                id="universal-search-input"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={placeholderText}
                className="w-full bg-transparent text-sm sm:text-[15px] text-[var(--text)] placeholder:text-[var(--text-3)] focus:outline-none font-medium"
                autoComplete="off"
                spellCheck="false"
              />
              {isLoading && (
                <Loader2 className="w-4 h-4 animate-spin shrink-0 text-[var(--brand-text)]" />
              )}
              {query && !isLoading && (
                <button
                  type="button"
                  id="universal-search-clear-btn"
                  onClick={() => {
                    setQuery("");
                    inputRef.current?.focus();
                  }}
                  className="w-5 h-5 rounded-full flex items-center justify-center bg-[var(--surface2)] text-[var(--text-3)] hover:text-[var(--text)] transition-colors cursor-pointer shrink-0"
                  title="Clear search"
                  aria-label="Clear search"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              id="universal-search-close-btn"
              onClick={onClose}
              className="h-[44px] px-3.5 rounded-full text-xs font-semibold text-[var(--text-2)] hover:text-[var(--text)] bg-[var(--surface2)]/85 hover:bg-[var(--surface3)] transition-colors cursor-pointer shrink-0"
              title="Close search"
            >
              Done
            </button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {(isGaming
              ? ([
                  { id: "all", label: "All Games" },
                  { id: "library", label: "In Backlog" },
                ] as const)
              : ([
                  { id: "all", label: "All" },
                  { id: "library", label: "Library" },
                  { id: "movies", label: "Movies" },
                  { id: "tv", label: "TV Series" },
                ] as const)
            ).map((tab) => {
              const active = scope === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  id={`search-scope-${tab.id}`}
                  onClick={() => setScope(tab.id as SearchFilterScope)}
                  className={`h-[30px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer active:scale-95 ${
                    active
                      ? "bg-[var(--brand)] text-[var(--brand-fg)] shadow-[0_2px_10px_var(--brand-shadow)]"
                      : "bg-[var(--surface)]/80 text-[var(--text-2)] hover:text-[var(--text)] shadow-[var(--shadow-xs)]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Results Container */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 pb-5 space-y-5">
          {!hasQuery && (
            <div className="space-y-5 pt-1">
              {movies.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5 text-[var(--text-3)]">
                      <Bookmark className="w-3 h-3 text-[var(--brand-text)]" />
                      {isGaming ? "In Your Backlog" : "In Your Watchlist"}
                    </span>
                    <span className="text-[11px] font-medium tabular-nums text-[var(--text-3)]">
                      {movies.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {movies.slice(0, 4).map((movie) => {
                      const poster = getPosterUrl(movie.poster_path);
                      return (
                        <button
                          key={movie.id}
                          type="button"
                          onClick={() => handleItemClick(movie)}
                          className="flex items-center gap-3 p-2.5 rounded-2xl bg-[var(--surface)] shadow-[var(--shadow-xs)] hover:bg-[var(--card-hover)] transition-all text-left group cursor-pointer active:scale-[0.99]"
                        >
                          <div className="w-10 h-14 rounded-xl overflow-hidden shrink-0 bg-[var(--surface2)]">
                            {poster ? (
                              <img
                                src={poster}
                                alt={movie.title}
                                className="w-full h-full object-cover"
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  e.currentTarget.style.display = "none";
                                }}
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[var(--text-3)]">
                                {isGaming ? <Gamepad2 className="w-4 h-4" /> : <Film className="w-4 h-4" />}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h4 className="text-xs sm:text-sm font-semibold truncate text-[var(--text)]">
                              {movie.title}
                            </h4>
                            <div className="flex items-center gap-1.5 text-[11px] mt-0.5 text-[var(--text-3)]">
                              <span className="tabular-nums">{movie.release_year || "—"}</span>
                              <span>·</span>
                              <span className="capitalize">{isGaming ? "Game" : movie.media_type === "tv" ? "TV" : "Movie"}</span>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 shrink-0 text-[var(--text-3)] group-hover:translate-x-0.5 transition-transform" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {watched.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5 text-[var(--text-3)]">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      {isGaming ? "Recently Played" : "Recently Watched"}
                    </span>
                    <span className="text-[11px] font-medium tabular-nums text-[var(--text-3)]">
                      {watched.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {watched.slice(0, 4).map((movie) => {
                      const poster = getPosterUrl(movie.poster_path);
                      return (
                        <button
                          key={movie.id}
                          type="button"
                          onClick={() => handleItemClick(movie)}
                          className="flex items-center gap-3 p-2.5 rounded-2xl bg-[var(--surface)] shadow-[var(--shadow-xs)] hover:bg-[var(--card-hover)] transition-all text-left group cursor-pointer active:scale-[0.99]"
                        >
                          <div className="w-10 h-14 rounded-xl overflow-hidden shrink-0 bg-[var(--surface2)]">
                            {poster ? (
                              <img
                                src={poster}
                                alt={movie.title}
                                className="w-full h-full object-cover"
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  e.currentTarget.style.display = "none";
                                }}
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[var(--text-3)]">
                                {isGaming ? <Gamepad2 className="w-4 h-4" /> : <Film className="w-4 h-4" />}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h4 className="text-xs sm:text-sm font-semibold truncate text-[var(--text)]">
                              {movie.title}
                            </h4>
                            <div className="flex items-center gap-1.5 text-[11px] mt-0.5 text-[var(--text-3)]">
                              {movie.rating ? (
                                <span className="font-semibold flex items-center gap-0.5 tabular-nums text-[var(--brand-text)]">
                                  <Star className="w-3 h-3 fill-[var(--brand)] text-[var(--brand)]" />
                                  {movie.rating}
                                </span>
                              ) : (
                                <span>{isGaming ? "Played" : "Watched"}</span>
                              )}
                              <span>·</span>
                              <span className="tabular-nums">{movie.release_year || "—"}</span>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 shrink-0 text-[var(--text-3)] group-hover:translate-x-0.5 transition-transform" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {movies.length === 0 && watched.length === 0 && (
                <div className="text-center py-14 text-xs text-[var(--text-3)]">
                  {isGaming
                    ? "Search any game title, genre, or year"
                    : "Search any movie, series, genre, or year"}
                </div>
              )}
            </div>
          )}

          {hasQuery && (
            <div className="space-y-5 pt-1">
              {libraryMatches.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5 text-[var(--brand-text)]">
                      <Bookmark className="w-3 h-3" />
                      {isGaming ? "In Your Backlog" : "In Your Library"}
                    </span>
                    <span className="text-[11px] font-medium tabular-nums text-[var(--text-3)]">
                      {libraryMatches.length}
                    </span>
                  </div>
                  <div className="rounded-2xl bg-[var(--surface)] shadow-[var(--shadow-xs)] p-1.5 space-y-1">
                    {libraryMatches.map(({ item, status }) => {
                      const poster = getPosterUrl(item.poster_path);
                      return (
                        <div
                          key={item.id}
                          onClick={() => handleItemClick(item)}
                          className="flex items-center justify-between gap-3 p-2 rounded-xl hover:bg-[var(--surface2)]/70 transition-colors group cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="w-10 h-14 rounded-xl overflow-hidden shrink-0 bg-[var(--surface2)]">
                              {poster ? (
                                <img
                                  src={poster}
                                  alt={item.title}
                                  className="w-full h-full object-cover"
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                  onError={(e) => {
                                    e.currentTarget.style.display = "none";
                                  }}
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-[var(--text-3)]">
                                  {isGaming ? <Gamepad2 className="w-4 h-4" /> : <Film className="w-4 h-4" />}
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="text-xs sm:text-sm font-semibold truncate text-[var(--text)]">
                                  {item.title}
                                </h4>
                                {status === "watchlist" ? (
                                  <span className="h-[19px] inline-flex items-center text-[10px] font-semibold px-2 rounded-full shrink-0 bg-[var(--brand-soft)] text-[var(--brand-text)] leading-none">
                                    {isGaming ? "To Play" : "To Watch"}
                                  </span>
                                ) : (
                                  <span className="h-[19px] inline-flex items-center gap-1 text-[10px] bg-emerald-500/[0.13] text-emerald-700 dark:text-emerald-300 font-semibold px-2 rounded-full shrink-0 leading-none">
                                    <Check className="w-2.5 h-2.5 stroke-[2.5]" />
                                    {isGaming ? "Played" : "Watched"} {item.rating ? `★${item.rating}` : ""}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 text-[11px] mt-1 flex-wrap text-[var(--text-3)]">
                                <span className="tabular-nums">{item.release_year || "—"}</span>
                                <span>·</span>
                                <span>{isGaming ? "Game" : item.media_type === "tv" ? "TV Series" : "Movie"}</span>
                                {item.genres && item.genres.length > 0 && (
                                  <>
                                    <span>·</span>
                                    <span className="truncate max-w-[140px]">
                                      {item.genres.slice(0, 2).join(", ")}
                                    </span>
                                  </>
                                )}
                              </div>
                              {item.platforms && item.platforms.length > 0 && (
                                <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                                  {item.platforms.slice(0, 2).map((p) => (
                                    <OttBadge key={p} platform={p} size="xs" />
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 shrink-0 mr-1 text-[var(--text-3)] group-hover:translate-x-0.5 transition-transform" />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {scope !== "library" && (
                <div className="space-y-2">
                  {filteredExternalResults.length > 0 && (
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5 text-[var(--text-3)]">
                        <Sparkles className="w-3 h-3" />
                        {isGaming ? "Discover Games" : "Discover"}
                      </span>
                      <span className="text-[11px] font-medium tabular-nums text-[var(--text-3)]">
                        {filteredExternalResults.length}
                      </span>
                    </div>
                  )}

                  {isLoading && filteredExternalResults.length === 0 && (
                    <div className="flex flex-col items-center justify-center py-12 gap-2 text-[var(--text-3)]">
                      <Loader2 className="w-5 h-5 animate-spin text-[var(--brand-text)]" />
                      <span className="text-xs">Searching {isGaming ? "games..." : "titles..."}</span>
                    </div>
                  )}

                  {!isLoading && filteredExternalResults.length === 0 && libraryMatches.length === 0 && (
                    <div className="text-center py-14 text-xs text-[var(--text-3)]">
                      No matching {isGaming ? "games" : "titles"} found for &ldquo;{query}&rdquo;
                    </div>
                  )}

                  {filteredExternalResults.length > 0 && (
                    <div className="rounded-2xl bg-[var(--surface)] shadow-[var(--shadow-xs)] p-1.5 space-y-1">
                      {filteredExternalResults.map((item) => {
                        const inWatchlist = existingWatchlistIds.has(item.tmdb_id);
                        const inWatched = existingWatchedIds.has(item.tmdb_id);
                        const poster = getPosterUrl(item.poster_path);

                        return (
                          <div
                            key={item.tmdb_id}
                            onClick={() => handleItemClick(item)}
                            className="flex items-center justify-between gap-3 p-2 rounded-xl hover:bg-[var(--surface2)]/70 transition-colors group cursor-pointer"
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <div className="w-10 h-14 rounded-xl overflow-hidden shrink-0 bg-[var(--surface2)]">
                                {poster ? (
                                  <img
                                    src={poster}
                                    alt={item.title}
                                    className="w-full h-full object-cover"
                                    loading="lazy"
                                    referrerPolicy="no-referrer"
                                    onError={(e) => {
                                      e.currentTarget.style.display = "none";
                                    }}
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-[var(--text-3)]">
                                    {isGaming ? (
                                      <Gamepad2 className="w-4 h-4" />
                                    ) : item.media_type === "tv" ? (
                                      <Tv className="w-4 h-4" />
                                    ) : (
                                      <Film className="w-4 h-4" />
                                    )}
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <h4 className="text-xs sm:text-sm font-semibold truncate text-[var(--text)]">
                                  {item.title}
                                </h4>
                                <div className="flex items-center gap-1.5 text-[11px] mt-0.5 flex-wrap text-[var(--text-3)]">
                                  <span className="tabular-nums">{item.release_year || "—"}</span>
                                  <span>·</span>
                                  <span>{isGaming ? "Game" : item.media_type === "tv" ? "TV Series" : "Movie"}</span>
                                  {item.metacritic && (
                                    <span className="inline-flex items-center h-[18px] px-2 rounded-full bg-emerald-500/[0.13] text-emerald-700 dark:text-emerald-300 font-semibold text-[10px] tabular-nums leading-none">
                                      {item.metacritic} Meta
                                    </span>
                                  )}
                                </div>
                                {item.platforms && item.platforms.length > 0 && (
                                  <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                                    {item.platforms.slice(0, 2).map((p) => (
                                      <OttBadge key={p} platform={p} size="xs" />
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {inWatchlist && (
                                <span className="h-[20px] inline-flex items-center text-[10px] font-semibold px-2 rounded-full bg-[var(--brand-soft)] text-[var(--brand-text)] leading-none">
                                  {isGaming ? "Backlog" : "Saved"}
                                </span>
                              )}
                              {inWatched && (
                                <span className="h-[20px] inline-flex items-center text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 px-2 bg-emerald-500/[0.13] rounded-full leading-none">
                                  {isGaming ? "Played" : "Watched"}
                                </span>
                              )}
                              <ChevronRight className="w-4 h-4 text-[var(--text-3)] group-hover:translate-x-0.5 transition-transform" />
                            </div>
                          </div>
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
  );
}
