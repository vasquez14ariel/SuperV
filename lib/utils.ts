import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...i: ClassValue[]) => twMerge(clsx(i));

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function localDateTime(d: Date) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export const localDate = (d: Date) => localDateTime(d).slice(0, 10);
export const todayStr = () => localDate(new Date());

export const fmtDate = (s?: string) =>
  s ? new Date(s).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—';
export const fmtDateTime = (s?: string) =>
  s ? new Date(s).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
export const daysFromNow = (s: string) => Math.round((new Date(s).getTime() - Date.now()) / 86400000);
export const hoursBetween = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / 3600000;

export function downloadFile(name: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** CSV with quote escaping and spreadsheet formula-injection protection. */
export function toCSV(rows: Record<string, any>[], cols: { key: string; label: string }[]) {
  const esc = (v: any) => {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return [cols.map((c) => esc(c.label)).join(','), ...rows.map((r) => cols.map((c) => esc(r[c.key])).join(','))].join('\r\n');
}

export const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0);

/** Local date string `n` days from today (negative for the past). */
export const addDaysStr = (n: number) => localDate(new Date(Date.now() + n * 86400000));
/** Local date (YYYY-MM-DD) of an ISO timestamp or plain date string. */
export const dayOf = (s?: string) => (!s ? '' : s.length <= 10 ? s : localDate(new Date(s)));
