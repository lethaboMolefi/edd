import React from 'react';
import type { PlatformId } from '../../../shared/types.ts';

const PLATFORM_BG: Record<PlatformId, string> = {
  facebook: '#1877F2',
  instagram: '#E1306C',
  tiktok: '#0F172A',
  youtube: '#FF0000',
  linkedin: '#0A66C2',
  x: '#0F172A',
};

export function PlatformIcon({
  platform,
  size = 'md',
}: {
  platform: PlatformId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const box =
    size === 'xs'
      ? 'w-5 h-5 rounded'
      : size === 'sm'
      ? 'w-7 h-7 rounded-md'
      : size === 'lg'
      ? 'w-11 h-11 rounded-xl'
      : 'w-9 h-9 rounded-lg';

  const svgSize =
    size === 'xs'
      ? 'w-3 h-3'
      : size === 'sm'
      ? 'w-3.5 h-3.5'
      : size === 'lg'
      ? 'w-5 h-5'
      : 'w-4 h-4';

  return (
    <span
      className={`${box} inline-flex items-center justify-center text-white shrink-0`}
      style={{ backgroundColor: PLATFORM_BG[platform] }}
      aria-hidden="true"
    >
      {platform === 'facebook' && (
        <svg viewBox="0 0 24 24" fill="currentColor" className={svgSize}>
          <path d="M13.5 22v-8.2h2.8l.4-3.2h-3.2V8.5c0-.9.3-1.6 1.6-1.6h1.7V4.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.4H7.5v3.2h2.7V22h3.3z" />
        </svg>
      )}
      {platform === 'instagram' && (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={svgSize}>
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      )}
      {platform === 'tiktok' && (
        <svg viewBox="0 0 24 24" fill="currentColor" className={svgSize}>
          <path d="M16.6 5.8A4.6 4.6 0 0 1 15 2.5h-3.1v12.8a2.6 2.6 0 1 1-1.8-2.5V9.6a5.7 5.7 0 1 0 4.9 5.7V8.7a7.7 7.7 0 0 0 4.5 1.4V7a4.6 4.6 0 0 1-2.9-1.2z" />
        </svg>
      )}
      {platform === 'youtube' && (
        <svg viewBox="0 0 24 24" fill="currentColor" className={svgSize}>
          <path d="M21.6 7.2a2.8 2.8 0 0 0-2-2C17.8 4.7 12 4.7 12 4.7s-5.8 0-7.6.5a2.8 2.8 0 0 0-2 2C2 9 2 12 2 12s0 3 .4 4.8a2.8 2.8 0 0 0 2 2c1.8.5 7.6.5 7.6.5s5.8 0 7.6-.5a2.8 2.8 0 0 0 2-2C22 15 22 12 22 12s0-3-.4-4.8zM10 15.2V8.8L15.5 12 10 15.2z" />
        </svg>
      )}
      {platform === 'linkedin' && (
        <svg viewBox="0 0 24 24" fill="currentColor" className={svgSize}>
          <path d="M6.5 8.5H3.3V19h3.2V8.5zM4.9 3.5a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8zM20.7 12.9c0-3.1-1.7-4.7-4.1-4.7-1.9 0-2.8 1-3.3 1.8V8.5h-3.2V19h3.2v-5.6c0-1.5.3-2.9 2.1-2.9 1.8 0 1.8 1.7 1.8 3V19h3.2v-6.1z" />
        </svg>
      )}
      {platform === 'x' && (
        <svg viewBox="0 0 24 24" fill="currentColor" className={svgSize}>
          <path d="M18.2 3h3l-6.6 7.5L22.3 21h-6.1l-4.8-6.2L6 21H3l7-8L2.7 3H9l4.3 5.7L18.2 3zm-1.1 16.2h1.7L8 4.7H6.2l10.9 14.5z" />
        </svg>
      )}
    </span>
  );
}
