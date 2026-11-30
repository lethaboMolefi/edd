/**
 * DingDong — Workspace Settings
 *
 * Tabs:
 * 1. Business Profile (used by Gemini AI Assist)
 * 2. Team & Roles (Owner, Admin, Editor, Viewer)
 * 3. Plans & Billing (Free / Starter / Pro in ZAR — Mock PayFast provider)
 * 4. Audit Log
 * 5. Privacy & POPIA (Export JSON, Delete Account, Terms & Privacy links)
 */

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Check,
  CreditCard,
  Download,
  History,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { formatSaDateTime, formatZar, PLAN_LIST } from '../../shared/entitlements.ts';
import type { BusinessProfile, MemberRole, PlanId } from '../../shared/types.ts';
import { Button, Input, Modal, Select, Surface, Textarea } from '../components/ui.tsx';
import { useApp } from '../context/AppContext.tsx';

type TabId = 'profile' | 'team' | 'billing' | 'audit' | 'popia';

const BRAND_SWATCHES = ['#15803D', '#0F766E', '#1D4ED8', '#B45309', '#9F1239', '#334155'];

export function SettingsPage() {
  const {
    activeWorkspace,
    currentRole,
    canManageWorkspace,
    members,
    auditLog,
    updateBusinessProfile,
    inviteMember,
    updateMemberRole,
    removeMember,
    changePlan,
    exportWorkspaceDataPopia,
    deleteAccountPopia,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<TabId>('profile');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profile, setProfile] = useState<BusinessProfile>(
    activeWorkspace?.businessProfile ?? {
      name: '',
      industry: 'Hair Salon & Beauty',
      city: 'Johannesburg',
      brandColor: '#15803D',
      toneOfVoice: 'Friendly',
      productsServices: '',
      whatsappNumber: '',
      website: '',
    }
  );

  // Team invite form
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Exclude<MemberRole, 'owner'>>('editor');
  const [inviting, setInviting] = useState(false);

  // Plan switching
  const [changingPlanId, setChangingPlanId] = useState<PlanId | null>(null);

  // POPIA delete confirmation
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  if (!activeWorkspace) return null;

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateBusinessProfile(profile);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteName.trim() || !inviteEmail.trim()) return;
    setInviting(true);
    try {
      await inviteMember(inviteName, inviteEmail, inviteRole);
      setInviteName('');
      setInviteEmail('');
    } catch (err: unknown) {
      showToast('Could not add member', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setInviting(false);
    }
  };

  const handlePlanChange = async (planId: PlanId) => {
    setChangingPlanId(planId);
    try {
      await changePlan(planId);
    } finally {
      setChangingPlanId(null);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') return;
    setDeletingAccount(true);
    try {
      await deleteAccountPopia();
    } finally {
      setDeletingAccount(false);
      setDeleteModalOpen(false);
    }
  };

  const tabs: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'profile', label: 'Business Profile', icon: Building2 },
    { id: 'team', label: 'Team & Roles', icon: Users },
    { id: 'billing', label: 'Plans & Billing', icon: CreditCard },
    { id: 'audit', label: 'Audit Log', icon: History },
    { id: 'popia', label: 'Privacy & POPIA', icon: Shield },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Workspace Settings</h1>
        <p className="text-sm text-slate-600 mt-1">
          Manage {activeWorkspace.businessProfile.name} · Timezone {activeWorkspace.timezone} · Currency {activeWorkspace.currency}
        </p>
      </div>

      {/* Horizontal Segmented Navigation */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-slate-200">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'border-[var(--color-brand)] text-[var(--color-brand-deep)]'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: BUSINESS PROFILE */}
      {tab === 'profile' && (
        <Surface className="p-6 max-w-2xl">
          <h2 className="text-base font-semibold text-slate-900">Business Profile</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            AI Assist uses these details so every caption reflects your business, city, and WhatsApp
            call to action.
          </p>

          <form onSubmit={handleProfileSave} className="mt-5 space-y-4">
            <Input
              label="Business name"
              required
              disabled={!canManageWorkspace}
              value={profile.name}
              onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Industry"
                disabled={!canManageWorkspace}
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
                label="City"
                disabled={!canManageWorkspace}
                value={profile.city}
                onChange={(e) => setProfile((p) => ({ ...p, city: e.target.value }))}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Default tone of voice"
                disabled={!canManageWorkspace}
                value={profile.toneOfVoice}
                onChange={(e) =>
                  setProfile((p) => ({
                    ...p,
                    toneOfVoice: e.target.value as BusinessProfile['toneOfVoice'],
                  }))
                }
              >
                <option value="Friendly">Friendly</option>
                <option value="Professional">Professional</option>
                <option value="Fun">Fun</option>
                <option value="Urgent/Sale">Urgent / Sale</option>
              </Select>
              <Input
                label="WhatsApp contact number"
                disabled={!canManageWorkspace}
                value={profile.whatsappNumber}
                onChange={(e) => setProfile((p) => ({ ...p, whatsappNumber: e.target.value }))}
              />
            </div>

            <Textarea
              label="Products & services"
              rows={3}
              disabled={!canManageWorkspace}
              value={profile.productsServices}
              onChange={(e) => setProfile((p) => ({ ...p, productsServices: e.target.value }))}
            />

            <Input
              label="Website"
              disabled={!canManageWorkspace}
              value={profile.website || ''}
              onChange={(e) => setProfile((p) => ({ ...p, website: e.target.value }))}
            />

            <div className="space-y-1.5">
              <span className="block text-sm font-medium text-slate-800">
                Primary workspace accent colour
              </span>
              <div className="flex items-center gap-2.5">
                {BRAND_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    disabled={!canManageWorkspace}
                    onClick={() => setProfile((p) => ({ ...p, brandColor: hex }))}
                    className={`w-8 h-8 rounded-full border-2 cursor-pointer ${
                      profile.brandColor === hex ? 'border-slate-900 scale-105' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            {canManageWorkspace ? (
              <div className="pt-2">
                <Button type="submit" loading={savingProfile}>
                  Save Business Profile
                </Button>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Only workspace Owners and Admins can edit the Business Profile (your role is{' '}
                {currentRole}).
              </p>
            )}
          </form>
        </Surface>
      )}

      {/* TAB 2: TEAM & ROLES */}
      {tab === 'team' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Surface className="lg:col-span-2 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Team members</h2>
                <p className="text-xs text-slate-500">
                  Roles control who can connect accounts, create posts, or view reports.
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {members.length} member{members.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {members.map((m) => (
                <div
                  key={m.userId}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{m.displayName}</p>
                    <p className="text-xs text-slate-500 truncate">{m.email}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {m.role === 'owner' || !canManageWorkspace ? (
                      <span className="text-xs font-medium text-slate-700 capitalize px-2 py-1">
                        {m.role}
                      </span>
                    ) : (
                      <>
                        <select
                          aria-label={`Role for ${m.displayName}`}
                          value={m.role}
                          onChange={(e) =>
                            void updateMemberRole(
                              m.userId,
                              e.target.value as Exclude<MemberRole, 'owner'>
                            )
                          }
                          className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
                        >
                          <option value="admin">Admin</option>
                          <option value="editor">Editor</option>
                          <option value="viewer">Viewer</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => void removeMember(m.userId)}
                          className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                          title="Remove member"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Surface>

          <Surface className="p-5 h-fit space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[var(--color-brand)]" />
              Add team member
            </h3>
            {canManageWorkspace ? (
              <form onSubmit={handleInvite} className="space-y-3.5">
                <Input
                  label="Full name"
                  required
                  placeholder="e.g. Sipho Dlamini"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                />
                <Input
                  label="Email address"
                  type="email"
                  required
                  placeholder="sipho@business.co.za"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                />
                <Select
                  label="Role"
                  value={inviteRole}
                  onChange={(e) =>
                    setInviteRole(e.target.value as Exclude<MemberRole, 'owner'>)
                  }
                >
                  <option value="admin">Admin — manage accounts, team & posts</option>
                  <option value="editor">Editor — upload videos & publish posts</option>
                  <option value="viewer">Viewer — read-only dashboard & calendar</option>
                </Select>
                <Button type="submit" className="w-full" loading={inviting}>
                  Add Member
                </Button>
              </form>
            ) : (
              <p className="text-xs text-slate-500 leading-relaxed">
                Ask your workspace Owner or Admin to add or update team roles.
              </p>
            )}
          </Surface>
        </div>
      )}

      {/* TAB 3: PLANS & BILLING (ZAR) */}
      {tab === 'billing' && (
        <div className="space-y-5">
          <div className="bg-slate-100/80 border border-slate-200 rounded-xl p-4 text-xs text-slate-600">
            Billing currently runs through the simulated{' '}
            <span className="font-semibold text-slate-800">BillingProvider</span> interface so you
            can test plan limits right away. PayFast (ZAR) plugs into this provider for live
            South African card & EFT subscriptions.
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {PLAN_LIST.map((plan) => {
              const isCurrent = activeWorkspace.planId === plan.id;
              return (
                <Surface
                  key={plan.id}
                  className={`p-6 flex flex-col justify-between ${
                    isCurrent ? 'ring-2 ring-[var(--color-brand)] border-transparent' : ''
                  }`}
                >
                  <div>
                    <p className="text-xs font-medium text-slate-500">{plan.audience}</p>
                    <h3 className="mt-1 font-display text-xl font-bold text-slate-900">
                      {plan.name}
                    </h3>
                    <div className="mt-3 flex items-baseline gap-1">
                      <span className="font-mono tabular-nums text-3xl font-bold text-slate-900">
                        {formatZar(plan.priceZarMonthly)}
                      </span>
                      <span className="text-xs text-slate-500">/ month</span>
                    </div>
                    <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                      {plan.description}
                    </p>

                    <ul className="mt-5 space-y-2.5 text-xs text-slate-700 border-t border-slate-100 pt-4">
                      {plan.highlights.map((h) => (
                        <li key={h} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-[var(--color-brand)] mt-0.5 shrink-0" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6">
                    <Button
                      variant={isCurrent ? 'outline' : 'primary'}
                      disabled={isCurrent || !canManageWorkspace}
                      loading={changingPlanId === plan.id}
                      className="w-full"
                      onClick={() => void handlePlanChange(plan.id)}
                    >
                      {isCurrent ? 'Current Plan' : `Switch to ${plan.name}`}
                    </Button>
                  </div>
                </Surface>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: AUDIT LOG */}
      {tab === 'audit' && (
        <Surface className="overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Workspace Audit Log</h2>
            <p className="text-xs text-slate-500">
              Append-only record of account connections, published or failed posts, and team
              changes.
            </p>
          </div>
          {auditLog.length === 0 ? (
            <p className="p-8 text-sm text-slate-500 text-center">No activity recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {auditLog.map((entry) => (
                <div
                  key={entry.id}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm"
                >
                  <div className="min-w-0">
                    <p className="text-slate-900">{entry.summary}</p>
                    <p className="text-xs text-slate-500">
                      {entry.actorName} · {entry.action}
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                    {formatSaDateTime(entry.createdAt, activeWorkspace.timezone)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Surface>
      )}

      {/* TAB 5: PRIVACY & POPIA */}
      {tab === 'popia' && (
        <div className="space-y-5 max-w-2xl">
          <Surface className="p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              POPIA Data Rights & Transparency
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              In line with South Africa’s Protection of Personal Information Act (POPIA), you
              always control your business records, uploaded videos, and social account connections.
            </p>
            <div className="flex flex-wrap gap-3 text-sm">
              <Link to="/privacy" className="text-[var(--color-brand)] font-medium underline">
                Read Privacy Policy
              </Link>
              <span className="text-slate-300">·</span>
              <Link to="/terms" className="text-[var(--color-brand)] font-medium underline">
                Read Terms of Service
              </Link>
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">Export your workspace data</p>
                <p className="text-xs text-slate-500">
                  Downloads a complete JSON copy of your profile, posts, media records, and logs.
                </p>
              </div>
              <Button variant="outline" onClick={() => void exportWorkspaceDataPopia()}>
                <Download className="w-4 h-4" />
                Export JSON
              </Button>
            </div>
          </Surface>

          <Surface className="p-6 border-red-200 space-y-3">
            <h3 className="text-base font-semibold text-red-700">Delete account & revoke access</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Permanently deletes your DingDong profile, revokes all connected social accounts,
              erases server-side credentials, and removes uploaded video files. This cannot be
              undone.
            </p>
            <Button variant="danger" size="sm" onClick={() => setDeleteModalOpen(true)}>
              <Trash2 className="w-4 h-4" />
              Delete My Account
            </Button>
          </Surface>
        </div>
      )}

      <Modal
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="Confirm permanent account deletion"
        subtitle="This will revoke all social connections and delete stored videos."
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Type <span className="font-mono font-semibold text-slate-900">DELETE</span> below to
            permanently close your DingDong account.
          </p>
          <Input
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            placeholder="Type DELETE"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={deleteConfirmText !== 'DELETE'}
              loading={deletingAccount}
              onClick={() => void handleDeleteAccount()}
            >
              Permanently Delete Account
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
