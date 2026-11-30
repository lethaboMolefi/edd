/**
 * DingDong — Entry & Authentication Page
 *
 * Confirmed Phase 1 entry experience:
 * Clean Sign-In screen with Google Sign-In, Email/Password sign-in, POPIA consent,
 * and a prominent one-click "Try Demo Workspace" button for Jozi Crown Hair & Beauty Studio.
 */

import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, PlayCircle, ShieldCheck } from 'lucide-react';
import { Button, Input } from '../components/ui.tsx';
import { useApp } from '../context/AppContext.tsx';
import { DEMO_IMAGES } from '../services/demoSeed.ts';

export function AuthPage() {
  const { enterDemoMode, signInWithGoogle, signInWithEmail, signUpWithEmail } = useApp();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [popiaAccepted, setPopiaAccepted] = useState(true);
  const [loadingAction, setLoadingAction] = useState<'demo' | 'google' | 'email' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleDemo = async () => {
    setError(null);
    setLoadingAction('demo');
    try {
      await enterDemoMode();
      navigate('/dashboard');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not open demo workspace.');
    } finally {
      setLoadingAction(null);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setLoadingAction('google');
    try {
      await signInWithGoogle(popiaAccepted);
      navigate('/dashboard');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.');
    } finally {
      setLoadingAction(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoadingAction('email');
    try {
      if (mode === 'signup') {
        await signUpWithEmail(name || email.split('@')[0], email, password, popiaAccepted);
      } else {
        await signInWithEmail(email, password);
      }
      navigate('/dashboard');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoadingAction(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Left Brand & Value Column (Daylight Forest Green Editorial Anchor) */}
      <section className="lg:w-[50%] bg-white border-b lg:border-b-0 lg:border-r border-slate-200 p-6 sm:p-10 lg:p-14 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-slate-900">
            <span
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-sm font-bold"
              style={{ backgroundColor: 'var(--color-brand)' }}
            >
              D
            </span>
            <span>DingDong</span>
          </div>

          <div className="mt-10 lg:mt-14 max-w-xl">
            <p className="text-xs font-semibold text-[var(--color-brand)]">
              Built for South African small businesses
            </p>
            <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-[1.15]">
              Upload one video. Post it everywhere in minutes.
            </h1>
            <p className="mt-4 text-base text-slate-600 leading-relaxed">
              DingDong is your digital operations hub. Start with Social Publisher: connect your
              existing Facebook, Instagram, TikTok, YouTube, LinkedIn, and X accounts, write or
              AI-assist captions tailored to your business, and publish or schedule from your phone.
            </p>

            <ul className="mt-7 space-y-3 text-sm text-slate-700">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[var(--color-brand)] mt-0.5 shrink-0" />
                <span>
                  Mobile-data friendly resumable uploads with South African ZAR data-cost estimates.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[var(--color-brand)] mt-0.5 shrink-0" />
                <span>
                  AI captions in English plus beta isiZulu, Sepedi, Setswana, and Afrikaans.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[var(--color-brand)] mt-0.5 shrink-0" />
                <span>
                  Official account connections only — DingDong never asks for your social passwords.
                </span>
              </li>
            </ul>
          </div>
        </div>

        {/* Live Visual Preview Strip */}
        <div className="mt-10 pt-6 border-t border-slate-100 flex items-center gap-4">
          <img
            src={DEMO_IMAGES.ownerAvatar}
            alt="Lerato Mokoena, founder of Jozi Crown Hair & Beauty Studio"
            referrerPolicy="no-referrer"
            className="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900">
              Try the live Johannesburg salon workspace
            </p>
            <p className="text-xs text-slate-500">
              Pre-loaded with Jozi Crown Hair & Beauty Studio videos, accounts, and scheduled posts.
            </p>
          </div>
        </div>
      </section>

      {/* Right Sign-In & Try Demo Panel */}
      <section className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-md space-y-6">
          {/* Instant One-Click Demo CTA */}
          <div className="bg-[var(--color-brand-tint)] border border-emerald-200 rounded-xl p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Explore DingDong right now
                </h2>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  Launch the pre-seeded Johannesburg hair salon workspace — test AI captions,
                  connecting accounts, resumable uploads, and live publishing with no signup.
                </p>
              </div>
            </div>
            <Button
              size="lg"
              className="w-full"
              loading={loadingAction === 'demo'}
              onClick={() => void handleDemo()}
            >
              <PlayCircle className="w-4 h-4" />
              <span>Try Demo Workspace</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>

          <div className="relative flex items-center">
            <div className="flex-1 border-t border-slate-200" />
            <span className="px-3 text-xs text-slate-500">or sign in with your account</span>
            <div className="flex-1 border-t border-slate-200" />
          </div>

          {/* Auth Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setError(null);
                }}
                className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  mode === 'signin'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError(null);
                }}
                className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Create account
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
                {error}
              </div>
            )}

            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-full"
              loading={loadingAction === 'google'}
              onClick={() => void handleGoogle()}
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.3v3.09A12 12 0 0 0 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.29 14.3a7.2 7.2 0 0 1 0-4.6V6.61H1.3a12 12 0 0 0 0 10.78l3.99-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.3 6.61l3.99 3.09C6.23 6.86 8.88 4.75 12 4.75z"
                />
              </svg>
              <span>Continue with Google</span>
            </Button>

            <form onSubmit={handleEmailSubmit} className="space-y-3.5">
              {mode === 'signup' && (
                <Input
                  label="Your full name"
                  required
                  placeholder="e.g. Lerato Mokoena"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              )}
              <Input
                label="Email address"
                type="email"
                required
                placeholder="you@yourbusiness.co.za"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Input
                label="Password"
                type="password"
                required
                minLength={6}
                placeholder="At least 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />

              {/* POPIA Privacy Notice & Consent */}
              <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={popiaAccepted}
                  onChange={(e) => setPopiaAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[var(--color-brand)]"
                />
                <span className="text-xs text-slate-600 leading-relaxed">
                  I agree to the{' '}
                  <Link to="/terms" className="text-[var(--color-brand)] underline">
                    Terms of Service
                  </Link>{' '}
                  and{' '}
                  <Link to="/privacy" className="text-[var(--color-brand)] underline">
                    Privacy Policy (POPIA)
                  </Link>
                  . I understand I can export or permanently delete my data anytime.
                </span>
              </label>

              <Button
                type="submit"
                variant="secondary"
                size="lg"
                className="w-full"
                loading={loadingAction === 'email'}
              >
                {mode === 'signup' ? 'Create Account' : 'Sign In with Email'}
              </Button>
            </form>
          </div>

          <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--color-brand)]" />
            <span>POPIA-aligned · South Africa (Africa/Johannesburg) · ZAR</span>
          </p>
        </div>
      </section>
    </div>
  );
}
