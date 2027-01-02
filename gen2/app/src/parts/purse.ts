// The one door to Money's sums (packages/purse) from the page, and everything that can be said and done about them. Only what's loaded late may import this, and does so by name, so that its hook is there from the first draw: none of it is in the first load.
//
// Everything's worked out here, from what's on this device already: nothing more is asked of InFlite, and nothing that's worked out is ever written down. It reads through `items.all` alone, so what's locked is never in it.
// On a new device what's here may not be all there is. So the sums count only once what came in and went out here is, for each month and currency, just what `money.get` says. Until then it says it isn't sure, and every page is as it was without them.
import { batch, signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { say } from '@inflite/ui';
import type { Change, Patch } from '@inflite/client';
import type { AnswerOf } from '@inflite/contract';
import { LOOK, monthsIn, purseOf, rulesOf, sortOf, type Cash, type Offer, type Purse, type PurseIn } from '@inflite/purse';
import { keyOf } from '@inflite/purse/sorts.ts';
import { changes, failed, items, kept, me, online, shut, stirred, useRoute, waiting } from '../data.ts';
import { isShut, shutting, turned } from '../native/locks.ts';
import { nowHere, useNow } from './now.ts'; import { mayEditIn } from './rights.ts'; import { addDays, dateName, dayAt, instantOn } from './words.ts';
export { tried, costsFor, opensAt, sortOf, rulesOf, stripOf, SORTS, LOOK } from '@inflite/purse';
export type { Purse, Sort, Pay, Offer, Income, Tried, Due, Ahead } from '@inflite/purse';

type Money = Pick<AnswerOf<'money.get'>, 'months'>; type Spaces = AnswerOf<'spaces.list'>['spaces'];
interface Had { who: string; items: Cash[]; tasks: PurseIn['tasks'] }
/** What InFlite says came in and went out. `good`: it's as things are now, so what's here can be held to it */
interface Told { months: Money['months']; today: string; good: boolean; again(): Promise<unknown> }
const had = signal<Had | null>(null), told = signal<Told | 'none' | null>(null), /** null: not known yet */ sure = signal<boolean | null>(null), thought = signal<NonNullable<PurseIn['thought']>>([]), away = signal<Record<string, string>>({});
const SURE = 'purse.sure', TRIED = 'money.tried', AWAY = 'money.away', EVER = '9999-12-31', SECOND = 10e3; let spaces: Spaces = [], /** what it last came to, and of what */ last: { of: unknown[]; purse: Purse } | null = null;

/* ---- what's here ---- */
let users = 0, turn = 0, stale = true, loaded: string | undefined, timer: ReturnType<typeof setTimeout> | undefined, second: ReturnType<typeof setTimeout> | undefined;
const soon = (ms: number) => { stale = true; clearTimeout(timer); if (users) timer = setTimeout(() => { timer = undefined; void read(); }, ms); };
/** All of it goes, at once. `who`: and what was known of them, as they've gone. */
function drop(who = false): void { turn++; stale = true; clearTimeout(timer); clearTimeout(second); second = undefined; last = null; batch(() => { had.value = null; if (who) { loaded = undefined; told.value = null; sure.value = null; thought.value = []; away.value = {}; } }); }
// (nothing that's shown changes under a finger: it's read once that's up)
let touched = false, pressed = false; const isDown = () => touched || pressed, up = () => { if (!isDown() && stale && users && !timer) soon(0); };
const touch = (e: Event) => { touched = (e as TouchEvent).touches.length > 0; up(); }, press = (e: Event) => { if ((e as PointerEvent).pointerType !== 'touch') { pressed = e.type === 'pointerdown'; up(); } }, TOUCH = ['touchstart', 'touchend', 'touchcancel'], PRESS = ['pointerdown', 'pointerup', 'pointercancel'], HOW = { passive: true, capture: true };
const hears = (on: boolean) => { const f = on ? addEventListener : removeEventListener; for (const n of TOUCH) f(n, touch, HOW); for (const n of PRESS) f(n, press, HOW); touched = pressed = false; };
const isOurs = (i: { type: string; title: string; space: string }) => i.type === 'task' && i.title === LOOK && i.space === 'me';
async function read(): Promise<void> {
  const who = me.peek()?.account; if (!who || isShut('money') || shut()) return; if (isDown()) { stale = true; return; } const mine = ++turn, mayStill = () => mine === turn && me.peek()?.account === who && !isShut('money') && !shut(); stale = false;
  try {
    const first = loaded !== who, [all, was, t, a] = await Promise.all([items.all((i) => i.type === 'money' || isOurs(i)), ...[SURE, TRIED, AWAY].map((k) => first ? kept.get(k).catch(() => undefined) : undefined)] as const); if (!mayStill()) return; if (isDown()) { stale = true; return; }
    const tasks = all.flatMap((i): PurseIn['tasks'] => i.type === 'task' ? [{ id: i.id, title: i.title, links: i.links, done: !!i.data.done, /* (one that's been given a time is for that day where they are, which needn't be the day it is in Greenwich) */ ...(i.data.due ? { due: i.data.due.length > 10 ? dayAt(nowHere().zone, i.data.due) : i.data.due } : {}) }] : []), since = addDays(nowHere().today, -7), lives = (x: { task: string }) => tasks.some((y) => y.id === x.task && (y.due ?? '').slice(0, 10) >= since);
    // (what's been read from this device isn't to hand until it's been asked for by name, and nothing else on the page may name a reminder that's for another day: so its Stop or Done would have found nothing the first time)
    for (const t of tasks) items.now(t.id);
    batch(() => { if (first) { loaded = who; if (was === true && sure.peek() === null) sure.value = true; thought.value = Array.isArray(t) ? t as typeof thought.value : []; away.value = a && typeof a === 'object' ? a as Record<string, string> : {}; } had.value = { who, items: all.filter((i) => i.type === 'money'), tasks }; });
    // (what a cost was is only wanted while there's something to remind them of it)
    const still = thought.peek().filter(lives); if (still.length !== thought.peek().length) keeps(TRIED, thought, still);
  } catch { if (mayStill() && !had.peek()) sure.value = false; }
}
/** Looks after them while something shows them: the first look is once that's been drawn, and the next a second after things here last changed. */
export function keepPurse(): () => void { if (!users++) hears(true); if (stale || !had.peek()) soon(0); return () => { if (!--users) { hears(false); if (timer) { clearTimeout(timer); timer = undefined; stale = true; } clearTimeout(second); second = undefined; } }; }
{ let now = true; stirred.subscribe(() => { if (!now) soon(1000); }); turned.subscribe(() => { if (!now) soon(0); }); now = false; }
shutting.add((areas) => { if (areas.includes('money')) drop(); });
me.subscribe((who) => { if (had.peek() ? had.peek()!.who !== who?.account : loaded !== undefined && loaded !== who?.account) drop(true); });

/* ---- whether that's all there is ---- */
/** What's here is the same as InFlite has it, in each of its twelve months and in every currency: before anything's left out or joined. */
export function agrees(all: Cash[], months: Money['months'], today: string): boolean {
  const first = addDays(`${today.slice(0, 7)}-01`, -335).slice(0, 7), here = monthsIn(all), there = new Map(months.map((m) => [`${m.month} ${m.currency}`, m])), in_ = (k: string) => k.slice(0, 7) >= first && k.slice(0, 7) <= today.slice(0, 7);
  return [...new Set([...here.keys(), ...there.keys()])].filter(in_).every((k) => (here.get(k)?.in ?? 0) === (there.get(k)?.in ?? 0) && (here.get(k)?.out ?? 0) === (there.get(k)?.out ?? 0));
}
const canJudge = () => { const t = told.value; return had.value && t && t !== 'none' && t.good && !waiting.value && !changes.value.size ? t : null; };
/** Holds the one to the other. Once it's been so it's trusted, with no connection too: and it takes two looks, ten seconds apart, to say otherwise. */
function judge(final = false): void {
  const t = canJudge(); if (!t) return; if (agrees(had.peek()!.items, t.months, t.today)) { clearTimeout(second); second = undefined; if (sure.peek() !== true) { sure.value = true; void kept.set(SURE, true).catch(() => {}); } return; }
  if (sure.peek() !== true) { sure.value = false; return; } if (final) { sure.value = false; void kept.set(SURE, false).catch(() => {}); return; }
  second ??= setTimeout(() => { void (async () => { await t.again().catch(() => {}); await read(); second = undefined; judge(true); })(); }, SECOND);
}
/** Which spaces there are, and what they may do in each. */
export const tellSpaces = (x: Spaces): void => { spaces = x; };
export const tellPurse = (x: Told | 'none' | null): void => { told.value = x; judge(); };
had.subscribe(() => judge()); changes.subscribe(() => judge());

/* ---- and what it comes to ---- */
/** `undefined`: not known yet. Null: not sure. Made once for the same things, however many show it. Followed by whoever reads it while drawing. */
export function purseNow(today: string, zone: string): Purse | null | undefined {
  const h = had.value, is = sure.value, t = told.value; if (isShut('money')) return undefined; if (!h) return is === false ? null : undefined; if (is !== true) return is === false || t === 'none' || (t && !canJudge()) ? null : undefined;
  const guest = me.value?.role === 'guest', cantRead = !online.value || guest, of = [h, today, zone, thought.value, away.value, cantRead, guest]; if (last && last.of.every((x, i) => x === of[i])) return last.purse;
  last = { of, purse: purseOf({ today, zone, me: h.who, items: h.items, tasks: h.tasks, thought: thought.value, away: away.value, ...(cantRead ? { cantRead } : {}), ...(guest ? { guest } : {}) }) }; return last.purse;
}
/** What Money comes to, from what's on this device. `on`: it may be shown (it isn't hidden). `undefined`: not known yet, or not asked for; null: not sure, so show what there was before. */
export function usePurse2(on: boolean): { purse: Purse | null | undefined } {
  const { today, zone } = useNow(), m = useRoute('money.get', on ? {} : null, { fresh: 60e3 }), s = useRoute('spaces.list', on && me.value ? {} : null, { fresh: 60e3 }).data, months = m.data?.months, none = !m.data && !!m.error, good = !m.stale && online.value;
  useEffect(() => on ? keepPurse() : undefined, [on]); useEffect(() => { if (s) tellSpaces(s.spaces); }, [s]);
  useEffect(() => { if (on) tellPurse(months ? { months, today, good, again: m.refresh } : none ? 'none' : null); }, [on, months, today, good, none]);
  return { purse: on ? purseNow(today, zone) : undefined };
}

/* ---- what can be said and done ---- */
const keeps = <T,>(k: string, at: { value: T }, v: T) => { at.value = v; void kept.set(k, v).catch(() => {}); };
const find = (id: string) => had.peek()?.items.find((i) => i.id === id), may = (i: { space: string }) => mayEditIn(i.space, spaces), nameIn = (x: Cash) => x.data.payee || x.title, iso = () => new Date().toISOString();
/** Does each of them, says so, and puts all of it back with one Undo. `back`: what's only kept here. One that somebody has taken off on another device doesn't stop the rest, here or as it's put back.
 *  Where there's nothing left to do (a second press) the Undo that's showing is for what was done, so it stays. */
function does(text: string, go: (() => Change | null)[], back?: () => void): void {
  const all: Change[] = []; let why: unknown; const undo = () => { just = ''; back?.(); void (async () => { let not: unknown; for (const c of [...all].reverse()) try { await items.undo(c); } catch (e) { not = e; } if (not) say(failed(not).message); })().finally(() => soon(0)); };
  for (const f of go) try { const c = f(); if (c) all.push(c); } catch (e) { why = e; } if (why && !all.length) { back?.(); say(failed(why).message); } else if (all.length || back) { just = text; say(text, undo); } else if (just !== text) say(text); soon(0);
}
let just = '';
const change = (x: Cash | undefined, id: string, data: Record<string, unknown>) => items.change(id, { data } as Patch, x);
/** This payment is of that sort (one of SORTS by its `id`, `moved`, or a sort of their own in their words), and with `all` so is every other to the same payee. */
export function sortAs(id: string, as: string, all: boolean): void {
  const x = find(id), word = as.trim().slice(0, 40); if (!word) return; if (x && !may(x)) { say('You can look at this one, but not change it.'); return; } const sort = { as: word, at: iso(), ...(all ? { all: true as const } : {}) }, name = x ? nameIn(x) : 'It', label = x && sortOf({ ...x, data: { ...x.data, sort } }, rulesOf([], ''))?.label, own = x?.data.sort;
  const said = word === 'other' ? `${name} counts as spent` : label === 'Moved' ? `${name} counts as moved, and not spent` : `${name} is ${label ?? word}`;
  // (what they'd said of all of them was said on this one: it still goes for the rest, so another has it now)
  const next = !all && own?.all && x ? had.peek()!.items.find((i) => i !== x && isPaid(i) && may(i) && !i.data.sort && isMine(i) && keyOf(nameIn(i)) === keyOf(nameIn(x))) : undefined;
  does(all ? `${said} from now on` : said, [() => change(x, id, { sort }), ...(next ? [() => change(next, next.id, { sort: own })] : [])]);
}
/** (what somebody else has said of all of a payee's, in a space that's shared, is only so for them) */
const isPaid = (i: Cash) => i.data.kind === 'payment' || i.data.kind === 'income', isMine = (i: Cash) => i.space === 'me' || i.owner === had.peek()?.who;
/** InFlite sorts it again: this payment, and everything they've said of all of that payee's. */
export function unsort(id: string): void {
  const x = find(id); if (!x) return; const key = keyOf(nameIn(x)), its = had.peek()!.items.filter((i) => i.data.sort && (i === x || (i.data.sort.all && isMine(i) && keyOf(nameIn(i)) === key)) && may(i)); if (its.length) does(`InFlite sorts ${nameIn(x)} again`, its.map((i) => () => change(i, i.id, { sort: null })));
}
/** Whether whoever sent this payment of money in pays them, and when next. It's put on the last there was from them. */
export function payIs(id: string, is: 'month' | 'four' | 'varies' | 'no', next?: string): void {
  const x = find(id), key = x && keyOf(nameIn(x)), its = x ? had.peek()!.items.filter((i) => isPaid(i) && i.data.amount > 0 && i.space === 'me' && i.allDay && keyOf(nameIn(i)) === key).sort((a, b) => a.allDay! < b.allDay! ? 1 : a.allDay! > b.allDay! ? -1 : a.id < b.id ? 1 : -1) : [], at = its[0] ?? x, name = at ? nameIn(at) : 'It';
  does(is === 'no' ? `${name} isn’t your pay` : is === 'varies' ? 'You won’t be asked when you’re paid' : next ? `Payday is ${dateName(next, nowHere().today)}` : `${name} is your pay`, [() => change(at, at?.id ?? id, { payday: { is, at: iso(), ...(next && is !== 'no' && is !== 'varies' ? { next } : {}) } })]);
}
const NUMBERS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
/** A reminder for that day: the one there is already, or a new one. It never says what it's for, as it may be read on a locked phone. */
function look(day: string, link?: string): { id: string; /** null: it's there already, and for that */ did: Change | null } {
  const is = had.peek()?.tasks.find((t) => !t.done && t.due?.slice(0, 10) === day), { zone, now } = nowHere(), alert = instantOn(zone, day, '09:00');
  // (known of at once, so a second tap before it's read again doesn't make another)
  const knows = (t: PurseIn['tasks'][number]) => { const h = had.peek(); if (h) had.value = { ...h, tasks: [...h.tasks.filter((y) => y.id !== t.id), t] }; };
  if (is) { if (!link || is.links.includes(link)) return { id: is.id, did: null }; const links = [...is.links, link]; try { const did = items.change(is.id, { links }); knows({ ...is, links }); return { id: is.id, did }; } catch { /* (taken off on another device a moment ago, so there's to be a new one) */ } }
  const c = items.make({ type: 'task', title: LOOK, space: 'me', ...(link ? { links: [link] } : {}), data: { due: day, ...(Date.parse(alert) > now ? { alert } : {}) } }); knows({ id: c.id, title: LOOK, links: link ? [link] : [], done: false, due: day }); return { id: c.id, did: c };
}
/** Has them look in Money that day. `cost`, in pence, is kept on this device alone, to say then what it would leave. */
export function remindOn(day: string, cost?: number): void {
  const was = thought.peek(), text = `You’ll be reminded on ${dateName(day, nowHere().today)}`; let it; try { it = look(day); } catch (e) { say(failed(e).message); return; } const { id, did } = it, own = was.find((t) => t.task === id), fresh = cost !== undefined && own?.cost !== cost;
  if (fresh) keeps(TRIED, thought, [...was.filter((t) => t.task !== id), { cost, task: id }]); does(text, [() => did], fresh ? () => keeps(TRIED, thought, was) : undefined);
}
/** Puts a little by for a bill: a reminder on each payday before it. It's the one that's offered, or `id`, from among what's ahead. */
export function putBy(p: Purse, id = p.by?.id): void {
  const on = p.by?.id === id ? p.by?.tasks.length ? undefined : p.by?.on : p.ahead.find((a) => a.id === id)?.by?.on; if (!id || !on?.length) return;
  does(on.length === 1 ? `You’ll be reminded on ${dateName(on[0]!, nowHere().today)}` : `You’ll be reminded on each of the next ${NUMBERS[on.length] ?? on.length} paydays`, on.map((d) => () => look(d, id).did));
}
/** No more of that. A reminder that's for something else too stays, without this. */
export function stopBy(p: Purse, id = p.by?.id): void {
  const its = id ? had.peek()?.tasks.filter((t) => t.links.includes(id)) ?? [] : []; if (!its.length) return; const name = find(id!)?.title ?? p.by?.title ?? 'that';
  does(`You won’t be reminded about ${name}`, its.map((t) => () => { const links = t.links.filter((l) => l !== id); return links.length || thought.peek().some((x) => x.task === t.id) ? items.change(t.id, { links }) : items.remove(t.id); }));
}
/** What there was to do today is done: every reason there was for it. */
export function didToday(p: Purse): void { const o = p.offer; if (o?.is === 'today' && o.tasks.length) does('Done', o.tasks.map((id) => () => items.change(id, { data: { done: iso() } }))); }
/** Not now is taken as no, on this device. Only a newer statement is asked for once more, from the next payday. */
export function notNow(o: Offer): void {
  const was = away.peek(), { today } = nowHere(), next = last?.purse.payday?.next, until = o.is !== 'statement' || was[o.key] ? EVER : addDays(next && next > today ? next : addDays(today, 31), -1);
  const text = until === EVER ? 'You won’t be asked again on this device' : `You won’t be asked again until ${dateName(addDays(until, 1), today)}`; keeps(AWAY, away, { ...was, [o.key]: until }); does(text, [], () => keeps(AWAY, away, was));
}
