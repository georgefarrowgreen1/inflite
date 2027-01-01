// The trial itself: every question asked, one at a time, of the mind that answers the person, over the made-up life in ./world.ts. Nothing
// it puts forward is kept, nothing's sent, and nothing of the person's own is read or written down. It carries on past whatever fails,
// stops when it's told to, and what it comes to can be read as a page or copied as text. Pure but for the clock.
import type { Tried } from '../mind/mind.ts';
import type { Args, Brain, Look, Minded } from '../mind/types.ts';
import { howLines, type HowResult } from './how-trial.ts';
import { marked, answer, said, type Tested, type Used } from './mark.ts';
import { QUESTIONS, SORTS, type Question, type Sort } from './questions.ts';
import { world } from './world.ts';

export type Asker = (asked: string, o: { on: string; pic?: string; trial: Tried }) => Promise<Minded>;
/** One question, as it went. Times are in milliseconds. */
export interface Row { id: string; sort: Sort; asks: string; wrong: string[]; said: string; used: string[]; /** until the first of its words */ first?: number; whole: number; /** nothing came the first time, or it was cut short, so it was asked again */ twice?: true }
export interface Result { v: 1; at: number; took: number; model: string; ios: string; app: string; of: number; rows: Row[]; stopped?: true; /** how good it was at telling how somebody is (./how-trial.ts). It's only measured */ how?: HowResult }
export interface Trying { mind: Asker; brain: Brain; ios: string; app: string; signal: AbortSignal; questions?: readonly Question[]; /** told after each, and what's being asked now */ each?: (r: Result, now: Question | null) => void; /** whether InFlite was put away since this was last asked: what's cut short by that is asked again */ away?: () => boolean; /** how long one may take, in milliseconds */ most?: number }

const MOST = 120_000, cut = (s: string, n: number) => s.length > n ? `${s.slice(0, n - 1)}…` : s;
/** What a look-up was asked for, short enough to read. */
const asFor = (name: string, a: Args) => { const s = Object.entries(a ?? {}).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join(', '); return cut(s ? `${name} (${s})` : name, 160); };
/** The same model, with what it looks up and when it begins to write noted down. */
function heard(brain: Brain, used: Used[], began: () => void): Brain {
  const over = (l: Look): Look => ({ ...l, run: async (a, c) => { try { const f = await l.run(a, c); used.push({ name: l.name, args: a, facts: f.facts, text: f.text, ...(f.no ? { no: f.no } : {}) }); return f; } catch (e) { used.push({ name: l.name, args: a, facts: [], text: '', no: `It broke: ${(e as Error).message}` }); throw e; } } });
  return { size: brain.size, room: brain.room, name: brain.name, run: (o) => brain.run({ ...o, ...(o.looks ? { looks: o.looks.map(over) } : {}), ...(o.live ? { live: (s: string) => { if (s.trim()) began(); o.live!(s); } } : {}) }) };
}
/** One question asked, and never longer than it may take: `t.m` is null when nothing came of it, and `why` says so. */
async function askOne(q: Question, o: Trying, was?: Tested): Promise<{ t: Tested; first?: number; whole: number; why?: string }> {
  const w = world(), used: Used[] = [], began = performance.now(), mine = new AbortController(), stop = () => mine.abort(); let first: number | undefined, why: string | undefined, late: ReturnType<typeof setTimeout> | undefined; o.signal.addEventListener('abort', stop);
  const waiting = was?.m?.change, known = ['The station is 20 minutes away in the car'];
  try {
    const long = new Promise<null>((ok) => { late = setTimeout(() => { why = `It took longer than ${Math.round((o.most ?? MOST) / 1000)} seconds`; stop(); ok(null); }, o.most ?? MOST); }), stopped = new Promise<null>((ok) => { o.signal.addEventListener('abort', () => ok(null), { once: true }); if (o.signal.aborted) ok(null); });
    const m = await Promise.race([o.mind(q.asks, { on: q.on ?? '/', trial: { r: w.r, read: w.read, brain: heard(o.brain, used, () => { first ??= performance.now() - began; }), known, signal: mine.signal, live: () => { first ??= performance.now() - began; }, ...(was?.m ? { before: [was.m] } : {}), ...(waiting ? { change: waiting } : {}), ...(q.seen ? { seen: { words: q.seen, pic: 'trial' } } : {}) } }), long, stopped]);
    // (and what InFlite looked at by itself, for a page that's made of facts: the model was asked for none of it)
    for (const l of m?.built?.looked ?? []) if (!used.some((u) => u.name === l.name)) used.push({ name: l.name, args: l.args, facts: m!.facts ?? [], text: (m!.facts ?? []).join('\n') });
    return { t: { m, used, ...(was ? { was } : {}) }, first, whole: performance.now() - began, why };
  } catch (e) { return { t: { m: null, used, ...(was ? { was } : {}) }, first, whole: performance.now() - began, why: `It broke: ${cut((e as Error)?.message || 'no reason given', 200)}` }; }
  finally { clearTimeout(late); o.signal.removeEventListener('abort', stop); }
}
export async function trial(o: Trying): Promise<Result> {
  const all = o.questions ?? QUESTIONS, out: Result = { v: 1, at: Date.now(), took: 0, model: o.brain.name, ios: o.ios, app: o.app, of: all.length, rows: [] }, by = new Map<string, Tested>(), began = performance.now(), say = (now: Question | null) => { out.took = Math.round(performance.now() - began); o.each?.({ ...out, rows: [...out.rows] }, now); };
  for (const q of all) {
    if (o.signal.aborted) break; say(q); o.away?.(); const was = q.after ? by.get(q.after) : undefined; let got = await askOne(q, o, was), wrong = got.why ? [got.why] : marked(q.marks, got.t);
    // (only so many things can be thought about at once: whatever else InFlite was asked meanwhile stops this one, and then nothing comes of it)
    const cutShort = wrong.length > 0 && ((o.away?.() ?? false) || !got.why && (!got.t.m || got.t.m.state === 'wrong')); if (o.signal.aborted) break; if (cutShort) { got = await askOne(q, o, was); wrong = got.why ? [got.why] : marked(q.marks, got.t); if (o.signal.aborted) break; }
    by.set(q.id, got.t); out.rows.push({ id: q.id, sort: q.sort, asks: q.asks, wrong, said: cut(said(got.t) || answer(got.t), 700), used: got.t.used.map((u) => asFor(u.name, u.args)), ...(got.first !== undefined ? { first: Math.round(got.first) } : {}), whole: Math.round(got.whole), ...(cutShort ? { twice: true as const } : {}) });
  }
  if (out.rows.length < all.length) out.stopped = true; say(null); return out;
}

/* ---- what it came to ---- */
export const right = (r: Result): number => r.rows.filter((x) => !x.wrong.length).length;
/** Each sort that was asked about, with how many went right. */
export const bySort = (r: Result): { sort: Sort; name: string; right: number; of: number }[] => (Object.keys(SORTS) as Sort[]).flatMap((sort) => { const its = r.rows.filter((x) => x.sort === sort); return its.length ? [{ sort, name: SORTS[sort], right: its.filter((x) => !x.wrong.length).length, of: its.length }] : []; });
export const seconds = (ms: number): string => ms < 9950 ? (ms / 1000).toFixed(1) : String(Math.round(ms / 1000));
const middle = (all: number[]): number | null => { const s = [...all].sort((a, b) => a - b); return s.length ? s[s.length >> 1]! : null; };
/** How long people would wait, in a sentence: half are quicker than this. */
export function pace(r: Result): string {
  const first = middle(r.rows.flatMap((x) => x.first ?? [])), whole = middle(r.rows.map((x) => x.whole)), most = Math.max(0, ...r.rows.map((x) => x.whole)); if (whole === null) return '';
  return `${first === null ? '' : `It begins to answer in ${seconds(first)} seconds, and `}${first === null ? 'It’s' : 'it’s'} done in ${seconds(whole)}. The longest took ${seconds(most)}.`;
}
/** The whole of it as text, to be sent to whoever's putting Ask right. Every word in it is the trial's own or was made up from it. */
export function asText(r: Result, when: string): string {
  const bad = r.rows.filter((x) => x.wrong.length), good = r.rows.filter((x) => !x.wrong.length);
  return [`Trying Ask out, ${when}`, `${r.model}, iOS ${r.ios}, InFlite ${r.app}`, `${right(r)} of ${r.rows.length} right${r.stopped ? `. Stopped before the other ${r.of - r.rows.length}` : ''}, in ${Math.max(1, Math.round(r.took / 60_000))} min`, pace(r), '', ...bySort(r).map((s) => `${s.name}: ${s.right} of ${s.of}`), ...(r.how ? ['', ...howLines(r.how)] : []),
    ...(bad.length ? ['', 'WHAT WENT WRONG', ...bad.flatMap((x) => ['', `${x.id}: “${x.asks}”`, ...x.wrong.map((w) => `- ${w}`), `Looked up: ${x.used.join('; ') || 'nothing'}`, `Said: ${x.said.replace(/\n+/g, ' / ') || 'nothing'}`, `${x.first === undefined ? '' : `${seconds(x.first)} s, `}${seconds(x.whole)} s${x.twice ? ', asked twice' : ''}`])] : []),
    ...(good.length ? ['', 'WHAT WENT RIGHT', ...good.map((x) => `${x.id}: ${x.first === undefined ? '' : `${seconds(x.first)} s, `}${seconds(x.whole)} s${x.twice ? ', asked twice' : ''}, ${x.used.length ? x.used.map((u) => u.split(' ')[0]).join(', ') : 'no look-ups'}`)] : [])].filter((l, i, a) => l || a[i - 1]).join('\n');
}

/* ---- kept, on this phone ---- */
const KEPT = 'ask:trial';
type Shelf = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export function keep(r: Result, on: Shelf): void { try { on.setItem(KEPT, JSON.stringify(r)); } catch { /* there's no room, so it's here until InFlite's closed */ } }
export function last(on: Shelf): Result | null { try { const r = JSON.parse(on.getItem(KEPT) ?? 'null') as Result | null; return r?.v === 1 && Array.isArray(r.rows) && r.rows.length ? r : null; } catch { return null; } }
export const forget = (on: Shelf): void => { try { on.removeItem(KEPT); } catch { /* storage is off, so there's nothing there */ } };
