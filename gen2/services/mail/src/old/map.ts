// What each thing in the first generation's Mail becomes here. It only works things out: nothing's read or written.
import { expand, type Rule, type Wall } from '../../reader/repeat.js';
import { okZone, zoneParts } from '../../reader/spot.js';
import { DAY, lower, parsed, type Body, type Chip, type State, type Who } from '../env.ts';
import { flat, idOf } from '../mime.ts';
import { peopleIn } from '../receive.ts';
import { wayOf } from '../stop.ts';
import { subjectOf, timeIn } from '../store.ts';

/* ---- as it's kept there ---- */
export interface OldMessage {
  id: string; folder: string; thread_id: string | null; message_id: string | null; in_reply_to: string | null; refs: string | null; mailbox: string | null; from_name: string | null; from_email: string | null; to_json: string | null; cc_json: string | null; bcc_json: string | null; reply_to: string | null; subject: string | null; snippet: string | null;
  date: number; unread: number; starred: number; has_attachments: number; size: number; category: string | null; snooze_until: number | null; prev_folder: string | null; bumped_at: number | null; unsub: string | null; unsub_post: number | null; trashed_at: number | null; also_to: string | null; dismissed_time: number; draft_revision: string | null;
}
export interface OldFile { id: string; message_id: string; filename: string | null; type: string | null; size: number | null; content_id: string | null; disposition: string | null }
export interface OldSpot { id: string; kind: string; title: string; sub: string | null; start_at: number; end_at: number | null; tz: string | null; place: string | null; lat: number | null; lon: number | null; dest_lat: number | null; dest_lon: number | null; ref: string | null; from_place: string | null; to_place: string | null; from_city: string | null; city: string | null; message_id: string | null; sender: string | null; status: string; rule: string | null; mail_date: number }
/** A person as they're written there. */
interface P { name?: string; email?: string }
type Files = ({ draftFile?: string; filename?: string; type?: string; size?: number; content?: string; ref?: string } | null)[];
export interface OldCompose { followUpAt?: number | null; from?: string; to?: P[]; cc?: P[]; bcc?: P[]; subject?: string; text?: string; html?: string; inReplyTo?: string | null; references?: string | null; quote?: { of?: string; header?: string; html?: string; text?: string; forward?: boolean } | null; attachments?: Files }

/* ---- a message ---- */
export type Kind = 'message' | 'draft' | 'person' | 'address' | 'setting' | 'rule' | 'chase' | 'booking' | 'occasion' | 'parcel' | 'bill' | 'paid' | 'misread';
/** Its name here, and the mark that says where it came from. */
export const here = (id: string) => `g1_${id}`, uidOf = (id: string) => `g1:${id}`, HOMED = 'inflite';
/** A file as it's kept here. `from`: its name in the older bucket; null for one kept in the draft itself. */
export interface Part { id: string; name: string; mime: string; size: number; cid: string | null; pos: number; key: string; from: string | null; origin: string | null }
/** What it says of its conversation. `t`: that one's name there. */
export interface Place { t: string; folder: string; at: number; unread: number; later: number | null; woke: number | null; binned: number | null; star: number }
/** What its original says that its row there doesn't, read once. `l`: null when it can't be read, or isn't there. `shown`: files that aren't pictures in its words. */
export interface Known { raw: boolean; l: { refs: string[]; bulk: boolean; from: 'proved' | 'unknown' | 'false' } | null; list: string | null; shown: number }
export type MessageRow = Record<string, string | number | null> & { state: State; at: number; message_id: string | null; reply: string | null; refs: string | null; from_name: string; from_address: string; subject: string; body: string };
/** What a message becomes: its row, its files, and where it was. `is`: a mark of what it says, without where it is. `came`: when its original reached that bucket. `lost`: how much of it wasn't there to bring. `keys`: all that's stored of it. `was`: what was last put in, once it has moved. `as`: the message here already that it's the same as. */
export interface Copied { row: MessageRow; parts: Part[]; place: Place; is: string; came: number | null; lost: number; keys: string[]; know?: Known; written?: Body['written']; was?: { place: Place; news: number | null }; as?: string }
const who = (p: P): Who => ({ name: flat(p?.name ?? '', 200), address: lower(p?.email) }), whos = (s: string | null | undefined | P[]) => { const l = typeof s === 'string' ? parsed<P[]>(s, []) : s ?? []; return Array.isArray(l) ? l.map(who).filter((p) => p.address) : []; };
export const sentThere = (m: { folder: string; prev_folder: string | null }) => m.folder === 'sent' || (m.folder === 'trash' && m.prev_folder === 'sent');
/** (it says something's unread only for as long as it's in the inbox) */
const unreadIn = (m: OldMessage) => Number(m.folder === 'inbox' && !!m.unread);
export const placeOf = (m: OldMessage): Place => ({ t: m.thread_id || m.id, folder: m.folder, at: m.date, unread: unreadIn(m), later: m.snooze_until, woke: m.bumped_at, binned: m.trashed_at, star: Number(!!m.starred) });
const refsOf = (s: string | null | undefined) => [...new Set((s ?? '').split(/[\s<>]+/).map(idOf).filter(Boolean))];
/** The files with it, as they'll be here. */
export const partsOf = (files: OldFile[], keyOf: (id: string) => string): Part[] => files.map((f, pos) => ({ id: here(f.id), name: flat(f.filename ?? '', 255) || 'attachment', mime: lower(f.type).split(';')[0]!.trim() || 'application/octet-stream', size: f.size ?? 0, cid: f.content_id || null, pos, key: keyOf(here(f.id)), from: `att/${f.id}`, origin: null }));
/** Of its own headers, whose list it's from. */
export function listOf(raw: Uint8Array): string | null { const top = new TextDecoder('latin1').decode(raw.subarray(0, 65_536)).split(/\r?\n\r?\n/, 1)[0]!.replace(/\r?\n[ \t]+/g, ' '), all = [...top.matchAll(/^list-id:(.*)$/gim)]; return all.length === 1 ? /<([^<>\s]+)>/.exec(all[0]![1]!)?.[1]?.toLowerCase() ?? null : null; }
/** One that came or went. `body`: the name its words are kept by. */
export function rowFor(m: OldMessage, body: string, o: Known): MessageRow {
  const sent = sentThere(m), from = who({ name: m.from_name ?? '', email: m.from_email ?? '' }), to = whos(m.to_json), cc = whos(m.cc_json), bcc = whos(m.bcc_json), subject = flat(m.subject ?? ''), preview = flat(m.snippet ?? '', 240), proved = Number(o.l?.from === 'proved'), news = Number(m.category === 'updates');
  const bulk = Number(o.l ? o.l.bulk : !!m.unsub), way = sent ? null : wayOf({ unsubscribe: m.unsub, post: m.unsub_post ? 'List-Unsubscribe=One-Click' : null, list: o.list, from: from.address, proved: !!proved }), time = !sent && !news && !bulk && !m.dismissed_time ? timeIn({ id: here(m.id), preview }) : null;
  return {
    mailbox: HOMED, uid: uidOf(m.id), state: sent ? 'sent' : 'received', message_id: idOf(m.message_id ?? '') || null, reply: idOf(m.in_reply_to ?? '') || null, refs: (o.l?.refs.length ? o.l.refs : refsOf(m.refs)).join(' ') || null, from_name: from.name, from_address: from.address, to_json: JSON.stringify(to), cc_json: JSON.stringify(cc), bcc_json: JSON.stringify(bcc),
    reply_to: lower(m.reply_to) || null, people: peopleIn([from], to, cc, bcc), subject, preview, at: m.date, unread: unreadIn(m), files: o.shown, size: m.size, bulk, doubt: Number(o.l?.from === 'false'), found: time ? JSON.stringify([time]) : null, body, raw: Number(o.raw),
    came: sent ? null : plain(m.mailbox) || null, also: sent ? null : alsoOf(m.also_to), news: sent ? null : news, stop: sent ? null : way ? JSON.stringify(way) : '', proved: sent ? null : proved, chase: null,
  };
}
/** Without what's after a plus, which is for the person to use. */
const plain = (s: string | null | undefined) => lower(s).replace(/\+[^@]*(?=@)/, ''), alsoOf = (s: string | null) => { const all = [...new Set((s ?? '').split(',').map(plain).filter(Boolean))]; return all.length ? JSON.stringify(all) : null; };
/** One still being written. What it answers is by its name here, and one it passes on that's gone has its words put in, so that nothing's lost. */
export function draftOf(m: OldMessage, c: OldCompose, o: { parts: Part[]; body: string; of: { id: string; message_id: string | null } | null; name: string }): { row: MessageRow; body: Body } {
  const from = { name: o.name, address: lower(c.from || m.mailbox) }, to = whos(c.to ?? m.to_json), cc = whos(c.cc ?? m.cc_json), bcc = whos(c.bcc ?? m.bcc_json), q = c.quote, words = c.text ?? '', forward = !!q?.forward, said = !o.of && q && (q.text || q.html) ? [q.header ?? '', forward ? q.text ?? '' : (q.text ?? '').split('\n').map((l) => `> ${l}`).join('\n')].join('\n\n') : '';
  const text = said ? `${words}\n\n${said}` : words, rich = c.html?.trim() ? c.html : undefined;
  return { row: {
    mailbox: HOMED, uid: uidOf(m.id), state: 'draft', message_id: null, reply: forward ? null : o.of?.message_id ?? null, refs: null, from_name: from.name, from_address: from.address, to_json: JSON.stringify(to), cc_json: JSON.stringify(cc), bcc_json: JSON.stringify(bcc), reply_to: null, people: peopleIn([from], to, cc, bcc), subject: flat(c.subject ?? m.subject ?? ''), preview: flat(m.snippet ?? '', 240), at: m.date, unread: 0,
    files: o.parts.length, size: o.parts.reduce((n, f) => n + f.size, text.length), bulk: 0, doubt: 0, found: null, body: o.body, raw: 0, came: null, also: null, news: null, stop: null, proved: null, chase: typeof c.followUpAt === 'number' ? c.followUpAt : null,
  }, body: { text: '', html: '', written: { text, ...(rich ? { html: rich } : {}), ...(o.of ? { reply: here(o.of.id), quote: forward ? 'forward' : q ? 'reply' : 'none' } : {}) } } };
}
/** A draft's files: each is in the draft itself, or one of a message's. `rev`: a mark of what it says, as each version's are its own. */
export function draftParts(id: string, rev: string, c: OldCompose, by: Map<string, OldFile>, keyOf: (id: string) => string): { part: Part; content: string | null }[] {
  return (c.attachments ?? []).flatMap((f, pos) => { if (!f) return []; const ref = typeof f.ref === 'string' && /^[\w-]{1,128}$/.test(f.ref) ? f.ref : null, row = ref ? by.get(ref) : undefined, name = here(`${id}-${rev}-${pos}`); if (!ref && typeof f.content !== 'string') return [];
    return [{ part: { id: name, name: flat(f.filename || row?.filename || '', 255) || 'attachment', mime: lower(f.type || row?.type).split(';')[0]!.trim() || 'application/octet-stream', size: f.size ?? row?.size ?? 0, cid: null, pos, key: keyOf(name), from: ref ? `att/${ref}` : null, origin: ref ? here(ref) : null }, content: ref ? null : f.content! }]; });
}

/** Where it is there now, but for what the older one's own clock did: the same clock runs here, from the copy, and taking its word would skip the notice. */
export function sinceThen(now: Place, was: Place): Place { return was.later !== null && now.later === null && now.woke !== was.woke && now.woke !== null && now.woke >= was.later ? { ...now, later: was.later, woke: was.woke, unread: Math.min(now.unread, was.unread) } : now; }

/* ---- conversations ---- */
export interface Conversation { id: string; box: 'inbox' | 'archive' | 'sent' | 'bin'; at: number; later: number | null; woke: number | null; binned: number | null; flag: number | null; of: string[] }
const most = (all: (number | null)[]) => all.reduce<number | null>((m, x) => x !== null && (m === null || x > m) ? x : m, null);
/** What one there becomes, from the messages in it. Those that were binned out of one that's otherwise alive have one of their own in the Bin, so that binning them isn't undone. */
export function conversationsOf(t: string, all: { id: string; place: Place }[]): Conversation[] {
  const make = (id: string, box: Conversation['box'], some: typeof all): Conversation => ({ id, box, at: most(some.map((m) => m.place.at)) ?? 0, later: box === 'inbox' ? most(some.filter((m) => m.place.folder === 'inbox').map((m) => m.place.later)) : null, woke: most(some.map((m) => m.place.woke)), binned: box === 'bin' ? most(some.map((m) => m.place.binned)) : null, flag: most(some.map((m) => m.place.star ? m.place.at : null)), of: some.map((m) => m.id) });
  const bin = all.filter((m) => m.place.folder === 'trash').sort((a, b) => a.place.at - b.place.at || (a.id < b.id ? -1 : 1)), alive = all.filter((m) => m.place.folder !== 'trash'), is = (f: string) => alive.some((m) => m.place.folder === f); if (!alive.length) return bin.length ? [make(here(t), 'bin', bin)] : [];
  // (the first message of one gives it its name, and may be what was binned)
  return [make(here(t), is('inbox') ? 'inbox' : is('archive') ? 'archive' : 'sent', alive), ...bin.length ? [make(bin[0]!.id === t ? here(`${t}_bin`) : here(bin[0]!.id), 'bin', bin)] : []];
}
export function allOf(all: { id: string; place: Place }[]): Conversation[] { const by = new Map<string, typeof all>(); for (const m of all) { const l = by.get(m.place.t); if (l) l.push(m); else by.set(m.place.t, [m]); } return [...by].flatMap(([t, l]) => conversationsOf(t, l)); }

/* ---- the rest ---- */
type Old = Record<string, string | number | null>;
const s = (x: unknown, most = 500) => flat(typeof x === 'string' ? x : x === null || x === undefined ? '' : String(x), most), num = (x: unknown) => typeof x === 'number' && Number.isFinite(x) ? x : null, or = (x: unknown, most?: number) => s(x, most) || null, sort = (x: unknown) => x === 'people' || x === 'updates' ? x : null, of = (x: unknown) => x ? here(String(x)) : '';
/** Rows of tables that are the same shape on both sides, or nearly. Null for one that has nothing to say here. */
export const become: Record<Exclude<Kind, 'message' | 'draft'>, (r: Old) => Old | null> = {
  person: (r) => { const address = lower(String(r.email ?? '')); return address.includes('@') ? { address, name: s(r.name, 200), used: num(r.count) ?? 0, last: num(r.last_used) ?? 0 } : null; },
  // (as it tells there: an address set to Updates that tells, tells of all of it)
  address: (r) => ({ address: lower(String(r.email)), at: num(r.created_at) ?? 0, name: or(r.name, 200), signature: typeof r.signature === 'string' && r.signature ? r.signature.slice(0, 1000) : null, sort: sort(r.category), notify: !r.notify ? 'none' : r.category === 'updates' ? 'all' : 'people', main: Number(!!r.is_default) }),
  setting: (r): Old => r.k === 'signature' ? { signature: String(r.v ?? '').slice(0, 1000) } : { others: r.v === 'reject' ? 'away' : 'keep' },
  rule: (r) => { const address = lower(String(r.email ?? '')), as = sort(r.category); return address && as ? { address, sort: as } : null; },
  chase: (r) => ({ t: String(r.thread_id), of: here(String(r.message_id)), due: num(r.due) ?? 0, said: Number(!!r.notified) }),
  booking: (r) => ({ id: String(r.id), message: of(r.message_id), sender: lower(String(r.sender ?? '')), kind: s(r.kind, 40), title: s(r.title, 200) || 'Booking', sub: s(r.sub, 300), starts: num(r.start_at) ?? 0, ends: num(r.end_at), zone: typeof r.tz === 'string' && okZone(r.tz) ? r.tz : null, place: or(r.place, 200), lat: num(r.lat), lon: num(r.lon), dest_lat: num(r.dest_lat), dest_lon: num(r.dest_lon), ref: or(r.ref, 80), from_place: or(r.from_place, 60), to_place: or(r.to_place, 60), from_city: or(r.from_city, 60), city: or(r.city, 60), status: s(r.status, 40), rule: typeof r.rule === 'string' ? r.rule : null, mailed: num(r.mail_date) ?? 0 }),
  // (it's only believed from whoever sent the invitation it's of)
  occasion: (r) => ({ series: String(r.series_id), was: num(r.rid) ?? 0, message: of(r.message_id), sender: lower(String(r.sender ?? '')), starts: num(r.start_at), ends: num(r.end_at), off: Number(!!r.cancelled), title: s(r.title, 200), mailed: num(r.mail_date) ?? 0 }),
  parcel: (r) => ({ id: String(r.id), message: of(r.message_id), sender: lower(String(r.sender ?? '')), shop: s(r.shop, 80), carrier: s(r.carrier, 80), carrier_key: or(r.carrier_key, 40), base: s(r.base, 300), stage: num(r.stage) ?? 0, win_from: num(r.win_from), win_to: num(r.win_to), due: num(r.due_at), delivered: num(r.delivered_at), note: s(r.note, 200), ref: s(r.ref, 80), number: s(r.order_no, 80), mailed: num(r.mail_date) ?? 0, return_by: num(r.return_by) }),
  // (one with no day it's due has 0: nothing here asks for one that long past, and what's in Day already stays)
  bill: (r) => ({ id: String(r.id), message: of(r.message_id), sender: lower(String(r.sender ?? '')), kind: s(r.kind, 40), payee: s(r.sender_name, 80), category: s(r.cat, 60), amount: num(r.amount) ?? 0, due: num(r.due_at) ?? 0, auto: Number(!!r.auto), per: or(r.per, 40), number: or(r.account, 80), mailed: num(r.mail_date) ?? 0 }),
  paid: (r) => ({ payee: String(r.sender_key), at: num(r.at) ?? 0, pence: num(r.pence) ?? 0, kind: s(r.kind, 40), per: or(r.per, 40), category: or(r.cat, 60) }),
  misread: (r) => r.sender ? { sender: lower(String(r.sender)), kind: s(r.kind, 40), ref: '', at: num(r.at) ?? 0 } : null,
};
const say = (t: number, zone: string) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric', month: 'long' }).format(t), STAGE = ['ordered', 'on its way', 'out for delivery', 'delivered'];
/** What a finding says on the message it came from, as one found here does. */
export function chipOf(kind: 'booking' | 'parcel' | 'bill', r: Old, zone: string): Chip {
  if (kind === 'booking') return { kind, say: `${r.title}, ${say(r.starts as number, String(r.zone ?? zone))}${r.status === 'cancelled' ? ' (cancelled)' : ''}`, ref: `booking:${r.id}` };
  if (kind === 'parcel') { const due = (r.due ?? r.win_from) as number | null, stage = r.stage as number; return { kind, say: `${s(r.shop || r.carrier, 60) || 'Parcel'}: ${stage < 3 && due ? `due ${say(due, zone)}` : STAGE[stage] ?? 'on its way'}`, ref: `parcel:${r.id}` }; }
  return { kind, say: `£${((r.amount as number) / 100).toFixed(2)}${r.due ? `${r.kind === 'trial' ? ', trial ends' : r.auto ? ', taken' : ', due'} ${say(r.due as number, zone)}` : ''}`, ref: `bill:${r.id}` };
}

/* ---- what Day calls them ---- */
interface Kept { r: Rule | null; w: Wall; z: string; ex: (number | string)[]; rd: number[] }
const day = (t: number, zone: string) => { const w = zoneParts(t, zone); return `${w.y}-${String(w.mo).padStart(2, '0')}-${String(w.d).padStart(2, '0')}`; };
export interface Findings { bookings: Old[]; occasions: Old[]; parcels: Old[]; bills: Old[] }
/** Every name either of the two would give what was found, or ever could have: whatever its date, and whatever became of it. A repeat's dates are by their day, written as 20260131 there and 2026-01-31 here. `back`: but for ours that the older one has other names for, which are let go of. */
export function namesOf(f: Findings, now: number, back = false): string[] {
  const all = new Set<string>(), by = new Map<string, Old[]>(); for (const o of f.occasions) { const l = by.get(String(o.series)); if (l) l.push(o); else by.set(String(o.series), [o]); }
  for (const b of f.bookings) {
    const ref = `booking:${b.id}`, k = parsed<Kept | null>(b.rule as string | null, null); if (!k?.w || !back) all.add(ref); all.add(`trip:${`trip-${b.id}`.slice(0, 64)}`); if (!k?.w) continue; const moved = by.get(String(b.id)) ?? [], zone = okZone(k.z) ? k.z : 'Europe/London', there = (t: number) => `booking:${`${b.id}~${day(t, zone).replaceAll('-', '')}`.slice(0, 64)}`;
    const from = Math.max((b.starts as number) - DAY, now - 400 * DAY); let starts: number[] = []; try { starts = expand(k.r, { wall: k.w, zone: k.z, from, to: Math.max(now, from) + 400 * DAY, ex: [], rd: k.rd, max: 1000 }).map((d) => d.start); } catch { /* a rule nobody could follow gave none */ }
    for (const t of [...starts, ...moved.map((o) => o.was as number)]) { all.add(there(t)); const ours = `${ref}~${day(t, zone)}`; if (!back || !byDay(ours, now)) all.add(ours); }
    // (each date it shows there brings the next few too, by its own name and when they start: what has begun by now is the only one of those that isn't still to come)
    if (!back) for (const t of [...starts, ...moved.map((o) => o.starts)]) if (typeof t === 'number' && t > now - DAY && t <= now) for (let d = -1; d <= 15; d++) all.add(`${there(now + d * DAY)}~${t}`);
  }
  for (const p of f.parcels) { all.add(`parcel:${p.id}`); all.add(`return:${p.id}`); } for (const b of f.bills) all.add(`bill:${b.id}`);
  return [...all].filter((r) => r.length <= 400).sort();
}
/** A repeat that's one event here (`simple`, found.ts) would draw the dates that are over as well, beside those the older one had already given, which stay as they were handed over: its rule with those left out, or null when there's none of them. */
export function leftOut(b: Old, stays: ReadonlySet<string>, now: number): string | null {
  const k = parsed<Kept | null>(b.rule as string | null, null); if (!k?.w || !stays.size) return null; const zone = okZone(k.z) ? k.z : 'Europe/London'; let all: number[]; try { all = expand(k.r, { wall: k.w, zone: k.z, from: Math.max((b.starts as number) - DAY, now - 400 * DAY), to: now, ex: k.ex, rd: k.rd, max: 1000 }).map((d) => d.start); } catch { return null; }
  const out = all.filter((t) => stays.has(`booking:${b.id}~${day(t, zone)}`)); return out.length ? JSON.stringify({ ...k, ex: [...k.ex, ...out] }) : null;
}
/** One of a repeat's dates as this one names it, that's still to come. */
export const byDay = (ref: string, now: number) => { const m = /^booking:.*~(\d{4}-\d\d-\d\d)$/.exec(ref); return !!m && Date.parse(m[1]!) + DAY > now; };
/** The name ours has for one of a repeat's dates, by the older one's. */
export const oursFor = (ref: string) => { const m = /^(booking:.*?~)(\d{4})(\d\d)(\d\d)(?:~\d+)?$/.exec(ref); return m && `${m[1]}${m[2]}-${m[3]}-${m[4]}`; };
/** Whether it's one of those that ours gives by its own name: today's, and any still to come. */
export const replaced = (ref: string, now: number) => { const ours = oursFor(ref); return !!ours && (/~\d+~\d+$/.test(ref) || byDay(ours, now)); };
export const about = (m: { subject: string; from?: string }) => m.from ? `${m.from}: ${subjectOf(m.subject)}` : subjectOf(m.subject);
