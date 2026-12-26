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

/** What's asked for by an address that ends so can't be had, though the rest can. `as`: what's said in its place, or that it breaks off. */
const only = (s: Stage, end: string, as: number | 'breaks') => { const fetch = s.env.GEN1!.fetch; let bad = true; s.env.GEN1!.fetch = async (r, i) => { if (!bad || !new URL(String(r)).pathname.endsWith(end)) return fetch(r, i); return as === 'breaks' ? new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array(40)); }, pull(c) { c.error(new Error('Network connection lost.')); } })) : Response.json({ error: 'No.' }, { status: as }); }; return () => { bad = false; }; };
/** As live asks: one that says it's down is asked again a little later. `n`: how often it was. */
const patient = async (s: Stage, want: string, without = false) => { let n = 0; for (let i = 0; i < 400; i++) try { const a = await s.carry('here', { without }); if (a.state === want && (a.state === 'on' || a.stuck)) return { a, n }; s.wait(Math.max(1, a.next ?? 60) * 1000); } catch (e) { if (!/source_down/.test((e as Error).message)) throw e; n++; s.wait(HOUR / 20); } return assert.fail('it never got there'); };
test('one the older one can’t say anything of, though it answers for the rest, is asked for five times, and then holds nothing up: it’s said, and comes once it can', async () => {
  for (const as of [500, 404, 'breaks'] as const) {
    const s = await whose('maya'), well = only(s, '/routes/plan', as), SAYS = /didn’t say whether there’s a planned route/, { a, n } = await patient(s, 'checked'); assert.equal(n, 4, String(as)); assert.equal(a.stuck, 1); assert.match(a.left.join(' '), SAYS); assert.deepEqual(a.parts.find((p) => p.id === 'route'), { id: 'route', name: 'Planned route', there: 1, here: 0 });
    const { a: b } = await patient(s, 'on', true); assert.match(b.left.join(' '), SAYS); assert.equal((await s.saved()).length, 0);
    // (nor does it keep back what's new there)
    s.wait(HOUR); await s.add(s.state, 'maya', { id: 'g777', start: s.now() - 2 * HOUR, secs: 1800, watts: 150, beats: 130, sport: 'ride', kind: 'fit', name: 'Since then' }); const c = await s.carry('here'); assert.match(c.left.join(' '), SAYS); assert.ok((await s.alive()).some((r) => r.title === 'Since then'), String(as));
    well(); s.wait(HOUR); assert.doesNotMatch((await s.carry('here')).left.join(' '), SAYS); assert.equal((await s.saved()).length, 1); s.wait(24 * HOUR); await s.carry('here'); assert.equal((await s.saved()).length, 1);
  }
});
test('a stumble over it is only that: it comes with the rest, and with its ride', async () => { const s = await whose('maya'), well = only(s, '/routes/plan', 500); await assert.rejects(s.until('copy', 'checked'), /source_down/); well(); await s.until('here', 'on'); assert.equal((await s.saved()).length, 1); });
test('a ride whose file the older one can’t give, though it answers for the rest, holds up no other: it’s tried again as any is, then said, and it comes once it can', async () => {
  for (const as of [500, 'breaks'] as const) {
    const s = await whose('maya'), acts = s.state.list<{ id: string; name: string }>('act/maya/').map(([, a]) => a), bad = acts[0]!, well = only(s, `/acts/${bad.id}`, as), tries = () => s.one<number>(`SELECT tries FROM carried WHERE ref = '${bad.id}'`); let { a, n } = await patient(s, 'checked'); assert.equal(n, 1, 'the rest is stopped for it only once'); assert.equal(a.stuck, 1); assert.ok(await tries() >= 6); assert.match(a.left.join(' '), /1 activity couldn’t be brought/); assert.equal((await s.alive()).length, 0);
    ({ a } = await patient(s, 'on', true)); assert.match(a.left.join(' '), /1 activity couldn’t be brought, and stayed behind/); const had = (await s.alive()).length;
    // (one that's new there, and can't be had either, keeps none back that's newer)
    for (const [id, h] of [['g771', 5], ['g772', 3]] as const) await s.add(s.state, 'maya', { id, start: s.now() - h * HOUR, secs: 1800, watts: 150, beats: 130, sport: 'ride', kind: 'fit', name: id }); const also = only(s, '/acts/g771', as); s.wait(HOUR); await s.carry('here'); assert.equal((await s.alive()).length, had + 1, String(as));
    well(); also(); for (let i = 0; i < 3; i++) { s.wait(24 * HOUR); a = await s.carry('here'); } assert.doesNotMatch(a.left.join(' '), /couldn’t be brought/); assert.equal((await s.alive()).length, had + 3);
  }
});
test('while the older one is away altogether, that’s no ride’s fault: none is counted as tried', async () => { const s = await whose('maya'), fetch = s.env.GEN1!.fetch; let off = false; s.env.GEN1!.fetch = async (r, i) => { if (String(r).includes('/acts/')) off = true; return off ? new Response('no', { status: 503 }) : fetch(r, i); }; for (let i = 0; i < 8; i++) { await assert.rejects(s.carry('copy'), /source_down/); s.wait(HOUR); } assert.equal(await s.one('SELECT max(tries) FROM carried'), 0); });
