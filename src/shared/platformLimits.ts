/**
 * DingDong — Centralized Social Platform Capabilities & Limits
 *
 * IMPORTANT — VERIFY BEFORE GOING LIVE:
 * Social media platforms periodically change maximum video durations, file size
 * limits, aspect ratios, caption lengths, and API publishing policies.
 * Before switching USE_MOCK_ADAPTERS=false for any platform, verify every value
 * below against that platform's current official developer documentation:
 *  - Facebook Pages / Reels: https://developers.facebook.com/docs/video-api/
 *  - Instagram Graph API:    https://developers.facebook.com/docs/instagram-platform/content-publishing
 *  - TikTok Content Posting: https://developers.tiktok.com/doc/content-posting-api-get-started
 *  - YouTube Data API v3:    https://developers.google.com/youtube/v3/docs/videos/insert
 *  - LinkedIn Posts API:     https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api
 *  - X API v2 Media Upload:  https://developer.x.com/en/docs/x-api/media/upload-media/introduction
 */

import type { PlatformCapabilities, PlatformId } from './types.ts';

export const PLATFORM_ORDER: PlatformId[] = [
  'facebook',
  'instagram',
  'tiktok',
  'youtube',
  'linkedin',
  'x',
];

export const PLATFORM_LIMITS: Record<PlatformId, PlatformCapabilities> = {
  facebook: {
    platform: 'facebook',
    displayName: 'Facebook Page',
    shortName: 'Facebook',
    supportedMediaTypes: ['video/mp4', 'video/quicktime'],
    minDurationSec: 1,
    maxDurationSec: 240 * 60, // Verify: standard Facebook Page video up to 240 min; Reels up to 90s
    maxFileSizeMb: 1024, // Verify: Graph API chunked upload supports up to 10GB; capped at 1GB here for mobile-first UX
    recommendedAspectRatios: ['9:16', '4:5', '16:9', '1:1'],
    supportedAspectRatios: ['9:16', '4:5', '1:1', '4:3', '16:9'],
    maxCaptionLength: 63206, // Verify: Meta Graph API description cap
    maxHashtagsRecommended: 5,
    supportsTitle: false,
    privacyOptions: ['PUBLIC'],
    supportsNativeScheduling: true,
    requiresPublicMediaUrl: false,
    multiDestinationLogin: true,
    plainLanguageRequirements:
      'You need a Facebook Business Page (not a personal profile). One Meta login lets you choose which Facebook Pages and linked Instagram accounts to connect.',
    setupGuideBullets: [
      'Make sure you are an Admin or Full Control editor on the Facebook Page.',
      'Personal Facebook profiles cannot receive automated posts.',
      'During sign-in, select all Pages you want DingDong to post to.',
    ],
    helpLinkLabel: 'How to create a Facebook Page',
  },

  instagram: {
    platform: 'instagram',
    displayName: 'Instagram Professional',
    shortName: 'Instagram',
    supportedMediaTypes: ['video/mp4', 'video/quicktime'],
    minDurationSec: 3,
    maxDurationSec: 15 * 60, // Verify: Instagram Reels API max 15 min (recommended 90s for best reach)
    maxFileSizeMb: 1000, // Verify: Graph API Reels container max 1GB
    recommendedAspectRatios: ['9:16', '4:5'],
    supportedAspectRatios: ['9:16', '4:5', '1:1', '16:9'],
    maxCaptionLength: 2200, // Verify: Instagram caption cap
    maxHashtagsRecommended: 10,
    supportsTitle: false,
    privacyOptions: ['PUBLIC'],
    supportsNativeScheduling: false,
    requiresPublicMediaUrl: true, // Instagram container creation requires a publicly reachable HTTPS video URL (use short-lived signed Cloud Storage URL)
    multiDestinationLogin: true,
    plainLanguageRequirements:
      'Instagram only allows posting from Professional (Business or Creator) accounts that are linked to a Facebook Page.',
    setupGuideBullets: [
      'Open Instagram → Settings → Account type and tools → Switch to Professional account (free).',
      'Link that Instagram Professional account to your Facebook Page in Meta Accounts Center.',
      'Videos publish as Instagram Reels.',
    ],
    helpLinkLabel: 'Switch to an Instagram Professional account',
  },

  tiktok: {
    platform: 'tiktok',
    displayName: 'TikTok',
    shortName: 'TikTok',
    supportedMediaTypes: ['video/mp4', 'video/webm', 'video/quicktime'],
    minDurationSec: 3,
    maxDurationSec: 10 * 60, // Verify: TikTok Content Posting API up to 10 min
    maxFileSizeMb: 500, // Verify: TikTok chunked upload limit
    recommendedAspectRatios: ['9:16'],
    supportedAspectRatios: ['9:16', '1:1', '16:9'],
    maxCaptionLength: 2200, // Verify: TikTok post caption cap
    maxHashtagsRecommended: 6,
    supportsTitle: false,
    privacyOptions: [
      'PUBLIC_TO_EVERYONE',
      'MUTUAL_FOLLOW_FRIENDS',
      'FOLLOWER_OF_CREATOR',
      'SELF_ONLY',
    ],
    supportsNativeScheduling: false,
    requiresPublicMediaUrl: false,
    multiDestinationLogin: false,
    plainLanguageRequirements:
      'Connect your existing TikTok account. You will pick who can view each video (Everyone, Friends, or Only Me) right inside DingDong before posting.',
    setupGuideBullets: [
      'TikTok requires showing your account’s privacy and comment settings before every post.',
      'Note for app owners: Unaudited TikTok apps can only post privately (Only Me) until TikTok approves your app audit.',
    ],
    helpLinkLabel: 'TikTok posting permissions guide',
  },

  youtube: {
    platform: 'youtube',
    displayName: 'YouTube Channel',
    shortName: 'YouTube',
    supportedMediaTypes: ['video/mp4', 'video/quicktime', 'video/webm'],
    minDurationSec: 1,
    maxDurationSec: 12 * 60 * 60, // Verify: Verified YouTube channels support up to 12 hours; unverified up to 15 min
    maxFileSizeMb: 2048, // Verify: YouTube supports larger files; capped at 2GB for web/mobile safety
    recommendedAspectRatios: ['9:16', '16:9'],
    supportedAspectRatios: ['9:16', '16:9', '4:3', '1:1'],
    maxCaptionLength: 5000, // Verify: YouTube video description cap
    maxHashtagsRecommended: 5,
    supportsTitle: true,
    maxTitleLength: 100, // Verify: YouTube video title cap
    privacyOptions: ['public', 'unlisted', 'private'],
    supportsNativeScheduling: true,
    requiresPublicMediaUrl: false,
    multiDestinationLogin: false,
    plainLanguageRequirements:
      'Connect the Google account that owns your YouTube channel. Vertical videos under 3 minutes are automatically treated as YouTube Shorts.',
    setupGuideBullets: [
      'Every YouTube video needs a short title (up to 100 characters).',
      'Vertical 9:16 clips publish automatically as YouTube Shorts.',
      'Note for app owners: Unverified Google API projects may be restricted to private uploads until Google completes API audit.',
    ],
    helpLinkLabel: 'How YouTube Shorts work',
  },

  linkedin: {
    platform: 'linkedin',
    displayName: 'LinkedIn',
    shortName: 'LinkedIn',
    supportedMediaTypes: ['video/mp4'],
    minDurationSec: 3,
    maxDurationSec: 10 * 60, // Verify: LinkedIn native video API max 10 min
    maxFileSizeMb: 200, // Verify: LinkedIn standard video upload max 200MB (verify current Posts API limit)
    recommendedAspectRatios: ['16:9', '1:1', '9:16'],
    supportedAspectRatios: ['16:9', '1:1', '4:5', '9:16'],
    maxCaptionLength: 3000, // Verify: LinkedIn commentary cap
    maxHashtagsRecommended: 5,
    supportsTitle: false,
    privacyOptions: ['PUBLIC', 'CONNECTIONS'],
    supportsNativeScheduling: false,
    requiresPublicMediaUrl: false,
    multiDestinationLogin: true,
    plainLanguageRequirements:
      'Connect your personal LinkedIn profile, your Company Page, or both. You will choose which ones to link after signing in.',
    setupGuideBullets: [
      'To post to a Company Page, you must be a Super Admin or Content Admin on that Page.',
      'MP4 video under 200 MB gives the fastest, cleanest playback on LinkedIn.',
    ],
    helpLinkLabel: 'Managing LinkedIn Company Page admins',
  },

  x: {
    platform: 'x',
    displayName: 'X (Twitter)',
    shortName: 'X',
    supportedMediaTypes: ['video/mp4'],
    minDurationSec: 1,
    maxDurationSec: 140, // Verify: Standard X API video limit is 2m 20s (140s) for non-Premium accounts
    maxFileSizeMb: 512, // Verify: X chunked media upload max 512MB
    recommendedAspectRatios: ['16:9', '1:1', '9:16'],
    supportedAspectRatios: ['16:9', '1:1', '9:16', '4:5'],
    maxCaptionLength: 280, // Verify: Standard X post character limit
    maxHashtagsRecommended: 3,
    supportsTitle: false,
    privacyOptions: ['PUBLIC'],
    supportsNativeScheduling: false,
    requiresPublicMediaUrl: false,
    multiDestinationLogin: false,
    plainLanguageRequirements:
      'Connect your X account to post short video clips up to 2 minutes 20 seconds with a punchy 280-character caption.',
    setupGuideBullets: [
      'Keep captions under 280 characters (use the X tab in Create Post to shorten automatically with AI).',
      'Note for app owners: X API v2 posting requires a paid Basic or Pro developer tier for reliable production volume.',
    ],
    helpLinkLabel: 'X video & caption guidelines',
  },
};
