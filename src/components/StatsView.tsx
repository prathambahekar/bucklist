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

  if (watched.length === 0) {
    return (
      <div
        id="stats-empty-state"
        className="border rounded-3xl p-6 text-center max-w-sm mx-auto my-2 space-y-3"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          boxShadow: "var(--shadow)",
        }}
      >
        <div
          className="w-10 h-10 rounded-2xl border flex items-center justify-center mx-auto"
          style={{
            backgroundColor: "var(--brand-soft)",
            borderColor: "var(--brand-border)",
            color: "var(--brand-text)",
          }}
        >
          <Award className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h3 className="text-sm font-bold" style={{ color: "var(--text)" }}>
            {isGaming ? "No Played Games Yet" : "No Watched History Yet"}
          </h3>
          <p className="text-xs leading-relaxed" style={{ color: "var(--text-3)" }}>
            {isGaming
              ? "Mark games as played to unlock playtime, platform, and genre stats."
              : "Mark movies and series as watched to unlock viewing stats."}
          </p>
        </div>
        {onNavigateToWatchlist && (
          <button
            type="button"
            onClick={onNavigateToWatchlist}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold text-xs shadow-xs transition-all cursor-pointer active:scale-[0.98]"
            style={{
              backgroundColor: "var(--brand)",
              color: "var(--brand-fg)",
            }}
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
      {/* Hero Banner */}
      <div
        className="border rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          boxShadow: "var(--shadow)",
        }}
      >
        <div className="flex items-center gap-3.5">
          <div
            className="w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0"
            style={{
              backgroundColor: "var(--brand-soft)",
              borderColor: "var(--brand-border)",
              color: "var(--brand-text)",
            }}
          >
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              <span
                className="text-2xl font-bold tracking-tight leading-none tabular-nums"
                style={{ color: "var(--text)" }}
              >
                {statsSummary.totalHours}
              </span>
              <span
                className="text-xs font-bold uppercase tracking-wider"
                style={{ color: "var(--brand-text)" }}
              >
                {isGaming ? "Hours Played" : "Hours Watched"}
              </span>
              <span
                className="text-[11px] font-medium hidden sm:inline tabular-nums"
                style={{ color: "var(--text-3)" }}
              >
                (~{(statsSummary.totalHours / 24).toFixed(1)} days)
              </span>
            </div>
            <p className="text-[11px] mt-1" style={{ color: "var(--text-3)" }}>
              Across{" "}
              <span className="font-semibold" style={{ color: "var(--text)" }}>
                {statsSummary.totalWatchedCount} {isGaming ? (statsSummary.totalWatchedCount === 1 ? "game" : "games") : "titles"}
              </span>
              {isGaming ? (
                <>
                  {statsSummary.beatenCount > 0 && ` (${statsSummary.beatenCount} beaten`}
                  {statsSummary.droppedCount > 0 && `, ${statsSummary.droppedCount} dropped`}
                  {(statsSummary.beatenCount > 0 || statsSummary.droppedCount > 0) && ")"}
                  {statsSummary.avgMetacritic !== null && (
                    <>
                      {" "}•{" "}
                      <span className="font-semibold tabular-nums" style={{ color: "var(--text)" }}>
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
                  {" "}•{" "}
                  <span className="font-semibold tabular-nums" style={{ color: "var(--brand-text)" }}>
                    {statsSummary.avgRating}★ avg
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Time Filter Segmented Control */}
        <div
          className="grid grid-cols-4 w-full sm:w-auto sm:inline-flex items-center gap-0.5 p-1 rounded-xl border text-[11px] shrink-0"
          style={{
            backgroundColor: "var(--surface2)",
            borderColor: "var(--hairline)",
          }}
        >
          {(
            [
              { id: "all", label: "All Time" },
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
              className={`min-h-[38px] sm:min-h-[28px] px-2 sm:px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer whitespace-nowrap ${
                timeFilter === f.id ? "shadow-xs" : "hover:opacity-90"
              }`}
              style={
                timeFilter === f.id
                  ? { backgroundColor: "var(--brand)", color: "var(--brand-fg)" }
                  : { color: "var(--text-2)" }
              }
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Collapsible Charts Toggle Button */}
      <button
        type="button"
        id="stats-toggle-charts-btn"
        onClick={() => setChartsExpanded(!chartsExpanded)}
        className="w-full flex items-center justify-between px-4 py-2.5 rounded-2xl border transition-all cursor-pointer group"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          color: "var(--text)",
          boxShadow: "var(--shadow-xs)",
        }}
      >
        <div className="flex items-center gap-2 text-xs font-semibold">
          <BarChart2
            className="w-4 h-4 group-hover:scale-105 transition-transform"
            style={{ color: "var(--brand-text)" }}
          />
          <span>{chartsExpanded ? "Hide Visual Charts & Graphs" : "View Visual Charts & Breakdown"}</span>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: "var(--text-3)" }}>
          <span>{chartsExpanded ? "Collapse" : "Expand"}</span>
          {chartsExpanded ? (
            <ChevronUp className="w-3.5 h-3.5" style={{ color: "var(--brand-text)" }} />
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
            <div
              className="border rounded-3xl p-4 space-y-2"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
                boxShadow: "var(--shadow-xs)",
              }}
            >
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
            <div
              className="border rounded-3xl p-4 space-y-2"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
                boxShadow: "var(--shadow-xs)",
              }}
            >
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
            <div
              className="border rounded-3xl p-4 space-y-2"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
                boxShadow: "var(--shadow-xs)",
              }}
            >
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
            <div
              className="border rounded-3xl p-4 space-y-2"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
                boxShadow: "var(--shadow-xs)",
              }}
            >
              <div className="flex items-center justify-between pb-1">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" style={{ color: "var(--brand-text)" }} />
                  <h3 className="text-xs font-bold" style={{ color: "var(--text)" }}>
                    Rating Curve (1★ - 5★)
                  </h3>
                </div>
                <span className="text-[10px]" style={{ color: "var(--text-3)" }}>
                  Distribution
                </span>
              </div>

              <div className="h-40 w-full flex items-end justify-between gap-3 pt-4 pb-1 px-4">
                {statsSummary.ratingHistogram.map((item) => {
                  const heightPct = item.count > 0 ? Math.max(15, (item.count / maxHistCount) * 100) : 4;
                  return (
                    <div key={item.stars} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group">
                      <span
                        className="text-[10px] font-semibold tabular-nums"
                        style={{ color: "var(--text-3)" }}
                      >
                        {item.count}
                      </span>
                      <div
                        className="w-full max-w-[28px] h-24 rounded-t-md flex items-end overflow-hidden"
                        style={{ backgroundColor: "var(--surface2)" }}
                      >
                        <div
                          className="w-full rounded-t-md transition-all duration-300 group-hover:brightness-110"
                          style={{
                            height: `${heightPct}%`,
                            backgroundColor: item.color,
                          }}
                        />
                      </div>
                      <span className="text-[11px] font-bold" style={{ color: "var(--text)" }}>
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
