// A vote an assistant put to other people. It hears how many can come to each time, and never who: not from any route an app can
// call, for a vote it can see or one it can't, however few were asked. And settling one is always the person's own to do.
import test, { describe, mock } from 'node:test'; import assert from 'node:assert/strict';
import { routes, type Actor } from '@inflite/contract'; import { background } from '@inflite/server'; import { tester, testActor } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import { tidy } from '../src/leave.ts'; import { envWith, meteo, online, shared } from './scene.ts';

const NOW = Date.parse('2027-01-04T09:00:00Z'), DAY = 864e5, maya = testActor({ account: 'acc_maya', name: 'Maya' }), tom = testActor({ account: 'acc_tom', name: 'Tom' }), ada = testActor({ account: 'acc_ada', name: 'Ada' });
const SCOPES = ['day:read', 'items:read', 'notes:read', 'items:write', 'people:read', 'plans:write', 'rides:read', 'weather:read', 'money:read'] as const;
const claude: Actor = { ...maya, via: 'app', access: 'app_claude', app: 'Claude', acts: 'own', scopes: [...SCOPES], fresh: false }, blind: Actor = { ...claude, spaces: [] }, given: Actor = { ...claude, spaces: ['spc_all'] }, other: Actor = { ...claude, access: 'app_other', app: 'Other' }, key: Actor = { ...claude, via: 'token', access: 'tok_1', app: undefined };
const SAT = '2027-01-09T12:30:00.000Z', SUN = '2027-01-10T13:00:00.000Z', FRI = '2027-01-15T19:00:00.000Z', options = [{ id: '1', starts: SAT }, { id: '2', starts: SUN, ends: '2027-01-10T15:00:00.000Z' }];
const lunch = (space?: string, more: object = {}) => ({ type: 'event', title: 'Lunch together', ...(space ? { space } : {}), data: { poll: { options } }, ...more });

async function scene() {
  const env = envWith(), real = tester('core', handlers, env) as any; await shared(env, 'spc_two', 'Us', [[maya, 'owner'], [tom, 'edit']]); await shared(env, 'spc_all', 'Home', [[maya, 'owner'], [tom, 'edit'], [ada, 'edit']]);
  // (what's between services is asked by the front door, for whoever's asking it)
  const inner = (as: Actor | null, n: string) => as && (routes as any)[n].access === 'internal' && as.via !== 'session' ? background(as, 'system') : as && (n.startsWith('core.')) ? background(as, 'system') : as, core = { ...real, call: (as: Actor, n: string, a?: object) => real.call(inner(as, n), n, a), ok: (as: Actor, n: string, a?: object) => real.ok(inner(as, n), n, a) };
  // (the same asked for twice is one plan, so each is called something of its own)
  let n = 0; const make = async (as: Actor, step: object, o: object = {}) => (await core.ok(as, 'plans.make', { body: { title: `x${++n}`, steps: [{ id: '1', say: '', ...step }], ...o } })).plan, ask = (as: Actor = claude, more: object = {}) => make(as, { do: 'create', item: lunch(), ...more });
  const yes = async (id: string) => (await core.ok(maya, 'plans.approve', { params: { id } })).plan;
  /** Maya chooses who, as the page does, and says yes. */
  const choose = async (p: any, space = 'spc_all', item: object = {}) => yes((await core.ok(maya, 'plans.make', { body: { title: p.title, instead: p.id, steps: [{ ...p.steps[0], item: { ...p.steps[0].item, space, ...item } }] } })).plan.id);
  const asked = async (space?: string, as?: Actor) => { const p = await ask(as), done = await choose(p, space); return { change: p.id as string, item: done.results[0].item as string, done }; };
  const says = (who: Actor, id: string, option: string, on = true) => core.ok(who, 'items.vote', { params: { id }, body: { option, yes: on } }), of = (change: string, as: Actor = claude) => core.ok(as, 'asks.of', { params: { id: change } }), refused = async (as: Actor, name: string, args: object) => { const r = await core.call(as, name, args); assert.equal(r.ok, false, JSON.stringify(r.body)); return r.error as { code: string; message: string }; };
  return { env, core, make, ask, yes, choose, asked, says, of, refused, item: async (id: string, as: Actor = maya) => (await core.ok(as, 'items.get', { params: { id } })).item };
}
type S = Awaited<ReturnType<typeof scene>>;
const clocked = (run: (s: S, on: (ms: number) => void) => Promise<void>) => async () => { mock.timers.enable({ apis: ['Date'], now: NOW }); try { await run(await scene(), (ms) => mock.timers.setTime(Date.now() + ms)); } finally { mock.timers.reset(); } };

/* ---- never who ---- */
const reads = Object.entries(routes).filter(([, r]) => 'scope' in r && r.scope && r.service === 'core' && r.method === 'GET').map(([n]) => n), span = { from: '2027-01-04', to: '2027-01-17' };
/** What each is asked, where it takes something: any other is asked with nothing. */
const asking = (id: string): Record<string, object[]> => ({ 'day.get': [{ query: span }, { query: { ...span, space: 'spc_all' } }], 'day.gaps': [{ query: { ...span, minutes: 60 } }], 'items.list': [{ query: { limit: 100 } }, { query: { type: 'event', limit: 1 } }, { query: { space: 'spc_all', limit: 100 } }], 'items.get': [{ params: { id } }], search: [{ query: { q: 'lunch' } }, { query: { q: 'tom' } }, { query: { q: 'acc_tom' } }], 'bin.list': [{ query: {} }], 'library.get': [{ query: {} }],
  ...Object.fromEntries(['weather.warnings', 'weather.more', 'weather.record'].map((n) => [n, [{ query: { lat: 50.9, lon: 0 } }]])), ...Object.fromEntries(['fitness.week', 'fitness.progress', 'fitness.figures', 'fitness.nights', 'plan.get'].map((n) => [n, [{ query: span }]])), 'fitness.year': [{ params: { year: '2027' } }], 'astra.kept': [{ params: { what: 'garage' } }], 'money.company': [{ query: { symbol: 'HVL.L' } }], 'money.chart': [{ query: { symbol: 'HVL.L' } }], 'money.find': [{ query: { q: 'lunch' } }] });
/** Everything an app could be told by any route it can call, in order, with what's made up afresh each time taken out. */
async function heard(s: S, as: Actor, id: string, only = reads): Promise<Record<string, string>> {
  const out: Record<string, string> = {}; await online((u) => /open-meteo/.test(u.hostname) ? meteo('Europe/London', '2027-01-03', 9) : undefined, async () => {
    for (const name of only) for (const [i, args] of (asking(id)[name] ?? [{}]).entries()) { const spec = (routes as any)[name], params = Object.fromEntries([...spec.path.matchAll(/\{(\w+)\}/g)].map((m) => [m[1], id])), r = spec.raw ? null : await s.core.call(as, name, { params, ...args }); if (r) out[`${name} ${i}`] = JSON.stringify(r.ok ? r.body : r.error).replace(/\b(jrn|pln|itm|ver)_[\w-]+/g, '$1_'); } });
  return out;
}
/** One vote in Home, that who said yes to, and all that's been said and done to it. */
async function world(s: S, who: Actor, not: Actor) { const { item } = await s.asked(); await s.says(who, item, '1'); await s.says(who, item, '2'); await s.says(who, item, '2', false); void not; return item; }
describe('it hears nothing by which to tell who', () => {
  for (const [what, as] of [['an app', claude], ['one that was only given it', given], ['one that wasn’t', blind], ['a key', key]] as const) test(what, async () => {
    const all: Record<string, string>[] = [], hers: Record<string, string>[] = [];
    for (const [who, not] of [[tom, ada], [ada, tom]] as const) await clocked(async (s) => { const id = await world(s, who, not); all.push(await heard(s, as, id)); hers.push(await heard(s, maya, id, ['items.get', 'items.list', 'day.get'])); })();
    assert.notDeepEqual(hers[0]!['items.get 0'], hers[1]!['items.get 0'], 'Maya herself sees who, or this proves nothing'); assert.ok(hers[0]!['items.get 0']!.includes('acc_tom') && Object.keys(all[0]!).length > 40);
    assert.deepEqual(Object.keys(all[0]!).filter((k) => all[0]![k] !== all[1]![k]), []);
    for (const k of ['items.get 0', 'items.list 0', 'day.get 0', 'search 0', 'bin.list 0']) for (const x of all) assert.doesNotMatch(x[k]!, /acc_tom|acc_ada|\bTom\b|\bAda\b|suits for/, k); assert.equal(all[0]!['items.get 0']!.includes('Lunch together'), as !== blind);
  });
  test('nor when only one other person was asked', clocked(async (s) => {
    const { item } = await s.asked('spc_two'); await s.says(tom, item, '2'); const args: Record<string, object[]> = { 'items.get': [{ params: { id: item } }], 'day.get': [{ query: span }], search: [{ query: { q: 'lunch' } }, { query: { q: 'tom' } }], 'items.list': [{ query: { limit: 100 } }], 'library.get': [{ query: {} }] };
    for (const as of [claude, { ...claude, spaces: ['spc_two'] } as Actor, key]) for (const [n, all] of Object.entries(args)) for (const a of all) assert.doesNotMatch(JSON.stringify((await s.core.ok(as, n, a))), /acc_tom|\bTom\b|suits for/, n); assert.doesNotMatch(JSON.stringify(await s.of((await s.core.ok(maya, 'plans.list')).plans[0].was[0])), /acc_|Tom/);
  }));
  test('nor from what it changes, is refused, or takes back', clocked(async (s) => {
    const { item, change } = await s.asked(), said = async (as: Actor, name: string, args: object) => { const r = await s.core.call(as, name, args); const text = JSON.stringify(r.ok ? r.body : r.error); assert.doesNotMatch(text, /acc_tom|acc_ada|\bTom\b|\bAda\b|suits for/, `${name}: ${text}`); return r; }; await s.says(tom, item, '1'); await s.says(ada, item, '2');
    const journal = (await s.core.ok(maya, 'journal.list', { query: { item } })).entries as { id: string; say: string; who: string }[], voted = journal.filter((e) => /^Said/.test(e.say)); assert.deepEqual(voted.map((e) => e.who), ['Ada', 'Tom']);
    for (const as of [claude, key, blind]) {
      assert.equal((await said(as, 'journal.undo', { params: { id: voted[0]!.id } })).error.code, 'not_found'); await said(as, 'items.change', { params: { id: item }, body: { version: 1, title: 'x' } }); await said(as, 'items.pin', { params: { id: item }, body: { on: true } });
      const v = (await s.item(item)).version; await said(as, 'items.change', { params: { id: item }, body: { version: v, data: { notes: `By ${as.access}${as.spaces ? 'b' : ''}` } } }); await said(as, 'plans.make', { body: { title: 'x', steps: [{ id: '1', do: 'change', say: '', target: item, patch: { version: v + (as === blind ? 0 : 1), data: { poll: { options: [...options, { id: '3', starts: FRI }] } } } }] } });
      await said(as, 'plans.make', { body: { title: 'x', steps: [{ id: '1', do: 'rsvp', say: '', target: item, args: { option: '1' } }] } }); await said(as, 'plans.one', { params: { id: change } }); await said(as, 'asks.of', { params: { id: change } });
      await said(as, 'items.vote', { params: { id: item }, body: { option: '1', yes: true } }); await said(as, 'items.settle', { params: { id: item }, body: { option: '1', version: v } });
    }
    // (what it writes back of what it read changes nobody's answer)
    const now = await s.item(item, claude); await said(claude, 'items.change', { params: { id: item }, body: { version: now.version, data: { poll: now.data.poll, notes: 'Again' } } }); assert.deepEqual((await s.item(item)).data.poll.options.map((o: any) => o.yes), [['acc_tom'], ['acc_ada']]);
    const gone = await said(claude, 'items.remove', { params: { id: item }, query: { version: now.version + 1 } }); assert.equal(gone.ok, true); await said(claude, 'bin.list', { query: {} }); await said(claude, 'bin.restore', { params: { id: item } });
  }));
  test('only how many, and whether it suits Maya', clocked(async (s) => { const { item } = await s.asked(); await s.says(tom, item, '1'); await s.says(maya, item, '1'); assert.deepEqual((await s.item(item, claude)).data.poll.options.map((o: any) => [o.id, o.yes, o.mine]), [['1', 2, true], ['2', 0, false]]); }));
  test('in the history of a vote: what was done to it, and never that somebody answered', clocked(async (s, on) => {
    const { item } = await s.asked(), says = async () => (await s.core.ok(claude, 'items.get', { params: { id: item } })).history.map((e: any) => e.say); const before = await says(); assert.equal(before.length, 1); await s.says(tom, item, '1'); await s.says(maya, item, '1'); assert.deepEqual(await says(), before);
    await s.core.ok(maya, 'items.change', { params: { id: item }, body: { version: 3, data: { notes: 'Bring cake' } } }); await s.says(tom, item, '2'); assert.equal((await says()).length, 2); assert.equal((await s.item(item, claude)).because, undefined);
    // (after thirty days what was there before is forgotten, and what can't be told apart isn't told)
    on(31 * DAY); await s.env.DB.prepare('UPDATE journal SET before = NULL, after = NULL').run(); assert.deepEqual(await says(), before); assert.equal((await s.core.ok(maya, 'items.get', { params: { id: item } })).history.length, 5);
  }));
  test('InFlite’s own screens say who, as they did', clocked(async (s) => {
    const { item } = await s.asked(); await s.says(tom, item, '1'); const now = await s.core.ok(maya, 'items.get', { params: { id: item } }); assert.deepEqual(now.item.data.poll.options, [{ ...options[0], yes: ['acc_tom'] }, { ...options[1], yes: [] }]); assert.deepEqual(now.item.because.title, 'Tom changed this'); assert.match(now.history[0].say, /^Said Sat 9 Jan, 12:30 suits for “Lunch together”/); assert.equal(now.history[0].who, 'Tom');
  }));
});
test('a vote it can see is in its day as it’s in hers', clocked(async (s) => {
  const { item } = await s.asked(); await s.says(tom, item, '1'); const lines = async (as: Actor) => (await s.core.ok(as, 'day.get', { query: span })).days.flatMap((d: any) => d.moments).filter((m: any) => m.item === item).map((m: any) => [m.at, m.title, m.detail]);
  const hers = await lines(maya); assert.equal(hers.length, 3); assert.match(hers[1][2], /1 person has said yes/); assert.deepEqual(await lines(claude), hers); await s.says(maya, item, '1'); const both = await lines(claude); assert.equal(both.length, 2); assert.match(both[0][2], /You and 1 other have said yes/); assert.deepEqual(await lines(blind), []);
}));

/* ---- asking ---- */
test('it waits for Maya whatever’s been allowed, and asks nobody until she chooses who', clocked(async (s) => {
  const p = await s.ask(); assert.equal(p.steps[0].say, 'Ask which of these suit them, for “Lunch together”: Sat 9 Jan, 12:30 or Sun 10 Jan, 13:00 to Sun 10 Jan, 15:00. You choose who’s asked.'); assert.equal(p.title, 'Ask about “Lunch together”');
  // (even one that says a form was shown for it. And none of these may be asked for by such a yes at all)
  await s.core.ok(claude, 'plans.shown', { body: { id: p.id, how: 'form', chat: true } }); assert.equal((await s.core.ok(claude, 'plans.one', { params: { id: p.id } })).own, false);
  for (const how of ['once', 'form', 'card']) assert.equal((await s.core.ok(claude, 'plans.yes', { body: { id: p.id, how } })).state, 'proposed', how); const tried = await s.yes(p.id); assert.deepEqual([tried.state, tried.results[0].ok, tried.results[0].message], ['proposed', false, 'Choose who to ask first.']); assert.equal((await s.refused(claude, 'asks.of', { params: { id: p.id } })).code, 'not_found');
  const done = await s.choose(p); assert.equal(done.steps[0].say, 'Ask everyone in Home which of these suit them, for “Lunch together”: Sat 9 Jan, 12:30 or Sun 10 Jan, 13:00 to Sun 10 Jan, 15:00.'); const seen = await s.core.ok(claude, 'plans.one', { params: { id: p.id } }); assert.deepEqual([seen.vote, seen.plan], [true, undefined]); assert.doesNotMatch(JSON.stringify(seen), /Home|spc_|itm_/);
}));
test('who it named says nothing back, whoever they are', clocked(async (s) => {
  const all = []; for (const who of [['Tom'], ['Ada', 'Tom'], ['Zebedee'], ['acc_tom']]) { const p = await s.ask(claude, { args: { who } }), { id: _, created: _c, said: _s, ...rest } = p; assert.deepEqual(rest.steps[0].args, { who }); all.push(JSON.stringify(rest).replace(JSON.stringify(who), '').replace(rest.steps[0].item.id, '')); }
  assert.equal(new Set(all).size, 1); assert.deepEqual((await s.core.ok(maya, 'plans.list')).plans.map((p: any) => p.steps[0].args.who[0]).sort(), ['Ada', 'Tom', 'Zebedee', 'acc_tom']);
  // (it's only for a vote, and is no more than a few names)
  const odd = await s.ask(claude, { args: { who: ['Tom\u202e “x”', 7, ...Array(40).fill('A')], more: 1 } }); assert.deepEqual([odd.steps[0].args.who.length, odd.steps[0].args.who[0], odd.steps[0].args.more], [20, 'Tom ‘x’', undefined]); assert.equal((await s.make(claude, { do: 'create', item: { type: 'task', title: 'Milk', data: {} }, args: { who: ['Tom'] } })).steps[0].args, undefined);
}));
describe('what it hears of one it wrote', () => {
  test('how many of the others can come, in a space it can’t see', clocked(async (s) => {
    const { change, item } = await s.asked('spc_all', blind), at = (a: number, b: number, of = 2) => ({ state: 'open', title: 'Lunch together', times: [{ option: '1', start: SAT, yes: a }, { option: '2', start: SUN, end: options[1]!.ends, yes: b }], of }); assert.deepEqual(await s.of(change, blind), at(0, 0));
    await s.says(tom, item, '1'); await s.says(maya, item, '1'); assert.deepEqual(await s.of(change, blind), at(1, 0)); await s.says(ada, item, '1'); await s.says(ada, item, '2'); assert.deepEqual(await s.of(change, blind), at(2, 1));
    // (one who's left isn't counted, nor said to have gone)
    await s.core.ok(tom, 'spaces.leave', { params: { id: 'spc_all', account: 'acc_tom' } }); assert.deepEqual(await s.of(change, blind), at(1, 1, 1)); assert.equal((await s.refused(blind, 'items.get', { params: { id: item } })).code, 'not_found');
  }));
  test('no other app, and nobody else, hears any of it', clocked(async (s) => { const { change, item } = await s.asked(); for (const as of [other, { ...claude, account: 'acc_tom', name: 'Tom' }, key]) assert.equal((await s.refused(as, 'asks.of', { params: { id: change } })).code, 'not_found'); const hers = await s.core.ok(maya, 'plans.make', { body: { title: 'x', steps: [{ id: '1', do: 'create', say: 'x', item: lunch('spc_all') }] } }); await s.yes(hers.plan.id); for (const id of [hers.plan.id, item, 'pln_nowhere']) assert.equal((await s.refused(claude, 'asks.of', { params: { id } })).code, 'not_found'); }));
  test('once it’s been changed, only that', clocked(async (s) => {
    for (const body of [{ title: 'ZEBRA' }, { data: { poll: { options: [{ id: '1', starts: FRI }, options[1]] } } }, { data: { poll: { options: [...options, { id: '3', starts: FRI }] } } }, { data: { poll: { options: [options[0], { id: '2', starts: SUN }] } } }]) { const { change, item } = await s.asked(); await s.says(tom, item, '2'); assert.equal((await s.of(change)).state, 'open'); await s.core.ok(tom, 'items.change', { params: { id: item }, body: { version: 2, ...body } }); assert.deepEqual(await s.of(change), { state: 'changed' }, JSON.stringify(body)); }
    // (what else is put on it, or the order they're in, is no change to what was asked)
    const { change, item } = await s.asked(); await s.core.ok(tom, 'items.change', { params: { id: item }, body: { version: 1, data: { notes: 'ZEBRA', poll: { options: [...options].reverse() } } } }); const now = await s.of(change); assert.deepEqual([now.state, now.times.map((t: any) => t.option)], ['open', ['1', '2']]); assert.doesNotMatch(JSON.stringify(now), /ZEBRA/);
  }));
  test('and the same if Maya changed it as she said yes', clocked(async (s) => { const p = await s.ask(); await s.choose(p, 'spc_all', { title: 'ZEBRA' }); assert.deepEqual(await s.of(p.id), { state: 'changed' }); assert.doesNotMatch(JSON.stringify(await s.core.ok(claude, 'plans.one', { params: { id: p.id } })), /ZEBRA/); }));
  test('settled, and gone', clocked(async (s) => {
    const { change, item } = await s.asked(); await s.says(tom, item, '2'); await s.core.ok(tom, 'items.settle', { params: { id: item }, body: { option: '2', version: 2 } }); const now = await s.of(change); assert.deepEqual([now.state, now.times.map((t: any) => t.yes), now.of], ['settled', [0, 1], 2]);
    await s.core.ok(tom, 'items.remove', { params: { id: item }, query: { version: 3 } }); assert.deepEqual(await s.of(change), { state: 'gone', title: 'Lunch together' }); const b = await s.asked('spc_two'); await s.env.DB.prepare("DELETE FROM members WHERE space = 'spc_two' AND account = 'acc_maya'").run(); assert.equal((await s.of(b.change)).state, 'gone');
  }));
  test('for thirty days', clocked(async (s, on) => { const { change } = await s.asked(); on(30 * DAY - 1); assert.equal((await s.of(change)).state, 'open'); assert.ok((await s.core.ok(maya, 'plans.list')).plans.some((p: any) => p.was.includes(change)), 'and its link still leads somewhere'); on(DAY); assert.equal((await s.refused(claude, 'asks.of', { params: { id: change } })).code, 'not_found'); }));
});

/* ---- what she says yes to ---- */
describe('she’s asked about exactly what goes to them', () => {
  test('whoever she chose, and never whoever was chosen on another page', clocked(async (s) => {
    const p = await s.ask(), choose = (space: string) => s.core.call(maya, 'plans.make', { body: { title: p.title, instead: p.id, steps: [{ ...p.steps[0], item: { ...p.steps[0].item, space } }] } }), first = await choose('spc_all'); assert.equal(first.ok, true);
    const next = await choose('spc_two'); assert.deepEqual([next.ok, next.error?.code], [false, 'changed_elsewhere']); assert.equal((await choose('spc_all')).body.plan.id, first.body.plan.id); assert.deepEqual((await s.core.ok(maya, 'items.list', { query: { type: 'event' } })).items, []);
  }));
  test('nor the app’s new words for the ones on her page', clocked(async (s) => {
    const p = await s.ask(); await s.core.ok(claude, 'plans.make', { body: { title: 'x', instead: p.id, steps: [{ id: '1', do: 'create', say: '', item: { ...lunch('spc_all'), title: 'ZEBRA' } }] } });
    assert.equal((await s.refused(maya, 'plans.make', { body: { title: p.title, instead: p.id, steps: [{ ...p.steps[0], item: { ...p.steps[0].item, space: 'spc_two' } }] } })).code, 'changed_elsewhere'); assert.equal((await s.refused(maya, 'plans.approve', { params: { id: p.id } })).code, 'changed_elsewhere'); assert.deepEqual((await s.core.ok(maya, 'items.list', { query: { type: 'event' } })).items, []);
  }));
  test('a vote with more in it than its title and times isn’t taken, however it’s put forward', clocked(async (s) => {
    const poll = { options }, more: object[] = [{ data: { poll, notes: 'ZEBRA' } }, { data: { poll, location: 'ZEBRA' } }, { data: { poll, zone: 'Asia/Tokyo' } }, { data: { poll, alerts: [10] } }, { starts: SAT }, { allDay: '2027-01-09' }, { data: { poll: { options, settled: '1' } } }, { title: 'nothi\u202egnihton' }], plain = { id: '2', do: 'create', say: '', item: { type: 'task', title: 'Post', data: {} } };
    const link = (await s.core.ok(maya, 'items.make', { body: { type: 'document', title: 'N', data: { kind: 'note', body: 'x' } } })).item.id; more.push({ links: [link] });
    for (const as of [claude, blind, key]) for (const [i, x] of more.entries()) for (const rest of [[], [plain]]) { const e = await s.refused(as, 'plans.make', { body: { title: `x${i}`, steps: [{ id: '1', do: 'create', say: '', item: lunch(as === blind ? undefined : 'spc_all', x) }, ...rest] } }); assert.equal(e.code, 'bad_request', JSON.stringify(x)); assert.doesNotMatch(JSON.stringify(e), /ZEBRA/); }
    const p = await s.ask(); assert.equal((await s.refused(claude, 'plans.make', { body: { title: 'x', instead: p.id, steps: [{ id: '1', do: 'create', say: '', item: lunch(undefined, { data: { poll, notes: 'ZEBRA' } }) }] } })).code, 'bad_request'); assert.equal((await s.choose(p)).state, 'done');
  }));
});

/* ---- a vote by any other way in ---- */
describe('no change an app puts forward asks anyone anything', () => {
  const poll = { options }, plain = (o: object = {}) => ({ type: 'event', title: 'Lunch', starts: SAT, data: { notes: 'ZEBRA' }, ...o }), refuses = async (s: S, as: Actor, steps: object[]) => { const e = await s.refused(as, 'plans.make', { body: { title: `y${Math.random()}`, steps: steps.map((x, i) => ({ id: String(i + 1), say: '', ...x })) } }); assert.equal(e.code, 'bad_request', JSON.stringify(e)); assert.match(e.message, /^(A vote has a title and its times, and nothing else|Put a vote forward by itself|People have been asked about that)/); assert.doesNotMatch(JSON.stringify(e), /ZEBRA/); };
  for (const [what, as] of [['an app', claude], ['a key', key]] as const) {
    test(`${what}: a vote put on something that’s there already`, clocked(async (s) => {
      const { item } = await s.core.ok(maya, 'items.make', { body: plain() }); for (const patch of [{ space: 'spc_all', data: { poll } }, { data: { poll } }, { space: 'spc_all', starts: null, data: { poll, notes: null } }]) await refuses(s, as, [{ do: 'change', target: item.id, patch: { version: 1, ...patch } }]); await refuses(s, as, [{ do: 'change', target: item.id, patch: { version: 1, data: { poll } } }, { do: 'change', target: item.id, patch: { version: 2, space: 'spc_all' } }]);
      // (nor other times in one they've been asked)
      const { item: at } = await s.asked(); await refuses(s, as, [{ do: 'change', target: at, patch: { version: 1, data: { poll: { options: [...options, { id: '3', starts: FRI }] } } } }]); await refuses(s, as, [{ do: 'change', target: at, patch: { version: 1, data: { poll: { options, settled: '1' } } } }]);
    }));
    test(`${what}: something with a vote on it moved to where people are`, clocked(async (s) => {
      const { item } = await s.core.ok(maya, 'items.make', { body: plain({ starts: undefined, data: { poll, notes: 'ZEBRA' } }) }); await refuses(s, as, [{ do: 'change', target: item.id, patch: { version: 1, space: 'spc_all' } }]); await refuses(s, as, [{ do: 'change', target: item.id, patch: { version: 1, title: 'Supper' } }, { do: 'change', target: item.id, patch: { version: 2, space: 'spc_all' } }]);
      // (what isn't about who's asked, or when, it may still put forward)
      assert.equal((await s.make(as, { do: 'change', target: item.id, patch: { version: 1, title: 'Supper' } })).state, 'proposed');
    }));
    test(`${what}: a vote beside anything else`, clocked(async (s) => {
      const post = { do: 'create', item: { type: 'task', title: 'Post', data: {} } }, vote = { do: 'create', item: lunch('spc_all', { title: 'A'.repeat(500) }) }; for (const steps of [[vote, post], [post, vote], [vote, { do: 'create', item: lunch('spc_two') }]]) await refuses(s, as, steps); assert.equal((await s.make(as, vote)).steps.length, 1);
    }));
    test(`${what}: any change to what people have been asked`, clocked(async (s) => {
      const { item, change } = await s.asked(); for (const patch of [{ title: 'ZEBRA' }, { data: { notes: 'ZEBRA' } }, { data: { location: 'ZEBRA' } }, { starts: FRI }, { space: 'spc_two' }, { space: 'me' }, { links: [] }, { data: { poll: null } }]) await refuses(s, as, [{ do: 'change', target: item, patch: { version: 1, ...patch } }]);
      // (an answer of hers, and settling it, wait for her as they did)
      assert.equal((await s.make(as, { do: 'rsvp', target: item, args: { option: '1' } })).state, 'proposed'); for (const target of as === claude ? [item, change] : [item]) assert.equal((await s.make(as, { do: 'settle', target, args: { option: '1' } })).state, 'proposed');
    }));
    test(`${what}: one it adds, and then changes`, clocked(async (s) => {
      const id = 'itm_x1x1x1x1x1x1x1x1x1x1', then = (patch: object) => ({ do: 'change', target: id, patch: { version: 1, ...patch } }); await refuses(s, as, [{ do: 'create', item: plain({ id, space: 'spc_all', title: 'A'.repeat(300) }) }, then({ data: { poll } })]);
      for (const patch of [{ data: { notes: 'ZEBRA' } }, { title: 'nothi\u202egnihton' }, { space: 'spc_two' }]) await refuses(s, as, [{ do: 'create', item: lunch('spc_all', { id }) }, then(patch)]);
    }));
  }
  test('and one that’s waiting already isn’t for a yes in the app', clocked(async (s) => {
    const { item } = await s.core.ok(maya, 'items.make', { body: plain({ starts: undefined, data: { poll } }) }), p = await s.make(claude, { do: 'change', target: item.id, patch: { version: 1, title: 'Supper' } }), put = (patch: object) => s.env.DB.prepare('UPDATE plans SET steps = ?2 WHERE id = ?1').bind(p.id, JSON.stringify([{ ...p.steps[0], patch }])).run();
    for (const patch of [{ version: 1, space: 'spc_all' }, { version: 1, data: { poll: { options, settled: '1' } } }]) { await put(patch); for (const how of ['once', 'form', 'card']) assert.equal((await s.core.ok(claude, 'plans.yes', { body: { id: p.id, how } })).state, 'proposed', how); } assert.deepEqual([(await s.item(item.id)).space, (await s.item(item.id)).version], ['me', 1]);
  }));
  test('neither keeping a plan nor a job sends one', clocked(async (s) => {
    const all = async () => (await s.core.ok(maya, 'items.list', { query: { type: 'event' } })).items, keep = async (id: string, as: Actor) => { for (const how of ['once', 'card']) for (const route of ['plans.keep', 'plans.yes']) { const r = await s.core.call(as, route, { body: { id, how } }); assert.ok(!r.ok || (r.body as any).state === 'proposed', `${route} ${how}`); } assert.equal((await s.core.ok(claude, 'plans.one', { params: { id } })).state, 'proposed'); assert.deepEqual(await all(), []); };
    const mine = await s.ask(), home = await s.make(claude, { do: 'create', item: lunch('spc_all') }); await keep(mine.id, claude); await keep(home.id, claude);
    const { id } = await s.core.ok(claude, 'jobs.suggest', { body: { name: 'Lunches', say: 'Ask everyone round', days: [7], at: '18:00', client: 'client_Claude', mailed: false } }); await s.core.ok(maya, 'jobs.answer', { params: { id }, body: { yes: true } }); const { run } = await s.core.ok(claude, 'jobs.start', { body: { name: 'Lunches', scopes: claude.scopes } }), at: Actor = { ...claude, waits: true, job: run };
    const left = await s.make(at, { do: 'create', item: lunch('spc_all') }); await keep(left.id, at); await s.core.ok(claude, 'jobs.finish', { body: { run, note: '' } }); await keep(left.id, claude); assert.equal((await s.choose((await s.core.ok(maya, 'plans.list')).plans.find((p: any) => p.id === left.id))).state, 'done'); assert.equal((await all()).length, 1);
  }));
});

/* ---- settling ---- */
describe('settling', () => {
  const settle = (s: S, change: string, option = '1', as: Actor = claude) => s.make(as, { do: 'settle', target: change, args: { option } });
  test('waits for Maya with every setting, and says when', clocked(async (s) => {
    for (const as of [claude, blind, { ...claude, acts: 'ask' as const }, key]) { const { change, item } = await s.asked('spc_all', as), p = await settle(s, change, '1', as); assert.equal(p.steps[0].say, 'Settle “Lunch together” on Sat 9 Jan, 12:30. It goes in everyone’s day.'); assert.deepEqual(p.steps[0].args, { option: '1', starts: SAT }); assert.equal(p.title, 'Settle “Lunch together”'); assert.doesNotMatch(JSON.stringify(p), /itm_|spc_|Home/); for (const how of ['once', 'form', 'card']) { const r = await s.core.call(as, 'plans.yes', { body: { id: p.id, how } }); assert.ok(r.ok ? (r.body as any).state === 'proposed' : how === 'once' && as.acts !== 'own' && r.error?.code === 'not_allowed', `${how} ${JSON.stringify(r)}`); } assert.equal((await s.item(item)).data.poll.settled, undefined); }
    const { item } = await s.asked(); assert.equal((await s.refused(claude, 'items.change', { params: { id: item }, body: { version: 1, data: { poll: { options, settled: '1' } } } })).code, 'cannot');
  }));
  test('works however many answer between, and tells the others', clocked(async (s) => {
    const { change, item } = await s.asked('spc_all', blind), p = await settle(s, change, '1', blind); await s.says(tom, item, '1'); await s.says(ada, item, '1'); await s.says(ada, item, '2'); const r = await s.core.call(maya, 'plans.approve', { params: { id: p.id } }), done = r.body.plan; assert.equal(done.state, 'done', JSON.stringify(done.results)); assert.deepEqual(r.tell.map((t: any) => [t.account, t.body]).sort(), [['acc_ada', 'Maya settled it: Sat 9 Jan, 12:30'], ['acc_tom', 'Maya settled it: Sat 9 Jan, 12:30']]); const now = await s.item(item); assert.deepEqual([now.starts, now.data.poll.settled, now.data.poll.options[0].yes], [SAT, '1', ['acc_tom', 'acc_ada']]);
    const seen = await s.core.ok(blind, 'plans.one', { params: { id: p.id } }); assert.equal(seen.state, 'done'); assert.doesNotMatch(JSON.stringify(seen), /itm_|spc_|Home|acc_/); assert.equal((await s.of(change, blind)).state, 'settled'); await s.core.ok(maya, 'plans.undo', { params: { id: p.id } }); assert.equal((await s.item(item)).data.poll.settled, undefined);
  }));
  test('even while they’re answering', clocked(async (s) => {
    const { change, item } = await s.asked(), p = await settle(s, change), real = s.env.DB.batch.bind(s.env.DB); let n = 0; s.env.DB.batch = (async (all: never) => { if (n < 6) { n++; await s.env.DB.prepare('UPDATE items SET version = version + 1 WHERE id = ?1').bind(item).run(); } return real(all); }) as never; const done = await s.yes(p.id); assert.equal(done.state, 'done', JSON.stringify(done.results)); assert.ok(n >= 5);
  }));
  test('and not if that time has been moved, or it’s been settled or taken away', clocked(async (s) => {
    const a = await s.asked(), p = await settle(s, a.change); await s.core.ok(tom, 'items.change', { params: { id: a.item }, body: { version: 1, data: { poll: { options: [{ id: '1', starts: FRI }, options[1]] } } } }); const moved = await s.yes(p.id); assert.deepEqual([moved.state, moved.results[0].message], ['proposed', 'It’s been changed since this was suggested.']); assert.equal((await s.item(a.item)).starts, undefined);
    const b = await s.asked(), q = await settle(s, b.change); await s.core.ok(tom, 'items.settle', { params: { id: b.item }, body: { option: '2', version: 1 } }); assert.equal((await s.yes(q.id)).results[0].message, 'This has been settled already.');
    const c = await s.asked(), r = await settle(s, c.change); await s.core.ok(maya, 'items.remove', { params: { id: c.item }, query: { version: 1 } }); assert.equal((await s.yes(r.id)).results[0].ok, false);
    // (nor is one put forward for what's not there to settle, and why says nothing of what it's become)
    for (const [x, code] of [[a, 'cannot'], [b, 'cannot'], [c, 'cannot']] as const) { const e = await s.refused(claude, 'plans.make', { body: { title: 'x', steps: [{ id: '1', do: 'settle', say: '', target: x.change, args: { option: '1' } }] } }); assert.equal(e.code, code); assert.doesNotMatch(JSON.stringify(e), /Tom|Fri|itm_/); }
    const d = await s.asked(); assert.equal((await s.refused(claude, 'plans.make', { body: { title: 'x', steps: [{ id: '1', do: 'settle', say: '', target: d.change, args: { option: '9' } }] } })).code, 'bad_request'); assert.equal((await s.refused(other, 'plans.make', { body: { title: 'x', steps: [{ id: '1', do: 'settle', say: '', target: d.change, args: { option: '1' } }] } })).code, 'not_found');
  }));
  test('nor if anything she was shown has been changed: its name, when it ends or who’s in it', clocked(async (s) => {
    const other = 'It’s been changed since this was suggested.', change = (id: string, patch: object) => s.core.ok(maya, 'items.change', { params: { id }, body: { version: 1, ...patch } }), longer = { data: { poll: { options: [{ ...options[0], ends: '2027-01-11T12:30:00.000Z' }, options[1]] } } };
    for (const patch of [{ title: 'ZEBRA' }, longer, { space: 'spc_all' }]) for (const direct of [false, true]) {
      const { change: id, item } = await s.asked('spc_two'), p = await settle(s, direct ? item : id); await change(item, patch); const r = await s.yes(p.id); assert.deepEqual([r.state, r.results[0].message], ['proposed', other], JSON.stringify([patch, direct])); assert.equal((await s.item(item)).data.poll.settled, undefined); if (direct) continue;
      const e = await s.refused(claude, 'plans.make', { body: { title: `y${item}`, steps: [{ id: '1', do: 'settle', say: '', target: id, args: { option: '2' } }] } }); assert.equal(e.code, 'cannot'); assert.doesNotMatch(JSON.stringify(e), /ZEBRA|Home/); }
  }));
  test('not once the time’s gone', clocked(async (s, on) => { const { change } = await s.asked(), p = await settle(s, change); on(5.5 * DAY); const late = await s.yes(p.id); assert.match(late.results[0].message, /^The time for this has gone/); }));
  test('nor is it put forward by then', clocked(async (s, on) => { const { change } = await s.asked(); on(5.5 * DAY); const r = await s.refused(claude, 'plans.make', { body: { title: 'x', steps: [{ id: '1', do: 'settle', say: '', target: change, args: { option: '1' } }] } }); assert.equal(r.message, 'That time has gone, so it can’t be settled on.'); assert.equal((await settle(s, change, '2')).state, 'proposed'); }));
  test('only by someone who can change the space, and in InFlite as it was', clocked(async (s) => {
    const { item, change } = await s.asked(), p = await settle(s, change); await s.env.DB.prepare("UPDATE members SET role = 'view' WHERE space = 'spc_all' AND account = 'acc_maya'").run(); assert.match((await s.yes(p.id)).results[0].message, /has to settle it/); assert.equal((await s.refused(tom, 'items.settle', { params: { id: item }, body: { option: '1', version: 7 } })).code, 'changed_elsewhere'); assert.equal((await s.core.ok(tom, 'items.settle', { params: { id: item }, body: { option: '1', version: 1 } })).item.starts, SAT);
  }));
});

/* ---- whose it is ---- */
test('nobody’s asked about a time that’s gone, and it isn’t written either', clocked(async (s, on) => {
  const p = await s.ask(); on(5.5 * DAY); const late = await s.choose(p); assert.deepEqual([late.results[0].ok, late.results[0].message], [false, 'One of those times has gone.']); assert.equal((await s.core.ok(tom, 'items.list', { query: {} })).items.length, 0);
  assert.match((await s.refused(claude, 'plans.make', { body: { title: 'x', steps: [{ id: '1', do: 'create', say: '', item: lunch() }] } })).message, /^One of those times has gone\./);
}));
test('she can take it back once they’ve answered, and not once it’s been changed or settled', clocked(async (s) => {
  const back = (id: string) => s.core.ok(maya, 'plans.undo', { params: { id } }), one = await s.asked(); await s.says(tom, one.item, '1'); await s.says(ada, one.item, '2'); await s.says(maya, one.item, '1');
  assert.equal((await back(one.done.id)).plan.state, 'undone'); assert.equal((await s.refused(tom, 'items.get', { params: { id: one.item } })).code, 'not_found'); assert.equal((await s.of(one.change)).state, 'gone');
  const two = await s.asked(); await s.says(tom, two.item, '1'); await s.core.ok(maya, 'items.settle', { params: { id: two.item }, body: { option: '1', version: (await s.item(two.item)).version } }); const not = async (id: string) => assert.match((await s.refused(maya, 'plans.undo', { params: { id } })).message, /changed since/); await not(two.done.id); assert.equal((await s.item(two.item)).data.poll.settled, '1');
  const three = await s.asked(); await s.core.ok(maya, 'items.change', { params: { id: three.item }, body: { version: 1, title: 'Supper' } }); await not(three.done.id); assert.equal((await s.item(three.item)).title, 'Supper');
}));
test('whose app it was is known: hers says so to her, and somebody else’s doesn’t', clocked(async (s) => {
  const by = async (as: any, who: Actor, id: string) => { const p = (await s.core.ok(as, 'plans.make', { body: { title: 'x', steps: [{ id: '1', do: 'change', say: '', target: id, patch: { version: (await s.item(id)).version, title: `By ${who.name}` } }] } })).plan; await s.core.ok(who, 'plans.approve', { params: { id: p.id } }); };
  const { id } = (await s.core.ok(maya, 'items.make', { body: { type: 'event', title: 'Tea', space: 'spc_all', data: {}, starts: SAT } })).item, tea = async (as: Actor) => (await s.item(id, as)).because; await by({ ...claude, spaces: undefined }, maya, id); assert.deepEqual([(await tea(maya)).other, (await tea(tom)).other], [undefined, true]);
  await by({ ...claude, account: 'acc_tom', name: 'Tom', access: 'app_toms' }, tom, id); assert.deepEqual([(await tea(maya)).by, (await tea(maya)).other, (await tea(tom)).other], ['token', true, undefined]);
}));
test('what she asked is in her export, and goes with her account', clocked(async (s) => {
  const { item } = await s.asked(), rows = async () => (await s.env.DB.prepare('SELECT item, account, app, at FROM asks').all()).results; assert.deepEqual(await rows(), [{ item, account: 'acc_maya', app: 'app_claude', at: NOW }]); assert.deepEqual((await s.core.ok(maya, 'core.export')).asks.map((a: any) => [a.item, a.wrote.title, a.at]), [[item, 'Lunch together', NOW]]); assert.deepEqual((await s.core.ok(tom, 'core.export')).asks, []);
  await s.core.ok(tom, 'core.remove', {}); assert.equal((await rows()).length, 1); await s.core.ok(maya, 'core.remove', {}); assert.deepEqual(await rows(), []);
}));
test('and is forgotten once nobody could ask after it', clocked(async (s, on) => { await s.asked(); const n = () => s.env.DB.prepare('SELECT count(*) AS n FROM asks').first('n'); on(31 * DAY); await tidy(s.env, 'acc_maya', Date.now()); assert.equal(await n(), 1); on(10 * DAY); await tidy(s.env, 'acc_maya', Date.now()); assert.equal(await n(), 0); }));
