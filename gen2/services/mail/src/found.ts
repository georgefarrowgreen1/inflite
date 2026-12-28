// What a message holds besides its words: bookings, parcels and bills, read by the rules in ../reader and kept
// here. Core is told what's different each time, and shows it in the day. Nothing leaves to be read anywhere else.
import type { Found, FoundJob, ItemData } from '@inflite/contract';
import { hashText, iso, marks, together } from '@inflite/server';
import { expand, lastOf, type Rule, type Wall } from '../reader/repeat.js';
import { hashOf, jsonLd, microdata, okZone, spotEmail, tripsOf, zoneParts, zonedMs, type Booking, type Leg } from '../reader/spot.js';
import { courierOf, parcelsOf, returnBy, sameSender, siteOf, trackOf, type Parcel } from '../reader/parcels.js';
import { billsOf, compare, type Paid } from '../reader/bills.js';
import { hasMail } from './allowed.ts';
import { flat } from './mime.ts';
import { DAY, HOUR, broke, lower, parsed, type Chip, type Env } from './env.ts';
import { crossedOf } from './old/index.ts';
import { forBookings } from './plainer.ts';
import type { Letter } from './read.ts';

export interface Read { account: string; message: string; letter: Letter; zone: string; now: number }
const FROM = 'From your mail', TRAVEL = new Set(['flight', 'train', 'bus']), two = (n: number) => String(n).padStart(2, '0');
const clip = (s: string | null | undefined, n: number) => flat(s ?? '', n), pounds = (p: number) => `£${(p / 100).toFixed(2)}`;
const dayIn = (t: number, zone: string) => { const w = zoneParts(t, zone); return `${w.y}-${two(w.mo)}-${two(w.d)}`; };
const midnight = (day: string, zone: string, more = 0) => zonedMs(Number(day.slice(0, 4)), Number(day.slice(5, 7)), Number(day.slice(8)) + more, 0, 0, 0, zone);
const said = (t: number, zone: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, ...o }).format(t);
const date = (t: number, zone: string) => said(t, zone, { day: 'numeric', month: 'long' }), clock = (t: number, zone: string) => said(t, zone, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/* ---- what's been said to be wrong ---- */
/** `by`: the kinds each sender gets wrong. `refs`: what went from the day because of it. It's still kept, and kept up to date, so that it can be put back. */
export interface Wrong { by: Map<string, Set<string>>; refs: Set<string> }
export async function wrongOf(db: D1Database, account: string): Promise<Wrong> {
  const { results } = await db.prepare('SELECT sender, kind, ref FROM misread WHERE account = ?1').bind(account).all<{ sender: string; kind: string; ref: string }>(), by = new Map<string, Set<string>>();
  for (const m of results) by.set(m.sender, (by.get(m.sender) ?? new Set()).add(m.kind)); return { by, refs: new Set(results.flatMap((m) => m.ref.split(' ')).filter(Boolean)) };
}
/** What one sender gets wrong, asked for only once there's something to ask about. `off`: whether that kind of thing isn't looked for from them. */
interface Not { off(kind: Chip['kind'], finer?: string): Promise<boolean>; refs(): Promise<ReadonlySet<string>> }

/* ---- reading one message ---- */
/** Keeps what's in it, and says it in a few words. A part of it that can't be read never stops the message being kept. */
export async function spot(env: Env, r: Read): Promise<Chip[]> {
  const { letter: l } = r, sender = l.from.address; if (l.proof.from === 'false' || !sender) return [];
  // (the first generation's Mail kept finer kinds, as `flight` or `trial`, and those that came from there still count)
  let asked: Promise<Wrong> | undefined; const wrong = () => asked ??= wrongOf(env.DB, r.account), not: Not = { async off(kind, finer = kind) { const s = (await wrong()).by.get(sender); return !!s && (s.has(kind) || s.has(finer)); }, refs: async () => (await wrong()).refs };
  const page = forBookings(l.html), html = tangled(page) ? '' : page, chips: Chip[] = [], each = async (what: string, f: () => Promise<Chip[]>) => { try { chips.push(...await f()); } catch (e) { broke(`found:${what}`, e); } };
  await each('bookings', async () => booked(env, r, not, await spotEmail({ html, attachments: l.files.map((f) => ({ filename: f.name, mimeType: f.mime, content: f.bytes, method: f.method })), sender, zone: r.zone })));
  // (a parcel or a bill is what a scam looks like, so only from an address that's been proved)
  const given = { html, text: l.text, subject: l.subject, sender, mailDate: l.at, zone: r.zone };
  if (l.proof.from === 'proved') { await each('parcels', () => parcelled(env, r, not, parcelsOf(given))); await each('bills', () => billed(env, r, not, billsOf({ ...given, fromName: l.fromName }))); }
  if (!chips.length) return chips; const refs = await not.refs(); return chips.slice(0, 6).map((c) => c.ref && refs.has(c.ref) ? { ...c, wrong: true } : c);
}

/** Whether a page's bookings point at each other so much that following it all would never end: each may name others, which are read in its place, ten deep. A real one comes to a few hundred parts. */
export function tangled(html: string): boolean {
  if (!/application\/ld\+json|itemscope/i.test(html)) return false;
  type Thing = Record<string, unknown>; const all = new Set<Thing>(), named = new Map<string, Thing>(), sizes = new Map<unknown, number[]>(), thing = (v: unknown): v is Thing => !!v && typeof v === 'object';
  const been = new Map<unknown, number>();
  // (one that many others hold is looked in once, and again only from nearer the top)
  const look = (v: unknown, deep: number): void => { if (deep > 14 || !thing(v) || (been.get(v) ?? 99) <= deep) return; been.set(v, deep); if (!Array.isArray(v)) { all.add(v); if (typeof v['@id'] === 'string' && Object.keys(v).length > 1 && !named.has(v['@id'])) named.set(v['@id'], v); } for (const x of Object.values(v)) look(x, deep + 1); };
  const size = (v: unknown, deep: number): number => {
    if (!thing(v) || deep > 10) return 1; const x = !Array.isArray(v) && typeof v['@id'] === 'string' && Object.keys(v).length === 1 ? named.get(v['@id']) ?? v : v, had = sizes.get(x) ?? []; if (had[deep] !== undefined) return had[deep];
    sizes.set(x, had); return had[deep] = 1 + Object.values(x).reduce<number>((n, y) => n + size(y, deep + 1), 0);
  };
  for (const root of [...jsonLd(html), ...microdata(html)]) look(root, 0); for (const x of all) if (size(x, 0) > 5000) return true; return false;
}

const COLS = ['account', 'id', 'message', 'sender', 'kind', 'title', 'sub', 'starts', 'ends', 'zone', 'place', 'lat', 'lon', 'dest_lat', 'dest_lon', 'ref', 'from_place', 'to_place', 'from_city', 'city', 'status', 'rule', 'mailed', 'proved'] as const;
const KEEP = `INSERT INTO bookings (${COLS.join(', ')}) VALUES (${marks(COLS.length)}) ON CONFLICT (account, id) DO UPDATE SET ${COLS.slice(2).map((c) => `${c} = excluded.${c}`).join(', ')} WHERE excluded.mailed >= bookings.mailed AND excluded.proved >= bookings.proved`;
async function booked(env: Env, r: Read, not: Not, list: Booking[]): Promise<Chip[]> {
  if (!list.length) return []; const { account, message, now, letter } = r, sender = letter.from.address, own = (id: string) => id.split('~')[0]!, ids = [...new Set(list.map((b) => own(b.id)))];
  const { results } = await env.DB.prepare(`SELECT id, sender, proved FROM bookings WHERE account = ?1 AND id IN (${marks(ids.length, 2)})`).bind(account, ...ids).all<{ id: string; sender: string; proved: number }>(), had = new Map(results.map((x) => [x.id, x])), proved = Number(letter.proof.from === 'proved');
  const chips: Chip[] = [], ops: D1PreparedStatement[] = [];
  for (const b of list) {
    const id = own(b.id), cancelled = b.status === 'cancelled';
    // (someone who knows a booking's reference, or an invitation's id, never changes or cancels another sender's; nor does one that only says it's from them, when what's here surely was)
    // (nor is a new one made of what they get wrong. One that's here already still hears when it moves, or is called off)
    if (had.has(id) ? !sameSender(had.get(id)!.sender, sender) || had.get(id)!.proved > proved : await not.off('booking', b.kind)) continue;
    const title = clip(b.title, 200) || 'Booking', zone = okZone(b.tz) ? b.tz! : r.zone;
    if (b.override) {
      ops.push(env.DB.prepare('INSERT INTO occasions (account, series, was, message, sender, starts, ends, off, title, mailed) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10) ON CONFLICT (account, series, was) DO UPDATE SET message = ?4, sender = ?5, starts = ?6, ends = ?7, off = ?8, title = ?9, mailed = ?10 WHERE ?10 >= occasions.mailed AND (occasions.sender = ?5 OR EXISTS (SELECT 1 FROM bookings WHERE account = ?1 AND id = ?2))')
        .bind(account, id, b.override.rid, message, sender, b.start, b.end, Number(cancelled), title, letter.at));
      if (b.start) chips.push({ kind: 'booking', say: `${title}, ${date(b.start, zone)}${cancelled ? ' (cancelled)' : ''}`, ref: `booking:${id}` }); continue;
    }
    if (b.start === null) { if (cancelled) { ops.push(env.DB.prepare("UPDATE bookings SET status = 'cancelled', message = ?3, mailed = ?4 WHERE account = ?1 AND id = ?2 AND mailed <= ?4").bind(account, id, message, letter.at)); chips.push({ kind: 'booking', say: `${title} (cancelled)`, ref: `booking:${id}` }); } continue; }
    chips.push({ kind: 'booking', say: `${title}, ${date(b.start, zone)}${cancelled ? ' (cancelled)' : ''}`, ref: `booking:${id}` });
    const last = b.rule ? lastOf(b.rule.r, { wall: b.rule.w, zone: b.rule.z, ex: b.rule.ex, rd: b.rule.rd }) : b.start; if (last !== null && last + (b.rule?.dur ?? (b.end ?? b.start) - b.start) < now - 12 * HOUR) continue;
    const row: Record<(typeof COLS)[number], unknown> = {
      account, id, message, sender, kind: b.kind, title, sub: clip(b.sub, 300), starts: b.start, ends: b.end, zone, place: b.place ? clip(b.place.name, 200) : null, lat: b.place?.lat ?? null, lon: b.place?.lon ?? null, dest_lat: b.dest?.lat ?? null, dest_lon: b.dest?.lon ?? null,
      ref: b.ref ? clip(b.ref, 80) : null, from_place: b.from ? clip(b.from, 60) : null, to_place: b.to ? clip(b.to, 60) : null, from_city: b.fromCity ? clip(b.fromCity, 60) : null, city: b.city ? clip(b.city, 60) : null, status: b.status, rule: b.rule ? JSON.stringify(b.rule) : null, mailed: letter.at, proved,
    };
    ops.push(env.DB.prepare(KEEP).bind(...COLS.map((c) => row[c])));
  }
  if (ops.length) await together(env.DB, ops); return chips;
}

interface ParcelRow { account: string; id: string; message: string; sender: string; shop: string; carrier: string; carrier_key: string | null; base: string; stage: number; win_from: number | null; win_to: number | null; due: number | null; delivered: number | null; note: string; ref: string; number: string; mailed: number; return_by: number | null }
const STAGE = ['Ordered', 'On its way', 'Out for delivery', 'Delivered'], PCOLS = ['account', 'id', 'message', 'sender', 'shop', 'carrier', 'carrier_key', 'base', 'stage', 'win_from', 'win_to', 'due', 'delivered', 'note', 'ref', 'number', 'mailed', 'return_by'] as const;
async function parcelled(env: Env, r: Read, not: Not, list: Parcel[]): Promise<Chip[]> {
  const chips: Chip[] = [], { account, message, letter, now } = r, sender = letter.from.address, courier = courierOf(sender)?.key;
  // (one parcel's emails come from its shop and from its courier. Anyone else who has its number never joins in)
  const agrees = (x: ParcelRow, p: Parcel) => sameSender(x.sender, sender) || (!!courier && courier === x.carrier_key) || (!!p.carrierKey && courierOf(x.sender)?.key === p.carrierKey);
  for (const p of list) {
    let others = false; const pick = async (where: string, v: string) => { const { results } = await env.DB.prepare(`SELECT * FROM parcels WHERE account = ?1 AND ${where} = ?2 ORDER BY mailed DESC LIMIT 5`).bind(account, v).all<ParcelRow>(), x = results.find((y) => agrees(y, p) && (where === 'ref' || !y.shop || !p.shop || lower(y.shop) === lower(p.shop))) ?? null; others ||= !x && results.length > 0; return x; };
    const had = (p.ref ? await pick('ref', p.ref) : null) ?? (p.order ? await pick('number', p.order) : null), newer = !had || letter.at >= had.mailed, shop = had?.shop || clip(p.shop, 80);
    // (by the earliest day it's known to have been ordered)
    const back = [had?.return_by ?? null, returnBy(shop, p.orderedAt, r.zone)].filter((t) => t !== null), last = back.length ? Math.min(...back) : null;
    if (!had && (await not.off('parcel') || (p.stage === 3 && (p.deliveredAt ?? letter.at) < now - 18 * HOUR && (last ?? 0) < now))) continue;
    const id = had?.id ?? `parcel-${await hashOf((p.ref ? `ref|${p.ref}` : p.order ? `order|${p.order}|${lower(p.shop)}` : `msg|${message}`) + (others ? `|${siteOf(sender)}` : ''))}`;
    const stage = !had ? p.stage : had.stage === 3 || p.stage === 3 ? 3 : p.failed && newer ? 1 : Math.max(had.stage, p.stage), dated = newer && p.due !== null;
    const x: ParcelRow = {
      account, id, stage, message: newer ? message : had!.message, sender: newer ? sender : had!.sender, mailed: newer ? letter.at : had!.mailed, shop, return_by: last, carrier: (newer && p.carrier ? clip(p.carrier, 80) : had?.carrier) || clip(p.carrier, 80), carrier_key: newer && p.carrierKey ? p.carrierKey : had?.carrier_key ?? p.carrierKey, base: newer && p.base ? p.base : had?.base || p.base,
      win_from: dated ? p.window?.from ?? null : had?.win_from ?? null, win_to: dated ? p.window?.to ?? null : had?.win_to ?? null, due: dated ? p.due : had?.due ?? null, delivered: stage === 3 ? had?.delivered ?? p.deliveredAt ?? letter.at : null, note: newer ? clip(p.note, 200) : had!.note, ref: had?.ref || p.ref.slice(0, 80), number: had?.number || p.order.slice(0, 80),
    };
    await env.DB.prepare(`INSERT INTO parcels (${PCOLS.join(', ')}) VALUES (${marks(PCOLS.length)}) ON CONFLICT (account, id) DO UPDATE SET ${PCOLS.slice(2).map((c) => `${c} = excluded.${c}`).join(', ')}`).bind(...PCOLS.map((c) => x[c])).run();
    const when = p.window ? `${date(p.window.from, r.zone)}, ${clock(p.window.from, r.zone)} to ${clock(p.window.to, r.zone)}` : p.due ? date(p.due, r.zone) : '';
    chips.push({ kind: 'parcel', say: `${clip(x.shop || x.carrier, 60) || 'Parcel'}: ${p.stage < 3 && when ? `due ${when}` : lower(STAGE[p.stage] ?? 'on its way')}`, ref: `parcel:${id}` });
  }
  return chips;
}
/** Companies whose customers have addresses at the same name. */
const SHARED = new Set(['virginmedia.com', 'sky.com']);
const oneSender = (a: string, b: string) => sameSender(a, b) && (a === b || !SHARED.has(siteOf(a)) || [a, b].every((x) => lower(x).split('@').at(-1) !== siteOf(x)));
/** What a bill came to, among those its sender's usual is worked out from. (By the site it's from, so one company's are together whatever it calls itself; and a trial costs nothing yet) */
export const counted = (db: D1Database, account: string, id: string, sender: string) => db.prepare("INSERT INTO paid (account, payee, at, pence, kind, per, category) SELECT account, ?3, due, amount, kind, per, category FROM bills WHERE account = ?1 AND id = ?2 AND kind <> 'trial' ON CONFLICT DO NOTHING").bind(account, id, siteOf(sender));
/** It stays while another of theirs that's right came to the same on the same day. */
export const uncounted = (db: D1Database, account: string, id: string, sender: string) => db.prepare(`DELETE FROM paid WHERE account = ?1 AND payee = ?3 AND EXISTS (SELECT 1 FROM bills b WHERE b.account = ?1 AND b.id = ?2 AND b.due = paid.at AND b.amount = paid.pence AND NOT EXISTS (
  SELECT 1 FROM bills x WHERE x.account = ?1 AND x.id <> ?2 AND x.payee = b.payee AND x.due = b.due AND x.amount = b.amount AND x.kind <> 'trial' AND NOT EXISTS (SELECT 1 FROM misread WHERE account = ?1 AND instr(' ' || ref || ' ', ' bill:' || x.id || ' ') > 0)))`).bind(account, id, siteOf(sender));
/** A little over a year of them: enough for last year's. */
const YEAR = 400 * DAY, usually = (past: Paid[] | undefined, b: { amount: number; due: number }) => { const { usual } = compare(past ?? [], b.due); return usual === b.amount ? null : usual; };
async function billed(env: Env, r: Read, not: Not, list: ReturnType<typeof billsOf>): Promise<Chip[]> {
  const sound = list.filter((b) => Number.isSafeInteger(b.amount) && b.amount > 0 && Number.isFinite(b.due)); if (!sound.length) return [];
  const db = env.DB, { account } = r, sender = r.letter.from.address, named = await Promise.all(sound.map(async (b) => { const key = [b.key, b.kind, b.account, dayIn(b.due, 'UTC')].join('|').toLowerCase(); return [`bill-${await hashOf(key)}`, `bill-${await hashOf(`${key}|${sender}`)}`] as const; })), all = named.flat();
  // (someone else's word on the same bill is another bill: only whoever sent it first can change it)
  const had = new Map((await db.prepare(`SELECT id, sender FROM bills WHERE account = ?1 AND id IN (${marks(all.length, 2)})`).bind(account, ...all).all<{ id: string; sender: string }>()).results.map((x) => [x.id, x.sender])), good: { b: (typeof sound)[number]; id: string }[] = [];
  for (const [i, b] of sound.entries()) { const [own, other] = named[i]!, id = had.has(own) && !oneSender(had.get(own)!, sender) ? other : own; if (had.has(id) || !await not.off('bill', b.kind)) good.push({ b, id }); } if (!good.length) return [];
  const refs = await not.refs(), counts = (id: string) => !refs.has(`bill:${id}`);
  await together(db, [...good.flatMap(({ b, id }) => [...(counts(id) ? [uncounted(db, account, id, sender)] : []), db.prepare('INSERT INTO bills (account, id, message, sender, kind, payee, category, amount, due, auto, per, number, mailed) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13) ON CONFLICT (account, id) DO UPDATE SET message = ?3, sender = ?4, payee = ?6, category = ?7, amount = ?8, due = ?9, auto = ?10, per = ?11, mailed = ?13 WHERE ?13 >= bills.mailed')
    .bind(account, id, r.message, sender, b.kind, clip(b.sender, 80), clip(b.cat, 60), b.amount, b.due, Number(b.auto), b.per, b.account || null, r.letter.at), ...(counts(id) ? [counted(db, account, id, sender)] : [])]), db.prepare('DELETE FROM paid WHERE account = ?1 AND at < ?2').bind(account, r.now - YEAR)]);
  const { results: past } = await db.prepare('SELECT at, pence, kind, per FROM paid WHERE account = ?1 AND payee = ?2 ORDER BY at').bind(account, siteOf(sender)).all<Paid>();
  return good.map(({ b, id }): Chip => { const usual = usually(past, b); return { kind: 'bill', say: `${pounds(b.amount)}${b.kind === 'trial' ? ', trial ends' : b.auto ? ', taken' : ', due'} ${date(b.due, r.zone)}${usual ? ` (usually ${pounds(usual)})` : ''}`, ref: `bill:${id}` }; });
}

/* ---- telling core ---- */
interface BookingRow extends Omit<Leg, 'start_at' | 'end_at' | 'hidden'> { starts: number; ends: number | null; title: string; sub: string; zone: string; ref: string | null; rule: string | null }
interface Occasion { series: string; was: number; starts: number | null; ends: number | null; off: number; title: string }
interface BillRow { id: string; sender: string; kind: string; payee: string; category: string; amount: number; due: number; auto: number }
interface Kept { r: Rule | null; w: Wall; z: string; ad: boolean; dur: number | null; ex: (number | string)[]; rd: number[] }
type Repeat = NonNullable<ItemData['event']['repeat']>;
type Said = { item: Found; /** when it's over; null for one with no end */ until: number | null };

/** A rule InFlite can keep as one repeating event, when it means exactly the same; null when it doesn't. */
export function simple(k: Kept): Repeat | null {
  const { r, w } = k; if (!r?.freq || k.rd.length || r.bysetpos.length || r.interval > 99 || r.byday.some((b) => b.n) || (r.count ?? 0) > 999) return null;
  const today = (new Date(Date.UTC(w.y, w.mo - 1, w.d)).getUTCDay() + 6) % 7 + 1, onDate = !r.bymonthday.length || (r.bymonthday.length === 1 && r.bymonthday[0] === w.d), inMonth = !r.bymonth.length || (r.bymonth.length === 1 && r.bymonth[0] === w.mo);
  const base = { interval: r.interval, ...(r.count ? { count: r.count } : {}), ...(r.until ? { until: untilOf(r.until, k) } : {}) };
  if (r.freq === 'WEEKLY') { const on = (r.byday.length ? r.byday.map((b) => b.wd || 7) : [today]).sort((a, b) => a - b); return r.bymonthday.length || r.bymonth.length || !on.includes(today) || (r.interval > 1 && on.length > 1 && r.wkst !== 1) ? null : { every: 'week', ...base, ...(on.length > 1 ? { on } : {}) }; }
  if (r.byday.length) return null;
  if (r.freq === 'DAILY') return r.bymonthday.length || r.bymonth.length ? null : { every: 'day', ...base };
  if (r.freq === 'MONTHLY') return onDate && !r.bymonth.length ? { every: 'month', ...base } : null;
  return onDate && inMonth && (!r.bymonthday.length || r.bymonth.length) ? { every: 'year', ...base } : null;
}
/** The last day it may fall on: the day of UNTIL, or the one before when it's gone by the time of day it happens. */
function untilOf(u: string, k: Kept): string {
  const day = `${u.slice(0, 4)}-${u.slice(4, 6)}-${u.slice(6, 8)}`; if (u.length === 8 || k.ad) return day;
  const at = u.endsWith('Z') ? Date.UTC(Number(u.slice(0, 4)), Number(u.slice(4, 6)) - 1, Number(u.slice(6, 8)), Number(u.slice(9, 11)), Number(u.slice(11, 13)), Number(u.slice(13, 15))) : midnight(day, k.z) + Number(u.slice(9, 11)) * HOUR + Number(u.slice(11, 13)) * 6e4;
  const wall = zoneParts(at, k.z), last = dayIn(at, k.z); return wall.hh * 60 + wall.mi >= k.w.hh * 60 + k.w.mi ? last : dayIn(midnight(last, k.z) - HOUR, k.z);
}
const whole = (starts: number, ends: number | null, zone: string) => { const day = dayIn(starts, zone); if (midnight(day, zone) !== starts) return null; if (ends === null) return null; const last = dayIn(ends, zone); return ends === midnight(last, zone, 1) - 1 ? { day, last } : null; };
/** An event at these times: whole days when that's what they are. */
function event(b: BookingRow, ref: string, title: string, starts: number, ends: number | null, more: Partial<ItemData['event']> = {}): Found {
  const d = whole(starts, ends, b.zone), notes = [b.sub, b.ref && `Reference ${b.ref}`].filter(Boolean).join('\n');
  return { type: 'event', ref, title: title || 'Booking', readonly: true, from: FROM, ...(d ? { allDay: d.day, ...(d.last > d.day ? { allDayUntil: d.last } : {}) } : { starts: iso(starts), ...(ends !== null && ends > starts ? { ends: iso(ends) } : {}) }), data: { zone: b.zone, except: [], ...(b.place ? { location: b.place } : {}), ...(notes ? { notes } : {}), ...more }, ...(more.repeat ? {} : { clear: ['repeat'] }) };
}
function bookingItems(b: BookingRow, occasions: Occasion[], now: number, once = false, since?: number): Said[] {
  const ref = `booking:${b.id}`, k = once ? null : parsed<Kept | null>(b.rule, null); if (!k) return [{ item: event(b, ref, b.title, b.starts, b.ends), until: b.ends ?? b.starts }];
  const mine = occasions.filter((o) => o.series === b.id), out: Said[] = [], long = b.ends === null ? null : b.ends - b.starts, named = (was: number) => `${ref}~${dayIn(was, k.z)}`;
  // (an exception to a whole-day event is a day, which is written as midnight in no zone at all)
  const when = (t: number) => k.ad ? `${dayIn(t, k.z)}T00:00:00.000Z` : iso(t), left = (x: number | string) => typeof x === 'number' ? when(x) : k.ad ? `${x.slice(0, 4)}-${x.slice(4, 6)}-${x.slice(6, 8)}T00:00:00.000Z` : iso(zonedMs(Number(x.slice(0, 4)), Number(x.slice(4, 6)), Number(x.slice(6, 8)), k.w.hh, k.w.mi, 0, k.z));
  const repeat = simple(k), ends = lastOf(k.r, { wall: k.w, zone: k.z, ex: k.ex, rd: k.rd });
  if (repeat) out.push({ item: event(b, ref, b.title, b.starts, b.ends, { repeat, except: [...new Set([...k.ex.map(left), ...mine.map((o) => when(o.was))])].sort().slice(-500) }), until: ends === null ? null : ends + (long ?? 0) });
  else for (const d of expand(k.r, { wall: k.w, zone: k.z, from: Math.min(since ?? now, now - DAY), to: now + 120 * DAY, ex: k.ex, rd: k.rd, max: since === undefined ? 60 : 400 })) if (!mine.some((o) => o.was === d.start)) out.push({ item: event(b, named(d.start), b.title, d.start, long === null ? null : d.start + long), until: d.start + (long ?? 0) });
  for (const o of mine) if (!o.off && o.starts !== null) { const e = o.ends ?? (long === null ? null : o.starts + long); out.push({ item: event(b, named(o.was), o.title || b.title, o.starts, e), until: e ?? o.starts }); }
  return out;
}
const PART: Record<string, ItemData['trip']['parts'][number]['kind']> = { flight: 'flight', train: 'train', bus: 'coach', hotel: 'stay', car: 'car', event: 'activity' };
const part = (b: BookingRow): ItemData['trip']['parts'][number] => {
  const at = (place: string | null, city: string | null) => [city, place].filter((x, i, a) => x && a.indexOf(x) === i).join(', '), from = TRAVEL.has(b.kind) ? at(b.from_place, b.from_city) : b.place, to = TRAVEL.has(b.kind) ? at(b.to_place, b.city) : '';
  return { id: b.id.slice(0, 40), kind: PART[b.kind] ?? 'other', title: b.title.slice(0, 200), starts: iso(b.starts), ...(b.ends !== null && b.ends > b.starts ? { ends: iso(b.ends) } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}), ...(b.ref ? { reference: b.ref } : {}), ...(b.sub ? { notes: b.sub } : {}) };
};
/** how many bookings trips are looked for among, and how many repeats no simple rule can say are counted out: any more are there all the same, each by itself */
const TOGETHER = 250, ODD = 100, LONG = 60 * DAY;
/** Everything of an account's that belongs in its day, as core keeps it. `since`: from further back than sixty days ago. `wrong`: as if these were what's been said to be wrong. */
export async function wantedOf(env: Env, account: string, zone: string, now: number, o: { since?: number; wrong?: ReadonlySet<string> } = {}): Promise<Said[]> {
  const ask = <T>(sql: string, ...v: unknown[]) => env.DB.prepare(sql).bind(account, ...v).all<T>().then((r) => r.results), long = Math.min(o.since ?? now, now - LONG);
  const [refs, allBookings, occasions, allParcels, allBills, paid] = await Promise.all([
    o.wrong ?? wrongOf(env.DB, account).then((w) => w.refs), ask<BookingRow>("SELECT * FROM bookings WHERE account = ?1 AND status <> 'cancelled' AND (rule IS NOT NULL OR coalesce(ends, starts) >= ?2) ORDER BY mailed, id LIMIT 1000", long - LONG), ask<Occasion>('SELECT o.* FROM occasions o JOIN bookings b ON b.account = o.account AND b.id = o.series AND b.sender = o.sender WHERE o.account = ?1 ORDER BY o.was LIMIT 2000'),
    ask<ParcelRow>('SELECT * FROM parcels WHERE account = ?1 AND ((stage < 3 AND coalesce(win_from, due) IS NOT NULL AND mailed >= ?2) OR return_by >= ?3) LIMIT 500', long, now), ask<BillRow>('SELECT * FROM bills WHERE account = ?1 AND due >= ?2 LIMIT 500', long),
    ask<Paid & { payee: string }>('SELECT payee, at, pence, kind, per FROM paid WHERE account = ?1 ORDER BY at DESC LIMIT 2000'),
  ]), right = <T extends { id: string }>(kind: Chip['kind'], all: T[]) => all.filter((x) => !refs.has(`${kind}:${x.id}`)), bookings = right('booking', allBookings), parcels = right('parcel', allParcels), bills = right('bill', allBills);
  const past = new Map<string, Paid[]>(); for (const p of paid.reverse()) { const some = past.get(p.payee); if (some) some.push(p); else past.set(p.payee, [p]); }
  // (what's been here longest first, so that new ones never push out the rest)
  const odd = bookings.filter((b) => { const k = parsed<Kept | null>(b.rule, null); return k && !simple(k); }), once = new Set(odd.slice(ODD).map((b) => b.id)), inOrder = (a: BookingRow, b: BookingRow) => a.starts - b.starts || (a.id < b.id ? -1 : 1);
  const by = new Map(bookings.map((b) => [b.id, b])), trips = tripsOf(bookings.filter((b) => !b.rule && (b.ends ?? b.starts) - b.starts <= LONG).slice(0, TOGETHER).sort(inOrder).map((b): Leg => ({ ...b, start_at: b.starts, end_at: b.ends, hidden: 0 }))), travelling = new Set(trips.flatMap((t) => t.items.slice(0, 100)));
  const from = (f: Found, until: number | null): Said => ({ item: f, until });
  return [
    // (trips are looked for among bookings from further back, so that one's still whole until all of it is that long ago, and its way home never there besides)
    ...trips.filter((t) => t.end >= long).map((t) => from({ type: 'trip', ref: `trip:${t.id}`, title: clip(t.name, 200) || 'Trip', readonly: true, from: FROM, starts: iso(t.start), ends: iso(Math.max(t.start, t.end)), data: { place: clip(t.destination.name, 200), parts: t.items.slice(0, 100).flatMap((id) => { const b = by.get(id); return b ? [part(b)] : []; }) } }, t.end)),
    ...bookings.filter((b) => !travelling.has(b.id) && (b.rule !== null || (b.ends ?? b.starts) >= long)).sort(inOrder).flatMap((b) => bookingItems(b, occasions, now, once.has(b.id), o.since)),
    ...parcels.filter((p) => p.stage < 3 && (p.win_from ?? p.due) !== null).map((p) => {
      const track = p.carrier_key ? trackOf(p.carrier_key, p.ref, p.number, p.base) : null, notes = [[STAGE[p.stage], p.carrier].filter(Boolean).join(' · '), p.note, (p.ref || p.number) && `Reference ${p.ref || p.number}`, track && /^https:\/\//.test(track) && track].filter(Boolean).join('\n'), day = dayIn(p.due ?? p.win_from!, zone);
      return from({ type: 'event', ref: `parcel:${p.id}`, title: `Parcel from ${p.shop || p.carrier || 'a shop'}`, readonly: true, from: FROM, ...(p.win_from !== null ? { starts: iso(p.win_from), ...(p.win_to !== null && p.win_to > p.win_from ? { ends: iso(p.win_to) } : {}) } : { allDay: day }), data: { notes } }, p.win_to ?? p.win_from ?? midnight(day, zone, 1));
    }),
    // (once its day is over there's nothing left to do about it, so it doesn't stay as something late)
    ...parcels.filter((p) => p.return_by !== null && p.return_by >= now).map((p) => from({ type: 'task', ref: `return:${p.id}`, title: `Last day to send back ${p.shop}`, readonly: true, from: FROM, data: { due: dayIn(p.return_by!, zone), notes: p.ref || p.number ? `Reference ${p.ref || p.number}` : '' } }, null)),
    ...bills.map((b) => { const usual = usually(past.get(siteOf(b.sender)), b); return from({ type: 'money', ref: `bill:${b.id}`, title: b.payee || 'A bill', readonly: true, from: FROM, data: { kind: b.kind === 'bill' ? 'bill' : 'subscription', amount: -Math.abs(b.amount), currency: 'GBP', payee: [b.payee, b.kind === 'trial' && 'free trial ends', b.auto && 'pays itself', usual && `Usually ${pounds(usual)}`].filter(Boolean).join(' · '), due: dayIn(b.due, zone), category: b.category } }, b.due + DAY); }),
  ];
}
/** Something said to be wrong, or, with `back`, not wrong after all. */
export interface Turn { ref: string; back: boolean }
/** All that's different in their day for it, however long ago: the thing itself, a trip it was part of, each date of a repeat. */
async function turned(env: Env, account: string, zone: string, now: number, { ref, back }: Turn): Promise<{ items: Said[]; gone: string[] }> {
  const [kind = '', id = ''] = [ref.slice(0, ref.indexOf(':')), ref.slice(ref.indexOf(':') + 1)], [table, at] = { bill: ['bills', 'due'], parcel: ['parcels', 'mailed'] }[kind] ?? ['bookings', 'starts'], { refs: wrong } = await wrongOf(env.DB, account), was = new Set(wrong); if (back) { was.add(ref); wrong.delete(ref); } else { was.delete(ref); wrong.add(ref); }
  const since = (await env.DB.prepare(`SELECT ${at} AS t FROM ${table} WHERE account = ?1 AND id = ?2`).bind(account, id).first<number>('t') ?? now) - LONG, [before, after] = await Promise.all([was, wrong].map((w) => wantedOf(env, account, zone, now, { since, wrong: w }))), had = new Map(before!.map((x) => [x.item.ref, JSON.stringify(x.item)]));
  // (a repeat that began before the message about it came was never there on the days before that, so those don't come back)
  const came = back ? (await env.DB.prepare('SELECT min(at) AS t FROM messages WHERE account = ?1 AND instr(found, ?2) > 0').bind(account, JSON.stringify(ref)).first<number>('t') ?? now) - DAY : 0;
  const items = after!.filter((x) => had.get(x.item.ref) !== JSON.stringify(x.item) && !(x.item.ref.startsWith(`${ref}~`) && x.until! < came)); for (const x of after!) had.delete(x.item.ref);
  // (one that's been delivered, or called off, isn't among those, but what it was may still be there)
  return { items, gone: [...had.keys(), ...(back ? [] : [ref, ...(kind === 'parcel' ? [`return:${id}`] : [])])] };
}
/** What's changed since core was last told, as jobs small enough for the queue. Once they're on it, `done` remembers. */
export async function changed(env: Env, account: string, zone: string, now: number, turn?: Turn): Promise<{ jobs: FoundJob[]; done(): Promise<void> }> {
  const [near, { results: had }, also] = await Promise.all([wantedOf(env, account, zone, now), env.DB.prepare('SELECT ref, hash, until FROM told WHERE account = ?1').bind(account).all<{ ref: string; hash: string; until: number | null }>(), turn ? turned(env, account, zone, now, turn) : { items: [], gone: [] }]);
  const nearby = new Set(near.map((w) => w.item.ref)), want = [...near, ...also.items.filter((w) => !nearby.has(w.item.ref))];
  const old = new Map(had.map((t) => [t.ref, t])), refs = new Set(want.map((w) => w.item.ref)), fresh = (await Promise.all(want.map(async (w) => ({ ...w, hash: await hashText(JSON.stringify(w.item)) })))).filter((w) => old.get(w.item.ref)?.hash !== w.hash);
  // (over, it stays where it was. Only what was called off, or never came to be, is taken away)
  const left = had.filter((t) => !refs.has(t.ref)), gone = [...new Set([...left.filter((t) => t.until === null || t.until >= now - DAY).map((t) => t.ref), ...also.gone.filter((g) => !refs.has(g))])], jobs: FoundJob[] = [];
  let part: Found[] = [], n = 0; const put = (g: string[] = []) => { if (part.length || g.length) jobs.push({ do: 'found', account, items: part, ...(g.length ? { gone: g } : {}) }); part = []; n = 0; };
  for (const w of fresh) { const size = JSON.stringify(w.item).length * 3; if (n + size > 90_000) put(); part.push(w.item); n += size; } put(gone.slice(0, 200)); for (let i = 200; i < gone.length; i += 200) put(gone.slice(i, i + 200));
  return { jobs, async done() {
    const ops = [...fresh.map((w) => env.DB.prepare('INSERT INTO told (account, ref, hash, until) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (account, ref) DO UPDATE SET hash = ?3, until = ?4').bind(account, w.item.ref, w.hash, w.until)), ...left.map((t) => env.DB.prepare('DELETE FROM told WHERE account = ?1 AND ref = ?2').bind(account, t.ref))];
    for (let i = 0; i < ops.length; i += 100) await env.DB.batch(ops.slice(i, i + 100));
  } };
}
/** Whether their mailbox is on its way here, or back. Until Day has been brought into line (./old), telling it anything would have it all there twice. */
export async function crossing(db: D1Database, account: string): Promise<boolean> { const c = await crossedOf(db, account); return !!c && (c.state === 'going back' || ((c.state === 'switching' || c.state === 'on') && !c.told)); }
/** Tells core what's changed, if anything has. `off`: though they haven't got Mail any more, since a mailbox of theirs has just gone. */
export async function publish(env: Env, account: string, now: number, turn?: Turn, off = false): Promise<void> {
  if (await crossing(env.DB, account) || !off && !await hasMail(env, account)) return;
  const zone = (await env.DB.prepare('SELECT zone FROM accounts WHERE account = ?1').bind(account).first<string>('zone')) ?? 'Europe/London', { jobs, done } = await changed(env, account, okZone(zone) ? zone : 'Europe/London', now, turn);
  // (cut short, and then put back as it was, some of it may have been told all the same: so it's as if none of that had been, and it's told again)
  if (turn) await env.DB.prepare("UPDATE told SET hash = '' WHERE account = ?1 AND ref IN (SELECT value FROM json_each(?2))").bind(account, JSON.stringify(jobs.flatMap((j) => [...j.items.map((i) => i.ref), ...j.gone ?? []]))).run();
  for (const j of jobs) await env.FOUND.send(j); await done();
}
