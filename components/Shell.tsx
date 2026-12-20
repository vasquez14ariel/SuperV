'use client';
import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Activity, Bell, CalendarClock, ChevronDown, LayoutDashboard, LogOut, Menu, Moon, Package, ScrollText, Settings, ShieldCheck, Sun, Target, Ticket, UserCheck, UserMinus, Users, WifiOff, X, FileText, SearchCheck, RefreshCw, Cloud } from 'lucide-react';
import { useStore } from '@/lib/store';
import { usePwa } from '@/lib/pwa';
import { ROLES, roleLabel } from '@/lib/types';
import { cn } from '@/lib/utils';
import { fmtDateTime } from '@/lib/utils';
import { useTheme } from '@/components/Theme';
import { InstallButton } from '@/components/InstallButton';
import { signOutCloud } from '@/components/AuthGate';
import { Badge, Button, Skeleton } from '@/components/ui';

const PRIMARY = [
  { href: '/dashboard/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/tickets/', label: 'Tickets', icon: Ticket },
  { href: '/assets/', label: 'Assets', icon: Package },
  { href: '/rca/', label: 'RCA', icon: SearchCheck },
  { href: '/vendors/', label: 'Vendors', icon: Users },
  { href: '/reports/', label: 'Reports', icon: FileText },
  { href: '/settings/', label: 'Settings', icon: Settings },
];
const MORE = [
  { href: '/maintenance/', label: 'Preventive Maintenance', icon: CalendarClock },
  { href: '/onboarding/', label: 'Onboarding', icon: UserCheck },
  { href: '/offboarding/', label: 'Offboarding', icon: UserMinus },
  { href: '/roadmap/', label: '30-60-90 Plan', icon: Target },
  { href: '/activity/', label: 'Activity & Audit', icon: ScrollText },
];

function useOutside<T extends HTMLElement>(close: () => void) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); };
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, [close]);
  return ref;
}

const sevTone = { critical: 'danger', warning: 'warning', info: 'info' } as const;

function Bell_() {
  const { notices, unread, markAllRead, markRead } = useStore();
  const [open, setOpen] = useState(false);
  const ref = useOutside<HTMLDivElement>(() => setOpen(false));
  return (
    <div className="relative" ref={ref}>
      <Button variant="ghost" size="icon" onClick={() => setOpen((o) => !o)} aria-label={`Notifications, ${unread} unread`} aria-expanded={open} className="relative">
        <Bell className="h-5 w-5" />
        {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">{unread > 99 ? '99+' : unread}</span>}
      </Button>
      {open && (
        <div className="glass animate-fadeUp absolute right-0 z-50 mt-2 w-[min(92vw,380px)] overflow-hidden !bg-card/95 shadow-2xl">
          <div className="flex items-center justify-between border-b border-fg/10 px-4 py-3"><b>Notification Center</b><button className="text-xs text-accent hover:underline" onClick={markAllRead}>Mark all read</button></div>
          <ul className="max-h-[60vh] overflow-y-auto">
            {notices.slice(0, 8).map((n) => (
              <li key={n.id}><button onClick={() => markRead(n.id)} className={cn('flex w-full gap-3 border-b border-fg/5 px-4 py-3 text-left hover:bg-fg/5', n.read && 'opacity-55')}>
                <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.severity === 'critical' ? 'bg-danger' : n.severity === 'warning' ? 'bg-warning' : 'bg-primary')} />
                <span className="min-w-0"><span className="block text-sm font-semibold">{n.title}</span><span className="block truncate text-xs text-muted">{n.detail}</span>{n.ts && <span className="text-[10px] text-muted">{fmtDateTime(n.ts)}</span>}</span>
              </button></li>
            ))}
            {!notices.length && <li className="px-4 py-8 text-center text-sm text-muted">You are all caught up.</li>}
          </ul>
          <Link href="/notifications/" onClick={() => setOpen(false)} className="block bg-fg/5 px-4 py-2.5 text-center text-sm font-semibold text-accent hover:bg-fg/10">View all notifications</Link>
        </div>
      )}
    </div>
  );
}

function Profile() {
  const { session, switchRole, cloud, db } = useStore();
  const [open, setOpen] = useState(false);
  const ref = useOutside<HTMLDivElement>(() => setOpen(false));
  const initials = (session.name || '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="User menu" className="flex items-center gap-2 rounded-xl border border-fg/10 bg-fg/5 py-1 pl-1 pr-2 hover:border-primary/50">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-primary to-accent text-xs font-bold text-white">{initials}</span>
        <span className="hidden text-left leading-tight lg:block"><span className="block text-xs font-semibold">{session.name}</span><span className="block text-[10px] text-muted">{roleLabel(session.role)}</span></span>
        <ChevronDown className="hidden h-4 w-4 text-muted lg:block" />
      </button>
      {open && (
        <div className="glass animate-fadeUp absolute right-0 z-50 mt-2 w-72 !bg-card/95 p-4 shadow-2xl">
          <div className="mb-3"><div className="font-semibold">{session.name}</div><div className="text-xs text-muted">{session.email || org(db)}</div><Badge tone="info" className="mt-2">{roleLabel(session.role)}</Badge></div>
          {!cloud ? (
            <div className="mb-3 border-t border-fg/10 pt-3">
              <label htmlFor="role-switch" className="mb-1 block text-xs font-semibold text-muted">Demo mode: act as role</label>
              <select id="role-switch" className="field" value={session.role} onChange={(e) => { switchRole(e.target.value as any); }}>
                {ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
              <p className="mt-1.5 text-[11px] text-muted">Demo mode has no server, so roles are a simulation. Connect Supabase for enforced access control.</p>
            </div>
          ) : <Button variant="outline" size="sm" className="w-full" onClick={signOutCloud}><LogOut className="h-4 w-4" /> Sign out</Button>}
        </div>
      )}
    </div>
  );
}
const org = (_: any) => 'Local profile (this device)';

function SyncPill() {
  const { cloud, sync, online } = useStore();
  if (!cloud) return null;
  return (
    <span className="hidden items-center gap-1 text-[11px] text-muted xl:inline-flex" title={sync.error || 'Cloud sync status'}>
      {sync.syncing ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Cloud className={cn('h-3.5 w-3.5', sync.error ? 'text-danger' : online ? 'text-success' : 'text-warning')} />}
      {sync.pending ? `${sync.pending} pending` : 'Synced'}
    </span>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname() || '/';
  const { ready } = useStore();
  const pwa = usePwa();
  const { theme, toggle } = useTheme();
  const [drawer, setDrawer] = useState(false);
  const [more, setMore] = useState(false);
  const moreRef = useOutside<HTMLDivElement>(() => setMore(false));
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => { setDrawer(false); setMore(false); window.scrollTo?.({ top: 0 }); }, [path]);
  useEffect(() => { const f = () => setScrolled(window.scrollY > 8); f(); window.addEventListener('scroll', f, { passive: true }); return () => window.removeEventListener('scroll', f); }, []);
  const active = (h: string) => (h === '/' ? path === '/' : path.startsWith(h.slice(0, -1)));

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-white">Skip to content</a>
      {pwa.updateReady && (
        <div className="no-print flex items-center justify-center gap-3 bg-primary px-4 py-2 text-sm font-medium text-white" role="alert">
          A new version is ready. <button className="rounded-md bg-white/20 px-3 py-0.5 font-bold hover:bg-white/30" onClick={pwa.applyUpdate}>Update now</button>
        </div>
      )}
      {!pwa.online && <div className="no-print flex items-center justify-center gap-2 bg-warning/90 px-4 py-1.5 text-center text-xs font-semibold text-black" role="status"><WifiOff className="h-4 w-4" /> Offline mode: everything is saved on this device{' '}and syncs when you reconnect.</div>}

      <nav aria-label="Primary" className={cn('no-print sticky top-0 z-40 border-b transition-colors', scrolled ? 'border-fg/10 bg-bg/70 shadow-lg backdrop-blur-xl' : 'border-transparent bg-bg/30 backdrop-blur-md')}>
        <div className="mx-auto flex h-16 max-w-[1500px] items-center gap-3 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="IT Command Center home">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-primary to-cyan-400 text-white shadow-glow"><ShieldCheck className="h-5 w-5" /></span>
            <span className="hidden leading-tight sm:block"><span className="block text-sm font-bold">IT Command Center</span><span className="block text-[10px] uppercase tracking-widest text-muted">Supervisor Suite</span></span>
          </Link>
          <div className="ml-4 hidden items-center gap-0.5 lg:flex">
            {PRIMARY.map((l) => (
              <Link key={l.href} href={l.href} aria-current={active(l.href) ? 'page' : undefined} className={cn('rounded-lg px-3 py-2 text-sm font-medium transition', active(l.href) ? 'bg-primary/15 text-accent' : 'text-muted hover:bg-fg/5 hover:text-fg')}>{l.label}</Link>
            ))}
            <div className="relative" ref={moreRef}>
              <button onClick={() => setMore((o) => !o)} aria-expanded={more} className={cn('flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium transition', MORE.some((m) => active(m.href)) ? 'bg-primary/15 text-accent' : 'text-muted hover:bg-fg/5 hover:text-fg')}>More <ChevronDown className="h-4 w-4" /></button>
              {more && (
                <div className="glass animate-fadeUp absolute left-0 mt-2 w-60 !bg-card/95 p-1.5 shadow-2xl">
                  {MORE.map((l) => <Link key={l.href} href={l.href} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted hover:bg-fg/5 hover:text-fg"><l.icon className="h-4 w-4 text-accent" />{l.label}</Link>)}
                </div>
              )}
            </div>
          </div>
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <SyncPill />
            <InstallButton className="hidden sm:inline-flex" />
            <Button variant="ghost" size="icon" onClick={toggle} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>{theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}</Button>
            <Bell_ />
            <Profile />
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setDrawer(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></Button>
          </div>
        </div>
      </nav>

      {drawer && (
        <div className="no-print fixed inset-0 z-[80] lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setDrawer(false)} />
          <div className="glass animate-fadeUp absolute right-0 top-0 h-full w-[min(86vw,320px)] !rounded-none overflow-y-auto p-4">
            <div className="mb-3 flex items-center justify-between"><b>Menu</b><Button variant="ghost" size="icon" onClick={() => setDrawer(false)} aria-label="Close menu"><X className="h-5 w-5" /></Button></div>
            <div className="space-y-1">
              {[{ href: '/', label: 'Home', icon: Activity }, ...PRIMARY, ...MORE].map((l) => (
                <Link key={l.href} href={l.href} aria-current={active(l.href) ? 'page' : undefined} className={cn('flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium', active(l.href) ? 'bg-primary/15 text-accent' : 'text-muted hover:bg-fg/5')}><l.icon className="h-5 w-5" />{l.label}</Link>
              ))}
            </div>
            <div className="mt-4"><InstallButton className="w-full" /></div>
          </div>
        </div>
      )}

      <main id="main" className="min-h-[70vh]">
        {ready ? children : (
          <div className="mx-auto max-w-[1500px] space-y-4 px-4 py-10 sm:px-6"><Skeleton className="h-10 w-72" /><div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-32" />)}</div><Skeleton className="h-72" /></div>
        )}
      </main>

      <footer className="no-print border-t border-fg/10 py-6 text-center text-xs text-muted">
        Ultimate IT Supervisor Command Center · Offline-first PWA · Data stays on this device unless Supabase sync is enabled
      </footer>
    </>
  );
}
