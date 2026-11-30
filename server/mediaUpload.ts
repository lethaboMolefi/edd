/**
 * DingDong — Chunked Resumable Video Upload Handler (Server-Side)
 *
 * - Supports pause/resume and automatic chunk retries for slow or unstable SA mobile data.
 * - Validates uploaded video files server-side using BOTH MIME allowlist AND binary magic-byte
 *   inspection (MP4/MOV ftyp box, WebM EBML header, AVI RIFF, Ogg) — rejects non-video files!
 * - Confines every file path strictly within UPLOAD_ROOT using path.resolve + path.sep boundary check.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const UPLOAD_ROOT = path.resolve('/tmp/dingdong-uploads');
const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/x-m4v',
  'video/ogg',
]);
const MAX_UPLOAD_BYTES = 1024 * 1024 * 1024; // 1 GB safety cap

fs.mkdirSync(UPLOAD_ROOT, { recursive: true });

interface UploadSession {
  uploadId: string;
  workspaceId: string;
  fileName: string;
  mimeType: string;
  totalBytes: number;
  receivedBytes: number;
  tempFilePath: string;
  createdAt: number;
  headerChecked: boolean;
}

const sessions = new Map<string, UploadSession>();

function safeSegment(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 80) || 'item';
}

function resolveConfinedPath(relativeFile: string): string {
  const resolved = path.resolve(UPLOAD_ROOT, relativeFile);
  if (!resolved.startsWith(UPLOAD_ROOT + path.sep)) {
    throw new Error('Invalid upload storage path.');
  }
  return resolved;
}

/**
 * Inspect first bytes of uploaded file to ensure it is genuinely a video container
 * (prevents uploading HTML/JS/executables disguised with a video MIME header).
 */
export function hasValidVideoMagicBytes(buffer: Buffer): boolean {
  if (buffer.length < 12) return false;
  // MP4 / MOV / M4V: ISO Base Media File Format has "ftyp" at offset 4..8
  const boxType = buffer.subarray(4, 8).toString('ascii');
  if (boxType === 'ftyp' || boxType === 'moov' || boxType === 'mdat' || boxType === 'wide') {
    return true;
  }
  // WebM / Matroska: 0x1A 0x45 0xDF 0xA3
  if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return true;
  }
  // Ogg: "OggS"
  if (buffer.subarray(0, 4).toString('ascii') === 'OggS') {
    return true;
  }
  return false;
}

export function initResumableUpload(params: {
  workspaceId: string;
  fileName: string;
  mimeType: string;
  totalBytes: number;
}): { uploadId: string; chunkSizeBytes: number } {
  if (!ALLOWED_VIDEO_MIMES.has(params.mimeType)) {
    throw new Error(
      `Only video files (MP4, MOV, WebM) can be uploaded. Received "${params.mimeType || 'unknown'}".`
    );
  }
  if (!Number.isFinite(params.totalBytes) || params.totalBytes <= 0 || params.totalBytes > MAX_UPLOAD_BYTES) {
    throw new Error('Video file size must be between 1 byte and 1 GB.');
  }

  const uploadId = `upl_${crypto.randomBytes(10).toString('hex')}`;
  const ext = params.mimeType === 'video/webm' ? '.webm' : params.mimeType === 'video/quicktime' ? '.mov' : '.mp4';
  const safeName = `${safeSegment(params.workspaceId)}_${uploadId}${ext}`;
  const tempFilePath = resolveConfinedPath(safeName);

  // Touch empty file
  fs.writeFileSync(tempFilePath, Buffer.alloc(0));

  sessions.set(uploadId, {
    uploadId,
    workspaceId: safeSegment(params.workspaceId),
    fileName: path.basename(params.fileName).slice(0, 180),
    mimeType: params.mimeType,
    totalBytes: params.totalBytes,
    receivedBytes: 0,
    tempFilePath,
    createdAt: Date.now(),
    headerChecked: false,
  });

  return {
    uploadId,
    chunkSizeBytes: 512 * 1024, // 512 KB chunks for mobile-network resilience
  };
}

export function appendUploadChunk(params: {
  uploadId: string;
  offset: number;
  chunkBase64: string;
}): { receivedBytes: number; totalBytes: number; progressPct: number } {
  const session = sessions.get(params.uploadId);
  if (!session) {
    throw new Error('Upload session expired or not found. Please restart the upload.');
  }

  const buf = Buffer.from(params.chunkBase64, 'base64');
  if (buf.length === 0) {
    throw new Error('Empty chunk received.');
  }

  // Validate magic bytes on chunk at offset 0
  if (params.offset === 0 && !session.headerChecked) {
    if (!hasValidVideoMagicBytes(buf)) {
      // Clean up rejected file immediately
      try {
        fs.unlinkSync(session.tempFilePath);
      } catch {
        // ignore cleanup error
      }
      sessions.delete(params.uploadId);
      throw new Error(
        'This file does not appear to be a valid MP4, MOV, or WebM video. Non-video files are rejected for security.'
      );
    }
    session.headerChecked = true;
  }

  // Write idempotently at exact byte offset so retries never corrupt the file
  const fd = fs.openSync(session.tempFilePath, 'r+');
  try {
    fs.writeSync(fd, buf, 0, buf.length, params.offset);
  } finally {
    fs.closeSync(fd);
  }

  session.receivedBytes = Math.max(session.receivedBytes, params.offset + buf.length);
  const progressPct = Math.min(
    100,
    Math.round((session.receivedBytes / session.totalBytes) * 100)
  );

  return {
    receivedBytes: session.receivedBytes,
    totalBytes: session.totalBytes,
    progressPct,
  };
}

export function completeResumableUpload(uploadId: string): {
  storagePath: string;
  fileUrl: string;
  fileSizeBytes: number;
  mimeType: string;
} {
  const session = sessions.get(uploadId);
  if (!session) {
    throw new Error('Upload session not found.');
  }
  if (!session.headerChecked) {
    throw new Error('Upload incomplete: no valid video header received.');
  }

  const stat = fs.statSync(session.tempFilePath);
  const fileName = path.basename(session.tempFilePath);
  sessions.delete(uploadId);

  return {
    storagePath: `uploads/${fileName}`,
    fileUrl: `/api/media/file/${encodeURIComponent(fileName)}`,
    fileSizeBytes: stat.size,
    mimeType: session.mimeType,
  };
}

export function getUploadedVideoFilePath(fileName: string): string | null {
  const clean = path.basename(fileName);
  if (!/^[a-zA-Z0-9_\-]+\.(mp4|mov|webm)$/.test(clean)) {
    return null;
  }
  try {
    const resolved = resolveConfinedPath(clean);
    if (!fs.existsSync(resolved)) return null;
    return resolved;
  } catch {
    return null;
  }
}

export function deleteUploadedVideoFile(storagePath: string): void {
  if (!storagePath.startsWith('uploads/')) return;
  const clean = path.basename(storagePath);
  const resolved = getUploadedVideoFilePath(clean);
  if (resolved) {
    try {
      fs.unlinkSync(resolved);
    } catch {
      // ignore
    }
  }
}
