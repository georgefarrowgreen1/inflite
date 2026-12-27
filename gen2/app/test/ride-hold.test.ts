// What a ride holds up while it's on, and what it costs when there isn't one.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, readFileSync } from 'node:fs'; import { dirname, join, relative } from 'node:path';
import { device, settle } from './ride-world.ts'; import { holding, whenFree } from '../src/parts/hold.ts';

test('a new version waits for the ride: while it’s on, while it’s paused, and until it’s saved', async () => {
  // (as the shell does it: offered when it's come, unless something's being held, and then once it isn't)
  const d = device(), t = d.tab('acc_maya', { holding }), offered: string[] = [], offer = (why: string) => { if (!holding.peek()) offered.push(why); }, stop = whenFree(() => offer('free')); await t.r.start({ sport: 'run' }); assert.equal(holding.value, 'Your run is being recorded.');
  offer('come'); await t.go(70, 3); await t.r.pause(); offer('come'); await t.r.finish(); assert.equal(holding.value, 'Your run isn’t saved yet.'); offer('come'); assert.deepEqual(offered, []); await t.r.save(); assert.deepEqual([offered, holding.value], [['free'], null]);
  // (one that a page went away from isn't being recorded until they say so)
  await t.r.start({ sport: 'ride' }); await t.go(20); await t.shut(); holding.value = null; await d.pass(90e3); const b = d.tab('acc_maya', { holding }); await settle(); assert.deepEqual([b.r.now.value!.state, holding.value], ['paused', null]); await b.r.carryOn(); assert.equal(holding.value, 'Your ride is being recorded.'); await b.r.finish(); await b.r.throwAway(); assert.equal(holding.value, null); stop();
});
test('the bar costs nothing when there’s no ride: nothing of the recorder comes with InFlite until there is one', () => {
  const src = join(import.meta.dirname, '../src'), seen = new Set<string>(), walk = (file: string) => { if (seen.has(file)) return; seen.add(file); for (const m of readFileSync(file, 'utf8').matchAll(/(?:^|;)\s*(?:import|export)\s+(?!type\b)(?:[^;']*?from\s+)?'(\.[^']+)'/gm)) { const at = join(dirname(file), m[1]!); if (existsSync(at) && /\.tsx?$/.test(at)) walk(at); } }; walk(join(src, 'main.tsx'));
  const all = [...seen].map((f) => relative(src, f)); for (const f of ['shell.tsx', 'data.ts', 'router.ts', join('chat', 'home.ts'), join('parts', 'hold.ts')]) assert.ok(all.includes(f), f); assert.deepEqual(all.filter((f) => f.startsWith(join('parts', 'ride'))), []);
  const shell = readFileSync(join(src, 'shell.tsx'), 'utf8'); assert.match(shell, /if \(id\) void Promise\.all\(\[load\.later\(\(\) => import\('\.\/parts\/ride\/bar\.tsx'\)\)/);
});
