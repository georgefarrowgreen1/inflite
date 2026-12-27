// What a connector is given, with the outside world in its place: a function that answers, and a note of what was asked.
import assert from 'node:assert/strict';
import { Refused, SignedOut, TryLater, data, type Api, type Connector, type Found, type Item, type ItemOf, type ItemType, type Mark, type Pull } from '@inflite/contract';

export interface Asked { method: string; url: string; path: string; headers: Headers; body: string; json: () => any }
export type Answer = Response | object | string | number;
export type World = (a: Asked) => Answer | Promise<Answer>;
const reply = (v: Answer) => v instanceof Response ? v : typeof v === 'number' ? new Response(v === 204 ? null : '{}', { status: v }) : typeof v === 'string' ? new Response(v) : Response.json(v);
export interface Fake extends Api { asked: Asked[]; said: string[]; mailed: { raw: string; uid: string; seen: boolean; sent?: boolean }[]; /** what it said had been read or put away there */ told: Mark[] }
export function fake(o: { mirror?: boolean; /** their Fitness is here, unless a test says not */ fitness?: boolean; web?: World; gen1?: World; fields?: Record<string, string>; now?: string; zone?: string; connect?: Api['connect'] } = {}): Fake {
  const asked: Asked[] = [], said: string[] = [], mailed: Fake['mailed'] = [], told: Mark[] = [];
  const go = async (world: World | undefined, url: string, init: RequestInit = {}) => {
    const u = url.startsWith('http') ? new URL(url) : null, body = init.body instanceof Uint8Array ? new TextDecoder('latin1').decode(init.body) : String(init.body ?? ''), a: Asked = { method: init.method ?? 'GET', url, path: u ? u.pathname + u.search : url, headers: new Headers(init.headers), body, json: () => JSON.parse(body) };
    asked.push(a); if (!world) throw new Error(`nobody answers ${a.method} ${url}`); const r = reply(await world(a));
    if (r.status === 429 || r.status === 503) throw new TryLater(60); return r;
  };
  return {
    asked, said, mailed, told, mirror: !!o.mirror, fitness: o.fitness ?? true, async seen(changes) { told.push(...changes); }, fields: o.fields ?? {}, zone: o.zone ?? 'Europe/London', now: new Date(o.now ?? '2026-12-21T09:00:00Z'),
    fetch: (url, init) => go(o.web, url, init), async get<T>(url: string) { return await (await go(o.web, url)).json() as T; }, gen1: (path, init) => go(o.gen1, path, init),
    connect: o.connect ?? (async () => { throw new TryLater(300); }), async mail(raw, at) { mailed.push({ raw: new TextDecoder('latin1').decode(raw), ...at }); }, log: (s) => { said.push(s); },
  };
}
const instant = (s: string | undefined) => s === undefined || new Date(Date.parse(s)).toISOString() === s, day = (s: string | undefined) => s === undefined || /^\d{4}-\d\d-\d\d$/.test(s);
/** Whether live and core would take it: every field one the contract has, each time a time. */
export function sound(f: Found, c?: Connector): Found {
  assert.deepEqual(JSON.parse(JSON.stringify(data[f.type].parse(f.data))), JSON.parse(JSON.stringify({ ...data[f.type].parse({ ...f.data }), ...f.data })), `${f.type} ${f.ref} has only what the contract has`);
  assert.ok(f.ref && f.ref.length <= 400, 'a ref that fits'); assert.ok(f.title.trim() && f.title.length <= 500, 'a title that fits');
  assert.ok(instant(f.starts) && instant(f.ends) && day(f.allDay) && day(f.allDayUntil), `${f.ref}: times that are times`); assert.ok(!(f.starts && f.allDay), 'not both timed and all day');
  if (f.starts && f.ends) assert.ok(f.ends >= f.starts, 'ends after it starts'); if (c) assert.ok(c.reads.includes(f.type), `${c.id} says it reads ${f.type}`); return f;
}
/** What InFlite would hold after pulling until there's no more, given what it had. */
export async function sync(c: Connector, api: Api, had: { cursor: string | null; items: Map<string, Found> } = { cursor: null, items: new Map() }) {
  const items = new Map(had.items), whole = new Set<string>(), fresh: Found[] = [], gone: string[] = []; let cursor = had.cursor, all = false, pages = 0;
  for (;;) {
    const p: Pull = await c.pull!({ since: cursor, api }); if (++pages > 200) throw new Error('going round for ever');
    for (const f of p.items) { sound(f, c); items.set(f.ref, f); fresh.push(f); whole.add(f.ref); } for (const g of p.gone ?? []) { items.delete(g); gone.push(g); } if (p.whole) all = true;
    if (p.more) assert.notEqual(p.cursor, cursor, 'more, from somewhere new'); cursor = p.cursor; if (!p.more) break;
  }
  if (all) for (const k of items.keys()) if (!whole.has(k)) { items.delete(k); gone.push(k); }
  return { cursor, items, fresh, gone, pages, titles: [...items.values()].map((f) => f.title).sort() };
}
/** An item as InFlite holds it. */
export function item<T extends ItemType>(type: T, o: Partial<Omit<ItemOf<T>, 'data'>> & { data?: object } = {}): ItemOf<T> {
  return { id: 'itm_1', space: 'me', source: 'inflite', title: 'Something', labels: [], links: [], updated: '2026-12-21T09:00:00.000Z', created: '2026-12-21T09:00:00.000Z', version: 1, ...o, type, data: data[type].parse(o.data ?? {}) } as unknown as ItemOf<T>;
}
export const held = (f: Found): Item => item(f.type, { ...f, data: f.data } as never) as Item;
export const refuses = (say?: RegExp) => (e: unknown) => { assert.ok(e instanceof Refused, `refused, not ${e}`); if (say) assert.match(e.message, say); return true; };
export const signedOut = (e: unknown) => e instanceof SignedOut, later = (e: unknown) => e instanceof TryLater;
