import React, { useMemo, useState } from "react";
import {
  Clock,
  Film,
  Sparkles,
  Star,
  Award,
  Flame,
  ChevronDown,
  ChevronUp,
  BarChart2,
  Gamepad2,
  Users,
} from "lucide-react";
import type { WatchlistMovie, AppMode } from "../types";
import type { TvProgressMap } from "../lib/storage";

interface StatsViewProps {
  watched: WatchlistMovie[];
  movies: WatchlistMovie[];
  tvProgressMap: TvProgressMap;
  onNavigateToWatchlist?: () => void;
  appMode?: AppMode;
}

const TYPE_COLORS: Record<string, string> = {
  Movies: "#f5c518",
  "TV Series": "#007aff",
  Anime: "#ff2d55",
};

const PLATFORM_PALETTE = [
  "#30d158",
  "#007aff",
  "#ff9500",
  "#ff3b30",
  "#af52de",
  "#5ac8fa",
];

export const StatsView: React.FC<StatsViewProps> = ({
  watched,
  tvProgressMap,
  onNavigateToWatchlist,
  appMode = "cinema",
}) => {
  const isGaming = appMode === "gaming";
  const [timeFilter, setTimeFilter] = useState<"all" | "year" | "month" | "week">("all");
  const [chartsExpanded, setChartsExpanded] = useState<boolean>(false);
  const [hoveredDonutIdx, setHoveredDonutIdx] = useState<number | null>(null);

  const isItemAnime = (item: WatchlistMovie) => {
    return (
      (item.genres || []).some(
        (g) =>
          g.toLowerCase().includes("anime") ||
          g.toLowerCase().includes("animation")
      ) ||
      (item.platforms || []).some((p) => p.toLowerCase().includes("crunchy"))
    );
  };

  const isItemTv = (item: WatchlistMovie) => {
    return item.media_type === "tv";
  };

  const filteredWatched = useMemo(() => {
    if (timeFilter === "all") return watched;
    const now = new Date();
    const currentYear = now.getFullYear().toString();
    const currentMonth = `${currentYear}-${String(now.getMonth() + 1).padStart(2, "0")}`;

    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const sevenDaysAgoStr = sevenDaysAgo.toISOString().split("T")[0];

    return watched.filter((m) => {
      const date = m.watched_date || "";
      if (timeFilter === "week") {
        return date >= sevenDaysAgoStr;
      }
      if (timeFilter === "month") {
        return date.startsWith(currentMonth);
      }
      if (timeFilter === "year") {
        if (date) return date.startsWith(currentYear);
        return m.release_year === currentYear;
      }
      return true;
    });
  }, [watched, timeFilter]);

  const statsSummary = useMemo(() => {
    let movieCount = 0;
    let seriesCount = 0;
    let animeCount = 0;
    let totalEpisodesLogged = 0;
    let totalEstimatedMinutes = 0;
    let totalGameHours = 0;
    let totalMetacriticSum = 0;
    let metacriticCount = 0;
    let beatenCount = 0;
    let droppedCount = 0;
    let totalRatingSum = 0;
    let ratedCount = 0;

    const genreScores: Record<string, { totalRating: number; count: number }> = {};
    const platformCounts: Record<string, number> = {};
    const ratingDist: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const monthlyActivity: Record<string, number> = {};

    filteredWatched.forEach((item) => {
      if (isGaming) {
        if (item.play_status === "dropped") droppedCount += 1;
        else beatenCount += 1;

        if (typeof item.hours_played === "number" && item.hours_played > 0) {
          totalGameHours += item.hours_played;
        } else if (typeof item.playtime_hours === "number" && item.playtime_hours > 0) {
          totalGameHours += item.playtime_hours;
        } else {
          totalGameHours += 20;
        }

        if (typeof item.metacritic === "number" && item.metacritic > 0) {
          totalMetacriticSum += item.metacritic;
          metacriticCount += 1;
        }
      } else {
        const isAnime = isItemAnime(item);
        const isTv = isItemTv(item);

        if (isAnime) {
          animeCount += 1;
        } else if (isTv) {
          seriesCount += 1;
        } else {
          movieCount += 1;
        }

        if (isTv || isAnime) {
          const progress = tvProgressMap[item.tmdb_id];
          const epCount = progress?.watchedEpisodes?.length || 0;
          if (epCount > 0) {
            totalEpisodesLogged += epCount;
            totalEstimatedMinutes += epCount * (isAnime ? 24 : 45);
          } else {
            const fallbackEpisodes = 10;
            totalEpisodesLogged += fallbackEpisodes;
            totalEstimatedMinutes += fallbackEpisodes * (isAnime ? 24 : 45);
          }
        } else {
          totalEstimatedMinutes += 110;
        }
      }

      if (item.rating && item.rating > 0) {
        totalRatingSum += item.rating;
        ratedCount += 1;
        const rounded = Math.round(item.rating);
        if (rounded >= 1 && rounded <= 5) {
          ratingDist[rounded] = (ratingDist[rounded] || 0) + 1;
        }
      }

      (item.genres || []).forEach((g) => {
        if (!genreScores[g]) {
          genreScores[g] = { totalRating: 0, count: 0 };
        }
        genreScores[g].count += 1;
        if (item.rating) {
          genreScores[g].totalRating += item.rating;
        }
      });

      const venue = item.watched_source || "ott";
      let venueKey = isGaming ? "PC" : "OTT";
      if (isGaming) {
        venueKey = item.watched_platform || (item.platforms && item.platforms[0]) || "PC";
      } else if (venue === "theatre") {
        venueKey = "Theatre";
      } else if (venue === "other") {
        venueKey = item.watched_platform || "Other";
      } else {
        venueKey = item.watched_platform || "OTT";
      }
      platformCounts[venueKey] = (platformCounts[venueKey] || 0) + 1;

      if (item.watched_date) {
        const monthKey = item.watched_date.slice(0, 7);
        monthlyActivity[monthKey] = (monthlyActivity[monthKey] || 0) + 1;
      }
    });

    const totalHours = isGaming ? Math.round(totalGameHours) : Math.round(totalEstimatedMinutes / 60);
    const avgRating = ratedCount > 0 ? (totalRatingSum / ratedCount).toFixed(1) : "—";
    const avgMetacritic = metacriticCount > 0 ? Math.round(totalMetacriticSum / metacriticCount) : null;

    const genreArray = Object.entries(genreScores).map(([name, data]) => ({
      name,
      count: data.count,
      avgRating: data.count > 0 && data.totalRating > 0 ? parseFloat((data.totalRating / data.count).toFixed(1)) : 0,
    }));

    const topRatedGenres = [...genreArray]
      .filter((g) => g.avgRating > 0)
      .sort((a, b) => b.avgRating - a.avgRating || b.count - a.count)
      .slice(0, 5);

    const mostWatchedGenres = [...genreArray]
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const typeDistribution = isGaming
      ? Object.entries(platformCounts)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([name, value], idx) => ({
            name,
            value,
            color: PLATFORM_PALETTE[idx % PLATFORM_PALETTE.length],
          }))
      : [
          { name: "Movies", value: movieCount, color: TYPE_COLORS.Movies },
          { name: "TV Series", value: seriesCount, color: TYPE_COLORS["TV Series"] },
          { name: "Anime", value: animeCount, color: TYPE_COLORS.Anime },
        ].filter((t) => t.value > 0);

    const ratingHistogram = [
      { stars: "5★", count: ratingDist[5], color: "#34c759" },
      { stars: "4★", count: ratingDist[4], color: "#007aff" },
      { stars: "3★", count: ratingDist[3], color: "#f5c518" },
      { stars: "2★", count: ratingDist[2], color: "#ff9500" },
      { stars: "1★", count: ratingDist[1], color: "#ff3b30" },
    ];

    return {
      totalWatchedCount: filteredWatched.length,
      movieCount,
      seriesCount,
      animeCount,
      beatenCount,
      droppedCount,
      avgMetacritic,
      totalEpisodesLogged,
      totalHours,
      avgRating,
      ratedCount,
      topRatedGenres,
      mostWatchedGenres,
      typeDistribution,
      ratingHistogram,
    };
  }, [filteredWatched, tvProgressMap, isGaming]);

  const watchedTogetherStats = useMemo(() => {
    const friendMap = new Map<
      string,
      { key: string; name: string; photo: string; count: number; ratingSum: number; ratedCount: number }
    >();
    let total = 0;
    let totalRatingSum = 0;
    let totalRatedCount = 0;

    filteredWatched.forEach((item) => {
      const rawName = (item.watched_with_name || "").trim();
      if (!rawName) return;
      total += 1;
      const key = rawName.toLowerCase();
      const rating = typeof item.rating === "number" && item.rating > 0 ? item.rating : null;
      if (rating !== null) {
        totalRatingSum += rating;
        totalRatedCount += 1;
      }

      const existing = friendMap.get(key);
      if (existing) {
        existing.count += 1;
        if (!existing.photo && item.watched_with_photo) {
          existing.photo = item.watched_with_photo;
        }
        if (rating !== null) {
          existing.ratingSum += rating;
          existing.ratedCount += 1;
        }
      } else {
        friendMap.set(key, {
          key,
          name: rawName,
          photo: item.watched_with_photo || "",
          count: 1,
          ratingSum: rating ?? 0,
          ratedCount: rating !== null ? 1 : 0,
        });
      }
    });

    const friends = Array.from(friendMap.values())
      .map((f) => ({
        key: f.key,
        name: f.name,
        photo: f.photo,
        count: f.count,
        avgRating: f.ratedCount > 0 ? (f.ratingSum / f.ratedCount).toFixed(1) : null,
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

    return {
      total,
      avgRating: totalRatedCount > 0 ? (totalRatingSum / totalRatedCount).toFixed(1) : null,
      friends,
    };
  }, [filteredWatched]);

  if (watched.length === 0) {
    return (
      <div
        id="stats-empty-state"
        className="brand-ambient-card rounded-3xl p-7 text-center max-w-sm mx-auto my-2 space-y-3"
      >
        <div
          className="w-11 h-11 rounded-2xl flex items-center justify-center mx-auto bg-[var(--brand-soft)] text-[var(--brand-text)]"
        >
          <Award className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-[var(--text)]">
            {isGaming ? "No Played Games Yet" : "No Watched History Yet"}
          </h3>
          <p className="text-xs leading-relaxed text-[var(--text-3)]">
            {isGaming
              ? "Mark games as played to unlock playtime, platform, and genre stats."
              : "Mark movies and series as watched to unlock viewing stats."}
          </p>
        </div>
        {onNavigateToWatchlist && (
          <button
            type="button"
            onClick={onNavigateToWatchlist}
            className="inline-flex items-center gap-1.5 h-[36px] px-4 rounded-full font-semibold text-xs bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] shadow-[0_3px_12px_var(--brand-shadow)] transition-all cursor-pointer active:scale-[0.97]"
          >
            {isGaming ? <Gamepad2 className="w-3.5 h-3.5" /> : <Film className="w-3.5 h-3.5" />}
            <span>{isGaming ? "Go to Backlog" : "Go to Watchlist"}</span>
          </button>
        )}
      </div>
    );
  }

  const totalTypeCount = statsSummary.typeDistribution.reduce((acc, curr) => acc + curr.value, 0);
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  let accumulatedOffset = 0;

  const maxHistCount = Math.max(1, ...statsSummary.ratingHistogram.map((h) => h.count));
  const maxGenreCount = Math.max(1, ...statsSummary.mostWatchedGenres.map((g) => g.count));

  return (
    <div id="stats-dashboard" className="w-full space-y-3 animate-in fade-in duration-200">
      {/* Hero Banner with signature directional brand wash */}
      <div className="brand-ambient-card rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 bg-[var(--brand-soft)] text-[var(--brand-text)]">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold tracking-[-0.03em] leading-none tabular-nums text-[var(--text)]">
                {statsSummary.totalHours}
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--brand-text)]">
                {isGaming ? "Hours Played" : "Hours Watched"}
              </span>
              <span className="text-[11px] font-medium hidden sm:inline tabular-nums text-[var(--text-3)]">
                ~{(statsSummary.totalHours / 24).toFixed(1)} days
              </span>
            </div>
            <p className="text-xs mt-1.5 text-[var(--text-3)]">
              Across{" "}
              <span className="font-semibold text-[var(--text)]">
                {statsSummary.totalWatchedCount} {isGaming ? (statsSummary.totalWatchedCount === 1 ? "game" : "games") : "titles"}
              </span>
              {isGaming ? (
                <>
                  {statsSummary.beatenCount > 0 && ` (${statsSummary.beatenCount} beaten`}
                  {statsSummary.droppedCount > 0 && `, ${statsSummary.droppedCount} dropped`}
                  {(statsSummary.beatenCount > 0 || statsSummary.droppedCount > 0) && ")"}
                  {statsSummary.avgMetacritic !== null && (
                    <>
                      {" "}·{" "}
                      <span className="font-semibold tabular-nums text-[var(--text)]">
                        {statsSummary.avgMetacritic} avg Meta
                      </span>
                    </>
                  )}
                </>
              ) : (
                <>
                  {statsSummary.movieCount > 0 && ` (${statsSummary.movieCount} movies`}
                  {statsSummary.seriesCount > 0 && `, ${statsSummary.seriesCount} shows`}
                  {statsSummary.animeCount > 0 && `, ${statsSummary.animeCount} anime`}
                  {(statsSummary.movieCount > 0 || statsSummary.seriesCount > 0 || statsSummary.animeCount > 0) && ")"}
                </>
              )}
              {statsSummary.avgRating !== "—" && (
                <>
                  {" "}·{" "}
                  <span className="font-semibold tabular-nums text-[var(--brand-text)]">
                    {statsSummary.avgRating}★ avg
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Classic iOS Segmented Control */}
        <div className="grid grid-cols-4 w-full sm:w-auto sm:inline-flex items-center gap-0.5 p-1 rounded-full bg-[var(--surface2)]/90 text-[11px] shrink-0">
          {(
            [
              { id: "all", label: "All" },
              { id: "year", label: String(new Date().getFullYear()) },
              { id: "month", label: "Month" },
              { id: "week", label: "Week" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              id={`stats-filter-${f.id}`}
              onClick={() => setTimeFilter(f.id)}
              className={`min-h-[34px] sm:min-h-[28px] px-2.5 sm:px-3 rounded-full font-semibold transition-all cursor-pointer whitespace-nowrap ${
                timeFilter === f.id
                  ? "bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow-xs)]"
                  : "text-[var(--text-3)] hover:text-[var(--text)]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Watched Together Card */}
      {watchedTogetherStats.total > 0 && (
        <div
          id="stats-watched-together-card"
          className="rounded-3xl p-4 sm:p-5 bg-[var(--surface)] shadow-[var(--shadow-xs)] space-y-3"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[var(--brand-soft)] flex items-center justify-center shrink-0">
                <Users className="w-4 h-4 text-[var(--brand-text)]" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs font-bold text-[var(--text)] leading-tight">
                  {isGaming ? "Played Together" : "Watched Together"}
                </h3>
                <p className="text-[11px] text-[var(--text-3)] mt-0.5 tabular-nums">
                  {watchedTogetherStats.total}{" "}
                  {isGaming
                    ? watchedTogetherStats.total === 1
                      ? "game"
                      : "games"
                    : watchedTogetherStats.total === 1
                    ? "title"
                    : "titles"}
                  {watchedTogetherStats.avgRating && (
                    <>
                      {" "}·{" "}
                      <span className="font-semibold text-[var(--brand-text)]">
                        {watchedTogetherStats.avgRating}★ avg
                      </span>
                    </>
                  )}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            {watchedTogetherStats.friends.map((friend) => {
              const initial = (friend.name || "?").trim().charAt(0).toUpperCase();
              return (
                <div
                  key={friend.key}
                  className="flex items-center justify-between gap-3 px-2.5 py-2 rounded-2xl bg-[var(--surface2)]/65"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {friend.photo ? (
                      <img
                        src={friend.photo}
                        alt={friend.name}
                        referrerPolicy="no-referrer"
                        className="w-7 h-7 rounded-full object-cover ring-[1.5px] ring-[var(--brand)] shrink-0 bg-[var(--surface2)]"
                      />
                    ) : (
                      <div className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold bg-[var(--brand-soft)] text-[var(--brand-text)] ring-[1.5px] ring-[var(--brand)] shrink-0">
                        {initial}
                      </div>
                    )}
                    <span className="text-[13px] font-semibold text-[var(--text)] truncate">
                      {friend.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 tabular-nums">
                    <span className="text-[11px] sm:text-[11.5px] font-medium text-[var(--text-3)] whitespace-nowrap">
                      {friend.count}{" "}
                      {isGaming
                        ? friend.count === 1
                          ? "game"
                          : "games"
                        : friend.count === 1
                        ? "title"
                        : "titles"}
                    </span>
                    {friend.avgRating && (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--brand-soft)] text-[var(--brand-text)] whitespace-nowrap">
                        {friend.avgRating}★
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Collapsible Charts Toggle Button */}
      <button
        type="button"
        id="stats-toggle-charts-btn"
        onClick={() => setChartsExpanded(!chartsExpanded)}
        className="w-full flex items-center justify-between px-4 py-3 rounded-2xl bg-[var(--surface)] shadow-[var(--shadow-xs)] hover:bg-[var(--card-hover)] transition-all cursor-pointer group"
      >
        <div className="flex items-center gap-2.5 text-xs font-semibold text-[var(--text)]">
          <div className="w-7 h-7 rounded-xl bg-[var(--brand-soft)] flex items-center justify-center">
            <BarChart2 className="w-3.5 h-3.5 text-[var(--brand-text)]" />
          </div>
          <span>{chartsExpanded ? "Hide Charts & Breakdown" : "Charts & Breakdown"}</span>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-3)]">
          <span>{chartsExpanded ? "Hide" : "Show"}</span>
          {chartsExpanded ? (
            <ChevronUp className="w-3.5 h-3.5 text-[var(--brand-text)]" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </div>
      </button>

      {/* COLLAPSIBLE CHARTS SECTION */}
      {chartsExpanded && (
        <div className="space-y-3 animate-in fade-in slide-in-from-top-1 duration-200">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Format Donut */}
            <div className="rounded-3xl p-4 sm:p-5 space-y-2 bg-[var(--surface)] shadow-[var(--shadow-xs)]">
              <div className="flex items-center justify-between pb-1">
                <div className="flex items-center gap-1.5">
                  {isGaming ? (
                    <Gamepad2 className="w-3.5 h-3.5" style={{ color: "var(--brand-text)" }} />
                  ) : (
                    <Film className="w-3.5 h-3.5" style={{ color: "var(--brand-text)" }} />
                  )}
                  <h3 className="text-xs font-bold" style={{ color: "var(--text)" }}>
                    {isGaming ? "By Platform" : "Movies vs. Series"}
                  </h3>
                </div>
                <span className="text-[10px]" style={{ color: "var(--text-3)" }}>
                  Breakdown
                </span>
              </div>

              <div className="min-h-44 w-full flex flex-col items-center justify-center py-1">
                {statsSummary.typeDistribution.length > 0 ? (
                  <div className="w-full flex flex-col sm:flex-row items-center justify-around gap-4 sm:gap-2">
                    <div className="relative w-28 h-28 flex items-center justify-center shrink-0">
                      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                        {statsSummary.typeDistribution.map((item, idx) => {
                          const percent = item.value / totalTypeCount;
                          const dashLength = percent * circumference;
                          const offset = accumulatedOffset;
                          accumulatedOffset += dashLength;
                          const isHovered = hoveredDonutIdx === idx;

                          return (
                            <circle
                              key={item.name}
                              cx="50"
                              cy="50"
                              r={radius}
                              fill="transparent"
                              stroke={item.color}
                              strokeWidth={isHovered ? "14" : "11"}
                              strokeDasharray={`${dashLength} ${circumference - dashLength}`}
                              strokeDashoffset={-offset}
                              className="transition-all duration-200 cursor-pointer"
                              onMouseEnter={() => setHoveredDonutIdx(idx)}
                              onMouseLeave={() => setHoveredDonutIdx(null)}
                            />
                          );
                        })}
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                        <span
                          className="text-base font-bold leading-none tabular-nums"
                          style={{ color: "var(--text)" }}
                        >
                          {totalTypeCount}
                        </span>
                        <span
                          className="text-[9px] font-semibold uppercase"
                          style={{ color: "var(--text-3)" }}
                        >
                          {isGaming ? "Games" : "Titles"}
                        </span>
                      </div>
                    </div>

                    <div className="w-full sm:w-auto space-y-1.5 text-xs">
                      {statsSummary.typeDistribution.map((item, idx) => {
                        const pct = Math.round((item.value / totalTypeCount) * 100);
                        return (
                          <div
                            key={item.name}
                            onMouseEnter={() => setHoveredDonutIdx(idx)}
                            onMouseLeave={() => setHoveredDonutIdx(null)}
                            className="flex items-center gap-2 px-2 py-1 rounded-lg transition-colors cursor-pointer"
                            style={{
                              backgroundColor: hoveredDonutIdx === idx ? "var(--surface2)" : "transparent",
                            }}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="font-medium" style={{ color: "var(--text)" }}>
                              {item.name}
                            </span>
                            <span
                              className="font-semibold ml-auto tabular-nums"
                              style={{ color: "var(--text-3)" }}
                            >
                              {item.value} ({pct}%)
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs" style={{ color: "var(--text-3)" }}>
                    No data available
                  </p>
                )}
              </div>
            </div>

            {/* Top Rated Genres */}
            <div className="rounded-3xl p-4 sm:p-5 space-y-2 bg-[var(--surface)] shadow-[var(--shadow-xs)]">
              <div className="flex items-center justify-between pb-1">
                <div className="flex items-center gap-1.5">
                  <Star
                    className="w-3.5 h-3.5"
                    style={{ color: "var(--brand)", fill: "var(--brand)" }}
                  />
                  <h3 className="text-xs font-bold" style={{ color: "var(--text)" }}>
                    Top-Rated Genres
                  </h3>
                </div>
                <span className="text-[10px]" style={{ color: "var(--text-3)" }}>
                  Average Stars
                </span>
              </div>

              <div className="h-44 w-full flex flex-col justify-center gap-2.5 px-1">
                {statsSummary.topRatedGenres.length > 0 ? (
                  statsSummary.topRatedGenres.map((genre) => {
                    const widthPct = Math.min(100, Math.max(10, (genre.avgRating / 5) * 100));
                    return (
                      <div key={genre.name} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span
                            className="font-medium truncate max-w-[140px]"
                            style={{ color: "var(--text)" }}
                          >
                            {genre.name}
                          </span>
                          <span
                            className="font-bold flex items-center gap-1 tabular-nums"
                            style={{ color: "var(--brand-text)" }}
                          >
                            {genre.avgRating}★{" "}
                            <span
                              className="text-[10px] font-normal"
                              style={{ color: "var(--text-3)" }}
                            >
                              ({genre.count})
                            </span>
                          </span>
                        </div>
                        <div
                          className="w-full h-2 rounded-full overflow-hidden"
                          style={{ backgroundColor: "var(--surface2)" }}
                        >
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${widthPct}%`,
                              backgroundColor: "var(--brand)",
                            }}
                          />
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div
                    className="h-full flex items-center justify-center text-xs"
                    style={{ color: "var(--text-3)" }}
                  >
                    Rate items to view top genres
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Most Watched Genres */}
            <div className="rounded-3xl p-4 sm:p-5 space-y-2 bg-[var(--surface)] shadow-[var(--shadow-xs)]">
              <div className="flex items-center justify-between pb-1">
                <div className="flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-orange-500" />
                  <h3 className="text-xs font-bold" style={{ color: "var(--text)" }}>
                    {isGaming ? "Most Played Genres" : "Most Watched Genres"}
                  </h3>
                </div>
                <span className="text-[10px]" style={{ color: "var(--text-3)" }}>
                  By Count
                </span>
              </div>

              <div className="h-40 w-full flex flex-col justify-center gap-2.5 px-1">
                {statsSummary.mostWatchedGenres.length > 0 ? (
                  statsSummary.mostWatchedGenres.map((genre) => {
                    const widthPct = Math.min(100, Math.max(12, (genre.count / maxGenreCount) * 100));
                    return (
                      <div key={genre.name} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span
                            className="font-medium truncate max-w-[150px]"
                            style={{ color: "var(--text)" }}
                          >
                            {genre.name}
                          </span>
                          <span className="text-[#007aff] dark:text-[#0a84ff] font-bold text-[11px] tabular-nums">
                            {genre.count} {genre.count === 1 ? "title" : "titles"}
                          </span>
                        </div>
                        <div
                          className="w-full h-2 rounded-full overflow-hidden"
                          style={{ backgroundColor: "var(--surface2)" }}
                        >
                          <div
                            className="h-full bg-[#007aff] dark:bg-[#0a84ff] rounded-full transition-all duration-300"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div
                    className="h-full flex items-center justify-center text-xs"
                    style={{ color: "var(--text-3)" }}
                  >
                    No genre data available
                  </div>
                )}
              </div>
            </div>

            {/* Ratings Histogram */}
            <div className="rounded-3xl p-4 sm:p-5 space-y-2 bg-[var(--surface)] shadow-[var(--shadow-xs)]">
              <div className="flex items-center justify-between pb-1">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--brand-text)]" />
                  <h3 className="text-xs font-bold text-[var(--text)]">
                    Rating Curve (1★ – 5★)
                  </h3>
                </div>
                <span className="text-[10px] text-[var(--text-3)]">
                  Distribution
                </span>
              </div>

              <div className="h-40 w-full flex items-end justify-between gap-3 pt-4 pb-1 px-4">
                {statsSummary.ratingHistogram.map((item) => {
                  const heightPct = item.count > 0 ? Math.max(15, (item.count / maxHistCount) * 100) : 6;
                  return (
                    <div key={item.stars} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group">
                      <span className="text-[10px] font-semibold tabular-nums text-[var(--text-3)]">
                        {item.count}
                      </span>
                      <div className="w-full max-w-[26px] h-24 rounded-full flex items-end overflow-hidden bg-[var(--surface2)]">
                        <div
                          className="w-full rounded-full transition-all duration-300 group-hover:brightness-110"
                          style={{
                            height: `${heightPct}%`,
                            backgroundColor: item.color,
                          }}
                        />
                      </div>
                      <span className="text-[11px] font-bold text-[var(--text)]">
                        {item.stars}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
