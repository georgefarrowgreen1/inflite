// What the status page says of InFlite. It's asked at an address of its own, so that there's an answer when InFlite can't give one. Nothing here draws.
// It's only ever asked by its own page here, or once something has failed: an ordinary visit asks it nothing.
import type { CallFailed } from '../data.ts';
import { whenSaid } from './said.ts';
import { ago, count, dayAt, dayShort, timeAt } from './words.ts';

const LIVE = 'https://status2.inflite.ai', NEXT = 'https://status.2-next.inflite.ai';
// (it keeps this address when it's given status.inflite.ai too, so it's right before InFlite moves, after, and if it goes back)
const PAGES = new Map([['2.inflite.ai', LIVE], ['inflite.ai', LIVE], ['weather.inflite.ai', LIVE], ['2-next.inflite.ai', NEXT], ['1.2-next.inflite.ai', NEXT], ['1-weather.2-next.inflite.ai', NEXT]]);
/** Where the status page is, for InFlite at this address. Null where there isn't one. */
export const statusAt = (hostname: string): string | null => PAGES.get(hostname) ?? null;

/* ---- what it says ---- */
// (the shape of the status page's own `now`, packages/contract/src/status.ts. It's another site's answer, so it's looked over before it's believed)
const PARTS = ['fine', 'slow', 'down', 'unknown'] as const, STATES = ['fine', 'some', 'down', 'works', 'unknown'] as const;
export interface Part { id: string; name: string; state: typeof PARTS[number]; group: 'own' | 'relies' }
export interface Standing { at: string | null; state: typeof STATES[number]; say: string; parts: Part[]; incident?: { title: string; words: string; since: string; url?: string }; works?: { title: string; from: string; to: string } }
type Loose = Record<string, unknown>;
const thing = (x: unknown): Loose | null => x && typeof x === 'object' ? x as Loose : null, words = (x: unknown) => typeof x === 'string' ? x.trim() : '', when = (x: unknown) => typeof x === 'string' && !Number.isNaN(Date.parse(x)) ? x : null;
/** What came, or null if it isn't what the status page says. Anything in it that isn't known here is `unknown`, never fine. */
export function read(x: unknown): Standing | null {
  const o = thing(x), say = words(o?.say); if (!o || !say || !Array.isArray(o.parts)) return null; const i = thing(o.incident), w = thing(o.works), since = when(i?.since), from = when(w?.from), to = when(w?.to);
  return { at: when(o.at), say, state: STATES.find((s) => s === o.state) ?? 'unknown',
    parts: o.parts.flatMap((p: unknown): Part[] => { const q = thing(p), id = words(q?.id), name = words(q?.name); return id && name ? [{ id, name, state: PARTS.find((s) => s === q!.state) ?? 'unknown', group: q!.group === 'relies' ? 'relies' : 'own' }] : []; }),
    ...(since && words(i!.title) ? { incident: { title: words(i!.title), words: words(i!.words), since, url: words(i!.url) } } : {}), ...(from && to && words(w!.title) ? { works: { title: words(w!.title), from, to } } : {}) };
}
/** A page of the status page's own, from what it said. Never anywhere else. */
export const pageAt = (page: string, url = '/') => { try { const u = new URL(url, page); return u.origin === page ? u.href : `${page}/`; } catch { return `${page}/`; } };

/* ---- asking it ---- */
const KEPT = 60e3, TRIED = 10e3, LONGEST = 10e3;
export type AskStatus = (o?: { /** whatever was said a moment ago */ again?: boolean; /** how long this one waits for it, in ms: ten seconds at the very most */ most?: number }) => Promise<Standing | null>;
/** Asks what it says now, as nobody in particular. An answer does for a minute, and one asking for everybody at once. Null: it can't be reached, or there isn't one. */
export function asker(d: { at(): string | null; fetch(url: string, init: RequestInit): Promise<Response>; now(): number }): AskStatus {
  let had: Standing | null = null, got = -Infinity, going: Promise<Standing | null> | null = null;
  const ask = async (page: string) => {
    try { const r = await d.fetch(`${page}/now.json`, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: AbortSignal.timeout(LONGEST) }); had = r.ok ? read(await r.json()) : null; } catch { had = null; } got = d.now(); return had;
  };
  return async ({ again = false, most = 3000 } = {}) => {
    const page = d.at(), age = d.now() - got; if (!page) return null; if (!going && !again && age >= 0 && age < (had ? KEPT : TRIED)) return had;
    // (one that waits less doesn't end it for the others, and what comes too late for it is kept for whatever asks next)
    going ??= ask(page).finally(() => { going = null; }); let t: ReturnType<typeof setTimeout> | undefined;
    return Promise.race([going, new Promise<null>((ok) => { t = setTimeout(ok, most, null); })]).finally(() => { clearTimeout(t); });
  };
}
/** (with no connection there's nothing to ask) */
export const askStatus = asker({ at: () => navigator.onLine === false ? null : statusAt(location.hostname), fetch: (u, i) => fetch(u, i), now: Date.now });

/* ---- its page here ---- */
export interface Clock { now: number; zone: string }
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1), HERE = 'What’s on this device still works.';
/** The answer /status opens with. `up`: the device has a connection, as far as it knows. `reached`: InFlite answered it last. */
export function verdict({ is, up, reached }: { is: Standing | null; up: boolean; reached: boolean }, { now, zone }: Clock): { state: Standing['state']; title: string; detail: string } {
  if (!up) return { state: 'unknown', title: 'You’re offline', detail: `So this can’t be looked at. ${HERE}` };
  if (!is) return reached ? { state: 'unknown', title: 'We can’t tell just now', detail: 'The status page isn’t answering, but InFlite is.' } : { state: 'unknown', title: 'Nothing can be reached from here', detail: `Check your connection. ${HERE}` };
  const looked = is.at ? `Looked at ${low(ago(is.at, now, zone))}.` : 'Nothing’s been looked at yet.', known = is.state === 'down' || is.state === 'works' || is.parts.some((p) => p.id === 'open' && p.state === 'down');
  return { state: is.state, title: is.say, detail: reached ? looked : known ? `${looked} ${HERE}` : `${looked} But this device can’t reach InFlite. What’s on it still works.` };
}
/** The parts to name: InFlite's own first. When nothing can be told, that's been said, and isn't said of each. */
export const notFine = (is: Standing) => { const all = is.parts.filter((p) => p.state !== 'fine' && !(is.state === 'unknown' && p.state === 'unknown')); return [...all.filter((p) => p.group === 'own'), ...all.filter((p) => p.group === 'relies')]; };
/** "Since 14:02", "Since yesterday at 23:10", "Since 3 March at 09:00" */
export const spell = (since: string, { now, zone }: Clock) => `Since ${dayAt(zone, since) === dayAt(zone, now) ? timeAt(zone, since) : whenSaid(since, zone, now).replace(/^on /, '')}`;

/* ---- the shell's line ---- */
const until = (to: string, { now, zone }: Clock) => { const day = dayShort(dayAt(zone, to), dayAt(zone, now)); return `${timeAt(zone, to)}${day === 'today' ? '' : day === 'tomorrow' ? ' tomorrow' : ` on ${day}`}`; };
/** What's said while it's InFlite that isn't answering. `unsent`: how many changes are waiting. */
export function line(is: Standing, unsent: number, clock: Clock): string {
  const w = is.works, on = is.state === 'works' && w && Date.parse(w.from) <= clock.now && clock.now < Date.parse(w.to);
  return `${on ? `InFlite’s being worked on until ${until(w.to, clock)}.` : 'InFlite isn’t answering.'} What’s here still works, and ${unsent ? `${count(unsent, 'change')} will be sent when it’s back` : 'what you change will be sent'}.`;
}

/* ---- under what failed ---- */
/** Which of InFlite's parts answers for what's at an address, for a screen that hasn't said. */
const partAt = (path: string) => /^\/(people\/)?mail(\/|$)/.test(path) ? 'mail' : /^\/(people\/(chat|group)|chats?)(\/|$)/.test(path) ? 'chat' : /^\/(settings\/)?connections(\/|$)/.test(path) ? 'live' : 'day';
/** What a failure can be put down to: that part, opening InFlite, or knowing who's asking. Something from outside is only its own source's. None: it isn't a fault. */
export function restsOn(code: CallFailed['code'], path: string, part?: string): string[] {
  if (code === 'source_down') return part ? [part] : /^\/weather(\/|$)/.test(path) ? ['x-weather'] : /^\/money(\/|$)/.test(path) ? ['x-prices'] : [];
  return code === 'offline' || code === 'busy' || code === 'broken' ? [part ?? partAt(path), 'open', 'signin'] : [];
}
/** `answers`: the status page does, so it isn't this device's connection. `down`: it says that what this rests on isn't working. */
export interface Wrong { answers: boolean; down: boolean }
export async function wrong(code: CallFailed['code'], path: string, part?: string, ask: AskStatus = askStatus): Promise<Wrong> {
  const on = restsOn(code, path, part), is = on.length ? await ask() : null; return { answers: !!is, down: !!is?.parts.some((p) => p.state === 'down' && on.includes(p.id)) };
}
