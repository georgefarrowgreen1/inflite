// Astra moving, from live: only once their Fitness is here, all of it at one moment, and back. Core answers as itself, against the stand-in for the older InFlite.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { Refused, type Actor, type AnswerOf, type Call } from '@inflite/contract';
import { rowsIn } from '../src/moving.ts'; import { world } from './stand.ts';

type Told = AnswerOf<'carry.run'>; const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, FIRST = 'Your rides are saved in Fitness, so move that here first.';
const told = (state: Told['state'], o: Partial<Told> = {}): Told => ({ state, parts: [['garage', 'Garage', 1], ['road', 'Your road', 1], ['times', 'Best times', 4]].map(([id, name, n]) => ({ id: id as string, name: name as string, there: n as number, here: state === 'on' ? n as number : 0 })), stuck: 0, left: [], next: null, ...o });
async function moving(MOVES = 'astra:ask', o: { role?: Actor['role']; fitness?: boolean } = {}) {
  const it = { answer: (b: { to: string; without: boolean }): Told => told(b.to === 'back' ? 'back' : 'on'), /** as core has their Fitness: here, for someone whose it began to be */ began: false, /** and their Astra */ astra: 'older' as AnswerOf<'astra.new'>['astra'], /** and there's something in the older one */ holds: true }, w = await world({ core: { 'astra.new': () => ({ astra: it.astra, fitness: it.began ? 'here' : 'older' }), 'carry.holds': () => ({ holds: it.holds }), 'carry.run': (c: Call) => it.answer(c.body as unknown as { to: string; without: boolean }) } }); w.env.MOVES = MOVES; w.actors.acc_ada = { ...w.actors.acc_ada!, role: o.role ?? 'member', gen1: { id: 'g1', cookie: 'c' } };
  const me = () => ({ ...w.actors.acc_ada!, fresh: true }), fitness = async () => { await w.env.DB.prepare("INSERT INTO moves (account, area, part, state, step, started, done) VALUES ('acc_ada', 'fitness', 'activities', 'moved', 'done', 1, 1)").run(); }; if (o.fitness !== false) await fitness();
  return { ...w, me, it, fitness, list: async () => (await w.t.ok(me(), 'moves.list')).moves.find((m) => m.id === 'astra'), start: (body: object = {}) => w.t.ok(me(), 'moves.start', { params: { id: 'astra' }, body } as never), back: () => w.t.ok(me(), 'moves.back', { params: { id: 'astra' } } as never), asks: () => w.asked('carry.run').map((c) => { const b = c.body as unknown as { area: string; to: string; without: boolean }; return `${b.area} ${b.to}${b.without ? ' without' : ''}`; }), open: () => w.t.ok({ ...me(), via: 'system' }, 'live.sync') };
}

test('with nothing switched on it’s offered to nobody, and to the owner alone while it’s theirs to try', async () => {
  const none = await moving(''); assert.equal(await none.list(), undefined); await none.open(); await none.pass(2 * DAY); assert.deepEqual(none.asks(), []); await assert.rejects(none.start(), /can’t be moved here yet/); assert.equal(await (await moving('astra:owner')).list(), undefined); assert.equal((await (await moving('astra:owner', { role: 'owner' })).list())!.state, 'offered');
});
test('it moves at once, each part with its own count, and goes back', async () => {
  const w = await moving(); await w.start(); await w.pass(MIN); let m = (await w.list())!; assert.deepEqual([m.state, m.canGoBack, m.parts.map((p) => [p.name, p.state, p.here, p.there])], ['moved', true, [['Garage', 'moved', 1, 1], ['Your road', 'moved', 1, 1], ['Best times', 'moved', 4, 4]]]); assert.deepEqual(w.asks()[0], 'astra here'); await w.back(); await w.pass(MIN); m = (await w.list())!; assert.equal(m.state, 'offered'); assert.equal(w.asks().at(-1), 'astra back'); await w.start(); await w.pass(MIN); assert.equal((await w.list())!.state, 'moved');
});
test('before their Fitness is here it says so, waits, and asks core nothing', async () => {
  const w = await moving('astra:ask', { fitness: false }); assert.equal((await w.list())!.parts[0]!.note, FIRST); await w.start(); await w.pass(MIN); const m = (await w.list())!; assert.deepEqual([m.state, m.parts[0]!.note], ['waiting', FIRST]); assert.deepEqual(w.asks(), []); await w.fitness(); await w.pass(2 * HOUR); assert.equal((await w.list())!.state, 'moved');
});
test('Fitness going back leaves Astra where it is', async () => { const w = await moving(); await w.start(); await w.pass(MIN); await w.env.DB.prepare("UPDATE moves SET state = 'back' WHERE area = 'fitness'").run(); await w.pass(2 * HOUR); assert.equal((await w.list())!.state, 'moved'); });
test('taken out of what may move, it stays where it is, and core isn’t asked again', async () => { const w = await moving(); await w.start(); await w.pass(MIN); w.env.MOVES = ''; const n = w.asks().length; await w.pass(DAY); assert.equal(w.asks().length, n); assert.deepEqual([(await w.list())!.state, (await w.list())!.canGoBack], ['moved', true]); });
test('what couldn’t be read is theirs to leave behind', async () => {
  const w = await moving(); w.it.answer = (b) => b.without ? told('on', { left: ['Your garage there couldn’t be read, so it wasn’t brought.'] }) : told('copying', { stuck: 1, left: ['Your garage couldn’t be read there.'] }); await w.start(); await w.pass(MIN); assert.equal((await w.list())!.state, 'stuck'); await w.start({ without: true }); await w.pass(MIN); const m = (await w.list())!; assert.deepEqual([m.state, m.left], ['moved', ['Your garage there couldn’t be read, so it wasn’t brought.']]);
});
test('signed out there, it waits, and says what to do', async () => { const w = await moving(); w.it.answer = () => { throw new Refused('source_signed_out'); }; await w.start(); await w.pass(MIN); const m = (await w.list())!; assert.deepEqual([m.state, m.parts[0]!.note], ['waiting', 'Sign in to the older InFlite once to carry on.']); assert.equal((await rowsIn(w.env, 'acc_ada', 'astra')).length, 3); });
test('begun while their Fitness is on its way, it follows within minutes', async () => {
  const w = await moving('astra:ask', { fitness: false }), fit = (state: string) => w.env.DB.prepare("INSERT INTO moves (account, area, part, state, step, started) VALUES ('acc_ada', 'fitness', 'activities', ?1, 'done', 1) ON CONFLICT DO UPDATE SET state = ?1").bind(state).run(); await fit('moving'); await w.start(); await w.pass(MIN); assert.equal((await w.list())!.state, 'waiting'); await fit('moved'); await w.pass(6 * MIN); assert.equal((await w.list())!.state, 'moved');
});
test('whose Fitness began here has nothing to move first: it’s said of nobody else, and Astra goes at once', async () => {
  const w = await moving('astra:ask', { fitness: false }); w.it.began = true; assert.deepEqual([(await w.list())!.state, (await w.list())!.parts[0]!.note], ['offered', undefined]); await w.start(); await w.pass(MIN); assert.equal((await w.list())!.state, 'moved'); await w.back(); await w.pass(MIN); assert.deepEqual([(await w.list())!.state, (await w.list())!.parts[0]!.note], ['offered', undefined]);
});

/* ---- Fitness is where its rides are saved ---- */
const LEAVE = 'Astra’s rides are saved in Fitness, so take Astra back first.';
test('Fitness doesn’t go back from under Astra: it says to take Astra back first, before it’s pressed and after, and goes once it is', async () => {
  const w = await moving('fitness:ask,astra:ask'), fit = async () => (await w.t.ok(w.me(), 'moves.list')).moves.find((m) => m.id === 'fitness')!, back = () => w.t.ok(w.me(), 'moves.back', { params: { id: 'fitness' } } as never), state = async () => (await rowsIn(w.env, 'acc_ada', 'fitness'))[0]!.state;
  assert.equal((await fit()).parts[0]!.leaves, undefined, 'nothing’s in its way while Astra’s there'); await w.start(); await w.pass(MIN); w.it.astra = 'here'; assert.equal((await fit()).parts[0]!.leaves, LEAVE); await assert.rejects(back(), (e: Error) => e.message.includes(LEAVE)); assert.equal(await state(), 'moved');
  w.it.answer = (b) => told(b.to === 'back' ? 'on' : 'on', { next: 600 }); await w.back(); await w.pass(MIN); assert.equal((await w.list())!.state, 'returning'); await assert.rejects(back(), /on its way back.*once it’s there/); w.it.answer = (b) => told(b.to === 'back' ? 'back' : 'on'); await w.pass(HOUR); w.it.astra = 'older'; assert.equal((await w.list())!.state, 'offered'); assert.equal((await fit()).parts[0]!.leaves, undefined); await back(); assert.equal(await state(), 'returning');
});
test('Astra that began here can’t go back, so Fitness may, and what that leaves is said first; with Astra never opened, core isn’t asked', async () => {
  const w = await moving('fitness:ask,astra:ask'); w.it.astra = 'here'; w.it.began = true; const fit = async () => (await w.t.ok(w.me(), 'moves.list')).moves.find((m) => m.id === 'fitness')!; assert.equal((await fit()).parts[0]!.leaves, 'Astra stays here. Until Fitness is here again, a ride in it is only kept on the device you rode it on.'); await w.t.ok(w.me(), 'moves.back', { params: { id: 'fitness' } } as never); assert.equal((await rowsIn(w.env, 'acc_ada', 'fitness'))[0]!.state, 'returning');
  const x = await moving('fitness:all'); await x.t.ok(x.me(), 'moves.list'); assert.equal(x.asked('astra.new').length, 0);
});

/* ---- one there that nobody knew of ---- */
test('Astra began here, and they’ve an account there of their own: what’s in it is offered; but not for one that was only made for them', async () => {
  const w = await moving(); w.it.began = true; w.it.astra = 'here'; assert.equal(await w.list(), undefined); w.actors.acc_ada = { ...w.actors.acc_ada!, gen1own: true }; assert.deepEqual([(await w.list())!.state, (await w.list())!.parts.map((p) => p.note)], ['offered', [undefined, undefined, undefined]]); await w.start(); await w.pass(MIN); assert.equal((await w.list())!.state, 'moved');
});

/* ---- somebody new, where everyone's moves by itself ---- */
test('somebody new isn’t begun for by themselves: it’s left to Astra’s own door, before they’ve opened it and after', async () => {
  for (const astra of ['older', 'here'] as const) { const w = await moving('astra:all'); w.it.began = true; w.it.astra = astra; w.actors.acc_ada = { ...w.actors.acc_ada!, gen1made: true }; for (let i = 0; i < 2; i++) { await w.open(); await w.pass(HOUR); } assert.deepEqual([w.asks(), await rowsIn(w.env, 'acc_ada', 'astra')], [[], []], astra); assert.equal((await w.list())?.state, astra === 'here' ? undefined : 'offered'); }
  const y = await moving('astra:all'); await y.open(); await y.pass(MIN); assert.equal((await y.list())!.state, 'moved', 'and anybody else’s goes as it did');
});
test('somebody new with nothing there isn’t offered a move of nothing, and what began here isn’t in the one press either', async () => {
  const w = await moving('astra:ask', { fitness: false }), offer = async () => (await w.t.ok(w.me(), 'moves.list')).offer?.areas ?? []; w.actors.acc_ada = { ...w.actors.acc_ada!, gen1made: true }; w.it.began = true; w.it.holds = false; assert.equal(await w.list(), undefined, 'before it’s known'); await w.open(); await w.pass(MIN); assert.deepEqual([w.asked('carry.holds').map((c) => c.query), await w.list(), await offer()], [[{ area: 'astra' }], undefined, []]);
  w.it.holds = true; await w.pass(DAY); await w.open(); await w.pass(MIN); assert.deepEqual([(await w.list())!.state, await offer()], ['offered', ['astra']]); w.it.astra = 'here'; assert.deepEqual([await w.list(), await offer()], [undefined, []]);
});
test('moved for everybody at once, somebody new has it opened for them, and only what’s there is brought', async () => {
  const run = (w: Awaited<ReturnType<typeof moving>>) => w.t.ok({ ...w.me(), via: 'system' }, 'moves.run', { body: { account: 'acc_ada' } } as never), opens = (w: Awaited<ReturnType<typeof moving>>) => w.asked('astra.new').filter((c) => (c.body as unknown as { open: boolean }).open).length;
  const w = await moving('astra:all'); w.it.began = true; w.actors.acc_ada = { ...w.actors.acc_ada!, gen1made: true }; w.core['astra.new'] = (c: Call) => { if ((c.body as unknown as { open: boolean }).open) w.it.astra = 'here'; return { astra: w.it.astra, fitness: 'here' }; }; await run(w); await w.pass(MIN); assert.deepEqual([opens(w), w.asks()[0], (await w.list())!.state], [1, 'astra here', 'moved'], 'it’s here at once, and what’s there is looked at too');
  const x = await moving('astra:all'); x.actors.acc_ada = { ...x.actors.acc_ada!, gen1made: true }; await run(x); await x.pass(MIN); assert.equal((await x.list())!.state, 'moved', 'what’s there comes'); const y = await moving('astra:all'); await run(y); await y.pass(MIN); assert.deepEqual([opens(y), (await y.list())!.state], [0, 'moved']);
});

test('whoever runs InFlite brings theirs, when it began here: what’s there is looked at, once, as nothing else would ever say that none is left', async () => {
  const run = (w: Awaited<ReturnType<typeof moving>>) => w.t.ok({ ...w.me(), via: 'system' }, 'moves.run', { body: { account: 'acc_ada' } } as never);
  for (const MOVES of ['astra:ask', 'astra:all']) { const w = await moving(MOVES); w.it.began = true; w.it.astra = 'here'; w.actors.acc_ada = { ...w.actors.acc_ada!, gen1made: true }; await run(w); await w.pass(MIN); assert.equal((await w.list())!.state, 'moved', MOVES); assert.equal(w.asks()[0], 'astra here'); const n = w.asks().length; await run(w); assert.equal(w.asks().length, n); }
});

/* ---- the account there goes half-way ---- */
test('their account there goes while it’s coming: once Astra’s here, Settings says so and not that it’s stuck', async () => {
  for (const how of ['the door', 'opening InFlite']) {
    const w = await moving(); w.it.answer = () => told('copying', { next: 60 }); await w.start(); await w.pass(MIN); assert.equal((await w.list())!.state, 'moving'); const { gen1: _, ...them } = w.actors.acc_ada!; w.actors.acc_ada = { ...them, gen1gone: true } as Actor; w.it.answer = () => { if (w.it.astra !== 'here') throw new Refused('cannot', 'The older InFlite account has gone, so there’s nothing there to bring.'); return told('on'); }; await w.pass(2 * MIN); assert.equal((await w.list())!.state, 'stuck', how);
    w.it.astra = 'here'; if (how === 'the door') assert.equal((await w.t.ok({ ...w.me(), via: 'session' }, 'astra.open')).home, 'here'); else await w.open(); await w.pass(MIN); const m = (await w.list())!; assert.deepEqual([m.state, m.canGoBack, m.parts.map((p) => p.here)], ['moved', false, [1, 1, 4]], how); const n = w.asks().length; await w.t.ok({ ...w.me(), via: 'session' }, 'astra.open'); await w.open(); await w.pass(MIN); assert.equal(w.asks().length, n, 'and it’s not looked at again for ever');
  }
});
