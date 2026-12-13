# iTermux IDE Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. A `UserWorkspace` document at `/users/{userId}` can only be read, created, or updated by the verified authenticated user whose `request.auth.uid == userId` and `data.ownerId == request.auth.uid`.
2. A `WorkspaceFile` document at `/users/{userId}/files/{fileId}` cannot exist without its parent `/users/{userId}` workspace belonging to the same verified user (`Master Gate`).
3. No user can list `/users` or read/list/write another user's `/users/{otherId}/files`.
4. `ownerId` and `createdAt` are immutable once created; `createdAt` and `updatedAt` must match `request.time`.
5. All string fields enforce strict `.size()` bounds (`path <= 240`, `name <= 80`, `content <= 65536`, `id <= 128` matching `^[a-zA-Z0-9_\\-]+$`).
6. Extra/shadow fields are rejected via `keys().hasAll(...)` + `keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated read/write**: `request.auth == null` reading `/users/u1/files/f1` -> `PERMISSION_DENIED`.
2. **Unverified email write**: `request.auth.token.email_verified == false` creating `/users/u1` -> `PERMISSION_DENIED`.
3. **Identity spoofing on create**: User `u1` creating `/users/u1` with `ownerId: "u2"` -> `PERMISSION_DENIED`.
4. **Cross-user access**: User `u2` reading or listing `/users/u1/files` -> `PERMISSION_DENIED`.
5. **Shadow field injection on create**: Creating `/users/u1` with extra `isAdmin: true` -> `PERMISSION_DENIED`.
6. **Shadow field injection on update**: Updating `/users/u1/files/f1` with extra `verified: true` -> `PERMISSION_DENIED`.
7. **ID poisoning**: Creating `/users/u1/files/../../evil` or 200-char ID -> `PERMISSION_DENIED`.
8. **Immutable ownerId tampering**: Updating `ownerId` on `/users/u1/files/f1` -> `PERMISSION_DENIED`.
9. **Immutable createdAt tampering**: Updating `createdAt` on `/users/u1` -> `PERMISSION_DENIED`.
10. **Client-forged timestamp**: Creating `/users/u1/files/f1` with a past timestamp instead of `request.time` -> `PERMISSION_DENIED`.
11. **Oversized content exhaustion**: Creating `/users/u1/files/f1` with `content.size() > 65536` -> `PERMISSION_DENIED`.
12. **Orphaned subcollection write**: Creating `/users/u1/files/f1` when parent `/users/u1` does not exist -> `PERMISSION_DENIED`.
