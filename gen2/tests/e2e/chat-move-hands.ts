// The app, with both Chats within a test's reach: `chats`, the way in that every screen has (the older one's own client while chats are there); `talk`, Chat as it lives here;
// `moved`, how each device has got on; and `olderWay`, somebody who still has the older Chat open somewhere, saying things there as its own client would. It never ships.
import './hands.ts'; import * as chats from '../../app/src/chat.ts'; import * as talk from '../../app/src/chat/index.ts'; import { home } from '../../app/src/chat/home.ts'; import { brought } from '../../app/src/chat/bring.ts'; import { notSent } from '../../app/src/chat/back.ts';
import { gen1, mineOf } from '@inflite/crypto'; import { open, openGroup, openPhoto, pair, seal, sealGroup, sealPhoto } from '@inflite/crypto/chat-gen1.ts';

interface Jwk { kty: string; crv: string; x: string; y: string } interface Person { id: string; name: string; handle: string; pub: Jwk }
interface Now { me: Person; friends: (Person & { unread: number })[]; groups: { id: string; name: string; members: Person[]; unread: number }[]; blocked: { handle: string }[] }
interface OldMsg { id: string; from: string; ct?: string; body?: string; key?: string; sentAt: number; deliverAt: number; waiting: boolean; scheduled?: boolean; flying: boolean; photo: number; once?: boolean }
const at = async <T>(path: string, init: RequestInit = {}): Promise<T> => { const r = await fetch(`/api/pigeon/${path}`, init); if (!r.ok) throw new Error(`${path}: ${r.status} ${(await r.text()).slice(0, 200)}`); return await r.json() as T; };
const put = (path: string, body: object, method = 'POST') => at<unknown>(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const sync = () => at<Now>('sync?quiet=1'), key = async () => (await mineOf((await hands.session.account()).chat)).pair.privateKey, jwk = ({ kty, crv, x, y }: Jwk) => ({ kty, crv, x, y }) as Parameters<typeof pair>[1];
const place = async (name: string) => { const now = await sync(), friend = now.friends.find((f) => f.name.split(' ')[0] === name), group = now.groups.find((g) => g.name === name); if (!friend && !group) throw new Error(`nobody and no group there called ${name}`); return { me: now.me.id, friend, group, mine: await key() }; };
/** What's said to somebody, or to a group, by its name. */
async function sealed(to: string, id: string, what: object, type: 'msg' | 'react') {
  const { me, friend, group, mine } = await place(to); if (friend) return { to: friend.id, ct: await seal(await pair(mine, jwk(friend.pub)), { type, id, from: me, to: friend.id }, what) };
  const { body, key: k, h } = await sealGroup({ type, id, from: me, group: group!.id }, what); return { group: group!.id, body, keys: Object.fromEntries(await Promise.all(group!.members.map(async (m) => [m.id, await seal(await pair(mine, jwk(m.pub)), { type: 'wrap', id, from: me, to: m.id }, { k, h })]))) };
}
interface More { file?: string; once?: boolean; landAt?: number; re?: { id: string; from: string; t: string } }
/** What a browser keeps of the older Chat: made here as its own client would have made it, had it ever been used in this one. */
const kept = async (name: string, to: (was: unknown) => unknown): Promise<void> => {
  const db = await new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('inflight', 1); r.onupgradeneeded = () => { r.result.createObjectStore('kv'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  await new Promise<void>((ok, no) => { const t = db.transaction('kv', 'readwrite'), s = t.objectStore('kv'), r = s.get(name); r.onsuccess = () => { s.put(to(r.result), name); }; t.oncomplete = () => ok(); t.onabort = () => no(t.error); }); db.close();
};
const olderWay = {
  sync, put,
  /** Written while it couldn't be sent, so that it's still waiting in this browser. `gone`: it had got there after all, as this one, and the answer was lost. */
  async unsent(to: string, t: string, gone?: string): Promise<string> {
    const id = gone ?? crypto.randomUUID(), meta = { id, ...await sealed(to, id, { t }, 'msg'), instant: true }, group = 'group' in meta; await kept(`outbox:${(await sync()).me.id}`, (was) => [...(was as object[] | undefined ?? []), { id, to: group ? meta.group : meta.to, path: group ? 'group-messages' : 'messages', meta, at: Date.now() }]); return id;
  },
  /** Begun, and not sent. */
  async begun(to: string, t: string): Promise<void> {
    const { me, friend, group, mine } = await place(to), own = (await mineOf((await hands.session.account()).chat)).key; await seal(await pair(mine, gen1.toJwk(own)), { type: 'draft', id: 'drafts', from: me, to: me }, { d: [[(friend ?? group)!.id, t]] }).then((ct) => kept(`drafts:${me}`, () => ct));
  },
  /** The names of what this browser still has of it. */
  async has(): Promise<string[]> { let all: string[] = []; for (const n of ['outbox', 'drafts']) { const { me } = await sync(); await kept(`${n}:${me.id}`, (was) => { if (Array.isArray(was) ? was.length : was) all = [...all, n]; return was; }); } return all; },
  async say(to: string, t: string, o: More = {}): Promise<string> {
    const id = crypto.randomUUID(), f = o.file === undefined ? null : await sealPhoto(id, new TextEncoder().encode(o.file)), meta = { id, ...await sealed(to, id, { t, ...(o.re ? { q: o.re } : {}), ...(f ? { p: { k: f.k, iv: f.iv, w: 0, h: 0, f: { n: 'words.txt', m: 'text/plain', s: o.file!.length } } } : {}) }, 'msg'), instant: true, ...(o.landAt ? { landAt: o.landAt } : {}) }, path = 'group' in meta ? 'group-messages' : 'messages';
    if (!f) await put(path, meta); else { const b = new FormData(); b.append('meta', JSON.stringify({ ...meta, once: !!o.once })); b.append('photo', new Blob([f.data as Uint8Array<ArrayBuffer>]), 'photo.bin'); await at(path, { method: 'POST', body: b }); } return id;
  },
  async mark(to: string, msg: string, r: string) { const id = crypto.randomUUID(); await put('react', { id, msg, ...await sealed(to, id, { r, m: msg }, 'react') }); }, unmark: (msg: string) => put('react', { msg }, 'DELETE'),
  /** What's there of a chat, opened: what's still to go of this person's own is in it too. */
  async all(to: string): Promise<{ id: string; mine: boolean; t: string; at: number; goes: number; waits: boolean; file: boolean; once: boolean; name?: string; bytes?: string }[]> {
    const { me, friend, group, mine } = await place(to), { messages } = await at<{ messages: OldMsg[] }>(friend ? `messages?with=${friend.id}&quiet=1` : `group-messages?id=${group!.id}&quiet=1`);
    return Promise.all(messages.map(async (m) => {
      let what: { t: string; p?: { k: string; iv: string; f?: { n: string } } } = { t: '(it doesn’t open)' };
      try { if (friend) { if (m.ct) what = await open(await pair(mine, jwk(friend.pub)), { type: 'msg', id: m.id, from: m.from, to: m.from === me ? friend.id : me }, m.ct); } else if (m.body && m.key) what = await openGroup(await pair(mine, jwk(group!.members.find((x) => x.id === m.from)!.pub)), { type: 'msg', id: m.id, from: m.from, group: group!.id, to: me }, m.key, m.body); } catch { /* it says so */ }
      const seen = what.p && m.photo === 1 && !m.once ? await fetch(`/api/pigeon/${friend ? 'photo' : 'group-photo'}/${m.id}`) : null, bytes = seen?.ok ? await openPhoto(m.id, what.p!, new Uint8Array(await seen.arrayBuffer())).then((b) => new TextDecoder().decode(b), () => '(it doesn’t open)') : undefined;
      return { id: m.id, mine: m.from === me, t: what.t, at: m.sentAt, goes: m.deliverAt, waits: m.waiting, file: !!m.photo, once: !!m.photo && m.once !== false, ...(what.p?.f ? { name: what.p.f.n } : {}), ...(bytes === undefined ? {} : { bytes }) };
    }));
  },
};
const moved = { home, brought, notSent, keyThere: (j: Jwk) => gen1.fromJwk(j) };
declare global { var chats: typeof import('../../app/src/chat.ts'); var talk: typeof import('../../app/src/chat/index.ts'); var moved: { home: typeof home; brought: typeof brought; notSent: typeof notSent; keyThere(j: Jwk): string }; var olderWay: OlderWay }
export type OlderWay = typeof olderWay;
Object.assign(globalThis, { chats, talk, moved, olderWay });
