/**
 * DingDong — Video Compatibility & Mobile Data Cost Estimator
 * Evaluates a video's duration, file size, MIME type, and aspect ratio against
 * the centralized PLATFORM_LIMITS config and explains issues in plain language.
 */

import { PLATFORM_LIMITS, PLATFORM_ORDER } from './platformLimits.ts';
import type { PlatformId } from './types.ts';

export type CompatibilityLevel = 'ready' | 'warning' | 'incompatible';

export interface PlatformCompatibility {
  platform: PlatformId;
  displayName: string;
  level: CompatibilityLevel;
  summary: string;
  reasons: string[];
}

export interface VideoMetadataInput {
  fileSizeBytes: number;
  durationSec: number;
  width: number;
  height: number;
  aspectRatio: string;
  mimeType: string;
}

/**
 * Approximate South African prepaid mobile data cost estimate.
 * Average SA prepaid bundle rate is roughly R0.08–R0.12 per MB (~R99 for 1GB).
 * Configurable default: R0.10 per MB.
 */
export const DEFAULT_SA_DATA_RATE_ZAR_PER_MB = 0.1;

export function estimateMobileDataCostZar(
  fileSizeBytes: number,
  ratePerMb = DEFAULT_SA_DATA_RATE_ZAR_PER_MB
): { sizeMb: number; estimatedZar: number; isLarge: boolean } {
  const sizeMb = Math.round((fileSizeBytes / (1024 * 1024)) * 10) / 10;
  const estimatedZar = Math.max(1, Math.round(sizeMb * ratePerMb));
  return {
    sizeMb,
    estimatedZar,
    isLarge: sizeMb >= 50,
  };
}

export function detectAspectRatioLabel(width: number, height: number): string {
  if (!width || !height) return '16:9';
  const ratio = width / height;
  if (Math.abs(ratio - 9 / 16) < 0.08) return '9:16';
  if (Math.abs(ratio - 4 / 5) < 0.08) return '4:5';
  if (Math.abs(ratio - 1) < 0.08) return '1:1';
  if (Math.abs(ratio - 4 / 3) < 0.08) return '4:3';
  if (Math.abs(ratio - 16 / 9) < 0.1) return '16:9';
  return ratio < 1 ? '9:16' : '16:9';
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export function checkVideoCompatibility(
  video: VideoMetadataInput,
  platforms: PlatformId[] = PLATFORM_ORDER
): PlatformCompatibility[] {
  const sizeMb = video.fileSizeBytes / (1024 * 1024);

  return platforms.map((platform) => {
    const caps = PLATFORM_LIMITS[platform];
    const errors: string[] = [];
    const warnings: string[] = [];

    if (sizeMb > caps.maxFileSizeMb) {
      errors.push(
        `File is ${sizeMb.toFixed(0)} MB — ${caps.shortName} allows up to ${caps.maxFileSizeMb} MB.`
      );
    }

    if (video.durationSec > caps.maxDurationSec) {
      errors.push(
        `Video is ${formatDuration(video.durationSec)} — ${caps.shortName} allows up to ${formatDuration(caps.maxDurationSec)}.`
      );
    } else if (video.durationSec > 0 && video.durationSec < caps.minDurationSec) {
      errors.push(
        `Video is too short (${Math.round(video.durationSec)}s) — ${caps.shortName} needs at least ${caps.minDurationSec} seconds.`
      );
    }

    if (video.mimeType && !caps.supportedMediaTypes.includes(video.mimeType)) {
      warnings.push(
        `${caps.shortName} works best with MP4 video (yours is ${video.mimeType.replace('video/', '').toUpperCase()}).`
      );
    }

    if (
      video.aspectRatio &&
      !caps.recommendedAspectRatios.includes(video.aspectRatio)
    ) {
      warnings.push(
        `${video.aspectRatio} may be cropped — ${caps.shortName} prefers ${caps.recommendedAspectRatios.join(' or ')}.`
      );
    }

    if (platform === 'instagram' && video.durationSec > 90 && video.durationSec <= caps.maxDurationSec) {
      warnings.push('Instagram Reels get the best reach when under 90 seconds.');
    }

    if (errors.length > 0) {
      return {
        platform,
        displayName: caps.shortName,
        level: 'incompatible',
        summary: errors[0],
        reasons: [...errors, ...warnings],
      };
    }

    if (warnings.length > 0) {
      return {
        platform,
        displayName: caps.shortName,
        level: 'warning',
        summary: warnings[0],
        reasons: warnings,
      };
    }

    return {
      platform,
      displayName: caps.shortName,
      level: 'ready',
      summary: 'Ready to publish',
      reasons: [],
    };
  });
}
