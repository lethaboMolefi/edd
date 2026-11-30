/**
 * DingDong — Platform Adapter Registry
 *
 * Adding a new social platform later requires ONLY:
 *  1. Add its capabilities in /src/shared/platformLimits.ts
 *  2. Implement SocialPlatformAdapter
 *  3. Register it in MOCK_ADAPTERS / REAL_ADAPTERS below
 */

import type { PlatformId, SocialPlatformAdapter } from '../../src/shared/types.ts';
import { MockSocialAdapter } from './mockAdapters.ts';
import {
  FacebookRealAdapter,
  InstagramRealAdapter,
  LinkedInRealAdapter,
  TikTokRealAdapter,
  XRealAdapter,
  YouTubeRealAdapter,
} from './realAdapterSkeletons.ts';

const MOCK_ADAPTERS: Record<PlatformId, SocialPlatformAdapter> = {
  facebook: new MockSocialAdapter('facebook'),
  instagram: new MockSocialAdapter('instagram'),
  tiktok: new MockSocialAdapter('tiktok'),
  youtube: new MockSocialAdapter('youtube'),
  linkedin: new MockSocialAdapter('linkedin'),
  x: new MockSocialAdapter('x'),
};

const REAL_ADAPTERS: Record<PlatformId, SocialPlatformAdapter> = {
  facebook: new FacebookRealAdapter(),
  instagram: new InstagramRealAdapter(),
  tiktok: new TikTokRealAdapter(),
  youtube: new YouTubeRealAdapter(),
  linkedin: new LinkedInRealAdapter(),
  x: new XRealAdapter(),
};

export function isMockMode(): boolean {
  return process.env.USE_MOCK_ADAPTERS !== 'false';
}

export function getPlatformAdapter(platform: PlatformId): SocialPlatformAdapter {
  return isMockMode() ? MOCK_ADAPTERS[platform] : REAL_ADAPTERS[platform];
}

export function getAllPlatformAdapters(): SocialPlatformAdapter[] {
  const map = isMockMode() ? MOCK_ADAPTERS : REAL_ADAPTERS;
  return Object.values(map);
}
