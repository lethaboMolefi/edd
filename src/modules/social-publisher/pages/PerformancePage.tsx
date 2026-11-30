/**
 * DingDong — Performance Analytics Placeholder
 *
 * Driven by the pluggable AnalyticsProvider interface (currently MockAnalyticsProvider).
 * Displays views, likes, comments, and shares per platform and per published post.
 */

import React, { useEffect, useState } from 'react';
import { BarChart3, Info } from 'lucide-react';
import { formatSaDate } from '../../../shared/entitlements.ts';
import { PLATFORM_LIMITS, PLATFORM_ORDER } from '../../../shared/platformLimits.ts';
import type { AnalyticsSummary } from '../../../shared/types.ts';
import { EmptyState, Skeleton, Surface } from '../../../core/components/ui.tsx';
import { useApp } from '../../../core/context/AppContext.tsx';
import { analyticsProvider } from '../../../core/services/providers.ts';
import { PlatformIcon } from '../components/PlatformIcon.tsx';

export function PerformancePage() {
  const { activeWorkspace, posts, jobs } = useApp();
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeWorkspace) return;
    let active = true;
    setLoading(true);
    analyticsProvider
      .getWorkspaceAnalytics(activeWorkspace.id, posts, jobs)
      .then((res) => {
        if (active) setSummary(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeWorkspace, posts, jobs]);

  if (!activeWorkspace) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Performance</h1>
        <p className="text-sm text-slate-600 mt-1">
          See how your published videos perform across every connected platform.
        </p>
      </div>

      {/* Clear Placeholder Notice */}
      <div className="bg-slate-100/80 border border-slate-200 rounded-xl p-4 flex items-start gap-2.5 text-xs text-slate-600">
        <Info className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
        <p className="leading-relaxed">
          Showing simulated performance data via the <strong className="text-slate-800">AnalyticsProvider</strong>{' '}
          interface so you can preview reporting today. Real platform insights (Meta Graph Insights,
          TikTok Display API, YouTube Analytics, LinkedIn & X) plug in directly once live apps are
          approved.
        </p>
      </div>

      {loading || !summary ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : summary.postMetrics.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="w-5 h-5" />}
          title="No published videos yet"
          description="Once your first post goes live, views, likes, comments, and shares per platform will appear here."
        />
      ) : (
        <>
          {/* 4-Column Totals */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Total views', val: summary.totalViews },
              { label: 'Likes', val: summary.totalLikes },
              { label: 'Comments', val: summary.totalComments },
              { label: 'Shares', val: summary.totalShares },
            ].map((stat) => (
              <Surface key={stat.label} className="p-5">
                <p className="text-xs font-medium text-slate-500">{stat.label}</p>
                <p className="mt-2 font-mono tabular-nums text-3xl font-bold text-slate-900">
                  {stat.val.toLocaleString('en-ZA')}
                </p>
              </Surface>
            ))}
          </div>

          {/* By Platform Breakdown */}
          <Surface className="overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">By platform</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs font-semibold text-slate-500 bg-slate-50/70">
                    <th className="py-3 px-5">Platform</th>
                    <th className="py-3 px-4 text-right">Live posts</th>
                    <th className="py-3 px-4 text-right">Views</th>
                    <th className="py-3 px-4 text-right">Likes</th>
                    <th className="py-3 px-4 text-right">Comments</th>
                    <th className="py-3 px-5 text-right">Shares</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {PLATFORM_ORDER.filter((p) => summary.byPlatform[p].posts > 0).map((p) => {
                    const row = summary.byPlatform[p];
                    return (
                      <tr key={p} className="hover:bg-slate-50/60">
                        <td className="py-3 px-5">
                          <div className="flex items-center gap-2.5">
                            <PlatformIcon platform={p} size="sm" />
                            <span className="font-medium text-slate-900">
                              {PLATFORM_LIMITS[p].displayName}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {row.posts}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {row.views.toLocaleString('en-ZA')}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {row.likes.toLocaleString('en-ZA')}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {row.comments.toLocaleString('en-ZA')}
                        </td>
                        <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-700">
                          {row.shares.toLocaleString('en-ZA')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Surface>

          {/* Per-Post Metrics */}
          <Surface className="overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">Post breakdown</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs font-semibold text-slate-500 bg-slate-50/70">
                    <th className="py-3 px-5">Video & Platform</th>
                    <th className="py-3 px-4">Published</th>
                    <th className="py-3 px-4 text-right">Views</th>
                    <th className="py-3 px-4 text-right">Likes</th>
                    <th className="py-3 px-4 text-right">Comments</th>
                    <th className="py-3 px-5 text-right">Shares</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.postMetrics.map((m, idx) => (
                    <tr key={`${m.postId}_${m.platform}_${idx}`} className="hover:bg-slate-50/60">
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-2.5 min-w-[200px]">
                          <PlatformIcon platform={m.platform} size="xs" />
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 truncate max-w-xs">
                              {m.postTitle}
                            </p>
                            <p className="text-xs text-slate-500">{m.accountName}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {formatSaDate(m.publishedAt, activeWorkspace.timezone)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {m.views.toLocaleString('en-ZA')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {m.likes.toLocaleString('en-ZA')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {m.comments.toLocaleString('en-ZA')}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-700">
                        {m.shares.toLocaleString('en-ZA')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Surface>
        </>
      )}
    </div>
  );
}
