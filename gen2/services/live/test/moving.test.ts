// Moving someone here: the steps, stopped anywhere and gone on with; what waits, and for what; what comes late; the
// older one made quiet; and the way back. (./older.ts is the first generation, and core, small enough to see through.)
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { notYet } from '@inflite/server';
import { TryLater, type Pull } from '@inflite/contract';
import { keepOlder, movers, writeRow, type Mover } from '../src/moving.ts';
import { DAY, HOUR, MIN, moving, type Diary, type Kind } from './older.ts';
import { browser } from './stand.ts';

const ALL = { People: 'moved', Calendar: 'moved', Notes: 'moved', Reminders: 'moved' }, OFFERED = { People: 'offered', Calendar: 'offered', Notes: 'offered', Reminders: 'offered' };
const moved = async (o: Parameters<typeof moving>[0] = {}) => { const x = await moving(o); await x.visit(); await x.pass(2000); assert.deepEqual(await x.states(), ALL); return x; };
/** Their things as someone would see them, wherever they're kept. */
const seen = (x: Diary) => x.live().map((i) => `${i.type} ${i.title}${i.alert ? ' rings' : ''} ${i.source}`).sort();
const rows = async (x: Diary, sql: string) => (await x.w.env.DB.prepare(sql).all<Record<string, unknown>>()).results;

test('a whole diary moves: both sides counted, everything keeps what it was, and what links to something later finds it', async () => {
  const x = await moving(); await x.visit(); await x.pass(1000); const m = await x.move();
  assert.equal(m.state, 'moved'); assert.equal(m.canGoBack, true); assert.deepEqual(m.parts.map((p) => [p.name, p.there, p.here]), [['People', 2, 2], ['Calendar', 4, 4], ['Notes', 2, 2], ['Reminders', 4, 4]]); assert.ok(x.live().every((i) => i.source === 'inflite'));
  assert.deepEqual(x.item('plan').links.sort(), [x.item('call').id, x.item('lunch').id].sort()); assert.deepEqual(x.rules, ['here'], 'and rides are moved out of the rain from here');
  assert.deepEqual((['call', 'bins', 'past', 'someday'] as const).map((r) => !!x.old.get('gen1-reminders', r)!.on), [false, false, false, false], 'nothing rings there any more'); assert.ok(x.item('call').alert, 'and it does here');
  const { connections } = await x.w.t.ok(x.ada(), 'connections.list'); assert.ok(!connections.some((c) => c.id.startsWith('gen1-')), 'they aren’t something it’s connected to any more');
  await assert.rejects(x.w.t.ok(x.ada(), 'connections.set', { params: { id: 'gen1-notes' }, body: { sync: true } }), /Your notes live here now\. See Settings, From the older InFlite\./); await assert.rejects(x.w.t.ok(x.ada(), 'connections.end', { params: { id: 'gen1-notes' } }), /live here now/); await assert.rejects(x.w.t.ok(x.ada(), 'connections.start', { params: { id: 'gen1-people' }, body: {} }), /Your people live here now/);
  assert.deepEqual((await x.w.t.ok({ ...x.ada(), via: 'system' }, 'live.export') as { moves: { part: string; state: string }[] }).moves.map((r) => r.state), ['moved', 'moved', 'moved', 'moved']); assert.deepEqual(x.said, []);
});

test('it carries on where it was after being stopped at every step', async () => {
  const begin = async () => { const x = await moving(); x.old.cals.push({ id: 'cal1', name: 'School terms', url: 'https://calendar.example/terms.ics', events: [{ title: 'Term starts', starts: '2027-01-05T09:00:00.000Z' }] }); x.links['https://calendar.example/terms.ics'] = { name: 'terms.ics', events: x.old.cals[0]!.events }; return x; };
  const whole = await begin(); await whole.visit(); await whole.pass(2 * MIN); const want = seen(whole), silenced = Object.keys((await whole.was('gen1-reminders')).silenced).sort(), most = whole.count(); assert.ok(most > 80 && most < 400, String(most));
  for (let n = 1; n <= most; n++) {
    const x = await begin(); x.stopAt(n); await x.visit().catch(() => {}); await x.pass(1000); x.w.object('acc_ada').wake(); await x.visit(); await x.pass(30 * MIN);
    assert.deepEqual(await x.states(), ALL, `stopped at ${n}`); assert.deepEqual(seen(x), want, `stopped at ${n}`); assert.equal(x.live().length, 13, `stopped at ${n}: nothing twice`);
    const was = await x.was('gen1-reminders'); assert.deepEqual(Object.keys(was.silenced).sort(), silenced, `stopped at ${n}`); assert.ok(Object.values(was.silenced as Record<string, { to?: string }>).every((s) => s.to), `stopped at ${n}: each is known to be done`); assert.deepEqual(x.old.asks.filter((a) => a.what === 'push'), []); assert.deepEqual(x.journal.filter((j) => !j.startsWith('carried')), [], `stopped at ${n}: nothing there looks like a change of theirs`);
  }
});
test('and so does the way back', async () => {
  const go = async (n: number) => { const x = await moved(); x.change('shop', { title: 'shop 2' }); if (n) x.stopAt(n); await x.back().catch(() => {}); const from = x.count(); await x.pass(1000); if (n) { x.w.object('acc_ada').wake(); await x.back(); } await x.pass(30 * MIN); return { x, asks: x.count() - from }; };
  const whole = await go(0), want = seen(whole.x); assert.ok(want.every((s) => /gen1-/.test(s))); const most = whole.asks; assert.ok(most > 20, String(most));
  for (let n = 1; n <= Math.min(most, 90); n++) { const { x } = await go(n); assert.deepEqual(await x.states(), OFFERED, `stopped at ${n}`); assert.deepEqual(seen(x), want, `stopped at ${n}`); assert.deepEqual([x.old.get('gen1-reminders', 'call')!.on, x.old.get('gen1-reminders', 'past')!.on], [true, false], `stopped at ${n}`); assert.equal(x.old.get('gen1-notes', 'shop')!.title, 'shop 2'); assert.equal(x.rules.at(-1), 'back'); }
});
test('1.0 asking for a minute is waited for, and nothing is read twice', async () => {
  const x = await moving(); for (let i = 0; i < 9; i++) x.old.put('gen1-notes', `note ${i}`); let n = 0; const at: number[] = []; x.old.before = (what) => { if (what === 'read' && ++n % 5 === 0) { n++; at.push(x.w.now()); throw new TryLater(60); } };
  await x.start(); await x.pass(30 * 1000); assert.notEqual((await x.move()).state, 'moved'); await x.pass(HOUR); assert.deepEqual(await x.states(), ALL); assert.ok(at.length > 2); for (let i = 1; i < at.length; i++) assert.ok(at[i]! === at[i - 1]! || at[i]! - at[i - 1]! >= 60e3);
  // (once to move, once more for what links to what. A page is three)
  const times = new Map<string, number>(); for (const a of x.old.asked('read')) times.set(a.ref!, (times.get(a.ref!) ?? 0) + 1); assert.ok(times.get('maya')! <= 2 && [...times.values()].every((k) => k <= 5), JSON.stringify([...times]));
});
test('one record that can’t be read stops that part, and not the others; and it can be tried again', async () => {
  const x = await moving(); x.old.put('gen1-notes', 'odd', { bad: true }); await x.visit(); await x.pass(1000); assert.deepEqual(await x.states(), { ...ALL, Notes: 'stuck' }); const p = await x.part('gen1-notes'); assert.equal(p.note, 'One note in the older InFlite couldn’t be read, so notes stay there for now.'); assert.equal((await x.move()).state, 'stuck');
  assert.ok(x.item('shop').source === 'gen1-notes', 'and what’s stuck is as it was'); x.change('shop', { title: 'shop 3' }); await x.w.t.ok({ ...x.ada(), via: 'system' }, 'live.tell', { body: { touched: [{ space: 'acc_ada', kind: 'items' }] } }); await x.pass(HOUR); assert.equal(x.old.get('gen1-notes', 'shop')!.title, 'shop 3', 'both ways, still');
  x.old.edit('gen1-notes', 'odd', { bad: undefined, title: 'even' }); const m = await x.start(); assert.equal(m.move.parts[2]!.state, 'moving'); assert.equal(m.move.parts[0]!.state, 'moved'); await x.pass(1000); assert.deepEqual(await x.states(), ALL); assert.ok(x.here('document').includes('even'));
});
test('both sides are counted, and a part that doesn’t add up stays, with both numbers', async () => {
  const x = await moving(); x.old.count['gen1-people'] = 5; await x.visit(); await x.pass(1000); const p = await x.part('gen1-people'); assert.deepEqual([p.state, p.there, p.here, p.note], ['stuck', 5, 2, 'The older InFlite says it has 5 people, and 2 could be read, so people stay there for now.']); assert.deepEqual(await x.states(), { ...ALL, People: 'stuck' });
});
test('something that keeps changing there is waited for, not chased for ever', async () => {
  const x = await moving(); let on = true; x.old.before = (what, ref) => { if (on && what === 'list' && ref === 'gen1-people') x.old.edit('gen1-people', 'maya', { title: `maya ${x.count()}` }); };
  await x.visit(); await x.pass(1000); const p = await x.part('gen1-people'); assert.deepEqual([p.state, p.note], ['waiting', 'Something keeps changing in the older InFlite. This tries again in an hour.']); on = false; await x.pass(2 * HOUR); assert.deepEqual(await x.states(), ALL);
});
test('a part that’s read again as it’s switched is never counted backwards', async () => {
  const x = await moving(); for (let i = 0; i < 9; i++) x.old.put('gen1-calendar', `event ${i}`); let once = true; const at: Promise<[number, number]>[] = [];
  // (core has one of them otherwise than it's there, so all of it is read once more, a page at a time)
  x.old.before = (what, ref) => { if (once && what === 'there' && ref === 'gen1-calendar') { once = false; x.item('lunch').mark = 'another'; } if (what === 'read' || what === 'list') at.push(x.part('gen1-calendar').then((p) => [p.here ?? 0, p.there ?? 0])); };
  await x.visit(); await x.pass(1000); assert.deepEqual(await x.states(), ALL); const all = await Promise.all(at); assert.ok(!once && all.filter(([, there]) => there === 13).length > 13, 'it was read again after it was counted'); for (let i = 1; i < all.length; i++) assert.ok(all[i]![0] >= all[i - 1]![0], JSON.stringify(all)); assert.deepEqual([(await x.part('gen1-calendar')).there, (await x.part('gen1-calendar')).here], [13, 13]);
});
test('nor are there ever more here than there: what was added meanwhile is said once it’s counted', async () => {
  const x = await moving(); for (let i = 0; i < 9; i++) x.old.put('gen1-calendar', `event ${i}`); let once = true, more = true; const at: Promise<[number, number | null]>[] = [];
  x.old.before = (what, ref) => { if (once && what === 'there' && ref === 'gen1-calendar') { once = false; x.item('lunch').mark = 'another'; } else if (!once && more && what === 'list' && ref === 'gen1-calendar') { more = false; for (let i = 9; i < 14; i++) x.old.put('gen1-calendar', `event ${i}`); } if (what === 'read' || what === 'list') at.push(x.part('gen1-calendar').then((p) => [p.here ?? 0, p.there ?? null])); };
  await x.visit(); await x.pass(1000); assert.deepEqual(await x.states(), ALL); const all = await Promise.all(at); assert.ok(all.some(([, there]) => there === 13), JSON.stringify(all)); for (const [here, there] of all) assert.ok(there === null || here <= there, JSON.stringify(all)); assert.deepEqual([(await x.part('gen1-calendar')).there, (await x.part('gen1-calendar')).here], [18, 18]);
});
test('a change made there during the move is brought by it, and one made here goes there first', async () => {
  const x = await moving({ moves: '' }); await x.visit(); await x.pass(1000); x.w.env.MOVES = 'diary:ask'; let once = true; x.old.before = (what, ref) => { if (once && what === 'there' && ref === 'gen1-notes') { once = false; x.old.edit('gen1-notes', 'shop', { title: 'shop, for Sunday' }); } if (what === 'imported') x.change('plan', { title: 'the plan' }); };
  await x.start(); await x.pass(1000); assert.deepEqual(await x.states(), ALL); assert.deepEqual(x.here('document'), ['shop, for Sunday', 'the plan']); assert.equal(x.old.get('gen1-notes', 'plan')!.title, 'the plan');
});
test('nothing is switched with a change on its way there, and it says how many', async () => {
  const x = await moving({ moves: '' }); await x.visit(); await x.pass(1000); x.change('shop', { title: 'shop 4' }); x.out[0]!.tries = 9; x.w.env.MOVES = 'diary:ask'; await x.start(); await x.pass(1000);
  assert.deepEqual(await x.states(), { ...ALL, Notes: 'waiting' }); assert.equal((await x.part('gen1-notes')).note, 'One change made here hasn’t reached the older InFlite yet. This carries on when it has.'); x.out[0]!.tries = 0; await x.pass(20 * MIN); assert.deepEqual(await x.states(), ALL); assert.equal(x.old.get('gen1-notes', 'shop')!.title, 'shop 4');
});
test('an empty answer in the first read stops the move and asks', async () => {
  for (const say of ['keep', 'remove'] as const) {
    const x = await moving({ moves: '' }); await x.visit(); await x.pass(1000); for (const p of ['maya', 'tom']) x.old.drop('gen1-people', p); for (const e of ['lunch', 'dentist', 'match', 'party']) x.old.drop('gen1-calendar', e); x.w.env.MOVES = 'diary:ask'; await x.start(); await x.pass(1000);
    const p = await x.part('gen1-people'); assert.deepEqual([p.state, p.held, p.needs, p.note], ['stuck', 2, 'answer', 'The older InFlite says 2 people have gone, which is all of them. They’ve been kept here.']); const cal = await x.part('gen1-calendar'); assert.deepEqual([cal.needs, cal.note], ['answer', 'The older InFlite says 4 events have gone, which is all of them. They’ve been kept here.']); assert.equal(x.live().length, 12, 'and nothing has gone');
    for (const part of ['gen1-people', 'gen1-calendar']) { const { move } = await x.w.t.ok(x.ada(), 'moves.answer', { params: { id: 'diary', part }, body: { gone: say } }); assert.equal(move.parts.find((q) => q.id === part)!.needs, undefined); await x.w.t.ok(x.ada(), 'moves.answer', { params: { id: 'diary', part }, body: { gone: say } }); }
    await x.pass(1000); assert.deepEqual(await x.states(), ALL); assert.deepEqual([x.here('person'), x.here('event')], say === 'keep' ? [['maya', 'tom'], ['dentist', 'lunch', 'match', 'party']] : [[], []]); await x.pass(3 * HOUR); assert.equal((await x.move()).parts[0]!.held, 0, 'and it isn’t asked about again');
  }
});
test('what they’ve been asked about stays until they answer, however long that is', async () => {
  for (const say of ['keep', 'remove'] as const) {
    const x = await moving({ moves: '' }); await x.visit(); await x.pass(1000); for (const p of ['maya', 'tom']) x.old.drop('gen1-people', p); for (const e of ['lunch', 'dentist', 'match', 'party']) x.old.drop('gen1-calendar', e); x.w.env.MOVES = 'diary:ask'; await x.start(); await x.pass(5 * MIN); x.old.put('gen1-people', 'ada'); await x.pass(2 * DAY); await x.visit(); await x.pass(HOUR);
    assert.equal((await x.part('gen1-people')).needs, 'answer'); assert.ok(x.item('ada'), 'the ordinary reading goes on'); assert.equal(x.live().length, 13, 'and takes none of them, though now they aren’t all there were');
    for (const part of ['gen1-people', 'gen1-calendar']) await x.w.t.ok(x.ada(), 'moves.answer', { params: { id: 'diary', part }, body: { gone: say } }); await x.pass(2 * HOUR); assert.deepEqual(await x.states(), ALL); assert.deepEqual([x.here('person'), x.here('event')], say === 'keep' ? [['ada', 'maya', 'tom'], ['dentist', 'lunch', 'match', 'party']] : [['ada'], []]);
  }
});
test('told to remove them once they’re back there, it removes none', async () => {
  const x = await moving({ moves: '' }); await x.visit(); await x.pass(1000); const all = new Map(x.old.all.get('gen1-calendar')!); x.old.all.get('gen1-calendar')!.clear(); x.w.env.MOVES = 'diary:ask'; await x.start(); await x.pass(1000); assert.equal((await x.part('gen1-calendar')).needs, 'answer');
  for (const [k, v] of all) x.old.all.get('gen1-calendar')!.set(k, v); await x.w.t.ok(x.ada(), 'moves.answer', { params: { id: 'diary', part: 'gen1-calendar' }, body: { gone: 'remove' } }); await x.pass(1000); assert.deepEqual(await x.states(), ALL); assert.deepEqual(x.here('event'), ['dentist', 'lunch', 'match', 'party']);
});
test('something missing once isn’t gone; missing twice, an hour apart, is', async () => {
  const x = await moved(); const sync = (k: Kind) => x.pass(HOUR + MIN); for (let i = 0; i < 6; i++) x.old.put('gen1-notes', `n${i}`); await sync('gen1-notes'); assert.equal(x.here('document').length, 8);
  const shop = x.old.get('gen1-notes', 'shop')!; x.old.drop('gen1-notes', 'shop'); await sync('gen1-notes'); assert.ok(x.here('document').includes('shop')); assert.ok('shop' in (await x.was('gen1-notes')).missing);
  // (back again: only a bad moment)
  x.old.all.get('gen1-notes')!.set('shop', shop); await x.pass(2 * HOUR + 5 * MIN); assert.ok(x.here('document').includes('shop')); assert.deepEqual((await x.was('gen1-notes')).missing ?? {}, {});
  x.old.drop('gen1-notes', 'shop'); await sync('gen1-notes'); assert.ok(x.here('document').includes('shop')); await x.pass(2 * HOUR); assert.ok(!x.here('document').includes('shop')); assert.deepEqual((await x.was('gen1-notes')).missing ?? {}, {});
});
test('an older InFlite that suddenly says everything is gone removes nothing here', async () => {
  const x = await moved(); for (const k of ['gen1-people', 'gen1-calendar', 'gen1-notes', 'gen1-reminders'] as const) x.old.all.get(k)!.clear(); await x.pass(5 * HOUR); assert.equal(x.here().length, 12);
  const p = await x.part('gen1-calendar'); assert.deepEqual([p.state, p.held, p.needs, p.note], ['moved', 4, 'answer', 'The older InFlite says 4 events have gone. They’ve been kept here.']); await x.pass(DAY); assert.deepEqual(x.rung().filter((t) => /diary/.test(t)), ['Moving your diary needs a look'], 'said once, after a day'); await x.pass(3 * DAY); assert.equal(x.rung().filter((t) => /diary/.test(t)).length, 1);
  await x.w.t.ok(x.ada(), 'moves.answer', { params: { id: 'diary', part: 'gen1-calendar' }, body: { gone: 'remove' } }); assert.deepEqual(x.here('event'), []); await x.w.t.ok(x.ada(), 'moves.answer', { params: { id: 'diary', part: 'gen1-notes' }, body: { gone: 'keep' } }); await x.pass(3 * HOUR); assert.equal(x.here('document').length, 2); assert.deepEqual([(await x.part('gen1-notes')).needs, (await x.part('gen1-notes')).held], [undefined, 0]);
});
test('those that come back there after all aren’t asked about any more', async () => {
  const x = await moved(), all = new Map(x.old.all.get('gen1-calendar')!); x.old.all.get('gen1-calendar')!.clear(); await x.pass(3 * HOUR); assert.equal((await x.part('gen1-calendar')).held, 4); for (const [k, v] of all) x.old.all.get('gen1-calendar')!.set(k, v); await x.pass(2 * HOUR); const p = await x.part('gen1-calendar'); assert.deepEqual([p.held, p.needs, p.note], [0, undefined, undefined]); assert.equal(x.here('event').length, 4);
});
test('from an account that’s being deleted there, nothing that’s missing is believed', async () => {
  const x = await moved(); x.old.drop('gen1-notes', 'shop'); await x.pass(HOUR + MIN); const { gen1: _, ...without } = x.ada(); x.old.before = (what) => { if (what === 'there') x.w.actors.acc_ada = { ...without, gen1gone: true }; }; await x.pass(2 * HOUR); assert.ok(x.here('document').includes('shop'));
  await x.w.t.ok({ ...x.w.actors.acc_ada!, via: 'system' }, 'live.sync'); await x.pass(DAY); assert.equal(x.here().length, 12); const m = await x.move(); assert.deepEqual([m.state, m.canGoBack], ['moved', false]); await assert.rejects(x.back(), /account has gone, so this can’t go back/);
});
test('nothing starts a sync of a part while it’s moving', async () => {
  const x = await moving({ moves: 'diary:ask' }); await x.visit(); await x.pass(1000); let on = true; x.old.before = (what, ref) => { if (on && what === 'there' && ref === 'gen1-notes') throw new TryLater(600); }; await x.start(); await x.pass(1000); assert.deepEqual((await rows(x, "SELECT state, step FROM moves WHERE part = 'gen1-notes'"))[0], { state: 'waiting', step: 'count' }, 'part way, and it says so'); const before = x.old.asks.length;
  x.change('shop', { title: 'shop 5' }); await assert.rejects(x.w.t.ok(x.ada(), 'connections.set', { params: { id: 'gen1-notes' }, body: { sync: true } }), /Your notes are moving\. Wait until that’s done\./); await x.visit(); await x.w.t.ok({ ...x.ada(), via: 'system' }, 'live.tell', { body: { touched: [{ space: 'acc_ada', kind: 'items' }] } }); await x.pass(8 * MIN);
  assert.deepEqual(x.old.asks.slice(before).filter((a) => a.ref === 'gen1-notes' || a.what === 'push'), [], '“sync now”, a change made here and the clock'); on = false; await x.pass(HOUR); assert.equal(x.old.get('gen1-notes', 'shop')!.title, 'shop 5'); assert.deepEqual(await x.states(), ALL);
});
test('paused waits, disconnected brings nothing, and one that’s ending ends first', async () => {
  const x = await moving({ moves: '' }); await x.visit(); await x.pass(1000); const set = (id: string, paused: boolean) => x.w.t.ok(x.ada(), 'connections.set', { params: { id }, body: { paused } }), end = (id: string, keep: boolean) => x.w.t.ok(x.ada(), 'connections.end', { params: { id }, query: { keep: keep ? '1' : '0' } });
  await set('gen1-people', true); await end('gen1-notes', false); let down = true; const real = x.w.core['source.end']!; x.w.core['source.end'] = (c) => { if (down) throw new Error('down'); return real(c); }; await end('gen1-calendar', false).catch(() => {}); x.w.env.MOVES = 'diary:ask';
  const before = await x.move(); assert.deepEqual(before.parts.map((p) => [p.state, p.note, p.needs]), [['offered', 'Paused. Carry on with People first.', 'resume'], ['offered', 'Disconnected, so nothing will be brought.', undefined], ['offered', 'Disconnected, so nothing will be brought.', undefined], ['offered', undefined, undefined]]);
  await x.start(); await x.pass(1000); const m = await x.move(); assert.deepEqual(m.parts.map((p) => p.state), ['waiting', 'waiting', 'moved', 'moved']); assert.deepEqual([m.parts[0]!.needs, m.parts[0]!.note], ['resume', 'Paused. Carry on with People first.']); assert.equal(m.parts[2]!.note, 'You disconnected this, so nothing was brought.'); assert.match(m.parts[1]!.note!, /still clearing up/); assert.deepEqual(x.here('document'), []);
  down = false; await x.pass(20 * MIN); assert.equal((await x.part('gen1-calendar')).note, 'You disconnected this, so nothing was brought.'); assert.ok(!x.live().some((i) => i.type === 'event'), 'what they’d asked to have removed was'); assert.equal(x.homes.get('gen1-calendar'), true, 'and new ones are made here'); assert.equal((await x.part('gen1-people')).state, 'waiting');
  await set('gen1-people', false); await x.pass(1000); assert.equal((await x.part('gen1-people')).state, 'moved'); assert.deepEqual(x.here('person'), ['maya', 'tom']);
  // (to have it after all: go back, connect it, and move)
  await x.back(); await x.pass(1000); await x.w.t.ok(x.ada(), 'connections.start', { params: { id: 'gen1-notes' }, body: {} }); await x.pass(1000); await x.start(); await x.pass(1000); assert.deepEqual(x.here('document'), ['plan', 'shop']);
});
test('one that was kept when it was disconnected stays, and isn’t brought a second time', async () => {
  const x = await moving({ moves: '' }); await x.visit(); await x.pass(1000); await x.w.t.ok(x.ada(), 'connections.end', { params: { id: 'gen1-notes' }, query: { keep: '1' } }); x.w.env.MOVES = 'diary:all'; await x.visit(); await x.pass(DAY); assert.deepEqual(x.here('document'), ['plan', 'shop']); assert.deepEqual(await x.states(), ALL);
});
test('with MOVES naming one area, no other can be started; and an owner’s is nobody else’s', async () => {
  const x = await moving({ moves: 'diary:ask' }); for (const id of ['files', 'photo', 'weather', 'mail', 'chat']) await assert.rejects(x.w.t.ok(x.ada(), 'moves.start', { params: { id }, body: {} } as never), /can’t be moved here yet/); await assert.rejects(x.w.t.ok(x.ada(), 'moves.back', { params: { id: 'files' } }), /hasn’t been moved/); assert.deepEqual((await x.w.t.ok(x.ada(), 'moves.list')).moves.map((m) => m.id), ['diary']);
  const y = await moving({ moves: 'diary:owner' }); await assert.rejects(y.start(), /can’t be moved here yet/); assert.deepEqual((await y.w.t.ok(y.ada(), 'moves.list')).moves, []); y.w.actors.acc_ada = { ...y.ada(), role: 'owner' }; await y.visit(); await y.pass(HOUR); assert.deepEqual(await y.states(), OFFERED, 'and is only offered'); await y.start(); await y.pass(1000); assert.deepEqual(await y.states(), ALL);
  // (someone with nothing there is never shown it)
  const { gen1: _, ...z } = y.ada(); assert.deepEqual((await y.w.t.ok({ ...z, account: 'acc_tom' }, 'moves.list')).moves, []); await assert.rejects(y.w.t.ok({ ...z, account: 'acc_tom' }, 'moves.start', { params: { id: 'diary' }, body: {} }), /Sign in to the older InFlite first/);
});
test('with MOVES empty nothing is offered and nothing changes', async () => {
  const x = await moving({ moves: '' }); await x.visit(); await x.pass(3 * DAY); assert.deepEqual((await x.w.t.ok(x.ada(), 'moves.list')).moves, []); assert.deepEqual(await rows(x, 'SELECT * FROM moves'), []); assert.deepEqual(x.old.asks.filter((a) => !['list', 'read'].includes(a.what) && (a.ref || !/\/today\/(notify|rules)$/.test(a.what))), [], 'its quiet hours are looked at, and nothing’s sent'); assert.equal(x.old.get('gen1-reminders', 'call')!.on, true); assert.deepEqual(x.homes.size, 0); await assert.rejects(x.start(), /can’t be moved here yet/);
});
test('MOVES emptied half way: what hasn’t moved is as if it had never begun, what has stays, and it starts again by itself once it may', async () => {
  const x = await moving(); let on = true; x.old.before = (what, ref) => { if (on && ref === 'gen1-notes' && what === 'there') throw new TryLater(60); }; await x.visit(); await x.pass(1000); assert.deepEqual(await x.states(), { ...ALL, Notes: 'moving' }); x.w.env.MOVES = ''; await x.pass(10 * MIN); assert.deepEqual(await x.states(), { ...ALL, Notes: 'offered' }); on = false;
  x.old.edit('gen1-notes', 'shop', { title: 'shop 6' }); await x.pass(HOUR); assert.equal(x.item('shop 6').source, 'gen1-notes', 'and is read as it was'); x.old.put('gen1-people', 'ada'); await x.pass(HOUR); assert.ok(x.here('person').includes('ada'), 'what moved stays in step');
  await x.visit(); await x.pass(1000); assert.deepEqual(await x.states(), { ...ALL, Notes: 'offered' }, 'not while it may not'); x.w.env.MOVES = 'diary:all'; await x.visit(); await x.pass(1000); assert.deepEqual(await x.states(), ALL);
});
test('told to go back while it was being taken back for them, it’s they who went back', async () => {
  const x = await moving(); x.old.before = (what) => { if (what === 'there') throw new TryLater(60); }; await x.visit(); await x.pass(1000); x.w.env.MOVES = ''; await x.back(); await x.pass(HOUR); assert.deepEqual((await x.w.t.ok(x.ada(), 'moves.list')).moves, []); x.old.before = undefined; x.w.env.MOVES = 'diary:all'; await x.visit(); await x.pass(DAY); assert.deepEqual(await x.states(), OFFERED);
  const y = await moving(); y.old.before = (what) => { if (what === 'there') throw new TryLater(60); }; await y.visit(); await y.pass(1000); y.w.env.MOVES = ''; await y.pass(HOUR); await y.back(); y.old.before = undefined; y.w.env.MOVES = 'diary:all'; await y.visit(); await y.pass(1000); assert.deepEqual(await y.states(), OFFERED);
});
test('two taps, or two devices, are one move', async () => {
  const x = await moving({ moves: 'diary:ask' }), [a, b] = await Promise.all([x.start(), x.start()]); assert.equal(a.move.state, 'moving'); assert.deepEqual(a, b); await x.pass(1000); const m = await x.move(); assert.deepEqual((await x.start()).move, m); assert.equal(x.w.asked('source.move').length, 4);
  const [c, d] = await Promise.all([x.back(), x.back()]); assert.equal(c.move.state, 'returning'); assert.deepEqual(c, d); assert.equal((await x.start()).move.state, 'returning'); await x.pass(1000); assert.deepEqual(await x.states(), OFFERED);
});
test('it moves by itself when they next open InFlite, and never again once they’ve gone back', async () => {
  const x = await moved(); await x.back(); await x.pass(1000); assert.deepEqual(await x.states(), OFFERED); for (let i = 0; i < 3; i++) { await x.visit(); await x.pass(DAY); } assert.deepEqual(await x.states(), OFFERED); assert.ok(x.live().every((i) => i.source !== 'inflite')); await x.start(); await x.pass(1000); assert.deepEqual(await x.states(), ALL); assert.equal(x.live().length, 12);
});
test('1.0 being down is waited for, said after a while, and nothing is lost', async () => {
  const x = await moving(); let down = true; x.old.before = () => { if (down) throw new TryLater(120); }; await x.visit(); await x.pass(HOUR); const p = await x.part('gen1-people'); assert.deepEqual([p.state, p.note], ['waiting', 'The older InFlite isn’t answering. This carries on when it does.']); down = false; await x.pass(6 * HOUR); assert.deepEqual(await x.states(), ALL); assert.equal((await x.part('gen1-people')).note, undefined);
});
test('1.0 stopping part way, and not to be asked again for five minutes, is said by then, and it’s asked no more often', async () => {
  const x = await moving(); let down = false, n = 0; const at: number[] = []; x.old.before = (what, ref) => { if (what === 'read' && ref === 'dentist') down = true; if (down) { if (what === 'list' && ref === 'gen1-calendar' || what === 'read') at.push(x.w.now()); n++; throw new TryLater(300); } }; const say = 'The older InFlite isn’t answering. This carries on when it does.';
  await x.visit(); await x.pass(MIN); let p = await x.part('gen1-calendar'); assert.deepEqual([p.state, p.note], ['waiting', say]); assert.ok(n > 0); await x.pass(20 * MIN); for (let i = 1; i < at.length; i++) assert.ok(at[i]! - at[i - 1]! >= 300e3, String(at)); assert.ok(at.length > 1);
  x.old.before = undefined; await x.pass(HOUR); assert.deepEqual(await x.states(), ALL); p = await x.part('gen1-calendar'); assert.equal(p.note, undefined);
  // (and on the way back, where it's no longer said once it answers)
  const y = await moved(), said = async () => (await rows(y, "SELECT note FROM moves WHERE part = 'gen1-reminders'"))[0]!.note; y.old.before = () => { throw new TryLater(300); }; await y.back(); await y.pass(MIN); assert.equal(await said(), say); let after: Promise<unknown> | undefined; y.old.before = undefined; const back = y.w.core['source.back']!; y.w.core['source.back'] = ((c: Parameters<typeof back>[0]) => { if ((c.body as unknown as { connector: string }).connector === 'gen1-reminders') after ??= said(); return back(c); }) as typeof back; await y.pass(HOUR); assert.deepEqual(await y.states(), OFFERED); assert.equal(await after, null);
});
test('1.0 away for a day: whatever’s waiting asks again within ten minutes every time, moving or back again, and goes on within ten of its return', async () => {
  const x = await moving(), at: number[] = []; x.old.before = () => { at.push(x.w.now()); throw new TryLater(120); }; await x.visit(); await x.pass(DAY); at.sort((a, b) => a - b); const gaps = at.slice(1).map((t, i) => t - at[i]!); assert.ok(at.length > 100 && Math.max(...gaps) <= 11 * MIN, String(Math.max(...gaps) / MIN));
  x.old.before = undefined; await x.pass(15 * MIN); assert.deepEqual(await x.states(), ALL);
  // (one it asks for itself is kept to, however long)
  const y = await moving(), then: number[] = []; y.old.before = () => { then.push(y.w.now()); throw new TryLater(3000); }; await y.visit(); await y.pass(5 * HOUR); const first = then[0]!; assert.ok(then.every((t) => t < first + MIN || t >= first + 3000e3), String(then.map((t) => (t - first) / MIN)));
});
test('signed out there: it says so, and carries on as soon as they’ve been', async () => {
  const x = await moving({ moves: 'diary:ask' }); await x.start(); const { gen1, ...out } = x.ada(); x.w.actors.acc_ada = out; await x.pass(2 * HOUR); const { moves } = await x.w.t.ok(out, 'moves.list'); assert.ok(moves[0]!.parts.every((p) => p.state === 'waiting' && p.note === 'Sign in to the older InFlite once to carry on.')); x.w.actors.acc_ada = { ...out, gen1 }; await x.visit(); await x.pass(1000); assert.deepEqual(await x.states(), ALL);
});
test('and so does the way back', async () => {
  const x = await moved(), { gen1, ...out } = x.ada(); await x.back(); x.w.actors.acc_ada = out; await x.pass(1000); assert.equal((await rows(x, 'SELECT note FROM moves'))[0]!.note, 'Sign in to the older InFlite once to carry on.'); x.w.actors.acc_ada = { ...out, gen1 }; await x.visit(); await x.pass(1000); assert.deepEqual(await x.states(), OFFERED);
});
test('nobody to do it as: it waits a day, changes nothing, and goes on', async () => {
  const x = await moving({ moves: 'diary:ask' }); await x.start(); const ada = x.ada(), n = x.count(); x.w.actors.acc_ada = null; await x.pass(3 * DAY); assert.ok(x.count() - n < 20); x.w.actors.acc_ada = ada; await x.pass(DAY); assert.deepEqual(await x.states(), ALL);
});
test('the account there goes while it’s moving: what it gave stays, and is theirs', async () => {
  const x = await moving(); x.old.before = (what, ref) => { if (what === 'there' && ref !== 'gen1-people') throw new TryLater(60); }; await x.visit(); await x.pass(1000); const { gen1: _, ...gone } = x.ada(); x.w.actors.acc_ada = { ...gone, gen1gone: true }; await x.pass(HOUR); const m = await x.move(); assert.equal(m.state, 'moved'); assert.equal(m.parts[2]!.note, 'The older InFlite account has gone. What had come from it is here.'); assert.equal(x.here().length, 12);
});

/* ---- reminders ---- */
test('reminders are silenced only once a device here can be told', async () => {
  const x = await moving({ device: false }); await x.visit(); await x.pass(1000); assert.deepEqual(await x.states(), { ...ALL, Reminders: 'waiting' }); const p = await x.part('gen1-reminders'); assert.deepEqual([p.needs, p.note], ['notify', 'Reminders will only reach you if notifications are on here.']); await x.pass(DAY); assert.equal(x.old.get('gen1-reminders', 'call')!.on, true); assert.deepEqual(x.rung(), []);
  // (moved without them, 1.0 goes on ringing until there's something here that can)
  await x.start({ quiet: true }); await x.pass(1000); assert.deepEqual(await x.states(), ALL); await x.pass(2 * HOUR); assert.equal(x.old.get('gen1-reminders', 'bins')!.on, true); await x.w.t.ok(x.ada(), 'push.on', { body: (await browser()).sub }); await x.pass(1000); assert.equal(x.old.get('gen1-reminders', 'bins')!.on, false);
  const y = await moving({ device: false }); await y.visit(); await y.pass(1000); await y.w.t.ok(y.ada(), 'push.on', { body: (await browser()).sub }); await y.pass(1000); assert.deepEqual(await y.states(), ALL, 'and turning them on is all it waits for');
  const z = await moving({ device: false }); for (const r of ['call', 'bins']) z.old.drop('gen1-reminders', r); await z.visit(); await z.pass(1000); assert.deepEqual(await z.states(), ALL, 'with none still to come there’s nothing to wait for');
});
const RINGS = 'The older InFlite still reminds you, until notifications are on here.';
test('moved without them, it says that the older one still reminds them, for as long as it does', async () => {
  const x = await moving({ device: false }); await x.visit(); await x.pass(1000); await x.start({ quiet: true }); await x.pass(1000); assert.deepEqual(await x.states(), ALL); assert.equal((await x.part('gen1-reminders')).note, RINGS); await x.pass(2 * HOUR); assert.equal((await x.part('gen1-reminders')).note, RINGS);
  await x.w.t.ok(x.ada(), 'push.on', { body: (await browser()).sub }); await x.pass(1000); assert.equal(x.old.get('gen1-reminders', 'bins')!.on, false); assert.equal((await x.part('gen1-reminders')).note, undefined);
  // (with none to come there's nothing to say, until one comes late)
  const z = await moving({ device: false }); for (const r of ['call', 'bins']) z.old.drop('gen1-reminders', r); await z.visit(); await z.pass(1000); assert.deepEqual(await z.states(), ALL); assert.equal((await z.part('gen1-reminders')).note, undefined);
  z.old.put('gen1-reminders', 'tablets', { due: z.w.now() + 8 * HOUR, on: true }); await z.pass(HOUR + MIN); assert.equal((await z.part('gen1-reminders')).late, 1); assert.equal((await z.part('gen1-reminders')).note, RINGS);
  // (and with the account there gone, nothing there reminds them of anything)
  const { gen1: _, ...gone } = z.ada(); z.w.actors.acc_ada = { ...gone, gen1gone: true }; await z.visit(); await z.pass(MIN); assert.equal((await z.part('gen1-reminders')).note, undefined);
});
test('and once the last there has rung, it doesn’t say so any more: one made here never rings there', async () => {
  const x = await moving({ device: false }); await x.visit(); await x.pass(1000); await x.start({ quiet: true }); await x.pass(1000); const n = x.old.asked('there').length; await x.pass(DAY); assert.equal((await x.part('gen1-reminders')).note, RINGS, 'one is still to come'); assert.equal(x.old.asked('there').length, n, 'and it isn’t asked again before that');
  await x.pass(DAY + HOUR); assert.equal((await x.part('gen1-reminders')).note, undefined); assert.equal(x.old.get('gen1-reminders', 'bins')!.on, true, 'nothing there is changed');
  await x.w.t.ok(x.ada(), 'push.on', { body: (await browser()).sub }); await x.pass(1000); assert.deepEqual(await rows(x, "SELECT step FROM moves WHERE part = 'gen1-reminders'"), [{ step: 'done' }]);
});
test('what they’re asked of those that have gone doesn’t hide it, nor lose it', async () => {
  const x = await moving({ device: false }); await x.visit(); await x.pass(1000); for (const r of ['one', 'two', 'three']) x.old.put('gen1-reminders', r); await x.start({ quiet: true }); await x.pass(1000); for (const r of ['call', 'past', 'someday', 'one', 'two']) x.old.drop('gen1-reminders', r); await x.pass(3 * HOUR); const p = await x.part('gen1-reminders'); assert.equal(p.needs, 'answer'); assert.match(p.note!, /have gone/);
  const { move } = await x.w.t.ok(x.ada(), 'moves.answer', { params: { id: 'diary', part: 'gen1-reminders' }, body: { gone: 'keep' } }); assert.equal(move.parts[3]!.note, RINGS); await x.pass(HOUR); assert.equal((await x.part('gen1-reminders')).note, RINGS);
});
test('an older one that said there were none, and an answer to that, still leaves the question about notifications', async () => {
  for (const [say, comes] of [['keep', false], ['keep', true], ['remove', true], ['remove', false]] as const) {
    const x = await moving({ moves: '', device: false }), had = (['call', 'bins', 'past', 'someday'] as const).map((r) => x.old.get('gen1-reminders', r)!); await x.visit(); await x.pass(1000); for (const r of had) x.old.drop('gen1-reminders', r.ref); x.w.env.MOVES = 'diary:ask'; await x.start(); await x.pass(1000); assert.equal((await x.part('gen1-reminders')).needs, 'answer');
    if (comes) for (const r of had) x.old.put('gen1-reminders', r.ref, r); await x.w.t.ok(x.ada(), 'moves.answer', { params: { id: 'diary', part: 'gen1-reminders' }, body: { gone: say } }); await x.pass(1000); const p = await x.part('gen1-reminders'), of = `${say}${comes ? ', and they were back' : ''}`;
    // (told to remove them, and they were still gone: there's nothing left to be reminded of)
    if (say === 'remove' && !comes) { assert.deepEqual([p.state, p.needs], ['moved', undefined], of); continue; }
    assert.deepEqual([p.state, p.needs, p.note], ['waiting', 'notify', 'Reminders will only reach you if notifications are on here.'], of); await x.pass(DAY); assert.equal((await x.part('gen1-reminders')).needs, 'notify', of);
    if (comes) await x.w.t.ok(x.ada(), 'push.on', { body: (await browser()).sub }); else await x.start({ quiet: true }); await x.pass(1000); assert.deepEqual(await x.states(), ALL, of); assert.equal(x.here('task').length, 4, of); assert.equal((await x.part('gen1-reminders')).note, undefined, `${of}: nothing rings there now`);
  }
});
test('what they chose the last time isn’t what they choose this time', async () => {
  const x = await moving({ moves: 'diary:ask', device: false }); await x.start({ quiet: true }); await x.pass(1000); assert.deepEqual(await x.states(), ALL); await x.back(); await x.pass(1000); await x.start(); await x.pass(1000); assert.deepEqual(await x.states(), { ...ALL, Reminders: 'waiting' }); assert.equal((await x.part('gen1-reminders')).needs, 'notify');
});
test('stopped between writing it down, telling 1.0 and taking its time: every silenced reminder is known, and done once', async () => {
  for (const after of ['written', 'hush', 'mark'] as const) {
    const x = await moving({ device: false }); await x.start({ quiet: true }); await x.pass(1000); let armed = true; const mark = x.w.core['source.mark']!, hush = x.older.hush; const die = () => { armed = false; x.stopAt(1); };
    if (after === 'hush') x.older.hush = (a, b) => { if (armed) die(); return hush(a, b); }; else if (after === 'mark') x.w.core['source.mark'] = (c) => { if (armed) die(); return mark(c); }; else x.older.hush = async (a, b) => { if (armed) { die(); await x.older.there(a, 'gen1-reminders'); } return hush(a, b); };
    await x.w.t.ok(x.ada(), 'push.on', { body: (await browser()).sub }).catch(() => {}); await x.pass(1000); assert.equal(x.stops(), 1, after); const half = (await x.was('gen1-reminders')).silenced; assert.deepEqual(Object.values(half as Record<string, { v: number; from: string; to?: string }>).map((s) => [typeof s.v, typeof s.from, s.to]), Array(3).fill(['number', 'string', undefined]), after);
    x.w.object('acc_ada').wake(); await x.pass(HOUR); const v = (r: string) => x.old.get('gen1-reminders', r)!; assert.deepEqual(['call', 'bins', 'past'].map((r) => [v(r).v, v(r).on]), [[2, false], [2, false], [2, false]], `${after}: once each`);
    for (const [ref, s] of Object.entries((await x.was('gen1-reminders')).silenced as Record<string, { to: string }>)) { assert.ok(s.to, ref); assert.equal(x.came.get(`gen1-reminders ${ref}`)!.mark, s.to); } await x.pass(3 * HOUR); assert.equal((await x.part('gen1-reminders')).late, 0); assert.deepEqual(x.journal, []); assert.ok(x.item('call').alert || x.w.now() > 0);
  }
});
test('silencing isn’t a change of theirs: one edited here too leaves no line about 1.0', async () => { const x = await moved(); x.change('call', { title: 'call Maya' }); await x.pass(5 * HOUR); assert.deepEqual(x.journal, []); assert.equal((await x.part('gen1-reminders')).late, 0); assert.ok(x.item('call Maya').alert); });
test('someone turns it back on, or changes it, as it’s being silenced: what they did is read, and it’s silenced as it is then', async () => {
  const x = await moving({ device: false }); await x.start({ quiet: true }); await x.pass(1000); let once = true; x.old.before = (what, ref) => { if (what === 'hush' && ref === 'bins' && once) { once = false; x.old.edit('gen1-reminders', 'bins', { title: 'bins and boxes' }); } }; await x.w.t.ok(x.ada(), 'push.on', { body: (await browser()).sub }); await x.pass(1000); assert.equal(x.old.get('gen1-reminders', 'bins')!.on, false);
  await x.pass(HOUR + MIN); assert.ok(x.here('task').includes('bins and boxes'), 'their change came'); assert.ok(x.item('bins and boxes').alert, 'and it still rings here'); x.old.edit('gen1-reminders', 'bins', { on: true }); await x.pass(HOUR + MIN); assert.equal(x.old.get('gen1-reminders', 'bins')!.on, false, 'and once turned on there, it’s silenced afresh');
});
test('a reminder 1.0 has rung isn’t rung again here; one it was too quiet to ring is', async () => {
  for (const devices of [1, 0]) { const x = await moved(); x.old.devices = devices; await x.pass(20 * MIN); x.old.put('gen1-reminders', 'tablets', { due: x.w.now() + 30 * MIN, on: true }); await x.pass(HOUR + MIN); assert.ok(x.here('task').includes('tablets')); await x.pass(HOUR); assert.deepEqual(x.rung().filter((t) => t === 'tablets'), devices ? [] : ['tablets']); }
});
test('a late reminder is brought, then silenced', async () => {
  const x = await moved(); x.old.put('gen1-reminders', 'tablets', { due: x.w.now() + 8 * HOUR, on: true }); await x.pass(HOUR + MIN); assert.ok(x.item('tablets').alert); assert.equal(x.old.get('gen1-reminders', 'tablets')!.on, false); assert.equal((await x.part('gen1-reminders')).late, 1); await x.pass(8 * HOUR); assert.equal(x.rung().filter((t) => t === 'tablets').length, 1, 'and rings once');
});
test('one made or put forward there just after the hourly reading is told of here, once and in time', async () => {
  for (const ref of ['tablets', 'bins']) {
    const x = await moved(); let due = 0; x.old.before = (what, part) => { if (due || what !== 'there' || part !== 'gen1-reminders') return; due = x.w.now() + 20 * MIN; if (ref === 'bins') x.old.edit('gen1-reminders', ref, { due, on: true }); else x.old.put('gen1-reminders', ref, { due, on: true }); };
    await x.pass(HOUR + MIN); assert.ok(due, 'it was between the two'); assert.equal(x.old.get('gen1-reminders', ref)!.on, false); await x.pass(due - x.w.now() + MIN); assert.deepEqual(x.rung().filter((t) => t === ref), [ref]); await x.pass(3 * HOUR); assert.deepEqual(x.rung().filter((t) => t === ref), [ref]);
  }
});
test('while all of it is gone through again for its links, the ordinary read waits; and it goes on if that never works', async () => {
  const again = async (refuses: number) => {
    const x = await moved(); await x.pass(58 * MIN); let n = 0; x.old.before = (what, ref) => { if (what === 'list' && ref === 'gen1-notes' && n++ < refuses) throw new TryLater(90); };
    await x.w.env.DB.prepare("UPDATE moves SET step = 'links' WHERE part = 'gen1-notes'").run(); await x.visit(); return { x, fails: async () => (await x.w.env.DB.prepare("SELECT fails FROM connections WHERE id = 'gen1-notes'").first<{ fails: number }>())!.fails };
  };
  const { x, fails } = await again(3); for (let i = 0; i < 30; i++) { await x.pass(MIN); assert.equal(await fails(), 0); } x.old.put('gen1-notes', 'later'); await x.pass(2 * HOUR); assert.ok(x.here('document').includes('later'));
  const never = await again(1e9); await never.x.pass(5 * HOUR); assert.ok(await never.fails() > 0, 'and says so');
});
test('going back wakes only reminders still to come, before anything is read', async () => {
  const x = await moved(); await x.pass(6 * HOUR); const from = x.old.asks.length; await x.back(); await x.pass(1000); assert.deepEqual(await x.states(), OFFERED); assert.deepEqual(['call', 'bins', 'past'].map((r) => x.old.get('gen1-reminders', r)!.on), [false, true, false], 'one that has gone by would be rung there and then');
  const did = x.old.asks.slice(from), first = did.findIndex((a) => a.what === 'list' && a.ref === 'gen1-reminders'), spoke = did.findIndex((a) => a.what === 'speak'); assert.ok(spoke >= 0 && first > spoke); assert.ok('past' in (await x.was('gen1-reminders')).silenced); assert.equal(x.out.length, 0); assert.ok(!('bins' in (await x.was('gen1-reminders')).silenced)); assert.deepEqual(x.rules, ['here', 'back']);
});
test('going back stops the hourly reading first, so that nothing is made quiet after it was woken', async () => {
  const x = await moved(); x.old.put('gen1-reminders', 'tablets', { due: x.w.now() + DAY, on: true }); const hush = x.older.hush; let once = true, over: Promise<void> | undefined;
  // (the reading is at it, about to ask, as they press the button. Its ask only goes once the way back has had time to finish, if nothing stops it)
  x.older.hush = async (api, b) => { if (once && b.ref === 'tablets') { once = false; await x.back(); over = x.w.object('acc_ada').me.alarm(); await new Promise((f) => setTimeout(f, 300)); await api.gen1('/api/account/today/notify'); } return hush(api, b); };
  await x.pass(HOUR + MIN); assert.ok(over); await over; await x.pass(HOUR); assert.ok(!x.old.asked('hush').some((a) => a.ref === 'tablets')); assert.deepEqual(await x.states(), OFFERED); assert.equal(x.old.get('gen1-reminders', 'tablets')!.on, true);
});
test('after going back, one due on a day with no time still rings here', async () => {
  const x = await moving({ moves: 'diary:ask' }); await x.start(); await x.pass(1000); await x.pass(6 * HOUR); await x.back(); await x.pass(1000); x.old.edit('gen1-reminders', 'past', { title: 'past it' }); await x.pass(HOUR); assert.ok(x.item('past it').alert, 'its alert isn’t cleared by our own silence');
});
test('after going back, one that had gone by is turned on there again once it comes round', async () => {
  const x = await moving({ moves: 'diary:ask' }); await x.start(); await x.pass(1000); await x.back(); await x.pass(1000); assert.equal(x.old.get('gen1-reminders', 'past')!.on, false); x.old.edit('gen1-reminders', 'past', { due: x.w.now() + DAY }); await x.pass(HOUR); assert.equal(x.old.get('gen1-reminders', 'past')!.on, true); assert.deepEqual((await x.was('gen1-reminders')).silenced, {}, 'and there’s none left to know of');
});
test('what’s missing when they go back is still seen to', async () => { const x = await moved(); for (let i = 0; i < 6; i++) x.old.put('gen1-notes', `n${i}`); await x.pass(HOUR + MIN); x.old.drop('gen1-notes', 'n1'); await x.pass(HOUR); await x.back(); await x.pass(3 * HOUR); assert.ok(!x.live().some((i) => i.title === 'n1')); assert.equal(x.live().filter((i) => i.type === 'document').length, 7); });

/* ---- calendars ---- */
const TERMS = 'https://calendar.example/private-9f2c/terms.ics', CLUB = 'https://club.example/k-77/fixtures.ics', ev = (title: string, starts = '2027-01-05T09:00:00.000Z') => ({ title, starts });
const feeds = (x: Diary) => { x.old.cals.push({ id: 'cal1', name: 'School terms', url: TERMS, events: [ev('Term starts'), ev('Half term', '2027-02-15T09:00:00.000Z')] }, { id: 'cal2', name: 'Fixtures', events: [ev('Home to Tom’s', '2021-05-01T14:00:00.000Z'), ev('Away')] }); };
test('a calendar from a file becomes theirs, and one with a link is read from its own address', async () => {
  const x = await moving(); feeds(x); x.links[TERMS] = { name: 'terms.ics', events: [ev('Term starts'), ev('Half term', '2027-02-15T09:00:00.000Z'), ev('Term ends')] }; await x.visit(); await x.pass(2 * HOUR); assert.deepEqual(await x.states(), ALL);
  assert.deepEqual(x.here('event'), ['Away', 'Home to Tom’s', 'dentist', 'lunch', 'match', 'party']); assert.equal((await x.part('gen1-calendar')).note, '“Fixtures” is here up to 26 January 2028.'); assert.equal((await x.part('gen1-calendar')).here, 6);
  const terms = x.live().filter((i) => i.from === 'School terms' || i.source.startsWith('calendar-link')); assert.equal(terms.length, 3); assert.ok(terms.every((i) => i.source.startsWith('calendar-link~'))); const c = (await x.w.t.ok(x.ada(), 'connections.list')).connections.filter((i) => i.id.startsWith('calendar-link')); assert.deepEqual(c.map((i) => [i.name, i.state]), [['School terms', 'on'], ['Calendar link', 'off']]);
  assert.deepEqual(await x.was('gen1-calendar').then((w) => [w.own, w.without]), [['cal2'], ['cal1']]); await x.pass(DAY); assert.equal(x.live().filter((i) => i.type === 'event').length, 9, 'one of each, and it stays so');
});
test('the old copies of a calendar go only after the new one has been read', async () => {
  const x = await moving(); feeds(x); x.links[TERMS] = 'private'; await x.visit(); await x.pass(HOUR); const p = await x.part('gen1-calendar'); assert.equal(p.state, 'moved'); assert.equal(p.needs, 'calendars'); assert.equal(p.note, '“School terms” couldn’t be read directly. It still arrives through the older InFlite. “Fixtures” is here up to 26 January 2028.'); assert.equal(x.live().filter((i) => i.from === 'School terms').length, 2);
  // (reads, but empty: not the calendar it was)
  x.links[TERMS] = { name: 'x', events: [] }; await x.start(); await x.pass(HOUR); assert.equal(x.live().filter((i) => i.from === 'School terms').length, 2); assert.equal((await x.part('gen1-calendar')).needs, 'calendars');
  x.links[TERMS] = { name: 'x', events: [ev('Term starts')] }; await x.pass(DAY); assert.deepEqual(x.journal, ['carried School terms']); assert.equal((await x.part('gen1-calendar')).needs, undefined); assert.equal(x.live().filter((i) => i.source === 'gen1-calendar').length, 0);
});
test('one whose link has stopped working is let go of once it’s connected at a new address', async () => {
  const x = await moving(), NEW = 'https://calendar.example/terms-2027.ics'; feeds(x); x.links[TERMS] = 'private'; await x.visit(); await x.pass(HOUR); assert.equal((await x.part('gen1-calendar')).needs, 'calendars');
  x.links[NEW] = { name: 'Terms', events: [ev('Term starts'), ev('Half term', '2027-02-15T09:00:00.000Z')] }; await x.w.t.ok(x.ada(), 'connections.start', { params: { id: 'calendar-link' }, body: { fields: { url: NEW } } }); await x.pass(DAY);
  assert.equal((await x.part('gen1-calendar')).needs, undefined); assert.equal(x.live().filter((i) => i.from === 'School terms').length, 0, 'the old copies went'); assert.equal(x.live().filter((i) => i.source.startsWith('calendar-link~')).length, 2);
});
test('1.0 that can’t say where a calendar is: they’re asked, and the one they connect is known by what’s in it', async () => {
  const x = await moving({ keyed: false }); feeds(x); x.links[TERMS] = { name: 'Something else', events: [ev('Term starts'), ev('Half term', '2027-02-15T09:00:00.000Z')] }; x.links[CLUB] = { name: 'School terms', events: [ev('Unlike')] }; await x.visit(); await x.pass(HOUR); const p = await x.part('gen1-calendar'); assert.equal(p.needs, 'calendars'); assert.match(p.note!, /^Connect “School terms” again by its own address\. Until then it still arrives through the older InFlite\./);
  const connect = (url: string) => x.w.t.ok(x.ada(), 'connections.start', { params: { id: 'calendar-link' }, body: { fields: { url } } }); await connect(CLUB); await x.pass(5 * MIN); assert.equal((await x.part('gen1-calendar')).needs, 'calendars', 'the same name isn’t enough'); await connect(TERMS); await x.pass(5 * MIN); assert.equal((await x.part('gen1-calendar')).needs, undefined); assert.equal(x.live().filter((i) => i.source === 'gen1-calendar').length, 0);
});
test('a calendar’s link is never in a log, an error or an answer', async () => {
  for (const at of ['ok', 'private', 'down'] as const) {
    const x = await moving(); feeds(x); if (at === 'ok') x.links[TERMS] = { name: '', events: [ev('Term starts')] }; if (at === 'private') x.links[TERMS] = 'private'; await x.visit(); await x.pass(DAY); const answers = [await x.w.t.ok(x.ada(), 'moves.list'), await x.w.t.ok(x.ada(), 'connections.list'), await x.w.t.ok({ ...x.ada(), via: 'system' }, 'live.export'), await x.w.t.call(x.ada(), 'connections.start', { params: { id: 'calendar-link' }, body: { fields: { url: TERMS } } })];
    const all: unknown[] = [x.said, answers]; for (const { name } of await rows(x, "SELECT name FROM sqlite_master WHERE type = 'table'")) all.push(await rows(x, `SELECT * FROM "${name}"`)); const text = JSON.stringify([...all, x.rung(), x.items, x.journal]); assert.ok(text.length > 2000); for (const secret of ['9f2c', 'terms.ics', 'calendar.example']) assert.ok(!text.includes(secret), `${at}: ${secret}`);
  }
});
test('connecting the calendar again after going back brings no second copies', async () => {
  const x = await moving(); feeds(x); x.links[TERMS] = { name: 't', events: [ev('Term starts'), ev('Half term', '2027-02-15T09:00:00.000Z')] }; await x.visit(); await x.pass(2 * HOUR); await x.back(); await x.pass(2 * HOUR); assert.deepEqual(await x.states(), OFFERED); const events = () => x.live().filter((i) => i.type === 'event').map((i) => i.title).sort(), all = events(); assert.equal(all.length, 8);
  await x.w.t.ok(x.ada(), 'connections.set', { params: { id: 'gen1-calendar' }, body: { paused: true } }); await x.w.t.ok(x.ada(), 'connections.start', { params: { id: 'gen1-calendar' }, body: {} }); await x.w.env.DB.prepare("UPDATE connections SET cursor = NULL WHERE id = 'gen1-calendar'").run(); await x.pass(HOUR); assert.deepEqual(events(), all); await x.start(); await x.pass(2 * HOUR); assert.deepEqual(await x.states(), ALL); assert.deepEqual(events(), all);
});

/* ---- someone who hasn't come ---- */
test('moves.run for someone who never came leaves a row in every part and quietens nothing, until they come', async () => {
  const x = await moving({ moves: 'diary:all', device: false }), run = () => x.w.t.ok({ ...x.w.tom, via: 'system' }, 'moves.run', { body: { account: 'acc_ada' } }); assert.deepEqual((await run()).moves.map((m) => [m.id, m.state]), [['diary', 'moving']]); await x.pass(HOUR); assert.equal((await run()).moves[0]!.state, 'moved'); await x.pass(DAY);
  assert.equal(x.here().length, 12); assert.deepEqual([x.old.asked('hush').length, x.rules], [0, ['row only']], 'rules have their row too, and go on being the older one’s'); assert.equal(x.old.get('gen1-reminders', 'bins')!.on, true); assert.deepEqual(x.rung(), []);
  await x.visit(); await x.pass(1000); assert.deepEqual(x.rules, ['row only', 'here']); assert.equal(x.old.asked('hush').length, 0, 'nor then, with nothing to ring here'); await x.w.t.ok(x.ada(), 'push.on', { body: (await browser()).sub }); await x.pass(1000); assert.equal(x.old.get('gen1-reminders', 'bins')!.on, false);
});
test('moves.run finishes what was left waiting or stuck, beside what had moved', async () => {
  const x = await moving({ device: false }); x.old.put('gen1-notes', 'odd', { bad: true }); await x.visit(); await x.pass(1000); assert.deepEqual(await x.states(), { ...ALL, Notes: 'stuck', Reminders: 'waiting' }); x.old.edit('gen1-notes', 'odd', { bad: undefined });
  await x.w.t.ok({ ...x.w.tom, via: 'system' }, 'moves.run', { body: { account: 'acc_ada' } }); await x.pass(HOUR); assert.deepEqual(await x.states(), ALL); assert.equal(x.old.asked('hush').length, 0, 'and still quietens nothing'); assert.equal(x.old.get('gen1-reminders', 'bins')!.on, true);
});
test('someone with nothing there still ends with a row for each part', async () => {
  const x = await moving({ empty: true }); await x.w.t.ok({ ...x.ada(), via: 'system' }, 'moves.run', { body: { account: 'acc_ada' } }); await x.pass(HOUR); assert.deepEqual((await rows(x, 'SELECT part, state, there, here FROM moves ORDER BY part')).map((r) => [r.part, r.state, r.there, r.here]), ['gen1-calendar', 'gen1-notes', 'gen1-people', 'gen1-reminders'].map((p) => [p, 'moved', 0, 0])); assert.deepEqual((await x.w.t.ok({ ...x.ada(), via: 'system' }, 'moves.run', { body: { account: 'acc_nobody' } })).moves, []);
});

/* ---- the machine, for the areas to come ---- */
test('an area whose steps are all of it at once, that waits, breaks, and is stirred while it’s at it', async () => {
  const x = await moving({ moves: 'photo:ask,astra:all' }), had = movers.photo!, astra = movers.astra!; let n = 0, mode = 'go'; const seen: string[] = []; const m: Mover = { whole: true, name: 'photos', parts: [{ id: 'photo', name: 'Your photo' }, { id: 'small', name: 'A small one' }], async go(h, _a, r) { n++; seen.push(r.part); if (mode === 'breaks') throw new Error('someone’s words'); if (mode === 'stir' && n < 3) { h.remember('next:photo:photo', null); return { again: null }; } if (mode === 'no') return { state: 'stuck', note: 'No.', again: null }; return { state: 'moved', step: 'done', there: 1, here: 1, also: { small: { state: 'moved', step: 'done', here: 1 } }, was: { left: ['An old one.'] }, again: null }; }, back: async () => ({ state: 'back', again: null, also: { small: { state: 'back' } } }) };
  // (every area has its steps by now, so one is made to have none)
  movers.photo = m; movers.astra = { ...astra, go: notYet as unknown as Mover['go'] }; const get = async () => (await x.w.t.ok(x.ada(), 'moves.list')).moves.find((q) => q.id === 'photo')!, start = () => x.w.t.ok(x.ada(), 'moves.start', { params: { id: 'photo' }, body: { step: 'copy' } }), back = async () => { await x.w.t.ok(x.ada(), 'moves.back', { params: { id: 'photo' } }); await x.pass(1000); };
  try {
    assert.deepEqual((await x.w.t.ok(x.ada(), 'moves.list')).moves.map((q) => q.id), ['photo'], 'and one with no steps yet isn’t offered'); await start(); await x.pass(1000); assert.deepEqual((await get()).parts.map((p) => p.state), ['moved', 'moved']); assert.deepEqual((await get()).left, ['An old one.']); assert.deepEqual(seen, ['photo']); await back(); assert.deepEqual((await get()).parts.map((p) => p.state), ['offered', 'offered']); assert.equal((await get()).canGoBack, false);
    mode = 'stir'; n = 0; await start(); await x.pass(1000); assert.equal(n, 3, 'asked for again while it was at it, so done again'); await back(); mode = 'breaks'; await start(); await x.pass(DAY); const p = (await get()).parts[0]!; assert.deepEqual([p.state, p.note], ['stuck', 'Something went wrong here, so this stays in the older InFlite for now.']); assert.ok(x.said.length && !x.said.join().includes('someone’s words')); await x.pass(2 * DAY); assert.deepEqual(x.rung(), ['Moving your photos needs a look']);
  } finally { movers.photo = had; movers.astra = astra; }
});
test('what the first generation told them of is kept once, and a row can be written with no steps', async () => {
  const x = await moving({ moves: '' }), at = { account: 'acc_ada', area: 'notices', part: 'morning' }; await writeRow(x.w.env, 5, { ...at, state: 'moving' }, { a: 1 }); assert.deepEqual(await keepOlder(x.w.env, at, { on: true }), { on: true }); assert.deepEqual(await keepOlder(x.w.env, at, { on: false }), { on: true }, 'asked again, it’s what it was'); await writeRow(x.w.env, 9, { ...at, state: 'moved' }); await writeRow(x.w.env, 12, { ...at, state: 'moved', note: 'x' });
  assert.deepEqual((await rows(x, 'SELECT state, done, started, was, note FROM moves')).map((r) => ({ ...r, was: JSON.parse(r.was as string) })), [{ state: 'moved', done: 9, started: 5, was: { a: 1, older: { on: true } }, note: 'x' }]); assert.deepEqual((await x.w.t.ok(x.ada(), 'moves.list')).moves, [], 'and it isn’t an area that moves');
});
