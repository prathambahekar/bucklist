import React, { useState } from "react";
import {
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Film,
  Tv,
  Sparkles,
  Calendar,
  CalendarRange,
  CalendarDays,
} from "lucide-react";
import {
  type PriorityLevel,
  type WatchedCategory,
  type TimelinePeriod,
  type AppMode,
  type GamePlayStatus,
  PRIORITY_CONFIGS,
  PRIORITY_ORDER,
  getPriorityLabel,
} from "../types";
import { getPlatformAccentTheme } from "./OttBadge";

interface FilterDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  tab: "towatch" | "watched" | "settings";
  appMode?: AppMode;
  selectedPriorityFilter: PriorityLevel | "all";
  onSelectPriority: (priority: PriorityLevel | "all") => void;
  priorityCounts: {
    all: number;
    must_watch: number;
    very_interested: number;
    wanna_see: number;
    maybe_later: number;
  };
  toWatchSortBy: "priority" | "newest" | "release" | "title";
  onChangeToWatchSortBy: (sort: "priority" | "newest" | "release" | "title") => void;
  watchedSortBy?: "newest" | "rating" | "priority" | "release" | "title";
  onChangeWatchedSortBy?: (sort: "newest" | "rating" | "priority" | "release" | "title") => void;
  watchedCategory?: WatchedCategory;
  onSelectWatchedCategory?: (category: WatchedCategory) => void;
  watchedCounts?: {
    all: number;
    movies: number;
    series: number;
    anime: number;
  };
  timelinePeriod?: TimelinePeriod;
  onChangeTimelinePeriod?: (period: TimelinePeriod) => void;
  allPlatforms: string[];
  selectedPlatform: string | null;
  onSelectPlatform: (platform: string | null) => void;
  allGenres: string[];
  selectedGenre: string | null;
  onSelectGenre: (genre: string | null) => void;
  selectedPlayStatus?: GamePlayStatus | "all";
  onSelectPlayStatus?: (status: GamePlayStatus | "all") => void;
  playStatusCounts?: {
    all: number;
    backlog: number;
    playing: number;
    beaten: number;
    dropped: number;
  };
  onResetFilters: () => void;
  hasActiveFilters: boolean;
}

export function FilterDrawer({
  isOpen,
  onClose,
  tab,
  appMode = "cinema",
  selectedPriorityFilter,
  onSelectPriority,
  priorityCounts,
  toWatchSortBy,
  onChangeToWatchSortBy,
  watchedSortBy = "newest",
  onChangeWatchedSortBy,
  watchedCategory = "all",
  onSelectWatchedCategory,
  watchedCounts = { all: 0, movies: 0, series: 0, anime: 0 },
  timelinePeriod = "week",
  onChangeTimelinePeriod,
  allPlatforms,
  selectedPlatform,
  onSelectPlatform,
  allGenres,
  selectedGenre,
  onSelectGenre,
  selectedPlayStatus = "all",
  onSelectPlayStatus,
  playStatusCounts = { all: 0, backlog: 0, playing: 0, beaten: 0, dropped: 0 },
  onResetFilters,
  hasActiveFilters,
}: FilterDrawerProps) {
  const [isPriorityOpen, setIsPriorityOpen] = useState(true);
  const [isPlayStatusOpen, setIsPlayStatusOpen] = useState(true);
  const [isCategoryOpen, setIsCategoryOpen] = useState(true);
  const [isTimelinePeriodOpen, setIsTimelinePeriodOpen] = useState(true);
  const [isSortOpen, setIsSortOpen] = useState(true);
  const [isPlatformOpen, setIsPlatformOpen] = useState(true);
  const [isGenreOpen, setIsGenreOpen] = useState(true);

  const [showAllPlatformsMobile, setShowAllPlatformsMobile] = useState(false);
  const [showAllGenresMobile, setShowAllGenresMobile] = useState(false);

  if (!isOpen) return null;

  const MOBILE_PLATFORMS_LIMIT = 5;
  const MOBILE_GENRES_LIMIT = 6;

  const visiblePlatformsMobile = showAllPlatformsMobile
    ? allPlatforms
    : allPlatforms.slice(0, MOBILE_PLATFORMS_LIMIT);

  const finalMobilePlatforms = showAllPlatformsMobile
    ? allPlatforms
    : selectedPlatform && !visiblePlatformsMobile.includes(selectedPlatform)
    ? [...visiblePlatformsMobile, selectedPlatform]
    : visiblePlatformsMobile;

  const visibleGenresMobile = showAllGenresMobile
    ? allGenres
    : allGenres.slice(0, MOBILE_GENRES_LIMIT);

  const finalMobileGenres = showAllGenresMobile
    ? allGenres
    : selectedGenre && !visibleGenresMobile.includes(selectedGenre)
    ? [...visibleGenresMobile, selectedGenre]
    : visibleGenresMobile;

  const chipIdleStyle: React.CSSProperties = {
    backgroundColor: "var(--surface2)",
    color: "var(--text-2)",
  };

  const brandActiveStyle: React.CSSProperties = {
    backgroundColor: "var(--brand)",
    color: "var(--brand-fg)",
    boxShadow: "0 2px 10px var(--brand-shadow)",
  };

  const neutralActiveStyle: React.CSSProperties = {
    backgroundColor: "var(--accent)",
    color: "var(--accent-contrast)",
  };

  return (
    <div
      id="filter-drawer-backdrop"
      className="fixed inset-0 bg-black/50 dark:bg-black/70 backdrop-blur-sm z-[65] flex items-end sm:items-center justify-center p-0 sm:p-4 transition-all duration-200"
      onClick={onClose}
    >
      <div
        id="filter-drawer"
        className="w-full max-w-lg rounded-t-[28px] sm:rounded-3xl overflow-hidden flex flex-col max-h-[88dvh] border apple-glass-strong animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:fade-in sm:zoom-in-95 duration-200"
        style={{
          borderColor: "var(--border)",
          boxShadow: "var(--shadow-lg)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grabber */}
        <div className="pt-2.5 pb-1 flex justify-center sm:hidden shrink-0">
          <div className="w-10 h-1 rounded-full" style={{ backgroundColor: "var(--surface3)" }} />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 pt-2.5 sm:pt-5 pb-3 shrink-0">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold tracking-tight" style={{ color: "var(--text)" }}>
              Filters & Sort
            </h3>
            {hasActiveFilters && (
              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: "var(--brand)" }} />
            )}
          </div>

          <div className="flex items-center gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                id="reset-all-filters-btn"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1 h-[34px] text-xs px-3 rounded-full transition-colors font-medium cursor-pointer active:scale-95"
                style={{
                  backgroundColor: "var(--surface2)",
                  color: "var(--text-2)",
                }}
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
            <button
              type="button"
              id="apply-filter-drawer-btn"
              onClick={onClose}
              className="h-[34px] px-4 rounded-full font-semibold text-xs transition-all hover:opacity-90 active:scale-95 cursor-pointer"
              style={brandActiveStyle}
            >
              Done
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="px-5 sm:px-6 py-3 space-y-5 overflow-y-auto overscroll-contain pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {/* Priority Section */}
          {tab === "towatch" && (
            <div id="drawer-priority-group" className="space-y-2.5">
              <button
                type="button"
                id="toggle-priority-collapse-btn"
                onClick={() => setIsPriorityOpen(!isPriorityOpen)}
                className="w-full flex items-center justify-between text-[11px] font-semibold tracking-wider uppercase transition-colors cursor-pointer"
                style={{ color: "var(--text-3)" }}
              >
                <span>Priority</span>
                {isPriorityOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              {isPriorityOpen && (
                <div className="flex flex-wrap gap-2 animate-in fade-in duration-150">
                  <button
                    type="button"
                    id="drawer-filter-priority-all"
                    onClick={() => onSelectPriority("all")}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-full text-xs font-medium transition-all cursor-pointer active:scale-95"
                    style={selectedPriorityFilter === "all" ? brandActiveStyle : chipIdleStyle}
                  >
                    <span>All</span>
                    <span className="text-[11px] opacity-65 tabular-nums">{priorityCounts.all}</span>
                  </button>

                  {PRIORITY_ORDER.map((lvl) => {
                    const cfg = PRIORITY_CONFIGS[lvl];
                    const count = priorityCounts[lvl];
                    const isSelected = selectedPriorityFilter === lvl;
                    const dynamicLabel = getPriorityLabel(lvl, appMode);

                    return (
                      <button
                        key={lvl}
                        type="button"
                        id={`drawer-filter-priority-${lvl}`}
                        onClick={() => onSelectPriority(isSelected ? "all" : lvl)}
                        className={`inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-full text-xs font-medium transition-all cursor-pointer active:scale-95 ${
                          isSelected ? `${cfg.badgeBg} ${cfg.badgeText} ${cfg.badgeBorder} font-semibold` : "hover:opacity-90"
                        }`}
                        style={!isSelected ? chipIdleStyle : undefined}
                      >
                        <span className={`w-[5px] h-[5px] rounded-full shrink-0 ${cfg.dotBg}`} />
                        <span>{dynamicLabel}</span>
                        <span className="text-[11px] opacity-60 tabular-nums">{count}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Gaming Mode: Play Status Filter */}
          {appMode === "gaming" && onSelectPlayStatus && (tab === "towatch" || tab === "watched") && (
            <div id="drawer-play-status-group" className="space-y-2.5">
              <button
                type="button"
                id="toggle-play-status-collapse-btn"
                onClick={() => setIsPlayStatusOpen(!isPlayStatusOpen)}
                className="w-full flex items-center justify-between text-[11px] font-semibold tracking-wider uppercase cursor-pointer"
                style={{ color: "var(--text-3)" }}
              >
                <span>Play Status</span>
                {isPlayStatusOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              {isPlayStatusOpen && (
                <div className="flex flex-wrap gap-2 animate-in fade-in duration-150">
                  {(tab === "towatch"
                    ? ([
                        { id: "all", label: "All", count: playStatusCounts.all },
                        { id: "backlog", label: "Backlog", count: playStatusCounts.backlog },
                        { id: "playing", label: "Playing", count: playStatusCounts.playing },
                        { id: "dropped", label: "Dropped", count: playStatusCounts.dropped },
                      ] as const)
                    : ([
                        { id: "all", label: "All" },
                        { id: "beaten", label: "Beaten" },
                        { id: "dropped", label: "Dropped" },
                      ] as const)
                  ).map((st) => {
                    const active = selectedPlayStatus === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        id={`drawer-play-status-${st.id}`}
                        onClick={() => onSelectPlayStatus(st.id)}
                        className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-full text-xs font-medium transition-all cursor-pointer active:scale-95"
                        style={active ? brandActiveStyle : chipIdleStyle}
                      >
                        <span>{st.label}</span>
                        {"count" in st && (
                          <span className="text-[11px] opacity-65 tabular-nums">{st.count}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Watched Tab: Media Type (Cinema Mode Only) */}
          {appMode !== "gaming" && tab === "watched" && onSelectWatchedCategory && (
            <div id="drawer-watched-category-group" className="space-y-2.5">
              <button
                type="button"
                id="toggle-category-collapse-btn"
                onClick={() => setIsCategoryOpen(!isCategoryOpen)}
                className="w-full flex items-center justify-between text-[11px] font-semibold tracking-wider uppercase cursor-pointer"
                style={{ color: "var(--text-3)" }}
              >
                <span>Type</span>
                {isCategoryOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              {isCategoryOpen && (
                <div className="flex flex-wrap gap-2 animate-in fade-in duration-150">
                  {(
                    [
                      { id: "all", label: "All", count: watchedCounts.all, icon: null },
                      { id: "movies", label: "Movies", count: watchedCounts.movies, icon: Film },
                      { id: "series", label: "Series", count: watchedCounts.series, icon: Tv },
                      { id: "anime", label: "Anime", count: watchedCounts.anime, icon: Sparkles },
                    ] as const
                  ).map((cat) => {
                    const Icon = cat.icon;
                    const active = watchedCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        id={`drawer-watched-category-${cat.id}`}
                        onClick={() => onSelectWatchedCategory(cat.id)}
                        className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-full text-xs font-medium transition-all cursor-pointer active:scale-95"
                        style={active ? brandActiveStyle : chipIdleStyle}
                      >
                        {Icon && <Icon className="w-3.5 h-3.5 shrink-0 opacity-85" />}
                        <span>{cat.label}</span>
                        <span className="text-[11px] opacity-65 tabular-nums">{cat.count}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Watched Tab: Timeline Grouping */}
          {tab === "watched" && onChangeTimelinePeriod && (
            <div id="drawer-timeline-period-group" className="space-y-2.5">
              <button
                type="button"
                id="toggle-timeline-period-collapse-btn"
                onClick={() => setIsTimelinePeriodOpen(!isTimelinePeriodOpen)}
                className="w-full flex items-center justify-between text-[11px] font-semibold tracking-wider uppercase cursor-pointer"
                style={{ color: "var(--text-3)" }}
              >
                <span>Timeline</span>
                {isTimelinePeriodOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              {isTimelinePeriodOpen && (
                <div className="flex flex-wrap gap-2 animate-in fade-in duration-150">
                  {(
                    [
                      { id: "month", label: "Month", icon: Calendar },
                      { id: "week", label: "Week", icon: CalendarRange },
                      { id: "year", label: "Year", icon: CalendarDays },
                    ] as const
                  ).map((tp) => {
                    const Icon = tp.icon;
                    const active = timelinePeriod === tp.id;
                    return (
                      <button
                        key={tp.id}
                        type="button"
                        id={`drawer-timeline-period-${tp.id}`}
                        onClick={() => onChangeTimelinePeriod(tp.id)}
                        className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-full text-xs font-medium transition-all cursor-pointer active:scale-95"
                        style={active ? neutralActiveStyle : chipIdleStyle}
                      >
                        <Icon className="w-3.5 h-3.5 opacity-80" />
                        <span>{tp.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Sort Selection */}
          {(tab === "towatch" || tab === "watched") && (
            <div id="drawer-sort-group" className="space-y-2.5">
              <button
                type="button"
                id="toggle-sort-collapse-btn"
                onClick={() => setIsSortOpen(!isSortOpen)}
                className="w-full flex items-center justify-between text-[11px] font-semibold tracking-wider uppercase cursor-pointer"
                style={{ color: "var(--text-3)" }}
              >
                <span>Sort</span>
                {isSortOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              {isSortOpen && (
                <div className="flex flex-wrap gap-2 animate-in fade-in duration-150">
                  {tab === "towatch"
                    ? [
                        { id: "priority", label: "Priority" },
                        { id: "newest", label: "Recent" },
                        { id: "release", label: "Year" },
                        { id: "title", label: "A–Z" },
                      ].map((s) => {
                        const active = toWatchSortBy === s.id;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            id={`drawer-sort-${s.id}`}
                            onClick={() => onChangeToWatchSortBy(s.id as any)}
                            className="min-h-[34px] px-3.5 rounded-full text-xs font-medium transition-all cursor-pointer active:scale-95"
                            style={active ? neutralActiveStyle : chipIdleStyle}
                          >
                            {s.label}
                          </button>
                        );
                      })
                    : [
                        { id: "priority", label: "Priority" },
                        { id: "newest", label: "Recent" },
                        { id: "rating", label: "Rating" },
                        { id: "release", label: "Year" },
                        { id: "title", label: "A–Z" },
                      ].map((s) => {
                        const active = watchedSortBy === s.id;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            id={`drawer-watched-sort-${s.id}`}
                            onClick={() => onChangeWatchedSortBy && onChangeWatchedSortBy(s.id as any)}
                            className="min-h-[34px] px-3.5 rounded-full text-xs font-medium transition-all cursor-pointer active:scale-95"
                            style={active ? neutralActiveStyle : chipIdleStyle}
                          >
                            {s.label}
                          </button>
                        );
                      })}
                </div>
              )}
            </div>
          )}

          {/* Platforms Filter */}
          {allPlatforms.length > 0 && (
            <div id="drawer-platform-group" className="space-y-2.5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  id="toggle-platform-collapse-btn"
                  onClick={() => setIsPlatformOpen(!isPlatformOpen)}
                  className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider uppercase cursor-pointer"
                  style={{ color: "var(--text-3)" }}
                >
                  <span>{appMode === "gaming" ? "Platform" : "Streaming"}</span>
                  {isPlatformOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>

                {selectedPlatform && (
                  <button
                    type="button"
                    onClick={() => onSelectPlatform(null)}
                    className="text-[11px] font-medium cursor-pointer hover:opacity-80"
                    style={{ color: "var(--brand-text)" }}
                  >
                    Clear
                  </button>
                )}
              </div>

              {isPlatformOpen && (
                <div className="space-y-2 animate-in fade-in duration-150">
                  <div className="hidden sm:flex sm:flex-wrap sm:gap-2">
                    <button
                      type="button"
                      id="drawer-platform-all"
                      onClick={() => onSelectPlatform(null)}
                      className="min-h-[34px] px-3.5 rounded-full text-xs font-medium transition-all cursor-pointer active:scale-95"
                      style={selectedPlatform === null ? neutralActiveStyle : chipIdleStyle}
                    >
                      All
                    </button>
                    {allPlatforms.map((p) => {
                      const active = selectedPlatform === p;
                      const theme = getPlatformAccentTheme(p);
                      return (
                        <button
                          key={p}
                          type="button"
                          id={`drawer-platform-${p.replace(/\s+/g, "-").toLowerCase()}`}
                          onClick={() => onSelectPlatform(active ? null : p)}
                          className={`inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-full text-xs font-medium whitespace-nowrap transition-all cursor-pointer active:scale-95 ${
                            active ? `${theme.bg} ${theme.text} ${theme.border} font-semibold` : "hover:opacity-90"
                          }`}
                          style={!active ? chipIdleStyle : undefined}
                        >
                          <span className={`w-[5px] h-[5px] rounded-full shrink-0 ${theme.dot}`} />
                          <span>{p}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex sm:hidden flex-wrap gap-2">
                    <button
                      type="button"
                      id="drawer-platform-all-mobile"
                      onClick={() => onSelectPlatform(null)}
                      className="min-h-[34px] px-3.5 rounded-full text-xs font-medium transition-all cursor-pointer active:scale-95"
                      style={selectedPlatform === null ? neutralActiveStyle : chipIdleStyle}
                    >
                      All
                    </button>
                    {finalMobilePlatforms.map((p) => {
                      const active = selectedPlatform === p;
                      const theme = getPlatformAccentTheme(p);
                      return (
                        <button
                          key={p}
                          type="button"
                          id={`drawer-platform-mobile-${p.replace(/\s+/g, "-").toLowerCase()}`}
                          onClick={() => onSelectPlatform(active ? null : p)}
                          className={`inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-full text-xs font-medium whitespace-nowrap transition-all cursor-pointer active:scale-95 ${
                            active ? `${theme.bg} ${theme.text} ${theme.border} font-semibold` : "hover:opacity-90"
                          }`}
                          style={!active ? chipIdleStyle : undefined}
                        >
                          <span className={`w-[5px] h-[5px] rounded-full shrink-0 ${theme.dot}`} />
                          <span>{p}</span>
                        </button>
                      );
                    })}

                    {allPlatforms.length > MOBILE_PLATFORMS_LIMIT && (
                      <button
                        type="button"
                        id="toggle-more-platforms-mobile-btn"
                        onClick={() => setShowAllPlatformsMobile(!showAllPlatformsMobile)}
                        className="min-h-[34px] px-3 rounded-full text-xs font-medium transition-all cursor-pointer active:scale-95"
                        style={{
                          backgroundColor: "var(--brand-soft)",
                          color: "var(--brand-text)",
                        }}
                      >
                        {showAllPlatformsMobile ? "Less" : `+${allPlatforms.length - finalMobilePlatforms.length}`}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Genre Filter */}
          {allGenres.length > 0 && (
            <div id="drawer-genre-group" className="space-y-2.5 pb-2">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  id="toggle-genre-collapse-btn"
                  onClick={() => setIsGenreOpen(!isGenreOpen)}
                  className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider uppercase cursor-pointer"
                  style={{ color: "var(--text-3)" }}
                >
                  <span>Genre</span>
                  {isGenreOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>

                {selectedGenre && (
                  <button
                    type="button"
                    onClick={() => onSelectGenre(null)}
                    className="text-[11px] font-medium cursor-pointer hover:opacity-80"
                    style={{ color: "var(--brand-text)" }}
                  >
                    Clear
                  </button>
                )}
              </div>

              {isGenreOpen && (
                <div className="space-y-2 animate-in fade-in duration-150">
                  <div className="hidden sm:flex sm:flex-wrap sm:gap-2 max-h-40 overflow-y-auto pr-1">
                    <button
                      type="button"
                      id="drawer-genre-all"
                      onClick={() => onSelectGenre(null)}
                      className="min-h-[34px] px-3.5 rounded-full text-xs font-medium transition-all cursor-pointer active:scale-95"
                      style={selectedGenre === null ? neutralActiveStyle : chipIdleStyle}
                    >
                      All
                    </button>
                    {allGenres.map((g) => {
                      const active = selectedGenre === g;
                      return (
                        <button
                          key={g}
                          type="button"
                          id={`drawer-genre-${g.replace(/\s+/g, "-").toLowerCase()}`}
                          onClick={() => onSelectGenre(active ? null : g)}
                          className="min-h-[34px] px-3.5 rounded-full text-xs font-medium transition-all cursor-pointer active:scale-95"
                          style={active ? brandActiveStyle : chipIdleStyle}
                        >
                          {g}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex sm:hidden flex-wrap gap-2">
                    <button
                      type="button"
                      id="drawer-genre-all-mobile"
                      onClick={() => onSelectGenre(null)}
                      className="min-h-[34px] px-3.5 rounded-full text-xs font-medium transition-all cursor-pointer active:scale-95"
                      style={selectedGenre === null ? neutralActiveStyle : chipIdleStyle}
                    >
                      All
                    </button>
                    {finalMobileGenres.map((g) => {
                      const active = selectedGenre === g;
                      return (
                        <button
                          key={g}
                          type="button"
                          id={`drawer-genre-mobile-${g.replace(/\s+/g, "-").toLowerCase()}`}
                          onClick={() => onSelectGenre(active ? null : g)}
                          className="min-h-[34px] px-3.5 rounded-full text-xs font-medium transition-all cursor-pointer active:scale-95"
                          style={active ? brandActiveStyle : chipIdleStyle}
                        >
                          {g}
                        </button>
                      );
                    })}

                    {allGenres.length > MOBILE_GENRES_LIMIT && (
                      <button
                        type="button"
                        id="toggle-more-genres-mobile-btn"
                        onClick={() => setShowAllGenresMobile(!showAllGenresMobile)}
                        className="min-h-[34px] px-3 rounded-full text-xs font-medium transition-all cursor-pointer active:scale-95"
                        style={{
                          backgroundColor: "var(--brand-soft)",
                          color: "var(--brand-text)",
                        }}
                      >
                        {showAllGenresMobile ? "Less" : `+${allGenres.length - finalMobileGenres.length}`}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
