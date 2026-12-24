// What the older Weather told somebody of in this browser, as its own page kept it (its weather/app.js: wx:acct while they were signed in there, and wx:settings).
// At Weather's own address that one and this are at the same address, and a browser has only one for notices: ../notices.ts keeps the older one's until somebody
// asks for it to stop, or for this one's in its place, which then begins with what it told them of. Its store is only ever written in to say that it was turned off.
// What it keeps here is only as fresh as its last visit, so for whoever's signed in it's asked itself, as its own page asks it: /api stays its own at that address.
import { say } from '@inflite/ui';
import { ALONE, NAME } from '../alone.ts';
import { CallFailed, call, load, me, refresh } from '../data.ts';
import { stands, stillYou } from '../parts/still-you.ts';
import { listOf } from '../parts/words.ts';
import { MOST, both } from '../screens/weather/telling.ts';

export interface Told { name: string; lat: number; lon: number; rain: boolean; warn: boolean }
/** `mine`: whoever's signed in here was signed in there. `own`: nobody was, so it's this device's. Somebody else's, and those nobody can tell of, are given without where. */
export interface OlderHere { whose: 'mine' | 'own' | 'another' | 'unsure'; places: Told[]; /** its weather briefing */ brief: boolean; /** the sun coming out on their panels */ sun: boolean; /** it's only as this browser last had it, and their account may have been changed on another device since */ old?: true }
type Any = Record<string, unknown>;
const record = (v: unknown): Any => v && typeof v === 'object' && !Array.isArray(v) ? v as Any : {}, kept = (k: string): unknown => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } };
/** Whose account there is whoever's signed in here, if they've had one. */
const theirs = async () => { const has = me.peek()?.has; return has?.gen1 || has?.older ? (await call('left.look')).account : null; };
/** What it has for that account now. Null when it says it's somebody else who's signed in there, or nobody, or what it has can't be read, which isn't "nothing". */
async function there(id: unknown): Promise<Any | null> {
  // (anywhere else that name is this InFlite's to answer, and it only says to wait: services/web/src/old.ts)
  if (!ALONE) return null;
  const r = await fetch('/api/weather/me', { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(12e3) }); if (!r.ok) throw new Error(`${r.status}`); const a = record(await r.json()), data = record(a.data), set = data.settings;
  return a.signedIn === true && a.id === id && a.ver && set && typeof set === 'object' && data.notify ? { ...record(set), notify: data.notify } : null;
}
/** It throws when somebody has to be asked and there's no answer. */
async function look(): Promise<OlderHere> {
  const acct = kept('wx:acct'), id = record(acct).id, whose = !acct ? 'own' : !id || !me.peek() ? 'unsure' : await theirs() === id ? 'mine' : 'another';
  if (whose === 'another' || whose === 'unsure') return { whose, places: [], brief: false, sun: false };
  const fresh = whose === 'mine' && await there(id), all = fresh || record(kept('wx:settings')), n = record(all.notify), sun = record(all.solar);
  return { whose, ...fresh === null && { old: true as const }, brief: !!n.brief, sun: !!sun.on && sun.alert !== false && Array.isArray(sun.zones) && !!sun.zones.length, places: (Array.isArray(n.places) ? n.places : []).flatMap((x: unknown) => { const { name, lat, lon, rain, warn } = record(x); return typeof name === 'string' && typeof lat === 'number' && typeof lon === 'number' && (rain || warn) ? [{ name, lat, lon, rain: !!rain, warn: !!warn }] : []; }) };
}
export const olderHere = (): Promise<OlderHere> => look().catch(() => ({ whose: 'unsure', places: [], brief: false, sun: false }));
/** It's known to have nothing to tell them of any more, here or anywhere: it was moved on another device of theirs, or they turned it all off. */
export const noneLeft = (o: OlderHere): boolean => o.whose === 'mine' && !o.old && !o.places.length && !o.brief && !o.sun;
interface Ours { id?: string; label: string; lat: number; lon: number; home?: boolean }
const km = (a: Told, b: Ours) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180)) * 111.2;
/** Which place here each of those is, told as the server does (keyAt, services/core/src/weather/places.ts). `rest`: those that aren't one, which can't be told of from here. */
export function along(there: Told[], ours: Ours[]): { rain: string[]; warn: string[]; rest: string[] } {
  const all = there.map((p) => { const by = ours.filter((o) => (o.home || o.id) && km(p, o) <= 2).sort((a, b) => km(p, a) - km(p, b)), it = by.find((o) => o.label.trim().toLowerCase() === p.name.trim().toLowerCase()) ?? by.find((o) => o.home) ?? by[0]; return { p, key: it && (it.home ? 'home' : it.id!) }; }), of = (k: 'rain' | 'warn') => [...new Set(all.flatMap(({ p, key }) => key && p[k] ? [key] : []))];
  return { rain: of('rain'), warn: of('warn'), rest: all.flatMap(({ p, key }) => key ? [] : [p.name]) };
}
const placesHere = async () => (await call('weather.places')).places, namesOf = (o: OlderHere) => ({ rain: o.places.filter((p) => p.rain).map((p) => p.name), warn: o.places.filter((p) => p.warn).map((p) => p.name) });

/** What to say before they're told from here in its place. */
export function hereSays(o: OlderHere, rest: string[]): string {
  if (noneLeft(o)) return 'The older Weather has nothing to tell this device any more.'; const told = both(namesOf(o)), stops = [o.brief && 'its briefing', o.sun && 'its word of sun on your panels'].filter((x) => x !== false), many = rest.length > 1;
  return [o.whose === 'another' ? 'The older Weather may still tell this device about the weather, for an account that isn’t linked to yours here. To turn that off, sign out here and press “Turn them off”.' : told ? `${o.old ? 'As far as this device knows, the older Weather tells it' : 'The older Weather tells this device'} about the weather: ${told}.` : 'The older Weather may still tell this device.', 'A browser can only be told by one of them, so that stops here when you’re told from here instead.',
    rest.length ? `Nothing would tell you about ${listOf(rest)}, as ${many ? 'those aren’t among' : 'that isn’t one of'} your places here. Save ${many ? 'them' : 'it'} first to keep that.` : told && 'You’ll be told about the same places.', stops.length > 0 && `${listOf(stops).replace('its', 'Its')} ${stops.length > 1 ? 'stop' : 'stops'} here too.`].filter(Boolean).join(' ');
}
export async function saysHere(): Promise<string> { const o = await olderHere(); return hereSays(o, o.places.length ? along(o.places, await placesHere()).rest : []); }
/** Whatever isn't answered before its address ends stops that. */
const first = <T>(f: Promise<T>): Promise<T> => f.catch((e: unknown) => { throw new CallFailed(e instanceof CallFailed ? e.code : 'broken', 'That couldn’t be done just now, so nothing has changed on this device. Try again in a minute.'); });
/** Before its address ends: what it told them of is asked for here, beside what they have. */
export async function bringAlong(): Promise<void> {
  const o = await first(look()), off = me.peek()?.off ?? []; if (o.places.length) {
    const [{ choices: had }, places] = await first(Promise.all([call('weather.choices'), placesHere()])), more = along(o.places, places), rain = [...new Set([...had.rain, ...more.rain])], warn = [...new Set([...had.warn, ...more.warn])];
    if (Math.max(rain.length, warn.length) > MOST) throw new CallFailed('cannot', `With what the older Weather tells you of, that would be more than ${MOST} places. Turn some off here first.`);
    if (rain.length > had.rain.length || warn.length > had.warn.length) { await first(call('weather.choose', { body: { rain, warn } })); void refresh((n) => n === 'weather.choices'); }
  }
  // (turned off here, none of it would come)
  if (off.includes('weather')) await stillYou(await first(call('me.change', { body: { off: off.filter((k) => k !== 'weather') as never } })));
}
/** Somebody's signed in who was signed in there: all it told them of here is told from here, if all of it can be, or if that was moved on another device and there's none left. Otherwise it goes on as it was, and Weather says so (parts/weather/brought.tsx). */
export async function moveOver(): Promise<void> {
  const n = await load.quietly(() => import('../notices.ts')); if (!await n.olderTells() || me.peek()?.off.includes('weather')) return;
  const o = await olderHere(); if (o.whose !== 'mine' || o.brief || o.sun) return;
  // (its account may have been changed on another device since this browser last heard)
  const { choices, older } = await call('weather.choices'), here = namesOf(o), none = noneLeft(o); if (none ? !choices.rain.length && !choices.warn.length && !choices.sun : !o.places.length || !older?.ready || older.left || older.rain.some((x) => !here.rain.includes(x)) || older.warn.some((x) => !here.warn.includes(x)) || along(o.places, await placesHere()).rest.length) return;
  // (once it's on here they're told of all of it from here. If the older account can't be asked to stop just then, they're offered that: Offer, screens/weather/notices.tsx)
  if (await n.notify() !== 'on') return; stands.value = 'on'; if (!none) await call('weather.bring', { body: { yes: true } }); void refresh((x) => x === 'weather.choices' || x === 'push.list'); say(`${NAME} tells you about the weather from here now`);
}
/** As its own page writes it when somebody turns them off there: it never turns them on again by itself then. Signed out, what's wanted is the device's own, and that's nothing now. */
export function turnedOff(): void {
  const all = record(kept('wx:settings')), own = !kept('wx:acct'), sun = record(all.solar); try { localStorage.setItem('wx:settings', JSON.stringify({ ...all, notify: { ...record(all.notify), off: true, endpoint: null, devId: null, ...own ? { places: [], brief: null } : {} }, ...own && all.solar ? { solar: { ...sun, alert: false } } : {} })); } catch { /* storage is off, so it keeps nothing here either */ }
}
