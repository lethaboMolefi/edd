/**
 * DingDong — Terms of Service & POPIA Privacy Policy Pages
 *
 * Clearly marked as placeholder legal templates for review by a South African attorney
 * prior to Meta, TikTok, YouTube, LinkedIn, and X developer app review submission.
 */

import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, AlertTriangle } from 'lucide-react';
import { Surface } from '../components/ui.tsx';

function LegalShell({
  title,
  updatedDate,
  children,
}: {
  title: string;
  updatedDate: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#F8FAFC] py-8 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to DingDong
          </Link>
          <span className="text-xs font-mono text-slate-500">Updated {updatedDate}</span>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
          <p className="text-xs text-amber-900 leading-relaxed">
            <strong>Placeholder legal text — for legal review:</strong> Have a qualified South
            African attorney review and customize this document (including your registered company
            name, Information Officer contact, and platform disclosures) before submitting DingDong
            for Meta, TikTok, YouTube, LinkedIn, or X production app review.
          </p>
        </div>

        <Surface className="p-6 sm:p-8 space-y-5 text-sm text-slate-700 leading-relaxed">
          <h1 className="font-display text-2xl font-bold text-slate-900">{title}</h1>
          {children}
        </Surface>
      </div>
    </div>
  );
}

export function PrivacyPolicyPage() {
  return (
    <LegalShell title="DingDong Privacy Policy (South Africa — POPIA)" updatedDate="2026-11-30">
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">1. Who we are</h2>
        <p>
          DingDong (“we”, “us”) provides a digital operations and social media publishing platform
          for solo entrepreneurs and small businesses in South Africa. We process personal and
          business information responsibly in accordance with the Protection of Personal Information
          Act, 4 of 2013 (POPIA).
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">2. Information we collect</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>Account details: your name, email address, and workspace memberships.</li>
          <li>
            Business Profile details you enter: business name, city, industry, WhatsApp number, and
            website.
          </li>
          <li>
            Uploaded video files, cover thumbnails, captions, and publishing schedules stored for
            your workspace.
          </li>
          <li>
            Official social platform connection credentials granted by you (encrypted server-side;
            DingDong never collects or stores your social media passwords).
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">
          3. How we use third-party social APIs & AI
        </h2>
        <p>
          DingDong connects to Facebook, Instagram, TikTok, YouTube, LinkedIn, and X strictly using
          their official APIs and least-privilege permissions to publish videos you explicitly
          approve. When you use AI Assist, your Business Profile and caption prompt are sent
          server-side to Google’s Gemini API to draft suggestions for your review.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">
          4. Your POPIA rights (Access, Export & Deletion)
        </h2>
        <p>
          You may export all workspace data in JSON format or permanently delete your account at any
          time from <strong>Workspace Settings → Privacy & POPIA</strong>. Deleting your account
          immediately revokes social platform access credentials and deletes stored video media.
        </p>
      </section>
    </LegalShell>
  );
}

export function TermsOfServicePage() {
  return (
    <LegalShell title="DingDong Terms of Service" updatedDate="2026-11-30">
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">1. Using DingDong</h2>
        <p>
          By creating an account on DingDong, you confirm that you have authority to connect and
          publish content to the social media pages and channels you link to your workspace.
          DingDong does not create social media accounts on your behalf.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">
          2. Content & Platform Compliance
        </h2>
        <p>
          You remain solely responsible for the videos, captions, music rights, and hashtags you
          publish through DingDong. All content must comply with South African law and the
          respective community guidelines and terms of Meta (Facebook/Instagram), TikTok, YouTube,
          LinkedIn, and X.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">3. AI-Assisted Content</h2>
        <p>
          AI Assist drafts captions, titles, and hashtags for your convenience—including beta South
          African local languages. You must review and verify all AI-generated text before
          publishing.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">4. Subscriptions & Billing</h2>
        <p>
          Paid plans are priced in South African Rand (ZAR). Plan limits (connected accounts,
          monthly posts, storage, and AI assists) apply per workspace and may be upgraded or
          downgraded in Workspace Settings.
        </p>
      </section>
    </LegalShell>
  );
}
