// What a calendar someone follows does when the first generation is taught where it is (POST gen2/calendars) only after they've moved.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { DAY, HOUR, moving } from './older.ts';

test('1.0 taught later to say where a calendar is: within a day it’s read from there, with nothing for them to do', async () => {
  const o = { keyed: false }, x = await moving(o), URL = 'https://calendar.example/private-9f2c/terms.ics', ev = (title: string, starts: string) => ({ title, starts }), events = [ev('Term starts', '2027-01-05T09:00:00.000Z'), ev('Half term', '2027-02-15T09:00:00.000Z')];
  x.old.cals.push({ id: 'cal1', name: 'School terms', url: URL, events }); x.links[URL] = { name: 'terms.ics', events: [...events, ev('Term ends', '2027-03-26T15:00:00.000Z')] }; const from = () => x.live().filter((i) => events.some((e) => e.title === i.title) || i.title === 'Term ends').map((i) => i.source.replace(/~.*/, '~'));
  await x.visit(); await x.pass(HOUR); assert.equal((await x.part('gen1-calendar')).needs, 'calendars'); assert.deepEqual(from(), ['gen1-calendar', 'gen1-calendar']);
  o.keyed = true; await x.pass(DAY); const p = await x.part('gen1-calendar'); assert.equal(p.needs, undefined); assert.equal(p.note, undefined); assert.deepEqual(from(), ['calendar-link~', 'calendar-link~', 'calendar-link~'], 'one of each');
});
