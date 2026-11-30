/**
 * DingDong — Mock Social Platform Adapters (All 6 Platforms)
 *
 * Implements SocialPlatformAdapter for Facebook, Instagram, TikTok, YouTube,
 * LinkedIn, and X so the entire OAuth, multi-destination picker, pre-flight
 * validation, token refresh, and asynchronous publishing workflow runs end-to-end
 * today without waiting on platform app approvals.
 */

import crypto from 'node:crypto';
import { PLATFORM_LIMITS } from '../../src/shared/platformLimits.ts';
import type {
  ConnectedAccount,
  MediaItem,
  PlatformId,
  PostDraft,
  PublishJob,
  PublishResult,
  PublishStatus,
  SocialPlatformAdapter,
  TikTokPrivacyOption,
  ValidationIssue,
  ValidationResult,
} from '../../src/shared/types.ts';

export class PlatformPublishError extends Error {
  readonly code: string;
  readonly isPermanent: boolean;
  readonly suggestedFix: string;

  constructor(
    message: string,
    opts: { code: string; isPermanent: boolean; suggestedFix: string }
  ) {
    super(message);
    this.name = 'PlatformPublishError';
    this.code = opts.code;
    this.isPermanent = opts.isPermanent;
    this.suggestedFix = opts.suggestedFix;
  }
}

export interface MockDestinationCandidate {
  externalAccountId: string;
  platform: PlatformId;
  accountName: string;
  handle: string;
  accountType: string;
  avatarUrl: string;
  creatorPrivacyOptions?: TikTokPrivacyOption[];
}

export function getMockDestinationsForPlatform(
  platform: PlatformId,
  businessName = 'Jozi Crown Hair & Beauty'
): MockDestinationCandidate[] {
  const slug = businessName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 18) || 'mybusiness';

  switch (platform) {
    case 'facebook':
      return [
        {
          externalAccountId: `fb_page_main_${slug}`,
          platform: 'facebook',
          accountName: `${businessName} — Rosebank`,
          handle: `fb.com/${slug}za`,
          accountType: 'Facebook Page',
          avatarUrl: '/src/assets/images/salon_owner_avatar_1796041182266.jpg',
        },
        {
          externalAccountId: `fb_page_store_${slug}`,
          platform: 'facebook',
          accountName: `${businessName} Hair Care Shop`,
          handle: `fb.com/${slug}shop`,
          accountType: 'Facebook Page',
          avatarUrl: '/src/assets/images/salon_products_flatlay_1796041180774.jpg',
        },
      ];
    case 'instagram':
      return [
        {
          externalAccountId: `ig_biz_main_${slug}`,
          platform: 'instagram',
          accountName: businessName,
          handle: `@${slug}.jhb`,
          accountType: 'Instagram Business',
          avatarUrl: '/src/assets/images/salon_owner_avatar_1796041182266.jpg',
        },
        {
          externalAccountId: `ig_creator_${slug}`,
          platform: 'instagram',
          accountName: `${businessName} Studio Reels`,
          handle: `@${slug}.studio`,
          accountType: 'Instagram Creator',
          avatarUrl: '/src/assets/images/salon_braids_reel_1796041178529.jpg',
        },
      ];
    case 'tiktok':
      return [
        {
          externalAccountId: `tt_creator_${slug}`,
          platform: 'tiktok',
          accountName: businessName,
          handle: `@${slug}za`,
          accountType: 'TikTok Business Account',
          avatarUrl: '/src/assets/images/salon_owner_avatar_1796041182266.jpg',
          creatorPrivacyOptions: [
            'PUBLIC_TO_EVERYONE',
            'MUTUAL_FOLLOW_FRIENDS',
            'FOLLOWER_OF_CREATOR',
            'SELF_ONLY',
          ],
        },
      ];
    case 'youtube':
      return [
        {
          externalAccountId: `yt_chan_${slug}`,
          platform: 'youtube',
          accountName: `${businessName} TV`,
          handle: `@${slug}tv`,
          accountType: 'YouTube Channel',
          avatarUrl: '/src/assets/images/salon_silkpress_thumb_1796041179115.jpg',
        },
      ];
    case 'linkedin':
      return [
        {
          externalAccountId: `li_company_${slug}`,
          platform: 'linkedin',
          accountName: `${businessName} (Pty) Ltd`,
          handle: `linkedin.com/company/${slug}`,
          accountType: 'Company Page',
          avatarUrl: '/src/assets/images/salon_products_flatlay_1796041180774.jpg',
        },
        {
          externalAccountId: `li_person_${slug}`,
          platform: 'linkedin',
          accountName: 'Lerato Mokoena (Founder)',
          handle: 'linkedin.com/in/lerato-mokoena-jhb',
          accountType: 'Personal Profile',
          avatarUrl: '/src/assets/images/salon_owner_avatar_1796041182266.jpg',
        },
      ];
    case 'x':
      return [
        {
          externalAccountId: `x_acct_${slug}`,
          platform: 'x',
          accountName: businessName,
          handle: `@${slug}_sa`,
          accountType: 'X Business Account',
          avatarUrl: '/src/assets/images/salon_owner_avatar_1796041182266.jpg',
        },
      ];
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class MockSocialAdapter implements SocialPlatformAdapter {
  readonly id: PlatformId;
  readonly displayName: string;
  readonly capabilities;

  constructor(platform: PlatformId) {
    this.id = platform;
    this.capabilities = PLATFORM_LIMITS[platform];
    this.displayName = this.capabilities.displayName;
  }

  async getAuthUrl(
    workspaceId: string,
    state: string,
    codeChallenge?: string
  ): Promise<string> {
    const params = new URLSearchParams({
      platform: this.id,
      workspaceId,
      state,
      ...(codeChallenge ? { code_challenge: codeChallenge, code_challenge_method: 'S256' } : {}),
    });
    return `/mock-oauth-consent?${params.toString()}`;
  }

  async handleCallback(
    _code: string,
    state: string,
    selectedExternalIds?: string[],
    workspaceId = 'demo_ws_jozi_crown',
    businessName = 'Jozi Crown Hair & Beauty'
  ) {
    await delay(300);
    const candidates = getMockDestinationsForPlatform(this.id, businessName);
    const chosen =
      selectedExternalIds && selectedExternalIds.length > 0
        ? candidates.filter((c) => selectedExternalIds.includes(c.externalAccountId))
        : [candidates[0]];

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000).toISOString();

    const tokensByExternalId: Record<
      string,
      { accessToken: string; refreshToken?: string; expiresAt: string; scopes: string[] }
    > = {};

    const accounts = chosen.map((c) => {
      const accountId = `acc_${this.id}_${crypto.randomBytes(4).toString('hex')}`;
      tokensByExternalId[c.externalAccountId] = {
        accessToken: `mock_access_${this.id}_${crypto.randomBytes(12).toString('hex')}`,
        refreshToken: `mock_refresh_${this.id}_${crypto.randomBytes(12).toString('hex')}`,
        expiresAt,
        scopes: ['publish_video', 'read_account_basic'],
      };
      return {
        id: accountId,
        workspaceId,
        platform: this.id,
        externalAccountId: c.externalAccountId,
        accountName: c.accountName,
        handle: c.handle,
        accountType: c.accountType,
        avatarUrl: c.avatarUrl,
        health: 'ok' as const,
        connectedAt: now.toISOString(),
        expiresAt,
        creatorPrivacyOptions: c.creatorPrivacyOptions,
      };
    });

    // State is verified by caller via tokenVault.consumeOAuthState
    void state;
    return { accounts, tokensByExternalId };
  }

  async refreshToken(
    account: ConnectedAccount,
    currentTokens: { accessToken: string; refreshToken?: string }
  ) {
    await delay(250);
    // Simulate occasional refresh failure if account was flagged reconnect_needed without re-auth
    if (!currentTokens.refreshToken && account.health === 'reconnect_needed') {
      throw new PlatformPublishError(
        `Your ${this.displayName} connection expired and could not be renewed automatically.`,
        {
          code: 'REFRESH_FAILED',
          isPermanent: true,
          suggestedFix: `Open Connected Accounts, click Reconnect on ${this.displayName}, then try again.`,
        }
      );
    }

    const newExpiresAt = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString();
    return {
      accountPatch: {
        health: 'ok' as const,
        expiresAt: newExpiresAt,
      },
      tokens: {
        accessToken: `mock_refreshed_${this.id}_${crypto.randomBytes(12).toString('hex')}`,
        refreshToken:
          currentTokens.refreshToken ??
          `mock_refresh_${this.id}_${crypto.randomBytes(12).toString('hex')}`,
        expiresAt: newExpiresAt,
        scopes: ['publish_video', 'read_account_basic'],
      },
    };
  }

  async validatePost(post: PostDraft, account: ConnectedAccount): Promise<ValidationResult> {
    const issues: ValidationIssue[] = [];
    const caps = this.capabilities;
    const override = post.overrides?.[this.id];
    const effectiveCaption = (override?.caption ?? post.mainCaption ?? '').trim();

    if (account.health === 'reconnect_needed') {
      issues.push({
        severity: 'error',
        field: 'connection',
        message: `Your ${caps.displayName} connection expired. Reconnect it before publishing.`,
      });
    } else if (account.health === 'expiring_soon') {
      issues.push({
        severity: 'warning',
        field: 'connection',
        message: `Your ${caps.displayName} connection expires soon — consider reconnecting after this post.`,
      });
    }

    if (effectiveCaption.length > caps.maxCaptionLength) {
      issues.push({
        severity: 'error',
        field: 'caption',
        message: `Caption is ${effectiveCaption.length} characters, over ${caps.shortName}’s ${caps.maxCaptionLength}-character limit.`,
      });
    }

    if (caps.supportsTitle) {
      const title = (override?.youtubeTitle ?? '').trim();
      if (!title) {
        issues.push({
          severity: 'error',
          field: 'youtubeTitle',
          message: 'YouTube requires a video title (use the YouTube tab or click Generate YouTube title).',
        });
      } else if (caps.maxTitleLength && title.length > caps.maxTitleLength) {
        issues.push({
          severity: 'error',
          field: 'youtubeTitle',
          message: `YouTube title exceeds ${caps.maxTitleLength} characters.`,
        });
      }
    }

    if (this.id === 'tiktok' && !override?.tiktokPrivacy) {
      issues.push({
        severity: 'warning',
        field: 'tiktokPrivacy',
        message: 'TikTok audience privacy will default to Everyone unless changed in the TikTok tab.',
      });
    }

    if (post.media) {
      const sizeMb = post.media.fileSizeBytes / (1024 * 1024);
      if (sizeMb > caps.maxFileSizeMb) {
        issues.push({
          severity: 'error',
          field: 'media',
          message: `Video is ${sizeMb.toFixed(0)} MB — ${caps.shortName} supports up to ${caps.maxFileSizeMb} MB.`,
        });
      }
      if (post.media.durationSec > caps.maxDurationSec) {
        issues.push({
          severity: 'error',
          field: 'media',
          message: `Video duration (${Math.round(post.media.durationSec)}s) exceeds ${caps.shortName}’s limit (${caps.maxDurationSec}s).`,
        });
      }
      if (
        post.media.aspectRatio &&
        !caps.recommendedAspectRatios.includes(post.media.aspectRatio)
      ) {
        issues.push({
          severity: 'warning',
          field: 'aspectRatio',
          message: `${post.media.aspectRatio} may be cropped on ${caps.shortName} (recommended: ${caps.recommendedAspectRatios.join(', ')}).`,
        });
      }
    }

    return {
      valid: !issues.some((i) => i.severity === 'error'),
      accountId: account.id,
      platform: this.id,
      accountName: account.accountName,
      issues,
    };
  }

  async publishVideo(
    job: PublishJob,
    account: ConnectedAccount,
    _media: MediaItem,
    _accessToken: string
  ): Promise<PublishResult> {
    // Realistic simulated upload + platform transcoding delay (900ms–2200ms)
    await delay(900 + Math.floor(Math.random() * 1300));

    // Permanent error if account needs reconnection
    if (account.health === 'reconnect_needed') {
      throw new PlatformPublishError(
        `Your ${this.displayName} connection expired.`,
        {
          code: 'TOKEN_EXPIRED',
          isPermanent: true,
          suggestedFix: `Reconnect ${this.displayName} in Connected Accounts and press Retry.`,
        }
      );
    }

    // Check caption length safety
    if (job.captionUsed.length > this.capabilities.maxCaptionLength) {
      throw new PlatformPublishError(
        `${this.displayName} rejected the caption because it exceeds ${this.capabilities.maxCaptionLength} characters.`,
        {
          code: 'CAPTION_TOO_LONG',
          isPermanent: true,
          suggestedFix: `Shorten the ${this.capabilities.shortName} caption and retry.`,
        }
      );
    }

    // Simulate realistic occasional transient error on first attempt (~12% chance)
    // so exponential backoff retry logic is genuinely demonstrated in live use
    if (job.attempts === 1 && Math.random() < 0.12) {
      throw new PlatformPublishError(
        `${this.displayName} is temporarily busy (rate limit reached).`,
        {
          code: 'RATE_LIMITED',
          isPermanent: false,
          suggestedFix: 'DingDong will automatically retry in a few seconds.',
        }
      );
    }

    const shortId = crypto.randomBytes(5).toString('hex');
    const urlMap: Record<PlatformId, string> = {
      facebook: `https://www.facebook.com/reel/${shortId}`,
      instagram: `https://www.instagram.com/reel/${shortId}/`,
      tiktok: `https://www.tiktok.com/@${account.handle?.replace('@', '') || 'creator'}/video/${shortId}`,
      youtube: `https://youtube.com/shorts/${shortId}`,
      linkedin: `https://www.linkedin.com/feed/update/urn:li:ugcPost:${shortId}`,
      x: `https://x.com/${account.handle?.replace('@', '') || 'account'}/status/${shortId}`,
    };

    return {
      platformPostId: `${this.id}_${shortId}`,
      platformPostUrl: urlMap[this.id],
      publishedAt: new Date().toISOString(),
    };
  }

  async getPostStatus(
    job: PublishJob,
    _account: ConnectedAccount,
    _accessToken: string
  ): Promise<PublishStatus> {
    return {
      status: job.status === 'published' ? 'published' : 'processing',
      platformPostUrl: job.platformPostUrl,
    };
  }

  async disconnect(_account: ConnectedAccount): Promise<void> {
    await delay(150);
  }
}
