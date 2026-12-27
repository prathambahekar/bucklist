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
  ChevronLeft,
  LogIn,
  UserRound,
  MoreHorizontal,
  Clapperboard,
  Gamepad2,
  MessageSquare,
  Star,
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
  updateBlendPickNote,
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
  onMarkTogetherWatched?: (
    pick: BlendPick,
    partner: { name: string; photo: string },
    blendId: string
  ) => void;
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
      ? "w-10 h-10 sm:w-12 sm:h-12 text-[13px] sm:text-[15px]"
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
  onMarkTogetherWatched,
}: BlendViewProps) {
  const [blends, setBlends] = useState<BlendRecord[]>([]);
  const [loadingBlends, setLoadingBlends] = useState(false);
  const [activeBlendId, setActiveBlendId] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState<Record<string, BlendSnapshot>>({});
  const [picks, setPicks] = useState<BlendPick[]>([]);
  const [section, setSection] = useState<BlendSection>("together");

  // Modals / sheets
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmRemoveBlend, setConfirmRemoveBlend] = useState<BlendRecord | null>(null);
  const [pickedTonight, setPickedTonight] = useState<BlendSnapshotItem | BlendPick | null>(null);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [noteModalPick, setNoteModalPick] = useState<BlendPick | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [moreActionPick, setMoreActionPick] = useState<BlendPick | null>(null);

  // Feedback toast
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const autoSyncedBlendRef = useRef<string | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  // Dismiss More menu on outside click, Escape, or blend switch
  useEffect(() => {
    setShowMoreMenu(false);
  }, [activeBlendId]);

  useEffect(() => {
    if (!showMoreMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setShowMoreMenu(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowMoreMenu(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [showMoreMenu]);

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

  // Only auto-open a blend when arriving via an explicit ?blend=<id> invite link.
  // Otherwise let the user pick which blend to open first.
  useEffect(() => {
    if (initialBlendId && blends.some((b) => b.id === initialBlendId)) {
      const target = blends.find((b) => b.id === initialBlendId);
      if (target?.status === "accepted") {
        setActiveBlendId(target.id);
      }
      onConsumeInitialBlendId?.();
      return;
    }

    if (activeBlendId && !acceptedBlends.some((b) => b.id === activeBlendId)) {
      setActiveBlendId(null);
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

  const myWatchedRatingsMap = useMemo(() => {
    const map = new Map<number, number>();
    allLocalItems.forEach((m) => {
      if (
        m.watched &&
        matchesMode(m.media_type) &&
        typeof m.rating === "number" &&
        m.rating > 0
      ) {
        map.set(m.tmdb_id, m.rating);
      }
    });
    return map;
  }, [allLocalItems, isGaming]);

  const friendWatchedRatingsMap = useMemo<Record<string, number>>(() => {
    return partnerSnapshot?.watchedRatings || {};
  }, [partnerSnapshot]);

  const modePicks = useMemo(
    () => picks.filter((p) => matchesMode(p.media_type)),
    [picks, isGaming]
  );

  const upNextPicks = useMemo(
    () => modePicks.filter((p) => !p.watched),
    [modePicks]
  );

  const watchedTogetherPicks = useMemo(
    () => modePicks.filter((p) => p.watched),
    [modePicks]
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
        const friendWatched = friendWatchedTmdbSet.has(item.tmdb_id);
        const iWatched = myWatchedTmdbSet.has(item.tmdb_id);
        const friendFirst = partner
          ? formatDisplayName(partner.name.split(" ")[0] || "Friend")
          : "Friend";
        if (iWatched && friendWatched) {
          showToast(`Added · You & ${friendFirst} already watched this.`);
        } else if (friendWatched) {
          showToast(`Added · ${friendFirst} already watched this.`);
        } else if (iWatched) {
          showToast("Added · You already watched this.");
        } else {
          showToast("Added to Together.");
        }
      }
    } catch {
      showToast("Could not update Together list.", "err");
    } finally {
      setBusyAction(null);
    }
  };

  const handleTogglePickWatched = async (pick: BlendPick) => {
    if (!activeBlend) return;
    if (!pick.watched && partner && onMarkTogetherWatched) {
      onMarkTogetherWatched(
        pick,
        {
          name: formatDisplayName(partner.name),
          photo: partner.photo || "",
        },
        activeBlend.id
      );
      return;
    }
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

  const openNoteModal = (pick: BlendPick) => {
    setNoteModalPick(pick);
    setNoteDraft(pick.note || "");
  };

  const handleSaveNote = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeBlend || !noteModalPick) return;
    const trimmed = noteDraft.trim().slice(0, 240);
    setBusyAction(`note-${noteModalPick.id}`);
    try {
      await updateBlendPickNote(activeBlend.id, noteModalPick.id, trimmed || null);
      setNoteModalPick(null);
      setNoteDraft("");
      showToast(trimmed ? "Note saved." : "Note cleared.");
    } catch {
      showToast("Could not save note.", "err");
    } finally {
      setBusyAction(null);
    }
  };

  const handleClearNote = async () => {
    if (!activeBlend || !noteModalPick) return;
    setBusyAction(`note-${noteModalPick.id}`);
    try {
      await updateBlendPickNote(activeBlend.id, noteModalPick.id, null);
      setNoteModalPick(null);
      setNoteDraft("");
      showToast("Note cleared.");
    } catch {
      showToast("Could not clear note.", "err");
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
    const isFreshForBoth = (tmdbId: number) =>
      !myWatchedTmdbSet.has(tmdbId) && !friendWatchedTmdbSet.has(tmdbId);

    const unwatchedTogether = modePicks.filter((p) => !p.watched);
    const freshTogether = unwatchedTogether.filter((p) => isFreshForBoth(p.tmdb_id));
    const freshMatches = sharedMatches
      .map((m) => m.item)
      .filter((i) => isFreshForBoth(i.tmdb_id));
    const freshFriend = friendToWatchItems.filter((i) => isFreshForBoth(i.tmdb_id));
    const freshMine = myToWatchItems.filter((i) => isFreshForBoth(i.tmdb_id));

    const pool: (BlendSnapshotItem | BlendPick)[] =
      freshTogether.length > 0
        ? freshTogether
        : freshMatches.length > 0
        ? freshMatches
        : freshFriend.length > 0
        ? freshFriend
        : freshMine.length > 0
        ? freshMine
        : unwatchedTogether.length > 0
        ? unwatchedTogether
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
        className="px-2 sm:px-3.5 py-2.5 rounded-[16px] flex items-center gap-2.5 sm:gap-3.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.045] transition-colors"
      >
        <button
          type="button"
          onClick={() => onOpenDetail(item)}
          className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
        >
          <img
            src={poster || posterFallback}
            alt={item.title}
            loading="lazy"
            className="w-10 h-[58px] sm:w-11 sm:h-[64px] rounded-[9px] object-cover shrink-0 bg-[var(--surface2)] shadow-[var(--shadow-xs)]"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[14.5px] sm:text-[15px] font-semibold tracking-[-0.015em] text-[var(--text)] line-clamp-2 sm:truncate leading-[1.25]">
              {item.title}
            </p>
            <p className="text-[12px] sm:text-[12.5px] text-[var(--text-3)] mt-0.5 line-clamp-2 sm:truncate leading-snug">
              {metaParts.join(" · ")}
            </p>
            {item.genres?.length > 0 && (
              <p className="text-[11px] sm:text-[11.5px] text-[var(--text-3)]/80 mt-0.5 truncate">
                {item.genres.slice(0, 2).join(", ")}
              </p>
            )}
          </div>
        </button>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {options.showAddBtn && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleAddFromFriend(item)}
              className="inline-flex items-center justify-center gap-1 h-8 w-8 sm:h-9 sm:w-auto sm:px-3 rounded-full text-[12px] font-semibold bg-[var(--surface2)] hover:bg-[var(--brand)] hover:text-[var(--brand-fg)] text-[var(--text)] transition-all cursor-pointer active:scale-95 disabled:opacity-50"
              title="Add to your To Watch list"
              aria-label="Add to your To Watch list"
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
              className={`inline-flex items-center justify-center h-8 w-8 sm:h-9 sm:w-9 rounded-full transition-all cursor-pointer active:scale-95 disabled:opacity-50 ${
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
      {/* Floating New Blend Action Button (shown on picker/empty view, icon-only on mobile) */}
      {!activeBlend && !showInviteModal && !pickedTonight && !confirmRemoveBlend && (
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

      {/* Incoming Pending Invites (shown on picker hub) */}
      {!activeBlend && incomingInvites.length > 0 && (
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

      {/* Sent Pending Invites (shown on picker hub) */}
      {!activeBlend && sentInvites.length > 0 && (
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

      {/* Blend Picker Hub (first view to choose which blend to open) */}
      {!loadingBlends && acceptedBlends.length > 0 && !activeBlend && (
        <section className="space-y-2.5">
          <h3 className="text-[13px] font-medium text-[var(--text-3)] px-4">
            Your blends
          </h3>
          <div className="apple-inset-group rounded-[24px] p-1.5 sm:p-2 space-y-1 overflow-hidden">
            {acceptedBlends.map((b) => {
              const p = getBlendPartnerInfo(b, myUid);
              const partnerLabel = formatDisplayName(p.name);
              return (
                <button
                  key={b.id}
                  id={`blend-select-${b.id}`}
                  type="button"
                  onClick={() => {
                    setSection("together");
                    setActiveBlendId(b.id);
                  }}
                  className="w-full px-3 sm:px-4 py-3.5 rounded-[18px] flex items-center justify-between gap-3.5 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.045] active:scale-[0.99] transition-all cursor-pointer group"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <div className="flex items-center -space-x-2.5 shrink-0">
                      <Avatar src={user.photoURL} name={myDisplayName} size="lg" accent />
                      <Avatar src={p.photo} name={partnerLabel} size="lg" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[16px] sm:text-[17px] font-bold tracking-[-0.02em] text-[var(--text)] truncate leading-snug">
                        You &amp; {partnerLabel}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[var(--text-3)]/70 group-hover:text-[var(--text)] group-hover:translate-x-0.5 transition-all shrink-0" />
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Active Blend View */}
      {acceptedBlends.length > 0 && activeBlend && partner && (
        <div className="space-y-4 sm:space-y-5">
          {/* Active Blend Summary Card (Minimal, Mobile-First, No Split Lines) */}
          <div className="apple-inset-group rounded-[26px] p-3.5 sm:p-6">
            <div className="flex items-center justify-between gap-2 sm:gap-3">
              <div className="flex items-center gap-2 sm:gap-3.5 min-w-0 flex-1">
                <button
                  id="blend-back-to-list-btn"
                  type="button"
                  onClick={() => setActiveBlendId(null)}
                  className="h-9 w-9 rounded-full flex items-center justify-center bg-[var(--surface2)]/70 hover:bg-[var(--surface2)] text-[var(--text-2)] hover:text-[var(--text)] transition-colors cursor-pointer active:scale-95 shrink-0"
                  title="Back to blends"
                  aria-label="Back to blends"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <div className="flex items-center -space-x-2.5 sm:-space-x-3 shrink-0">
                  <Avatar src={user.photoURL} name={myDisplayName} size="lg" accent />
                  <Avatar src={partner.photo} name={formatDisplayName(partner.name)} size="lg" />
                </div>

                <div className="min-w-0 flex flex-col justify-center">
                  <span className="text-[12.5px] sm:text-[13px] font-medium text-[var(--text-3)] leading-tight">
                    You &amp;
                  </span>
                  <h3 className="text-[18px] sm:text-[21px] font-bold tracking-[-0.025em] text-[var(--text)] truncate leading-tight">
                    {formatDisplayName(partner.name)}
                  </h3>
                </div>
              </div>

              {/* Compact Actions: Sync + More */}
              <div className="flex items-center gap-1 shrink-0 relative" ref={moreMenuRef}>
                <button
                  id="blend-sync-btn"
                  type="button"
                  disabled={busyAction === "refresh"}
                  onClick={handleRefreshSync}
                  className="h-9 w-9 rounded-full flex items-center justify-center bg-[var(--surface2)]/70 hover:bg-[var(--surface2)] text-[var(--text-2)] hover:text-[var(--text)] transition-colors cursor-pointer active:scale-95 disabled:opacity-50"
                  title="Sync your watchlist"
                  aria-label="Sync your watchlist"
                >
                  <RefreshCw className={`w-4 h-4 ${busyAction === "refresh" ? "animate-spin" : ""}`} />
                </button>

                <button
                  id="blend-more-btn"
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={showMoreMenu}
                  onClick={() => setShowMoreMenu((prev) => !prev)}
                  className={`h-9 w-9 rounded-full flex items-center justify-center transition-colors cursor-pointer active:scale-95 ${
                    showMoreMenu
                      ? "bg-[var(--surface2)] text-[var(--text)]"
                      : "bg-[var(--surface2)]/70 hover:bg-[var(--surface2)] text-[var(--text-2)] hover:text-[var(--text)]"
                  }`}
                  title="More options"
                  aria-label="More options"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>

                {showMoreMenu && (
                  <div
                    role="menu"
                    className="absolute right-0 top-11 z-30 w-52 rounded-[18px] bg-white dark:bg-[#1f1f23] p-1.5 shadow-[0_14px_38px_rgba(0,0,0,0.18)] dark:shadow-[0_16px_44px_rgba(0,0,0,0.75)] ring-1 ring-black/[0.06] dark:ring-white/[0.10] animate-in fade-in zoom-in-95 duration-150 origin-top-right"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowMoreMenu(false);
                        handleCopyInviteLink(activeBlend.id);
                      }}
                      className="w-full min-h-[40px] px-3 rounded-[12px] flex items-center gap-2.5 text-[13.5px] font-medium text-[var(--text)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer text-left"
                    >
                      <Link2 className="w-4 h-4 text-[var(--text-3)] shrink-0" />
                      <span>Copy blend link</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowMoreMenu(false);
                        setInviteError(null);
                        setShowInviteModal(true);
                      }}
                      className="w-full min-h-[40px] px-3 rounded-[12px] flex items-center gap-2.5 text-[13.5px] font-medium text-[var(--text)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer text-left"
                    >
                      <Plus className="w-4 h-4 text-[var(--text-3)] shrink-0" />
                      <span>Invite another friend</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowMoreMenu(false);
                        setConfirmRemoveBlend(activeBlend);
                      }}
                      className="w-full min-h-[40px] px-3 rounded-[12px] flex items-center gap-2.5 text-[13.5px] font-medium text-[#d70015] dark:text-[#ff453a] hover:bg-rose-500/[0.08] transition-colors cursor-pointer text-left"
                    >
                      <Trash2 className="w-4 h-4 shrink-0" />
                      <span>Remove blend</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Pick for Tonight Primary Action */}
            <div className="mt-4 sm:mt-5">
              <button
                id="blend-pick-tonight-btn"
                type="button"
                onClick={handlePickForTonight}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[42px] px-5 rounded-[16px] sm:rounded-full text-[13.5px] font-semibold bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-[var(--brand-fg)] transition-all cursor-pointer active:scale-[0.98]"
              >
                <Shuffle className="w-4 h-4 stroke-[2.25]" />
                <span>Pick for Tonight</span>
              </button>
            </div>
          </div>

          {/* Segmented Section Tabs with Icons & Crisp Contrast */}
          <div className="grid grid-cols-3 gap-1 p-1.5 rounded-[20px] sm:rounded-full bg-black/[0.06] dark:bg-[#141416] ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.06]">
            {(
              [
                { id: "together", label: "Together", count: modePicks.length, Icon: Heart },
                {
                  id: "friend",
                  label: formatDisplayName(partner.name.split(" ")[0] || "Friend"),
                  count: friendToWatchItems.length,
                  Icon: UserRound,
                },
                {
                  id: "yours",
                  label: "Yours",
                  count: myToWatchItems.length,
                  Icon: isGaming ? Gamepad2 : Clapperboard,
                },
              ] as const
            ).map(({ id, label, count, Icon }) => {
              const active = section === id;
              return (
                <button
                  key={id}
                  id={`blend-tab-${id}`}
                  type="button"
                  onClick={() => setSection(id)}
                  className={`min-h-[50px] sm:min-h-[40px] px-1.5 sm:px-3 py-1.5 rounded-[14px] sm:rounded-full flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[11.5px] sm:text-[13px] font-semibold transition-all duration-200 cursor-pointer active:scale-[0.97] min-w-0 ${
                    active
                      ? "bg-[var(--brand)] text-[var(--brand-fg)] shadow-[0_2px_10px_rgba(0,0,0,0.18)]"
                      : "text-[var(--text-3)] hover:text-[var(--text-2)]"
                  }`}
                >
                  <div className="flex items-center justify-center gap-1">
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                        active ? "text-[var(--brand-fg)]" : "opacity-75"
                      } ${id === "together" && active ? "fill-current" : ""}`}
                    />
                    {count > 0 && (
                      <span
                        className={`sm:hidden text-[10.5px] font-bold tabular-nums leading-none ${
                          active ? "text-[var(--brand-fg)]/85" : "text-[var(--text-3)]/80"
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </div>
                  <span className="truncate max-w-full leading-tight">{label}</span>
                  {count > 0 && (
                    <span
                      className={`hidden sm:inline text-[11px] font-bold tabular-nums leading-none px-1.5 py-0.5 rounded-full ${
                        active
                          ? "bg-black/[0.14] text-[var(--brand-fg)]"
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
            {section === "together" &&
              (modePicks.length === 0 ? (
                <div className="px-6 py-10 sm:py-12 flex flex-col items-center text-center">
                  <div className="w-12 h-12 rounded-[16px] flex items-center justify-center mb-3.5 bg-rose-500/12 text-rose-500 dark:bg-rose-400/15 dark:text-rose-400">
                    <Heart className="w-6 h-6" />
                  </div>
                  <p className="text-[16px] font-bold tracking-[-0.02em] text-[var(--text)]">
                    Nothing saved together yet
                  </p>
                  <p className="text-[13px] text-[var(--text-3)] max-w-[260px] sm:max-w-xs mt-1.5 leading-relaxed">
                    Tap the heart on any title to queue it for your next {isGaming ? "game" : "watch"} night.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSection(friendToWatchItems.length > 0 ? "friend" : "yours")}
                    className="mt-5 inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full text-[13px] font-semibold bg-[var(--surface2)] hover:brightness-95 dark:hover:brightness-115 text-[var(--text)] transition-all cursor-pointer active:scale-95"
                  >
                    <span>
                      {friendToWatchItems.length > 0
                        ? `Browse ${formatDisplayName(partner.name)}'s list`
                        : "Pick from Yours"}
                    </span>
                    <ChevronRight className="w-4 h-4 text-[var(--brand-text)]" />
                  </button>
                </div>
              ) : (
                (() => {
                  const formatRatingVal = (n: number) =>
                    Number.isInteger(n) ? String(n) : n.toFixed(1);
                  const friendFirst = formatDisplayName(
                    partner.name.split(" ")[0] || "Friend"
                  );

                  const renderTogetherPickRow = (pick: BlendPick) => {
                    const poster = getPosterUrl(pick.poster_path);
                    const iWatchedIndiv = myWatchedTmdbSet.has(pick.tmdb_id);
                    const friendWatchedIndiv = friendWatchedTmdbSet.has(pick.tmdb_id);
                    const watchedWarning =
                      !pick.watched && (iWatchedIndiv || friendWatchedIndiv)
                        ? iWatchedIndiv && friendWatchedIndiv
                          ? "Both already watched"
                          : friendWatchedIndiv
                          ? `${friendFirst} already watched`
                          : "You already watched"
                        : null;

                    const myRating = myWatchedRatingsMap.get(pick.tmdb_id);
                    const friendRating = friendWatchedRatingsMap[String(pick.tmdb_id)];

                    const addedByLabel =
                      pick.addedByUid === myUid
                        ? "By you"
                        : `By ${formatDisplayName(
                            (pick.addedByName || "").split(" ")[0] || friendFirst
                          )}`;

                    const meta = [
                      formatMediaTypeLabel(pick.media_type),
                      pick.release_year,
                      addedByLabel,
                    ]
                      .filter(Boolean)
                      .join(" · ");

                    return (
                      <div
                        key={pick.id}
                        className="px-2 sm:px-3.5 py-2.5 rounded-[16px] flex items-center gap-2.5 sm:gap-3 hover:bg-black/[0.03] dark:hover:bg-white/[0.045] transition-all"
                      >
                        <button
                          type="button"
                          disabled={busyAction === `watched-${pick.id}`}
                          onClick={() => handleTogglePickWatched(pick)}
                          className={`group/chk w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer active:scale-90 disabled:opacity-50 ${
                            pick.watched
                              ? "bg-[var(--brand)] border-[1.5px] border-[var(--brand)] text-[var(--brand-fg)]"
                              : "border-[1.5px] border-black/25 dark:border-white/35 bg-transparent hover:border-[var(--brand)] hover:bg-[var(--brand)]/12 text-[var(--brand-text)]"
                          }`}
                          title={pick.watched ? "Mark unwatched" : "Mark watched together"}
                          aria-label={pick.watched ? "Mark unwatched" : "Mark watched together"}
                        >
                          {busyAction === `watched-${pick.id}` ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : pick.watched ? (
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          ) : (
                            <Check className="w-3 h-3 stroke-[2.5] opacity-0 group-hover/chk:opacity-75 transition-opacity" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenDetail(pick)}
                          className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <img
                            src={poster || posterFallback}
                            alt={pick.title}
                            loading="lazy"
                            className={`w-9 h-[54px] sm:w-10 sm:h-[58px] rounded-[8px] object-cover shrink-0 bg-[var(--surface2)] ${
                              pick.watched ? "opacity-85" : ""
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-[14.5px] sm:text-[15px] font-semibold tracking-[-0.015em] text-[var(--text)] line-clamp-2 sm:truncate leading-[1.25]">
                              {pick.title}
                            </p>
                            <p className="text-[12px] sm:text-[12.5px] text-[var(--text-3)] mt-0.5 line-clamp-2 sm:truncate leading-snug">
                              {meta}
                            </p>
                            {pick.note && (
                              <p className="mt-1 inline-flex items-center gap-1 max-w-full px-2 py-0.5 rounded-full text-[10.5px] sm:text-[11px] font-medium bg-[var(--surface2)] text-[var(--text-2)]">
                                <MessageSquare className="w-2.5 h-2.5 shrink-0 opacity-70" />
                                <span className="truncate">{pick.note}</span>
                              </p>
                            )}
                            {watchedWarning && (
                              <span className="mt-1 inline-flex items-center gap-1 max-w-full px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-500/14 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300">
                                <AlertCircle className="w-3 h-3 shrink-0" />
                                <span className="truncate">{watchedWarning}</span>
                              </span>
                            )}
                            {pick.watched && (
                              <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                                {myRating && myRating > 0 ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--brand-soft)] text-[var(--brand-text)] tabular-nums">
                                    <span>You</span>
                                    <Star className="w-2.5 h-2.5 fill-current" />
                                    <span>{formatRatingVal(myRating)}</span>
                                  </span>
                                ) : (
                                  <span
                                    role="button"
                                    tabIndex={0}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (partner && onMarkTogetherWatched) {
                                        onMarkTogetherWatched(
                                          pick,
                                          {
                                            name: formatDisplayName(partner.name),
                                            photo: partner.photo || "",
                                          },
                                          activeBlend.id
                                        );
                                      } else {
                                        onOpenDetail(pick);
                                      }
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter" || e.key === " ") {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        if (partner && onMarkTogetherWatched) {
                                          onMarkTogetherWatched(
                                            pick,
                                            {
                                              name: formatDisplayName(partner.name),
                                              photo: partner.photo || "",
                                            },
                                            activeBlend.id
                                          );
                                        } else {
                                          onOpenDetail(pick);
                                        }
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/14 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300 hover:bg-rose-500/22 transition-colors cursor-pointer"
                                  >
                                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                                    <span>Rate</span>
                                  </span>
                                )}
                                {friendRating && friendRating > 0 && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--surface2)] text-[var(--text-2)] tabular-nums">
                                    <span>{friendFirst}</span>
                                    <Star className="w-2.5 h-2.5 fill-current text-[var(--brand-text)]" />
                                    <span>{formatRatingVal(friendRating)}</span>
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setMoreActionPick(pick)}
                          className={`h-8 w-8 rounded-full flex items-center justify-center cursor-pointer transition-colors shrink-0 ${
                            pick.note
                              ? "text-[var(--brand-text)] bg-[var(--brand-soft)]/80 hover:bg-[var(--brand-soft)]"
                              : "text-[var(--text-3)] hover:text-[var(--text)] hover:bg-black/[0.05] dark:hover:bg-white/[0.07]"
                          }`}
                          title="More actions"
                          aria-label={`More actions for ${pick.title}`}
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  };

                  return (
                    <div className="space-y-1">
                      {upNextPicks.length > 0 && (
                        <div className="space-y-0.5">
                          {watchedTogetherPicks.length > 0 && (
                            <div className="flex items-center justify-between px-2.5 sm:px-3.5 pt-2 pb-1">
                              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-3)]">
                                Up Next
                              </span>
                              <span className="text-[11px] font-semibold tabular-nums text-[var(--text-3)]">
                                {upNextPicks.length}
                              </span>
                            </div>
                          )}
                          {upNextPicks.map(renderTogetherPickRow)}
                        </div>
                      )}

                      {watchedTogetherPicks.length > 0 && (
                        <div className={`space-y-0.5 ${upNextPicks.length > 0 ? "pt-2" : ""}`}>
                          <div className="flex items-center justify-between px-2.5 sm:px-3.5 pt-1 pb-1">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-3)]">
                              Watched Together
                            </span>
                            <span className="text-[11px] font-semibold tabular-nums text-[var(--text-3)]">
                              {watchedTogetherPicks.length}
                            </span>
                          </div>
                          {watchedTogetherPicks.map(renderTogetherPickRow)}
                        </div>
                      )}
                    </div>
                  );
                })()
              ))}

            {section === "friend" &&
              (friendToWatchItems.length === 0 ? (
                <div className="px-6 py-10 sm:py-12 flex flex-col items-center text-center">
                  <div className="w-12 h-12 rounded-[16px] flex items-center justify-center mb-3.5 bg-sky-500/12 text-sky-600 dark:bg-sky-400/15 dark:text-sky-300">
                    <UserRound className="w-6 h-6" />
                  </div>
                  <p className="text-[16px] font-bold tracking-[-0.02em] text-[var(--text)]">
                    Nothing from {formatDisplayName(partner.name)} yet
                  </p>
                  <p className="text-[13px] text-[var(--text-3)] max-w-[260px] sm:max-w-xs mt-1.5 leading-relaxed">
                    Share this blend link with {formatDisplayName(partner.name)} so their {isGaming ? "To Play" : "To Watch"} list syncs here automatically.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCopyInviteLink(activeBlend.id)}
                    className="mt-5 inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full text-[13px] font-semibold bg-[var(--surface2)] hover:brightness-95 dark:hover:brightness-115 text-[var(--text)] transition-all cursor-pointer active:scale-95"
                  >
                    <Link2 className="w-3.5 h-3.5 text-[var(--brand-text)]" />
                    <span>Copy blend link</span>
                  </button>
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
                <div className="px-6 py-10 sm:py-12 flex flex-col items-center text-center">
                  <div
                    className="w-12 h-12 rounded-[16px] flex items-center justify-center mb-3.5"
                    style={{
                      backgroundColor: "var(--brand-soft)",
                      color: "var(--brand-text)",
                    }}
                  >
                    {isGaming ? (
                      <Gamepad2 className="w-6 h-6" />
                    ) : (
                      <Clapperboard className="w-6 h-6" />
                    )}
                  </div>
                  <p className="text-[16px] font-bold tracking-[-0.02em] text-[var(--text)]">
                    Your {isGaming ? "To Play" : "To Watch"} list is empty
                  </p>
                  <p className="text-[13px] text-[var(--text-3)] max-w-[260px] sm:max-w-xs mt-1.5 leading-relaxed">
                    Add titles to your Bucklist to blend them with {formatDisplayName(partner.name)}.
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
                      ? `${formatDisplayName(partner.name.split(" ")[0] || "Friend")} watched`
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
              {(() => {
                const iWatched = myWatchedTmdbSet.has(pickedTonight.tmdb_id);
                const friendWatched = friendWatchedTmdbSet.has(pickedTonight.tmdb_id);
                if (!iWatched && !friendWatched) return null;
                const friendFirst = partner
                  ? formatDisplayName(partner.name.split(" ")[0] || "Friend")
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
      {/* Quick Note Modal (Apple Sheet) */}
      {noteModalPick && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/45 dark:bg-black/75 backdrop-blur-md animate-in fade-in duration-150"
          onClick={() => setNoteModalPick(null)}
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
                onClick={() => setNoteModalPick(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--surface2)] text-[var(--text-2)] cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {["Friday night", "In IMAX", "Rewatch", "Save for weekend"].map((chip) => {
                const selected = noteDraft.trim().toLowerCase() === chip.toLowerCase();
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setNoteDraft(chip)}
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

            <form onSubmit={handleSaveNote} className="space-y-3.5">
              <div className="space-y-1">
                <input
                  id="blend-note-input"
                  type="text"
                  maxLength={240}
                  autoFocus
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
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
                    onClick={handleClearNote}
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
          onClick={() => setMoreActionPick(null)}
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
                onClick={() => setMoreActionPick(null)}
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
                  setMoreActionPick(null);
                  openNoteModal(target);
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
                  setMoreActionPick(null);
                  handleTogglePickWatched(target);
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
                  setMoreActionPick(null);
                  handleRemovePick(target);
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
    </div>
  );
}
