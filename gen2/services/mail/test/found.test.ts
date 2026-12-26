// What a message holds besides its words, and what core is told of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { data, type Found, type FoundJob } from '@inflite/contract';
import { eml, proved, world, type World } from './fakes.ts';
import { DAY, HOUR } from '../src/env.ts';
import { publish } from '../src/found.ts';
import { tick } from '../src/timer.ts';

const start = async () => { const w = world(); await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } }); return w; };
const told = (w: World) => { const now = new Map<string, Found>(); for (const j of w.jobs as FoundJob[]) if (j.do === 'found') { for (const i of j.items) { data[i.type].strict().parse(i.data); now.set(i.ref, { ...now.get(i.ref), ...i } as Found); } for (const g of j.gone ?? []) now.delete(g); } return now; };
const stamp = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d+/g, ''), day = (t: number) => stamp(t).slice(0, 8);
/** The coming Monday, a week or more away, at ten in London when there's no summer time to think of. */
const soon = (() => { const d = new Date(Date.now() + 8 * DAY); d.setUTCHours(10, 0, 0, 0); while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1); return +d; })();
const invite = (o: { uid?: string; method?: string; from?: string; lines: string[]; id?: string; date?: string }) => eml({ From: `Tom Reed <${o.from ?? 'tom@reed.example'}>`, Subject: 'Invitation', ...(o.date ? { Date: o.date } : {}), 'Content-Type': 'multipart/alternative; boundary=b', body: `--b\nContent-Type: text/plain\n\nYou’re invited\n--b\nContent-Type: text/calendar; charset=utf-8; method=${o.method ?? 'REQUEST'}\n\nBEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//x//y\nMETHOD:${o.method ?? 'REQUEST'}\nBEGIN:VEVENT\nUID:${o.uid ?? 'one@reed.example'}\nDTSTAMP:20260101T000000Z\n${o.lines.join('\n')}\nEND:VEVENT\nEND:VCALENDAR\n--b--` });
const first = async (w: World) => (await w.t.ok(w.ada, 'mail.list', { query: {} })).threads;

test('an invitation goes in the day, moves when it’s moved, and goes when it’s called off', async () => {
  const w = await start(), at = (t: number, more: string[] = []) => ['SUMMARY:Team lunch\\, all welcome', `DTSTART:${stamp(t)}`, `DTEND:${stamp(t + 36e5)}`, 'LOCATION:Bell & Crown', ...more];
  await w.deliver(invite({ lines: at(soon) }), 'ada@inflite.ai'); let [i, ...rest] = [...told(w).values()]; assert.equal(rest.length, 0); assert.ok(i?.type === 'event'); assert.deepEqual([i.title, i.starts, i.ends, i.data.location, i.readonly], ['Team lunch, all welcome', new Date(soon).toISOString(), new Date(soon + 36e5).toISOString(), 'Bell & Crown', true]);
  assert.match((await first(w))[0]!.found[0]!.say, /^Team lunch, all welcome, \d+ \w+$/); const { ref } = i; assert.equal((await first(w))[0]!.found[0]!.ref, ref, 'the line in the list knows which item it became');
  await w.deliver(invite({ lines: at(soon + DAY, ['SEQUENCE:1']) }), 'ada@inflite.ai'); [i, ...rest] = [...told(w).values()]; assert.equal(rest.length, 0); assert.deepEqual([i!.ref, i!.starts], [ref, new Date(soon + DAY).toISOString()]);
  const n = w.jobs.length; await publish(w.env, 'acc_ada', Date.now()); assert.equal(w.jobs.length, n, 'nothing new, nothing said');
  await w.deliver(invite({ from: 'mallory@bad.example', method: 'CANCEL', lines: at(soon + DAY, ['STATUS:CANCELLED']) }), 'ada@inflite.ai'); assert.equal(told(w).size, 1, 'a stranger can’t call it off');
  await w.deliver(invite({ method: 'CANCEL', lines: at(soon + DAY, ['STATUS:CANCELLED', 'SEQUENCE:2']) }), 'ada@inflite.ai'); assert.equal(told(w).size, 0); assert.ok((await first(w)).some((t) => t.found.some((c) => /\(cancelled\)$/.test(c.say))));
});
test('an old invitation that arrives late doesn’t undo a newer one', async () => {
  const w = await start(), at = (t: number) => ['SUMMARY:Review', `DTSTART:${stamp(t)}`, `DTEND:${stamp(t + 36e5)}`], old = new Date(Date.now() - DAY).toUTCString();
  await w.deliver(invite({ lines: at(soon + DAY) }), 'ada@inflite.ai'); await w.deliver(invite({ lines: at(soon), date: old }), 'ada@inflite.ai'); assert.equal([...told(w).values()][0]!.starts, new Date(soon + DAY).toISOString());
});
test('one that repeats is one event that repeats, less the days it’s off and with the one that moved', async () => {
  const w = await start(), local = `${day(soon)}T100000`, lines = ['SUMMARY:Stand-up', `DTSTART;TZID=Europe/London:${local}`, `DTEND;TZID=Europe/London:${day(soon)}T101500`, 'RRULE:FREQ=WEEKLY;BYDAY=MO;COUNT=8', `EXDATE;TZID=Europe/London:${day(soon + 7 * DAY)}T100000`];
  await w.deliver(invite({ uid: 'weekly@reed.example', lines }), 'ada@inflite.ai'); let l = [...told(w).values()]; assert.equal(l.length, 1); const e = l[0]!; assert.ok(e.type === 'event'); assert.deepEqual([e.data.repeat, e.data.zone, e.data.except?.length], [{ every: 'week', interval: 1, count: 8 }, 'Europe/London', 1]);
  await w.deliver(invite({ uid: 'weekly@reed.example', lines: ['SUMMARY:Stand-up', `RECURRENCE-ID;TZID=Europe/London:${day(soon + 14 * DAY)}T100000`, `DTSTART;TZID=Europe/London:${day(soon + 15 * DAY)}T140000`, `DTEND;TZID=Europe/London:${day(soon + 15 * DAY)}T141500`] }), 'ada@inflite.ai');
  l = [...told(w).values()]; assert.equal(l.length, 2); const again = l.find((x) => x.ref === e.ref)!, moved = l.find((x) => x.ref !== e.ref)!; assert.ok(again.type === 'event' && again.data.except?.length === 2); assert.equal(new Date(moved.starts!).toISOString().slice(0, 10), new Date(soon + 15 * DAY).toISOString().slice(0, 10));
});
test('a repeat no simple rule can say is its next dates, which move on by themselves', async () => {
  const w = await start(); await w.deliver(invite({ uid: 'odd@reed.example', lines: ['SUMMARY:Book club', `DTSTART:${stamp(soon)}`, `DTEND:${stamp(soon + 36e5)}`, 'RRULE:FREQ=MONTHLY;BYDAY=1MO'] }), 'ada@inflite.ai');
  const l = [...told(w).values()]; assert.ok(l.length >= 3 && l.length <= 6, `${l.length}`); assert.ok(l.every((x) => x.type === 'event' && !x.data.repeat && new Date(x.starts!).getUTCDate() <= 7 || x.starts === new Date(soon).toISOString()));
  await publish(w.env, 'acc_ada', Date.now() + 70 * DAY); assert.ok(Math.max(...[...told(w).values()].map((x) => Date.parse(x.starts!))) > Math.max(...l.map((x) => Date.parse(x.starts!))));
});
test('a whole day stays a whole day', async () => {
  const w = await start(); await w.deliver(invite({ uid: 'day@reed.example', lines: ['SUMMARY:Away', `DTSTART;VALUE=DATE:${day(soon)}`, `DTEND;VALUE=DATE:${day(soon + 2 * DAY)}`] }), 'ada@inflite.ai'); const e = [...told(w).values()][0]!, d = (t: number) => new Date(t).toISOString().slice(0, 10); assert.ok(e.type === 'event'); assert.deepEqual([e.allDay, e.allDayUntil, e.starts], [d(soon), d(soon + DAY), undefined]);
});

const flight = (o: { ref?: string; from: string; to: string; at: number }) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'http://schema.org', '@type': 'FlightReservation', reservationNumber: o.ref ?? 'ABC123', reservationStatus: 'http://schema.org/ReservationConfirmed', underName: { '@type': 'Person', name: 'Ada Marsh' }, reservationFor: { '@type': 'Flight', flightNumber: '815', airline: { '@type': 'Airline', name: 'Example Air', iataCode: 'EX' }, departureAirport: { '@type': 'Airport', name: `${o.from} Airport`, iataCode: o.from }, departureTime: new Date(o.at).toISOString(), arrivalAirport: { '@type': 'Airport', name: `${o.to} Airport`, iataCode: o.to }, arrivalTime: new Date(o.at + 3 * 36e5).toISOString() } })}</script><p>Your booking</p>`;
test('flights there and back are one trip', async () => {
  const w = await start(), send = (html: string) => w.deliver(eml({ From: 'Example Air <no-reply@air.example>', Subject: 'Your booking', 'Authentication-Results': proved('air.example'), 'Content-Type': 'text/html; charset=utf-8', body: html }), 'ada@inflite.ai');
  await send(flight({ from: 'LHR', to: 'LIS', at: soon })); await send(flight({ ref: 'XYZ789', from: 'LIS', to: 'LHR', at: soon + 5 * DAY })); const l = [...told(w).values()], trip = l.find((x) => x.type === 'trip'); assert.ok(trip?.type === 'trip', JSON.stringify(l.map((x) => x.ref))); assert.equal(l.length, 1, 'not in the day twice');
  assert.equal(trip.data.parts.length, 2); assert.deepEqual(trip.data.parts.map((p) => [p.kind, p.reference]), [['flight', 'ABC123'], ['flight', 'XYZ789']]);
  for (const d of [61, 64, 67]) await publish(w.env, 'acc_ada', soon + d * DAY); assert.deepEqual([...told(w).values()], [trip], 'long afterwards it’s still one trip, not that and its way back besides');
});
test('a parcel or a bill is only believed from the address it says; one found is put in the day', async () => {
  const w = await start(), due = soon, when = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(due), bill = (auth: string | null) => eml({ From: 'Exampleton Council <counciltax@exampleton.gov.uk>', Subject: 'Your council tax bill is ready', 'Authentication-Results': auth, 'Content-Type': 'text/html; charset=utf-8', body: `<script type="application/ld+json">${JSON.stringify({ '@context': 'http://schema.org', '@type': 'Invoice', accountId: '4471', provider: { '@type': 'Organization', name: 'Exampleton Council' }, paymentDueDate: new Date(due).toISOString().slice(0, 10), totalPaymentDue: { '@type': 'PriceSpecification', price: 84.2, priceCurrency: 'GBP' } })}</script><p>Your bill is ready. Amount due: £84.20. Payment due by ${when}.</p>` });
  await w.deliver(bill(null), 'ada@inflite.ai'); assert.equal(told(w).size, 0); await w.deliver(bill(proved('exampleton.gov.uk')), 'ada@inflite.ai');
  const b = [...told(w).values()][0]; assert.ok(b?.type === 'money', JSON.stringify([...told(w)])); assert.deepEqual([b.title, b.data.amount, b.data.due], ['Exampleton Council', -8420, new Date(due).toISOString().slice(0, 10)]); assert.equal((await first(w)).flatMap((t) => t.found)[0]!.ref, b.ref); assert.match((await first(w)).flatMap((t) => t.found)[0]!.say, /^£84\.20, due/);
});
test('what a conversation held goes from the day when it’s binned for good, or put in Spam', async () => {
  const w = await start(); await w.deliver(invite({ lines: ['SUMMARY:Trap', `DTSTART:${stamp(soon)}`, `DTEND:${stamp(soon + 36e5)}`] }), 'ada@inflite.ai'); assert.equal(told(w).size, 1); const [t] = await first(w); await w.t.ok(w.ada, 'mail.change', { params: { id: t!.id }, body: { box: 'spam' } }); await w.t.settled(); assert.equal(told(w).size, 0);
});
test('if the queue isn’t there, core is told the next time', async () => {
  const w = await start(); w.mood.queue = false; await w.deliver(invite({ lines: ['SUMMARY:Later', `DTSTART:${stamp(soon)}`, `DTEND:${stamp(soon + 36e5)}`] }), 'ada@inflite.ai'); assert.equal((await first(w)).length, 1); assert.equal(told(w).size, 0); w.mood.queue = true; await publish(w.env, 'acc_ada', Date.now()); assert.equal(told(w).size, 1);
});

/* ---- odd ones, through the real readers ---- */
const cpu = async (f: () => Promise<unknown>) => { const t = process.cpuUsage(); await f(); const u = process.cpuUsage(t); return (u.user + u.system) / 1000; };
const page = (from: string, html: string, o: Record<string, string> = {}) => eml({ From: from, Subject: 'Hello', 'Authentication-Results': proved(from.replace(/^.*@|>$/g, '')), 'Content-Type': 'text/html; charset=utf-8', body: html, ...o });
test('a bill is changed only by whoever sent it, though its account and its day are the same', async () => {
  const w = await start(), invoice = (from: string, price: number, ago = 0) => w.deliver(page(from, `<script type="application/ld+json">${JSON.stringify({ '@context': 'http://schema.org', '@type': 'Invoice', accountId: '4471', provider: { name: 'x' }, paymentDueDate: new Date(soon).toISOString().slice(0, 10), totalPaymentDue: { price, priceCurrency: 'GBP' } })}</script>`, { Date: new Date(Date.now() - ago * DAY).toUTCString() }), 'ada@inflite.ai'), owed = () => [...told(w).values()].map((b) => b.type === 'money' ? b.data.amount : 0).sort((a, b) => a! - b!);
  await invoice('bills@email.virginmedia.com', 30, 3); await invoice('reminders@email.virginmedia.com', 31, 2); assert.deepEqual(owed(), [-3100], 'a reminder from the same company');
  await invoice('someone@virginmedia.com', 9, 1); assert.deepEqual(owed(), [-3100, -900]); await invoice('bills@email.virginmedia.com', 32); assert.deepEqual(owed(), [-3200, -900]);
});
test('a parcel’s number from another courier is another parcel', async () => {
  const w = await start(), say = (from: string, what: string) => w.deliver(page(from, `<p>${what}</p><p>Tracking number 1234567890123456</p>`), 'ada@inflite.ai'), when = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(Date.now() + DAY);
  await say('no-reply@royalmail.com', `Your parcel is on its way. It will be delivered on ${when}.`); const n = await w.env.DB.prepare('SELECT stage, sender FROM parcels').all<{ stage: number; sender: string }>(); assert.equal(n.results.length, 1);
  await say('no-reply@evri.com', 'Your parcel has been delivered.'); await say('no-reply@royalmail.example', 'Your parcel has been delivered.'); const [mine] = (await w.env.DB.prepare("SELECT stage FROM parcels WHERE sender LIKE '%@royalmail.com'").all<{ stage: number }>()).results; assert.equal(mine!.stage, n.results[0]!.stage);
});
test('bookings that name each other round and round are left alone, and the message is kept', async () => {
  const many = (n: number) => Array.from({ length: 30 }, () => ({ '@id': `n${n}` })), html = `<script type="application/ld+json">${JSON.stringify([{ '@type': 'FlightReservation', '@id': 'a', reservationFor: many(0) }, ...Array.from({ length: 12 }, (_, i) => ({ '@id': `n${i}`, name: 'x', part: many(i + 1) }))])}</script><p>Hi`;
  const w = await start(); assert.ok(await cpu(() => w.deliver(page('x@air.example', html), 'ada@inflite.ai')) < 3000); assert.equal((await first(w)).length, 1); assert.equal(told(w).size, 0);
  await w.deliver(page('no-reply@air.example', flight({ from: 'LHR', to: 'LIS', at: soon }).replace('"reservationFor":{', '"reservationFor":{"@id":"f1","provider":{"@id":"f1"},')), 'ada@inflite.ai'); assert.equal(told(w).size, 1, 'one that does it sensibly is read');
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
  const w = await start(), moved = (from: string, h: number) => w.deliver(invite({ uid: 'wait@reed.example', from, lines: ['SUMMARY:Class', `RECURRENCE-ID:${stamp(soon + 7 * DAY)}`, `DTSTART:${stamp(soon + 7 * DAY + h * 36e5)}`, `DTEND:${stamp(soon + 7 * DAY + (h + 1) * 36e5)}`] }), 'ada@inflite.ai');
  await moved('tom@reed.example', 2); await moved('someone@other.example', 9); await w.deliver(invite({ uid: 'wait@reed.example', lines: ['SUMMARY:Class', `DTSTART:${stamp(soon)}`, `DTEND:${stamp(soon + 36e5)}`, 'RRULE:FREQ=WEEKLY;COUNT=4'] }), 'ada@inflite.ai');
  assert.ok([...told(w).values()].some((x) => x.starts === new Date(soon + 7 * DAY + 2 * 36e5).toISOString()));
});

/* ---- the last day to send something back ---- */
const later = (t: number, d: number) => new Date(t + d * DAY).toISOString().slice(0, 10), ld = (o: object) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'http://schema.org', ...o })}</script><p>Hello</p>`;
/** Sent, and come, so many days ago. */
const came = (w: World, d: number, from: string, html: string, to = 'ada@inflite.ai') => w.deliver(page(from, html, { Date: new Date(Date.now() - d * DAY).toUTCString() }), to, undefined, Date.now() - d * DAY);
const order = (o: { days: number; status?: string; at?: number }) => ld({ '@type': 'Order', orderNumber: 'Z-1001', merchant: { '@type': 'Organization', name: 'Zara' }, orderDate: new Date(Date.now() - o.days * DAY).toISOString(), orderStatus: `http://schema.org/${o.status ?? 'OrderProcessing'}` });
const shop = (w: World, html: string, d = 0, from = 'orders@zara.com') => came(w, d, from, html);
test('the last day to send something back is a to-do on its day, stays once it’s been delivered, and goes when that day is over', async () => {
  const w = await start(); await shop(w, order({ days: 5 }), 5); const [t, ...rest] = [...told(w).values()]; assert.equal(rest.length, 0, 'nothing says when it comes, so that isn’t in the day'); assert.ok(t?.type === 'task', JSON.stringify(t)); assert.deepEqual([t.title, t.data.due, t.readonly, t.data.notes], ['Last day to send back Zara', later(Date.now(), 25), true, 'Reference Z-1001']); assert.equal(t.ref, (await first(w))[0]!.found[0]!.ref!.replace('parcel:', 'return:'));
  // (a later word on when it was ordered doesn't give longer to send it back)
  await shop(w, order({ days: 2, status: 'OrderDelivered' })); assert.deepEqual([...told(w).values()].map((x) => x.type === 'task' && x.data.due), [later(Date.now(), 25)]);
  await publish(w.env, 'acc_ada', Date.now() + 24 * DAY); assert.equal(told(w).size, 1); await publish(w.env, 'acc_ada', Date.now() + 27 * DAY); assert.equal(told(w).size, 0, 'it isn’t left there as something late');
});
test('one delivered some time ago is still worth a day to send it back by, while there is one', async () => {
  const read = async (ordered: number, came: number) => { const w = await start(); await w.t.ok({ ...w.ada, via: 'connector' }, 'mail.box', { params: { id: 'con_1' }, body: { address: 'ada@post.example', host: 'gmail.com', state: 'on' } }); await w.ingest(w.ada, page('orders@zara.com', order({ days: ordered, status: 'OrderDelivered' }), { Date: new Date(Date.now() - came * DAY).toUTCString(), 'Authentication-Results': 'mx.google.com; dmarc=pass header.from=zara.com' }), 'con_1', '1'); return w; };
  const w = await read(20, 10); assert.deepEqual([...told(w).keys()].map((r) => r.split(':')[0]), ['return']); const x = await read(60, 40); assert.equal(told(x).size, 0); assert.deepEqual((await x.env.DB.prepare('SELECT id FROM parcels').all()).results, []);
});
test('a shop whose time to send things back isn’t known gives no day for it, and its courier doesn’t take one away', async () => {
  const w = await start(), due = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(Date.now() + 2 * DAY), parcel = (o: object) => ld({ '@type': 'ParcelDelivery', trackingNumber: 'AB123456789GB', carrier: { name: 'Royal Mail' }, expectedArrivalUntil: new Date(Date.now() + 2 * DAY).toISOString(), ...o });
  await shop(w, parcel({ partOfOrder: { '@type': 'Order', orderNumber: '5', merchant: { name: 'Zara' }, orderDate: new Date().toISOString() } })); const had = [...told(w).keys()].map((r) => r.split(':')[0]).sort(); assert.deepEqual(had, ['parcel', 'return']);
  await shop(w, `<p>Your parcel AB123456789GB is out for delivery. It will be delivered on ${due}.</p>`, 0, 'no-reply@royalmail.com'); assert.deepEqual([...told(w).keys()].map((r) => r.split(':')[0]).sort(), had); assert.equal((await w.env.DB.prepare('SELECT count(*) AS n FROM parcels').first<{ n: number }>())!.n, 1);
  const x = await start(); await shop(x, `<p>Your parcel is on its way. It will be delivered on ${due}.</p><p>Tracking number 1234567890123456</p>`, 0, 'no-reply@royalmail.com'); assert.deepEqual([...told(x).keys()].map((r) => r.split(':')[0]), ['parcel']);
});

/* ---- what a bill usually is ---- */
/** A bill for so many pounds, due in so many days, from a company whose bills are read. */
const owes = (w: World, price: number, inDays: number, o: { from?: string; sent?: number; account?: string; to?: string } = {}) => came(w, o.sent ?? Math.max(0, 14 - inDays), o.from ?? 'hello@octopus.energy', ld({ '@type': 'Invoice', accountId: o.account ?? '4471', paymentDueDate: later(Date.now(), inDays), totalPaymentDue: { '@type': 'PriceSpecification', price, priceCurrency: 'GBP' } }), o.to);
const billed = (w: World, inDays: number) => { const b = [...told(w).values()].find((x) => x.type === 'money' && x.data.due === later(Date.now(), inDays)); assert.ok(b?.type === 'money', `${inDays} ${JSON.stringify([...told(w).values()])}`); return b; };
test('“Usually” is said only once there’s a usual, and only when this one’s different', async () => {
  const w = await start(); await owes(w, 42, -50); await owes(w, 42, -20); assert.equal(billed(w, -20).data.payee, 'Octopus Energy', 'one before it isn’t a habit');
  await owes(w, 84.2, 10); assert.deepEqual([billed(w, 10).data.amount, billed(w, 10).data.payee], [-8420, 'Octopus Energy · Usually £42.00']); assert.match((await first(w))[0]!.found[0]!.say, /^£84\.20, due \d+ \w+ \(usually £42\.00\)$/);
  await owes(w, 42, 40); assert.equal(billed(w, 40).data.payee, 'Octopus Energy'); assert.match((await first(w)).flatMap((t) => t.found.map((f) => f.say)).join('\n'), /^£42\.00, due \d+ \w+$/m); assert.equal(billed(w, 10).data.payee, 'Octopus Energy · Usually £42.00', 'what came after it makes no difference to it');
});
test('a bill that’s put right counts once, as what it came to; another company’s, another person’s and one from years ago don’t count at all', async () => {
  const w = await start(), paid = async (who = 'acc_ada') => (await w.env.DB.prepare('SELECT payee, pence FROM paid WHERE account = ?1 ORDER BY at, pence').bind(who).all<{ payee: string; pence: number }>()).results.map((p) => `${p.payee} ${p.pence}`);
  await owes(w, 9, -480, { sent: 490 }); await owes(w, 40, -50, { sent: 64 }); await owes(w, 42, -50, { sent: 62 }); await owes(w, 41, -50, { sent: 63 }); assert.deepEqual(await paid(), ['octopus.energy 4200'], 'the last word on it, whichever came first');
  await owes(w, 30, -20, { from: 'billing@ee.co.uk' }); await w.t.ok(w.tom, 'mail.claim', { body: { name: 'tom' } }); await owes(w, 99, -20, { to: 'tom@inflite.ai' }); assert.deepEqual([await paid(), await paid('acc_tom')], [['octopus.energy 4200', 'ee.co.uk 3000'], ['octopus.energy 9900']]);
  await owes(w, 50, 10); assert.equal(billed(w, 10).data.payee, 'Octopus Energy');
  await owes(w, 28, -20, { sent: 1 }); await owes(w, 30, -20, { from: 'billing@ee.co.uk', account: '9', sent: 2 }); await owes(w, 28, -20, { from: 'billing@ee.co.uk', sent: 1 }); await owes(w, 27, -20, { sent: 0 }); assert.deepEqual(await paid(), ['octopus.energy 4200', 'octopus.energy 2700', 'ee.co.uk 2800', 'ee.co.uk 3000', 'octopus.energy 5000'], 'one of another’s that came to the same on the same day keeps nothing of this one’s');
});

/* ---- "This isn't right" ---- */
const wrong = (w: World, id: string, ref: string, undo?: true) => w.t.call(w.ada, 'mail.wrong', { params: { id }, body: { ref, ...(undo ? { undo } : {}) } }), okay = async (r: ReturnType<typeof wrong>) => { const x = await r; assert.ok(x.ok, JSON.stringify(x)); return (x.body as { thread: { found: { ref?: string }[] } }).thread; };
const lunch = (o: { uid?: string; from?: string; title?: string; at?: number; more?: string[]; date?: string } = {}) => invite({ uid: o.uid, from: o.from, date: o.date, lines: [`SUMMARY:${o.title ?? 'Team lunch'}`, `DTSTART:${stamp(o.at ?? soon)}`, `DTEND:${stamp((o.at ?? soon) + HOUR)}`, ...(o.more ?? [])] });
const found = async (w: World, ref: string) => (await first(w)).find((x) => x.found.some((f) => f.ref === ref)) ?? null, titles = (w: World) => [...told(w).values()].map((x) => x.title).sort(), exactly = (w: World) => [...told(w).values()].map((x) => JSON.stringify(x)).sort();
/** What the messages still say was found in them, without what isn't right. */
const right = async (w: World) => (await chipsOf(w)).flatMap((m) => (JSON.parse(m.found ?? '[]') as { ref?: string; wrong?: true }[]).filter((c) => !c.wrong).map((c) => c.ref));
/** All that's kept, to see that Undo leaves it as it was. */
const kept = async (w: World) => JSON.stringify(await Promise.all(['misread', 'paid', 'bookings', 'parcels', 'bills'].map(async (t) => (await w.env.DB.prepare(`SELECT * FROM ${t} ORDER BY 1, 2, 3`).all()).results)));
const chipsOf = async (w: World) => (await w.env.DB.prepare('SELECT id, found FROM messages WHERE account = ?1 ORDER BY id').bind('acc_ada').all<{ id: string; found: string | null }>()).results;
test('one that isn’t right goes, from Day too, and isn’t found again from that sender; Undo puts it all back as it was', async () => {
  const w = await start(); await w.deliver(lunch(), 'ada@inflite.ai'); const [t] = await first(w), ref = t!.found[0]!.ref!, was = [exactly(w), await chipsOf(w), await kept(w)];
  await okay(wrong(w, t!.id, ref)); assert.equal(told(w).size, 0); assert.deepEqual(await right(w), []);
  assert.equal((await okay(wrong(w, t!.id, ref, true))).found[0]!.ref, ref); assert.deepEqual([exactly(w), await chipsOf(w), await kept(w)], was); assert.deepEqual(await right(w), [ref]);
  await okay(wrong(w, t!.id, ref)); await w.deliver(lunch({ uid: 'two@reed.example', title: 'Another' }), 'ada@inflite.ai'); assert.equal(told(w).size, 0); assert.deepEqual(await right(w), []);
  await w.deliver(lunch({ uid: 'three@lane.example', from: 'maya@lane.example', title: 'Maya’s' }), 'ada@inflite.ai'); await owes(w, 30, 10); assert.equal(told(w).size, 2, 'from someone else, or another kind of thing, is found as before');
  await okay(wrong(w, t!.id, ref, true)); await w.deliver(lunch({ uid: 'four@reed.example', title: 'Once more' }), 'ada@inflite.ai'); assert.deepEqual(titles(w), ['Maya’s', 'Octopus Energy', 'Once more', 'Team lunch']);
});
test('the letter something came in is found by its name, only by whoever it’s to, and not once it’s been deleted', async () => {
  const w = await start(); await w.deliver(lunch(), 'ada@inflite.ai'); await owes(w, 30, 10); const all = await first(w), refs = all.map((t) => [t.found[0]!.ref!, t.id] as const); assert.deepEqual(refs.map(([r]) => r.split(':')[0]).sort(), ['bill', 'booking']);
  for (const [ref, id] of refs) { assert.deepEqual(await w.t.ok(w.ada, 'mail.letter', { query: { ref } }), { thread: id }); assert.deepEqual(await w.t.ok(w.tom, 'mail.letter', { query: { ref } }), { thread: null }); }
  await w.env.DB.prepare('DELETE FROM messages WHERE account = ?1').bind('acc_ada').run(); assert.deepEqual(await w.t.ok(w.ada, 'mail.letter', { query: { ref: refs[0]![0] } }), { thread: null });
  for (const ref of ['trip:1', 'toString:1', 'messages']) { const x = await w.t.call(w.ada, 'mail.letter', { query: { ref } }); assert.equal(!x.ok && x.error.code, 'not_found'); }
});
test('what isn’t right isn’t shown with its conversation: not in the answer, the list or the conversation itself, until it’s put back', async () => {
  const w = await start(); await w.deliver(lunch(), 'ada@inflite.ai'); const [t] = await first(w), ref = t!.found[0]!.ref!, all = async () => [(await first(w))[0]!.found, (await w.t.ok(w.ada, 'mail.thread', { params: { id: t!.id } })).thread.found];
  assert.deepEqual((await okay(wrong(w, t!.id, ref))).found, []); assert.deepEqual(await all(), [[], []]); assert.deepEqual((await okay(wrong(w, t!.id, ref, true))).found, t!.found); assert.deepEqual(await all(), [t!.found, t!.found]);
});
test('what’s still right from the same sender stays, and still moves when it’s moved', async () => {
  const w = await start(); await w.deliver(lunch(), 'ada@inflite.ai'); await w.deliver(lunch({ uid: 'two@reed.example', title: 'Review' }), 'ada@inflite.ai'); const all = await first(w), a = all.find((t) => /lunch/.test(t.found[0]!.say))!, b = all.find((t) => /Review/.test(t.found[0]!.say))!, [one, two] = [a.found[0]!.ref!, b.found[0]!.ref!];
  await okay(wrong(w, a.id, one)); assert.deepEqual(titles(w), ['Review']); await w.deliver(lunch({ uid: 'two@reed.example', title: 'Review', at: soon + DAY, more: ['SEQUENCE:1'] }), 'ada@inflite.ai'); assert.deepEqual([...told(w).values()].map((x) => x.starts), [new Date(soon + DAY).toISOString()]);
  await w.deliver(lunch({ at: soon + 2 * DAY, more: ['SEQUENCE:1'] }), 'ada@inflite.ai'); assert.deepEqual(titles(w), ['Review'], 'the wrong one, sent again, is still wrong');
  await okay(wrong(w, b.id, two)); assert.equal(told(w).size, 0); await okay(wrong(w, b.id, two, true)); await w.deliver(lunch({ uid: 'three@reed.example', title: 'New' }), 'ada@inflite.ai'); assert.deepEqual(titles(w), ['Review'], 'with one of them still wrong, new ones still aren’t looked for');
  await okay(wrong(w, a.id, one, true)); const back = [...told(w).values()].find((x) => x.title === 'Team lunch'); assert.equal(back?.starts, new Date(soon + 2 * DAY).toISOString(), 'what came meanwhile counts'); assert.ok((await first(w)).filter((t) => t.found.some((f) => f.ref === one)).length >= 1);
});
test('a parcel goes with its last day to send it back, wherever it’s mentioned; a bill goes from what’s usual', async () => {
  const w = await start(); await shop(w, order({ days: 1 }), 1); await shop(w, order({ days: 1, status: 'OrderDelivered' })); const [a, b] = await first(w), ref = a!.found[0]!.ref!; assert.ok(a!.id !== b!.id && b!.found[0]!.ref === ref);
  const was = [exactly(w), await chipsOf(w), await kept(w)]; await okay(wrong(w, a!.id, ref)); assert.equal(told(w).size, 0); assert.deepEqual(await right(w), []); await okay(wrong(w, a!.id, ref, true)); assert.deepEqual([exactly(w), await chipsOf(w), await kept(w)], was);
  await owes(w, 42, -50); await owes(w, 420, -20); await owes(w, 42, -5); await owes(w, 50, 10); const odd = billed(w, -20).ref, usual = () => billed(w, 10).data.payee; assert.equal(usual(), 'Octopus Energy · Usually £42.00'); await owes(w, 420, -30); assert.equal(usual(), 'Octopus Energy · Usually £231.00');
  await okay(wrong(w, (await found(w, odd))!.id, odd)); assert.equal(usual(), 'Octopus Energy · Usually £42.00'); await owes(w, 421, -20, { sent: 0 }); assert.equal(usual(), 'Octopus Energy · Usually £42.00', 'nor does it count when it’s sent again');
});
test('one from long ago goes too, and comes back; each date of a repeat, and the trip it was part of', async () => {
  const w = await start(), old = Date.now() - 100 * DAY, put = (o: Record<string, unknown>) => { const all = { account: 'acc_ada', sender: 'tom@reed.example', kind: 'booking', title: 'Old', sub: '', zone: 'Europe/London', status: 'confirmed', mailed: 1, ends: null, rule: null, ...o }, cols = Object.keys(all); return w.env.DB.prepare(`INSERT INTO bookings (${cols.join(', ')}) VALUES (${cols.map((_, i) => `?${i + 1}`).join(', ')})`).bind(...Object.values(all)).run(); };
  await w.deliver(eml(), 'ada@inflite.ai'); const { id } = (await first(w))[0]!, { id: message } = (await w.env.DB.prepare('SELECT id FROM messages').first<{ id: string }>())!, says = (...ids: string[]) => w.env.DB.prepare('UPDATE messages SET found = ?1').bind(JSON.stringify(ids.map((x) => ({ kind: 'booking', say: x, ref: `booking:${x}` })))).run();
  const taken = () => { const all = (w.jobs as FoundJob[]).splice(0).flatMap((j) => j.do === 'found' ? [{ items: j.items, gone: j.gone ?? [] }] : []); return { items: all.flatMap((j) => j.items), gone: all.flatMap((j) => j.gone) }; };
  await put({ id: 'old', message, starts: old - 30 * DAY }); await says('old'); await publish(w.env, 'acc_ada', Date.now()); assert.deepEqual(taken(), { items: [], gone: [] }, 'too long ago to be told of again'); await okay(wrong(w, id, 'booking:old')); assert.deepEqual(taken().gone, ['booking:old']);
  await okay(wrong(w, id, 'booking:old', true)); assert.deepEqual(taken().items.map((x) => x.ref), ['booking:old']);
  await put({ id: 'club', message, starts: old, rule: JSON.stringify({ r: { freq: 'MONTHLY', interval: 1, count: null, until: null, byday: [{ n: 1, wd: 1 }], bymonthday: [], bymonth: [], bysetpos: [], wkst: 1 }, w: { y: new Date(old).getUTCFullYear(), mo: new Date(old).getUTCMonth() + 1, d: new Date(old).getUTCDate(), hh: 9, mi: 0, ss: 0 }, z: 'Europe/London', ad: false, dur: HOUR, ex: [], rd: [] }) });
  await says('club'); await publish(w.env, 'acc_ada', Date.now()); const ahead = taken().items.length; await okay(wrong(w, id, 'booking:club')); const { gone } = taken(); assert.ok(gone.filter((g) => g.startsWith('booking:club~')).length >= ahead + 2, `${ahead} ${gone}`); assert.equal(new Set(gone).size, gone.length);
  const leg = { kind: 'flight', message, mailed: 2 }; await put({ ...leg, id: 'out', starts: old, ends: old + 3 * HOUR, from_place: 'LHR', to_place: 'LIS', city: 'Lisbon' }); await put({ ...leg, id: 'home', starts: old + 5 * DAY, ends: old + 5 * DAY + 3 * HOUR, from_place: 'LIS', to_place: 'LHR', city: 'London' }); await says('out', 'home');
  await okay(wrong(w, id, 'booking:home')); const [trip, ...others] = taken().items; assert.ok(trip?.type === 'trip' && !others.length); assert.deepEqual(trip.data.parts.map((p) => p.id), ['out']); await okay(wrong(w, id, 'booking:home', true)); const again = taken().items[0]; assert.ok(again?.type === 'trip' && again.data.parts.length === 2);
});
test('two that came to the same on the same day stop counting once neither’s right', async () => {
  const w = await start(), paid = async () => (await w.env.DB.prepare('SELECT pence FROM paid').all<{ pence: number }>()).results.map((p) => p.pence); await owes(w, 42, -20); await owes(w, 42, -20, { account: '4472' }); const two = [...told(w).keys()]; assert.equal(two.length, 2); const ids = new Map((await first(w)).map((t) => [t.found[0]!.ref!, t.id])), say = (ref: string, undo?: true) => okay(wrong(w, ids.get(ref)!, ref, undo));
  await say(two[0]!); assert.deepEqual(await paid(), [4200]); await say(two[1]!); assert.deepEqual(await paid(), []); await say(two[0]!, true); assert.deepEqual(await paid(), [4200]);
});
test('a repeat that began long before anyone was asked to it comes back with the dates it had, and no more', async () => {
  const w = await start(), began = soon - 210 * DAY; await w.deliver(lunch({ uid: 'odd@reed.example', title: 'Book club', at: began, more: ['RRULE:FREQ=MONTHLY;BYDAY=1MO'] }), 'ada@inflite.ai'); const [t] = await first(w), ref = t!.found[0]!.ref!, was = exactly(w); assert.ok(was.length >= 3);
  await okay(wrong(w, t!.id, ref)); assert.equal(told(w).size, 0); await okay(wrong(w, t!.id, ref, true)); assert.deepEqual(exactly(w), was);
});
test('only something found in that conversation, and only by whose it is', async () => {
  const w = await start(); await w.deliver(lunch(), 'ada@inflite.ai'); await w.deliver(lunch({ uid: 'two@reed.example' }), 'ada@inflite.ai'); const [a, b] = await first(w), ref = a!.found[0]!.ref!, code = async (r: ReturnType<typeof wrong>) => { const x = await r; return x.ok ? 'ok' : x.error.code; };
  assert.equal(await code(wrong(w, b!.id, ref)), 'not_found'); assert.equal(await code(wrong(w, a!.id, 'booking:'.padEnd(20, '%'))), 'not_found'); assert.equal(await code(wrong(w, 'thr_none', ref)), 'not_found'); assert.equal(await code(w.t.call(w.tom, 'mail.wrong', { params: { id: a!.id }, body: { ref } })), 'not_found'); assert.equal(told(w).size, 2); assert.deepEqual((await w.env.DB.prepare('SELECT * FROM misread').all()).results, []);
});
test('if Day can’t be told, nothing’s changed here either, and it can be said again; said twice, it’s once', async () => {
  const w = await start(); await owes(w, 42, 10); const [t] = await first(w), ref = t!.found[0]!.ref!, was = [await chipsOf(w), await kept(w)], quiet = console.error; w.mood.queue = false; console.error = () => {}; const r = await wrong(w, t!.id, ref); console.error = quiet; w.mood.queue = true;
  assert.ok(!r.ok && r.error.code === 'busy'); assert.deepEqual([await chipsOf(w), await kept(w)], was); for (let i = 0; i < 2; i++) await okay(wrong(w, t!.id, ref)); assert.equal(told(w).size, 0); await okay(wrong(w, t!.id, ref, true)); assert.deepEqual([await chipsOf(w), await kept(w)], was); assert.equal(told(w).size, 1); await okay(wrong(w, t!.id, ref, true)); assert.deepEqual(await kept(w), was[1]);
});
test('if it’s lost whether Day was told, it’s told again; and asking again for what’s been done never takes it back', async () => {
  const w = await start(); await w.deliver(lunch(), 'ada@inflite.ai'); const [t] = await first(w), ref = t!.found[0]!.ref!, quiet = console.error, send = w.env.FOUND.send, busy = async () => { console.error = () => {}; const r = await wrong(w, t!.id, ref); console.error = quiet; assert.ok(!r.ok && r.error.code === 'busy'); };
  w.env.FOUND.send = async (j) => { await send(j); throw new Error('no answer'); }; await busy(); w.env.FOUND.send = send; assert.equal(told(w).size, 0); await publish(w.env, 'acc_ada', Date.now()); assert.equal(told(w).size, 1, 'it’s still right here, so it’s back there');
  await okay(wrong(w, t!.id, ref)); w.env.FOUND.send = async () => { throw new Error('the queue is down'); }; await busy(); w.env.FOUND.send = send; await publish(w.env, 'acc_ada', Date.now()); assert.equal(told(w).size, 0); assert.deepEqual(await right(w), []);
});
test('what someone had said in the first generation’s Mail still counts, in its own finer kinds, and stays so when something else is put back', async () => {
  const w = await start(), said = (sender: string, kind: string) => w.env.DB.prepare("INSERT INTO misread (account, sender, kind, ref, at) VALUES ('acc_ada', ?1, ?2, '', 1)").bind(sender, kind).run(); await said('info@netflix.com', 'trial'); await owes(w, 10, 10, { from: 'info@netflix.com' }); assert.equal(told(w).size, 1, 'another kind of bill');
  const [t] = await first(w), ref = t!.found[0]!.ref!; await said('info@netflix.com', 'bill'); await okay(wrong(w, t!.id, ref)); await okay(wrong(w, t!.id, ref, true)); await owes(w, 11, 40, { from: 'info@netflix.com' }); assert.equal(told(w).size, 1); assert.equal((await w.env.DB.prepare('SELECT count(*) AS n FROM misread').first<{ n: number }>())!.n, 2);
});

test('one whose name alone says it’s off is the same thing as before, so it goes and stays gone with it', async () => {
  const w = await start(); await w.deliver(lunch(), 'ada@inflite.ai'); const [t] = await first(w), ref = t!.found[0]!.ref!; await okay(wrong(w, t!.id, ref));
  await w.deliver(lunch({ more: ['SEQUENCE:1', 'STATUS:CANCELLED'] }).replace('METHOD:REQUEST', 'METHOD:CANCEL'), 'ada@inflite.ai'); assert.equal(told(w).size, 0); assert.deepEqual(await right(w), []);
});

/* ---- while a mailbox is on its way here ---- */
test('nothing’s told to Day between a mailbox moving here and Day being brought into line, or while it goes back', async () => {
  const w = await start(), put = (state: string, told: number) => w.env.DB.prepare("INSERT INTO crossings (account, area, state, started, told) VALUES ('acc_ada', 'mail', ?1, 1, ?2) ON CONFLICT (account, area) DO UPDATE SET state = ?1, told = ?2").bind(state, told).run();
  await put('on', 0); await w.deliver(lunch(), 'ada@inflite.ai'); assert.equal(told(w).size, 0); const [t] = await first(w), r = await wrong(w, t!.id, t!.found[0]!.ref!); assert.ok(!r.ok && r.error.code === 'busy' && /being moved/.test(r.error.message)); await put('going back', 1); await publish(w.env, 'acc_ada', Date.now()); assert.equal(told(w).size, 0);
  await put('on', 1); await tick(w.env, Date.now()); assert.equal(told(w).size, 1); await put('copied', 0); await w.deliver(lunch({ uid: 'two@reed.example' }), 'ada@inflite.ai'); assert.equal(told(w).size, 2, 'and all the while it’s only being copied');
});
