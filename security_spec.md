# LudoMesa Firestore Security Specification

## 1. Data Invariants
1. **Default-Deny Safety Net**: All unaddressed paths default to `false`.
2. **Verified Identity**: Write operations require a signed-in Google account with `request.auth.token.email_verified == true`.
3. **Session Membership & Isolation**:
   - A session (`sessions/{sessionId}`) can only be read (`get` or `list`) by its host (`hostId`) or explicit members (`request.auth.uid in memberIds`), with `memberIds` strictly bounded (`1 <= size <= 25`).
   - Creating a session binds `hostId == request.auth.uid`, `memberIds == [request.auth.uid]`, and server timestamps (`createdAt == request.time`, `updatedAt == request.time`).
   - Joining a session via invite link (`sessionId`) only permits adding `request.auth.uid` to `memberIds` (size increases by exactly 1, no existing UIDs removed) and updating `updatedAt == request.time`.
   - Terminal sessions (`status in ['concluida', 'cancelada']`) cannot be mutated or have subcollection items added/changed.
4. **Master Gate on Subcollections**:
   - Access to `participants`, `games`, `votes`, and `notifications` under `sessions/{sessionId}` requires the parent session to exist and the caller to be a session member (`isSessionMember(sessionId)`).
   - Votes (`votes/{voteId}`) enforce `userId == request.auth.uid` on creation and update.
   - Candidate games (`games/{gameId}`) enforce `addedByUserId == request.auth.uid` on creation.
5. **PII Isolation**:
   - `users/{userId}` (containing `email`) is strictly readable and writable only by `request.auth.uid == userId`.
   - `participants` (containing optional `email`) is readable only by members of that specific session.
6. **Temporal & Structural Integrity**:
   - `createdAt` and `updatedAt` must equal `request.time`.
   - `createdAt` and ownership fields (`hostId`, `sessionId`, `userId`, `addedByUserId`) are immutable after creation.
   - Every collection enforces `keys().hasAll(...)` and `keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update, and `isValidId()` on document path variables.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Session List**: `getDocs(collection(db, 'sessions'))` with `auth == null`.
2. **Unverified Email Write**: `setDoc(doc(db, 'sessions', 's1'), ...)` with `email_verified == false`.
3. **Host Spoofing on Session Create**: `create` session with `hostId: 'victim_uid'` when `auth.uid == 'attacker_uid'`.
4. **Shadow Ghost Field on Session Create**: `create` session with extra `{ isAdmin: true }`.
5. **Path ID Poisoning**: `create` session with `sessionId` containing invalid characters or `> 128` chars (`'../bad'`).
6. **Non-Member Subcollection Read**: `getDocs(collection(db, 'sessions', 's1', 'participants'))` by user not in `s1.memberIds`.
7. **Sneaky Multi-UID Join**: `update` session `memberIds` adding `['attacker_uid', 'stranger_uid']` via join action.
8. **Host Kick via Join Action**: `update` session `memberIds` removing `hostId` while claiming join action.
9. **Terminal State Mutation**: `update` session or add vote when `session.status == 'concluida'`.
10. **Vote Spoofing**: `create` or `update` vote with `userId: 'other_uid'`.
11. **Client-Forged Timestamp**: `create` session with `createdAt: '2020-01-01T00:00:00Z'` instead of `request.time`.
12. **PII User Profile Blanket Read**: `getDoc(doc(db, 'users', 'victim_uid'))` by `'attacker_uid'`.
