// A question about their days, answered from facts: what there is is found and added up by InFlite, what may be said of it is written by InFlite, and the model only picks which of those is said first. So nothing on the page can be anything but so. Null, at any point: the question goes on the way it always has, and nothing's lost by it.
import type { Block, Find } from '../../../native/parts-mind.ts';
import { cap, dayAt, dayShort, timeAt } from '../../../parts/words.ts';
import type { Reads } from '../reads.ts';
import { clockOf, type Placed } from '../records.ts';
import { careFor, unwell } from '../mind/coach-care.ts';
import { findOf } from '../mind/looks-day.ts';
import { notesBlock } from '../mind/reply.ts';
import type { Question, Thought } from '../mind/thinking.ts';
import type { Args, Brain, Ctx, Reply } from '../mind/types.ts';
import { wellnessNow } from '../mind/well.ts';
import { unreadNow } from './how-fitness.ts';
import { choose } from './choose.ts';
import { clocked, type Fact } from './facts.ts';
import { FACTS } from './facts-on.ts';
import { NEVER, type Gathered } from './finding.ts';
import { gather } from './find-day.ts';
import { made, sayOf, type Line } from './lines.ts';
import { DAY, type DayIn } from './lines-day.ts';
import { asksOf } from './small.ts';
import { dayAsk, whichOf, type DayAsk } from './sort.ts';
import { whereFrom } from './where-from.ts';
import type { Asks } from './whole-types.ts';

export interface FactPage { v: 1; /** the day it was made on, as what's "today" on it is that */ day: string; ask: DayAsk; /** those that its lines hold, and all that they came from */ facts: Fact[]; title: Line; under?: Line; why: Line[]; /** the thing shown that answers it best, by its fact */ lit?: string; /** which look-ups they came from */ looked: { name: string; args: Args; facts: string[] }[]; /** where something has to be over in time, what that was worked out from, by their facts: so that another start can be put to it (./redone.ts) */ fit?: { fixed: string; long: string; way?: string; after?: string } }
/** How long all of it may take, in ms, before InFlite's own pick is what's shown. `sort`: what's waited for to say which sort of question it is, as whoever isn't answered by this has still to wait for the rest. */
export const TAKES = { plain: 6000, fits: 12000, sort: { large: 2500, small: 1800 } } as const;
const ROWS = 12, KEPT = 24;
/** The facts that some lines hold, and as many of those they came from as are kept: the nearest to them first. One that came from more than are here says so of those that are. */
export function held(lines: readonly Line[], all: readonly Fact[], too: readonly string[] = []): Fact[] { const by = new Map(all.map((f) => [f.id, f])), ids = new Set([...lines.flatMap((l) => l.of), ...too]); for (const id of ids) { const from = by.get(id)?.from; if (from && 'sum' in from) for (const x of from.of) if (ids.size < KEPT) ids.add(x); } return all.filter((f) => ids.has(f.id)).map((f) => 'sum' in f.from ? { ...f, from: { ...f.from, of: f.from.of.filter((x) => ids.has(x)) } } : f); }

/* ---- what it says, as a page ---- */
const wordsOf = (p: FactPage, l: Line): string => sayOf(l, p.facts);
/** What was allowed for, as small quiet words at the foot. */
export const whyOf = (p: Pick<FactPage, 'why' | 'facts'>): string => p.why.map((l) => `${sayOf(l, p.facts).replace(/[.\s]+$/, '')}.`).join(' ');
export function replyOf(p: FactPage, rows: readonly Find[], more: readonly Block[], o: { first?: readonly Block[]; notes?: readonly string[]; keep?: string; next?: readonly string[] } = {}): Reply {
  const why = [whyOf(p), ...(o.notes ?? []).map((x) => x.replace(/[^.?!…]$/, '$&.'))].filter(Boolean).join(' ');
  return { title: wordsOf(p, p.title), ...(p.under ? { says: `${wordsOf(p, p.under).replace(/[.\s]+$/, '')}.` } : {}), blocks: [...o.first ?? [], ...(rows.length ? [{ id: 'rows', b: 'finds' as const, items: [...rows] }] : []), ...more, ...(why ? [{ id: 'why', b: 'words' as const, text: why, quiet: true as const }] : [])], ...(o.keep ? { keep: o.keep } : {}), next: [...o.next ?? []] };
}

/* ---- where one of its figures is from ---- */
/** What's said of one that's asked about: what it is, and the rest that it was worked out from, in the day's order, just as it's shown when it's held (./where-from.ts). No model, and nothing that wasn't on the page already. Null: it isn't one of its figures. */
export function heldAnswer(p: FactPage, fact: string): Reply | null {
  const w = whereFrom(p, fact); if (!w) return null; const [one] = w.rows, alone = w.rows.length < 2, says = alone ? one!.title === cap(w.says) ? one!.detail : undefined : w.spare;
  return { title: w.says, ...(says ? { says: `${says.replace(/[.\s]+$/, '')}.` } : {}), blocks: [...(alone ? [] : [{ id: 'from', b: 'rows' as const, items: w.rows.map((r) => ({ id: `fig-${r.id}`, time: r.at === undefined ? '' : clockOf(r.at), title: r.title, ...(r.detail ? { detail: r.detail } : {}) })) }]), ...(w.open ? [{ id: 'opens', b: 'chips' as const, items: [{ id: 'opens', ...w.open }] }] : [])], next: [] };
}

/* ---- the question ---- */
/** What's asked, once it's known which sort it is. Null: it isn't one of these, or nobody can say. */
async function sorted(a: DayAsk, asked: string, asks: Asks | undefined, size: 'large' | 'small', today: string, left: () => number): Promise<DayAsk | null> {
  if (a.sure) return a; const on = a.on ?? [], is = asks ? await whichOf(asked, asks, Math.min(TAKES.sort[size], left())) : null;
  // (two things are asked about how long it is from one to the other: with nobody to say, that's what it is, and where it's said to be something else it isn't one of these. Something new to be done on a day is one only where it's said to be, and then nobody's told yes: `sure` stays false)
  if (a.want === 'between') return is === 'between' || is === null ? { ...a, from: today, to: new Date(Date.parse(today) + 61 * 864e5).toISOString().slice(0, 10), sure: true } : null; return is === 'fits' ? { ...a, want: 'fits' } : null;
}
/** `brain`: null where there's none on this phone. It never throws. */
export async function byFacts(q: Omit<Question, 'brain'> & { brain: Brain | null }): Promise<Thought | null> {
  if (!FACTS.on || q.seen || q.change || q.part) return null; const { r, signal, brain, asked } = q, c = r.clock, began = Date.now(), size = brain?.size ?? 'small'; let most: number = TAKES.plain; const left = () => most - (Date.now() - began), asks = brain ? asksOf(brain, signal) : undefined;
  try {
    if (careFor(asked, q.before.map((b) => b.asked)) || unwell(asked)) return null; const first = await dayAsk({ asked, on: q.on, r, known: q.known, before: q.before }); if (!first || signal.aborted) return null; if (first.want === 'fits') most = TAKES.fits; const a = await sorted(first, asked, asks, size, c.today, left); if (!a || signal.aborted) return null;
    // (nobody who isn't well is told that they can still get their long ride in)
    if (a.want === 'fits' && ((q.how ?? wellnessNow(q)) !== 'no' || /* (and where Fitness couldn't be read, nobody knows) */ unreadNow())) return null;
    const ctx: Ctx = { r, signal, asked, before: [...q.before], ...(q.today ? { today: q.today } : {}), ...(q.how ? { how: q.how } : {}), on: q.on, known: [...q.known], read: q.read, write: async () => null, ...(asks ? { small: (o) => left() < 300 ? Promise.resolve(null) : asks({ ...o, wait: Math.min(o.wait ?? left(), left()) }), size } : {}) };
    const g = await gather(a, { c: ctx, r, ...(ctx.small ? { asks: ctx.small } : {}), left, busy: (say) => q.found?.([], say) }); if (!g || signal.aborted) return null; if ((r as Partial<Reads>).short?.size) g.input.short = true;
    return await pageOf(a, g, { asked, size, left, offline: r.offline, ...(ctx.small ? { asks: ctx.small } : {}), last: q.before.findLast((b) => !b.old)?.built?.title, found: (f) => q.found?.(f, undefined, g.picture) });
  } catch { return null; }
}
/** What was found, said. Null: nothing can be said of it that answers them. */
async function pageOf(a: DayAsk, g: Gathered, o: { asked: string; size: 'large' | 'small'; offline: boolean; asks?: Asks; left(): number; last: string | undefined; found(f: Find[]): void }): Promise<Thought | null> {
  const input: DayIn = g.input, { c } = input, all = g.facts.all(), lines = (x: DayIn) => made(DAY, x, `${o.asked} ${c.today}`, all, o.last), titles = lines(input).filter((l) => l.role === 'title'); if (!titles.length) return null; const shows = (m: Placed): Find => ({ ...findOf(m, c), ...(m.day === NEVER ? { detail: 'No date' } : /* (begun the night before, and over that day) */ m.slot === 'all-day' && clocked(m) && m.until && dayAt(c.zone, m.until) === m.day ? { detail: `${cap(dayShort(m.day, c.today))}, until ${timeAt(c.zone, m.until)}` } : {}) }); o.found(g.rows.slice(0, 6).map((x) => shows(x.m)));
  const things = g.rows.flatMap((x) => g.facts.get(x.f) ?? []), got = await choose({ asked: o.asked, want: a.want, titles, things, facts: all, size: o.size, left: o.left, ...(o.asks ? { asks: o.asks } : {}) }), { title, show } = got, rest = lines({ ...input, title }), under = rest.find((l) => l.role === 'under' && sayOf(l, all) !== sayOf(title, all)), why = rest.filter((l) => l.role === 'why');
  const rows = (show ? g.rows.filter((x) => show.includes(x.f)) : g.rows).slice(0, ROWS), lit = show?.[0] ?? rows.find((x) => title.of.includes(x.f))?.f, { fixed, lasts, way, after } = input.of, fit = a.want === 'fits' && a.q && !input.may && (input.can === 'by' || input.can === 'is') && fixed && lasts ? { fixed: fixed.id, long: lasts.id, ...(way ? { way: way.id } : {}), ...(after ? { after: after.id } : {}) } : undefined, used = held([title, ...(under ? [under] : []), ...why], all, fit && Object.values(fit));
  const built: FactPage = { v: 1, day: c.today, ask: input.ask, facts: used, title, ...(under ? { under } : {}), why, ...(lit ? { lit } : {}), looked: g.looked.map(({ name, args }) => ({ name, args, facts: used.filter((f) => 'look' in f.from && f.from.look === name).map((f) => f.id) })), ...(fit ? { fit } : {}) };
  const notes = g.change ? notesBlock(g.change) : null, reply = replyOf(built, rows.map((x) => shows(x.m)), g.more, { first: [...g.change?.blocks ?? [], ...(notes ? [notes] : [])], ...(g.change ? { keep: g.change.keep } : { notes: [...g.notes, ...(o.offline ? ['From what this device has kept. You’re offline.'] : [])] }), next: g.next ?? [] });
  const sums = used.filter((f) => !('look' in f.from && ['read_day', 'day', 'now'].includes(f.from.look))).map((f) => 'look' in f.from && f.from.quote ? /* (a letter's own line, as whoever's asked next has it now: “11:32” by itself is of nothing) */ `${f.from.by}: ${f.from.quote}` : `${cap(f.says)}.`); return { reply, finds: [], built, facts: [...new Set([...g.lines, ...sums])].slice(0, 18), ...(g.day ? { day: g.day } : {}), ...(g.picture ? { picture: g.picture } : {}), ...(g.change ? { change: g.change } : {})};
}
