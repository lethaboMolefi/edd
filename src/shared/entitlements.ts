/**
 * DingDong — Plans & Entitlements (Single Source of Truth)
 * Currency: South African Rand (ZAR / R). Designed so other currencies can plug in later.
 */

import type {
  EntitlementCheckResult,
  EntitlementFeature,
  PlanDefinition,
  PlanId,
  Workspace,
} from './types.ts';

export const PLANS: Record<PlanId, PlanDefinition> = {
  free: {
    id: 'free',
    name: 'Free',
    audience: 'For solo hustlers getting started',
    priceZarMonthly: 0,
    description: 'Try multi-platform video publishing at zero cost.',
    limits: {
      maxConnectedAccounts: 2,
      maxPostsPerMonth: 10,
      maxStorageMb: 500,
      maxAiGenerationsPerMonth: 15,
      maxTeamMembers: 1,
    },
    highlights: [
      'Up to 2 connected social accounts',
      '10 published posts per month',
      '500 MB video library storage',
      '15 AI caption & hashtag assists / month',
      '1 workspace member',
    ],
  },
  starter: {
    id: 'starter',
    name: 'Starter',
    audience: 'For active small businesses',
    priceZarMonthly: 199,
    description: 'Publish consistently across all major platforms with scheduling and AI.',
    limits: {
      maxConnectedAccounts: 6,
      maxPostsPerMonth: 60,
      maxStorageMb: 5120, // 5 GB
      maxAiGenerationsPerMonth: 120,
      maxTeamMembers: 3,
    },
    highlights: [
      'Up to 6 connected social accounts',
      '60 published posts per month',
      '5 GB video library storage',
      '120 AI caption & hashtag assists / month',
      'Up to 3 team members with roles',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    audience: 'For growing teams & multi-branch businesses',
    priceZarMonthly: 499,
    description: 'High-volume publishing, generous storage, and priority access to upcoming modules.',
    limits: {
      maxConnectedAccounts: 15,
      maxPostsPerMonth: 300,
      maxStorageMb: 25600, // 25 GB
      maxAiGenerationsPerMonth: 600,
      maxTeamMembers: 10,
    },
    highlights: [
      'Up to 15 connected social accounts',
      '300 published posts per month',
      '25 GB video library storage',
      '600 AI caption & hashtag assists / month',
      'Up to 10 team members + early access to CRM & Invoices',
    ],
  },
};

export const PLAN_LIST: PlanDefinition[] = [PLANS.free, PLANS.starter, PLANS.pro];

export interface EntitlementCounts {
  connectedAccountsCount?: number;
  teamMembersCount?: number;
  additionalStorageBytes?: number;
}

/**
 * Single shared entitlement enforcement helper used across the platform.
 */
export function checkEntitlement(
  workspace: Workspace,
  feature: EntitlementFeature,
  counts: EntitlementCounts = {}
): EntitlementCheckResult {
  const plan = PLANS[workspace.planId] ?? PLANS.free;

  switch (feature) {
    case 'connected_account': {
      const current = counts.connectedAccountsCount ?? 0;
      const limit = plan.limits.maxConnectedAccounts;
      const allowed = current < limit;
      return {
        allowed,
        feature,
        current,
        limit,
        planId: plan.id,
        reason: allowed
          ? undefined
          : `Your ${plan.name} plan allows up to ${limit} connected social accounts. Upgrade your plan in Settings to add more.`,
      };
    }

    case 'monthly_post': {
      const current = workspace.usage.postsThisMonth ?? 0;
      const limit = plan.limits.maxPostsPerMonth;
      const allowed = current < limit;
      return {
        allowed,
        feature,
        current,
        limit,
        planId: plan.id,
        reason: allowed
          ? undefined
          : `You have reached ${limit} posts this month on the ${plan.name} plan. Upgrade to publish more.`,
      };
    }

    case 'storage_mb': {
      const currentBytes =
        (workspace.usage.storageUsedBytes ?? 0) + (counts.additionalStorageBytes ?? 0);
      const currentMb = Math.round((currentBytes / (1024 * 1024)) * 10) / 10;
      const limit = plan.limits.maxStorageMb;
      const allowed = currentMb <= limit;
      return {
        allowed,
        feature,
        current: currentMb,
        limit,
        planId: plan.id,
        reason: allowed
          ? undefined
          : `This upload exceeds your ${limit >= 1024 ? `${(limit / 1024).toFixed(0)} GB` : `${limit} MB`} storage allowance on the ${plan.name} plan. Delete old videos or upgrade.`,
      };
    }

    case 'ai_generation': {
      const current = workspace.usage.aiGenerationsThisMonth ?? 0;
      const limit = plan.limits.maxAiGenerationsPerMonth;
      const allowed = current < limit;
      return {
        allowed,
        feature,
        current,
        limit,
        planId: plan.id,
        reason: allowed
          ? undefined
          : `You have used all ${limit} AI assists for this month on the ${plan.name} plan. Upgrade for more.`,
      };
    }

    case 'team_member': {
      const current = counts.teamMembersCount ?? workspace.memberIds.length;
      const limit = plan.limits.maxTeamMembers;
      const allowed = current < limit;
      return {
        allowed,
        feature,
        current,
        limit,
        planId: plan.id,
        reason: allowed
          ? undefined
          : `Your ${plan.name} plan includes up to ${limit} team member${limit === 1 ? '' : 's'}. Upgrade to invite more staff.`,
      };
    }
  }
}

export function formatZar(amount: number): string {
  return `R${amount.toLocaleString('en-ZA')}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function formatSaDate(isoString: string, timezone = 'Africa/Johannesburg'): string {
  try {
    return new Intl.DateTimeFormat('en-ZA', {
      timeZone: timezone,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(isoString));
  } catch {
    return isoString.slice(0, 10);
  }
}

export function formatSaDateTime(isoString: string, timezone = 'Africa/Johannesburg'): string {
  try {
    return new Intl.DateTimeFormat('en-ZA', {
      timeZone: timezone,
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
}
