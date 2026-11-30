/**
 * DingDong — Production Social Platform Adapter Skeletons
 *
 * Flip USE_MOCK_ADAPTERS=false in .env after registering developer apps and
 * completing each platform's OAuth & API implementation below.
 *
 * Adding a new platform later (e.g. Threads, Pinterest) requires ONLY:
 *  1. Add capabilities to /src/shared/platformLimits.ts
 *  2. Implement SocialPlatformAdapter below
 *  3. Register it in /server/adapters/registry.ts
 */

import { PLATFORM_LIMITS } from '../../src/shared/platformLimits.ts';
import type {
  ConnectedAccount,
  MediaItem,
  PlatformId,
  PostDraft,
  PublishJob,
  PublishResult,
  SocialPlatformAdapter,
  ValidationResult,
} from '../../src/shared/types.ts';
import { MockSocialAdapter, PlatformPublishError } from './mockAdapters.ts';

function notConfiguredError(platformName: string, envHint: string): PlatformPublishError {
  return new PlatformPublishError(
    `${platformName} live publishing is not configured yet.`,
    {
      code: 'ADAPTER_NOT_CONFIGURED',
      isPermanent: true,
      suggestedFix: `Set ${envHint} in your server environment or switch USE_MOCK_ADAPTERS=true for demo mode.`,
    }
  );
}

/**
 * 1. Facebook Pages — Meta Graph API v21+
 * Official Flow:
 *  - OAuth URL: https://www.facebook.com/v21.0/dialog/oauth
 *    Least-privilege scopes: pages_show_list, pages_read_engagement, pages_manage_posts
 *  - Callback: Exchange code -> short-lived user token -> long-lived user token ->
 *    GET /me/accounts to list Pages and fetch Page Access Tokens (encrypt & store server-side).
 *  - Publish Video: POST https://graph-video.facebook.com/v21.0/{page-id}/videos
 *    (or Reels 3-step upload: start -> upload -> finish).
 */
export class FacebookRealAdapter implements SocialPlatformAdapter {
  readonly id: PlatformId = 'facebook';
  readonly displayName = PLATFORM_LIMITS.facebook.displayName;
  readonly capabilities = PLATFORM_LIMITS.facebook;

  async getAuthUrl(_workspaceId: string, state: string): Promise<string> {
    const appId = process.env.META_APP_ID;
    const redirectUri = process.env.META_REDIRECT_URI;
    if (!appId || !redirectUri) throw notConfiguredError(this.displayName, 'META_APP_ID and META_REDIRECT_URI');
    const params = new URLSearchParams({
      client_id: appId,
      redirect_uri: redirectUri,
      state,
      scope: 'pages_show_list,pages_read_engagement,pages_manage_posts',
      response_type: 'code',
    });
    return `https://www.facebook.com/v21.0/dialog/oauth?${params.toString()}`;
  }

  async handleCallback(): Promise<never> {
    // TODO: Exchange code at https://graph.facebook.com/v21.0/oauth/access_token
    // TODO: Exchange for long-lived token and fetch /me/accounts (Page list)
    throw notConfiguredError(this.displayName, 'META_APP_ID / META_APP_SECRET');
  }

  async refreshToken(): Promise<never> {
    // TODO: Refresh long-lived Meta token via fb_exchange_token grant before 60-day expiry
    throw notConfiguredError(this.displayName, 'META_APP_SECRET');
  }

  async validatePost(post: PostDraft, account: ConnectedAccount): Promise<ValidationResult> {
    return new MockSocialAdapter('facebook').validatePost(post, account);
  }

  async publishVideo(_job: PublishJob, _account: ConnectedAccount, _media: MediaItem): Promise<PublishResult> {
    // TODO: POST /{page-id}/video_reels?upload_phase=start -> upload binary -> upload_phase=finish
    throw notConfiguredError(this.displayName, 'META_APP_ID / META_APP_SECRET');
  }

  async disconnect(): Promise<void> {
    // TODO: DELETE /me/permissions with stored token and erase from KMS/oauthSecrets
  }
}

/**
 * 2. Instagram Professional — Meta Graph API (Instagram Content Publishing)
 * Official Flow:
 *  - Requires an Instagram Professional (Business or Creator) account linked to a Facebook Page.
 *  - Least-privilege scopes: instagram_basic, instagram_content_publish, pages_show_list
 *  - Two-step Container Publish Flow:
 *      Step 1: Generate a short-lived signed Cloud Storage HTTPS URL (e.g. 15 min TTL) for the video.
 *      Step 2: POST /{ig-user-id}/media with media_type=REELS, video_url=<signedUrl>, caption=<text>
 *              -> returns creation_id.
 *      Step 3: Poll GET /{creation_id}?fields=status_code until FINISHED.
 *      Step 4: POST /{ig-user-id}/media_publish with creation_id -> returns published media ID.
 */
export class InstagramRealAdapter implements SocialPlatformAdapter {
  readonly id: PlatformId = 'instagram';
  readonly displayName = PLATFORM_LIMITS.instagram.displayName;
  readonly capabilities = PLATFORM_LIMITS.instagram;

  async getAuthUrl(_workspaceId: string, state: string): Promise<string> {
    const appId = process.env.META_APP_ID;
    const redirectUri = process.env.META_REDIRECT_URI;
    if (!appId || !redirectUri) throw notConfiguredError(this.displayName, 'META_APP_ID and META_REDIRECT_URI');
    const params = new URLSearchParams({
      client_id: appId,
      redirect_uri: redirectUri,
      state,
      scope: 'instagram_basic,instagram_content_publish,pages_show_list',
      response_type: 'code',
    });
    return `https://www.facebook.com/v21.0/dialog/oauth?${params.toString()}`;
  }

  async handleCallback(): Promise<never> {
    // TODO: Exchange code -> query /me/accounts?fields=instagram_business_account{id,username,profile_picture_url}
    throw notConfiguredError(this.displayName, 'META_APP_ID / META_APP_SECRET');
  }

  async refreshToken(): Promise<never> {
    throw notConfiguredError(this.displayName, 'META_APP_SECRET');
  }

  async validatePost(post: PostDraft, account: ConnectedAccount): Promise<ValidationResult> {
    return new MockSocialAdapter('instagram').validatePost(post, account);
  }

  async publishVideo(): Promise<PublishResult> {
    // TODO: Create short-lived signed GCS URL -> POST /{ig-user-id}/media -> poll status -> POST /media_publish
    throw notConfiguredError(this.displayName, 'META_APP_ID / META_APP_SECRET');
  }

  async disconnect(): Promise<void> {}
}

/**
 * 3. TikTok — Content Posting API v2
 * Official Flow:
 *  - OAuth 2.0 with PKCE: https://www.tiktok.com/v2/auth/authorize/
 *    Least-privilege scopes: user.info.basic, video.publish
 *  - MANDATORY BEFORE POSTING: Call POST /v2/post/publish/creator_info/query/ and
 *    present the creator's allowed privacy_level_options + comment/duet/stitch toggles in UI.
 *  - NOTE: Unaudited TikTok apps are restricted to SELF_ONLY (private) posts until
 *    TikTok approves your Direct Post audit review.
 *  - Publish Flow: POST /v2/post/publish/video/init/ -> PUT chunks to upload_url ->
 *    poll /v2/post/publish/status/fetch/.
 */
export class TikTokRealAdapter implements SocialPlatformAdapter {
  readonly id: PlatformId = 'tiktok';
  readonly displayName = PLATFORM_LIMITS.tiktok.displayName;
  readonly capabilities = PLATFORM_LIMITS.tiktok;

  async getAuthUrl(_workspaceId: string, state: string, codeChallenge?: string): Promise<string> {
    const clientKey = process.env.TIKTOK_CLIENT_KEY;
    const redirectUri = process.env.TIKTOK_REDIRECT_URI;
    if (!clientKey || !redirectUri) throw notConfiguredError(this.displayName, 'TIKTOK_CLIENT_KEY');
    const params = new URLSearchParams({
      client_key: clientKey,
      redirect_uri: redirectUri,
      state,
      scope: 'user.info.basic,video.publish',
      response_type: 'code',
      ...(codeChallenge ? { code_challenge: codeChallenge, code_challenge_method: 'S256' } : {}),
    });
    return `https://www.tiktok.com/v2/auth/authorize/?${params.toString()}`;
  }

  async handleCallback(): Promise<never> {
    // TODO: POST https://open.tiktokapis.com/v2/oauth/token/ then query creator_info
    throw notConfiguredError(this.displayName, 'TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET');
  }

  async refreshToken(): Promise<never> {
    // TODO: POST https://open.tiktokapis.com/v2/oauth/token/ with grant_type=refresh_token
    throw notConfiguredError(this.displayName, 'TIKTOK_CLIENT_SECRET');
  }

  async validatePost(post: PostDraft, account: ConnectedAccount): Promise<ValidationResult> {
    return new MockSocialAdapter('tiktok').validatePost(post, account);
  }

  async publishVideo(): Promise<PublishResult> {
    // TODO: Query creator_info -> /v2/post/publish/video/init/ -> upload chunks -> poll status
    throw notConfiguredError(this.displayName, 'TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET');
  }

  async disconnect(): Promise<void> {
    // TODO: POST https://open.tiktokapis.com/v2/oauth/revoke/
  }
}

/**
 * 4. YouTube — Google OAuth 2.0 + YouTube Data API v3
 * Official Flow:
 *  - OAuth URL: https://accounts.google.com/o/oauth2/v2/auth (access_type=offline, prompt=consent)
 *    Least-privilege scopes: https://www.googleapis.com/auth/youtube.upload, https://www.googleapis.com/auth/youtube.readonly
 *  - Publish Flow: Resumable upload to
 *    https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status
 *  - Short vertical videos (<= 3 min, 9:16) are automatically classified as YouTube Shorts.
 *  - NOTE: Unverified Google API projects created after July 2020 have all uploads locked to
 *    PRIVATE until you pass YouTube API Compliance Audit.
 */
export class YouTubeRealAdapter implements SocialPlatformAdapter {
  readonly id: PlatformId = 'youtube';
  readonly displayName = PLATFORM_LIMITS.youtube.displayName;
  readonly capabilities = PLATFORM_LIMITS.youtube;

  async getAuthUrl(_workspaceId: string, state: string, codeChallenge?: string): Promise<string> {
    const clientId = process.env.YOUTUBE_CLIENT_ID;
    const redirectUri = process.env.YOUTUBE_REDIRECT_URI;
    if (!clientId || !redirectUri) throw notConfiguredError(this.displayName, 'YOUTUBE_CLIENT_ID');
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      state,
      response_type: 'code',
      access_type: 'offline',
      prompt: 'consent',
      scope: 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly',
      ...(codeChallenge ? { code_challenge: codeChallenge, code_challenge_method: 'S256' } : {}),
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  async handleCallback(): Promise<never> {
    // TODO: Exchange code at https://oauth2.googleapis.com/token -> GET /youtube/v3/channels?mine=true
    throw notConfiguredError(this.displayName, 'YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET');
  }

  async refreshToken(): Promise<never> {
    throw notConfiguredError(this.displayName, 'YOUTUBE_CLIENT_SECRET');
  }

  async validatePost(post: PostDraft, account: ConnectedAccount): Promise<ValidationResult> {
    return new MockSocialAdapter('youtube').validatePost(post, account);
  }

  async publishVideo(): Promise<PublishResult> {
    // TODO: Initiate resumable upload session -> stream chunks from Cloud Storage -> return video ID
    throw notConfiguredError(this.displayName, 'YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET');
  }

  async disconnect(): Promise<void> {
    // TODO: POST https://oauth2.googleapis.com/revoke?token=...
  }
}

/**
 * 5. LinkedIn — Posts API + Videos API (Personal Profile & Company Page)
 * Official Flow:
 *  - OAuth URL: https://www.linkedin.com/oauth/v2/authorization
 *    Scopes: openid, profile, w_member_social (personal) + w_organization_social, r_organization_admin (Company Pages; requires Community Management API approval)
 *  - Publish Video:
 *      Step 1: POST /rest/videos?action=initializeUpload -> receives uploadInstructions & video URN.
 *      Step 2: PUT video parts to uploadUrls -> collect ETags.
 *      Step 3: POST /rest/videos?action=finalizeUpload.
 *      Step 4: POST /rest/posts referencing the video URN with author=urn:li:person:... or urn:li:organization:...
 */
export class LinkedInRealAdapter implements SocialPlatformAdapter {
  readonly id: PlatformId = 'linkedin';
  readonly displayName = PLATFORM_LIMITS.linkedin.displayName;
  readonly capabilities = PLATFORM_LIMITS.linkedin;

  async getAuthUrl(_workspaceId: string, state: string): Promise<string> {
    const clientId = process.env.LINKEDIN_CLIENT_ID;
    const redirectUri = process.env.LINKEDIN_REDIRECT_URI;
    if (!clientId || !redirectUri) throw notConfiguredError(this.displayName, 'LINKEDIN_CLIENT_ID');
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: redirectUri,
      state,
      scope: 'openid profile w_member_social w_organization_social r_organization_admin',
    });
    return `https://www.linkedin.com/oauth/v2/authorization?${params.toString()}`;
  }

  async handleCallback(): Promise<never> {
    throw notConfiguredError(this.displayName, 'LINKEDIN_CLIENT_ID / LINKEDIN_CLIENT_SECRET');
  }

  async refreshToken(): Promise<never> {
    throw notConfiguredError(this.displayName, 'LINKEDIN_CLIENT_SECRET');
  }

  async validatePost(post: PostDraft, account: ConnectedAccount): Promise<ValidationResult> {
    return new MockSocialAdapter('linkedin').validatePost(post, account);
  }

  async publishVideo(): Promise<PublishResult> {
    throw notConfiguredError(this.displayName, 'LINKEDIN_CLIENT_ID / LINKEDIN_CLIENT_SECRET');
  }

  async disconnect(): Promise<void> {}
}

/**
 * 6. X (Twitter) — X API v2 OAuth 2.0 PKCE + Chunked Media Upload
 * Official Flow:
 *  - NOTE: X API posting & media uploads require a paid Basic or Pro API tier for production scale.
 *  - OAuth URL: https://x.com/i/oauth2/authorize (PKCE S256 required)
 *    Least-privilege scopes: tweet.write, tweet.read, users.read, media.write, offline.access
 *  - Publish Video:
 *      Step 1: POST /2/media/upload (command=INIT, media_category=tweet_video)
 *      Step 2: APPEND video chunks
 *      Step 3: FINALIZE & poll STATUS until succeeded
 *      Step 4: POST /2/tweets with { text, media: { media_ids: [mediaId] } }
 */
export class XRealAdapter implements SocialPlatformAdapter {
  readonly id: PlatformId = 'x';
  readonly displayName = PLATFORM_LIMITS.x.displayName;
  readonly capabilities = PLATFORM_LIMITS.x;

  async getAuthUrl(_workspaceId: string, state: string, codeChallenge?: string): Promise<string> {
    const clientId = process.env.X_CLIENT_ID;
    const redirectUri = process.env.X_REDIRECT_URI;
    if (!clientId || !redirectUri) throw notConfiguredError(this.displayName, 'X_CLIENT_ID');
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: redirectUri,
      state,
      scope: 'tweet.read tweet.write users.read media.write offline.access',
      ...(codeChallenge ? { code_challenge: codeChallenge, code_challenge_method: 'S256' } : {}),
    });
    return `https://x.com/i/oauth2/authorize?${params.toString()}`;
  }

  async handleCallback(): Promise<never> {
    throw notConfiguredError(this.displayName, 'X_CLIENT_ID / X_CLIENT_SECRET');
  }

  async refreshToken(): Promise<never> {
    throw notConfiguredError(this.displayName, 'X_CLIENT_SECRET');
  }

  async validatePost(post: PostDraft, account: ConnectedAccount): Promise<ValidationResult> {
    return new MockSocialAdapter('x').validatePost(post, account);
  }

  async publishVideo(): Promise<PublishResult> {
    throw notConfiguredError(this.displayName, 'X_CLIENT_ID / X_CLIENT_SECRET');
  }

  async disconnect(): Promise<void> {}
}
