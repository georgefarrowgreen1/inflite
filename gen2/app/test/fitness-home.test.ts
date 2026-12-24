// Fitness and Astra while they move across: which side someone's on, and what each address is on the other.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { homeOf, newAt, olderAt } from '../src/parts/home.ts'; import { MOVED, look, ways } from '../src/router.ts';

test('someone’s on the older side until everything’s across, and a failure that says nothing changes nothing', () => {
  const of = (home?: 'older' | 'moving' | 'here', code?: string) => homeOf({ data: home && { home }, error: code ? { code } as never : null });
  assert.deepEqual([of('older'), of('moving'), of('here')], ['older', 'older', 'here']); assert.equal(of(), null, 'not known yet'); assert.equal(of('here', 'offline'), 'here', 'what it was last time still stands');
  for (const code of ['offline', 'busy', 'slow_down', 'broken', 'signed_out', 'source_down', 'source_signed_out']) assert.equal(of(undefined, code), null, code); for (const code of ['cannot', 'not_found', 'not_allowed']) assert.equal(of(undefined, code), 'older', code);
});
test('every one of the new addresses is somewhere in the older Fitness, for someone who’s still there', () => {
  const all = ways.filter((w) => w.screen === 'fitness').map((w) => { const s = look(w.at.replace(/:part/, 'power').replace(/[:*](\w+)/g, 'itm_x')); return [w.at, olderAt((s.pane ?? s.list).params)] as const; }); assert.ok(all.length > 20);
  for (const [at, to] of all) if (at !== '/fitness') { assert.ok(to.rest || to.to, at); if (to.to) { const w = look(to.to); assert.notEqual(w.list.screen, 'not-found', at); assert.deepEqual(olderAt(w.list.params).to, undefined, `${at} goes on to another`); } }
  // (the older pages are one large page in a frame, and two of those at once would each think they had it to themselves)
  for (const id of ['itm_x', 's1']) for (const w of ways) if (w.screen === 'fitness' && w.beside) { const to = olderAt(look(w.at.replace(/[:*](\w+)/g, id)).pane!.params); assert.ok(to.to && !to.rest, `${w.at} is opened by itself, never beside another`); assert.equal(olderAt(look(to.to).pane?.params ?? {}).to, undefined, to.to); }
  assert.deepEqual(olderAt({}), {}, 'the week'); assert.deepEqual(olderAt({ rest: 'act/s123' }), { rest: 'act/s123' }, 'its own addresses are as they were');
  assert.deepEqual([olderAt({ is: 'activity', id: 'itm_1' }), olderAt({ is: 'route', id: 'itm_1' }), olderAt({ is: 'route', id: 'r1' }), olderAt({ is: 'activity', id: 's1' })], [{ to: '/item/itm_1' }, { to: '/item/itm_1' }, { rest: 'routes/r1' }, { to: '/fitness/act/s1' }], 'ours opens as an item, and what it named itself opens there');
  assert.deepEqual([olderAt({ is: 'plan' }), olderAt({ is: 'progress' }), olderAt({ is: 'routes' })], [{ rest: 'plan' }, { rest: 'progress' }, { rest: 'routes' }], 'as these addresses did before'); assert.deepEqual([olderAt({ is: 'ride' }), olderAt({ is: 'you' })], [{ rest: 'routes' }, { rest: 'you' }], 'the two that came later are its own tabs');
});
test('once it’s here the older addresses lead to the new ones, in one step, and what was never anything isn’t', () => {
  const to = (rest: string) => newAt({ rest }, {}); assert.deepEqual(['today', 'training', 'feed', 'settings', 'act/s1', 'day/2026-12-21', 'day/soon', 'offer/x'].map(to), ['/fitness', '/fitness/plan', '/fitness/friends', '/fitness/numbers', '/fitness/activities', '/fitness/plan?from=2026-12-21', '/fitness/plan', '/fitness/plan']);
  assert.deepEqual(['you/activities', 'you/progress', 'you/training', 'you/today', 'you/constructor', 'feed/club', 'plan/x', 'routes/r1/x'].map(to), ['/fitness/activities', '/fitness/progress', '/fitness/plan', '/fitness', '/fitness/you', '/fitness/friends', '/fitness/plan', '/fitness/routes'], 'as it writes its own');
  assert.deepEqual([to('constructor'), to('nothing')], [undefined, undefined]); assert.deepEqual(['you', 'lab', 'routes', 'you/activities'].map(to), ['/fitness/you', '/fitness/progress', '/fitness/routes', '/fitness/activities'], 'and each of its tabs');
  assert.deepEqual([{ show: 'progress' }, { show: 'routes' }, { plan: 'yes' }, { from: '2026-12-21' }, { show: 'x' }, {}].map((q) => newAt({}, q as never)), ['/fitness/progress', '/fitness/routes', '/fitness/routes/new', '/fitness/plan?from=2026-12-21', null, null]); assert.equal(newAt({ is: 'plan' }, { from: '2026-12-21' }), null);
  for (const rest of ['today', 'you', 'lab', 'training', 'offer', 'feed', 'social', 'settings', 'act', 'day']) { const at = to(rest)!, w = look(at); assert.equal(w.list.screen, 'fitness'); assert.equal(w.list.params.rest, undefined); assert.equal(newAt(w.list.params, {}), null, rest); assert.equal(MOVED[at.split('?')[0]!], undefined); }
});
