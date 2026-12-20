/* Ultimate IT Supervisor Command Center - service worker (offline-first app shell).
   Works at the domain root and under a sub-path (GitHub Pages) because every URL is derived from the SW scope. */
const VERSION = 'v3';
const SHELL = `uitscc-shell-${VERSION}`;
const RUNTIME = `uitscc-rt-${VERSION}`;
const BASE = new URL(self.registration.scope).pathname.replace(/\/$/, '');
const ROUTES = ['/', '/dashboard/', '/tickets/', '/assets/', '/rca/', '/vendors/', '/reports/', '/settings/', '/maintenance/', '/onboarding/', '/offboarding/', '/roadmap/', '/activity/', '/notifications/'].map((r) => BASE + r);
const EXTRA = ['/offline.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/favicon.svg'].map((r) => BASE + r);
const ASSET_RE = /(?:\/[\w.-]+)*?\/?_next\/static\/[^"'\\\s)<>]+|(?<![\w/])static\/(?:chunks|css|media)\/[^"'\\\s)<>]+/g;

function assetUrls(html) {
  const out = new Set();
  (html.match(ASSET_RE) || []).forEach((m) => {
    const clean = m.replace(/\\u0026/g, '&');
    out.add(clean.includes('_next/') ? (clean.startsWith('/') ? clean : '/' + clean) : `${BASE}/_next/${clean}`);
  });
  return out;
}

self.addEventListener('install', (event) => {
  // No skipWaiting here: a new version waits until the user accepts the "Update ready" prompt,
  // so a page never loses the cached chunks it is still using.
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    const assets = new Set(EXTRA);
    await Promise.all(ROUTES.map(async (route) => {
      try {
        const res = await fetch(route, { cache: 'reload' });
        if (!res.ok) return;
        await cache.put(route, res.clone());
        assetUrls(await res.text()).forEach((a) => assets.add(a));
      } catch (e) { /* offline during install: runtime caching fills the gaps */ }
    }));
    await Promise.all([...assets].map(async (a) => { try { await cache.add(a); } catch (e) {} }));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('uitscc-') && k !== SHELL && k !== RUNTIME) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const d = event.data || {};
  if (d.type === 'SKIP_WAITING') self.skipWaiting();
  if (d.type === 'CACHE_URLS' && Array.isArray(d.urls)) event.waitUntil(caches.open(RUNTIME).then((c) => Promise.all(d.urls.map((u) => c.add(u).catch(() => {})))));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (list.length) return list[0].focus();
    return self.clients.openWindow(BASE + '/notifications/');
  })());
});

const put = async (name, req, res) => { try { const c = await caches.open(name); await c.put(req, res); } catch (e) {} };

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // never intercept Supabase or other third-party calls

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok) put(RUNTIME, req, res.clone());
        return res;
      } catch (e) {
        const path = url.pathname.endsWith('/') ? url.pathname : url.pathname + '/';
        return (await caches.match(req, { ignoreSearch: true })) || (await caches.match(path)) || (await caches.match(BASE + '/')) || (await caches.match(BASE + '/offline.html'));
      }
    })());
    return;
  }

  if (url.pathname.startsWith(BASE + '/_next/static/')) { // content-hashed: cache first
    event.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) put(RUNTIME, req, res.clone());
      return res;
    })());
    return;
  }

  event.respondWith((async () => { // everything else: stale-while-revalidate
    const hit = await caches.match(req);
    const refresh = fetch(req).then((res) => { if (res.ok) put(RUNTIME, req, res.clone()); return res; }).catch(() => null);
    return hit || (await refresh) || Response.error();
  })());
});
