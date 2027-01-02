// The rain map is packages/radar, copied beside the app as it is and fetched only when it's opened (tools/build.mjs radarFiles).
import { load } from '../load.ts';
import { cap, degrees, dayName, dayAt, dayShort, timeAt } from './words.ts';
import { signal } from '@preact/signals';
import { inSpeed, lower, near, soonSays, speed, type Fcast, type Seen, type Units } from './sky.ts';
import type { AnswerOf } from '@inflite/contract';

/** Its address, which changes with what's in it. */
declare const INFLITE_RADAR: string;
interface Spot { lat: number; lon: number }
type Colour = string | readonly number[];
/** What's used of the map. (Its own types are packages/radar/src/radar.d.ts, which nothing here may import: a test holds these up against them.) */
export interface Radar {
  destroy(): void; /** what's newer, when what it has is five minutes old, and Now moved on with the clock */ refresh(): void; place(lat: number, lon: number): void; state(): { zoom: number; centre: Spot | null } | null;
  mark(m: { temp: string; icon: string; name: string; colour?: Colour }): void; others(all: { name: string; lat: number; lon: number; temp: string; colour?: Colour; go(): void }[]): void;
  warnings(all: { id: string; title: string; colour: Warning['level']; onset: string; expires?: string; open: boolean; rings: number[][] }[]): void;
}
export interface Options { lat: number; lon: number; full: boolean; explore: boolean; light: boolean; time(at: number): string; day(at: number): string; miles(): boolean; temp(c: number): string; tempUnit(): string; windNum(kmh: number): number; windUnit(): string; rainSoon(): boolean; credits(): void }
export type Warning = AnswerOf<'weather.warnings'>['warnings'][number];
/** What's on the map with the rain: the place it's about and how warm it is there, the others someone keeps, and official warnings. */
export interface OnMap { f: Fcast; u: Units; others: { label: string; lat: number; lon: number; now?: { temp: number } | null; open(): void }[]; warnings: Warning[] }
/** What it tells its page: that its middle has moved, and to where, or null when that's the place itself; and that who made it has been asked for. */
export interface Tells { moved(to: Spot | null): void; credits(): void }

/* ---- official warnings on it ---- */
const WORST: Record<Warning['level'], number> = { red: 0, amber: 1, yellow: 2 };
/** Those that aren't over, the worst first, and of two alike the one that began first. */
export const stillOn = (all: Warning[], now: number): Warning[] => all.filter((w) => !w.to || Date.parse(w.to) > now).sort((a, b) => WORST[a.level] - WORST[b.level] || Date.parse(a.from) - Date.parse(b.from));
/** With its colour, which its title may not say: "Amber wind warning". A name written with capitals keeps them. */
const coloured = (what: string, level: Warning['level']) => what.toLowerCase().startsWith(`${level} `) ? what : `${cap(level)} ${/[A-Z]/.test(what.slice(1)) ? what : lower(what)}`;
/** "Amber wind warning here", "Yellow flood alert here from tomorrow, 06:00: River Wey, and 1 more". */
export function hereSays([w, ...rest]: Warning[], zone: string, now: number): string {
  if (!w) return ''; const at = w.title.indexOf(': '), [what, where] = at < 0 ? [w.title, ''] : [w.title.slice(0, at), w.title.slice(at)], today = dayAt(zone, now), day = dayAt(zone, w.from);
  return `${coloured(what!, w.level)} here${Date.parse(w.from) <= now ? '' : ` from ${day === today ? '' : `${dayShort(day, today)}, `}${timeAt(zone, w.from)}`}${where}${rest.length ? `, and ${rest.length} more` : ''}`;
}
/** What each place asked about lately had, so that an area stays on the map when its middle has moved off it. The latest from a place stands for that place. */
export type Found = Map<string, { at: number; all: Warning[] }>;
const spotOf = ({ lat, lon }: Spot) => `${lat},${lon}`, nameOf = (w: Warning) => w.id || `${w.title} ${w.from}`;
/** Whether an answer is all there is to say of a place. If not, what it leaves out may still be in force. */
export const whole = (a: Pick<AnswerOf<'weather.warnings'>, 'checked' | 'covered'>) => a.checked || !a.covered;
/** Keeps an answer. One that couldn't be checked all the way is put beside what that place had, not in its stead. */
export function heard(found: Found, spot: Spot, at: number, a: AnswerOf<'weather.warnings'>): void { const k = spotOf(spot), part = `${k}?`; if (whole(a)) found.delete(part); found.set(whole(a) ? k : part, { at, all: a.warnings }); }
/** A ring that ends where it began, which is how the map draws one whole. */
export const closed = (r: number[]) => r[0] === r[r.length - 2] && r[1] === r[r.length - 1] ? r : [...r, ...r.slice(0, 2)];
export const LATELY = 30 * 6e4;
export function allFound(found: Found, now: number): Warning[] { for (const [k, x] of found) if (now - x.at > LATELY) found.delete(k); return stillOn([...new Map([...found.values()].sort((a, b) => a.at - b.at).flatMap((x) => x.all).map((w) => [nameOf(w), w])).values()], now); }
/** Whether a place is inside one of its areas. */
const covers = (w: Warning, { lat, lon }: Spot) => w.areas.some((r) => { let is = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const [a, b, c, d] = [r[i]!, r[i + 1]!, r[j]!, r[j + 1]!]; if (a > lat !== c > lat && lon < (d - b) * (lat - a) / (c - a) + b) is = !is; } return is; });
/** What's known to be in force at a place that hasn't been asked about yet, or couldn't be, or not all of it: what was found there lately, and what's been found nearby and is drawn over it. */
export const hereSoFar = (found: Found, at: Spot, now: number): Warning[] => { const all = allFound(found, now), had = new Set(['', '?'].flatMap((x) => found.get(spotOf(at) + x)?.all ?? []).map(nameOf)); return all.filter((w) => had.has(nameOf(w)) || covers(w, at)); };
/** As the map has one. It draws them again only when an id or a time is new to it, so a colour or an edge that's changed makes a new id. */
export const drawn = (w: Warning): Parameters<Radar['warnings']>[0][number] => ({ id: `${nameOf(w)} ${w.level} ${w.areas.flat().reduce((n, x) => n + x, 0)}`, title: w.title, colour: w.level, onset: w.from, expires: w.to, open: !w.to, rings: w.areas.map(closed) });

/* ---- the map itself ---- */
const styled = new Map<string, Promise<void>>();
const styles = (href: string) => { let had = styled.get(href); if (!had) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; had = new Promise<void>((ok, no) => { l.onload = () => ok(); l.onerror = () => { l.remove(); styled.delete(href); no(new Error('The map’s styles didn’t come.')); }; }); styled.set(href, had); document.head.appendChild(l); } return had; };
/** What the radar last said of a place, for the page beside the map. */
export const seen = signal<Seen | null>(null);
/** The latest there is to put on it, and what puts it on the map that's open. */
let told: OnMap | null = null, put: ((on: OnMap) => void) | null = null;
/** Puts what's newer on the map that's open, or on the one that's being opened as soon as it is. Null once there's no map. */
export const tell = (on: OnMap | null): void => { told = on; ((globalThis as any).zz ??= []).push(`${Math.round(performance.now())} tell ${on ? on.others.map((o) => o.label).join('|') : 'null'} put=${!!put}`); if (on) put?.(on); };
/** The map's middle. It gives the one halfway in degrees, which on a flat map of a round world isn't quite the one halfway up the screen. */
export const middleOf = (s: { zoom: number; centre: Spot | null } | null, tall: number): Spot | null => s?.centre ? { lat: Math.atan(Math.tan(s.centre.lat * Math.PI / 180) * Math.cosh(tall / 256 / 2 ** s.zoom * Math.PI)) * 180 / Math.PI, lon: ((s.centre.lon + 180) % 360 + 360) % 360 - 180 } : null;
/** How long a time someone has moved the map to is left as it is, before the map's brought up to date and back to now. */
const LEFT = 5 * 6e4;
/** Starts it in its card, and gives what puts it away. */
export async function rainMap(card: HTMLElement, first: OnMap, light: boolean, tells: Tells): Promise<() => void> {
  // (named here so that building this app doesn't look for them)
  const at = INFLITE_RADAR, [{ radar }, { tint, TEMP_STOPS }] = await Promise.all([load(() => import(`${at}radar.js`) as Promise<{ radar(card: HTMLElement, o: Options): Radar }>), load.quietly(() => import(`${at}rainmap.js`) as Promise<{ TEMP_STOPS: unknown; tint(c: number, stops: unknown): number[] }>), styles(`${at}radar.css`)]);
  let on = told ?? first; const zid = Math.random().toString(36).slice(2, 5); ((globalThis as any).zz ??= []).push(`${Math.round(performance.now())} made ${zid} told=${!!told}`); const { lat, lon } = on.f, warm = (c: number) => ({ temp: degrees(c, on.u), colour: tint(c, TEMP_STOPS) });
  const r = radar(card, { lat, lon, full: false, explore: true, light, time: (t) => timeAt(on.f.zone, t), day: (t) => { const day = dayAt(on.f.zone, t), today = dayAt(on.f.zone, Date.now()); return day === today ? '' : dayName(day, today); }, miles: () => on.u.distance === 'mi', temp: (c) => degrees(c, on.u), tempUnit: () => on.u.temp === 'f' ? '°F' : '°C', windNum: (k) => Math.round(inSpeed(k, on.u)), windUnit: () => speed(0, on.u).slice(2),
    rainSoon: () => soonSays(on.f.soon, Date.now())?.falls !== false, credits: tells.credits });
  const all = (next: OnMap) => {
    const was = on.f; ((globalThis as any).zz ??= []).push(`${Math.round(performance.now())} all ${zid} ${next.others.map((o) => `${o.label}${near(o, next.f) ? '(near)' : ''}`).join('|')}`); on = next; const { f } = on; if (f.lat !== was.lat || f.lon !== was.lon) { r.place(f.lat, f.lon); tells.moved(null); }
    r.mark({ ...warm(f.now.temp), icon: '', name: f.place }); r.others(on.others.filter((p) => !near(p, f)).map((p) => ({ name: p.label, lat: p.lat, lon: p.lon, ...(p.now ? warm(p.now.temp) : { temp: '' }), go: p.open })));
    r.warnings(on.warnings.map(drawn));
  }; all(on); put = all;
  // (made again, for the other theme or other units, or once there's a connection, it's back over its place)
  tells.moved(null);
  // (the map says it in words for a screen reader, once the radar's in, and again as it changes)
  const words = card.querySelector('#radar-said'), look = () => { const says = words?.textContent?.trim(); if (says) seen.value = { lat: on.f.lat, lon: on.f.lon, at: Date.now(), says }; }, o = new MutationObserver(look); if (words) o.observe(words, { childList: true, characterData: true, subtree: true }); look();
  // (it marks itself as being moved, until it's been still for a moment)
  const wrap = card.querySelector<HTMLElement>('.radar-wrap')!; let moving = false; const settled = new MutationObserver(() => { const now = wrap.matches('.exploring-route'); if (moving && !now) { const m = middleOf(r.state(), wrap.clientHeight); if (m) tells.moved(near(m, on.f) ? null : m); } moving = now; }); settled.observe(wrap, { attributeFilter: ['class'] });
  // (left open, it's brought up to date each minute, and as soon as it's looked at again; but not while someone's looking at another time on it)
  const bar = card.querySelector('.radar-bar'), used = ['input', 'keydown', 'click'] as const; let last = 0; const touched = () => { last = Date.now(); }; for (const e of used) bar?.addEventListener(e, touched);
  const fresh = () => { if (!document.hidden && Date.now() - last >= LEFT) r.refresh(); }, each = setInterval(fresh, 6e4); document.addEventListener('visibilitychange', fresh);
  return () => { ((globalThis as any).zz ??= []).push(`${Math.round(performance.now())} end ${zid} mine=${put === all}`); clearInterval(each); document.removeEventListener('visibilitychange', fresh); o.disconnect(); settled.disconnect(); for (const e of used) bar?.removeEventListener(e, touched); if (put === all) put = null; r.destroy(); };
}
