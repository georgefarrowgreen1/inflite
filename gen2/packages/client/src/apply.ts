// What a change does to an item, worked out here as core works it out there. Pure: no storage, no network.
import type { Item, ItemPatch, NewItem } from '@inflite/contract';
/** What's sent to change an item, without the version: the queue adds that when it's sent. */
export type Patch = Omit<ItemPatch, 'version'>;
export type Data = Record<string, unknown>;
export const dataOf = (i: Item) => i.data as Data;
export const WHEN = ['starts', 'ends', 'allDay', 'allDayUntil'] as const, DAY = 864e5;

const sorted = (v: unknown): unknown => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && x !== null).sort(([a], [b]) => a < b ? -1 : 1).map(([k, x]) => [k, sorted(x)])) : v ?? null;
export const same = (a: unknown, b: unknown) => a === b || JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
const instant = (s: unknown) => typeof s === 'string' ? Date.parse(s) : null;
export const sameWhen = (a: Item, b: Item) => instant(a.starts) === instant(b.starts) && instant(a.ends) === instant(b.ends) && (a.allDay ?? null) === (b.allDay ?? null) && (a.allDayUntil ?? null) === (b.allDayUntil ?? null);
const shift = (day: string, ms: number) => new Date(Date.parse(day) + ms).toISOString().slice(0, 10);

/** The item a patch would leave. Moving only the start keeps the length; a time takes the place of a whole day, and the other way round. */
export function patched(i: Item, p: Patch, at = i.updated): Item {
  const n = { ...i, updated: at } as Item & Record<string, unknown>, set = (k: string, v: unknown) => { if (v === null || v === undefined) delete n[k]; else n[k] = v; };
  if (p.title !== undefined) n.title = p.title; if (p.space !== undefined) n.space = p.space; if (p.links !== undefined) n.links = p.links;
  if (p.starts !== undefined) {
    set('starts', p.starts); if (p.ends === undefined && i.starts && i.ends && p.starts) n.ends = new Date(Date.parse(p.starts) + Date.parse(i.ends) - Date.parse(i.starts)).toISOString();
    if (p.starts) { set('allDay', null); set('allDayUntil', null); }
  }
  if (p.ends !== undefined) set('ends', p.ends);
  if (p.allDay !== undefined) {
    set('allDay', p.allDay); if (p.allDayUntil === undefined && i.allDay && i.allDayUntil && p.allDay) n.allDayUntil = shift(p.allDay, Date.parse(i.allDayUntil) - Date.parse(i.allDay));
    if (p.allDay && !p.starts) { set('starts', null); set('ends', null); }
  }
  if (p.allDayUntil !== undefined) set('allDayUntil', p.allDayUntil);
  if (p.data) {
    const d = { ...dataOf(i) }; for (const [k, v] of Object.entries(p.data)) if (v === null || v === undefined) delete d[k]; else d[k] = v;
    if (i.type === 'document' && p.data.sealed) { delete d.body; delete d.checks; n.sealed = true; } else if (i.type === 'document' && p.data.sealed === null) n.sealed = false;
    n.data = d as never;
  }
  return n;
}
/** One made here, as it will look once it's saved. */
export const drafted = (x: NewItem & { id: string }, owner: string, at: string): Item => ({ links: [], sealed: false, space: 'me', ...x, owner, source: 'inflite', version: 1, created: at, updated: at }) as unknown as Item;
/** The same change made with an earlier one: what this one doesn't mention is as the other left it. */
export function together(a: Patch, b: Patch): Patch {
  const p: Patch = { ...a, ...b }; if (a.data || b.data) p.data = { ...a.data, ...b.data };
  // (a time and a whole day take each other's place: only the later one stands)
  if (b.starts && b.allDay === undefined) { delete p.allDay; delete p.allDayUntil; } if (b.allDay && b.starts === undefined) { delete p.starts; delete p.ends; }
  return p;
}
/** The patch that puts back what `p` changed in `was`. */
export function inverse(was: Item, p: Patch): Patch {
  const w = was as unknown as Data, back: Data = {};
  for (const k of ['title', 'space', 'links'] as const) if (p[k] !== undefined) back[k] = w[k];
  if (WHEN.some((k) => p[k] !== undefined)) for (const k of WHEN) back[k] = w[k] ?? null;
  // (a repeating to-do that's ticked moves on to its next day there: taking back the tick is putting it back on this one)
  // (sealing takes the words out, whether or not the change said so)
  if (p.data) back.data = Object.fromEntries([...Object.keys(p.data), ...p.data.sealed && !was.sealed ? ['body', 'checks'] : [], ...p.data.done && dataOf(was).repeat ? ['due', 'repeat', 'alert'] : []].map((k) => [k, dataOf(was)[k] ?? null]));
  return back as Patch;
}
export const nothing = (p: Patch) => !Object.keys(p).some((k) => k !== 'data') && !Object.keys(p.data ?? {}).length;

const part = (i: Item, k: string) => dataOf(i)[k] ?? (i as unknown as Data)[k];
/** Which of the fields `p` changes aren't the same in both. */
export const apart = (a: Item, b: Item, p: Patch) => [...Object.keys(p), ...Object.keys(p.data ?? {})].filter((k) => k !== 'data' && !same(part(a, k), part(b, k)));

export interface Clash { field: string; mine: unknown; theirs: unknown }
/** `was`, with what an earlier change of ours came to at the server. So a tidied-up body isn't taken for someone else's edit. */
export function rebased(was: Item, sent: Patch, before: Item, now: Item): Item {
  const mine = patched(before, sent), out = { ...was, version: now.version, updated: now.updated } as Item & Data, m = mine as unknown as Data, n = now as unknown as Data;
  for (const k of ['title', 'space', 'links', ...WHEN]) if (same((was as unknown as Data)[k], m[k])) { if (n[k] === undefined) delete out[k]; else out[k] = n[k]; }
  const d = { ...dataOf(was) }; for (const k of new Set([...Object.keys(d), ...Object.keys(dataOf(now))])) if (same(d[k], dataOf(mine)[k])) { if (dataOf(now)[k] === undefined) delete d[k]; else d[k] = dataOf(now)[k]; }
  return { ...out, sealed: now.sealed, data: d } as unknown as Item;
}
