// The route somebody has planned, all the way across with their Fitness and back, as it's practised on staging: the stand-in's own plans, read, checked and made by the real thing.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { decode } from '@inflite/fit/route/line.ts'; import { planned, plans, replanned } from '../../../tools/older/routes.mjs'; import * as real from '../src/carry/route.ts';
import { NOW, pretend, stage, type Stage } from './carry-fit.ts'; import { five } from './carry-whole.ts';

type Route = { kind?: string; line?: string; heights?: number[]; through?: unknown[]; distance?: number; made?: string };
async function whose(who: 'maya' | 'tom' | 'ada'): Promise<Stage & { saved(): Promise<{ id: string; title: string; data: Route }[]> }> { pretend({ route: { readRoute: real.readRoute, laterRoute: real.laterRoute } }); const s = await stage(who); await five(s); planned(s.state); return { ...s, saved: async () => (await s.alive('document')).map((r) => ({ id: r.id, title: r.title, data: JSON.parse(r.data) as Route })).filter((r) => r.data.kind === 'route') }; }
const HOUR = 36e5, all = plans(NOW);

test('hers comes as it is, name and all, with its places, and it’s on that day’s ride', async () => {
  const s = await whose('maya'), a = await s.until('copy', 'checked'); assert.deepEqual([a.parts.find((p) => /route/i.test(p.name))?.there, a.parts.find((p) => /route/i.test(p.name))?.here], [1, 1]); assert.equal((await s.saved()).length, 0, 'nothing’s shown until it’s switched');
  await s.until('here', 'on'); const [r, ...more] = await s.saved(); assert.equal(more.length, 0); assert.equal(r!.title, 'Café <b>ride</b>, 48 km'); assert.equal(r!.data.through!.length, 10); assert.equal(r!.data.made, 'older'); assert.ok(decode(r!.data.line!).length > 100 && r!.data.heights!.length > 100);
  const day = (await s.alive()).filter((x) => String(x.starts ? new Date(x.starts).toISOString() : x.all_day).startsWith(all.places.day) && x.links.includes(r!.id) || x.data.includes(r!.id)); assert.equal(day.length, 1, 'one ride has it');
  // (saved there again for later that morning, which isn't another route)
  replanned(s.state); s.wait(HOUR); await s.carry('here'); assert.equal((await s.saved()).length, 1);
  await s.until('back', 'back'); assert.equal((await s.saved()).length, 0); await s.until('here', 'on'); assert.deepEqual((await s.saved()).map((x) => x.id), [r!.id], 'and it’s the same one again');
});
test('his, planned another way round since, is one more route', async () => { const s = await whose('tom'); await s.until('here', 'on'); assert.deepEqual((await s.saved()).map((r) => r.title), ['Cycling loop, 46 km']); replanned(s.state); s.wait(HOUR); await s.carry('here'); assert.deepEqual((await s.saved()).map((r) => r.title).sort(), ['Cycling loop, 45 km', 'Cycling loop, 46 km']); });
test('nobody’s is no route, and nothing’s said to be missing', async () => { const s = await whose('ada'); const a = await s.until('here', 'on'); assert.equal((await s.saved()).length, 0); assert.ok(!a.left.some((x) => /route/i.test(x)), a.left.join(' ')); });
test('one with a stretch missing says so, holds up the switch, and can be left behind', async () => {
  const s = await whose('maya'); await s.wrong('gap', { times: null }); const a = await s.until('copy', 'checked', { turns: 300 }); assert.ok(a.left.some((x) => /gap of 4\.2 km/.test(x)), a.left.join(' ')); assert.ok(a.differs!.some((x) => /gap of 4\.2 km/.test(x))); assert.equal((await s.carry('here')).state, 'checked'); const b = await s.until('here', 'on', { without: true }); assert.equal((await s.saved()).length, 0);
  // (and it’s still said once the rest is here, as that’s all that says where it is)
  assert.ok(b.left.some((x) => /gap of 4\.2 km/.test(x)), b.left.join(' ')); s.wait(HOUR); assert.ok((await s.carry('here')).left.some((x) => /gap of 4\.2 km/.test(x)));
});
test('one that had a stretch missing, and is whole there again, comes by itself', async () => {
  const s = await whose('maya'); await s.wrong('gap', { times: null }); const a = await s.until('copy', 'checked', { turns: 300 }); assert.ok(a.stuck); await s.well(); const b = await s.until('copy', 'checked', { turns: 300 }); assert.equal(b.stuck, 0, b.left.join(' ')); await s.until('here', 'on'); assert.deepEqual((await s.saved()).map((r) => r.title), ['Café <b>ride</b>, 48 km']);
});
test('one for a day that’s been comes as a route, with no ride made for it', async () => { const s = await whose('maya'); s.state.put('plan/maya', all.gone); await s.until('here', 'on'); const [r] = await s.saved(); assert.equal(r!.title, 'Cycling loop, 46 km'); assert.ok(!(await s.alive()).some((x) => x.data.includes(r!.id) || x.links.includes(r!.id))); });
test('one that was left behind for a stretch missing is looked at again once a day, and comes once when it’s whole, unless they’ve saved the same way here since', async () => {
  for (const own of [false, true]) {
    const s = await whose('maya'), good = all.places, bad = { ...good, route: { ...good.route, coords: good.route.coords.map(([x, y, h], i) => [i < 60 ? x : x + .06, y, h]) } }; s.state.put('plan/maya', bad); await s.until('copy', 'checked', { turns: 300 }); await s.until('here', 'on', { without: true }); const gap = (a: { left: string[] }) => a.left.some((x) => /gap of 4\.\d km/.test(x)); assert.ok(gap(await s.carry('here'))); s.state.put('plan/maya', good); s.wait(HOUR); assert.ok(gap(await s.carry('here')), 'not before a day has gone'); const rides = (await s.alive()).length;
    if (own) { const o = await whose('maya'); await o.until('here', 'on'); const [r] = await o.saved(); pretend({ route: { readRoute: real.readRoute, laterRoute: real.laterRoute } }); await s.core.ok(s.me, 'items.make', { body: { type: 'document', title: 'My own', data: r!.data } as never }); }
    s.wait(24 * HOUR); assert.ok(!gap(await s.carry('here'))); for (let i = 0; i < 3; i++) { s.wait(24 * HOUR); await s.carry('here'); } assert.deepEqual((await s.saved()).map((r) => r.title), [own ? 'My own' : 'Café <b>ride</b>, 48 km']); assert.equal((await s.alive()).length, rides, 'and nothing’s put in their diary for it');
  }
});
