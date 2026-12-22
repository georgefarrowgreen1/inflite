// What a change does to an item, worked out here as core works it out there; and putting two people's changes together,
// field by field. Pure: no storage, no network.
import type { Item, ItemPatch, NewItem } from '@inflite/contract';
import { mergeHtml } from './words.ts';
/** What's sent to change an item, without the version: the queue adds that when it's sent. */
export type Patch = Omit<ItemPatch, 'version'>;
type Data = Record<string, unknown>;
const dataOf = (i: Item) => i.data as Data;
const WHEN = ['starts', 'ends', 'allDay', 'allDayUntil'] as const, DAY = 864e5;

const sorted = (v: unknown): unknown => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && x !== null).sort(([a], [b]) => a < b ? -1 : 1).map(([k, x]) => [k, sorted(x)])) : v ?? null;
export const same = (a: unknown, b: unknown) => a === b || JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
const instant = (s: unknown) => typeof s === 'string' ? Date.parse(s) : null;
const sameWhen = (a: Item, b: Item) => instant(a.starts) === instant(b.starts) && instant(a.ends) === instant(b.ends) && (a.allDay ?? null) === (b.allDay ?? null) && (a.allDayUntil ?? null) === (b.allDayUntil ?? null);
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
  if (p.data) back.data = Object.fromEntries(Object.keys(p.data).map((k) => [k, dataOf(was)[k] ?? null]));
  return back as Patch;
}
export const nothing = (p: Patch) => !Object.keys(p).some((k) => k !== 'data') && !Object.keys(p.data ?? {}).length;

/* ---- two changes to one item ---- */
/** Words someone wrote: when two devices both changed these, only a person can say which is right. */
const WORDS = new Set(['body', 'notes', 'sealed']);
export interface Clash { field: string; mine: unknown; theirs: unknown }
export interface Merged { patch: Patch; clashes: Clash[]; /** short fields both changed, where this device's was kept */ over: Clash[] }
const byId = (v: unknown): v is { id: string }[] => Array.isArray(v) && v.every((x) => x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string');
const plain = (v: unknown): v is (string | number)[] => Array.isArray(v) && v.every((x) => typeof x === 'string' || typeof x === 'number');
/** Two lists changed apart: what either added is there, what either took away isn't, and what this device didn't touch is theirs. */
export function lists(base: unknown, mine: unknown, theirs: unknown): unknown[] | null {
  const b = base ?? [], m = mine ?? [], t = theirs ?? [];
  if (plain(b) && plain(m) && plain(t)) return [...t.filter((x) => m.includes(x) || !b.includes(x)), ...m.filter((x) => !b.includes(x) && !t.includes(x))];
  if (!byId(b) || !byId(m) || !byId(t)) return null;
  const was = new Map(b.map((x) => [x.id, x])), ours = new Map(m.map((x) => [x.id, x])), had = new Set(t.map((x) => x.id));
  const kept = t.flatMap((x) => { const w = was.get(x.id), o = ours.get(x.id); return !w ? [x] : !o ? same(w, x) ? [] : [x] : [fields(w, o, x)]; });
  // (one they took away stays away, unless it was changed here since)
  return [...kept, ...m.filter((x) => !had.has(x.id) && (!was.has(x.id) || !same(was.get(x.id), x)))];
}
const fields = (was: object, mine: object, theirs: object) => { const w = was as Data, m = mine as Data, out = { ...theirs } as Data; for (const k of new Set([...Object.keys(w), ...Object.keys(m)])) if (!same(w[k], m[k])) { if (m[k] === undefined) delete out[k]; else out[k] = m[k]; } return out; };

/** `was` is the item this device was looking at, `now` is the item as it is there. What's left to send, and what to ask. */
export function merge(was: Item, p: Patch, now: Item): Merged {
  const out: Patch = {}, data: Data = {}, clashes: Clash[] = [], over: Clash[] = [], w = was as unknown as Data, n = now as unknown as Data;
  const one = (field: string, base: unknown, mine: unknown, theirs: unknown, put: (v: unknown) => void) => {
    if (same(mine, theirs)) return; if (same(base, theirs)) return put(mine);
    // (different lines of one note go together; the same line is for them to settle)
    if (field === 'body') { const both = mergeHtml(String(base ?? ''), String(mine ?? ''), String(theirs ?? '')); if (both !== null) { if (both !== theirs) put(both); return; } }
    if (WORDS.has(field)) { clashes.push({ field, mine, theirs }); return; }
    const both = Array.isArray(mine) || Array.isArray(theirs) ? lists(base, mine, theirs) : null;
    if (both) { if (!same(both, theirs)) put(both); return; }
    over.push({ field, mine, theirs }); put(mine);
  };
  if (p.title !== undefined) one('title', w.title, p.title, n.title, (v) => { out.title = v as string; });
  if (p.space !== undefined) one('space', w.space, p.space, n.space, (v) => { out.space = v as string; });
  if (p.links !== undefined) one('links', w.links, p.links, n.links, (v) => { out.links = v as string[]; });
  if (WHEN.some((k) => p[k] !== undefined)) {
    const mine = patched(was, p);
    if (!sameWhen(mine, now)) {
      if (sameWhen(was, now)) for (const k of WHEN) { if (p[k] !== undefined) (out as Data)[k] = p[k]; }
      else { over.push({ field: 'when', mine: mine.starts ?? mine.allDay, theirs: now.starts ?? now.allDay }); for (const k of WHEN) (out as Data)[k] = (mine as unknown as Data)[k] ?? null; }
    }
  }
  // (sealed there since: these words can't go where the server could read them)
  const sealedSince = now.sealed && !was.sealed;
  for (const [k, v] of Object.entries(p.data ?? {})) {
    if (sealedSince && (k === 'body' || k === 'checks')) { clashes.push({ field: k, mine: v, theirs: undefined }); continue; }
    one(k, dataOf(was)[k], v, dataOf(now)[k], (x) => { data[k] = x ?? null; });
  }
  if (Object.keys(data).length) out.data = data;
  return { patch: out, clashes, over };
}
/** `was`, with what an earlier change of ours came to at the server. So a tidied-up body isn't taken for someone else's edit. */
export function rebased(was: Item, sent: Patch, before: Item, now: Item): Item {
  const mine = patched(before, sent), out = { ...was, version: now.version, updated: now.updated } as Item & Data, m = mine as unknown as Data, n = now as unknown as Data;
  for (const k of ['title', 'space', 'links', ...WHEN]) if (same((was as unknown as Data)[k], m[k])) { if (n[k] === undefined) delete out[k]; else out[k] = n[k]; }
  const d = { ...dataOf(was) }; for (const k of new Set([...Object.keys(d), ...Object.keys(dataOf(now))])) if (same(d[k], dataOf(mine)[k])) { if (dataOf(now)[k] === undefined) delete d[k]; else d[k] = dataOf(now)[k]; }
  return { ...out, sealed: now.sealed, data: d } as unknown as Item;
}
