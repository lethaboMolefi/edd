import React, { Component, type ReactNode } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  X,
  XCircle,
} from 'lucide-react';

// =============================================================================
// BUTTON — 44px touch-friendly minimum height on mobile, single-line label
// =============================================================================

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-brand)] disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.99]';

  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary:
      'bg-[var(--color-brand)] text-white hover:bg-[var(--color-brand-hover)] shadow-xs',
    secondary: 'bg-slate-900 text-white hover:bg-slate-800',
    outline:
      'bg-white text-slate-800 border border-slate-300 hover:bg-slate-50 hover:border-slate-400',
    ghost: 'bg-transparent text-slate-700 hover:bg-slate-100',
    danger: 'bg-red-600 text-white hover:bg-red-700',
  };

  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'min-h-[38px] sm:min-h-[36px] px-3 py-1.5 text-xs',
    md: 'min-h-[44px] sm:min-h-[40px] px-4 py-2 text-sm',
    lg: 'min-h-[48px] px-5 py-2.5 text-sm',
  };

  return (
    <button
      disabled={disabled || loading}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...rest}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
      {children}
    </button>
  );
}

// =============================================================================
// FORM CONTROLS
// =============================================================================

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export function Input({ label, hint, error, id, className = '', ...rest }: InputProps) {
  const inputId = id || (label ? `inp_${label.toLowerCase().replace(/\W+/g, '_')}` : undefined);
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-sm font-medium text-slate-800">
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={`w-full min-h-[44px] sm:min-h-[40px] px-3.5 py-2 text-sm bg-white border rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--color-brand)]/25 focus:border-[var(--color-brand)] transition-colors ${
          error ? 'border-red-400' : 'border-slate-300'
        } ${className}`}
        {...rest}
      />
      {error ? (
        <p className="text-xs text-red-600">{error}</p>
      ) : hint ? (
        <p className="text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export function Textarea({ label, hint, error, id, className = '', ...rest }: TextareaProps) {
  const areaId = id || (label ? `txt_${label.toLowerCase().replace(/\W+/g, '_')}` : undefined);
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={areaId} className="block text-sm font-medium text-slate-800">
          {label}
        </label>
      )}
      <textarea
        id={areaId}
        className={`w-full px-3.5 py-2.5 text-sm bg-white border rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--color-brand)]/25 focus:border-[var(--color-brand)] transition-colors ${
          error ? 'border-red-400' : 'border-slate-300'
        } ${className}`}
        {...rest}
      />
      {error ? (
        <p className="text-xs text-red-600">{error}</p>
      ) : hint ? (
        <p className="text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
}

export function Select({ label, hint, id, className = '', children, ...rest }: SelectProps) {
  const selectId = id || (label ? `sel_${label.toLowerCase().replace(/\W+/g, '_')}` : undefined);
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={selectId} className="block text-sm font-medium text-slate-800">
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={`w-full min-h-[44px] sm:min-h-[40px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[var(--color-brand)]/25 focus:border-[var(--color-brand)] transition-colors ${className}`}
        {...rest}
      >
        {children}
      </select>
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

// =============================================================================
// SINGLE-ELEVATION SURFACE CARD (Hairline border, never nested cards)
// =============================================================================

export function Surface({
  className = '',
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`bg-white border border-slate-200 rounded-xl ${className}`}>
      {children}
    </div>
  );
}

// =============================================================================
// SEMANTIC STATUS INDICATOR (Text + Icon, zero garish pills)
// =============================================================================

export type StatusKind =
  | 'published'
  | 'ok'
  | 'scheduled'
  | 'expiring_soon'
  | 'queued'
  | 'uploading'
  | 'processing'
  | 'publishing'
  | 'failed'
  | 'partial_failure'
  | 'reconnect_needed'
  | 'draft'
  | 'cancelled';

const STATUS_META: Record<
  StatusKind,
  { label: string; colorClass: string; icon: 'check' | 'clock' | 'spin' | 'warn' | 'error' | 'muted' }
> = {
  published: { label: 'Published', colorClass: 'text-emerald-700', icon: 'check' },
  ok: { label: 'Connected', colorClass: 'text-emerald-700', icon: 'check' },
  scheduled: { label: 'Scheduled', colorClass: 'text-amber-700', icon: 'clock' },
  expiring_soon: { label: 'Expiring soon', colorClass: 'text-amber-700', icon: 'warn' },
  queued: { label: 'Queued', colorClass: 'text-slate-700', icon: 'clock' },
  uploading: { label: 'Uploading', colorClass: 'text-[var(--color-brand)]', icon: 'spin' },
  processing: { label: 'Processing', colorClass: 'text-[var(--color-brand)]', icon: 'spin' },
  publishing: { label: 'Publishing', colorClass: 'text-[var(--color-brand)]', icon: 'spin' },
  failed: { label: 'Failed', colorClass: 'text-red-700', icon: 'error' },
  partial_failure: { label: 'Needs attention', colorClass: 'text-red-700', icon: 'warn' },
  reconnect_needed: { label: 'Reconnect needed', colorClass: 'text-red-700', icon: 'error' },
  draft: { label: 'Draft', colorClass: 'text-slate-600', icon: 'muted' },
  cancelled: { label: 'Cancelled', colorClass: 'text-slate-500', icon: 'muted' },
};

export function StatusIndicator({
  status,
  customLabel,
}: {
  status: StatusKind;
  customLabel?: string;
}) {
  const meta = STATUS_META[status] ?? STATUS_META.draft;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${meta.colorClass}`}>
      {meta.icon === 'check' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
      {meta.icon === 'clock' && <Clock className="w-3.5 h-3.5 shrink-0" />}
      {meta.icon === 'spin' && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
      {meta.icon === 'warn' && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
      {meta.icon === 'error' && <XCircle className="w-3.5 h-3.5 shrink-0" />}
      {meta.icon === 'muted' && <Info className="w-3.5 h-3.5 shrink-0" />}
      <span>{customLabel ?? meta.label}</span>
    </span>
  );
}

// =============================================================================
// USAGE METER (Tabular numerals, clean progress track)
// =============================================================================

export function UsageMeter({
  label,
  currentLabel,
  limitLabel,
  pct,
}: {
  label: string;
  currentLabel: string;
  limitLabel: string;
  pct: number;
}) {
  const clamped = Math.min(100, Math.max(0, Math.round(pct)));
  const barColor =
    clamped >= 90
      ? 'bg-red-600'
      : clamped >= 75
      ? 'bg-amber-500'
      : 'bg-[var(--color-brand)]';

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-medium text-slate-700">{label}</span>
        <span className="font-mono tabular-nums text-slate-600">
          {currentLabel} / {limitLabel}
        </span>
      </div>
      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

// =============================================================================
// MODAL / MOBILE-FRIENDLY BOTTOM SHEET
// =============================================================================

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'max-w-lg',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: ReactNode;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidth} bg-white rounded-t-2xl sm:rounded-xl border border-slate-200 shadow-xl max-h-[92vh] flex flex-col overflow-hidden`}
      >
        <div className="sm:hidden w-10 h-1.5 bg-slate-200 rounded-full mx-auto mt-2.5" />
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-200">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}

// =============================================================================
// EMPTY STATE & LOADING SKELETON
// =============================================================================

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 bg-white border border-slate-200 rounded-xl">
      <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center mb-3.5">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <p className="text-sm text-slate-500 max-w-md mt-1 leading-relaxed">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
  return <div className={`animate-pulse bg-slate-200/80 rounded-md ${className}`} />;
}

// =============================================================================
// TOAST NOTIFICATIONS
// =============================================================================

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: 'success' | 'error' | 'info' | 'warning';
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div
      className="fixed bottom-20 sm:bottom-5 right-4 left-4 sm:left-auto z-50 flex flex-col gap-2 sm:w-96 pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto flex items-start gap-3 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg border border-slate-800"
        >
          <span className="mt-0.5 shrink-0">
            {t.tone === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
            {t.tone === 'error' && <AlertCircle className="w-4 h-4 text-red-400" />}
            {t.tone === 'warning' && <AlertTriangle className="w-4 h-4 text-amber-400" />}
            {t.tone === 'info' && <Info className="w-4 h-4 text-sky-400" />}
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium leading-snug">{t.title}</p>
            {t.description && (
              <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">{t.description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-white p-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

// =============================================================================
// REACT ERROR BOUNDARY (Surfaces structured Firestore / runtime errors safely)
// =============================================================================

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string };
        if (parsed?.error) {
          friendly = `Database access issue (${parsed.operationType || 'read'}): ${parsed.error}`;
        }
      } catch {
        // plain string error
      }

      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#F8FAFC]">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 text-center space-y-4">
            <div className="w-11 h-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-semibold text-slate-900">Something interrupted DingDong</h2>
            <p className="text-sm text-slate-600 break-words">{friendly}</p>
            <Button
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
            >
              Reload DingDong
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
