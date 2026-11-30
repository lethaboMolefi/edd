/**
 * DingDong — Posts List & Per-Platform Job Status Dashboard
 *
 * - Filter by status, platform, date, or keyword
 * - Expand each post to inspect independent PublishJob states, live post URLs,
 *   human-readable errors + suggested fixes, and Retry / Edit / Duplicate / Cancel / Delete actions
 */

import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  ListVideo,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { formatSaDateTime } from '../../../shared/entitlements.ts';
import { PLATFORM_LIMITS, PLATFORM_ORDER } from '../../../shared/platformLimits.ts';
import type { PlatformId, PostOverallStatus } from '../../../shared/types.ts';
import {
  Button,
  EmptyState,
  StatusIndicator,
  Surface,
} from '../../../core/components/ui.tsx';
import { useApp } from '../../../core/context/AppContext.tsx';
import { PlatformIcon } from '../components/PlatformIcon.tsx';

export function PostsPage() {
  const {
    activeWorkspace,
    canEdit,
    posts,
    jobs,
    retryPublishJob,
    cancelScheduledPost,
    deletePost,
  } = useApp();
  const navigate = useNavigate();

  const [statusFilter, setStatusFilter] = useState<'all' | PostOverallStatus>('all');
  const [platformFilter, setPlatformFilter] = useState<'all' | PlatformId>('all');
  const [dateFilter, setDateFilter] = useState('');
  const [searchText, setSearchText] = useState('');
  const [expandedPostIds, setExpandedPostIds] = useState<string[]>(() =>
    posts.slice(0, 2).map((p) => p.id)
  );

  const filteredPosts = useMemo(() => {
    return posts.filter((post) => {
      if (statusFilter !== 'all' && post.status !== statusFilter) return false;
      const postJobs = jobs.filter((j) => j.postId === post.id);
      if (
        platformFilter !== 'all' &&
        !postJobs.some((j) => j.platform === platformFilter)
      ) {
        return false;
      }
      if (dateFilter) {
        const refDate = (post.scheduledAt || post.createdAt).slice(0, 10);
        if (refDate !== dateFilter) return false;
      }
      if (searchText.trim()) {
        const q = searchText.toLowerCase();
        const hay = `${post.mediaTitle || ''} ${post.mainCaption}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [posts, jobs, statusFilter, platformFilter, dateFilter, searchText]);

  const toggleExpand = (postId: string) => {
    setExpandedPostIds((prev) =>
      prev.includes(postId) ? prev.filter((id) => id !== postId) : [...prev, postId]
    );
  };

  if (!activeWorkspace) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Posts</h1>
          <p className="text-sm text-slate-600 mt-1">
            Track every video across each connected platform, open live links, or retry failed
            deliveries.
          </p>
        </div>
        {canEdit && (
          <Button onClick={() => navigate('/create')}>
            <Plus className="w-4 h-4" />
            <span>Create Post</span>
          </Button>
        )}
      </div>

      {/* Filter Bar */}
      <Surface className="p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'published', label: 'Published' },
              { id: 'scheduled', label: 'Scheduled' },
              { id: 'publishing', label: 'In Progress' },
              { id: 'partial_failure', label: 'Needs Attention' },
              { id: 'failed', label: 'Failed' },
              { id: 'draft', label: 'Drafts' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === f.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              placeholder="Search captions or video titles…"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="w-full min-h-[40px] pl-9 pr-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
            />
          </div>

          <select
            aria-label="Filter by platform"
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value as 'all' | PlatformId)}
            className="min-h-[40px] px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-800"
          >
            <option value="all">All platforms</option>
            {PLATFORM_ORDER.map((p) => (
              <option key={p} value={p}>
                {PLATFORM_LIMITS[p].displayName}
              </option>
            ))}
          </select>

          <input
            type="date"
            aria-label="Filter by date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="min-h-[40px] px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-800 font-mono"
          />
        </div>
      </Surface>

      {/* Posts List */}
      {filteredPosts.length === 0 ? (
        <EmptyState
          icon={<ListVideo className="w-5 h-5" />}
          title="No posts match your filters"
          description="Try clearing a filter or create a new multi-platform video post."
          action={
            canEdit ? (
              <Button onClick={() => navigate('/create')}>Create a Post</Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {filteredPosts.map((post) => {
            const postJobs = jobs.filter((j) => j.postId === post.id);
            const expanded = expandedPostIds.includes(post.id);
            const canModifySchedule = post.status === 'scheduled' || post.status === 'draft';

            return (
              <Surface key={post.id} className="overflow-hidden">
                {/* Summary Row */}
                <div className="p-4 sm:p-5 flex flex-col sm:flex-row gap-4">
                  {post.mediaThumbnailUrl ? (
                    <img
                      src={post.mediaThumbnailUrl}
                      alt={post.mediaTitle || 'Video thumbnail'}
                      referrerPolicy="no-referrer"
                      className="w-full sm:w-28 h-40 sm:h-20 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-full sm:w-28 h-20 rounded-lg bg-slate-100 border border-slate-200 shrink-0" />
                  )}

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-semibold text-slate-900 truncate">
                        {post.mediaTitle || 'Video Post'}
                      </h2>
                      <StatusIndicator status={post.status} />
                    </div>

                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {post.mainCaption || 'No caption written yet.'}
                    </p>

                    <div className="pt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono tabular-nums">
                        {post.status === 'scheduled' && post.scheduledAt
                          ? `Scheduled ${formatSaDateTime(post.scheduledAt, activeWorkspace.timezone)}`
                          : `Created ${formatSaDateTime(post.createdAt, activeWorkspace.timezone)}`}
                      </span>
                      <span aria-hidden="true">·</span>
                      <div className="flex items-center gap-1">
                        {postJobs.map((j) => (
                          <PlatformIcon key={j.id} platform={j.platform} size="xs" />
                        ))}
                      </div>
                      <span aria-hidden="true">·</span>
                      <span>
                        {postJobs.filter((j) => j.status === 'published').length}/{postJobs.length}{' '}
                        live
                      </span>
                    </div>
                  </div>

                  {/* Row Action Controls */}
                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleExpand(post.id)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                    >
                      <span>{expanded ? 'Hide details' : 'Platform status'}</span>
                      {expanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {canEdit && (
                      <div className="flex items-center gap-1">
                        {canModifySchedule && (
                          <button
                            type="button"
                            onClick={() => navigate(`/create?editPostId=${encodeURIComponent(post.id)}`)}
                            title="Edit post"
                            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/create?duplicatePostId=${encodeURIComponent(post.id)}`)
                          }
                          title="Duplicate post"
                          className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        {post.status === 'scheduled' && (
                          <button
                            type="button"
                            onClick={() => void cancelScheduledPost(post.id)}
                            title="Cancel schedule"
                            className="p-2 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50 cursor-pointer"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void deletePost(post.id)}
                          title="Delete post"
                          className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Expanded Per-Platform Independent PublishJobs */}
                {expanded && (
                  <div className="border-t border-slate-200 bg-slate-50/70 px-4 sm:px-5 py-3.5">
                    <p className="text-xs font-semibold text-slate-700 mb-2.5">
                      Per-platform delivery status
                    </p>
                    {postJobs.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        Draft saved — open Edit to choose destinations and publish.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-200/80 bg-white border border-slate-200 rounded-lg">
                        {postJobs.map((job) => (
                          <div
                            key={job.id}
                            className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <PlatformIcon platform={job.platform} size="sm" />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-xs font-semibold text-slate-900">
                                    {job.accountName}
                                  </span>
                                  <span className="text-slate-300" aria-hidden="true">
                                    ·
                                  </span>
                                  <StatusIndicator status={job.status} />
                                  {job.attempts > 1 && (
                                    <span className="text-[11px] font-mono text-slate-400">
                                      Attempt {job.attempts}/{job.maxAttempts}
                                    </span>
                                  )}
                                </div>

                                {job.errorMessage && (
                                  <p className="text-xs text-red-700 mt-1">
                                    {job.errorMessage}{' '}
                                    {job.suggestedFix && (
                                      <span className="text-slate-700">{job.suggestedFix}</span>
                                    )}
                                  </p>
                                )}

                                {job.status === 'queued' && job.nextRetryAt && (
                                  <p className="text-xs text-amber-700 mt-1">
                                    Temporary platform busy error — retrying automatically at{' '}
                                    <span className="font-mono">
                                      {formatSaDateTime(job.nextRetryAt, activeWorkspace.timezone)}
                                    </span>
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {job.status === 'published' && job.platformPostUrl && (
                                <a
                                  href={job.platformPostUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-brand)] hover:underline whitespace-nowrap"
                                >
                                  <span>View live post</span>
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}

                              {job.status === 'failed' && canEdit && (
                                <div className="flex items-center gap-2">
                                  {job.errorCode === 'TOKEN_EXPIRED' && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => navigate('/accounts')}
                                    >
                                      Reconnect
                                    </Button>
                                  )}
                                  <Button
                                    size="sm"
                                    onClick={() => void retryPublishJob(job.id)}
                                  >
                                    <RefreshCw className="w-3.5 h-3.5" />
                                    Retry
                                  </Button>
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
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
