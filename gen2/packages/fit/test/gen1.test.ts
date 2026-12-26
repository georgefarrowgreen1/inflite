// 1.0's sums through their one door: nothing lost behind it, nothing said of it that isn't so, and it works from TypeScript.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import * as fit from '../src/index.ts'; import * as gen1 from '../src/gen1.js';
const src = new URL('../src/', import.meta.url), text = (f: string) => readFileSync(new URL(f, src), 'utf8');

test('every name in gen1.d.ts is there, and everything there is in it', () => {
  const said = [...text('gen1.d.ts').matchAll(/^export (?:function|const) (\w+)/gm)].map((m) => m[1]!); assert.deepEqual([...new Set(said)].sort(), Object.keys(gen1).sort());
  for (const [file, given] of [['pacing/model', ['flatTrials', 'planTimeTrial', 'targetPower']], ['pacing/comparison', ['compareRace']]] as const) assert.deepEqual([...new Set([...text(`${file}.d.ts`).matchAll(/^export function (\w+)/gm)].map((m) => m[1]))].sort(), given);
});
test('nothing 1.0’s files give is lost at the door: two with one name would both go, and say nothing', async () => {
  const OTHER: Record<string, string> = { 'rhythm.js plan': 'rhythmPlan', 'rhythm2.js plan': 'rhythm2Plan', 'model.js intensity': 'modelIntensity', 'model.js efficiency': 'modelEfficiency', 'model.js streak': 'modelStreak' };
  // `unzip` is unpack.ts's business; `DAY_MS` is `DAY`; and geometry's metresBetween is the one of the two
  const LEFT = ['formats.js unzip', 'model.js DAY_MS', 'formats.js metresBetween'], left: string[] = []; const door = gen1 as Record<string, unknown>;
  for (const f of readdirSync(src).filter((f) => f.endsWith('.js') && f !== 'gen1.js')) for (const [name, it] of Object.entries(await import(new URL(f, src).href) as Record<string, unknown>)) { const key = `${f} ${name}`; if (door[OTHER[key] ?? name] !== it) left.push(key); else assert.ok(!LEFT.includes(key), key); }
  assert.deepEqual(left.sort(), LEFT.sort());
});
test('no two files of the package give one name', () => {
  const typed = readdirSync(src).filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts') && f !== 'index.ts'), names = [...typed, 'gen1.d.ts'].flatMap((f) => [...new Set([...text(f).matchAll(/^export (?:async )?(?:function\*?|const|interface|type) (\w+)/gm)].map((m) => m[1]!))]);
  assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), []); for (const f of typed) assert.ok(text('index.ts').includes(`'./${f}'`), `${f} isn't in the index`);
});
test('a ride is written, read back and worked out, and a week planned from it', () => {
  const start = fit.addDays(fit.startOfDay(Date.UTC(2026, 5, 17, 12)), -1) + 8 * 36e5, t = Array.from({ length: 3601 }, (_, i) => i), none = null;
  const ride: fit.Finished = { sport: 'ride', indoor: true, start, name: 'Ride', device: 'InFlite', laps: [], s: { t, lat: none, lon: none, ele: none, hr: t.map(() => 140), cad: t.map(() => 90), pwr: t.map(() => 200), spd: none, dist: none } };
  const [read] = fit.activityFromFit(fit.fitFromActivity(ride), 'ride.fit'); assert.ok(read); assert.equal(read.start, start); assert.equal(read.sport, 'ride');
  const sum = fit.summarise(read, { ftp: 250 }); assert.equal(sum.np, 200); assert.equal(sum.iF, .8); assert.equal(sum.tss, 64); assert.equal(sum.curve?.[1200], 200);
  const today = fit.addDays(fit.startOfDay(start), 1), plan = fit.rhythmPlan({ today, ftp: 250, acts: [{ id: read.id, sport: 'ride', start, sum }] }); assert.equal(plan.today?.date, today); assert.ok(plan.days.some((d) => d.done)); assert.ok(plan.days.some((d) => d.id && fit.workoutOf(d.id, plan.targets)?.steps.length));
});
