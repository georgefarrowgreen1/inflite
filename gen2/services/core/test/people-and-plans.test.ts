import test, { mock } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, Item, NewItem } from '@inflite/contract';
import { background } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts';
import { drier, travel } from '../src/rules.ts';
import { shape } from '../src/views/weather.ts';
import { ada, at, envWith, maya, meteo, online, shared, tom } from './scene.ts';

const code = async (p: Promise<unknown>) => { try { await p; } catch (e) { return String((e as Error).message).split(': ')[1]; } return 'ok'; };
const stage = (o = {}) => { const env = envWith(o), core = tester('core', handlers, env);
  return { env, db: env.DB, core, make: async (who: Actor, item: NewItem) => (await core.ok(who, 'items.make', { body: item })).item, list: async (who: Actor, space?: string) => (await core.ok(who, 'items.list', { query: { limit: 100, ...(space ? { space } : {}) } })).items }; };
const lunch: NewItem = { type: 'event', title: 'Lunch', starts: '2026-12-24T12:00:00Z', data: {} };

/* ---- spaces ---- */
test('a space: made, renamed, joined by invitation, and only its owner says who’s in', async () => {
  const { core } = stage(), { space } = await core.ok(ada, 'spaces.make', { body: { name: 'Household', kind: 'household' } }), id = space.id; assert.equal(space.role, 'owner'); assert.equal(await code(core.ok({ ...tom, role: 'guest' }, 'spaces.make', { body: { name: 'X', kind: 'group' } })), 'not_allowed');
  assert.equal(await code(core.ok(ada, 'spaces.member', { params: { id, account: maya.account }, body: { role: 'edit' } })), 'cannot', 'nobody is put in a space by a stranger');
  const enter = (by: Actor, who: Actor, role = 'edit') => core.ok(background(by, 'system'), 'spaces.enter', { params: { id }, body: { account: who.account, name: who.name, role } }); await enter(ada, maya); await enter(ada, maya);
  assert.equal(await code(enter(maya, tom)), 'not_allowed'); assert.equal(await code(enter(tom, tom)), 'not_found', 'nor by someone who isn’t in it');
  const mine = (await core.ok(maya, 'spaces.list')).spaces; assert.deepEqual(mine.map((s) => [s.id, s.role]), [['me', 'owner'], [id, 'edit']]); assert.deepEqual(mine[1]!.members.map((m) => [m.name, m.role]), [['Ada', 'owner'], ['Maya', 'edit']]);
  const v = mine[1]!.version; assert.equal((await core.ok(maya, 'spaces.change', { params: { id }, body: { version: v, name: 'Home' } })).space.name, 'Home'); assert.equal(await code(core.ok(ada, 'spaces.change', { params: { id }, body: { version: v, name: 'Casa' } })), 'changed_elsewhere');
  await core.ok(ada, 'spaces.member', { params: { id, account: maya.account }, body: { role: 'view' } }); assert.equal(await code(core.ok(maya, 'items.make', { body: { ...lunch, space: id } })), 'not_allowed'); assert.equal(await code(core.ok(maya, 'spaces.member', { params: { id, account: ada.account }, body: { role: 'view' } })), 'not_allowed'); assert.equal(await code(core.ok(maya, 'spaces.leave', { params: { id, account: ada.account } })), 'not_allowed');
  assert.deepEqual((await core.ok(background(tom, 'system'), 'spaces.accounts', { params: { id } })).accounts.sort(), ['acc_ada', 'acc_maya']); assert.equal(await code(core.ok(ada, 'spaces.leave', { params: { id: 'me', account: ada.account } })), 'cannot');
  await core.ok({ ...ada, name: 'Ada L' }, 'spaces.list'); assert.equal((await core.ok(maya, 'spaces.list')).spaces[1]!.members[0]!.name, 'Ada L');
});
test('someone who goes takes what came from their own calendar, sees nothing more, and leaves the rest', async () => {
  const { env, core, make, list, db } = stage(); await shared(env, 'spc_home', 'Household', [[ada, 'owner'], [maya, 'edit'], [tom, 'view']]);
  await core.ok(background(ada, 'connector'), 'item.apply', { body: { connector: 'google', items: [{ type: 'event', ref: 'g1', title: 'Dentist', starts: '2026-12-23T09:00:00Z', data: {} }, { type: 'event', ref: 'g2', title: 'Gym', starts: '2026-12-23T09:00:00Z', data: {} }] } });
  for (const i of await list(ada)) await core.ok(ada, 'items.change', { params: { id: i.id }, body: { version: 1, space: 'spc_home' } }); const gym = (await list(ada)).find((i) => i.title === 'Gym')!; await core.ok(maya, 'items.remove', { params: { id: gym.id }, query: { version: gym.version } }); await make(ada, { ...lunch, space: 'spc_home' });
  const r = await core.call(ada, 'spaces.leave', { params: { id: 'spc_home', account: ada.account } }); assert.ok(r.ok); assert.deepEqual(r.touched!.map((t) => t.space).sort(), ['acc_ada', 'spc_home']);
  assert.deepEqual((await list(ada)).map((i) => [i.title, i.space]), [['Dentist', 'me']]); assert.deepEqual((await list(maya)).map((i) => [i.title, i.owner]), [['Lunch', 'acc_maya']]); assert.deepEqual((await core.ok(maya, 'spaces.list')).spaces[1]!.members.map((m) => [m.name, m.role]), [['Maya', 'owner'], ['Tom', 'view']]);
  assert.equal((await core.ok(background(ada, 'connector'), 'item.apply', { body: { connector: 'google', items: [{ type: 'event', ref: 'g2', title: 'Gym', starts: '2026-12-23T09:00:00Z', data: {} }] } })).added, 0, 'what was removed there still doesn’t come back');
  assert.equal(await code(core.ok(ada, 'items.list', { query: { space: 'spc_home' } })), 'not_found'); assert.equal((await core.ok(ada, 'journal.list')).entries.some((e) => e.space === 'spc_home'), false); assert.equal(await db.prepare("SELECT space FROM found WHERE title = 'Dentist'").first('space'), 'acc_ada');
});
test('a space that closes gives everyone back what they added', async () => {
  const { env, core, make, list, db } = stage(); await shared(env, 'spc_home', 'Household', [[ada, 'owner'], [maya, 'edit']]); for (const t of ['A', 'B']) await make(ada, { ...lunch, title: t, space: 'spc_home' }); await make(maya, { ...lunch, title: 'C', space: 'spc_home' }); await make(maya, { ...lunch, title: 'Mine' }); const had = (await core.ok(maya, 'sync.pull')).spaces;
  assert.equal(await code(core.ok({ ...ada, fresh: false }, 'spaces.remove', { params: { id: 'spc_home' } })), 'confirm'); assert.equal(await code(core.ok(maya, 'spaces.remove', { params: { id: 'spc_home' } })), 'not_allowed'); await core.ok(ada, 'spaces.remove', { params: { id: 'spc_home' } });
  const titles = async (a: Actor) => (await list(a)).map((i) => `${i.space} ${i.title}`).sort(); assert.deepEqual(await titles(ada), ['me A', 'me B']); assert.deepEqual(await titles(maya), ['me C', 'me Mine']);
  const next = (await core.ok(maya, 'sync.pull', { query: { since: had.map((s) => `${s.space}:${s.seq}`).join() } })).spaces; assert.deepEqual(next.map((s) => [s.space, s.reset, s.items.map((i) => i.title)]), [['spc_home', true, []], ['me', false, ['C']]]); assert.equal((await core.ok(ada, 'journal.list')).entries[0]!.say, '“Household” closed, and 2 things you added came back to you');
  for (const t of ['spaces', 'members', 'moved']) assert.equal(await db.prepare(`SELECT count(*) AS n FROM ${t}`).first('n'), 0, t);
});
test('leaving InFlite: everything of theirs is gone, and what they shared stays without their name', async () => {
  const gone: string[] = [], { env, core, make, list, db } = stage({ FILES: { delete: async (k: string[]) => { gone.push(...k); } } as unknown as R2Bucket }); await shared(env, 'spc_home', 'Household', [[ada, 'owner'], [maya, 'edit']]);
  await make(ada, { ...lunch, title: 'Private thing' }); await make(ada, { ...lunch, title: 'Tree', space: 'spc_home' }); await make(ada, { type: 'person', title: 'Tom', data: { emails: ['tom@post.example'] } }); await db.prepare(`UPDATE items SET type = 'document', data = '{"kind":"file","file":"acc_ada/f1"}' WHERE title = 'Private thing'`).run();
  const film = await make(maya, { type: 'event', title: 'Film', space: 'spc_home', data: { poll: { options: [{ id: 'a', starts: '2026-12-28T19:00:00Z' }, { id: 'b', starts: '2026-12-29T19:00:00Z' }] } } }); for (const who of [maya, ada]) await core.ok(who, 'items.vote', { params: { id: film.id }, body: { option: 'a', yes: true } });
  const out = await core.ok(background(ada, 'system'), 'core.export') as { items: Item[]; spaces: unknown[]; history: unknown[] }; assert.deepEqual(out.items.map((i) => i.title), ['Private thing', 'Tree', 'Tom']); assert.equal(out.spaces.length, 1); assert.equal(out.history.length, 4);
  await core.ok(background(ada, 'system'), 'core.remove'); assert.deepEqual(gone, ['acc_ada/f1']); const left = await list(maya); assert.deepEqual(left.map((i) => [i.title, i.owner]).sort(), [['Film', 'acc_maya'], ['Tree', 'acc_maya']]); assert.deepEqual((left.find((i) => i.title === 'Film')!.data as { poll: { options: { yes: string[] }[] } }).poll.options.map((o) => o.yes), [['acc_maya'], []]);
  for (const t of ['items', 'journal', 'members', 'rules', 'found', 'links', 'spaces_seq', 'plans', 'once']) assert.doesNotMatch(JSON.stringify((await db.prepare(`SELECT * FROM ${t}`).all()).results), /acc_ada|private thing|tom@/i, t);
});

/* ---- plans ---- */
test('a plan waits for a yes, does each step as the person would, says why when it can’t, and is undone in one', async () => {
  const { core, make, list } = stage(), a = await make(ada, lunch), b = await make(ada, { ...lunch, title: 'Gym' });
  const steps = [{ id: '1', do: 'create', say: 'Book a table', item: { type: 'event', id: 'itm_table00001', title: 'Table for two', starts: '2026-12-24T12:00:00Z', data: {} } }, { id: '2', do: 'change', say: 'Move lunch', target: a.id, patch: { version: 1, starts: '2026-12-24T13:00:00Z' } }, { id: '3', do: 'remove', say: 'Skip the gym', target: b.id }, { id: '4', do: 'draft', say: 'Tell Tom', draft: { to: ['tom@post.example'], text: 'One o’clock?', via: 'mail' } }, { id: '5', do: 'change', say: 'Note the table', target: 'itm_table00001', patch: { version: 1, data: { notes: 'By the window' } } }];
  const { plan } = await core.ok(ada, 'plans.make', { body: { title: 'Lunch with Tom', asked: 'Sort out lunch', steps } }); assert.equal(plan.state, 'proposed'); assert.equal((await list(ada)).length, 2, 'nothing has happened yet');
  assert.equal(await code(core.ok(maya, 'plans.approve', { params: { id: plan.id } })), 'not_found'); assert.equal(await code(core.ok({ ...ada, via: 'ask' }, 'plans.approve', { params: { id: plan.id } })), 'not_allowed', 'Ask can’t approve what Ask proposed');
  await core.ok(ada, 'items.change', { params: { id: b.id }, body: { version: 1, title: 'Gym, legs' } });
  const both = await Promise.all([core.call(ada, 'plans.approve', { params: { id: plan.id } }), core.call(ada, 'plans.approve', { params: { id: plan.id } })]); assert.equal(both.filter((r) => r.ok).length, 1, 'two taps do it once'); const done = (await core.ok(ada, 'plans.list')).plans[0]!;
  assert.equal(done.state, 'part-done'); assert.deepEqual(done.results.map((r) => r.ok), [true, true, false, true, true]); assert.equal(done.results[2]!.message, 'It’s been changed since this was suggested.'); assert.equal(done.journal.length, 3); const now = (await list(ada)); assert.equal(now.find((i) => i.id === a.id)!.because?.title, 'Lunch with Tom'); assert.equal(now.find((i) => i.id === a.id)!.because?.by, 'ask');
  const undone = (await core.ok(ada, 'plans.undo', { params: { id: plan.id } })).plan; assert.equal(undone.state, 'undone'); const after = await list(ada); assert.deepEqual(after.map((i) => i.title).sort(), ['Gym, legs', 'Lunch']); assert.equal(after.find((i) => i.id === a.id)!.starts, '2026-12-24T12:00:00.000Z');
  assert.equal(await code(core.ok(ada, 'plans.undo', { params: { id: plan.id } })), 'cannot');
});
test('undo all puts back what it still can, and says what it couldn’t', async () => {
  const { core, make, list } = stage(), a = await make(ada, lunch), b = await make(ada, { ...lunch, title: 'Gym' }), step = (id: string, i: Item, hour: string) => ({ id, do: 'change', say: 'x', target: i.id, patch: { version: 1, starts: `2026-12-24T${hour}:00:00Z` } }), { plan } = await core.ok(ada, 'plans.make', { body: { title: 'Later', steps: [step('1', a, '14'), step('2', b, '15')] } });
  await core.ok(ada, 'plans.approve', { params: { id: plan.id } }); await core.ok(ada, 'items.change', { params: { id: a.id }, body: { version: 2, title: 'Long lunch' } }); const r = (await core.ok(ada, 'plans.undo', { params: { id: plan.id } })).plan; assert.equal(r.state, 'part-done'); assert.match(r.results[0]!.message!, /changed since/);
  const now = await list(ada); assert.deepEqual([now.find((i) => i.id === a.id)!.starts, now.find((i) => i.id === b.id)!.starts], ['2026-12-24T14:00:00.000Z', '2026-12-24T12:00:00.000Z']);
});
test('a plan is checked before anyone is asked, only its own steps are done, and it doesn’t wait for ever', async () => {
  const { core, make } = stage(), a = await make(ada, lunch), propose = (steps: unknown[], who = ada) => core.ok(who, 'plans.make', { body: { title: 'P', steps } });
  assert.equal(await code(propose([{ id: '1', do: 'create', say: 'x' }])), 'bad_request'); assert.equal(await code(propose([{ id: '1', do: 'change', say: 'x', target: a.id, patch: { version: 1 } }], maya)), 'not_found'); assert.equal(await code(propose([{ id: '1', do: 'move-session', say: 'x', target: a.id, args: { starts: '2026-12-24T12:00:00Z' } }])), 'bad_request');
  const two = [{ id: '1', do: 'create', say: 'x', item: { ...lunch, title: 'One' } }, { id: '2', do: 'create', say: 'x', item: { ...lunch, title: 'Two' } }], { plan } = await propose(two); assert.equal(await code(core.ok(ada, 'plans.approve', { params: { id: plan.id }, body: { steps: ['9'] } })), 'bad_request'); const r = (await core.ok(ada, 'plans.approve', { params: { id: plan.id }, body: { steps: ['2'] } })).plan; assert.equal(r.state, 'part-done'); assert.deepEqual(r.results.map((x) => x.step), ['2']);
  const { plan: old } = await propose(two); mock.timers.enable({ apis: ['Date'], now: Date.now() + 8 * 864e5 }); try { assert.equal(await code(core.ok(ada, 'plans.approve', { params: { id: old.id } })), 'cannot'); assert.equal((await core.ok(ada, 'plans.list')).plans.length, 1); } finally { mock.timers.reset(); }
  await core.ok(ada, 'plans.dismiss', { params: { id: old.id } }); assert.equal(await code(core.ok(ada, 'plans.approve', { params: { id: old.id } })), 'already_done');
});

/* ---- rules ---- */
const NOW = '2026-12-21T07:00:00Z', day = '2026-12-21', ride = (time: string, o = {}): NewItem => ({ type: 'activity', title: 'Endurance ride', starts: at(day, time), data: { sport: 'ride', planned: true, minutes: 60, ...o } });
/** Rain, by the hour, from the midnight before `day`: hour 24 is midnight today. */
const wetFrom = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => 24 + a + i);
async function ruled(wet: number[], run: (s: ReturnType<typeof stage>, go: (who?: Actor) => ReturnType<ReturnType<typeof stage>['core']['call']>) => Promise<void>, o = {}) {
  mock.timers.enable({ apis: ['Date'], now: Date.parse(NOW) }); try { const s = stage(o); await online((u) => u.pathname.includes('forecast') ? meteo('Europe/London', '2026-12-20', 5, { wet }) : undefined, () => run(s, (who = ada) => s.core.call(background(who, 'rule'), 'rules.run'))); } finally { mock.timers.reset(); }
}
test('a ride in the rain moves to the nearest dry time that day, once, clear of events, and undo is final', () => ruled(wetFrom(9, 12), async ({ core, make, list }, go) => {
  const r = await make(ada, ride('10:00')); await make(ada, { type: 'event', title: 'Call', starts: at(day, '12:00'), ends: at(day, '13:00'), data: {} }); await make(ada, { type: 'event', title: 'Bank holiday', allDay: day, data: {} }); await make(ada, { type: 'event', title: 'Standup', starts: at('2026-12-14', '14:15'), ends: at('2026-12-14', '14:30'), data: { repeat: { every: 'week' } } });
  const out = await go(); assert.ok(out.ok); assert.deepEqual(out.body, { did: 1, suggested: 0 }); assert.equal(out.tell?.length, 1); const moved = (await list(ada)).find((i) => i.id === r.id)!; assert.equal(moved.starts, at(day, '14:45'), 'dry from noon, but not over the call, nor the weekly standup'); assert.equal(moved.because?.by, 'rule'); assert.equal(moved.because?.title, 'Moved from 10:00'); assert.equal(moved.because?.text, 'Rain at 10:00.');
  await core.ok(ada, 'journal.undo', { params: { id: moved.because!.journal! } }); const again = await go(); assert.ok(again.ok); assert.deepEqual(again.body, { did: 0, suggested: 0 }); assert.equal((await list(ada)).find((i) => i.id === r.id)!.starts, at(day, '10:00'));
  assert.ok((await core.ok(ada, 'rules.list')).rules.find((x) => x.id === 'ride-weather')!.last);
}));
test('a ride about to start, indoors, done, dry, or with nowhere dry to go is left alone', () => ruled(wetFrom(8, 9), async ({ make, list }, go) => {
  const all = [ride('08:30'), ride('08:30', { indoor: true }), ride('08:00', { done: true }), ride('12:00'), ride('08:15', { sport: 'swim' })]; for (const i of all) await make(ada, i); await go(); assert.deepEqual((await list(ada)).map((i) => i.version), [1, 1, 1, 1, 1]);
}).then(() => ruled(wetFrom(0, 24), async ({ make, list }, go) => { await make(ada, ride('12:00')); await go(); assert.equal((await list(ada))[0]!.version, 1); })));
test('on Suggest it offers, once, and approving moves it', () => ruled(wetFrom(9, 12), async ({ core, make, list }, go) => {
  await make(ada, ride('10:00')); await core.ok(ada, 'rules.set', { params: { id: 'ride-weather' }, body: { mode: 'suggest' } }); const a = await go(), b = await go(); assert.ok(a.ok && b.ok); assert.deepEqual([a.body, b.body], [{ did: 0, suggested: 1 }, { did: 0, suggested: 0 }]);
  const [p] = (await core.ok(ada, 'plans.list')).plans; assert.equal(p!.by, 'rule'); assert.equal(p!.title, 'Move “Endurance ride” to 12:00'); await core.ok(ada, 'plans.approve', { params: { id: p!.id } }); assert.equal((await list(ada))[0]!.starts, at(day, '12:00'));
}));
test('for someone with the first generation the rain rule is quiet until they turn it on, which turns its twin off', async () => {
  const asked: { path: string; method?: string; body: unknown }[] = []; let up = true; const GEN1 = { fetch: async (u: Request | string, init?: RequestInit) => { asked.push({ path: new URL(String(u)).pathname, method: init?.method, body: init?.body ? JSON.parse(String(init.body)) : null }); return up ? Response.json({ rule: 'moveRide' }) : new Response('', { status: 503 }); } }, both: Actor = { ...ada, gen1: { id: 'g', cookie: 'c' } };
  await ruled(wetFrom(9, 12), async ({ core, make, list }, go) => {
    await make(both, ride('10:00')); await go(both); assert.equal((await list(ada))[0]!.version, 1); const mode = async () => (await core.ok(both, 'rules.list')).rules.find((r) => r.id === 'ride-weather')!.mode; assert.equal(await mode(), 'quiet');
    up = false; assert.equal(await code(core.ok(both, 'rules.set', { params: { id: 'ride-weather' }, body: { mode: 'do' } })), 'source_down'); assert.equal(await mode(), 'quiet', 'never both'); up = true; await core.ok(both, 'rules.set', { params: { id: 'ride-weather' }, body: { mode: 'do' } }); assert.deepEqual(asked.at(-1), { path: '/api/account/today/rules', method: 'PUT', body: { rule: 'moveRide', level: 'quiet' } }); await go(both); assert.equal((await list(ada))[0]!.starts, at(day, '12:00'));
  }, { GEN1 });
});
test('when to set off is worked out from home, moves with the event, and isn’t said again once undone', () => ruled([], async ({ core, make, list }, go) => {
  const spot = await make(ada, { type: 'place', title: 'Brighton station', data: { lat: 50.829, lon: -.141 } }), e = await make(ada, { type: 'event', title: 'Train', starts: at(day, '12:00'), links: [spot.id], data: {} }), find = async () => (await list(ada)).find((i) => i.id === e.id)!; await go();
  const a = await find(); assert.equal((a.data as { leave: string }).leave, at(day, '11:15')); assert.equal(a.because?.title, 'Set off at 11:15'); const b = await core.ok(ada, 'items.change', { params: { id: e.id }, body: { version: 2, starts: at(day, '13:00') } }); assert.equal((b.item.data as { leave: string }).leave, at(day, '12:15'));
  await core.ok(ada, 'journal.undo', { params: { id: b.journal } }); await core.ok(ada, 'journal.undo', { params: { id: a.because!.journal! } }); await go(); assert.equal(((await find()).data as { leave?: string }).leave, undefined);
}));
test('a rule that can’t look doesn’t stop the others', async () => { mock.timers.enable({ apis: ['Date'], now: Date.parse(NOW) }); try { const { core, make } = stage(); await make(ada, ride('10:00')); await make(ada, { type: 'person', title: 'Tom', data: { birthday: '--12-22' } }); await core.ok(ada, 'rules.set', { params: { id: 'birthdays' }, body: { mode: 'suggest' } }); const r = await online(() => undefined, () => core.call(background(ada, 'rule'), 'rules.run')); assert.ok(r.ok); assert.deepEqual(r.body, { did: 0, suggested: 1 }); assert.equal((await core.ok(ada, 'plans.list')).plans[0]!.title, 'Tom’s birthday is tomorrow'); } finally { mock.timers.reset(); } });
test('after a month what was there before is forgotten, and undo says so', async () => {
  const { core, make, db } = stage(), i = await make(ada, { ...lunch, title: 'Old secret' }), r = await core.ok(ada, 'items.remove', { params: { id: i.id }, query: { version: 1 } }); mock.timers.enable({ apis: ['Date'], now: Date.now() + 31 * 864e5 });
  try { await core.ok(background(ada, 'rule'), 'rules.run'); await core.settled(); const e = (await core.ok(ada, 'journal.list')).entries.find((x) => x.id === r.journal)!; assert.deepEqual([e.undo, e.reason], ['cannot', 'It was too long ago.']); assert.deepEqual((await db.prepare('SELECT title, before FROM items, journal').all()).results.map((x) => Object.values(x)), [['', null], ['', null]]); } finally { mock.timers.reset(); }
});
test('the search for a dry time keeps to daylight, two hours’ notice and the day', () => {
  const zone = 'Europe/London', now = Date.parse(NOW), f = (wet: number[]) => shape(meteo(zone, '2026-12-20', 4, { wet }), now), t = (h: string) => Date.parse(at(day, h)); const go = (wet: number[], a: string, b: string, busy: [number, number][] = [], n = now) => { const r = drier(f(wet), t(a), t(b), { zone, now: n, busy }); return r === null ? null : new Date(r).toISOString().slice(11, 16); };
  assert.equal(go(wetFrom(10, 13), '11:00', '12:00'), '09:00'); assert.equal(go(wetFrom(10, 13), '12:00', '13:00'), '13:00'); assert.equal(go(wetFrom(9, 16), '10:00', '11:00'), null, 'dark after four'); assert.equal(go(wetFrom(9, 13), '10:00', '11:00', [], t('11:30')), '13:30'); assert.equal(go(wetFrom(9, 13), '10:00', '11:00', [[t('13:00'), t('14:30')]]), '14:45');
  assert.equal(travel({ lat: 50.87, lon: .01 }, { lat: 50.87, lon: .011 }), null); assert.equal(travel({ lat: 50.87, lon: .01 }, { lat: 50.87, lon: .02 }), 15);
});
