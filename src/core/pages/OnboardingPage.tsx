/**
 * DingDong — Guided 4-Step First-Run Onboarding Flow
 *
 * 1. Account ready
 * 2. Business Profile (name, industry, city, logo upload, brand colour, tone, WhatsApp, website)
 * 3. Connect first social account (skippable)
 * 4. Make your first post walkthrough (with ready-to-use sample video option)
 */

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Film, Link2, Sparkles, Upload } from 'lucide-react';
import { PLATFORM_LIMITS } from '../../shared/platformLimits.ts';
import type { BusinessProfile, PlatformId } from '../../shared/types.ts';
import { Button, Input, Select, Surface, Textarea } from '../components/ui.tsx';
import { useApp } from '../context/AppContext.tsx';
import { DEMO_IMAGES } from '../services/demoSeed.ts';

const BRAND_SWATCHES = ['#15803D', '#0F766E', '#1D4ED8', '#B45309', '#9F1239', '#334155'];

export function OnboardingPage() {
  const {
    user,
    activeWorkspace,
    accounts,
    createWorkspace,
    updateBusinessProfile,
    saveConnectedAccounts,
    addMediaItem,
    completeOnboarding,
    showToast,
  } = useApp();
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [saving, setSaving] = useState(false);
  const [connectingPlatform, setConnectingPlatform] = useState<PlatformId | null>(null);

  const [profile, setProfile] = useState<BusinessProfile>({
    name: activeWorkspace?.businessProfile.name || '',
    industry: activeWorkspace?.businessProfile.industry || 'Hair Salon & Beauty',
    city: activeWorkspace?.businessProfile.city || 'Johannesburg',
    province: activeWorkspace?.businessProfile.province || 'Gauteng',
    logoUrl: activeWorkspace?.businessProfile.logoUrl || '',
    brandColor: activeWorkspace?.businessProfile.brandColor || '#15803D',
    toneOfVoice: activeWorkspace?.businessProfile.toneOfVoice || 'Friendly',
    productsServices: activeWorkspace?.businessProfile.productsServices || '',
    whatsappNumber: activeWorkspace?.businessProfile.whatsappNumber || '',
    website: activeWorkspace?.businessProfile.website || '',
  });

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('Logo is too large', 'warning', 'Please choose an image under 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setProfile((p) => ({ ...p, logoUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile.name.trim()) return;
    setSaving(true);
    try {
      if (activeWorkspace) {
        await updateBusinessProfile(profile);
      } else {
        await createWorkspace(profile);
      }
      setStep(2);
    } finally {
      setSaving(false);
    }
  };

  const handleQuickConnect = async (platform: PlatformId) => {
    if (!activeWorkspace) return;
    setConnectingPlatform(platform);
    try {
      const startRes = await fetch(`/api/oauth/${platform}/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: activeWorkspace.id,
          businessName: profile.name || activeWorkspace.businessProfile.name,
        }),
      });
      const startData = await startRes.json();
      const cbRes = await fetch(`/api/oauth/${platform}/callback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          state: startData.state,
          code: 'onboarding_mock_code',
          businessName: profile.name || activeWorkspace.businessProfile.name,
        }),
      });
      const cbData = await cbRes.json();
      if (cbData.accounts?.length) {
        await saveConnectedAccounts(cbData.accounts);
      }
    } catch {
      showToast('Could not connect account right now', 'error');
    } finally {
      setConnectingPlatform(null);
    }
  };

  const handleStartWithSampleVideo = async () => {
    setSaving(true);
    try {
      const sample = await addMediaItem({
        title: `${profile.name || 'My Business'} — Intro Sample Video`,
        fileName: 'sample_promo_9x16.mp4',
        storagePath: 'demo/sample_promo_9x16.mp4',
        mimeType: 'video/mp4',
        fileSizeBytes: Math.round(24.5 * 1024 * 1024),
        durationSec: 28,
        width: 1080,
        height: 1920,
        aspectRatio: '9:16',
        thumbnailUrl: DEMO_IMAGES.braids,
      });
      await completeOnboarding();
      navigate(`/create?mediaId=${encodeURIComponent(sample.id)}`);
    } finally {
      setSaving(false);
    }
  };

  const handleFinishToDashboard = async () => {
    await completeOnboarding();
    navigate('/dashboard');
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] py-8 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Top Progress Header */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 font-display text-lg font-bold text-slate-900">
            <span
              className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-sm"
              style={{ backgroundColor: profile.brandColor }}
            >
              D
            </span>
            <span>DingDong Setup</span>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            Step {step + 1} of 4 · Account created
          </span>
        </div>

        {/* Step Indicator Track */}
        <div className="grid grid-cols-4 gap-2">
          {['Account', 'Business Profile', 'Social Account', 'First Post'].map((label, idx) => {
            const done = idx === 0 || idx < step;
            const active = idx === step;
            return (
              <div key={label} className="space-y-1.5">
                <div
                  className={`h-1.5 rounded-full transition-colors ${
                    done || active ? 'bg-[var(--color-brand)]' : 'bg-slate-200'
                  }`}
                />
                <p
                  className={`text-xs ${
                    active ? 'font-semibold text-slate-900' : 'text-slate-500'
                  }`}
                >
                  {label}
                </p>
              </div>
            );
          })}
        </div>

        {/* STEP 1 (Overall Step 2): Business Profile */}
        {step === 1 && (
          <Surface className="p-6 sm:p-8">
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Tell DingDong about your business
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Hi {user?.displayName || 'there'} — we use this profile so AI captions sound like your
              business and include your real WhatsApp number and city.
            </p>

            <form onSubmit={handleSaveProfile} className="mt-6 space-y-4">
              <Input
                label="Business name"
                required
                placeholder="e.g. Jozi Crown Hair & Beauty Studio"
                value={profile.name}
                onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Select
                  label="Industry"
                  value={profile.industry}
                  onChange={(e) => setProfile((p) => ({ ...p, industry: e.target.value }))}
                >
                  <option>Hair Salon & Beauty</option>
                  <option>Catering & Events</option>
                  <option>Car Wash & Detailing</option>
                  <option>Clothing & Reselling</option>
                  <option>Shuttle & Transport</option>
                  <option>Fitness & Wellness</option>
                  <option>Home Services & Trades</option>
                  <option>Other Small Business</option>
                </Select>

                <Input
                  label="City / Suburb"
                  required
                  placeholder="e.g. Johannesburg, Rosebank"
                  value={profile.city}
                  onChange={(e) => setProfile((p) => ({ ...p, city: e.target.value }))}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Select
                  label="Tone of voice"
                  value={profile.toneOfVoice}
                  onChange={(e) =>
                    setProfile((p) => ({
                      ...p,
                      toneOfVoice: e.target.value as BusinessProfile['toneOfVoice'],
                    }))
                  }
                >
                  <option value="Friendly">Friendly & warm</option>
                  <option value="Professional">Polished & professional</option>
                  <option value="Fun">Fun & energetic</option>
                  <option value="Urgent/Sale">Direct & promo-focused</option>
                </Select>

                <Input
                  label="WhatsApp number (for customer bookings)"
                  placeholder="+27 82 555 0194"
                  value={profile.whatsappNumber}
                  onChange={(e) => setProfile((p) => ({ ...p, whatsappNumber: e.target.value }))}
                />
              </div>

              <Textarea
                label="What do you sell or offer?"
                rows={3}
                placeholder="e.g. Knotless braids, silk press, scalp treatments, and natural hair care oils."
                value={profile.productsServices}
                onChange={(e) => setProfile((p) => ({ ...p, productsServices: e.target.value }))}
              />

              <Input
                label="Website or booking link (optional)"
                placeholder="https://yourbusiness.co.za"
                value={profile.website || ''}
                onChange={(e) => setProfile((p) => ({ ...p, website: e.target.value }))}
              />

              {/* Logo & Brand Colour */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="space-y-1.5">
                  <span className="block text-sm font-medium text-slate-800">
                    Business logo (optional)
                  </span>
                  <div className="flex items-center gap-3">
                    {profile.logoUrl ? (
                      <img
                        src={profile.logoUrl}
                        alt="Business logo preview"
                        className="w-11 h-11 rounded-lg object-cover border border-slate-200"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400">
                        <Upload className="w-4 h-4" />
                      </div>
                    )}
                    <label className="text-xs font-medium text-[var(--color-brand)] hover:underline cursor-pointer">
                      Upload logo
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoUpload}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-sm font-medium text-slate-800">Brand colour</span>
                  <div className="flex items-center gap-2">
                    {BRAND_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setProfile((p) => ({ ...p, brandColor: hex }))}
                        aria-label={`Choose colour ${hex}`}
                        className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform ${
                          profile.brandColor === hex
                            ? 'border-slate-900 scale-110'
                            : 'border-transparent'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-4">
                <Button type="submit" size="lg" loading={saving}>
                  <span>Save & Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </form>
          </Surface>
        )}

        {/* STEP 2 (Overall Step 3): Connect First Social Account */}
        {step === 2 && (
          <Surface className="p-6 sm:p-8 space-y-5">
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900">
                Connect your first social account
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Connect at least one existing social account so DingDong can post for you. We use
                each platform’s official sign-in and never see your password.
              </p>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {(['instagram', 'facebook', 'tiktok', 'youtube'] as PlatformId[]).map((pid) => {
                const cap = PLATFORM_LIMITS[pid];
                const isConnected = accounts.some((a) => a.platform === pid);
                return (
                  <div
                    key={pid}
                    className="p-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{cap.displayName}</p>
                      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                        {cap.plainLanguageRequirements}
                      </p>
                    </div>
                    {isConnected ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                        Connected
                      </span>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        loading={connectingPlatform === pid}
                        onClick={() => void handleQuickConnect(pid)}
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        Connect {cap.shortName}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button variant="ghost" onClick={() => setStep(1)}>
                <ArrowLeft className="w-4 h-4" />
                Back
              </Button>
              <div className="flex items-center gap-2">
                <Button variant="ghost" onClick={() => setStep(3)}>
                  Skip for now
                </Button>
                <Button onClick={() => setStep(3)}>
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </Surface>
        )}

        {/* STEP 3 (Overall Step 4): Make Your First Post */}
        {step === 3 && (
          <Surface className="p-6 sm:p-8 space-y-6">
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900">
                Ready for your first post?
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Try the guided Create Post flow with a sample video, or upload your own clip from
                your phone or laptop.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <Sparkles className="w-5 h-5 text-[var(--color-brand)]" />
                  <h2 className="text-base font-semibold text-slate-900">Use a sample video</h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Don’t have a video handy? We’ll add a ready-to-use 9:16 sample clip so you can
                    test AI captions and multi-platform posting right away.
                  </p>
                </div>
                <Button loading={saving} onClick={() => void handleStartWithSampleVideo()}>
                  Try with Sample Video
                </Button>
              </div>

              <div className="border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <Film className="w-5 h-5 text-slate-700" />
                  <h2 className="text-base font-semibold text-slate-900">Upload my own video</h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Jump straight to the post composer to pick a video from your camera roll or
                    computer.
                  </p>
                </div>
                <Button
                  variant="outline"
                  onClick={async () => {
                    await completeOnboarding();
                    navigate('/create');
                  }}
                >
                  Open Create Post
                </Button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <Button variant="ghost" onClick={() => setStep(2)}>
                <ArrowLeft className="w-4 h-4" />
                Back
              </Button>
              <Button variant="ghost" onClick={() => void handleFinishToDashboard()}>
                Go straight to Dashboard
              </Button>
            </div>
          </Surface>
        )}
      </div>
    </div>
  );
}
