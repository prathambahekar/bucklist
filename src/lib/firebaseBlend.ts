import {
  db,
  handleFirestoreError,
  OperationType,
  doc,
  setDoc,
  getDoc,
  getDocs,
  deleteDoc,
  collection,
  onSnapshot,
  serverTimestamp,
  query,
  where,
  limit,
  type User,
} from "./firebase";
import { normalizePriority } from "../types";
import type {
  WatchlistMovie,
  BlendRecord,
  BlendSnapshot,
  BlendSnapshotItem,
  BlendPick,
} from "../types";

const MAX_BLENDS = 50;
const MAX_SNAPSHOT_ITEMS = 250;
const MAX_WATCHED_IDS = 500;
const MAX_PICKS = 200;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ID_SAFE_REGEX = /^[a-zA-Z0-9_-]+$/;

export function normalizeEmail(raw: string): string {
  return String(raw || "").trim().toLowerCase();
}

export function isValidEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  return email.length >= 3 && email.length <= 254 && EMAIL_REGEX.test(email);
}

function clampString(val: unknown, maxLen: number): string {
  return String(val ?? "").slice(0, maxLen);
}

function clampNullableString(val: unknown, maxLen: number): string | null {
  if (val === null || val === undefined || val === "") return null;
  return String(val).slice(0, maxLen);
}

function sanitizeStringList(val: unknown, maxItems: number): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0)
    .map((entry) => entry.slice(0, 120))
    .slice(0, maxItems);
}

function sanitizePickId(mediaType: string, tmdbId: number): string {
  const safeType = ["movie", "tv", "anime"].includes(mediaType) ? mediaType : "movie";
  const safeNum = Number.isFinite(tmdbId) ? Math.abs(Math.trunc(tmdbId)) : 0;
  const id = `pick_${safeType}_${safeNum}`;
  return ID_SAFE_REGEX.test(id) ? id.slice(0, 128) : `pick_${Date.now()}`;
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const buffer = await crypto.subtle.digest("SHA-256", encoded);
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Fallback deterministic hash for non-WebCrypto contexts
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}

export async function computeBlendId(emailA: string, emailB: string): Promise<string> {
  const pair = [normalizeEmail(emailA), normalizeEmail(emailB)].sort().join("|");
  const hex = await sha256Hex(pair);
  return `b_${hex.slice(0, 24)}`;
}

export function buildSnapshotPayload(
  blendId: string,
  userId: string,
  allItems: WatchlistMovie[]
): {
  blendId: string;
  userId: string;
  items: BlendSnapshotItem[];
  watchedTmdbIds: number[];
  watchedRatings: Record<string, number>;
} {
  const toWatchItems: BlendSnapshotItem[] = [];
  const watchedIds = new Set<number>();
  const watchedRatings: Record<string, number> = {};
  let ratingCount = 0;

  for (const item of allItems) {
    if (!item || typeof item.tmdb_id !== "number" || !Number.isFinite(item.tmdb_id)) continue;
    if (item.watched) {
      watchedIds.add(item.tmdb_id);
      if (
        typeof item.rating === "number" &&
        Number.isFinite(item.rating) &&
        item.rating > 0 &&
        ratingCount < MAX_WATCHED_IDS
      ) {
        const key = String(Math.floor(item.tmdb_id));
        if (!(key in watchedRatings)) {
          watchedRatings[key] = Math.max(0, Math.min(5, item.rating));
          ratingCount += 1;
        }
      }
      continue;
    }
    if (toWatchItems.length >= MAX_SNAPSHOT_ITEMS) continue;
    const mediaType: BlendSnapshotItem["media_type"] =
      item.media_type === "tv" || item.media_type === "anime"
        ? item.media_type
        : "movie";
    toWatchItems.push({
      id: clampString(item.id || `${mediaType}_${item.tmdb_id}`, 128),
      tmdb_id: item.tmdb_id,
      title: clampString(item.title || "Untitled", 300),
      poster_path: clampNullableString(item.poster_path, 1000),
      release_year: clampNullableString(item.release_year, 16),
      media_type: mediaType,
      priority: normalizePriority(item.priority),
      genres: sanitizeStringList(item.genres, 20),
      platforms: sanitizeStringList(item.platforms, 25),
    });
  }

  return {
    blendId,
    userId,
    items: toWatchItems,
    watchedTmdbIds: Array.from(watchedIds).slice(0, MAX_WATCHED_IDS),
    watchedRatings,
  };
}

export function toFirstName(rawName: string): string {
  const clean = (rawName || "").trim();
  if (!clean) return "Friend";
  const first = clean.split(/\s+/)[0] || clean;
  if (first === first.toLowerCase()) {
    return first.charAt(0).toUpperCase() + first.slice(1);
  }
  return first;
}

export function getBlendPartnerInfo(blend: BlendRecord, myUid: string): {
  name: string;
  email: string;
  photo: string;
  uid: string;
} {
  if (blend.createdBy === myUid) {
    return {
      name: toFirstName(blend.recipientName || blend.recipientEmail.split("@")[0] || "Friend"),
      email: blend.recipientEmail,
      photo: blend.recipientPhoto || "",
      uid: blend.recipientUid || "",
    };
  }
  return {
    name: toFirstName(blend.senderName || blend.senderEmail.split("@")[0] || "Friend"),
    email: blend.senderEmail,
    photo: blend.senderPhoto || "",
    uid: blend.createdBy,
  };
}

export async function syncMySnapshotToBlend(
  userId: string,
  blendId: string,
  allItems: WatchlistMovie[]
): Promise<void> {
  const payload = buildSnapshotPayload(blendId, userId, allItems);
  const path = `blends/${blendId}/snapshots/${userId}`;
  try {
    await setDoc(doc(db, "blends", blendId, "snapshots", userId), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncMySnapshotToAllBlends(
  userId: string,
  allItems: WatchlistMovie[]
): Promise<void> {
  try {
    const q = query(
      collection(db, "blends"),
      where("memberUids", "array-contains", userId),
      limit(MAX_BLENDS)
    );
    const snap = await getDocs(q);
    const acceptedIds: string[] = [];
    snap.forEach((d) => {
      const data = d.data() as BlendRecord;
      if (data.status === "accepted") acceptedIds.push(d.id);
    });
    if (acceptedIds.length === 0) return;
    await Promise.allSettled(
      acceptedIds.map((blendId) => syncMySnapshotToBlend(userId, blendId, allItems))
    );
  } catch (err) {
    console.warn("[Blend] Background snapshot sync skipped:", err);
  }
}

export async function createOrAcceptBlendInvite(
  user: User,
  friendEmailRaw: string,
  allLocalItems: WatchlistMovie[],
  existingBlends: BlendRecord[]
): Promise<{ status: "created" | "accepted" | "already_exists" | "already_sent"; blendId: string }> {
  const myEmail = normalizeEmail(user.email || "");
  const friendEmail = normalizeEmail(friendEmailRaw);

  if (!myEmail) {
    throw new Error("Sign in with a verified email address to start a blend.");
  }
  if (!isValidEmail(friendEmail)) {
    throw new Error("Enter a valid email address.");
  }
  if (friendEmail === myEmail) {
    throw new Error("Enter your friend's email address, not your own.");
  }

  const blendId = await computeBlendId(myEmail, friendEmail);
  const localExisting = existingBlends.find((b) => b.id === blendId);

  if (localExisting) {
    if (localExisting.status === "accepted") {
      return { status: "already_exists", blendId };
    }
    if (localExisting.createdBy === user.uid) {
      return { status: "already_sent", blendId };
    }
    await acceptBlendInvite(user, localExisting, allLocalItems);
    return { status: "accepted", blendId };
  }

  const blendRef = doc(db, "blends", blendId);
  let snap;
  try {
    snap = await getDoc(blendRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `blends/${blendId}`);
  }

  if (snap.exists()) {
    const existing = snap.data() as BlendRecord;
    if (existing.status === "accepted") {
      return { status: "already_exists", blendId };
    }
    if (existing.createdBy === user.uid) {
      return { status: "already_sent", blendId };
    }
    await acceptBlendInvite(user, existing, allLocalItems);
    return { status: "accepted", blendId };
  }

  try {
    await setDoc(blendRef, {
      id: blendId,
      status: "pending",
      memberUids: [user.uid],
      createdBy: user.uid,
      senderEmail: myEmail,
      senderName: clampString(toFirstName(user.displayName || myEmail.split("@")[0] || "Friend"), 120),
      senderPhoto: clampString(user.photoURL || "", 2048),
      recipientEmail: friendEmail,
      recipientUid: "",
      recipientName: "",
      recipientPhoto: "",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `blends/${blendId}`);
  }

  return { status: "created", blendId };
}

export async function acceptBlendInvite(
  user: User,
  blend: BlendRecord,
  allLocalItems: WatchlistMovie[]
): Promise<void> {
  const myEmail = normalizeEmail(user.email || "");
  if (blend.recipientEmail !== myEmail) {
    throw new Error("This invite was sent to a different email address.");
  }

  const blendRef = doc(db, "blends", blend.id);
  const memberUids = Array.from(new Set([blend.createdBy, user.uid])).slice(0, 2);

  try {
    await setDoc(
      blendRef,
      {
        status: "accepted",
        memberUids,
        recipientUid: user.uid,
        recipientName: clampString(toFirstName(user.displayName || myEmail.split("@")[0] || "Friend"), 120),
        recipientPhoto: clampString(user.photoURL || "", 2048),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `blends/${blend.id}`);
  }

  // Push my snapshot immediately so both friends see overlaps right away
  await syncMySnapshotToBlend(user.uid, blend.id, allLocalItems);
}

export async function deleteOrLeaveBlend(userId: string, blendId: string): Promise<void> {
  // Best-effort cleanup of my own snapshot before removing blend doc
  try {
    await deleteDoc(doc(db, "blends", blendId, "snapshots", userId));
  } catch {
    // May not exist yet if pending
  }

  try {
    await deleteDoc(doc(db, "blends", blendId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `blends/${blendId}`);
  }
}

export async function addBlendPick(
  user: User,
  blendId: string,
  item: Pick<
    WatchlistMovie | BlendSnapshotItem,
    "tmdb_id" | "title" | "poster_path" | "release_year" | "media_type" | "genres" | "platforms"
  >,
  note?: string
): Promise<void> {
  const mediaType: BlendPick["media_type"] =
    item.media_type === "tv" || item.media_type === "anime"
      ? item.media_type
      : "movie";
  const pickId = sanitizePickId(mediaType, item.tmdb_id);
  const path = `blends/${blendId}/picks/${pickId}`;

  try {
    await setDoc(doc(db, "blends", blendId, "picks", pickId), {
      id: pickId,
      blendId,
      tmdb_id: item.tmdb_id,
      title: clampString(item.title || "Untitled", 300),
      poster_path: clampNullableString(item.poster_path, 1000),
      release_year: clampNullableString(item.release_year, 16),
      media_type: mediaType,
      genres: sanitizeStringList(item.genres, 20),
      platforms: sanitizeStringList(item.platforms, 25),
      addedByUid: user.uid,
      addedByName: clampString(toFirstName(user.displayName || user.email?.split("@")[0] || "Friend"), 120),
      watched: false,
      watchedDate: null,
      note: clampNullableString(note, 240),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function toggleBlendPickWatched(
  blendId: string,
  pickId: string,
  watched: boolean,
  watchedDateOverride?: string | null
): Promise<void> {
  const path = `blends/${blendId}/picks/${pickId}`;
  try {
    await setDoc(
      doc(db, "blends", blendId, "picks", pickId),
      {
        watched,
        watchedDate: watched
          ? clampString(watchedDateOverride || new Date().toISOString().slice(0, 10), 40)
          : null,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateBlendPickNote(
  blendId: string,
  pickId: string,
  note: string | null
): Promise<void> {
  const path = `blends/${blendId}/picks/${pickId}`;
  const trimmed = (note || "").trim();
  try {
    await setDoc(
      doc(db, "blends", blendId, "picks", pickId),
      {
        note: trimmed ? clampString(trimmed, 240) : null,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removeBlendPick(blendId: string, pickId: string): Promise<void> {
  const path = `blends/${blendId}/picks/${pickId}`;
  try {
    await deleteDoc(doc(db, "blends", blendId, "picks", pickId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeToMyBlends(
  user: User,
  onUpdate: (blends: BlendRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const myEmail = normalizeEmail(user.email || "");
  const memberMap = new Map<string, BlendRecord>();
  const inviteMap = new Map<string, BlendRecord>();

  const emit = () => {
    const merged = new Map<string, BlendRecord>();
    memberMap.forEach((v, k) => merged.set(k, v));
    inviteMap.forEach((v, k) => merged.set(k, v));
    const list = Array.from(merged.values()).sort((a, b) => {
      if (a.status !== b.status) return a.status === "accepted" ? -1 : 1;
      return a.id.localeCompare(b.id);
    });
    onUpdate(list);
  };

  const memberQuery = query(
    collection(db, "blends"),
    where("memberUids", "array-contains", user.uid),
    limit(MAX_BLENDS)
  );

  const unsubMember = onSnapshot(
    memberQuery,
    (snap) => {
      memberMap.clear();
      snap.forEach((d) => {
        memberMap.set(d.id, d.data() as BlendRecord);
      });
      emit();
    },
    (err) => {
      onError?.(err);
      handleFirestoreError(err, OperationType.LIST, "blends");
    }
  );

  let unsubInvite = () => {};
  if (myEmail) {
    const inviteQuery = query(
      collection(db, "blends"),
      where("recipientEmail", "==", myEmail),
      limit(MAX_BLENDS)
    );
    unsubInvite = onSnapshot(
      inviteQuery,
      (snap) => {
        inviteMap.clear();
        snap.forEach((d) => {
          inviteMap.set(d.id, d.data() as BlendRecord);
        });
        emit();
      },
      (err) => {
        onError?.(err);
        handleFirestoreError(err, OperationType.LIST, "blends");
      }
    );
  }

  return () => {
    unsubMember();
    unsubInvite();
  };
}

export function subscribeToBlendDetails(
  blendId: string,
  onSnapshots: (snapshots: Record<string, BlendSnapshot>) => void,
  onPicks: (picks: BlendPick[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const snapsQuery = query(
    collection(db, "blends", blendId, "snapshots"),
    where("blendId", "==", blendId),
    limit(4)
  );

  const unsubSnaps = onSnapshot(
    snapsQuery,
    (snap) => {
      const map: Record<string, BlendSnapshot> = {};
      snap.forEach((d) => {
        const data = d.data() as BlendSnapshot;
        map[data.userId] = data;
      });
      onSnapshots(map);
    },
    (err) => {
      onError?.(err);
    }
  );

  const picksQuery = query(
    collection(db, "blends", blendId, "picks"),
    where("blendId", "==", blendId),
    limit(MAX_PICKS)
  );

  const unsubPicks = onSnapshot(
    picksQuery,
    (snap) => {
      const items: BlendPick[] = [];
      snap.forEach((d) => {
        items.push(d.data() as BlendPick);
      });
      items.sort((a, b) => {
        if (a.watched !== b.watched) return a.watched ? 1 : -1;
        return a.title.localeCompare(b.title);
      });
      onPicks(items);
    },
    (err) => {
      onError?.(err);
    }
  );

  return () => {
    unsubSnaps();
    unsubPicks();
  };
}

export function subscribeToBlendPicks(
  blendId: string,
  onPicks: (picks: BlendPick[]) => void
): () => void {
  const picksQuery = query(
    collection(db, "blends", blendId, "picks"),
    where("blendId", "==", blendId),
    limit(MAX_PICKS)
  );
  return onSnapshot(
    picksQuery,
    (snap) => {
      const items: BlendPick[] = [];
      snap.forEach((d) => items.push(d.data() as BlendPick));
      onPicks(items);
    },
    () => {}
  );
}
