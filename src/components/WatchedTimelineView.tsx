import React, { useState, useMemo } from "react";
import {
  CalendarDays,
  Star,
  Trash2,
  ArrowUpDown,
  ListOrdered,
  ChevronDown,
  ChevronsUpDown,
} from "lucide-react";
import type { WatchlistMovie, TimelinePeriod, AppMode } from "../types";
import type { TvProgressMap } from "../lib/storage";
import { getPosterUrl } from "../lib/api";
import { DatePickerPopover } from "./DatePickerPopover";
import { WatchedTogetherBadge } from "./WatchedTogetherBadge";

function checkIsAnime(item: WatchlistMovie): boolean {
  const genres = item.genres || [];
  const hasAnimation = genres.some((g) => g.toLowerCase().includes("anim"));
  const onCrunchyroll = (item.platforms || []).some((p) => p.toLowerCase().includes("crunchy"));
  return (hasAnimation && item.media_type === "tv") || onCrunchyroll;
}

const FALLBACK_POSTER =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300"><rect width="200" height="300" fill="#e5e5ea"/><circle cx="100" cy="135" r="28" fill="none" stroke="#8e8e93" stroke-width="4"/><polygon points="93,122 117,135 93,148" fill="#8e8e93"/><text x="100" y="195" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="14" font-weight="600" fill="#6e6e73">No Poster</text></svg>`
  );

interface WatchedTimelineViewProps {
  items: WatchlistMovie[];
  timelinePeriod: TimelinePeriod;
  onPeriodChange: (period: TimelinePeriod) => void;
  onItemClick: (item: WatchlistMovie) => void;
  onRateClick: (item: WatchlistMovie, rating: number) => void;
  onDeleteClick: (id: string) => void;
  onMoveToWatchlistClick?: (item: WatchlistMovie) => void;
  onUpdateWatchedDate: (item: WatchlistMovie, newDate: string) => void;
  onOpenTvDrawer: (item: WatchlistMovie) => void;
  tvProgressMap: TvProgressMap;
  appMode?: AppMode;
}

interface TimelineGroup {
  key: string;
  label: string;
  sublabel?: string;
  items: WatchlistMovie[];
  avgRating: number | null;
  movieCount: number;
  tvCount: number;
  sortTimestamp: number;
}

function getItemDateString(item: WatchlistMovie): string {
  if (item.watched_date) return item.watched_date.split("T")[0];
  if (item.created_at) return item.created_at.split("T")[0];
  return "";
}

function getWeekBounds(d: Date): { start: Date; end: Date } {
  const date = new Date(d);
  const day = date.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const start = new Date(date);
  start.setDate(date.getDate() + diffToMonday);
  start.setHours(0, 0, 0, 0);

  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  end.setHours(23, 59, 59, 999);

  return { start, end };
}

function formatDateShort(d: Date): string {
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatWeekRange(start: Date, end: Date): string {
  if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
    const month = start.toLocaleDateString("en-US", { month: "short" });
    return `${month} ${start.getDate()}–${end.getDate()}`;
  }
  return `${formatDateShort(start)} – ${formatDateShort(end)}`;
}

export function WatchedTimelineView({
  items,
  timelinePeriod,
  onItemClick,
  onRateClick,
  onDeleteClick,
  onUpdateWatchedDate,
  onOpenTvDrawer,
  tvProgressMap,
  appMode = "cinema",
}: WatchedTimelineViewProps) {
  const isGaming = appMode === "gaming";
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const toggleGroupCollapse = (key: string) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const totalItemsCount = items.length;
  const avgOverallRating = useMemo(() => {
    const rated = items.filter((i) => typeof i.rating === "number" && i.rating > 0);
    if (rated.length === 0) return null;
    const sum = rated.reduce((acc, curr) => acc + (curr.rating || 0), 0);
    return (sum / rated.length).toFixed(1);
  }, [items]);

  const groupedTimeline = useMemo(() => {
    const groupMap: Record<
      string,
      { label: string; sublabel?: string; items: WatchlistMovie[]; sortTimestamp: number }
    > = {};
    const today = new Date();
    const currentWeekBounds = getWeekBounds(today);

    items.forEach((item) => {
      const dateStr = getItemDateString(item);
      let key = "undated";
      let label = "Earlier / Undated";
      let sublabel: string | undefined;
      let sortTimestamp = 0;

      if (dateStr) {
        const [y, m, d] = dateStr.split("-").map(Number);
        if (y && m && d) {
          const itemDate = new Date(y, m - 1, d);
          if (timelinePeriod === "year") {
            key = `year-${y}`;
            label = `${y}`;
            sortTimestamp = new Date(y, 11, 31).getTime();
          } else if (timelinePeriod === "month") {
            const monthName = itemDate.toLocaleDateString("en-US", { month: "long" });
            key = `month-${y}-${String(m).padStart(2, "0")}`;
            label = `${monthName} ${y}`;
            sortTimestamp = new Date(y, m - 1, 1).getTime();
          } else {
            const { start, end } = getWeekBounds(itemDate);
            const startStr = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`;
            key = `week-${startStr}`;
            sortTimestamp = start.getTime();

            if (start.getTime() === currentWeekBounds.start.getTime()) {
              label = `This Week`;
              sublabel = formatWeekRange(start, end);
            } else {
              const lastWeek = new Date(today);
              lastWeek.setDate(today.getDate() - 7);
              const lastWeekBounds = getWeekBounds(lastWeek);
              if (start.getTime() === lastWeekBounds.start.getTime()) {
                label = `Last Week`;
                sublabel = formatWeekRange(start, end);
              } else {
                label = formatWeekRange(start, end);
                sublabel = `${start.getFullYear()}`;
              }
            }
          }
        }
      }

      if (!groupMap[key]) {
        groupMap[key] = { label, sublabel, items: [], sortTimestamp };
      }
      groupMap[key].items.push(item);
    });

    const groups: TimelineGroup[] = Object.entries(groupMap).map(([key, group]) => {
      const sortedGroupItems = [...group.items].sort((a, b) => {
        const dateA = getItemDateString(a);
        const dateB = getItemDateString(b);
        return sortOrder === "desc" ? dateB.localeCompare(dateA) : dateA.localeCompare(dateB);
      });

      const rated = sortedGroupItems.filter((i) => typeof i.rating === "number" && i.rating > 0);
      const avgRating =
        rated.length > 0
          ? Number((rated.reduce((acc, curr) => acc + (curr.rating || 0), 0) / rated.length).toFixed(1))
          : null;

      const tvCount = sortedGroupItems.filter((i) => i.media_type === "tv").length;
      const movieCount = sortedGroupItems.length - tvCount;

      return {
        key,
        label: group.label,
        sublabel: group.sublabel,
        items: sortedGroupItems,
        avgRating,
        movieCount,
        tvCount,
        sortTimestamp: group.sortTimestamp,
      };
    });

    groups.sort((a, b) => {
      if (a.key === "undated") return 1;
      if (b.key === "undated") return -1;
      return sortOrder === "desc" ? b.sortTimestamp - a.sortTimestamp : a.sortTimestamp - b.sortTimestamp;
    });

    return groups;
  }, [items, timelinePeriod, sortOrder]);

  const isAllCollapsed =
    groupedTimeline.length > 0 && groupedTimeline.every((g) => !!collapsedGroups[g.key]);

  const toggleAllGroups = () => {
    if (isAllCollapsed) {
      setCollapsedGroups({});
    } else {
      const nextMap: Record<string, boolean> = {};
      groupedTimeline.forEach((g) => {
        nextMap[g.key] = true;
      });
      setCollapsedGroups(nextMap);
    }
  };

  if (items.length === 0) {
    return (
      <div className="py-12 flex flex-col items-center justify-center text-center px-4">
        <div className="w-12 h-12 rounded-2xl flex items-center justify-center mb-3 bg-[var(--brand-soft)] text-[var(--brand-text)]">
          <CalendarDays className="w-6 h-6" />
        </div>
        <h3 className="text-sm font-semibold mb-1" style={{ color: "var(--text)" }}>
          {isGaming ? "No games in timeline" : "No titles in timeline"}
        </h3>
        <p className="text-xs max-w-xs" style={{ color: "var(--text-3)" }}>
          {isGaming
            ? "Mark games as played with their date to see your chronological play history."
            : "Mark movies and series as watched with their date to see your chronological watch history."}
        </p>
      </div>
    );
  }

  return (
    <div id="watched-timeline-container" className="w-full space-y-5 pb-36 sm:pb-24 animate-in fade-in duration-200">
      {/* Controls Row */}
      <div className="flex items-center justify-between gap-2 py-0.5 w-full flex-wrap sm:flex-nowrap">
        <div className="flex items-center gap-2 text-xs font-medium" style={{ color: "var(--text-3)" }}>
          <span>By</span>
          <span
            className="inline-flex items-center h-[28px] capitalize font-semibold px-3 rounded-full"
            style={{
              backgroundColor: "var(--surface2)",
              color: "var(--text)",
            }}
          >
            {timelinePeriod}
          </span>
        </div>

        <div className="flex items-center gap-1.5 ml-auto shrink-0">
          {avgOverallRating && (
            <span
              className="hidden md:inline-flex items-center gap-1 h-[30px] text-[11px] font-semibold px-3 rounded-full tabular-nums"
              style={{
                backgroundColor: "var(--brand-soft)",
                color: "var(--brand-text)",
              }}
            >
              <Star className="w-3 h-3" style={{ fill: "var(--brand)", color: "var(--brand)" }} />
              <span>{avgOverallRating} · {totalItemsCount}</span>
            </span>
          )}

          {groupedTimeline.length > 1 && (
            <button
              type="button"
              id="timeline-collapse-all-toggle"
              onClick={toggleAllGroups}
              className="inline-flex items-center gap-1.5 h-[32px] px-3 rounded-full text-[11px] sm:text-xs font-medium transition-all active:scale-95 cursor-pointer"
              style={{
                backgroundColor: "var(--surface2)",
                color: "var(--text)",
              }}
            >
              <ChevronsUpDown className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--brand-text)" }} />
              <span>{isAllCollapsed ? "Expand" : "Collapse"}</span>
            </button>
          )}

          <button
            type="button"
            id="timeline-sort-order-toggle"
            onClick={() => setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"))}
            className="inline-flex items-center gap-1.5 h-[32px] px-3 rounded-full text-[11px] sm:text-xs font-medium transition-all active:scale-95 cursor-pointer"
            style={{
              backgroundColor: "var(--surface2)",
              color: "var(--text)",
            }}
          >
            <ArrowUpDown className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--brand-text)" }} />
            <span>{sortOrder === "desc" ? "Newest" : "Oldest"}</span>
          </button>
        </div>
      </div>

      {/* Desktop Spine Timeline */}
      <div className="hidden sm:block relative pl-8 space-y-7 before:absolute before:left-[11px] before:top-3 before:bottom-3 before:w-[2px] before:bg-[var(--border2)]">
        {groupedTimeline.map((group) => {
          const isCollapsed = !!collapsedGroups[group.key];
          return (
            <div key={`desktop-${group.key}`} className="relative space-y-3">
              <div
                onClick={() => toggleGroupCollapse(group.key)}
                className="relative flex items-center justify-between gap-3 py-1.5 pr-1 rounded-2xl cursor-pointer select-none transition-colors group/header"
              >
                <div
                  className={`absolute -left-8 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${
                    isCollapsed ? "" : "ring-4 ring-[var(--brand-soft)]"
                  }`}
                  style={{
                    backgroundColor: "var(--surface)",
                    borderColor: isCollapsed ? "var(--surface3)" : "var(--brand)",
                    boxShadow: "var(--shadow-xs)",
                  }}
                >
                  <div
                    className="w-2 h-2 rounded-full transition-colors"
                    style={{ backgroundColor: isCollapsed ? "var(--surface3)" : "var(--brand)" }}
                  />
                </div>

                <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                  <div className="flex items-baseline gap-2.5 min-w-0">
                    <h3 className="text-[15px] font-bold tracking-tight" style={{ color: "var(--text)" }}>
                      {group.label}
                    </h3>
                    {group.sublabel && (
                      <span
                        className="inline-flex items-center gap-1 h-[22px] px-2.5 rounded-full text-[11px] font-medium tabular-nums ring-1 ring-inset ring-black/[0.05] dark:ring-white/[0.08]"
                        style={{
                          backgroundColor: "var(--surface2)",
                          color: "var(--text-2)",
                        }}
                      >
                        <CalendarDays className="w-3 h-3 shrink-0" style={{ color: "var(--brand-text)" }} />
                        <span>{group.sublabel}</span>
                      </span>
                    )}
                  </div>

                  <span
                    className="inline-flex items-center h-[22px] text-[10.5px] font-semibold px-2.5 rounded-full tabular-nums"
                    style={{
                      backgroundColor: "var(--surface2)",
                      color: "var(--text-2)",
                    }}
                  >
                    {group.items.length} {group.items.length === 1 ? "title" : "titles"}
                  </span>
                  {group.avgRating !== null && (
                    <span
                      className="inline-flex items-center gap-1 h-[22px] text-[10.5px] font-semibold px-2.5 rounded-full tabular-nums ring-1 ring-inset ring-[var(--brand-border)]"
                      style={{
                        backgroundColor: "var(--brand-soft)",
                        color: "var(--brand-text)",
                      }}
                    >
                      <Star className="w-2.5 h-2.5" style={{ fill: "var(--brand)", color: "var(--brand)" }} />
                      {group.avgRating}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 text-xs shrink-0" style={{ color: "var(--text-3)" }}>
                  {isCollapsed && (
                    <span
                      className="inline-flex items-center h-[22px] text-[10.5px] font-medium px-2.5 rounded-full"
                      style={{ backgroundColor: "var(--surface2)" }}
                    >
                      Hidden
                    </span>
                  )}
                  <div
                    className="w-7 h-7 rounded-full flex items-center justify-center transition-colors group-hover/header:brightness-110"
                    style={{ backgroundColor: "var(--surface2)" }}
                  >
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        isCollapsed ? "-rotate-90" : "rotate-0"
                      }`}
                      style={{ color: isCollapsed ? "var(--text-3)" : "var(--brand-text)" }}
                    />
                  </div>
                </div>
              </div>

              {!isCollapsed && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 animate-in fade-in duration-150">
                  {group.items.map((item) => {
                    const poster = getPosterUrl(item.poster_path);
                    const isTv = item.media_type === "tv";
                    const isAnime = checkIsAnime(item);
                    const progressData = tvProgressMap[item.tmdb_id];
                    const watchedEpCount = progressData?.watchedEpisodes?.length || 0;
                    const totalEpCount = progressData?.totalEpisodes;
                    const itemDateStr = getItemDateString(item);

                    const watchedPlat = item.watched_platform || (item.platforms || [])[0];
                    const typeLabel =
                      isGaming || item.media_type === "game"
                        ? "Game"
                        : isAnime
                        ? "Anime"
                        : isTv
                        ? "Series"
                        : "Movie";

                    return (
                      <div
                        key={`desktop-item-${item.id}`}
                        id={`timeline-card-desktop-${item.id}`}
                        onClick={() => onItemClick(item)}
                        className="group rounded-[20px] p-3.5 flex gap-3.5 cursor-pointer relative bg-[var(--surface)] shadow-[var(--shadow-xs)] hover:bg-[var(--card-hover)] transition-all duration-200"
                      >
                        <div className="relative w-[62px] aspect-[2/3] shrink-0 rounded-[12px] overflow-hidden bg-[var(--surface2)] shadow-[0_2px_8px_rgba(0,0,0,0.08)]">
                          <img
                            src={poster || FALLBACK_POSTER}
                            alt={item.title}
                            className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                            referrerPolicy="no-referrer"
                          />
                        </div>

                        <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                          <div className="space-y-1">
                            <div className="flex items-start justify-between gap-2.5">
                              <h4
                                className="text-[15px] font-semibold tracking-[-0.015em] line-clamp-1 leading-snug text-[var(--text)]"
                                title={item.title}
                              >
                                {item.title}
                              </h4>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRateClick(item, item.rating || 5);
                                }}
                                className={`relative inline-flex items-center gap-1 h-[24px] px-2 -mr-1.5 rounded-full text-[12.5px] font-semibold transition-colors active:scale-95 cursor-pointer shrink-0 tabular-nums ${
                                  item.rating
                                    ? "text-[var(--text)] hover:bg-[var(--brand-soft)]"
                                    : "bg-rose-500/12 text-rose-600 dark:bg-rose-400/16 dark:text-rose-400 hover:bg-rose-500/18"
                                }`}
                                title={item.rating ? "Click to edit rating" : "Add your rating & details"}
                              >
                                {!item.rating && (
                                  <span
                                    className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0"
                                    aria-hidden="true"
                                  />
                                )}
                                <Star
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={
                                    item.rating
                                      ? { fill: "var(--brand)", color: "var(--brand)" }
                                      : undefined
                                  }
                                />
                                <span>{item.rating ? item.rating : "Rate"}</span>
                              </button>
                            </div>

                            {/* Minimal unboxed metadata line */}
                            <div className="flex items-center gap-1.5 text-[12px] text-[var(--text-3)] min-w-0 truncate">
                              <span className="shrink-0">{typeLabel}</span>
                              {item.release_year && (
                                <>
                                  <span aria-hidden="true" className="opacity-50">·</span>
                                  <span className="tabular-nums shrink-0">{item.release_year}</span>
                                </>
                              )}
                              {watchedPlat && (
                                <>
                                  <span aria-hidden="true" className="opacity-50">·</span>
                                  <span className="font-medium text-[var(--text-2)] truncate">
                                    {watchedPlat}
                                  </span>
                                </>
                              )}
                              {(isGaming || item.media_type === "game") && typeof item.hours_played === "number" && item.hours_played > 0 && (
                                <>
                                  <span aria-hidden="true" className="opacity-50">·</span>
                                  <span className="tabular-nums shrink-0">{item.hours_played}h</span>
                                </>
                              )}
                              {(isGaming || item.media_type === "game") && item.play_status === "dropped" && (
                                <>
                                  <span aria-hidden="true" className="opacity-50">·</span>
                                  <span className="font-medium text-rose-600 dark:text-rose-400 shrink-0">
                                    Dropped
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div
                            className="pt-2 flex items-center justify-between gap-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <DatePickerPopover
                                value={item.watched_date || itemDateStr}
                                onChange={(newDate) => onUpdateWatchedDate(item, newDate)}
                                compact={true}
                                appMode={appMode}
                              />

                              {item.watched_with_name && (
                                <WatchedTogetherBadge
                                  name={item.watched_with_name}
                                  photo={item.watched_with_photo}
                                  size="xs"
                                />
                              )}

                              {isTv && (
                                <button
                                  type="button"
                                  onClick={() => onOpenTvDrawer(item)}
                                  className="inline-flex items-center gap-1 h-[26px] px-1.5 rounded-lg text-[12px] font-medium text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--surface2)] transition-colors active:scale-95 cursor-pointer tabular-nums"
                                >
                                  <ListOrdered className="w-3.5 h-3.5 text-[var(--text-3)]" />
                                  <span>
                                    {watchedEpCount > 0
                                      ? `${watchedEpCount}${totalEpCount ? `/${totalEpCount}` : ""} Ep`
                                      : "Ep"}
                                  </span>
                                </button>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => onDeleteClick(item.id)}
                              className="w-7 h-7 -mr-1 rounded-full flex items-center justify-center transition-all cursor-pointer text-[var(--text-3)]/55 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:opacity-100 hover:bg-rose-500/12 hover:text-rose-500"
                              title="Delete"
                              aria-label="Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Mobile Feed Timeline */}
      <div className="block sm:hidden space-y-5">
        {groupedTimeline.map((group) => {
          const isCollapsed = !!collapsedGroups[group.key];

          return (
            <div key={`mobile-${group.key}`} className="space-y-2.5">
              <div
                onClick={() => toggleGroupCollapse(group.key)}
                className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl active:scale-[0.99] cursor-pointer select-none transition-all ${
                  isCollapsed
                    ? "bg-[var(--surface)] shadow-[var(--shadow-xs)]"
                    : "brand-ambient-card"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors"
                    style={{
                      backgroundColor: isCollapsed ? "var(--surface2)" : "var(--brand-soft)",
                      color: isCollapsed ? "var(--text-3)" : "var(--brand-text)",
                    }}
                  >
                    <CalendarDays className="w-4 h-4" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[13px] font-bold tracking-tight leading-tight truncate" style={{ color: "var(--text)" }}>
                      {group.label}
                    </span>
                    {group.sublabel && (
                      <span
                        className="text-[11px] font-medium leading-tight mt-0.5 tabular-nums whitespace-nowrap"
                        style={{ color: "var(--text-3)" }}
                      >
                        {group.sublabel}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className="inline-flex items-center h-[22px] text-[10.5px] font-semibold px-2.5 rounded-full tabular-nums"
                    style={{ backgroundColor: "var(--surface2)", color: "var(--text-2)" }}
                  >
                    {group.items.length}
                  </span>
                  {group.avgRating !== null && (
                    <span
                      className="inline-flex items-center gap-0.5 h-[22px] text-[10.5px] font-semibold px-2.5 rounded-full tabular-nums ring-1 ring-inset ring-[var(--brand-border)]"
                      style={{
                        backgroundColor: "var(--brand-soft)",
                        color: "var(--brand-text)",
                      }}
                    >
                      <Star className="w-2.5 h-2.5" style={{ fill: "var(--brand)", color: "var(--brand)" }} />
                      {group.avgRating}
                    </span>
                  )}
                  <div
                    className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
                    style={{ backgroundColor: "var(--surface2)" }}
                  >
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        isCollapsed ? "-rotate-90" : "rotate-0"
                      }`}
                      style={{ color: isCollapsed ? "var(--text-3)" : "var(--brand-text)" }}
                    />
                  </div>
                </div>
              </div>

              {!isCollapsed && (
                <div className="space-y-2 animate-in fade-in duration-150">
                  {group.items.map((item) => {
                    const poster = getPosterUrl(item.poster_path);
                    const isTv = item.media_type === "tv";
                    const isAnime = checkIsAnime(item);
                    const progressData = tvProgressMap[item.tmdb_id];
                    const watchedEpCount = progressData?.watchedEpisodes?.length || 0;
                    const totalEpCount = progressData?.totalEpisodes;
                    const itemDateStr = getItemDateString(item);
                    const firstOtt = item.watched_platform || (item.platforms || [])[0];

                    const typeLabel =
                      isGaming || item.media_type === "game"
                        ? "Game"
                        : isAnime
                        ? "Anime"
                        : isTv
                        ? "Series"
                        : "Movie";

                    return (
                      <div
                        key={`mobile-item-${item.id}`}
                        id={`timeline-card-mobile-${item.id}`}
                        onClick={() => onItemClick(item)}
                        className="group rounded-[18px] p-3 flex items-center gap-3 cursor-pointer relative bg-[var(--surface)] shadow-[var(--shadow-xs)] hover:bg-[var(--card-hover)] transition-all duration-200"
                      >
                        <div className="w-[54px] aspect-[2/3] rounded-[10px] overflow-hidden shrink-0 bg-[var(--surface2)] shadow-[0_2px_6px_rgba(0,0,0,0.08)] relative">
                          <img
                            src={poster || FALLBACK_POSTER}
                            alt={item.title}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        </div>

                        <div className="flex-1 min-w-0 flex flex-col justify-between self-stretch py-0.5">
                          <div className="space-y-0.5">
                            <div className="flex items-start justify-between gap-2">
                              <h4
                                className="font-semibold text-[14px] tracking-[-0.015em] truncate leading-snug text-[var(--text)]"
                                title={item.title}
                              >
                                {item.title}
                              </h4>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRateClick(item, item.rating || 5);
                                }}
                                className={`relative inline-flex items-center gap-1 h-[22px] px-2 -mr-1 rounded-full text-[12px] font-semibold cursor-pointer shrink-0 tabular-nums active:scale-95 transition-colors ${
                                  item.rating
                                    ? "text-[var(--text)] hover:bg-[var(--brand-soft)]"
                                    : "bg-rose-500/12 text-rose-600 dark:bg-rose-400/16 dark:text-rose-400 hover:bg-rose-500/18"
                                }`}
                                title={item.rating ? "Click to edit rating" : "Add your rating & details"}
                              >
                                {!item.rating && (
                                  <span
                                    className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0"
                                    aria-hidden="true"
                                  />
                                )}
                                <Star
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={
                                    item.rating
                                      ? { fill: "var(--brand)", color: "var(--brand)" }
                                      : undefined
                                  }
                                />
                                <span>{item.rating ? item.rating : "Rate"}</span>
                              </button>
                            </div>

                            {/* Minimal unboxed metadata line */}
                            <div className="flex items-center gap-1.5 text-[12px] text-[var(--text-3)] min-w-0 truncate">
                              <span className="shrink-0">{typeLabel}</span>
                              {item.release_year && (
                                <>
                                  <span aria-hidden="true" className="opacity-50">·</span>
                                  <span className="tabular-nums shrink-0">{item.release_year}</span>
                                </>
                              )}
                              {firstOtt && (
                                <>
                                  <span aria-hidden="true" className="opacity-50">·</span>
                                  <span className="font-medium text-[var(--text-2)] truncate">
                                    {firstOtt}
                                  </span>
                                </>
                              )}
                              {(isGaming || item.media_type === "game") && typeof item.hours_played === "number" && item.hours_played > 0 && (
                                <>
                                  <span aria-hidden="true" className="opacity-50">·</span>
                                  <span className="tabular-nums shrink-0">{item.hours_played}h</span>
                                </>
                              )}
                            </div>
                          </div>

                          <div
                            className="flex items-center justify-between gap-2 pt-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <DatePickerPopover
                                value={item.watched_date || itemDateStr}
                                onChange={(newDate) => onUpdateWatchedDate(item, newDate)}
                                compact={true}
                                appMode={appMode}
                              />

                              {item.watched_with_name && (
                                <WatchedTogetherBadge
                                  name={item.watched_with_name}
                                  photo={item.watched_with_photo}
                                  showLabel={false}
                                  size="xs"
                                />
                              )}

                              {isTv && (
                                <button
                                  type="button"
                                  onClick={() => onOpenTvDrawer(item)}
                                  className="inline-flex items-center gap-1 h-[26px] px-1.5 rounded-lg text-[12px] font-medium text-[var(--text-2)] hover:bg-[var(--surface2)] transition-colors cursor-pointer tabular-nums shrink-0"
                                >
                                  <ListOrdered className="w-3.5 h-3.5 text-[var(--text-3)]" />
                                  <span>{watchedEpCount}{totalEpCount ? `/${totalEpCount}` : ""}</span>
                                </button>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => onDeleteClick(item.id)}
                              className="w-7 h-7 -mr-1 rounded-full flex items-center justify-center transition-colors cursor-pointer text-[var(--text-3)]/55 hover:bg-rose-500/12 hover:text-rose-500 active:scale-95"
                              title="Delete"
                              aria-label="Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
