// Lays what's changed here over what core last answered, so that a change shows at once on every screen, connection or
// not. An answer is only ever made less out of date: anything this can't work out waits for core's own answer.
import type { AnswerOf, Brief, Item, RouteName } from '@inflite/contract';
import { factOf } from './call.ts';
/** What an item is now, for this device; null once it's removed. `made` when core hasn't got it yet, `was` as core last had it. */
export interface Now { item: Item | null; made: boolean; was?: Item;
  /** removed here: when, how many things went with it, and whether it's theirs to remove for good */ at?: number; inside?: number; mine?: boolean; /** removed only because its folder was */ along?: boolean }
export type Changes = ReadonlyMap<string, Now>;
type Any = Record<string, unknown>;
interface MomentLike { id: string; item?: string; type: string; slot: 'timed' | 'all-day' | 'to-do'; at?: string; until?: string; title: string; space: string }
interface DayLike { date: string; zone: string; moments: MomentLike[] }

const clocks = new Map<string, Intl.DateTimeFormat>();
/** The day an instant falls on, on this zone's calendar. */
export function dayIn(zone: string, at: string | number): string {
  let f = clocks.get(zone); if (!f) { try { f = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }); } catch { f = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }); } clocks.set(zone, f); }
  return f.format(new Date(at));
}
const hourIn = (zone: string, at: string) => { const o = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const; try { return new Intl.DateTimeFormat('en-GB', { ...o, timeZone: zone }).format(new Date(at)); } catch { return new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'UTC' }).format(new Date(at)); } };
const between = (day: string, from: string, to: string) => day >= from && day <= to;
/** How many whole days something's on for. */
const longOf = (i: Item | undefined) => i?.allDay ? Math.round((Date.parse(i.allDayUntil ?? i.allDay) - Date.parse(i.allDay)) / 864e5) + 1 : 0;
/** The line an item makes on a day, or null when it isn't on it. */
function momentOf(i: Item, day: string, zone: string): MomentLike & Any | null {
  const line = (x: Partial<MomentLike>) => ({ id: i.id, item: i.id, type: i.type, slot: 'timed' as const, title: i.title, source: i.source, space: i.space, sealed: i.sealed || undefined, detail: i.type === 'event' ? i.data.location : undefined, actions: [], past: false, ...x });
  if (i.type === 'task') { if (i.data.done || !i.data.due) return null; const timed = i.data.due.length > 10; return (timed ? dayIn(zone, i.data.due) : i.data.due) === day ? line({ slot: 'to-do', at: timed ? i.data.due : undefined, detail: undefined } as Partial<MomentLike>) : null; }
  if (i.type === 'money') return !i.data.paid && i.data.due === day ? line({ slot: 'to-do' }) : null;
  if (i.type !== 'event' && i.type !== 'activity' && i.type !== 'trip') return null;
  if (i.allDay) return between(day, i.allDay, i.allDayUntil ?? i.allDay) ? line({ slot: 'all-day', ...(longOf(i) > 1 ? { detail: `Day ${Math.round((Date.parse(day) - Date.parse(i.allDay)) / 864e5) + 1} of ${longOf(i)}` } : {}) }) : null;
  if (!i.starts) return null;
  // (ending at midnight isn't being on the next day)
  const first = dayIn(zone, i.starts), last = i.ends && Date.parse(i.ends) > Date.parse(i.starts) ? dayIn(zone, Date.parse(i.ends) - 1) : first;
  if (!between(day, first, last)) return null; if (day === first) return line({ at: i.starts, until: i.ends });
  // (it began on an earlier day: as core has it, no time of its own here, only when it ends)
  return line({ slot: 'all-day', at: i.starts, until: i.ends, ...(day === dayIn(zone, i.ends!) ? { detail: `Until ${hourIn(zone, i.ends!)}` } : {}) });
}
const dueOf = (i: Item | undefined) => i?.type === 'task' && !i.data.done || i?.type === 'money' && !i.data.paid ? i.data.due : undefined, stillDue = (c: Now) => !!c.item && !!dueOf(c.item) && dueOf(c.item) === dueOf(c.was);
const repeats = (i: Item | null | undefined) => !!i && 'repeat' in i.data && !!i.data.repeat;
const SLOT = { 'all-day': 0, timed: 1, 'to-do': 2 };
const inOrder = (a: MomentLike, b: MomentLike) => (a.slot === 'all-day' ? 0 : 1) - (b.slot === 'all-day' ? 0 : 1) || (a.at && b.at ? Date.parse(a.at) - Date.parse(b.at) : a.at ? -1 : b.at ? 1 : SLOT[a.slot] - SLOT[b.slot]);
function days(all: DayLike[], changes: Changes): DayLike[] {
  return all.map((d) => {
    let touched = false; const seen = new Set<string>();
    const moments = d.moments.flatMap((m) => {
      const c = m.item ? changes.get(m.item) : undefined; if (!c) return [m]; touched = true; seen.add(m.item!);
      if (!c.item) return [];
      // (where a repeat falls is core's to say: here it only changes its name)
      if (repeats(c.item) || repeats(c.was)) return [{ ...m, title: c.item.title }];
      // (what's late is on today by core's say-so, and stays there until it's done or has another day)
      const now = momentOf(c.item, d.date, d.zone); if (!now && m.slot === 'to-do' && stillDue(c)) return [{ ...m, title: c.item.title, space: c.item.space }]; if (!now) return c.item.type === 'message' || c.item.type === 'document' ? [{ ...m, title: c.item.title }] : [];
      // (days away that are as they were keep core's own words, which may have a reason in them)
      const asWas = longOf(c.item) > 1 && c.item.allDay === c.was?.allDay && c.item.allDayUntil === c.was?.allDayUntil;
      return [{ ...m, title: now.title, slot: now.slot, at: now.at, until: now.until, space: now.space, ...!asWas && 'detail' in now && now.detail !== undefined ? { detail: now.detail } : {} }];
    });
    for (const [id, c] of changes) { if (seen.has(id) || !c.item || (repeats(c.item) && !c.made)) continue; const m = momentOf(c.item, d.date, d.zone); if (m) { moments.push(m); touched = true; } }
    // (core's own order stands unless something here moved)
    return touched ? { ...d, moments: moments.sort(inOrder) } : d;
  });
}

const isItem = (v: Any) => typeof v.id === 'string' && typeof v.type === 'string' && typeof v.version === 'number' && !!v.data;
const isBrief = (v: Any) => typeof v.id === 'string' && typeof v.type === 'string' && typeof v.updated === 'string' && !v.data;
/** Every item and every row naming one, wherever it is in an answer. The same object comes back when nothing in it changed. */
function walk(v: unknown, changes: Changes): unknown {
  if (Array.isArray(v)) { let differs = false; const out = v.flatMap((x) => { const r = x && typeof x === 'object' ? walk(x, changes) : x; if (r !== x) differs = true; return r === GONE ? [] : [r]; }); return differs ? out : v; }
  if (!v || typeof v !== 'object') return v; const o = v as Any;
  if (isItem(o)) { const c = changes.get(o.id as string); return !c ? o : c.item ?? GONE; }
  if (isBrief(o)) { const c = changes.get(o.id as string); return !c ? o : !c.item ? GONE : { ...o, title: c.item.title, space: c.item.space, updated: c.item.updated, ...(c.item.sealed ? { sealed: true, detail: undefined } : {}) }; }
  let out: Any | null = null; for (const [k, x] of Object.entries(o)) { if (!x || typeof x !== 'object') continue; const r = walk(x, changes); if (r !== x) (out ??= { ...o })[k] = r === GONE ? null : r; } return out ?? o;
}
const GONE = Symbol('gone'), SHELF = { note: 'Note', list: 'List', file: 'File', folder: 'Folder', route: 'Route' } as const;
const briefOf = (i: Item): Brief => ({ id: i.id, type: i.type, title: i.title, space: i.space, source: i.source, updated: i.updated, ...(i.sealed ? { sealed: true } : {}), ...(i.space === 'me' ? {} : { shared: true }), ...(i.type === 'trip' ? { end: 'Trip' } : i.type === 'document' ? { end: SHELF[i.data.kind] } : {}) });
const madeHere = (changes: Changes, has: { id: string }[], want: (i: Item) => boolean) => { const ids = new Set(has.map((x) => x.id)); return [...changes.values()].flatMap((c) => c.item && c.made && !ids.has(c.item.id) && want(c.item) ? [c.item] : []).reverse(); };
/** Whether an answer still says anything of these items or spaces. A sealed item's own line says nothing of what's in it. */
export function speaks(v: unknown, of: ReadonlySet<string>, sealed: ReadonlySet<string>): boolean {
  if (typeof v === 'string') return of.has(v); if (!v || typeof v !== 'object') return false; if (Array.isArray(v)) return v.some((x) => speaks(x, of, sealed)); const o = v as Any;
  if (isItem(o) || isBrief(o)) return of.has(o.space as string) || (of.has(o.id as string) && !(sealed.has(o.id as string) && o.sealed));
  return Object.entries(o).some(([k, x]) => of.has(k) || speaks(x, of, sealed));
}
/** The Bin, with what's been removed here, and without what's been put back. (Which folder a thing was in, and who else has put things there, is core's to say) */
type Bin = AnswerOf<'bin.list'>; type InBin = Bin['items'][number];
const KEPT = 30 * 864e5, sortOf = (x: { type: string; kind?: string }) => (x.type !== 'document' ? x.type : x.kind === 'folder' ? 'file' : x.kind) as Bin['kinds'][number]['kind'], bare = (s: string) => s.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();
function binned(a: Bin, q: { kind?: string; q?: string; cursor?: string }, changes: Changes): Bin {
  const ids = new Set(a.items.map((r) => r.id)), items = a.items.filter((r) => !changes.get(r.id)?.item), kinds = new Map((a.kinds ?? []).map((k) => [k.kind, { ...k }]));
  const tell = (r: InBin, n: number) => { const kind = sortOf(r), k = kinds.get(kind) ?? { kind, count: 0, mine: 0 }; k.count += n; if (r.mine) k.mine += n; if (k.count > 0) kinds.set(kind, k); else kinds.delete(kind); };
  for (const r of a.items) if (changes.get(r.id)?.item) tell(r, -1); if (q.cursor) return items.length === a.items.length ? a : { ...a, items };
  const words = bare(q.q ?? '').match(/[\p{L}\p{N}]+/gu) ?? [], add = [...changes.values()].flatMap(({ item, was, made, along, at, inside = 0, mine = false }): InBin[] => {
    if (item || !was || made || along || at === undefined || was.type === 'message' || ids.has(was.id)) return [];
    const kind = was.type === 'document' ? was.data.kind : undefined, r = { ...briefOf(was), title: was.title || 'Untitled', ...(kind ? { kind } : {}), removed: new Date(at).toISOString(), goes: new Date(at + KEPT).toISOString(), inside, mine }; tell(r, 1);
    return (q.kind && q.kind !== sortOf(r)) || (q.q?.trim() && !(words.length && words.every((w) => bare(r.title).split(/[^\p{L}\p{N}]+/u).some((x) => x.startsWith(w))))) ? [] : [r];
  });
  return !add.length && items.length === a.items.length && [...kinds.values()].every((k) => a.kinds.some((x) => x.kind === k.kind && x.count === k.count)) ? a : { ...a, items: [...add.sort((x, y) => y.removed.localeCompare(x.removed)), ...items], kinds: [...kinds.values()] };
}
const kindOf = (i: Item) => i.type === 'trip' ? 'trip' : i.type === 'document' ? i.data.kind : null;

/** `answer`, as it would be if core had heard about `changes`. */
export function overlay<T>(name: RouteName, asked: { query?: Any; params?: Any }, answer: T, changes: Changes): T {
  if (!changes.size || !answer || typeof answer !== 'object' || factOf(name).service !== 'core') return answer;
  const q = asked.query ?? {}, inSpace = (i: Item) => !q.space || i.space === q.space;
  if (name === 'day.get') { const a = answer as unknown as { days: DayLike[] }, view = q.space ? new Map([...changes].map(([id, c]) => [id, c.item && !inSpace(c.item) ? { ...c, item: null } : c])) : changes; return { ...answer, days: days(a.days, view) }; }
  // (an item that was removed is still what its own screen is about: it says so there)
  if (name === 'items.get') { const c = changes.get(asked.params?.id as string), a = answer as unknown as { item: Item; linked: unknown }; return { ...answer, linked: walk(a.linked, changes), item: c?.item ?? a.item }; }
  if (name === 'bin.list') return binned(answer as unknown as Bin, q, changes) as T;
  const a = walk(answer, changes) as T & Any;
  // (the first page of a list: something made here goes at the top until core says where it belongs)
  const still = (x: { id: string }) => { const c = changes.get(x.id); return !c?.item || inSpace(c.item); };
  if (q.cursor) return a;
  if (name === 'items.list') { const had = (a.items as Item[]).filter(still), add = madeHere(changes, had, (i) => inSpace(i) && (!q.type || i.type === q.type) && (!q.link || i.links.includes(q.link as string)) && !q.from && !q.to); return { ...a, items: [...add, ...had] }; }
  if (name === 'library.get') { const had = (a.items as Brief[]).filter(still), add = madeHere(changes, had, (i) => inSpace(i) && !!kindOf(i) && (!q.kind || q.kind === 'all' || q.kind === kindOf(i)) && (!q.folder || (i.type === 'document' && i.data.folder === q.folder))); return { ...a, items: [...add.map(briefOf), ...had], ...(a.pinned ? { pinned: (a.pinned as Brief[]).filter(still) } : {}) }; }
  if (name === 'money.get') { const more = (k: string, kinds: string[]) => { const had = (a[k] ?? []) as Item[], add = madeHere(changes, had, (i) => i.type === 'money' && kinds.includes(i.data.kind) && !i.data.paid); return add.length ? { [k]: [...had, ...add] } : {}; }; return { ...a, ...more('due', ['bill']), ...more('subscriptions', ['subscription']), ...more('kept', ['holding', 'account', 'watch', 'isa']) }; }
  if (name === 'people.list') {
    type P = { id: string; name: string; kind: string }; let people = a.people as P[];
    people = people.flatMap((p) => { const c = changes.get(p.id); return !c ? [p] : c.item?.type === 'person' ? [{ ...p, name: c.item.title, kind: c.item.data.kind }] : []; });
    const s = String(q.q ?? '').trim().toLowerCase(), add = madeHere(changes, people, (i) => i.type === 'person' && i.title.toLowerCase().includes(s)).map((i) => ({ id: i.id, name: i.title, kind: i.type === 'person' ? i.data.kind : 'person' }));
    return { ...a, people: add.length ? [...people, ...add].sort((x, y) => x.name.localeCompare(y.name)) : people };
  }
  return a;
}
