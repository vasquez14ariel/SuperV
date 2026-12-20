'use client';
import React from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card } from '@/components/ui';
import { useTheme } from '@/components/Theme';
import { cn } from '@/lib/utils';

export const PALETTE = ['#3B82F6', '#22D3EE', '#10B981', '#F59E0B', '#EF4444', '#A78BFA', '#F472B6', '#94A3B8'];
export const COLORS = { blue: '#3B82F6', cyan: '#22D3EE', green: '#10B981', amber: '#F59E0B', red: '#EF4444', violet: '#A78BFA' };

function useChartTheme() {
  const { theme } = useTheme();
  const light = theme === 'light';
  return {
    text: light ? '#475569' : '#94A3B8', grid: light ? 'rgba(15,23,42,.10)' : 'rgba(148,163,184,.14)',
    tooltip: { background: 'rgb(var(--card))', border: '1px solid rgb(var(--primary) / .5)', borderRadius: 12, color: 'rgb(var(--fg))', fontSize: 12, boxShadow: '0 8px 30px rgba(0,0,0,.35)' } as React.CSSProperties,
  };
}

export function ChartCard({ title, subtitle, children, className, height = 280, right }: { title: string; subtitle?: string; children: React.ReactNode; className?: string; height?: number; right?: React.ReactNode }) {
  return (
    <Card className={cn('p-5', className)}>
      <div className="mb-3 flex items-start justify-between gap-3"><div><h3 className="font-semibold">{title}</h3>{subtitle && <p className="text-xs text-muted">{subtitle}</p>}</div>{right}</div>
      <div style={{ height }} role="img" aria-label={title}>{children}</div>
    </Card>
  );
}
const NoData = () => <div className="grid h-full place-items-center text-sm text-muted">No data yet</div>;

export interface Series { key: string; name: string; color?: string }

/** Neon line chart (KPI trends, incident trends). */
export function Lines({ data, xKey, series, domain, unit }: { data: any[]; xKey: string; series: Series[]; domain?: [number | string, number | string]; unit?: string }) {
  const t = useChartTheme();
  if (!data.length) return <NoData />;
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <LineChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
        <CartesianGrid stroke={t.grid} vertical={false} />
        <XAxis dataKey={xKey} tick={{ fill: t.text, fontSize: 11 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: t.text, fontSize: 11 }} axisLine={false} tickLine={false} domain={domain || ['auto', 'auto']} unit={unit} />
        <Tooltip contentStyle={t.tooltip} cursor={{ stroke: 'rgba(96,165,250,.4)' }} />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12, color: t.text }} />}
        {series.map((s, i) => <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color || PALETTE[i]} strokeWidth={2.5} dot={false} activeDot={{ r: 5 }} style={{ filter: `drop-shadow(0 0 6px ${(s.color || PALETTE[i])}88)` }} />)}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function Areas({ data, xKey, series }: { data: any[]; xKey: string; series: Series[] }) {
  const t = useChartTheme();
  if (!data.length) return <NoData />;
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <AreaChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
        <defs>{series.map((s, i) => <linearGradient key={s.key} id={`g-${s.key}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={s.color || PALETTE[i]} stopOpacity={0.45} /><stop offset="100%" stopColor={s.color || PALETTE[i]} stopOpacity={0} /></linearGradient>)}</defs>
        <CartesianGrid stroke={t.grid} vertical={false} />
        <XAxis dataKey={xKey} tick={{ fill: t.text, fontSize: 11 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: t.text, fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip contentStyle={t.tooltip} />
        <Legend wrapperStyle={{ fontSize: 12, color: t.text }} />
        {series.map((s, i) => <Area key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color || PALETTE[i]} strokeWidth={2.5} fill={`url(#g-${s.key})`} />)}
      </AreaChart>
    </ResponsiveContainer>
  );
}

/** Vertical or horizontal bar chart; `colorByPoint` colours each bar from the palette. */
export function Bars({ data, xKey, series, horizontal, stacked, colorByPoint, colors, target, unit, domain }: { data: any[]; xKey: string; series: Series[]; horizontal?: boolean; stacked?: boolean; colorByPoint?: boolean; colors?: string[]; target?: number; unit?: string; domain?: [number | string, number | string] }) {
  const t = useChartTheme();
  if (!data.length) return <NoData />;
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 8, right: 16, left: horizontal ? 24 : -12, bottom: 0 }}>
        <CartesianGrid stroke={t.grid} horizontal={!horizontal} vertical={!!horizontal} />
        {horizontal ? <XAxis type="number" tick={{ fill: t.text, fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} domain={domain} unit={unit} /> : <XAxis dataKey={xKey} tick={{ fill: t.text, fontSize: 11 }} axisLine={false} tickLine={false} interval={0} />}
        {horizontal ? <YAxis type="category" dataKey={xKey} width={130} tick={{ fill: t.text, fontSize: 11 }} axisLine={false} tickLine={false} /> : <YAxis tick={{ fill: t.text, fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} domain={domain} unit={unit} />}
        <Tooltip contentStyle={t.tooltip} cursor={{ fill: 'rgba(96,165,250,.08)' }} />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12, color: t.text }} />}
        {target != null && !horizontal && <ReferenceLine y={target} stroke="#10B981" strokeDasharray="5 4" label={{ value: `Target ${target}`, fill: '#10B981', fontSize: 11, position: 'insideTopRight' }} />}
        {series.map((s, i) => (
          <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color || PALETTE[i]} stackId={stacked ? 'a' : undefined} radius={stacked ? 0 : [6, 6, 0, 0]} maxBarSize={44}>
            {colorByPoint && data.map((_, j) => <Cell key={j} fill={(colors || PALETTE)[j % (colors || PALETTE).length]} />)}
          </Bar>
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function Donut({ data, colors, center }: { data: { name: string; value: number }[]; colors?: Record<string, string>; center?: string }) {
  const t = useChartTheme();
  const total = data.reduce((s, d) => s + d.value, 0);
  if (!total) return <NoData />;
  return (
    <div className="relative h-full">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="56%" outerRadius="82%" paddingAngle={2} stroke="none">
            {data.map((d, i) => <Cell key={d.name} fill={colors?.[d.name] || PALETTE[i % PALETTE.length]} />)}
          </Pie>
          <Tooltip contentStyle={t.tooltip} />
          <Legend verticalAlign="bottom" wrapperStyle={{ fontSize: 12, color: t.text }} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-x-0 top-[34%] text-center"><div className="text-2xl font-bold">{total}</div><div className="text-[11px] text-muted">{center || 'total'}</div></div>
    </div>
  );
}

export const PRIORITY_COLORS = { Critical: '#EF4444', High: '#F59E0B', Medium: '#3B82F6', Low: '#94A3B8' };
export const STATUS_COLORS: Record<string, string> = { Available: '#10B981', Assigned: '#3B82F6', 'Under Repair': '#F59E0B', Retired: '#94A3B8', Lost: '#EF4444' };
