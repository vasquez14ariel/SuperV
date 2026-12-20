'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { Bell, BellRing, CheckCheck } from 'lucide-react';
import { useStore } from '@/lib/store';
import { usePwa } from '@/lib/pwa';
import { fmtDateTime } from '@/lib/utils';
import { Badge, Button, Card, Empty, Page, PageHeader, Tabs } from '@/components/ui';
import { cn } from '@/lib/utils';

const hrefFor = (id: string) => (id.startsWith('crit-') ? '/tickets/' : id.startsWith('pm-') ? '/maintenance/' : id.startsWith('war-') ? '/assets/' : id.startsWith('ven-') ? '/vendors/' : id.startsWith('rca-') ? '/rca/' : id.startsWith('on-') ? '/onboarding/' : null);

export default function NotificationsPage() {
  const { notices, unread, markRead, markAllRead, desktopNotify, setDesktopNotify, toast } = useStore();
  const pwa = usePwa();
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const list = tab === 'unread' ? notices.filter((n) => !n.read) : notices;

  const toggleDesktop = async () => {
    if (desktopNotify) { setDesktopNotify(false); return; }
    const p = pwa.notifPermission === 'granted' ? 'granted' : await pwa.requestNotifications();
    if (p === 'granted') { setDesktopNotify(true); toast('Desktop alerts enabled for new critical items.', 'success'); }
    else toast(p === 'unsupported' ? 'This browser does not support notifications.' : 'Permission was not granted.', 'error');
  };

  return (
    <Page>
      <PageHeader eyebrow="Notification Center" title="Notifications" icon={Bell} subtitle="Live alerts computed from your data, plus system events. Alerts clear themselves when the underlying issue is fixed."
        actions={<><Button onClick={markAllRead} disabled={!unread}><CheckCheck className="h-4 w-4" /> Mark all read</Button></>} />
      <Card className="mb-5 flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-3"><BellRing className="h-5 w-5 text-accent" /><div><div className="text-sm font-semibold">Desktop alerts for new critical items</div><div className="text-xs text-muted">{pwa.notifPermission === 'denied' ? 'Blocked in browser settings.' : pwa.notifPermission === 'unsupported' ? 'Not supported on this browser.' : 'Shown by your browser while the app is open or installed.'}</div></div></div>
        <Button variant={desktopNotify ? 'success' : 'outline'} onClick={toggleDesktop} disabled={pwa.notifPermission === 'denied' || pwa.notifPermission === 'unsupported'} aria-pressed={desktopNotify}>{desktopNotify ? 'Enabled' : 'Enable'}</Button>
      </Card>
      <div className="mb-4"><Tabs value={tab} onChange={setTab} tabs={[{ id: 'all', label: 'All', count: notices.length }, { id: 'unread', label: 'Unread', count: unread }]} /></div>
      <Card>
        {!list.length ? <Empty icon={Bell} title="You are all caught up">No {tab === 'unread' ? 'unread ' : ''}notifications.</Empty> : (
          <ul>
            {list.map((n) => { const href = hrefFor(n.id); return (
              <li key={n.id} className={cn('flex flex-wrap items-start gap-3 border-b border-fg/5 px-5 py-4 last:border-0', n.read && 'opacity-60')}>
                <span className={cn('mt-2 h-2.5 w-2.5 shrink-0 rounded-full', n.severity === 'critical' ? 'bg-danger' : n.severity === 'warning' ? 'bg-warning' : 'bg-primary')} aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><b className="text-sm">{n.title}</b><Badge tone={n.severity === 'critical' ? 'danger' : n.severity === 'warning' ? 'warning' : 'info'}>{n.severity}</Badge>{n.live && <Badge>live</Badge>}</div>
                  <p className="mt-0.5 text-sm text-muted">{n.detail}</p>{n.ts && <p className="mt-0.5 text-[11px] text-muted">{fmtDateTime(n.ts)}</p>}
                </div>
                <div className="flex gap-2">{href && <Link href={href} className="btn btn-outline btn-sm">Open</Link>}{!n.read && <Button size="sm" variant="ghost" onClick={() => markRead(n.id)}>Mark read</Button>}</div>
              </li>
            ); })}
          </ul>
        )}
      </Card>
    </Page>
  );
}
