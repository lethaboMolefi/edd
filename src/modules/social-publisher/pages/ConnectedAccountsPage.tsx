/**
 * DingDong — Connected Accounts Page (All 6 Platforms)
 *
 * - Card per platform: Facebook Page, Instagram Professional, TikTok, YouTube, LinkedIn, X
 * - Plain language everywhere (no "OAuth" or "token" jargon in user-facing text)
 * - Pre-connect requirement explanation + setup guide modal
 * - Simulated official consent screen & multi-destination picker (for Meta Pages/IG & LinkedIn)
 * - Connect, Renew, Reconnect, and Disconnect actions with encrypted server-side credentials
 */

import React, { useState } from 'react';
import {
  CheckCircle2,
  HelpCircle,
  Link2,
  RefreshCw,
  ShieldCheck,
  Unlink,
} from 'lucide-react';
import { formatSaDate } from '../../../shared/entitlements.ts';
import { PLATFORM_LIMITS, PLATFORM_ORDER } from '../../../shared/platformLimits.ts';
import type { ConnectedAccount, PlatformId } from '../../../shared/types.ts';
import { Button, Modal, StatusIndicator, Surface } from '../../../core/components/ui.tsx';
import { useApp } from '../../../core/context/AppContext.tsx';
import { PlatformIcon } from '../components/PlatformIcon.tsx';

interface CandidateDestination {
  externalAccountId: string;
  platform: PlatformId;
  accountName: string;
  handle: string;
  accountType: string;
  avatarUrl: string;
}

export function ConnectedAccountsPage() {
  const {
    activeWorkspace,
    canManageWorkspace,
    accounts,
    saveConnectedAccounts,
    refreshAccount,
    disconnectAccount,
    checkWorkspaceEntitlement,
    showToast,
  } = useApp();

  const [guidePlatform, setGuidePlatform] = useState<PlatformId | null>(null);
  const [startingPlatform, setStartingPlatform] = useState<PlatformId | null>(null);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);

  // Simulated Consent & Destination Picker modal state
  const [consentModal, setConsentModal] = useState<{
    platform: PlatformId;
    state: string;
    candidates: CandidateDestination[];
  } | null>(null);
  const [selectedCandidateIds, setSelectedCandidateIds] = useState<string[]>([]);
  const [completingConsent, setCompletingConsent] = useState(false);

  if (!activeWorkspace) return null;

  const startConnection = async (platform: PlatformId, isReconnect = false) => {
    if (!isReconnect) {
      const ent = checkWorkspaceEntitlement('connected_account');
      if (!ent.allowed) {
        showToast('Account limit reached', 'warning', ent.reason);
        return;
      }
    }

    setStartingPlatform(platform);
    try {
      const resp = await fetch(`/api/oauth/${platform}/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: activeWorkspace.id,
          businessName: activeWorkspace.businessProfile.name,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not start connection.');
      }

      if (data.mode === 'real' && data.authUrl) {
        // Real platform login redirect (in production with real keys configured)
        window.location.href = data.authUrl;
        return;
      }

      const candidates: CandidateDestination[] = data.mockCandidates ?? [];
      setSelectedCandidateIds(candidates.length > 0 ? [candidates[0].externalAccountId] : []);
      setConsentModal({
        platform,
        state: data.state,
        candidates,
      });
    } catch (err: unknown) {
      showToast(
        'Could not connect',
        'error',
        err instanceof Error ? err.message : 'Please try again.'
      );
    } finally {
      setStartingPlatform(null);
    }
  };

  const approveMockConsent = async () => {
    if (!consentModal || selectedCandidateIds.length === 0) return;
    setCompletingConsent(true);
    try {
      const resp = await fetch(`/api/oauth/${consentModal.platform}/callback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          state: consentModal.state,
          code: 'approved_demo_consent',
          selectedExternalIds: selectedCandidateIds,
          businessName: activeWorkspace.businessProfile.name,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Connection approval failed.');
      }
      await saveConnectedAccounts(data.accounts);
      setConsentModal(null);
    } catch (err: unknown) {
      showToast(
        'Could not finish connecting',
        'error',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setCompletingConsent(false);
    }
  };

  const handleRefresh = async (acc: ConnectedAccount) => {
    setRefreshingId(acc.id);
    try {
      await refreshAccount(acc);
    } finally {
      setRefreshingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Connected Accounts</h1>
          <p className="text-sm text-slate-600 mt-1">
            Connect your existing social media pages and channels. DingDong posts through each
            platform’s official sign-in and never asks for your password.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 whitespace-nowrap">
          <ShieldCheck className="w-4 h-4 text-[var(--color-brand)]" />
          <span>Credentials encrypted server-side</span>
        </span>
      </div>

      {/* Platform Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {PLATFORM_ORDER.map((platform) => {
          const caps = PLATFORM_LIMITS[platform];
          const connectedList = accounts.filter((a) => a.platform === platform);

          return (
            <Surface key={platform} className="p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                {/* Platform Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <PlatformIcon platform={platform} size="lg" />
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">{caps.displayName}</h2>
                      <p className="text-xs text-slate-500">
                        Max {Math.round(caps.maxDurationSec / 60)} min · Up to {caps.maxFileSizeMb}{' '}
                        MB
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGuidePlatform(platform)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer whitespace-nowrap"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>Requirements</span>
                  </button>
                </div>

                {/* Plain-language requirement note */}
                <p className="text-xs text-slate-600 leading-relaxed">
                  {caps.plainLanguageRequirements}
                </p>

                {/* Connected Destinations List */}
                {connectedList.length > 0 ? (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {connectedList.map((acc) => (
                      <div key={acc.id} className="p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {acc.avatarUrl ? (
                              <img
                                src={acc.avatarUrl}
                                alt={acc.accountName}
                                referrerPolicy="no-referrer"
                                className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-slate-100 shrink-0" />
                            )}
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 truncate">
                                {acc.accountName}
                              </p>
                              <p className="text-xs text-slate-500 truncate">
                                {acc.handle || acc.accountType} · Connected{' '}
                                {formatSaDate(acc.connectedAt, activeWorkspace.timezone)}
                              </p>
                            </div>
                          </div>
                          <StatusIndicator status={acc.health} />
                        </div>

                        {canManageWorkspace && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {acc.health === 'reconnect_needed' ? (
                              <Button
                                size="sm"
                                loading={startingPlatform === platform}
                                onClick={() => void startConnection(platform, true)}
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                Reconnect {caps.shortName}
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                loading={refreshingId === acc.id}
                                onClick={() => void handleRefresh(acc)}
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                Renew Connection
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => void disconnectAccount(acc)}
                            >
                              <Unlink className="w-3.5 h-3.5" />
                              Disconnect
                            </Button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-3 px-3.5 rounded-lg bg-slate-50 border border-slate-200/80 text-xs text-slate-500">
                    Not connected yet
                  </div>
                )}
              </div>

              {/* Connect / Add Destination Button */}
              {canManageWorkspace && (
                <div className="pt-1">
                  <Button
                    variant={connectedList.length > 0 ? 'outline' : 'primary'}
                    className="w-full"
                    loading={startingPlatform === platform}
                    onClick={() => void startConnection(platform, false)}
                  >
                    <Link2 className="w-4 h-4" />
                    <span>
                      {connectedList.length > 0
                        ? caps.multiDestinationLogin
                          ? `Connect another ${caps.shortName} page`
                          : `Reconnect ${caps.shortName}`
                        : `Connect your ${caps.shortName}`}
                    </span>
                  </Button>
                </div>
              )}
            </Surface>
          );
        })}
      </div>

      {/* Plain-Language Setup Guide Modal */}
      <Modal
        open={Boolean(guidePlatform)}
        onClose={() => setGuidePlatform(null)}
        title={guidePlatform ? `${PLATFORM_LIMITS[guidePlatform].displayName} — Before you connect` : ''}
      >
        {guidePlatform && (
          <div className="space-y-4 text-sm text-slate-700">
            <p className="leading-relaxed">
              {PLATFORM_LIMITS[guidePlatform].plainLanguageRequirements}
            </p>
            <ul className="space-y-2.5">
              {PLATFORM_LIMITS[guidePlatform].setupGuideBullets.map((b) => (
                <li key={b} className="flex items-start gap-2 text-xs leading-relaxed">
                  <CheckCircle2 className="w-4 h-4 text-[var(--color-brand)] mt-0.5 shrink-0" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
            <div className="pt-2 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setGuidePlatform(null)}>
                Close
              </Button>
              {canManageWorkspace && (
                <Button
                  onClick={() => {
                    const p = guidePlatform;
                    setGuidePlatform(null);
                    void startConnection(p);
                  }}
                >
                  Connect {PLATFORM_LIMITS[guidePlatform].shortName}
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Simulated Official Platform Consent & Multi-Destination Picker */}
      <Modal
        open={Boolean(consentModal)}
        onClose={() => setConsentModal(null)}
        title={
          consentModal
            ? `Allow DingDong to post to ${PLATFORM_LIMITS[consentModal.platform].displayName}`
            : ''
        }
        subtitle="Simulated platform sign-in screen (USE_MOCK_ADAPTERS=true)"
      >
        {consentModal && (
          <div className="space-y-5">
            <div className="flex items-center gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <PlatformIcon platform={consentModal.platform} size="md" />
              <div className="text-xs text-slate-600 leading-relaxed">
                <p className="font-semibold text-slate-900">
                  DingDong is requesting permission to publish videos on your behalf
                </p>
                <p className="mt-0.5">
                  You can revoke access anytime from Connected Accounts or inside your{' '}
                  {PLATFORM_LIMITS[consentModal.platform].shortName} settings.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-800">
                Choose which {PLATFORM_LIMITS[consentModal.platform].multiDestinationLogin ? 'accounts or pages' : 'account'} to connect:
              </p>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                {consentModal.candidates.map((cand) => {
                  const checked = selectedCandidateIds.includes(cand.externalAccountId);
                  return (
                    <label
                      key={cand.externalAccountId}
                      className="flex items-center gap-3 p-3.5 bg-white hover:bg-slate-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedCandidateIds((prev) =>
                            checked
                              ? prev.filter((id) => id !== cand.externalAccountId)
                              : [...prev, cand.externalAccountId]
                          )
                        }
                        className="h-4 w-4 rounded border-slate-300 accent-[var(--color-brand)]"
                      />
                      <img
                        src={cand.avatarUrl}
                        alt={cand.accountName}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {cand.accountName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {cand.accountType} · {cand.handle}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setConsentModal(null)}>
                Cancel
              </Button>
              <Button
                disabled={selectedCandidateIds.length === 0}
                loading={completingConsent}
                onClick={() => void approveMockConsent()}
              >
                Approve & Connect ({selectedCandidateIds.length})
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
