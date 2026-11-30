/**
 * DingDong — Full-Stack Express Server (Port 3000)
 *
 * Hosts:
 * - Vite dev middleware (dev) or static dist bundle (prod)
 * - Server-side Gemini AI Assist (/api/ai/*) — GEMINI_API_KEY never leaves server
 * - OAuth state + PKCE + Mock/Real callback & token vault (/api/oauth/*)
 * - Chunked resumable video upload + magic-byte validation (/api/media/*)
 * - Independent Publishing & Scheduling Engine (/api/publish/*)
 */

import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { PLATFORM_LIMITS, PLATFORM_ORDER } from './src/shared/platformLimits.ts';
import type {
  BusinessProfile,
  ConnectedAccount,
  MediaItem,
  PlatformId,
  PostDraft,
  PostRecord,
  PublishJob,
} from './src/shared/types.ts';
import {
  getMockDestinationsForPlatform,
  MockSocialAdapter,
} from './server/adapters/mockAdapters.ts';
import { getPlatformAdapter, isMockMode } from './server/adapters/registry.ts';
import {
  adaptCaptionsForPlatforms,
  generateCaption,
  generateYoutubeTitle,
  suggestHashtags,
  type CaptionLanguage,
  type CaptionTone,
} from './server/gemini.ts';
import {
  appendUploadChunk,
  completeResumableUpload,
  deleteUploadedVideoFile,
  getUploadedVideoFilePath,
  initResumableUpload,
} from './server/mediaUpload.ts';
import { publishingEngine } from './server/publishingEngine.ts';
import { rateLimiter } from './server/rateLimiter.ts';
import { tokenVault } from './server/tokenVault.ts';

const PORT = Number(process.env.PORT ?? 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

function isPlatformId(val: unknown): val is PlatformId {
  return typeof val === 'string' && (PLATFORM_ORDER as string[]).includes(val);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // Start minute-level (10s sweep) idempotent publishing scheduler
  publishingEngine.startScheduler();

  // ---------------------------------------------------------------------------
  // Health & Config Inspection (no secrets returned)
  // ---------------------------------------------------------------------------
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      app: 'DingDong',
      mockAdapters: isMockMode(),
      timezoneDefault: 'Africa/Johannesburg',
    });
  });

  // ---------------------------------------------------------------------------
  // Server-Side Gemini AI Assist (Rate-limited per workspace)
  // ---------------------------------------------------------------------------
  app.post('/api/ai/caption', async (req, res) => {
    try {
      const { workspaceId, businessProfile, videoContext, tone, language } = req.body as {
        workspaceId?: string;
        businessProfile?: BusinessProfile;
        videoContext?: string;
        tone?: CaptionTone;
        language?: CaptionLanguage;
      };

      if (!workspaceId || !businessProfile?.name) {
        res.status(400).json({ error: 'Workspace and business profile are required.' });
        return;
      }

      const limit = rateLimiter.check(`ai:${workspaceId}`, 25, 60_000);
      if (!limit.allowed) {
        res.status(429).json({
          error: `Too many AI requests. Please wait ${limit.retryAfterSec} seconds and try again.`,
        });
        return;
      }

      const result = await generateCaption({
        businessProfile,
        videoContext: String(videoContext ?? '').slice(0, 1200),
        tone: tone ?? 'Friendly',
        language: language ?? 'English',
      });
      res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'AI caption generation failed.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/ai/adapt', async (req, res) => {
    try {
      const { workspaceId, businessProfile, mainCaption, platforms } = req.body as {
        workspaceId?: string;
        businessProfile?: BusinessProfile;
        mainCaption?: string;
        platforms?: PlatformId[];
      };

      if (!workspaceId || !businessProfile?.name || !mainCaption?.trim() || !Array.isArray(platforms)) {
        res.status(400).json({ error: 'Main caption, business profile, and platforms are required.' });
        return;
      }

      const validPlatforms = platforms.filter(isPlatformId);
      if (validPlatforms.length === 0) {
        res.status(400).json({ error: 'Select at least one valid social platform.' });
        return;
      }

      const limit = rateLimiter.check(`ai:${workspaceId}`, 25, 60_000);
      if (!limit.allowed) {
        res.status(429).json({
          error: `Too many AI requests. Please wait ${limit.retryAfterSec} seconds.`,
        });
        return;
      }

      const adaptations = await adaptCaptionsForPlatforms({
        businessProfile,
        mainCaption: mainCaption.slice(0, 4000),
        platforms: validPlatforms,
      });
      res.json({ adaptations });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not adapt captions.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/ai/hashtags', async (req, res) => {
    try {
      const { workspaceId, businessProfile, caption } = req.body as {
        workspaceId?: string;
        businessProfile?: BusinessProfile;
        caption?: string;
      };

      if (!workspaceId || !businessProfile?.name) {
        res.status(400).json({ error: 'Workspace and business profile are required.' });
        return;
      }

      const limit = rateLimiter.check(`ai:${workspaceId}`, 25, 60_000);
      if (!limit.allowed) {
        res.status(429).json({ error: `Rate limit reached. Try again in ${limit.retryAfterSec}s.` });
        return;
      }

      const hashtags = await suggestHashtags({
        businessProfile,
        caption: String(caption ?? '').slice(0, 3000),
      });
      res.json({ hashtags });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not suggest hashtags.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/ai/youtube-title', async (req, res) => {
    try {
      const { workspaceId, businessProfile, caption } = req.body as {
        workspaceId?: string;
        businessProfile?: BusinessProfile;
        caption?: string;
      };

      if (!workspaceId || !businessProfile?.name) {
        res.status(400).json({ error: 'Workspace and business profile are required.' });
        return;
      }

      const limit = rateLimiter.check(`ai:${workspaceId}`, 25, 60_000);
      if (!limit.allowed) {
        res.status(429).json({ error: `Rate limit reached. Try again in ${limit.retryAfterSec}s.` });
        return;
      }

      const result = await generateYoutubeTitle({
        businessProfile,
        caption: String(caption ?? '').slice(0, 3000),
      });
      res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not generate YouTube titles.';
      res.status(500).json({ error: message });
    }
  });

  // ---------------------------------------------------------------------------
  // OAuth Flow & Server-Only Encrypted Token Vault
  // ---------------------------------------------------------------------------
  app.post('/api/oauth/:platform/start', async (req, res) => {
    try {
      const platform = req.params.platform;
      if (!isPlatformId(platform)) {
        res.status(400).json({ error: 'Unsupported social platform.' });
        return;
      }
      const { workspaceId, businessName } = req.body as {
        workspaceId?: string;
        businessName?: string;
      };
      if (!workspaceId) {
        res.status(400).json({ error: 'workspaceId is required.' });
        return;
      }

      const oauthState = tokenVault.createOAuthState(workspaceId, platform);
      const adapter = getPlatformAdapter(platform);
      const authUrl = await adapter.getAuthUrl(
        workspaceId,
        oauthState.state,
        oauthState.codeChallenge
      );

      res.json({
        mode: isMockMode() ? 'mock' : 'real',
        platform,
        state: oauthState.state,
        authUrl,
        capabilities: PLATFORM_LIMITS[platform],
        // In mock mode, return candidate destinations for the simulated consent & picker modal
        mockCandidates: isMockMode()
          ? getMockDestinationsForPlatform(platform, businessName)
          : undefined,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not start connection flow.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/oauth/:platform/callback', async (req, res) => {
    try {
      const platform = req.params.platform;
      if (!isPlatformId(platform)) {
        res.status(400).json({ error: 'Unsupported platform.' });
        return;
      }

      const { state, code, selectedExternalIds, businessName } = req.body as {
        state?: string;
        code?: string;
        selectedExternalIds?: string[];
        businessName?: string;
      };

      if (!state) {
        res.status(400).json({ error: 'Missing connection verification state.' });
        return;
      }

      const pending = tokenVault.consumeOAuthState(state);
      if (!pending || pending.platform !== platform) {
        res.status(403).json({
          error: 'Connection request expired or failed security verification. Please try connecting again.',
        });
        return;
      }

      const adapter = getPlatformAdapter(platform);
      const callbackResult =
        adapter instanceof MockSocialAdapter
          ? await adapter.handleCallback(
              code ?? 'mock_code',
              state,
              selectedExternalIds,
              pending.workspaceId,
              businessName
            )
          : await adapter.handleCallback(code ?? '', state, selectedExternalIds);

      // Encrypt and store all tokens strictly server-side; NEVER return tokens to browser
      for (const acc of callbackResult.accounts) {
        const tok = callbackResult.tokensByExternalId[acc.externalAccountId];
        if (tok) {
          tokenVault.saveTokens({
            accessToken: tok.accessToken,
            refreshToken: tok.refreshToken,
            expiresAt: tok.expiresAt,
            scopes: tok.scopes,
            platform,
            workspaceId: pending.workspaceId,
            accountId: acc.id,
          });
        }
      }

      res.json({
        accounts: callbackResult.accounts,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not complete connection.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/accounts/refresh', async (req, res) => {
    try {
      const { account } = req.body as { account?: ConnectedAccount };
      if (!account || !isPlatformId(account.platform)) {
        res.status(400).json({ error: 'Valid account payload required.' });
        return;
      }

      const adapter = getPlatformAdapter(account.platform);
      const existingTokens = tokenVault.getTokens(account.workspaceId, account.id) ?? {
        accessToken: 'mock_existing',
        refreshToken: account.health === 'reconnect_needed' ? undefined : 'mock_refresh',
      };

      const refreshed = await adapter.refreshToken(account, existingTokens);
      tokenVault.saveTokens({
        accessToken: refreshed.tokens.accessToken,
        refreshToken: refreshed.tokens.refreshToken,
        expiresAt: refreshed.tokens.expiresAt,
        scopes: refreshed.tokens.scopes,
        platform: account.platform,
        workspaceId: account.workspaceId,
        accountId: account.id,
      });

      res.json({
        accountPatch: refreshed.accountPatch,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Refresh failed — please reconnect.';
      res.status(401).json({
        error: message,
        health: 'reconnect_needed',
      });
    }
  });

  app.post('/api/accounts/disconnect', async (req, res) => {
    try {
      const { account } = req.body as { account?: ConnectedAccount };
      if (!account || !isPlatformId(account.platform)) {
        res.status(400).json({ error: 'Valid account required.' });
        return;
      }
      const adapter = getPlatformAdapter(account.platform);
      const tok = tokenVault.getTokens(account.workspaceId, account.id);
      await adapter.disconnect(account, tok?.accessToken);
      tokenVault.deleteTokens(account.workspaceId, account.id);
      res.json({ disconnected: true });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not disconnect account.';
      res.status(500).json({ error: message });
    }
  });

  // Revoke all workspace tokens on POPIA account deletion
  app.post('/api/workspace/purge', (req, res) => {
    const { workspaceId, storagePaths } = req.body as {
      workspaceId?: string;
      storagePaths?: string[];
    };
    if (!workspaceId) {
      res.status(400).json({ error: 'workspaceId is required.' });
      return;
    }
    tokenVault.deleteWorkspaceTokens(workspaceId);
    if (Array.isArray(storagePaths)) {
      for (const sp of storagePaths) {
        if (typeof sp === 'string') deleteUploadedVideoFile(sp);
      }
    }
    res.json({ purged: true });
  });

  // ---------------------------------------------------------------------------
  // Chunked Resumable Video Uploads (with server-side video validation)
  // ---------------------------------------------------------------------------
  app.post('/api/media/upload/init', (req, res) => {
    try {
      const { workspaceId, fileName, mimeType, totalBytes } = req.body as {
        workspaceId?: string;
        fileName?: string;
        mimeType?: string;
        totalBytes?: number;
      };
      if (!workspaceId || !fileName || !mimeType || !totalBytes) {
        res.status(400).json({ error: 'Missing upload metadata.' });
        return;
      }
      const limit = rateLimiter.check(`upload:${workspaceId}`, 120, 60_000);
      if (!limit.allowed) {
        res.status(429).json({ error: 'Upload rate limit exceeded. Please wait a moment.' });
        return;
      }
      const session = initResumableUpload({ workspaceId, fileName, mimeType, totalBytes });
      res.json(session);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Upload init failed.' });
    }
  });

  app.post('/api/media/upload/chunk', (req, res) => {
    try {
      const { uploadId, offset, chunkBase64 } = req.body as {
        uploadId?: string;
        offset?: number;
        chunkBase64?: string;
      };
      if (!uploadId || typeof offset !== 'number' || typeof chunkBase64 !== 'string') {
        res.status(400).json({ error: 'Invalid upload chunk payload.' });
        return;
      }
      const progress = appendUploadChunk({ uploadId, offset, chunkBase64 });
      res.json(progress);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Chunk upload failed.' });
    }
  });

  app.post('/api/media/upload/complete', (req, res) => {
    try {
      const { uploadId } = req.body as { uploadId?: string };
      if (!uploadId) {
        res.status(400).json({ error: 'uploadId is required.' });
        return;
      }
      const completed = completeResumableUpload(uploadId);
      res.json(completed);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Could not finalize upload.' });
    }
  });

  app.get('/api/media/file/:fileName', (req, res) => {
    const filePath = getUploadedVideoFilePath(req.params.fileName);
    if (!filePath) {
      res.status(404).json({ error: 'Video file not found.' });
      return;
    }
    res.sendFile(filePath);
  });

  app.delete('/api/media/file', (req, res) => {
    const { storagePath } = req.body as { storagePath?: string };
    if (typeof storagePath === 'string') {
      deleteUploadedVideoFile(storagePath);
    }
    res.json({ deleted: true });
  });

  // ---------------------------------------------------------------------------
  // Pre-flight Validation & Server-Side Publishing Engine
  // ---------------------------------------------------------------------------
  app.post('/api/publish/validate', async (req, res) => {
    try {
      const { post, accounts } = req.body as {
        post?: PostDraft;
        accounts?: ConnectedAccount[];
      };
      if (!post || !Array.isArray(accounts)) {
        res.status(400).json({ error: 'Post draft and destination accounts are required.' });
        return;
      }
      const results = await Promise.all(
        accounts.map((acc) => getPlatformAdapter(acc.platform).validatePost(post, acc))
      );
      res.json({ results });
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Validation failed.' });
    }
  });

  app.post('/api/publish/enqueue', (req, res) => {
    try {
      const { post, media, accounts } = req.body as {
        post?: PostRecord;
        media?: MediaItem;
        accounts?: ConnectedAccount[];
      };
      if (!post || !media || !Array.isArray(accounts)) {
        res.status(400).json({ error: 'Post, media, and accounts are required.' });
        return;
      }

      const limit = rateLimiter.check(`publish:${post.workspaceId}`, 30, 60_000);
      if (!limit.allowed) {
        res.status(429).json({
          error: `Publishing limit reached. Please wait ${limit.retryAfterSec} seconds.`,
        });
        return;
      }

      const jobs = publishingEngine.enqueuePost({ post, media, accounts });
      res.json({ jobs });
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to queue post.' });
    }
  });

  app.post('/api/publish/seed-jobs', (req, res) => {
    const { jobs } = req.body as { jobs?: PublishJob[] };
    if (Array.isArray(jobs)) {
      publishingEngine.seedJobs(jobs);
    }
    res.json({ seeded: true });
  });

  app.get('/api/publish/jobs', (req, res) => {
    const workspaceId = String(req.query.workspaceId ?? '');
    if (!workspaceId) {
      res.status(400).json({ error: 'workspaceId query parameter is required.' });
      return;
    }
    res.json({
      jobs: publishingEngine.getJobsForWorkspace(workspaceId),
      notifications: publishingEngine.getServerNotifications(workspaceId),
    });
  });

  app.post('/api/publish/jobs/:jobId/retry', (req, res) => {
    const { account } = req.body as { account?: ConnectedAccount };
    const job = publishingEngine.retryJob(req.params.jobId, account);
    if (!job) {
      res.status(404).json({ error: 'Publish job not found.' });
      return;
    }
    res.json({ job });
  });

  app.post('/api/publish/posts/:postId/cancel', (req, res) => {
    const jobs = publishingEngine.cancelPostJobs(req.params.postId);
    res.json({ jobs });
  });

  app.post('/api/publish/posts/:postId/reschedule', (req, res) => {
    const { scheduledAt } = req.body as { scheduledAt?: string };
    if (!scheduledAt) {
      res.status(400).json({ error: 'scheduledAt is required.' });
      return;
    }
    const jobs = publishingEngine.reschedulePostJobs(req.params.postId, scheduledAt);
    res.json({ jobs });
  });

  app.delete('/api/publish/posts/:postId', (req, res) => {
    publishingEngine.deletePostJobs(req.params.postId);
    res.json({ deleted: true });
  });

  // ---------------------------------------------------------------------------
  // Frontend Serving (Vite dev middleware or built dist/)
  // ---------------------------------------------------------------------------
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DingDong server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start DingDong server:', err);
  process.exit(1);
});
