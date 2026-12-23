// What a calendar someone follows does when the first generation is taught where it is (POST gen2/calendars) only after they've moved.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { DAY, HOUR, MIN, moving } from './older.ts'; import { browser } from './stand.ts';

test('1.0 taught later to say where a calendar is: within a day it’s read from there, with nothing for them to do', async () => {
  const o = { keyed: false }, x = await moving(o), URL = 'https://calendar.example/private-9f2c/terms.ics', ev = (title: string, starts: string) => ({ title, starts }), events = [ev('Term starts', '2027-01-05T09:00:00.000Z'), ev('Half term', '2027-02-15T09:00:00.000Z')];
  x.old.cals.push({ id: 'cal1', name: 'School terms', url: URL, events }); x.links[URL] = { name: 'terms.ics', events: [...events, ev('Term ends', '2027-03-26T15:00:00.000Z')] }; const from = () => x.live().filter((i) => events.some((e) => e.title === i.title) || i.title === 'Term ends').map((i) => i.source.replace(/~.*/, '~'));
  await x.visit(); await x.pass(HOUR); assert.equal((await x.part('gen1-calendar')).needs, 'calendars'); assert.deepEqual(from(), ['gen1-calendar', 'gen1-calendar']);
  o.keyed = true; await x.pass(DAY); const p = await x.part('gen1-calendar'); assert.equal(p.needs, undefined); assert.equal(p.note, undefined); assert.deepEqual(from(), ['calendar-link~', 'calendar-link~', 'calendar-link~'], 'one of each');
});

/* ---- let go of while something else is under way ---- */
const at = (n: string) => `https://calendar.example/${n}.ics`, day = (n: string) => ({ title: `${n} holiday`, starts: '2026-12-25T00:00:00.000Z' }), ONCE = ['north holiday: calendar-link~', 'south holiday: calendar-link~'];
async function two(o: Parameters<typeof moving>[0] = {}) {
  const x = await moving(o); for (const n of ['north', 'south']) x.old.cals.push({ id: n, name: n, url: at(n), events: [day(n)] });
  return { x, answers: (n: string) => { x.links[at(n)] = { name: n, events: [day(n)] }; }, of: (id: string) => x.w.deps.connectors.find((c) => c.id === id)!, from: () => x.live().filter((i) => / holiday$/.test(i.title)).map((i) => `${i.title}: ${i.source.replace(/~.*/, '~')}`).sort() };
}
test('a calendar let go of while the older one is being read: it’s read again at once, not in an hour', async () => {
  const { x, answers, of, from } = await two(), old = of('gen1-calendar'), read = old.pull!, over: Promise<void>[] = []; answers('north');
  // (the older one is being read without the north when the south's own address starts to answer, and that reading ends only once the south has been let go of too)
  old.pull = async (a) => { const p = await read(a); if (!over.length && a.api.fields.without === '["north"]') { answers('south'); await x.start(); for (let i = 0; i < 200 && !x.journal.includes('carried south'); i++) { over.push(x.w.object('acc_ada').me.alarm()); await new Promise((f) => setTimeout(f, 10)); } } return p; };
  await x.visit(); await x.pass(5 * MIN); await Promise.all(over); await x.pass(MIN); assert.ok(over.length); assert.deepEqual(x.journal, ['carried north', 'carried south']); assert.deepEqual(from(), ONCE);
});
test('a calendar let go of just as the last part comes: its old copies go once what links to what has been gone through', async () => {
  const { x, answers, of, from } = await two({ device: false }), link = of('calendar-link'), pull = link.pull!; await x.visit(); await x.pass(HOUR); assert.equal((await x.part('gen1-reminders')).needs, 'notify');
  // (their addresses answer now, and as they do something here can ring, which is all that reminders were waiting for)
  let once = true; link.pull = async (a) => { const p = await pull(a); if (once) { once = false; await x.w.t.ok(x.w.ada, 'push.on', { body: (await browser()).sub }); } return p; };
  answers('north'); answers('south'); await x.start(); await x.pass(2 * MIN); assert.equal((await x.part('gen1-reminders')).state, 'moved'); assert.deepEqual(x.journal, ['carried north', 'carried south']); assert.deepEqual(from(), ONCE);
});
