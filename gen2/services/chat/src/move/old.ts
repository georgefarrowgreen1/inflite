// The older Chat, asked as the person themselves for the few things that are brought from it. Nothing here opens a photo that's to be
// seen once, or marks anything as seen: it's always asked quietly. What it answers is looked at before any of it is believed, and
// comes out the same for two people as for a group.
import { Refused, type Actor } from '@inflite/contract';
import { b64u, gen1Fetch, gen1Json, unb64u, type Gen1Env } from '@inflite/server';

export const connected = (env: Gen1Env) => !!env.GEN1;
/** It answered, and not as its own code says it would: nothing more is taken from it until someone's looked. */
export class Odd extends Error { constructor(what: string) { super(what); this.name = 'Odd'; } }

export interface OldPerson { id: string; name: string | null; handle: string | null; key: string | null }
interface Fades { days: 1 | 7 | 30; by: string | null }
/** `mark` is anything about it that changes when something's been said or read there. */
export interface OldChat { kind: 'pair' | 'group'; id: string; mark: string; fades: Fades | null; name: string | null; made: number; quiet: boolean; people: (OldPerson & { by: string | null })[] }
export interface OldSync { now: number; me: OldPerson & { receipts: boolean; about: boolean; typing: boolean }; friends: OldPerson[]; asking: OldPerson[]; asked: OldPerson[]; blocked: OldPerson[]; chats: OldChat[] }
/** `air`: on its way, or booked for later. `lost`: it never arrived, or was called back. `read`: when whoever it was to read it, where that's said. */
export interface OldSaid { id: string; from: string; sent: number; landed: number; air: boolean; lost: boolean; body: string | null; box: string; fade: 1 | 7 | 30 | null; file: 'none' | 'there' | 'once' | 'gone'; size: number; read: number | null; got: boolean; to: { id: string; read: number | null; got: boolean }[] }
export interface OldMark { id: string; msg: string; from: string; at: number; body: string | null; box: string }
export interface OldEvent { at: number; kind: string; by: OldPerson; who: OldPerson | null; name: string | null }
export interface OldTalk { now: number; said: OldSaid[]; marks: OldMark[]; events: OldEvent[] }

/** As many as it gives of one chat, the newest. */
export const HELD_AT = 300;
type Loose = Record<string, unknown>;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, DAYS = 864e5;
export const isOldId = (v: unknown): v is string => typeof v === 'string' && ID.test(v);
const odd = (what: string): never => { throw new Odd(what); };
const all = (v: unknown, what: string): Loose[] => Array.isArray(v) && v.every((x) => x && typeof x === 'object') ? v as Loose[] : odd(what);
const id = (v: unknown, what: string) => isOldId(v) ? v : odd(what), time = (v: unknown, what: string) => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : odd(what);
const maybe = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : null, words = (v: unknown) => typeof v === 'string' && v ? v : null;
const letters = (v: unknown, what: string) => v === null || v === undefined || v === '' ? null : typeof v === 'string' && v.length <= 200_000 ? v : odd(what);
/** Its way of writing a public key, as this one's: 65 bytes. Null: it has none, or not one that could be. */
export function keyOf(pub: unknown): string | null {
  const { x, y } = (pub ?? {}) as { x?: unknown; y?: unknown }; if (typeof x !== 'string' || typeof y !== 'string') return null;
  try { const a = unb64u(x), b = unb64u(y); if (a.length !== 32 || b.length !== 32) return null; const raw = new Uint8Array(65); raw[0] = 4; raw.set(a, 1); raw.set(b, 33); return b64u(raw); } catch { return null; }
}
const person = (p: Loose): OldPerson => ({ id: id(p.id, 'someone without an id'), name: words(p.name), handle: words(p.handle), key: keyOf(p.pub) });
const daysOf = (ms: unknown) => { const n = Number(ms) / DAYS; return n === 1 || n === 7 || n === 30 ? n : null; };
const fades = (v: unknown): Fades | null => { const { ms, by } = (v ?? {}) as Loose, days = daysOf(ms); return days ? { days, by: isOldId(by) ? by : null } : null; };
const markOf = (p: Loose, more: unknown[] = []) => { const l = (p.last ?? {}) as Loose, f = Array.isArray(l.flock) ? (l.flock as Loose[]).map((x) => [x.readAt, x.delivered]) : null; return JSON.stringify([l.id, l.flying, l.lost, l.photo, l.readAt, l.delivered, f, p.unread, fades(p.vanish), ...more]); };

const path = (at: string, q: Record<string, string> = {}) => `/api/pigeon/${at}?${new URLSearchParams({ ...q, quiet: '1' })}`;
const ask = async (env: Gen1Env, actor: Actor, at: string, q?: Record<string, string>): Promise<Loose> => { const r = await gen1Json<Loose>(env, actor, 'chat', path(at, q)); return r && typeof r === 'object' && !Array.isArray(r) ? r : odd(`${at} wasn’t an object`); };

/** Everyone they know there, and each chat, without what was said. */
export async function sync(env: Gen1Env, actor: Actor): Promise<OldSync> {
  const r = await ask(env, actor, 'sync'), me = r.me && typeof r.me === 'object' ? r.me as Loose : odd('nobody was signed in'), friends = all(r.friends, 'friends');
  return {
    now: time(r.now, 'no time'), me: { ...person(me), receipts: me.receipts !== false, about: me.showOnline !== false, typing: me.showTyping !== false }, friends: friends.map(person), asking: all(r.incoming, 'who’s asking').map(person), asked: all(r.outgoing, 'who’s been asked').map(person), blocked: all(r.blocked, 'who’s blocked').map(person),
    chats: [...friends.map((f): OldChat => ({ kind: 'pair', id: id(f.id, 'a friend'), mark: markOf(f), fades: fades(f.vanish), name: null, made: 0, quiet: false, people: [] })),
      ...all(r.groups, 'groups').map((g): OldChat => { const people = all(g.members, 'a group’s people').map((m) => ({ ...person(m), by: isOldId(m.addedBy) ? m.addedBy : null })); return { kind: 'group', id: id(g.id, 'a group'), mark: markOf(g, [g.name, !!g.muted, people.map((p) => p.id)]), fades: fades(g.vanish), name: words(g.name), made: time(g.createdAt, 'when a group was made'), quiet: !!g.muted, people }; })],
  };
}

/** What was said in one chat: the newest three hundred, with the marks on them. In a group, who came and went too. */
export async function talk(env: Gen1Env, actor: Actor, me: string, chat: Pick<OldChat, 'kind' | 'id'>): Promise<OldTalk> {
  const group = chat.kind === 'group', r = await ask(env, actor, group ? 'group-messages' : 'messages', group ? { id: chat.id } : { with: chat.id });
  const read = (m: Loose): OldSaid => {
    const from = id(m.from, 'who said something'), mine = from === me, sent = time(m.sentAt, 'when something was said'), photo = Number(m.photo ?? 0);
    if (!group && !(mine && m.to === chat.id || from === chat.id && m.to === me)) odd('something from another chat'); if (group && m.gid !== chat.id) odd('something from another group');
    // (one called back on its way to some of a group still has its words for the others, and none for anyone once it has them all)
    const air = !!m.flying || !!m.waiting, body = letters(group ? m.body : m.ct, 'what was said'), flock = Array.isArray(m.flock) ? (m.flock as Loose[]).filter((x) => isOldId(x.to)).map((x) => ({ id: x.to as string, read: maybe(x.readAt), got: !!x.delivered || !!maybe(x.readAt) })) : [];
    return {
      id: id(m.id, 'something said without an id'), from, sent, landed: Math.max(sent, maybe(m.deliverAt) ?? sent), air, lost: !!m.lost || !air && body === null, body, box: (group ? letters(m.key, 'a key') : null) ?? '', fade: daysOf(m.vanish),
      file: !photo ? 'none' : m.once !== false ? 'once' : photo === 1 ? 'there' : 'gone', size: maybe(m.photoSize) ?? 0, read: maybe(m.readAt), got: !!m.delivered || !!maybe(m.readAt), to: group ? mine ? flock : [] : mine ? [{ id: chat.id, read: maybe(m.readAt), got: !!m.delivered || !!maybe(m.readAt) }] : [],
    };
  };
  return {
    now: time(r.now, 'no time'),
    // (a letter for someone else that rested with this person on its way isn't part of what they've said to each other)
    said: all(r.messages, 'what was said').filter((m) => !m.stopover).map(read),
    marks: all(r.reacts ?? [], 'the marks').map((k) => ({ id: id(k.id, 'a mark without an id'), msg: id(k.msg, 'what a mark is on'), from: id(k.from, 'whose mark it is'), at: time(k.sentAt, 'when a mark was made'), body: k.flying && k.from !== me ? null : letters(group ? k.body : k.ct, 'a mark'), box: (group ? letters(k.key, 'a mark’s key') : null) ?? '' })),
    events: !group ? [] : all(r.events ?? [], 'who came and went').map((e) => { const by = (e.by ?? {}) as Loose, who = e.who as Loose | undefined; return { at: time(e.at, 'when someone came or went'), kind: String(e.kind), by: person(by), who: who ? person(who) : null, name: words(e.name) }; }),
  };
}

/** A photo, a file or a recording, sealed as it is there. Null: it's gone. Only ever for one that isn't to be seen once: asking for one of those opens it. */
export async function photo(env: Gen1Env, actor: Actor, chat: Pick<OldChat, 'kind'>, m: Pick<OldSaid, 'id' | 'file' | 'size'>): Promise<Uint8Array<ArrayBuffer> | null> {
  if (m.file !== 'there') return null;
  const r = await gen1Fetch(env, actor, 'chat', `/api/pigeon/${chat.kind === 'group' ? 'group-photo' : 'photo'}/${m.id}`, { headers: { accept: 'application/octet-stream' } }, 25_000);
  if (r.ok) { const b = new Uint8Array(await r.arrayBuffer().catch(() => { throw new Refused('source_down'); })); if (!b.length || m.size && b.length !== m.size) throw new Refused('source_down'); return b; }
  await r.body?.cancel(); if (r.status === 401) throw new Refused('source_signed_out'); if (r.status === 429) throw new Refused('slow_down', undefined, { retry: 60 });
  if (r.status === 404 || r.status === 410 || r.status === 403) return null; throw new Refused('source_down');
}

/** What someone did here, done there as them. Someone who's gone from there needs nothing more done about them. */
export async function tell(env: Gen1Env, actor: Actor, what: 'block' | 'unblock' | 'end', who: string): Promise<void> {
  const [method, at] = ({ block: ['POST', 'block'], unblock: ['DELETE', 'block'], end: ['DELETE', 'friends'] } as const)[what];
  try { await gen1Json(env, actor, 'chat', `/api/pigeon/${at}`, { method, body: JSON.stringify({ id: who }) }); } catch (e) { if (!(e instanceof Refused && e.code === 'not_found')) throw e; }
}
