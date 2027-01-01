// A question about their days, answered from facts: what there is is found and added up by InFlite, what may be said of it is written by InFlite, and the model only picks which of those is said first. So nothing on the page can be anything but so. Null, at any point: the question goes on the way it always has, and nothing's lost by it.
import type { Block, Find } from '../../../native/parts-mind.ts';
import { cap, dayAt, dayShort, timeAt } from '../../../parts/words.ts';
import type { Reads } from '../reads.ts';
import { clockOf, flat, type Placed } from '../records.ts';
import { careFor, unwell } from '../mind/coach-care.ts';
import { findOf } from '../mind/looks-day.ts';
import { notesBlock } from '../mind/reply.ts';
import type { Question, Thought } from '../mind/thinking.ts';
import type { Args, Brain, Ctx, Reply } from '../mind/types.ts';
import { wellnessNow } from '../mind/well.ts';
import { unreadNow } from './how-fitness.ts';
import { choose } from './choose.ts';
import { clocked, nameOf, onPut, type Fact } from './facts.ts';
import { knownFrom, type Known } from './gainsaid.ts';
import { answers, kindsIn } from './kinds.ts';
import { FACTS } from './facts-on.ts';
import { NEVER, type Gathered } from './finding.ts';
import { gather } from './find-day.ts';
import { made, sayOf, type Line } from './lines.ts';
import { DAY, type DayIn } from './lines-day.ts';
import { FOUND } from './lines-found.ts'; import { OWN } from './lines-own.ts'; import { ownAsk } from './own-ask.ts'; import { holdFor } from './hold.ts';
import { asksOf } from './small.ts';
import { dayAsk, whichOf, type Asked, type DayAsk } from './sort.ts';
import { doubted, inSoon, tellsToo, thatDay, unnamed, wayIn, type WayIn } from './way-in.ts';
import { without } from './how-out.ts'; import { NOT_AT_BEST } from './how-words.ts';
import { whereFrom } from './where-from.ts';
import type { Asks } from './whole-types.ts';

export interface FactPage { v: 1; /** the day it was made on, as what's "today" on it is that */ day: string; ask: DayAsk; /** those that its lines hold, and all that they came from */ facts: Fact[]; title: Line; under?: Line; why: Line[]; /** all else that's known of what was found, where nobody was sure which of it was asked for (./lines-found.ts) */ more?: Line[]; /** the thing shown that answers it best, by its fact */ lit?: string; /** which look-ups they came from */ looked: { name: string; args: Args; facts: string[] }[]; /** where something has to be over in time, what that was worked out from, by their facts: so that another start can be put to it (./redone.ts) */ fit?: { fixed: string; long: string; way?: string; after?: string } }
/** What was found, where it isn't of the kind that was asked for, or there's something in the question that it says nothing of. It's so, and it isn't the answer: so whoever can answer is given it, and is held to it, and it's only shown where nothing comes of that (../mind/thinking.ts). */
export interface Beside { /** in words, to be answered from */ says: string[]; knows: Known }
/** How long all of it may take, in ms, before InFlite's own pick is what's shown. `sort`: what's waited for to say which sort of question it is, as whoever isn't answered by this has still to wait for the rest. */
export const TAKES = { plain: 6000, fits: 12000, sort: { large: 1500, small: 1200 } } as const;
/** One that wasn't heard from in time is slow or busy, so for this long nobody waits for another: they'd have it to wait for on top of the answer. */
const QUIET = 60_000; let quiet = 0;
const ROWS = 12, KEPT = 24;
/** The facts that some lines hold, and as many of those they came from as are kept: the nearest to them first. One that came from more than are here says so of those that are. */
export function held(lines: readonly Line[], all: readonly Fact[], too: readonly string[] = []): Fact[] { const by = new Map(all.map((f) => [f.id, f])), ids = new Set([...lines.flatMap((l) => l.of), ...too]); for (const id of ids) { const from = by.get(id)?.from; if (from && 'sum' in from) for (const x of from.of) if (ids.size < KEPT) ids.add(x); } return all.filter((f) => ids.has(f.id)).map((f) => 'sum' in f.from ? { ...f, from: { ...f.from, of: f.from.of.filter((x) => ids.has(x)) } } : f); }

/* ---- what it says, as a page ---- */
const wordsOf = (p: FactPage, l: Line): string => sayOf(l, p.facts);
/** What was allowed for, as small quiet words at the foot. */
export const whyOf = (p: Pick<FactPage, 'why' | 'facts'>): string => p.why.map((l) => `${sayOf(l, p.facts).replace(/[.\s]+$/, '')}.`).join(' ');
export function replyOf(p: FactPage, rows: readonly Find[], more: readonly Block[], o: { first?: readonly Block[]; notes?: readonly string[]; keep?: string; next?: readonly string[] } = {}): Reply {
  const why = [whyOf(p), ...(o.notes ?? []).map((x) => x.replace(/[^.?!…]$/, '$&.'))].filter(Boolean).join(' ');
  return { title: wordsOf(p, p.title), ...(p.under ? { says: `${wordsOf(p, p.under).replace(/[.\s]+$/, '')}.` } : {}), blocks: [...o.first ?? [], ...(rows.length ? [{ id: 'rows', b: 'finds' as const, items: [...rows] }] : []), ...(p.more?.length ? [{ id: 'known', b: 'rows' as const, items: p.more.map((l) => ({ id: `known-${l.id}`, time: '', title: wordsOf(p, l) })) }] : []), ...more, ...(why ? [{ id: 'why', b: 'words' as const, text: why, quiet: true as const }] : [])], ...(o.keep ? { keep: o.keep } : {}), next: [...o.next ?? []] };
}

/* ---- where one of its figures is from ---- */
/** What's said of one that's asked about: what it is, and the rest that it was worked out from, in the day's order, just as it's shown when it's held (./where-from.ts). No model, and nothing that wasn't on the page already. Null: it isn't one of its figures. */
export function heldAnswer(p: FactPage, fact: string): Reply | null {
  const w = whereFrom(p, fact); if (!w) return null; const [one] = w.rows, alone = w.rows.length < 2, says = alone ? one!.title === cap(w.says) ? one!.detail : undefined : w.spare;
  return { title: w.says, ...(says ? { says: `${says.replace(/[.\s]+$/, '')}.` } : {}), blocks: [...(alone ? [] : [{ id: 'from', b: 'rows' as const, items: w.rows.map((r) => ({ id: `fig-${r.id}`, time: r.at === undefined ? '' : clockOf(r.at), title: r.title, ...(r.detail ? { detail: r.detail } : {}) })) }]), ...(w.open ? [{ id: 'opens', b: 'chips' as const, items: [{ id: 'opens', ...w.open }] }] : [])], next: [] };
}

/* ---- the question ---- */
/** What's asked, once it's known which sort it is. The reader that's there says so for what's put plainly, and nobody's asked; for the rest it's what was found in it that says (./way-in.ts). One run at the most. Null: it isn't one of these, or nobody can say. */
async function sorted(q: Asked, o: { brain: boolean; asks?: Asks; size: 'large' | 'small'; last?: WayIn['last']; began(a: DayAsk): void; left(): number }): Promise<DayAsk | null> {
  let a = await dayAsk(q); /* (whether something fits has more to it than when it is) */ if (o.last) return a?.want === 'fits' ? null : await wayIn(q, { brain: o.brain, wait: 0, last: o.last }); if (a?.sure && await doubted(q, a)) a = null; if (a) o.began(a); if (a?.sure) return a; const wait = Date.now() < quiet ? 0 : Math.min(TAKES.sort[o.size], o.left()), today = q.r.clock.today; const asks: Asks | undefined = o.asks && (async (x) => { const from = Date.now(), got = await o.asks!(x); if (!got && Date.now() - from >= wait - 50) quiet = Date.now() + QUIET; return got; }); if (!a) return await wayIn(q, { brain: o.brain, wait, ...(asks ? { asks } : {}) });
  // (two things are asked about how long it is from one to the other: with nobody to say, that's what it is, and where it's said to be something else it isn't one of these. Something new to be done on a day is one only where it's said to be, and then nobody's told yes: `sure` stays false)
  const is = asks ? await whichOf(q.asked, asks, wait) : null; if (is === 'other' && a.want !== 'between') return null; if (a.want === 'between' && is !== 'one') return is === 'fits' ? null : { ...a, from: today, to: new Date(Date.parse(today) + 61 * 864e5).toISOString().slice(0, 10), sure: true, /* (said to be none of them, it's for whoever answers it, who's held to how far apart those two are) */ ...(is === 'other' ? { rough: true as const } : {}) }; if (is === 'fits') return { ...a, want: 'fits' };
  // (and with nobody to say, it's what was found, and nobody's asked again)
  return is === 'between' ? null : await wayIn(q, { brain: o.brain && !is, wait: 0 });
}
/** `brain`: null where there's none on this phone. `last`: everything else has come to nothing, so what was found in the question is shown as that, with no run at all. It never throws. */
export async function byFacts(q: Omit<Question, 'brain'> & { brain: Brain | null }, last?: WayIn['last']): Promise<Thought | null> {
  if (!FACTS.on || q.seen || q.change || q.part) return null; const { r, signal, brain, asked } = q, c = r.clock, began = Date.now(), size = brain?.size ?? 'small'; let most: number = TAKES.plain; const left = () => most - (Date.now() - began), asks = brain && !last ? asksOf(brain, signal) : undefined, how = q.how ?? wellnessNow(q);
  try {
    if (careFor(asked, q.before.map((b) => b.asked)) || unwell(asked)) return null; const k: Asked = { asked, on: q.on, r, known: q.known, before: q.before }, ails = (s: string): boolean => flat(without(s, true)) !== flat(s);
    // (with a slow connection nobody waits for their days who may be asking how to boil an egg: it's the model's from there, which looks up what it needs)
    if (brain && !last && !await inSoon(k)) return null;
    // (they've said how they are in the same breath: that comes first, and it goes where it goes without any of this)
    if (ails(asked) && ails(await unnamed(k))) return null; /* (and whoever's told it of anything else that isn't here, be it a death or somebody hurt, isn't answered by what's in the diary) */ if (await tellsToo(k)) return null; /* (“that evening” is the one they've just been told of, and where that isn't known nobody guesses) */ const on = await thatDay(k); if (on === null) return null; k.asked = on; let a = await ownAsk(k).catch(() => null) ?? await sorted(k, { brain: !!brain, size, left, began: (x) => { if (x.want === 'fits') most = TAKES.fits; }, ...(asks ? { asks } : {}), ...(last ? { last } : {}) }); /* (asked what there is to do, when they're free is no answer, whatever it was sorted as: it's InFlite that sorts it then) */ if (asks && a?.want === 'free') { const x = (await holdFor(k).catch(() => null))?.asking; if (x?.list === 'todo' && !x.prop && !x.it && x.kinds.includes('what')) a = await sorted(k, { brain: false, size, left, began: () => undefined, ...(last ? { last } : {}) }); } if (!a || signal.aborted) return null; if (a.want === 'fits') most = TAKES.fits;
    // (nobody who isn't well is told that they can still get their long ride in)
    const room = (x: DayAsk): boolean => x.want === 'fits' || !!x.room; if (room(a) && (how !== 'no' || /* (and where Fitness couldn't be read, nobody knows) */ unreadNow() || /* (nor is there room against what they've said no to: “not before ten”) */ !a.q && !!q.holds?.some((x) => x !== NOT_AT_BEST))) return null;
    const ctx: Ctx = { r, signal, asked, before: [...q.before], ...(q.today ? { today: q.today } : {}), ...(q.how ? { how: q.how } : {}), on: q.on, known: [...q.known], read: q.read, write: async () => null, ...(asks ? { small: (o) => left() < 300 ? Promise.resolve(null) : asks({ ...o, wait: Math.min(o.wait ?? left(), left()) }), size } : {}) };
    const page = async (x: DayAsk): Promise<Thought | null> => { const g = await gather(x, { c: ctx, r, ...(ctx.small ? { asks: ctx.small } : {}), left, busy: (say) => q.found?.([], say) }); if (!g || signal.aborted) return null; if ((r as Partial<Reads>).short?.size) g.input.short = true; g.input.ask = { ...g.input.ask, kinds: x.kinds ?? kindsIn(asked) }; return await pageOf(x, g, { asked, size, left, beside: !!brain && !last, offline: r.offline, ...(ctx.small ? { asks: ctx.small } : {}), last: q.before.findLast((b) => !b.old)?.built?.title, found: (f) => q.found?.(f, undefined, g.picture) }); }, got = await page(a); if (got || last || signal.aborted) return got;
    // (what was asked couldn't be worked out, and there's nobody else to ask: what it was of is there all the same. Whether something still fits has rules of its own to go to first, and what's to be done is nothing to do with whether they're free)
    if (brain || a.want === 'fits' || a.want === 'free') return null; const found = await wayIn(k, { brain: false, wait: 0, last: 'all' }); return found && !room(found) && !signal.aborted ? await page(found) : null;
  } catch { return null; }
}
/** The hours of each thing, from the one to the other in one line, and the facts of them that it's said for: “X is until 12:00 on Friday” by itself would have all that afternoon taken. */
function hoursOf(x: DayIn, all: readonly Fact[]): { says: string[]; ids: ReadonlySet<string> } {
  const its = [x.it, x.then, x.still, x.coming, x.going, x.over, ...x.list ?? [], ...x.two ?? [], ...x.timed, ...(x.people ?? []).map((p) => p.seen)].flatMap((t) => t?.at && t.ends && t.day && !t.maybe ? [t] : []), lines = its.map((t) => `${t.name.put} is from ${t.at!.put} to ${t.ends!.put} ${t.ends!.put.includes(' on ') || !/^[\d:]+$/.test(t.ends!.put) ? `, and begins ${onPut(t.day!.put)}` : onPut(t.day!.put)}.`.replace(' ,', ',')), same = new Set(its.flatMap((t) => [t.at!.says, t.ends!.says])); return { says: lines, ids: new Set(all.filter((f) => f.kind === 'time' && same.has(f.says)).map((f) => f.id)) };
}
/** What was found, said. Null: nothing can be said of it that answers them. */
async function pageOf(a: DayAsk, g: Gathered, o: { asked: string; /** there's somebody else to answer it, where this doesn't */ beside: boolean; size: 'large' | 'small'; offline: boolean; asks?: Asks; left(): number; last: string | undefined; found(f: Find[]): void }): Promise<Thought | null> {
  const input: DayIn = g.input, { c } = input, lacks = a.lacks && nameOf(a.lacks); if (lacks) input.of.lacks = g.facts.add({ kind: 'quote', value: { text: lacks }, of: 'What you said', put: `“${lacks}”`, says: `You said “${lacks}”`, from: { set: 'words' }, use: 1 }); const all = g.facts.all(), lines = (x: DayIn) => made([...DAY, ...FOUND, ...OWN], x, `${o.asked} ${c.today}`, all, o.last), titles = lines(input).filter((l) => l.role === 'title'); if (!titles.length) return null; const shows = (m: Placed): Find => ({ ...findOf(m, c), ...(m.day === NEVER ? { detail: 'No date' } : /* (what's late is in today's list, and isn't for today) */ m.slot === 'to-do' && m.due && m.due < c.today && m.day <= c.today ? { detail: `Late, it was for ${dayShort(m.due, c.today)}` } : /* (begun the night before, and over that day) */ m.slot === 'all-day' && clocked(m) && m.until && dayAt(c.zone, m.until) === m.day ? { detail: `${cap(dayShort(m.day, c.today))}, until ${timeAt(c.zone, m.until)}` } : {}) }); o.found(g.rows.slice(0, 6).map((x) => shows(x.m)));
  const things = g.rows.flatMap((x) => g.facts.get(x.f) ?? []), got = await choose({ asked: o.asked, want: a.want, titles, things, facts: all, size: o.size, left: o.left, ...(o.asks && !input.of.lacks && !(o.beside && a.rough) ? { asks: o.asks } : {}) }), { show } = got, /* (nothing's called what they've said, and that's what's large: what's nearest, or on that day, is under it) */ no: Line | undefined = input.of.lacks && { id: 'lacks.0', text: ['Nothing was found for ', { f: input.of.lacks.id }], of: [input.of.lacks.id], role: 'title', rank: 1 }, title = a.slip ? got.title : no ?? got.title, rest = lines({ ...input, title: got.title }), under = no ? a.slip ? { ...no, role: 'under' as const } : { ...got.title, role: 'under' as const } : rest.find((l) => l.role === 'under' && sayOf(l, all) !== sayOf(title, all)), why = rest.filter((l) => l.role === 'why'), had = new Set([...title.of, ...under?.of ?? []]), more = rest.filter((l) => l.role === 'more' && (l.of.some((x) => !had.has(x)) || !l.of.length));
  const rows = (show ? g.rows.filter((x) => show.includes(x.f)) : g.rows).slice(0, ROWS), lit = show?.[0] ?? rows.find((x) => got.title.of.includes(x.f))?.f, { fixed, lasts, way, after } = input.of, fit = a.want === 'fits' && a.q && !input.may && (input.can === 'by' || input.can === 'is') && fixed && lasts ? { fixed: fixed.id, long: lasts.id, ...(way ? { way: way.id } : {}), ...(after ? { after: after.id } : {}) } : undefined, used = held([title, ...(under ? [under] : []), ...why, ...more], all, fit && Object.values(fit));
  const built: FactPage = { v: 1, day: c.today, ask: input.ask, facts: used, title, ...(under ? { under } : {}), why, ...(more.length ? { more } : {}), ...(lit ? { lit } : {}), looked: g.looked.map(({ name, args }) => ({ name, args, facts: used.filter((f) => 'look' in f.from && f.from.look === name).map((f) => f.id) })), ...(fit ? { fit } : {}) };
  const notes = g.change ? notesBlock(g.change) : null, reply = replyOf(built, rows.map((x) => shows(x.m)), g.more, { first: [...g.change?.blocks ?? [], ...(notes ? [notes] : [])], ...(g.change ? { keep: g.change.keep } : { notes: [...g.notes, ...(o.offline ? ['From what this device has kept. You’re offline.'] : [])] }), next: g.next ?? [] });
  const sums = used.filter((f) => !('look' in f.from && ['read_day', 'day', 'now'].includes(f.from.look))).map((f) => 'look' in f.from && f.from.quote ? /* (a letter's own line, as whoever's asked next has it now: “11:32” by itself is of nothing) */ `${f.from.by}: ${f.from.quote}` : `${cap(f.says)}.`); /* (whether something fits is worked out whole, and it's that that was asked) */ const kinds = input.ask.kinds ?? [], hours = hoursOf(input, all), aside = o.beside && a.want !== 'fits' && !a.room && (a.rough || no || a.lacks || !answers(kinds, title, under, input)) ? { says: [...new Set([...hours.says, ...[title, ...(under ? [under] : []), ...more].map((l) => `${cap(sayOf(l, all)).replace(/[.\s]+$/, '')}.`), /* (and the day and the hour of each of them, or whoever's asked can't say when any of them is) */ ...[...used, ...all.filter((f) => 'look' in f.from && f.kind !== 'item' && f.kind !== 'quote')].filter((f) => !hours.ids.has(f.id) && !('set' in f.from) && /* (“Today is today”) */ f.put.toLowerCase() !== f.of?.toLowerCase()).map((f) => `${cap(f.says)}.`)])].slice(0, o.size === 'large' ? 28 : 16), knows: knownFrom(input, kinds) } : undefined;
  return { ...(aside ? { aside } : {}), reply, finds: [], built, facts: [...new Set([...g.lines, ...sums])].slice(0, 18), ...(g.day ? { day: g.day } : {}), ...(g.picture ? { picture: g.picture } : {}), ...(g.change ? { change: g.change } : {})};
}
