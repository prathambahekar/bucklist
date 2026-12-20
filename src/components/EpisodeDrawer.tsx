import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  X,
  Tv,
  Circle,
  Loader2,
  Check,
  Star,
  Calendar,
  Clock,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  CheckCheck,
  Film,
} from "lucide-react";
import {
  fetchTvSeriesDetails,
  fetchTvSeasonEpisodes,
  getPosterUrl,
  getStillUrl,
} from "../lib/api";
import {
  getSeriesWatchedEpisodes,
  updateSeriesWatchedEpisodes,
  getSeriesSeasonRatings,
  updateSeriesSeasonRating,
} from "../lib/storage";
import { StarRating } from "./StarRating";
import type {
  WatchlistMovie,
  SearchResult,
  TvSeason,
  TvEpisode,
  TvSeriesDetails,
} from "../types";

interface EpisodeDrawerProps {
  movie: WatchlistMovie | SearchResult | null;
  isOpen: boolean;
  onClose: () => void;
  onMarkSeriesWatched?: (movie: WatchlistMovie, rating?: number) => void;
  onProgressUpdated?: (tmdbId: number, watchedCount: number, totalCount: number) => void;
  onRatingUpdated?: (tmdbId: number, rating: number) => void;
}

const FALLBACK_POSTER =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 180"><rect width="120" height="180" fill="#e5e5ea"/><circle cx="60" cy="84" r="18" fill="none" stroke="#8e8e93" stroke-width="3"/><polygon points="55,75 71,84 55,93" fill="#8e8e93"/></svg>`
  );

export const EpisodeDrawer: React.FC<EpisodeDrawerProps> = ({
  movie,
  isOpen,
  onClose,
  onMarkSeriesWatched,
  onProgressUpdated,
  onRatingUpdated,
}) => {
  const [details, setDetails] = useState<TvSeriesDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedSeasonNumber, setSelectedSeasonNumber] = useState<number>(1);
  const [seasonEpisodes, setSeasonEpisodes] = useState<Record<number, TvEpisode[]>>({});
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);
  const [watchedEpisodes, setWatchedEpisodes] = useState<Set<string>>(new Set());
  const [seasonRatings, setSeasonRatings] = useState<Record<number, number>>({});
  const [expandedEpisodeId, setExpandedEpisodeId] = useState<number | null>(null);
  const [seriesRating, setSeriesRating] = useState<number>(5);

  useEffect(() => {
    if (!isOpen || !movie) {
      setDetails(null);
      setSeasonEpisodes({});
      setLoadError(null);
      return;
    }

    const saved = getSeriesWatchedEpisodes(movie.tmdb_id);
    setWatchedEpisodes(new Set(saved));

    const savedRatings = getSeriesSeasonRatings(movie.tmdb_id);
    setSeasonRatings(savedRatings);

    const ratedVals = Object.values(savedRatings).filter((r) => typeof r === "number" && r > 0);
    if (ratedVals.length > 0) {
      const avg = Math.round((ratedVals.reduce((a, b) => a + b, 0) / ratedVals.length) * 2) / 2;
      setSeriesRating(avg);
    } else if ("rating" in movie && movie.rating) {
      setSeriesRating(movie.rating);
    }

    let isMounted = true;
    setLoadingDetails(true);
    setLoadError(null);

    fetchTvSeriesDetails(movie.tmdb_id)
      .then((data) => {
        if (!isMounted) return;
        setDetails(data);
        const regularSeasons = (data.seasons || []).filter(
          (s: TvSeason) => s.season_number > 0
        );
        const firstSeason = regularSeasons[0] || data.seasons?.[0];
        if (firstSeason) {
          setSelectedSeasonNumber(firstSeason.season_number);
        }
      })
      .catch((err) => {
        console.warn("Failed to load TV details, might be a standalone movie:", err);
        if (isMounted) {
          setLoadError("Could not find seasons/episodes for this title. It might be a standalone movie.");
        }
      })
      .finally(() => {
        if (isMounted) setLoadingDetails(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, movie]);

  useEffect(() => {
    if (!isOpen || !movie || selectedSeasonNumber === undefined || loadError) return;
    if (seasonEpisodes[selectedSeasonNumber] && seasonEpisodes[selectedSeasonNumber].length > 0) return;

    let isMounted = true;
    setLoadingEpisodes(true);

    fetchTvSeasonEpisodes(movie.tmdb_id, selectedSeasonNumber)
      .then((data) => {
        if (!isMounted) return;
        setSeasonEpisodes((prev) => ({
          ...prev,
          [selectedSeasonNumber]: data?.episodes || [],
        }));
      })
      .catch((err) => {
        console.warn(`Failed to load season ${selectedSeasonNumber} episodes:`, err);
      })
      .finally(() => {
        if (isMounted) setLoadingEpisodes(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, movie, selectedSeasonNumber, seasonEpisodes, loadError]);

  const regularSeasons = useMemo(() => {
    if (!details?.seasons) return [];
    const valid = details.seasons.filter((s) => s.season_number > 0);
    return valid.length > 0 ? valid : details.seasons;
  }, [details]);

  const currentSeasonMeta = useMemo(
    () => regularSeasons.find((s) => s.season_number === selectedSeasonNumber),
    [regularSeasons, selectedSeasonNumber]
  );

  const currentEpisodes = useMemo(() => {
    const fetched = seasonEpisodes[selectedSeasonNumber];
    if (fetched && fetched.length > 0) return fetched;
    const count = currentSeasonMeta?.episode_count || 0;
    if (count > 0 && !loadingEpisodes) {
      return Array.from({ length: count }, (_, idx) => ({
        id: selectedSeasonNumber * 1000 + (idx + 1),
        episode_number: idx + 1,
        name: `Episode ${idx + 1}`,
        overview: null,
        still_path: null,
        air_date: null,
        vote_average: 0,
        runtime: null,
      }));
    }
    return fetched || [];
  }, [seasonEpisodes, selectedSeasonNumber, currentSeasonMeta, loadingEpisodes]);

  const totalEpisodesCount = useMemo(() => {
    if (!regularSeasons || regularSeasons.length === 0) {
      return details?.number_of_episodes || 0;
    }
    const today = new Date();
    let count = 0;
    for (const season of regularSeasons) {
      const episodes = seasonEpisodes[season.season_number];
      if (episodes && episodes.length > 0) {
        const aired = episodes.filter((ep) => {
          if (!ep.air_date) return true;
          return new Date(ep.air_date) <= today;
        });
        count += aired.length;
      } else {
        count += season.episode_count || 0;
      }
    }
    return count;
  }, [regularSeasons, seasonEpisodes, details]);

  const totalWatchedCount = useMemo(() => watchedEpisodes.size, [watchedEpisodes]);

  const progressPercentage = useMemo(() => {
    if (totalEpisodesCount === 0) return 0;
    return Math.min(100, Math.round((Math.min(totalWatchedCount, totalEpisodesCount) / totalEpisodesCount) * 100));
  }, [totalWatchedCount, totalEpisodesCount]);

  const ratedSeasonEntries = useMemo(
    () =>
      Object.entries(seasonRatings)
        .map(([sNum, r]) => ({ seasonNumber: Number(sNum), rating: Number(r) }))
        .filter((entry) => typeof entry.rating === "number" && entry.rating > 0),
    [seasonRatings]
  );

  const autoOverallRating = useMemo(() => {
    if (ratedSeasonEntries.length === 0) return null;
    const sum = ratedSeasonEntries.reduce((acc, curr) => acc + curr.rating, 0);
    return Math.round((sum / ratedSeasonEntries.length) * 2) / 2;
  }, [ratedSeasonEntries]);

  const saveProgress = useCallback(
    (newSet: Set<string>) => {
      setWatchedEpisodes(newSet);
      if (movie) {
        const arr = Array.from(newSet);
        updateSeriesWatchedEpisodes(movie.tmdb_id, arr, totalEpisodesCount);
        onProgressUpdated?.(movie.tmdb_id, arr.length, totalEpisodesCount);

        if (totalEpisodesCount > 0 && arr.length >= totalEpisodesCount) {
          const ratingToUse = autoOverallRating || seriesRating || 5;
          onMarkSeriesWatched?.(movie as WatchlistMovie, ratingToUse);
        }
      }
    },
    [movie, totalEpisodesCount, onProgressUpdated, autoOverallRating, seriesRating, onMarkSeriesWatched]
  );

  const handleRateSeason = (seasonNum: number, rating: number) => {
    const nextRatings = { ...seasonRatings, [seasonNum]: rating };
    setSeasonRatings(nextRatings);
    if (movie) {
      updateSeriesSeasonRating(movie.tmdb_id, seasonNum, rating);
      const validRatings = Object.values(nextRatings).filter((r) => typeof r === "number" && r > 0);
      if (validRatings.length > 0) {
        const sum = validRatings.reduce((acc, curr) => acc + curr, 0);
        const avg = Math.round((sum / validRatings.length) * 2) / 2;
        setSeriesRating(avg);
        onRatingUpdated?.(movie.tmdb_id, avg);
      }
    }
  };

  const handleToggleEpisode = (seasonNum: number, episodeNum: number) => {
    const key = `S${seasonNum}E${episodeNum}`;
    const next = new Set(watchedEpisodes);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    saveProgress(next);
  };

  const handleMarkUpToEpisode = (seasonNum: number, episodeNum: number) => {
    const next = new Set(watchedEpisodes);
    for (let i = 1; i <= episodeNum; i++) next.add(`S${seasonNum}E${i}`);
    saveProgress(next);
  };

  const handleToggleSeason = (season: TvSeason) => {
    const next = new Set(watchedEpisodes);
    const count = season.episode_count || currentEpisodes.length;
    let allSeasonWatched = true;
    for (let i = 1; i <= count; i++) {
      if (!next.has(`S${season.season_number}E${i}`)) {
        allSeasonWatched = false;
        break;
      }
    }
    for (let i = 1; i <= count; i++) {
      const key = `S${season.season_number}E${i}`;
      if (allSeasonWatched) next.delete(key);
      else next.add(key);
    }
    saveProgress(next);
  };

  const handleMarkAllEpisodes = () => {
    const next = new Set<string>();
    regularSeasons.forEach((season) => {
      const count = season.episode_count || 1;
      for (let i = 1; i <= count; i++) next.add(`S${season.season_number}E${i}`);
    });
    saveProgress(next);
  };

  const handleResetAllEpisodes = () => {
    saveProgress(new Set());
  };

  const getSeasonProgress = (season: TvSeason) => {
    let count = 0;
    const total = season.episode_count || 0;
    for (let i = 1; i <= total; i++) {
      if (watchedEpisodes.has(`S${season.season_number}E${i}`)) count++;
    }
    return { count, total, isAll: total > 0 && count === total };
  };

  if (!isOpen || !movie) return null;

  const currentSeasonProgress = currentSeasonMeta
    ? getSeasonProgress(currentSeasonMeta)
    : { count: 0, total: 0, isAll: false };

  return (
    <div
      id="episode-drawer-backdrop"
      className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[60] flex flex-col justify-end sm:justify-center items-center sm:p-4 transition-all duration-200"
      onClick={onClose}
    >
      <div
        id="episode-bottom-drawer"
        className="w-full max-w-3xl lg:max-w-4xl h-[100dvh] sm:h-[90vh] max-h-[100dvh] sm:max-h-[90vh] border-t sm:border rounded-t-[28px] sm:rounded-3xl flex flex-col overflow-hidden relative animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200"
        style={{
          backgroundColor: "var(--bg)",
          borderColor: "var(--border)",
          boxShadow: "var(--shadow-lg)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Banner */}
        <div
          className="relative shrink-0 apple-glass"
        >
          <div className="pt-2.5 pb-1 flex justify-center relative z-10 sm:hidden">
            <div className="w-10 h-1 rounded-full" style={{ backgroundColor: "var(--surface3)" }} />
          </div>

          <div className="relative z-10 px-4 sm:px-6 pt-2 sm:pt-4 pb-3.5">
            <div className="flex items-start justify-between gap-3 mb-2.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className="flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-lg border"
                  style={{
                    backgroundColor: "var(--brand-soft)",
                    color: "var(--brand-text)",
                    borderColor: "var(--brand-border)",
                  }}
                >
                  <Tv className="w-3.5 h-3.5" />
                  <span>TV Series</span>
                </span>
                {details && (
                  <span className="text-xs font-medium tabular-nums" style={{ color: "var(--text-3)" }}>
                    {regularSeasons.length} Seasons • {totalEpisodesCount} Episodes
                  </span>
                )}
              </div>

              <button
                id="close-episode-drawer-btn"
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer"
                style={{ backgroundColor: "var(--surface2)", color: "var(--text-2)" }}
                title="Close drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-3.5 sm:gap-4 items-center">
              <img
                src={getPosterUrl(movie.poster_path) || FALLBACK_POSTER}
                alt={movie.title}
                className="w-14 h-20 sm:w-16 sm:h-24 object-cover rounded-xl shrink-0 border"
                style={{
                  backgroundColor: "var(--surface2)",
                  borderColor: "var(--border)",
                }}
                referrerPolicy="no-referrer"
              />

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base sm:text-lg font-bold truncate" style={{ color: "var(--text)" }}>
                    {movie.title}
                  </h2>
                  {autoOverallRating !== null && (
                    <span
                      className="text-xs font-bold border px-2 py-0.5 rounded-md shrink-0 flex items-center gap-1 tabular-nums"
                      style={{
                        backgroundColor: "var(--brand-soft)",
                        color: "var(--brand-text)",
                        borderColor: "var(--brand-border)",
                      }}
                    >
                      <Star className="w-3 h-3" style={{ fill: "var(--brand)", color: "var(--brand)" }} />
                      <span>{autoOverallRating}</span>
                    </span>
                  )}
                </div>

                {movie.platforms && movie.platforms.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {movie.platforms.map((p) => (
                      <span
                        key={p}
                        className="text-[10px] font-semibold border px-1.5 py-0.5 rounded-md"
                        style={{
                          backgroundColor: "var(--surface2)",
                          color: "var(--text-2)",
                          borderColor: "var(--hairline)",
                        }}
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-2.5">
                  <div className="flex justify-between items-center text-xs mb-1" style={{ color: "var(--text-3)" }}>
                    <span className="tabular-nums">
                      <strong className="font-semibold" style={{ color: "var(--text)" }}>
                        {totalWatchedCount}
                      </strong>{" "}
                      / {totalEpisodesCount} Watched
                    </span>
                    <span className="font-semibold tabular-nums" style={{ color: "var(--text)" }}>
                      {progressPercentage}%
                    </span>
                  </div>
                  <div
                    className="w-full h-2 rounded-full overflow-hidden"
                    style={{ backgroundColor: "var(--surface2)" }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${progressPercentage}%`,
                        backgroundColor: progressPercentage === 100 ? "var(--credit)" : "var(--brand)",
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 mt-3 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleMarkAllEpisodes}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer"
                  style={{
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--border)",
                    color: "var(--text)",
                  }}
                >
                  <CheckCheck className="w-3.5 h-3.5" style={{ color: "var(--brand-text)" }} />
                  <span>Mark All</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetAllEpisodes}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer"
                  style={{
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--border)",
                    color: "var(--text-3)",
                  }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>

              {progressPercentage === 100 && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/12 px-2.5 py-1 rounded-lg border border-emerald-500/25">
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Completed</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Season Selector */}
        {loadingDetails ? (
          <div className="flex flex-col items-center justify-center py-16 gap-2.5" style={{ color: "var(--brand-text)" }}>
            <Loader2 className="w-7 h-7 animate-spin" />
            <span className="text-xs" style={{ color: "var(--text-3)" }}>
              Loading series seasons...
            </span>
          </div>
        ) : loadError ? (
          <div className="p-8 text-center flex flex-col items-center justify-center">
            <Film className="w-9 h-9 mb-2.5" style={{ color: "var(--text-3)" }} />
            <p className="text-xs mb-3 max-w-sm" style={{ color: "var(--text-3)" }}>
              {loadError}
            </p>
            <button
              type="button"
              onClick={() => {
                setLoadError(null);
                setLoadingDetails(true);
                fetchTvSeriesDetails(movie.tmdb_id)
                  .then((data) => {
                    setDetails(data);
                    const regular = (data.seasons || []).filter((s: TvSeason) => s.season_number > 0);
                    const first = regular[0] || data.seasons?.[0];
                    if (first) setSelectedSeasonNumber(first.season_number);
                  })
                  .catch(() => {
                    setLoadError("Could not find seasons/episodes for this title. It might be a standalone movie or TMDB rate limit.");
                  })
                  .finally(() => setLoadingDetails(false));
              }}
              className="px-4 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              Retry Loading
            </button>
          </div>
        ) : (
          <div
            className="px-4 sm:px-6 py-2.5 shrink-0 space-y-2.5"
            style={{
              backgroundColor: "var(--surface)",
            }}
          >
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5 scrollbar-none">
              {regularSeasons.map((season) => {
                const isActive = season.season_number === selectedSeasonNumber;
                const stat = getSeasonProgress(season);
                const sRating = seasonRatings[season.season_number];
                return (
                  <button
                    key={season.id || season.season_number}
                    id={`season-tab-${season.season_number}`}
                    type="button"
                    onClick={() => setSelectedSeasonNumber(season.season_number)}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all border flex items-center gap-1.5 shrink-0 cursor-pointer"
                    style={
                      isActive
                        ? {
                            backgroundColor: "var(--brand)",
                            color: "var(--brand-fg)",
                            borderColor: "var(--brand)",
                          }
                        : {
                            backgroundColor: "var(--surface2)",
                            color: stat.isAll ? "var(--text)" : "var(--text-2)",
                            borderColor: "var(--hairline)",
                          }
                    }
                  >
                    <span>{season.name || `Season ${season.season_number}`}</span>
                    <span
                      className="text-[10px] px-1.5 py-0.5 rounded font-semibold tabular-nums"
                      style={
                        isActive
                          ? { backgroundColor: "rgba(0,0,0,0.14)", color: "var(--brand-fg)" }
                          : { backgroundColor: "var(--surface)", color: "var(--text-3)" }
                      }
                    >
                      {stat.count}/{season.episode_count}
                    </span>
                    {sRating ? (
                      <span
                        className="text-[10px] font-bold tabular-nums"
                        style={{ color: isActive ? "var(--brand-fg)" : "var(--brand-text)" }}
                      >
                        ★{sRating}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {currentSeasonMeta && (
              <div className="flex items-center justify-between gap-2 pt-0.5 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-xs" style={{ color: "var(--text-3)" }}>
                    Rate:
                  </span>
                  <div
                    className="flex items-center gap-1 border px-2.5 py-1 rounded-xl"
                    style={{
                      backgroundColor: "var(--bg)",
                      borderColor: "var(--hairline)",
                    }}
                  >
                    <StarRating
                      value={seasonRatings[selectedSeasonNumber] || 0}
                      onChange={(val) => handleRateSeason(selectedSeasonNumber, val)}
                      size="sm"
                      allowHalf={true}
                      showValueText={true}
                    />
                  </div>
                </div>

                <button
                  id="season-mark-all-btn"
                  type="button"
                  onClick={() => handleToggleSeason(currentSeasonMeta)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer"
                  style={
                    currentSeasonProgress.isAll
                      ? {
                          backgroundColor: "var(--brand-soft)",
                          borderColor: "var(--brand-border)",
                          color: "var(--brand-text)",
                        }
                      : {
                          backgroundColor: "var(--surface2)",
                          borderColor: "var(--hairline)",
                          color: "var(--text)",
                        }
                  }
                >
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>{currentSeasonProgress.isAll ? `S${selectedSeasonNumber} Watched` : `Mark S${selectedSeasonNumber}`}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Episodes List */}
        <div id="episodes-container" className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
          {loadingEpisodes ? (
            <div className="flex flex-col items-center justify-center py-20 gap-2.5" style={{ color: "var(--brand-text)" }}>
              <Loader2 className="w-7 h-7 animate-spin" />
              <p className="text-xs" style={{ color: "var(--text-3)" }}>
                Loading episodes for Season {selectedSeasonNumber}...
              </p>
            </div>
          ) : currentEpisodes.length === 0 && !loadError && !loadingDetails ? (
            <div className="py-20 text-center text-xs" style={{ color: "var(--text-3)" }}>
              No episode details available for this season.
            </div>
          ) : (
            currentEpisodes.map((ep) => {
              const epKey = `S${selectedSeasonNumber}E${ep.episode_number}`;
              const isWatched = watchedEpisodes.has(epKey);
              const isExpanded = expandedEpisodeId === ep.id;
              const stillUrl = getStillUrl(ep.still_path);

              return (
                <div
                  key={ep.id}
                  id={`episode-card-${epKey}`}
                  className="group apple-card rounded-2xl p-3.5 sm:p-4 transition-all duration-200"
                  style={
                    isWatched
                      ? { borderColor: "var(--brand-border)" }
                      : undefined
                  }
                >
                  <div className="flex gap-3.5 sm:gap-4 items-start">
                    <div
                      className="relative w-22 sm:w-28 h-16 sm:h-18 rounded-xl overflow-hidden shrink-0 border flex items-center justify-center"
                      style={{
                        backgroundColor: "var(--surface2)",
                        borderColor: "var(--hairline)",
                      }}
                    >
                      {stillUrl ? (
                        <img
                          src={stillUrl}
                          alt={ep.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <Film className="w-6 h-6" style={{ color: "var(--text-3)" }} />
                      )}
                      <span className="absolute bottom-1 left-1 bg-black/75 backdrop-blur-xs text-[10px] font-bold text-white px-1.5 py-0.5 rounded-md tabular-nums">
                        E{ep.episode_number}
                      </span>
                    </div>

                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm sm:text-base font-bold leading-tight line-clamp-1" style={{ color: "var(--text)" }}>
                        {ep.name || `Episode ${ep.episode_number}`}
                      </h4>

                      <div className="flex items-center gap-2.5 mt-1 text-xs font-medium flex-wrap" style={{ color: "var(--text-3)" }}>
                        {ep.air_date && (
                          <span className="flex items-center gap-1 tabular-nums">
                            <Calendar className="w-3.5 h-3.5" />
                            {ep.air_date}
                          </span>
                        )}
                        {ep.runtime && ep.runtime > 0 && (
                          <span className="flex items-center gap-1 tabular-nums">
                            <Clock className="w-3.5 h-3.5" />
                            {ep.runtime}m
                          </span>
                        )}
                        {ep.vote_average > 0 && (
                          <span className="flex items-center gap-1 font-bold tabular-nums" style={{ color: "var(--brand-text)" }}>
                            <Star className="w-3 h-3" style={{ fill: "var(--brand)", color: "var(--brand)" }} />
                            {ep.vote_average.toFixed(1)}
                          </span>
                        )}
                      </div>

                      {ep.overview && (
                        <div className="mt-1.5">
                          <p
                            className={`text-xs leading-relaxed transition-all ${
                              isExpanded ? "" : "line-clamp-2"
                            }`}
                            style={{ color: "var(--text-2)" }}
                          >
                            {ep.overview}
                          </p>
                          {ep.overview.length > 80 && (
                            <button
                              type="button"
                              onClick={() => setExpandedEpisodeId(isExpanded ? null : ep.id)}
                              className="text-[11px] font-semibold mt-1 inline-flex items-center gap-1 cursor-pointer"
                              style={{ color: "var(--brand-text)" }}
                            >
                              {isExpanded ? (
                                <>
                                  <span>Show less</span>
                                  <ChevronUp className="w-3 h-3" />
                                </>
                              ) : (
                                <>
                                  <span>Read more</span>
                                  <ChevronDown className="w-3 h-3" />
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="shrink-0 flex flex-col items-end gap-1.5">
                      <button
                        id={`check-episode-${epKey}`}
                        type="button"
                        onClick={() => handleToggleEpisode(selectedSeasonNumber, ep.episode_number)}
                        className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center border transition-all cursor-pointer active:scale-95"
                        style={
                          isWatched
                            ? {
                                backgroundColor: "var(--brand)",
                                color: "var(--brand-fg)",
                                borderColor: "var(--brand)",
                              }
                            : {
                                backgroundColor: "var(--surface2)",
                                color: "var(--text-3)",
                                borderColor: "var(--hairline)",
                              }
                        }
                        title={isWatched ? "Mark unwatched" : "Mark watched"}
                      >
                        {isWatched ? (
                          <Check className="w-5 h-5 stroke-[3]" />
                        ) : (
                          <Circle className="w-5 h-5 stroke-[1.5]" />
                        )}
                      </button>

                      {!isWatched && ep.episode_number > 1 && (
                        <button
                          type="button"
                          onClick={() => handleMarkUpToEpisode(selectedSeasonNumber, ep.episode_number)}
                          className="text-[10px] font-medium border px-2 py-0.5 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                          style={{
                            backgroundColor: "var(--surface2)",
                            borderColor: "var(--hairline)",
                            color: "var(--text-2)",
                          }}
                          title={`Mark episodes 1 through ${ep.episode_number} as watched`}
                        >
                          Up to E{ep.episode_number}
                        </button>
                      )}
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
};
