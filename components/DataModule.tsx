'use client';
/**
 * Generic, permission-aware CRUD module (search, filter, sort, paginate, CSV export, add/edit/delete, detail view).
 * Each business module (tickets, assets, vendors, RCA, maintenance) is just configuration on top of this.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Pencil, Plus, Search, SearchX, Trash2 } from 'lucide-react';
import { useStore } from '@/lib/store';
import type { Collection, DB } from '@/lib/types';
import { downloadFile, fmtDate, fmtDateTime, localDateTime, toCSV, todayStr, cn } from '@/lib/utils';
import { Button, Card, Confirm, Empty, Field, Modal } from '@/components/ui';

export interface FieldDef {
  key: string; label: string; type?: 'text' | 'textarea' | 'number' | 'date' | 'datetime' | 'select' | 'email' | 'tel';
  options?: readonly string[] | ((db: DB) => string[]); required?: boolean; full?: boolean; group?: string; placeholder?: string; step?: number; min?: number; hint?: string; noDetail?: boolean;
}
export interface ColDef { key: string; label: string; render?: (r: any) => React.ReactNode; value?: (r: any) => any; hide?: 'sm' | 'md' | 'lg' | 'xl'; sortable?: boolean; className?: string }
export interface FilterDef { key: string; label: string; options: readonly string[]; value?: (r: any) => string }

interface Props {
  coll: Collection; singular: string; fields: FieldDef[]; columns: ColDef[]; filters?: FilterDef[]; search: string[];
  defaultSort: { key: string; dir: 'asc' | 'desc' }; blank: (db: DB) => any; exportName: string;
  validate?: (rec: any, orig: any | null) => Record<string, string> | null; beforeSave?: (rec: any, orig: any | null) => any;
  detail?: (r: any) => React.ReactNode; rowActions?: (r: any) => React.ReactNode; toolbarExtra?: React.ReactNode; pageSize?: number; emptyHint?: string;
}

const HIDE = { sm: 'hidden sm:table-cell', md: 'hidden md:table-cell', lg: 'hidden lg:table-cell', xl: 'hidden xl:table-cell' };
const isEmpty = (x: any) => x == null || x === '';
const cmp = (x: any, y: any) => (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' }));

export function fmtField(f: FieldDef, v: any) {
  if (isEmpty(v)) return '—';
  if (f.type === 'date') return fmtDate(v);
  if (f.type === 'datetime') return fmtDateTime(v);
  return String(v);
}

export function DataModule(p: Props) {
  const { db, can, create, update, remove, logAudit, toast } = useStore();
  const rows: any[] = db[p.coll] as any[];
  const [q, setQ] = useState('');
  const [flt, setFlt] = useState<Record<string, string>>({});
  const [sort, setSort] = useState(p.defaultSort);
  const [page, setPage] = useState(0);
  const [viewing, setViewing] = useState<any | null>(null);
  const [editing, setEditing] = useState<{ draft: any; orig: any | null } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [deleting, setDeleting] = useState<any | null>(null);
  const size = p.pageSize || 12;

  const val = (r: any, key: string) => { const c = p.columns.find((x) => x.key === key); return c?.value ? c.value(r) : r[key]; };
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    const out = rows.filter((r) => (!s || p.search.some((k) => String(r[k] ?? '').toLowerCase().includes(s))) && (p.filters || []).every((f) => !flt[f.key] || String(f.value ? f.value(r) : r[f.key]) === flt[f.key]));
    return out.sort((a, b) => {
      const x = val(a, sort.key), y = val(b, sort.key);
      if (isEmpty(x) && isEmpty(y)) return 0; if (isEmpty(x)) return 1; if (isEmpty(y)) return -1;
      return sort.dir === 'asc' ? cmp(x, y) : cmp(y, x);
    });
  }, [rows, q, flt, sort]); // eslint-disable-line
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  useEffect(() => { if (page >= pages) setPage(pages - 1); }, [pages, page]);
  const shown = filtered.slice(page * size, page * size + size);

  const canCreate = can('create', p.coll), canEdit = can('edit', p.coll), canDelete = can('delete', p.coll);

  const openNew = () => { setErrors({}); setEditing({ draft: p.blank(db), orig: null }); };
  const openEdit = (r: any) => { setErrors({}); setViewing(null); setEditing({ draft: { ...r }, orig: r }); };
  const set = (k: string, v: any) => setEditing((e) => (e ? { ...e, draft: { ...e.draft, [k]: v } } : e));

  const save = () => {
    if (!editing) return;
    const d = editing.draft; const errs: Record<string, string> = {};
    p.fields.forEach((f) => {
      const v = d[f.key];
      if (f.required && isEmpty(v)) errs[f.key] = 'Required';
      else if (f.type === 'email' && v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) errs[f.key] = 'Enter a valid email address';
      else if (f.type === 'number' && !isEmpty(v) && Number(v) < (f.min ?? 0)) errs[f.key] = `Must be at least ${f.min ?? 0}`;
    });
    Object.assign(errs, p.validate?.(d, editing.orig) || {});
    if (Object.keys(errs).length) { setErrors(errs); toast('Please fix the highlighted fields.', 'error'); return; }
    const rec = p.beforeSave ? p.beforeSave({ ...d }, editing.orig) : { ...d };
    if (editing.orig) { const { id, ...patch } = rec; if (update(p.coll, editing.orig.id, patch)) { toast(`${p.singular} updated.`, 'success'); setEditing(null); } }
    else { const { id, ...fresh } = rec; if (create(p.coll, fresh)) { toast(`${p.singular} created.`, 'success'); setEditing(null); } }
  };

  const exportCsv = () => {
    if (!can('export')) { toast('Your role cannot export data.', 'error'); return; }
    downloadFile(`${p.exportName}-${todayStr()}.csv`, '﻿' + toCSV(filtered, p.fields.map((f) => ({ key: f.key, label: f.label }))), 'text/csv;charset=utf-8');
    logAudit('export', p.coll, `Exported ${filtered.length} ${p.coll} record(s) to CSV`);
    toast(`Exported ${filtered.length} row(s).`, 'success');
  };

  const input = (f: FieldDef, id: string, invalid: boolean) => {
    const v = editing!.draft[f.key]; const common = { id, 'aria-invalid': invalid, className: 'field', placeholder: f.placeholder } as any;
    if (f.type === 'textarea') return <textarea {...common} className="field min-h-[88px] resize-y" value={v ?? ''} onChange={(e) => set(f.key, e.target.value)} />;
    if (f.type === 'select') {
      const opts = typeof f.options === 'function' ? f.options(db) : [...(f.options || [])];
      return <select {...common} value={v ?? ''} onChange={(e) => set(f.key, e.target.value)}>{(!f.required || isEmpty(v)) && <option value="">{f.required ? 'Select…' : '— none —'}</option>}{opts.map((o) => <option key={o} value={o}>{o}</option>)}{v && !opts.includes(v) && <option value={v}>{v}</option>}</select>;
    }
    if (f.type === 'datetime') return <input {...common} type="datetime-local" value={v ? localDateTime(new Date(v)) : ''} onChange={(e) => set(f.key, e.target.value ? new Date(e.target.value).toISOString() : '')} />;
    if (f.type === 'date') return <input {...common} type="date" value={v ?? ''} onChange={(e) => set(f.key, e.target.value)} />;
    if (f.type === 'number') return <input {...common} type="number" inputMode="decimal" step={f.step ?? 1} min={f.min ?? 0} value={v ?? ''} onChange={(e) => set(f.key, e.target.value === '' ? '' : Number(e.target.value))} />;
    return <input {...common} type={f.type || 'text'} value={v ?? ''} onChange={(e) => set(f.key, e.target.value)} autoComplete="off" />;
  };

  const cell = (c: ColDef, r: any) => (c.render ? c.render(r) : <span>{isEmpty(r[c.key]) ? '—' : String(r[c.key])}</span>);

  return (
    <section aria-label={`${p.singular} records`}>
      <div className="no-print mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <input type="search" className="field !pl-9" placeholder={`Search ${p.singular.toLowerCase()}s…`} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} aria-label="Search" />
        </div>
        {(p.filters || []).map((f) => (
          <select key={f.key} aria-label={f.label} className="field !w-auto" value={flt[f.key] || ''} onChange={(e) => { setFlt({ ...flt, [f.key]: e.target.value }); setPage(0); }}>
            <option value="">{f.label}: All</option>{f.options.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        ))}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {p.toolbarExtra}
          <Button onClick={exportCsv} disabled={!can('export')} title={can('export') ? 'Export filtered rows' : 'Not permitted for your role'}><Download className="h-4 w-4" /> Export CSV</Button>
          {canCreate && <Button variant="primary" onClick={openNew}><Plus className="h-4 w-4" /> New {p.singular}</Button>}
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse">
            <thead className="border-b border-fg/10 bg-fg/[0.03]">
              <tr>
                {p.columns.map((c) => {
                  const on = sort.key === c.key; const sortable = c.sortable !== false;
                  return (
                    <th key={c.key} scope="col" className={cn('th', c.hide && HIDE[c.hide])} aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                      {sortable ? <button className="inline-flex items-center gap-1 uppercase hover:text-fg" onClick={() => setSort({ key: c.key, dir: on && sort.dir === 'asc' ? 'desc' : 'asc' })}>{c.label}{on && (sort.dir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}</button> : c.label}
                    </th>
                  );
                })}
                <th className="th no-print text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="cursor-pointer border-b border-fg/5 transition hover:bg-primary/5" onClick={() => setViewing(r)}>
                  {p.columns.map((c) => <td key={c.key} className={cn('td', c.hide && HIDE[c.hide], c.className)}>{cell(c, r)}</td>)}
                  <td className="td no-print whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()}>
                    {p.rowActions?.(r)}
                    {canEdit && <Button variant="ghost" size="icon" onClick={() => openEdit(r)} aria-label="Edit"><Pencil className="h-4 w-4" /></Button>}
                    {canDelete && <Button variant="ghost" size="icon" onClick={() => setDeleting(r)} aria-label="Delete" className="hover:!text-danger"><Trash2 className="h-4 w-4" /></Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!shown.length && <Empty icon={SearchX} title="No records found">{rows.length ? 'Try clearing the search or filters.' : p.emptyHint || 'Nothing here yet.'}</Empty>}
        </div>
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-t border-fg/10 px-4 py-2.5 text-xs text-muted">
          <span>{filtered.length === rows.length ? `${rows.length} records` : `${filtered.length} of ${rows.length} records`}</span>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></Button>
            <span>Page {page + 1} / {pages}</span>
            <Button variant="ghost" size="icon" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>
      </Card>

      {/* detail */}
      <Modal open={!!viewing} onClose={() => setViewing(null)} size="lg" title={viewing ? String(p.columns[0].value ? p.columns[0].value(viewing) : viewing[p.columns[0].key]) : ''} subtitle={p.singular + ' details'}
        footer={viewing && <>
          {canDelete && <Button variant="ghost" className="mr-auto hover:!text-danger" onClick={() => { setDeleting(viewing); setViewing(null); }}><Trash2 className="h-4 w-4" /> Delete</Button>}
          {canEdit && <Button variant="primary" onClick={() => openEdit(viewing)}><Pencil className="h-4 w-4" /> Edit</Button>}
          <Button onClick={() => setViewing(null)}>Close</Button></>}>
        {viewing && (p.detail ? p.detail(viewing) : (
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {p.fields.filter((f) => !f.noDetail).map((f) => (
              <div key={f.key} className={cn((f.full || f.type === 'textarea') && 'sm:col-span-2')}><dt className="text-xs font-semibold text-muted">{f.label}</dt><dd className="mt-0.5 whitespace-pre-wrap text-sm">{fmtField(f, viewing[f.key])}</dd></div>
            ))}
          </dl>
        ))}
      </Modal>

      {/* form */}
      <Modal open={!!editing} onClose={() => setEditing(null)} size="lg" title={editing?.orig ? `Edit ${p.singular}` : `New ${p.singular}`}
        footer={<><Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button><Button variant="primary" onClick={save}>{editing?.orig ? 'Save changes' : `Create ${p.singular}`}</Button></>}>
        {editing && (
          <form onSubmit={(e) => { e.preventDefault(); save(); }} noValidate className="grid gap-4 sm:grid-cols-2">
            {p.fields.map((f, i) => (
              <React.Fragment key={f.key}>
                {f.group && p.fields[i - 1]?.group !== f.group && <h3 className="eyebrow col-span-full mt-2 border-b border-fg/10 pb-1">{f.group}</h3>}
                <Field label={f.label} required={f.required} error={errors[f.key]} hint={f.hint} className={cn((f.full || f.type === 'textarea') && 'sm:col-span-2')}>{(id, invalid) => input(f, id, invalid)}</Field>
              </React.Fragment>
            ))}
            <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
          </form>
        )}
      </Modal>

      <Confirm open={!!deleting} onClose={() => setDeleting(null)} danger confirmLabel="Delete" title={`Delete ${p.singular}?`}
        message={<>This permanently removes the record. The deletion (and a copy of the record) is kept in the audit trail.</>}
        onConfirm={() => { if (deleting && remove(p.coll, deleting.id)) toast(`${p.singular} deleted.`, 'success'); }} />
    </section>
  );
}
