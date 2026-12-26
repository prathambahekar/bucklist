import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Users,
  Plus,
  Check,
  X,
  Link2,
  Shuffle,
  RefreshCw,
  Trash2,
  BookmarkPlus,
  Heart,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Mail,
  ChevronRight,
  LogIn,
  Layers,
  User as UserIcon,
  Bookmark,
} from "lucide-react";
import { getPosterUrl } from "../lib/api";
import {
  createOrAcceptBlendInvite,
  acceptBlendInvite,
  deleteOrLeaveBlend,
  syncMySnapshotToBlend,
  addBlendPick,
  toggleBlendPickWatched,
  removeBlendPick,
  subscribeToMyBlends,
  subscribeToBlendDetails,
  getBlendPartnerInfo,
  normalizeEmail,
} from "../lib/firebaseBlend";
import type { User } from "../lib/firebase";
import {
  getPriorityConfig,
  getPriorityLabel,
  type AppMode,
  type WatchlistMovie,
  type BlendRecord,
  type BlendSnapshot,
  type BlendSnapshotItem,
  type BlendPick,
} from "../types";

interface BlendViewProps {
  user: User | null;
  authReady: boolean;
  appMode: AppMode;
  allLocalItems: WatchlistMovie[];
  initialBlendId?: string | null;
  onConsumeInitialBlendId?: () => void;
  onSignIn: () => Promise<void>;
  onAddToMyWatchlist: (item: BlendSnapshotItem | BlendPick) => Promise<void> | void;
  onOpenDetail: (item: BlendSnapshotItem | BlendPick) => void;
}

type BlendSection = "matches" | "together" | "friend" | "yours";

function getInitials(name: string): string {
  const clean = (name || "").trim();
  if (!clean) return "?";
  const parts = clean.split(/[\s.@_-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

function Avatar({
  src,
  name,
  size = "md",
  accent = false,
}: {
  src?: string | null;
  name: string;
  size?: "sm" | "md" | "lg";
  accent?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);

  const sizeClass =
    size === "lg"
      ? "w-12 h-12 text-[15px]"
      : size === "sm"
      ? "w-7 h-7 text-[11px]"
      : "w-9 h-9 text-[12px]";

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 ring-2 ring-[var(--surface)]`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full flex items-center justify-center shrink-0 font-semibold tracking-tight ring-2 ring-[var(--surface)]`}
      style={
        accent
          ? { backgroundColor: "var(--brand)", color: "var(--brand-fg)" }
          : { backgroundColor: "var(--surface2)", color: "var(--text)" }
      }
    >
      {getInitials(name)}
    </div>
  );
}

function formatMediaTypeLabel(type?: string): string {
  if (type === "tv") return "Series";
  if (type === "anime") return "Anime";
  if (type === "game") return "Game";
  return "Movie";
}

function formatDisplayName(name: string): string {
  const clean = (name || "").trim();
  if (!clean) return "Friend";
  // Capitalize single-word lowercase handles (e.g. "percy" -> "Percy")
  if (!clean.includes(" ") && clean === clean.toLowerCase()) {
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  }
  return clean;
}

function buildPosterFallback(isGaming: boolean): string {
  return isGaming
    ? "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 180'%3E%3Crect width='120' height='180' fill='%2318231c'/%3E%3Ccircle cx='60' cy='90' r='20' fill='%2330d158' fill-opacity='0.18'/%3E%3C/svg%3E"
    : "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 180'%3E%3Crect width='120' height='180' fill='%231c1c1e'/%3E%3Ccircle cx='60' cy='90' r='20' fill='%23f5c518' fill-opacity='0.18'/%3E%3C/svg%3E";
}

export function BlendView({
  user,
  authReady,
  appMode,
  allLocalItems,
  initialBlendId = null,
  onConsumeInitialBlendId,
  onSignIn,
  onAddToMyWatchlist,
  onOpenDetail,
}: BlendViewProps) {
  const [blends, setBlends] = useState<BlendRecord[]>([]);
  const [loadingBlends, setLoadingBlends] = useState(false);
  const [activeBlendId, setActiveBlendId] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState<Record<string, BlendSnapshot>>({});
  const [picks, setPicks] = useState<BlendPick[]>([]);
  const [section, setSection] = useState<BlendSection>("matches");

  // Modals / sheets
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmRemoveBlend, setConfirmRemoveBlend] = useState<BlendRecord | null>(null);
  const [pickedTonight, setPickedTonight] = useState<BlendSnapshotItem | BlendPick | null>(null);

  // Feedback toast
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const autoSyncedBlendRef = useRef<string | null>(null);

  const isGaming = appMode === "gaming";
  const myUid = user?.uid || "";
  const myEmail = normalizeEmail(user?.email || "");
  const posterFallback = useMemo(() => buildPosterFallback(isGaming), [isGaming]);

  const showToast = (text: string, type: "ok" | "err" = "ok") => {
    setToast({ text, type });
    setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 3200);
  };

  // Subscribe to all blends involving current user
  useEffect(() => {
    if (!user) {
      setBlends([]);
      setActiveBlendId(null);
      setSnapshots({});
      setPicks([]);
      return;
    }

    setLoadingBlends(true);
    const unsub = subscribeToMyBlends(
      user,
      (list) => {
        setBlends(list);
        setLoadingBlends(false);
      },
      () => {
        setLoadingBlends(false);
        showToast("Could not load blends. Try refreshing.", "err");
      }
    );
    return unsub;
  }, [user?.uid, user?.email]);

  const acceptedBlends = useMemo(
    () => blends.filter((b) => b.status === "accepted"),
    [blends]
  );

  const incomingInvites = useMemo(
    () => blends.filter((b) => b.status === "pending" && b.recipientEmail === myEmail),
    [blends, myEmail]
  );

  const sentInvites = useMemo(
    () => blends.filter((b) => b.status === "pending" && b.createdBy === myUid),
    [blends, myUid]
  );

  // Keep activeBlendId pointing at an accepted blend (or initialBlendId from URL)
  useEffect(() => {
    if (initialBlendId && blends.some((b) => b.id === initialBlendId)) {
      const target = blends.find((b) => b.id === initialBlendId);
      if (target?.status === "accepted") {
        setActiveBlendId(target.id);
      }
      onConsumeInitialBlendId?.();
      return;
    }

    if (acceptedBlends.length === 0) {
      setActiveBlendId(null);
      return;
    }
    if (!activeBlendId || !acceptedBlends.some((b) => b.id === activeBlendId)) {
      setActiveBlendId(acceptedBlends[0].id);
    }
  }, [acceptedBlends, activeBlendId, blends, initialBlendId, onConsumeInitialBlendId]);

  const activeBlend = useMemo(
    () => acceptedBlends.find((b) => b.id === activeBlendId) || null,
    [acceptedBlends, activeBlendId]
  );

  // Subscribe to snapshots & picks of the active blend
  useEffect(() => {
    if (!activeBlend || !user) {
      setSnapshots({});
      setPicks([]);
      return;
    }

    const unsub = subscribeToBlendDetails(
      activeBlend.id,
      (snapMap) => setSnapshots(snapMap),
      (pickList) => setPicks(pickList)
    );
    return unsub;
  }, [activeBlend?.id, user?.uid]);

  // Auto-sync my latest local watchlist snapshot once when selecting an active blend
  useEffect(() => {
    if (!activeBlend || !user) return;
    const syncKey = `${activeBlend.id}:${user.uid}`;
    if (autoSyncedBlendRef.current === syncKey) return;
    autoSyncedBlendRef.current = syncKey;
    syncMySnapshotToBlend(user.uid, activeBlend.id, allLocalItems).catch(() => {});
  }, [activeBlend?.id, user?.uid, allLocalItems]);

  const partner = useMemo(
    () => (activeBlend && myUid ? getBlendPartnerInfo(activeBlend, myUid) : null),
    [activeBlend, myUid]
  );

  // Filter items to match current appMode (cinema vs gaming)
  const matchesMode = (mediaType?: string) =>
    isGaming ? mediaType === "game" : mediaType !== "game";

  // My live local items (instant reflection, no wait for round-trip)
  const myToWatchItems = useMemo<BlendSnapshotItem[]>(() => {
    return allLocalItems
      .filter((m) => !m.watched && matchesMode(m.media_type))
      .map((m) => ({
        id: m.id,
        tmdb_id: m.tmdb_id,
        title: m.title,
        poster_path: m.poster_path,
        release_year: m.release_year,
        media_type:
          m.media_type === "tv" || m.media_type === "game" || m.media_type === "anime"
            ? m.media_type
            : "movie",
        priority: m.priority || "wanna_see",
        genres: m.genres || [],
        platforms: m.platforms || [],
      }));
  }, [allLocalItems, isGaming]);

  const myWatchedTmdbSet = useMemo(() => {
    const set = new Set<number>();
    allLocalItems.forEach((m) => {
      if (m.watched && matchesMode(m.media_type)) set.add(m.tmdb_id);
    });
    return set;
  }, [allLocalItems, isGaming]);

  const myToWatchTmdbSet = useMemo(() => {
    const set = new Set<number>();
    myToWatchItems.forEach((m) => set.add(m.tmdb_id));
    return set;
  }, [myToWatchItems]);

  const partnerSnapshot = partner?.uid ? snapshots[partner.uid] : undefined;

  const friendToWatchItems = useMemo<BlendSnapshotItem[]>(() => {
    return (partnerSnapshot?.items || []).filter((item) => matchesMode(item.media_type));
  }, [partnerSnapshot, isGaming]);

  const friendWatchedTmdbSet = useMemo(() => {
    return new Set<number>(partnerSnapshot?.watchedTmdbIds || []);
  }, [partnerSnapshot]);

  // Shared Matches (on BOTH To Watch lists, sorted by combined priority!)
  const sharedMatches = useMemo(() => {
    const myMap = new Map<number, BlendSnapshotItem>();
    myToWatchItems.forEach((item) => myMap.set(item.tmdb_id, item));

    const results: {
      item: BlendSnapshotItem;
      myPriority: BlendSnapshotItem["priority"];
      friendPriority: BlendSnapshotItem["priority"];
      score: number;
    }[] = [];

    for (const fItem of friendToWatchItems) {
      const mine = myMap.get(fItem.tmdb_id);
      if (!mine) continue;
      const myRank = getPriorityConfig(mine.priority).rank;
      const friendRank = getPriorityConfig(fItem.priority).rank;
      results.push({
        item: mine,
        myPriority: mine.priority,
        friendPriority: fItem.priority,
        score: myRank + friendRank,
      });
    }

    results.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));
    return results;
  }, [myToWatchItems, friendToWatchItems]);

  const modePicks = useMemo(
    () => picks.filter((p) => matchesMode(p.media_type)),
    [picks, isGaming]
  );

  const pickByTmdbMap = useMemo(() => {
    const map = new Map<number, BlendPick>();
    modePicks.forEach((p) => map.set(p.tmdb_id, p));
    return map;
  }, [modePicks]);

  // Actions
  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setInviteError(null);
    setBusyAction("invite");
    try {
      const res = await createOrAcceptBlendInvite(user, inviteEmail, allLocalItems, blends);
      setInviteEmail("");
      setShowInviteModal(false);
      if (res.status === "accepted") {
        setActiveBlendId(res.blendId);
        showToast("You're blended! Lists are now linked.");
      } else if (res.status === "already_exists") {
        setActiveBlendId(res.blendId);
        showToast("Already blended with this friend.");
      } else if (res.status === "already_sent") {
        showToast("Invite already sent to that email.");
      } else {
        showToast("Invite sent! Share the link or have them sign in.");
      }
    } catch (err: any) {
      setInviteError(err?.message || "Could not send invite.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleAcceptInvite = async (blend: BlendRecord) => {
    if (!user) return;
    setBusyAction(`accept-${blend.id}`);
    try {
      await acceptBlendInvite(user, blend, allLocalItems);
      setActiveBlendId(blend.id);
      setSection("matches");
      showToast("Blend accepted! Syncing lists.");
    } catch (err: any) {
      showToast(err?.message || "Could not accept invite.", "err");
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmRemove = async () => {
    if (!user || !confirmRemoveBlend) return;
    const id = confirmRemoveBlend.id;
    setBusyAction(`remove-${id}`);
    try {
      await deleteOrLeaveBlend(user.uid, id);
      setConfirmRemoveBlend(null);
      if (activeBlendId === id) setActiveBlendId(null);
      showToast("Blend removed.");
    } catch {
      showToast("Could not remove blend.", "err");
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyInviteLink = async (blendId: string) => {
    try {
      const url = `${window.location.origin}${window.location.pathname}?blend=${blendId}`;
      await navigator.clipboard.writeText(url);
      showToast("Invite link copied.");
    } catch {
      showToast("Could not copy link.", "err");
    }
  };

  const handleRefreshSync = async () => {
    if (!user || !activeBlend) return;
    setBusyAction("refresh");
    try {
      await syncMySnapshotToBlend(user.uid, activeBlend.id, allLocalItems);
      showToast("Your list is up to date.");
    } catch {
      showToast("Sync failed. Try again.", "err");
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleTogether = async (item: BlendSnapshotItem) => {
    if (!user || !activeBlend) return;
    const existing = pickByTmdbMap.get(item.tmdb_id);
    setBusyAction(`pick-${item.tmdb_id}`);
    try {
      if (existing) {
        await removeBlendPick(activeBlend.id, existing.id);
        showToast("Removed from Together.");
      } else {
        await addBlendPick(user, activeBlend.id, item);
        showToast("Added to Together.");
      }
    } catch {
      showToast("Could not update Together list.", "err");
    } finally {
      setBusyAction(null);
    }
  };

  const handleTogglePickWatched = async (pick: BlendPick) => {
    if (!activeBlend) return;
    setBusyAction(`watched-${pick.id}`);
    try {
      await toggleBlendPickWatched(activeBlend.id, pick.id, !pick.watched);
    } catch {
      showToast("Could not update status.", "err");
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemovePick = async (pick: BlendPick) => {
    if (!activeBlend) return;
    setBusyAction(`rmpick-${pick.id}`);
    try {
      await removeBlendPick(activeBlend.id, pick.id);
    } catch {
      showToast("Could not remove item.", "err");
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddFromFriend = async (item: BlendSnapshotItem) => {
    setBusyAction(`add-${item.tmdb_id}`);
    try {
      await onAddToMyWatchlist(item);
      showToast(`Added "${item.title}" to your list.`);
    } catch {
      showToast("Could not add title.", "err");
    } finally {
      setBusyAction(null);
    }
  };

  const handlePickForTonight = () => {
    const unwatchedTogether = modePicks.filter((p) => !p.watched);
    const pool: (BlendSnapshotItem | BlendPick)[] =
      unwatchedTogether.length > 0
        ? unwatchedTogether
        : sharedMatches.length > 0
        ? sharedMatches.map((m) => m.item)
        : friendToWatchItems.filter((i) => !myWatchedTmdbSet.has(i.tmdb_id));

    if (pool.length === 0) {
      showToast("Add a few titles first to pick one.", "err");
      return;
    }

    const chosen = pool[Math.floor(Math.random() * pool.length)];
    setPickedTonight(chosen);
  };

  const renderItemRow = (
    item: BlendSnapshotItem,
    options: {
      subtitle?: string;
      showAddBtn?: boolean;
      showPinBtn?: boolean;
      alreadyWatched?: boolean;
      highlightMatch?: boolean;
    }
  ) => {
    const poster = getPosterUrl(item.poster_path);
    const isPinned = pickByTmdbMap.has(item.tmdb_id);
    const isBusy =
      busyAction === `pick-${item.tmdb_id}` || busyAction === `add-${item.tmdb_id}`;

    const metaParts: string[] = [formatMediaTypeLabel(item.media_type)];
    if (item.release_year) metaParts.push(item.release_year);
    if (options.subtitle) metaParts.push(options.subtitle);
    else if (options.alreadyWatched) metaParts.push("You watched");
    else if (options.highlightMatch) metaParts.push("Both want to watch");

    return (
      <div
        key={`${item.media_type}-${item.tmdb_id}`}
        className="px-3 sm:px-3.5 py-2.5 rounded-[16px] flex items-center gap-3.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.045] transition-colors"
      >
        <button
          type="button"
          onClick={() => onOpenDetail(item)}
          className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
        >
          <img
            src={poster || posterFallback}
            alt={item.title}
            loading="lazy"
            className="w-11 h-[64px] rounded-[9px] object-cover shrink-0 bg-[var(--surface2)] shadow-[var(--shadow-xs)]"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--text)] truncate leading-snug">
              {item.title}
            </p>
            <p className="text-[12.5px] text-[var(--text-3)] mt-0.5 truncate leading-snug">
              {metaParts.join(" · ")}
            </p>
            {item.genres?.length > 0 && (
              <p className="text-[11.5px] text-[var(--text-3)]/80 mt-0.5 truncate">
                {item.genres.slice(0, 2).join(", ")}
              </p>
            )}
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {options.showAddBtn && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleAddFromFriend(item)}
              className="inline-flex items-center gap-1 h-9 px-3 rounded-full text-[12px] font-semibold bg-[var(--surface2)] hover:bg-[var(--brand)] hover:text-[var(--brand-fg)] text-[var(--text)] transition-all cursor-pointer active:scale-95 disabled:opacity-50"
              title="Add to your To Watch list"
            >
              {busyAction === `add-${item.tmdb_id}` ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <BookmarkPlus className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Add</span>
            </button>
          )}

          {options.showPinBtn && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleToggleTogether(item)}
              className={`inline-flex items-center justify-center h-9 w-9 rounded-full transition-all cursor-pointer active:scale-95 disabled:opacity-50 ${
                isPinned
                  ? "bg-[var(--brand-soft)] text-[var(--brand-text)]"
                  : "text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--surface2)]"
              }`}
              title={isPinned ? "Remove from Together" : "Pin to Together"}
              aria-label={isPinned ? "Remove from Together" : "Pin to Together"}
            >
              {busyAction === `pick-${item.tmdb_id}` ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Heart className={`w-4 h-4 ${isPinned ? "fill-current" : ""}`} />
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  // --- Signed-out gate ---
  if (!authReady) {
    return (
      <div className="w-full max-w-3xl mx-auto py-16 flex flex-col items-center justify-center gap-3 text-[var(--text-3)]">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span className="text-[13px]">Connecting…</span>
      </div>
    );
  }

  if (!user) {
    return (
      <div id="blend-view" className="w-full max-w-3xl mx-auto py-1 sm:py-2 pb-28 animate-in fade-in duration-200">
        <div className="apple-inset-group rounded-[26px] px-6 py-12 sm:py-16 flex flex-col items-center text-center">
          <div className="flex items-center -space-x-3 mb-5">
            <div
              className="w-12 h-12 rounded-full flex items-center justify-center ring-4 ring-[var(--surface)]"
              style={{ backgroundColor: "var(--brand)", color: "var(--brand-fg)" }}
            >
              <Users className="w-5 h-5" />
            </div>
            <div className="w-12 h-12 rounded-full bg-[var(--surface2)] text-[var(--text-2)] flex items-center justify-center ring-4 ring-[var(--surface)]">
              <Heart className="w-5 h-5" />
            </div>
          </div>

          <h3 className="text-[20px] font-bold tracking-[-0.025em] text-[var(--text)]">
            Watch better together
          </h3>
          <p className="text-[14px] text-[var(--text-3)] mt-2 max-w-sm leading-relaxed">
            Sign in with your Google email to link your watchlist with a friend and see what you both want to watch.
          </p>

          <button
            id="blend-signin-btn"
            type="button"
            onClick={async () => {
              setBusyAction("signin");
              try {
                await onSignIn();
              } catch {
                showToast("Sign-in cancelled.", "err");
              } finally {
                setBusyAction(null);
              }
            }}
            disabled={busyAction === "signin"}
            className="mt-6 inline-flex items-center gap-2 min-h-[44px] px-6 rounded-full text-[14px] font-semibold cursor-pointer active:scale-95 transition-all disabled:opacity-50"
            style={{ backgroundColor: "var(--brand)", color: "var(--brand-fg)" }}
          >
            {busyAction === "signin" ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <LogIn className="w-4 h-4" />
            )}
            <span>Continue with Google</span>
          </button>
        </div>
      </div>
    );
  }

  const myDisplayName = user.displayName || user.email?.split("@")[0] || "You";

  return (
    <div id="blend-view" className="w-full max-w-3xl mx-auto py-1 sm:py-2 pb-28 animate-in fade-in duration-200">
      {/* Floating New Blend Action Button (icon-only on mobile) */}
      {!showInviteModal && !pickedTonight && !confirmRemoveBlend && (
        <button
          id="blend-new-invite-btn"
          type="button"
          onClick={() => {
            setInviteError(null);
            setShowInviteModal(true);
          }}
          className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] right-4 sm:bottom-6 sm:right-6 md:right-8 z-40 flex items-center justify-center gap-2 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] w-[52px] h-[52px] sm:w-auto sm:h-12 sm:px-5 rounded-full shadow-[0_8px_28px_var(--brand-shadow)] font-semibold text-sm tracking-tight cursor-pointer transition-all duration-200 hover:scale-[1.04] active:scale-95 group"
          title="New Blend"
          aria-label="New Blend"
        >
          <Plus className="w-5 h-5 stroke-[2.5] group-hover:rotate-90 transition-transform duration-200 shrink-0" />
          <span className="font-semibold text-xs sm:text-sm hidden sm:inline whitespace-nowrap">
            New Blend
          </span>
        </button>
      )}

      {/* Inline Toast */}
      {toast && (
        <div
          role="status"
          className={`mb-5 rounded-[18px] px-4 py-3 flex items-center justify-between gap-3 text-[13px] animate-in fade-in slide-in-from-top-2 duration-200 ${
            toast.type === "err"
              ? "bg-rose-500/12 text-rose-700 dark:text-rose-300"
              : "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {toast.type === "err" ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span className="font-medium truncate">{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Incoming Pending Invites */}
      {incomingInvites.length > 0 && (
        <section className="mb-6 space-y-2">
          <h3 className="text-[13px] font-medium text-[var(--text-3)] px-4">
            Invites
          </h3>
          <div className="apple-inset-group rounded-[22px] p-1.5 space-y-0.5 overflow-hidden">
            {incomingInvites.map((inv) => (
              <div
                key={inv.id}
                className="px-3 sm:px-3.5 py-3 rounded-[16px] flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar src={inv.senderPhoto} name={inv.senderName || inv.senderEmail} size="md" />
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold text-[var(--text)] truncate">
                      {inv.senderName || inv.senderEmail.split("@")[0]}
                    </p>
                    <p className="text-[12px] text-[var(--text-3)] truncate">
                      {inv.senderEmail}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyAction === `accept-${inv.id}`}
                    onClick={() => handleAcceptInvite(inv)}
                    className="min-h-[36px] px-3.5 rounded-full text-[12.5px] font-semibold cursor-pointer active:scale-95 transition-all disabled:opacity-50"
                    style={{ backgroundColor: "var(--brand)", color: "var(--brand-fg)" }}
                  >
                    {busyAction === `accept-${inv.id}` ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      "Accept"
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRemoveBlend(inv)}
                    className="h-9 w-9 rounded-full flex items-center justify-center text-[var(--text-3)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer transition-colors"
                    aria-label="Decline invite"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Sent Pending Invites */}
      {sentInvites.length > 0 && (
        <section className="mb-6 space-y-2">
          <h3 className="text-[13px] font-medium text-[var(--text-3)] px-4">
            Pending
          </h3>
          <div className="apple-inset-group rounded-[22px] p-1.5 space-y-0.5 overflow-hidden">
            {sentInvites.map((inv) => (
              <div
                key={inv.id}
                className="px-3 sm:px-3.5 py-3 rounded-[16px] flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={inv.recipientEmail} size="md" />
                  <div className="min-w-0">
                    <p className="text-[15px] font-medium text-[var(--text)] truncate">
                      {inv.recipientEmail}
                    </p>
                    <p className="text-[12px] text-[var(--text-3)]">
                      Waiting to accept
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopyInviteLink(inv.id)}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full text-[12px] font-medium bg-[var(--surface2)] text-[var(--text)] hover:brightness-95 dark:hover:brightness-110 cursor-pointer transition-all"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Copy Link</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRemoveBlend(inv)}
                    className="h-9 w-9 rounded-full flex items-center justify-center text-[var(--text-3)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer transition-colors"
                    aria-label="Cancel invite"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Loading State */}
      {loadingBlends && blends.length === 0 && (
        <div className="apple-inset-group rounded-[24px] py-12 flex items-center justify-center gap-2.5 text-[var(--text-3)] text-[13px]">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading your blends…</span>
        </div>
      )}

      {/* Empty State (no accepted blends yet) */}
      {!loadingBlends && acceptedBlends.length === 0 && (
        <div className="apple-inset-group rounded-[26px] px-6 py-12 flex flex-col items-center text-center">
          <div className="flex items-center -space-x-3 mb-4">
            <Avatar src={user.photoURL} name={myDisplayName} size="lg" accent />
            <div className="w-12 h-12 rounded-full bg-[var(--surface2)] text-[var(--text-3)] flex items-center justify-center ring-2 ring-[var(--surface)]">
              <Plus className="w-5 h-5" />
            </div>
          </div>

          <h3 className="text-[19px] font-bold tracking-[-0.025em] text-[var(--text)]">
            Invite a friend to blend
          </h3>
          <p className="text-[13.5px] text-[var(--text-3)] mt-1.5 max-w-sm leading-relaxed">
            Link your watchlist with a friend using their email. Once they accept, you&apos;ll see every title you both want to watch.
          </p>

          <button
            type="button"
            onClick={() => {
              setInviteError(null);
              setShowInviteModal(true);
            }}
            className="mt-5 inline-flex items-center gap-2 min-h-[42px] px-5 rounded-full text-[13.5px] font-semibold cursor-pointer active:scale-95 transition-all"
            style={{ backgroundColor: "var(--brand)", color: "var(--brand-fg)" }}
          >
            <Mail className="w-4 h-4" />
            <span>Invite by Email</span>
          </button>
        </div>
      )}

      {/* Active Blend View */}
      {acceptedBlends.length > 0 && activeBlend && partner && (
        <div className="space-y-5">
          {/* Friend Switcher (when 2+ blends exist) */}
          {acceptedBlends.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-0.5">
              {acceptedBlends.map((b) => {
                const p = getBlendPartnerInfo(b, myUid);
                const selected = b.id === activeBlend.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setActiveBlendId(b.id)}
                    className={`inline-flex items-center gap-2 min-h-[40px] pl-1.5 pr-3.5 rounded-full text-[13px] font-medium transition-all cursor-pointer shrink-0 ${
                      selected
                        ? "bg-[var(--brand)] text-[var(--brand-fg)] font-semibold"
                        : "bg-[var(--surface)] text-[var(--text-2)] hover:text-[var(--text)]"
                    }`}
                  >
                    <Avatar src={p.photo} name={p.name} size="sm" />
                    <span className="truncate max-w-[140px]">{p.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Active Blend Summary Card (Minimal, No Split Lines) */}
          <div className="apple-inset-group rounded-[26px] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <div className="flex items-center -space-x-3 shrink-0">
                  <Avatar src={user.photoURL} name={myDisplayName} size="lg" accent />
                  <Avatar src={partner.photo} name={formatDisplayName(partner.name)} size="lg" />
                </div>

                <h3 className="text-[19px] sm:text-[21px] font-bold tracking-[-0.025em] text-[var(--text)] truncate leading-tight">
                  You &amp; {formatDisplayName(partner.name)}
                </h3>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={busyAction === "refresh"}
                  onClick={handleRefreshSync}
                  className="h-9 w-9 rounded-full flex items-center justify-center text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--surface2)] transition-colors cursor-pointer disabled:opacity-50"
                  title="Sync your watchlist"
                  aria-label="Sync your watchlist"
                >
                  <RefreshCw className={`w-4 h-4 ${busyAction === "refresh" ? "animate-spin" : ""}`} />
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyInviteLink(activeBlend.id)}
                  className="h-9 w-9 rounded-full flex items-center justify-center text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--surface2)] transition-colors cursor-pointer"
                  title="Copy blend link"
                  aria-label="Copy blend link"
                >
                  <Link2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRemoveBlend(activeBlend)}
                  className="h-9 w-9 rounded-full flex items-center justify-center text-[var(--text-3)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                  title="Remove blend"
                  aria-label="Remove blend"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Chips & Pick Action Row (no divider line) */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSection("yours")}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-[12.5px] font-medium bg-[var(--surface2)] text-[var(--text-2)] hover:text-[var(--text)] ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.07] transition-all cursor-pointer active:scale-95 tabular-nums"
                >
                  <Bookmark className="w-3.5 h-3.5 text-[var(--brand-text)] shrink-0" />
                  <span className="font-semibold text-[var(--text)]">{myToWatchItems.length}</span>
                  <span>yours</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSection("friend")}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-[12.5px] font-medium bg-[var(--surface2)] text-[var(--text-2)] hover:text-[var(--text)] ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.07] transition-all cursor-pointer active:scale-95 tabular-nums"
                >
                  <UserIcon className="w-3.5 h-3.5 text-[var(--text-3)] shrink-0" />
                  <span className="font-semibold text-[var(--text)]">{friendToWatchItems.length}</span>
                  <span>theirs</span>
                </button>
              </div>

              <button
                id="blend-pick-tonight-btn"
                type="button"
                onClick={handlePickForTonight}
                className="inline-flex items-center gap-2 min-h-[36px] px-4 rounded-full text-[13px] font-semibold bg-[var(--surface2)] hover:bg-[var(--brand)] hover:text-[var(--brand-fg)] text-[var(--text)] ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.08] transition-all cursor-pointer active:scale-95"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>Pick for Tonight</span>
              </button>
            </div>
          </div>

          {/* Segmented Section Tabs with Icons & Crisp Contrast */}
          <div className="grid grid-cols-4 gap-1 p-1.5 rounded-[20px] sm:rounded-full bg-black/[0.06] dark:bg-[#141416] ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.06]">
            {(
              [
                { id: "matches", label: "Matches", count: sharedMatches.length, Icon: Layers },
                { id: "together", label: "Together", count: modePicks.length, Icon: Heart },
                {
                  id: "friend",
                  label: formatDisplayName(partner.name.split(" ")[0] || "Friend"),
                  count: friendToWatchItems.length,
                  Icon: UserIcon,
                },
                { id: "yours", label: "Yours", count: myToWatchItems.length, Icon: Bookmark },
              ] as const
            ).map(({ id, label, count, Icon }) => {
              const active = section === id;
              return (
                <button
                  key={id}
                  id={`blend-tab-${id}`}
                  type="button"
                  onClick={() => setSection(id)}
                  className={`min-h-[48px] sm:min-h-[40px] px-2 sm:px-3 py-1.5 rounded-[14px] sm:rounded-full flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[11.5px] sm:text-[13px] font-semibold transition-all duration-200 cursor-pointer active:scale-[0.97] min-w-0 ${
                    active
                      ? "bg-white dark:bg-[#2a2a2f] text-[var(--text)] shadow-[0_2px_8px_rgba(0,0,0,0.08)] dark:shadow-[0_2px_10px_rgba(0,0,0,0.45)] ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.10]"
                      : "text-[var(--text-3)] hover:text-[var(--text-2)]"
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                      active ? "text-[var(--brand-text)]" : "opacity-75"
                    } ${id === "together" && active ? "fill-current" : ""}`}
                  />
                  <span className="truncate max-w-full leading-tight">{label}</span>
                  {count > 0 && (
                    <span
                      className={`hidden sm:inline text-[11px] tabular-nums leading-none px-1.5 py-0.5 rounded-full ${
                        active
                          ? "bg-black/[0.06] dark:bg-white/[0.12] text-[var(--text-2)]"
                          : "text-[var(--text-3)]/80"
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Active Section List (Minimal, No Split Lines) */}
          <div className="apple-inset-group rounded-[24px] p-1.5 sm:p-2 space-y-0.5 overflow-hidden">
            {section === "matches" &&
              (sharedMatches.length === 0 ? (
                <div className="px-6 py-12 text-center space-y-2">
                  <p className="text-[15px] font-semibold text-[var(--text)]">
                    No overlapping titles yet
                  </p>
                  <p className="text-[13px] text-[var(--text-3)] max-w-xs mx-auto leading-relaxed">
                    {friendToWatchItems.length === 0
                      ? `Waiting for ${formatDisplayName(partner.name)} to sync their ${isGaming ? "gaming" : "watch"} list.`
                      : `Browse ${formatDisplayName(partner.name)}'s tab and add a title to match immediately.`}
                  </p>
                  {friendToWatchItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSection("friend")}
                      className="mt-2 inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--brand-text)] cursor-pointer hover:underline"
                    >
                      <span>Explore {formatDisplayName(partner.name)}&apos;s list</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ) : (
                sharedMatches.map(({ item, myPriority, friendPriority }) => {
                  const sub =
                    myPriority === friendPriority
                      ? `Both ${getPriorityLabel(myPriority, appMode)}`
                      : `You: ${getPriorityLabel(myPriority, appMode)}`;
                  return renderItemRow(item, {
                    subtitle: sub,
                    showPinBtn: true,
                    highlightMatch: true,
                  });
                })
              ))}

            {section === "together" &&
              (modePicks.length === 0 ? (
                <div className="px-6 py-12 text-center space-y-2">
                  <p className="text-[15px] font-semibold text-[var(--text)]">
                    Your Together queue is empty
                  </p>
                  <p className="text-[13px] text-[var(--text-3)] max-w-xs mx-auto leading-relaxed">
                    Tap the heart on any title in Matches, {formatDisplayName(partner.name)}&apos;s list, or Yours to save it for your next watch night.
                  </p>
                </div>
              ) : (
                modePicks.map((pick) => {
                  const poster = getPosterUrl(pick.poster_path);
                  const meta = [
                    formatMediaTypeLabel(pick.media_type),
                    pick.release_year,
                    `Added by ${pick.addedByUid === myUid ? "you" : formatDisplayName(pick.addedByName)}`,
                  ]
                    .filter(Boolean)
                    .join(" · ");

                  return (
                    <div
                      key={pick.id}
                      className={`px-3 sm:px-3.5 py-2.5 rounded-[16px] flex items-center gap-3.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.045] transition-all ${
                        pick.watched ? "opacity-55" : ""
                      }`}
                    >
                      <button
                        type="button"
                        disabled={busyAction === `watched-${pick.id}`}
                        onClick={() => handleTogglePickWatched(pick)}
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                          pick.watched
                            ? "bg-[var(--brand)] text-[var(--brand-fg)]"
                            : "ring-1.5 ring-inset ring-[var(--border2)] hover:ring-[var(--brand)]"
                        }`}
                        aria-label={pick.watched ? "Mark unwatched" : "Mark watched together"}
                      >
                        {pick.watched && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenDetail(pick)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <img
                          src={poster || posterFallback}
                          alt={pick.title}
                          loading="lazy"
                          className="w-10 h-[58px] rounded-[8px] object-cover shrink-0 bg-[var(--surface2)]"
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-[15px] font-semibold tracking-[-0.015em] text-[var(--text)] truncate leading-snug ${
                              pick.watched ? "line-through" : ""
                            }`}
                          >
                            {pick.title}
                          </p>
                          <p className="text-[12.5px] text-[var(--text-3)] mt-0.5 truncate">
                            {meta}
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        disabled={busyAction === `rmpick-${pick.id}`}
                        onClick={() => handleRemovePick(pick)}
                        className="h-9 w-9 rounded-full flex items-center justify-center text-[var(--text-3)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer transition-colors shrink-0"
                        aria-label="Remove from Together"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })
              ))}

            {section === "friend" &&
              (friendToWatchItems.length === 0 ? (
                <div className="px-6 py-12 text-center space-y-2">
                  <p className="text-[15px] font-semibold text-[var(--text)]">
                    Nothing synced from {partner.name} yet
                  </p>
                  <p className="text-[13px] text-[var(--text-3)] max-w-xs mx-auto leading-relaxed">
                    Once {partner.name} opens Blend Mode, their {isGaming ? "To Play" : "To Watch"} list will appear here automatically.
                  </p>
                </div>
              ) : (
                friendToWatchItems.map((item) => {
                  const alreadyInMine = myToWatchTmdbSet.has(item.tmdb_id);
                  const alreadyWatched = myWatchedTmdbSet.has(item.tmdb_id);
                  return renderItemRow(item, {
                    subtitle: alreadyInMine
                      ? "In common"
                      : alreadyWatched
                      ? "You watched"
                      : getPriorityLabel(item.priority, appMode),
                    showAddBtn: !alreadyInMine && !alreadyWatched,
                    showPinBtn: true,
                    alreadyWatched,
                  });
                })
              ))}

            {section === "yours" &&
              (myToWatchItems.length === 0 ? (
                <div className="px-6 py-12 text-center space-y-1.5">
                  <p className="text-[15px] font-semibold text-[var(--text)]">
                    Your {isGaming ? "To Play" : "To Watch"} list is empty
                  </p>
                  <p className="text-[13px] text-[var(--text-3)]">
                    Add titles to your Bucklist to blend them with {partner.name}.
                  </p>
                </div>
              ) : (
                myToWatchItems.map((item) => {
                  const friendAlsoHas = friendToWatchItems.some((f) => f.tmdb_id === item.tmdb_id);
                  const friendWatched = friendWatchedTmdbSet.has(item.tmdb_id);
                  return renderItemRow(item, {
                    subtitle: friendAlsoHas
                      ? "In common"
                      : friendWatched
                      ? `${partner.name.split(" ")[0]} watched`
                      : getPriorityLabel(item.priority, appMode),
                    showPinBtn: true,
                  });
                })
              ))}
          </div>
        </div>
      )}

      {/* New Blend Invite Modal (Apple Sheet) */}
      {showInviteModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/45 dark:bg-black/75 backdrop-blur-md animate-in fade-in duration-150"
          onClick={() => setShowInviteModal(false)}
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
                onClick={() => setShowInviteModal(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--surface2)] text-[var(--text-2)] cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSendInvite} className="space-y-4">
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
                  onChange={(e) => setInviteEmail(e.target.value)}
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
          onClick={() => setPickedTonight(null)}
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
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  const chosen = pickedTonight;
                  setPickedTonight(null);
                  onOpenDetail(chosen);
                }}
                className="w-full min-h-[46px] px-4 rounded-full text-[15px] font-semibold cursor-pointer active:scale-[0.98] transition-all"
                style={{ backgroundColor: "var(--brand)", color: "var(--brand-fg)" }}
              >
                View Details
              </button>
              <button
                type="button"
                onClick={handlePickForTonight}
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
          onClick={() => setConfirmRemoveBlend(null)}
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
                onClick={handleConfirmRemove}
                className="w-full min-h-[46px] px-4 rounded-full bg-[#ff3b30] hover:bg-[#e03329] dark:bg-[#ff453a] text-white font-semibold text-[15px] cursor-pointer active:scale-[0.98] transition-all disabled:opacity-50"
              >
                {busyAction === `remove-${confirmRemoveBlend.id}` ? "Removing…" : "Remove"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmRemoveBlend(null)}
                className="w-full min-h-[46px] px-4 rounded-full bg-[var(--surface2)] text-[var(--text)] font-medium text-[15px] cursor-pointer active:scale-[0.98] transition-all"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
