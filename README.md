# DingDong — Digital Operations Platform for South African Small Businesses

**DingDong** is a modular, mobile-first web platform designed for solo entrepreneurs and small businesses in South Africa. Its first active module is **Social Publisher**: upload one video once, generate or adapt captions with Gemini AI, pick connected social accounts (Facebook Page, Instagram Professional, TikTok, YouTube, LinkedIn, X), and publish immediately or schedule in `Africa/Johannesburg` (SAST).

---

## 1. Architecture: Built for Many Modules from Day One

DingDong enforces a clean one-way dependency rule: **modules depend on Core, never the reverse**.

```text
src/
  shared/                  # Types, platformLimits.ts, entitlements.ts, moduleRegistry.ts, compatibility.ts
  core/                    # Auth, Workspaces, RBAC, UI kit, AppShell, Billing/Email/Analytics interfaces
  modules/
    social-publisher/      # Module #1: Dashboard, Accounts, Media Library, Create Post, Posts, Calendar, Performance
server/                    # Local Express API (server-only Token Vault, Gemini proxy, Chunked Upload, Publishing Engine, Adapters)
functions/                 # Deployable Firebase Cloud Functions v2 (Blaze production equivalent)
firestore.rules            # Workspace-scoped RBAC rules (blocks client access to oauthSecrets & publish job writes)
storage.rules              # Workspace-scoped video upload rules (500 MB cap, video/* MIME validation)
```

### How to Add a New Business Module (e.g. Invoices & Quotes)
1. Create `/src/modules/invoices-quotes/` with its own `pages/`, `components/`, and `services/`.
2. Update its entry in `/src/shared/moduleRegistry.ts` from `status: 'coming_soon'` to `status: 'active'`.
3. Register its routes in `/src/App.tsx` and add matching Cloud Functions under `/functions/src/modules/invoices-quotes/`.
The desktop sidebar, mobile navigation, plan gating, notifications, audit log, and workspace switcher pick it up automatically.

### How to Add a New Social Platform Adapter
1. Add the platform ID to `SocialPlatform` in `/src/shared/types.ts` and its video/caption rules to `/src/shared/platformLimits.ts`.
2. Implement the `SocialPlatformAdapter` interface (`getAuthorizationUrl`, `handleCallback`, `refreshAccessToken`, `publishVideo`, `getPostStatus`) in `/server/adapters/`.
3. Register the adapter in `/server/adapters/registry.ts` and add its icon in `/src/modules/social-publisher/components/PlatformIcon.tsx`.

---

## 2. Running Locally & Deploying to Firebase

### Local Development
```bash
npm install
npm run dev
```
The Express + Vite server listens on `http://localhost:3000`.
Click **Try Demo Workspace** on the Sign-In screen to explore **Jozi Crown Hair & Beauty Studio** immediately with pre-seeded videos, accounts, posts, calendar schedules, and live simulated publishing.

### Switching Adapters from Mock to Real
In `.env` (never commit secrets):
- Set `USE_MOCK_ADAPTERS="false"`
- Set `TOKEN_ENCRYPTION_KEY` (32+ char secret)
- Set `GEMINI_API_KEY`
- Fill in each platform's OAuth client credentials from `.env.example`

### Firebase Production Deployment (Blaze Plan)
```bash
# 1. Validate & deploy Firestore + Storage security rules
npm run lint:rules
firebase deploy --only firestore:rules,storage

# 2. Configure server secrets for Cloud Functions v2
firebase functions:secrets:set GEMINI_API_KEY
firebase functions:secrets:set TOKEN_ENCRYPTION_KEY

# 3. Build & deploy Cloud Functions (africa-south1) + Hosting
cd functions && npm install && npm run build && cd ..
npm run build
firebase deploy --only functions,hosting
```

---

## 3. Platform Developer Registration & Review Checklist

To flip each platform from mock to live publishing, register an official developer app and complete platform review. **DingDong never asks for or stores user social media passwords.**

### 1. Meta — Facebook Pages & Instagram Professional
- **Portal**: [developers.facebook.com](https://developers.facebook.com/) → Create a **Business** app.
- **Products to add**: Facebook Login for Business, Instagram Graph API.
- **Permissions requiring App Review**:
  - `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`
  - `instagram_basic`, `instagram_content_publish`
- **Important notes**:
  - Users must have a **Facebook Page** and an **Instagram Professional (Business or Creator) account** linked to that Page. Personal Instagram accounts cannot publish via the official API.
  - Instagram Reels publishing uses a two-step container API and fetches the video from a **publicly reachable HTTPS URL** (use short-lived signed Cloud Storage URLs).
  - Requires **Meta Business Verification** (SA CIPC registration documents work well).
- **Env vars**: `META_APP_ID`, `META_APP_SECRET`.

### 2. TikTok
- **Portal**: [developers.tiktok.com](https://developers.tiktok.com/) → Create an app and enable **Content Posting API**.
- **Scopes**: `user.info.basic`, `video.publish`.
- **Important notes**:
  - **Unaudited apps** are restricted by TikTok to posting **private videos (`SELF_ONLY`)** to up to 5 sandbox accounts. You must pass TikTok's **Content Posting API Audit** before users can publish publicly.
  - Before every publish, you must call `/v2/post/publish/creator_info/query/` and let the creator confirm privacy, comments, duet, and stitch settings (already built into DingDong's Create Post flow).
- **Env vars**: `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`.

### 3. YouTube (Videos & Shorts)
- **Portal**: [console.cloud.google.com](https://console.cloud.google.com/) → Enable **YouTube Data API v3** and configure OAuth consent screen.
- **Scope**: `https://www.googleapis.com/auth/youtube.upload` (plus `youtube.readonly` for channel name).
- **Important notes**:
  - **Unverified API projects** have all uploaded videos automatically locked to **Private** until Google approves your **YouTube API Services Audit**.
  - Default quota is 10,000 units/day (~6 uploads/day at 1,600 units each) — request a quota increase during audit.
  - Vertical videos ≤ 3 minutes are automatically classified as YouTube Shorts.
- **Env vars**: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.

### 4. LinkedIn (Personal Profiles & Company Pages)
- **Portal**: [linkedin.com/developers](https://www.linkedin.com/developers/) → Create an app.
- **Products & Scopes**:
  - **Share on LinkedIn** (`w_member_social`) for personal profiles.
  - **Community Management API** (`w_organization_social`, `r_organization_admin`) for Company Pages — requires a separate LinkedIn approval review.
- **Env vars**: `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`.

### 5. X (formerly Twitter)
- **Portal**: [developer.x.com](https://developer.x.com/) → Create a Project & App with **OAuth 2.0 (PKCE)** enabled.
- **Scopes**: `tweet.read`, `tweet.write`, `users.read`, `offline.access`.
- **Important notes**:
  - Reliable chunked video uploads and multi-user posting require a **paid X API tier** (Basic or Pro). Free tier limits are too low for a multi-tenant platform.
- **Env vars**: `X_CLIENT_ID`, `X_CLIENT_SECRET`.

### 6. South African Payments (PayFast — Planned)
- Replace `MockBillingProvider` in `/src/core/services/providers.ts` with a server-side PayFast ITN webhook handler and signature verifier once you register a merchant account at [payfast.io](https://payfast.io/).
