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
      className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:bottom-6 inset-x-4 max-w-2xl mx-auto z-50 animate-in slide-in-from-bottom-6 duration-200"
    >
      <div
        className="apple-glass-strong border border-[var(--border)] rounded-[28px] p-3 sm:p-3.5 flex flex-col gap-2.5"
        style={{ boxShadow: "var(--shadow-bar)" }}
      >
        {/* Top summary row */}
        <div className="flex items-center justify-between gap-3 text-xs sm:text-sm px-0.5">
          <div className="flex items-center gap-2 font-semibold text-[var(--text)]">
            <span className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold tabular-nums bg-[var(--brand)] text-[var(--brand-fg)] shadow-[0_2px_8px_var(--brand-shadow)]">
              {count}
            </span>
            <span>{count === 1 ? "1 selected" : `${count} selected`}</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={isAllSelected ? onDeselectAll : onSelectAll}
              className="text-xs font-semibold h-[34px] sm:h-[30px] px-3 rounded-full bg-[var(--surface2)] hover:bg-[var(--surface3)] text-[var(--text)] transition-colors cursor-pointer active:scale-95"
            >
              {isAllSelected ? "Deselect All" : `All (${totalCount})`}
            </button>
            <button
              type="button"
              onClick={onExitBatchMode}
              className="w-[34px] h-[34px] sm:w-[30px] sm:h-[30px] flex items-center justify-center rounded-full bg-[var(--surface2)] hover:bg-[var(--surface3)] text-[var(--text-2)] transition-colors cursor-pointer active:scale-95"
              title="Exit selection mode"
              aria-label="Exit selection mode"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Action Buttons Row */}
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          {!isWatchedTab && onBatchMarkWatched && (
            <button
              type="button"
              onClick={() => onBatchMarkWatched(5)}
              disabled={count === 0}
              className="flex-1 sm:flex-initial h-[40px] sm:h-[36px] flex items-center justify-center gap-1.5 px-4 rounded-full disabled:opacity-40 disabled:pointer-events-none font-semibold text-xs bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] shadow-[0_3px_12px_var(--brand-shadow)] transition-all active:scale-95 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 stroke-[2.2]" />
              <span>{isGaming ? "Mark Played" : "Mark Watched"}</span>
            </button>
          )}

          {isWatchedTab && onBatchMoveToWatchlist && (
            <button
              type="button"
              onClick={onBatchMoveToWatchlist}
              disabled={count === 0}
              className="flex-1 sm:flex-initial h-[40px] sm:h-[36px] flex items-center justify-center gap-1.5 px-4 rounded-full disabled:opacity-40 disabled:pointer-events-none font-semibold text-xs bg-[var(--surface)] hover:bg-[var(--card-hover)] text-[var(--text)] shadow-[var(--shadow-xs)] transition-all active:scale-95 cursor-pointer"
            >
              <BookmarkPlus className="w-4 h-4 text-[var(--brand-text)]" />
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
                className={`h-[40px] sm:h-[36px] flex items-center gap-1.5 px-3.5 rounded-full text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:pointer-events-none active:scale-95 ${
                  showPriorityMenu
                    ? "bg-[var(--brand-soft)] text-[var(--brand-text)]"
                    : "bg-[var(--surface)] hover:bg-[var(--card-hover)] text-[var(--text)] shadow-[var(--shadow-xs)]"
                }`}
                title="Set priority for selected items"
              >
                <Flame className="w-3.5 h-3.5 text-[var(--brand-text)]" />
                <span>Priority</span>
              </button>

              {showPriorityMenu && (
                <div
                  className="absolute bottom-full mb-2.5 left-0 sm:left-auto sm:right-0 w-52 apple-glass-strong border border-[var(--border)] rounded-2xl p-1.5 z-50 animate-in fade-in zoom-in-95"
                  style={{ boxShadow: "var(--shadow-lg)" }}
                >
                  <div className="text-[11px] font-medium px-2.5 py-1 text-[var(--text-3)]">
                    Set Priority
                  </div>
                  <div className="space-y-0.5">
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
                          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-[var(--text)] hover:bg-[var(--surface2)] transition-colors text-left cursor-pointer"
                        >
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cfg.dotBg}`} />
                          <span>{label}</span>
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
                className={`h-[40px] sm:h-[36px] flex items-center gap-1.5 px-3.5 rounded-full text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:pointer-events-none active:scale-95 ${
                  showTagMenu
                    ? "bg-[var(--brand-soft)] text-[var(--brand-text)]"
                    : "bg-[var(--surface)] hover:bg-[var(--card-hover)] text-[var(--text)] shadow-[var(--shadow-xs)]"
                }`}
              >
                <Tag className="w-3.5 h-3.5" />
                <span>Tag</span>
              </button>

              {showTagMenu && (
                <div
                  className="absolute bottom-full mb-2.5 left-0 sm:left-auto sm:right-0 w-64 apple-glass-strong border border-[var(--border)] rounded-2xl p-2.5 z-50 animate-in fade-in zoom-in-95"
                  style={{ boxShadow: "var(--shadow-lg)" }}
                >
                  <div className="text-[11px] font-medium text-[var(--text-3)] px-1 mb-2">
                    Apply Genre / Tag
                  </div>

                  <div className="flex items-center gap-1.5 mb-2">
                    <input
                      type="text"
                      value={customTag}
                      onChange={(e) => setCustomTag(e.target.value)}
                      placeholder="e.g. Favorite, Sci-Fi..."
                      className="flex-1 bg-[var(--surface2)] text-[var(--text)] rounded-full px-3 py-1.5 text-xs focus:outline-none"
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
                      className="w-7 h-7 flex items-center justify-center rounded-full bg-[var(--brand)] text-[var(--brand-fg)] disabled:opacity-40 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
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
                        className="w-full text-left px-2.5 py-1.5 rounded-xl text-xs text-[var(--text)] hover:bg-[var(--surface2)] transition-colors flex items-center justify-between cursor-pointer"
                      >
                        <span>{g}</span>
                        <Plus className="w-3 h-3 text-[var(--text-3)]" />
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
            className="h-[40px] sm:h-[36px] flex items-center justify-center gap-1.5 px-3.5 rounded-full font-semibold text-xs transition-all cursor-pointer disabled:opacity-40 disabled:pointer-events-none active:scale-95 bg-rose-500/[0.12] hover:bg-rose-500/[0.20] text-rose-600 dark:text-rose-400 ml-auto"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>
        </div>
      </div>
    </div>
  );
}
