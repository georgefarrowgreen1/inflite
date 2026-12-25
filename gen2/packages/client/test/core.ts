// A small core for tests: versions, a journal, one history per space, and each key done once. And two tabs' worth of browser.
import type { Item } from '@inflite/contract';
import { patched, type Patch } from '../src/apply.ts'; import { CallFailed, type Call } from '../src/call.ts'; import { memoryDb, type Db } from '../src/db.ts'; import { store, type Me, type StoreDeps, type TabNote } from '../src/store.ts';
type Any = Record<string, never> & { params?: { id: string }; query?: { since?: string; version?: number }; body?: unknown; key?: string };
export const person = (account = 'acc_ada', name = 'Ada'): Me => ({ account, name, role: 'member', email: null, zone: 'Europe/London', home: null, theme: 'auto', morning: null, pinned: [], day: { off: [], order: [] }, units: null, quiet: null, off: [], ride: null, setup: { shut: false }, emailProved: false, has: { password: false, passkeys: 1, recovery: true, trusted: 0, gen1: false }, fresh: true, created: '2026-12-01T09:00:00.000Z' });
export function core() {
  const items = new Map<string, Item & { seq: number }>(), gone: { id: string; seq: number }[] = [], journal = new Map<string, { id: string; before: Item | null; after: Item | null; undone?: boolean }>(), once = new Map<string, { hash: string; answer: unknown }>();
  let seq = 0, tick = 0; const log: { name: string; key?: string; body: unknown }[] = [];
  const it = { items, log, journal, who: person() as Me | null, /** 'down': never arrives; 'lost': done, but the answer never comes back */ net: 'up' as 'up' | 'down' | 'lost', tidy: (i: Item): Item => i, refuse: null as null | ((name: string, a: Any) => CallFailed | undefined), hold: null as null | Promise<void> };
  const put = (i: Item, before: Item | null) => { const now = it.tidy({ ...i, updated: new Date(Date.UTC(2026, 11, 21, 9, 0, ++tick)).toISOString() }) as Item & { seq: number }; now.seq = ++seq; items.set(i.id, now); const j = `jrn_${tick}x`; journal.set(j, { id: i.id, before, after: now }); return { item: now as Item, journal: j }; };
  const find = (id: string) => { const i = items.get(id); if (!i) throw new CallFailed('not_found'); return i; };
  const current = (id: string, v: number) => { const i = find(id); if (i.version !== v) throw new CallFailed('changed_elsewhere', undefined, { current: i.version }); return i; };
  const does: Record<string, (a: Any) => unknown> = {
    'me.get': () => it.who, 'items.get': (a) => ({ item: find(a.params!.id), linked: [], weather: null, history: [] }),
    'items.make': (a) => { const b = a.body as unknown as Item; return items.has(b.id) ? { item: items.get(b.id), journal: 'jrn_same1' } : put({ ...b, links: b.links ?? [], sealed: b.sealed ?? false, space: b.space ?? 'me', owner: 'acc_ada', source: 'inflite', version: 1, created: '2026-12-21T09:00:00.000Z' } as Item, null); },
    'items.change': (a) => { const { version, ...p } = a.body as unknown as Patch & { version: number }, i = current(a.params!.id, version); return put({ ...patched(i, p), version: i.version + 1 } as Item, i); },
    'items.remove': (a) => { const i = current(a.params!.id, a.query!.version!); items.delete(i.id); gone.push({ id: i.id, seq: ++seq }); const j = `jrn_${++tick}x`; journal.set(j, { id: i.id, before: i, after: null }); return { journal: j }; },
    'journal.undo': (a) => { const e = journal.get(a.params!.id); if (!e) throw new CallFailed('not_found'); if (e.undone) throw new CallFailed('already_done'); const now = items.get(e.id); if (e.after && now?.version !== e.after.version) throw new CallFailed('cannot', 'It’s been changed since.'); e.undone = true; if (!e.before) { items.delete(e.id); gone.push({ id: e.id, seq: ++seq }); return { entry: { id: 'jrn_undo', item: e.id }, item: null }; } return { entry: { id: 'jrn_undo', item: e.id }, item: put({ ...e.before, version: (now?.version ?? e.before.version) + 1 } as Item, now ?? null).item }; },
    'sync.pull': (a) => { const from = Number(/me:(\d+)/.exec(a.query!.since ?? '')?.[1] ?? 0); return { spaces: seq > from ? [{ space: 'me', seq, items: [...items.values()].filter((i) => i.seq > from), gone: gone.filter((g) => g.seq > from && !items.has(g.id)).map((g) => g.id), reset: false }] : [], more: false }; },
    'items.list': () => ({ items: [...items.values()], next: null }),
    'day.get': () => ({ days: [{ date: '2026-12-21', zone: 'Europe/London', weather: null, moments: [...items.values()].filter((i) => i.starts?.startsWith('2026-12-21')).map((i) => ({ id: i.id, item: i.id, type: i.type, slot: 'timed', at: i.starts, title: i.title, source: i.source, space: i.space, actions: [], past: false })).sort((a, b) => a.at! < b.at! ? -1 : 1) }], now: '2026-12-21T09:00:00.000Z', missing: [] }),
  };
  /** One browser's way there. */
  const call = (async (name: string, a: Any = {} as Any) => {
    if (it.net === 'down') throw new CallFailed('offline'); await it.hold; if (!it.who) throw new CallFailed('signed_out');
    const no = it.refuse?.(name, a); if (no) throw no;
    const { key, ...rest } = a, hash = JSON.stringify([name, rest]), had = key ? once.get(key) : undefined;
    if (had && had.hash !== hash) throw new CallFailed('bad_request', 'That key was used for something else.');
    let answer = had?.answer; if (!had) { const go = does[name]; if (!go) throw new Error(`no ${name}`); answer = structuredClone(go(a)); if (key) once.set(key, { hash, answer }); if (!name.endsWith('.get') && name !== 'sync.pull' && name !== 'items.list') log.push({ name, key, body: a.body }); }
    if (it.net === 'lost' && !name.endsWith('.get') && name !== 'sync.pull') throw new CallFailed('offline');
    return structuredClone(answer);
  }) as unknown as Call;
  return Object.assign(it, { call, /** someone else's change, made there */ there: (id: string, p: Patch) => { const i = find(id); return put({ ...patched(i, p), version: i.version + 1 } as Item, i).item; }, thereGone: (id: string) => { items.delete(id); gone.push({ id, seq: ++seq }); } });
}
/** One browser: tabs that share a database, locks and messages. */
export function browser(server: { call: Call }, db: Db = memoryDb()) {
  const locks = new Map<string, Promise<unknown>>(), tabs: { hear: ((m: TabNote) => void)[]; at: number }[] = []; let n = 0;
  const lock = <T>(name: string, go: () => Promise<T>): Promise<T> => { const p = (locks.get(name) ?? Promise.resolve()).then(go, go); locks.set(name, p.catch(() => {})); return p; };
  const it = { db, /** nothing one tab says reaches another */ quiet: false, tab(o: Partial<StoreDeps> & { reachable?: () => boolean } = {}) {
    const me = { hear: [] as ((m: TabNote) => void)[], at: n++ }, said: string[] = []; let outs = 0; tabs.push(me);
    const s = store({ db, call: server.call, lock, tabs: { post: (m) => { if (it.quiet) return; const c = structuredClone(m); for (const t of tabs) if (t !== me) for (const f of t.hear) queueMicrotask(() => f(c)); }, hear: (f) => { me.hear.push(f); } }, say: (t) => { said.push(t); }, out: () => { outs++; }, later: (go, ms) => { setTimeout(go, Math.min(ms, 5)); }, ...o });
    return Object.assign(s, { said, outs: () => outs });
  } };
  return it;
}
export const until = async (what: () => unknown, ms = 1500) => { const end = Date.now() + ms; for (;;) { let v; try { v = await what(); } catch { v = false; } if (v) return v; if (Date.now() > end) throw new Error(`never: ${what}`); await new Promise((r) => setTimeout(r, 3)); } };
export const rest = (ms = 20) => new Promise((r) => setTimeout(r, ms));
