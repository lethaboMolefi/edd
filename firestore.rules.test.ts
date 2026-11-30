/**
 * DingDong — Firestore Security Rules Adversarial Test Suite (Phase 0 TDD)
 *
 * Run against the Firebase Emulator Suite once installed locally:
 *   firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
 *
 * Documents all 12 "Dirty Dozen" payloads that MUST return PERMISSION_DENIED.
 */

export interface AdversarialCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actor: { uid: string; email: string; email_verified: boolean; role?: string };
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: AdversarialCase[] = [
  {
    id: 1,
    name: 'Cross-User PII Read',
    operation: 'get',
    path: '/users/userA',
    actor: { uid: 'userB', email: 'b@example.co.za', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'OAuth Token Exfiltration',
    operation: 'get',
    path: '/workspaces/ws_salon_1/oauthSecrets/acc_ig_1',
    actor: { uid: 'owner1', email: 'owner@salon.co.za', email_verified: true, role: 'owner' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Client Job Status Tampering',
    operation: 'update',
    path: '/workspaces/ws_salon_1/posts/post_1/jobs/job_1',
    actor: { uid: 'editor1', email: 'editor@salon.co.za', email_verified: true, role: 'editor' },
    payload: { status: 'published', platformPostUrl: 'https://evil.example/fake' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Self Role Escalation',
    operation: 'update',
    path: '/workspaces/ws_salon_1/members/viewer1',
    actor: { uid: 'viewer1', email: 'viewer@salon.co.za', email_verified: true, role: 'viewer' },
    payload: { role: 'owner' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Viewer Unauthorized Post Creation',
    operation: 'create',
    path: '/workspaces/ws_salon_1/posts/post_unauth',
    actor: { uid: 'viewer1', email: 'viewer@salon.co.za', email_verified: true, role: 'viewer' },
    payload: { id: 'post_unauth', mainCaption: 'Should fail' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow Field Injection on Workspace',
    operation: 'update',
    path: '/workspaces/ws_salon_1',
    actor: { uid: 'owner1', email: 'owner@salon.co.za', email_verified: true, role: 'owner' },
    payload: { isEnterpriseBypass: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Document ID Poisoning',
    operation: 'create',
    path: '/workspaces/ws_salon_1/posts/' + 'bad$id!'.repeat(30),
    actor: { uid: 'owner1', email: 'owner@salon.co.za', email_verified: true, role: 'owner' },
    payload: { mainCaption: 'Invalid ID' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Audit Log Deletion / Tampering',
    operation: 'delete',
    path: '/workspaces/ws_salon_1/auditLog/log_1',
    actor: { uid: 'owner1', email: 'owner@salon.co.za', email_verified: true, role: 'owner' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Spoofed Creator UID on Post',
    operation: 'create',
    path: '/workspaces/ws_salon_1/posts/post_spoof',
    actor: { uid: 'editor1', email: 'editor@salon.co.za', email_verified: true, role: 'editor' },
    payload: { createdBy: 'owner1', mainCaption: 'Impersonating owner' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Backdated Client Timestamp',
    operation: 'create',
    path: '/workspaces/ws_salon_1/media/media_backdate',
    actor: { uid: 'editor1', email: 'editor@salon.co.za', email_verified: true, role: 'editor' },
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unverified Admin Email Spoof',
    operation: 'get',
    path: '/workspaces/ws_other',
    actor: { uid: 'attacker', email: 'pegphina1@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Caption Length / Array Exhaustion',
    operation: 'create',
    path: '/workspaces/ws_salon_1/posts/post_huge',
    actor: { uid: 'owner1', email: 'owner@salon.co.za', email_verified: true, role: 'owner' },
    payload: { mainCaption: 'A'.repeat(6000) },
    expected: 'PERMISSION_DENIED',
  },
];
