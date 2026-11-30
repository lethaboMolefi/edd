/**
 * DingDong — 6-Step Create Post Flow with Per-Platform Overrides & Server-Side Gemini AI Assist
 *
 * Steps:
 * 1. Choose or upload a video
 * 2. Pick connected accounts grouped by platform
 * 3. Write main caption + per-platform overrides + platform-specific fields (YouTube title, TikTok privacy)
 * 4. Gemini AI Assist (Write caption w/ tone & English/SA local languages, Adapt for platforms, Hashtags, YouTube title)
 * 5. Pre-flight check (server validatePost per destination)
 * 6. Post now, Schedule (Africa/Johannesburg), or Save as draft
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Film,
  Hash,
  Send,
  Sparkles,
  Wand2,
  XCircle,
} from 'lucide-react';
import { checkVideoCompatibility, formatDuration } from '../../../shared/compatibility.ts';
import { formatBytes } from '../../../shared/entitlements.ts';
import { PLATFORM_LIMITS, PLATFORM_ORDER } from '../../../shared/platformLimits.ts';
import type {
  PlatformId,
  PlatformOverride,
  PostDraft,
  PostMode,
  TikTokPrivacyOption,
  ValidationResult,
} from '../../../shared/types.ts';
import {
  Button,
  EmptyState,
  Input,
  Select,
  StatusIndicator,
  Surface,
  Textarea,
} from '../../../core/components/ui.tsx';
import { useApp } from '../../../core/context/AppContext.tsx';
import { PlatformIcon } from '../components/PlatformIcon.tsx';
import { ResumableVideoUploader } from '../components/ResumableVideoUploader.tsx';

type CaptionTone = 'Friendly' | 'Professional' | 'Fun' | 'Urgent/Sale';
type CaptionLanguage = 'English' | 'isiZulu' | 'Sepedi' | 'Setswana' | 'Afrikaans';

const TIKTOK_PRIVACY_LABELS: Record<TikTokPrivacyOption, string> = {
  PUBLIC_TO_EVERYONE: 'Everyone (Public)',
  MUTUAL_FOLLOW_FRIENDS: 'Friends (Mutual followers)',
  FOLLOWER_OF_CREATOR: 'Followers only',
  SELF_ONLY: 'Only me (Private)',
};

function defaultScheduleInputValue(): string {
  const d = new Date(Date.now() + 2 * 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CreatePostPage() {
  const {
    activeWorkspace,
    canEdit,
    accounts,
    media,
    posts,
    submitPost,
    checkWorkspaceEntitlement,
    incrementAiUsage,
    showToast,
  } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const editPostId = searchParams.get('editPostId');
  const duplicatePostId = searchParams.get('duplicatePostId');
  const initialMediaId = searchParams.get('mediaId');

  // Step 1: Media selection / upload
  const [selectedMediaId, setSelectedMediaId] = useState<string>(
    initialMediaId || media[0]?.id || ''
  );
  const [showInlineUpload, setShowInlineUpload] = useState(false);

  // Step 2: Destinations
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>(() =>
    accounts.filter((a) => a.health !== 'reconnect_needed').map((a) => a.id)
  );

  // Step 3: Content & per-platform overrides
  const [mainCaption, setMainCaption] = useState('');
  const [activeOverrideTab, setActiveOverrideTab] = useState<'main' | PlatformId>('main');
  const [overrides, setOverrides] = useState<Partial<Record<PlatformId, PlatformOverride>>>({});

  // Step 4: Gemini AI Assist state
  const [aiTone, setAiTone] = useState<CaptionTone>(
    activeWorkspace?.businessProfile.toneOfVoice ?? 'Friendly'
  );
  const [aiLanguage, setAiLanguage] = useState<CaptionLanguage>('English');
  const [aiTopicHint, setAiTopicHint] = useState('');
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [aiPreviewCaption, setAiPreviewCaption] = useState<{
    caption: string;
    betaNote?: string;
  } | null>(null);
  const [aiPreviewHashtags, setAiPreviewHashtags] = useState<string[]>([]);
  const [aiPreviewTitles, setAiPreviewTitles] = useState<string[]>([]);
  const [aiPreviewAdaptations, setAiPreviewAdaptations] = useState<
    Partial<Record<PlatformId, { caption: string; youtubeTitle?: string }>> | null
  >(null);

  // Step 5: Pre-flight validation
  const [validationResults, setValidationResults] = useState<ValidationResult[]>([]);
  const [validating, setValidating] = useState(false);

  // Step 6: Publish mode & schedule
  const [mode, setMode] = useState<PostMode>('now');
  const [scheduledLocal, setScheduledLocal] = useState<string>(defaultScheduleInputValue);
  const [submitting, setSubmitting] = useState(false);

  // Load edit / duplicate post if query param provided
  useEffect(() => {
    const sourceId = editPostId || duplicatePostId;
    if (!sourceId) return;
    const found = posts.find((p) => p.id === sourceId);
    if (!found) return;
    setSelectedMediaId(found.mediaId);
    setSelectedAccountIds(found.destinationAccountIds);
    setMainCaption(found.mainCaption);
    setOverrides(found.overrides || {});
    if (editPostId && found.mode === 'schedule' && found.scheduledAt) {
      setMode('schedule');
      const d = new Date(found.scheduledAt);
      const pad = (n: number) => String(n).padStart(2, '0');
      setScheduledLocal(
        `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
      );
    }
  }, [editPostId, duplicatePostId, posts]);

  useEffect(() => {
    if (initialMediaId && media.some((m) => m.id === initialMediaId)) {
      setSelectedMediaId(initialMediaId);
    }
  }, [initialMediaId, media]);

  const selectedMedia = useMemo(
    () => media.find((m) => m.id === selectedMediaId) ?? null,
    [media, selectedMediaId]
  );

  const selectedAccounts = useMemo(
    () => accounts.filter((a) => selectedAccountIds.includes(a.id)),
    [accounts, selectedAccountIds]
  );

  const selectedPlatforms = useMemo(() => {
    const set = new Set<PlatformId>();
    for (const a of selectedAccounts) set.add(a.platform);
    return PLATFORM_ORDER.filter((p) => set.has(p));
  }, [selectedAccounts]);

  const accountsByPlatform = useMemo(() => {
    const grouped: Partial<Record<PlatformId, typeof accounts>> = {};
    for (const p of PLATFORM_ORDER) {
      const list = accounts.filter((a) => a.platform === p);
      if (list.length > 0) grouped[p] = list;
    }
    return grouped;
  }, [accounts]);

  const mediaCompatByPlatform = useMemo(() => {
    if (!selectedMedia) return {};
    const list = checkVideoCompatibility({
      fileSizeBytes: selectedMedia.fileSizeBytes,
      durationSec: selectedMedia.durationSec,
      width: selectedMedia.width,
      height: selectedMedia.height,
      aspectRatio: selectedMedia.aspectRatio,
      mimeType: selectedMedia.mimeType,
    });
    return Object.fromEntries(list.map((c) => [c.platform, c]));
  }, [selectedMedia]);

  const toggleAccount = (accountId: string) => {
    setSelectedAccountIds((prev) =>
      prev.includes(accountId) ? prev.filter((id) => id !== accountId) : [...prev, accountId]
    );
  };

  const setOverrideField = <K extends keyof PlatformOverride>(
    platform: PlatformId,
    key: K,
    value: PlatformOverride[K]
  ) => {
    setOverrides((prev) => ({
      ...prev,
      [platform]: {
        ...(prev[platform] ?? {}),
        [key]: value,
      },
    }));
  };

  // Run server-side pre-flight validation whenever key inputs change
  const runPreFlight = async () => {
    if (!activeWorkspace || selectedAccounts.length === 0) {
      setValidationResults([]);
      return;
    }
    setValidating(true);
    try {
      const draft: PostDraft = {
        workspaceId: activeWorkspace.id,
        mediaId: selectedMediaId,
        media: selectedMedia ?? undefined,
        mainCaption,
        destinationAccountIds: selectedAccountIds,
        overrides,
        mode,
        scheduledAt: mode === 'schedule' ? new Date(scheduledLocal).toISOString() : undefined,
        timezone: activeWorkspace.timezone,
      };
      const resp = await fetch('/api/publish/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ post: draft, accounts: selectedAccounts }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { results: ValidationResult[] };
        setValidationResults(data.results);
      }
    } finally {
      setValidating(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void runPreFlight();
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMediaId, selectedAccountIds, mainCaption, overrides, mode]);

  // ---------------------------------------------------------------------------
  // Server-Side Gemini AI Assist Handlers
  // ---------------------------------------------------------------------------
  const ensureAiAllowed = (): boolean => {
    const ent = checkWorkspaceEntitlement('ai_generation');
    if (!ent.allowed) {
      showToast('AI Assist limit reached', 'warning', ent.reason);
      return false;
    }
    return true;
  };

  const handleAiWriteCaption = async () => {
    if (!activeWorkspace || !ensureAiAllowed()) return;
    setAiBusy('caption');
    try {
      const resp = await fetch('/api/ai/caption', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: activeWorkspace.id,
          businessProfile: activeWorkspace.businessProfile,
          videoContext: aiTopicHint || selectedMedia?.title || '',
          tone: aiTone,
          language: aiLanguage,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'AI caption request failed.');
      setAiPreviewCaption({ caption: data.caption, betaNote: data.betaNote });
      await incrementAiUsage();
    } catch (err: unknown) {
      showToast('AI Assist error', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setAiBusy(null);
    }
  };

  const handleAiAdaptPlatforms = async () => {
    if (!activeWorkspace || !ensureAiAllowed()) return;
    if (!mainCaption.trim()) {
      showToast('Write a main caption first', 'warning', 'Or generate one with Write my caption.');
      return;
    }
    if (selectedPlatforms.length === 0) {
      showToast('Pick at least one destination first', 'warning');
      return;
    }
    setAiBusy('adapt');
    try {
      const resp = await fetch('/api/ai/adapt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: activeWorkspace.id,
          businessProfile: activeWorkspace.businessProfile,
          mainCaption,
          platforms: selectedPlatforms,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not adapt captions.');
      setAiPreviewAdaptations(data.adaptations || {});
      await incrementAiUsage();
    } catch (err: unknown) {
      showToast('AI Assist error', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setAiBusy(null);
    }
  };

  const handleAiHashtags = async () => {
    if (!activeWorkspace || !ensureAiAllowed()) return;
    setAiBusy('hashtags');
    try {
      const resp = await fetch('/api/ai/hashtags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: activeWorkspace.id,
          businessProfile: activeWorkspace.businessProfile,
          caption: mainCaption || selectedMedia?.title || '',
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not suggest hashtags.');
      setAiPreviewHashtags(data.hashtags || []);
      await incrementAiUsage();
    } catch (err: unknown) {
      showToast('AI Assist error', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setAiBusy(null);
    }
  };

  const handleAiYoutubeTitle = async () => {
    if (!activeWorkspace || !ensureAiAllowed()) return;
    setAiBusy('yt');
    try {
      const resp = await fetch('/api/ai/youtube-title', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: activeWorkspace.id,
          businessProfile: activeWorkspace.businessProfile,
          caption: mainCaption || selectedMedia?.title || '',
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not generate YouTube titles.');
      setAiPreviewTitles(data.titles || []);
      await incrementAiUsage();
    } catch (err: unknown) {
      showToast('AI Assist error', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setAiBusy(null);
    }
  };

  // ---------------------------------------------------------------------------
  // Final Submit (Post Now / Schedule / Save Draft)
  // ---------------------------------------------------------------------------
  const hasBlockingErrors = validationResults.some((r) => !r.valid);

  const handleFinalSubmit = async (submitMode: PostMode) => {
    if (!activeWorkspace) return;
    if (!selectedMedia) {
      showToast('Select or upload a video first', 'warning');
      return;
    }
    if (submitMode !== 'draft' && selectedAccountIds.length === 0) {
      showToast('Choose at least one social account', 'warning');
      return;
    }
    if (submitMode !== 'draft' && hasBlockingErrors) {
      showToast(
        'Fix pre-flight issues first',
        'warning',
        'Check Step 5 below for platform limits or expired connections.'
      );
      return;
    }

    setSubmitting(true);
    try {
      await submitPost(
        {
          workspaceId: activeWorkspace.id,
          mediaId: selectedMedia.id,
          media: selectedMedia,
          mainCaption,
          destinationAccountIds: selectedAccountIds,
          overrides,
          mode: submitMode,
          scheduledAt:
            submitMode === 'schedule' ? new Date(scheduledLocal).toISOString() : undefined,
          timezone: activeWorkspace.timezone,
        },
        editPostId || undefined
      );
      navigate('/posts');
    } catch (err: unknown) {
      showToast(
        'Could not save post',
        'error',
        err instanceof Error ? err.message : 'Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!activeWorkspace) return null;

  if (!canEdit) {
    return (
      <EmptyState
        icon={<Send className="w-5 h-5" />}
        title="View-only access"
        description="Your current role is Viewer. Ask your workspace Owner or Admin for Editor access to create and publish posts."
      />
    );
  }

  const tiktokAccount = selectedAccounts.find((a) => a.platform === 'tiktok');
  const tiktokPrivacyChoices: TikTokPrivacyOption[] = tiktokAccount?.creatorPrivacyOptions ?? [
    'PUBLIC_TO_EVERYONE',
    'MUTUAL_FOLLOW_FRIENDS',
    'FOLLOWER_OF_CREATOR',
    'SELF_ONLY',
  ];

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          {editPostId ? 'Edit Post' : 'Create Post'}
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Pick one video, tailor captions or use AI Assist, review the pre-flight checklist, and
          publish across every connected account.
        </p>
      </div>

      {/* ================================================================= */}
      {/* STEP 1: CHOOSE OR UPLOAD VIDEO                                    */}
      {/* ================================================================= */}
      <Surface className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">1. Choose or upload a video</h2>
            <p className="text-xs text-slate-500">
              Reuse a video from your library or upload a fresh clip from your phone.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setShowInlineUpload((v) => !v)}
          >
            {showInlineUpload ? 'Choose from Library' : 'Upload New Video'}
          </Button>
        </div>

        {showInlineUpload ? (
          <ResumableVideoUploader
            onUploaded={(newMedia) => {
              setSelectedMediaId(newMedia.id);
              setShowInlineUpload(false);
            }}
          />
        ) : media.length === 0 ? (
          <EmptyState
            icon={<Film className="w-5 h-5" />}
            title="No videos uploaded yet"
            description="Upload a video clip to start composing your post."
            action={<Button onClick={() => setShowInlineUpload(true)}>Upload a Video</Button>}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {media.map((m) => {
              const selected = m.id === selectedMediaId;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMediaId(m.id)}
                  className={`text-left rounded-xl border overflow-hidden transition-all cursor-pointer ${
                    selected
                      ? 'border-[var(--color-brand)] ring-2 ring-[var(--color-brand)]/25'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="relative aspect-video bg-slate-900">
                    {m.thumbnailUrl ? (
                      <img
                        src={m.thumbnailUrl}
                        alt={m.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <Film className="w-6 h-6" />
                      </div>
                    )}
                    <span className="absolute bottom-1.5 right-1.5 bg-black/75 text-white text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded">
                      {formatDuration(m.durationSec)} · {m.aspectRatio}
                    </span>
                  </div>
                  <div className="p-3 bg-white">
                    <p className="text-xs font-semibold text-slate-900 truncate">{m.title}</p>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                      {formatBytes(m.fileSizeBytes)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </Surface>

      {/* ================================================================= */}
      {/* STEP 2: CHOOSE DESTINATIONS (GROUPED BY PLATFORM)                 */}
      {/* ================================================================= */}
      <Surface className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              2. Where should this video go?
            </h2>
            <p className="text-xs text-slate-500">
              Each platform publishes independently — if one fails, the rest still go live.
            </p>
          </div>
          <Link
            to="/accounts"
            className="text-xs font-medium text-[var(--color-brand)] hover:underline whitespace-nowrap"
          >
            Manage accounts
          </Link>
        </div>

        {accounts.length === 0 ? (
          <div className="p-5 rounded-lg bg-slate-50 border border-slate-200 text-center space-y-2.5">
            <p className="text-sm font-medium text-slate-800">No social accounts connected yet</p>
            <Button size="sm" onClick={() => navigate('/accounts')}>
              Connect Social Accounts
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {PLATFORM_ORDER.filter((p) => accountsByPlatform[p]?.length).map((platform) => {
              const list = accountsByPlatform[platform]!;
              const compat = mediaCompatByPlatform[platform];
              return (
                <div
                  key={platform}
                  className="border border-slate-200 rounded-xl p-3.5 space-y-2.5 bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <PlatformIcon platform={platform} size="sm" />
                      <span className="text-xs font-semibold text-slate-900">
                        {PLATFORM_LIMITS[platform].displayName}
                      </span>
                    </div>
                    {compat && (
                      <span
                        className={`text-[11px] font-medium ${
                          compat.level === 'ready'
                            ? 'text-emerald-700'
                            : compat.level === 'warning'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }`}
                      >
                        {compat.level === 'ready'
                          ? 'Compatible'
                          : compat.level === 'warning'
                          ? 'Notice'
                          : 'Limit issue'}
                      </span>
                    )}
                  </div>

                  <div className="space-y-2">
                    {list.map((acc) => {
                      const checked = selectedAccountIds.includes(acc.id);
                      return (
                        <label
                          key={acc.id}
                          className="flex items-start gap-2.5 p-2 rounded-lg hover:bg-slate-50 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleAccount(acc.id)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[var(--color-brand)]"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-slate-900 truncate">
                              {acc.accountName}
                            </p>
                            <div className="mt-0.5">
                              <StatusIndicator status={acc.health} />
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Surface>

      {/* ================================================================= */}
      {/* STEP 3 & 4: WRITE CONTENT + GEMINI AI ASSIST                      */}
      {/* ================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Caption & Per-Platform Override Tabs */}
        <Surface className="lg:col-span-2 p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              3. Write your caption & platform details
            </h2>
            <p className="text-xs text-slate-500">
              Your main caption is used everywhere by default. Switch tabs to customise any
              platform.
            </p>
          </div>

          {/* Override Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-slate-200">
            <button
              type="button"
              onClick={() => setActiveOverrideTab('main')}
              className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeOverrideTab === 'main'
                  ? 'border-[var(--color-brand)] text-[var(--color-brand-deep)]'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Main Caption (All)
            </button>
            {selectedPlatforms.map((p) => {
              const hasCustom = Boolean(overrides[p]?.caption || overrides[p]?.youtubeTitle);
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setActiveOverrideTab(p)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeOverrideTab === p
                      ? 'border-[var(--color-brand)] text-[var(--color-brand-deep)]'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <PlatformIcon platform={p} size="xs" />
                  <span>{PLATFORM_LIMITS[p].shortName}</span>
                  {hasCustom && <span className="text-[10px] text-[var(--color-brand)]">· Custom</span>}
                </button>
              );
            })}
          </div>

          {/* Main Caption Editor */}
          {activeOverrideTab === 'main' ? (
            <div className="space-y-2">
              <Textarea
                label="Main caption"
                rows={6}
                placeholder={`Tell customers about your video — e.g. fresh work done at ${activeWorkspace.businessProfile.name} in ${activeWorkspace.businessProfile.city}, plus how to book on WhatsApp…`}
                value={mainCaption}
                onChange={(e) => setMainCaption(e.target.value)}
              />
              <div className="flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
                <span>Used for all selected platforms without a custom override</span>
                <span>{mainCaption.length} chars</span>
              </div>
            </div>
          ) : (
            /* Platform-Specific Override Editor */
            (() => {
              const p = activeOverrideTab;
              const caps = PLATFORM_LIMITS[p];
              const ov = overrides[p] ?? {};
              const effectiveText = ov.caption ?? mainCaption;
              const overLimit = effectiveText.length > caps.maxCaptionLength;

              return (
                <div className="space-y-4">
                  {/* YouTube-only fields */}
                  {p === 'youtube' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <Input
                          label="YouTube video title (required)"
                          maxLength={100}
                          placeholder="e.g. Medium Knotless Braids in Johannesburg #Shorts"
                          value={ov.youtubeTitle ?? ''}
                          onChange={(e) => setOverrideField('youtube', 'youtubeTitle', e.target.value)}
                          hint={`${(ov.youtubeTitle ?? '').length} / 100 characters`}
                        />
                      </div>
                      <Select
                        label="YouTube visibility"
                        value={ov.youtubePrivacy ?? 'public'}
                        onChange={(e) =>
                          setOverrideField(
                            'youtube',
                            'youtubePrivacy',
                            e.target.value as 'public' | 'unlisted' | 'private'
                          )
                        }
                      >
                        <option value="public">Public</option>
                        <option value="unlisted">Unlisted</option>
                        <option value="private">Private</option>
                      </Select>
                    </div>
                  )}

                  {/* TikTok-only creator info privacy & interaction fields */}
                  {p === 'tiktok' && (
                    <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                      <Select
                        label="Who can view this TikTok video?"
                        hint="Loaded from your TikTok creator settings."
                        value={ov.tiktokPrivacy ?? tiktokPrivacyChoices[0]}
                        onChange={(e) =>
                          setOverrideField(
                            'tiktok',
                            'tiktokPrivacy',
                            e.target.value as TikTokPrivacyOption
                          )
                        }
                      >
                        {tiktokPrivacyChoices.map((opt) => (
                          <option key={opt} value={opt}>
                            {TIKTOK_PRIVACY_LABELS[opt]}
                          </option>
                        ))}
                      </Select>
                      <div className="flex flex-wrap gap-4 text-xs text-slate-700">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={ov.tiktokAllowComments ?? true}
                            onChange={(e) =>
                              setOverrideField('tiktok', 'tiktokAllowComments', e.target.checked)
                            }
                            className="accent-[var(--color-brand)]"
                          />
                          Allow comments
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={ov.tiktokAllowDuet ?? true}
                            onChange={(e) =>
                              setOverrideField('tiktok', 'tiktokAllowDuet', e.target.checked)
                            }
                            className="accent-[var(--color-brand)]"
                          />
                          Allow Duet
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={ov.tiktokAllowStitch ?? true}
                            onChange={(e) =>
                              setOverrideField('tiktok', 'tiktokAllowStitch', e.target.checked)
                            }
                            className="accent-[var(--color-brand)]"
                          />
                          Allow Stitch
                        </label>
                      </div>
                    </div>
                  )}

                  {/* LinkedIn-only visibility */}
                  {p === 'linkedin' && (
                    <Select
                      label="LinkedIn visibility"
                      value={ov.linkedinVisibility ?? 'PUBLIC'}
                      onChange={(e) =>
                        setOverrideField(
                          'linkedin',
                          'linkedinVisibility',
                          e.target.value as 'PUBLIC' | 'CONNECTIONS'
                        )
                      }
                    >
                      <option value="PUBLIC">Anyone (Public)</option>
                      <option value="CONNECTIONS">Connections only</option>
                    </Select>
                  )}

                  {/* Platform Caption Textarea with Live Counter */}
                  <div className="space-y-2">
                    <Textarea
                      label={`${caps.displayName} caption`}
                      rows={5}
                      value={ov.caption ?? mainCaption}
                      onChange={(e) => setOverrideField(p, 'caption', e.target.value)}
                      error={
                        overLimit
                          ? `Exceeds ${caps.shortName}’s ${caps.maxCaptionLength}-character limit.`
                          : undefined
                      }
                    />
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                      {ov.caption !== undefined ? (
                        <button
                          type="button"
                          onClick={() => setOverrideField(p, 'caption', undefined)}
                          className="font-sans text-xs text-slate-500 hover:text-slate-900 underline cursor-pointer"
                        >
                          Reset to Main Caption
                        </button>
                      ) : (
                        <span className="font-sans text-slate-500">Using Main Caption</span>
                      )}
                      <span className={overLimit ? 'text-red-600 font-semibold' : 'text-slate-500'}>
                        {effectiveText.length} / {caps.maxCaptionLength}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()
          )}
        </Surface>

        {/* STEP 4: GEMINI AI ASSIST PANEL */}
        <Surface className="p-5 space-y-4 h-fit">
          <div>
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--color-brand)]" />
              4. AI Assist
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Uses your {activeWorkspace.businessProfile.name} profile. You always review and edit
              before posting.
            </p>
          </div>

          <Input
            label="What is happening in this video? (optional)"
            placeholder="e.g. Friday silk press special, 3 slots left"
            value={aiTopicHint}
            onChange={(e) => setAiTopicHint(e.target.value)}
          />

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Tone"
              value={aiTone}
              onChange={(e) => setAiTone(e.target.value as CaptionTone)}
            >
              <option value="Friendly">Friendly</option>
              <option value="Professional">Professional</option>
              <option value="Fun">Fun</option>
              <option value="Urgent/Sale">Urgent / Sale</option>
            </Select>

            <Select
              label="Language"
              value={aiLanguage}
              onChange={(e) => setAiLanguage(e.target.value as CaptionLanguage)}
            >
              <option value="English">English</option>
              <option value="isiZulu">isiZulu (Beta)</option>
              <option value="Sepedi">Sepedi (Beta)</option>
              <option value="Setswana">Setswana (Beta)</option>
              <option value="Afrikaans">Afrikaans (Beta)</option>
            </Select>
          </div>

          {aiLanguage !== 'English' && (
            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              {aiLanguage} is in beta — please check the wording before posting.
            </p>
          )}

          <div className="space-y-2">
            <Button
              type="button"
              className="w-full"
              loading={aiBusy === 'caption'}
              onClick={() => void handleAiWriteCaption()}
            >
              <Wand2 className="w-4 h-4" />
              Write my caption
            </Button>

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={aiBusy === 'adapt'}
                onClick={() => void handleAiAdaptPlatforms()}
              >
                Adapt per platform
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={aiBusy === 'hashtags'}
                onClick={() => void handleAiHashtags()}
              >
                <Hash className="w-3.5 h-3.5" />
                Hashtags
              </Button>
            </div>

            {selectedPlatforms.includes('youtube') && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                loading={aiBusy === 'yt'}
                onClick={() => void handleAiYoutubeTitle()}
              >
                Generate YouTube title
              </Button>
            )}
          </div>

          {/* AI Preview: Generated Main Caption */}
          {aiPreviewCaption && (
            <div className="p-3.5 rounded-lg bg-[var(--color-brand-tint)] border border-emerald-200 space-y-2.5">
              <p className="text-xs font-semibold text-slate-900">Suggested caption (review first)</p>
              {aiPreviewCaption.betaNote && (
                <p className="text-[11px] text-amber-800">{aiPreviewCaption.betaNote}</p>
              )}
              <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                {aiPreviewCaption.caption}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setMainCaption(aiPreviewCaption.caption);
                    setAiPreviewCaption(null);
                    showToast('Caption applied — edit anytime', 'success');
                  }}
                >
                  Use this caption
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setAiPreviewCaption(null)}
                >
                  Dismiss
                </Button>
              </div>
            </div>
          )}

          {/* AI Preview: Platform Adaptations */}
          {aiPreviewAdaptations && (
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
              <p className="text-xs font-semibold text-slate-900">Tailored platform versions</p>
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {(Object.keys(aiPreviewAdaptations) as PlatformId[]).map((p) => {
                  const ad = aiPreviewAdaptations[p];
                  if (!ad) return null;
                  return (
                    <div key={p} className="text-xs border-t border-slate-200 pt-2">
                      <p className="font-semibold text-slate-800">{PLATFORM_LIMITS[p].shortName}</p>
                      {ad.youtubeTitle && (
                        <p className="text-slate-700 font-medium">Title: {ad.youtubeTitle}</p>
                      )}
                      <p className="text-slate-600 line-clamp-3 mt-0.5">{ad.caption}</p>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setOverrides((prev) => {
                      const next = { ...prev };
                      for (const p of Object.keys(aiPreviewAdaptations) as PlatformId[]) {
                        const ad = aiPreviewAdaptations[p];
                        if (ad) {
                          next[p] = {
                            ...(next[p] ?? {}),
                            caption: ad.caption,
                            ...(ad.youtubeTitle ? { youtubeTitle: ad.youtubeTitle } : {}),
                          };
                        }
                      }
                      return next;
                    });
                    setAiPreviewAdaptations(null);
                    showToast('Platform versions applied to tabs', 'success');
                  }}
                >
                  Apply all
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setAiPreviewAdaptations(null)}
                >
                  Dismiss
                </Button>
              </div>
            </div>
          )}

          {/* AI Preview: Hashtags */}
          {aiPreviewHashtags.length > 0 && (
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
              <p className="text-xs font-semibold text-slate-900">Tap hashtags to add</p>
              <div className="flex flex-wrap gap-1.5">
                {aiPreviewHashtags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() =>
                      setMainCaption((prev) =>
                        prev.includes(tag) ? prev : `${prev.trim()} ${tag}`.trim()
                      )
                    }
                    className="px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 rounded-md hover:border-[var(--color-brand)] hover:text-[var(--color-brand)] cursor-pointer"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* AI Preview: YouTube Titles */}
          {aiPreviewTitles.length > 0 && (
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
              <p className="text-xs font-semibold text-slate-900">Pick a YouTube title</p>
              <div className="space-y-1.5">
                {aiPreviewTitles.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setOverrideField('youtube', 'youtubeTitle', t);
                      setActiveOverrideTab('youtube');
                      setAiPreviewTitles([]);
                      showToast('YouTube title applied', 'success');
                    }}
                    className="w-full text-left p-2 text-xs bg-white border border-slate-200 rounded-md hover:border-[var(--color-brand)] cursor-pointer"
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}
        </Surface>
      </div>

      {/* ================================================================= */}
      {/* STEP 5: PRE-FLIGHT CHECKLIST                                      */}
      {/* ================================================================= */}
      <Surface className="p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">5. Pre-flight check</h2>
            <p className="text-xs text-slate-500">
              Automatic check against every destination’s duration, file size, caption, and
              connection rules.
            </p>
          </div>
          {validating && <span className="text-xs text-slate-500">Checking…</span>}
        </div>

        {validationResults.length === 0 ? (
          <p className="text-xs text-slate-500">
            Select at least one connected account above to run pre-flight checks.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {validationResults.map((res) => (
              <div key={res.accountId} className="p-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <PlatformIcon platform={res.platform} size="sm" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{res.accountName}</p>
                    <p className="text-xs text-slate-500">
                      {PLATFORM_LIMITS[res.platform].displayName}
                    </p>
                  </div>
                </div>

                <div className="space-y-1 sm:text-right">
                  {res.issues.length === 0 ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                      <CheckCircle2 className="w-4 h-4" />
                      Ready to publish
                    </span>
                  ) : (
                    res.issues.map((iss, idx) => (
                      <p
                        key={idx}
                        className={`text-xs flex items-start sm:justify-end gap-1.5 ${
                          iss.severity === 'error' ? 'text-red-700 font-medium' : 'text-amber-700'
                        }`}
                      >
                        {iss.severity === 'error' ? (
                          <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        )}
                        <span>{iss.message}</span>
                      </p>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Surface>

      {/* ================================================================= */}
      {/* STEP 6: PUBLISH / SCHEDULE / SAVE AS DRAFT                        */}
      {/* ================================================================= */}
      <Surface className="p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">6. When should this post go live?</h2>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMode('now')}
            className={`px-4 py-2.5 text-sm font-medium rounded-lg border cursor-pointer transition-colors ${
              mode === 'now'
                ? 'bg-[var(--color-brand-tint)] border-[var(--color-brand)] text-[var(--color-brand-deep)]'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Post now
          </button>
          <button
            type="button"
            onClick={() => setMode('schedule')}
            className={`px-4 py-2.5 text-sm font-medium rounded-lg border cursor-pointer transition-colors ${
              mode === 'schedule'
                ? 'bg-[var(--color-brand-tint)] border-[var(--color-brand)] text-[var(--color-brand-deep)]'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Schedule for later
          </button>
        </div>

        {mode === 'schedule' && (
          <div className="max-w-sm">
            <Input
              label={`Date & time (${activeWorkspace.timezone})`}
              type="datetime-local"
              value={scheduledLocal}
              onChange={(e) => setScheduledLocal(e.target.value)}
            />
          </div>
        )}

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
          <Button
            type="button"
            variant="outline"
            loading={submitting}
            onClick={() => void handleFinalSubmit('draft')}
          >
            Save as Draft
          </Button>

          <Button
            type="button"
            size="lg"
            loading={submitting}
            disabled={hasBlockingErrors || selectedAccountIds.length === 0 || !selectedMedia}
            onClick={() => void handleFinalSubmit(mode === 'schedule' ? 'schedule' : 'now')}
          >
            {mode === 'schedule' ? (
              <>
                <CalendarClock className="w-4 h-4" />
                <span>Schedule Post</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Publish to {selectedAccountIds.length} Account{selectedAccountIds.length === 1 ? '' : 's'}</span>
              </>
            )}
          </Button>
        </div>
      </Surface>
    </div>
  );
}
