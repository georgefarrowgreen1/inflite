// Whether this device is told things, and turning that on and off. Apart from session.ts, so that on opening it can be looked at
// without everything that signs someone in.
//
//   notifying()       how it stands here
//   notify()          asks the browser, then InFlite. From a tap
//   stopNotifying()   off, here
//   keepNotified()    in the iPhone app, which goes through the app: iOS changes the address now and then
//   stayOn()          each time InFlite opens, and after signing in: what was on here stays on
// Everything here throws CallFailed, whose message can be shown as it is.
import { CallFailed, call, kept, load } from './data.ts';
import { deviceName, en, un } from './parts/browser.ts';
import { inApp } from './parts/in-app.ts';

const no = (message: string) => new CallFailed('cannot', message);
export type Notifying = 'on' | 'off' | /** turned down before: only the browser's own settings can change it */ 'blocked' | /** an iPhone or iPad: InFlite has to be on the Home Screen first */ 'install' | 'cannot' | /** the iPhone app: only iPhone Settings can change it */ 'refused' | /** the iPhone app: InFlite can't send there yet */ 'soon';
const worker = async () => { const r = await navigator.serviceWorker?.getRegistration(); return r?.active ? r : null; };
export async function notifying(): Promise<Notifying> {
  if (inApp()) { const h = await (await load.quietly(() => import('./native.ts'))).latest(), can = await call('push.key').then((k) => !!k.apple, () => true); return !can ? 'soon' : h?.notices === 'blocked' ? 'refused' : h?.notices === 'on' ? 'on' : 'off'; }
  if (!('Notification' in globalThis) || !('PushManager' in globalThis)) return /iPhone|iPad/.test(deviceName()) && !matchMedia('(display-mode: standalone)').matches ? 'install' : 'cannot';
  if (Notification.permission === 'denied') return 'blocked'; return Notification.permission === 'granted' && await ours() ? 'on' : 'off';
}
/** (the first generation was told things at this address too. One made with its key brings nothing from here) */
async function ours(): Promise<boolean> { const s = await (await worker())?.pushManager.getSubscription(); if (!s) return false; const key = await call('push.key').then((k) => k.key, () => null), its = en(s.options.applicationServerKey); return !key || !its || its === key; }
/** Asks the browser, then InFlite. Call it from a tap: a browser won't ask otherwise. */
export async function notify(): Promise<Notifying> {
  if (inApp()) return notifyApp();
  const now = await notifying(); if (now === 'install' || now === 'cannot' || now === 'blocked') return now;
  if (await Notification.requestPermission() !== 'granted') return notifying();
  const { key: pub } = await call('push.key'), r = await worker(); if (!pub || !r) throw no('Notifications can’t be turned on just now. Try again in a minute.');
  // (one made for an older key is no use, and stands in the way of a new one)
  const had = await r.pushManager.getSubscription(); if (had && en(had.options.applicationServerKey) !== pub) await had.unsubscribe();
  const s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: un(pub) }).catch(() => { throw no('This browser wouldn’t turn notifications on. Check its settings.'); });
  await call('push.on', { body: { endpoint: s.endpoint, keys: { p256dh: en(s.getKey('p256dh'))!, auth: en(s.getKey('auth'))! }, device: deviceName() } }); return 'on';
}
export async function stopNotifying(): Promise<void> {
  if (inApp()) { const { endpoint } = await native('notices.off'); await kept.set(PLACE, null).catch(() => {}); if (endpoint) await call('push.off', { body: { endpoint } }); return; }
  const s = await (await worker())?.pushManager.getSubscription(); if (!s) return; await call('push.off', { body: { endpoint: s.endpoint } }); await s.unsubscribe();
}
/** In the iPhone app a web page can't be notified, so the app is: iOS asks, and gives an address and keys that go to InFlite as a browser's would. */
const PLACE = 'notices', native = async <K extends 'notices.ask' | 'notices.off'>(what: K) => { const n = await load(() => import('./native.ts')); return n.plainly(n.ask(what, {})); };
async function notifyApp(): Promise<Notifying> {
  if (!(await call('push.key')).apple) return 'soon'; const n = await load(() => import('./native.ts')); let at; try { at = await n.ask('notices.ask', {}); } catch (e) { if (e instanceof n.AppFailed && e.code === 'blocked') return 'refused'; return n.plainly(Promise.reject(e)); }
  // (an iPhone that InFlite doesn't know of would say it's on and never hear anything)
  try { await call('push.on', { body: { endpoint: at.endpoint, keys: at.keys, device: deviceName() } }); } catch (e) { await n.ask('notices.off', {}).catch(() => {}); throw e; } await kept.set(PLACE, at.endpoint).catch(() => {}); return 'on';
}
/** iOS gives the app a new address now and then: InFlite is told when it isn't the one it has. Asks nobody anything. */
export async function keepNotified(): Promise<void> { const at = await native('notices.ask'); if (await kept.get(PLACE) === at.endpoint || !(await call('push.key')).apple) return; await call('push.on', { body: { endpoint: at.endpoint, keys: at.keys, device: deviceName() } }); await kept.set(PLACE, at.endpoint); }
/** What was on here stays on, whatever has happened to it since. The shell calls it once someone's in, and it never asks them anything. */
export async function stayOn(): Promise<void> { /* (a browser keeps it by itself, or doesn't: nothing here puts that right yet) */ }
