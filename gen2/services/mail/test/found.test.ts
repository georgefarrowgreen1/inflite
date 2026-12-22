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
