// A device the first generation was used on: its databases in this process, filled by its own code (today/public/roof/offline-store.js) wherever that can be
// run. Only as much of IndexedDB as it and app/src/left use; tests/e2e/left.test.ts does the same in a real browser.
import { randomBytes } from 'node:crypto'; import { join } from 'node:path';

type Key = string | number | Key[]; const name = (k: Key) => JSON.stringify(k), order = (a: string, b: string) => a < b ? -1 : 1, at = (v: unknown, path: string | string[]): Key => Array.isArray(path) ? path.map((p) => at(v, p)) : (v as Record<string, Key>)[path]!;
interface Kept { keyPath: string | string[] | null; indexes: Record<string, string>; rows: Map<string, { key: Key; value: unknown }> }
interface Base { version: number; stores: Map<string, Kept> }
class Req { result: unknown; error: Error | null = null; onsuccess: ((e: unknown) => void) | null = null; onerror: ((e: unknown) => void) | null = null; onupgradeneeded: ((e: unknown) => void) | null = null; onblocked: (() => void) | null = null; transaction: Tx | null = null }
/** Finishes once nothing's been asked of it for a turn, and a write that's stopped puts back what was there. */
class Tx {
  oncomplete: (() => void) | null = null; onabort: (() => void) | null = null; onerror: (() => void) | null = null; error: Error | null = null; over = false; waiting = 0; was: Map<string, Kept>; base: Base; names: string[]; mode: string;
  constructor(base: Base, names: string[], mode: string) { this.base = base; this.names = names; this.mode = mode; for (const n of names) if (!base.stores.has(n)) throw new DOMException('no such store', 'NotFoundError'); this.was = new Map([...base.stores].map(([k, s]) => [k, { ...s, rows: new Map(s.rows) }])); setTimeout(() => this.end(), 0); }
  end() { if (this.over) return; if (this.waiting) { setTimeout(() => this.end(), 0); return; } this.over = true; this.oncomplete?.(); }
  abort() { if (this.over) throw new DOMException('over', 'InvalidStateError'); this.over = true; this.base.stores = this.was; queueMicrotask(() => this.onabort?.()); }
  ask(go: () => unknown): Req { if (this.over) throw new DOMException('This transaction is over', 'TransactionInactiveError'); const r = new Req(); this.waiting++; setTimeout(() => { if (this.over) return; r.result = go(); r.onsuccess?.({ target: r }); queueMicrotask(() => { setTimeout(() => { this.waiting--; }, 0); }); }, 0); return r; }
  objectStore(n: string) {
    const t = this, s = () => this.base.stores.get(n)!, rows = () => [...s().rows].sort(([a], [b]) => order(a, b)).map(([, r]) => r); if (!this.names.includes(n)) throw new DOMException(n, 'NotFoundError'); const write = () => { if (t.mode === 'readonly') throw new DOMException('read only', 'ReadOnlyError'); };
    return {
      get keyPath() { return s().keyPath; }, get: (k: Key) => t.ask(() => structuredClone(s().rows.get(name(k))?.value)), getAll: () => t.ask(() => rows().map((r) => structuredClone(r.value))), getAllKeys: () => t.ask(() => rows().map((r) => r.key)), count: () => t.ask(() => s().rows.size),
      put(value: unknown, k?: Key) { write(); const v = structuredClone(value), key = s().keyPath === null ? k! : at(v, s().keyPath!); if (key === undefined) throw new DOMException('no key', 'DataError'); return t.ask(() => { s().rows.set(name(key), { key, value: v }); return key; }); },
      delete(k: Key) { write(); return t.ask(() => { s().rows.delete(name(k)); }); }, clear() { write(); return t.ask(() => { s().rows.clear(); }); }, createIndex(i: string, path: string) { s().indexes[i] = path; },
      index(i: string) { const path = s().indexes[i]; if (!path) throw new DOMException(i, 'NotFoundError'); const of = (v: Key) => rows().filter((r) => at(r.value, path) === v); return { count: (v: Key) => t.ask(() => of(v).length), getAll: (v: Key) => t.ask(() => of(v).map((r) => structuredClone(r.value))) }; },
      openCursor() { return t.ask(() => null); },
    };
  }
}
class Db {
  onversionchange: (() => void) | null = null; onclose: (() => void) | null = null; shut = false; base: Base; constructor(base: Base) { this.base = base; }
  get objectStoreNames() { const l = [...this.base.stores.keys()].sort(); return Object.assign(l, { contains: (n: string) => l.includes(n) }); }
  createObjectStore(n: string, o: { keyPath?: string | string[] } = {}) { this.base.stores.set(n, { keyPath: o.keyPath ?? null, indexes: {}, rows: new Map() }); return up!.objectStore(n); }
  transaction(n: string | string[], mode = 'readonly') { if (this.shut) throw new DOMException('closed', 'InvalidStateError'); return new Tx(this.base, [n].flat(), mode); } close() { this.shut = true; }
}
let up: Tx | null = null;
export class Idb {
  bases = new Map<string, Base>(); /** every one that's been opened, there or not */ opened: string[] = []; /** ones that can't be, just now */ stuck = new Set<string>();
  databases? = async () => [...this.bases].map(([n, b]) => ({ name: n, version: b.version }));
  open(n: string, version?: number): Req {
    const r = new Req(); this.opened.push(n); setTimeout(() => {
      const no = (why: string) => { r.error = new DOMException(why, 'AbortError'); r.onerror?.({ target: r, preventDefault() {} }); }; if (this.stuck.has(n)) return no('stuck');
      const had = this.bases.get(n), from = had?.version ?? 0, base = had ?? { version: 0, stores: new Map<string, Kept>() }, to = version ?? (from || 1); if (from > to) return no('older'); r.result = new Db(base);
      const done = () => r.onsuccess?.({ target: r }); if (to === from) return done(); base.version = to; this.bases.set(n, base); up = r.transaction = new Tx(base, [], 'versionchange'); up.names = { includes: () => true } as unknown as string[];
      r.onupgradeneeded?.({ oldVersion: from, target: r }); if (up.over) { if (!had) this.bases.delete(n); return no('aborted'); } const t = up; t.oncomplete = done; t.onabort = () => { if (!had) this.bases.delete(n); no('aborted'); };
    }, 0); return r;
  }
  deleteDatabase(n: string): Req { const r = new Req(); setTimeout(() => { this.bases.delete(n); r.onsuccess?.({ target: r }); }, 0); return r; }
}
/** Its small store, as a browser has it: the keys are the object's own. */
class Small { getItem(k: string) { return Object.hasOwn(this, k) ? (this as never as Record<string, string>)[k]! : null; } setItem(k: string, v: string) { (this as never as Record<string, string>)[k] = String(v); } removeItem(k: string) { delete (this as never as Record<string, string>)[k]; } get length() { return Object.keys(this).length; } key(i: number) { return Object.keys(this)[i] ?? null; } }

export const hex = () => randomBytes(16).toString('hex'), DAY = 864e5;
export interface World { idb: Idb; small: Record<string, string> & Storage; caches: Set<string>; put(db: string, store: string, value: unknown, key?: Key, o?: { keyPath?: string | string[]; index?: string }): Promise<void> }
/** A new device in place of the last one. */
export function device(): World {
  const idb = new Idb(), small = new Small() as never as World['small'], all = new Set<string>(), set = (k: string, value: unknown) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  set('indexedDB', idb); set('localStorage', small); set('caches', { keys: async () => [...all], delete: async (k: string) => all.delete(k) }); set('window', new EventTarget()); set('location', new URL('https://in.example/'));
  return { idb, small, caches: all, put: (db, store, value, key, o = {}) => new Promise((ok, no) => {
    const had = idb.bases.get(db), r = idb.open(db, had?.stores.has(store) ? had.version : (had?.version ?? 0) + 1); r.onupgradeneeded = () => { const s = (r.result as Db).createObjectStore(store, o.keyPath ? { keyPath: o.keyPath } : {}); if (o.index) s.createIndex(o.index, o.index); };
    r.onerror = () => no(r.error); r.onsuccess = () => { const t = (r.result as Db).transaction(store, 'readwrite'); t.objectStore(store).put(value, key); t.oncomplete = () => ok(); };
  }) };
}
/** The first generation's own way of keeping what hasn't been sent: what it writes is what has to be read. */
export const ITS = join(import.meta.dirname, '../../../today/public/roof/offline-store.js');
interface Store { put(v: object): Promise<unknown>; close(): void; list(kind?: string): Promise<{ id: string }[]> }
export async function its(owner: string, rows: object[]): Promise<void> { const { openOfflineStore } = await import(ITS) as { openOfflineStore(o: string): Promise<Store> }, s = await openOfflineStore(owner); for (const r of rows) await s.put(r); s.close(); }

/* ---- what someone had there ---- */
export const MAYA = '1f'.repeat(16), TOM = '2e'.repeat(16), WHO = 'acc_maya';
type Any = Record<string, unknown>;
const value = (title: string, more: Any = {}) => ({ title, text: `${title}, in words`, checklist: [], links: [], ...more });
/** A change to a note, an event or a person. `begun`: what it had started to send, when that was an earlier one. */
export function change(kind: 'notes' | 'calendar' | 'people', title: string, more: Any & { begun?: string; id?: string } = {}) {
  const { begun, ...rest } = more, v = kind === 'notes' ? value(title) : kind === 'people' ? { title, email: 'tom@reyes.example', phone: '', organisation: '', details: '', links: [] } : { title, description: 'By the station', start: Date.UTC(2026, 11, 3, 9), end: Date.UTC(2026, 11, 3, 10), allDay: false, timezone: 'Europe/London', links: [] };
  return { id: hex(), kind: `organise-${kind}`, version: 1, value: v, deleted: false, revision: begun ? 2 : 1, updatedAt: 1, state: 'queued', error: '', journalStamp: hex(), operation: begun ? { operationId: hex(), version: 1, value: { ...v, title: begun }, deleted: false, revision: 1 } : null, ...rest };
}
export const reminder = (title: string, more: Any = {}) => { const id = hex(); return { id, kind: 'action', type: 'create', body: { title, notes: '', dueAt: null, notify: false }, operationId: id, actionId: null, version: null, createdAt: 1, state: 'queued', error: '', ...more }; };
export const file = (name: string, words: string, more: Any = {}) => { const id = hex(); return { id, kind: 'upload', name, mime: 'text/plain', file: new Blob([words], { type: 'text/plain' }), folderId: null, operationId: id, replacement: null, ...more }; };
export const half = (title: string, more: Any = {}) => { const recordId = hex(); return { id: `form:${recordId}`, recordId, kind: 'organise-form-notes', value: value(title), version: 0, updatedAt: 5, ...more }; };
export const caught = (text: string, mode: 'note' | 'reminder') => ({ id: 'quick-capture', kind: 'capture', mode, text, recordId: hex(), updatedAt: 7 });
export const letter = (id: string, owner: string, c: Any = {}) => ({ id, at: Date.UTC(2026, 2, 3, 9), edit: false, owner, c: { mode: 'new', from: 'maya@lind.example', to: [{ name: 'Tom', email: 'tom@reyes.example' }], cc: [], bcc: [], subject: 'Lunch', text: 'On Friday?', quote: null, composeId: `c-${id}`, attachments: [], ...c } });
export const posted = (w: World, r: object) => w.put('mail-outbox', 'outbox', r, undefined, { keyPath: ['owner', 'id'], index: 'owner' });
