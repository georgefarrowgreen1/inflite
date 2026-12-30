// What the iPhone can find when somebody swipes down and types: the names of their notes, plans, trips, routes and people, and where
// each opens. The page gives it to the app, whose own pass can't read them. Nothing sealed, nothing of money or mail, and never what's
// written in a thing. Pure but for what it's given to ask with.
import type { AnswerOf } from '@inflite/contract';
import { hrefOf } from '../parts/kinds.ts';
import { dayAt, dateName, timeAt } from '../parts/words.ts';

export interface Find { path: string; kind: 'note' | 'list' | 'plan' | 'trip' | 'route' | 'person'; title: string; /** "Tue 22 December at 09:30, Leeds" */ says?: string }
type Lib = AnswerOf<'library.get'>; type Items = AnswerOf<'items.list'>; type People = AnswerOf<'people.list'>;
export interface Asking { library(kind: 'note' | 'list' | 'trip' | 'route', cursor?: string): Promise<Lib>; events(from: string, cursor?: string): Promise<Items>; people(): Promise<People> }
/** The app takes no more than this at once (ios/README.md): bytes, and things. */
export const MOST = { bytes: 200_000, things: 1500 };
const PAGES = 5, DAY = 864e5, clean = (s: string | undefined, most: number) => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, most).replace(/[\ud800-\udbff]$/, '');

async function all<T extends { next: string | null }>(get: (cursor?: string) => Promise<T>): Promise<T[]> {
  const out: T[] = []; let next: string | undefined; do { const r = await get(next); out.push(r); next = r.next ?? undefined; } while (next && out.length < PAGES); return out;
}
/** When and where, for a plan. One that repeats has no one time to say. */
function whenOf(e: Items['items'][number], zone: string, now: number): string {
  if (e.type !== 'event') return ''; const today = dayAt(zone, now), where = clean(e.data.location, 80);
  const when = e.data.repeat ? '' : e.starts ? `${dateName(dayAt(zone, Date.parse(e.starts)), today)} at ${timeAt(zone, e.starts)}` : e.allDay ? dateName(e.allDay, today) : ''; return [when, where].filter(Boolean).join(', ');
}
export async function findsOf(ask: Asking, zone: string, now: number): Promise<Find[]> {
  const kinds = ['note', 'list', 'trip', 'route'] as const;
  const [people, events, ...libs] = await Promise.all([ask.people(), all((c) => ask.events(new Date(now - 30 * DAY).toISOString(), c)), ...kinds.map((k) => all((c) => ask.library(k, c)))]);
  const found: Find[] = [
    ...people.people.map((p) => ({ path: `/people/${encodeURIComponent(p.id)}`, kind: 'person' as const, title: p.name })),
    ...events.flatMap((r) => r.items).filter((e) => e.type === 'event' && !e.sealed).map((e) => ({ path: hrefOf(e), kind: 'plan' as const, title: e.title, says: whenOf(e, zone, now) })),
    ...kinds.flatMap((kind, i) => libs[i]!.flatMap((r) => r.items).filter((x) => !x.sealed).map((x) => ({ path: hrefOf(x), kind, title: x.title }))),
  ];
  // (each once, and as many as it'll take. A name that's nothing can't be looked for)
  const seen = new Set<string>(), out: Find[] = []; let room = MOST.bytes; const size = (f: Find) => new TextEncoder().encode(JSON.stringify(f)).length + 1;
  for (const f of found) {
    const title = clean(f.title, 200), says = clean('says' in f ? f.says : '', 200), one: Find = { path: f.path, kind: f.kind, title, ...(says ? { says } : {}) };
    if (!title || seen.has(f.path)) continue; seen.add(f.path); if ((room -= size(one)) < 0 || out.length >= MOST.things) break; out.push(one);
  }
  return out;
}
