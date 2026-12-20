import React, { useState } from "react";
import {
  CheckCircle2,
  Trash2,
  BookmarkPlus,
  Tag,
  X,
  Plus,
  Flame,
} from "lucide-react";
import {
  type PriorityLevel,
  type AppMode,
  PRIORITY_CONFIGS,
  PRIORITY_ORDER,
  getPriorityLabel,
} from "../types";

interface BatchManagementBarProps {
  selectedIds: string[];
  totalCount: number;
  isWatchedTab: boolean;
  allGenres: string[];
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onBatchMarkWatched?: (rating: number) => void;
  onBatchMoveToWatchlist?: () => void;
  onBatchDelete: () => void;
  onBatchAddGenre?: (genre: string) => void;
  onBatchSetPriority?: (priority: PriorityLevel) => void;
  onExitBatchMode: () => void;
  appMode?: AppMode;
}

export function BatchManagementBar({
  selectedIds,
  totalCount,
  isWatchedTab,
  allGenres,
  onSelectAll,
  onDeselectAll,
  onBatchMarkWatched,
  onBatchMoveToWatchlist,
  onBatchDelete,
  onBatchAddGenre,
  onBatchSetPriority,
  onExitBatchMode,
  appMode = "cinema",
}: BatchManagementBarProps) {
  const [showTagMenu, setShowTagMenu] = useState(false);
  const [showPriorityMenu, setShowPriorityMenu] = useState(false);
  const [customTag, setCustomTag] = useState("");

  const count = selectedIds.length;
  const isAllSelected = count > 0 && count === totalCount;
  const isGaming = appMode === "gaming";

  return (
    <div
      id="batch-management-floating-bar"
      className="fixed bottom-[max(1rem,env(safe-area-inset-bottom,0px))] sm:bottom-6 inset-x-4 max-w-2xl mx-auto z-50 animate-in slide-in-from-bottom-6 duration-200"
    >
      <div
        className="apple-glass-strong border rounded-3xl p-3 sm:p-3.5 flex flex-col gap-2.5"
        style={{
          borderColor: "var(--brand-border)",
          boxShadow: "var(--shadow-lg)",
        }}
      >
        {/* Top summary row */}
        <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex items-center gap-2 font-bold" style={{ color: "var(--text)" }}>
            <span
              className="w-6 h-6 rounded-lg flex items-center justify-center text-xs font-black shadow-xs tabular-nums"
              style={{
                backgroundColor: "var(--brand)",
                color: "var(--brand-fg)",
              }}
            >
              {count}
            </span>
            <span>{count === 1 ? "1 item selected" : `${count} items selected`}</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={isAllSelected ? onDeselectAll : onSelectAll}
              className="text-xs font-semibold min-h-[38px] sm:min-h-[32px] px-3 sm:px-2.5 py-1 rounded-xl border transition-colors cursor-pointer"
              style={{
                backgroundColor: "var(--surface2)",
                borderColor: "var(--hairline)",
                color: "var(--text)",
              }}
            >
              {isAllSelected ? "Deselect All" : `Select All (${totalCount})`}
            </button>
            <button
              type="button"
              onClick={onExitBatchMode}
              className="min-w-[38px] min-h-[38px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center p-1.5 rounded-xl transition-colors cursor-pointer hover:opacity-80"
              style={{
                backgroundColor: "var(--surface2)",
                color: "var(--text-2)",
              }}
              title="Exit selection mode"
              aria-label="Exit selection mode"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Action Buttons Row */}
        <div className="flex items-center gap-2 pt-0.5 flex-wrap sm:flex-nowrap">
          {!isWatchedTab && onBatchMarkWatched && (
            <div className="relative flex-1 sm:flex-initial">
              <button
                type="button"
                onClick={() => onBatchMarkWatched(5)}
                disabled={count === 0}
                className="w-full min-h-[42px] sm:min-h-[36px] flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl disabled:opacity-40 disabled:pointer-events-none font-bold text-xs shadow-xs transition-all active:scale-95 cursor-pointer"
                style={{
                  backgroundColor: "var(--brand)",
                  color: "var(--brand-fg)",
                }}
              >
                <CheckCircle2 className="w-4 h-4 stroke-[2.5]" />
                <span>{isGaming ? "Mark Played" : "Mark Watched"}</span>
              </button>
            </div>
          )}

          {isWatchedTab && onBatchMoveToWatchlist && (
            <button
              type="button"
              onClick={onBatchMoveToWatchlist}
              disabled={count === 0}
              className="flex-1 sm:flex-initial min-h-[42px] sm:min-h-[36px] flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border disabled:opacity-40 disabled:pointer-events-none font-semibold text-xs transition-colors cursor-pointer"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              <BookmarkPlus className="w-4 h-4" style={{ color: "var(--brand-text)" }} />
              <span>{isGaming ? "To Backlog" : "To Watchlist"}</span>
            </button>
          )}

          {!isWatchedTab && onBatchSetPriority && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowPriorityMenu(!showPriorityMenu);
                  setShowTagMenu(false);
                }}
                disabled={count === 0}
                className="min-h-[42px] sm:min-h-[36px] flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                style={
                  showPriorityMenu
                    ? {
                        backgroundColor: "var(--brand-soft)",
                        borderColor: "var(--brand-border)",
                        color: "var(--brand-text)",
                      }
                    : {
                        backgroundColor: "var(--surface)",
                        borderColor: "var(--border)",
                        color: "var(--text)",
                      }
                }
                title="Set priority for selected items"
              >
                <Flame className="w-3.5 h-3.5" style={{ color: "var(--brand-text)" }} />
                <span>Priority</span>
              </button>

              {showPriorityMenu && (
                <div
                  className="absolute bottom-full mb-2 left-0 sm:left-auto sm:right-0 w-56 apple-glass-strong border rounded-2xl p-2.5 z-50 animate-in fade-in zoom-in-95"
                  style={{
                    borderColor: "var(--border)",
                    boxShadow: "var(--shadow-lg)",
                  }}
                >
                  <div className="text-xs font-bold mb-2 px-1" style={{ color: "var(--text)" }}>
                    Set Priority for {count} {isGaming ? "game" : "title"}{count === 1 ? "" : "s"}:
                  </div>
                  <div className="space-y-1">
                    {PRIORITY_ORDER.map((level) => {
                      const cfg = PRIORITY_CONFIGS[level];
                      const label = getPriorityLabel(level, appMode);
                      return (
                        <button
                          key={level}
                          type="button"
                          onClick={() => {
                            onBatchSetPriority(level);
                            setShowPriorityMenu(false);
                          }}
                          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs transition-colors text-left cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 ${cfg.badgeText}`}
                        >
                          <span className="font-semibold leading-tight" style={{ color: "var(--text)" }}>
                            {label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {onBatchAddGenre && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowTagMenu(!showTagMenu);
                  setShowPriorityMenu(false);
                }}
                disabled={count === 0}
                className="min-h-[42px] sm:min-h-[36px] flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                style={
                  showTagMenu
                    ? {
                        backgroundColor: "var(--brand-soft)",
                        borderColor: "var(--brand-border)",
                        color: "var(--brand-text)",
                      }
                    : {
                        backgroundColor: "var(--surface)",
                        borderColor: "var(--border)",
                        color: "var(--text)",
                      }
                }
              >
                <Tag className="w-3.5 h-3.5" />
                <span>Tag</span>
              </button>

              {showTagMenu && (
                <div
                  className="absolute bottom-full mb-2 left-0 sm:left-auto sm:right-0 w-64 apple-glass-strong border rounded-2xl p-3 z-50 animate-in fade-in zoom-in-95"
                  style={{
                    borderColor: "var(--border)",
                    boxShadow: "var(--shadow-lg)",
                  }}
                >
                  <div className="text-xs font-bold mb-2" style={{ color: "var(--text)" }}>
                    Apply Genre / Tag:
                  </div>

                  <div className="flex items-center gap-1.5 mb-2.5">
                    <input
                      type="text"
                      value={customTag}
                      onChange={(e) => setCustomTag(e.target.value)}
                      placeholder="e.g. Favorite, Sci-Fi..."
                      className="flex-1 border rounded-xl px-2.5 py-1.5 text-xs focus:outline-none"
                      style={{
                        backgroundColor: "var(--surface)",
                        borderColor: "var(--border)",
                        color: "var(--text)",
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && customTag.trim()) {
                          onBatchAddGenre(customTag.trim());
                          setCustomTag("");
                          setShowTagMenu(false);
                        }
                      }}
                    />
                    <button
                      type="button"
                      disabled={!customTag.trim()}
                      onClick={() => {
                        if (customTag.trim()) {
                          onBatchAddGenre(customTag.trim());
                          setCustomTag("");
                          setShowTagMenu(false);
                        }
                      }}
                      className="px-2.5 py-1.5 font-bold text-xs rounded-xl disabled:opacity-40 cursor-pointer"
                      style={{
                        backgroundColor: "var(--brand)",
                        color: "var(--brand-fg)",
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="max-h-36 overflow-y-auto space-y-0.5">
                    {allGenres.slice(0, 10).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => {
                          onBatchAddGenre(g);
                          setShowTagMenu(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors flex items-center justify-between hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                        style={{ color: "var(--text)" }}
                      >
                        <span>{g}</span>
                        <Plus className="w-3 h-3" style={{ color: "var(--text-3)" }} />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onBatchDelete}
            disabled={count === 0}
            className="min-h-[42px] sm:min-h-[36px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border font-semibold text-xs transition-colors cursor-pointer disabled:opacity-40 disabled:pointer-events-none bg-red-500/10 hover:bg-red-500/18 border-red-500/25 text-red-700 dark:text-red-300"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete ({count})</span>
          </button>
        </div>
      </div>
    </div>
  );
}
