import React, { useEffect } from "react";
import { X, Flame, Star, Film, Coffee, Check, BookmarkPlus, Gamepad2 } from "lucide-react";
import type { AppMode, PriorityLevel, SearchResult, WatchlistMovie } from "../types";
import { PRIORITY_ORDER, PRIORITY_CONFIGS, getPriorityLabel, getPriorityDescription } from "../types";
import { getPosterUrl } from "../lib/api";

interface SetPriorityModalProps {
  movie: SearchResult | WatchlistMovie | null;
  isOpen: boolean;
  onClose: () => void;
  onSelectPriority: (priority: PriorityLevel, movie: SearchResult | WatchlistMovie) => void;
  initialPriority?: PriorityLevel;
  appMode?: AppMode;
}

const PRIORITY_ICONS: Record<PriorityLevel, React.ReactNode> = {
  must_watch: <Flame className="w-4 h-4 text-rose-500 dark:text-rose-400" />,
  very_interested: <Star className="w-4 h-4 text-amber-500 dark:text-amber-400 fill-amber-500/20" />,
  wanna_see: <Film className="w-4 h-4 text-[var(--text-2)]" />,
  maybe_later: <Coffee className="w-4 h-4 text-sky-500 dark:text-sky-400" />,
};

export const SetPriorityModal: React.FC<SetPriorityModalProps> = ({
  movie,
  isOpen,
  onClose,
  onSelectPriority,
  initialPriority = "wanna_see",
  appMode = "cinema",
}) => {
  const isGaming = appMode === "gaming" || (movie && "media_type" in movie && movie.media_type === "game");

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (movie && (e.key === "1" || e.key === "2" || e.key === "3" || e.key === "4")) {
        const index = parseInt(e.key, 10) - 1;
        if (PRIORITY_ORDER[index]) {
          onSelectPriority(PRIORITY_ORDER[index], movie);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, movie, onClose, onSelectPriority]);

  if (!isOpen || !movie) return null;

  const poster = getPosterUrl(movie.poster_path);

  return (
    <div
      id="set-priority-modal-backdrop"
      className="fixed inset-0 bg-black/45 dark:bg-black/75 backdrop-blur-md z-[120] flex flex-col justify-end sm:items-center sm:justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        id="set-priority-modal"
        className="w-full max-w-md mx-auto apple-sheet border-t sm:border border-[var(--border)] rounded-t-[30px] sm:rounded-[30px] overflow-hidden relative animate-in slide-in-from-bottom sm:zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="brand-ambient-header px-5 pt-3 sm:pt-5 pb-4">
          <div className="w-10 h-1 bg-[var(--surface3)] rounded-full mx-auto mb-3.5 sm:hidden" />

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-2xl bg-[var(--brand-soft)] text-[var(--brand-text)] flex items-center justify-center shrink-0">
                {isGaming ? <Gamepad2 className="w-4 h-4" /> : <BookmarkPlus className="w-4 h-4" />}
              </div>
              <div>
                <h3 className="text-base font-bold tracking-[-0.02em] text-[var(--text)]">
                  {isGaming ? "Add to Backlog" : "Add to Watchlist"}
                </h3>
                <p className="text-xs text-[var(--text-3)]">
                  Choose a priority level
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--surface2)]/90 hover:bg-[var(--surface3)] text-[var(--text-2)] transition-colors cursor-pointer active:scale-95"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4">
          {/* Borderless tonal media preview */}
          <div className="flex items-center gap-3.5 p-2.5 rounded-2xl bg-[var(--surface)] shadow-[var(--shadow-xs)]">
            <div className="w-11 h-16 rounded-xl overflow-hidden bg-[var(--surface2)] shrink-0">
              {poster ? (
                <img
                  src={poster}
                  alt={movie.title}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[var(--text-3)]">
                  {isGaming ? <Gamepad2 className="w-5 h-5" /> : <Film className="w-5 h-5" />}
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="text-sm font-semibold tracking-[-0.01em] text-[var(--text)] truncate">
                {movie.title}
              </h4>
              <div className="flex items-center gap-1.5 text-xs text-[var(--text-3)] mt-0.5">
                {movie.release_year && <span className="tabular-nums">{movie.release_year}</span>}
                {movie.genres && movie.genres.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate max-w-[180px]">{movie.genres.slice(0, 2).join(", ")}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Apple Inset Grouped Priority Options */}
          <div className="rounded-2xl bg-[var(--surface)] shadow-[var(--shadow-xs)] overflow-hidden p-1.5 space-y-1">
            {PRIORITY_ORDER.map((lvl) => {
              const cfg = PRIORITY_CONFIGS[lvl];
              const isSelected = initialPriority === lvl;
              const dynamicLabel = getPriorityLabel(lvl, isGaming ? "gaming" : "cinema");
              const dynamicDesc = getPriorityDescription(lvl, isGaming ? "gaming" : "cinema");

              return (
                <button
                  key={lvl}
                  id={`priority-opt-${lvl}`}
                  type="button"
                  onClick={() => onSelectPriority(lvl, movie)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl transition-all cursor-pointer text-left group active:scale-[0.99] min-h-[54px] ${
                    isSelected
                      ? "bg-[var(--brand-soft)]"
                      : "hover:bg-[var(--surface2)]/70"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        isSelected ? "bg-[var(--surface)] shadow-[var(--shadow-xs)]" : cfg.badgeBg
                      }`}
                    >
                      {lvl === "wanna_see" && isGaming ? (
                        <Gamepad2 className="w-4 h-4 text-[var(--text-2)]" />
                      ) : (
                        PRIORITY_ICONS[lvl]
                      )}
                    </div>

                    <div className="flex flex-col min-w-0">
                      <span className="text-sm font-semibold leading-tight text-[var(--text)]">
                        {dynamicLabel}
                      </span>
                      <span className="text-[11.5px] text-[var(--text-3)] truncate mt-0.5">
                        {dynamicDesc}
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0 ml-3">
                    {isSelected ? (
                      <div className="w-6 h-6 rounded-full bg-[var(--brand)] text-[var(--brand-fg)] flex items-center justify-center shadow-[0_2px_8px_var(--brand-shadow)]">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </div>
                    ) : (
                      <div className="w-6 h-6 rounded-full bg-[var(--surface2)] group-hover:bg-[var(--surface3)] transition-colors" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
