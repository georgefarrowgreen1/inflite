// A follow-up that says only what's to be different ("eight", "Sunday", "without the tax papers"): InFlite works it into what waits by itself, at once and with no model, and gives the page its title. After gold, the
// same words are about what's just been kept, and put forward another change to it. Nothing's moved by any of it until they press gold.
import type { Item } from '@inflite/contract';
import type { Block } from '../../../native/parts-mind.ts';
import { load } from '../../../load.ts';
import { MIN, cap, dayAt, lengthName, timeAt } from '../../../parts/words.ts';
import { minutesOf, type Step } from '../records.ts';
import { readWhen, type Clock } from '../when.ts';
import { called, toldBy, wordsIn } from './change.ts';
import { sentences } from './check.ts';
import { notesBlock } from './reply.ts';
import { noting } from './step-from.ts';
import { carried, couldnt, heldTo, takenOver, type Joined, type Waits } from './talk-join.ts';
import { against } from './talk-limits.ts';
import { about, isAt, movedIn, putBy, real } from './talk-puts.ts';
import { clocked, onlyHow, stripped, wanted } from './talk-sort.ts';
import type { Limit } from './talk-types.ts';
import { daySaid, hourSaid } from './talk-words.ts';
import type { Args, Change, Ctx, Found, Minded, Reply } from './types.ts';

/* ---- what's different ---- */
/** How long, as a title or a button says it: "90 minutes", "Two hours". */
const lastsSaid = (n: number): string => n === 60 ? 'an hour' : n < 100 ? `${n} minutes` : n % 60 === 0 && n < 780 ? `${n === 720 ? 'twelve' : hourSaid(n)} hours` : lengthName(n);
/** In their own words, what's not to be there: "the tax papers". */
const LOSE = /^\W*(?:(?:please|ok(?:ay)?|and|but|no|just|actually)[, ]+)*(?:not|without|leave out|leave off|drop|skip|lose|remove|take out|take off|don[’']t (?:do|add|send|include|bother with)|no need for)\s+/i;
const theirs = (asked: string): string => { const m = LOSE.exec(asked) ?? /^\W*(?:leave|take)\s+(?=.+ (?:out|off|away)\W*$)/i.exec(asked); return m ? asked.slice(m[0].length).replace(/\s+(?:out|off|away)\W*$/i, '').replace(/[,.!?\s]*(?:(?:,\s*|\s)(?:please|thanks|then|though))?[.!?\s]*$/i, '').trim() : ''; };
/** Something in what's worked out that's in the way of saying that it works. */
const SNAG = /\boverlaps?\b|\bstill be on\b|\brain\b|\bin the dark\b|\bwhile you[’']d be away\b|\balready\b|\bclash|\btoo\b|\bno gap\b|\bcheck with them\b/i, MOST = 72;
const joinedWith = (day: string, today: string): string => { const d = daySaid(day, today); return /^\d/.test(d) ? `the ${d}` : d; };
/** What the page is called, by what's different: "Eight works", "Without the tax papers". Undefined: nothing is. */
export function titled(was: Change, now: Change, asked: string, c: Clock, notes: readonly string[] = now.notes ?? []): string | undefined {
  const before = new Map(real(was).map((s) => [about(s), s])), after = real(now), here = new Set(after.map(about)), gone = [...before.values()].filter((s) => !here.has(about(s))), words = new Set(wordsIn(now).map((w) => w.id)), quiet = wordsIn(was).filter((w) => !words.has(w.id)).map((w) => toldBy(was, { id: `act~${w.id}` })!), works = notes.some((n) => SNAG.test(n)) ? (s: string) => `${s}, then` : (s: string) => `${s} works`;
  if (gone.length && after.length <= before.size) { const its = theirs(asked), t = its && its.length < 50 ? its : called(before.get(about(gone[0]!))?.item?.title ?? was.from?.find((i) => i.id === gone[0]!.target)?.title ?? 'that'); return `Without ${t}`; }
  const moved = movedIn(was, now, c);
  if (moved.length) {
    const d = moved.find((x) => x.day || x.at) ?? moved[0]!, { y } = d, day = y.day && joinedWith(y.day, c.today), hour = y.at !== undefined ? hourSaid(y.at) : ''; if (d.day && d.at && day && hour) return works(`${cap(day)} at ${hour}`); if (d.day && day) return works(cap(day)); if (d.at && hour) return works(cap(hour)); const n = y.minutes; return n ? `${cap(lastsSaid(n))}, then` : 'Like this, then';
  }
  if (quiet.length) return `${quiet.join(' and ')} won’t be told`; const said = notes.map((n) => sentences(n)[0]?.replace(/\.$/, '') ?? '').find((n) => n && n.length <= MOST);
  return JSON.stringify([was.steps, was.blocks]) === JSON.stringify([now.steps, now.blocks]) ? undefined : said ?? 'Like this, then';
}
/** What the gold button says: where the one thing it does is to move something that's there already, it's when to. */
function goldOf(x: Change, c: Clock): string | undefined { const all = real(x), id = all[0] && about(all[0]), i = (x.from ?? []).find((z) => z.id === id), y = id && putBy(x, c).get(id); if (!y || !i || x.acts?.length || all.some((s) => about(s) !== id || s.do !== 'change' && s.do !== 'move-session')) return undefined; const was = isAt(i, c); return was.day === y.day ? y.at !== undefined && was.at !== undefined && was.at !== y.at ? `Move it to ${hourSaid(y.at)}` : undefined : y.day ? `Move it to ${joinedWith(y.day, c.today)}` : undefined; }
/** The page for something put another way, with nothing of a model's in it. */
export function replyOf(was: Change, now: Change, asked: string, c: Clock, next: string[], keep?: string): Reply | null {
  const old = new Set(was.notes ?? []), notes = (now.notes ?? []).filter(Boolean), first = notes.find((n) => !old.has(n)) ?? notes[0], title = titled(was, now, asked, c, notes); if (!title) return null; const says = first && first.replace(/\.$/, '') !== title ? first : undefined, at: Block | null = notesBlock({ ...now, notes: notes.filter((n) => n !== first) }), gold = keep ?? goldOf(now, c); return { title, ...(says ? { says } : {}), blocks: [...now.blocks, ...(at ? [at] : [])], ...(gold ? { keep: gold } : {}), next };
}

/* ---- by hand ---- */
/** Puts right what goes against something they've said, by code and once for each: "without Ben" takes his message out. */
export const mender = (c: Ctx, change: Change, was: Change, next: string[]) => { let x = change; return async (said: string): Promise<{ change: Change; reply: Reply } | null> => { const got = await (await changes()).amended(x, said, { ...c, asked: said, change: x }); if (!got?.change) return null; const its = await noting(got.change, c.r), r = replyOf(was, its, said, c.r.clock, next); if (!r) return null; x = its; return { change: its, reply: r }; }; };
/** Only of when it is or how long: what can be said of something that's been kept. */
const when = (asked: string, c: Clock, whenTo: typeof import('./looks-change.ts').whenTo) => { const s = stripped(wanted(asked)), { when: w, by } = whenTo(s, c); return onlyHow(s, c) && !w.wrong && (by || w.time || w.day || w.part || w.minutes || w.at) ? { ...w, by } : null; };
const changes = () => load.quietly(() => import('./looks-change.ts'));
/** Null: it isn't something that rules can do, so the model's asked as ever. `c` has what they've said and all that's needed to work it out. */
export async function byHand(c: Ctx, o: { id: string; page?: Minded; wait?: Waits; limits: readonly Limit[] }): Promise<Joined | null> {
  const { page, wait, limits } = o, k = c.r.clock, asked = clocked(c.asked), done = page?.state === 'done' ? page : undefined, no = (f: Found) => couldnt(f.no ?? f.text, [], f.blocks ?? []);
  /** Held to whatever else they've said, which isn't to be forgotten because it was quick. */
  const held = (x: Change, reply: Reply, was: Change) => heldTo({ limits, own: o.id, change: x, reply, clock: k, mend: mender(c, x, was, reply.next) });
  if (done) return onceKept(); if (!wait) return null;
  const got = await (await changes()).amended(wait.change, asked, { ...c, change: wait.change }); if (!got) return null;
  if (!got.change) return got.no || got.text ? { sort: 'ask', takes: true, patch: { sort: 'ask', ...over(wait, no(got)) } } : null;
  const now = await noting(got.change, c.r), r = replyOf(wait.change, now, asked, k, (wait.reply?.next ?? []).slice(0, 2)); if (!r) return { sort: 'ask', takes: true, patch: { sort: 'ask', ...over(wait, { title: 'That’s how it is already', blocks: [], next: [] }) } };
  const its = await held(now, r, wait.change); /* (and what waits is no better where it goes against the same thing: it's never offered beside being told so) */ if ('no' in its && against(limits, wait.change, k).length) return { sort: 'ask', takes: false, patch: { sort: 'ask', reply: its.no, finds: [] } }; return 'no' in its ? { sort: 'ask', takes: true, patch: { sort: 'ask', ...over(wait, its.no) } } : { sort: 'change', takes: true, patch: { sort: 'change', reply: its.reply, change: its.change, finds: got.finds ?? [], ...(its.change.picture ? { picture: its.change.picture } : {}), ...(its.change.day ? { day: its.change.day } : {}), ...carried(wait, now) } };

  /** What's just been kept, put another way: a change to it, which waits as any does. */
  async function onceKept(): Promise<Joined | null> {
    const { move_thing, change_thing, whenTo } = await changes(), x = done!.change, w = when(asked, k, whenTo), steps = x ? real(x) : [], s = steps[0]; if (!x || !w || !s || steps.some((y) => about(y) !== about(s)) || x.acts?.length || done!.unsent || s.do !== 'create' && s.do !== 'change' && s.do !== 'move-session') return null; const all = await c.r.things(), it = all.find((i) => i.id === about(s)); if (!it) return null;
    const day = it.starts ? dayAt(k.zone, it.starts) : it.allDay ?? undefined, to = stripped(wanted(asked)), ctx: Ctx = { r: c.r, signal: c.signal, asked: to, before: c.before, on: c.on, known: c.known, read: c.read, write: c.write, ...(c.today ? { today: c.today } : {}) }, long = w.minutes && !w.by && !w.time && !w.day && !/\b(?:earlier|later|sooner|back|forward|on|by)\b/i.test(asked), a: Args = { what: it.title, ...(day ? { on: day } : {}), ...(long ? { minutes: w.minutes } : { to }) }, f = await (long ? change_thing : move_thing).run(a, ctx);
    // (found by its name, and it has to be this very thing)
    if (!f.change || !f.change.steps.some((y) => y.target === it.id)) return null; const now = await noting(f.change, c.r), v = putBy(now, k).get(it.id) ?? [...putBy(now, k).values()][0], was: Change = { steps: [], blocks: [], keep: '' }, r = replyOf(was, now, asked, k, [], !v ? undefined : long ? `Make it ${lastsSaid(v.minutes ?? w.minutes!)}` : w.time || w.at || v.at !== undefined && !w.day && !w.part ? `Change it to ${hourSaid(v.at!)}` : v.day ? `Move it to ${joinedWith(v.day, k.today)}` : undefined); if (!r) return null;
    const its = await held(now, r, was); return 'no' in its ? { sort: 'ask', takes: false, patch: { sort: 'ask', reply: its.no, finds: [] } } : { sort: 'change', takes: false, patch: { sort: 'change', reply: its.reply, change: its.change, finds: f.finds ?? [], ...(its.change.picture ? { picture: its.change.picture } : {}), ...(its.change.day ? { day: its.change.day } : {}) } };
  }
}
/** It couldn't be, so what waits is as it was, under why. */
const over = (wait: Waits, r: Reply): Partial<Minded> => { const its = takenOver(wait, r); return { ...its, finds: [], reply: { ...its.reply!, ...(r.says ? { says: r.says } : {}), next: r.next } }; };
