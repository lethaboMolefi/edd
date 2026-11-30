/**
 * DingDong — Pluggable Provider Interfaces & Mock Implementations
 *
 * Swap these with real South African & platform services when ready:
 * - BillingProvider -> PayFast / Ozow / Yoco Subscriptions
 * - EmailNotificationProvider -> Resend / Postmark / SendGrid
 * - AnalyticsProvider -> Meta Insights, TikTok Display API, YouTube Analytics, LinkedIn, X
 */

import { PLANS } from '../../shared/entitlements.ts';
import type {
  AnalyticsProvider,
  AnalyticsSummary,
  BillingCheckoutResult,
  BillingProvider,
  EmailNotificationPayload,
  EmailNotificationProvider,
  PlatformId,
  PostPlatformMetric,
  PostRecord,
  PublishJob,
  PlanId,
} from '../../shared/types.ts';

export class MockBillingProvider implements BillingProvider {
  readonly providerName = 'Mock Billing (PayFast Ready)';

  async changePlan(_workspaceId: string, newPlanId: PlanId): Promise<BillingCheckoutResult> {
    await new Promise((r) => setTimeout(r, 350));
    const plan = PLANS[newPlanId];
    return {
      provider: this.providerName,
      status: 'completed',
      planId: newPlanId,
      message:
        plan.priceZarMonthly === 0
          ? 'Switched to the Free plan (R0/month).'
          : `Plan updated to ${plan.name} (R${plan.priceZarMonthly}/month — simulated checkout; PayFast will plug in here for live billing).`,
    };
  }

  async getPortalUrl(): Promise<string | null> {
    return null;
  }
}

export class MockEmailNotificationProvider implements EmailNotificationProvider {
  readonly providerName = 'Mock Email Provider';

  async sendEmail(payload: EmailNotificationPayload) {
    console.info(
      `[DingDong Email Mock] To: ${payload.to} | Subject: ${payload.subject}`
    );
    return {
      queued: true,
      messageId: `mock_email_${Date.now()}`,
    };
  }
}

function deterministicHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export class MockAnalyticsProvider implements AnalyticsProvider {
  readonly providerName = 'Mock Insights Provider';

  async getWorkspaceAnalytics(
    _workspaceId: string,
    posts: PostRecord[],
    jobs: PublishJob[]
  ): Promise<AnalyticsSummary> {
    const emptyPlatform = () => ({ views: 0, likes: 0, comments: 0, shares: 0, posts: 0 });
    const byPlatform: AnalyticsSummary['byPlatform'] = {
      facebook: emptyPlatform(),
      instagram: emptyPlatform(),
      tiktok: emptyPlatform(),
      youtube: emptyPlatform(),
      linkedin: emptyPlatform(),
      x: emptyPlatform(),
    };

    const postMap = new Map(posts.map((p) => [p.id, p]));
    const publishedJobs = jobs.filter((j) => j.status === 'published');

    const postMetrics: PostPlatformMetric[] = publishedJobs.map((job) => {
      const seed = deterministicHash(`${job.id}:${job.platform}`);
      const platformMultiplier: Record<PlatformId, number> = {
        tiktok: 3.2,
        instagram: 2.1,
        youtube: 1.8,
        facebook: 1.4,
        linkedin: 0.7,
        x: 0.9,
      };
      const mult = platformMultiplier[job.platform] ?? 1;
      const views = Math.round((420 + (seed % 2900)) * mult);
      const likes = Math.round(views * (0.06 + ((seed % 7) * 0.01)));
      const comments = Math.round(likes * (0.08 + ((seed % 5) * 0.015)));
      const shares = Math.round(likes * (0.14 + ((seed % 6) * 0.02)));

      byPlatform[job.platform].views += views;
      byPlatform[job.platform].likes += likes;
      byPlatform[job.platform].comments += comments;
      byPlatform[job.platform].shares += shares;
      byPlatform[job.platform].posts += 1;

      const post = postMap.get(job.postId);
      return {
        postId: job.postId,
        postTitle: post?.mediaTitle || post?.mainCaption.slice(0, 48) || 'Video post',
        platform: job.platform,
        accountName: job.accountName,
        publishedAt: job.publishedAt || job.updatedAt,
        views,
        likes,
        comments,
        shares,
      };
    });

    const totals = postMetrics.reduce(
      (acc, m) => ({
        views: acc.views + m.views,
        likes: acc.likes + m.likes,
        comments: acc.comments + m.comments,
        shares: acc.shares + m.shares,
      }),
      { views: 0, likes: 0, comments: 0, shares: 0 }
    );

    return {
      totalViews: totals.views,
      totalLikes: totals.likes,
      totalComments: totals.comments,
      totalShares: totals.shares,
      byPlatform,
      postMetrics: postMetrics.sort((a, b) => b.views - a.views),
      isMock: true,
    };
  }
}

export const billingProvider: BillingProvider = new MockBillingProvider();
export const emailProvider: EmailNotificationProvider = new MockEmailNotificationProvider();
export const analyticsProvider: AnalyticsProvider = new MockAnalyticsProvider();
