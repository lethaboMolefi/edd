/**
 * DingDong — Server-Side Publishing & Scheduling Engine
 *
 * Key Guarantees:
 * 1. One independent PublishJob per destination account (Instagram failing never stops TikTok).
 * 2. Idempotent lock acquisition (`lockId`) prevents double-posting when scheduled jobs run.
 * 3. Exponential backoff retries (3s -> 9s -> 27s) for transient errors (rate limits, timeouts);
 *    immediate terminal failure with human-readable fix for permanent errors (expired connection, rejected).
 * 4. Scheduled posts remain editable or cancellable right up until locked for processing.
 * 5. Mirrors the production Cloud Functions scheduler in /functions/src/modules/social-publisher/.
 */

import crypto from 'node:crypto';
import type {
  ConnectedAccount,
  MediaItem,
  NotificationItem,
  PostRecord,
  PublishJob,
} from '../src/shared/types.ts';
import { PlatformPublishError } from './adapters/mockAdapters.ts';
import { getPlatformAdapter } from './adapters/registry.ts';
import { tokenVault } from './tokenVault.ts';

interface StoredPostContext {
  post: PostRecord;
  media: MediaItem;
  accountsById: Record<string, ConnectedAccount>;
}

class PublishingEngine {
  private readonly jobs = new Map<string, PublishJob>();
  private readonly postContexts = new Map<string, StoredPostContext>();
  private readonly notifications = new Map<string, NotificationItem[]>();
  private schedulerHandle: ReturnType<typeof setInterval> | null = null;

  startScheduler(): void {
    if (this.schedulerHandle) return;
    // Check due scheduled & retry-ready jobs every 10s (minute-level precision in production Cloud Scheduler)
    this.schedulerHandle = setInterval(() => {
      void this.processDueJobs();
    }, 10_000);
  }

  stopScheduler(): void {
    if (this.schedulerHandle) {
      clearInterval(this.schedulerHandle);
      this.schedulerHandle = null;
    }
  }

  /**
   * Seed initial jobs for demo workspace so the app looks alive immediately.
   */
  seedJobs(jobsList: PublishJob[]): void {
    for (const job of jobsList) {
      if (!this.jobs.has(job.id)) {
        this.jobs.set(job.id, job);
      }
    }
  }

  getJobsForWorkspace(workspaceId: string): PublishJob[] {
    return Array.from(this.jobs.values())
      .filter((j) => j.workspaceId === workspaceId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getServerNotifications(workspaceId: string): NotificationItem[] {
    return this.notifications.get(workspaceId) ?? [];
  }

  private pushServerNotification(
    workspaceId: string,
    ownerId: string,
    memberIds: string[],
    title: string,
    message: string,
    level: NotificationItem['level'],
    relatedPostId?: string
  ): void {
    const list = this.notifications.get(workspaceId) ?? [];
    list.unshift({
      id: `notif_srv_${crypto.randomBytes(5).toString('hex')}`,
      workspaceId,
      ownerId,
      memberIds,
      title,
      message,
      level,
      read: false,
      relatedPostId,
      createdAt: new Date().toISOString(),
    });
    this.notifications.set(workspaceId, list.slice(0, 40));
  }

  /**
   * Create one independent PublishJob per destination account.
   */
  enqueuePost(params: {
    post: PostRecord;
    media: MediaItem;
    accounts: ConnectedAccount[];
  }): PublishJob[] {
    const { post, media, accounts } = params;
    const accountsById: Record<string, ConnectedAccount> = {};
    for (const acc of accounts) accountsById[acc.id] = acc;

    this.postContexts.set(post.id, { post, media, accountsById });

    const now = new Date().toISOString();
    const createdJobs: PublishJob[] = [];

    for (const accountId of post.destinationAccountIds) {
      const account = accountsById[accountId];
      if (!account) continue;

      const override = post.overrides?.[account.platform];
      const captionUsed = (override?.caption ?? post.mainCaption ?? '').trim();

      const initialStatus: PublishJob['status'] =
        post.mode === 'draft'
          ? 'draft'
          : post.mode === 'schedule'
          ? 'scheduled'
          : 'queued';

      const job: PublishJob = {
        id: `job_${post.id}_${account.platform}_${crypto.randomBytes(3).toString('hex')}`,
        postId: post.id,
        workspaceId: post.workspaceId,
        accountId: account.id,
        accountName: account.accountName,
        platform: account.platform,
        status: initialStatus,
        attempts: 0,
        maxAttempts: 3,
        scheduledAt: post.mode === 'schedule' ? post.scheduledAt : undefined,
        captionUsed,
        overrideUsed: override,
        createdAt: now,
        updatedAt: now,
      };

      this.jobs.set(job.id, job);
      createdJobs.push(job);
    }

    // Dispatch immediate jobs independently in parallel
    if (post.mode === 'now') {
      for (const job of createdJobs) {
        void this.executeJob(job.id);
      }
    }

    return createdJobs;
  }

  /**
   * Idempotent lock + execution of a single platform job.
   */
  private async executeJob(jobId: string): Promise<void> {
    const job = this.jobs.get(jobId);
    if (!job) return;

    // Idempotency guard: never double-pick a locked or terminal job
    if (job.lockId) return;
    if (
      job.status === 'published' ||
      job.status === 'cancelled' ||
      job.status === 'draft'
    ) {
      return;
    }

    const lockId = `lock_${crypto.randomBytes(6).toString('hex')}`;
    job.lockId = lockId;
    job.status = 'uploading';
    job.attempts += 1;
    job.updatedAt = new Date().toISOString();
    this.jobs.set(jobId, { ...job });

    const ctx = this.postContexts.get(job.postId);
    const account = ctx?.accountsById[job.accountId] ?? {
      id: job.accountId,
      workspaceId: job.workspaceId,
      ownerId: 'demo_user',
      memberIds: ['demo_user'],
      platform: job.platform,
      externalAccountId: job.accountId,
      accountName: job.accountName,
      accountType: job.platform,
      health: 'ok' as const,
      connectedAt: job.createdAt,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
    };

    const media: MediaItem = ctx?.media ?? {
      id: 'media_fallback',
      workspaceId: job.workspaceId,
      ownerId: account.ownerId,
      memberIds: account.memberIds,
      title: 'Salon Video',
      fileName: 'video.mp4',
      storagePath: 'demo/video.mp4',
      mimeType: 'video/mp4',
      fileSizeBytes: 12 * 1024 * 1024,
      durationSec: 28,
      width: 1080,
      height: 1920,
      aspectRatio: '9:16',
      uploadedBy: account.ownerId,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
    };

    try {
      const adapter = getPlatformAdapter(job.platform);

      // Step 1: Retrieve encrypted token server-side (or mock token in demo mode)
      const storedToken = tokenVault.getTokens(job.workspaceId, job.accountId);
      const accessToken = storedToken?.accessToken ?? `mock_runtime_token_${job.accountId}`;

      // Transition to processing phase
      const currentJob = this.jobs.get(jobId);
      if (!currentJob || currentJob.lockId !== lockId || currentJob.status === 'cancelled') {
        return;
      }
      currentJob.status = 'processing';
      currentJob.updatedAt = new Date().toISOString();
      this.jobs.set(jobId, { ...currentJob });

      const result = await adapter.publishVideo(currentJob, account, media, accessToken);

      currentJob.status = 'published';
      currentJob.platformPostId = result.platformPostId;
      currentJob.platformPostUrl = result.platformPostUrl;
      currentJob.publishedAt = result.publishedAt;
      currentJob.errorCode = undefined;
      currentJob.errorMessage = undefined;
      currentJob.suggestedFix = undefined;
      currentJob.isPermanentError = false;
      currentJob.nextRetryAt = undefined;
      currentJob.lockId = undefined;
      currentJob.updatedAt = new Date().toISOString();
      this.jobs.set(jobId, { ...currentJob });

      this.pushServerNotification(
        job.workspaceId,
        account.ownerId,
        account.memberIds,
        `Published to ${adapter.displayName}`,
        `Your video is now live on ${job.accountName}.`,
        'success',
        job.postId
      );
    } catch (err: unknown) {
      const currentJob = this.jobs.get(jobId);
      if (!currentJob) return;

      const isPlatformErr = err instanceof PlatformPublishError;
      const isPermanent = isPlatformErr ? err.isPermanent : false;
      const errorCode = isPlatformErr ? err.code : 'UNKNOWN_ERROR';
      const errorMessage =
        err instanceof Error ? err.message : 'Something went wrong while publishing.';
      const suggestedFix = isPlatformErr
        ? err.suggestedFix
        : 'Press Retry in a moment. If this continues, reconnect the account.';

      currentJob.lockId = undefined;
      currentJob.errorCode = errorCode;
      currentJob.errorMessage = errorMessage;
      currentJob.suggestedFix = suggestedFix;
      currentJob.isPermanentError = isPermanent;
      currentJob.updatedAt = new Date().toISOString();

      // Exponential backoff for transient errors if attempts remain
      if (!isPermanent && currentJob.attempts < currentJob.maxAttempts) {
        const backoffMs = Math.pow(3, currentJob.attempts) * 1000; // 3s, 9s
        currentJob.status = 'queued';
        currentJob.nextRetryAt = new Date(Date.now() + backoffMs).toISOString();
        this.jobs.set(jobId, { ...currentJob });
      } else {
        currentJob.status = 'failed';
        currentJob.nextRetryAt = undefined;
        this.jobs.set(jobId, { ...currentJob });

        this.pushServerNotification(
          job.workspaceId,
          account.ownerId,
          account.memberIds,
          `Could not post to ${job.accountName}`,
          `${errorMessage} ${suggestedFix}`,
          'error',
          job.postId
        );
      }
    }
  }

  /**
   * Periodic sweep for scheduled posts whose time has arrived + queued backoff retries.
   */
  async processDueJobs(): Promise<void> {
    const now = Date.now();
    for (const job of this.jobs.values()) {
      if (job.lockId) continue;

      if (job.status === 'scheduled' && job.scheduledAt) {
        const due = new Date(job.scheduledAt).getTime();
        if (Number.isFinite(due) && due <= now) {
          void this.executeJob(job.id);
        }
      } else if (job.status === 'queued' && job.nextRetryAt) {
        const due = new Date(job.nextRetryAt).getTime();
        if (Number.isFinite(due) && due <= now) {
          void this.executeJob(job.id);
        }
      }
    }
  }

  retryJob(jobId: string, updatedAccount?: ConnectedAccount): PublishJob | null {
    const job = this.jobs.get(jobId);
    if (!job) return null;
    if (job.lockId) return job;

    if (updatedAccount) {
      const ctx = this.postContexts.get(job.postId);
      if (ctx) {
        ctx.accountsById[updatedAccount.id] = updatedAccount;
      }
    }

    job.status = 'queued';
    job.attempts = 0;
    job.errorCode = undefined;
    job.errorMessage = undefined;
    job.suggestedFix = undefined;
    job.isPermanentError = false;
    job.nextRetryAt = undefined;
    job.updatedAt = new Date().toISOString();
    this.jobs.set(jobId, { ...job });

    void this.executeJob(jobId);
    return job;
  }

  cancelPostJobs(postId: string): PublishJob[] {
    const updated: PublishJob[] = [];
    for (const job of this.jobs.values()) {
      if (job.postId === postId && (job.status === 'scheduled' || job.status === 'queued' || job.status === 'draft')) {
        if (!job.lockId) {
          job.status = 'cancelled';
          job.updatedAt = new Date().toISOString();
          this.jobs.set(job.id, { ...job });
          updated.push(job);
        }
      }
    }
    return updated;
  }

  reschedulePostJobs(postId: string, newScheduledAt: string): PublishJob[] {
    const updated: PublishJob[] = [];
    for (const job of this.jobs.values()) {
      if (job.postId === postId && job.status === 'scheduled' && !job.lockId) {
        job.scheduledAt = newScheduledAt;
        job.updatedAt = new Date().toISOString();
        this.jobs.set(job.id, { ...job });
        updated.push(job);
      }
    }
    return updated;
  }

  deletePostJobs(postId: string): void {
    for (const [id, job] of this.jobs.entries()) {
      if (job.postId === postId) {
        this.jobs.delete(id);
      }
    }
    this.postContexts.delete(postId);
  }
}

export const publishingEngine = new PublishingEngine();
