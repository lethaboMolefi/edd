/**
 * DingDong — Workspace Media Library
 *
 * - Upload new videos with ResumableVideoUploader
 * - Search uploaded videos, inspect instant per-platform compatibility
 * - Reuse any video in Create Post, delete unused files, track storage vs plan limit
 */

import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Film,
  Plus,
  Search,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';
import { checkVideoCompatibility, formatDuration } from '../../../shared/compatibility.ts';
import { formatBytes, formatSaDate, PLANS } from '../../../shared/entitlements.ts';
import { Button, EmptyState, Surface, UsageMeter } from '../../../core/components/ui.tsx';
import { useApp } from '../../../core/context/AppContext.tsx';
import { ResumableVideoUploader } from '../components/ResumableVideoUploader.tsx';

export function MediaLibraryPage() {
  const { activeWorkspace, canEdit, media, deleteMediaItem } = useApp();
  const navigate = useNavigate();

  const [queryText, setQueryText] = useState('');
  const [showUploader, setShowUploader] = useState(false);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return media;
    return media.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.fileName.toLowerCase().includes(q) ||
        m.aspectRatio.toLowerCase().includes(q)
    );
  }, [media, queryText]);

  if (!activeWorkspace) return null;

  const plan = PLANS[activeWorkspace.planId];
  const usedMb = Math.round((activeWorkspace.usage.storageUsedBytes / (1024 * 1024)) * 10) / 10;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Media Library</h1>
          <p className="text-sm text-slate-600 mt-1">
            Upload a video once and reuse it across multiple campaigns without re-spending mobile
            data.
          </p>
        </div>
        {canEdit && (
          <Button onClick={() => setShowUploader((v) => !v)}>
            <Plus className="w-4 h-4" />
            <span>{showUploader ? 'Hide Uploader' : 'Upload Video'}</span>
          </Button>
        )}
      </div>

      {/* Storage Meter + Search */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-center">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search videos by title, filename, or aspect ratio (e.g. 9:16)…"
            className="w-full min-h-[44px] sm:min-h-[40px] pl-10 pr-4 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--color-brand)]/25 focus:border-[var(--color-brand)]"
          />
        </div>
        <Surface className="p-3.5">
          <UsageMeter
            label="Library storage"
            currentLabel={formatBytes(activeWorkspace.usage.storageUsedBytes)}
            limitLabel={
              plan.limits.maxStorageMb >= 1024
                ? `${(plan.limits.maxStorageMb / 1024).toFixed(0)} GB`
                : `${plan.limits.maxStorageMb} MB`
            }
            pct={(usedMb / plan.limits.maxStorageMb) * 100}
          />
        </Surface>
      </div>

      {/* Inline Resumable Uploader */}
      {showUploader && canEdit && (
        <ResumableVideoUploader
          onUploaded={() => {
            setShowUploader(false);
          }}
        />
      )}

      {/* Media Grid */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Film className="w-5 h-5" />}
          title={queryText ? 'No matching videos' : 'Your Media Library is empty'}
          description={
            queryText
              ? 'Try another search keyword or clear the search box.'
              : 'Upload your first video clip to check compatibility across platforms and start posting.'
          }
          action={
            canEdit && !queryText ? (
              <Button onClick={() => setShowUploader(true)}>Upload Your First Video</Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((item) => {
            const compat = checkVideoCompatibility({
              fileSizeBytes: item.fileSizeBytes,
              durationSec: item.durationSec,
              width: item.width,
              height: item.height,
              aspectRatio: item.aspectRatio,
              mimeType: item.mimeType,
            });
            const readyCount = compat.filter((c) => c.level === 'ready').length;
            const warningCount = compat.filter((c) => c.level === 'warning').length;
            const blockedCount = compat.filter((c) => c.level === 'incompatible').length;

            return (
              <Surface key={item.id} className="overflow-hidden flex flex-col justify-between">
                <div>
                  <div className="relative aspect-video bg-slate-900 overflow-hidden">
                    {item.thumbnailUrl ? (
                      <img
                        src={item.thumbnailUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <Film className="w-8 h-8" />
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3 py-2 flex items-center justify-between text-[11px] font-mono tabular-nums text-white">
                      <span>{item.aspectRatio}</span>
                      <span>{formatDuration(item.durationSec)}</span>
                    </div>
                  </div>

                  <div className="p-4 space-y-2.5">
                    <h2 className="text-sm font-semibold text-slate-900 line-clamp-2">
                      {item.title}
                    </h2>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {formatBytes(item.fileSizeBytes)} · {item.width}×{item.height} ·{' '}
                      {formatSaDate(item.createdAt, activeWorkspace.timezone)}
                    </p>

                    {/* Plain-language compatibility summary */}
                    <div className="pt-1 flex flex-wrap items-center gap-3 text-xs">
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {readyCount} ready
                      </span>
                      {warningCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-amber-700">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {warningCount} notice
                        </span>
                      )}
                      {blockedCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-red-700">
                          <XCircle className="w-3.5 h-3.5" />
                          {blockedCount} limit issue
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {canEdit && (
                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <Button
                      size="sm"
                      className="flex-1"
                      onClick={() => navigate(`/create?mediaId=${encodeURIComponent(item.id)}`)}
                    >
                      <Send className="w-3.5 h-3.5" />
                      Use in Post
                    </Button>
                    <button
                      type="button"
                      onClick={() => void deleteMediaItem(item.id)}
                      aria-label={`Delete ${item.title}`}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </Surface>
            );
          })}
        </div>
      )}
    </div>
  );
}
