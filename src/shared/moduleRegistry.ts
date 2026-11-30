/**
 * DingDong — Declarative Module Registry
 *
 * Core navigation and module cards are generated from this single registry.
 * Core NEVER imports from /src/modules/* directly; modules register here and
 * depend on Core.
 */

import type { ModuleConfig } from './types.ts';

export const MODULE_REGISTRY: ModuleConfig[] = [
  {
    id: 'social-publisher',
    name: 'Social Publisher',
    shortName: 'Publisher',
    icon: 'video',
    route: '/dashboard',
    description:
      'Upload a video once, write or AI-assist captions, and publish or schedule across Facebook, Instagram, TikTok, YouTube, LinkedIn, and X.',
    status: 'active',
    planTiers: ['free', 'starter', 'pro'],
    category: 'marketing',
  },
  {
    id: 'invoices-quotes',
    name: 'Invoices & Quotes',
    shortName: 'Invoices',
    icon: 'file-text',
    route: '/modules/invoices-quotes',
    description:
      'Send professional ZAR quotes and VAT-ready invoices on WhatsApp or email, and track who has paid.',
    status: 'coming_soon',
    planTiers: ['starter', 'pro'],
    category: 'finance',
  },
  {
    id: 'bookings',
    name: 'Bookings',
    shortName: 'Bookings',
    icon: 'calendar-clock',
    route: '/modules/bookings',
    description:
      'Let clients book appointments online with automatic WhatsApp reminders and deposit links.',
    status: 'coming_soon',
    planTiers: ['starter', 'pro'],
    category: 'operations',
  },
  {
    id: 'customer-crm',
    name: 'Customer List (CRM)',
    shortName: 'Customers',
    icon: 'users',
    route: '/modules/customer-crm',
    description:
      'Keep every customer’s contact details, visit history, notes, and POPIA marketing consent in one tidy place.',
    status: 'coming_soon',
    planTiers: ['starter', 'pro'],
    category: 'operations',
  },
  {
    id: 'business-website',
    name: 'Business Website',
    shortName: 'Website',
    icon: 'globe',
    route: '/modules/business-website',
    description:
      'Launch a fast, mobile-friendly one-page website powered straight from your DingDong Business Profile.',
    status: 'coming_soon',
    planTiers: ['free', 'starter', 'pro'],
    category: 'marketing',
  },
  {
    id: 'whatsapp-catalogue',
    name: 'WhatsApp Catalogue',
    shortName: 'WhatsApp Shop',
    icon: 'message-circle',
    route: '/modules/whatsapp-catalogue',
    description:
      'Showcase your services and prices so customers can browse and order straight into your WhatsApp chat.',
    status: 'coming_soon',
    planTiers: ['starter', 'pro'],
    category: 'marketing',
  },
];

export const ACTIVE_MODULES = MODULE_REGISTRY.filter((m) => m.status === 'active');
export const COMING_SOON_MODULES = MODULE_REGISTRY.filter((m) => m.status === 'coming_soon');
