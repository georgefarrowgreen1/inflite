// The recorder in ./runner.ts, joined to this page: its clock, its lock and tabs, its sensors, its screen. The recorder's screen and the
// line at the top of the others are all that fetch it, so that with no ride there's nothing of it.
import { computed, signal } from '@preact/signals';
import { call, me, shut, state } from '../../data.ts';
import { load } from '../../load.ts';
import { holding } from '../hold.ts';
import { inApp } from '../in-app.ts';
import { rideId, saveRide } from '../rides.ts';
import { units } from '../words.ts';
import { appSensors } from './app-sensors.ts';
import { RIDE, UNDER, openRides, ridesHere } from './db.ts';
import { pageSource } from './page-source.ts';
import { phoneSource } from './phone-source.ts';
import { recorderOf, type TabNote } from './runner.ts';
import { sensors, type Bluetooth } from './sensors.ts';
import type { Key } from './store.ts';

const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('inflite2-riding') : null, later = (f: () => void, ms: number) => { const t = setTimeout(f, ms); return () => clearTimeout(t); };
const hidden = signal(document.visibilityState === 'hidden'); document.addEventListener('visibilitychange', () => { hidden.value = document.visibilityState === 'hidden'; });
const native = inApp() ? await load(() => import('../../native.ts')) : null;
/** Settles once the app has said what it can do, or it's plain that it won't. `sure`: and has been told again who's here. */
const ready = async (sure = false) => { if (native && (sure || !native.hello.peek())) await Promise.race([native.latest(), new Promise((ok) => setTimeout(ok, 3000))]); };

/* ---- the battery, where a browser says ---- */
interface Battery extends EventTarget { level: number; charging: boolean } const power = signal<{ level: number; charging: boolean } | null>(null);
void (navigator as { getBattery?(): Promise<Battery> }).getBattery?.().then((b) => { const read = () => { power.value = { level: b.level, charging: b.charging }; }; read(); for (const e of ['levelchange', 'chargingchange']) b.addEventListener(e, read); }, () => {});

const kept = (name: string): Key => ({ get: () => { try { return localStorage.getItem(name); } catch { return null; } }, set: (id) => { try { if (id) localStorage.setItem(name, id); else localStorage.removeItem(name); } catch { /* storage is off: only the line at the top is missed */ } } });
/** Whose rides they are. A ride goes on for whoever began it, though nothing else that's kept is shown until InFlite says it's still them: ./shut.tsx is all that says so then. */
const whose = computed(() => me.value ?? (state.value === 'shut' && shut() ? { account: shut(), zone: Intl.DateTimeFormat().resolvedOptions().timeZone } : null));
export const recorder = recorderOf({
  open: openRides, any: async () => (await ridesHere()).length > 0, me: whose, now: Date.now, ticks: () => performance.now(), later, every: (f, ms) => { const t = setInterval(f, ms); return () => clearInterval(t); }, power, hidden, holding, call, id: rideId, save: saveRide,
  key: kept(RIDE), under: kept(UNDER), unit: () => units.peek().distance,
  // (where a browser hasn't got locks there's no telling, so this tab has it)
  lock: (name) => navigator.locks ? new Promise((ok, no) => { navigator.locks.request(name, { ifAvailable: true }, (got) => got ? new Promise<void>((letGo) => { ok(letGo); }) : ok(null)).catch(no); }) : Promise.resolve(() => {}),
  tabs: { post: (n) => channel?.postMessage(n), hear: (f) => channel?.addEventListener('message', (e: MessageEvent<TabNote>) => f(e.data)) },
  place: (d) => pageSource({ ...d, geo: navigator.geolocation }),
  // (a page in the app has no Bluetooth of its own: the app says what they say)
  sensors: (d) => native ? appSensors({ now: d.now, near: () => native.ask('ride.sensors', { how: 'near' }), who: () => whose.peek()?.account ?? null, shown: () => !hidden.peek() }) : sensors({ ...d, later, bluetooth: (navigator as { bluetooth?: Bluetooth }).bluetooth }),
  phone: native && phoneSource({ can: native.ridesHere, inside: () => native.hello.peek()?.native === 'on' && !!native.hello.peek()?.can.inside, ride: native.ride, look: native.lookForRide, done: native.rideDone, ask: native.ask }), ready,
  async awake(lost) { const w = await navigator.wakeLock.request('screen'); w.addEventListener('release', lost); return () => { void w.release().catch(() => {}); }; },
  leaving: (f) => addEventListener('pagehide', f), left: async () => { const e = await navigator.storage?.estimate?.(); return e?.quota === undefined || e.usage === undefined ? null : e.quota - e.usage; }, lasting: () => { void navigator.storage?.persist?.().catch(() => {}); },
});
