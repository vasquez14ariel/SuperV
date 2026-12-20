'use client';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { BASE } from './config';

interface PwaCtx {
  online: boolean; installed: boolean; canInstall: boolean; isIOS: boolean; swReady: boolean; updateReady: boolean;
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>; applyUpdate: () => void;
  notifPermission: NotificationPermission | 'unsupported'; requestNotifications: () => Promise<NotificationPermission | 'unsupported'>;
  notify: (title: string, body: string, tag?: string) => void;
}
const Ctx = createContext<PwaCtx>(null as any);
export const usePwa = () => useContext(Ctx);

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [online, setOnline] = useState(true);
  const [installed, setInstalled] = useState(false);
  const [canInstall, setCanInstall] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [swReady, setSwReady] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [notifPermission, setNotifPermission] = useState<PwaCtx['notifPermission']>('unsupported');
  const deferred = useRef<any>(null);
  const waiting = useRef<ServiceWorker | null>(null);

  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);

    const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
    setInstalled(!!standalone);
    setIsIOS(/iphone|ipad|ipod/i.test(navigator.userAgent) && !(window as any).MSStream);
    if ('Notification' in window) setNotifPermission(Notification.permission);

    const bip = (e: Event) => { e.preventDefault(); deferred.current = e; setCanInstall(true); };
    const done = () => { setInstalled(true); setCanInstall(false); deferred.current = null; };
    window.addEventListener('beforeinstallprompt', bip); window.addEventListener('appinstalled', done);

    let hadController = !!navigator.serviceWorker?.controller;
    let reloading = false;
    const onCtl = () => { if (hadController && !reloading) { reloading = true; window.location.reload(); } hadController = true; };
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register(`${BASE}/sw.js`, { scope: `${BASE}/` }).then((reg) => {
        const track = (w: ServiceWorker | null) => w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) { waiting.current = w; setUpdateReady(true); } });
        if (reg.waiting && navigator.serviceWorker.controller) { waiting.current = reg.waiting; setUpdateReady(true); }
        reg.addEventListener('updatefound', () => track(reg.installing));
        setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
      }).catch(() => {});
      navigator.serviceWorker.ready.then(() => setSwReady(true)).catch(() => {});
      navigator.serviceWorker.addEventListener('controllerchange', onCtl);
    }
    return () => {
      window.removeEventListener('online', on); window.removeEventListener('offline', off);
      window.removeEventListener('beforeinstallprompt', bip); window.removeEventListener('appinstalled', done);
      navigator.serviceWorker?.removeEventListener('controllerchange', onCtl);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    const e = deferred.current;
    if (!e) return 'unavailable' as const;
    e.prompt();
    const { outcome } = await e.userChoice;
    deferred.current = null; setCanInstall(false);
    return outcome as 'accepted' | 'dismissed';
  }, []);

  const applyUpdate = useCallback(() => { waiting.current?.postMessage({ type: 'SKIP_WAITING' }); }, []);

  const requestNotifications = useCallback(async () => {
    if (!('Notification' in window)) return 'unsupported' as const;
    const p = await Notification.requestPermission(); setNotifPermission(p); return p;
  }, []);

  const notify = useCallback((title: string, body: string, tag?: string) => {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const opts: NotificationOptions = { body, tag, icon: `${BASE}/icons/icon-192.png`, badge: `${BASE}/icons/icon-192.png` };
    if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistration().then((r) => { if (r) return r.showNotification(title, opts); new Notification(title, opts); }).catch(() => {});
    else new Notification(title, opts);
  }, []);

  return <Ctx.Provider value={{ online, installed, canInstall, isIOS, swReady, updateReady, promptInstall, applyUpdate, notifPermission, requestNotifications, notify }}>{children}</Ctx.Provider>;
}
