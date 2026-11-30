/**
 * DingDong — Social Publisher Home Dashboard
 *
 * Shows:
 * - Onboarding progress checklist (until completed or dismissed)
 * - 4-column tabular KPI row (Posts this week, Published, Scheduled, Needs attention)
 * - Upcoming scheduled queue + Connected account health
 * - Plan usage meters (accounts, posts, storage, AI generations)
 * - Coming soon modules roadmap with working "Notify me" buttons
 */

import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Circle,
  Link2,
  Plus,
  X,
} from 'lucide-react';
import {
  formatBytes,
  formatSaDateTime,
  PLANS,
} from '../../../shared/entitlements.ts';
import { COMING_SOON_MODULES } from '../../../shared/moduleRegistry.ts';
import {
  Button,
  EmptyState,
  Skeleton,
  StatusIndicator,
  Surface,
  UsageMeter,
} from '../../../core/components/ui.tsx';
import { useApp } from '../../../core/context/AppContext.tsx';
import { PlatformIcon } from '../components/PlatformIcon.tsx';

export function DashboardPage() {
  const {
    activeWorkspace,
    canEdit,
    accounts,
    posts,
    jobs,
    loadingWorkspace,
    dismissOnboardingChecklist,
    toggleComingSoonInterest,
  } = useApp();
  const navigate = useNavigate();

  if (loadingWorkspace || !activeWorkspace) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      </div>
    );
  }

  const plan = PLANS[activeWorkspace.planId];
  const weekAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;

  const postsThisWeek = posts.filter((p) => new Date(p.createdAt).getTime() >= weekAgoMs).length;
  const publishedCount = jobs.filter((j) => j.status === 'published').length;
  const failedCount = jobs.filter((j) => j.status === 'failed').length;
  const upcomingScheduled = posts
    .filter((p) => p.status === 'scheduled' && p.scheduledAt)
    .sort((a, b) => (a.scheduledAt || '').localeCompare(b.scheduledAt || ''));

  const unhealthyAccounts = accounts.filter((a) => a.health !== 'ok');

  const checklist = activeWorkspace.onboardingChecklist;
  const checklistSteps = [
    {
      label: 'Set up your Business Profile',
      done: checklist.businessProfileComplete,
      to: '/settings',
    },
    {
      label: 'Connect at least one social account',
      done: checklist.firstAccountConnected || accounts.length > 0,
      to: '/accounts',
    },
    {
      label: 'Publish or schedule your first video',
      done: checklist.firstPostCreated || posts.length > 0,
      to: '/create',
    },
  ];
  const allStepsDone = checklistSteps.every((s) => s.done);
  const showChecklist = !checklist.dismissed && !allStepsDone;

  const storageMb = Math.round((activeWorkspace.usage.storageUsedBytes / (1024 * 1024)) * 10) / 10;

  return (
    <div className="space-y-7">
      {/* Greeting & Single Primary Focal CTA */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {activeWorkspace.businessProfile.city} · {activeWorkspace.timezone}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mt-0.5">
            {activeWorkspace.businessProfile.name}
          </h1>
        </div>
        {canEdit && (
          <Button size="lg" onClick={() => navigate('/create')}>
            <Plus className="w-4 h-4" />
            <span>Create Post</span>
          </Button>
        )}
      </div>

      {/* Onboarding Progress Checklist */}
      {showChecklist && (
        <Surface className="p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Get started with DingDong</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Finish these quick steps to start publishing across all your social accounts.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void dismissOnboardingChecklist()}
              aria-label="Dismiss checklist"
              className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            {checklistSteps.map((s) => (
              <Link
                key={s.label}
                to={s.to}
                className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 hover:border-slate-300 transition-colors"
              >
                {s.done ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <Circle className="w-4 h-4 text-slate-300 shrink-0" />
                )}
                <span
                  className={`text-xs font-medium ${
                    s.done ? 'text-slate-400 line-through' : 'text-slate-800'
                  }`}
                >
                  {s.label}
                </span>
              </Link>
            ))}
          </div>
        </Surface>
      )}

      {/* Account Health Alert (if any connection expired or expiring) */}
      {unhealthyAccounts.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
            <div className="text-xs text-amber-900">
              <p className="font-semibold">
                {unhealthyAccounts.length} connected account
                {unhealthyAccounts.length === 1 ? ' needs' : 's need'} attention
              </p>
              <p className="mt-0.5">
                {unhealthyAccounts
                  .map((a) => `${a.accountName} (${a.health === 'reconnect_needed' ? 'Connection expired' : 'Expiring soon'})`)
                  .join(' · ')}
              </p>
            </div>
          </div>
          <Button size="sm" variant="outline" onClick={() => navigate('/accounts')}>
            Review Accounts
          </Button>
        </div>
      )}

      {/* 4-Column Tabular KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Surface className="p-5">
          <p className="text-xs font-medium text-slate-500">Posts this week</p>
          <p className="mt-2 font-mono tabular-nums text-3xl font-bold text-slate-900">
            {postsThisWeek}
          </p>
          <p className="mt-1 text-xs text-slate-500">Last 7 days</p>
        </Surface>

        <Surface className="p-5">
          <p className="text-xs font-medium text-slate-500">Published posts</p>
          <p className="mt-2 font-mono tabular-nums text-3xl font-bold text-emerald-700">
            {publishedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Live across platforms</p>
        </Surface>

        <Surface className="p-5">
          <p className="text-xs font-medium text-slate-500">Scheduled</p>
          <p className="mt-2 font-mono tabular-nums text-3xl font-bold text-amber-700">
            {upcomingScheduled.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Queued in SAST</p>
        </Surface>

        <Surface className="p-5">
          <p className="text-xs font-medium text-slate-500">Failed deliveries</p>
          <p
            className={`mt-2 font-mono tabular-nums text-3xl font-bold ${
              failedCount > 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {failedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {failedCount > 0 ? 'Ready to retry' : 'All clear'}
          </p>
        </Surface>
      </div>

      {/* Main 2-Column Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Upcoming Scheduled Posts */}
        <Surface className="lg:col-span-2 overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Upcoming scheduled posts</h2>
              <p className="text-xs text-slate-500">
                Times shown in South Africa Standard Time ({activeWorkspace.timezone})
              </p>
            </div>
            <Link
              to="/calendar"
              className="text-xs font-medium text-[var(--color-brand)] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
            >
              Open Calendar
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {upcomingScheduled.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Calendar className="w-5 h-5" />}
                title="No scheduled posts yet"
                description="Schedule your next video ahead of time so DingDong publishes automatically while you focus on customers."
                action={
                  canEdit ? (
                    <Button size="sm" onClick={() => navigate('/create')}>
                      Schedule a Post
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {upcomingScheduled.slice(0, 5).map((post) => {
                const postJobs = jobs.filter((j) => j.postId === post.id);
                return (
                  <div
                    key={post.id}
                    className="px-5 py-4 flex items-center gap-4 hover:bg-slate-50/70 transition-colors"
                  >
                    {post.mediaThumbnailUrl ? (
                      <img
                        src={post.mediaThumbnailUrl}
                        alt={post.mediaTitle || 'Video preview'}
                        referrerPolicy="no-referrer"
                        className="w-14 h-14 rounded-lg object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-lg bg-slate-100 border border-slate-200 shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {post.mediaTitle || post.mainCaption.slice(0, 60)}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">{post.mainCaption}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono tabular-nums text-slate-700">
                          {post.scheduledAt
                            ? formatSaDateTime(post.scheduledAt, activeWorkspace.timezone)
                            : 'Scheduled'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <div className="flex items-center gap-1">
                          {postJobs.map((j) => (
                            <PlatformIcon key={j.id} platform={j.platform} size="xs" />
                          ))}
                        </div>
                      </div>
                    </div>
                    <Link
                      to="/posts"
                      className="text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                    >
                      Manage
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </Surface>

        {/* Right Column: Plan Usage Meters + Connected Accounts Health */}
        <div className="space-y-6">
          <Surface className="p-5 space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                {plan.name} plan usage
              </h2>
              <Link
                to="/settings"
                className="text-xs font-medium text-[var(--color-brand)] hover:underline"
              >
                Manage plan
              </Link>
            </div>

            <div className="space-y-3.5">
              <UsageMeter
                label="Connected accounts"
                currentLabel={String(accounts.length)}
                limitLabel={String(plan.limits.maxConnectedAccounts)}
                pct={(accounts.length / plan.limits.maxConnectedAccounts) * 100}
              />
              <UsageMeter
                label="Posts this month"
                currentLabel={String(activeWorkspace.usage.postsThisMonth)}
                limitLabel={String(plan.limits.maxPostsPerMonth)}
                pct={(activeWorkspace.usage.postsThisMonth / plan.limits.maxPostsPerMonth) * 100}
              />
              <UsageMeter
                label="Video library storage"
                currentLabel={formatBytes(activeWorkspace.usage.storageUsedBytes)}
                limitLabel={
                  plan.limits.maxStorageMb >= 1024
                    ? `${(plan.limits.maxStorageMb / 1024).toFixed(0)} GB`
                    : `${plan.limits.maxStorageMb} MB`
                }
                pct={(storageMb / plan.limits.maxStorageMb) * 100}
              />
              <UsageMeter
                label="AI caption assists"
                currentLabel={String(activeWorkspace.usage.aiGenerationsThisMonth)}
                limitLabel={String(plan.limits.maxAiGenerationsPerMonth)}
                pct={
                  (activeWorkspace.usage.aiGenerationsThisMonth /
                    plan.limits.maxAiGenerationsPerMonth) *
                  100
                }
              />
            </div>
          </Surface>

          <Surface className="p-5 space-y-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Connected accounts</h2>
              <Link
                to="/accounts"
                className="text-xs font-medium text-[var(--color-brand)] hover:underline"
              >
                View all
              </Link>
            </div>

            {accounts.length === 0 ? (
              <div className="py-4 text-center space-y-2.5">
                <p className="text-xs text-slate-500">No social accounts connected yet.</p>
                <Button size="sm" variant="outline" onClick={() => navigate('/accounts')}>
                  <Link2 className="w-3.5 h-3.5" />
                  Connect Accounts
                </Button>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {accounts.map((acc) => (
                  <li key={acc.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlatformIcon platform={acc.platform} size="sm" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {acc.accountName}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">{acc.accountType}</p>
                      </div>
                    </div>
                    <StatusIndicator status={acc.health} />
                  </li>
                ))}
              </ul>
            )}
          </Surface>
        </div>
      </div>

      {/* Platform Vision: Coming Soon Modules */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Growing with your business on DingDong
          </h2>
          <p className="text-xs text-slate-500">
            Social Publisher is live today. Tap Notify me on upcoming modules you want next.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {COMING_SOON_MODULES.map((mod) => {
            const notified = activeWorkspace.comingSoonInterests.includes(mod.id);
            return (
              <div
                key={mod.id}
                className="bg-slate-50/90 border border-slate-200 rounded-xl p-4 flex flex-col justify-between space-y-3"
              >
                <div>
                  <p className="text-[11px] font-medium text-slate-400">Coming soon</p>
                  <h3 className="text-sm font-semibold text-slate-700 mt-0.5">{mod.name}</h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">{mod.description}</p>
                </div>
                <Button
                  size="sm"
                  variant={notified ? 'secondary' : 'outline'}
                  className="w-full"
                  onClick={() => void toggleComingSoonInterest(mod.id)}
                >
                  {notified ? 'Notified' : 'Notify me'}
                </Button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
