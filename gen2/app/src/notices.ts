// Whether this device is told things, and turning that on and off. Apart from session.ts, so that on opening it can be looked at
// without everything that signs someone in.
//
//   notifying()       how it stands here
//   notify()          asks the browser, then InFlite. From a tap. notify(true) begins again, when it's on and nothing comes
//   stopNotifying()   off, here
//   forgotten()       signing out, before it: InFlite is asked to forget this browser. Nobody need wait for it
//   letGoHere()       signing out, after it: whatever's being done here for whoever has gone stops, and the address is ended, now or by the next page
//   keepNotified()    in the iPhone app, which goes through the app: iOS changes the address now and then
//   stayOn()          each time InFlite opens, and after signing in: what was on here stays on
//   olderTells()      at Weather's own address: whether the older Weather has the one address a browser can be told things at. olderStops() ends it. Nothing else here
//                     does, but for notify(), which begins with what that one told them of
//   olderEnded()      there too: whether it was ended for this one to begin, and they'd gone before it had. Said once, and not after somebody else has signed in
// Everything here throws CallFailed, whose message can be shown as it is.
import { CallFailed, answer, call, kept, load, me, online, refresh } from './data.ts';
import type { AnswerOf } from '@inflite/contract';
import { ALONE } from './alone.ts';
import { deviceName, en, un } from './parts/browser.ts';
import { inApp } from './parts/in-app.ts';

const no = (message: string) => new CallFailed('cannot', message);
export type Notifying = 'on' | 'off' | /** it was on here, and the browser ended it by itself */ 'lost' | /** turned down before: only the browser's own settings can change it */ 'blocked' | /** an iPhone or iPad: InFlite has to be on the Home Screen first */ 'install' | 'cannot' | /** the iPhone app: only iPhone Settings can change it */ 'refused' | /** the iPhone app: InFlite can't send there yet */ 'soon' | /** at Weather's own address: the older Weather tells this browser, and only one of them can */ 'older';
const able = () => 'Notification' in globalThis && 'PushManager' in globalThis, may = () => Notification.permission, worker = async () => { const r = await navigator.serviceWorker?.getRegistration(); return r?.active ? r : null; };

/* ---- InFlite's key ---- */
/** Asked for once while this page is open, however many ask. One that didn't come isn't kept, and nor is one from before they turn notifications on (`notify`), which is when it has to be the one there is now. */
let once: Promise<AnswerOf<'push.key'>> | undefined;
const pushKey = (): Promise<AnswerOf<'push.key'>> => { if (once) return once; const mine = once = call('push.key'); mine.catch(() => { if (once === mine) once = undefined; }); return mine; };

/* ---- what was asked for here ---- */
/** That someone wants them on this browser, and what InFlite last knew it by. It isn't with the rest of what's kept (`kept`), as that goes when a sign-in runs
 *  out: whoever signs in again is told things again. Turning them off forgets it, and so do signing out and anyone else signing in. */
interface Wanted { /** '' once they've signed out, until this browser's address has been ended */ who: string; /** its address, and its `id` in push.list */ at?: string; id?: string }
const WANTED = 'inflite:notices';
const wanted = (): Wanted | null => { try { const w = JSON.parse(localStorage.getItem(WANTED) ?? 'null') as Wanted | null; return typeof w?.who === 'string' ? w : null; } catch { return null; } };
const want = (w: Wanted | null) => { try { if (w) localStorage.setItem(WANTED, JSON.stringify(w)); else localStorage.removeItem(WANTED); } catch { /* storage is off: it's asked for again another time */ } };
const mine = () => { const w = wanted(); return w && w.who === me.peek()?.account ? w : null; };
/** Whether they've gone, here or in another tab, while this was waiting for the browser or InFlite. */
const over = (who: string | undefined) => !who || me.peek()?.account !== who || wanted()?.who === '';
/** One at a time, in every tab: two that each make an address would each end the other's. */
const alone = <T>(go: () => Promise<T>): Promise<T> => navigator.locks ? navigator.locks.request('inflite:notices', go) as Promise<T> : go();

export async function notifying(): Promise<Notifying> {
  if (inApp()) { const h = await (await load.quietly(() => import('./native.ts'))).latest(), can = await pushKey().then((k) => !!k.apple, () => true); return !can ? 'soon' : h?.notices === 'blocked' ? 'refused' : h?.notices === 'on' ? 'on' : 'off'; }
  if (!able()) return /iPhone|iPad/.test(deviceName()) && !matchMedia('(display-mode: standalone)').matches ? 'install' : 'cannot';
  if (may() === 'denied') return 'blocked'; if (await olders()) return 'older'; const has = async () => may() === 'granted' ? await (await worker())?.pushManager.getSubscription() : null, on = (s: Awaited<ReturnType<typeof has>>) => !!s && mine()?.at === s.endpoint;
  let s = await has(); if (on(s)) return 'on'; if (!wanted() && (!s || await theirs(s))) return 'off';
  // (it may only be waiting to be put right, as when they've just signed in. The browser having an address isn't enough: InFlite has to have been given it, unless that can't be asked now)
  await stayOn().catch(() => {}); s = await has(); return on(s) || (s && !online.peek() && (!ALONE || mine()?.at)) ? 'on' : mine()?.at ? 'lost' : 'off';
}
/** Whether the first generation made it, which was told things at this address too. Nothing from here comes to one made with its key, and it's ./left/go.ts that asks for one of ours instead, and says so. */
const theirs = async (s: PushSubscription) => { const its = en(s.options.applicationServerKey), key = its && await pushKey().then((k) => k.key, () => null); return !!key && its !== key; };
/** The key InFlite's are made with, known here so that one can be told from the older Weather's with nobody signed in. It's in what sw.js can read as well. */
const KEY = 'inflite:notices-key', keyHere = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
/** At Weather's own address, the one the older Weather was given, if that's what this browser has. Nobody's asked for InFlite's here until its key is known, so then it can only be that. */
const olders = async (): Promise<PushSubscription | null> => { if (!ALONE || !able() || may() !== 'granted') return null; const s = await (await worker())?.pushManager.getSubscription(); return s && s.endpoint !== wanted()?.at && en(s.options.applicationServerKey) !== keyHere() ? s : null; };
export const olderTells = async (): Promise<boolean> => !!await olders();
/** Word that the older one's was ended and this one hasn't begun, for whoever opens the page with nobody signed in, and whose it was: with nothing else kept, nobody would know that this device is told nothing. */
const ENDED = 'inflite:older-ended', leaveWord = (who: string | null) => { try { if (who) localStorage.setItem(ENDED, who); else localStorage.removeItem(ENDED); } catch { /* storage is off */ } };
export const olderEnded = (): boolean => { try { return !!localStorage.getItem(ENDED); } catch { return false; } finally { leaveWord(null); } };
/** Ends it for this one to begin. That they've asked is kept first, so that if this closes with neither, it begins by itself the next time (`stay`); and it's as it was if the browser won't. */
async function makeWay(r: ServiceWorkerRegistration, s: PushSubscription, who: string): Promise<void> {
  const had = wanted(); want({ ...mine(), who }); leaveWord(who); if (await s.unsubscribe().catch(() => false) || !await r.pushManager.getSubscription()) return;
  if (!over(who)) want(had); leaveWord(null); throw no('This browser wouldn’t let the older Weather stop, so that goes on telling this device. Check its settings.');
}
/** Ends the address it was given, and leaves word of that for its own page. It's told so the next time it sends to it, and forgets it. Nothing's asked for here any more either, or what was on here before would begin in its place. */
export const olderStops = (): Promise<void> => alone(async () => { const s = await olders(); if (!s) return; if (!await s.unsubscribe()) throw no('This browser wouldn’t turn them off. Check its settings.'); want(null); leaveWord(null); (await load(() => import('./left/weather.ts'))).turnedOff(); });
/** Subscribes this browser and says so to InFlite, for `who` asked for it. `afresh`: the one it has isn't working. */
async function subscribe(r: ServiceWorkerRegistration, who: string | undefined, afresh = false): Promise<void> {
  const still = async (s?: PushSubscription) => { if (!over(who)) return; await s?.unsubscribe(); throw no('You’ve been signed out here.'); };
  await still(); const { key: pub } = await pushKey(); if (!who || !pub) throw no('Notifications can’t be turned on just now. Try again in a minute.'); if (ALONE) try { localStorage.setItem(KEY, pub); } catch { /* storage is off, and nothing's known here for long */ }
  // (one made for an older key is no use, and stands in the way of a new one. Nothing's ended for somebody who has gone since)
  let s = await r.pushManager.getSubscription(), ended = false; const before = [s?.endpoint, mine()?.at]; await still(); if (s && (afresh || en(s.options.applicationServerKey) !== pub)) { ended = !!ALONE && s.endpoint !== mine()?.at; await (ended ? makeWay(r, s, who) : s.unsubscribe()); s = null; }
  const begin = async (): Promise<string> => {
    s ??= await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: un(pub) }).catch(() => { throw no('This browser wouldn’t turn notifications on. Check its settings.'); }); await still(s);
    const { id } = await call('push.on', { body: { endpoint: s.endpoint, keys: { p256dh: en(s.getKey('p256dh'))!, auth: en(s.getKey('auth'))! }, device: deviceName(), ...ALONE === 'weather' && { only: 'weather' as const } } }); await still(s); return id;
  };
  // (with the older Weather's ended nobody tells this device, so it's tried for some seconds. Still not, it's off here, and begun again when they press or next open it)
  const trying = async (waits: number[]): Promise<string> => { try { return await begin(); } catch (e) { if (!ended || over(who)) throw e; const [wait, ...rest] = waits; if (wait) { await new Promise((go) => setTimeout(go, wait)); return trying(rest); } await s?.unsubscribe().catch(() => {}); want({ who }); leaveWord(null); throw no('The older Weather has stopped telling this device, and this one couldn’t start. Press again in a minute.'); } };
  const id = await trying([1e3, 2e3, 4e3]), at = s!.endpoint; want({ who, at, id }); if (ALONE) leaveWord(null);
  // (or an address it had would go on being tried, and then be said to have stopped)
  for (const was of new Set(before)) if (was && was !== at) await call('push.off', { body: { endpoint: was } }).catch(() => {});
  // (for the service worker, which has to say the one when a browser changes the address with nothing open, and tell which are InFlite's by the other)
  await globalThis.caches?.open('inflite2-device').then((c) => Promise.all([c.put('/device', new Response(deviceName())), c.put('/key', new Response(pub))])).catch(() => {});
}
/** Asks the browser, then InFlite. Call it from a tap: a browser won't ask otherwise. `afresh`: it's on, and nothing comes. */
export async function notify(afresh = false): Promise<Notifying> {
  const who = me.peek()?.account; once = undefined; if (wanted()?.who === '') await alone(ended); if (inApp()) return notifyApp(who);
  if (!able() || may() === 'denied') return notifying(); if (await Notification.requestPermission() !== 'granted') return may() === 'denied' ? 'blocked' : mine() ? 'lost' : 'off';
  const r = await worker(); if (!r) throw no('Notifications can’t be turned on just now. Try again in a minute.');
  // (what the older one told them of is asked for here first: refused, that one goes on)
  if (await olders()) await (await load(() => import('./left/weather.ts'))).bringAlong(); await alone(() => subscribe(r, who, afresh)); return 'on';
}
export async function stopNotifying(): Promise<void> {
  if (inApp()) { const { endpoint } = await native('notices.off'); await kept.set(PLACE, null).catch(() => {}); if (endpoint) await call('push.off', { body: { endpoint } }); return; }
  // (both addresses, if the browser has changed it since InFlite was told: one that's left would be said to have stopped)
  await alone(async () => { const s = await (await worker())?.pushManager.getSubscription(); for (const at of new Set([s?.endpoint, mine()?.at])) if (at) await call('push.off', { body: { endpoint: at } }); if (!await olders()) await s?.unsubscribe(); want(null); });
}

/* ---- signing out ---- */
/** InFlite ends the sign-in's own with it, so this is only for an address left under an earlier one. It doesn't wait its turn, which may never come. */
export async function forgotten(): Promise<void> {
  const who = me.peek()?.account, was = inApp() ? await kept.get<string>(PLACE) : mine()?.at, s = inApp() ? null : await (await worker())?.pushManager.getSubscription(), all = [s?.endpoint, was];
  // (too late: it'd be asked as whoever's there now, and of theirs)
  if (over(who)) return;
  await Promise.all([...new Set(all)].map(async (at) => { if (at) await call('push.off', { body: { endpoint: at } }); }));
}
/** Said in every tab at once, so whatever has its turn gives up; then the address is ended. */
export function letGoHere(): Promise<void> { want({ who: '' }); return alone(ended); }
/** The last person's address is ended, and nobody here is taken to have asked for it. */
async function ended(): Promise<void> { if (wanted()?.who !== '') return; if (inApp()) await native('notices.off'); else if (!await olders()) await (await (await worker())?.pushManager.getSubscription())?.unsubscribe(); want(null); }

/** At Weather's own address, as somebody's sign-in goes, by whatever way: this browser's address ends unless it's the older Weather's. What they'd asked for stays known, for when they're back. */
export async function hush(): Promise<void> { if (!await olders()) await (await (await worker())?.pushManager.getSubscription())?.unsubscribe(); }

/* ---- staying on ---- */
let going: Promise<void> | null = null;
/** What was on here stays on, whatever has happened to it since. The shell calls it once someone's in, and it never asks them anything. */
export function stayOn(): Promise<void> { return going ??= (inApp() ? stayInApp() : alone(stay)).finally(() => { going = null; }); }
async function stay(): Promise<void> {
  if (!able()) return; const who = me.peek()?.account, r = await worker(); if (!who || !r) return; try { if (localStorage.getItem(ENDED) !== who) leaveWord(null); } catch { /* storage is off */ } const s = await r.pushManager.getSubscription(), w = wanted();
  // (nobody's asked for the older Weather's to stop. What the last person here had of InFlite's has gone)
  if (await olders()) { if (w && w.who !== who) want(null); return; }
  // (whoever was here before goes on being told nothing here, and whoever's here now hasn't asked. It's known for theirs until it has gone, or it'd be taken for one from before this was remembered)
  if (w && w.who !== who) { await s?.unsubscribe(); want(null); return; }
  // (one from before this was remembered counts as asked for)
  if (!w && (!s || await theirs(s))) return; if (!w) want({ who }); if (may() !== 'granted') return;
  // (it's told again only when InFlite has lost it, has it under a sign-in that will end, or knows it by another address)
  // (one InFlite was never given, as when this closed before it could be, is in no list: nothing about that is waited for)
  let lost = false; if (s && s.endpoint === w?.at) { const { data, old } = await answer('push.list', {}); if (old) return; const row = data.devices.find((d) => d.id === w.id); if (row?.here && row.state !== 'lost') return; lost = row?.state === 'lost'; }
  await subscribe(r, who, lost); await refresh((n) => n === 'push.list');
}

/** In the iPhone app a web page can't be notified, so the app is: iOS asks, and gives an address and keys that go to InFlite as a browser's would. */
const PLACE = 'notices', native = async <K extends 'notices.ask' | 'notices.off'>(what: K) => { const n = await load(() => import('./native.ts')); return n.plainly(n.ask(what, {})); };
async function notifyApp(who: string | undefined): Promise<Notifying> {
  if (!(await pushKey()).apple) return 'soon'; const n = await load(() => import('./native.ts')); let at; try { at = await n.ask('notices.ask', {}); } catch (e) { if (e instanceof n.AppFailed && e.code === 'blocked') return 'refused'; return n.plainly(Promise.reject(e)); }
  await stillInApp(who);
  // (an iPhone that InFlite doesn't know of would say it's on and never hear anything)
  try { await call('push.on', { body: { endpoint: at.endpoint, keys: at.keys, device: deviceName() } }); } catch (e) { await n.ask('notices.off', {}).catch(() => {}); throw e; } await kept.set(PLACE, at.endpoint).catch(() => {}); return 'on';
}
/** (iOS can take twenty seconds over an address, and by then the app has one that nobody here asked for) */
const stillInApp = async (who: string | undefined) => { if (!over(who)) return; await native('notices.off'); throw no('You’ve been signed out here.'); };
const stayInApp = async () => { if (me.peek() && (await (await load.quietly(() => import('./native.ts'))).latest())?.notices === 'on') await keepNotified(); };
/** iOS gives the app a new address now and then: InFlite is told when it isn't the one it has, or when it has lost it, as it does with a sign-in that's ended. Asks nobody anything. */
export const keepNotified = (): Promise<void> => alone(async () => {
  if (wanted()?.who === '') return ended(); const who = me.peek()?.account, at = await native('notices.ask'); await stillInApp(who); const was = await kept.get<string>(PLACE), { data, old } = await answer('push.list', {}); if (old || was === at.endpoint && data.devices.some((d) => d.here) || !(await pushKey()).apple) return; await stillInApp(who);
  await call('push.on', { body: { endpoint: at.endpoint, keys: at.keys, device: deviceName() } }); await kept.set(PLACE, at.endpoint); if (was && was !== at.endpoint) await call('push.off', { body: { endpoint: was } }).catch(() => {});
});
