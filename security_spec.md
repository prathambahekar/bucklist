# Security Spec — Bucklist Firestore Rules

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}` and all its subcollections (`watchlist`, `tv_progress`, `collections`) belongs exclusively to the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **PII Isolation**: User profile documents contain `email`, `displayName`, and `photoURL`. Only the owner may read or write `/users/{userId}`. Listing `/users` is forbidden.
3. **Parent Integrity**: Subcollection creates require the parent `/users/{userId}` profile document to exist (`exists(...)`), preventing orphaned records.
4. **Immutable Ownership & Timestamps**: `uid`, `userId`, `id`, and `createdAt` cannot change after creation. Server-enforced timestamps (`updatedAt`, `lastUpdated`) must equal `request.time`.
5. **Strict Schema & Bounds**: Every write validates required keys (`hasAll`), allowed keys (`hasOnly`), field types, string lengths, list sizes, and first-element types.
6. **Hardened IDs**: Every single-document path ID matches `^[a-zA-Z0-9_\-]+$` and has `size() <= 128`.
7. **Default Deny**: Any unmatched path (including `/test/connection` or any legacy collection) is denied for both read and write.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated read/write** to `/users/u1/watchlist/wl_1` -> `PERMISSION_DENIED`.
2. **Cross-user read** of `/users/u2` (PII `email` leak) by `u1` -> `PERMISSION_DENIED`.
3. **Cross-user list** of `/users/u2/watchlist` by `u1` -> `PERMISSION_DENIED`.
4. **Unverified email write** (`email_verified: false`) by `u1` to `/users/u1` -> `PERMISSION_DENIED`.
5. **Identity spoofing**: `u1` creates `/users/u1/watchlist/wl_1` with `userId: "u2"` -> `PERMISSION_DENIED`.
6. **Shadow field injection**: `u1` adds `isAdmin: true` to `/users/u1` on create or update -> `PERMISSION_DENIED`.
7. **Immutable field mutation**: `u1` updates `createdAt` on `/users/u1` -> `PERMISSION_DENIED`.
8. **Client timestamp forgery**: `u1` writes `updatedAt: "2099-01-01T00:00:00Z"` instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
9. **ID poisoning**: `u1` creates `/users/u1/watchlist/<1500-char-junk>` -> `PERMISSION_DENIED`.
10. **Oversized string / DoW payload**: `u1` sets `title` to a 50,000-character string -> `PERMISSION_DENIED`.
11. **Unbounded array injection**: `u1` sends 50 `genres` or 500 `platforms` -> `PERMISSION_DENIED`.
12. **Blanket user enumeration**: `u1` calls `getDocs(collection(db, "users"))` -> `PERMISSION_DENIED`.
