'use client';
import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';
import { Loader2, X } from 'lucide-react';

/* ---------- tones ---------- */
export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'purple';
const TONE: Record<Tone, string> = {
  neutral: 'bg-fg/10 text-muted border-fg/15',
  info: 'bg-primary/15 text-accent border-primary/30',
  success: 'bg-success/15 text-success border-success/30',
  warning: 'bg-warning/15 text-warning border-warning/30',
  danger: 'bg-danger/15 text-danger border-danger/30',
  purple: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
};
export const priorityTone = (p: string): Tone => ({ Critical: 'danger', High: 'warning', Medium: 'info', Low: 'neutral' } as any)[p] || 'neutral';
export const statusTone = (s: string): Tone =>
  (({ Open: 'info', 'In Progress': 'purple', Pending: 'warning', Resolved: 'success', Closed: 'neutral', Available: 'success', Assigned: 'info', 'Under Repair': 'warning', Retired: 'neutral', Lost: 'danger',
    Active: 'success', 'Under Review': 'warning', Inactive: 'neutral', Scheduled: 'info', Completed: 'success', Overdue: 'danger', 'In Review': 'purple' }) as any)[s] || 'neutral';

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold', TONE[tone], className)}>{children}</span>;
}

/* ---------- layout primitives ---------- */
export const Card = ({ className, hover, children, ...p }: React.HTMLAttributes<HTMLDivElement> & { hover?: boolean }) => (
  <div className={cn('glass', hover && 'glass-hover', className)} {...p}>{children}</div>
);

export function Page({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('mx-auto w-full max-w-[1500px] px-4 py-8 sm:px-6 lg:px-8', className)}>{children}</div>;
}

export function PageHeader({ eyebrow, title, subtitle, icon: Icon, actions }: { eyebrow?: string; title: string; subtitle?: string; icon?: any; actions?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="flex items-start gap-4">
        {Icon && <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-primary/30 bg-primary/15 text-accent shadow-glow"><Icon className="h-6 w-6" aria-hidden /></div>}
        <div>
          {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
          {subtitle && <p className="mt-1 max-w-3xl text-sm text-muted">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function SectionTitle({ eyebrow, title, subtitle, action }: { eyebrow?: string; title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>{eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}<h2 className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h2>{subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}</div>
      {action}
    </div>
  );
}

/* ---------- buttons & fields ---------- */
type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'outline' | 'ghost' | 'danger' | 'success'; size?: 'md' | 'sm' | 'icon'; loading?: boolean };
export const Button = React.forwardRef<HTMLButtonElement, BtnProps>(({ variant = 'outline', size = 'md', loading, className, children, disabled, ...p }, ref) => (
  <button ref={ref} type="button" disabled={disabled || loading} className={cn('btn', `btn-${variant}`, size === 'sm' && 'btn-sm', size === 'icon' && 'btn-icon', className)} {...p}>
    {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}{children}
  </button>
));
Button.displayName = 'Button';

export function Field({ label, error, hint, children, className, required }: { label: string; error?: string; hint?: string; children: (id: string, invalid: boolean) => React.ReactNode; className?: string; required?: boolean }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-xs font-semibold text-muted">{label}{required && <span className="text-danger"> *</span>}</label>
      {children(id, !!error)}
      {hint && !error && <p className="mt-1 text-[11px] text-muted">{hint}</p>}
      {error && <p className="mt-1 text-[11px] text-danger" role="alert">{error}</p>}
    </div>
  );
}

/* ---------- modal ---------- */
export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md' }: { open: boolean; onClose: () => void; title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  const ref = useRef<HTMLDivElement>(null);
  const tid = useId();
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    setPortalTarget(document.body);
  }, []);

  useEffect(() => {
    if (!open || !portalTarget) return;

    const prev = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    const getFocusableElements = () =>
      Array.from(
        ref.current?.querySelectorAll<HTMLElement>(
          'a[href],button:not(:disabled),input:not(:disabled):not([type="hidden"]),select:not(:disabled),textarea:not(:disabled),[contenteditable="true"],[tabindex]:not([tabindex="-1"])'
        ) ?? []
      ).filter((element) => element.getAttribute('aria-hidden') !== 'true' && element.getClientRects().length > 0);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab' && ref.current) {
        const elements = getFocusableElements();

        if (!elements.length) return;

        const first = elements[0];
        const last = elements[elements.length - 1];

        if (e.shiftKey && (document.activeElement === first || !ref.current.contains(document.activeElement))) {
          e.preventDefault();
          last.focus({ preventScroll: true });
        } else if (!e.shiftKey && (document.activeElement === last || !ref.current.contains(document.activeElement))) {
          e.preventDefault();
          first.focus({ preventScroll: true });
        }
      }
    };

    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';

    const timer = window.setTimeout(() => {
      const focusable = getFocusableElements();
      const target = focusable.find((element) => element.matches('input:not([type="hidden"]),select,textarea')) ?? focusable[0];

      (target ?? ref.current)?.focus({ preventScroll: true });
    }, 30);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      prev?.focus?.({ preventScroll: true });
    };
  }, [open, portalTarget]);
  if (!open || !portalTarget) return null;
  const w = { sm: 'max-w-md', md: 'max-w-2xl', lg: 'max-w-4xl', xl: 'max-w-6xl' }[size];
  return createPortal(
    <div className="no-print fixed inset-0 z-[90] flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={tid} tabIndex={-1} className={cn('glass animate-fadeUp flex max-h-[calc(100vh-1rem)] min-h-0 w-full flex-col !rounded-b-none sm:max-h-[calc(100vh-2rem)] sm:!rounded-b-2xl supports-[height:100dvh]:max-h-[calc(100dvh-1rem)] sm:supports-[height:100dvh]:max-h-[calc(100dvh-2rem)]', w)}>
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-fg/10 px-5 py-4">
          <div><h2 id={tid} className="text-lg font-bold">{title}</h2>{subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}</div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close dialog"><X className="h-5 w-5" /></Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {footer && <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-fg/10 px-5 py-3">{footer}</div>}
      </div>
    </div>,
    portalTarget
  );
}

export function Confirm({ open, onClose, onConfirm, title, message, confirmLabel = 'Confirm', danger }: { open: boolean; onClose: () => void; onConfirm: () => void; title: string; message: React.ReactNode; confirmLabel?: string; danger?: boolean }) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant={danger ? 'danger' : 'primary'} onClick={() => { onConfirm(); onClose(); }}>{confirmLabel}</Button></>}>
      <div className="text-sm text-muted">{message}</div>
    </Modal>
  );
}

/* ---------- feedback ---------- */
export const Skeleton = ({ className }: { className?: string }) => <div className={cn('skeleton', className)} aria-hidden />;

export function Progress({ value, tone = 'info', className, label }: { value: number; tone?: 'info' | 'success' | 'warning' | 'danger'; className?: string; label?: string }) {
  const c = { info: 'bg-gradient-to-r from-primary to-accent', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger' }[tone];
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-fg/10', className)} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className={cn('h-full rounded-full transition-all duration-700', c)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Empty({ title, children, icon: Icon }: { title: string; children?: React.ReactNode; icon?: any }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      {Icon && <Icon className="h-10 w-10 text-muted/60" aria-hidden />}
      <div className="font-semibold">{title}</div>{children && <div className="max-w-md text-sm text-muted">{children}</div>}
    </div>
  );
}

export function CountUp({ value, decimals = 0, suffix = '', prefix = '' }: { value: number; decimals?: number; suffix?: string; prefix?: string }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setV(value); return; }
    let raf = 0; const t0 = performance.now(); const dur = 900;
    const tick = (t: number) => { const p = Math.min(1, (t - t0) / dur); setV(value * (1 - Math.pow(1 - p, 3))); if (p < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className="tabular-nums">{prefix}{v.toFixed(decimals)}{suffix}</span>;
}

export function StatTile({ label, value, tone = 'info', hint, icon: Icon }: { label: string; value: React.ReactNode; tone?: Tone; hint?: string; icon?: any }) {
  const c = { neutral: 'text-fg', info: 'text-accent', success: 'text-success', warning: 'text-warning', danger: 'text-danger', purple: 'text-purple-400' }[tone];
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-muted">{label}{Icon && <Icon className="h-4 w-4" aria-hidden />}</div>
      <div className={cn('mt-1 text-2xl font-bold', c)}>{value}</div>
      {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
    </Card>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; count?: number; disabled?: boolean }[]; value: T; onChange: (t: T) => void }) {
  return (
    <div role="tablist" className="no-print inline-flex max-w-full gap-1 overflow-x-auto rounded-xl border border-fg/10 bg-fg/5 p-1">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} disabled={t.disabled} onClick={() => onChange(t.id)}
          className={cn('whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition', value === t.id ? 'bg-primary text-white shadow' : 'text-muted hover:text-fg', t.disabled && 'opacity-40')}>
          {t.label}{t.count != null && <span className="ml-1.5 text-xs opacity-80">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
