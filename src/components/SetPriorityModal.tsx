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
      className="fixed inset-0 bg-black/40 dark:bg-black/70 backdrop-blur-sm z-[120] flex flex-col justify-end sm:items-center sm:justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        id="set-priority-modal"
        className="w-full max-w-md mx-auto bg-[var(--surface)] border-t sm:border border-[var(--border)] rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-[var(--shadow-lg)] relative animate-in slide-in-from-bottom sm:zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-[var(--surface3)] rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--brand-soft)] border border-[var(--brand-border)] text-[var(--brand-text)] flex items-center justify-center shrink-0">
              {isGaming ? <Gamepad2 className="w-4 h-4" /> : <BookmarkPlus className="w-4 h-4" />}
            </div>
            <div>
              <h3 className="text-base font-semibold tracking-tight text-[var(--text)]">
                {isGaming ? "Add to Gaming Backlog" : "Add to Watchlist"}
              </h3>
              <p className="text-xs text-[var(--text-3)]">
                {isGaming ? "Choose a backlog priority" : "Choose a watchlist priority"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--surface2)]/70 hover:bg-[var(--surface2)] text-[var(--text-2)] transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-[var(--bg)] border border-[var(--border)] mb-4">
          <div className="w-11 h-15 rounded-xl overflow-hidden bg-[var(--surface2)] shrink-0">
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
            <h4 className="text-sm font-semibold text-[var(--text)] truncate">{movie.title}</h4>
            <div className="flex items-center gap-1.5 text-xs text-[var(--text-3)] mt-0.5">
              {movie.release_year && <span className="tabular-nums">{movie.release_year}</span>}
              {movie.genres && movie.genres.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate max-w-[160px]">{movie.genres.slice(0, 2).join(", ")}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-2 mb-1">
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
                className={`w-full flex items-center justify-between p-3 rounded-2xl border transition-all cursor-pointer text-left group active:scale-[0.99] ${
                  isSelected
                    ? "bg-[var(--brand-soft)] border-[var(--brand-border)]"
                    : "bg-[var(--bg)]/60 hover:bg-[var(--surface2)]/60 border-[var(--border)]"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
                      isSelected
                        ? "bg-[var(--surface)] border-[var(--brand-border)]"
                        : `${cfg.badgeBg} ${cfg.badgeBorder}`
                    }`}
                  >
                    {lvl === "wanna_see" && isGaming ? (
                      <Gamepad2 className="w-4 h-4 text-[var(--text-2)]" />
                    ) : (
                      PRIORITY_ICONS[lvl]
                    )}
                  </div>

                  <div className="flex flex-col min-w-0">
                    <span className={`text-sm font-semibold leading-tight ${isSelected ? "text-[var(--text)]" : cfg.badgeText}`}>
                      {dynamicLabel}
                    </span>
                    <span className="text-[11px] text-[var(--text-3)] truncate">{dynamicDesc}</span>
                  </div>
                </div>

                <div className="shrink-0 ml-2">
                  {isSelected ? (
                    <div className="w-5 h-5 rounded-full bg-[var(--brand)] text-[var(--brand-fg)] flex items-center justify-center">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </div>
                  ) : (
                    <div className="w-5 h-5 rounded-full border border-[var(--border2)] group-hover:border-[var(--brand)]" />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
