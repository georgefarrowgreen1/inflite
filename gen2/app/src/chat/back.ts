// Everyone's gone back to the older Chat, and what this person said here since is put back there, from their own device: only it can open what's to be sealed the older way, and nobody else
// may say it for them. The words go (as they were last changed), with the photos, recordings and files the older Chat can take, oldest first, each under the id it has here. So one that's
// been put back already, by this device or another, is known there and isn't said twice, and nor is it here if everyone comes back. What was to be said later is booked there, and only then
// taken away here.
//
// What can't go is said to be so, with its words to copy: something to be seen once, or over 8 MB; anything to people or a group the older Chat hasn't got, or somebody whose key there isn't
// the one this person trusts. This is the one file that seals the older way (tools/lint-walls.mjs).
import { signal, type ReadonlySignal } from '@preact/signals';
import { CallFailed, failed, type Call } from '@inflite/client';
import type { ChatRow, LaterRow, Said } from '@inflite/contract';
import { gen1, type Mine } from '@inflite/crypto';
import { pair, seal, sealGroup, sealPhoto } from '@inflite/crypto/chat-gen1.ts';
import type { Body, Card, Sent } from './index.ts';
import type { Here } from './here.ts';
import { inShort } from './body.ts';
import { UUID, keptOf, keyOf, there, type Ask, type OldNow } from './bring.ts';
import type { Out, Write } from './store.ts';
import { isStale, sooner } from './days.ts';
import { GONE } from './words.ts';
import type { InIt } from './trust.ts';
import { dateName, dayAt, timeAt, weekdayName, zoneOr } from '../parts/words.ts';

/** Something that couldn't go back. `to`: the chat's name. `at`: when it was said, or was to be. `words`: to copy. `why`: a sentence. */
export interface NotSent { id: string; to: string; at: number; words: string; why: string }
const shown = signal<NotSent[]>([]);
export const notSent: ReadonlySignal<NotSent[]> = shown;

export interface BackDeps {
  /** put together to be read only */ here: Pick<Here, 'db' | 'wire' | 'media' | 'groups' | 'open' | 'shown'>; account: string; call: Call; /** one at a time, across tabs */ lock<T>(name: string, go: () => Promise<T>): Promise<T>; /** this person's Chat keys, the one in use first */ me(): Promise<Mine[]>;
  ask: Ask; /** chats are still in the older Chat */ still(): boolean; online: ReadonlySignal<boolean>; now?(): number; pause?(ms: number): Promise<unknown>; tell?(all: NotSent[]): void;
}
interface Kept { /** those that are back there */ done?: string[]; /** files that aren't, of those that are, and why, by the message's id and then the file's */ lost?: Record<string, Record<string, string>>; /** those they've seen can't be */ gone?: string[] }
/** Something said here, or still to be said. `due`: when. */
interface Item { id: string; chat: string; at: number; due?: number; said?: Said; out?: Extract<Out, { do: 'say' | 'later' }>; later?: LaterRow; edit?: Out }
/** Where it goes there. `to`: a friend's id, or everyone's in a group, with the key each is sealed to. */
interface Place { id: string; group: boolean; me: string; mine: Mine; to: Record<string, string>; /** the same people, as they are here */ who: InIt[]; /** how long after it's read what's said there goes, in ms */ fades?: number }
interface Part { id: string; t: string; q?: { id: string; from: string; t: string }; file?: Sent }
const AGAIN = 5000, SELDOM = 300e3, MINUTE = 60e3, DAY = 864e5, MONTH = 30 * DAY, /** as many bytes as it takes, sealed */ MOST = 8 * 1024 * 1024 - 16, TOO_BIG = 'It’s over 8 MB, which is the most the older Chat can send.', ONCE = 'It was to be seen once, so it can’t be sent again.';
/** An id there: ours without what it's of. (One that was made before they were alike has another made from it, the same each time.) */
export async function idThere(id: string): Promise<string> {
  const is = id.slice(id.indexOf('_') + 1); if (UUID.test(is)) return is; const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id))).slice(0, 16); b[6] = b[6]! & 15 | 64; b[8] = b[8]! & 63 | 128;
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}
/** It went wrong here, or its time went by, and they haven't said yet what's to be done with it. (Refused only because everyone had gone back, it's as good as waiting: services/chat's `notHere`.) */
const asks = (o: Out) => o.trouble?.why === 'no' && o.trouble.said !== 'Chats haven’t moved here yet.';
/** A card in words, as the older Chat has none of these. */
export function cardWords(c: Card, now = Date.now()): string {
  const zone = zoneOr(c.is === 'event' ? c.zone : null, new Intl.DateTimeFormat().resolvedOptions().timeZone), date = (day: string) => `${weekdayName(day)} ${dateName(day, dayAt(zone, now))}`, stamp = (at: string) => `${date(dayAt(zone, at))}, ${timeAt(zone, at)}`;
  const when = (at?: string, to?: string) => !at ? '' : !to ? stamp(at) : `${stamp(at)} to ${dayAt(zone, to) === dayAt(zone, at) ? timeAt(zone, to) : stamp(to)}`;
  const all = c.is === 'event' ? [c.title, c.allDay ? date(c.allDay) : when(c.starts, c.ends), c.place, c.notes] : c.is === 'times' ? [c.title, c.place, ...c.options.map((o) => `${o.id === c.settled ? 'Settled: ' : ''}${when(o.starts, o.ends)}`)] : c.is === 'note' ? [c.title, c.text, ...(c.list ?? []).map((l) => `${l.done ? '✓' : '·'} ${l.t}`)] : c.is === 'place' ? [c.name, c.address] : [c.title];
  return all.filter(Boolean).join('\n');
}
const called = (f: Sent) => f.name ?? inShort({ v: 1, files: [f] });
/** Its length says as little as it does when it's sent from there: spaces make it one of a few sizes. */
function evened(what: object): object { const n = new TextEncoder().encode(JSON.stringify({ ...what, z: '' })).length, to = [1024, 4096, 8192].find((x) => x >= n) ?? Math.ceil(n / 4096) * 4096; return { ...what, z: ' '.repeat(to - n) }; }
/** Forty letters, 0 to f, where there are 48 of 0 to 31. */
const wave = (peaks: number[]): string => Array.from({ length: 40 }, (_, i) => Math.max(0, Math.min(15, Math.round((peaks[Math.floor(i * peaks.length / 40)] ?? 0) * 15 / 31))).toString(16)).join('');

export type Backing = ReturnType<typeof backing>;
export function backing(d: BackDeps) {
  const { db, wire, media, groups, open } = d.here, now = d.now ?? Date.now, pause = d.pause ?? ((ms: number) => new Promise((ok) => { setTimeout(ok, ms); })); let over = false; const going = () => !over && d.still();
  let list: NotSent[] = []; const tell = (all: NotSent[]) => { list = all; if (!over) d.tell?.(all); };
  const kept = async () => (await db.get('meta', 'back'))?.v as Kept | undefined ?? {}, keep = async (to: Kept, w: Write[] = []) => db.write([{ in: 'meta', put: { k: 'back', v: { ...await kept(), ...to } } }, ...w]);
  const nameOf = (c: ChatRow | undefined) => !c ? 'A chat that’s gone' : c.kind === 'group' ? c.name ?? 'A group' : groups.person(c.people.find((p) => p.account !== d.account)?.account ?? '')?.name ?? 'Someone';

  /** Everything of theirs that was said here, oldest first, with what's still to be done to each. */
  async function all(): Promise<Item[]> {
    const out = await db.all('out'), off = new Set(out.flatMap((o) => o.do === 'back' || o.do === 'hide' || o.do === 'drop' ? [o.id] : [])), items: Item[] = [];
    for (const c of await db.all('chats')) {
      for (;;) { if (!going()) return []; try { if (await wire.older(c.id)) break; } catch (e) { if (failed(e).code !== 'not_found') throw e; break; } }
      for (const s of await db.page(c.id, { most: Infinity })) if (s.by === d.account && s.form !== 1 && !s.note && !s.back) items.push({ id: s.id, chat: c.id, at: Date.parse(s.at), said: s, ...((e) => e ? { edit: e } : {})(out.findLast((o) => o.id === s.id && o.do === 'edit' && !asks(o))) });
    }
    const has = new Set(items.map((x) => x.id)); for (const o of out) if ((o.do === 'say' || o.do === 'later') && !has.has(o.id) && !await db.said(o.id)) { has.add(o.id); items.push({ id: o.id, chat: o.chat, at: o.at, out: o, ...(o.do === 'later' ? { due: Date.parse(o.due) } : {}) }); }
    for (const l of await db.all('later')) if (!has.has(l.id)) items.push({ id: l.id, chat: l.chat, at: Date.parse(l.due), due: Date.parse(l.due), later: l }); else { const x = items.find((y) => y.id === l.id); if (x?.out) x.later = l; }
    return items.filter((x) => !off.has(x.id)).sort((a, b) => Number(!!a.due) - Number(!!b.due) || a.at - b.at);
  }
  const bodyOf = async (x: Item): Promise<Body | null> => { const w = x.edit ?? x.out; if (w) return await open.waiting(w) as Body | null; if (x.later) return open.later(x.later); const o = await open.said(x.said!); return 'body' in o ? o.body : null; };

  /** Where a chat is there, or why it can't be said in. */
  async function placeOf(chat: string, old: OldNow): Promise<Place | string> {
    const c = groups.row(chat), my = keyOf(old.me.pub), mine = (await d.me()).find((m) => m.key === my); if (!c) return 'The chat it’s in isn’t there any more.'; if (!mine) return 'The older Chat has a key for you that this device doesn’t. Open InFlite where your older messages open.';
    const group = c.kind === 'group', name = nameOf(c), whose = c.was ? old.groups.find((g) => g.id === c.was) : undefined; if (group && !c.was) return 'This group was made here, so the older Chat hasn’t got it.'; if (group && !whose) return 'You aren’t in this group in the older Chat.';
    const other = group ? undefined : c.people.find((p) => p.account !== d.account)?.account ?? '', them = other === undefined ? undefined : old.friends.find((f) => f.id === groups.person(other)?.gen1); if (!group && !them) return `You don’t chat with ${name} in the older Chat.`;
    const to = await groups.toward(chat); if ('why' in to) return to.why === 'no' ? to.said! : to.why === 'who' ? 'InFlite’s list of who’s here isn’t the group’s own, so nothing’s sent to it.' : to.said ? to.said : 'Someone’s key has changed, so nothing’s sent until you’ve checked it’s them.';
    // (only to a key this person trusts, whatever the older Chat says is theirs)
    const by = new Map(c.people.flatMap((p) => { const was = p.account === d.account ? old.me.id : groups.person(p.account)?.gen1; return was ? [[was, p.account] as const] : []; })), those = group ? whose!.members : [them!], keys: Record<string, string> = {}, who: InIt[] = [];
    for (const p of those) { const a = p.id === old.me.id ? d.account : by.get(p.id), key = a === d.account ? mine.key : a === undefined ? undefined : to.to[a]; if (!a || !key) return 'Someone’s in this group in the older Chat who isn’t in it here, so nothing’s sent to it.'; if (keyOf(p.pub) !== key) return 'Someone’s key in the older Chat isn’t the one you trust, so nothing’s sent until you’ve checked it’s them.'; keys[p.id] = key; who.push({ account: a, key }); }
    return { id: group ? c.was! : them!.id, group, me: old.me.id, mine, to: keys, who, fades: (whose ?? them)!.vanish?.ms };
  }

  /** It answered. Null: it's there, now or already. Otherwise why it won't have it. Throws when it's to be asked again. */
  async function post(p: Place, part: Part, bytes: { k: string; iv: string; data: Uint8Array } | null, due?: number): Promise<string | null> {
    const f = part.file, what = evened({ t: part.t, ...(part.q ? { q: part.q } : {}), ...(f && bytes ? f.kind === 'voice' ? { v: { k: bytes.k, iv: bytes.iv, m: f.mime, d: Math.round((f.secs ?? 0) * 1000), w: wave(f.peaks ?? []) } } : { p: { k: bytes.k, iv: bytes.iv, w: f.kind === 'photo' ? f.w ?? 0 : 0, h: f.kind === 'photo' ? f.h ?? 0 : 0, ...(f.kind !== 'photo' ? { f: { n: f.name ?? (f.kind === 'video' ? 'Video.mp4' : 'File'), m: f.mime, s: f.size } } : f.mime === 'image/gif' ? { m: f.mime } : {}) } } : {}) });
    const base = (key: string) => pair(p.mine.pair.privateKey, gen1.toJwk(key)), { id } = part; let meta: object;
    if (p.group) { const { body, key, h } = await sealGroup({ type: 'msg', id, from: p.me, group: p.id }, what); meta = { id, group: p.id, body, keys: Object.fromEntries(await Promise.all(Object.entries(p.to).map(async ([to, k]) => [to, await seal(await base(k), { type: 'wrap', id, from: p.me, to }, { k: key, h })]))), instant: true }; }
    else meta = { id, to: p.id, ct: await seal(await base(p.to[p.id]!), { type: 'msg', id, from: p.me, to: p.id }, what), instant: true, ...(due ? { landAt: due } : {}) };
    const path = p.group ? 'group-messages' : 'messages'; let body: BodyInit = JSON.stringify(meta); if (bytes) { body = new FormData(); body.append('meta', JSON.stringify({ ...meta, once: false })); body.append('photo', new Blob([bytes.data as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' }), 'photo.bin'); }
    if (!going()) throw new CallFailed('busy'); let r: Response; try { r = await d.ask(path, { method: 'POST', body, ...(bytes ? {} : { headers: { 'content-type': 'application/json' } }) }); } catch { throw new CallFailed('offline'); } if (r.ok) return null;
    const said = ((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? ''; if (r.status === 409) { if (/already sent/.test(said)) return null; throw new CallFailed('changed_elsewhere'); }
    if (r.status === 429) throw new CallFailed('slow_down', undefined, { retry: Number(r.headers.get('retry-after')) || 60 }); if (r.status === 401 || r.status === 408 || r.status >= 500) throw new CallFailed('source_down'); return r.status === 413 ? TOO_BIG : said ? `The older Chat wouldn’t have it: “${said}”` : 'The older Chat wouldn’t have it.';
  }
  /** What somebody answered is still there. (When it's gone, the words of it in their answer have too, as they have on the screen: words.ts) */ const quoted = async (id: string) => !!await db.said(id) || (await db.all('out')).some((o) => o.id === id);
  /** Puts one back, whatever of it can be. What can't, and why. */
  async function put(x: Item, place: Place | string): Promise<{ id: string; words: string; why: string }[]> {
    const body = await bodyOf(x); if (!body) return [{ id: x.id, words: '', why: 'It can’t be opened on this device.' }]; const words = [body.t, body.card && cardWords(body.card, now())].filter(Boolean).join('\n\n'), no = (why: string) => [{ id: x.id, words: words || inShort(body), why }]; if (typeof place === 'string') return no(place);
    if (x.out && isStale(x.out, now())) return no('You wrote this more than 30 days ago and it hadn’t gone, so it hasn’t been sent there either.'); if (x.out && asks(x.out)) return no('It hadn’t gone from here, so it hasn’t been sent there either.');
    const fade = sooner(x.said ? x.said.fade : groups.row(x.chat)?.fade); if (fade && !(place.fades && place.fades <= fade * DAY)) return no(`It was to go after it’s read, and in the older Chat it would stay${place.fades ? ' for longer' : ''}.`);
    // (whoever's joined, or come back, since it was said here never had it)
    if (place.group && x.said) for (const p of place.who) if (!await groups.was(x.chat, x.said.at, p)) return no('Someone who’s in this group now wasn’t when you said it, so it isn’t shown to them.');
    if (x.due) { if (place.group) return no('The older Chat can’t send something later to a group.'); if (x.due < now() + 5000) return no('Its time went by before it could go.'); if (x.due > now() + MONTH - MINUTE) return no('It’s for more than 30 days ahead, which is the most the older Chat can wait.'); }
    const who = body.re && (body.re.by === d.account ? place.me : groups.person(body.re.by)?.gen1), files: Sent[] = [], not: { id: string; words: string; why: string }[] = [], miss = (f: Sent, why: string) => { not.push({ id: `${x.id} ${f.id}`, words: called(f), why }); };
    for (const f of body.files ?? []) if (f.once) miss(f, ONCE); else if (f.size > MOST) miss(f, TOO_BIG); else files.push(f);
    if (x.due && not.length) return no(not[0]!.why);
    const send = async (part: Part): Promise<void> => {
      const f = part.file; let bytes: Awaited<ReturnType<typeof sealPhoto>> | null = null;
      if (f) {
        let file: File | null = null; try { file = await media.file({ id: x.said ? x.id : '', chat: x.chat, form: 2 }, f); } catch (e) { const c = failed(e); if (['offline', 'busy', 'slow_down', 'source_down', 'signed_out'].includes(c.code)) throw e; }
        if (!file || file.size > MOST) { miss(f, file ? TOO_BIG : 'It can’t be had any more.'); if (!part.t) return; } else bytes = await sealPhoto(part.id, new Uint8Array(await file.arrayBuffer()), f.kind === 'voice' ? 'voice' : 'photo');
      }
      const why = await post(place, part, bytes, x.due); if (why) not.push({ id: part.id === id ? x.id : `${x.id} ${f?.id}`, words: part.t || (f ? called(f) : ''), why });
    };
    // (there, a message has one file: the first goes with the words, and each of the others by itself, under its own id)
    const id = await idThere(x.id), [first, ...rest] = files; if (words || first) await send({ id, t: words, ...(body.re && who ? { q: { id: await idThere(body.re.id), from: who, t: await quoted(body.re.id) ? body.re.t : GONE } } : {}), ...(first ? { file: first } : {}) }); for (const f of rest) await send({ id: await idThere(f.id), t: '', file: f }); return not;
  }
  /** It's there, so nothing here is still to send it. (One that wasn't sent yet, with a file that can't go, stays as it was: that file's nowhere else.) */
  async function settled(x: Item, not: { id: string; why: string }[]): Promise<void> {
    if (x.later) { await d.call('chat.later.drop', { params: { id: x.chat, msg: x.id } }).catch((e) => { if (failed(e).code !== 'not_found' && failed(e).code !== 'cannot') throw e; }); }
    const { done = [], lost = {} } = await kept(), left = not.map((n) => [n.id.slice(x.id.length + 1), n.why] as const), rows = x.out && !left.length ? (await db.all('out')).filter((o) => o.id === x.id) : [], files = rows.flatMap((o) => 'files' in o ? o.files.map((f) => f.id) : []); await keep({ done: [...done, x.id], ...(left.length ? { lost: { ...lost, [x.id]: Object.fromEntries(left) } } : {}) }, [...rows.map((o): Write => ({ in: 'out', drop: o.turn })), ...(x.later ? [{ in: 'later', drop: x.id } satisfies Write] : [])]); if (files.length) await media.drop(files);
  }

  async function go(): Promise<void> {
    // (what's being written here is from before now: if everyone comes here again, what's being written there then is newer. bring.ts)
    const v = await keptOf(db); if (v.since !== undefined || !v.was) { const { since: _, ...rest } = v; await db.write([{ in: 'meta', put: { k: 'bring', v: { ...rest, was: Object.fromEntries((await db.all('kept')).flatMap((k) => k.name.startsWith('draft:') ? [[k.name.slice(6), k.version]] : [])) } } }]); }
    await wire.look(); await groups.settled(); if (!going()) return; const { done = [], lost = {} } = await kept(), been = new Set(done), every = await all(), items = every.filter((x) => !been.has(x.id)), not: NotSent[] = []; if (!going()) return;
    const say = async (x: Item, all: { id: string; words: string; why: string }[]) => { const { gone = [] } = await kept(); for (const n of all) if (!gone.includes(n.id)) not.push({ ...n, to: nameOf(groups.row(x.chat)), at: x.due ?? x.at }); if (going()) tell([...not]); };
    for (const x of every) if (been.has(x.id) && lost[x.id]) { const body = await bodyOf(x); await say(x, Object.entries(lost[x.id]!).map(([f, why]) => ({ id: `${x.id} ${f}`, words: ((is) => is ? called(is) : 'A file')(body?.files?.find((y) => y.id === f)), why }))); }
    if (!items.length) return tell(not); let old = await there<OldNow>(d.ask, 'sync?quiet=1'); if (!old) throw new CallFailed('source_down'); const places = new Map<string, Place | string>();
    for (const x of items) for (let tries = 0; ; tries++) {
      if (!going()) return; let place = places.get(x.chat); if (place === undefined) places.set(x.chat, place = await placeOf(x.chat, old!));
      try { const no = await put(x, place); if (!going()) return; await say(x, no); if (!no.some((n) => n.id === x.id)) await settled(x, no); break; }
      // (somebody's joined or left there since it was asked)
      catch (e) { if (failed(e).code !== 'changed_elsewhere' || tries > 3) throw e; places.clear(); old = await there<OldNow>(d.ask, 'sync?quiet=1') ?? old; }
    } tell(not);
  }
  let tries = 0, turn = 0, busy: Promise<void> | null = null;
  /** All that can go does. It has another go by itself when it couldn't be done. */
  const run = (): Promise<void> => busy ??= d.lock('inflite:chat:back', async () => {
    const mine = ++turn; try { await go(); tries = 0; } catch (e) { if (over) return; void pause(Math.max((failed(e).retry ?? 0) * 1000, Math.min(SELDOM, AGAIN * 2 ** tries++))).then(() => { if (mine === turn && !over && d.online.peek()) void run().catch(() => {}); }); throw e; }
  }).finally(() => { busy = null; });
  let on = d.online.peek(); const off = d.online.subscribe((is) => { if (is && !on) void run().catch(() => {}); on = is; });
  return { run, stop() { over = true; off(); }, get left() { return list; }, async letGo(id: string) { const { gone = [] } = await kept(); if (!gone.includes(id)) await keep({ gone: [...gone, id] }); tell(list.filter((x) => x.id !== id)); } };
}

/* ---- the one at work ---- */
let at: Backing | null = null;
/** Begins, for whoever's here now. Gives what stops it. (index.ts) */
export function begin(d: Omit<BackDeps, 'tell'>): () => void { const b = backing({ ...d, tell: (all) => { if (at === b) shown.value = all; } }); at = b; void b.run().catch(() => {}); return () => { b.stop(); if (at === b) { at = null; shown.value = []; } }; }
/** They've read it, or copied it: it isn't listed again on this device. */
export const letGo = async (id: string): Promise<void> => { await at?.letGo(id); };
