// What a message holds besides its words, and what core is told of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { data, type Found, type FoundJob } from '@inflite/contract';
import { eml, proved, world, type World } from './fakes.ts';
import { DAY } from '../src/env.ts';
import { publish } from '../src/found.ts';

const start = async () => { const w = world(); await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } }); return w; };
const told = (w: World) => { const now = new Map<string, Found>(); for (const j of w.jobs as FoundJob[]) if (j.do === 'found') { for (const i of j.items) { data[i.type].strict().parse(i.data); now.set(i.ref, { ...now.get(i.ref), ...i } as Found); } for (const g of j.gone ?? []) now.delete(g); } return now; };
const stamp = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d+/g, ''), day = (t: number) => stamp(t).slice(0, 8);
/** The coming Monday, a week or more away, at ten in London when there's no summer time to think of. */
const soon = (() => { const d = new Date(Date.now() + 8 * DAY); d.setUTCHours(10, 0, 0, 0); while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1); return +d; })();
const invite = (o: { uid?: string; method?: string; from?: string; lines: string[]; id?: string; date?: string }) => eml({ From: `Tom Reed <${o.from ?? 'tom@reed.example'}>`, Subject: 'Invitation', ...(o.date ? { Date: o.date } : {}), 'Content-Type': 'multipart/alternative; boundary=b', body: `--b\nContent-Type: text/plain\n\nYou’re invited\n--b\nContent-Type: text/calendar; charset=utf-8; method=${o.method ?? 'REQUEST'}\n\nBEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//x//y\nMETHOD:${o.method ?? 'REQUEST'}\nBEGIN:VEVENT\nUID:${o.uid ?? 'one@reed.example'}\nDTSTAMP:20260101T000000Z\n${o.lines.join('\n')}\nEND:VEVENT\nEND:VCALENDAR\n--b--` });
const first = async (w: World) => (await w.t.ok(w.ada, 'mail.list', { query: {} })).threads;

test('an invitation goes in the day, moves when it’s moved, and goes when it’s called off', async () => {
  const w = await start(), at = (t: number, more: string[] = []) => ['SUMMARY:Team lunch\\, all welcome', `DTSTART:${stamp(t)}`, `DTEND:${stamp(t + 36e5)}`, 'LOCATION:Bell & Crown', ...more];
  await w.deliver(invite({ lines: at(soon) }), 'ada@me.inflite.ai'); let [i, ...rest] = [...told(w).values()]; assert.equal(rest.length, 0); assert.ok(i?.type === 'event'); assert.deepEqual([i.title, i.starts, i.ends, i.data.location, i.readonly], ['Team lunch, all welcome', new Date(soon).toISOString(), new Date(soon + 36e5).toISOString(), 'Bell & Crown', true]);
  assert.match((await first(w))[0]!.found[0]!.say, /^Team lunch, all welcome, \d+ \w+$/); const { ref } = i; assert.equal((await first(w))[0]!.found[0]!.ref, ref, 'the line in the list knows which item it became');
  await w.deliver(invite({ lines: at(soon + DAY, ['SEQUENCE:1']) }), 'ada@me.inflite.ai'); [i, ...rest] = [...told(w).values()]; assert.equal(rest.length, 0); assert.deepEqual([i!.ref, i!.starts], [ref, new Date(soon + DAY).toISOString()]);
  const n = w.jobs.length; await publish(w.env, 'acc_ada', Date.now()); assert.equal(w.jobs.length, n, 'nothing new, nothing said');
  await w.deliver(invite({ from: 'mallory@bad.example', method: 'CANCEL', lines: at(soon + DAY, ['STATUS:CANCELLED']) }), 'ada@me.inflite.ai'); assert.equal(told(w).size, 1, 'a stranger can’t call it off');
  await w.deliver(invite({ method: 'CANCEL', lines: at(soon + DAY, ['STATUS:CANCELLED', 'SEQUENCE:2']) }), 'ada@me.inflite.ai'); assert.equal(told(w).size, 0); assert.ok((await first(w)).some((t) => t.found.some((c) => /\(cancelled\)$/.test(c.say))));
});
test('an old invitation that arrives late doesn’t undo a newer one', async () => {
  const w = await start(), at = (t: number) => ['SUMMARY:Review', `DTSTART:${stamp(t)}`, `DTEND:${stamp(t + 36e5)}`], old = new Date(Date.now() - DAY).toUTCString();
  await w.deliver(invite({ lines: at(soon + DAY) }), 'ada@me.inflite.ai'); await w.deliver(invite({ lines: at(soon), date: old }), 'ada@me.inflite.ai'); assert.equal([...told(w).values()][0]!.starts, new Date(soon + DAY).toISOString());
});
test('one that repeats is one event that repeats, less the days it’s off and with the one that moved', async () => {
  const w = await start(), local = `${day(soon)}T100000`, lines = ['SUMMARY:Stand-up', `DTSTART;TZID=Europe/London:${local}`, `DTEND;TZID=Europe/London:${day(soon)}T101500`, 'RRULE:FREQ=WEEKLY;BYDAY=MO;COUNT=8', `EXDATE;TZID=Europe/London:${day(soon + 7 * DAY)}T100000`];
  await w.deliver(invite({ uid: 'weekly@reed.example', lines }), 'ada@me.inflite.ai'); let l = [...told(w).values()]; assert.equal(l.length, 1); const e = l[0]!; assert.ok(e.type === 'event'); assert.deepEqual([e.data.repeat, e.data.zone, e.data.except?.length], [{ every: 'week', interval: 1, count: 8 }, 'Europe/London', 1]);
  await w.deliver(invite({ uid: 'weekly@reed.example', lines: ['SUMMARY:Stand-up', `RECURRENCE-ID;TZID=Europe/London:${day(soon + 14 * DAY)}T100000`, `DTSTART;TZID=Europe/London:${day(soon + 15 * DAY)}T140000`, `DTEND;TZID=Europe/London:${day(soon + 15 * DAY)}T141500`] }), 'ada@me.inflite.ai');
  l = [...told(w).values()]; assert.equal(l.length, 2); const again = l.find((x) => x.ref === e.ref)!, moved = l.find((x) => x.ref !== e.ref)!; assert.ok(again.type === 'event' && again.data.except?.length === 2); assert.equal(new Date(moved.starts!).toISOString().slice(0, 10), new Date(soon + 15 * DAY).toISOString().slice(0, 10));
});
test('a repeat no simple rule can say is its next dates, which move on by themselves', async () => {
  const w = await start(); await w.deliver(invite({ uid: 'odd@reed.example', lines: ['SUMMARY:Book club', `DTSTART:${stamp(soon)}`, `DTEND:${stamp(soon + 36e5)}`, 'RRULE:FREQ=MONTHLY;BYDAY=1MO'] }), 'ada@me.inflite.ai');
  const l = [...told(w).values()]; assert.ok(l.length >= 3 && l.length <= 6, `${l.length}`); assert.ok(l.every((x) => x.type === 'event' && !x.data.repeat && new Date(x.starts!).getUTCDate() <= 7 || x.starts === new Date(soon).toISOString()));
  await publish(w.env, 'acc_ada', Date.now() + 70 * DAY); assert.ok(Math.max(...[...told(w).values()].map((x) => Date.parse(x.starts!))) > Math.max(...l.map((x) => Date.parse(x.starts!))));
});
test('a whole day stays a whole day', async () => {
  const w = await start(); await w.deliver(invite({ uid: 'day@reed.example', lines: ['SUMMARY:Away', `DTSTART;VALUE=DATE:${day(soon)}`, `DTEND;VALUE=DATE:${day(soon + 2 * DAY)}`] }), 'ada@me.inflite.ai'); const e = [...told(w).values()][0]!, d = (t: number) => new Date(t).toISOString().slice(0, 10); assert.ok(e.type === 'event'); assert.deepEqual([e.allDay, e.allDayUntil, e.starts], [d(soon), d(soon + DAY), undefined]);
});

const flight = (o: { ref?: string; from: string; to: string; at: number }) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'http://schema.org', '@type': 'FlightReservation', reservationNumber: o.ref ?? 'ABC123', reservationStatus: 'http://schema.org/ReservationConfirmed', underName: { '@type': 'Person', name: 'Ada Marsh' }, reservationFor: { '@type': 'Flight', flightNumber: '815', airline: { '@type': 'Airline', name: 'Example Air', iataCode: 'EX' }, departureAirport: { '@type': 'Airport', name: `${o.from} Airport`, iataCode: o.from }, departureTime: new Date(o.at).toISOString(), arrivalAirport: { '@type': 'Airport', name: `${o.to} Airport`, iataCode: o.to }, arrivalTime: new Date(o.at + 3 * 36e5).toISOString() } })}</script><p>Your booking</p>`;
test('flights there and back are one trip', async () => {
  const w = await start(), send = (html: string) => w.deliver(eml({ From: 'Example Air <no-reply@air.example>', Subject: 'Your booking', 'Authentication-Results': proved('air.example'), 'Content-Type': 'text/html; charset=utf-8', body: html }), 'ada@me.inflite.ai');
  await send(flight({ from: 'LHR', to: 'LIS', at: soon })); await send(flight({ ref: 'XYZ789', from: 'LIS', to: 'LHR', at: soon + 5 * DAY })); const l = [...told(w).values()], trip = l.find((x) => x.type === 'trip'); assert.ok(trip?.type === 'trip', JSON.stringify(l.map((x) => x.ref))); assert.equal(l.length, 1, 'not in the day twice');
  assert.equal(trip.data.parts.length, 2); assert.deepEqual(trip.data.parts.map((p) => [p.kind, p.reference]), [['flight', 'ABC123'], ['flight', 'XYZ789']]);
});
test('a parcel or a bill is only believed from the address it says; one found is put in the day', async () => {
  const w = await start(), due = soon, when = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(due), bill = (auth: string | null) => eml({ From: 'Exampleton Council <counciltax@exampleton.gov.uk>', Subject: 'Your council tax bill is ready', 'Authentication-Results': auth, 'Content-Type': 'text/html; charset=utf-8', body: `<script type="application/ld+json">${JSON.stringify({ '@context': 'http://schema.org', '@type': 'Invoice', accountId: '4471', provider: { '@type': 'Organization', name: 'Exampleton Council' }, paymentDueDate: new Date(due).toISOString().slice(0, 10), totalPaymentDue: { '@type': 'PriceSpecification', price: 84.2, priceCurrency: 'GBP' } })}</script><p>Your bill is ready. Amount due: £84.20. Payment due by ${when}.</p>` });
  await w.deliver(bill(null), 'ada@me.inflite.ai'); assert.equal(told(w).size, 0); await w.deliver(bill(proved('exampleton.gov.uk')), 'ada@me.inflite.ai');
  const b = [...told(w).values()][0]; assert.ok(b?.type === 'money', JSON.stringify([...told(w)])); assert.deepEqual([b.title, b.data.amount, b.data.due], ['Exampleton Council', -8420, new Date(due).toISOString().slice(0, 10)]); assert.equal((await first(w)).flatMap((t) => t.found)[0]!.ref, b.ref); assert.match((await first(w)).flatMap((t) => t.found)[0]!.say, /^£84\.20, due/);
});
test('what a conversation held goes from the day when it’s binned for good, or put in Spam', async () => {
  const w = await start(); await w.deliver(invite({ lines: ['SUMMARY:Trap', `DTSTART:${stamp(soon)}`, `DTEND:${stamp(soon + 36e5)}`] }), 'ada@me.inflite.ai'); assert.equal(told(w).size, 1); const [t] = await first(w); await w.t.ok(w.ada, 'mail.change', { params: { id: t!.id }, body: { box: 'spam' } }); await w.t.settled(); assert.equal(told(w).size, 0);
});
test('if the queue isn’t there, core is told the next time', async () => {
  const w = await start(); w.mood.queue = false; await w.deliver(invite({ lines: ['SUMMARY:Later', `DTSTART:${stamp(soon)}`, `DTEND:${stamp(soon + 36e5)}`] }), 'ada@me.inflite.ai'); assert.equal((await first(w)).length, 1); assert.equal(told(w).size, 0); w.mood.queue = true; await publish(w.env, 'acc_ada', Date.now()); assert.equal(told(w).size, 1);
});

/* ---- odd ones, through the real readers ---- */
const cpu = async (f: () => Promise<unknown>) => { const t = process.cpuUsage(); await f(); const u = process.cpuUsage(t); return (u.user + u.system) / 1000; };
const page = (from: string, html: string, o: Record<string, string> = {}) => eml({ From: from, Subject: 'Hello', 'Authentication-Results': proved(from.replace(/^.*@|>$/g, '')), 'Content-Type': 'text/html; charset=utf-8', body: html, ...o });
test('a bill is changed only by whoever sent it, though its account and its day are the same', async () => {
  const w = await start(), invoice = (from: string, price: number, ago = 0) => w.deliver(page(from, `<script type="application/ld+json">${JSON.stringify({ '@context': 'http://schema.org', '@type': 'Invoice', accountId: '4471', provider: { name: 'x' }, paymentDueDate: new Date(soon).toISOString().slice(0, 10), totalPaymentDue: { price, priceCurrency: 'GBP' } })}</script>`, { Date: new Date(Date.now() - ago * DAY).toUTCString() }), 'ada@me.inflite.ai'), owed = () => [...told(w).values()].map((b) => b.type === 'money' ? b.data.amount : 0).sort((a, b) => a! - b!);
  await invoice('bills@email.virginmedia.com', 30, 3); await invoice('reminders@email.virginmedia.com', 31, 2); assert.deepEqual(owed(), [-3100], 'a reminder from the same company');
  await invoice('someone@virginmedia.com', 9, 1); assert.deepEqual(owed(), [-3100, -900]); await invoice('bills@email.virginmedia.com', 32); assert.deepEqual(owed(), [-3200, -900]);
});
test('a parcel’s number from another courier is another parcel', async () => {
  const w = await start(), say = (from: string, what: string) => w.deliver(page(from, `<p>${what}</p><p>Tracking number 1234567890123456</p>`), 'ada@me.inflite.ai'), when = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(Date.now() + DAY);
  await say('no-reply@royalmail.com', `Your parcel is on its way. It will be delivered on ${when}.`); const n = await w.env.DB.prepare('SELECT stage, sender FROM parcels').all<{ stage: number; sender: string }>(); assert.equal(n.results.length, 1);
  await say('no-reply@evri.com', 'Your parcel has been delivered.'); await say('no-reply@royalmail.example', 'Your parcel has been delivered.'); const [mine] = (await w.env.DB.prepare("SELECT stage FROM parcels WHERE sender LIKE '%@royalmail.com'").all<{ stage: number }>()).results; assert.equal(mine!.stage, n.results[0]!.stage);
});
test('bookings that name each other round and round are left alone, and the message is kept', async () => {
  const many = (n: number) => Array.from({ length: 30 }, () => ({ '@id': `n${n}` })), html = `<script type="application/ld+json">${JSON.stringify([{ '@type': 'FlightReservation', '@id': 'a', reservationFor: many(0) }, ...Array.from({ length: 12 }, (_, i) => ({ '@id': `n${i}`, name: 'x', part: many(i + 1) }))])}</script><p>Hi`;
  const w = await start(); assert.ok(await cpu(() => w.deliver(page('x@air.example', html), 'ada@me.inflite.ai')) < 3000); assert.equal((await first(w)).length, 1); assert.equal(told(w).size, 0);
  await w.deliver(page('no-reply@air.example', flight({ from: 'LHR', to: 'LIS', at: soon }).replace('"reservationFor":{', '"reservationFor":{"@id":"f1","provider":{"@id":"f1"},')), 'ada@me.inflite.ai'); assert.equal(told(w).size, 1, 'one that does it sensibly is read');
});
test('hundreds of bookings are soon gone through, and those here first stay', async () => {
  const w = await start(), put = (id: string, o: { kind?: string; rule?: object; mailed: number; city?: string }) => w.env.DB.prepare("INSERT INTO bookings (account, id, message, sender, kind, title, sub, starts, ends, zone, city, from_place, to_place, status, rule, mailed) VALUES ('acc_ada', ?1, 'm', 'x@y.example', ?2, 'B', '', ?3, ?3, 'Europe/London', ?4, ?5, ?6, 'confirmed', ?7, ?8)").bind(id, o.kind ?? 'booking', soon, o.city ?? null, `A${id}`, `B${id}`, o.rule ? JSON.stringify(o.rule) : null, o.mailed).run();
  const rule = (r: object, y = 2026) => ({ r: { freq: 'DAILY', interval: 1, count: null, until: null, byday: [], bymonthday: [], bymonth: [], bysetpos: [], wkst: 1, ...r }, w: { y, mo: 1, d: 1, hh: 9, mi: 0, ss: 0 }, z: 'Europe/London', ad: false, dur: 36e5, ex: [], rd: [] });
  await put('club', { rule: rule({ freq: 'MONTHLY', byday: [{ n: 2, wd: 2 }] }), mailed: 1 }); await put('home', { kind: 'flight', mailed: 2, city: 'Lisbon' });
  for (let i = 0; i < 600; i++) await put(`f${i}`, { kind: 'flight', mailed: 100 + i, city: `${'É'.repeat(50)}${i}` }); for (let i = 0; i < 600; i++) await put(`r${i}`, { rule: rule({ count: 9999, bysetpos: [1] }, 1995), mailed: 1000 + i });
  // (processor time, so it's as slow as the machine: two or three seconds here, and up to six on a busy one of GitHub's)
  const took = await cpu(() => publish(w.env, 'acc_ada', Date.now())); assert.ok(took < 10_000, `${Math.round(took)} ms`); const all = [...told(w).values()]; assert.ok(all.filter((x) => x.ref.startsWith('booking:club~')).length >= 3); assert.ok(all.some((x) => x.ref === 'trip:trip-home')); assert.ok(all.some((x) => x.ref === 'booking:r300'), 'one of the last is there once');
});
test('one time moved in a series that hasn’t come yet stays with whoever said so first', async () => {
  const w = await start(), moved = (from: string, h: number) => w.deliver(invite({ uid: 'wait@reed.example', from, lines: ['SUMMARY:Class', `RECURRENCE-ID:${stamp(soon + 7 * DAY)}`, `DTSTART:${stamp(soon + 7 * DAY + h * 36e5)}`, `DTEND:${stamp(soon + 7 * DAY + (h + 1) * 36e5)}`] }), 'ada@me.inflite.ai');
  await moved('tom@reed.example', 2); await moved('someone@other.example', 9); await w.deliver(invite({ uid: 'wait@reed.example', lines: ['SUMMARY:Class', `DTSTART:${stamp(soon)}`, `DTEND:${stamp(soon + 36e5)}`, 'RRULE:FREQ=WEEKLY;COUNT=4'] }), 'ada@me.inflite.ai');
  assert.ok([...told(w).values()].some((x) => x.starts === new Date(soon + 7 * DAY + 2 * 36e5).toISOString()));
});
