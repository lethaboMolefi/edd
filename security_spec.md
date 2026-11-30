# DingDong — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: `users/{userId}` documents contain user email and POPIA consent timestamps; only the authenticated owner (`uid == userId`) or platform admin can read or write them.
2. **Workspace Isolation (Master Gate)**: Every subcollection under `workspaces/{workspaceId}` derives authority from membership in the parent workspace document and the caller's role document in `workspaces/{workspaceId}/members/{uid}`.
3. **Zero Token Exposure**: `workspaces/{workspaceId}/oauthSecrets/{accountId}` denies ALL client reads and writes unconditionally (`allow read, write: if false`).
4. **Server-Authoritative Job Statuses**: `workspaces/{workspaceId}/posts/{postId}/jobs/{jobId}` forbids ALL client writes (`create`, `update`, `delete`); only server-side Cloud Functions / backend workers mutate job statuses.
5. **Role Hierarchy (RBAC)**:
   - `owner`: Full workspace administration, billing/plan, team management, connections, media, posts.
   - `admin`: Manage business profile, team (except owner), connections, media, posts.
   - `editor`: Upload media, create/edit/schedule posts, mark notifications read. Cannot manage team or delete workspace.
   - `viewer`: Strictly read-only across workspace collections.
6. **Temporal & Immutability Integrity**: `createdAt` and `ownerId`/`workspaceId` are immutable once created and verified against `request.time` on creation/update.
7. **Append-Only Audit Log**: Audit entries cannot be updated or deleted by any client.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Cross-User PII Read**: Authenticated user B reads `/users/userA`.
2. **Token Exfiltration**: Workspace owner reads `/workspaces/ws1/oauthSecrets/acc1`.
3. **Client Job Status Tampering**: Workspace editor writes `status: "published"` to `/workspaces/ws1/posts/p1/jobs/j1`.
4. **Role Self-Escalation**: Viewer updates `/workspaces/ws1/members/viewerUid` changing `role` to `"owner"`.
5. **Viewer Write Attempt**: Viewer creates a post at `/workspaces/ws1/posts/p2`.
6. **Shadow Field Injection**: Owner updates `/workspaces/ws1` injecting undeclared key `isEnterpriseBypass: true`.
7. **ID Poisoning**: Owner creates `/workspaces/ws1/posts/<300-char-invalid-id$!>` violating `isValidId`.
8. **Audit Log Tampering**: Owner attempts to `update` or `delete` `/workspaces/ws1/auditLog/log1`.
9. **Spoofed Actor UID**: Editor creates a post with `createdBy: "otherUserUid"`.
10. **Forged Timestamp**: Editor creates a media item with client-backdated `createdAt` instead of `request.time`.
11. **Unverified Admin Email Spoof**: User with `email: "pegphina1@gmail.com"` and `email_verified: false` tries to access another workspace.
12. **Unbounded Array / Denial-of-Wallet**: Owner writes 30 UIDs into `memberIds` (exceeds max 25) or a 10,000-char `mainCaption` (exceeds max 5,000).
