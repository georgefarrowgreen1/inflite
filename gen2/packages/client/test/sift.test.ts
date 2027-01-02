// What's locked on an iPhone is taken out of everything a page reads, at once, and nothing that's kept is any different for it (../src/sift.ts).
import test from 'node:test'; import assert from 'node:assert/strict';
import { CallFailed } from '../src/call.ts'; import { memoryDb } from '../src/db.ts'; import { sift } from '../src/sift.ts'; import { browser, core, person, rest, until } from './core.ts';

const bill = { type: 'money' as const, title: 'Boiler cover', starts: '2026-12-21T09:00:00Z', data: { kind: 'bill' as const, amount: -1800, currency: 'GBP', due: '2026-12-21' } }, walk = { type: 'event' as const, title: 'Walk', starts: '2026-12-21T10:00:00Z', data: {} };
/** As the app's own does it, for a bill alone (app/src/native/locks.ts). */
const shut = (name: string, x: any): any => name === 'item' ? x?.type === 'money' ? null : x : name === 'problems' ? x.filter((p: any) => p.mine?.type !== 'money') : name === 'day.get' ? { ...x, days: x.days.map((d: any) => ({ ...d, moments: d.moments.filter((m: any) => m.type !== 'money') })) } : x;

test('an answer, an item, a list and what couldn’t be saved change as it’s shut and opened, with nothing asked for and everything still kept', async () => {
  const server = core(), db = memoryDb(), t = browser(server, db).tab(); await t.signedIn(person()); const b = t.items.make(bill), w = t.items.make(walk); await Promise.all([b.saved, w.saved]);
  const day = t.route('day.get', { query: { from: '2026-12-21' } }); await day.refresh(); const names = () => day.data.value?.days[0]!.moments.map((m) => m.title), one = t.item(b.id).item; await until(() => one.value); assert.deepEqual(names(), ['Boiler cover', 'Walk']);
  server.refuse = () => { throw new Error('asked'); }; let seen = 0; const stop = day.data.subscribe(() => { seen++; }); try {
    sift.value = shut; assert.deepEqual(names(), ['Walk']); assert.equal(seen, 2, 'whoever’s following it is told'); assert.equal(one.value, null); assert.deepEqual((await t.items.all()).map((i) => i.type), ['event']); assert.equal((await t.items.all((i) => i.type === 'money')).length, 0);
    const kept = JSON.stringify([await db.all('answers'), await db.all('items')]); assert.equal(kept.split('Boiler cover').length - 1, 2, 'both are whole on this device');
    sift.value = null; assert.deepEqual(names(), ['Boiler cover', 'Walk']); assert.equal(one.peek()?.title, 'Boiler cover');
  } finally { sift.value = null; stop(); }
});
test('what’s asked for while it’s shut is written down whole, and something that couldn’t be saved isn’t named', async () => {
  const server = core(), db = memoryDb(), t = browser(server, db).tab(); await t.signedIn(person()); const b = t.items.make(bill); await b.saved; sift.value = shut; try {
    const day = t.route('day.get', { query: { from: '2026-12-21' } }); await day.refresh(); await rest(); assert.deepEqual(day.data.value?.days[0]!.moments, []); assert.match(JSON.stringify(await db.all('answers')), /Boiler cover/);
    server.refuse = (n) => n === 'items.change' ? new CallFailed('cannot', 'Not this one.') : undefined; await t.items.change(b.id, { title: 'Boiler cover, yearly' }).saved.catch(() => {}); await rest(); assert.equal(t.problems.value.length, 0); sift.value = null; assert.equal(t.problems.value.length, 1);
  } finally { sift.value = null; }
});
// (said whenever InFlite's next reached, on whatever page they're on by then)
for (const [what, change, there, whole] of [
  ['was removed here', (t, id) => t.items.remove(id), (s, id) => { s.there(id, { data: { amount: -2000 } }); }, /^“Boiler cover” had been changed on another device\. It was removed all the same\.$/],
  ['was changed in both places', (t, id) => t.items.change(id, { data: { amount: -1900 } }), (s, id) => { s.there(id, { data: { amount: -2000 } }); }, /^“Boiler cover” was changed on another device too\. The .+ was kept\.$/],
  ['was ticked after it had moved on', (t, id) => t.items.change(id, { data: { done: '2026-12-21T12:00:00Z' } }), (s, id) => { s.there(id, { data: { due: '2027-01-21' } }); }, /^“Boiler cover” has moved on to \d+ \w+\.$/],
  ['can’t be put back', async (t, id) => { const c = t.items.remove(id); await c.kept; await rest(); await c.undo(); }, (s, id) => { s.thereGone(id); }, /^“Boiler cover” couldn’t be put back\./],
] as [string, (t: any, id: string) => unknown, (s: ReturnType<typeof core>, id: string) => void, RegExp][]) for (const locked of [false, true]) test(`something that ${what} is ${locked ? 'told of, and not named, while it’s shut' : 'named'}`, async () => {
  const server = core(), t = browser(server).tab(); await t.signedIn(person()); const { id } = await t.items.make({ ...bill, data: { ...bill.data, repeat: { every: 'month' } } } as never).saved, other = (await t.items.make(walk).saved).id; await rest(); server.net = 'down'; try {
    void change(t, id); void t.items.remove(other); await rest(); there(server, id); server.there(other, { title: 'Long walk' }); if (locked) sift.value = shut; server.net = 'up'; await until(async () => { await t.flush(); return !t.waiting.value; }); await rest();
    const [its, walks] = [t.said.filter((x) => !x.includes('Long walk')), t.said.filter((x) => x.includes('Long walk'))]; assert.equal(walks.length, 1, 'what isn’t locked is named'); assert.equal(its.length, 1, t.said.join('\n'));
    if (locked) { assert.doesNotMatch(its[0]!, /Boiler|“/); assert.match(its[0]!, /^Something that’s locked /); } else assert.match(its[0]!, whole);
  } finally { sift.value = null; }
});
