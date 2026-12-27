// What a calendar someone follows does when the first generation is taught where it is (POST gen2/calendars) only after they've moved.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { DAY, HOUR, MIN, moving } from './older.ts'; import { browser } from './stand.ts';

test('1.0 taught later to say where a calendar is: within a day it’s read from there, with nothing for them to do', async () => {
  const o = { keyed: false }, x = await moving(o), URL = 'https://calendar.example/private-9f2c/terms.ics', ev = (title: string, starts: string) => ({ title, starts }), events = [ev('Term starts', '2027-01-05T09:00:00.000Z'), ev('Half term', '2027-02-15T09:00:00.000Z')];
  x.old.cals.push({ id: 'cal1', name: 'School terms', url: URL, events }); x.links[URL] = { name: 'terms.ics', events: [...events, ev('Term ends', '2027-03-26T15:00:00.000Z')] }; const from = () => x.live().filter((i) => events.some((e) => e.title === i.title) || i.title === 'Term ends').map((i) => i.source.replace(/~.*/, '~'));
  await x.visit(); await x.pass(HOUR); assert.equal((await x.part('gen1-calendar')).needs, 'calendars'); assert.deepEqual(from(), ['gen1-calendar', 'gen1-calendar']);
  o.keyed = true; await x.pass(DAY); const p = await x.part('gen1-calendar'); assert.equal(p.needs, undefined); assert.equal(p.note, undefined); assert.deepEqual(from(), ['calendar-link~', 'calendar-link~', 'calendar-link~'], 'one of each');
});
test('two that are followed, the second handed over while the older one’s still being read for the first: neither is there twice', async () => {
  const x = await moving(), ev = (title: string) => ({ title, starts: '2026-12-25T09:00:00.000Z' }), all = ['Bank holidays', 'School terms'].map((name, i) => ({ id: `cal${i}`, name, url: `https://calendar.example/${i}.ics`, events: [ev(`${name} begin`), ev(`${name} end`)] }));
  for (const c of all) { x.old.cals.push(c); x.links[c.url] = { name: c.name, events: c.events }; }
  // (a third can't be read, so it's looked at again as soon as any of them has been)
  x.old.cals.push({ id: 'cal2', name: 'Club fixtures', url: 'https://calendar.example/nobody.ics', events: [ev('The final')] });
  // (the second is slower to answer, and the older one slower still. An alarm goes off again while something's being read)
  const of = (id: string) => x.w.deps.connectors.find((c) => c.id === id)!, older = of('gen1-calendar'), link = of('calendar-link'), pull = older.pull!, read = link.pull!, carried = () => x.journal.filter((l) => l.startsWith('carried')).length, ring = () => x.w.object('acc_ada').me.alarm(); let held = 0, slow = () => {}; const first = new Promise<void>((ok) => { slow = ok; });
  link.pull = async (a) => { if (a.api.fields.url === all[1]!.url) await first; return read(a); };
  older.pull = async (a) => { if (carried() === 1 && !held++) { slow(); for (let i = 0; i < 200 && carried() < 2; i++) { void ring(); await new Promise((f) => setTimeout(f, 2)); } } return pull(a); };
  await x.visit(); for (let i = 0; i < 120 && carried() < 2; i++) await x.pass(20e3); assert.equal(carried(), 2); assert.ok(held, 'it was being read'); await x.pass(MIN);
  assert.deepEqual(x.live().filter((i) => /begin|end$/.test(i.title)).map((i) => `${i.title}, ${i.source.replace(/~.*/, '')}`).sort(), all.flatMap((c) => c.events.map((e) => `${e.title}, calendar-link`)).sort());
});

/* ---- let go of while something else is under way ---- */
const at = (n: string) => `https://calendar.example/${n}.ics`, day = (n: string) => ({ title: `${n} holiday`, starts: '2026-12-25T00:00:00.000Z' }), ONCE = ['north holiday: calendar-link~', 'south holiday: calendar-link~'];
async function two(o: Parameters<typeof moving>[0] = {}) {
  const x = await moving(o); for (const n of ['north', 'south']) x.old.cals.push({ id: n, name: n, url: at(n), events: [day(n)] });
  return { x, answers: (n: string) => { x.links[at(n)] = { name: n, events: [day(n)] }; }, of: (id: string) => x.w.deps.connectors.find((c) => c.id === id)!, from: () => x.live().filter((i) => / holiday$/.test(i.title)).map((i) => `${i.title}: ${i.source.replace(/~.*/, '~')}`).sort() };
}
for (const [how, long] of [['', 0], [', however long that took', 15 * MIN]] as const) test(`a calendar let go of while the older one is being read${how}: it’s read again at once, not in an hour`, async () => {
  const { x, answers, of, from } = await two(), old = of('gen1-calendar'), read = old.pull!, over: Promise<void>[] = [], { now } = x.w.deps; answers('north');
  // (the older one is being read without the north when the south's own address starts to answer, and that reading ends only once the south has been let go of too)
  old.pull = async (a) => { const p = await read(a); if (!over.length && a.api.fields.without === '["north"]') { x.w.deps.now = () => now() + long; answers('south'); await x.start(); for (let i = 0; i < 200 && !x.journal.includes('carried south'); i++) { over.push(x.w.object('acc_ada').me.alarm()); await new Promise((f) => setTimeout(f, 10)); } } return p; };
  await x.visit(); await x.pass(5 * MIN); await Promise.all(over); await x.pass(long + MIN); assert.ok(over.length); assert.deepEqual(x.journal, ['carried north', 'carried south']); assert.deepEqual(from(), ONCE);
});
test('a calendar let go of just as the last part comes: its old copies go once what links to what has been gone through', async () => {
  const { x, answers, of, from } = await two({ device: false }), link = of('calendar-link'), pull = link.pull!; await x.visit(); await x.pass(HOUR); assert.equal((await x.part('gen1-reminders')).needs, 'notify');
  // (their addresses answer now, and as they do something here can ring, which is all that reminders were waiting for)
  let once = true; link.pull = async (a) => { const p = await pull(a); if (once) { once = false; await x.w.t.ok(x.w.ada, 'push.on', { body: (await browser()).sub }); } return p; };
  answers('north'); answers('south'); await x.start(); await x.pass(2 * MIN); assert.equal((await x.part('gen1-reminders')).state, 'moved'); assert.deepEqual(x.journal, ['carried north', 'carried south']); assert.deepEqual(from(), ONCE);
});
test('gone back before a calendar was let go of: what the move connected goes too', async () => {
  const { x, answers, from } = await two(); answers('north'); answers('south'); await x.visit(); await x.pass(1000); assert.deepEqual(x.journal, [], 'connected, and not let go of yet'); assert.equal(from().length, 4);
  await x.back(); await x.back(); await x.pass(HOUR); await x.back(); await x.pass(HOUR); assert.deepEqual(from(), ['north holiday: gen1-calendar', 'south holiday: gen1-calendar']);
  await x.start(); await x.pass(HOUR); assert.deepEqual(from(), ONCE); await x.back(); await x.pass(HOUR); assert.deepEqual(from(), ONCE, 'once they’ve been let go of, they stay'); assert.equal(x.old.asked('push').length, 0, 'and nothing of them went there');
});
test('gone back, a calendar they had connected themselves stays connected', async () => {
  // (there's nothing in it so far, so what comes the older way isn't let go of)
  const { x } = await two(), on = async () => (await x.w.t.ok(x.ada(), 'connections.list')).connections.filter((c) => c.id.startsWith('calendar-link~') && c.state === 'on').length; x.links[at('north')] = { name: 'north', events: [] };
  await x.w.t.ok(x.ada(), 'connections.start', { params: { id: 'calendar-link' }, body: { fields: { url: at('north') } } }); await x.pass(1000); await x.visit(); await x.pass(HOUR); assert.ok((await x.was('gen1-calendar')).link.north); await x.back(); await x.pass(HOUR); assert.equal(await on(), 1);
});
test('a calendar whose address gave nothing when it was looked at, or didn’t answer: once it does, it isn’t there twice for hours', async () => {
  for (const how of ['empty', 'down']) {
    const { x, answers, from } = await two(), look = async () => x.w.t.ok(x.ada(), 'connections.set', { params: { id: (await x.was('gen1-calendar')).link.south }, body: { sync: true } }); answers('north'); answers('south'); if (how === 'empty') x.links[at('south')] = { name: 'south', events: [] };
    await x.visit(); await x.pass(1000); if (how === 'down') { delete x.links[at('south')]; await look(); } await x.pass(HOUR); assert.ok(from().includes('south holiday: gen1-calendar'), how);
    answers('south'); await look(); await x.pass(MIN); assert.deepEqual(from(), ONCE, how);
  }
});
