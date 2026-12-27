import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  doc,
  setDoc,
  getDoc,
  getDocs,
  collection,
  deleteDoc,
  writeBatch,
  onSnapshot,
  serverTimestamp,
  query,
  where,
  limit,
  type User,
} from "./firebase";
import {
  getLocalWatchlist,
  saveLocalWatchlist,
  getLocalGamesWatchlist,
  saveLocalGamesWatchlist,
  getLocalTvProgress,
  saveLocalTvProgress,
  isInvalidWatchlistItem,
  type TvProgressMap,
} from "./storage";
import { getLocalCollections, saveLocalCollections } from "./collections";
import { getStoredTheme, saveStoredTheme, applyTheme, type AppTheme } from "./theme";
import type { WatchlistMovie, MovieCollection, GamePlayStatus, PriorityLevel } from "../types";

export type SyncStatus = "idle" | "syncing" | "synced" | "error" | "offline";

const QUERY_LIMIT = 500;
const BATCH_CHUNK_SIZE = 350;
const ID_SAFE_REGEX = /^[a-zA-Z0-9_-]+$/;
const VALID_MEDIA_TYPES = new Set(["movie", "tv", "game", "anime"]);
const VALID_PRIORITIES = new Set<PriorityLevel>([
  "must_watch",
  "very_interested",
  "wanna_see",
  "maybe_later",
]);
const VALID_PLAY_STATUSES = new Set<GamePlayStatus>([
  "backlog",
  "playing",
  "beaten",
  "dropped",
]);

function sanitizeId(raw: string, fallbackPrefix = "item"): string {
  const cleaned = String(raw || "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 128);
  if (cleaned.length >= 1 && ID_SAFE_REGEX.test(cleaned)) return cleaned;
  return `${fallbackPrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function clampString(val: unknown, maxLen: number): string {
  return String(val ?? "").slice(0, maxLen);
}

function clampNullableString(val: unknown, maxLen: number): string | null {
  if (val === null || val === undefined || val === "") return null;
  return String(val).slice(0, maxLen);
}

function clampNullableNumber(val: unknown, min: number, max: number): number | null {
  if (typeof val !== "number" || !Number.isFinite(val)) return null;
  return Math.max(min, Math.min(max, val));
}

function sanitizeStringList(val: unknown, maxItems: number): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0)
    .map((entry) => entry.slice(0, 120))
    .slice(0, maxItems);
}

/**
 * Produces a Firestore-safe WatchlistItem payload synchronized with
 * firebase-blueprint.json and firestore.rules.
 */
function buildWatchlistPayload(item: WatchlistMovie, userId: string): Record<string, unknown> {
  const safeId = sanitizeId(item.id, "wl");
  const mediaType = item.media_type && VALID_MEDIA_TYPES.has(item.media_type)
    ? item.media_type
    : "movie";
  const priority = item.priority && VALID_PRIORITIES.has(item.priority)
    ? item.priority
    : "wanna_see";
  const playStatus =
    item.play_status && VALID_PLAY_STATUSES.has(item.play_status)
      ? item.play_status
      : null;

  return {
    id: safeId,
    userId,
    tmdb_id: typeof item.tmdb_id === "number" && Number.isFinite(item.tmdb_id) ? item.tmdb_id : 0,
    title: clampString(item.title, 300),
    poster_path: clampNullableString(item.poster_path, 1000),
    release_year: clampNullableString(item.release_year, 16),
    media_type: mediaType,
    genres: sanitizeStringList(item.genres, 20),
    platforms: sanitizeStringList(item.platforms, 25),
    priority,
    watched: Boolean(item.watched),
    watched_date: clampNullableString(item.watched_date, 40),
    watched_source: clampNullableString(item.watched_source, 40),
    watched_platform: clampNullableString(item.watched_platform, 120),
    watched_with_name: clampNullableString(item.watched_with_name, 120),
    watched_with_photo: clampNullableString(item.watched_with_photo, 2048),
    rating: clampNullableNumber(item.rating, 0, 5),
    created_at: clampString(item.created_at || new Date().toISOString(), 64),
    metacritic: clampNullableNumber(item.metacritic, 0, 100),
    play_status: playStatus,
    hours_played: clampNullableNumber(item.hours_played, 0, 100000),
    playtime_hours: clampNullableNumber(item.playtime_hours, 0, 100000),
    updatedAt: serverTimestamp(),
  };
}

function buildTvProgressPayload(
  tmdbId: number,
  data: {
    watchedEpisodes?: string[];
    totalEpisodes?: number;
    seasonRatings?: Record<number, number>;
  },
  userId: string
): Record<string, unknown> {
  const safeRatings: Record<string, number> = {};
  if (data.seasonRatings && typeof data.seasonRatings === "object") {
    for (const [k, v] of Object.entries(data.seasonRatings).slice(0, 200)) {
      if (typeof v === "number" && Number.isFinite(v)) {
        safeRatings[String(k).slice(0, 16)] = Math.max(0, Math.min(5, v));
      }
    }
  }
  return {
    userId,
    tmdbId,
    watchedEpisodes: sanitizeStringList(data.watchedEpisodes, 3000),
    totalEpisodes: clampNullableNumber(data.totalEpisodes, 0, 10000),
    seasonRatings: safeRatings,
    lastUpdated: serverTimestamp(),
  };
}

function buildCollectionPayload(coll: MovieCollection, userId: string): Record<string, unknown> {
  const safeId = sanitizeId(coll.id, "col");
  return {
    id: safeId,
    userId,
    name: clampString(coll.name, 120),
    description: clampNullableString(coll.description, 500),
    movie_ids: sanitizeStringList(coll.movie_ids, 1000),
    created_at: clampString(coll.created_at || new Date().toISOString(), 64),
    updated_at: clampNullableString(coll.updated_at || new Date().toISOString(), 64),
    is_custom: Boolean(coll.is_custom ?? true),
    cover_poster: clampNullableString(coll.cover_poster, 1000),
    updatedAt: serverTimestamp(),
  };
}

function isFirestoreTimestamp(val: unknown): boolean {
  return Boolean(
    val &&
      typeof val === "object" &&
      "toMillis" in val &&
      typeof (val as { toMillis: unknown }).toMillis === "function"
  );
}

function isValidThemeValue(val: unknown): val is AppTheme {
  return val === "light" || val === "dark" || val === "system";
}

export async function ensureUserProfile(user: User, preferredTheme?: AppTheme): Promise<AppTheme> {
  const userId = user.uid;
  const userRef = doc(db, "users", userId);
  let syncedTheme = preferredTheme || getStoredTheme();

  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${userId}`);
  }

  if (!userSnap.exists()) {
    try {
      await setDoc(userRef, {
        uid: userId,
        email: clampString(user.email || "", 254),
        displayName: clampString(user.displayName || "", 120),
        photoURL: clampString(user.photoURL || "", 2048),
        theme: syncedTheme,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${userId}`);
    }
    return syncedTheme;
  }

  const data = userSnap.data();
  if (isValidThemeValue(data?.theme)) {
    syncedTheme = data.theme;
  }

  const payload: Record<string, unknown> = {
    email: clampString(user.email || (typeof data?.email === "string" ? data.email : ""), 254),
    displayName: clampString(user.displayName || (typeof data?.displayName === "string" ? data.displayName : ""), 120),
    photoURL: clampString(user.photoURL || (typeof data?.photoURL === "string" ? data.photoURL : ""), 2048),
    updatedAt: serverTimestamp(),
  };

  if (!data?.uid) {
    payload.uid = userId;
  }
  if (!isValidThemeValue(data?.theme)) {
    payload.theme = syncedTheme;
  }
  if (!isFirestoreTimestamp(data?.createdAt)) {
    payload.createdAt = serverTimestamp();
  }

  try {
    await setDoc(userRef, payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
  }

  return syncedTheme;
}

async function commitBatchedOperations(
  ops: { ref: ReturnType<typeof doc>; data: Record<string, unknown> }[]
): Promise<void> {
  for (let i = 0; i < ops.length; i += BATCH_CHUNK_SIZE) {
    const chunk = ops.slice(i, i + BATCH_CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      batch.set(op.ref, op.data);
    }
    await batch.commit();
  }
}

function stripServerFields<T extends Record<string, unknown>>(data: T): T {
  const copy = { ...data };
  delete copy.userId;
  delete copy.updatedAt;
  return copy;
}

/**
 * Pulls latest cloud data and replaces/updates local storage cleanly.
 */
export async function pullFromCloud(user: User): Promise<{
  cinema: WatchlistMovie[];
  games: WatchlistMovie[];
  tvProgress: TvProgressMap;
  collections: MovieCollection[];
  theme: AppTheme;
  count: number;
}> {
  const userId = user.uid;
  const theme = await ensureUserProfile(user);
  saveStoredTheme(theme);
  applyTheme(theme);

  const cloudWatchlist: WatchlistMovie[] = [];
  try {
    const q = query(
      collection(db, "users", userId, "watchlist"),
      where("userId", "==", userId),
      limit(QUERY_LIMIT)
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const raw = docSnap.data();
      if (!isInvalidWatchlistItem(raw)) {
        cloudWatchlist.push(stripServerFields(raw) as unknown as WatchlistMovie);
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${userId}/watchlist`);
  }

  const cloudTvProgress: TvProgressMap = {};
  try {
    const q = query(
      collection(db, "users", userId, "tv_progress"),
      where("userId", "==", userId),
      limit(QUERY_LIMIT)
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const raw = docSnap.data();
      const tmdbId = Number(docSnap.id);
      if (!isNaN(tmdbId)) {
        cloudTvProgress[tmdbId] = {
          watchedEpisodes: Array.isArray(raw.watchedEpisodes) ? raw.watchedEpisodes : [],
          totalEpisodes: typeof raw.totalEpisodes === "number" ? raw.totalEpisodes : undefined,
          seasonRatings: raw.seasonRatings || {},
          lastUpdated: typeof raw.lastUpdated === "string" ? raw.lastUpdated : new Date().toISOString(),
        };
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${userId}/tv_progress`);
  }

  const cloudCollections: MovieCollection[] = [];
  try {
    const q = query(
      collection(db, "users", userId, "collections"),
      where("userId", "==", userId),
      limit(QUERY_LIMIT)
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      cloudCollections.push(stripServerFields(docSnap.data()) as unknown as MovieCollection);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${userId}/collections`);
  }

  const cinema = cloudWatchlist.filter((m) => m.media_type !== "game");
  const games = cloudWatchlist.filter((m) => m.media_type === "game");

  saveLocalWatchlist(cinema);
  saveLocalGamesWatchlist(games);
  saveLocalTvProgress(cloudTvProgress);
  saveLocalCollections(cloudCollections);

  return {
    cinema,
    games,
    tvProgress: cloudTvProgress,
    collections: cloudCollections,
    theme,
    count: cloudWatchlist.length,
  };
}

/**
 * Pushes all local Cinema, Gaming, TV progress, Collections, and theme data to Firestore.
 */
export async function pushToCloud(user: User): Promise<number> {
  const userId = user.uid;
  await ensureUserProfile(user, getStoredTheme());
  await syncThemeToCloud(userId, getStoredTheme());

  const allItems = [...getLocalWatchlist(), ...getLocalGamesWatchlist()];
  const tvMap = getLocalTvProgress();
  const colls = getLocalCollections();

  const ops: { ref: ReturnType<typeof doc>; data: Record<string, unknown> }[] = [];

  for (const item of allItems) {
    const payload = buildWatchlistPayload(item, userId);
    ops.push({
      ref: doc(db, "users", userId, "watchlist", payload.id as string),
      data: payload,
    });
  }

  for (const [key, val] of Object.entries(tvMap)) {
    const tmdbId = Number(key);
    if (!Number.isFinite(tmdbId)) continue;
    ops.push({
      ref: doc(db, "users", userId, "tv_progress", String(tmdbId)),
      data: buildTvProgressPayload(tmdbId, val, userId),
    });
  }

  for (const coll of colls) {
    const payload = buildCollectionPayload(coll, userId);
    ops.push({
      ref: doc(db, "users", userId, "collections", payload.id as string),
      data: payload,
    });
  }

  try {
    await commitBatchedOperations(ops);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${userId}`);
  }

  return allItems.length;
}

/**
 * Merges local & cloud data on initial sign-in so nothing is lost.
 */
export async function syncUserDataOnLogin(user: User): Promise<{
  mergedWatchlist: WatchlistMovie[];
  mergedGames: WatchlistMovie[];
  mergedTvProgress: TvProgressMap;
  mergedCollections: MovieCollection[];
  syncedTheme: AppTheme;
}> {
  const userId = user.uid;
  const syncedTheme = await ensureUserProfile(user);
  saveStoredTheme(syncedTheme);
  applyTheme(syncedTheme);

  const cloudWatchlist: WatchlistMovie[] = [];
  try {
    const q = query(
      collection(db, "users", userId, "watchlist"),
      where("userId", "==", userId),
      limit(QUERY_LIMIT)
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const raw = docSnap.data();
      if (!isInvalidWatchlistItem(raw)) {
        cloudWatchlist.push(stripServerFields(raw) as unknown as WatchlistMovie);
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${userId}/watchlist`);
  }

  const cloudTvProgress: TvProgressMap = {};
  try {
    const q = query(
      collection(db, "users", userId, "tv_progress"),
      where("userId", "==", userId),
      limit(QUERY_LIMIT)
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const raw = docSnap.data();
      const tmdbId = Number(docSnap.id);
      if (!isNaN(tmdbId)) {
        cloudTvProgress[tmdbId] = {
          watchedEpisodes: Array.isArray(raw.watchedEpisodes) ? raw.watchedEpisodes : [],
          totalEpisodes: typeof raw.totalEpisodes === "number" ? raw.totalEpisodes : undefined,
          seasonRatings: raw.seasonRatings || {},
          lastUpdated: typeof raw.lastUpdated === "string" ? raw.lastUpdated : new Date().toISOString(),
        };
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${userId}/tv_progress`);
  }

  const cloudCollections: MovieCollection[] = [];
  try {
    const q = query(
      collection(db, "users", userId, "collections"),
      where("userId", "==", userId),
      limit(QUERY_LIMIT)
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      cloudCollections.push(stripServerFields(docSnap.data()) as unknown as MovieCollection);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${userId}/collections`);
  }

  const localAll = [...getLocalWatchlist(), ...getLocalGamesWatchlist()];
  const localTv = getLocalTvProgress();
  const localColls = getLocalCollections();

  const mergedMap = new Map<string, WatchlistMovie>();
  for (const item of cloudWatchlist) {
    mergedMap.set(item.id, item);
  }

  const itemsToPush: WatchlistMovie[] = [];
  for (const item of localAll) {
    if (!mergedMap.has(item.id)) {
      mergedMap.set(item.id, item);
      itemsToPush.push(item);
    } else {
      const existing = mergedMap.get(item.id)!;
      if (item.watched && !existing.watched) {
        const updated = {
          ...existing,
          watched: true,
          watched_date: item.watched_date,
          rating: item.rating,
        };
        mergedMap.set(item.id, updated);
        itemsToPush.push(updated);
      }
    }
  }

  const allMerged = Array.from(mergedMap.values());
  const mergedCinema = allMerged.filter((m) => m.media_type !== "game");
  const mergedGames = allMerged.filter((m) => m.media_type === "game");

  const mergedTv: TvProgressMap = { ...cloudTvProgress };
  const tvToPush: { tmdbId: number; data: any }[] = [];
  for (const [key, val] of Object.entries(localTv)) {
    const tmdbId = Number(key);
    if (!Number.isFinite(tmdbId)) continue;
    if (!mergedTv[tmdbId]) {
      mergedTv[tmdbId] = val;
      tvToPush.push({ tmdbId, data: val });
    } else {
      const existingEps = mergedTv[tmdbId].watchedEpisodes || [];
      const localEps = val.watchedEpisodes || [];
      const epSet = new Set([...existingEps, ...localEps]);
      if (epSet.size > existingEps.length) {
        mergedTv[tmdbId] = {
          ...mergedTv[tmdbId],
          watchedEpisodes: Array.from(epSet),
          seasonRatings: {
            ...(mergedTv[tmdbId].seasonRatings || {}),
            ...(val.seasonRatings || {}),
          },
        };
        tvToPush.push({ tmdbId, data: mergedTv[tmdbId] });
      }
    }
  }

  const collMap = new Map<string, MovieCollection>();
  for (const c of cloudCollections) collMap.set(c.id, c);
  const collsToPush: MovieCollection[] = [];
  for (const c of localColls) {
    if (!collMap.has(c.id)) {
      collMap.set(c.id, c);
      collsToPush.push(c);
    }
  }
  const mergedColls = Array.from(collMap.values());

  saveLocalWatchlist(mergedCinema);
  saveLocalGamesWatchlist(mergedGames);
  saveLocalTvProgress(mergedTv);
  saveLocalCollections(mergedColls);

  if (itemsToPush.length > 0 || tvToPush.length > 0 || collsToPush.length > 0) {
    const ops: { ref: ReturnType<typeof doc>; data: Record<string, unknown> }[] = [];
    for (const item of itemsToPush) {
      const payload = buildWatchlistPayload(item, userId);
      ops.push({ ref: doc(db, "users", userId, "watchlist", payload.id as string), data: payload });
    }
    for (const tv of tvToPush) {
      ops.push({
        ref: doc(db, "users", userId, "tv_progress", String(tv.tmdbId)),
        data: buildTvProgressPayload(tv.tmdbId, tv.data, userId),
      });
    }
    for (const coll of collsToPush) {
      const payload = buildCollectionPayload(coll, userId);
      ops.push({ ref: doc(db, "users", userId, "collections", payload.id as string), data: payload });
    }
    try {
      await commitBatchedOperations(ops);
    } catch (err) {
      console.warn("[Firebase Sync] Background merge push failed:", err);
    }
  }

  return {
    mergedWatchlist: mergedCinema,
    mergedGames,
    mergedTvProgress: mergedTv,
    mergedCollections: mergedColls,
    syncedTheme,
  };
}

export async function syncThemeToCloud(userId: string, theme: AppTheme): Promise<void> {
  const userRef = doc(db, "users", userId);
  const currentUser = auth.currentUser;

  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${userId}`);
  }

  if (!userSnap.exists()) {
    try {
      await setDoc(userRef, {
        uid: userId,
        email: clampString(currentUser?.email || "", 254),
        displayName: clampString(currentUser?.displayName || "", 120),
        photoURL: clampString(currentUser?.photoURL || "", 2048),
        theme,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${userId}`);
    }
    return;
  }

  const data = userSnap.data();
  const needsRepair =
    !data?.uid ||
    typeof data?.email !== "string" ||
    typeof data?.displayName !== "string" ||
    typeof data?.photoURL !== "string" ||
    !isValidThemeValue(data?.theme) ||
    !isFirestoreTimestamp(data?.createdAt);

  const payload: Record<string, unknown> = {
    theme,
    updatedAt: serverTimestamp(),
  };

  if (needsRepair) {
    if (!data?.uid) payload.uid = userId;
    if (typeof data?.email !== "string") {
      payload.email = clampString(currentUser?.email || "", 254);
    }
    if (typeof data?.displayName !== "string") {
      payload.displayName = clampString(currentUser?.displayName || "", 120);
    }
    if (typeof data?.photoURL !== "string") {
      payload.photoURL = clampString(currentUser?.photoURL || "", 2048);
    }
    if (!isFirestoreTimestamp(data?.createdAt)) {
      payload.createdAt = serverTimestamp();
    }
  }

  try {
    await setDoc(userRef, payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
  }
}

export async function syncWatchlistItemToCloud(
  userId: string,
  item: WatchlistMovie
): Promise<void> {
  const payload = buildWatchlistPayload(item, userId);
  const path = `users/${userId}/watchlist/${payload.id as string}`;
  try {
    await setDoc(doc(db, "users", userId, "watchlist", payload.id as string), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function removeWatchlistItemFromCloud(
  userId: string,
  itemId: string
): Promise<void> {
  const safeId = sanitizeId(itemId, "wl");
  const path = `users/${userId}/watchlist/${safeId}`;
  try {
    await deleteDoc(doc(db, "users", userId, "watchlist", safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function syncTvProgressToCloud(
  userId: string,
  tmdbId: number,
  progress: {
    watchedEpisodes?: string[];
    totalEpisodes?: number;
    seasonRatings?: Record<number, number>;
  }
): Promise<void> {
  const path = `users/${userId}/tv_progress/${tmdbId}`;
  try {
    await setDoc(
      doc(db, "users", userId, "tv_progress", String(tmdbId)),
      buildTvProgressPayload(tmdbId, progress, userId)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeToUserWatchlist(
  userId: string,
  onUpdate: (items: WatchlistMovie[]) => void
) {
  const q = query(
    collection(db, "users", userId, "watchlist"),
    where("userId", "==", userId),
    limit(QUERY_LIMIT)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: WatchlistMovie[] = [];
      snapshot.forEach((d) => {
        const raw = d.data();
        if (!isInvalidWatchlistItem(raw)) {
          items.push(stripServerFields(raw) as unknown as WatchlistMovie);
        }
      });
      onUpdate(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, `users/${userId}/watchlist`);
    }
  );
}

export function subscribeToUserTvProgress(
  userId: string,
  onUpdate: (progress: TvProgressMap) => void
) {
  const q = query(
    collection(db, "users", userId, "tv_progress"),
    where("userId", "==", userId),
    limit(QUERY_LIMIT)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const map: TvProgressMap = {};
      snapshot.forEach((d) => {
        const raw = d.data();
        const tmdbId = Number(d.id);
        if (!isNaN(tmdbId)) {
          map[tmdbId] = {
            watchedEpisodes: Array.isArray(raw.watchedEpisodes) ? raw.watchedEpisodes : [],
            totalEpisodes: typeof raw.totalEpisodes === "number" ? raw.totalEpisodes : undefined,
            seasonRatings: raw.seasonRatings || {},
            lastUpdated: typeof raw.lastUpdated === "string" ? raw.lastUpdated : new Date().toISOString(),
          };
        }
      });
      onUpdate(map);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, `users/${userId}/tv_progress`);
    }
  );
}

export async function syncEntireLocalWatchlistToCloud(userId: string): Promise<number> {
  const all = [...getLocalWatchlist(), ...getLocalGamesWatchlist()];
  const tvMap = getLocalTvProgress();
  const colls = getLocalCollections();
  const ops: { ref: ReturnType<typeof doc>; data: Record<string, unknown> }[] = [];

  for (const item of all) {
    const payload = buildWatchlistPayload(item, userId);
    ops.push({
      ref: doc(db, "users", userId, "watchlist", payload.id as string),
      data: payload,
    });
  }

  for (const [key, val] of Object.entries(tvMap)) {
    const tmdbId = Number(key);
    if (!Number.isFinite(tmdbId)) continue;
    ops.push({
      ref: doc(db, "users", userId, "tv_progress", String(tmdbId)),
      data: buildTvProgressPayload(tmdbId, val, userId),
    });
  }

  for (const coll of colls) {
    const payload = buildCollectionPayload(coll, userId);
    ops.push({
      ref: doc(db, "users", userId, "collections", payload.id as string),
      data: payload,
    });
  }

  await commitBatchedOperations(ops);
  return all.length;
}
