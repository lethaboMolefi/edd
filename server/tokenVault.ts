/**
 * DingDong — Server-Only Encrypted OAuth Token Vault & CSRF/PKCE State Store
 *
 * SECURITY BOUNDARY:
 * - Access and refresh tokens NEVER leave the server and are NEVER returned to
 *   the browser or stored in client-readable Firestore documents.
 * - Locally encrypted at rest using AES-256-GCM with TOKEN_ENCRYPTION_KEY (or an
 *   ephemeral in-memory key for dev).
 * - In Firebase Cloud Functions production, replace encrypt/decrypt with Google
 *   Cloud KMS (KeyManagementServiceClient) or Secret Manager references stored
 *   in `workspaces/{workspaceId}/oauthSecrets/{accountId}`.
 */

import crypto from 'node:crypto';
import type { PlatformId } from '../src/shared/types.ts';

export interface StoredTokenPayload {
  accessToken: string;
  refreshToken?: string;
  expiresAt: string;
  scopes: string[];
  platform: PlatformId;
  workspaceId: string;
  accountId: string;
}

interface EncryptedRecord {
  ivHex: string;
  authTagHex: string;
  cipherHex: string;
  updatedAt: string;
}

export interface PendingOAuthState {
  state: string;
  workspaceId: string;
  platform: PlatformId;
  codeVerifier: string;
  codeChallenge: string;
  createdAt: number;
  expiresAt: number;
}

class TokenVault {
  private readonly encryptionKey: Buffer;
  private readonly records = new Map<string, EncryptedRecord>();
  private readonly pendingStates = new Map<string, PendingOAuthState>();

  constructor() {
    const envHex = process.env.TOKEN_ENCRYPTION_KEY?.trim();
    if (envHex && /^[0-9a-fA-F]{64}$/.test(envHex)) {
      this.encryptionKey = Buffer.from(envHex, 'hex');
    } else {
      // Ephemeral 256-bit key for local preview when TOKEN_ENCRYPTION_KEY is unset
      this.encryptionKey = crypto.randomBytes(32);
    }
  }

  private encrypt(payload: StoredTokenPayload): EncryptedRecord {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    const json = JSON.stringify(payload);
    const encrypted = Buffer.concat([cipher.update(json, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return {
      ivHex: iv.toString('hex'),
      authTagHex: authTag.toString('hex'),
      cipherHex: encrypted.toString('hex'),
      updatedAt: new Date().toISOString(),
    };
  }

  private decrypt(record: EncryptedRecord): StoredTokenPayload {
    const iv = Buffer.from(record.ivHex, 'hex');
    const authTag = Buffer.from(record.authTagHex, 'hex');
    const encrypted = Buffer.from(record.cipherHex, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.encryptionKey, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return JSON.parse(decrypted.toString('utf8')) as StoredTokenPayload;
  }

  private makeKey(workspaceId: string, accountId: string): string {
    return `${workspaceId}:${accountId}`;
  }

  saveTokens(payload: StoredTokenPayload): void {
    const encrypted = this.encrypt(payload);
    this.records.set(this.makeKey(payload.workspaceId, payload.accountId), encrypted);
  }

  getTokens(workspaceId: string, accountId: string): StoredTokenPayload | null {
    const rec = this.records.get(this.makeKey(workspaceId, accountId));
    if (!rec) return null;
    try {
      return this.decrypt(rec);
    } catch {
      return null;
    }
  }

  deleteTokens(workspaceId: string, accountId: string): void {
    this.records.delete(this.makeKey(workspaceId, accountId));
  }

  deleteWorkspaceTokens(workspaceId: string): void {
    for (const key of Array.from(this.records.keys())) {
      if (key.startsWith(`${workspaceId}:`)) {
        this.records.delete(key);
      }
    }
  }

  // --- CSRF State + PKCE (S256) ---

  createOAuthState(workspaceId: string, platform: PlatformId): PendingOAuthState {
    const state = crypto.randomBytes(24).toString('base64url');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto
      .createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');

    const now = Date.now();
    const entry: PendingOAuthState = {
      state,
      workspaceId,
      platform,
      codeVerifier,
      codeChallenge,
      createdAt: now,
      expiresAt: now + 10 * 60 * 1000, // 10 min TTL
    };

    this.pendingStates.set(state, entry);
    return entry;
  }

  consumeOAuthState(state: string): PendingOAuthState | null {
    const entry = this.pendingStates.get(state);
    if (!entry) return null;
    this.pendingStates.delete(state);
    if (Date.now() > entry.expiresAt) return null;
    return entry;
  }

  peekOAuthState(state: string): PendingOAuthState | null {
    const entry = this.pendingStates.get(state);
    if (!entry || Date.now() > entry.expiresAt) return null;
    return entry;
  }
}

export const tokenVault = new TokenVault();
