// The first generation's diary, and core with somewhere to put it, both small enough to see through. Its connectors page,
// keep their place and answer as the real ones do (connectors/gen1-*.ts); core keeps to what homes.ts promises. Every
// ask of either, and every write of live's, is counted, so that a test can stop it all after any one of them.
import assert from 'node:assert/strict';
import { Refused, TryLater, connector, fields, type Actor, type Api, type Connector, type Found, type Pull } from '@inflite/contract';
import { iso } from '@inflite/server';
import { Stopped } from '../src/runtime.ts';
import type { Bell, Job, Older } from '../src/types.ts';
import { browser, world } from './stand.ts';

export const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
export interface Rec { ref: string; title: string; v: number; updated: number; body?: string; starts?: string; due?: number | null; on?: boolean; done?: boolean; links?: string[]; bad?: true }
export interface Cal { id: string; name: string; url?: string; events: { title: string; starts: string }[] }
interface Item { id: string; source: string; ref: string | null; type: string; title: string; mark: string | null; version: number; readonly: boolean; from?: string; alert?: string; starts?: string; body?: string; links: string[]; deleted?: true }
interface Came { source: string; item: string; version: number; mark: string | null; settled: boolean; gone?: true; missing?: true }
const KINDS = ['gen1-people', 'gen1-calendar', 'gen1-notes', 'gen1-reminders'] as const, PAGE = 3;
export type Kind = typeof KINDS[number];
export const OLD: Record<Kind, string> = { 'gen1-people': 'InFlite People', 'gen1-calendar': 'InFlite Calendar', 'gen1-notes': 'InFlite Notes', 'gen1-reminders': 'InFlite Reminders' };
const wait = <T>(v: T) => new Promise<T>((f) => { setImmediate(() => f(v)); });

export async function moving(o: { moves?: string; at?: string; keyed?: boolean; role?: Actor['role']; device?: boolean; empty?: boolean } = {}) {
  const w = await world({ at: o.at }); let n = 0, stopAt = Infinity, stopped = 0;
  /** Everything that leaves the object goes through here. At the chosen one it's put away: what was asked was done, and nobody hears. */
  const tick = async <T>(v: () => T | Promise<T>): Promise<T> => { const out = await v(); await wait(0); if (++n === stopAt) { stopped++; for (const r of (w.object('acc_ada').me as unknown as { runs: Set<{ stop: AbortController }> }).runs) r.stop.abort(); throw new Stopped(); } return out; };
  const said: string[] = [], real = console.error, there = { all: new Map<Kind, Map<string, Rec>>(KINDS.map((k) => [k, new Map()])), cals: [] as Cal[], devices: 1, asks: [] as { what: string; ref?: string }[], count: {} as Partial<Record<Kind, number>>, ops: new Map<string, Rec>(), before: undefined as ((what: string, ref?: string) => void) | undefined };
  let clock = w.now() - 30 * DAY; const stamp = () => { clock = Math.max(clock + 1000, w.now()); return clock; };
  const old = { ...there,
    put(k: Kind, ref: string, r: Partial<Rec> = {}) { const had = there.all.get(k)!.get(ref), x = { title: ref, ...had, ...r, ref, v: (had?.v ?? 0) + 1, updated: r.updated ?? (clock += 1000) }; there.all.get(k)!.set(ref, x); return x; },
    /** someone changing it there now */ edit(k: Kind, ref: string, r: Partial<Rec> = {}) { return old.put(k, ref, { ...r, updated: stamp() }); },
    drop(k: Kind, ref: string) { there.all.get(k)!.delete(ref); }, get: (k: Kind, ref: string) => there.all.get(k)!.get(ref), asked: (what: string) => there.asks.filter((a) => a.what === what),
  };
  const ask = async <T>(what: string, ref: string | undefined, v: () => T): Promise<T> => tick(() => { there.asks.push({ what, ref }); old.before?.(what, ref); return v(); });
  const feedOf = (c: Cal) => c.events.map((e, i) => ({ type: 'event' as const, ref: `feed:${c.id}${i}`, title: e.title, starts: e.starts, data: {}, from: c.name, readonly: true, updated: 'f1' }));
  const found = (k: Kind, r: Rec, quiet: boolean): Found => {
    const x = { ref: r.ref, title: r.title, updated: iso(r.updated), ...r.links ? { links: r.links } : {} }; if (r.bad) return { ...x, type: 'document', title: undefined, data: {} } as never;
    if (k === 'gen1-people') return { ...x, type: 'person', data: {} } as Found; if (k === 'gen1-calendar') return { ...x, type: 'event', starts: r.starts ?? '2026-12-24T10:00:00.000Z', data: {} } as Found; if (k === 'gen1-notes') return { ...x, type: 'document', data: { kind: 'note', body: r.body ?? '' } } as Found;
    const alert = r.on && r.due ? iso(r.due) : undefined; return { ...x, type: 'task', data: { ...r.due ? { due: iso(r.due) } : {}, ...alert ? { alert } : {}, ...r.done ? { done: iso(r.updated) } : {} }, clear: ['due', 'done', 'alert'].filter((f) => f === 'alert' ? !alert && !quiet : f === 'due' ? !r.due : !r.done) } as Found;
  };
  const kept = (api: Api, k: string) => { const v = api.fields[k]; if (!v) return new Set<string>(); const j = JSON.parse(v) as string[] | object; return new Set(Array.isArray(j) ? j : Object.keys(j)); };
  const pull = (k: Kind) => async ({ since, api }: { since: string | null; api: Api }): Promise<Pull> => {
    const c = JSON.parse(since ?? '{}') as { known?: Record<string, number>; feeds?: Record<string, string> }, known = { ...c.known }, all = there.all.get(k)!, list = await ask('list', k, () => [...all.values()]), have = new Map(list.map((r) => [r.ref, r]));
    const gone = Object.keys(known).filter((r) => !have.has(r)), changed = list.filter((r) => known[r.ref] !== r.v), turn = changed.slice(0, PAGE), items: Found[] = []; for (const g of gone) delete known[g];
    for (const r of turn) { items.push(await ask('read', r.ref, () => found(k, r, kept(api, 'silenced').has(r.ref)))); known[r.ref] = r.v; }
    if (changed.length > turn.length) return { items, gone, cursor: JSON.stringify({ ...c, known }), more: true }; if (k !== 'gen1-calendar') return { items, gone, cursor: JSON.stringify({ known }) };
    const own = kept(api, 'own'), not = kept(api, 'without'), now = there.cals.filter((x) => !own.has(x.id) && !not.has(x.id)).flatMap((x) => feedOf(x).map((f) => [f, x.id] as const)), feeds = Object.fromEntries(now.map(([f, id]) => [f.ref, id]));
    return { items: [...items, ...now.flatMap(([f]) => c.feeds?.[f.ref] ? [] : [f])], gone: [...gone, ...Object.entries(c.feeds ?? {}).filter(([r, id]) => !(r in feeds) && !own.has(id)).map(([r]) => r)], cursor: JSON.stringify({ known, feeds }) };
  };
  const push: NonNullable<Connector['push']> = async ({ change }) => { const k = change.item.source as Kind, ref = change.item.ref ?? `from-${change.item.id}`; return ask('push', ref, () => { if (change.did === 'removed') { old.drop(k, ref); return { ref }; } return { ref, updated: iso(old.edit(k, ref, { title: change.item.title }).updated) }; }); };
  const bell = (r: Rec): Bell => ({ ref: r.ref, v: r.v, updated: iso(r.updated), open: !r.done, on: !!r.on, due: r.due ?? null });
  const toll = (on: boolean) => async (_: Api, b: Pick<Bell, 'ref' | 'v'> & { due?: number | null }) => {
    if (on && b.due != null && b.due <= w.now()) return { did: 'past' as const, now: b as Bell };
    return ask(on ? 'speak' : 'hush', b.ref, () => {
      const op = `${b.ref} ${b.v} ${on}`, had = old.get('gen1-reminders', b.ref); if (!had) return { did: 'gone' as const }; if (!there.ops.has(op)) { if (had.v !== b.v) return { did: 'changed' as const, now: bell(had) }; there.ops.set(op, old.edit('gen1-reminders', b.ref, { on })); }
      const r = old.get('gen1-reminders', b.ref)!; return { did: r.v === b.v + 1 && !!r.on === on ? 'done' as const : 'changed' as const, now: bell(r) };
    });
  };
  const older: Older = {
    there: async (_api, part) => ask('there', part, () => { const all = [...there.all.get(part as Kind)!.values()]; return { refs: all.map((r) => [r.ref, iso(r.updated)] as [string, string]), count: there.count[part as Kind] ?? all.length, left: 0, ...part === 'gen1-reminders' ? { bells: all.map(bell) } : {} }; }),
    few: async (_api, part) => ask('few', part, () => { const n = there.count[part as Kind] ?? there.all.get(part as Kind)!.size; return n > 100 ? null : n; }),
    hush: toll(false), speak: toll(true), toHush: (all) => all.filter((b) => b.open && b.on), toWake: (all, silenced, now) => all.filter((b) => b.open && !b.on && silenced.has(b.ref) && b.due !== null && b.due > +now),
    imported: async () => ask('imported', undefined, () => { const mine = there.cals.filter((c) => !c.url); return { calendars: mine.map((c) => ({ id: c.id, name: c.name, refs: feedOf(c).map((f) => f.ref) })), items: mine.flatMap(feedOf), until: '2028-01-26' }; }),
    linkId: (url) => `calendar-link~${[...url].reduce((h, c) => Math.imul(h, 31) + c.charCodeAt(0) >>> 0, 7).toString(16).padStart(8, '0')}`,
  };
  const at = w.deps.connectors.findIndex((c) => c.id === 'gen1-notes'); w.deps.connectors.splice(at, 1, ...KINDS.map((id) => connector({ id, name: OLD[id], kind: 'inflite', gives: 'Things', hosts: [], reads: id === 'gen1-people' ? ['person'] : id === 'gen1-calendar' ? ['event'] : id === 'gen1-notes' ? ['document'] : ['task'], writes: ['document'], every: 10, signIn: { how: 'none' }, pull: pull(id), push })));
  // (a calendar's own address, and what's at it)
  const links: Record<string, { name: string; events: { title: string; starts: string }[] } | 'private'> = {}, at2 = async (api: Api) => ask('link', api.fields.url, () => { const c = links[api.fields.url!]; if (!c) throw new TryLater(300); if (c === 'private') throw new Refused('cannot', 'That calendar is private. Use its secret or public address.'); return c; });
  w.deps.connectors.push(connector({ id: 'calendar-link', name: 'Calendar link', kind: 'calendar', gives: 'Any calendar with a link, to read', hosts: ['*'], reads: ['event'], signIn: fields({ id: 'url', label: 'Calendar’s address', type: 'url' }), many: true, every: 60, who: async ({ api }) => (await at2(api)).name, pull: async ({ api }) => { const c = await at2(api); return { items: c.events.map((e, i) => ({ type: 'event' as const, ref: `e${i}`, title: e.title, starts: e.starts, data: {}, readonly: true, from: c.name })), cursor: '1', whole: true }; } }));
  w.deps.older = older; w.env.GEN2_KEY = 'x'.repeat(40);
  w.env.GEN1 = { fetch: async (r, init) => { const path = new URL(typeof r === 'string' ? r : r.url).pathname; return tick(() => { there.asks.push({ what: path, ref: String(init?.body ?? '') }); old.before?.(path);
    if (path.endsWith('/today/notify')) return Response.json({ today: { devices: old.devices } }); if (path.endsWith('/organise/calendars')) return Response.json({ calendars: there.cals.map((c) => ({ id: c.id, name: c.name, provider: c.url ? 'Google Calendar' : 'Imported calendar' })) });
    if (path.endsWith('/gen2/calendars')) return o.keyed === false ? Response.json({ error: 'Not found.' }, { status: 404 }) : Response.json({ calendars: there.cals.map((c) => ({ id: c.id, name: c.name, url: c.url ?? null, timezone: 'Europe/London' })) }); return Response.json({ error: 'no' }, { status: 404 }); }); } };

  /* ---- core ---- */
  const items: Item[] = [], came = new Map<string, Came>(), homes = new Map<string, boolean>(), out: { id: string; item: string; did: 'made' | 'changed' | 'removed'; tries: number; due?: number }[] = [], rules: string[] = [], journal: string[] = []; let ids = 0; const batches: Record<string, Set<string>> = {};
  const of = (source: string) => items.filter((i) => i.source === source && !i.deleted), key = (source: string, ref: string) => `${source} ${ref}`, held = (source: string) => [...came.entries()].filter(([k, c]) => k.startsWith(`${source} `) && c.missing).length;
  const link = (i: Item, f: Found, source: string) => { let any = false; for (const l of f.links ?? []) { const m = /^(gen1-\w+|calendar-link~\w+):(.+)$/.exec(l), to = m ? items.find((x) => x.source === m[1] && x.ref === m[2])?.id ?? came.get(key(m[1]!, m[2]!))?.item : items.find((x) => x.source === source && x.ref === l)?.id; if (to && !i.links.includes(to)) { i.links.push(to); any = true; } } return any; };
  const take = (i: Item, f: Found) => { i.title = f.title; i.mark = f.updated ?? null; i.starts = f.starts ?? i.starts; if (f.type === 'document') i.body = (f.data as { body?: string }).body; if (f.type === 'task') { if (f.data.alert) i.alert = f.data.alert; else if (f.clear?.includes('alert')) delete i.alert; } };
  const remove = (source: string, refs: string[], careful: boolean) => {
    const here = homes.get(source), went = refs.flatMap((ref) => { const i = items.find((x) => x.source === source && x.ref === ref && !x.deleted), c = came.get(key(source, ref)), late = here && !i && c && !c.settled ? items.find((x) => x.id === c.item && !x.deleted && x.version === c.version) : undefined, it = i ?? late; return it ? [[ref, it] as const] : []; });
    const total = here ? [...came.entries()].filter(([k, c]) => k.startsWith(`${source} `) && !c.settled).length + of(source).length : of(source).filter((i) => !i.readonly).length;
    if (careful && went.length && (went.length + held(source) >= total || went.length + held(source) > Math.max(3, total / 5))) { if (here) for (const [ref] of went) came.get(key(source, ref))!.missing = true; return { gone: 0, held: here ? held(source) : went.length }; }
    for (const [, i] of went) i.deleted = true; return { gone: went.length, held: held(source) };
  };
  Object.assign(w.core, {
    'item.apply': (c) => tick(() => {
      const b = c.body as unknown as { connector: string; items: Found[]; gone: string[]; whole: boolean; last: boolean; batch?: string; links: boolean; careful: boolean }, src = b.connector, late: [string, string][] = []; let added = 0, changed = 0, removed = 0, kept = 0; const away = (refs: string[]) => { const r = remove(src, refs, b.careful); removed += r.gone; kept = Math.max(kept, r.held); };
      for (const f of b.items) {
        const i = items.find((x) => x.source === src && x.ref === f.ref), was = came.get(key(src, f.ref)); if (was) delete was.missing; if (b.whole) (batches[b.batch!] ??= new Set()).add(f.ref);
        if (!i && was?.settled) continue;
        if (homes.get(src) && !i && !f.readonly) {
          const it = was && items.find((x) => x.id === was.item);
          if (!it) { const n = { id: `itm_${++ids}`, source: 'inflite', ref: null, type: f.type, title: '', mark: null, version: 1, readonly: false, links: [] } as Item; take(n, f); link(n, f, src); items.push(n); came.set(key(src, f.ref), { source: src, item: n.id, version: 1, mark: f.updated ?? null, settled: false }); added++; late.push([f.ref, n.id]); continue; }
          if (b.links && link(it, f, src)) { it.version++; if (was!.version === it.version - 1) was!.version++; } if (was!.mark === (f.updated ?? null)) continue; was!.mark = f.updated ?? null; if (it.deleted) continue;
          if (it.version !== was!.version) { journal.push(`${src} had ${f.title}`); continue; } take(it, f); was!.version = ++it.version; changed++; late.push([f.ref, it.id]); continue;
        }
        if (i) { if (b.links) link(i, f, src); if (i.deleted || i.mark !== null && i.mark === (f.updated ?? null)) continue; take(i, f); i.version++; changed++; link(i, f, src); continue; }
        const n = { id: `itm_${++ids}`, source: src, ref: f.ref, type: f.type, title: '', mark: null, version: 1, readonly: !!f.readonly, from: f.from, links: [] } as Item; take(n, f); link(n, f, src); items.push(n); added++;
      }
      away(b.gone); if (homes.get(src)) kept = held(src); if (b.whole && b.last) { away(of(src).filter((i) => !batches[b.batch!]?.has(i.ref!)).map((i) => i.ref!)); delete batches[b.batch!]; }
      return { ok: true, body: { added, changed, removed, held: kept, late }, touched: added + changed + removed ? [{ space: c.actor!.account, kind: 'items', seq: 1 }] : [] };
    }),
    'outbox.take': (c) => tick(() => ({ changes: out.filter((x) => items.find((i) => i.id === x.item)?.source === (c.body as unknown as { connector: string }).connector && x.tries < 9 && (x.due ?? 0) <= w.now()).slice(0, 1).map((x) => { x.due = w.now() + 5 * MIN; const i = items.find((y) => y.id === x.item)!; return { id: x.id, did: x.did, tries: 0, item: { id: i.id, owner: 'acc_ada', space: 'spc_ada', type: 'document', source: i.source, ...i.ref ? { ref: i.ref } : {}, title: i.title, labels: [], links: [], data: { kind: 'note', body: '' }, updated: iso(w.now()), created: iso(w.now()), version: i.version } }; }) })),
    'outbox.done': (c) => tick(() => { const b = c.body as unknown as { id: string; ok: boolean; ref?: string; updated?: string }, n = out.findIndex((x) => x.id === b.id), x = out[n]; if (x && b.ok) { const i = items.find((y) => y.id === x.item)!; i.ref = b.ref ?? i.ref; i.mark = b.updated ?? i.mark; out.splice(n, 1); } return { ok: true }; }),
    'source.homes': () => tick(() => ({ homes: [...homes].filter(([, on]) => on).map(([part]) => ({ part, at: iso(w.now()), was: {} })) })),
    'source.move': (c) => tick(() => {
      const b = c.body as unknown as { connector: string; refs: [string, string | null][]; own: string[]; keep: boolean; closed: boolean }, src = b.connector, mine = of(src).filter((i) => !i.readonly), refs = new Map(b.refs), no = (waiting: number, differ: string[]) => ({ moved: false, here: 0, waiting, differ: differ.slice(0, 20) });
      if (homes.get(src)) return { moved: true, here: [...came.values()].filter((x) => x.source === src && !x.gone).length, waiting: 0, differ: [] }; if (b.closed) { homes.set(src, true); return { moved: true, here: 0, waiting: 0, differ: [] }; }
      const waits = out.filter((x) => items.find((i) => i.id === x.item)?.source === src).length; if (waits) return no(waits, []);
      const differ = [...mine.filter((i) => refs.has(i.ref!) ? i.mark !== refs.get(i.ref!) : !b.keep).map((i) => i.ref!), ...[...refs.keys()].filter((r) => !items.some((i) => i.source === src && i.ref === r))]; if (differ.length) return no(0, differ);
      let here = 0; for (const i of items.filter((x) => x.source === src && (!x.readonly || b.own.includes(x.ref!)))) { came.set(key(src, i.ref!), { source: src, item: i.id, version: i.version + 1, mark: i.mark, settled: i.readonly || !refs.has(i.ref!) && !i.deleted, ...i.deleted ? { gone: true as const } : {} }); if (!i.deleted) here++; i.source = 'inflite'; i.ref = null; i.mark = null; i.readonly = false; i.version++; }
      homes.set(src, true); return { moved: true, here, waiting: 0, differ: [] };
    }),
    'source.back': (c) => tick(() => {
      const src = (c.body as unknown as { connector: string }).connector; homes.set(src, false); const turn = [...came.entries()].filter(([, x]) => x.source === src && !x.settled).slice(0, 2);
      for (const [k, x] of turn) { came.delete(k); const i = items.find((y) => y.id === x.item); if (!i) continue; i.source = src; i.ref = k.slice(src.length + 1); i.mark = x.mark; if (i.version !== x.version) out.push({ id: `out_${++ids}`, item: i.id, did: i.deleted ? 'removed' : 'changed', tries: 0 }); }
      return { left: [...came.values()].filter((x) => x.source === src && !x.settled).length, sent: turn.length };
    }),
    'source.mark': (c) => tick(() => { for (const [ref, from, to] of (c.body as unknown as { marks: [string, string, string][] }).marks) { const x = came.get(key('gen1-reminders', ref)); if (x?.mark === from) x.mark = to; } return { ok: true }; }),
    'source.missing': (c) => tick(() => { const b = c.body as unknown as { connector: string; do: string }; let count = 0; for (const x of came.values()) if (x.source === b.connector && x.missing) { delete x.missing; count++; if (b.do === 'keep') x.settled = true; else items.find((i) => i.id === x.item)!.deleted = true; } return { count }; }),
    'source.carry': (c) => tick(() => { const b = c.body as unknown as { from: string; chip: string; to: string }; journal.push(`carried ${b.chip}`); assert.ok(of(b.to).length, 'only once there’s something to carry to'); return { carried: 0, left: 0 }; }),
    'source.end': (c) => tick(() => { const b = c.body as unknown as { connector: string; keep: boolean }, all = of(b.connector); for (const i of all) if (b.keep) { i.source = 'inflite'; i.ref = null; } else { i.deleted = true; i.ref = null; } return { removed: b.keep ? 0 : all.length }; }),
    'rules.move': (c) => tick(() => { const b = c.body as unknown as { back: boolean; quiet: boolean }; rules.push(b.back ? 'back' : b.quiet ? 'here' : 'row only'); return { ok: true }; }),
    'day.alerts': (c) => { const { from, to } = c.query as unknown as { from: string; to: string }, all = items.filter((i) => !i.deleted && i.alert).map((i) => ({ id: `${i.id}:due`, at: iso(Date.parse(i.alert!)), title: i.title, url: `/item/${i.id}` })).sort((a, b) => a.at < b.at ? -1 : 1); return { alerts: all.filter((a) => a.at >= from && a.at <= to), next: all.find((a) => a.at > to)?.at ?? null }; },
  } satisfies typeof w.core);

  w.env.MOVES = o.moves ?? 'diary:all'; w.actors.acc_ada = { ...w.ada, role: o.role ?? 'member', gen1: { id: 'g1', cookie: 'c' } };
  // (each write to live's own database counts too)
  const db = w.env.DB, run = <T extends object>(s: T): T => new Proxy(s, { get: (t, k) => { const v = (t as Record<string | symbol, unknown>)[k]; return k === 'bind' ? (...a: unknown[]) => run((v as (...a: unknown[]) => object).apply(t, a)) : k === 'run' ? (...a: unknown[]) => tick(() => (v as (...a: unknown[]) => unknown).apply(t, a)) : typeof v === 'function' ? v.bind(t) : v; } });
  w.env.DB = new Proxy(db, { get: (t, k) => k === 'prepare' ? (s: string) => run(t.prepare(s)) : k === 'batch' ? (all: D1PreparedStatement[]) => tick(() => t.batch(all)) : (t as unknown as Record<string | symbol, unknown>)[k] });
  if (!o.empty) {
    for (const p of ['maya', 'tom']) old.put('gen1-people', p); for (const e of ['lunch', 'dentist', 'match', 'party']) old.put('gen1-calendar', e); old.put('gen1-notes', 'shop', { body: 'Milk' }); old.put('gen1-notes', 'plan', { links: ['gen1-reminders:call', 'gen1-calendar:lunch'] });
    old.put('gen1-reminders', 'call', { due: w.now() + 5 * HOUR, on: true }); old.put('gen1-reminders', 'bins', { due: w.now() + 2 * DAY, on: true }); old.put('gen1-reminders', 'past', { due: w.now() - 3 * DAY, on: true }); old.put('gen1-reminders', 'someday');
  }
  const sent: Job[] = [], batch = w.env.JOBS.sendBatch.bind(w.env.JOBS); w.env.JOBS.sendBatch = async (all: Iterable<MessageSendRequest<Job>>) => { const every = [...all]; sent.push(...every.map((m) => m.body)); return batch(every); };
  const ada = () => w.actors.acc_ada!, sys = () => ({ ...ada(), via: 'system' as const }); if (o.device !== false) await w.t.ok(w.ada, 'push.on', { body: (await browser()).sub });
  const x = {
    w, old, older, links, items, came, homes, out, rules, journal, said, ada,
    /** for more of core than is here: counted, and stopped at, as the rest is */ tick, count: () => n, stopAt: (k: number) => { stopAt = n + k; }, stops: () => stopped,
    async visit() { await w.t.ok(sys(), 'live.sync'); }, async pass(ms: number) { console.error = (l: string) => { said.push(String(l)); }; try { await w.pass(ms); } finally { console.error = real; } },
    async move() { const { moves } = await w.t.ok(ada(), 'moves.list'); return moves.find((m) => m.id === 'diary')!; }, async part(id: Kind) { return (await x.move()).parts.find((p) => p.id === id)!; }, async states() { return Object.fromEntries((await x.move()).parts.map((p) => [p.name, p.state])); },
    async was(part: Kind): Promise<Record<string, any>> { const r = await db.prepare("SELECT was FROM moves WHERE part = ?1 AND account = 'acc_ada'").bind(part).first<{ was: string }>(); return JSON.parse(r?.was ?? '{}'); },
    here: (type?: string) => items.filter((i) => !i.deleted && i.source === 'inflite' && (!type || i.type === type)).map((i) => i.title).sort(), live: () => items.filter((i) => !i.deleted), item: (title: string) => items.find((i) => i.title === title && !i.deleted)!,
    /** they change something here */ change(title: string, to: Partial<Item> = {}) { const i = x.item(title); Object.assign(i, to); i.version++; if (i.source !== 'inflite') out.push({ id: `out_${++ids}`, item: i.id, did: to.deleted ? 'removed' : 'changed', tries: 0 }); return i; },
    /** what their devices were told */ rung: () => sent.flatMap((j) => j.do === 'push' ? [j.note.title] : []), start: (body: object = {}) => w.t.ok(ada(), 'moves.start', { params: { id: 'diary' }, body }), back: () => w.t.ok(ada(), 'moves.back', { params: { id: 'diary' } }),
  };
  return x;
}
export type Diary = Awaited<ReturnType<typeof moving>>;
