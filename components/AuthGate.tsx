'use client';
import React, { useEffect, useState } from 'react';
import { Loader2, LockKeyhole, ShieldCheck } from 'lucide-react';
import { useStore } from '@/lib/store';
import { SUPABASE_ENABLED } from '@/lib/config';
import { fetchProfile, supabase } from '@/lib/sync';
import type { Role, Session } from '@/lib/types';
import { Button, Card, Field } from '@/components/ui';

const PROFILE_KEY = 'uitscc.profile';
const ROLES: Role[] = ['it_manager', 'it_supervisor', 'it_engineer', 'auditor'];

/** In Demo Mode (no Supabase env vars) this renders children directly. With Supabase it requires a signed-in user. */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const { setSession, ready, logAudit } = useStore();
  const [state, setState] = useState<'loading' | 'login' | 'ok'>(SUPABASE_ENABLED ? 'loading' : 'ok');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const apply = async (user: { id: string; email?: string | null }, announce = false) => {
    let name = user.email || 'User'; let role: Role = 'auditor'; // least privilege if no profile can be read
    const cached = (() => { try { return JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null'); } catch { return null; } })();
    if (cached?.id === user.id) { name = cached.name || name; role = cached.role || role; }
    if (navigator.onLine) {
      const p = await fetchProfile(user.id);
      if (p?.role && ROLES.includes(p.role)) { role = p.role; name = p.name || name; }
    }
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify({ id: user.id, name, role })); } catch { /* ignore */ }
    const s: Session = { name, email: user.email || undefined, role, source: 'supabase' };
    setSession(s); setState('ok');
    if (announce) setTimeout(() => logAudit('login', 'session', `${name} signed in`), 50);
  };

  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      if (data.session) await apply(data.session.user);
      else setState('login');
    }).catch(() => {
      const c = (() => { try { return JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null'); } catch { return null; } })();
      if (c) { setSession({ name: c.name, role: c.role, source: 'supabase' }); setState('ok'); } else setState('login');
    });
    const { data: sub } = supabase.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') setState('login'); });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []); // eslint-disable-line

  if (state === 'ok') return <>{children}</>;
  if (state === 'loading' || !ready) return <div className="grid min-h-screen place-items-center"><Loader2 className="h-8 w-8 animate-spin text-accent" aria-label="Loading" /></div>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    const { data, error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error || !data.user) { setErr(error?.message || 'Sign-in failed.'); return; }
    await apply(data.user, true);
  };

  return (
    <main className="grid min-h-screen place-items-center px-4">
      <Card className="w-full max-w-md p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl border border-primary/40 bg-primary/15 text-accent shadow-glow"><ShieldCheck className="h-7 w-7" /></div>
          <h1 className="text-2xl font-bold">IT Command Center</h1>
          <p className="mt-1 text-sm text-muted">Sign in with your organisation account</p>
        </div>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Email">{(id) => <input id={id} type="email" autoComplete="username" required className="field" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
          <Field label="Password">{(id) => <input id={id} type="password" autoComplete="current-password" required className="field" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
          {err && <p className="text-sm text-danger" role="alert">{err}</p>}
          <Button variant="primary" className="w-full" type="submit" loading={busy}><LockKeyhole className="h-4 w-4" /> Sign in</Button>
        </form>
        <p className="mt-5 text-center text-xs text-muted">Accounts are created by an IT Manager in Supabase. Your role is read from the server and cannot be changed here.</p>
      </Card>
    </main>
  );
}

export async function signOutCloud() {
  try { await supabase?.auth.signOut(); localStorage.removeItem(PROFILE_KEY); localStorage.removeItem('uitscc.cloudInit'); } catch { /* ignore */ }
  window.location.reload();
}
