'use client';
import React from 'react';
import Link from 'next/link';
import { AlertOctagon, ArrowDownRight, ArrowUpRight, CheckCircle2, Clock3, Layers, Minus, Package, ShieldCheck, Smile, Ticket, Truck, Wrench } from 'lucide-react';
import { useStore } from '@/lib/store';
import { CountUp } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { KpiPoint } from '@/lib/types';

type K = ReturnType<typeof import('@/lib/metrics').computeKpis>;
interface Def { label: string; icon: any; href: string; get: (k: K) => number; dec?: number; suffix?: string; prev?: (h: KpiPoint) => number; good: 'up' | 'down'; hint?: string; unit?: string }

export const KPI_DEFS: Record<string, Def> = {
  sla: { label: 'SLA Compliance', icon: ShieldCheck, href: '/tickets/', get: (k) => k.sla, dec: 1, suffix: '%', prev: (h) => h.sla, good: 'up', hint: 'Target 95%' },
  open: { label: 'Open Tickets', icon: Ticket, href: '/tickets/', get: (k) => k.open, prev: (h) => h.openTickets, good: 'down', hint: 'Active workload' },
  closed: { label: 'Closed Tickets', icon: CheckCircle2, href: '/tickets/', get: (k) => k.closed, good: 'up', hint: 'Resolved + closed' },
  backlog: { label: 'Ticket Backlog', icon: Layers, href: '/tickets/', get: (k) => k.backlog, good: 'down', hint: 'Open more than 7 days' },
  resolution: { label: 'Avg Resolution Time', icon: Clock3, href: '/reports/', get: (k) => k.resolution, dec: 1, suffix: ' h', prev: (h) => h.resolutionHrs, good: 'down', hint: 'Open to close' },
  csat: { label: 'Customer Satisfaction', icon: Smile, href: '/reports/', get: (k) => k.csat, dec: 2, suffix: ' / 5', prev: (h) => h.csat, good: 'up', hint: 'CSAT score' },
  accuracy: { label: 'Asset Accuracy', icon: Package, href: '/assets/', get: (k) => k.accuracy, dec: 1, suffix: '%', prev: (h) => h.assetAccuracy, good: 'up', hint: 'Verified records' },
  vendorSla: { label: 'Vendor SLA', icon: Truck, href: '/vendors/', get: (k) => k.vendorSla, dec: 1, suffix: '%', prev: (h) => h.vendorSla, good: 'up', hint: 'Active vendors' },
  pm: { label: 'Preventive Maintenance', icon: Wrench, href: '/maintenance/', get: (k) => k.pm, dec: 1, suffix: '%', prev: (h) => h.pm, good: 'up', hint: 'Completion rate' },
  critical: { label: 'Critical Incidents', icon: AlertOctagon, href: '/tickets/', get: (k) => k.critical, good: 'down', hint: 'Open, priority Critical' },
};

export function KpiGrid({ keys, className }: { keys: string[]; className?: string }) {
  const { kpis, db } = useStore();
  const prevPoint = db.kpiHistory.length > 1 ? db.kpiHistory[db.kpiHistory.length - 2] : undefined;
  return (
    <div className={cn('grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-5', className)}>
      {keys.map((key, i) => {
        const d = KPI_DEFS[key]; const v = d.get(kpis); const p = d.prev && prevPoint ? d.prev(prevPoint) : undefined;
        const delta = p != null ? Math.round((v - p) * 100) / 100 : null;
        const better = delta == null || delta === 0 ? null : (delta > 0) === (d.good === 'up');
        const Icon = d.icon;
        return (
          <Link key={key} href={d.href} style={{ animationDelay: `${i * 50}ms` }} className="glass glass-hover animate-fadeUp group relative block overflow-hidden p-4 sm:p-5" aria-label={`${d.label}: ${v.toFixed(d.dec || 0)}${d.suffix || ''}`}>
            <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-primary/20 blur-2xl transition group-hover:bg-primary/35" />
            <div className="relative flex items-start justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase leading-tight tracking-wider text-muted">{d.label}</span>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-primary/30 bg-primary/15 text-accent"><Icon className="h-[18px] w-[18px]" aria-hidden /></span>
            </div>
            <div className="relative mt-3 text-2xl font-bold tracking-tight sm:text-3xl"><CountUp value={v} decimals={d.dec} suffix={d.suffix} /></div>
            <div className="relative mt-2 flex items-center gap-2 text-xs">
              {delta == null ? <span className="text-muted">{d.hint}</span> : (
                <span className={cn('inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold', better == null ? 'bg-fg/10 text-muted' : better ? 'bg-success/15 text-success' : 'bg-danger/15 text-danger')}>
                  {delta > 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : delta < 0 ? <ArrowDownRight className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}{Math.abs(delta)}
                </span>
              )}
              {delta != null && <span className="truncate text-muted">vs last month</span>}
            </div>
          </Link>
        );
      })}
    </div>
  );
}
