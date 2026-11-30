/**
 * DingDong — Core Platform Context
 *
 * Manages:
 * - Firebase Auth (Google Sign-In + Email/Password UI) + One-Click Demo Workspace mode
 * - Real-time Cloud Firestore persistence when signed in (with handleFirestoreError)
 * - Live server-side Publishing Engine job polling (/api/publish/jobs)
 * - Multi-workspace switching & creation, RBAC roles, Plan entitlements, POPIA export/delete
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { checkEntitlement, type EntitlementCounts } from '../../shared/entitlements.ts';
import type {
  AuditLogEntry,
  BusinessProfile,
  ConnectedAccount,
  EntitlementCheckResult,
  EntitlementFeature,
  MediaItem,
  MemberRole,
  NotificationItem,
  PlanId,
  PostDraft,
  PostOverallStatus,
  PostRecord,
  PublishJob,
  UserProfile,
  Workspace,
  WorkspaceMember,
} from '../../shared/types.ts';
import { ToastStack, type ToastMessage } from '../components/ui.tsx';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase/firebase.ts';
import { createDemoSeed, DEMO_IMAGES } from '../services/demoSeed.ts';
import { billingProvider, emailProvider } from '../services/providers.ts';

function toIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

function deriveOverallPostStatus(post: PostRecord, jobsForPost: PublishJob[]): PostOverallStatus {
  if (jobsForPost.length === 0) return post.status;
  if (jobsForPost.every((j) => j.status === 'draft')) return 'draft';
  if (jobsForPost.every((j) => j.status === 'cancelled')) return 'cancelled';
  if (jobsForPost.some((j) => j.status === 'uploading' || j.status === 'processing' || j.status === 'queued')) {
    return 'publishing';
  }
  if (jobsForPost.every((j) => j.status === 'scheduled')) return 'scheduled';
  if (jobsForPost.every((j) => j.status === 'published')) return 'published';
  if (jobsForPost.every((j) => j.status === 'failed')) return 'failed';
  if (jobsForPost.some((j) => j.status === 'failed') && jobsForPost.some((j) => j.status === 'published')) {
    return 'partial_failure';
  }
  return post.status;
}

export interface AppContextValue {
  authReady: boolean;
  isDemoMode: boolean;
  user: UserProfile | null;
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  currentRole: MemberRole;
  canEdit: boolean;
  canManageWorkspace: boolean;
  members: WorkspaceMember[];
  accounts: ConnectedAccount[];
  media: MediaItem[];
  posts: PostRecord[];
  jobs: PublishJob[];
  notifications: NotificationItem[];
  unreadNotificationCount: number;
  auditLog: AuditLogEntry[];
  loadingWorkspace: boolean;

  // Auth actions
  enterDemoMode: () => Promise<void>;
  signInWithGoogle: (popiaAccepted: boolean) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string, popiaAccepted: boolean) => Promise<void>;
  signOut: () => Promise<void>;

  // Core workspace & onboarding actions
  switchWorkspace: (workspaceId: string) => void;
  createWorkspace: (profile: BusinessProfile) => Promise<Workspace>;
  updateBusinessProfile: (patch: Partial<BusinessProfile>) => Promise<void>;
  completeOnboarding: () => Promise<void>;
  dismissOnboardingChecklist: () => Promise<void>;
  toggleComingSoonInterest: (moduleId: string) => Promise<void>;
  checkWorkspaceEntitlement: (
    feature: EntitlementFeature,
    extra?: EntitlementCounts
  ) => EntitlementCheckResult;
  incrementAiUsage: () => Promise<void>;

  // Team & billing
  inviteMember: (name: string, email: string, role: Exclude<MemberRole, 'owner'>) => Promise<void>;
  updateMemberRole: (userId: string, role: Exclude<MemberRole, 'owner'>) => Promise<void>;
  removeMember: (userId: string) => Promise<void>;
  changePlan: (planId: PlanId) => Promise<void>;

  // Social accounts
  saveConnectedAccounts: (
    newAccounts: Omit<ConnectedAccount, 'ownerId' | 'memberIds' | 'createdAt' | 'updatedAt'>[]
  ) => Promise<void>;
  refreshAccount: (account: ConnectedAccount) => Promise<void>;
  disconnectAccount: (account: ConnectedAccount) => Promise<void>;

  // Media
  addMediaItem: (
    item: Omit<MediaItem, 'id' | 'workspaceId' | 'ownerId' | 'memberIds' | 'uploadedBy' | 'createdAt' | 'updatedAt'>
  ) => Promise<MediaItem>;
  deleteMediaItem: (mediaId: string) => Promise<void>;

  // Posts & publishing
  submitPost: (draft: PostDraft, existingPostId?: string) => Promise<PostRecord>;
  retryPublishJob: (jobId: string) => Promise<void>;
  cancelScheduledPost: (postId: string) => Promise<void>;
  reschedulePost: (postId: string, newScheduledAtIso: string) => Promise<void>;
  deletePost: (postId: string) => Promise<void>;

  // Notifications & POPIA
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  exportWorkspaceDataPopia: () => Promise<void>;
  deleteAccountPopia: () => Promise<void>;

  // UI feedback
  showToast: (title: string, tone?: ToastMessage['tone'], description?: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([]);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [rawPosts, setRawPosts] = useState<PostRecord[]>([]);
  const [jobs, setJobs] = useState<PublishJob[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const seenServerNotifIds = useRef(new Set<string>());

  const showToast = useCallback(
    (title: string, tone: ToastMessage['tone'] = 'info', description?: string) => {
      const id = makeId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, title, tone, description }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null,
    [workspaces, activeWorkspaceId]
  );

  // Sync brand color CSS variable to the active workspace's chosen brand color
  useEffect(() => {
    const color = activeWorkspace?.businessProfile?.brandColor || '#15803D';
    document.documentElement.style.setProperty('--color-brand', color);
    document.documentElement.style.setProperty('--primary', color);
  }, [activeWorkspace?.businessProfile?.brandColor]);

  // Derive post statuses dynamically from live server jobs
  const posts = useMemo(() => {
    return rawPosts.map((post) => {
      const postJobs = jobs.filter((j) => j.postId === post.id);
      return {
        ...post,
        status: deriveOverallPostStatus(post, postJobs),
      };
    });
  }, [rawPosts, jobs]);

  const currentRole: MemberRole = useMemo(() => {
    if (!user || !activeWorkspace) return 'viewer';
    if (activeWorkspace.ownerId === user.uid) return 'owner';
    const m = members.find((mem) => mem.userId === user.uid);
    return m?.role ?? 'viewer';
  }, [user, activeWorkspace, members]);

  const canEdit = currentRole === 'owner' || currentRole === 'admin' || currentRole === 'editor';
  const canManageWorkspace = currentRole === 'owner' || currentRole === 'admin';

  // Helper to record audit entries cleanly
  const recordAudit = useCallback(
    async (action: AuditLogEntry['action'], summary: string, wsOverride?: Workspace) => {
      const ws = wsOverride ?? activeWorkspace;
      if (!ws || !user) return;
      const id = makeId('audit');
      const nowIso = new Date().toISOString();
      const entry: AuditLogEntry = {
        id,
        workspaceId: ws.id,
        ownerId: ws.ownerId,
        memberIds: ws.memberIds,
        actorUid: user.uid,
        actorName: user.displayName,
        action,
        summary,
        createdAt: nowIso,
      };

      if (isDemoMode) {
        setAuditLog((prev) => [entry, ...prev]);
      } else {
        const path = `workspaces/${ws.id}/auditLog/${id}`;
        try {
          await setDoc(doc(db, 'workspaces', ws.id, 'auditLog', id), {
            ...entry,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      }
    },
    [activeWorkspace, user, isDemoMode]
  );

  // Helper to push an in-app + mock email notification
  const pushNotification = useCallback(
    async (
      title: string,
      message: string,
      level: NotificationItem['level'],
      relatedPostId?: string,
      wsOverride?: Workspace
    ) => {
      const ws = wsOverride ?? activeWorkspace;
      if (!ws || !user) return;
      const id = makeId('notif');
      const item: NotificationItem = {
        id,
        workspaceId: ws.id,
        ownerId: ws.ownerId,
        memberIds: ws.memberIds,
        title,
        message,
        level,
        read: false,
        relatedPostId,
        createdAt: new Date().toISOString(),
      };

      if (isDemoMode) {
        setNotifications((prev) => [item, ...prev]);
      } else {
        const path = `workspaces/${ws.id}/notifications/${id}`;
        try {
          await setDoc(doc(db, 'workspaces', ws.id, 'notifications', id), {
            id: item.id,
            workspaceId: item.workspaceId,
            ownerId: item.ownerId,
            memberIds: item.memberIds,
            title: item.title,
            message: item.message,
            level: item.level,
            read: false,
            ...(relatedPostId ? { relatedPostId } : {}),
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      }

      if (level === 'error' || level === 'success') {
        void emailProvider.sendEmail({
          to: user.email,
          subject: `[DingDong] ${title}`,
          bodyText: message,
          workspaceId: ws.id,
        });
      }
    },
    [activeWorkspace, user, isDemoMode]
  );

  // ---------------------------------------------------------------------------
  // Firebase Auth Listener
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        if (!isDemoMode) {
          setUser(null);
          setWorkspaces([]);
          setActiveWorkspaceId(null);
        }
        setAuthReady(true);
        return;
      }

      setIsDemoMode(false);
      setLoadingWorkspace(true);

      // Load or bootstrap /users/{uid}
      const userPath = `users/${fbUser.uid}`;
      try {
        const snap = await getDoc(doc(db, 'users', fbUser.uid));
        if (snap.exists()) {
          const data = snap.data();
          setUser({
            uid: fbUser.uid,
            displayName: String(data.displayName || fbUser.displayName || 'Business Owner'),
            email: String(data.email || fbUser.email || ''),
            photoUrl: data.photoUrl ? String(data.photoUrl) : fbUser.photoURL || undefined,
            defaultWorkspaceId: data.defaultWorkspaceId
              ? String(data.defaultWorkspaceId)
              : undefined,
            popiaConsentAt: String(data.popiaConsentAt || new Date().toISOString()),
            onboardingCompleted: Boolean(data.onboardingCompleted),
            createdAt: toIso(data.createdAt),
            updatedAt: toIso(data.updatedAt),
          });
        } else {
          const nowIso = new Date().toISOString();
          const newProfile: UserProfile = {
            uid: fbUser.uid,
            displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Business Owner',
            email: fbUser.email || '',
            photoUrl: fbUser.photoURL || undefined,
            popiaConsentAt: nowIso,
            onboardingCompleted: false,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          await setDoc(doc(db, 'users', fbUser.uid), {
            uid: newProfile.uid,
            displayName: newProfile.displayName,
            email: newProfile.email,
            ...(newProfile.photoUrl ? { photoUrl: newProfile.photoUrl } : {}),
            popiaConsentAt: newProfile.popiaConsentAt,
            onboardingCompleted: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setUser(newProfile);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, userPath);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, [isDemoMode]);

  // ---------------------------------------------------------------------------
  // Firestore Workspace & Subcollection Listeners (when signed in to Firebase)
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (isDemoMode || !firebaseUser) return;

    const wsQuery = query(
      collection(db, 'workspaces'),
      where('memberIds', 'array-contains', firebaseUser.uid)
    );

    const unsub = onSnapshot(
      wsQuery,
      (snap) => {
        const list: Workspace[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId),
            memberIds: Array.isArray(data.memberIds) ? data.memberIds : [String(data.ownerId)],
            businessProfile: data.businessProfile as BusinessProfile,
            planId: (data.planId as PlanId) || 'free',
            timezone: String(data.timezone || 'Africa/Johannesburg'),
            currency: String(data.currency || 'ZAR'),
            usage: (data.usage as Workspace['usage']) || {
              postsThisMonth: 0,
              aiGenerationsThisMonth: 0,
              storageUsedBytes: 0,
            },
            onboardingChecklist: (data.onboardingChecklist as Workspace['onboardingChecklist']) || {
              businessProfileComplete: true,
              firstAccountConnected: false,
              firstPostCreated: false,
              dismissed: false,
            },
            comingSoonInterests: Array.isArray(data.comingSoonInterests)
              ? data.comingSoonInterests
              : [],
            createdAt: toIso(data.createdAt),
            updatedAt: toIso(data.updatedAt),
          };
        });
        setWorkspaces(list);
        setActiveWorkspaceId((curr) =>
          curr && list.some((w) => w.id === curr) ? curr : list[0]?.id ?? null
        );
        setLoadingWorkspace(false);
      },
      (err) => {
        setLoadingWorkspace(false);
        handleFirestoreError(err, OperationType.LIST, 'workspaces');
      }
    );

    return () => unsub();
  }, [isDemoMode, firebaseUser]);

  // Subscribe to subcollections for the active Firestore workspace
  useEffect(() => {
    if (isDemoMode || !firebaseUser || !activeWorkspaceId) return;

    const uid = firebaseUser.uid;
    const subQuery = (sub: string) =>
      query(
        collection(db, 'workspaces', activeWorkspaceId, sub),
        where('memberIds', 'array-contains', uid)
      );

    const unsubMembers = onSnapshot(
      subQuery('members'),
      (snap) => {
        setMembers(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              userId: String(x.userId),
              workspaceId: String(x.workspaceId),
              ownerId: String(x.ownerId),
              memberIds: x.memberIds || [],
              displayName: String(x.displayName),
              email: String(x.email),
              role: x.role as MemberRole,
              createdAt: toIso(x.createdAt),
              updatedAt: toIso(x.updatedAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `workspaces/${activeWorkspaceId}/members`)
    );

    const unsubAccounts = onSnapshot(
      subQuery('connectedAccounts'),
      (snap) => {
        setAccounts(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              workspaceId: String(x.workspaceId),
              ownerId: String(x.ownerId),
              memberIds: x.memberIds || [],
              platform: x.platform,
              externalAccountId: String(x.externalAccountId),
              accountName: String(x.accountName),
              handle: x.handle,
              accountType: String(x.accountType || x.platform),
              avatarUrl: x.avatarUrl,
              health: x.health,
              connectedAt: String(x.connectedAt),
              expiresAt: x.expiresAt,
              creatorPrivacyOptions: x.creatorPrivacyOptions,
              createdAt: toIso(x.createdAt),
              updatedAt: toIso(x.updatedAt),
            };
          })
        );
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `workspaces/${activeWorkspaceId}/connectedAccounts`
        )
    );

    const unsubMedia = onSnapshot(
      subQuery('media'),
      (snap) => {
        setMedia(
          snap.docs
            .map((d) => {
              const x = d.data();
              return {
                id: d.id,
                workspaceId: String(x.workspaceId),
                ownerId: String(x.ownerId),
                memberIds: x.memberIds || [],
                title: String(x.title),
                fileName: String(x.fileName),
                storagePath: String(x.storagePath),
                mimeType: String(x.mimeType),
                fileSizeBytes: Number(x.fileSizeBytes),
                durationSec: Number(x.durationSec),
                width: Number(x.width),
                height: Number(x.height),
                aspectRatio: String(x.aspectRatio),
                thumbnailUrl: x.thumbnailUrl,
                uploadedBy: String(x.uploadedBy),
                createdAt: toIso(x.createdAt),
                updatedAt: toIso(x.updatedAt),
              };
            })
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `workspaces/${activeWorkspaceId}/media`)
    );

    const unsubPosts = onSnapshot(
      subQuery('posts'),
      (snap) => {
        setRawPosts(
          snap.docs
            .map((d) => {
              const x = d.data();
              return {
                id: d.id,
                workspaceId: String(x.workspaceId),
                ownerId: String(x.ownerId),
                memberIds: x.memberIds || [],
                mediaId: String(x.mediaId),
                mediaTitle: x.mediaTitle,
                mediaThumbnailUrl: x.mediaThumbnailUrl,
                mainCaption: String(x.mainCaption || ''),
                destinationAccountIds: Array.isArray(x.destinationAccountIds)
                  ? x.destinationAccountIds
                  : [],
                overrides: x.overrides || {},
                mode: x.mode,
                status: x.status,
                scheduledAt: x.scheduledAt,
                timezone: String(x.timezone || 'Africa/Johannesburg'),
                createdBy: String(x.createdBy),
                createdAt: toIso(x.createdAt),
                updatedAt: toIso(x.updatedAt),
              };
            })
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `workspaces/${activeWorkspaceId}/posts`)
    );

    const unsubNotifs = onSnapshot(
      subQuery('notifications'),
      (snap) => {
        setNotifications(
          snap.docs
            .map((d) => {
              const x = d.data();
              return {
                id: d.id,
                workspaceId: String(x.workspaceId),
                ownerId: String(x.ownerId),
                memberIds: x.memberIds || [],
                title: String(x.title),
                message: String(x.message),
                level: x.level,
                read: Boolean(x.read),
                relatedPostId: x.relatedPostId,
                createdAt: toIso(x.createdAt),
              };
            })
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      },
      (err) =>
        handleFirestoreError(err, OperationType.LIST, `workspaces/${activeWorkspaceId}/notifications`)
    );

    const unsubAudit = onSnapshot(
      subQuery('auditLog'),
      (snap) => {
        setAuditLog(
          snap.docs
            .map((d) => {
              const x = d.data();
              return {
                id: d.id,
                workspaceId: String(x.workspaceId),
                ownerId: String(x.ownerId),
                memberIds: x.memberIds || [],
                actorUid: String(x.actorUid),
                actorName: String(x.actorName),
                action: x.action,
                summary: String(x.summary),
                createdAt: toIso(x.createdAt),
              };
            })
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      },
      (err) =>
        handleFirestoreError(err, OperationType.LIST, `workspaces/${activeWorkspaceId}/auditLog`)
    );

    return () => {
      unsubMembers();
      unsubAccounts();
      unsubMedia();
      unsubPosts();
      unsubNotifs();
      unsubAudit();
    };
  }, [isDemoMode, firebaseUser, activeWorkspaceId]);

  // ---------------------------------------------------------------------------
  // Live Server-Side Publishing Job Poller
  // ---------------------------------------------------------------------------
  const hasActiveJobs = useMemo(
    () => jobs.some((j) => j.status === 'queued' || j.status === 'uploading' || j.status === 'processing'),
    [jobs]
  );

  const pollServerJobs = useCallback(async (wsId: string) => {
    try {
      const resp = await fetch(`/api/publish/jobs?workspaceId=${encodeURIComponent(wsId)}`);
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        jobs: PublishJob[];
        notifications: NotificationItem[];
      };
      if (Array.isArray(data.jobs)) {
        setJobs(data.jobs);
      }
      if (Array.isArray(data.notifications)) {
        const fresh = data.notifications.filter((n) => !seenServerNotifIds.current.has(n.id));
        if (fresh.length > 0) {
          for (const n of fresh) {
            seenServerNotifIds.current.add(n.id);
            showToast(n.title, n.level === 'error' ? 'error' : n.level === 'success' ? 'success' : 'info', n.message);
          }
          setNotifications((prev) => {
            const existingIds = new Set(prev.map((p) => p.id));
            return [...fresh.filter((f) => !existingIds.has(f.id)), ...prev];
          });
        }
      }
    } catch {
      // ignore transient network glitches while polling
    }
  }, [showToast]);

  useEffect(() => {
    if (!activeWorkspace?.id) return;
    void pollServerJobs(activeWorkspace.id);
    const intervalMs = hasActiveJobs ? 1500 : 12000;
    const handle = setInterval(() => {
      void pollServerJobs(activeWorkspace.id);
    }, intervalMs);
    return () => clearInterval(handle);
  }, [activeWorkspace?.id, hasActiveJobs, pollServerJobs]);

  // ---------------------------------------------------------------------------
  // Auth Actions
  // ---------------------------------------------------------------------------
  const enterDemoMode = useCallback(async () => {
    const seed = createDemoSeed();
    setIsDemoMode(true);
    setUser(seed.user);
    setWorkspaces(seed.workspaces);
    setActiveWorkspaceId(seed.workspaces[0].id);
    setMembers(seed.members);
    setAccounts(seed.accounts);
    setMedia(seed.media);
    setRawPosts(seed.posts);
    setJobs(seed.jobs);
    setNotifications(seed.notifications);
    setAuditLog(seed.auditLog);
    setAuthReady(true);

    // Seed initial demo jobs into server PublishingEngine so Retry/Cancel/Reschedule work live
    try {
      await fetch('/api/publish/seed-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobs: seed.jobs }),
      });
    } catch {
      // ignore
    }

    showToast(
      'Demo workspace ready',
      'success',
      'Exploring Jozi Crown Hair & Beauty Studio (Johannesburg).'
    );
  }, [showToast]);

  const signInWithGoogle = useCallback(
    async (popiaAccepted: boolean) => {
      if (!popiaAccepted) {
        throw new Error('Please tick the POPIA privacy notice box before signing in.');
      }
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in with Google', 'success');
    },
    [showToast]
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      try {
        await signInWithEmailAndPassword(auth, email, password);
        showToast('Signed in', 'success');
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('operation-not-allowed')) {
          throw new Error(
            'Email/Password sign-in is not enabled in Firebase Console yet. Use Google Sign-In or Try Demo Workspace, or enable Email/Password under Firebase Console → Authentication → Sign-in method.'
          );
        }
        throw err;
      }
    },
    [showToast]
  );

  const signUpWithEmail = useCallback(
    async (name: string, email: string, password: string, popiaAccepted: boolean) => {
      if (!popiaAccepted) {
        throw new Error('Please accept the POPIA privacy notice and terms to create an account.');
      }
      try {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(cred.user, { displayName: name });
        showToast('Account created', 'success');
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('operation-not-allowed')) {
          throw new Error(
            'Email/Password sign-up requires enabling Email/Password in Firebase Console → Authentication → Sign-in method. You can sign in immediately with Google or Try Demo Workspace.'
          );
        }
        throw err;
      }
    },
    [showToast]
  );

  const signOut = useCallback(async () => {
    if (!isDemoMode && auth.currentUser) {
      await firebaseSignOut(auth);
    }
    setIsDemoMode(false);
    setUser(null);
    setWorkspaces([]);
    setActiveWorkspaceId(null);
    setMembers([]);
    setAccounts([]);
    setMedia([]);
    setRawPosts([]);
    setJobs([]);
    setNotifications([]);
    setAuditLog([]);
    showToast('Signed out', 'info');
  }, [isDemoMode, showToast]);

  // ---------------------------------------------------------------------------
  // Workspace & Onboarding Actions
  // ---------------------------------------------------------------------------
  const switchWorkspace = useCallback((workspaceId: string) => {
    setActiveWorkspaceId(workspaceId);
  }, []);

  const createWorkspace = useCallback(
    async (profile: BusinessProfile): Promise<Workspace> => {
      if (!user) throw new Error('Please sign in first.');
      const wsId = makeId('ws');
      const nowIso = new Date().toISOString();
      const newWs: Workspace = {
        id: wsId,
        ownerId: user.uid,
        memberIds: [user.uid],
        businessProfile: {
          ...profile,
          brandColor: profile.brandColor || '#15803D',
        },
        planId: 'free',
        timezone: 'Africa/Johannesburg',
        currency: 'ZAR',
        usage: {
          postsThisMonth: 0,
          aiGenerationsThisMonth: 0,
          storageUsedBytes: 0,
        },
        onboardingChecklist: {
          businessProfileComplete: true,
          firstAccountConnected: false,
          firstPostCreated: false,
          dismissed: false,
        },
        comingSoonInterests: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const ownerMember: WorkspaceMember = {
        userId: user.uid,
        workspaceId: wsId,
        ownerId: user.uid,
        memberIds: [user.uid],
        displayName: user.displayName,
        email: user.email,
        role: 'owner',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      if (isDemoMode) {
        setWorkspaces((prev) => [...prev, newWs]);
        setActiveWorkspaceId(wsId);
        setMembers([ownerMember]);
        setAccounts([]);
        setMedia([]);
        setRawPosts([]);
        setJobs([]);
      } else {
        const wsPath = `workspaces/${wsId}`;
        try {
          await setDoc(doc(db, 'workspaces', wsId), {
            ...newWs,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await setDoc(doc(db, 'workspaces', wsId, 'members', user.uid), {
            ...ownerMember,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(db, 'users', user.uid), {
            defaultWorkspaceId: wsId,
            updatedAt: serverTimestamp(),
          });
          setActiveWorkspaceId(wsId);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, wsPath);
        }
      }

      await recordAudit('workspace.created', `Created workspace "${profile.name}".`, newWs);
      showToast(`Workspace "${profile.name}" created`, 'success');
      return newWs;
    },
    [user, isDemoMode, recordAudit, showToast]
  );

  const updateBusinessProfile = useCallback(
    async (patch: Partial<BusinessProfile>) => {
      if (!activeWorkspace) return;
      const merged: BusinessProfile = {
        ...activeWorkspace.businessProfile,
        ...patch,
      };

      if (isDemoMode) {
        setWorkspaces((prev) =>
          prev.map((w) =>
            w.id === activeWorkspace.id
              ? {
                  ...w,
                  businessProfile: merged,
                  onboardingChecklist: { ...w.onboardingChecklist, businessProfileComplete: true },
                  updatedAt: new Date().toISOString(),
                }
              : w
          )
        );
      } else {
        const path = `workspaces/${activeWorkspace.id}`;
        try {
          await updateDoc(doc(db, 'workspaces', activeWorkspace.id), {
            businessProfile: merged,
            onboardingChecklist: {
              ...activeWorkspace.onboardingChecklist,
              businessProfileComplete: true,
            },
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }

      await recordAudit('profile.updated', `Updated Business Profile for "${merged.name}".`);
      showToast('Business profile saved', 'success');
    },
    [activeWorkspace, isDemoMode, recordAudit, showToast]
  );

  const completeOnboarding = useCallback(async () => {
    if (!user) return;
    if (isDemoMode) {
      setUser((prev) => (prev ? { ...prev, onboardingCompleted: true } : prev));
    } else {
      const path = `users/${user.uid}`;
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          onboardingCompleted: true,
          updatedAt: serverTimestamp(),
        });
        setUser((prev) => (prev ? { ...prev, onboardingCompleted: true } : prev));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    }
  }, [user, isDemoMode]);

  const dismissOnboardingChecklist = useCallback(async () => {
    if (!activeWorkspace) return;
    const nextChecklist = { ...activeWorkspace.onboardingChecklist, dismissed: true };
    if (isDemoMode) {
      setWorkspaces((prev) =>
        prev.map((w) =>
          w.id === activeWorkspace.id ? { ...w, onboardingChecklist: nextChecklist } : w
        )
      );
    } else {
      const path = `workspaces/${activeWorkspace.id}`;
      try {
        await updateDoc(doc(db, 'workspaces', activeWorkspace.id), {
          onboardingChecklist: nextChecklist,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    }
  }, [activeWorkspace, isDemoMode]);

  const toggleComingSoonInterest = useCallback(
    async (moduleId: string) => {
      if (!activeWorkspace) return;
      const exists = activeWorkspace.comingSoonInterests.includes(moduleId);
      const next = exists
        ? activeWorkspace.comingSoonInterests.filter((id) => id !== moduleId)
        : [...activeWorkspace.comingSoonInterests, moduleId].slice(0, 10);

      if (isDemoMode) {
        setWorkspaces((prev) =>
          prev.map((w) =>
            w.id === activeWorkspace.id ? { ...w, comingSoonInterests: next } : w
          )
        );
      } else {
        const path = `workspaces/${activeWorkspace.id}`;
        try {
          await updateDoc(doc(db, 'workspaces', activeWorkspace.id), {
            comingSoonInterests: next,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }

      showToast(
        exists ? 'Notification removed' : "You're on the early-access list",
        'info',
        exists ? undefined : "We'll notify you as soon as this module launches."
      );
    },
    [activeWorkspace, isDemoMode, showToast]
  );

  const checkWorkspaceEntitlement = useCallback(
    (feature: EntitlementFeature, extra: EntitlementCounts = {}): EntitlementCheckResult => {
      if (!activeWorkspace) {
        return {
          allowed: false,
          feature,
          current: 0,
          limit: 0,
          planId: 'free',
          reason: 'Create a workspace first.',
        };
      }
      return checkEntitlement(activeWorkspace, feature, {
        connectedAccountsCount: accounts.length,
        teamMembersCount: members.length,
        ...extra,
      });
    },
    [activeWorkspace, accounts.length, members.length]
  );

  const incrementAiUsage = useCallback(async () => {
    if (!activeWorkspace) return;
    const nextUsage = {
      ...activeWorkspace.usage,
      aiGenerationsThisMonth: (activeWorkspace.usage.aiGenerationsThisMonth ?? 0) + 1,
    };
    if (isDemoMode) {
      setWorkspaces((prev) =>
        prev.map((w) => (w.id === activeWorkspace.id ? { ...w, usage: nextUsage } : w))
      );
    } else {
      const path = `workspaces/${activeWorkspace.id}`;
      try {
        await updateDoc(doc(db, 'workspaces', activeWorkspace.id), {
          usage: nextUsage,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    }
  }, [activeWorkspace, isDemoMode]);

  // ---------------------------------------------------------------------------
  // Team & Billing
  // ---------------------------------------------------------------------------
  const inviteMember = useCallback(
    async (name: string, email: string, role: Exclude<MemberRole, 'owner'>) => {
      if (!activeWorkspace) return;
      const ent = checkWorkspaceEntitlement('team_member');
      if (!ent.allowed) throw new Error(ent.reason);

      const newUid = makeId('mem');
      const nowIso = new Date().toISOString();
      const nextMemberIds = [...activeWorkspace.memberIds, newUid].slice(0, 25);
      const member: WorkspaceMember = {
        userId: newUid,
        workspaceId: activeWorkspace.id,
        ownerId: activeWorkspace.ownerId,
        memberIds: nextMemberIds,
        displayName: name.trim(),
        email: email.trim().toLowerCase(),
        role,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      if (isDemoMode) {
        setMembers((prev) => [...prev, member]);
        setWorkspaces((prev) =>
          prev.map((w) =>
            w.id === activeWorkspace.id ? { ...w, memberIds: nextMemberIds } : w
          )
        );
      } else {
        const path = `workspaces/${activeWorkspace.id}/members/${newUid}`;
        try {
          await setDoc(doc(db, 'workspaces', activeWorkspace.id, 'members', newUid), {
            ...member,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(db, 'workspaces', activeWorkspace.id), {
            memberIds: nextMemberIds,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      }

      await recordAudit('member.added', `Added ${name} (${email}) as ${role}.`);
      showToast(`${name} added as ${role}`, 'success');
    },
    [activeWorkspace, checkWorkspaceEntitlement, isDemoMode, recordAudit, showToast]
  );

  const updateMemberRole = useCallback(
    async (userId: string, role: Exclude<MemberRole, 'owner'>) => {
      if (!activeWorkspace) return;
      const target = members.find((m) => m.userId === userId);
      if (!target || target.role === 'owner') return;

      if (isDemoMode) {
        setMembers((prev) =>
          prev.map((m) => (m.userId === userId ? { ...m, role } : m))
        );
      } else {
        const path = `workspaces/${activeWorkspace.id}/members/${userId}`;
        try {
          await updateDoc(doc(db, 'workspaces', activeWorkspace.id, 'members', userId), {
            role,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }

      await recordAudit('member.role_changed', `Changed ${target.displayName}’s role to ${role}.`);
      showToast(`Role updated to ${role}`, 'success');
    },
    [activeWorkspace, members, isDemoMode, recordAudit, showToast]
  );

  const removeMember = useCallback(
    async (userId: string) => {
      if (!activeWorkspace) return;
      const target = members.find((m) => m.userId === userId);
      if (!target || target.role === 'owner') return;
      const nextMemberIds = activeWorkspace.memberIds.filter((id) => id !== userId);

      if (isDemoMode) {
        setMembers((prev) => prev.filter((m) => m.userId !== userId));
        setWorkspaces((prev) =>
          prev.map((w) =>
            w.id === activeWorkspace.id ? { ...w, memberIds: nextMemberIds } : w
          )
        );
      } else {
        const path = `workspaces/${activeWorkspace.id}/members/${userId}`;
        try {
          await deleteDoc(doc(db, 'workspaces', activeWorkspace.id, 'members', userId));
          await updateDoc(doc(db, 'workspaces', activeWorkspace.id), {
            memberIds: nextMemberIds,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      }

      showToast(`Removed ${target.displayName}`, 'info');
    },
    [activeWorkspace, members, isDemoMode, showToast]
  );

  const changePlan = useCallback(
    async (planId: PlanId) => {
      if (!activeWorkspace) return;
      const res = await billingProvider.changePlan(activeWorkspace.id, planId);
      if (isDemoMode) {
        setWorkspaces((prev) =>
          prev.map((w) => (w.id === activeWorkspace.id ? { ...w, planId } : w))
        );
      } else {
        const path = `workspaces/${activeWorkspace.id}`;
        try {
          await updateDoc(doc(db, 'workspaces', activeWorkspace.id), {
            planId,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }
      await recordAudit('plan.changed', `Changed workspace plan to ${planId.toUpperCase()}.`);
      showToast('Plan updated', 'success', res.message);
    },
    [activeWorkspace, isDemoMode, recordAudit, showToast]
  );

  // ---------------------------------------------------------------------------
  // Connected Social Accounts
  // ---------------------------------------------------------------------------
  const saveConnectedAccounts = useCallback(
    async (
      incomingAccounts: Omit<
        ConnectedAccount,
        'ownerId' | 'memberIds' | 'createdAt' | 'updatedAt'
      >[]
    ) => {
      if (!activeWorkspace) return;
      const nowIso = new Date().toISOString();

      for (const inc of incomingAccounts) {
        // Check if reconnecting an existing externalAccountId
        const existing = accounts.find(
          (a) => a.platform === inc.platform && a.externalAccountId === inc.externalAccountId
        );

        if (!existing) {
          const ent = checkWorkspaceEntitlement('connected_account');
          if (!ent.allowed) throw new Error(ent.reason);
        }

        const record: ConnectedAccount = {
          ...inc,
          id: existing?.id ?? inc.id,
          workspaceId: activeWorkspace.id,
          ownerId: activeWorkspace.ownerId,
          memberIds: activeWorkspace.memberIds,
          createdAt: existing?.createdAt ?? nowIso,
          updatedAt: nowIso,
        };

        if (isDemoMode) {
          setAccounts((prev) => {
            const idx = prev.findIndex((p) => p.id === record.id);
            if (idx >= 0) {
              const copy = [...prev];
              copy[idx] = record;
              return copy;
            }
            return [...prev, record];
          });
          setWorkspaces((prev) =>
            prev.map((w) =>
              w.id === activeWorkspace.id
                ? {
                    ...w,
                    onboardingChecklist: { ...w.onboardingChecklist, firstAccountConnected: true },
                  }
                : w
            )
          );
        } else {
          const path = `workspaces/${activeWorkspace.id}/connectedAccounts/${record.id}`;
          try {
            if (existing) {
              await updateDoc(doc(db, 'workspaces', activeWorkspace.id, 'connectedAccounts', record.id), {
                accountName: record.accountName,
                handle: record.handle || '',
                avatarUrl: record.avatarUrl || '',
                health: record.health,
                expiresAt: record.expiresAt || '',
                ...(record.creatorPrivacyOptions
                  ? { creatorPrivacyOptions: record.creatorPrivacyOptions }
                  : {}),
                updatedAt: serverTimestamp(),
              });
            } else {
              await setDoc(doc(db, 'workspaces', activeWorkspace.id, 'connectedAccounts', record.id), {
                id: record.id,
                workspaceId: record.workspaceId,
                ownerId: record.ownerId,
                memberIds: record.memberIds,
                platform: record.platform,
                externalAccountId: record.externalAccountId,
                accountName: record.accountName,
                handle: record.handle || '',
                accountType: record.accountType,
                avatarUrl: record.avatarUrl || '',
                health: record.health,
                connectedAt: record.connectedAt,
                expiresAt: record.expiresAt || '',
                ...(record.creatorPrivacyOptions
                  ? { creatorPrivacyOptions: record.creatorPrivacyOptions }
                  : {}),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
            if (!activeWorkspace.onboardingChecklist.firstAccountConnected) {
              await updateDoc(doc(db, 'workspaces', activeWorkspace.id), {
                onboardingChecklist: {
                  ...activeWorkspace.onboardingChecklist,
                  firstAccountConnected: true,
                },
                updatedAt: serverTimestamp(),
              });
            }
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, path);
          }
        }

        await recordAudit(
          existing ? 'account.reconnected' : 'account.connected',
          `${existing ? 'Reconnected' : 'Connected'} ${record.accountName} (${record.platform}).`
        );
      }

      showToast(
        incomingAccounts.length > 1
          ? `Connected ${incomingAccounts.length} accounts`
          : `Connected ${incomingAccounts[0]?.accountName ?? 'account'}`,
        'success'
      );
    },
    [activeWorkspace, accounts, checkWorkspaceEntitlement, isDemoMode, recordAudit, showToast]
  );

  const refreshAccount = useCallback(
    async (account: ConnectedAccount) => {
      if (!activeWorkspace) return;
      const resp = await fetch('/api/accounts/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ account }),
      });

      if (!resp.ok) {
        const errData = (await resp.json().catch(() => ({}))) as { error?: string };
        // Mark account reconnect_needed and notify user
        if (isDemoMode) {
          setAccounts((prev) =>
            prev.map((a) => (a.id === account.id ? { ...a, health: 'reconnect_needed' } : a))
          );
        } else {
          await updateDoc(
            doc(db, 'workspaces', activeWorkspace.id, 'connectedAccounts', account.id),
            { health: 'reconnect_needed', updatedAt: serverTimestamp() }
          );
        }
        await recordAudit('account.refresh_failed', `Auto-refresh failed for ${account.accountName}.`);
        await pushNotification(
          `${account.accountName} needs reconnecting`,
          errData.error || 'Please reconnect this account to continue publishing.',
          'warning'
        );
        showToast('Connection expired', 'warning', errData.error);
        return;
      }

      const { accountPatch } = (await resp.json()) as { accountPatch: Partial<ConnectedAccount> };
      if (isDemoMode) {
        setAccounts((prev) =>
          prev.map((a) => (a.id === account.id ? { ...a, ...accountPatch } : a))
        );
      } else {
        await updateDoc(
          doc(db, 'workspaces', activeWorkspace.id, 'connectedAccounts', account.id),
          {
            health: accountPatch.health || 'ok',
            expiresAt: accountPatch.expiresAt || '',
            updatedAt: serverTimestamp(),
          }
        );
      }
      showToast(`${account.accountName} connection renewed`, 'success');
    },
    [activeWorkspace, isDemoMode, recordAudit, pushNotification, showToast]
  );

  const disconnectAccount = useCallback(
    async (account: ConnectedAccount) => {
      if (!activeWorkspace) return;
      await fetch('/api/accounts/disconnect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ account }),
      });

      if (isDemoMode) {
        setAccounts((prev) => prev.filter((a) => a.id !== account.id));
      } else {
        const path = `workspaces/${activeWorkspace.id}/connectedAccounts/${account.id}`;
        try {
          await deleteDoc(doc(db, 'workspaces', activeWorkspace.id, 'connectedAccounts', account.id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      }

      await recordAudit('account.disconnected', `Disconnected ${account.accountName} (${account.platform}).`);
      showToast(`Disconnected ${account.accountName}`, 'info');
    },
    [activeWorkspace, isDemoMode, recordAudit, showToast]
  );

  // ---------------------------------------------------------------------------
  // Media Library
  // ---------------------------------------------------------------------------
  const addMediaItem = useCallback(
    async (
      item: Omit<
        MediaItem,
        'id' | 'workspaceId' | 'ownerId' | 'memberIds' | 'uploadedBy' | 'createdAt' | 'updatedAt'
      >
    ): Promise<MediaItem> => {
      if (!activeWorkspace || !user) throw new Error('Workspace not ready.');
      const ent = checkWorkspaceEntitlement('storage_mb', {
        additionalStorageBytes: item.fileSizeBytes,
      });
      if (!ent.allowed) throw new Error(ent.reason);

      const id = makeId('med');
      const nowIso = new Date().toISOString();
      const record: MediaItem = {
        ...item,
        id,
        workspaceId: activeWorkspace.id,
        ownerId: activeWorkspace.ownerId,
        memberIds: activeWorkspace.memberIds,
        uploadedBy: user.uid,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const nextStorageBytes = (activeWorkspace.usage.storageUsedBytes ?? 0) + item.fileSizeBytes;

      if (isDemoMode) {
        setMedia((prev) => [record, ...prev]);
        setWorkspaces((prev) =>
          prev.map((w) =>
            w.id === activeWorkspace.id
              ? { ...w, usage: { ...w.usage, storageUsedBytes: nextStorageBytes } }
              : w
          )
        );
      } else {
        const path = `workspaces/${activeWorkspace.id}/media/${id}`;
        try {
          await setDoc(doc(db, 'workspaces', activeWorkspace.id, 'media', id), {
            ...record,
            thumbnailUrl: (record.thumbnailUrl || '').slice(0, 190000),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(db, 'workspaces', activeWorkspace.id), {
            usage: { ...activeWorkspace.usage, storageUsedBytes: nextStorageBytes },
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      }

      await recordAudit('media.uploaded', `Uploaded video "${record.title}".`);
      showToast('Video added to Media Library', 'success');
      return record;
    },
    [activeWorkspace, user, checkWorkspaceEntitlement, isDemoMode, recordAudit, showToast]
  );

  const deleteMediaItem = useCallback(
    async (mediaId: string) => {
      if (!activeWorkspace) return;
      const target = media.find((m) => m.id === mediaId);
      if (!target) return;

      await fetch('/api/media/file', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storagePath: target.storagePath }),
      }).catch(() => {});

      const nextStorageBytes = Math.max(
        0,
        (activeWorkspace.usage.storageUsedBytes ?? 0) - target.fileSizeBytes
      );

      if (isDemoMode) {
        setMedia((prev) => prev.filter((m) => m.id !== mediaId));
        setWorkspaces((prev) =>
          prev.map((w) =>
            w.id === activeWorkspace.id
              ? { ...w, usage: { ...w.usage, storageUsedBytes: nextStorageBytes } }
              : w
          )
        );
      } else {
        const path = `workspaces/${activeWorkspace.id}/media/${mediaId}`;
        try {
          await deleteDoc(doc(db, 'workspaces', activeWorkspace.id, 'media', mediaId));
          await updateDoc(doc(db, 'workspaces', activeWorkspace.id), {
            usage: { ...activeWorkspace.usage, storageUsedBytes: nextStorageBytes },
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      }

      await recordAudit('media.deleted', `Deleted video "${target.title}".`);
      showToast('Video removed from library', 'info');
    },
    [activeWorkspace, media, isDemoMode, recordAudit, showToast]
  );

  // ---------------------------------------------------------------------------
  // Posts & Server Publishing Engine
  // ---------------------------------------------------------------------------
  const submitPost = useCallback(
    async (draft: PostDraft, existingPostId?: string): Promise<PostRecord> => {
      if (!activeWorkspace || !user) throw new Error('Workspace not ready.');
      if (draft.mode !== 'draft') {
        const ent = checkWorkspaceEntitlement('monthly_post');
        if (!ent.allowed) throw new Error(ent.reason);
      }

      const chosenMedia =
        draft.media ?? media.find((m) => m.id === draft.mediaId) ?? {
          id: draft.mediaId,
          workspaceId: activeWorkspace.id,
          ownerId: activeWorkspace.ownerId,
          memberIds: activeWorkspace.memberIds,
          title: 'Salon Sample Video',
          fileName: 'sample.mp4',
          storagePath: 'demo/sample.mp4',
          mimeType: 'video/mp4',
          fileSizeBytes: 18 * 1024 * 1024,
          durationSec: 30,
          width: 1080,
          height: 1920,
          aspectRatio: '9:16',
          thumbnailUrl: DEMO_IMAGES.braids,
          uploadedBy: user.uid,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

      const postId = existingPostId || makeId('post');
      const nowIso = new Date().toISOString();
      const initialStatus: PostOverallStatus =
        draft.mode === 'draft'
          ? 'draft'
          : draft.mode === 'schedule'
          ? 'scheduled'
          : 'publishing';

      const postRecord: PostRecord = {
        id: postId,
        workspaceId: activeWorkspace.id,
        ownerId: activeWorkspace.ownerId,
        memberIds: activeWorkspace.memberIds,
        mediaId: chosenMedia.id,
        mediaTitle: chosenMedia.title,
        mediaThumbnailUrl: chosenMedia.thumbnailUrl,
        mainCaption: draft.mainCaption,
        destinationAccountIds: draft.destinationAccountIds,
        overrides: draft.overrides,
        mode: draft.mode,
        status: initialStatus,
        scheduledAt: draft.mode === 'schedule' ? draft.scheduledAt : undefined,
        timezone: draft.timezone || activeWorkspace.timezone,
        createdBy: user.uid,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const nextPostsThisMonth =
        draft.mode === 'draft'
          ? activeWorkspace.usage.postsThisMonth
          : (activeWorkspace.usage.postsThisMonth ?? 0) + 1;

      if (isDemoMode) {
        setRawPosts((prev) => {
          const exists = prev.some((p) => p.id === postId);
          return exists ? prev.map((p) => (p.id === postId ? postRecord : p)) : [postRecord, ...prev];
        });
        setWorkspaces((prev) =>
          prev.map((w) =>
            w.id === activeWorkspace.id
              ? {
                  ...w,
                  usage: { ...w.usage, postsThisMonth: nextPostsThisMonth },
                  onboardingChecklist: { ...w.onboardingChecklist, firstPostCreated: true },
                }
              : w
          )
        );
      } else {
        const path = `workspaces/${activeWorkspace.id}/posts/${postId}`;
        try {
          await setDoc(doc(db, 'workspaces', activeWorkspace.id, 'posts', postId), {
            id: postRecord.id,
            workspaceId: postRecord.workspaceId,
            ownerId: postRecord.ownerId,
            memberIds: postRecord.memberIds,
            mediaId: postRecord.mediaId,
            mediaTitle: postRecord.mediaTitle || '',
            mediaThumbnailUrl: (postRecord.mediaThumbnailUrl || '').slice(0, 190000),
            mainCaption: postRecord.mainCaption.slice(0, 5000),
            destinationAccountIds: postRecord.destinationAccountIds.slice(0, 20),
            overrides: postRecord.overrides,
            mode: postRecord.mode,
            status: postRecord.status,
            ...(postRecord.scheduledAt ? { scheduledAt: postRecord.scheduledAt } : {}),
            timezone: postRecord.timezone,
            createdBy: postRecord.createdBy,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(db, 'workspaces', activeWorkspace.id), {
            usage: { ...activeWorkspace.usage, postsThisMonth: nextPostsThisMonth },
            onboardingChecklist: {
              ...activeWorkspace.onboardingChecklist,
              firstPostCreated: true,
            },
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, path);
        }
      }

      // Enqueue independent per-platform jobs on the server PublishingEngine
      const targetAccounts = accounts.filter((a) => draft.destinationAccountIds.includes(a.id));
      const resp = await fetch('/api/publish/enqueue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          post: postRecord,
          media: chosenMedia,
          accounts: targetAccounts,
        }),
      });

      if (resp.ok) {
        const data = (await resp.json()) as { jobs: PublishJob[] };
        setJobs((prev) => {
          const filtered = prev.filter((j) => j.postId !== postId);
          return [...data.jobs, ...filtered];
        });
      }

      await recordAudit(
        draft.mode === 'schedule' ? 'post.scheduled' : 'post.created',
        draft.mode === 'draft'
          ? `Saved draft "${chosenMedia.title}".`
          : draft.mode === 'schedule'
          ? `Scheduled "${chosenMedia.title}" to ${targetAccounts.length} account(s).`
          : `Started publishing "${chosenMedia.title}" to ${targetAccounts.length} account(s).`
      );

      showToast(
        draft.mode === 'draft'
          ? 'Saved as draft'
          : draft.mode === 'schedule'
          ? 'Post scheduled'
          : 'Publishing started',
        'success',
        draft.mode === 'now'
          ? `Sending independently to ${targetAccounts.length} social account(s).`
          : undefined
      );

      return postRecord;
    },
    [activeWorkspace, user, checkWorkspaceEntitlement, media, accounts, isDemoMode, recordAudit, showToast]
  );

  const retryPublishJob = useCallback(
    async (jobId: string) => {
      const targetJob = jobs.find((j) => j.id === jobId);
      const latestAccount = targetJob
        ? accounts.find((a) => a.id === targetJob.accountId)
        : undefined;

      const resp = await fetch(`/api/publish/jobs/${encodeURIComponent(jobId)}/retry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ account: latestAccount }),
      });

      if (!resp.ok) {
        showToast('Could not retry job', 'error');
        return;
      }

      const { job } = (await resp.json()) as { job: PublishJob };
      setJobs((prev) => prev.map((j) => (j.id === job.id ? job : j)));
      showToast(`Retrying ${job.accountName}`, 'info');
    },
    [jobs, accounts, showToast]
  );

  const cancelScheduledPost = useCallback(
    async (postId: string) => {
      if (!activeWorkspace) return;
      const resp = await fetch(`/api/publish/posts/${encodeURIComponent(postId)}/cancel`, {
        method: 'POST',
      });
      if (resp.ok) {
        const { jobs: updatedJobs } = (await resp.json()) as { jobs: PublishJob[] };
        const map = new Map(updatedJobs.map((j) => [j.id, j]));
        setJobs((prev) => prev.map((j) => map.get(j.id) ?? j));
      }

      if (isDemoMode) {
        setRawPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, status: 'cancelled' } : p))
        );
      } else {
        await updateDoc(doc(db, 'workspaces', activeWorkspace.id, 'posts', postId), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
      }

      await recordAudit('post.cancelled', `Cancelled scheduled post (${postId}).`);
      showToast('Scheduled post cancelled', 'info');
    },
    [activeWorkspace, isDemoMode, recordAudit, showToast]
  );

  const reschedulePost = useCallback(
    async (postId: string, newScheduledAtIso: string) => {
      if (!activeWorkspace) return;
      const resp = await fetch(`/api/publish/posts/${encodeURIComponent(postId)}/reschedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scheduledAt: newScheduledAtIso }),
      });
      if (resp.ok) {
        const { jobs: updatedJobs } = (await resp.json()) as { jobs: PublishJob[] };
        const map = new Map(updatedJobs.map((j) => [j.id, j]));
        setJobs((prev) => prev.map((j) => map.get(j.id) ?? j));
      }

      if (isDemoMode) {
        setRawPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, scheduledAt: newScheduledAtIso } : p))
        );
      } else {
        await updateDoc(doc(db, 'workspaces', activeWorkspace.id, 'posts', postId), {
          scheduledAt: newScheduledAtIso,
          updatedAt: serverTimestamp(),
        });
      }

      showToast('Post rescheduled', 'success');
    },
    [activeWorkspace, isDemoMode, showToast]
  );

  const deletePost = useCallback(
    async (postId: string) => {
      if (!activeWorkspace) return;
      await fetch(`/api/publish/posts/${encodeURIComponent(postId)}`, { method: 'DELETE' }).catch(
        () => {}
      );
      setJobs((prev) => prev.filter((j) => j.postId !== postId));

      if (isDemoMode) {
        setRawPosts((prev) => prev.filter((p) => p.id !== postId));
      } else {
        const path = `workspaces/${activeWorkspace.id}/posts/${postId}`;
        try {
          await deleteDoc(doc(db, 'workspaces', activeWorkspace.id, 'posts', postId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      }
      showToast('Post deleted', 'info');
    },
    [activeWorkspace, isDemoMode, showToast]
  );

  // ---------------------------------------------------------------------------
  // Notifications & POPIA Data Rights
  // ---------------------------------------------------------------------------
  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      if (!activeWorkspace) return;
      if (isDemoMode || notificationId.startsWith('notif_srv_')) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === notificationId ? { ...n, read: true } : n))
        );
      } else {
        await updateDoc(
          doc(db, 'workspaces', activeWorkspace.id, 'notifications', notificationId),
          { read: true }
        );
      }
    },
    [activeWorkspace, isDemoMode]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!activeWorkspace) return;
    const unread = notifications.filter((n) => !n.read);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (!isDemoMode) {
      for (const n of unread) {
        if (!n.id.startsWith('notif_srv_')) {
          await updateDoc(doc(db, 'workspaces', activeWorkspace.id, 'notifications', n.id), {
            read: true,
          }).catch(() => {});
        }
      }
    }
  }, [activeWorkspace, notifications, isDemoMode]);

  const exportWorkspaceDataPopia = useCallback(async () => {
    if (!activeWorkspace || !user) return;
    const exportPayload = {
      exportedAt: new Date().toISOString(),
      platform: 'DingDong',
      popiaNotice: 'Personal and business operational records exported per POPIA Section 23.',
      user,
      workspace: activeWorkspace,
      members,
      connectedAccounts: accounts, // Note: OAuth tokens are never included
      mediaLibrary: media,
      posts,
      publishJobs: jobs,
      notifications,
      auditLog,
    };

    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dingdong-popia-export-${activeWorkspace.id}.json`;
    a.click();
    URL.revokeObjectURL(url);

    await recordAudit('popia.data_exported', 'Exported full workspace & account data (POPIA).');
    showToast('Data export downloaded', 'success');
  }, [activeWorkspace, user, members, accounts, media, posts, jobs, notifications, auditLog, recordAudit, showToast]);

  const deleteAccountPopia = useCallback(async () => {
    if (!user) return;

    // 1. Purge server-side tokens and uploaded media files for owned workspaces
    for (const ws of workspaces) {
      if (ws.ownerId === user.uid) {
        await fetch('/api/workspace/purge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            workspaceId: ws.id,
            storagePaths: media.filter((m) => m.workspaceId === ws.id).map((m) => m.storagePath),
          }),
        }).catch(() => {});
      }
    }

    // 2. Delete Firestore documents & Firebase Auth user when live
    if (!isDemoMode && auth.currentUser) {
      for (const ws of workspaces) {
        if (ws.ownerId === user.uid) {
          for (const a of accounts) {
            await deleteDoc(doc(db, 'workspaces', ws.id, 'connectedAccounts', a.id)).catch(() => {});
          }
          for (const m of media) {
            await deleteDoc(doc(db, 'workspaces', ws.id, 'media', m.id)).catch(() => {});
          }
          for (const p of rawPosts) {
            await deleteDoc(doc(db, 'workspaces', ws.id, 'posts', p.id)).catch(() => {});
          }
          await deleteDoc(doc(db, 'workspaces', ws.id)).catch(() => {});
        }
      }
      await deleteDoc(doc(db, 'users', user.uid)).catch(() => {});
      await deleteUser(auth.currentUser).catch(async () => {
        await firebaseSignOut(auth);
      });
    }

    await signOut();
    showToast(
      'Account deleted',
      'info',
      'Social connections were revoked and stored media was removed.'
    );
  }, [user, workspaces, media, accounts, rawPosts, isDemoMode, signOut, showToast]);

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const value: AppContextValue = {
    authReady,
    isDemoMode,
    user,
    workspaces,
    activeWorkspace,
    currentRole,
    canEdit,
    canManageWorkspace,
    members,
    accounts,
    media,
    posts,
    jobs,
    notifications,
    unreadNotificationCount,
    auditLog,
    loadingWorkspace,
    enterDemoMode,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    signOut,
    switchWorkspace,
    createWorkspace,
    updateBusinessProfile,
    completeOnboarding,
    dismissOnboardingChecklist,
    toggleComingSoonInterest,
    checkWorkspaceEntitlement,
    incrementAiUsage,
    inviteMember,
    updateMemberRole,
    removeMember,
    changePlan,
    saveConnectedAccounts,
    refreshAccount,
    disconnectAccount,
    addMediaItem,
    deleteMediaItem,
    submitPost,
    retryPublishJob,
    cancelScheduledPost,
    reschedulePost,
    deletePost,
    markNotificationRead,
    markAllNotificationsRead,
    exportWorkspaceDataPopia,
    deleteAccountPopia,
    showToast,
  };

  return (
    <AppContext.Provider value={value}>
      {children}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
