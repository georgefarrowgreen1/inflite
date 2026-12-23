// What the first generation's Mail found for the day: trips and bookings, parcels on their way, and bills to pay.
// It reads mail by rules and keeps the mail itself; this only ever sees the few facts it took from it.
import { connector, Refused, TryLater, type Found, type ItemData } from '@inflite/contract';
import { ask } from './lib/gen1.ts';
import { differing, type Marks } from './lib/since.ts';
import { clip, cursorOf, titled } from './lib/text.ts';
import { addDays, dayIn, iso, zoneNamed } from './lib/time.ts';

interface Booking { id: string; kind: string; title: string; sub?: string | null; start: number; end?: number | null; tz?: string | null; place?: { name?: string } | null; ref?: string | null; trip?: string | null; was?: number | null; next?: { start: number; cancelled?: boolean; was?: number }[] }
interface Trip { id: string; name: string; start: number; end: number; destination?: { name?: string } | null; items: string[] }
interface Parcel { id: string; shop: string; carrier?: string | null; stage: number; window?: { from: number; to: number } | null; due?: number | null; track?: string | null; ref?: string | null; returnBy?: number | null }
interface Bill { id: string; kind: string; sender: string; cat?: string | null; amount?: number | null; due?: number | null; auto?: boolean; usual?: number | null }
interface MailCard { state: string; ahead?: Booking[]; trips?: Trip[]; parcels?: Parcel[]; bills?: Bill[] }
interface Day { v?: number; tz?: string; cards?: { mail?: MailCard } }
type Part = ItemData['trip']['parts'][number];
const KIND: Record<string, Part['kind']> = { flight: 'flight', train: 'train', bus: 'coach', hotel: 'stay', car: 'car', event: 'activity', restaurant: 'other', booking: 'other' }, STAGE = ['Ordered', 'Shipped', 'Out for delivery', 'Delivered'];
const lines = (...all: (string | null | undefined | false)[]) => all.filter(Boolean).join('\n'), real = (t: number | null | undefined): t is number => typeof t === 'number' && t > 0 && t < 4e12, pounds = (p: number) => `£${(p / 100).toFixed(2)}`;
const zoned = (z: string | null | undefined) => { const n = zoneNamed(z ?? undefined); return n ? { zone: n } : {}; };

/** A repeat's date there is called after its day, `<series>~20261224`, and so are the next few it brings here, so that one keeps its name once it's near enough to be shown by itself. Where that isn't how its own reads, they're called after it and when they start. */
function namer(b: Booking): (n: { start: number; was?: number | null }) => string {
  const [, series, own] = /^(.+~)(\d{8})$/.exec(b.id) ?? [], zone = zoneNamed(b.tz ?? undefined) ?? 'UTC', of = (n: { start: number; was?: number | null }) => dayIn(zone, n.was ?? n.start).replaceAll('-', '');
  return series && of(b) === own ? (n) => `booking:${series}${of(n)}` : (n) => `booking:${b.id}~${n.start}`;
}
function booking(b: Booking): Found[] {
  const one = (start: number, end: number | null | undefined, ref: string): Found => ({ type: 'event', ref, title: titled(b.title, 'Booking'), readonly: true, starts: iso(start), ...(real(end) && end > start ? { ends: iso(end) } : {}), from: 'From your mail', data: { ...zoned(b.tz), location: clip(b.place?.name, 300), notes: lines(clip(b.sub, 500), b.ref && `Reference ${clip(b.ref, 80)}`) } });
  const long = real(b.end) ? b.end - b.start : 0, named = namer(b);
  return [one(b.start, b.end, `booking:${b.id}`), ...(b.next ?? []).filter((n) => !n.cancelled && real(n.start) && n.start !== b.start).map((n) => one(n.start, n.start + long, named(n)))];
}
/** Each once: every date of a repeat brings the same next few with it, those that are here by themselves among them. */
function bookings(all: Booking[]): Found[] {
  const each = all.map(booking), had = new Set<string>(), key = (f: Found) => `${f.title}\n${f.starts}`; for (const [own] of each) had.add(key(own!));
  return [...each.map(([own]) => own!), ...each.flatMap(([, ...next]) => next).filter((f) => !had.has(key(f)) && had.add(key(f)))];
}
const part = (b: Booking): Part => ({ id: b.id.slice(0, 40), kind: KIND[b.kind] ?? 'other', title: clip(b.title, 200) || 'Booking', starts: iso(b.start), ...(real(b.end) && b.end > b.start ? { ends: iso(b.end) } : {}), ...(b.place?.name ? { from: clip(b.place.name, 200) } : {}), ...(b.ref ? { reference: clip(b.ref, 80) } : {}), ...(b.sub ? { notes: clip(b.sub, 2000) } : {}) });
const trip = (t: Trip, all: Map<string, Booking>): Found => ({ type: 'trip', ref: `trip:${t.id}`, title: titled(t.name, 'Trip'), readonly: true, starts: iso(t.start), ends: iso(Math.max(t.end, t.start)), from: 'From your mail', data: { place: clip(t.destination?.name, 200), parts: t.items.flatMap((id) => { const b = all.get(id); return b ? [part(b)] : []; }) } });
function parcel(p: Parcel, zone: string): Found[] {
  const out: Found[] = [], from = p.window?.from ?? p.due, shop = titled(p.shop, 'A shop'), track = p.track && /^https:\/\/[^\s"'<>]{1,400}$/.test(p.track) ? p.track : null;
  if (real(from) && p.stage < 3) {
    const notes = lines(`${STAGE[p.stage] ?? 'On its way'}${p.carrier ? ` · ${clip(p.carrier, 60)}` : ''}`, p.ref && `Reference ${clip(p.ref, 80)}`, track);
    out.push({ type: 'event', ref: `parcel:${p.id}`, title: `Parcel from ${shop}`, readonly: true, from: 'From your mail', ...(p.window ? { starts: iso(p.window.from), ...(p.window.to > p.window.from ? { ends: iso(p.window.to) } : {}) } : { allDay: dayIn(zone, from) }), data: { notes } });
  }
  if (real(p.returnBy)) out.push({ type: 'task', ref: `return:${p.id}`, title: `Last day to send back ${shop}`, readonly: true, from: 'From your mail', data: { due: dayIn(zone, p.returnBy), notes: lines(p.ref && `Reference ${clip(p.ref, 80)}`) } });
  return out;
}
function bill(b: Bill, zone: string): Found[] {
  if (!Number.isSafeInteger(b.amount)) return [];
  const kind = b.kind === 'bill' ? 'bill' : 'subscription', name = titled(b.sender, 'A bill'), change = b.usual && b.amount! !== b.usual ? `Usually ${pounds(b.usual)}` : '';
  return [{ type: 'money', ref: `bill:${b.id}`, title: name, readonly: true, from: 'From your mail', data: { kind, amount: -Math.abs(b.amount!), currency: 'GBP', payee: clip([name, b.kind === 'trial' && 'free trial ends', b.auto && 'pays itself', change].filter(Boolean).join(' · '), 200), ...(real(b.due) ? { due: dayIn(zone, b.due) } : {}), ...(b.cat ? { category: clip(b.cat, 60) } : {}) }, ...(real(b.due) ? {} : { clear: ['due'] }) }];
}

export default connector({
  id: 'gen1-day', name: 'InFlite Today', kind: 'inflite', gives: 'Trips, parcels and bills your mail knows about', label: 'From your mail',
  signIn: { how: 'none' }, reads: ['trip', 'event', 'task', 'money'], hosts: [], every: 15,
  async pull({ since, api }) {
    const day = (await ask<Day>(api, '/api/account/today/cards?v=2')).body, mail = day.cards?.mail, zone = zoneNamed(day.tz) ?? api.zone, c = cursorOf<{ marks: Marks }>(since);
    // (Mail not answering in time looks the same as not having Mail at all, so nothing is taken away on the strength of it)
    if (!mail || mail.state !== 'ok') { if (day.v !== 2 && !c.marks) throw new TryLater(120, 'the day couldn’t be put together'); return { items: [], cursor: since }; }
    const all = new Map((mail.ahead ?? []).filter((b) => real(b.start)).map((b) => [b.id, b])), trips = (mail.trips ?? []).filter((t) => real(t.start) && real(t.end)), travelling = new Set(trips.flatMap((t) => t.items)), marks = c.marks ?? {};
    const items = [...trips.map((t) => trip(t, all)), ...bookings([...all.values()].filter((b) => !travelling.has(b.id))), ...(mail.parcels ?? []).flatMap((p) => parcel(p, zone)), ...(mail.bills ?? []).flatMap((b) => bill(b, zone))];
    // (a list that isn't there was switched off; one that's empty has nothing in it. Either way what it had has gone, but only from today on: last week's train was still caught)
    const d = await differing(marks, items, addDays(dayIn(zone, +api.now), -1));
    return { items: d.items, gone: d.gone, cursor: JSON.stringify({ marks: d.marks }) };
  },
  async push({ change: c }) { if (c.did === 'made') return; throw new Refused('cannot', 'This came from your mail. Change it in Mail.'); },
});
