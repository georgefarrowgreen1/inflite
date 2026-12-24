// What the first generation kept here and hadn't sent, opened as it was kept and given as plain things. Nothing's ever written to it, but for the mark on
// a message that's gone from here (letters.ts), and nothing's made by looking. A row that won't open is counted, and the rest go on. Only the store of the account that's asked about is opened: another's is counted by its rows.
import type { ItemData, LeftThing, NewItem } from '@inflite/contract';
import { escaped } from '../parts/mail.ts';
import { plainOf } from '../parts/facts.ts';
import { addDays, dateName, dayAt, daysFrom, isDay, timeAt, zoneOr } from '../parts/words.ts';
import type { Left } from './names.ts';
import type { Sort } from './state.ts';

export const STORE = 'ifl:offline:v1:', UNSENT = 'mail:unsent:v1', OUTBOX = 'mail:outbox:v1';
/** What's said of one: for a note of it, and for copying. */
export interface Said { title: string; text: string; checks?: ItemData['document']['checks'] }
export interface Piece { name: string; type: string; size: number; bytes: ArrayBuffer | null }
export interface Written { to: string[]; cc: string[]; bcc: string[]; subject: string; text: string; files: Piece[] }
/** `id` names it for good: the same row, unchanged, has the same one the next time it's read. */
export type Work = { id: string; title: string; said: Said } & (
  | { sort: Extract<Sort, 'note' | 'event' | 'person' | 'reminder'>; ref?: string; gone?: boolean; links: boolean; first: LeftThing; /** made since the first was begun, and to go after it */ then?: LeftThing }
  | { sort: 'file'; from: string; folder?: string; replaces?: string; /** its bytes, read when they're wanted: there can be 100 MB of them here */ file(): Promise<File> }
  | { sort: 'half'; item: Extract<NewItem, { type: 'document' | 'task' }> } | { sort: 'message'; at: number; mail: Written; /** marked: it's gone from here (letters.ts) */ went?: boolean; /** the draft the older Mail had saved of it while there was a connection, which is in Drafts here too */ twin?: string }
  | { sort: 'chat'; /** what waits there, by their own ids */ ids: string[] } | { sort: 'fitness' | 'goal' });

/* ---- opening ---- */
export const asked = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
/** One that's here, as it is. Null when it isn't; it's never made. Throws when it's here and can't be opened now. */
export const opened = (name: string) => new Promise<IDBDatabase | null>((ok, no) => {
  const r = indexedDB.open(name); let none = false; r.onupgradeneeded = () => { none = true; r.transaction!.abort(); };
  r.onsuccess = () => { const d = r.result; d.onversionchange = () => d.close(); ok(d); }; r.onerror = (e) => { e.preventDefault(); if (none) ok(null); else no(r.error); };
});
/** Opens one for as long as it's needed. (Shut while something asked of it is still ending, it's in use to an older page that wants it, though the answer's here) */
async function using<T>(name: string, none: T, go: (d: IDBDatabase) => Promise<T>): Promise<T> {
  const d = await opened(name), ends: Promise<void>[] = []; if (!d) return none; const begin = d.transaction.bind(d);
  d.transaction = (...of) => { const t = begin(...of); ends.push(new Promise((ok) => { t.oncomplete = t.onabort = () => ok(); })); return t; };
  try { return await go(d); } finally { await Promise.all(ends); d.close(); }
}
export const small = <T>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T; } catch { return null; } };

interface Row { id: string; iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer }
type Record1 = Record<string, unknown>;
/** Locked with a key that never leaves the browser, and marked with whose it is: what it says as JSON, a new line, then a file's bytes. */
async function unlock(row: Row, key: CryptoKey, owner: string): Promise<{ says: Record1; bytes: Uint8Array<ArrayBuffer> }> {
  const all = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: row.iv, additionalData: new TextEncoder().encode(owner) }, key, row.data)), end = all.indexOf(10); if (end < 0) throw new Error('unreadable');
  return { says: JSON.parse(new TextDecoder().decode(all.subarray(0, end))) as Record1, bytes: all.subarray(end + 1) };
}

/* ---- in words ---- */
const str = (v: unknown) => typeof v === 'string' ? v : '', num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : null, obj = (v: unknown): Record1 => v && typeof v === 'object' ? v as Record1 : {}, lines = (...all: string[]) => all.map((x) => x.trim()).filter(Boolean).join('\n');
const whenAt = (ms: number, zone: string) => `${dateName(dayAt(zone, ms), dayAt(zone, Date.now()))}, ${timeAt(zone, ms)}`;
function when(v: Record1): string {
  const zone = zoneOr(str(v.timezone)), today = dayAt(zone, Date.now()), from = str(v.startDate), to = str(v.endDate), start = num(v.start), end = num(v.end);
  // (the first generation's last day is the one after)
  if (v.allDay) { if (!isDay(from)) return ''; const last = isDay(to) && daysFrom(from, to) > 1 ? addDays(to, -1) : ''; return dateName(from, today) + (last ? ` to ${dateName(last, today)}` : ''); }
  return start === null ? '' : `${whenAt(start, zone)}${end === null ? '' : ` to ${dayAt(zone, end) === dayAt(zone, start) ? timeAt(zone, end) : whenAt(end, zone)}`}`;
}
type Part = 'notes' | 'calendar' | 'people'; const SORT = { notes: 'note', calendar: 'event', people: 'person' } as const;
function saidOf(part: Part, value: unknown): Said {
  const v = obj(value), title = str(v.title).trim(); if (part === 'calendar') return { title, text: lines(when(v), str(v.description)) }; if (part === 'people') return { title, text: lines(str(v.organisation), str(v.email), str(v.phone), str(v.details)) };
  const checks = (Array.isArray(v.checklist) ? v.checklist : []).map(obj).filter((x) => str(x.text)).slice(0, 500).map((x, i) => ({ id: str(x.id).slice(0, 40) || String(i), text: str(x.text).slice(0, 500), done: x.done === true })); return { title, text: str(v.text), ...(checks.length ? { checks } : {}) };
}
export const inWords = (s: Said) => lines(s.title, s.text, (s.checks ?? []).map((c) => `${c.done ? '✓' : '-'} ${c.text}`).join('\n'));
const html = (text: string) => text.trim().split(/\n{2,}/).filter((p) => p.trim()).map((p) => `<p>${escaped(p.trim()).replace(/\n/g, '<br>')}</p>`).join('');
/** A note of one. `why` is its first line. */
export const noteOf = (id: string, s: Said, why: string): Extract<NewItem, { type: 'document' }> => ({ id, type: 'document', title: s.title.slice(0, 500), data: { kind: 'note', body: `${why ? `<p><i>${escaped(why)}</i></p>` : ''}${html(s.text)}`.slice(0, 400_000), ...(s.checks ? { checks: s.checks } : {}) } });
const A = '0123456789abcdefghjkmnpqrstvwxyz';
/** An id made from what it's of, so that making it twice makes one. */
export async function idFor(prefix: string, ...of: string[]): Promise<string> { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(of)))); return `${prefix}_${[...h.subarray(0, 20)].map((b) => A[b & 31]).join('')}`; }

/* ---- the diary, files, and what was half done ---- */
interface Op { operationId: string; version: number | null; value: unknown; deleted: boolean; revision: number }
/** The rows of this account's own store, in the order they'll go. `who` is whoever it's for in InFlite. */
async function stored(account: string, who: string, name = STORE + account): Promise<{ work: Work[]; unread: string[] }> {
  const rows = await using(name, [], async (d) => {
    const key = await asked(d.transaction('key').objectStore('key').get('main')) as CryptoKey | undefined, all: { id: string; says?: Record1 }[] = [];
    // (one at a time: a file's bytes are let go before the next is read)
    for (const id of await asked(d.transaction('work').objectStore('work').getAllKeys())) { const row = await asked(d.transaction('work').objectStore('work').get(id)) as Row | undefined; if (row) all.push({ id: String(id), says: key && await unlock(row, key, account).then((x) => x.says, () => undefined) }); }
    return all;
  }), work: Work[] = [], unread: string[] = [], waiting = new Map<string, string>();
  for (const { id, says } of rows) { if (!says) { unread.push(id); continue; } const v = says.kind; if (typeof v === 'string' && /^organise-(notes|calendar|people)$/.test(v)) waiting.set(`${v.slice(9)} ${id}`, JSON.stringify(says.value)); }
  for (const { id, says: r } of rows) if (r) try { const w = await one(id, r); if (w) work.push(w); } catch { unread.push(id); }
  async function one(id: string, r: Record1): Promise<Work | null> {
    const kind = str(r.kind), half = /^organise-form-(notes|calendar|people)$/.exec(kind)?.[1] as Part | undefined, part = /^organise-(notes|calendar|people)$/.exec(kind)?.[1] as Part | undefined, stamp = String(r.journalStamp ?? r.updatedAt ?? '');
    if (part) {
      const op = r.operation as Op | null, now: Op = { operationId: str(r.journalStamp), version: num(r.version), value: r.value, deleted: r.deleted === true, revision: num(r.revision) ?? 0 }, said = saidOf(part, now.deleted && op && !op.deleted ? op.value : r.value);
      const send = (o: Op): LeftThing => ({ as: 'record', key: o.operationId, kind: part, id, version: o.version, value: (o.value ?? {}) as Record1, deleted: o.deleted }), begun = op && op.operationId !== now.operationId;
      return { id: `${kind} ${id} ${stamp}`, sort: SORT[part], ref: id, title: said.title, said, gone: now.deleted, links: !!(obj(now.value).links as unknown[] | undefined)?.length, first: send(begun ? op : now), ...(begun && now.revision > op.revision ? { then: send(now) } : {}) };
    }
    if (half) {
      const said = saidOf(half, r.value); if (!inWords(said) || waiting.get(`${half} ${str(r.recordId)}`) === JSON.stringify(r.value)) return null;
      return { id: `${kind} ${id} ${stamp}`, sort: 'half', title: said.title, said, item: noteOf(await idFor('itm', who, id, stamp), said, 'Not finished in the older InFlite') };
    }
    if (kind === 'capture') {
      const text = str(r.text).trim(); if (!text) return null; const title = text.split('\n')[0]!.slice(0, 160), rest = text.slice(title.length).trim(), item = await idFor('itm', who, id, stamp), said = { title, text: rest };
      return { id: `${kind} ${id} ${stamp}`, sort: 'half', title, said, item: r.mode === 'reminder' ? { id: item, type: 'task', title, data: rest ? { notes: rest } : {} } : noteOf(item, said, '') };
    }
    if (kind === 'upload') {
      const title = str(r.name) || 'File', from = str(r.operationId) || id, folder = str(r.folderId), replaces = str(obj(r.replacement).id);
      const file = () => using(name, null, async (d) => { const key = await asked(d.transaction('key').objectStore('key').get('main')) as CryptoKey, row = await asked(d.transaction('work').objectStore('work').get(id)) as Row; return new File([(await unlock(row, key, account)).bytes], title, { type: str(r.mime) }); }).then((f) => { if (!f) throw new Error('gone'); return f; });
      return { id: `${kind} ${from}`, sort: 'file', title, said: { title, text: '' }, from, ...(folder && folder !== 'root' ? { folder } : {}), ...(replaces ? { replaces } : {}), file };
    }
    if (kind === 'action') {
      const body = obj(r.body), due = num(body.dueAt), said = { title: str(body.title).trim(), text: lines(due === null ? '' : whenAt(due, zoneOr()), str(body.notes)) }, action = str(r.actionId);
      return { id: `${kind} ${str(r.operationId)}`, sort: 'reminder', ...(action ? { ref: action } : {}), title: said.title, said, links: false, first: { as: 'action', key: str(r.operationId), make: r.type === 'create', action: action || null, version: num(r.version), body } };
    }
    // (how its first page was laid out, which has nowhere to go here)
    return null;
  }
  return { work, unread };
}

/* ---- mail ---- */
const people = (v: unknown) => (Array.isArray(v) ? v : []).map((x) => typeof x === 'string' ? x : str(obj(x).email)).map((x) => x.trim()).filter(Boolean);
function writtenOf(v: unknown): Written | null {
  const c = obj(v), q = obj(c.quote), under = str(q.text) || plainOf(str(q.html)), quoted = !under ? '' : `\n\n${str(q.header)}\n\n${q.forward ? under : under.split('\n').map((l) => `> ${l}`).join('\n')}`;
  const m: Written = { to: people(c.to), cc: people(c.cc), bcc: people(c.bcc), subject: str(c.subject).slice(0, 500), text: str(c.text).trimEnd(), files: (Array.isArray(c.attachments) ? c.attachments : []).map(obj).map((f) => ({ name: str(f.filename) || 'File', type: str(f.type), size: num(f.size) ?? 0, bytes: f.bytes instanceof ArrayBuffer ? f.bytes : null })) };
  return m.subject.trim() || m.text.trim() || m.to.length || m.files.length ? { ...m, text: (m.text + quoted).slice(0, 400_000) } : null;
}
interface Kept { id: string; at?: number; owner: string; c: unknown; /** marked, by letters.ts: when it had been written, or simply that it is */ went?: number | true }
/** What the older Mail has waiting. It drops one with no `key`, which is how letters.ts marks it, with that name in `went`. */
export interface Queue { v: number; owner: string; value: { key?: string; went?: string; at?: number; draft?: unknown }[] }
const posted = <T>(left: Left, go: (s: IDBObjectStore) => IDBRequest<T[]>): Promise<T[]> => left.stores.includes('mail-outbox') ? using('mail-outbox', [], (d) => asked(go(d.transaction('outbox').objectStore('outbox')))) : Promise.resolve([]);
/** The messages kept in its small store: the one that was being written, and what the Mail before that one had waiting. */
function halfWritten(left: Left): Kept[] {
  const out: Kept[] = []; for (const k of left.keys) if (k.startsWith(`${UNSENT}:`)) { const c = small<Record1>(k); if (c) out.push({ id: `unsent ${str(c.stamp) || str(c.composeId)}`, at: num(c.at) ?? 0, owner: k.slice(UNSENT.length + 1), c }); }
  const mine = <T>(k: string) => { const x = small<{ v: number; owner: string; value: T }>(k); return x?.v === 1 && typeof x.owner === 'string' ? x : null; }, one = mine<Record1>(UNSENT), many = mine<Queue['value']>(OUTBOX);
  if (one) out.push({ id: `unsent ${num(one.value?.at) ?? 0}`, at: num(one.value?.at) ?? 0, owner: one.owner, c: one.value }); for (const x of Array.isArray(many?.value) ? many.value : []) { const id = x?.key ?? x?.went; if (id) out.push({ id, at: x.at, owner: many!.owner, c: x.draft, ...(x.key ? {} : { went: true }) }); }
  return out;
}
/** Every message of one account's that never went, with its files. One that's in both places is one. */
async function letters(left: Left, account: string): Promise<Kept[]> { const rows = await posted(left, (s) => s.index('owner').getAll(account) as IDBRequest<Kept[]>), ids = new Set(rows.map((r) => str(obj(r.c).composeId)).filter(Boolean)); return [...rows, ...halfWritten(left).filter((r) => r.owner === account && !ids.has(str(obj(r.c).composeId)))]; }
/** Whose each is and what it goes by, without reading any: they can have big files with them. */
const names = async (left: Left): Promise<Omit<Kept, 'c'>[]> => [...(await posted(left, (s) => s.getAllKeys())).map((k) => ({ owner: String((k as string[])[0]), id: String((k as string[])[1]) })), ...halfWritten(left)];
export const writers = async (left: Left): Promise<string[]> => (await names(left)).map((r) => r.owner);

/* ---- all of it ---- */
/** What's still unsent in the first generation's Chat: the messages' ids, by whose they are. */
export const chatting = (): Promise<Map<string, string[]>> => using('inflight', new Map(), async (d) => { const out = new Map<string, string[]>(); if (!d.objectStoreNames.contains('kv')) return out; const s = () => d.transaction('kv').objectStore('kv'); for (const k of (await asked(s().getAllKeys())).map(String)) if (k.startsWith('outbox:')) { const all = await asked(s().get(k)) as unknown[] | undefined; if (all?.length) out.set(k.slice(7), all.map((m) => String(obj(m).id)).sort()); } return out; });
/** Whose changes, or paused ride, its Fitness still has. What's been done about either is for Fitness to say (parts/fit/older.ts): here it's only that they're there,
 *  and which they are. They stay there once they've been dealt with, so it's by its name that another ride, more of the same one, or a later change is known to be new. */
export const fits = (): Promise<Map<string, string>> => using('fitness', new Map(), async (d) => {
  const out = new Map<string, string>(); if (!d.objectStoreNames.contains('files')) return out; const s = () => d.transaction('files').objectStore('files'), add = (a: string, what: string) => { out.set(a, `${out.get(a) ?? 'fitness'} ${what}`); };
  for (const k of await asked(s().getAllKeys())) if (Array.isArray(k) && k[0] === 'ride-in-progress') { const ride = obj(obj(await asked(s().get(k))).ride), t = obj(ride.s).t; add(String(k[1]), `ride ${num(ride.start) ?? ''}+${Array.isArray(t) ? t.length : 0}`); }
  const box = await asked(s().get('me:outbox')) as unknown; try { const { id, at } = obj(typeof box === 'string' ? JSON.parse(box) : box); if (typeof id === 'string') add(id, `changes ${num(at) ?? ''}`); } catch { /* nothing that can be read */ } return out;
});
/** What they'd set in Markets for looking ahead: pounds a month, as it kept them. It didn't say whose that was, but it did say whose Markets it had last: `account` is who's asking. */
export function goal(account?: string): { goal: number; add: number; reinvest: boolean } | null { const p = small<Record1>('markets:plan'), g = Number(p?.goal), last = small<Record1>('markets:last'), whose = last?.id ?? obj(last?.me).id; return p && g > 0 && !(account && whose && whose !== account) ? { goal: g, add: Number(p.add) || 0, reinvest: p.reinvest !== false } : null; }
/** What's here of one account's, in the order it's to go. `who`: their InFlite account, which names what's made from it. */
export async function workOf(account: string, who: string, left: Left): Promise<{ work: Work[]; unread: string[] }> {
  const { work, unread } = left.stores.includes(STORE + account) ? await stored(account, who) : { work: [], unread: [] }, none = { title: '', text: '' };
  for (const r of await letters(left, account)) { const mail = writtenOf(r.c); if (mail) work.push({ id: `message ${r.id}`, sort: 'message', title: mail.subject, said: { title: mail.subject, text: mail.text }, at: typeof r.went === 'number' ? r.went : r.at ?? 0, mail, ...(r.went === undefined ? {} : { went: true }), ...(/^[\w-]{1,64}$/.test(str(obj(r.c).draftId)) ? { twin: str(obj(r.c).draftId) } : {}) }); }
  // (by what's there and not only its kind: something left there later is something new)
  const talk = left.stores.includes('inflight') && (await chatting()).get(account), fit = left.stores.includes('fitness') && (await fits()).get(account); if (talk) work.push({ id: await idFor('chat', ...talk), sort: 'chat', ids: talk, title: '', said: none }); if (fit) work.push({ id: fit, sort: 'fitness', title: '', said: none }); if (left.keys.includes('markets:plan') && goal(account)) work.push({ id: 'goal', sort: 'goal', title: '', said: none });
  const order: Sort[] = ['person', 'event', 'note', 'reminder', 'file', 'half', 'message', 'chat', 'fitness', 'goal']; return { work: work.sort((a, b) => order.indexOf(a.sort) - order.indexOf(b.sort)), unread };
}
const KINDS = ['notes', 'calendar', 'people'].flatMap((x) => [`organise-${x}`, `organise-form-${x}`]).concat('capture', 'upload', 'action');
/** How one account's stood when it was last gone through: as long as `mark` is the same there's nothing new of theirs, and `waiting` is still true. */
export interface Stands { mark: string; waiting: number }
/** How many things here haven't been sent, for everyone but `but`. What's sent is still kept here for a while, so it goes by how each one's stands; for
 *  somebody who hasn't been in since, it's told from what kind each thing is, and nothing of theirs is unlocked. */
export async function countOf(left: Left, stands: (account: string) => Promise<Stands | undefined>, but?: string | null): Promise<number> {
  const none = () => new Map<string, never>(), [talks, rides, post] = await Promise.all([left.stores.includes('inflight') ? chatting().catch(none) : none(), left.stores.includes('fitness') ? fits().catch(none) : none(), names(left).catch((): Omit<Kept, 'c'>[] => [])]); let n = 0;
  for (const a of new Set([...left.stores.flatMap((s) => s.startsWith(STORE) ? [s.slice(STORE.length)] : []), ...post.map((p) => p.owner), ...talks.keys(), ...rides.keys()])) if (a !== but) {
    const was = await stands(a); if (was && was.mark === await markOf(a, left).catch(() => '')) { n += was.waiting; continue; }
    if (left.stores.includes(STORE + a)) n += await using(STORE + a, 0, async (d) => { const w = d.transaction('work').objectStore('work'); return (await Promise.all(KINDS.map((k) => asked(w.index('kind').count(k))))).reduce((x, y) => x + y, 0); }).catch(() => 0);
    if (post.some((p) => p.owner === a)) n += (await letters(left, a).catch(() => [])).filter((r) => r.went === undefined && writtenOf(r.c)).length; n += Number(talks.has(a)) + Number(rides.has(a));
  }
  return n;
}
/** What would change if there were anything new of theirs: names and sizes only, so nothing's unlocked to tell. */
export async function markOf(account: string, left: Left): Promise<string> { return JSON.stringify([left.stores.includes(STORE + account) ? await using(STORE + account, [], (d) => asked(d.transaction('quota').objectStore('quota').getAll()) as Promise<unknown[]>) : [], (await names(left)).filter((r) => r.owner === account).map((r) => [r.id, r.at]), left.stores.includes('inflight') && (await chatting()).get(account), left.stores.includes('fitness') && (await fits()).get(account), localStorage.getItem('markets:plan')]); }
