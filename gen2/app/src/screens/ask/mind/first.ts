// The one thing InFlite says first, when it's opened: once a day at most, and only when it's worth interrupting somebody for. Whether it is,
// and what would be done about it, are worked out by InFlite's own sums; the model only puts it into words, which are checked as any answer's
// are. It's a line on Today with a change that waits, and never anything done. No amounts, and nothing about their heart or sleep in figures.
import { signal, type ReadonlySignal } from '@preact/signals';
import { load } from '../../../load.ts';
import type { Block, Find, MindPicture } from '../../../native/parts-mind.ts';
import { hrefOf } from '../../../parts/kinds.ts';
import { MIN, addDays, dayAt, dayShort, instantOn, timeAt } from '../../../parts/words.ts';
import { clockOf, firstName, flat, gaps, minutesOf, momentsOf, taken, type Placed, type Records, type Step } from '../records.ts';
import type { Reads } from '../reads.ts';
import { theBrain } from './brain.ts';
import { called, changeOf, dated, key, private_, skyOn } from './change.ts';
import { find, soon } from './coach-reads.ts';
import { readerOver } from './reading.ts';
import { SHAPE, draftOf, linesFor, nothingHeld, replyFrom, righted, wrongIn, type Against } from './reply.ts';
import { noting } from './step-from.ts';
import { account, minded, put, trying, whenOut } from './store.ts';
import type { Brain, Change, Ctx, Minded, Read, Reply } from './types.ts'; import { held, inFitness } from '../next/how-keep.ts'; import { HOW } from '../next/on.ts';
import { INSTRUCTIONS, textFor } from './words.ts';

/* ---- whether it may ---- */
// (this phone's own setting, kept where whether Apple's model is used is)
const OFF = 'ask:first', LAST = 'ask:first:day', read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, write = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* storage is off: it lasts as long as this page */ } };
const off = signal(read(OFF) === 'no');
/** They've asked it not to. It's off for good, until they turn it on again. */
export const firstOff: ReadonlySignal<boolean> = off;
export function setFirst(on: boolean): void { off.value = !on; write(OFF, on ? null : 'no'); if (!on) minded.value = minded.peek().filter((m) => !m.first || m.state === 'busy' || m.state === 'done'); }
/** The day it last said something: there's no more that day, whatever became of it. */
let last = read(LAST);
const today_ = (day: string) => { last = day; write(LAST, day); };
/** InFlite's said something first today, by another way than this (../next/how-open.ts). */
export const saidToday = today_;
/** Signed out: what's still being worked out stops, and whoever's next has a morning of their own. Whether it may offer things is this phone's, and stays. */
let working: AbortController | null = null;
whenOut(() => { working?.abort(); working = null; last = null; write(LAST, null); });
/** Put away. */
export function notToday(id: string): void { const m = minded.peek().find((x) => x.id === id); if (m) minded.value = minded.peek().filter((x) => x !== m); }

/* ---- what's worth saying ---- */
/** `good`: how much. Under a half it's not worth anybody's morning. */
export interface Offer { kind: 'swap' | 'leave' | 'late' | 'bill'; good: number; /** what there is to say of it, a line each */ facts: string[]; finds: Find[]; change: Change; picture?: MindPicture; blocks?: Block[] }
const SOON = 4 * 60 * MIN;
/** Today's and tomorrow's training would be better the other way round. The coach's own sums say so, and only with a reason. */
async function swap(c: Ctx): Promise<Offer | null> { /* (nobody who isn't well is offered another session: ../next/gate.ts) */ if (HOW.on && (held.peek()?.is || inFitness.peek())) return null; const { worthSwapping } = await load.quietly(() => import('./looks-coach.ts')), f = await worthSwapping({ ...c, asked: '' }); return f?.change && (f.finds?.length ?? 0) > 0 ? { kind: 'swap', good: .6 + .15 * Math.min(2, f.finds!.length - 1), facts: f.facts, finds: f.finds!, change: f.change, ...(f.picture ? { picture: f.picture } : {}) } : null; }
/** Something today they'd have to leave for before the thing in front of it has ended, or in rain that'd have them set off sooner. */
async function leave(c: Ctx, day: Placed[]): Promise<Offer | null> {
  const r = c.r as Records, k = r.clock, all = await r.things(), next = day.find((m) => m.slot === 'timed' && m.at && m.leave && !m.sealed && Date.parse(m.leave) > k.now + 30 * MIN && Date.parse(m.leave) < k.now + SOON); if (!next) return null; const i = all.find((x) => x.id === next.item); if (!i || i.type !== 'event' || i.readonly || i.space !== 'me') return null;
  const set = Date.parse(next.leave!), sky = await skyOn(r, k.today), at = minutesOf(timeAt(k.zone, set)) / 60, wet = sky.wet.find(([a, b]) => a <= at + .5 && b > at), before = day.find((m) => m !== next && m.slot === 'timed' && m.until && Date.parse(m.at!) < set && Date.parse(m.until) > set - 5 * MIN); if (!wet || before) return null;
  // (a quarter of an hour, which is what a wet road takes from most journeys, and never sooner than now)
  const sooner = set - 15 * MIN, step = { id: key(), do: 'change', when: timeAt(k.zone, sooner), say: `Leave for ${i.title} at ${timeAt(k.zone, sooner)} instead of ${timeAt(k.zone, set)}.`.slice(0, 300), target: i.id, patch: { version: i.version, data: { leave: new Date(sooner).toISOString() } } } as Step, made = await changeOf({ steps: [step], day: k.today, keep: 'Leave earlier' }, c), name = called(next.title);
  return { kind: 'leave', good: .62, facts: [`${name} is at ${timeAt(k.zone, next.at!)} today`, `They were going to leave for ${name} at ${timeAt(k.zone, set)}. Leaving at ${timeAt(k.zone, sooner)} gives them 15 minutes more`, `${sky.said}, today`, ...made.facts], finds: [find(`leave-${i.id}`, 'clock', 'calm', next.title, `Leaving ${timeAt(k.zone, set)}, today`, hrefOf(next)), find(`sky-${k.today}`, 'weather', 'rain', sky.said ?? 'Rain', 'Today', `/weather?day=${k.today}`)], change: made.change, ...(made.change.picture ? { picture: made.change.picture } : {}) };
}
/** Free for half an hour later today, for what's been left. */
const freeToday = (day: Placed[], c: Ctx): string | null => { const k = c.r.clock, now = minutesOf(timeAt(k.zone, k.now)), g = gaps(taken(k.today, day, k.zone), Math.max(now + 60, 600), 1260, 30)[0]; return g ? clockOf(Math.ceil(g[0] / 15) * 15) : null; };
/** Something they said they'd do in a letter, that hasn't been done. */
async function late(c: Ctx, day: Placed[]): Promise<Offer | null> {
  const r = c.r as Records, k = r.clock, dueOf = (d: string) => d.length > 10 ? dayAt(k.zone, d) : d, all = await r.things(), it = all.flatMap((i) => i.type === 'task' && i.data.from && i.data.due && !i.data.done && !i.sealed && i.space === 'me' && dueOf(i.data.due) < k.today && dueOf(i.data.due) >= addDays(k.today, -10) ? [{ i, due: dueOf(i.data.due) }] : []).sort((a, b) => a.due < b.due ? 1 : -1)[0]; if (!it) return null;
  const at = freeToday(day, c); if (!at) return null; const { i, due } = it, when = instantOn(k.zone, k.today, at), step = { id: key(), do: 'change', when: `Today, ${at}`, say: `“${i.title.slice(0, 200)}” is for ${at} today.`, target: i.id, patch: { version: i.version, data: { due: when, alert: when } } } as Step, made = await changeOf({ steps: [step], day: k.today, keep: 'Put it in today' }, c), name = called(i.title), who = (await soon(r.people()) ?? []).find((p) => flat(i.title).split(' ').includes(flat(firstName(p.name))));
  return { kind: 'late', good: .7, facts: [`${name}: they said they’d do this in a letter, by ${dated(due, k.today)}, and it isn’t ticked off`, ...(who ? [`${name} is for ${called(who.name)}`] : []), `There’s time for it today at ${at}`, ...made.facts], finds: [find(`late-${i.id}`, 'bell', 'sun', i.title, `Was for ${dayShort(due, k.today)}`, hrefOf(i))], change: made.change };
}
/** A bill that's due by tomorrow, with nothing down to remind them of it. How much it is isn't said. */
async function bill(c: Ctx, day: Placed[]): Promise<Offer | null> {
  const r = c.r as Records, k = r.clock, m = await soon(r.money()); if (!m) return null; const all = await r.things(), it = m.due.flatMap((i) => i.type === 'money' && i.data.kind === 'bill' && !i.data.paid && !i.sealed && i.title && i.data.due && i.data.due >= k.today && i.data.due <= addDays(k.today, 1) ? [i] : []).filter((i) => !all.some((t) => t.type === 'task' && !t.data.done && (flat(t.title).includes(flat(i.title)) || /\bpay\b/i.test(t.title) && flat(t.title).includes(flat(i.title.replace(/\bbill\b/i, '')))))).sort((a, b) => a.data.due! < b.data.due! ? -1 : 1)[0]; if (!it) return null;
  const at = freeToday(day, c); if (!at) return null; const when = instantOn(k.zone, k.today, at), title = `Pay ${it.title}`.slice(0, 200), step = { id: key(), do: 'create', when: `Today, ${at}`, say: `Remind you at ${at}: “${title}”.`, item: { id: `itm_${key()}${key()}`, type: 'task', title, space: 'me', data: { due: when, alert: when } } } as Step, made = await changeOf({ steps: [step], day: k.today, keep: 'Remind me' }, c), name = called(it.title);
  return { kind: 'bill', good: it.data.due === k.today ? .66 : .55, facts: [`${name} is due ${dayShort(it.data.due!, k.today)}, ${dated(it.data.due!, k.today)}, and nothing’s down to remind them`, `A reminder at ${at} today would do it. InFlite can’t pay it for them`, ...made.facts], finds: [find(it.id, 'money', 'sun', it.title, `Due ${dayShort(it.data.due!, k.today)}`, hrefOf(it))], change: made.change };
}
/** The one thing most worth saying, or nothing: most days there's nothing. One that can't be worked out is left out. */
export async function worth(c: Ctx): Promise<Offer | null> {
  const r = c.r as Records, day = momentsOf(await r.days(r.clock.today, r.clock.today)), all = await Promise.all([swap(c), leave(c, day), late(c, day), bill(c, day)].map((p) => p.catch(() => null))); return all.filter((x): x is Offer => !!x && x.good >= .5 && !!(x.change.steps.length || x.change.acts?.length)).sort((a, b) => b.good - a.good)[0] ?? null;
}

/* ---- in its own words ---- */
/** Null when nothing good was written: then nothing's said. */
export async function worded(o: Offer, c: Ctx, brain: Brain): Promise<Reply | null> {
  const r = c.r as Records, held = nothingHeld(); o.finds.forEach((f, i) => { held.finds.set(i + 1, f); held.lines.set(i + 1, linesFor(f, o.facts)); }); const a: Against = { facts: [...o.facts, ...(o.change.notes ?? [])], asked: '', around: { clock: r.clock }, looked: true, held, change: o.change }, shape = SHAPE[brain.size].filter((f) => ['title', 'says', 'blocks', 'keep'].includes(f.name));
  const ask = async (wrong?: { said: string; why: string[] }) => { const got = await brain.run({ instructions: INSTRUCTIONS[brain.size], text: textFor({ asked: '(They haven’t asked anything. InFlite has just been opened, and this is worth telling them. Say what you’d do about it and why, as a friend would in passing: a title of a few words, one short sentence, then the reasons.)', clock: r.clock, on: '/', known: [], before: [], change: o.change, found: [`Numbers for “of”: ${o.finds.map((f, i) => `[${i + 1}] ${called(f.title)}`).join(', ')}`, ...o.facts], ...(wrong ? { wrong } : {}), most: Math.floor(brain.room * 1.2) }), shape, most: brain.size === 'large' ? 700 : 450, signal: c.signal }); return got && { raw: JSON.stringify(got.json ?? got.text), d: draftOf(got.json, held, got.text) }; };
  let got = await ask(); if (!got?.d) return null; let why = wrongIn(got.d, a); if (why.length) { const next = await ask({ said: got.raw, why }); if (next?.d) { got = next; why = wrongIn(next.d!, a); } } const d = why.length ? righted(got.d!, a) : got.d!; if (!d.title || c.signal.aborted) return null;
  // (what it's from is always there, whether or not it was laid out)
  const reply = replyFrom({ ...d, next: ['Don’t offer things'] }, { change: o.change, held }); return reply.blocks.some((b) => b.b === 'finds') ? reply : { ...reply, blocks: [...reply.blocks, { id: 'why', b: 'finds', items: o.finds }] };
}
let looking: Promise<Minded | null> | null = null;
/** Today's offer, if there's one worth making: put with what's been asked, so that it's kept, put away and undone as anything else is. */
export function offerFirst(r: Reads | Records, o: { brain?: Brain; read?: Read } = {}): Promise<Minded | null> { return looking ??= first(r, o).catch(() => null).finally(() => { looking = null; }); }
async function first(r: Reads | Records, o: { brain?: Brain; read?: Read }): Promise<Minded | null> {
  const { today, zone, now } = r.clock, had = minded.peek().find((m) => m.first && m.state === 'made' && m.change && dayAt(zone, m.at) === today); if (off.peek()) return null; if (had) return had; if (trying.peek() || r.offline || last === today || last !== null && last > today) return null;
  const hour = minutesOf(timeAt(zone, now)); if (hour < 300 || hour > 1320) return null; const brain = o.brain ?? await theBrain(); if (!brain) return null; const stop = working = new AbortController(), signal = AbortSignal.any([AbortSignal.timeout(60_000), stop.signal]), who = account(), read = o.read ?? readerOver(await load.quietly(() => import('../../../data.ts')), signal);
  const c: Ctx = { r, signal, asked: '', before: [], on: '/', known: [], read, write: async () => null }, found = await worth(c); if (!found || off.peek() || stop.signal.aborted) return null; const it = { ...found, change: await noting(found.change, r) }, reply = await worded(it, c, brain); if (!reply) return null;
  // (something they've asked meanwhile comes first)
  if (stop.signal.aborted || who !== account() || off.peek() || trying.peek() || minded.peek().some((m) => m.state === 'look' || m.state === 'busy')) return null; today_(today); const pic = it.picture ?? it.change.picture, m: Minded = { id: crypto.randomUUID(), asked: '', on: '/', at: now, state: 'made', finds: it.finds, reply, change: it.change, first: true, facts: it.facts.filter((f) => !private_(f, '').length), day: it.change.day ?? today, ...(who ? { account: who } : {}), ...(pic ? { picture: pic } : {}) }; put(m); return m;
}
