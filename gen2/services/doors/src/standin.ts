// The service worker at an old address, in place of the first generation's own. That one kept the app and opened it from the device, so nobody
// would ever have come to the door. This one keeps nothing and answers nothing. It shows what's still sent to that address, and opens it here.
import type { OldApp } from '@inflite/contract/old.ts';
import { NAMES } from './pages.ts';

/** It never touches what the app stored, nor reloads a page that's open: something may be waiting in one, and a ride being recorded in the other. */
export const standin = (app: OldApp, home: string): string => `// ${NAMES[app].old} is part of InFlite now.
const NAME = ${JSON.stringify(NAMES[app].old)}, ICON = ${JSON.stringify(`${home}/icon-192.png`)};
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  // (a number on the icon would never go down again)
  await self.navigator.clearAppBadge?.().catch(() => {});
  await self.clients.claim();
})()));
// (the first InFlite's pages ask this before they load what's new, and wait for it)
self.addEventListener('message', (e) => { if (e.data?.ifl === 'renew') e.ports[0]?.postMessage({ ifl: 'renewed', build: e.data.build }); });
self.addEventListener('push', (e) => {
  let d = null; try { d = e.data?.json(); } catch { d = { body: e.data.text() }; }
  const s = (x) => typeof x === 'string' ? x : '', tag = s(d?.tag);
  e.waitUntil(self.registration.showNotification(s(d?.title) || NAME, { body: s(d?.body) || 'Tap to see what’s new.', tag: tag || undefined, renotify: !!tag, icon: ICON, badge: ICON, data: { url: s(d?.url) } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  // (only ever InFlite: an address of its own, or one of this place's, which is asked where that is now. What's after the # goes along)
  let u = null; try { u = new URL(e.notification.data?.url || '/', self.registration.scope); } catch { /* it's the front, then */ }
  e.waitUntil(self.clients.openWindow(u?.origin === ${JSON.stringify(new URL(home).origin)} ? u.href : '/~/to?at=' + (u?.origin === self.location.origin ? encodeURIComponent(u.pathname + u.search) + u.hash : '%2F')));
});
`;
