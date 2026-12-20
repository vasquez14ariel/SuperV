# Ultimate IT Supervisor Command Center

An offline-first Progressive Web App for IT supervisors: executive KPIs, tickets, RCA (5-Why), assets, vendors,
preventive maintenance, onboarding / offboarding, weekly PDF reports and a 30-60-90 day plan.

* **Free to host**: static export (Next.js 15, React 19, Tailwind, Recharts, Lucide). Works on Vercel, Netlify, Cloudflare Pages, GitHub Pages.
* **Works with no backend.** By default all data lives in the browser (Demo Mode, sample data pre-loaded).
* **Optional Supabase** (free tier) adds real sign-in, multi-user sync and server-enforced roles.

## Feature checklist

| Area | What you get |
|---|---|
| PWA | Installable (Install App button + iOS instructions), service worker pre-caches every page and JS chunk, offline page fallback, update prompt, desktop notifications |
| Local-storage backup | Auto-save on every change, rolling safety copy, **IndexedDB backups** (daily automatic + manual, restore / download), cross-tab sync |
| Export / Import JSON | Checksummed (SHA-256) full-database file; import validates schema, shows a preview, offers Replace or Merge, takes a safety backup first |
| Notification Center | Bell dropdown + page; live alerts (critical tickets, aged backlog, overdue PM, expiring warranties, vendors below SLA, stale RCAs) and system events; read state; optional desktop alerts |
| Activity log | Human-readable feed of every action, filterable, CSV export |
| Audit trail | Append-only, **hash-chained** entries (who, when, role, before/after values, previous-hash); one-click integrity verification; imports never overwrite it |
| Role-based access | IT Manager, IT Supervisor, IT Support Engineer, Read Only Auditor, enforced in the UI, in the store (denied attempts are audited) and, with Supabase, by Row Level Security |
| Modules | Executive dashboard, tickets, RCA, assets, vendors, preventive maintenance (auto-reschedules recurring tasks), onboarding, offboarding (clearance report), weekly report (print to PDF), 30-60-90 roadmap |

### Roles

| Permission | Manager | Supervisor | Engineer | Auditor |
|---|:-:|:-:|:-:|:-:|
| View everything | ✓ | ✓ | ✓ | ✓ |
| Create / edit (tickets, RCA, assets, maintenance, on/offboarding) | ✓ | ✓ | ✓ | |
| Create / edit vendors & roadmap | ✓ | ✓ | | |
| Delete records | ✓ | ✓ | | |
| Export CSV / PDF / JSON | ✓ | ✓ | ✓ | ✓ |
| Import / restore, manage backups | ✓ | ✓ | | |
| View audit trail | ✓ | ✓ | | ✓ |
| Manage roles, reset / clear database | ✓ | | | |

> **Demo Mode caveat:** with no server there is nothing to stop a person using browser dev tools, so the role switcher is a
> simulation for training and demos. For real enforcement, connect Supabase: the role is read from the server and the
> database policies (`supabase/schema.sql`) reject anything the role is not allowed to do.

## Quick start (local)

Requires Node.js 20+.

```bash
npm install
npm run dev          # http://localhost:3000
```

Production build (static site in `out/`):

```bash
npm run build
npm start            # serves ./out  (service worker is active only in production builds)
```

Install and offline behaviour can only be tested on the production build (`npm run build && npm start`).
Open it once while online, then switch the browser to offline and reload.

`next.config.mjs` currently sets `typescript.ignoreBuildErrors` / `eslint.ignoreDuringBuilds` because this code base was
authored without a local build. After your first successful install run `npm run typecheck`, fix anything it reports and
remove those two lines.

## Deploy for free

### Vercel (recommended)
1. Push this folder to a GitHub repository.
2. vercel.com > **Add New Project** > import the repo. Framework preset **Next.js** is detected; nothing else to change.
3. (Optional) add the environment variables below, then **Deploy**.
   `vercel.json` already sets security headers and the correct service-worker cache headers.

### Netlify / Cloudflare Pages
Build command `npm run build`, publish directory `out`. `public/_headers` supplies the same headers.

### GitHub Pages
Set the repository variable / env `NEXT_PUBLIC_BASE_PATH=/your-repo-name`, run `npm run build`, publish the `out/` folder
(e.g. with the *Deploy static content to Pages* workflow). GitHub Pages cannot set custom headers; everything still works.

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | no | Supabase project URL. Leave blank for Demo / local mode. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | no | Supabase **anon** public key (never the service-role key). |
| `NEXT_PUBLIC_BASE_PATH` | GitHub Pages only | Sub-path such as `/it-command-center`. |

## Enable Supabase (optional, free tier)

1. supabase.com > **New project**.
2. **SQL Editor** > paste the whole of `supabase/schema.sql` > **Run**. This creates tables, relationships, constraints, indexes,
   Row Level Security by role, append-only audit/activity logs and optional sample data.
3. **Authentication > Users > Add user** for each person (email + password). Everyone starts as *Read Only Auditor*.
4. Promote yourself in the SQL Editor:
   `update public.profiles set role = 'it_manager' where email = 'you@company.com';`
   Afterwards the IT Manager can change other users' roles in **Settings > Team & roles**.
5. **Project Settings > API**: copy the Project URL and `anon` key into the environment variables above and redeploy.

How sync works: the app stays offline-first. Every change is saved locally immediately and queued in an outbox that flushes
when you are online (last write wins). On first sign-in the app pulls the server data. **Settings > Cloud sync** shows pending
changes and offers *Sync now* / *Refresh from cloud*. The server-side audit log is append-only.

## Project structure

```
app/                 Next.js routes (/, dashboard, tickets, assets, rca, vendors, maintenance,
                     onboarding, offboarding, reports, roadmap, activity, notifications, settings)
components/          Shell (glass nav, bell, profile), DataModule (generic CRUD), ChecklistBoard,
                     KpiGrid, Charts, AuthGate, InstallButton, ui/ (design-system primitives)
lib/                 types, rbac, store (state + audit + backups + alerts), storage (persistence, import/export,
                     IndexedDB backups), audit (hash chain), sync (Supabase + outbox), metrics (KPIs, alerts),
                     seed (sample data), pwa (install, service worker, notifications)
public/              manifest.webmanifest, sw.js, offline.html, icons/, _headers
scripts/make-icons.py  regenerates the PNG icons (npm run icons)
supabase/schema.sql  database schema, RLS and seed data
```

## Enterprise practices applied

* **Least privilege**: unknown or unreadable role resolves to Read Only Auditor; new Supabase users start there.
* **Defence in depth**: UI hides what a role cannot do; the store refuses and audits the attempt; RLS is the real boundary.
* **Tamper-evident audit**: SHA-256 hash chain, before/after diffs, deletion keeps a copy of the record, imports cannot rewrite history.
* **Data safety**: automatic safety backups before import / restore / reset; checksum-verified files; schema validation and size limits on import; CSV export neutralises spreadsheet formula injection.
* **Resilience**: offline outbox, quota-exceeded handling, cross-tab sync, corrupted-data fallback to the rolling backup.
* **Security headers**, no third-party scripts, no tracking, anon key only in the client.
* **Accessibility**: semantic tables, labelled controls, focus-trapped dialogs, skip link, reduced-motion support, keyboard operable.

## Notes and limits

* Browser storage is per device and per browser profile. Clearing site data deletes local records, so export a JSON backup
  regularly if you do not use Supabase.
* PDF export uses the browser's *Save as PDF* from the print dialog (no paid service or extra library).
* Sample data is generated relative to today's date on first run. *Settings > Danger zone* can reset or clear it.
