/**
 * DingDong — Application Root Router
 *
 * Routes Core Platform views (Auth, Onboarding, Settings, Legal) and mounts
 * Module #1 (Social Publisher) inside the shared AppShell.
 */

import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary, Skeleton } from './core/components/ui.tsx';
import { AppProvider, useApp } from './core/context/AppContext.tsx';
import { AppShell } from './core/layout/AppShell.tsx';
import { AuthPage } from './core/pages/AuthPage.tsx';
import { PrivacyPolicyPage, TermsOfServicePage } from './core/pages/LegalPages.tsx';
import { OnboardingPage } from './core/pages/OnboardingPage.tsx';
import { SettingsPage } from './core/pages/SettingsPage.tsx';

// Module #1: Social Publisher
import { CalendarPage } from './modules/social-publisher/pages/CalendarPage.tsx';
import { ConnectedAccountsPage } from './modules/social-publisher/pages/ConnectedAccountsPage.tsx';
import { CreatePostPage } from './modules/social-publisher/pages/CreatePostPage.tsx';
import { DashboardPage } from './modules/social-publisher/pages/DashboardPage.tsx';
import { MediaLibraryPage } from './modules/social-publisher/pages/MediaLibraryPage.tsx';
import { PerformancePage } from './modules/social-publisher/pages/PerformancePage.tsx';
import { PostsPage } from './modules/social-publisher/pages/PostsPage.tsx';

function ProtectedAppRoute() {
  const { authReady, user, workspaces, loadingWorkspace } = useApp();

  if (!authReady || loadingWorkspace) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-4">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  // First-time signed-in users without a workspace go straight to Onboarding
  if (workspaces.length === 0) {
    return <Navigate to="/onboarding" replace />;
  }

  return <AppShell />;
}

function OnboardingGate() {
  const { authReady, user } = useApp();
  if (!authReady) return null;
  if (!user) return <Navigate to="/auth" replace />;
  return <OnboardingPage />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Auth & Legal Routes */}
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/privacy" element={<PrivacyPolicyPage />} />
            <Route path="/terms" element={<TermsOfServicePage />} />

            {/* First-Run Onboarding */}
            <Route path="/onboarding" element={<OnboardingGate />} />

            {/* Authenticated Core + Module #1 (Social Publisher) */}
            <Route element={<ProtectedAppRoute />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/create" element={<CreatePostPage />} />
              <Route path="/posts" element={<PostsPage />} />
              <Route path="/calendar" element={<CalendarPage />} />
              <Route path="/media" element={<MediaLibraryPage />} />
              <Route path="/accounts" element={<ConnectedAccountsPage />} />
              <Route path="/performance" element={<PerformancePage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>

            {/* Default entry */}
            <Route path="*" element={<Navigate to="/auth" replace />} />
          </Routes>
        </BrowserRouter>
      </AppProvider>
    </ErrorBoundary>
  );
}
