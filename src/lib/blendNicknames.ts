const NICKNAMES_PREFIX = "bucklist_blend_nicknames_v1_";
export const BLEND_NICKNAMES_EVENT = "bucklist:blend-nicknames-changed";

function storageKey(userId: string): string {
  return `${NICKNAMES_PREFIX}${userId}`;
}

export function getBlendNicknames(userId: string): Record<string, string> {
  if (!userId || typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "string" && v.trim()) {
        clean[k] = v.trim().slice(0, 40);
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function setBlendNickname(
  userId: string,
  blendId: string,
  nickname: string
): Record<string, string> {
  if (!userId || !blendId || typeof window === "undefined") return {};
  const next = { ...getBlendNicknames(userId) };
  const cleaned = nickname.trim().slice(0, 40);
  if (cleaned) {
    next[blendId] = cleaned;
  } else {
    delete next[blendId];
  }
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  try {
    window.dispatchEvent(new CustomEvent(BLEND_NICKNAMES_EVENT, { detail: { userId, blendId } }));
  } catch {
    // ignore event errors
  }
  return next;
}
