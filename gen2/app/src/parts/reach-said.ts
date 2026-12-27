// What an assistant may reach, in words, and what comes of changing it. Pure. What holds it to this is the server: here it's only said and asked for.
import type { AnswerOf, Area as Asked, Reach, Scope } from '@inflite/contract';
import { along, areas } from '@inflite/client/scopes.ts';
import { movedSaid } from './coming-back.ts';
import type { Way } from './getting-in.ts';
import { DAY, MIN, cap, count, dayAt, dayShort, listOf, timeAt } from './words.ts';

export type AreaId = (typeof areas)[number][0];
export interface Area { id: AreaId; label: string; scopes: readonly Scope[] }
export const AREAS: Area[] = areas.map(([id, label, scopes]) => ({ id, label, scopes }));
type Shared = { id: string; name: string };

/* ---- what it sees ---- */
/** What it's called, when these are all there is of it: one that asked only for the weather gets nothing else of a day. */
export const called = (a: Area, all: readonly Scope[]): string => a.id === 'day' && !all.some((s) => s === 'day:read' || s === 'items:read') && all.includes('weather:read') ? 'Weather' : a.label;
const has = (all: readonly Scope[], a: Area) => a.scopes.some((s) => all.includes(s)), asks = (all: readonly Scope[]) => all.filter((s) => (along as readonly Scope[]).includes(s));
/** The areas it could be let see: those it asked for something of. Nothing else it asked for is ever offered. */
export const offered = (asked: readonly Scope[]): Area[] => AREAS.filter((a) => has(asked, a));
export const sees = (r: Reach, id: AreaId): boolean => has(r.scopes, AREAS.find((a) => a.id === id)!);
/** Where it starts: all it asked for but Mail and Money, nothing shared, and asking first. One nobody can say who made is for a month. */
export const start = (asked: readonly Scope[], known: boolean, now: number): Reach => {
  const on = offered(asked).filter((a) => a.id !== 'mail' && a.id !== 'money').flatMap((a) => a.scopes.filter((s) => asked.includes(s)));
  return { scopes: on.length || !offered(asked).length ? [...on, ...asks(asked)] : on, spaces: [], acts: 'ask', until: known ? null : new Date(now + 30 * DAY).toISOString() };
};
/** With an area ticked, or not. One that can read Mail asks first, and goes on asking once it can't: only they turn that back. What goes along with an area goes when the last one does. */
export function ticked(r: Reach, id: AreaId, on: boolean, asked: readonly Scope[]): Reach {
  const area = AREAS.find((a) => a.id === id)!, was = r.scopes.filter((s) => !area.scopes.includes(s)), any = AREAS.some((a) => has(r.scopes, a)), left = on || AREAS.some((a) => has(was, a));
  const next = on ? [...was, ...area.scopes.filter((s) => asked.includes(s)), ...(any ? [] : asks(asked).filter((s) => !was.includes(s)))] : was;
  return { ...r, scopes: left ? next : next.filter((s) => !(along as readonly Scope[]).includes(s)), acts: on && id === 'mail' ? 'ask' : r.acts };
}
/** How it is now. What was for an hour that's over has gone, though the page was opened while it was on. */
export function byNow(r: Reach, now: number): Reach {
  const { more, ...rest } = r; return !more || Date.parse(more.until) > now ? r : { ...rest, scopes: r.scopes.filter((s) => !more.scopes.includes(s)), spaces: r.spaces === 'all' ? 'all' : r.spaces.filter((s) => !more.spaces.includes(s)) };
}
/** What of a change only takes away, which needs no passkey, so it isn't lost if they stop at one that something else in it needs. */
export function lessOf(was: Reach, to: Reach): Reach {
  const sooner = to.until !== null && (was.until === null || Date.parse(to.until) < Date.parse(was.until)), scopes = was.scopes.filter((s) => to.scopes.includes(s));
  // (that it asks first from now on, as it's to read Mail, goes with letting it)
  return { ...was, scopes, spaces: was.spaces === 'all' ? to.spaces : to.spaces === 'all' ? was.spaces : was.spaces.filter((s) => to.spaces.includes(s)), acts: to.acts === 'ask' && to.scopes.every((s) => was.scopes.includes(s)) ? 'ask' : was.acts, until: sooner ? to.until : was.until, busy: was.busy && to.busy };
}
/** Only what's different. With a list goes what in it was for an hour, so that none of that's kept past it. */
export function changes(was: Reach, to: Reach): Partial<Reach> & { hour?: { scopes: Scope[]; spaces: string[] } } {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b), lists = { ...(same(was.scopes, to.scopes) ? {} : { scopes: to.scopes }), ...(same(was.spaces, to.spaces) ? {} : { spaces: to.spaces }) };
  return { ...lists, ...(was.acts === to.acts ? {} : { acts: to.acts }), ...(was.until === to.until ? {} : { until: to.until }), ...(!!was.busy === !!to.busy ? {} : { busy: !!to.busy }), ...(same(lists, {}) ? {} : { hour: { scopes: to.more?.scopes ?? [], spaces: to.more?.spaces ?? [] } }) };
}
/** Whether there's anything in it to let in. */
export const enough = (r: Reach, asked: readonly Scope[]): boolean => AREAS.some((a) => has(r.scopes, a)) || !offered(asked).length && r.scopes.length > 0;

/* ---- whose ---- */
/** With a space ticked, or not. One that has them all, from before there was a choice, has just those that are left once one's unticked. */
export const spaced = (r: Reach, id: string, on: boolean, spaces: Shared[]): Reach => { const was = r.spaces === 'all' ? spaces.map((s) => s.id) : r.spaces; return { ...r, spaces: on ? [...new Set([...was, id])] : was.filter((s) => s !== id) }; };
/** Whose things it would see there, as they're not only the ones of whoever's choosing. */
export function whoseIn(space: { members: { account: string; name: string }[] }, mine: string): string {
  const others = space.members.filter((m) => m.account !== mine).map((m) => m.name); return !others.length ? 'Only you’re in it so far' : others.length > 3 ? `${count(others.length, 'person’s', 'people’s')} things are in here` : `${listOf(others.map((n) => `${n}’s`))} things are in here too`;
}

/* ---- what it may change ---- */
export const MAIL_ASKS = 'It can read Mail, so it always asks first. An email could hold words meant to steer it.';
/** What can be chosen of that: whether it may put changes forward at all, whether its own can be done at once, and if not, why. */
export const actsIn = (r: Reach, asked: readonly Scope[]): { may: boolean; own: boolean; why?: string } => !asks(asked).length ? { may: false, own: false } : sees(r, 'mail') ? { may: true, own: false, why: MAIL_ASKS } : { may: true, own: true };
/** Whether they can choose to say yes in the chat: only where InFlite knows whose app it is, as it takes the app's word for it. */
export const chatIn = (r: Reach, asked: readonly Scope[], known: boolean): boolean => known && actsIn(r, asked).own;
/** With that chosen. One that was let in without being let put anything forward is let from now on. */
export const acting = (r: Reach, acts: Reach['acts'], asked: readonly Scope[]): Reach => ({ ...r, acts, scopes: [...new Set([...r.scopes, ...asks(asked)])] });

/* ---- how long ---- */
export const lasting = (now: number): { id: string; label: string; detail?: string; until: string | null }[] => [
  { id: 'day', label: 'A day', until: new Date(now + DAY).toISOString() }, { id: 'month', label: 'A month', until: new Date(now + 30 * DAY).toISOString() }, { id: 'end', label: 'Until I end it', detail: 'Or it isn’t used for 90 days', until: null }];
/** Which of those it is, while it's just been chosen. */
export const lengthOf = (until: string | null, now: number): string | undefined => until === null ? 'end' : lasting(now).find((x) => x.until !== null && Math.abs(Date.parse(x.until) - Date.parse(until)) < 6e4)?.id;
/** Its time is up. What it signed in with has gone, so it can't be given more: it's connected again. */
export const runOut = (r: Pick<Reach, 'until'> | undefined, now: number): boolean => !!r?.until && Date.parse(r.until) <= now;

/* ---- in words ---- */
/** The four lines, and what it can't see. What it has for an hour is said apart from what it has. */
export function said(r: Reach, spaces: Shared[], at: { now: number; zone: string } = { now: Date.now(), zone: 'Europe/London' }): { see: string; whose: string; acts: string; time: string; off: string } {
  const hour = r.more, scopes = r.scopes.filter((s) => !hour?.scopes.includes(s)), low = (a: Area) => called(a, r.scopes).toLowerCase(), all = r.spaces === 'all', ids = r.spaces === 'all' ? [] : r.spaces.filter((s) => !hour?.spaces.includes(s));
  const on = AREAS.filter((a) => has(scopes, a)), late = AREAS.filter((a) => !on.includes(a) && has(hour?.scopes ?? [], a)), inThese = spaces.filter((s) => all || ids.includes(s.id)), inLate = spaces.filter((s) => !inThese.includes(s) && hour?.spaces.includes(s.id));
  const too = (names: string[]) => names.length ? `. For an hour, ${listOf(names)} too` : '', off = AREAS.filter((a) => !on.includes(a) && !late.includes(a)), out = spaces.filter((s) => !inThese.includes(s) && !inLate.includes(s));
  // (Mail and Money are names of places here, and the rest are only what they are)
  const cannot = [...off.map((a) => a.id === 'mail' || a.id === 'money' ? a.label : a.id === 'day' ? 'your day' : low(a)), ...(all || spaces.length && !out.length ? [] : [!inThese.length && !inLate.length ? 'anything shared' : `anything in ${listOf(out.map((s) => s.name), 'or')}`])];
  return {
    see: `${on.length ? cap(listOf(on.map((a) => low(a)))) : 'Nothing'}${too(late.map((a) => low(a)))}`,
    whose: `${all && !spaces.length ? 'Every space you’re in' : inThese.length ? listOf(['Yours', ...inThese.map((s) => s.name)]) : 'Only yours'}${too(inLate.map((s) => s.name))}${r.busy ? '. Knows when you’re busy' : ''}`,
    acts: !asks(r.scopes).length ? 'Can’t change anything' : r.acts === 'own' ? 'Does your own at once' : r.acts === 'chat' ? 'Asks in the chat' : 'Asks you first',
    time: timeSaid(r.until, at),
    off: off.length === AREAS.length ? 'It can’t see anything.' : cannot.length ? `It can’t see ${listOf(cannot, 'or')}.` : 'It can see all of these, and every space you’re in.',
  };
}
function timeSaid(until: string | null, { now, zone }: { now: number; zone: string }): string {
  if (runOut({ until }, now)) return 'Its time is up'; const is = lengthOf(until, now); return is === 'end' ? 'Until you end it' : is ? `For ${is === 'day' ? 'a day' : 'a month'}` : `Until ${dayShort(dayAt(zone, until!), dayAt(zone, now))}`;
}
/** How one stands, at a glance. One let in at the address that's gone, whose time is up, or that isn't allowed here just now, gets nothing; nor does one that's paused, until they let it go on. */
export const standing = (w: Pick<Way, 'kind' | 'site' | 'reach' | 'paused' | 'barred'>, host: string, now: number): 'Asks first' | 'At once' | 'Only looks' | 'Sees nothing' | 'Paused' | 'Stopped' =>
  movedSaid(w, host) || runOut(w.reach, now) || w.barred ? 'Stopped' : w.paused ? 'Paused' : !w.reach ? 'Asks first' : !w.reach.scopes.length ? 'Sees nothing' : !asks(w.reach.scopes).length ? 'Only looks' : w.reach.acts === 'own' ? 'At once' : 'Asks first';
/** For one nobody can say who made, wherever it's shown: what it goes by here is only its own word, and could be anybody's name. */
export const unchecked = (w: Pick<Way, 'kind' | 'known' | 'name'>): string | null => w.kind === 'app' && !w.known ? `Calls itself “${w.name}”. InFlite can’t check it.` : null;

/* ---- one that's just been let in ---- */
/** It was let in in the last ten minutes: they may have gone and come back by way of a page that was opened anew. */
export const came = (w: Pick<Way, 'created'>, now: number): boolean => now - Date.parse(w.created) < 10 * MIN;
/** The last of those that weren't there before. */
export const newest = <W extends Pick<Way, 'id' | 'created'>>(all: W[], had: string[]): W | undefined => all.filter((w) => !had.includes(w.id)).toSorted((a, b) => Date.parse(b.created) - Date.parse(a.created))[0];
/** "It can see your day, and asks before it changes anything." Mail, Money and anything that's shared are always named, as they're what it isn't given unless they choose it. */
export function cameSaid(w: Pick<Way, 'reach'>, spaces: Shared[]): string {
  const r = w.reach; if (!r) return ''; const on = AREAS.filter((a) => has(r.scopes, a)), day = on.some((a) => a.id === 'day' && called(a, r.scopes) === a.label), plain = on.filter((a) => a.id !== 'mail' && a.id !== 'money'), theirs = r.spaces === 'all' ? [] : r.spaces.map((id) => spaces.find((s) => s.id === id)?.name);
  const shown = [...day ? ['your day'] : plain.map((a) => a.id === 'day' ? 'the weather' : a.label.toLowerCase()), ...on.filter((a) => !plain.includes(a)).map((a) => a.label), ...on.length ? r.spaces === 'all' ? ['every space you’re in'] : theirs.length > 0 && theirs.every((n) => n !== undefined) ? theirs as string[] : theirs.length ? ['something shared'] : [] : []], acts = !asks(r.scopes).length ? 'can’t change anything' : r.acts === 'own' ? 'changes your own things at once' : 'asks before it changes anything';
  return `It can see ${shown.length ? listOf(shown) : 'nothing yet'}, and ${acts}.`;
}

/* ---- one that's asking for more ---- */
const NAMED: Record<Asked, string> = { day: 'your day and tasks', notes: 'your notes', people: 'your people', training: 'your training', mail: 'Mail', money: 'Money', shared: 'something shared' };
/** What's asked, and what each answer comes to. While something else is on for an hour, what's added goes off with it. */
export function moreSaid(q: { name: string; what: Asked; reach: Reach }, spaces: Shared[], { now, zone }: { now: number; zone: string }): { title: string; heed?: string; hour: string; after: string; ends?: string } {
  const m = q.reach.more, till = m && Date.parse(m.until) > now ? m.until : null, on = till ? [...AREAS.filter((a) => has(m!.scopes, a)).map((a) => NAMED[a.id]), ...spaces.filter((s) => m!.spaces.includes(s.id)).map((s) => s.name)] : [], name = NAMED[q.what], many = ['notes', 'people', 'day'].includes(q.what);
  const then = till ? `It can see ${on.length ? listOf(on) : 'something else'} until ${timeAt(zone, till)}, and this would go off then too.` : q.what === 'mail' ? 'After an hour it can’t open Mail any more.' : `After an hour ${many ? 'they’re' : 'it’s'} off again by ${many ? 'themselves' : 'itself'}.`;
  return {
    title: `Let ${q.name} see ${name}?`, ...(q.what === 'mail' && { heed: 'While it can read Mail, it asks before every change. An email could hold words meant to steer it.' }), hour: till ? `Until ${timeAt(zone, till)}` : 'For an hour',
    after: `${then} ${q.what === 'mail' ? 'It keeps asking first until you say it needn’t. ' : q.what === 'shared' ? 'It still asks before it changes anything shared. ' : ''}Letting it see more uses your passkey.`,
    ...(q.reach.until !== null && { ends: `All it has ends ${((d) => d === 'today' || d === 'tomorrow' ? d : `on ${d}`)(dayShort(dayAt(zone, q.reach.until), dayAt(zone, now)))}, unless you change how long it lasts.` }),
  };
}
/** What was said to it, once it has been. `till`: when it goes off again, if it does. */
export const answeredSaid = (name: string, what: Asked, yes: boolean, till: string | null): { title: string; lead: string } => yes ? { title: `${name} can see ${NAMED[what]}`, lead: `${till ? `Until ${till}` : 'Until you end it'}. You can go back to ${name}.` }
  : { title: 'Nothing’s changed', lead: `${name} can’t see ${what === 'shared' ? 'anything more that’s shared' : NAMED[what]}, and can’t ask for that again for a day. You can go back to it.` };

type Given = AnswerOf<'day.get'>; type Moment = Given['days'][number]['moments'][number];
/** The day as it is, and whether each thing in it is in the day the assistant's given. */
export function seesOnly(mine: Given, its: Given): { of: Moment; sees: boolean }[] { const ids = new Set(its.days.flatMap((d) => d.moments.map((m) => m.id))); return mine.days.flatMap((d) => d.moments.map((of) => ({ of, sees: ids.has(of.id) }))); }
/** What there is beside the day, and whether it sees any of it. If it can't open the day it may still be let read some of what's in one, so then that's here too. One that's `off` gets nothing. */
export const elsewhere = (r: Reach, open: boolean, off: boolean): { of: Area; label: string; sees: boolean }[] => AREAS.filter((a) => !open || a.id !== 'day').map((of) => { const yes = !off && has(r.scopes, of); return { of, label: yes ? called(of, r.scopes) : of.label, sees: yes }; });
