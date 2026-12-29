import React from "react";
import {
  X,
  Loader2,
  Shuffle,
  MessageSquare,
  ChevronRight,
  CheckCircle2,
  Trash2,
} from "lucide-react";
import { getPosterUrl } from "../lib/api";
import type {
  BlendRecord,
  BlendSnapshotItem,
  BlendPick,
} from "../types";

interface BlendModalsProps {
  showInviteModal: boolean;
  onCloseInvite: () => void;
  inviteEmail: string;
  onInviteEmailChange: (value: string) => void;
  inviteError: string | null;
  onSendInvite: (e: React.FormEvent) => void;

  pickedTonight: BlendSnapshotItem | BlendPick | null;
  onClosePickedTonight: () => void;
  onOpenDetail: (item: BlendSnapshotItem | BlendPick) => void;
  onPickAnother: () => void;
  myWatchedTmdbSet: Set<number>;
  friendWatchedTmdbSet: Set<number>;
  partnerName?: string;

  confirmRemoveBlend: BlendRecord | null;
  onCloseConfirmRemove: () => void;
  onConfirmRemove: () => void;

  noteModalPick: BlendPick | null;
  onCloseNoteModal: () => void;
  noteDraft: string;
  onNoteDraftChange: (value: string) => void;
  onSaveNote: (e: React.FormEvent) => void;
  onClearNote: () => void;

  moreActionPick: BlendPick | null;
  onCloseMoreAction: () => void;
  onOpenNoteModal: (pick: BlendPick) => void;
  onTogglePickWatched: (pick: BlendPick) => void;
  onRemovePick: (pick: BlendPick) => void;

  showRenameModal: boolean;
  onCloseRename: () => void;
  renameDraft: string;
  onRenameDraftChange: (value: string) => void;
  originalPartnerName: string;
  hasCustomNickname: boolean;
  onSaveRename: (e: React.FormEvent) => void;
  onResetRename: () => void;

  myUid: string;
  busyAction: string | null;
  posterFallback: string;
  formatDisplayName: (name: string) => string;
  formatMediaTypeLabel: (type?: string) => string;
}

const NOTE_CHIPS = ["Friday night", "In IMAX", "Rewatch", "Save for weekend"];

export function BlendModals({
  showInviteModal,
  onCloseInvite,
  inviteEmail,
  onInviteEmailChange,
  inviteError,
  onSendInvite,
  pickedTonight,
  onClosePickedTonight,
  onOpenDetail,
  onPickAnother,
  myWatchedTmdbSet,
  friendWatchedTmdbSet,
  partnerName,
  confirmRemoveBlend,
  onCloseConfirmRemove,
  onConfirmRemove,
  noteModalPick,
  onCloseNoteModal,
  noteDraft,
  onNoteDraftChange,
  onSaveNote,
  onClearNote,
  moreActionPick,
  onCloseMoreAction,
  onOpenNoteModal,
  onTogglePickWatched,
  onRemovePick,
  showRenameModal,
  onCloseRename,
  renameDraft,
  onRenameDraftChange,
  originalPartnerName,
  hasCustomNickname,
  onSaveRename,
  onResetRename,
  myUid,
  busyAction,
  posterFallback,
  formatDisplayName,
  formatMediaTypeLabel,
}: BlendModalsProps) {
  return (
    <>
      {/* New Blend Invite Modal (Apple Sheet) */}
      {showInviteModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/45 dark:bg-black/75 backdrop-blur-md animate-in fade-in duration-150"
          onClick={onCloseInvite}
        >
          <div
            className="apple-sheet border-t sm:border border-[var(--border)] rounded-t-[30px] sm:rounded-[28px] max-w-sm w-full p-5 sm:p-6 space-y-5 animate-in slide-in-from-bottom sm:zoom-in-95 duration-200 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full mx-auto -mt-1 bg-[var(--surface3)] sm:hidden" />

            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[19px] font-bold tracking-[-0.025em] text-[var(--text)]">
                  Start a Blend
                </h3>
                <p className="text-[13px] text-[var(--text-3)] mt-1 leading-snug">
                  Enter the Google email your friend uses on Bucklist.
                </p>
              </div>
              <button
                type="button"
                onClick={onCloseInvite}
                className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--surface2)] text-[var(--text-2)] cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={onSendInvite} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="blend-email-input" className="text-[12.5px] font-medium text-[var(--text-2)] px-1">
                  Friend&apos;s email
                </label>
                <input
                  id="blend-email-input"
                  type="email"
                  required
                  autoFocus
                  value={inviteEmail}
                  onChange={(e) => onInviteEmailChange(e.target.value)}
                  placeholder="friend@gmail.com"
                  className="w-full min-h-[46px] px-4 rounded-[14px] bg-[var(--surface2)] text-[15px] text-[var(--text)] placeholder:text-[var(--text-3)] outline-none focus:ring-2 focus:ring-[var(--brand)] transition-all"
                />
              </div>

              {inviteError && (
                <p className="text-[12.5px] text-rose-600 dark:text-rose-400 px-1">
                  {inviteError}
                </p>
              )}

              <button
                id="blend-send-invite-submit"
                type="submit"
                disabled={busyAction === "invite"}
                className="w-full min-h-[46px] px-4 rounded-full text-[15px] font-semibold cursor-pointer active:scale-[0.98] transition-all disabled:opacity-50"
                style={{ backgroundColor: "var(--brand)", color: "var(--brand-fg)" }}
              >
                {busyAction === "invite" ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Sending…</span>
                  </span>
                ) : (
                  "Send Invite"
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Pick for Tonight Reveal Sheet */}
      {pickedTonight && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/45 dark:bg-black/75 backdrop-blur-md animate-in fade-in duration-150"
          onClick={onClosePickedTonight}
        >
          <div
            className="apple-sheet border-t sm:border border-[var(--border)] rounded-t-[30px] sm:rounded-[28px] max-w-sm w-full p-6 space-y-5 text-center animate-in slide-in-from-bottom sm:zoom-in-95 duration-200 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full mx-auto -mt-1 bg-[var(--surface3)] sm:hidden" />

            <p className="text-[12.5px] font-medium text-[var(--text-3)]">
              Tonight&apos;s pick
            </p>

            <img
              src={getPosterUrl(pickedTonight.poster_path) || posterFallback}
              alt={pickedTonight.title}
              className="w-32 h-48 mx-auto rounded-[16px] object-cover shadow-[var(--shadow-lg)] bg-[var(--surface2)]"
            />

            <div className="space-y-1">
              <h3 className="text-[20px] font-bold tracking-[-0.025em] text-[var(--text)] leading-snug">
                {pickedTonight.title}
              </h3>
              <p className="text-[13px] text-[var(--text-3)]">
                {[formatMediaTypeLabel(pickedTonight.media_type), pickedTonight.release_year]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {(() => {
                const iWatched = myWatchedTmdbSet.has(pickedTonight.tmdb_id);
                const friendWatched = friendWatchedTmdbSet.has(pickedTonight.tmdb_id);
                if (!iWatched && !friendWatched) return null;
                const friendFirst = partnerName
                  ? formatDisplayName(partnerName.split(" ")[0] || "Friend")
                  : "Friend";
                const label =
                  iWatched && friendWatched
                    ? `Both you & ${friendFirst} already watched this`
                    : friendWatched
                    ? `${friendFirst} already watched this`
                    : "You already watched this";
                return (
                  <p className="pt-1 text-[12px] font-semibold text-amber-700 dark:text-amber-300">
                    {label}
                  </p>
                );
              })()}
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  const chosen = pickedTonight;
                  onClosePickedTonight();
                  onOpenDetail(chosen);
                }}
                className="w-full min-h-[46px] px-4 rounded-full text-[15px] font-semibold cursor-pointer active:scale-[0.98] transition-all"
                style={{ backgroundColor: "var(--brand)", color: "var(--brand-fg)" }}
              >
                View Details
              </button>
              <button
                type="button"
                onClick={onPickAnother}
                className="w-full min-h-[44px] px-4 rounded-full bg-[var(--surface2)] text-[var(--text)] font-medium text-[14px] inline-flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all"
              >
                <Shuffle className="w-4 h-4" />
                <span>Pick Another</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Remove / Leave Blend Confirmation Sheet */}
      {confirmRemoveBlend && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/45 dark:bg-black/75 backdrop-blur-md animate-in fade-in duration-150"
          onClick={onCloseConfirmRemove}
        >
          <div
            className="apple-sheet border-t sm:border border-[var(--border)] rounded-t-[30px] sm:rounded-[28px] max-w-sm w-full p-5 sm:p-6 space-y-5 animate-in slide-in-from-bottom sm:zoom-in-95 duration-200 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full mx-auto -mt-1 bg-[var(--surface3)] sm:hidden" />

            <div className="text-center space-y-1.5 pt-1">
              <h3 className="text-[17px] font-bold tracking-[-0.02em] text-[var(--text)]">
                Remove this blend?
              </h3>
              <p className="text-[13px] text-[var(--text-3)] leading-relaxed max-w-[260px] mx-auto">
                Your personal watchlist stays untouched. Only the shared blend connection will be removed.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={busyAction === `remove-${confirmRemoveBlend.id}`}
                onClick={onConfirmRemove}
                className="w-full min-h-[46px] px-4 rounded-full bg-[#ff3b30] hover:bg-[#e03329] dark:bg-[#ff453a] text-white font-semibold text-[15px] cursor-pointer active:scale-[0.98] transition-all disabled:opacity-50"
              >
                {busyAction === `remove-${confirmRemoveBlend.id}` ? "Removing…" : "Remove"}
              </button>
              <button
                type="button"
                onClick={onCloseConfirmRemove}
                className="w-full min-h-[46px] px-4 rounded-full bg-[var(--surface2)] text-[var(--text)] font-medium text-[15px] cursor-pointer active:scale-[0.98] transition-all"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Note Modal (Apple Sheet) */}
      {noteModalPick && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/45 dark:bg-black/75 backdrop-blur-md animate-in fade-in duration-150"
          onClick={onCloseNoteModal}
        >
          <div
            className="apple-sheet border-t sm:border border-[var(--border)] rounded-t-[30px] sm:rounded-[28px] max-w-sm w-full p-5 sm:p-6 space-y-4 animate-in slide-in-from-bottom sm:zoom-in-95 duration-200 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full mx-auto -mt-1 bg-[var(--surface3)] sm:hidden" />

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-[18px] font-bold tracking-[-0.025em] text-[var(--text)]">
                  Quick Note
                </h3>
                <p className="text-[13px] text-[var(--text-3)] mt-0.5 truncate">
                  {noteModalPick.title}
                </p>
              </div>
              <button
                type="button"
                onClick={onCloseNoteModal}
                className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--surface2)] text-[var(--text-2)] cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {NOTE_CHIPS.map((chip) => {
                const selected = noteDraft.trim().toLowerCase() === chip.toLowerCase();
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => onNoteDraftChange(chip)}
                    className={`min-h-[32px] px-3 rounded-full text-[12px] font-semibold transition-all cursor-pointer active:scale-95 ${
                      selected
                        ? "bg-[var(--brand)] text-[var(--brand-fg)]"
                        : "bg-[var(--surface2)] text-[var(--text-2)] hover:text-[var(--text)]"
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>

            <form onSubmit={onSaveNote} className="space-y-3.5">
              <div className="space-y-1">
                <input
                  id="blend-note-input"
                  type="text"
                  maxLength={240}
                  autoFocus
                  value={noteDraft}
                  onChange={(e) => onNoteDraftChange(e.target.value)}
                  placeholder="Add a note for both of you…"
                  className="w-full min-h-[44px] px-4 rounded-[14px] bg-[var(--surface2)] text-[14.5px] text-[var(--text)] placeholder:text-[var(--text-3)] outline-none focus:ring-2 focus:ring-[var(--brand)] transition-all"
                />
                <div className="flex justify-end px-1">
                  <span className="text-[11px] tabular-nums text-[var(--text-3)]">
                    {noteDraft.length}/240
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {noteModalPick.note && (
                  <button
                    type="button"
                    disabled={busyAction === `note-${noteModalPick.id}`}
                    onClick={onClearNote}
                    className="min-h-[44px] px-4 rounded-full bg-[var(--surface2)] text-rose-600 dark:text-rose-400 font-semibold text-[14px] cursor-pointer active:scale-[0.98] transition-all disabled:opacity-50"
                  >
                    Clear
                  </button>
                )}
                <button
                  id="blend-note-save-btn"
                  type="submit"
                  disabled={busyAction === `note-${noteModalPick.id}`}
                  className="flex-1 min-h-[44px] px-4 rounded-full text-[14.5px] font-semibold cursor-pointer active:scale-[0.98] transition-all disabled:opacity-50"
                  style={{ backgroundColor: "var(--brand)", color: "var(--brand-fg)" }}
                >
                  {busyAction === `note-${noteModalPick.id}` ? "Saving…" : "Save Note"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Together Pick More Actions Sheet */}
      {moreActionPick && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/45 dark:bg-black/75 backdrop-blur-md animate-in fade-in duration-150"
          onClick={onCloseMoreAction}
        >
          <div
            className="apple-sheet border-t sm:border border-[var(--border)] rounded-t-[30px] sm:rounded-[28px] max-w-sm w-full p-5 sm:p-6 space-y-4 animate-in slide-in-from-bottom sm:zoom-in-95 duration-200 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full mx-auto -mt-1 bg-[var(--surface3)] sm:hidden" />

            <div className="flex items-center gap-3 min-w-0">
              <img
                src={getPosterUrl(moreActionPick.poster_path) || posterFallback}
                alt={moreActionPick.title}
                className="w-11 h-[64px] rounded-[10px] object-cover shrink-0 bg-[var(--surface2)]"
              />
              <div className="min-w-0 flex-1">
                <h3 className="text-[16px] font-bold tracking-[-0.02em] text-[var(--text)] line-clamp-2 leading-snug">
                  {moreActionPick.title}
                </h3>
                <p className="text-[12.5px] text-[var(--text-3)] mt-0.5 truncate">
                  {[
                    formatMediaTypeLabel(moreActionPick.media_type),
                    moreActionPick.release_year,
                    moreActionPick.addedByUid === myUid
                      ? "By you"
                      : `By ${formatDisplayName(moreActionPick.addedByName || "")}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <button
                type="button"
                onClick={onCloseMoreAction}
                className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--surface2)] text-[var(--text-2)] cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <button
                id="blend-pick-action-note"
                type="button"
                onClick={() => {
                  const target = moreActionPick;
                  onCloseMoreAction();
                  onOpenNoteModal(target);
                }}
                className="w-full min-h-[48px] px-4 rounded-[16px] bg-[var(--surface2)] hover:brightness-95 dark:hover:brightness-115 flex items-center gap-3 text-left transition-all cursor-pointer active:scale-[0.99]"
              >
                <MessageSquare className="w-4.5 h-4.5 text-[var(--brand-text)] shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-semibold text-[var(--text)] leading-tight">
                    {moreActionPick.note ? "Edit Note" : "Add Note"}
                  </p>
                  {moreActionPick.note && (
                    <p className="text-[12px] text-[var(--text-3)] truncate mt-0.5">
                      {moreActionPick.note}
                    </p>
                  )}
                </div>
                <ChevronRight className="w-4 h-4 text-[var(--text-3)] shrink-0" />
              </button>

              <button
                id="blend-pick-action-watched"
                type="button"
                onClick={() => {
                  const target = moreActionPick;
                  onCloseMoreAction();
                  onTogglePickWatched(target);
                }}
                className="w-full min-h-[48px] px-4 rounded-[16px] bg-[var(--surface2)] hover:brightness-95 dark:hover:brightness-115 flex items-center gap-3 text-left transition-all cursor-pointer active:scale-[0.99]"
              >
                <CheckCircle2 className="w-4.5 h-4.5 text-[var(--text-2)] shrink-0" />
                <span className="text-[14.5px] font-semibold text-[var(--text)] flex-1">
                  {moreActionPick.watched ? "Mark as Unwatched" : "Mark Watched Together"}
                </span>
              </button>

              <button
                id="blend-pick-action-remove"
                type="button"
                disabled={busyAction === `rmpick-${moreActionPick.id}`}
                onClick={() => {
                  const target = moreActionPick;
                  onCloseMoreAction();
                  onRemovePick(target);
                }}
                className="w-full min-h-[48px] px-4 rounded-[16px] bg-rose-500/[0.10] hover:bg-rose-500/[0.16] flex items-center gap-3 text-left transition-all cursor-pointer active:scale-[0.99] disabled:opacity-50"
              >
                <Trash2 className="w-4.5 h-4.5 text-[#d70015] dark:text-[#ff453a] shrink-0" />
                <span className="text-[14.5px] font-semibold text-[#d70015] dark:text-[#ff453a] flex-1">
                  Remove from Together
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rename Blend Partner Modal (Apple Sheet) */}
      {showRenameModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/45 dark:bg-black/75 backdrop-blur-md animate-in fade-in duration-150"
          onClick={onCloseRename}
        >
          <div
            className="apple-sheet border-t sm:border border-[var(--border)] rounded-t-[30px] sm:rounded-[28px] max-w-sm w-full p-5 sm:p-6 space-y-4 animate-in slide-in-from-bottom sm:zoom-in-95 duration-200 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full mx-auto -mt-1 bg-[var(--surface3)] sm:hidden" />

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-[18px] font-bold tracking-[-0.025em] text-[var(--text)]">
                  Rename friend
                </h3>
                <p className="text-[13px] text-[var(--text-3)] mt-0.5 leading-snug">
                  Only changes how their name appears for you on this device.
                </p>
              </div>
              <button
                type="button"
                onClick={onCloseRename}
                className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--surface2)] text-[var(--text-2)] cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={onSaveRename} className="space-y-3.5">
              <div className="space-y-1">
                <label htmlFor="blend-rename-input" className="sr-only">
                  Nickname
                </label>
                <input
                  id="blend-rename-input"
                  type="text"
                  maxLength={40}
                  autoFocus
                  value={renameDraft}
                  onChange={(e) => onRenameDraftChange(e.target.value)}
                  placeholder={originalPartnerName || "Enter a nickname"}
                  className="w-full min-h-[46px] px-4 rounded-[14px] bg-[var(--surface2)] text-[15px] text-[var(--text)] placeholder:text-[var(--text-3)] outline-none focus:ring-2 focus:ring-[var(--brand)] transition-all"
                />
                <div className="flex justify-end px-1">
                  <span className="text-[11px] tabular-nums text-[var(--text-3)]">
                    {renameDraft.length}/40
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {hasCustomNickname && (
                  <button
                    id="blend-rename-reset-btn"
                    type="button"
                    onClick={onResetRename}
                    className="min-h-[44px] px-4 rounded-full bg-[var(--surface2)] text-[var(--text-2)] hover:text-[var(--text)] font-semibold text-[14px] cursor-pointer active:scale-[0.98] transition-all"
                  >
                    Reset
                  </button>
                )}
                <button
                  id="blend-rename-save-btn"
                  type="submit"
                  className="flex-1 min-h-[44px] px-4 rounded-full text-[15px] font-semibold cursor-pointer active:scale-[0.98] transition-all"
                  style={{ backgroundColor: "var(--brand)", color: "var(--brand-fg)" }}
                >
                  Save Name
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
