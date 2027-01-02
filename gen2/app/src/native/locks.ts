// What's locked on this iPhone: Money, Mail and Chats, each behind Face ID once somebody's turned that on (./lock.tsx). The app does the locking and the asking (ios/App/Locks.swift), and draws no page that's shut.
// This is the other door: what's shut is taken out of every answer, item and chat on its way to a page, so that Today, search, People, Library and Ask never have it to say. What's kept on this device stays whole, and
// so opening it again asks InFlite for nothing. In doubt it's shut. It hides what's shown here, and that's all it does: nothing's encrypted by it, and InFlite in a browser isn't locked.
//
//   on     somebody's turned it on for that area     open   Face ID has opened it since     shut   on and not open, which is the only thing anybody asks (isShut)
import { batch, computed, signal, type ReadonlySignal } from '@preact/signals';
import { CallFailed, factOf, sift } from '@inflite/client';
import type { RouteName } from '@inflite/contract';
import { load } from '../load.ts';

export type Area = 'money' | 'mail' | 'chats'; export type Again = 'now' | 'minute' | 'quarter' | 'closed';
/** What the app says of them. `n` goes up with every change, and is said back once what's shut is out of everything here (`locks.known`). `how`: what this phone opens them with. */
export interface LocksNow { n: number; on: Area[]; shut: Area[]; again: Again; how: 'face' | 'touch' | 'code' }
export const AREAS: readonly Area[] = ['money', 'mail', 'chats'];
const NAMES: Readonly<Record<Area, string>> = { money: 'Money', mail: 'Mail', chats: 'Chats' };
/** What each is called where it can't be seen. */
export const LOCKED: Readonly<Record<Area, string>> = { money: 'Money is locked', mail: 'Mail is locked', chats: 'Chats are locked' };

/** Several at once, in a line: "Mail and Chats". */
export const namesOf = (all: readonly Area[]): string => AREAS.filter((a) => all.includes(a)).map((a) => NAMES[a]).join(', ').replace(/, (?=[^,]*$)/, ' and ');
export const lockedSaid = (all: readonly Area[]): string => all.length === 1 ? LOCKED[all[0]!] : `${namesOf(all)} are locked`;
/** What the button says that opens them. */
export const openSaid = (how: LocksNow['how'] | undefined): string => how === 'touch' ? 'Open with Touch ID' : how === 'code' ? 'Open with passcode' : 'Open with Face ID';

const said = signal<LocksNow | null>(null);
/** Null in a browser, and in an app that has none. */
export const locks: ReadonlySignal<LocksNow | null> = said;
const shutNow = computed<ReadonlySet<Area>>(() => new Set(said.value?.shut));
/** The button that opens one, for a page to have in its place. What it does is ./lock-acts.ts's. */
export const openAct = (a: Area) => ({ id: `lock:${a}`, label: openSaid(said.value?.how), kind: 'go' as const });
/** Read in a component, it follows it. */
export const isShut = (a: Area): boolean => shutNow.value.has(a);
/** Those that are, in their order. */
export const shutAreas = (): Area[] => AREAS.filter(isShut);
/** Something that's locked is open just now, so what's said may have it in it. */
export const isOpenLock = (): boolean => !!said.value?.on.some((a) => !isShut(a));
/** Those that are open and would shut: what an answer made now may have in it. */
export const openLocks = (): Area[] => (said.value?.on ?? []).filter((a) => !isShut(a));

/* ---- which pages are whose ---- */
/** Every area a path shows. The same as the app's own (ios/Kit/LockRule.swift), and both are held to ios/Fixtures/lock-paths.json. One that can't be read is all three. */
export function areasOf(path: string): Area[] {
  let p = path.split(/[?#]/)[0]!; try { for (let i = 0; i < 3 && p.includes('%'); i++) p = decodeURIComponent(p); } catch { return [...AREAS]; }
  p = p.replaceAll('\\', '/').toLowerCase(); const [a, b] = p.split('/').filter(Boolean); if (p[0] !== '/' || p.includes('%') || /\/\.\.?(\/|$)/.test(p)) return [...AREAS];
  const two = `${a}/${b}`; if (two === 'settings/moved') return ['mail', 'chats'];
  return a === 'money' ? ['money'] : a === 'mail' || two === 'people/mail' || two === 'settings/mail' ? ['mail'] : two === 'people/chat' || two === 'people/group' || two === 'settings/chats' ? ['chats'] : [];
}
/** Whether that page is shut now. Follows it. */
export const isShutAt = (path: string): boolean => areasOf(path).some(isShut);

/* ---- what's taken out ---- */
type Thing = Record<string, unknown>;
const isThing = (x: unknown): x is Thing => { if (!x || typeof x !== 'object') return false; const is: unknown = Object.getPrototypeOf(x); return is === Object.prototype || is === null; };
const BY = new Set<unknown>(['you', 'member', 'rule', 'ask', 'connector', 'token']);
/** Which a thing is of, by what it says of itself. A message that doesn't say which sort is of both. */
export function areaOfThing(x: Thing): Area[] {
  if (x.type === 'money') return ['money']; if (x.type !== 'message') return []; const kind = isThing(x.data) ? x.data.kind : x.kind; return kind === 'mail' ? ['mail'] : kind ? ['chats'] : ['mail', 'chats'];
}
/** (a notice they missed is words, and may say anything: only one that's about somewhere else for certain stays) */
const ELSEWHERE = /^\/(settings|welcome|weather|fitness|astra)(\/|$|\?)/;
/** Takes out what's in `shut`, whatever it's in. `areaOf`: which area an item is of, by its id; null when it's of none, and undefined when that isn't known, and then it's left out of whatever would name it. What's the same is given back as it is. Pure. */
export function sieveOf(shut: ReadonlySet<Area>, areaOf: (id: string) => Area | null | undefined): (name: string, x: unknown) => unknown {
  const any = (all: readonly Area[]) => all.some((a) => shut.has(a)), its = (id: unknown): boolean => { const a = typeof id === 'string' ? areaOf(id) : undefined; return a === undefined || a !== null && shut.has(a); };
  const no = (area: Area, throws: boolean): undefined => { if (throws) throw new CallFailed('cannot', `${LOCKED[area]}.`); return undefined; };
  const goes = (x: unknown): boolean => {
    if (!isThing(x)) return false; if (any(areaOfThing(x))) return true;
    // (a list of letters or chats; and the Bin's own count of each sort)
    if ('preview' in x && (x.kind === 'mail' || x.kind === 'chat' || x.kind === 'group')) return shut.has(x.kind === 'mail' ? 'mail' : 'chats'); if (x.kind === 'money' && typeof x.count === 'number') return shut.has('money');
    // (a plan that's been put forward, by anything it would do)
    if (Array.isArray(x.steps) && x.steps.some((s) => isThing(s) && typeof s.do === 'string')) return x.steps.some((s) => isThing(s) && (isThing(s.item) && any(areaOfThing(s.item)) || isThing(s.draft) && shut.has(s.draft.via === 'mail' ? 'mail' : 'chats') || typeof s.target === 'string' && (s.do === 'change' || s.do === 'remove') && its(s.target)));
    // (what's been done, which names what it was done to. One that says what sort of thing that was needs nothing else)
    if (typeof x.say === 'string' && typeof x.at === 'string' && BY.has(x.by)) return typeof x.type !== 'string' && its(x.item);
    return typeof x.url === 'string' && x.url[0] === '/' && any(areasOf(x.url));
  };
  const walk = (x: unknown): unknown => {
    if (Array.isArray(x)) { const out = x.filter((i) => !goes(i)).map(walk); return out.length === x.length && out.every((i, n) => i === x[n]) ? x : out; }
    if (!isThing(x)) return x; let out: Thing | undefined; for (const [k, v] of Object.entries(x)) { const now = (k === 'item' || k === 'person') && goes(v) ? null : walk(v); if (now !== v) (out ??= { ...x })[k] = now; } return out ?? x;
  };
  return (asked, x) => {
    const throws = asked[0] === '>', name = throws ? asked.slice(1) : asked;
    // (whether Mail's theirs to use and Chats can be seen, one item, and what couldn't be saved, each of which names a thing)
    if (name === 'mail' || name === 'chats') return shut.has(name) ? false : x; if (name === 'item') return goes(x) ? null : x;
    if (name === 'problems') return (x as { id?: string; mine?: unknown; theirs?: unknown }[]).filter((p) => p.mine || p.theirs ? !goes(p.mine) && !goes(p.theirs) : !its(p.id));
    // (Chat's own client asks by these and has to stay whole: what anybody else has of a chat is gated where it's read, ../chat.ts. And what's been sent or changed has been: to say otherwise would have it look as if it hadn't)
    if (name.startsWith('chat.') || name === 'mail.access' || name === 'mail.left' || name !== 'moves.aside' && writes(name)) return x;
    const area = /^(money|mail)\./.exec(name)?.[1] as Area | undefined ?? (name === 'moves.aside' ? 'money' : undefined); if (area) return shut.has(area) ? no(area, throws) : x;
    if (name === 'me.export') throw new CallFailed('cannot', 'Open what’s locked first. A copy has all of it.');
    // (it's of one thing: there isn't a part of it to give)
    if (name === 'items.get' && isThing(x) && goes(x.item)) { if (throws) throw new CallFailed('not_found'); return undefined; }
    const left = walk(x); if (!isThing(left)) return left;
    // (what an assistant opened is named with nothing to say what sort each was, and so is what one said of a job)
    if (name === 'access.did') return { ...left, did: (left.did as Thing[]).map((d) => ({ ...d, titles: [] })) }; if (name === 'jobs.list') return { ...left, jobs: (left.jobs as Thing[]).map((j) => ({ ...j, runs: (j.runs as Thing[]).map(({ note: _, ...r }) => r) })) };
    return name === 'push.list' ? { ...left, missed: (left.missed as Thing[]).filter((m) => ELSEWHERE.test(String(m.url))) } : left;
  };
}
const writes = (name: string): boolean => { try { return factOf(name as RouteName).method !== 'GET'; } catch { return false; } };

/* ---- as the app says it ---- */
/** What each item on this device is of. Filled as soon as anything shuts, and by whatever's taken out; what isn't in it isn't known. */
const known = new Map<string, Area | null>(); let filling = 0, soon: ReturnType<typeof setTimeout> | undefined;
/** What a thing's of, by its id, for a page that's asked for one that's been taken out (./plan.tsx). Follows it. */
export const areaOf = (id: string): Area | null | undefined => { void sift.value; return known.get(id); };
const first = (x: Thing): Area | null => areaOfThing(x).at(-1) ?? null, note = (x: unknown) => { if (isThing(x) && typeof x.id === 'string' && typeof x.type === 'string') known.set(x.id, first(x)); };
/** The sieve as it is now, a new one each time, so that whatever was read by the last one is read again. */
const put = (): void => { const shut = shutNow.peek(); if (!shut.size) { sift.value = null; return; } const sieve = sieveOf(shut, (id) => known.get(id)); sift.value = (name, x) => { if (name === 'item') note(x); return sieve(name, x); }; };
/** (fetched, though it's always here by then: Ask's mind asks what's shut, and is tried with no page round it) */
const data = () => load.quietly(() => import('../data.ts'));
async function fill(): Promise<void> { const mine = ++filling; try { const { disk, stirred } = await data(); follows(stirred); const all = await disk.all<Thing>('items'); if (mine !== filling) return; for (const [id, i] of all) known.set(id, first(i)); if (shutNow.peek().size) put(); } catch { /* none of them's known, and so none's named */ } }
// (something new has come meanwhile, and what's been done to it can be told once it's looked at)
let following = false; function follows(stirred: ReadonlySignal<number>): void { if (following) return; let now = following = true; stirred.subscribe(() => { if (now || !shutNow.peek().size) return; clearTimeout(soon); soon = setTimeout(() => void fill(), 2000); }); now = false; }

/** What else has to let go of what it had: each part adds its own as it's loaded (./run.tsx, ../screens/ask/mind/store.ts). `shut`: those that have just shut. `on`: those that have just been turned on, which are open still, but what was said before then has nothing to say that it's to go when they shut. */
export const shutting = new Set<(shut: Area[], on: Area[]) => void>();
/** Each page reads it, and says itself once more as it changes (./wires.tsx): the app has let go of what it had, and shows nothing that was said before it heard `known`. */
export const turned = signal(0);
/** Settles once the app's been told. The sieve's in place before this waits for anything, so whoever's answered by what had this in it reads nothing that's shut.
 *  The app shows nothing that this page says until it has heard `known`, so what was drawn just before has to have gone by then: that's the two turns of the clock, and then as long as Preact may leave what a page does once it's drawn (35 ms), for one that had a copy of its own. */
export async function take(now: LocksNow, tell: (n: number) => Promise<unknown>, pause = (ms = 0) => new Promise<void>((ok) => { setTimeout(ok, ms); })): Promise<void> {
  const was = said.peek(); if (was && now.n < was.n || !Array.isArray(now.shut) || !Array.isArray(now.on)) return; if (was && now.n === was.n) { said.value = now; return; }
  const shut = now.shut.filter((a) => !was?.shut.includes(a)), on = was ? now.on.filter((a) => !was.on.includes(a)) : []; batch(() => { said.value = now; put(); });
  if (shut.length || on.length) for (const f of shutting) try { f(shut, on); } catch { /* the rest still do */ }
  if (shut.length) void fill(); if (was && shut.length) drawn = false; if (was && (shut.length || was.shut.length !== now.shut.length)) again = true;
  await pause(); await pause(); if (!drawn) await pause(60); if (said.peek()?.n !== now.n) return; drawn = true; await tell(now.n).catch(() => {}); if (again) { again = false; turned.value++; }
}
/** Whether what was on a page before something shut has gone from it, and whether they're all to be said again. (Another change can come before the last one's done, and then it's that one's to see to) */
let drawn = true, again = false;
/** (as they sign out, whoever comes next has none of it) */
export const forgetLocks = (): void => { known.clear(); filling++; };
