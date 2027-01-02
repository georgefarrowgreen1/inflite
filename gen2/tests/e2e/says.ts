// What says.test.ts stands on: the answers a device may go on trusting, everyone's live stream, and what they'd make of it. After each change it
// reads those answers again for everybody, and any that's different must have been spoken for: a note, to that person, about something the answer depends on.
//
//   const w = await watching(s, [maya, tom], usual(…))   everyone's stream open, what's theirs brought up to date as a device does it, and every answer read once
//   await w.step('items.change', () => …)               makes a change, waits for the last of what it's said, and reads everything again: a Step
//   w.also(['items.get', '/v2/items/itm_…'])             one more answer to watch, for all of them
import type { AnswerOf, Item, LiveNote, RouteName } from '@inflite/contract';
import { goodFor, newest } from '../../packages/client/src/trust.ts'; import { addDays, dayAt, weekday } from '../../app/src/parts/words.ts';
import { ZONE, type Someone } from './scene.ts'; import type { Stack } from './stack.ts';

/** What's moved, as the page writes it down: a kind that's counted, or a type of thing, with a star for one that nobody knows the type of. */
type On = string; const EVERY = 'item:*';
export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ---- everyone, listening ---- */
export interface Ear { who: Someone; notes: LiveNote[]; /** the last note's time */ at: number; open: boolean; ws: WebSocket; /** how far it has caught up, and what type each thing here is */ seqs: Map<string, number>; types: Map<string, Item['type']> }
export async function listen(s: Stack, who: Someone): Promise<Ear> {
  const ws = new WebSocket(`${s.url.replace('http', 'ws')}/v2/live`, { headers: { cookie: who.cookie, origin: s.url, 'cf-connecting-ip': '192.0.2.200' } } as unknown as string[]), ear: Ear = { who, notes: [], at: 0, open: true, ws, seqs: new Map(), types: new Map() };
  ws.addEventListener('message', (e) => { const n = JSON.parse(String(e.data)) as LiveNote; if (n.t !== 'hello') { ear.notes.push(n); ear.at = Date.now(); } /* (its page puts everything away with this, and the stream may take a moment more to close) */ if (n.t === 'signed-out') ear.open = false; }); ws.addEventListener('close', () => { ear.open = false; });
  await new Promise<void>((yes, no) => { ws.addEventListener('open', () => yes()); ws.addEventListener('error', () => no(new Error(`${who.name}’s stream was refused.`))); }); return ear;
}

/* ---- the answers that may be trusted ---- */
export type Asked = [route: RouteName, path: string];
/** What the page goes by, as it asks: packages/client/src/trust.ts's own table. */
const goodOf = ([route, path]: Asked) => { const query = Object.fromEntries(new URLSearchParams(path.split('?')[1])), g = goodFor(route, { query }); if (!g) throw new Error(`${route} isn’t one that’s trusted, so there’s nothing to watch: take it out of says.ts.`); return g; };
/** An answer without what's the time now, or where it was read from, and nothing anybody did: a row's own actions say when it'd be ticked or paid, somebody nobody's kept is made up as they're asked for, and when a connection last looked and next will move by themselves (so it's whether there's one). The hours of a day's weather begin with this one. */
export function plain(v: unknown, at = ''): unknown {
  if (Array.isArray(v)) return v.map((x) => plain(x, at)); if (!v || typeof v !== 'object') return v; const madeUp = /^(acc|old)_/.test(String((v as { id?: unknown }).id));
  return Object.fromEntries(Object.entries(v).flatMap(([k, x]) => k === 'now' || k === 'request' || (k === 'hours' && at === 'weather') || (at === 'actions' && (k === 'done' || k === 'paid')) || (madeUp && (k === 'created' || k === 'updated')) ? [] : [[k, k === 'lastSync' || k === 'nextSync' ? !!x : plain(x, at === 'actions' ? at : k)]]));
}
/** Where two answers first differ, in words: `days.2.moments.0.title: "a" → "b"` */
export function differs(a: unknown, b: unknown, at = ''): string | null {
  if (Object.is(a, b)) return null; const both = !!a && !!b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b); if (!both) return `${at || 'all of it'}: ${JSON.stringify(a)?.slice(0, 80)} → ${JSON.stringify(b)?.slice(0, 80)}`;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = differs((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], at ? `${at}.${k}` : k); if (d) return d; } return null;
}

/* ---- and the time there was between two looks, from `from` to `to` in ms: what's different for that alone is nobody's doing, and the page goes by its own clock for it (app/src/parts/days.ts) ---- */
interface DayLine { slot: string; id: string; item?: string; title: string; at?: string; until?: string } const isLine = (x: unknown): x is DayLine => !!x && typeof x === 'object' && 'slot' in x, about = (x: DayLine) => x.item ?? x.id;
/** What began, ended or landed then, by what each line of a day is about, and what it's called. */
export type Due = Map<string, string>;
export function dueIn(v: unknown, from: number, to: number, out: Due = new Map()): Due { if (isLine(v)) { if ([v.at, v.until].some((t) => t && Date.parse(t) >= from && Date.parse(t) <= to)) out.set(about(v), v.title); } else if (v && typeof v === 'object') for (const x of Object.values(v)) dueIn(x, from, to, out); return out; }
/** An answer without them: each is another line of its day after it ("over", with no "Leave at 18:35" and no forecast), and with whoever it's with it's been and isn't to come. And without what's said of the weather from then on, once it's another
 *  hour (`hour`), and of the best time to go out, once one's a quarter gone (`quarter`: services/core/src/fitness/sessions.ts). Everything else is still held against what it was. */
interface Gone { due: Due; /** who was to be seen at one of them, as People has it */ met: ReadonlySet<unknown>; hour: boolean; quarter: boolean } type Some = Record<string, unknown>;
function undue(v: unknown, g: Gone, at = ''): unknown {
  if (Array.isArray(v)) return v.flatMap((x: unknown) => (isLine(x) ? g.due.has(about(x)) : (at === 'plans' || at === 'activity') && g.due.has((x as { id: string }).id)) ? [] : [undue(x, g, at)]); if (!v || typeof v !== 'object') return v;
  const x = Object.fromEntries(Object.entries(v).flatMap(([k, y]) => g.quarter && k === 'best' && (!y || typeof y === 'object' && 'from' in y) ? [] : [[k, undue(y, g, k)]])) as Some; return at === 'people' && g.met.has(x.id) ? { ...x, detail: '' } : at === 'weather' && g.hour ? { ...x, say: '' } : x;
}
/** Where two answers first differ for any other reason. `due`: what did, if it's in another answer that it's said. */
export function differsBut(a: unknown, b: unknown, from: number, to: number, due: Due = dueIn(b, from, to, dueIn(a, from, to))): string | null {
  const where = differs(a, b); if (!where) return null; const past = (ms: number) => Math.floor((from - ms) / 36e5) !== Math.floor((to - ms) / 36e5), people = (a as { people?: { id: unknown; detail?: string }[] } | undefined)?.people;
  const g: Gone = { due, met: new Set(Array.isArray(people) ? people.flatMap((p) => [...due.values()].some((t) => p.detail?.startsWith(t)) ? [p.id] : []) : []), hour: past(0), quarter: past(15 * 60e3) }; return due.size || g.hour || g.quarter ? differs(undue(a, g), undue(b, g)) : where;
}

export interface Unsaid { who: string; route: RouteName; path: string; where: string; heard: string[] }
export interface Step { name: string; /** what was said, to whom */ said: { who: string; notes: string[] }[]; /** the answers that are different, and how many people they're different for */ changed: string[]; unsaid: Unsaid[]; /** notes that went out when nobody's answers were any different */ alarm: boolean; ms: number }
export interface Watch { ears: Ear[]; step(name: string, go: () => Promise<unknown>, o?: { /** how long after the last note there's thought to be no more */ still?: number }): Promise<Step>; also(...more: Asked[]): Promise<void>; steps: Step[]; reads: number; close(): void }

export async function watching(s: Stack, all: Someone[], asked: (who: Someone) => Asked[]): Promise<Watch> {
  let n = 0; const get = async (who: Someone, path: string): Promise<unknown> => { for (let turn = 0; ; turn++) {
    // (each from an address of its own: a hundred answers a second is this test's doing and nobody's)
    const at = ++n, r = await fetch(s.url + path, { headers: { cookie: who.cookie, 'cf-connecting-ip': `10.${at >> 16 & 255}.${at >> 8 & 255}.${at & 255}` } }), x = await r.json() as { error?: { code: string } }; if (r.status === 503 && turn < 3) { await wait(300); continue; }
    return plain(r.ok ? x : { refused: x.error?.code }); } };
  /** how many of each one's notes had come when everything was last read */ const reached = new Map<Ear, number>(), ears = await Promise.all(all.map((p) => listen(s, p))), more: Asked[] = [], had = new Map<string, unknown>(), steps: Step[] = []; /** when what's in `had` was asked for; and when everything was last, and had all come */ let hadAt = Date.now(), readAt = hadAt, cameAt = hadAt; const list = (who: Someone) => [...asked(who), ...more], key = (who: Someone, path: string) => `${who.account} ${path}`;
  /** Every answer, for everybody, a few at once. */
  async function read(): Promise<Map<string, unknown>> {
    readAt = Date.now(); for (const e of ears) reached.set(e, e.notes.length); const jobs = ears.filter((e) => e.open).flatMap((e) => list(e.who).map((a) => ({ who: e.who, path: a[1] }))), out = new Map<string, unknown>(); let i = 0;
    await Promise.all(Array.from({ length: 24 }, async () => { for (let j = jobs[i++]; j; j = jobs[i++]) out.set(key(j.who, j.path), await get(j.who, j.path)); })); cameAt = Date.now(); return out;
  }
  /** Catches up as a device does, and gives the types of what it found: each thing's as it is now, and as it was here. */
  async function caughtUp(e: Ear): Promise<Set<On>> {
    const moved = new Set<On>(), of = (id: string) => { const t = e.types.get(id); moved.add(t ? `item:${t}` : EVERY); };
    for (let more = true; more;) {
      const r = await get(e.who, `/v2/sync?since=${encodeURIComponent([...e.seqs].map(([k, v]) => `${k}:${v}`).join(','))}`) as AnswerOf<'sync.pull'>; more = r.more;
      // (they've gone, or have been asked to: there's nothing they may be given)
      if (!r.spaces) return moved;
      for (const x of r.spaces) { if (x.reset) { if (!x.seq) e.seqs.delete(x.space); moved.add(EVERY); } for (const id of x.gone) { of(id); e.types.delete(id); } if (!x.reset || x.seq) e.seqs.set(x.space, x.seq); }
      for (const x of r.spaces) for (const i of x.items) { if (e.types.has(i.id)) of(i.id); moved.add(`item:${i.type}`); e.types.set(i.id, i.type); }
    } return moved;
  }
  const quiet = async (still: number, since: number) => { for (const end = Date.now() + 8000; Date.now() < end; await wait(25)) if (Date.now() - Math.max(since, ...ears.map((e) => e.at)) > still) return; };
  await Promise.all(ears.map(caughtUp)); for (const [k, v] of await read()) had.set(k, v); hadAt = readAt;
  return {
    ears, steps, get reads() { return n; }, close: () => { for (const e of ears) e.ws.close(); },
    async also(...a) { more.push(...a); for (const e of ears) if (e.open) for (const [, path] of a) had.set(key(e.who, path), await get(e.who, path)); },
    async step(name, go, { still = 300 } = {}) {
      const began = Date.now(), from = ears.map((e) => reached.get(e)!); await go(); await quiet(still, Date.now()); const heard = new Map<Ear, Set<On>>(ears.map((e) => [e, new Set()]));
      /** What each has heard since the change, as what it moves. */
      const hear = async () => { await Promise.all(ears.map(async (e, i) => {
        const notes = e.notes.slice(from[i]), to = heard.get(e)!; for (const x of notes) if (x.t === 'changed') { if (x.kind !== 'items') to.add(x.kind); else if (x.seq === undefined) to.add('core'); }
        if (e.open && notes.some((x) => x.t === 'changed' && x.kind === 'items')) for (const t of await caughtUp(e)) to.add(t); })); };
      let now = new Map<string, unknown>(); const again = async () => { await hear(); now = await read(); }; await again();
      const unsaid = () => ears.flatMap((e): Unsaid[] => { const due: Due = new Map(); for (const [route, path] of list(e.who)) if (route === 'day.get') for (const all of [had, now]) dueIn(all.get(key(e.who, path)), hadAt, cameAt, due); return list(e.who).flatMap((a): Unsaid[] => {
        const k = key(e.who, a[1]); if (!e.open || !now.has(k)) return []; const g = goodOf(a), where = differsBut(had.get(k), now.get(k), hadAt, cameAt, due); if (!where) return []; const to = heard.get(e)!;
        // (one that goes by the day it is isn't trusted on the next, whatever's been said)
        if (g.day && dayAt(ZONE, hadAt) !== dayAt(ZONE, cameAt)) return [];
        // (an account that's going is given nothing at all, and coming back has it again. What says so is theirs alone, which is always asked for once there's a note about the account)
        if (to.has('account') && [had.get(k), now.get(k)].some((x) => (x as { refused?: string } | undefined)?.refused === 'not_allowed')) return [];
        return newest(Object.fromEntries([...to].map((x) => [x, 1])), g.from) ? [] : [{ who: e.who.name, route: a[0], path: a[1], where, heard: [...to] }]; }); });
      // (it may still be on its way, as when a queue takes it. What's different goes on being so)
      let left = unsaid(); for (const end = Date.now() + 6000; left.length && Date.now() < end; left = unsaid()) { await wait(400); await hear(); }
      // (what came meanwhile was about something more than was read)
      for (let turn = 0; turn < 3 && ears.some((e) => e.notes.length > reached.get(e)!); turn++) { await quiet(still, 0); await again(); left = unsaid(); }
      const all = [...now].filter(([k, v]) => differs(had.get(k), v)).map(([k]) => k), changed = new Map<string, number>(); for (const k of all) { const path = k.slice(k.indexOf(' ') + 1); changed.set(path, (changed.get(path) ?? 0) + 1); }
      const said = ears.flatMap((e, i) => { const notes = e.notes.slice(from[i]).map((x) => x.t === 'changed' ? `${x.kind}${x.kind === 'items' ? x.seq === undefined ? ' (bare)' : '' : ''}` : x.t); return notes.length ? [{ who: e.who.name, notes }] : []; });
      for (const [k, v] of now) had.set(k, v); hadAt = readAt; now = new Map(); const step: Step = { name, said, changed: [...changed].map(([p, c]) => `${p}${c > 1 ? ` ×${c}` : ''}`), unsaid: left, alarm: !all.length && said.some((x) => x.notes.some((y) => !/^(chat|typing|signed-out)/.test(y))), ms: Date.now() - began }; steps.push(step); return step;
    },
  };
}

/** The answers one of that household has on the device after a while with InFlite: every route in the table, as its pages ask for it. */
export function usual(ids: { items: string[]; people: string[]; sessions?: string[]; rides?: string[]; threads?: string[] }, zone: string) {
  const today = dayAt(zone, Date.now()), monday = addDays(today, 1 - weekday(today)), on = (d: number) => addDays(today, d), q = (o: Record<string, string>) => `?${new URLSearchParams(o)}`;
  const same: Asked[] = [['day.get', `/v2/day${q({ from: today })}`], ['day.get', `/v2/day${q({ from: monday, to: addDays(monday, 14) })}`], ['bin.list', '/v2/bin'], ['journal.list', '/v2/journal'], ['files.room', '/v2/room'], ['people.list', '/v2/people'], ['library.get', '/v2/library'], ['library.get', `/v2/library${q({ kind: 'file' })}`], ['spaces.list', '/v2/spaces'], ['photo.list', '/v2/photos'], ['rules.list', '/v2/rules'], ['weather.choices', '/v2/weather/choices'],
    ...(['event', 'task', 'activity', 'document', 'person', 'trip', 'money', 'place'] as const).map((type): Asked => ['items.list', `/v2/items${q({ type })}`]), ['items.list', '/v2/items'],
    ['fitness.get', '/v2/fitness'], ['fitness.routes', '/v2/fitness/routes'], ['fitness.week', `/v2/fitness/week${q({ from: monday })}`], ['fitness.activities', '/v2/fitness/activities'], ['fitness.progress', `/v2/fitness/progress${q({ from: on(-30), to: on(1) })}`], ['fitness.records', '/v2/fitness/records'], ['fitness.year', `/v2/fitness/years/${today.slice(0, 4)}`], ['fitness.totals', '/v2/fitness/totals'], ['fitness.figures', `/v2/fitness/figures${q({ from: on(-30), to: on(1) })}`], ['fitness.nights', `/v2/fitness/nights${q({ from: on(-14), to: on(1) })}`], ['fitness.heart', `/v2/fitness/heart/${today}`], ['fitness.sources', '/v2/fitness/sources'], ['fitness.numbers', '/v2/fitness/numbers'],
    ['plan.get', `/v2/fitness/plan${q({ from: monday, to: addDays(monday, 28) })}`], ['workouts.list', '/v2/fitness/workouts'], ['season.get', '/v2/fitness/season'], ['astra.home', '/v2/astra'], ['connections.list', '/v2/connections'], ['mail.list', '/v2/mail/threads'], ['mail.list', `/v2/mail/threads${q({ box: 'sent' })}`], ['mail.list', `/v2/mail/threads${q({ box: 'drafts' })}`], ['mail.list', `/v2/mail/threads${q({ box: 'bin' })}`], ['mail.addresses', '/v2/mail/addresses'],
    ...ids.items.map((id): Asked => ['items.get', `/v2/items/${id}`]), ...ids.people.map((id): Asked => ['people.get', `/v2/people/${id}`]), ...(ids.threads ?? []).map((id): Asked => ['mail.thread', `/v2/mail/threads/${encodeURIComponent(id)}`]), ...(ids.sessions ?? []).map((id): Asked => ['session.get', `/v2/fitness/sessions/${id}`]), ...(ids.rides ?? []).flatMap((id): Asked[] => [['fitness.activity', `/v2/fitness/activities/${id}`], ['fitness.after', `/v2/fitness/activities/${id}/after`]])];
  return () => same;
}
