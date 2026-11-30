/**
 * DingDong — Mobile-First Resumable Video Uploader
 *
 * Features:
 * - Drag-and-drop, tap-to-select, and direct mobile camera recording
 * - Pre-upload file size & approximate South African mobile data cost warning (ZAR)
 * - Client-side video duration, resolution & aspect ratio extraction + cover-frame scrubber
 * - Instant per-platform compatibility checklist in plain language
 * - Chunked resumable upload with Pause/Resume and automatic chunk retry on dropped data
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Pause,
  Play,
  RefreshCw,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import {
  checkVideoCompatibility,
  detectAspectRatioLabel,
  estimateMobileDataCostZar,
  formatDuration,
  type PlatformCompatibility,
} from '../../../shared/compatibility.ts';
import { formatBytes, formatZar } from '../../../shared/entitlements.ts';
import type { MediaItem } from '../../../shared/types.ts';
import { Button, Input } from '../../../core/components/ui.tsx';
import { useApp } from '../../../core/context/AppContext.tsx';
import { PlatformIcon } from './PlatformIcon.tsx';

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

export function ResumableVideoUploader({
  onUploaded,
}: {
  onUploaded?: (media: MediaItem) => void;
}) {
  const { activeWorkspace, addMediaItem, checkWorkspaceEntitlement, showToast } = useApp();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const pausedRef = useRef(false);
  const abortRef = useRef(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [meta, setMeta] = useState<{
    durationSec: number;
    width: number;
    height: number;
    aspectRatio: string;
  } | null>(null);
  const [coverTime, setCoverTime] = useState(0);
  const [thumbnailDataUrl, setThumbnailDataUrl] = useState<string | null>(null);
  const [compatibility, setCompatibility] = useState<PlatformCompatibility[]>([]);
  const [dataWarningConfirmed, setDataWarningConfirmed] = useState(false);

  const [uploadState, setUploadState] = useState<
    'idle' | 'uploading' | 'paused' | 'retrying' | 'done' | 'error'
  >('idle');
  const [progressPct, setProgressPct] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [objectUrl]);

  const captureFrameAt = (video: HTMLVideoElement) => {
    try {
      const canvas = document.createElement('canvas');
      const targetW = 480;
      const ratio = video.videoHeight && video.videoWidth ? video.videoHeight / video.videoWidth : 16 / 9;
      canvas.width = targetW;
      canvas.height = Math.max(180, Math.round(targetW * ratio));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        setThumbnailDataUrl(canvas.toDataURL('image/jpeg', 0.72));
      }
    } catch {
      // canvas capture unavailable on unsupported codec
    }
  };

  const inspectFile = (file: File) => {
    if (!file.type.startsWith('video/')) {
      showToast('Please select a video file', 'error', 'MP4, MOV, or WebM videos are supported.');
      return;
    }

    const storageCheck = checkWorkspaceEntitlement('storage_mb', {
      additionalStorageBytes: file.size,
    });
    if (!storageCheck.allowed) {
      showToast('Storage limit reached', 'error', storageCheck.reason);
      return;
    }

    if (objectUrl) URL.revokeObjectURL(objectUrl);
    const url = URL.createObjectURL(file);
    setSelectedFile(file);
    setObjectUrl(url);
    setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    setUploadState('idle');
    setProgressPct(0);
    setStatusMessage(null);
    setDataWarningConfirmed(false);
    setThumbnailDataUrl(null);
    setCoverTime(0);
  };

  const handleVideoLoadedMetadata = () => {
    const v = videoElRef.current;
    if (!v || !selectedFile) return;
    const width = v.videoWidth || 1080;
    const height = v.videoHeight || 1920;
    const durationSec = Number.isFinite(v.duration) ? v.duration : 0;
    const aspectRatio = detectAspectRatioLabel(width, height);

    setMeta({ durationSec, width, height, aspectRatio });
    setCompatibility(
      checkVideoCompatibility({
        fileSizeBytes: selectedFile.size,
        durationSec,
        width,
        height,
        aspectRatio,
        mimeType: selectedFile.type || 'video/mp4',
      })
    );

    // Seek briefly to grab an initial cover thumbnail
    try {
      v.currentTime = Math.min(1, durationSec * 0.1);
    } catch {
      captureFrameAt(v);
    }
  };

  const handleScrubCover = (timeSec: number) => {
    setCoverTime(timeSec);
    const v = videoElRef.current;
    if (v) {
      v.currentTime = timeSec;
    }
  };

  const runChunkedUpload = async () => {
    if (!selectedFile || !activeWorkspace) return;
    pausedRef.current = false;
    abortRef.current = false;
    setUploadState('uploading');
    setStatusMessage('Preparing resumable upload…');

    try {
      const initResp = await fetch('/api/media/upload/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: activeWorkspace.id,
          fileName: selectedFile.name,
          mimeType: selectedFile.type || 'video/mp4',
          totalBytes: selectedFile.size,
        }),
      });
      const initData = await initResp.json();
      if (!initResp.ok) {
        throw new Error(initData.error || 'Could not start upload.');
      }

      const { uploadId, chunkSizeBytes } = initData as {
        uploadId: string;
        chunkSizeBytes: number;
      };

      let offset = 0;
      while (offset < selectedFile.size) {
        if (abortRef.current) return;

        while (pausedRef.current) {
          await new Promise((r) => setTimeout(r, 250));
          if (abortRef.current) return;
        }

        const slice = selectedFile.slice(offset, Math.min(offset + chunkSizeBytes, selectedFile.size));
        const buf = await slice.arrayBuffer();
        const chunkBase64 = arrayBufferToBase64(buf);

        // Automatic retry up to 3 times per chunk on network drops
        let attempt = 0;
        let chunkOk = false;
        let lastErr: unknown;

        while (attempt < 3 && !chunkOk) {
          try {
            attempt += 1;
            const resp = await fetch('/api/media/upload/chunk', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ uploadId, offset, chunkBase64 }),
            });
            const chunkData = await resp.json();
            if (!resp.ok) {
              // Server-side non-video rejection should fail immediately without retrying
              if (resp.status === 400) {
                throw new Error(chunkData.error || 'Video rejected by server.');
              }
              throw new Error(chunkData.error || 'Connection dropped.');
            }
            setProgressPct(chunkData.progressPct);
            setStatusMessage(
              `Uploaded ${formatBytes(chunkData.receivedBytes)} of ${formatBytes(selectedFile.size)}`
            );
            chunkOk = true;
          } catch (err) {
            lastErr = err;
            if (err instanceof Error && err.message.includes('Non-video')) {
              throw err;
            }
            if (attempt < 3) {
              setUploadState('retrying');
              setStatusMessage(`Connection interrupted — retrying automatically (${attempt}/3)…`);
              await new Promise((r) => setTimeout(r, attempt * 1200));
              setUploadState('uploading');
            }
          }
        }

        if (!chunkOk) {
          throw lastErr instanceof Error ? lastErr : new Error('Upload interrupted.');
        }

        offset += slice.size;
      }

      const compResp = await fetch('/api/media/upload/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uploadId }),
      });
      const compData = await compResp.json();
      if (!compResp.ok) {
        throw new Error(compData.error || 'Could not finish upload.');
      }

      const saved = await addMediaItem({
        title: title.trim() || selectedFile.name,
        fileName: selectedFile.name,
        storagePath: compData.storagePath,
        mimeType: compData.mimeType,
        fileSizeBytes: selectedFile.size,
        durationSec: meta?.durationSec ?? 0,
        width: meta?.width ?? 1080,
        height: meta?.height ?? 1920,
        aspectRatio: meta?.aspectRatio ?? '9:16',
        thumbnailUrl: thumbnailDataUrl || undefined,
      });

      setUploadState('done');
      setProgressPct(100);
      setStatusMessage('Upload complete and saved to Media Library.');
      onUploaded?.(saved);
    } catch (err: unknown) {
      setUploadState('error');
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      setStatusMessage(msg);
      showToast('Upload failed', 'error', msg);
    }
  };

  const togglePause = () => {
    if (uploadState === 'uploading') {
      pausedRef.current = true;
      setUploadState('paused');
      setStatusMessage('Upload paused — press Resume when back on Wi-Fi or signal.');
    } else if (uploadState === 'paused') {
      pausedRef.current = false;
      setUploadState('uploading');
      setStatusMessage('Resuming upload…');
    }
  };

  const dataEstimate = selectedFile ? estimateMobileDataCostZar(selectedFile.size) : null;
  const needsDataConfirm = Boolean(dataEstimate?.isLarge && !dataWarningConfirmed);

  return (
    <div className="space-y-5">
      {/* Drop Zone + Camera Capture */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          const dropped = e.dataTransfer.files?.[0];
          if (dropped) inspectFile(dropped);
        }}
        className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
          dragActive
            ? 'border-[var(--color-brand)] bg-[var(--color-brand-tint)]'
            : 'border-slate-300 bg-white hover:border-slate-400'
        }`}
      >
        <UploadCloud className="w-8 h-8 text-slate-400 mx-auto" />
        <p className="mt-2 text-sm font-semibold text-slate-900">
          Drop your video here, or pick from your device
        </p>
        <p className="mt-1 text-xs text-slate-500">
          MP4, MOV, or WebM · Resumable upload handles weak mobile data automatically
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          <Button type="button" onClick={() => fileInputRef.current?.click()}>
            Select Video
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => cameraInputRef.current?.click()}
          >
            <Camera className="w-4 h-4" />
            Record with Camera
          </Button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="video/mp4,video/quicktime,video/webm,video/*"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) inspectFile(f);
            e.target.value = '';
          }}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="video/*"
          capture="environment"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) inspectFile(f);
            e.target.value = '';
          }}
        />
      </div>

      {/* Selected File Inspection, SA Data Warning, Cover Scrubber & Compatibility */}
      {selectedFile && objectUrl && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          {/* South African Mobile Data Warning for large files (>= 50 MB) */}
          {dataEstimate?.isLarge && (
            <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                <div className="text-xs text-amber-900 leading-relaxed">
                  <p className="font-semibold">
                    Large video: {dataEstimate.sizeMb} MB (~{formatZar(dataEstimate.estimatedZar)}{' '}
                    on typical SA prepaid mobile data)
                  </p>
                  <p className="mt-0.5">
                    You can connect to Wi-Fi first, or continue now and pause/resume anytime.
                  </p>
                </div>
              </div>
              {!dataWarningConfirmed && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setDataWarningConfirmed(true)}
                >
                  Continue on current network
                </Button>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Video Preview & Cover Frame Picker */}
            <div className="space-y-3">
              <div className="aspect-video bg-slate-950 rounded-lg overflow-hidden flex items-center justify-center">
                <video
                  ref={videoElRef}
                  src={objectUrl}
                  controls
                  playsInline
                  muted
                  onLoadedMetadata={handleVideoLoadedMetadata}
                  onSeeked={() => {
                    if (videoElRef.current) captureFrameAt(videoElRef.current);
                  }}
                  className="max-h-full max-w-full"
                />
              </div>

              {meta && meta.durationSec > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">Pick cover frame</span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {formatDuration(coverTime)} / {formatDuration(meta.durationSec)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0.1, meta.durationSec)}
                    step={0.2}
                    value={coverTime}
                    onChange={(e) => handleScrubCover(Number(e.target.value))}
                    className="w-full accent-[var(--color-brand)]"
                  />
                </div>
              )}
            </div>

            {/* Metadata, Title & Compatibility */}
            <div className="space-y-4">
              <Input
                label="Video title (internal library name)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />

              {meta && (
                <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono tabular-nums">
                  <span>{formatBytes(selectedFile.size)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatDuration(meta.durationSec)}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {meta.width}×{meta.height}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{meta.aspectRatio}</span>
                </div>
              )}

              {/* Instant Per-Platform Compatibility */}
              {compatibility.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-800">Platform compatibility</p>
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {compatibility.map((c) => (
                      <li
                        key={c.platform}
                        className="px-3 py-2 flex items-start justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <PlatformIcon platform={c.platform} size="xs" />
                          <span className="font-medium text-slate-900">{c.displayName}</span>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 text-right ${
                            c.level === 'ready'
                              ? 'text-emerald-700'
                              : c.level === 'warning'
                              ? 'text-amber-700'
                              : 'text-red-700'
                          }`}
                        >
                          {c.level === 'ready' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                          {c.level === 'warning' && (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          {c.level === 'incompatible' && <XCircle className="w-3.5 h-3.5 shrink-0" />}
                          <span>{c.summary}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Upload Progress & Controls */}
          <div className="pt-3 border-t border-slate-100 space-y-3">
            {(uploadState === 'uploading' ||
              uploadState === 'paused' ||
              uploadState === 'retrying' ||
              uploadState === 'done') && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-700">{statusMessage}</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {progressPct}%
                  </span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[var(--color-brand)] transition-all duration-200"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            )}

            {uploadState === 'error' && statusMessage && (
              <p className="text-xs text-red-600">{statusMessage}</p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  abortRef.current = true;
                  setSelectedFile(null);
                  setObjectUrl(null);
                  setMeta(null);
                  setCompatibility([]);
                  setUploadState('idle');
                }}
              >
                Choose another video
              </Button>

              <div className="flex items-center gap-2">
                {(uploadState === 'uploading' || uploadState === 'paused') && (
                  <Button type="button" variant="outline" size="sm" onClick={togglePause}>
                    {uploadState === 'paused' ? (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        Resume
                      </>
                    ) : (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        Pause
                      </>
                    )}
                  </Button>
                )}

                {uploadState === 'error' && (
                  <Button type="button" onClick={() => void runChunkedUpload()}>
                    <RefreshCw className="w-4 h-4" />
                    Retry Upload
                  </Button>
                )}

                {uploadState === 'idle' && (
                  <Button
                    type="button"
                    disabled={needsDataConfirm}
                    onClick={() => void runChunkedUpload()}
                  >
                    Upload to Library
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
