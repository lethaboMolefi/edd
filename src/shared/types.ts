/**
 * DingDong — Shared Types (Core Platform + Social Publisher Module)
 * Shared across frontend, Express server, and Firebase Cloud Functions.
 */

// =============================================================================
// CORE PLATFORM TYPES (Module-Agnostic)
// =============================================================================

export type MemberRole = 'owner' | 'admin' | 'editor' | 'viewer';

export type PlanId = 'free' | 'starter' | 'pro';

export type ModuleStatus = 'active' | 'coming_soon';

export interface ModuleConfig {
  id: string;
  name: string;
  shortName: string;
  icon:
    | 'video'
    | 'file-text'
    | 'calendar-clock'
    | 'users'
    | 'globe'
    | 'message-circle';
  route: string;
  description: string;
  status: ModuleStatus;
  planTiers: PlanId[];
  category: 'marketing' | 'finance' | 'operations';
}

export interface PlanLimits {
  maxConnectedAccounts: number;
  maxPostsPerMonth: number;
  maxStorageMb: number;
  maxAiGenerationsPerMonth: number;
  maxTeamMembers: number;
}

export interface PlanDefinition {
  id: PlanId;
  name: string;
  audience: string;
  priceZarMonthly: number;
  description: string;
  limits: PlanLimits;
  highlights: string[];
}

export type EntitlementFeature =
  | 'connected_account'
  | 'monthly_post'
  | 'storage_mb'
  | 'ai_generation'
  | 'team_member';

export interface EntitlementCheckResult {
  allowed: boolean;
  feature: EntitlementFeature;
  current: number;
  limit: number;
  planId: PlanId;
  reason?: string;
}

export interface BusinessProfile {
  name: string;
  industry: string;
  city: string;
  province?: string;
  logoUrl?: string;
  brandColor: string;
  toneOfVoice: 'Friendly' | 'Professional' | 'Fun' | 'Urgent/Sale';
  productsServices: string;
  whatsappNumber: string;
  website?: string;
}

export interface WorkspaceUsage {
  postsThisMonth: number;
  aiGenerationsThisMonth: number;
  storageUsedBytes: number;
}

export interface OnboardingChecklist {
  businessProfileComplete: boolean;
  firstAccountConnected: boolean;
  firstPostCreated: boolean;
  dismissed: boolean;
}

export interface Workspace {
  id: string;
  ownerId: string;
  memberIds: string[];
  businessProfile: BusinessProfile;
  planId: PlanId;
  timezone: string; // default: 'Africa/Johannesburg'
  currency: string; // default: 'ZAR'
  usage: WorkspaceUsage;
  onboardingChecklist: OnboardingChecklist;
  comingSoonInterests: string[];
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoUrl?: string;
  defaultWorkspaceId?: string;
  popiaConsentAt: string;
  onboardingCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceMember {
  userId: string;
  workspaceId: string;
  ownerId: string;
  memberIds: string[];
  displayName: string;
  email: string;
  role: MemberRole;
  createdAt: string;
  updatedAt: string;
}

export type NotificationLevel = 'info' | 'success' | 'warning' | 'error';

export interface NotificationItem {
  id: string;
  workspaceId: string;
  ownerId: string;
  memberIds: string[];
  title: string;
  message: string;
  level: NotificationLevel;
  read: boolean;
  relatedPostId?: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  workspaceId: string;
  ownerId: string;
  memberIds: string[];
  actorUid: string;
  actorName: string;
  action:
    | 'workspace.created'
    | 'profile.updated'
    | 'account.connected'
    | 'account.reconnected'
    | 'account.disconnected'
    | 'account.refresh_failed'
    | 'media.uploaded'
    | 'media.deleted'
    | 'post.created'
    | 'post.scheduled'
    | 'post.published'
    | 'post.failed'
    | 'post.cancelled'
    | 'member.added'
    | 'member.role_changed'
    | 'plan.changed'
    | 'popia.data_exported';
  summary: string;
  createdAt: string;
}

// --- Core Pluggable Interfaces ---

export interface BillingCheckoutResult {
  provider: string;
  checkoutUrl?: string;
  status: 'completed' | 'redirect_required';
  message: string;
  planId: PlanId;
}

export interface BillingProvider {
  providerName: string;
  changePlan(workspaceId: string, newPlanId: PlanId): Promise<BillingCheckoutResult>;
  getPortalUrl(workspaceId: string): Promise<string | null>;
}

export interface EmailNotificationPayload {
  to: string;
  subject: string;
  bodyText: string;
  workspaceId: string;
}

export interface EmailNotificationProvider {
  providerName: string;
  sendEmail(payload: EmailNotificationPayload): Promise<{ queued: boolean; messageId: string }>;
}

// =============================================================================
// MODULE #1: SOCIAL PUBLISHER TYPES
// =============================================================================

export type PlatformId =
  | 'facebook'
  | 'instagram'
  | 'tiktok'
  | 'youtube'
  | 'linkedin'
  | 'x';

export type AccountHealth = 'ok' | 'expiring_soon' | 'reconnect_needed';

export type TikTokPrivacyOption =
  | 'PUBLIC_TO_EVERYONE'
  | 'MUTUAL_FOLLOW_FRIENDS'
  | 'FOLLOWER_OF_CREATOR'
  | 'SELF_ONLY';

export interface PlatformCapabilities {
  platform: PlatformId;
  displayName: string;
  shortName: string;
  supportedMediaTypes: string[];
  maxDurationSec: number;
  minDurationSec: number;
  maxFileSizeMb: number;
  recommendedAspectRatios: string[];
  supportedAspectRatios: string[];
  maxCaptionLength: number;
  maxHashtagsRecommended: number;
  supportsTitle: boolean;
  maxTitleLength?: number;
  privacyOptions: string[];
  supportsNativeScheduling: boolean;
  requiresPublicMediaUrl: boolean;
  multiDestinationLogin: boolean;
  plainLanguageRequirements: string;
  setupGuideBullets: string[];
  helpLinkLabel: string;
}

export interface ConnectedAccount {
  id: string;
  workspaceId: string;
  ownerId: string;
  memberIds: string[];
  platform: PlatformId;
  externalAccountId: string;
  accountName: string;
  handle?: string;
  accountType: string; // e.g. 'Facebook Page', 'Instagram Business', 'Company Page', 'YouTube Channel'
  avatarUrl?: string;
  health: AccountHealth;
  connectedAt: string;
  expiresAt?: string;
  creatorPrivacyOptions?: TikTokPrivacyOption[];
  createdAt: string;
  updatedAt: string;
}

export interface MediaItem {
  id: string;
  workspaceId: string;
  ownerId: string;
  memberIds: string[];
  title: string;
  fileName: string;
  storagePath: string;
  mimeType: string;
  fileSizeBytes: number;
  durationSec: number;
  width: number;
  height: number;
  aspectRatio: string;
  thumbnailUrl?: string;
  uploadedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformOverride {
  caption?: string;
  youtubeTitle?: string;
  youtubePrivacy?: 'public' | 'unlisted' | 'private';
  tiktokPrivacy?: TikTokPrivacyOption;
  tiktokAllowComments?: boolean;
  tiktokAllowDuet?: boolean;
  tiktokAllowStitch?: boolean;
  linkedinVisibility?: 'PUBLIC' | 'CONNECTIONS';
}

export type PostMode = 'now' | 'schedule' | 'draft';

export type PostOverallStatus =
  | 'draft'
  | 'scheduled'
  | 'publishing'
  | 'published'
  | 'partial_failure'
  | 'failed'
  | 'cancelled';

export interface PostDraft {
  workspaceId: string;
  mediaId: string;
  media?: MediaItem;
  mainCaption: string;
  destinationAccountIds: string[];
  overrides: Partial<Record<PlatformId, PlatformOverride>>;
  mode: PostMode;
  scheduledAt?: string;
  timezone: string;
}

export interface PostRecord extends PostDraft {
  id: string;
  ownerId: string;
  memberIds: string[];
  mediaTitle?: string;
  mediaThumbnailUrl?: string;
  status: PostOverallStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type JobStatus =
  | 'draft'
  | 'scheduled'
  | 'queued'
  | 'uploading'
  | 'processing'
  | 'published'
  | 'failed'
  | 'cancelled';

export interface PublishJob {
  id: string;
  postId: string;
  workspaceId: string;
  accountId: string;
  accountName: string;
  platform: PlatformId;
  status: JobStatus;
  attempts: number;
  maxAttempts: number;
  lockId?: string;
  scheduledAt?: string;
  nextRetryAt?: string;
  errorCode?: string;
  errorMessage?: string;
  suggestedFix?: string;
  isPermanentError?: boolean;
  platformPostId?: string;
  platformPostUrl?: string;
  captionUsed: string;
  overrideUsed?: PlatformOverride;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface ValidationIssue {
  severity: 'error' | 'warning';
  field: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  accountId: string;
  platform: PlatformId;
  accountName: string;
  issues: ValidationIssue[];
}

export interface PublishResult {
  platformPostId: string;
  platformPostUrl: string;
  publishedAt: string;
}

export interface PublishStatus {
  status: 'processing' | 'published' | 'failed';
  platformPostUrl?: string;
  errorMessage?: string;
}

/**
 * Common interface that EVERY social platform implements.
 * Adding a new platform later requires only writing a new adapter implementing
 * this interface and registering it in the adapter registry.
 */
export interface SocialPlatformAdapter {
  id: PlatformId;
  displayName: string;
  capabilities: PlatformCapabilities;
  getAuthUrl(workspaceId: string, state: string, codeChallenge?: string): Promise<string>;
  handleCallback(
    code: string,
    state: string,
    selectedExternalIds?: string[]
  ): Promise<{
    accounts: Omit<ConnectedAccount, 'ownerId' | 'memberIds' | 'createdAt' | 'updatedAt'>[];
    tokensByExternalId: Record<
      string,
      { accessToken: string; refreshToken?: string; expiresAt: string; scopes: string[] }
    >;
  }>;
  refreshToken(
    account: ConnectedAccount,
    currentTokens: { accessToken: string; refreshToken?: string }
  ): Promise<{
    accountPatch: Partial<ConnectedAccount>;
    tokens: { accessToken: string; refreshToken?: string; expiresAt: string; scopes: string[] };
  }>;
  validatePost(post: PostDraft, account: ConnectedAccount): Promise<ValidationResult>;
  publishVideo(
    job: PublishJob,
    account: ConnectedAccount,
    media: MediaItem,
    accessToken: string
  ): Promise<PublishResult>;
  getPostStatus?(
    job: PublishJob,
    account: ConnectedAccount,
    accessToken: string
  ): Promise<PublishStatus>;
  disconnect(account: ConnectedAccount, accessToken?: string): Promise<void>;
}

// --- Analytics Placeholder Interface ---

export interface PostPlatformMetric {
  postId: string;
  postTitle: string;
  platform: PlatformId;
  accountName: string;
  publishedAt: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
}

export interface AnalyticsSummary {
  totalViews: number;
  totalLikes: number;
  totalComments: number;
  totalShares: number;
  byPlatform: Record<
    PlatformId,
    { views: number; likes: number; comments: number; shares: number; posts: number }
  >;
  postMetrics: PostPlatformMetric[];
  isMock: boolean;
}

export interface AnalyticsProvider {
  providerName: string;
  getWorkspaceAnalytics(
    workspaceId: string,
    posts: PostRecord[],
    jobs: PublishJob[]
  ): Promise<AnalyticsSummary>;
}
