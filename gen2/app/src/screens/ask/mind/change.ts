// What a change that waits looks like: the day as it'd be with it kept, each thing that'd move lit where it goes and ringed where it was, the
// messages that'd go, and what's worth knowing before saying yes. It's always worked out again from the steps themselves, so what's shown is
// what'd be done. Nothing here does any of it: a message has a way to go, which is only taken once the change is kept.
import type { AnswerOf, Item, RouteName } from '@inflite/contract';
import { dataOf, drafted, patched } from '@inflite/client/apply.ts';
import { CallFailed, newId, type Ask } from '@inflite/client/call.ts';
import type { Block, Find, MindPicture, Pin, Side } from '../../../native/parts-mind.ts';
import { load } from '../../../load.ts';
import { LOCKED, isShut, type Area } from '../../../native/locks.ts';
import { bodyOf as asBody, checksOf } from '../../../parts/draft.ts';
import { hrefOf } from '../../../parts/kinds.ts';
import { signOf } from './sign.ts';
import { sunOf } from '../../../parts/lake.ts';
import { plainOf } from '../../../parts/note.ts';
import { hoursOn } from '../../../parts/sky.ts';
import { MIN, addDays, cap, dateName, dayAt, dayShort, lengthName, listOf, money, timeAt, weekdayName } from '../../../parts/words.ts';
import { onePerson } from '../answers.ts';
import { patchOf } from '../leave-out.ts';
import { saidDraft, spokenTime } from '../planner.ts';
import { daysFromThings, firstName, flat, minutesOf, recordOf, type Answer, type Forecast, type Moment, type Records, type Step } from '../records.ts';
import type { Clock } from '../when.ts';
import { TO_MAKE, amiss, mended, orders, sentences, tidied } from './check.ts'; import { wordsOf } from './figures.ts'; import { seen } from './others.ts'; import { closed, lately, opened, private_, spoken } from './tell.ts'; export { private_, spoken };
import { leftSaid, putIn } from '../next/message.ts';
import type { Change, Ctx, Found } from './types.ts';

/* ---- what it's made with ---- */
/** One of InFlite's own routes, only ever through what this was given: the trial answers it from a life that's made up. */
export function ask<N extends RouteName>(c: Ctx, name: N, what: Ask<N>): Promise<AnswerOf<N>> {
  return c.read(name, what);
}
export const key = () => newId('key').slice(0, 10);
/** A day as it reads whenever it's read: "Saturday 26 December". */
export const dated = (day: string, today: string) => `${weekdayName(day)} ${dateName(day, today)}`;
/** A name somebody else may have written, fit to be read by whatever's thinking. One that reads like an order is only said to be there. */
export const called = (title: string) => orders(title) ? 'something in the diary' : seen(title).replace(/\s+/g, ' ').trim().slice(0, 120) || 'something with no name';

/** Somebody it could be sent to, and the way they're usually written to. */
export interface Someone { id: string; name: string; mail?: string; account?: string; chat?: string; via?: 'mail' | 'chat' }
type Sent = NonNullable<import('@inflite/client').Ask<'mail.send'>['body']>;
/** A message that goes once it's kept. `plan`: something they're asked to, which arrives as a card to say yes or no on. */
export interface Word { is: 'word'; id: string; to: Someone[]; text: string; subject: string; via: 'mail' | 'chat'; plan?: Sent['plan']; /** the thing they're asked to, which that follows */ of?: string; /** what it was asked to say, for writing it again */ say?: string; /** its subject is only how it begins, so it's as the words now begin */ begins?: true; /** what they'd have said, word for word, which it was written from (../next/message.ts): it never leaves here, and nor does the next */ points?: string[]; /** what they typed that isn't in it, for them to see and to put in */ kept?: string[] }
/** A subject made of a message's own first words. */
export function beginning(t: string): string { const first = t.replace(/^[^,]{1,40},\s*/, '').replace(/^(?:but|and|so|or|also|then)\b,?\s+/i, '').split(/[.?!](?=\s|$)|\n/)[0]!.trim(), w = first.split(' '); return cap(w.slice(0, 8).join(' ')) + (w.length > 8 ? '…' : ''); }
/** A message saying something else now, and called by what it says now if that's how it was called. */
export const reworded = (w: Word, text: string, say = w.say): Word => ({ ...w, text, ...(say === undefined ? {} : { say }), ...(w.begins ? { subject: beginning(text) } : {}) });
/** How a bigger one is shown and kept (a trip, a race off a poster), so that it still is when some of it changes. */
export interface Frame { is: 'frame'; picture?: MindPicture; over?: Block[]; under?: Block[]; bare?: true; keep?: string; go?: string; /** what it was asked with, for whoever made it */ of?: Record<string, unknown> }
export const frameOf = (x: Pick<Change, 'parts'>): Frame | undefined => (x.parts ?? []).find((p): p is Frame => (p as Frame | null)?.is === 'frame');
/** What was worked out for it, so that it's left out when it's worked out again. */
interface Noted { is: 'noted'; notes: string[] }
export const wordsIn = (x: Pick<Change, 'parts'>): Word[] => (x.parts ?? []).filter((p): p is Word => (p as Word | null)?.is === 'word');
/** What a session's held to (./looks-change.ts) is said of it as it was put, so it goes when it's put another way, or taken out. */
const staleIn = (x: Pick<Change, 'parts'>, steps: Step[], fresh: readonly unknown[]): unknown[] => { type Held = { is?: string; of?: string } | null; const is = (p: unknown) => (p as Held)?.is === 'held', again = new Set(fresh.filter(is).map((p) => (p as Held)!.of)), here = new Set(steps.map((s) => s.item?.id ?? s.target)); return (x.parts ?? []).filter((p) => is(p) && (again.has((p as Held)!.of) || !here.has((p as Held)!.of))); };
const notedIn = (x: Pick<Change, 'parts'>) => new Set((x.parts ?? []).flatMap((p) => (p as Noted | null)?.is === 'noted' ? (p as Noted).notes : []));
type Act = NonNullable<Change['acts']>[number] & { id?: string };

/* ---- sending, once it's kept ---- */
/** The only two ways anything leaves. A test, and nothing else, puts others in their place. */
export const sends = {
  /** By InFlite's mail, which waits a few seconds before it goes: for as long as that it can be taken back. */
  async mail(w: Word): Promise<{ undo: () => Promise<unknown> }> {
    const [{ call, refresh }, { blank, bodyOf }] = await Promise.all([load(() => import('../../../data.ts')), load(() => import('../../../parts/mail.ts'))]), again = () => refresh((_, service) => service === 'mail');
    // (it's told by its own name, which is this message's and nothing else's: already sent, it went the last time, and only the answer to that was lost)
    const own = `ask_${w.id}`, { id } = await call('mail.send', { body: bodyOf(blank(own, { to: w.to.flatMap((p) => p.mail ? [{ name: p.name, address: p.mail }] : []), subject: w.subject, text: w.text, ...(w.plan ? { plan: w.plan } : {}) })) }).catch((e: unknown) => { if ((e as { code?: string }).code === 'already_done') return { id: own }; throw e; }); void again();
    return { undo: async () => { await call('mail.unsend', { params: { id } }); void again(); } };
  },
  /** In their chat, sealed on this device as everything there is. What they're asked to goes as the card a chat has for it. */
  async chat(w: Word): Promise<{ undo: () => Promise<unknown> }> {
    if (isShut('chats')) throw new CallFailed('cannot', 'Chats are locked. Open them first.'); const chat = await load(() => import('../../../chat/index.ts')), to = w.to[0]!.chat!, at = Date.now(), p = w.plan;
    await chat.say(to, { t: w.text, ...(p?.times ? { card: { is: 'times' as const, title: p.title, ...(p.place ? { place: p.place } : {}), options: p.times.map((t, i) => ({ id: `t${i + 1}`, starts: t.starts, ...(t.ends ? { ends: t.ends } : {}) })) } } : p ? { card: { is: 'event' as const, title: p.title, zone: p.zone, ...(p.starts ? { starts: p.starts } : {}), ...(p.ends ? { ends: p.ends } : {}), ...(p.allDay ? { allDay: p.allDay } : {}), ...(p.place ? { place: p.place } : {}) } } : {}) });
    return { undo: async () => { const its = (await chat.search(w.text.slice(0, 60), to)).filter((x) => x.at >= at - 5000).sort((a, b) => b.at - a.at)[0]; if (!its) throw new Error('That message has gone. You can take it back in the chat.'); await chat.takeBack(its.msg); } };
  },
};
const named = (w: Word) => listOf(w.to.map((p) => firstName(p.name)));
/** Who one of the things it does tells, by that thing's own name. Undefined: it isn't a message. */
export const toldBy = (x: Pick<Change, 'parts'>, act: { id?: string }): string | undefined => { const w = wordsIn(x).find((y) => `act~${y.id}` === act.id); return w && named(w); };
/** The same change, to be done once more after it was done and put back: what it made before is in the Bin by that name, so it's made again by another. */
export function renewed(x: Change, more: unknown): { change: Change; more: unknown } {
  const ids = new Map(x.steps.flatMap((s) => s.do === 'create' && s.item?.id ? [[s.item.id, newId(s.item.type)] as const] : [])); if (!ids.size) return { change: x, more };
  const over = (v: unknown): unknown => typeof v === 'string' ? [...ids].reduce((s, [a, b]) => s.replaceAll(a, b), v) : Array.isArray(v) ? v.map(over) : v && typeof v === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(v) as null) ? Object.fromEntries(Object.entries(v).map(([k, y]) => [k, over(y)])) : v;
  const { acts, ...rest } = x, now = over(rest) as Change; return { change: { ...now, ...(acts ? { acts: acts.map((a) => { const w = wordsIn(now).find((y) => `act~${y.id}` === (a as Act).id); return w ? actOf(w) : a; }) } : {}) }, more: over(more) };
}
/** The things a message speaks of, as they were when it was written: gone or at another time since, what it says isn't so. Null when they're as they were. The card that goes with it says how it is now. */
export function movedSince(x: Change, now: (id: string) => Item | undefined): { change: Change; says: string } | null {
  /* (what this change itself moves or takes off is looked at with its steps) */ const own = new Set(x.steps.flatMap((s) => s.target && (s.do === 'remove' || s.do === 'move-session' || s.patch && ('starts' in s.patch || 'allDay' in s.patch)) ? [s.target] : [])); if (!wordsIn(x).length) return null; const was = (x.from ?? []).find((i) => { if (own.has(i.id)) return false; const n = now(i.id); return !n || n.starts !== i.starts || n.allDay !== i.allDay; }); if (!was) return null; const n = now(was.id);
  const put = new Map(wordsIn(x).flatMap((w) => w.of === was.id && w.plan ? [[w, n ? { ...w, plan: { ...w.plan, ...(n.starts ? { starts: n.starts, ...(n.ends ? { ends: n.ends } : {}) } : n.allDay ? { allDay: n.allDay } : {}) } } : (({ plan: _, of: __, ...r }) => r)(w)] as const] : []));
  return { says: n ? `${was.title} has changed since this was written. Read it again before you send it.` : `${was.title} isn’t in your diary now. Read this again before you send it.`, change: { ...x, from: (x.from ?? []).flatMap((i) => i.id !== was.id ? [i] : n ? [n] : []), parts: (x.parts ?? []).map((p) => put.get(p as Word) ?? p), acts: (x.acts ?? []).map((a) => { const w = [...put].find(([y]) => `act~${y.id}` === (a as Act).id); return w ? actOf(w[1]) : a; }) } };
}
export const actOf = (w: Word): Act => ({ id: `act~${w.id}`, say: w.via === 'mail' ? `Email ${named(w)}` : `Write to ${named(w)} in Chat`, go: () => sends[w.via](w) });
/** What was kept out of it, and what puts that in. */
const leftOf = (w: Word): Block[] => w.kept?.length ? [{ id: `left~${w.id}`, b: 'words', quiet: true, text: leftSaid(w.kept) }, { id: `put~${w.id}`, b: 'chips', items: [{ id: 'put', label: putIn(w.kept) }] }] : [], shownAs = (w: Word): Block[] => [draftOf(w), ...leftOf(w)];
/** Gone, or written by themselves, there's nothing to be put in it. */
export const isLeftOut = (b: Pick<Block, 'id'>): boolean => /^(?:left|put)~/.test(b.id);
const draftOf = (w: Word): Block => ({ id: `draft~${w.id}`, b: 'draft', to: named(w), ...(w.to.length === 1 ? { face: { id: w.to[0]!.id, name: w.to[0]!.name } } : {}), text: w.text, via: w.via, /* (what a letter's called goes with it, so it's there to be read with it) */ ...(w.via === 'mail' && w.subject ? { subject: w.subject } : {}) });

/* ---- the days as they'd be ---- */
interface Touch { step: Step; was?: Item; now?: Item }
const PAIRED = (i: Item | undefined) => i?.type === 'event' ? i.data.series : undefined;
/** Each thing the steps are about: as it is, and as it'd be. What's added has an id of its own already. */
export function touched(steps: Step[], all: Item[], r: Records): Map<string, Touch> {
  const by = new Map<string, Touch>(), at = new Date(r.clock.now).toISOString();
  for (const s of steps) {
    if (s.do === 'create' && s.item) { const id = s.item.id ?? `new~${s.id}`; by.set(id, { step: s, now: drafted({ ...s.item, id }, r.account, at) }); continue; }
    // (a race, or a session from the plan: it's in the diary once it's kept, though it isn't made as a thing here)
    const t = s.do === 'training' ? s.training : undefined; if (t?.what === 'race' && !s.target) { by.set(`new~${s.id}`, { step: s, now: drafted({ type: 'activity', id: `new~${s.id}`, title: t.name, ...(t.starts ? { starts: t.starts } : { allDay: t.day }), data: { sport: t.kind === 'run' ? 'run' : 'ride', planned: true } }, r.account, at) }); continue; }
    if (t?.what === 'session') { const w = typeof t.workout === 'string' ? null : t.workout as { name: string; sport?: string; minutes?: number }; by.set(`new~${s.id}`, { step: s, now: drafted({ type: 'activity', id: `new~${s.id}`, title: w?.name ?? 'A session', ...(t.starts ? { starts: t.starts } : { allDay: t.day }), data: { sport: (w?.sport ?? 'ride') as 'ride', planned: true, ...(w?.minutes ? { minutes: w.minutes } : {}) } }, r.account, at) }); continue; }
    if (!s.target) continue; const had = by.get(s.target), was = had?.was ?? all.find((i) => i.id === s.target), from = had?.now ?? was; if (!from) continue;
    if (s.do === 'remove') by.set(s.target, { step: s, ...(was ? { was } : {}) }); else { const p = patchOf(s); by.set(s.target, { step: s, ...(was ? { was } : {}), now: p ? patched(from, p) : from }); }
  }
  return by;
}
/** What there is with these steps done: the next one's worked out on top of them. */
export function after(r: Records, steps: Step[]): Records {
  if (!steps.length) return r; const now = async () => { const all = await r.things(), by = touched(steps, all, r); return { all, by }; };
  return { ...r,
    // (each change of a thing makes it a newer one, and a step has to say which it was written for)
    things: async () => { const { all, by } = await now(), here = new Set(all.map((i) => i.id)); return [...all.flatMap((i) => { const t = by.get(i.id); return !t ? [i] : t.now ? [{ ...t.now, version: i.version + steps.filter((s) => s.target === i.id).length } as Item] : []; }), ...[...by.values()].flatMap((t) => t.now && !here.has(t.now.id) && !t.now.id.startsWith('new~') ? [t.now] : [])]; },
    days: async (from, to) => { const [days, { by }] = await Promise.all([r.days(from, to), now()]), nows = [...by.values()].flatMap((t) => t.now ? [t.now] : []), again = new Map(daysFromThings(nows, from, to, r.clock).map((d) => [d.date, d.moments])); return days.map((d) => ({ ...d, moments: [...d.moments.filter((m) => !m.item || !by.has(m.item)), ...again.get(d.date) ?? []] })); },
  };
}
const zoneOf = (i: Item, c: Clock) => i.type === 'event' ? i.data.zone ?? c.zone : c.zone;
/** The day something's on, or is for. */
export function dayOf(i: Item | undefined, c: Clock): string | undefined { if (!i) return undefined; if (i.starts) return dayAt(c.zone, i.starts); const due = (dataOf(i) as { due?: string }).due; return i.allDay ?? (due ? due.length > 10 ? dayAt(c.zone, due) : due : undefined); }
export const minutesIn = (i: Pick<Item, 'starts' | 'ends' | 'data'> | undefined): number | undefined => !i ? undefined : i.starts && i.ends ? (Date.parse(i.ends) - Date.parse(i.starts)) / MIN : (i.data as { minutes?: number }).minutes;
/** One line of a day as it'd be. `from`, when it was somewhere else. */
export interface Line { m: Moment; day: string; fresh?: true; off?: true; from?: { day: string; time?: string }; item?: Item; step?: Step }
const rank = (m: Moment) => m.slot === 'all-day' ? 0 : m.slot === 'timed' ? 1 : 2;
/** The whole of a day with the change kept, by time, and what'd go from it. */
async function dayWith(r: Records, day: string, by: Map<string, Touch>): Promise<Line[]> {
  const c = r.clock, was = (await r.days(day, day)).find((d) => d.date === day)?.moments.filter((m) => m.type !== 'message') ?? [], nows = [...by.values()].flatMap((t) => t.now ? [t.now] : []), own = daysFromThings(nows, day, day, c)[0]?.moments ?? [], out: Line[] = was.filter((m) => !m.item || !by.has(m.item)).map((m) => ({ m, day }));
  /** when a repeating one is moved this once, it's a new thing, and the old one goes from its place */ const once = new Map([...by.values()].flatMap((t) => { const s = PAIRED(t.now); return s && t.step.do === 'create' && by.has(s) ? [[s, t.now!]] as const : []; }));
  for (const m of own) {
    const t = by.get(m.item!)!, old = was.find((x) => x.item === m.item), series = PAIRED(t.now), pair = t.step.do === 'create' && series ? by.get(series) : undefined, off = pair && (pair.step.patch?.data as { except?: string[] } | undefined)?.except?.at(-1), length = minutesIn(t.now), line: Line = { m: { ...m, ...(old?.with ? { with: old.with } : {}), ...(old?.where && old.where === (dataOf(t.now!) as { location?: string }).location ? { where: old.where } : {}), ...(!m.until && m.at && length ? { until: new Date(Date.parse(m.at) + length * MIN).toISOString() } : {}) }, day, item: t.now!, step: t.step };
    // (one that repeats, and isn't changed on this day, is only there as it was)
    if (old && t.was && old.title === m.title && old.at === m.at && (old.until ?? '') === (m.until ?? '') && t.step.do !== 'create' && JSON.stringify(dataOf(t.was)) === JSON.stringify({ ...dataOf(t.now!), except: dataOf(t.was).except })) { out.push({ m: old, day }); continue; }
    line.fresh = true; const first = off ? { day: dayAt(c.zone, off), time: timeAt(c.zone, off) } : t.was ? { day: dayOf(t.was, c), ...(t.was.starts ? { time: timeAt(zoneOf(t.was, c), t.was.starts) } : {}) } : undefined, before = first?.day ? first as { day: string; time?: string } : undefined;
    if (before && (before.day !== day || before.time !== (m.at && m.slot === 'timed' ? timeAt(c.zone, m.at) : undefined))) line.from = before;
    // (how long it takes to get there is the same at another hour, as near as anyone here knows)
    if (old?.leave && old.at && m.at) line.m = { ...line.m, leave: new Date(Date.parse(m.at) - (Date.parse(old.at) - Date.parse(old.leave))).toISOString() }; out.push(line);
  }
  for (const m of was) { const t = m.item ? by.get(m.item) : undefined; if (!t || own.some((x) => x.item === m.item)) continue; const moved = once.get(m.item!); if (moved && dayOf(moved, c) === day) continue; if (t.now && dayOf(t.now, c) !== day && !moved && !(dataOf(t.now) as { repeat?: unknown }).repeat || t.step.do === 'remove' || moved || (dataOf(t.now!) as { repeat?: unknown }).repeat || (dataOf(t.now!) as { done?: unknown }).done || (dataOf(t.now!) as { paid?: unknown }).paid) out.push({ m, day, off: true, ...(t.was ? { item: t.was } : {}), step: t.step }); }
  return out.sort((a, b) => rank(a.m) - rank(b.m) || ((a.m.at ?? '') < (b.m.at ?? '') ? -1 : (a.m.at ?? '') > (b.m.at ?? '') ? 1 : 0));
}

/* ---- when it's wet, and light ---- */
export interface Sky { f: Forecast | null; wet: [number, number][]; said?: string; up: number; down: number }
export async function skyOn(r: Records, day: string): Promise<Sky> {
  const c = r.clock, f = r.home && day >= c.today && day <= addDays(c.today, 14) ? await r.weather(r.home, day === c.today ? undefined : day).catch(() => null) : null, hours = f ? hoursOn(f, day) : [], its = f?.days.find((d) => d.date === day), wet: [number, number][] = [];
  for (const h of hours) if (h.rain) { const at = minutesOf(h.time) / 60, last = wet.at(-1); if (last && last[1] === at) last[1] = at + 1; else wet.push([at, at + 1]); }
  const [up, down] = its?.sunrise && its.sunset ? [its.sunrise, its.sunset] : sunOf(null, c.zone, day), hour = (at: string | number) => Math.round(minutesOf(timeAt(c.zone, at)) / 60 * 100) / 100, clock = (n: number) => `${String(n).padStart(2, '0')}:00`;
  const all = wet.length === 1 && wet[0]![0] === 0 && wet[0]![1] === 24, said = !wet.length ? undefined : all ? 'Rain all day' : `Rain ${listOf(wet.slice(0, 3).map(([a, b]) => b === 24 ? `from ${clock(a)}` : a === 0 ? `until ${clock(b)}` : `from ${clock(a)} to ${clock(b)}`))}`;
  return { f, wet, ...(said ? { said } : {}), up: hour(up), down: hour(down) };
}

/* ---- what's worth knowing ---- */
/** Somebody else has kept this time for them, so moving it here doesn't move it there. */
const BOOKED = /\b(?:appointment|dentist|dental|doctor|gp|hospital|clinic|surgery|physio|optician|vet|interview|exam|court|hearing|flight|train|ferry|check.?in|mot|wedding|funeral|class|lesson|meeting)\b/i;
const OUTSIDE = /^(?:ride|run|walk)$/, INSIDE = /\b(?:turbo|indoor|trainer|zwift|treadmill|gym|pool)\b/i;
/** Whether something stays where it is when a day's put in order: booked with somebody, with other people in it, or not only theirs. */
export function fixed(i: Item, m?: Moment): boolean { return i.type !== 'activity' && i.type !== 'task' && (i.type !== 'event' || !!i.data.people?.length || !!i.data.asked || !!i.data.poll || !!i.data.repeat || BOOKED.test(i.title) || BOOKED.test(i.data.location ?? '')) || !!m?.with?.length || !!m?.leave || i.space !== 'me' || !!i.readonly || i.source !== 'inflite'; }
const span = (l: Line) => { const from = Date.parse(l.m.at!), to = l.m.until ? Date.parse(l.m.until) : from + 60 * MIN; return { from, to, leave: l.m.leave ? Date.parse(l.m.leave) : from }; };
const timed = (l: Line) => l.m.slot === 'timed' && !!l.m.at && !l.off;
function clashes(lines: Line[], c: Clock): string[] {
  const out: string[] = [], all = lines.filter(timed), at = (n: number) => timeAt(c.zone, n);
  for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) {
    if (!a.fresh && !b.fresh) continue; const x = span(a), y = span(b), first = x.from <= y.from ? [a, x, b, y] as const : [b, y, a, x] as const, [p, u, q, v] = first;
    if (u.to > v.from) out.push(`${p.m.title} overlaps ${q.m.title} at ${at(v.from)}.`); else if (u.to > v.leave) out.push(`${p.m.title} would still be on when it’s time to leave for ${q.m.title}, at ${at(v.leave)}.`);
  } return out;
}
/** Who else a change is to. What's theirs, or is booked with them, isn't moved without that being said. */
async function others(r: Records, t: Touch, told: Set<string>): Promise<string[]> {
  const i = t.was; if (!i || t.step.do === 'create' || i.type !== 'event' && i.space === 'me') return []; const gone = !t.now, when = gone || i.starts !== t.now?.starts || i.allDay !== t.now?.allDay || (dataOf(t.now!) as { except?: string[] }).except?.length !== (dataOf(i) as { except?: string[] }).except?.length; const out: string[] = [], space = i.space === 'me' ? undefined : (await r.spaces()).find((s) => s.id === i.space);
  if (i.type === 'event') {
    if (i.data.asked) out.push(`Whoever you asked to ${i.title} is told that it’s ${gone ? 'off' : 'changed'}.`);
    const ids = new Set(i.data.people ?? []), all = await r.people(), who = [...ids].flatMap((id) => all.find((p) => p.id === id || p.account === id) ?? []).filter((p) => p.account !== r.account && !told.has(p.id) && !(p.account && told.has(p.account)));
    if (when && !i.data.asked && who.length) out.push(`${listOf(who.map((p) => firstName(p.name)))} ${who.length === 1 ? 'is' : 'are'} in ${i.title}, and won’t know unless you say.`); else if (when && !who.length && !i.data.asked && (BOOKED.test(i.title) || BOOKED.test(i.data.location ?? ''))) out.push(`${i.title} is booked with somebody else, so check with them first.`);
  }
  if (space && space.kind !== 'private') out.push(`${i.title} is in ${space.name}, so everyone there sees this change too.`); return out;
}
function weathers(lines: Line[], sky: Sky, c: Clock): string[] {
  const out: string[] = []; for (const l of lines) {
    if (!l.fresh || !timed(l) || l.item?.type !== 'activity' || !OUTSIDE.test(l.item.data.sport) || INSIDE.test(l.item.title) || l.item.data.indoor) continue; const { from, to } = span(l), a = minutesOf(timeAt(c.zone, from)) / 60, b = a + (to - from) / 36e5, wet = sky.wet.find(([x, y]) => x < b && y > a);
    if (wet) out.push(`It’s likely to rain ${wet[0] <= a ? 'as it starts' : `from ${String(wet[0]).padStart(2, '0')}:00`}, during ${l.m.title}.`); if (a < sky.up - .25 || b > sky.down + .25) out.push(`Part of ${l.m.title} would be in the dark.`);
  } return out;
}

/** What's on while they'd be away. */
async function missed(r: Records, by: Map<string, Touch>): Promise<string[]> {
  const c = r.clock, out: string[] = []; for (const t of by.values()) { const i = t.now; if (i?.type !== 'trip' || !i.allDay || t.was && t.was.allDay === i.allDay && t.was.allDayUntil === i.allDayUntil) continue; const seen = new Set<string>(); for (const d of await r.days(i.allDay, i.allDayUntil ?? i.allDay)) for (const m of d.moments) { if (m.item && by.has(m.item) || m.type !== 'event' && m.type !== 'activity' && m.type !== 'trip' || seen.has(m.item ?? m.id)) continue; seen.add(m.item ?? m.id); out.push(`${m.title} is ${dayShort(d.date, c.today)}${m.slot === 'timed' && m.at ? ` at ${timeAt(c.zone, m.at)}` : ''}, while you’d be away.`); } } return out.slice(0, 5);
}

/* ---- as it's drawn ---- */
const hourOf = (c: Clock, at: string) => Math.round(minutesOf(timeAt(c.zone, at)) / 60 * 100) / 100, wasSaid = (l: Line, c: Clock) => !l.from ? '' : l.from.day === l.day ? l.from.time ? `was at ${spokenTime(l.from.time)}` : 'was any time' : `was ${dayShort(l.from.day, c.today)}${l.from.time ? ` at ${spokenTime(l.from.time)}` : ''}`;
const glyph = (m: Moment) => signOf({ id: m.item ?? m.id, type: m.type, title: m.title, sealed: m.sealed }), lengthOf = (l: Line) => { const n = l.m.until && l.m.at ? (Date.parse(l.m.until) - Date.parse(l.m.at)) / MIN : 0; return n ? lengthName(n) : ''; };
type Row = Extract<Block, { b: 'rows' }>['items'][number];
function rowsOf(lines: Line[], c: Clock, many = false): Row[] {
  const out: Row[] = []; for (const l of lines) {
    const { m } = l, time = m.slot === 'timed' && m.at ? timeAt(c.zone, m.at) : '', detail = l.off ? 'goes' : l.fresh ? [lengthOf(l), wasSaid(l, c), l.from ? '' : m.where ?? m.detail ?? cash(l.item).replace(/, $/, '')].filter(Boolean).join(', ') : [m.where ?? m.detail, lengthOf(l)].filter(Boolean)[0] ?? '', who = m.with?.length === 1 ? m.with[0] : undefined;
    if (m.leave && m.at && !l.off) out.push({ id: `go~${m.id}`, time: timeAt(c.zone, m.leave), title: `Leave for ${m.where ?? m.title}`, detail: lengthName((Date.parse(m.at) - Date.parse(m.leave)) / MIN), glyph: 'car', ...(l.fresh ? { new: true as const } : {}) });
    out.push({ id: `${l.off ? 'off~' : ''}${m.id}`, time: many ? `${cap(dayShort(l.day, c.today))}${time ? ` ${time}` : ''}` : time || (m.slot === 'all-day' ? 'All day' : m.type === 'money' ? 'Due' : 'To do'), title: m.title, ...(detail ? { detail: cap(detail) } : {}), glyph: glyph(m), ...(who ? { face: { id: who.id, name: who.name } } : {}), ...(l.fresh ? { new: true as const } : {}), ...(l.off ? { off: true as const } : {}), ...(l.step?.do === 'create' || l.step?.do === 'training' ? {} : { href: hrefOf(m) }) });
  } return many ? out : out.sort((a, b) => /^\d/.test(a.time) && /^\d/.test(b.time) ? a.time < b.time ? -1 : a.time > b.time ? 1 : 0 : 0);
}
function dayPicture(day: string, lines: Line[], sky: Sky, c: Clock): MindPicture {
  const pins: Pin[] = []; for (const l of lines) { if (!timed(l)) continue; const at = l.m.at!, who = l.m.with?.length === 1 ? l.m.with[0] : undefined; if (l.from?.day === day && l.from.time) pins.push({ id: l.m.id, at: minutesOf(l.from.time) / 60, time: l.from.time, glyph: glyph(l.m), is: 'was' }); pins.push({ id: l.m.id, at: hourOf(c, at), time: timeAt(c.zone, at), glyph: glyph(l.m), ...(who ? { face: { id: who.id, name: who.name } } : {}), ...(l.fresh ? { is: 'new' as const } : {}) }); }
  for (const l of lines) if (l.off && l.m.at && l.m.slot === 'timed') pins.push({ id: l.m.id, at: hourOf(c, l.m.at), time: timeAt(c.zone, l.m.at), glyph: glyph(l.m), is: 'was' });
  const says = [...lines.filter(timed).map((l) => `${l.m.title} at ${timeAt(c.zone, l.m.at!)}${l.from ? `, ${wasSaid(l, c)}` : ''}`), ...(sky.said ? [sky.said] : [])].join('. ');
  return { p: 'day', pins: pins.sort((a, b) => a.at - b.at), ...(sky.wet.length ? { wet: sky.wet, wetSaid: sky.said! } : {}), up: sky.up, down: sky.down, says: `${cap(dayShort(day, c.today))}. ${says || 'Nothing with a time'}.` };
}
/** Two that change days with each other. */
function swapPicture(fresh: Line[], c: Clock): MindPicture | undefined {
  const [a, b] = fresh; if (fresh.length !== 2 || !a!.from || !b!.from || a!.day === b!.day || a!.from.day !== b!.day || b!.from.day !== a!.day) return undefined; const [x, y] = a!.day < b!.day ? [a!, b!] : [b!, a!];
  const side = (l: Line): Side => ({ day: weekdayName(l.day), glyph: glyph(l.m), title: l.m.title, ...(lengthOf(l) ? { detail: lengthOf(l) } : {}), on: true }); return { p: 'swap', a: side(x), b: side(y), says: `${x.m.title} ${dayShort(x.day, c.today)}, and ${y.m.title} ${dayShort(y.day, c.today)}, the other way round.` };
}
/** What's written, or on a list, to be read before it's kept. */
const written = (s: Step): Block[] => { const i = s.do === 'create' ? s.item : undefined; return i?.type !== 'document' ? [] : i.data.kind === 'note' ? [{ id: `wrote~${s.id}`, b: 'wrote', title: i.title, text: plainOf(i.data.body ?? '') || i.title }] : i.data.kind === 'list' ? [{ id: `list~${s.id}`, b: 'list', title: i.title, items: (i.data.checks ?? []).map((k) => k.text), ticks: true }] : []; };
const OWN = /^(?:rows|draft|wrote|list|trip|left|put)~/;
/** One that's put here, and so is drawn again when any of it changes. */
export const isOurs = (b: Block) => OWN.test(b.id);

/** What somebody's asked to, as it goes to them: when and where it is, and never who else or what's written on it. */
export function planOf(i: Item, c: Clock, ask = true): NonNullable<Word['plan']> { const d = dataOf(i) as { location?: string; place?: string }, place = d.location ?? d.place; return { ...(i.type === 'event' ? { item: i.id } : {}), title: i.title.slice(0, 120), ...(i.starts ? { starts: i.starts, ...(i.ends ? { ends: i.ends } : {}) } : { allDay: i.allDay ?? c.today, ...(i.allDayUntil ? { allDayUntil: i.allDayUntil } : {}) }), zone: zoneOf(i, c), ...(place ? { place: place.slice(0, 300) } : {}), ask }; }

/* ---- all of it ---- */
export interface Making {
  steps: Step[]; words?: Word[]; /** the rest of its parts, as they are */ parts?: unknown[]; /** what's worth knowing that isn't worked out here */ notes?: string[]; day?: string; keep?: string; go?: string;
  /** instead of the day */ picture?: MindPicture; /** over what's worked out here, and under it */ over?: Block[]; under?: Block[]; /** without the day's own lines */ bare?: true; /** what another look-up put in the same change, left as it is */ theirs?: Pick<Change, 'acts' | 'blocks'>;
}
export interface Made { change: Change; text: string; facts: string[]; finds: Find[] }
const cash = (i: Item | undefined) => { const d = i ? dataOf(i) as { amount?: number; currency?: string } : {}; return d.amount ? `${money(Math.abs(d.amount), d.currency ?? 'GBP')}, ` : ''; };
const facted = (l: Line, c: Clock) => { const { m } = l, at = m.slot === 'timed' && m.at ? `, ${timeAt(c.zone, m.at)}${m.until ? ` to ${timeAt(c.zone, m.until)}` : ''}` : m.slot === 'all-day' ? ', all day' : m.type === 'money' ? `, ${cash(l.item)}due` : ', to do'; return `${called(m.title)}, ${dated(l.day, c.today)}${at}${lengthOf(l) ? `, ${lengthOf(l)}` : ''}${l.from ? `, was ${l.from.day === l.day ? '' : `${dated(l.from.day, c.today)} `}${l.from.time ? `at ${l.from.time}` : l.m.slot === 'to-do' ? '' : 'all day'}`.trimEnd() : ''}${l.off ? ', would go' : ''}`; };
/** The change as it's shown, worked out from its steps and what's there now. */
export async function changeOf(m: Making, c: Ctx): Promise<Made> {
  const { r } = c, k = r.clock, things = await r.things(), by = touched(m.steps, things, r), words = (m.words ?? []).map((w) => { const id = w.of, i = id && w.plan ? by.get(id)?.now ?? things.find((x) => x.id === id) : undefined; return i ? { ...w, plan: planOf(i, k, w.plan!.ask) } : w; }), days = [...new Set([...by.values()].flatMap((t) => { const now = dayOf(t.now, k), was = dayOf(t.was, k), out = (t.step.patch?.data as { except?: string[] } | undefined)?.except?.at(-1); return [t.now && !(t.step.do === 'change' && out) ? now : undefined, out ? dayAt(k.zone, out) : undefined, was && !(dataOf(t.was!) as { repeat?: unknown }).repeat ? was : undefined].filter((d): d is string => !!d); }))].filter((d) => d >= addDays(k.today, -31)).sort().slice(0, 14);
  const all = new Map<string, Line[]>(); for (const d of days) all.set(d, await dayWith(r, d, by)); const fresh = days.flatMap((d) => all.get(d)!.filter((l) => l.fresh)), off = days.flatMap((d) => all.get(d)!.filter((l) => l.off && !fresh.some((f) => f.m.item === l.m.item))), count = (d: string) => all.get(d)!.filter((l) => l.fresh).length;
  const day = m.day && all.has(m.day) ? m.day : [...days].sort((a, b) => count(b) - count(a) || (a < b ? -1 : 1))[0], lines = day ? all.get(day)! : [], sky = day ? await skyOn(r, day) : null, on = new Set([...fresh, ...off].map((l) => l.day)), whole = on.size === 1 && !!day && on.has(day);
  const told = new Set(words.flatMap((w) => w.to.flatMap((p) => [p.id, ...(p.account ? [p.account] : [])]))), worked = [...new Set([...days.flatMap((d) => clashes(all.get(d)!, k)), ...(sky && whole ? weathers(lines, sky, k) : []), ...await missed(r, by), ...(await Promise.all([...by.values()].map((t) => others(r, t, told)))).flat()])], notes = [...new Set([...(m.notes ?? []), ...worked])];
  // (what has no day of its own is said as the step says it: a tick, a new name, something on a list)
  const plain = m.steps.filter((s) => !written(s).length && s.do !== 'draft' && !fresh.some((l) => l.step === s) && !off.some((l) => l.step === s) && !(s.item?.type === 'document' && s.item.data.kind === 'route') && !(s.do === 'change' && fresh.some((l) => PAIRED(l.item) === s.target)) && !(s.target && fresh.some((l) => l.m.item === s.target))), said: Row[] = plain.map((s) => ({ id: `step~${s.id}`, time: s.when ?? '', title: s.say.replace(/\.$/, ''), new: true as const }));
  const rows = m.bare ? [] : [...(whole ? rowsOf(lines, k).slice(0, 14) : rowsOf([...fresh, ...off].sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : (a.m.at ?? '') < (b.m.at ?? '') ? -1 : 1), k, true).filter((x) => !x.id.startsWith('go~'))), ...said], docs = m.steps.flatMap(written), picture = m.picture ?? (m.bare ? undefined : swapPicture(fresh, k) ?? (whole && lines.some((l) => l.m.slot === 'timed' && (l.fresh || l.off)) ? dayPicture(day!, lines, sky!, k) : undefined));
  const asked = words.some((w) => w.plan), under = (m.under ?? []).map((b) => b.b === 'chips' && asked ? { ...b, items: b.items.filter((i) => !i.id.startsWith('say:Ask ')) } : b).filter((b) => b.b !== 'chips' || b.items.length);
  const blocks: Block[] = [...(m.over ?? []), ...(rows.length ? [{ id: `rows~${m.steps[0]?.id ?? 'day'}`, b: 'rows' as const, items: rows }] : []), ...(m.bare ? [] : docs), ...words.flatMap(shownAs), ...under, ...(m.theirs?.blocks ?? [])], acts: Act[] = [...words.map(actOf), ...(m.theirs?.acts ?? [])], parts = [...(m.parts ?? []), ...words, ...(worked.length ? [{ is: 'noted', notes: worked } satisfies Noted] : [])];
  const change: Change = { steps: m.steps, ...(acts.length ? { acts } : {}), ...(picture ? { picture } : {}), blocks, keep: words.length ? m.steps.length ? 'Keep and send' : 'Send it' : m.keep ?? keepFor(m.steps), ...(day ? { day } : {}), ...(notes.length ? { notes } : {}), parts, ...(m.go ? { go: m.go } : {}) };
  /* what may be said of it */
  const clock = (n: number) => timeAt(k.zone, n), gaps = fresh.flatMap((l) => { if (!timed(l)) return []; const { to } = span(l), next = all.get(l.day)!.filter((x) => timed(x) && x !== l && span(x).leave >= to).sort((a, b) => span(a).leave - span(b).leave)[0]; if (!next) return []; const v = span(next); return [`${called(l.m.title)} ends at ${clock(to)}, ${lengthName((v.leave - to) / MIN)} before ${v.leave < v.from ? `leaving for ${called(next.m.title)} at ${clock(v.leave)}` : `${called(next.m.title)} at ${clock(v.from)}`}`]; });
  const days_ = new Set<string>(), once = (l: Line) => l.m.slot !== 'all-day' || !days_.has(l.m.item ?? l.m.id) && !!days_.add(l.m.item ?? l.m.id), facts = [...fresh.filter(once).map((l) => facted(l, k)), ...off.map((l) => facted(l, k)), ...(whole ? lines.filter((l) => !l.fresh && !l.off).slice(0, 10).map((l) => facted(l, k)) : []), ...gaps, ...lines.flatMap((l) => l.m.leave && l.m.at ? [`Leave for ${called(l.m.where ?? l.m.title)} at ${timeAt(k.zone, l.m.leave)}, ${lengthName((Date.parse(l.m.at) - Date.parse(l.m.leave)) / MIN)} before ${timeAt(k.zone, l.m.at)}, ${dated(l.day, k.today)}`] : []), ...said.map((x) => called(x.title)), ...(m.over ?? []).flatMap((b) => b.b === 'keys' ? b.items.map((i) => `${i.day ? `${i.day}, ` : ''}${i.name}${i.end ? `, ${i.end}` : ''}`) : []), ...(sky?.said && whole ? [`${sky.said}, ${dated(day!, k.today)}`] : []), ...notes.map(called), ...docs.flatMap((d) => d.b === 'wrote' ? [`A note called ${d.title}`] : d.b === 'list' ? [`A list called ${d.title}, ${d.items.length} things`] : []), ...words.map((w) => `A message to ${listOf(w.to.map((p) => p.name))}, ${w.via === 'mail' ? 'by mail' : 'in Chat'}: ${w.text}`)];
  const finds: Find[] = [...off, ...fresh.filter((l) => l.from)].slice(0, 3).map((l): Find => ({ id: `found~${l.m.item ?? l.m.id}`, glyph: glyph(l.m), tone: l.item?.type === 'activity' ? 'go' : 'calm', title: l.m.title, detail: l.off ? `${cap(dayShort(l.day, k.today))}${l.m.at && l.m.slot === 'timed' ? `, ${timeAt(k.zone, l.m.at)}` : ''}` : `Now ${dayShort(l.from!.day, k.today)}${l.from!.time ? `, ${l.from!.time}` : ''}`, href: hrefOf(l.m) }));
  if (sky?.said && whole) finds.push({ id: `sky~${day}`, glyph: 'weather', tone: 'rain', title: sky.said, detail: `${sky.f?.place ?? r.home?.label ?? 'Home'}, ${dayShort(day!, k.today)}`, href: `/weather?day=${day}` });
  return { change, facts, finds, text: `This is ready and waits for their yes. Nothing’s been changed${words.length ? ' or sent' : ''} yet.\n${facts.filter((f) => !notes.map(called).includes(f)).slice(0, 14).join('\n')}${notes.length ? `\nWorth knowing before they say yes: ${notes.map(called).join(' ')}` : ''}`.slice(0, 1200) };
}
/** What's on the button. */
function keepFor(steps: Step[]): string {
  const does = new Set(steps.map((s) => s.do)), one = steps.length === 1 ? steps[0]! : null, made = one?.do === 'create' ? one.item : undefined;
  return one?.do === 'remove' ? 'Remove it' : one?.do === 'training' && one.training?.what === 'race' ? 'Add the race' : made?.type === 'document' ? made.data.kind === 'list' ? 'Keep the list' : 'Keep the note' : made ? 'Add it' : one?.when === 'Done' ? 'Tick it off' : one?.when === 'Paid' ? 'Mark it paid' : one?.do === 'move-session' ? 'Move it' : does.size === 1 && does.has('move-session') ? 'Move them' : 'Keep it';
}
export const foundOf = (m: Made): Found => ({ text: m.text, facts: m.facts, ...(m.finds.length ? { finds: m.finds } : {}), ...(m.change.picture ? { picture: m.change.picture } : {}), change: m.change });
/** The same change with some of it other, and more put to it: what was put in it elsewhere, and isn't drawn here, stays as it is. */
export function remade(was: Change, now: Partial<Making>, c: Ctx, more: Pick<Making, 'words' | 'notes' | 'parts'> = {}): Promise<Made> {
  const mine = new Set(wordsIn(was).map((w) => `act~${w.id}`)), stale = staleIn(was, now.steps ?? was.steps, more.parts ?? []), noted = new Set([...notedIn(was), ...stale.flatMap((p) => (p as Noted).notes)]), f = frameOf({ parts: [...more.parts ?? [], ...was.parts ?? []] }), foreign = was.blocks.filter((b) => !isOurs(b) && !f?.over?.some((x) => x.id === b.id) && !f?.under?.some((x) => x.id === b.id)), its = foreign.length > 0 && !was.blocks.some(isOurs);
  return changeOf({ steps: was.steps, words: [...wordsIn(was), ...more.words ?? []], parts: [...(was.parts ?? []).filter((p) => !stale.includes(p) && !['word', 'noted', ...(more.parts && frameOf(more) ? ['frame'] : [])].includes((p as { is?: string } | null)?.is ?? '')), ...more.parts ?? []], notes: [...(was.notes ?? []).filter((n) => !noted.has(n)), ...more.notes ?? []], ...(was.day ? { day: was.day } : {}), ...(was.go ? { go: was.go } : {}),
    ...(f ? { ...(f.picture ? { picture: f.picture } : {}), ...(f.over ? { over: f.over } : {}), ...(f.under ? { under: f.under } : {}), ...(f.bare ? { bare: true as const } : {}), ...(f.keep ? { keep: f.keep } : {}), ...(f.go ? { go: f.go } : {}) } : {}), ...(!f && its ? { ...(was.picture ? { picture: was.picture } : {}), keep: was.keep } : {}),
    theirs: { blocks: foreign, acts: (was.acts ?? []).filter((a) => !mine.has((a as Act).id ?? '')) }, ...now }, c);
}

/* ---- put right by hand ---- */
/** With a message, a note or a list as they've written it themselves. Theirs is never looked over: it's their own. */
export function retold(change: Change, block: string, text: string): Change {
  const said = text.replace(/\r\n?/g, '\n').trim().slice(0, 20_000); if (!said) return change; const [kind, id] = [block.split('~')[0], block.slice(block.indexOf('~') + 1)], put = (b: Block) => change.blocks.map((x) => x.id === block ? b : x);
  // (one Ask's own rules put forward, by its step: ./reply.ts)
  const step = change.steps.find((s) => s.draft && block === `draft-${s.id}`), was = change.blocks.find((b) => b.id === block);
  if (step?.draft && was?.b === 'draft') { const now: Step = { ...step, draft: { ...step.draft, text: said }, say: saidDraft(step.say.replace(/^to /, '').split(': “')[0]!, said) }; return { ...change, steps: change.steps.map((s) => s === step ? now : s), blocks: put({ ...was, text: said }) }; }
  if (kind === 'draft') { const w = wordsIn(change).find((x) => x.id === id); if (!w) return change; /* (written again from here, it's from what they've put, not from what they took out) */ const { points: _, kept: __, ...bare_ } = w, now = reworded(bare_, said, said); return { ...change, parts: (change.parts ?? []).map((p) => p === w ? now : p), acts: (change.acts ?? []).map((a) => (a as Act).id === `act~${id}` ? actOf(now) : a), blocks: put(draftOf(now)).filter((b) => b.id !== `left~${id}` && b.id !== `put~${id}`) }; }
  if (kind !== 'wrote' && kind !== 'list') return change; const s = change.steps.find((x) => x.id === id), i = s?.item; if (!s || i?.type !== 'document') return change;
  const now: Step = kind === 'wrote' ? { ...s, item: { ...i, data: { ...i.data, body: asBody(said) } } } : { ...s, item: { ...i, data: { ...i.data, checks: checksOf(said, key) } } }, [b] = written(now); return { ...change, steps: change.steps.map((x) => x === s ? now : x), blocks: b ? put(b) : change.blocks };
}
export const edited = retold;

/* ---- writing to somebody ---- */
/** Something long, by their own words for it. ("I won't be long" and "everything's fine" are neither.) */
export const LONG_ONE = /\blong(?:er|ish)?,? (?:\w+ )?(?:letter|message|note|e-?mail|reply|one)\b|\b(?:full|whole) page\b|\bin (?:detail|full)\b|\b(?:tell|write to|letter to)\b.*\ball about\b|\b(?:send|write|give|text|e-?mail|message)\b.*\b(?:recipe|instructions)\b/i;
/** Something's to be kept from them, or another thing's asked for with it. What's handed on is only ever the request (`toSay`), and where that has one of these in it as well there's no telling whose ears it's for. */
const APART = /\b(?:remind me|surprise|secret|between (?:us|you and me|ourselves)|(?:he|she|they)\b[^.]{0,30}\b(?:know|find out|hears?|suspects?|cross|upset|mind)|quiet|not (?:a|one) word|nothing (?:about|of)|leave out|leaving out|hide|hiding|letting (?:on|slip)|really(?! (?:long|good|nice|detailed|thorough|big|full))|actually|(?:the )?truth|hate|can[’']?t stand|be (?:nice|polite|kind|careful|tactful)|not (?:the|about)|instead of|(?:add|put|book|cancel|move|delete|remove|plan|invite)\b|(?:don[’']?t|do not|never|without) (?:tell|telling|say|saying|mention|mentioning|let))\b|\b(?:tell|message|text|e-?mail|write to)\b.*\b(?:tell|message|text|e-?mail|write to)\b/i;
/** What begins what's to be said, in their own words: "saying I'm sorry", "why I can't come". Until one of these, "I" and "he" begin something else. */
const OPENS = /^(?:saying|telling|explaining|asking|thanking|wishing|inviting|congratulating|reminding|begging|how|why|what|where|whether|when)$/i, WHO_IT = /^(?:i|we|you|he|she|they|it|there|who|which|whose|that|this)$/i;
/** What a card or a letter's for, and nobody's reason. */
const OCCASION = /^(?:his|her|their) (?:birthday|wedding|anniversary|retirement|graduation|christening|exams?)\b/i, THANKS = /^(?:thank|thanks|thanking|congratulate|congratulating)$/i;
/** Where one thing they've said gives way to another: why, when, in spite of what, or what Ask's to be careful of. */
const GIVES_WAY = /^(?:but|though|although|because|cos|since|as|while|whilst|so|unless|except|apart|despite|given|considering|seeing|even|which|who|whose|privately|secretly|unaware|knowing|instead|minus|rather|yet|or|otherwise|hopefully|obviously|frankly|honestly|plus)$/i, ENDS = /^(?:when|if|until|till|before|after|without|with|not|never|only|just|in[- ]case|now|once|then|like|by|under|behind)$/i;
/** "And the new shed" is more of what it's about. Anything with somebody doing something in it is something else. */
export const MORE_OF = /^(?:(?:the|an?|some|his|her|their|my|our|all|both|those|these|two|three|four|\d+)\s+[\p{L}-]+|\p{Lu}[\p{L}-]+)(?:\s+(?:and\s+)?(?:(?:the|an?|of|in|for|at|on|from|his|her|their|my|our)\s+)*[\p{L}-]+){0,5}$/u, DOES = /\b(?:i|we|he|she|they|it|you|me|us|is|are|was|were|be|been|has|have|had|will|won|can|could|would|should|do|does|did|not|never|mustn|don|didn|isn|\p{L}+ing)\b|[’']/iu;
const DET = /^(?:the|an?|some|his|her|their|my|our|that|this|those|these)$/i, /** What "to" goes on with, and no reason for it: "happy to come", "ask him to ring". */ MEANT = /^(?:wants?|wanted|like|likes|love|loves|need|needs|have|has|had|having|going|able|unable|happy|sorry|glad|pleased|ready|used|hop(?:e|es|ing)|try|trying|got|ought|how|what|where|which|when|whether|him|her|them|us|me|you|keen|planning|plans?|due|meant|supposed|free|easy|time|chance|back|over|round|along|welcome|next|not|go|goes|went|come|comes|move|on|up|it|offered|promised|agreed|decided|forgot|remember|\p{Lu}\p{L}*)$/u;
/** All of it but one thing, or something that somebody isn't to know: there's no telling what's safe to hand on. */
const ALL_BUT = /\b(?:other than|bar (?:the|his|her|my|our|their|one)|sav(?:e|ing) (?:the|for|his|her|my|our|their|one))\b/i, NOT_THEIRS = /\b(?:(?:nobody|no[- ]one) (?:else )?(?:knows?|must|should|can|is to|has)|\p{Lu}\p{L}+ (?:mustn[’']?t|must not|isn[’']t to|shouldn[’']?t))\b/iu;
/** The few things that are always said the same way, which "a letter that says" can be of: "I'm sorry", with what for where that's all there is after it. */
const SET_SAID = /\b(?:(?:that|which) says?|to say) ((?:(?:I[’']m|we[’']re) (?:(?:so|very|really) )?)?sorry|thank you|thanks|well done|good luck|(?:I|we) (?:love|miss) (?:you|him|her|them)|get well soon|happy birthday|congratulations)\b( (?:about|for) (?:the|his|her|my) [\p{L}-]+(?: [\p{L}-]+)?)?(.*)$/iu;
/** The one thing they've asked to have said, and what that's straight about: it stops as soon as anything else begins. Cut short, it's still what they asked for; let run, it may be why they asked, which was said to
 *  Ask and nobody else. `open`: it's in their own words already ("ask him if he's free"). */
function cutShort(s: string, open: boolean, making: boolean): string {
  const w = s.trim().split(/\s+/), bare = (x = '') => x.replace(/[’'].*$/, '').replace(/[^\p{L}\p{N}-]/gu, ''), at = w.findIndex((x) => /^(?:letter|message|note|e-?mail|recipe|reply|one|text|about|full|detail|page|instructions|how)$/i.test(bare(x))); let own = open, thanks = false, i = open || at < 0 || /^(?:thank|congratulate)$/i.test(w[0] ?? '') ? 1 : Math.max(1, at), from = open ? 2 : i;
  /* (a thing with somebody doing something to it, "the present I binned", is the thing and no more; and where that's what they're planning, "the party we're throwing him", it isn't even that) */
  const second = (n: number): number => { if (n < 2 || !DET.test(bare(w[n - 2])) && !DET.test(bare(w[n - 3]))) return -1; const x = w[n]!; if (!/^(?:i|we|he|she|they|nobody|you)\b/i.test(x) && !(/^\p{Lu}/u.test(x) && w[n + 1] && !/^(?:and|or|in|on|at|for)$/i.test(w[n + 1]!) && !/^\p{Lu}/u.test(w[n - 1]!) && !/[’']s$/.test(x))) return -1; if (!/^(?:we|i)[’'](?:re|m)$/i.test(x)) return n; const of = [n - 2, n - 3, n - 4].find((y) => y > from && /^(?:for|to|about|of|with|at)$/i.test(bare(w[y]))); return of ?? n; };
  for (; i < w.length; i++) {
    const x = bare(w[i]), was = bare(w[i - 1]), next = bare(w[i + 1]); if (/^and$/i.test(x)) { /* ("telling him the van's sold and that I'll be late") */ if (own && /^that$/i.test(next)) { i++; continue; } const to = w.findIndex((y, n) => n > i && /^and$/i.test(bare(y))), more = w.slice(i + 1, to < 0 ? undefined : to).join(' '); if (MORE_OF.test(more) && !DOES.test(more)) { if (to < 0) return w.join(' '); i = to - 1; continue; } break; }
    const two = own || thanks || !open ? second(i) : -1; if (two > 0) { i = two; break; } if (own && i > from + 1 && (/^to$/i.test(x) && /^\p{Ll}/u.test(next) && !DET.test(next) && !/^(?:you|him|her|them|us|me|it|work|bed|school|town|church)$/i.test(next) && !MEANT.test(was) || /^(?:when|if)$/i.test(x) && /^(?:i|we)$/i.test(next) || /^in$/i.test(x) && /^place$/i.test(next))) break;
    // (thanked for a thing, it's only the thing: "for the jumper I gave away")
    if (!own && THANKS.test(x) && /^(?:to|and|letter|message|note|e-?mail)$/i.test(was) || !own && /^(?:thanking|congratulating)$/i.test(x)) { thanks = true; if (/^(?:him|her|them)$/i.test(next)) i++; continue; }
    if (!own && (OPENS.test(x) || /^to$/i.test(x) && /^(?:say|tell|ask|wish|explain|let)$/i.test(next))) { own = true; if (/^to$/i.test(x)) i++; from = i + 1; continue; } if (/^that$/i.test(x) && /^(?:saying|say|know|explaining|am|sorry|sure|glad)$/i.test(was) && own) continue; if (GIVES_WAY.test(x) || /^even$/i.test(x)) break; if (own) { /* ("saying I'm fine when I'm not") */ if (/^in$/i.test(x) && /^case$/i.test(next) || /^(?:when|if)$/i.test(x) && /\bnot\b|n[’']t\b/i.test(w.slice(i).join(' '))) break; continue; }
    if (WHO_IT.test(x) || /n[’']t$/i.test(w[i]!) || ENDS.test(x) && !(making && /^with$/i.test(x) && !/^(?:no|nothing|none|out)$/i.test(next)) || /^in$/i.test(x) && /^case$/i.test(next)) break; if (!thanks && /^for$/i.test(x) && !OCCASION.test(w.slice(i + 1, i + 3).join(' ')) && (/^(?:his|her|their|them|him|me|now|once|fun)$/i.test(next) || /^an?$/i.test(next) && w.slice(0, i).some((y) => /^about$/i.test(bare(y))))) break; if (/^to$/i.test(x) && !THANKS.test(next) && !/^(?:the|an?|my|our|his|her|their)$/i.test(next) && !/^\p{Lu}/u.test(next)) break;
    // ("about the garden, making out that all's well": what they're doing by it is no part of it)
    if (thanks && /^looking$/i.test(x) && /^after$/i.test(next)) { i++; continue; } if (/ing$/i.test(x) && !/^(?:morning|evening|wedding|meeting|building|painting|christening|king|ring|spring|thing|everything|training)$/i.test(x) && !/^(?:about|of|for|the|an?|his|her|their|my|our)$/i.test(was)) break;
  } return w.slice(0, i).join(' ');
}
/** Who it's to is known already, and what they're called in it ("my useless brother") is nobody's but Ask's. */
const TO_WHOM = /^(write|send|give|text|e-?mail|message|drop)\s+(?!(?:an?|the|full|that)\b).{1,60}?\s+(?=(?:an?|the|my|full|that)\s+(?:[\p{L}’'-]+\s+){0,5}?(?:letter|message|note|e-?mail|recipe|instructions|reply)\b)/iu;
const CLAUSES = /[;:!?()[\]\n]+|[.,](?=\s|$)|\s+[–—-]+\s+/, ASKED_FOR = /\b(?:write|send|give|text|e-?mail|message|tell|let|drop|reply|draft|compose|post)\b|\ban?\s+(?:[\p{L}-]+\s+){0,3}(?:letter|message|note|e-?mail|recipe|reply)\b/iu;
/** What they asked to have written to somebody, and that by itself: "write Tom a long letter about the garden", whatever's said in front of it, after it or in the same breath. '' where it can't be told. */
export function toSay(asked: string): string { for (const s of asked.split(CLAUSES)) { if (!LONG_ONE.test(s) && !TO_MAKE.test(s)) continue; const m = ASKED_FOR.exec(s); if (!m) continue; if (ALL_BUT.test(s) || NOT_THEIRS.test(s)) return ''; const set = SET_SAID.exec(s), its = `${cutShort(set ? s.slice(m.index, set.index).trim() : s.slice(m.index), false, TO_MAKE.test(s))}${set ? ` saying ${set[1]}${set[2] && !set[3]!.trim() ? set[2] : ''}` : ''}`.replace(TO_WHOM, '$1 '); return its.split(' ').length > 2 && !APART.test(its) ? its.slice(0, 300) : ''; } return ''; }
/** What came after it in the same breath, and was left out: it's said to them, and to nobody else. */
export function leftOut(asked: string): string | undefined { const its = toSay(asked); if (!its) return undefined; const end = its.split(' ').slice(-2).join(' '); for (const s of asked.split(CLAUSES)) { const at = LONG_ONE.test(s) || TO_MAKE.test(s) ? s.lastIndexOf(end) : -1; if (at >= 0) { const more = s.slice(at + end.length).trim(); return more.length > 3 ? more.slice(0, 120) : undefined; } } return undefined; }
/* ---- what's to be kept from them ----
 * All that they asked to have said is said. What's kept back is only what they've marked as an aside to Ask, and that by what the words do and not by which they are: "keep the party quiet" is an order
 * to Ask, and "and to keep the dog quiet" is what somebody's to be told; "it's a surprise" says how to treat it, and "I've got a surprise for him" is news for him. */
const ASIDE = new RegExp([
  // an order to Ask about what's not to be said
  `(?<!\\bto )\\b(?:don[’']?t|do not|never|without) (?:\\p{L}+ (?=let|tell))?(?:tell(?:ing)?|say(?:ing)?|mention(?:ing)?|let(?:ting)? (?:on|slip|(?:him|her|them) know))\\b`, `(?<!\\bto )\\bkeep(?:ing)? (?!(?:the|your|his|her|my) (?:dogs?|cats?|bab(?:y|ies)|kids|children|boys|girls|music|noise|telly|tv)\\b)[^.;!?,)\\n]*\\b(?:quiet|secret|to yourself|out of it)\\b`, `\\bnot (?:a|one) word\\b`, `\\bnothing (?:about|of) (?![^,.;]*\\b(?:is|are|was|were|has|have|had|will|can|could|needs?|matters)\\b)`, `(?<!\\bto )\\bleav(?:e|ing) (?:(?:him|her|them) )?out\\b`,
  // who isn't to know it
  `\\b(?:he|she|they|nobody|no one|\\p{Lu}\\p{L}+)(?: (?:must ?n[o’']?t|must not|shouldn[’']?t|isn[’']t to|aren[’']t to|is not to)|[’']s not to) (?:know|hear|find out|suspect)\\b`, `\\b(?:he|she|they)(?: (?:can[’']?t|doesn[’']?t|don[’']?t) (?:know|find out|suspect)|[’']s no idea| has no idea)\\b(?! (?:where|how|what|why|when|who|whether|if|the|yet)\\b)(?=.* (?:about|of|that|I|we|I[’']\\p{L}+|we[’']\\p{L}+|it|his|her|their)\\b)`, `\\bdo(?:es)?n[’']?t want (?:\\p{L}+ ){1,3}(?:to (?:know|hear|find out|think)|knowing|finding out)\\b`, `\\b(?:nobody|no one) (?:else )?knows\\b(?! (?:where|how|what|why|when|who|whether|if)\\b)`,
  // what's said to Ask by itself: how it really is, and what they think of it
  `\\bbetween (?:us|you and me|ourselves|you and I)\\b`, `\\b(?:the|in) truth\\b`, `\\b(?:secretly|privately|real reason|make (?:something|it) up)\\b`, `\\b(?:it|that|this)[’']?s (?:meant to be |supposed to be )?(?:a|his|her|their) (?:big )?(?:surprise|secret)\\b`, `\\b(?:his|her|their) (?:big )?(?:surprise|secret)\\b`, `^(?:\\W|but |and |though |although )*(?:really\\b|it[’']s really\\b|(?:I[’']m|I|we[’']re) really (?:going|off|at|in|with|seeing|meeting|staying|doing|planning|just)\\b)`, `^\\W*(?:(?:but|and|though|although) )?not that (?:I|we)\\b`, `\\bI (?:hate|loathe|can[’']?t (?:stand|bear|face)) (?:it|him|her|them|his|their)\\b`, `^\\W*(?:(?:but|and|though) )?(?:I[’']m|it[’']s|I[’']ve|that[’']s) not(?: really| true)?\\W*$`, `\\([^)]*\\bI(?:[’']m not|[’']ve not| don[’']?t| can[’']?t| just)\\b`,
  // (all but one thing, where that's what a letter's to be of. "Everything's ready except the cake" is news)
  `\\babout (?:everything|anything|all of it)\\b[^,.;]*?(?= (?:other than|apart from|except|but|bar|save)\\b)`,
].join('|'), 'iu');
/** That what's just been said was an aside: "keep that to yourself", "but he'd be cross". */
const THAT_WAS = /^\W*(?:(?:but|and|so|please) )*(?:keep(?:ing)? (?:that|it|this) (?:to yourself|quiet|secret|between us)|(?:that|it)[’']s (?:between us|private|a secret|just for you|not for (?:him|her|them))|(?:don[’']?t|do not|never) (?:tell|say|let) (?:(?:him|her|them) )?(?:that|so|this|it|know)\b|(?:he|she|they)(?:[’']ll|[’']d| will| would) (?:be (?:\p{L}+ )?(?:cross|upset|hurt|furious|angry|annoyed)|mind|go mad|hate)\b)/iu, /** "I overslept, but tell her it's traffic". */ SAY_INSTEAD = /^\W*(?:but|so|and just|just) (?:tell|say to) (?:him|her|them) (?:it|that|I|we|there)\b/i;
/** Nothing but an order to Ask, or a word on what's just been said, with nothing of its own in it to keep back: “not a word”, “but she mustn’t know”. */
export const onlyAside = (x: string): boolean => (ASIDE.test(x) || THAT_WAS.test(x)) && !wordsOf(x.replace(ASIDE, ' ').replace(THAT_WAS, ' ')).size;
/** What an aside's of, without the words that only say to keep it back: “don’t mention the party” is of the party. It's all of it where that can't be told. */
export const asideOf = (x: string): string => { const m = ASIDE.exec(x), t = m?.index === 0 ? x.slice(m[0].length).replace(/^[\s,;:–—-]*(?:(?:him|her|them|that|about|of)\s+)*/iu, '') : ''; return wordsOf(t).size ? t : x; };
/** Another thing they do want said: "and ask him to bring the ladder", "and to keep the dog quiet". */
const AS_WELL = /^\W*(?:(?:and|then|also|please|but)\s+)*(?:(?:ask|tell|thank|wish|remind|say) (?!nothing|not\b)|let (?:him|her|them) know|that\b|to \p{Ll})/iu;
/** Who's to be told, and nothing yet to tell them: "Tell Ada," */
export const ONLY_WHO = /^\W*(?:(?:[Pp]lease|[Cc]an you|[Cc]ould you) )*(?:[Tt]ell|[Tt]ext|[Mm]essage|[Ee]-?mail|[Ww]rite to|[Ll]et|[Aa]sk|[Ss]end)(?: (?:\p{Lu}[\p{L}’'-]*|and|my \p{L}+|him|her|them))*(?: know)?(?: an? (?:message|text|note|e-?mail))?\W*$/u, OPENING = /^\W*(?:(?:[Pp]lease|[Cc]an you|[Cc]ould you|[Ww]ill you) )*(?:[Tt]ell|[Tt]ext|[Mm]essage|[Ee]-?mail|[Ww]rite to|[Ll]et|[Rr]emind)\s+(?:\p{Lu}[\p{L}’'-]*(?:\s+(?:and\s+)?(?!(?:I|I[’']\p{L}+)\b)\p{Lu}[\p{L}’'-]*)*|my \p{L}+|him|her|them)(?:\s+know)?(?:\s+to say)?(?:\s+that)?\s*,?\s*/u;
/** What anybody says to be civil, and nobody has to have been told to. */
export const CIVIL = /\b(?:hope|sorry|thank\w*|love|see you|let me know|look(?:ing)? forward|cheers|please|apologi\w*|take care|all the best|best wishes|is that (?:ok|all right)|hear from|well done|lovely|great)\b/i;
/** Where one thing that's to be said gives way to the next. */
const PIECE = /(\s*[,;–—]\s+(?:(?:and|but|because|as|since|so|cos|though) )?|\s+(?:because of|because|cos|due to|thanks to)\s+|\s+(?:and|but|since|as|so) (?=(?:I|we|he|she|they|it|the|my|our|there|that|you)(?:[’']\p{L}+)?\s|\p{Lu}))/u;
/** With only the pieces of it that may stay, or what `cut` leaves of one: each goes with what joins it to the one in front. */
export function pieced(text: string, may: (piece: string, first: boolean) => boolean, cut: (piece: string) => string = () => ''): string { return sentences(text).map((s) => { const all = s.split(PIECE), out: string[] = []; for (let i = 0; i < all.length; i += 2) { const x = may(all[i]!, !out.length) ? all[i]! : cut(all[i]!); if (!x) continue; if (out.length) out.push(all[i - 1]!); out.push(x); } const t = out.join('').trim(); return t && /[.?!]$/.test(s) && !/[.?!]$/.test(t) ? `${t}.` : t; }).filter(Boolean).join(' '); }
/** What they've asked to have said, and the words of what they've said is to be kept back that aren't in it. An aside goes on to the end of its sentence, and into the next while that's still about "it", or until they ask for something else to be put in. */
export function keptBack(asked: string): { said: string; back: Set<string>; aside: string } {
  const said: string[] = [], back: string[] = []; let on = false, bare = false; for (const x of asked.split(/(?<=[,;.!?)\n])\s+|\s+(?=\()|\s+(?=(?:but|though|although|without|because)\b)|\s+(?=and (?:he|she|they|it|I|we|nobody|ask|tell|thank|don|not|never|say|nothing|leave|make|keep|to|that)\b)|(?<=\babout (?:everything|anything|all of it)\b[^,.;]*)\s+(?=(?:other than|apart from|except|but|bar|save)\b)/iu)) {
    const told = said.length > 0 && !(said.length === 1 && ONLY_WHO.test(said[0]!)), prior = said.length > 1 && !AS_WELL.test(said.at(-1)!);
    if (told && SAY_INSTEAD.test(x)) { if (prior && !on) back.push(said.pop()!); on = false; } else if (told && THAT_WAS.test(x)) { if (on || prior) { if (!on) back.push(said.pop()!); on = false; back.push(x); continue; } on = true; bare = true; }
    else if (told && ASIDE.test(/^(?:other than|apart from|except|bar|save|but)\b/i.test(x) && /\babout (?:everything|anything|all of it)\b[^,.;]*$/i.test(said.at(-1) ?? '') ? 'about everything but' : x)) { on = true; bare = !wordsOf(x.replace(ASIDE, ' ')).size; } else if (AS_WELL.test(x)) on = false; else if (on && !bare && /[.!?)]$/.test(back.at(-1) ?? '') && !/\b(?:it|that|this|them)\b/i.test(x)) on = false; else if (on) bare = false;
    (on ? back : said).push(x);
  }
  const has = wordsOf(said.join(' '), true); return { said: said.join(' ').replace(OPENING, '').trim(), back: new Set([...wordsOf(back.join(' '))].filter((w) => !has.has(w))), aside: flat(back.join(' ')) };
}
/** One piece of what's to be said, up to where what's kept back begins: "I'm busy on Friday planning your party" is still "I'm busy on Friday". Only what they said themselves stands by itself so. */
export function upTo(piece: string, back: ReadonlySet<string>, said: string): string { const w = piece.trim().split(/\s+/), at = w.findIndex((x) => [...wordsOf(x, true)].some((y) => back.has(y))); if (at < 1) return ''; const its = w.slice(0, at).join(' ').replace(/(?:\s+(?:(?:I|we)[’']?\p{L}*|a|an|the|my|our|your|his|her|their|of|for|to|at|in|on|with|from|by|about|because|as|and|but|so|due|is|are|was|be|being|just|really|very))+$/iu, ''), has = wordsOf(said, true), of = [...wordsOf(its, true)]; return its.split(' ').length > 2 && of.length > 0 && of.every((y) => has.has(y)) ? its : ''; }
/** What they've plainly asked to have put in it as well: "and ask him to bring the projector", "thank her for the jumper". Said to somebody else, or not to be told, it isn't among them. */
function askedOf(asked: string, to: readonly Someone[]): string { const who = ['him', 'her', 'them', 'if', 'whether', 'for', 'to', 'about', 'that', ...to.map((p) => firstName(p.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))].join('|'), OF = '(?:ask|thank|tell|wish|congratulate|remind|say)', m = asked.matchAll(new RegExp(`(?:[,;.]|\\band|\\bthen)\\s+(?:also |please |then |and )*(${OF} (?:(?:${who})\\b|(?<=say )(?!nothing|not\\b|no\\b))[^.;?!]*?)(?=[,;.?!]|$|\\s+and (?:also |then )?${OF}\\b)`, 'giu')); return [...m].filter((x) => !ALL_BUT.test(x[1]!)).map((x) => cutShort(x[1]!.trim(), !/^(?:thank|congratulate)/i.test(x[1]!), false)).filter((x) => !APART.test(x)).join('; ').slice(0, 400); }
/** Asked to send how something's made, now or in what "that" is: "send that to Ada", after a recipe. */
export const ofMaking = (c: Ctx): boolean => TO_MAKE.test(c.asked) || /\b(?:that|it|this|them)\b/i.test(c.asked) && TO_MAKE.test(c.before.at(-1)?.asked ?? '');
/** A message in their own words, from what was found. Every time, day, place and name in it is one that's there. Null: it couldn't be written from that. */
export async function written_(c: Ctx, o: { to: Someone[]; say: string; from?: string[]; what?: string; was?: string; /** what there is to be told, besides what it's from */ open?: readonly string[] }): Promise<string | null> {
  const names = listOf(o.to.map((p) => firstName(p.name))), theirs = spoken(c), bad_ = closed(c, [o.say, names, ...o.to.map((p) => p.name), ...(o.from ?? []), ...(o.open ?? [])], o.say), from = (o.from ?? []).filter((f) => !private_(f, `${lately(c)}\n${o.say}`, false, c.asked).length), how = ofMaking(c) ? { amounts: true as const } : {}, long = LONG_ONE.test(c.asked), /* (all it's ever handed of how they put it is the request: what's beside that was said to Ask, and nobody else) */ own_ = o.was || flat(c.asked) === flat(o.say) ? '' : [toSay(c.asked), askedOf(c.asked, o.to)].filter((x) => x && !private_(x, lately(c), true, c.asked).length).join('; '), source = [o.say, theirs, names, ...o.to.map((p) => p.name), ...from], ok = (t: string) => { const bad = [...amiss(t, source, { clock: c.r.clock, done: true, ...how }), ...bad_(t).map((x) => `“${x}” is private to them`)]; return t.length > (long ? 4000 : 900) ? [...bad, 'it’s too long'] : bad; }; let more = '';
  for (let i = 0; i < 2 && !c.signal.aborted; i++) {
    const got = await c.write({ ...how, ...(how.amounts ? { loose: true as const } : {}), ...(long ? { most: 1400 } : {}), about: `${o.what ?? (long ? 'A message' : 'A short message')} from the person you’re helping to ${names}, in the person’s own voice: “I”, British English, warm and plain, ${long ? 'as long as they asked for, in full' : 'one to three sentences'}. Begin with ${names}. No sign-off, no subject, nothing but the message. What they want to say: ${o.say.slice(0, 600)}${own_ ? `\nAs they asked for it: ${own_}` : ''}${o.was ? `\nIt says this now, and is to be changed as they’ve asked: ${o.was}` : ''}${more}`, from: from.slice(0, 12).join('\n') }); if (!got) break;
    const t = tidied(got).replace(/^(?:message|text|email)\s*:\s*/i, '').replace(/^[“"']|[”"']$/g, '').trim(), bad = ok(t); if (!t) continue; if (!bad.length) return t; more = `\n(It was “${t.slice(0, 200)}”, but ${bad.slice(0, 3).join(', and ')}. Write it again without that.)`;
    if (i) { const left = mended(opened(t, bad_), source, { clock: c.r.clock, done: true, ...how }); if (left.length > 12 && !ok(left).length) return left; }
  }
  // (with nothing written, it's as they put it themselves)
  // ("A long letter about the garden" is what they asked for, and no letter. "The list for Friday is done" says something)
  const bare = o.say.trim(), IS = /\b(?:is|are|was|were|has|have|had|will|won[’']?t|can|can[’']?t|came|went|needs?|\p{L}+n[’']t)\b|\p{L}[’']s (?!\p{L}+ (?:letter|message|note|recipe)\b)/iu; if (/^(?:an?|some)\s+(?:[\p{L}-]+\s+){0,3}(?:letter|message|note|recipe|poem|e-?mail|story|list|card|text)(?=\W*$|\s+(?:about|for|to|of|on|saying|telling|asking|with)\b)/iu.test(bare) || /^the\s+(?:[\p{L}-]+\s+){0,3}(?:letter|message|note|recipe|poem|e-?mail|story|list|card|text)(?=\W*$|\s+(?:about|for|to|of|on|saying|telling|asking|with)\b)/iu.test(bare) && !IS.test(bare) || /^about\b/i.test(bare) && !/[:?]/.test(bare)) return null;
  const own = tidied(o.say).replace(/[^.?!]$/, '$&.'), t = own ? `${/^(?:hi|hello|dear)\b/i.test(own) || own.toLowerCase().startsWith(names.toLowerCase()) ? '' : `${names}, `}${/^(?:I\b|I’|\p{Lu}\S*\s\p{Lu})/u.test(own) ? own : own.charAt(0).toLowerCase() + own.slice(1)}` : ''; return t && !ok(t).length ? cap(t) : null;
}
/** When each of these last wrote, or was written to. */
const chatRows = new WeakMap<object, Promise<AnswerOf<'chat.sync'>['chats']>>();
const chatsOf = (c: Ctx) => { if (isShut('chats')) return Promise.resolve([]); let p = chatRows.get(c.r); if (!p) chatRows.set(c.r, p = ask(c, 'chat.sync', { query: { limit: 1 } }).then((x) => x.home === 'here' ? x.chats : [], () => [])); return p; };
const ofWay = (way: 'mail' | 'chat'): Area => way === 'chat' ? 'chats' : 'mail', shutOut = (a: Area): { no: Answer } => ({ no: { say: `${LOCKED[a]}. Open ${a === 'mail' ? 'it' : 'them'} and ask again.`, used: [] } });
/** Somebody by name, and how they're usually written to: whichever of mail and chat was used last. `way`: how they asked for it to go. */
export async function someone(c: Ctx, name: string, way?: 'mail' | 'chat'): Promise<Someone | { no: Answer }> {
  const got = await onePerson(c.r, name, { typed: c.asked, facts: c.known }); if ('no' in got) return got; if (way && isShut(ofWay(way))) return shutOut(ofWay(way)); const { who } = got, mail = isShut('mail') ? undefined : recordOf(who, await c.r.things())?.data.emails[0], row = who.account ? (await chatsOf(c)).find((x) => x.kind === 'pair' && !x.ended && !x.left && x.people.some((p) => p.account === who.account)) : undefined;
  const last = mail && row && !way ? (await c.r.mail({ person: mail }).catch(() => [])).map((x) => Date.parse(x.at)).sort((a, b) => b - a)[0] : undefined, chat = row && (way ? way === 'chat' : !mail || !last || Date.parse(row.last ?? '') > last);
  const p: Someone = { id: who.id, name: who.name, ...(mail ? { mail } : {}), ...(who.account ? { account: who.account } : {}), ...(row ? { chat: row.id } : {}) }; if (chat) return { ...p, via: 'chat' }; if (mail) return { ...p, via: 'mail' }; if (row) return { ...p, via: 'chat' };
  // (they may have a chat, or be written to by mail, and neither's to be seen till it's opened)
  if (who.account && isShut('chats')) return shutOut('chats'); if (isShut('mail') && recordOf(who, await c.r.things())?.data.emails[0]) return shutOut('mail');
  return { no: { say: `${who.name}’s email address isn’t in People${who.account ? ', and you haven’t got a chat with them here' : ''}, so there’s nowhere to send it.`, used: [{ id: who.id, title: who.name, href: `/people/${encodeURIComponent(who.id)}` }] } };
}
/** Whether mail is theirs to send from here. When that can't be asked, it's found out when it's sent. */
export const mailIsTheirs = async (c: Ctx): Promise<boolean> => { if (isShut('mail')) return false; try { return (await ask(c, 'mail.access', {})).on; } catch (e) { return (e as { code?: string }).code !== 'not_allowed'; } };
