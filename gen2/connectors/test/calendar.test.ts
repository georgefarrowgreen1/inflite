import test from 'node:test'; import assert from 'node:assert/strict';
import type { Change, Found, ItemOf } from '@inflite/contract';
import link, { linkId } from '../calendar-link.ts';
import { series, windowAt, readTimeId, timeId } from '../lib/events.ts';
import { durationOf, readIcs, writeIcs, zoneBlock } from '../lib/ics.ts';
import { expand, fits, ruleOf } from '../lib/repeat.ts';
import { dayOf, iso } from '../lib/time.ts';
import { fake, held, item, sound } from './fake.ts';

const now = new Date('2026-12-21T09:00:00Z'), w = windowAt(now), cal = (...l: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...l, 'END:VCALENDAR'].join('\r\n'), ev = (...l: string[]) => ['BEGIN:VEVENT', ...l, 'END:VEVENT'].join('\r\n');
const items = (text: string, zone = 'Europe/London') => series(readIcs(text, zone).events, w).items.map((f) => sound(f) as Extract<Found, { type: 'event' }>);
const wall = (s: string) => Date.parse(`${s}Z`), days = (rule: string, start: string, to: string) => expand(rule, wall(start), 'Europe/London', wall(start), wall(to)).map(dayOf);

test('an event: folded, escaped, with a zone, a length and an alarm', () => {
  const [e] = items(cal(ev('UID:1@x.example', 'DTSTART;TZID=America/New_York:20260701T090000', 'DURATION:PT1H30M', 'SUMMARY:Lunch\\, with', '  Maya', 'DESCRIPTION:<b>Bold</b><br>two', 'LOCATION:The Swan\\nBath', 'BEGIN:VALARM', 'TRIGGER:-PT15M', 'END:VALARM', 'BEGIN:VALARM', 'TRIGGER;RELATED=END:PT0S', 'END:VALARM')));
  assert.deepEqual([e!.title, e!.starts, e!.ends, e!.data.zone, e!.data.location, e!.data.notes, e!.data.alerts], ['Lunch, with Maya', '2026-07-01T13:00:00.000Z', '2026-07-01T14:30:00.000Z', 'America/New_York', 'The Swan\nBath', 'Bold\ntwo', [15]]);
});
test('times without a zone are the calendar’s, or the person’s', () => {
  assert.equal(items(cal(ev('UID:1', 'DTSTART:20260701T090000')))[0]!.starts, '2026-07-01T08:00:00.000Z'); assert.equal(items(cal('X-WR-TIMEZONE:Asia/Tokyo', ev('UID:1', 'DTSTART:20260701T090000')))[0]!.starts, '2026-07-01T00:00:00.000Z');
  assert.equal(items(cal(ev('UID:1', 'DTSTART;TZID=W. Europe Standard Time:20260701T090000')))[0]!.starts, '2026-07-01T07:00:00.000Z');
});
test('a zone of the file’s own', () => {
  const zone = (id: string, std: string, dst: string) => ['BEGIN:VTIMEZONE', `TZID:${id}`, 'BEGIN:STANDARD', 'DTSTART:16010101T030000', `TZOFFSETFROM:${dst}`, `TZOFFSETTO:${std}`, 'RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10', 'END:STANDARD', 'BEGIN:DAYLIGHT', 'DTSTART:16010101T020000', `TZOFFSETFROM:${std}`, `TZOFFSETTO:${dst}`, 'RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=3', 'END:DAYLIGHT', 'END:VTIMEZONE'].join('\r\n');
  const like = cal(zone('Customised', '+0100', '+0200'), ev('UID:1', 'DTSTART;TZID=Customised:20260701T090000', 'RRULE:FREQ=WEEKLY')); assert.equal(items(like)[0]!.starts, '2026-07-01T07:00:00.000Z'); assert.equal(items(like)[0]!.data.zone, 'Europe/Paris');
  const odd = cal(zone('Odd', '+0017', '+0117'), ev('UID:1', 'DTSTART;TZID=Odd:20260701T090000'), ev('UID:2', 'DTSTART;TZID=Odd:20260115T090000')); assert.deepEqual(items(odd).map((e) => e.starts), ['2026-07-01T07:43:00.000Z', '2026-01-15T08:43:00.000Z']); assert.equal(items(odd)[0]!.data.zone, undefined);
});
test('all day, for one day or several, wherever it’s read', () => {
  for (const zone of ['Pacific/Auckland', 'America/Los_Angeles']) {
    const all = items(cal(ev('UID:1', 'DTSTART;VALUE=DATE:20261224', 'DTEND;VALUE=DATE:20261225'), ev('UID:2', 'DTSTART;VALUE=DATE:20261224', 'DTEND;VALUE=DATE:20261227'), ev('UID:3', 'DTSTART;VALUE=DATE:20261224', 'DURATION:P2D'), ev('UID:4', 'DTSTART:20261224')), zone);
    assert.deepEqual(all.map((e) => [e.allDay, e.allDayUntil]), [['2026-12-24', undefined], ['2026-12-24', '2026-12-26'], ['2026-12-24', '2026-12-25'], ['2026-12-24', undefined]]);
  }
});
test('what can’t be read is counted, and the rest still comes', () => {
  const r = readIcs(cal(ev('UID:1', 'DTSTART:20261332T990000'), ev('DTSTART:20261221T090000Z'), ev('UID:3', 'DTSTART:20261221T090000Z', 'DTEND:20261220T090000Z', 'RRULE:FREQ=NONSENSE')), 'UTC'); assert.equal(r.missed, 2); const [e] = series(r.events, w).items; assert.deepEqual([e!.ends, e!.data.repeat], [undefined, undefined]);
  for (const s of ['', 'BEGIN:VCALENDAR', 'x'.repeat(1000), cal('BEGIN:VEVENT')]) assert.doesNotThrow(() => readIcs(s, 'UTC'));
});

test('a rule that fits is one repeating item; times left out and moved stay with it', () => {
  const all = items(cal(ev('UID:1', 'DTSTART;TZID=Europe/London:20261005T090000', 'DTEND;TZID=Europe/London:20261005T100000', 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20270331T235959Z', 'EXDATE;TZID=Europe/London:20261012T090000,20261102T090000', 'SUMMARY:Club'),
    ev('UID:1', 'RECURRENCE-ID;TZID=Europe/London:20261026T090000', 'DTSTART;TZID=Europe/London:20261026T140000', 'SUMMARY:Club, later'), ev('UID:1', 'RECURRENCE-ID;TZID=Europe/London:20261028T090000', 'STATUS:CANCELLED', 'DTSTART;TZID=Europe/London:20261028T090000')));
  assert.equal(all.length, 2); assert.deepEqual(all[0]!.data.repeat, { every: 'week', interval: 1, on: [1, 3], until: '2027-03-31' });
  assert.deepEqual(all[0]!.data.except, ['2026-10-12T08:00:00.000Z', '2026-10-26T09:00:00.000Z', '2026-10-28T09:00:00.000Z', '2026-11-02T09:00:00.000Z']);
  assert.deepEqual([all[1]!.title, all[1]!.ref, all[1]!.starts, all[1]!.links], ['Club, later', '1#20261026T090000Z', '2026-10-26T14:00:00.000Z', ['1']]);
});
test('a rule that doesn’t is each time it happens, at the same time of day all year', () => {
  const s = series(readIcs(cal(ev('UID:1', 'DTSTART;TZID=Europe/London:20260113T190000', 'DURATION:PT1H', 'RRULE:FREQ=MONTHLY;BYDAY=2TU', 'EXDATE;TZID=Europe/London:20260609T190000'), ev('UID:1', 'RECURRENCE-ID;TZID=Europe/London:20260714T190000', 'DTSTART;TZID=Europe/London:20260715T190000')), 'UTC').events, w);
  const starts = s.items.map((i) => i.starts!); assert.ok(starts.includes('2026-05-12T18:00:00.000Z') && starts.includes('2026-12-08T19:00:00.000Z') && starts.includes('2026-07-15T18:00:00.000Z')); assert.ok(!starts.includes('2026-06-09T18:00:00.000Z') && !starts.includes('2026-07-14T18:00:00.000Z'));
  assert.deepEqual(s.kids['1'], s.items.map((i) => i.ref)); assert.ok(s.items.every((i) => !i.data.repeat && i.ref.startsWith('1#')));
});
test('all-day repeats and extra days', () => {
  const [b] = items(cal(ev('UID:1', 'DTSTART;VALUE=DATE:20200229', 'RRULE:FREQ=YEARLY', 'EXDATE;VALUE=DATE:20240229'))); assert.deepEqual([b!.data.repeat, b!.data.except], [{ every: 'year', interval: 1 }, ['2024-02-29T00:00:00.000Z']]);
  assert.deepEqual(items(cal(ev('UID:1', 'DTSTART;VALUE=DATE:20261201', 'RDATE;VALUE=DATE:20261205,20270101'))).map((e) => e.allDay), ['2026-12-01', '2026-12-05', '2027-01-01']);
});

test('rules: what the calendar says and what InFlite keeps mean the same', () => {
  const f = (rule: string, start: string) => fits(rule, wall(start), 'Europe/London');
  assert.deepEqual(f('FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR', '2026-12-21T09:00:00'), { every: 'week', interval: 1, on: [1, 2, 3, 4, 5] }); assert.deepEqual(f('FREQ=MONTHLY;BYMONTHDAY=-1', '2026-11-30T09:00:00'), { every: 'month', interval: 1, day: 31 });
  assert.deepEqual(f('FREQ=MONTHLY;BYMONTHDAY=28,29,30;BYSETPOS=-1', '2026-02-28T09:00:00'), { every: 'month', interval: 1, day: 30 }); assert.deepEqual(f('RRULE:FREQ=WEEKLY;COUNT=5;WKST=SU;BYDAY=MO;BYHOUR=9;BYMINUTE=0', '2026-12-21T09:00:00'), { every: 'week', interval: 1, count: 5 });
  for (const [r, s] of [['FREQ=MONTHLY;BYDAY=2TU', '2026-12-08T09:00:00'], ['FREQ=WEEKLY;BYDAY=TU', '2026-12-21T09:00:00'], ['FREQ=WEEKLY;INTERVAL=2;WKST=SU;BYDAY=SU,MO', '2026-12-21T09:00:00'], ['FREQ=HOURLY', '2026-12-21T09:00:00'], ['FREQ=DAILY;COUNT=1000', '2026-12-21T09:00:00'], ['FREQ=DAILY;INTERVAL=0', '2026-12-21T09:00:00'], ['', '2026-12-21T09:00:00']] as const) assert.equal(f(r, s), null, r);
  // (until 08:30 in the morning takes in the day before, not that day)
  assert.equal(f('FREQ=DAILY;UNTIL=20261225T083000Z', '2026-12-21T09:00:00')!.until, '2026-12-24');
});
test('rules: the 29th to the 31st, last Fridays, leap years, and counting', () => {
  assert.deepEqual(days('FREQ=MONTHLY', '2026-01-31T09:00:00', '2026-08-01T00:00:00'), ['2026-01-31', '2026-03-31', '2026-05-31', '2026-07-31']); assert.deepEqual(days('FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1', '2026-01-31T09:00:00', '2026-05-01T00:00:00'), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
  assert.deepEqual(days('FREQ=MONTHLY;BYDAY=-1FR;COUNT=3', '2026-10-30T09:00:00', '2030-01-01T00:00:00'), ['2026-10-30', '2026-11-27', '2026-12-25']); assert.deepEqual(days('FREQ=YEARLY', '2024-02-29T09:00:00', '2033-01-01T00:00:00'), ['2024-02-29', '2028-02-29', '2032-02-29']);
  assert.deepEqual(days('FREQ=YEARLY;BYDAY=20MO', '1997-05-19T09:00:00', '1999-12-31T00:00:00'), ['1997-05-19', '1998-05-18', '1999-05-17']); assert.deepEqual(days('FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=MO', '1997-08-05T09:00:00', '1998-01-01T00:00:00'), ['1997-08-05', '1997-08-10', '1997-08-19', '1997-08-24']);
  assert.deepEqual(days('FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=SU', '1997-08-05T09:00:00', '1998-01-01T00:00:00'), ['1997-08-05', '1997-08-17', '1997-08-19', '1997-08-31']); assert.deepEqual(days('FREQ=MONTHLY;BYDAY=FR;BYMONTHDAY=13', '1998-02-13T09:00:00', '1999-01-01T00:00:00'), ['1998-02-13', '1998-03-13', '1998-11-13']);
  const t = Date.now(); assert.deepEqual(days('FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=30', '2026-02-01T09:00:00', '9000-01-01T00:00:00'), ['2026-02-01']); assert.ok(Date.now() - t < 3000, 'one that never comes true stops');
});
test('rules: out and back the same', () => {
  for (const [r, first] of [[{ every: 'day', interval: 3 }, '2026-12-21'], [{ every: 'week', interval: 2, on: [1, 5] }, '2026-12-21'], [{ every: 'month', interval: 1, day: 31 }, '2026-02-28'], [{ every: 'year', interval: 1, count: 4 }, '2026-12-21'], [{ every: 'day', interval: 1, until: '2027-06-01' }, '2026-12-21'], [{ every: 'year', interval: 1, day: 29 }, '2027-02-28']] as const) for (const zone of ['Europe/London', 'Pacific/Auckland', 'America/Los_Angeles']) {
    const rule = ruleOf({ ...r, ...('on' in r ? { on: [...r.on] } : {}) } as never, first, zone, false); assert.deepEqual(fits(rule, wall(`${first}T21:30:00`), zone), r, rule); }
  // (a repeat on the 31st that InFlite puts on the last day of a short month says so)
  assert.match(ruleOf({ every: 'month', interval: 1 }, '2026-12-31', 'UTC', false), /BYSETPOS=-1/);
});
test('ids of single times', () => { for (const [was, allDay] of [['2026-12-24T09:00:00.000Z', false], ['2026-12-24T00:00:00.000Z', true]] as const) assert.deepEqual(readTimeId(timeId('a#b', was, allDay)), { id: 'a#b', was, allDay }); assert.equal(readTimeId('a#b').was, null); assert.equal(durationOf('P1W'), 7 * 864e5); assert.equal(durationOf('-PT15M'), -9e5); assert.equal(durationOf('PT'), null); });

/* ---- writing ---- */
const file = cal('X-MINE:kept', ev('UID:u1', 'DTSTAMP:20260101T000000Z', 'DTSTART;TZID=Europe/London:20261005T090000', 'DTEND;TZID=Europe/London:20261005T100000', 'RRULE:FREQ=WEEKLY', 'SUMMARY:Club', 'ATTENDEE;CN="Tom; T":mailto:tom@home.example', 'SEQUENCE:2', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT10M', 'END:VALARM'), ev('UID:u1', 'RECURRENCE-ID;TZID=Europe/London:20261109T090000', 'DTSTART;TZID=Europe/London:20261109T110000', 'SUMMARY:Club, late'));
const inside = (text: string) => items(text), as = (f: Found) => held(f) as ItemOf<'event'>, change = (before: ItemOf<'event'>, o: Partial<ItemOf<'event'>>): Change => ({ did: 'changed', before, item: { ...before, ...o, data: { ...before.data, ...o.data } } });
test('a change goes into the file as it was', () => {
  const [master] = inside(file), out = writeIcs(file, 'u1', change(as(master!), { title: 'Club, new; name' }), 'Europe/London', now)!; assert.match(out, /SUMMARY:Club\\, new\\; name/); for (const kept of ['X-MINE:kept', 'ATTENDEE;CN="Tom; T":mailto:tom@home.example', 'TRIGGER:-PT10M', 'RRULE:FREQ=WEEKLY\r\n', 'SUMMARY:Club\\, late', 'SEQUENCE:3', 'DTSTART;TZID=Europe/London:20261005T090000']) assert.ok(out.includes(kept.replace('Club\\, late', 'Club, late')), kept);
});
test('one time of a repeat is taken out, moved, or moved again', () => {
  const uid = 'u1#20261116T090000Z', gone = writeIcs(file, uid, { did: 'removed', item: item('event', { ref: uid }) }, 'Europe/London', now)!; assert.match(gone, /EXDATE;TZID=Europe\/London:20261116T090000/);
  const late = inside(file)[1]!; assert.equal(late.ref, 'u1#20261109T090000Z'); const moved = writeIcs(file, late.ref, change(as(late), { starts: '2026-11-10T11:00:00.000Z', ends: '2026-11-10T12:00:00.000Z' }), 'Europe/London', now)!, again = inside(moved);
  assert.equal(again.length, 2); assert.equal(again[1]!.starts, '2026-11-10T11:00:00.000Z'); assert.equal(again[1]!.title, 'Club, late'); const cut = inside(writeIcs(file, late.ref, { did: 'removed', item: as(late) }, 'Europe/London', now)!); assert.equal(cut.length, 1); assert.ok(cut[0]!.data.except!.includes('2026-11-09T09:00:00.000Z'));
});
test('a repeat moved to another time of day keeps what was moved and taken out', () => {
  const [m] = inside(writeIcs(file, 'u1#20261116T090000Z', { did: 'removed', item: item('event', { ref: 'x' }) }, 'Europe/London', now)!), text = writeIcs(file, 'u1#20261116T090000Z', { did: 'removed', item: item('event', { ref: 'x' }) }, 'Europe/London', now)!;
  const all = inside(writeIcs(text, 'u1', change(as(m!), { starts: '2026-10-05T17:00:00.000Z', ends: '2026-10-05T18:00:00.000Z' }), 'Europe/London', now)!);
  assert.equal(all.length, 2); assert.deepEqual(all[0]!.data.except, ['2026-11-09T18:00:00.000Z', '2026-11-16T18:00:00.000Z']);
});
test('a new event, there and back, in summer and winter and all day', () => {
  for (const [o, zone] of [[{ starts: '2026-07-01T08:00:00.000Z', ends: '2026-07-01T09:00:00.000Z', data: { zone: 'Europe/London', repeat: { every: 'month', day: 31 }, location: 'Bath', notes: 'a\nb,c', except: [], alerts: [30, 0] } }, 'Europe/London'], [{ allDay: '2026-12-24', allDayUntil: '2026-12-26', data: { notes: '', location: '' } }, 'Pacific/Auckland'], [{ starts: '2026-12-21T19:00:00.000Z', data: { repeat: { every: 'week', on: [1, 3] }, except: ['2026-12-23T19:00:00.000Z'] } }, 'America/New_York']] as const) {
    const i = item('event', { title: 'New', ...o } as never), text = writeIcs(null, 'n1', { did: 'made', item: i }, zone, now)!, [f] = items(text, zone);
    assert.deepEqual([f!.title, f!.starts, f!.allDay, f!.allDayUntil, f!.data.notes || '', f!.data.location || ''], ['New', i.starts, i.allDay, i.allDayUntil, i.data.notes || '', i.data.location || '']); if (i.data.repeat && !i.data.repeat.day) assert.deepEqual([f!.data.repeat, f!.data.except], [i.data.repeat, i.data.except]);
    if (i.data.alerts) assert.deepEqual(f!.data.alerts, i.data.alerts); assert.equal(writeIcs(text, 'n1', { did: 'removed', item: i }, zone, now), null);
  }
});
test('hostile words can’t start a line of their own', () => { const t = writeIcs(null, 'n', { did: 'made', item: item('event', { title: 'x\r\nATTACH:http://a.example', allDay: '2026-12-24', data: { location: 'y\nEND:VEVENT' } }) }, 'UTC', now)!; assert.doesNotMatch(t, /^ATTACH/m); assert.equal(t.match(/^END:VEVENT/gm)!.length, 1); });
test('a zone’s own rules, as a server asks for them', () => {
  for (const [zone, year] of [['Europe/London', 2026], ['America/New_York', 2026], ['Pacific/Auckland', 2026], ['Asia/Kolkata', 2026]] as const) {
    const lines = (b: ReturnType<typeof zoneBlock>): string[] => [`BEGIN:${b.name}`, ...b.props.map((p) => `${p.name}:${p.name === 'TZID' ? 'Mine' : p.value}`), ...b.blocks.flatMap(lines), `END:${b.name}`], z = lines(zoneBlock(zone, year));
    for (const d of ['20260115', '20260715']) assert.equal(items(cal(...z, ev('UID:1', `DTSTART;TZID=Mine:${d}T120000`)))[0]!.starts, items(cal(ev('UID:1', `DTSTART;TZID=${zone}:${d}T120000`)))[0]!.starts, `${zone} ${d}`);
  }
});

/* ---- odd files, and very big ones ---- */
const cpu = (f: () => unknown) => { const t = process.cpuUsage(); f(); return process.cpuUsage(t).user / 1000; };
const zoned = (parts: number, rule: string, id = 'Odd') => ['BEGIN:VTIMEZONE', `TZID:${id}`, ...Array.from({ length: parts }, (_, i) => ['BEGIN:STANDARD', `DTSTART:19700101T00${String(i % 60).padStart(2, '0')}00`, `TZOFFSETFROM:+0${i % 9}07`, `TZOFFSETTO:+0${(i + 1) % 9}07`, `RRULE:${rule}`, 'END:STANDARD']).flat(), 'END:VTIMEZONE'];
const many = (n: number, ...l: string[]) => Array.from({ length: n }, (_, i) => ev(`UID:${i}`, ...l.map((x) => x.replaceAll('%', String(i % 28 + 1).padStart(2, '0'))))), refuses = (f: () => unknown) => assert.throws(f, /more in it than InFlite can hold/);
test('a zone’s own rules are read quickly, however many and however odd', () => {
  for (const [parts, rule] of [[40, 'FREQ=DAILY'], [2000, 'FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU'], [90, 'FREQ=YEARLY;COUNT=9999']] as const) { let n = 0; const ms = cpu(() => { n = readIcs(cal(...zoned(parts, rule), ...many(400, 'DTSTART;TZID=Odd:202612%T090000')), 'UTC').events.length; }); assert.equal(n, 400); assert.ok(ms < 1500, `${rule}: ${Math.round(ms)} ms`); }
  // (each at a time of its own, in a zone that says its clocks change every day, and in one that changes as often as any may)
  const apart = Array.from({ length: 6000 }, (_, i) => ev(`UID:${i}`, `DTSTART;TZID=Odd:${iso(Date.UTC(2026, 0, 1) + i * 61e3).replace(/[-:]|\.\d+Z$/g, '')}`)); for (const [parts, rule] of [[100, 'FREQ=YEARLY;BYDAY=MO,TU,WE,TH,FR,SA,SU'], [12, 'FREQ=YEARLY']] as const) { let n = 0; const ms = cpu(() => { n = readIcs(cal(...zoned(parts, rule), ...apart), 'UTC').events.length; }); assert.equal(n, 6000); assert.ok(ms < 1500, `${parts} of ${rule}: ${Math.round(ms)} ms`); }
  assert.ok(cpu(() => readIcs(cal(...Array.from({ length: 1500 }, (_, i) => zoned(2, 'FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', `Z${i}`)).flat(), ...many(3, 'DTSTART;TZID=Z5:20261224T090000')), 'UTC')) < 1500, 'only those it uses');
  assert.ok(cpu(() => readIcs(cal(ev('UID:1', `DTSTART;TZID=${'a'.repeat(300_000)}:20261224T090000`)), 'UTC')) < 500);
});
test('repeats that go on for ever, or never happen, come to an end', () => {
  for (const [rule, from] of [['FREQ=DAILY;BYMONTH=2;BYMONTHDAY=31;COUNT=5', '19700101'], ['FREQ=DAILY;BYSETPOS=1;COUNT=999999', '19800101'], ['FREQ=YEARLY;BYDAY=MO,TU,WE,TH,FR,SA,SU;BYSETPOS=400;COUNT=9999', '19700101']] as const) { const { events } = readIcs(cal(...many(5000, `DTSTART:${from}T090000Z`, `RRULE:${rule}`)), 'UTC'); const ms = cpu(() => refuses(() => series(events, windowAt(now)))); assert.ok(ms < 6000, `${rule}: ${Math.round(ms)} ms`); }
  assert.equal(items(cal(ev('UID:1', 'DTSTART:20261224T090000Z', `RRULE:FREQ=YEARLY;BYDAY=${'MO,'.repeat(5000)}TU`))).length, 1, 'a rule longer than any real one happens once');
  refuses(() => items(cal(...many(200, 'DTSTART:20250101T090000Z', 'RRULE:FREQ=DAILY;BYSETPOS=1', `DESCRIPTION:${'words '.repeat(3000)}`))));
});
test('notes full of tags that never close are soon read', () => {
  for (const tag of ['<br ', '<li ', '<a', '</p ', '<!--', '&', ' \\n']) assert.ok(cpu(() => items(cal(ev('UID:1', 'DTSTART:20261224T090000Z', `DESCRIPTION:<br>${tag.repeat(100_000)}`)))) < 1000, tag);
  const [e] = items(cal(ev('UID:1', 'DTSTART:20261224T090000Z', 'DESCRIPTION:<p class="a">One</p><p>Two <b>three</b></p><ul><li>four'))); assert.equal(e!.data.notes, 'One\n\nTwo three\n• four');
});
test('one event that can’t be right doesn’t spoil the rest', () => { const all = items(cal(ev('UID:1', 'DTSTART:20261224', `DURATION:P${'9'.repeat(400)}D`), ev('UID:2', 'DTSTART:20261225'))); assert.equal(all.length, 2); });
test('a file as big as InFlite takes is read in seconds, and what’s in it isn’t all held at once', () => {
  const size = 8 * 1024 * 1024, fill = (s: string) => `BEGIN:VCALENDAR\r\n${s.repeat(Math.ceil(size / s.length))}END:VCALENDAR\r\n`;
  for (const s of ['BEGIN:VEVENT\r\n', 'A:\r\n', 'BEGIN:VEVENT\r\nEND:VEVENT\r\n', 'X;A=1\r\n b\r\n', `${ev('UID:1', 'DTSTART;TZID=Europe/London:20151224T090000', 'SUMMARY:Lunch', 'DESCRIPTION:With everyone', 'BEGIN:VALARM', 'TRIGGER:-PT5M', 'END:VALARM')}\r\n`]) { const text = fill(s), ms = cpu(() => readIcs(text, 'UTC')); assert.ok(ms < 5000, `${s.slice(0, 20)}: ${Math.round(ms)} ms`); }
  refuses(() => readIcs(fill('BEGIN:VEVENT\r\nUID:1\r\nDTSTART:20151224\r\nEND:VEVENT\r\n'), 'UTC'));
});
test('a zone no one has a name for keeps its own changes, year after year', () => {
  const z = ['BEGIN:VTIMEZONE', 'TZID:Ours', 'BEGIN:STANDARD', 'DTSTART:20001029T020000', 'TZOFFSETFROM:+0545', 'TZOFFSETTO:+0445', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD', 'BEGIN:DAYLIGHT', 'DTSTART:20000326T010000', 'TZOFFSETFROM:+0445', 'TZOFFSETTO:+0545', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT', 'END:VTIMEZONE'];
  const { events } = readIcs(cal(ev('UID:1', 'DTSTART;TZID=Ours:20260701T120000'), ev('UID:2', 'DTSTART;TZID=Ours:20261224T120000'), ev('UID:3', 'DTSTART;TZID=Ours:20270101T000000'), ...z), 'UTC'); assert.deepEqual(events.map((e) => new Date(e.starts!).toISOString().slice(0, 16)), ['2026-07-01T06:15', '2026-12-24T07:15', '2026-12-31T19:15']);
});

/* ---- more than one link at once ---- */
test('two calendar links are two connections, and the same one twice is one, however it’s written', async () => {
  const id = await linkId('https://club.example/fixtures.ics'); assert.match(id, /^calendar-link~[0-9a-f]{8}$/); for (const same of ['webcal://club.example/fixtures.ics', ' WEBCALS://Club.Example/fixtures.ics ', 'club.example/fixtures.ics']) assert.equal(await linkId(same), id, same); for (const other of ['https://club.example/Fixtures.ics', 'https://club.example/fixtures.ics?team=2']) assert.notEqual(await linkId(other), id, other); assert.equal(link.many, true); await assert.rejects(linkId('https://not an address/3f9c'), (e) => !JSON.stringify(Object.values(e as object)).includes('3f9c') && /isn’t a web address/.test((e as Error).message));
});
test('a calendar’s link is never in what’s said when it can’t be read', async () => {
  const url = 'https://calendar.example/private-3f9c/basic.ics'; for (const w of [401, 404, 500, '<html>', 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT'] as const) { const api = fake({ web: () => w, fields: { url } }); await assert.rejects(link.pull!({ since: null, api }), (e) => { assert.doesNotMatch(`${(e as Error).message} ${(e as Error).stack?.split('\n')[0]}`, /3f9c|calendar\.example/); return true; }); assert.doesNotMatch(api.said.join(), /3f9c/); }
});
