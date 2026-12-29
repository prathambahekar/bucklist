import React from "react";
import { X, Shuffle, Check, Tv } from "lucide-react";
import { getPosterUrl } from "../lib/api";
import { PriorityBadge } from "./PriorityBadge";
import { OttBadge } from "./OttBadge";
import type { WatchlistMovie } from "../types";

export type SoloPickFilter = "all" | "must_watch" | "movie" | "tv";

interface SoloPickModalProps {
  pickedMovie: WatchlistMovie | null;
  onClose: () => void;
  onOpenDetail: (movie: WatchlistMovie) => void;
  onPickAnother: (filter?: SoloPickFilter) => void;
  onMarkWatched?: (movie: WatchlistMovie) => void;
  onTrackEpisodes?: (movie: WatchlistMovie) => void;
  activeFilter: SoloPickFilter;
  onChangeFilter: (filter: SoloPickFilter) => void;
  poolCounts: {
    all: number;
    must_watch: number;
    movie: number;
    tv: number;
  };
  isTv: boolean;
  isAnime: boolean;
  hasExternalFilter: boolean;
}

const POSTER_FALLBACK =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 450'%3E%3Crect width='300' height='450' fill='%231c1c1e'/%3E%3Ccircle cx='150' cy='210' r='44' fill='%23f5c518' fill-opacity='0.14'/%3E%3C/svg%3E";

export function SoloPickModal({
  pickedMovie,
  onClose,
  onOpenDetail,
  onPickAnother,
  onMarkWatched,
  onTrackEpisodes,
  activeFilter,
  onChangeFilter,
  poolCounts,
  isTv,
  isAnime,
  hasExternalFilter,
}: SoloPickModalProps) {
  if (!pickedMovie) return null;

  const typeLabel = isAnime
    ? isTv
      ? "Anime Series"
      : "Anime Film"
    : isTv
    ? "TV Series"
    : "Movie";

  const activePoolSize = poolCounts[activeFilter];
  const filterOptions: Array<{ id: SoloPickFilter; label: string; count: number }> = [
    { id: "all", label: hasExternalFilter ? "Filtered" : "All", count: poolCounts.all },
  ];
  if (poolCounts.must_watch > 0 && poolCounts.must_watch < poolCounts.all) {
    filterOptions.push({ id: "must_watch", label: "Must Watch", count: poolCounts.must_watch });
  }
  if (poolCounts.movie > 0 && poolCounts.tv > 0) {
    filterOptions.push({ id: "movie", label: "Movies", count: poolCounts.movie });
    filterOptions.push({ id: "tv", label: "Series", count: poolCounts.tv });
  }

  return (
    <div
      id="solo-pick-modal-backdrop"
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/45 dark:bg-black/75 backdrop-blur-md animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        id="solo-pick-modal"
        className="apple-sheet border-t sm:border border-[var(--border)] rounded-t-[30px] sm:rounded-[28px] max-w-sm w-full p-5 sm:p-6 space-y-5 text-center relative animate-in slide-in-from-bottom sm:zoom-in-95 duration-200 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full mx-auto -mt-1 bg-[var(--surface3)] sm:hidden" />

        <button
          id="solo-pick-close-btn"
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center bg-[var(--surface2)] hover:bg-[var(--surface3)] text-[var(--text-2)] cursor-pointer transition-colors"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-1">
          <p className="text-[12.5px] font-medium text-[var(--text-3)]">
            Tonight&apos;s pick
          </p>
          {filterOptions.length > 1 && (
            <div className="flex items-center justify-center gap-1.5 pt-1.5 flex-wrap">
              {filterOptions.map((opt) => {
                const isSelected = activeFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChangeFilter(opt.id);
                      if (!isSelected) {
                        onPickAnother(opt.id);
                      }
                    }}
                    className={`h-[26px] px-2.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer active:scale-95 ${
                      isSelected
                        ? "bg-[var(--brand-soft)] text-[var(--brand-text)] ring-1 ring-inset ring-[var(--brand)]/25"
                        : "bg-[var(--surface2)] text-[var(--text-3)] hover:text-[var(--text)]"
                    }`}
                  >
                    {opt.label} ({opt.count})
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            const chosen = pickedMovie;
            onClose();
            onOpenDetail(chosen);
          }}
          className="block mx-auto group cursor-pointer active:scale-[0.98] transition-transform"
        >
          <img
            key={pickedMovie.id}
            src={getPosterUrl(pickedMovie.poster_path) || POSTER_FALLBACK}
            alt={pickedMovie.title}
            className="w-32 h-48 mx-auto rounded-[16px] object-cover shadow-[var(--shadow-lg)] bg-[var(--surface2)] animate-in zoom-in-95 duration-200"
            referrerPolicy="no-referrer"
            onError={(e) => {
              const target = e.currentTarget;
              if (!target.dataset.failed) {
                target.dataset.failed = "true";
                target.src = POSTER_FALLBACK;
              }
            }}
          />
        </button>

        <div className="space-y-2">
          <div className="space-y-1">
            <h3 className="text-[20px] font-bold tracking-[-0.025em] text-[var(--text)] leading-snug line-clamp-2">
              {pickedMovie.title}
            </h3>
            <p className="text-[13px] text-[var(--text-3)] tabular-nums">
              {[typeLabel, pickedMovie.release_year].filter(Boolean).join(" · ")}
            </p>
          </div>

          <div className="flex items-center justify-center gap-1.5 flex-wrap">
            <PriorityBadge priority={pickedMovie.priority || "wanna_see"} size="sm" />
            {(pickedMovie.genres || []).slice(0, 2).map((genre) => (
              <span
                key={genre}
                className="inline-flex items-center h-[22px] px-2 rounded-full bg-[var(--surface2)] text-[var(--text-2)] text-[11px] font-medium"
              >
                {genre}
              </span>
            ))}
          </div>

          {pickedMovie.platforms && pickedMovie.platforms.length > 0 && (
            <div className="flex items-center justify-center gap-1.5 flex-wrap pt-0.5">
              {pickedMovie.platforms.slice(0, 3).map((p) => (
                <OttBadge key={p} platform={p} size="sm" />
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <button
            id="solo-pick-details-btn"
            type="button"
            onClick={() => {
              const chosen = pickedMovie;
              onClose();
              onOpenDetail(chosen);
            }}
            className="w-full min-h-[46px] px-4 rounded-full text-[15px] font-semibold cursor-pointer active:scale-[0.98] transition-all"
            style={{ backgroundColor: "var(--brand)", color: "var(--brand-fg)" }}
          >
            View Details
          </button>

          <div className="flex items-center gap-2">
            <button
              id="solo-pick-another-btn"
              type="button"
              onClick={() => onPickAnother()}
              disabled={activePoolSize <= 1}
              className="flex-1 min-h-[44px] px-4 rounded-full bg-[var(--surface2)] text-[var(--text)] font-medium text-[14px] inline-flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Shuffle className="w-4 h-4 shrink-0" />
              <span>Pick Another</span>
            </button>

            {isTv && onTrackEpisodes ? (
              <button
                id="solo-pick-track-btn"
                type="button"
                onClick={() => {
                  const chosen = pickedMovie;
                  onClose();
                  onTrackEpisodes(chosen);
                }}
                className="min-h-[44px] px-4 rounded-full bg-[var(--brand-soft)] text-[var(--brand-text)] font-semibold text-[13px] inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-all shrink-0"
                title="Track Seasons & Episodes"
              >
                <Tv className="w-4 h-4 shrink-0" />
                <span>Episodes</span>
              </button>
            ) : onMarkWatched ? (
              <button
                id="solo-pick-watched-btn"
                type="button"
                onClick={() => {
                  const chosen = pickedMovie;
                  onClose();
                  onMarkWatched(chosen);
                }}
                className="min-h-[44px] px-4 rounded-full bg-emerald-500/[0.13] dark:bg-emerald-400/[0.18] text-emerald-700 dark:text-emerald-200 font-semibold text-[13px] inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-all shrink-0"
                title="Mark as Watched"
              >
                <Check className="w-4 h-4 stroke-[2.5] shrink-0" />
                <span>Watched</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
