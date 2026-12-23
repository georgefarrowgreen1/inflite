// What the tests of Chat's client share: the real service, with nobody's words in it but sealed ones, and devices that follow it as the app does. The parts are put together
// here as chat/index.ts puts them, but for the browser's own: a clock, a connection that can be cut, and what tells a page that something's new.
// (Invented people, all of them.)
import { signal } from '@preact/signals';
import type { LiveNote, RouteName, Said } from '@inflite/contract'; import { CallFailed, type Call } from '@inflite/client'; import { listHash, mineOf, sealSaid, type InIt, type Mine } from '@inflite/crypto'; import { newId } from '@inflite/server';
import { chat } from '../../services/chat/test/people.ts'; import { as } from '../../services/chat/test/fakes.ts'; import { befriend } from '../../services/chat/src/store.ts';
import { chatHere } from '../src/chat/here.ts'; import { groups } from '../src/chat/groups.ts'; import { keeping } from '../src/chat/kept.ts'; import { opener } from '../src/chat/open.ts'; import { sender } from '../src/chat/send.ts'; import { memoryChats, type ChatDb, type Write } from '../src/chat/store.ts'; import { trust, type Keys } from '../src/chat/trust.ts'; import { wire } from '../src/chat/wire.ts';
import type { Body, Put } from '../src/chat/index.ts';

export const MAYA = 'acc_maya', TOM = 'acc_tom', ADA = 'acc_ada', NAN = 'acc_nan', nap = (ms = 0) => new Promise<void>((ok) => { setTimeout(ok, ms); });
export const newKey = async (): Promise<Mine> => mineOf(await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair);
/** Until it's so. It says what it was waiting for when it never is. */
export async function until(is: () => unknown, what = 'it', ms = 8000): Promise<void> { for (const end = Date.now() + ms; ;) { if (await is()) return; if (Date.now() > end) throw new Error(`waited for ${what}`); await nap(3); } }
/** One at a time by name, as a browser's locks are, for every tab of one device. */
export function locks() { const last = new Map<string, Promise<unknown>>(); return <T>(name: string, go: () => Promise<T>): Promise<T> => { const mine = (last.get(name) ?? Promise.resolve()).then(go, go); last.set(name, mine.catch(() => {})); return mine; }; }

export type World = Awaited<ReturnType<typeof world>>;
export async function world(people = [MAYA, TOM, ADA]) {
  const c = await chat({ people: [] }), keys = new Map<string, Mine[]>(), pages = new Set<{ account: string; hear(n: LiveNote): void }>(), gen1 = new Map<string, string>();
  const told = (all: { space: string; kind: string }[] | undefined) => { for (const t of all ?? []) if (t.kind === 'chat') for (const p of [...pages]) if (p.account === t.space) queueMicrotask(() => p.hear({ t: 'changed', kind: 'chat' } as LiveNote)); };
  /** As the front door says who somebody is: with their key as it is now. */
  const enter = async (account: string, key?: Mine | null) => { if (key) keys.set(account, [key, ...keys.get(account) ?? []]); await c.ok(c.system(account), 'chat.enter', { body: { name: account.slice(4).replace(/^./, (x) => x.toUpperCase()), handle: account.slice(4), key: key === null ? null : keys.get(account)![0]!.key, ...(gen1.has(account) ? { gen1: gen1.get(account)! } : {}) } });  told(c.touched.map((space) => ({ space, kind: 'chat' }))); };
  for (const a of people) await enter(a, await newKey());
  return {
    ...c, enter, keys, gen1, pages, told, pair: async (a: string, b: string) => (await befriend(c.DB, a, b, Date.now()))!, mine: (a: string) => keys.get(a)![0]!,
    /** a list, sealed by whoever: what somebody's program could send, whatever this one would */
    join: async (by: Mine, chat_: string, n: number, all: InIt[], to: InIt[] = all, more: { add?: string[]; out?: string[] } = {}, id = newId('msg')) => ({ id, n, ...await sealSaid(by, { kind: 'join', chat: chat_, id, n }, { v: 1, n, ...more, all }, Object.fromEntries(to.map((p) => [p.account, p.key]))) }),
    row: (chat_: string) => c.DB.prepare('SELECT * FROM chats WHERE id = ?1').bind(chat_).first<{ list: number }>(),
  };
}

/** What a device has when it's put away: another tab of it shares all this. */
export interface Disk { db: ChatDb; lock: ReturnType<typeof locks> }
interface Set_ { disk?: Disk; /** starts with no connection */ off?: true; /** nobody tells it of anything: it hears when it asks */ deaf?: true; pause?: (ms: number) => Promise<unknown>; now?: () => number }
/** Everything a browser gives Chat, in the test's own hands. */
function browser(w: World, account: string, o: Set_) {
  const disk = o.disk ?? { db: memoryChats(), lock: locks() }, { db, lock } = disk, online = signal(!o.off), seen = signal(true), hears = new Set<(n: LiveNote) => void>(), asked: string[] = []; let over = false;
  /** Stands in the way of a route: before it's asked (and it may refuse), or after, when the answer's lost. */
  const way: { before?: (n: RouteName, ask: Record<string, never>) => unknown; after?: (n: RouteName, ask: Record<string, never>) => unknown } = {};
  const call = (async (n: RouteName, ask: Record<string, never> = {}) => {
    if (!online.peek() || over) throw new CallFailed('offline'); await way.before?.(n, ask); if (!online.peek() || over) throw new CallFailed('offline'); asked.push(n);
    const raw = n === 'chat.file.put' || n === 'chat.picture' ? await new Response(ask.body as unknown as BodyInit).arrayBuffer() : null;
    if (n === 'chat.file.get' || n === 'chat.file.once') { const r = await w.t.raw(as(account), n, structuredClone(ask) as never); if (!r.ok) { const e = (await r.json() as { error: { code: never; message: string } }).error; throw new CallFailed(e.code, e.message, e as never); } await way.after?.(n, ask); return r; }
    if (raw) { const r = await w.t.raw(as(account), n, { params: ask.params, query: ask.query, raw, headers: { 'content-length': String(raw.byteLength) } } as never), b = await r.json() as { ok?: boolean; error?: { code: never; message: string }; body?: unknown }; if (b.error || !r.ok) throw new CallFailed(b.error?.code ?? 'broken', b.error?.message, b.error as never); await way.after?.(n, ask); return b.body ?? b; }
    const r = await w.t.call(as(account), n, structuredClone(ask)); if (r.ok) w.told(r.touched as never); await way.after?.(n, ask); if (!online.peek() || over) throw new CallFailed('offline');
    if (!r.ok) throw new CallFailed(r.error.code as never, r.error.message, r.error as never); return structuredClone(r.body);
  }) as unknown as Call;
  const page = { account, hear: (n: LiveNote) => { if (!over && online.peek()) for (const f of hears) f(n); } }; if (!o.deaf) w.pages.add(page);
  const pause = o.pause ?? ((ms: number) => new Promise((ok) => { setTimeout(ok, Math.min(ms, 40)); })), me = async () => w.keys.get(account)!, now = o.now ?? Date.now;
  return { db, lock, disk, online, seen, hears, asked, way, call, page, pause, me, now, live: (f: (n: LiveNote) => void) => { hears.add(f); return () => { hears.delete(f); }; }, end() { over = true; w.pages.delete(page); } };
}
/** All of it, as the app has it: here.ts, with the browser's own from the test. */
export type Phone = Awaited<ReturnType<typeof phone>>;
export async function phone(w: World, account: string, o: Set_ & { /** its keys, when they aren't what the account's are now */ keys?: () => Mine[]; renew?: () => Promise<unknown> } = {}) {
  const b = browser(w, account, o), { db, lock, call, online, seen, pause, now } = b, h = chatHere({ db, account, call, lock, me: async () => o.keys?.() ?? w.keys.get(account)!, ...(o.renew ? { renew: o.renew } : {}), homeIs() {}, live: b.live, missed: () => () => {}, online, seen, sparing: () => true, face: () => undefined, now, pause, draw: async (blob) => ({ blob, w: 4, h: 3 }) });
  await h.start; if (!o.off) { await h.wire.look(); await h.groups.settled(); }
  const d = { ...b, h, account, key: () => w.mine(account).key, async look() { await h.wire.look(); await h.groups.settled(); }, gone: () => until(async () => !(await db.all('out')).length, `${account}'s to go`),
    /** what's in a chat, as it's shown */ async words(chat_: string) { const all = await db.page(chat_, { most: Infinity }), is = await h.shown.words(all.filter((s) => !s.note && !s.back)); return all.map((s) => { if (s.note) return `(${s.note.is})`; if (s.back) return '(back)'; const x = is.get(s.id); return x && 'body' in x ? x.body.t ?? '(no words)' : `(${x?.not})`; }); },
    said: async (chat_: string, t: string) => { for (const s of await db.page(chat_, { most: Infinity })) { const x = (await h.shown.words([s])).get(s.id); if (x && 'body' in x && x.body.t === t) return s.id; } throw new Error(`nobody said ${t}`); },
    stop() { b.end(); h.stop(); },
  }; return d;
}
export type Device = Awaited<ReturnType<typeof device>>;
export async function device(w: World, account: string, o: Set_ = {}) {
  const b = browser(w, account, o), { db, lock, disk, online, seen, asked, way, call, page, pause, me, now } = b;
  // (what the photo's own part does, media.ts, as far as sending goes)
  const media = {
    ready: async (chat_: string, p: Put) => { const { sealFile } = await import('@inflite/crypto'), id = `cfl_${newId('msg').slice(4)}`, { k, data } = await sealFile(chat_, id, new Uint8Array(await p.file.arrayBuffer())); await db.write([{ in: 'files', put: { id, chat: chat_, data: data.buffer as ArrayBuffer, size: data.length, used: Infinity, out: true } }]); return { sent: { id, k, kind: p.kind, name: p.name, mime: p.file.type || 'image/jpeg', size: p.file.size, ...(p.once ? { once: true as const } : {}) }, out: { id, size: data.length, ...(p.once ? { once: true as const } : {}) } }; },
    up: async (files: { id: string }[]) => (await Promise.all(files.map((f) => db.get('files', f.id)))).flatMap((f): Write[] => f ? [{ in: 'files', put: { ...f, out: undefined, used: now() } }] : []), drop: async (ids: string[]) => { await db.write(ids.map((id): Write => ({ in: 'files', drop: id }))); }, knows: () => {},
    file: async (s: Pick<Said, 'id' | 'chat' | 'form'>, f: { id: string; k: string; mime: string; name?: string }) => { const { openFile } = await import('@inflite/crypto'), d = (await db.get('files', f.id))?.data ?? new Uint8Array(await (await w.t.raw(as(account), 'chat.file.get', { params: { id: s.chat, file: f.id } })).arrayBuffer()); return new File([await openFile(s.chat, f.id, f.k, new Uint8Array(d as ArrayBuffer)) as BlobPart], f.name ?? 'photo.jpg', { type: f.mime }); },
  };
  const theWire = wire({ db, account, call, lock, homeIs() {}, live: b.live, missed: () => () => {}, online, seen, sparing: () => true, pause, now });
  const kept = keeping({ db, call, lock, me, together: (a, b) => trust.merged(a as Keys, b as Keys), look: theWire.look, files: media as never, online, seen, pause, now });
  let tell = () => {}; const g = groups({ db, account, me, kept, look: theWire.look, older: theWire.older, online, told: () => tell() }), open = opener({ db, account, me, groups: g }), send = sender({ db, account, call, lock, me, groups: g, open, look: theWire.look, older: theWire.older, media, online, pause, now }); tell = send.told;
  await g.start(); await send.start();
  const d = {
    account, db, disk, call, asked, way, online, seen, wire: theWire, kept, groups: g, open, send, media, page,
    /** everything there is to know, known */ async look() { await theWire.look(); await g.settled(); },
    key: () => w.mine(account).key, in: (): InIt => ({ account, key: w.mine(account).key }),
    /** What's been said in a chat, as this device shows it. */
    async words(chat_: string): Promise<string[]> { return Promise.all((await db.page(chat_, { most: Infinity })).filter((s) => !s.note).map(async (s) => { if (s.back) return '(back)'; const x = await open.said(s); return 'body' in x ? x.body.t ?? '(no words)' : `(${x.not})`; })); },
    say: (chat_: string, t: string, files?: Put[]) => send.say(chat_, { t, ...(files ? { files } : {}) }), body: async (id: string): Promise<Body | null> => { const s = await db.said(id), x = s && await open.said(s); return x && 'body' in x ? x.body : null; },
    /** Nothing's left to go, or it's all stopped. */ gone: () => until(async () => !(await db.all('out')).length, `${account}'s to go`), left: () => db.all('out'),
    stop() { b.end(); send.stop(); g.stop(); kept.stop(); theWire.stop(); },
  };
  if (!o.off) await d.look(); return d;
}
export const hashOf = (chat_: string, n: number, all: InIt[]) => listHash(chat_, n, all.map((p) => p.key));
