/**
 * DingDong — Responsive Core Application Shell
 *
 * - Desktop: 260px sidebar generated dynamically from MODULE_REGISTRY + clean 3-zone top bar.
 * - Mobile: Compact 52px top header + fixed 60px thumb-zone bottom tab bar (<= 15% sticky height).
 * - Core never imports from /src/modules/*; routes & labels come from MODULE_REGISTRY.
 */

import React, { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Building2,
  Calendar,
  CalendarClock,
  Check,
  ChevronDown,
  Film,
  FileText,
  Globe,
  Home,
  Link2,
  ListVideo,
  LogOut,
  Menu,
  MessageCircle,
  Plus,
  Settings,
  Users,
  Video,
  X,
} from 'lucide-react';
import { COMING_SOON_MODULES } from '../../shared/moduleRegistry.ts';
import { formatSaDateTime, PLANS } from '../../shared/entitlements.ts';
import type { BusinessProfile, ModuleConfig } from '../../shared/types.ts';
import { Button, Input, Modal, Select } from '../components/ui.tsx';
import { useApp } from '../context/AppContext.tsx';

function ModuleIcon({ icon, className = 'w-4 h-4' }: { icon: ModuleConfig['icon']; className?: string }) {
  switch (icon) {
    case 'video':
      return <Video className={className} />;
    case 'file-text':
      return <FileText className={className} />;
    case 'calendar-clock':
      return <CalendarClock className={className} />;
    case 'users':
      return <Users className={className} />;
    case 'globe':
      return <Globe className={className} />;
    case 'message-circle':
      return <MessageCircle className={className} />;
  }
}

const SOCIAL_NAV = [
  { to: '/dashboard', label: 'Home', icon: Home },
  { to: '/posts', label: 'Posts', icon: ListVideo },
  { to: '/calendar', label: 'Calendar', icon: Calendar },
  { to: '/media', label: 'Media Library', icon: Film },
  { to: '/accounts', label: 'Connected Accounts', icon: Link2 },
  { to: '/performance', label: 'Performance', icon: BarChart3 },
];

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/create': 'Create Post',
  '/posts': 'Posts',
  '/calendar': 'Content Calendar',
  '/media': 'Media Library',
  '/accounts': 'Connected Accounts',
  '/performance': 'Performance',
  '/settings': 'Workspace Settings',
  '/modules': 'Modules',
};

export function AppShell() {
  const {
    user,
    isDemoMode,
    workspaces,
    activeWorkspace,
    currentRole,
    canEdit,
    notifications,
    unreadNotificationCount,
    switchWorkspace,
    createWorkspace,
    toggleComingSoonInterest,
    markNotificationRead,
    markAllNotificationsRead,
    signOut,
  } = useApp();

  const location = useLocation();
  const navigate = useNavigate();

  const [wsDropdownOpen, setWsDropdownOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [newWsModalOpen, setNewWsModalOpen] = useState(false);
  const [creatingWs, setCreatingWs] = useState(false);
  const [newWsForm, setNewWsForm] = useState<BusinessProfile>({
    name: '',
    industry: 'Hair Salon & Beauty',
    city: 'Johannesburg',
    province: 'Gauteng',
    brandColor: '#15803D',
    toneOfVoice: 'Friendly',
    productsServices: '',
    whatsappNumber: '',
    website: '',
  });

  const pageTitle = ROUTE_TITLES[location.pathname] ?? 'Social Publisher';
  const planName = activeWorkspace ? PLANS[activeWorkspace.planId].name : 'Free';

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWsForm.name.trim()) return;
    setCreatingWs(true);
    try {
      await createWorkspace(newWsForm);
      setNewWsModalOpen(false);
      setNewWsForm({
        name: '',
        industry: 'Hair Salon & Beauty',
        city: 'Johannesburg',
        province: 'Gauteng',
        brandColor: '#15803D',
        toneOfVoice: 'Friendly',
        productsServices: '',
        whatsappNumber: '',
        website: '',
      });
    } finally {
      setCreatingWs(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col lg:flex-row">
      {/* ================================================================= */}
      {/* DESKTOP SIDEBAR (260px)                                           */}
      {/* ================================================================= */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[260px] lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        {/* Brand Wordmark */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
          <Link
            to="/dashboard"
            className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap"
          >
            <span
              className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-sm font-bold shrink-0"
              style={{ backgroundColor: 'var(--color-brand)' }}
            >
              D
            </span>
            <span>DingDong</span>
          </Link>
        </div>

        {/* Workspace Switcher */}
        <div className="p-3 border-b border-slate-200 relative">
          <button
            type="button"
            onClick={() => setWsDropdownOpen((v) => !v)}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg hover:bg-slate-50 border border-slate-200 text-left transition-colors cursor-pointer"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">
                {activeWorkspace?.businessProfile.name || 'My Business'}
              </p>
              <p className="text-xs text-slate-500 truncate">
                {planName} · {currentRole.charAt(0).toUpperCase() + currentRole.slice(1)}
              </p>
            </div>
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          {wsDropdownOpen && (
            <div className="absolute left-3 right-3 top-[calc(100%-4px)] bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-40">
              <div className="px-3 py-1.5 text-xs font-medium text-slate-500">
                Your workspaces
              </div>
              {workspaces.map((ws) => (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => {
                    switchWorkspace(ws.id);
                    setWsDropdownOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left text-sm flex items-center justify-between hover:bg-slate-50 cursor-pointer"
                >
                  <span className="truncate font-medium text-slate-800">
                    {ws.businessProfile.name}
                  </span>
                  {ws.id === activeWorkspace?.id && (
                    <Check className="w-4 h-4 text-[var(--color-brand)] shrink-0" />
                  )}
                </button>
              ))}
              <div className="border-t border-slate-100 mt-1 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setWsDropdownOpen(false);
                    setNewWsModalOpen(true);
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-[var(--color-brand)] hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add another business
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Module-Driven Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {/* Active Module #1: Social Publisher */}
          <div>
            <p className="px-3 mb-2 text-xs font-semibold text-slate-500">Social Publisher</p>
            <ul className="space-y-0.5">
              {SOCIAL_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      className={({ isActive }) =>
                        `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                          isActive
                            ? 'bg-[var(--color-brand-tint)] text-[var(--color-brand-deep)]'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                        }`
                      }
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Coming Soon Modules (from MODULE_REGISTRY) */}
          <div>
            <p className="px-3 mb-2 text-xs font-semibold text-slate-500">
              Coming soon on DingDong
            </p>
            <ul className="space-y-1">
              {COMING_SOON_MODULES.map((mod) => {
                const interested = activeWorkspace?.comingSoonInterests.includes(mod.id);
                return (
                  <li
                    key={mod.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-slate-400"
                  >
                    <span className="flex items-center gap-2.5 text-sm min-w-0">
                      <ModuleIcon icon={mod.icon} className="w-4 h-4 shrink-0 text-slate-400" />
                      <span className="truncate">{mod.name}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void toggleComingSoonInterest(mod.id)}
                      className={`text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        interested
                          ? 'text-[var(--color-brand)]'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {interested ? 'Notified' : 'Notify me'}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>

        {/* Sidebar Footer: Settings & User */}
        <div className="p-3 border-t border-slate-200 space-y-1">
          <NavLink
            to="/settings"
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-[var(--color-brand-tint)] text-[var(--color-brand-deep)]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
              }`
            }
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span>Workspace Settings</span>
          </NavLink>
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {user?.displayName || 'Account'}
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                {isDemoMode ? 'Demo session' : user?.email}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              title="Sign out"
              aria-label="Sign out"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* ================================================================= */}
      {/* MAIN COLUMN                                                       */}
      {/* ================================================================= */}
      <div className="flex-1 flex flex-col lg:pl-[260px] min-w-0">
        {/* Top Bar (Desktop: 3-zone SaaS header · Mobile: compact 52px sticky bar) */}
        <header className="sticky top-0 z-20 h-[52px] lg:h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4">
          {/* Zone 1: Mobile brand OR Desktop breadcrumb */}
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              to="/dashboard"
              className="lg:hidden flex items-center gap-2 font-display font-bold text-slate-900 whitespace-nowrap shrink-0"
            >
              <span
                className="w-6 h-6 rounded-md flex items-center justify-center text-white text-xs font-bold"
                style={{ backgroundColor: 'var(--color-brand)' }}
              >
                D
              </span>
              <span className="text-sm">DingDong</span>
            </Link>
            <span className="lg:hidden text-slate-300" aria-hidden="true">
              /
            </span>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden lg:inline text-slate-500 truncate">
                {activeWorkspace?.businessProfile.name}
              </span>
              <span className="hidden lg:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">{pageTitle}</span>
            </div>
          </div>

          {/* Zone 2 & 3: Notifications + Primary Create Post Action */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {isDemoMode && (
              <Link
                to="/auth"
                className="hidden sm:inline-block text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2 whitespace-nowrap"
              >
                Demo mode · Sign in to save
              </Link>
            )}

            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label="Open notifications"
              className="relative min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadNotificationCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-mono tabular-nums font-semibold flex items-center justify-center">
                  {unreadNotificationCount}
                </span>
              )}
            </button>

            {canEdit && (
              <Button
                size="sm"
                className="hidden sm:inline-flex"
                onClick={() => navigate('/create')}
              >
                <Plus className="w-4 h-4" />
                <span>Create Post</span>
              </Button>
            )}
          </div>
        </header>

        {/* Main Viewport Canvas */}
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          <Outlet />
        </main>
      </div>

      {/* ================================================================= */}
      {/* MOBILE FIXED BOTTOM TAB BAR (60px height — thumb zone)            */}
      {/* ================================================================= */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-5 h-[60px] items-center">
          {[
            { to: '/dashboard', label: 'Home', icon: Home },
            { to: '/posts', label: 'Posts', icon: ListVideo },
            { to: '/create', label: 'Create', icon: Plus, isPrimary: true },
            { to: '/calendar', label: 'Calendar', icon: Calendar },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center min-h-[48px] text-[10px] font-medium transition-colors ${
                    tab.isPrimary
                      ? 'text-[var(--color-brand)] font-semibold'
                      : isActive
                      ? 'text-[var(--color-brand)]'
                      : 'text-slate-500'
                  }`
                }
              >
                {tab.isPrimary ? (
                  <span
                    className="w-8 h-8 rounded-full text-white flex items-center justify-center mb-0.5"
                    style={{ backgroundColor: 'var(--color-brand)' }}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                ) : (
                  <Icon className="w-5 h-5 mb-0.5" />
                )}
                <span>{tab.label}</span>
              </NavLink>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-center justify-center min-h-[48px] text-[10px] font-medium text-slate-500 cursor-pointer"
          >
            <Menu className="w-5 h-5 mb-0.5" />
            <span>More</span>
          </button>
        </div>
      </nav>

      {/* ================================================================= */}
      {/* MOBILE "MORE" DRAWER                                              */}
      {/* ================================================================= */}
      <Modal
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        title={activeWorkspace?.businessProfile.name || 'DingDong Menu'}
        subtitle={`${planName} plan · ${currentRole}`}
      >
        <div className="space-y-5">
          <div className="space-y-1">
            {[
              { to: '/media', label: 'Media Library', icon: Film },
              { to: '/accounts', label: 'Connected Accounts', icon: Link2 },
              { to: '/performance', label: 'Performance', icon: BarChart3 },
              { to: '/settings', label: 'Workspace Settings', icon: Settings },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-50"
                >
                  <Icon className="w-4 h-4 text-slate-500" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>

          <div className="border-t border-slate-200 pt-4">
            <p className="text-xs font-semibold text-slate-500 mb-2">Coming soon on DingDong</p>
            <div className="space-y-2">
              {COMING_SOON_MODULES.map((mod) => {
                const interested = activeWorkspace?.comingSoonInterests.includes(mod.id);
                return (
                  <div
                    key={mod.id}
                    className="flex items-center justify-between gap-2 py-1.5 text-sm text-slate-500"
                  >
                    <span>{mod.name}</span>
                    <button
                      type="button"
                      onClick={() => void toggleComingSoonInterest(mod.id)}
                      className="text-xs font-medium text-[var(--color-brand)] cursor-pointer"
                    >
                      {interested ? 'Notified' : 'Notify me'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4 flex items-center justify-between gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setMobileMenuOpen(false);
                setNewWsModalOpen(true);
              }}
            >
              <Building2 className="w-4 h-4" />
              Add Business
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setMobileMenuOpen(false);
                void signOut();
              }}
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </Button>
          </div>
        </div>
      </Modal>

      {/* ================================================================= */}
      {/* NOTIFICATION CENTRE DRAWER                                        */}
      {/* ================================================================= */}
      <Modal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        title="Notifications"
        subtitle={`${unreadNotificationCount} unread`}
      >
        <div className="space-y-3">
          {unreadNotificationCount > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void markAllNotificationsRead()}
                className="text-xs font-medium text-[var(--color-brand)] hover:underline cursor-pointer"
              >
                Mark all as read
              </button>
            </div>
          )}

          {notifications.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              You are all caught up. Publish updates and connection alerts will show up here.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {notifications.map((n) => (
                <li
                  key={n.id}
                  onClick={() => void markNotificationRead(n.id)}
                  className={`py-3 px-2 rounded-lg transition-colors cursor-pointer ${
                    n.read ? 'opacity-70' : 'bg-slate-50/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                      {formatSaDateTime(n.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{n.message}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>

      {/* ================================================================= */}
      {/* CREATE NEW WORKSPACE MODAL                                        */}
      {/* ================================================================= */}
      <Modal
        open={newWsModalOpen}
        onClose={() => setNewWsModalOpen(false)}
        title="Add another business workspace"
        subtitle="Each business keeps its own connected accounts, videos, posts, and team."
      >
        <form onSubmit={handleCreateWorkspace} className="space-y-4">
          <Input
            label="Business name"
            required
            placeholder="e.g. Soweto Shine Car Wash"
            value={newWsForm.name}
            onChange={(e) => setNewWsForm((f) => ({ ...f, name: e.target.value }))}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Industry"
              value={newWsForm.industry}
              onChange={(e) => setNewWsForm((f) => ({ ...f, industry: e.target.value }))}
            >
              <option>Hair Salon & Beauty</option>
              <option>Catering & Food</option>
              <option>Car Wash & Detailing</option>
              <option>Clothing & Reselling</option>
              <option>Shuttle & Logistics</option>
              <option>Home Services & Trades</option>
              <option>Other Small Business</option>
            </Select>
            <Input
              label="City / Town"
              required
              placeholder="e.g. Pretoria"
              value={newWsForm.city}
              onChange={(e) => setNewWsForm((f) => ({ ...f, city: e.target.value }))}
            />
          </div>
          <Input
            label="WhatsApp booking or sales number"
            placeholder="+27 82 000 0000"
            value={newWsForm.whatsappNumber}
            onChange={(e) => setNewWsForm((f) => ({ ...f, whatsappNumber: e.target.value }))}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setNewWsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creatingWs}>
              Create Workspace
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
