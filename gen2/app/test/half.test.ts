// What's half written on a device: which names those are, what each is called and where it's finished, and what signing out says of it.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { join, resolve } from 'node:path';
import { isHalf } from '@inflite/client'; import { lostBy, lostTitle } from '../src/parts/getting-in.ts'; import { halfSaid, lostOf, placeOf, unfinished } from '../src/parts/half.ts'; import { look } from '../src/router.ts';

const src = resolve(import.meta.dirname, '../src'), all = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f)).map((f) => [f.replaceAll('\\', '/'), readFileSync(join(src, f), 'utf8')] as const), waits = readFileSync(join(src, 'parts/waits.ts'), 'utf8');
test('everything a device keeps as a draft is either sent by itself, wherever InFlite is opened, or is something they’re told only they can finish', () => {
  // (Chat's own are in a store of its own, and go from every device)
  const names = new Set(all.flatMap(([f, text]) => /^(chat|left)\//.test(f) ? [] : [...text.matchAll(/['`](draft:[\w:-]*|route\.draft)/g)].map((m) => m[1]!))); names.delete('draft:'); names.delete('draft:locked'); // (that's somebody else's, and waits for them: left-unsent.ts)
  // (and what's counted before signing out by a name of its own: UNSENT, in packages/client/src/store.ts)
  const unsent = /UNSENT = \/\^\((.*)\)\/;/.exec(readFileSync(resolve(src, '../../packages/client/src/store.ts'), 'utf8'))![1]!; for (const [, n] of unsent.matchAll(/([a-z\\.]+)\$/g)) names.add(n!.replaceAll('\\', '')); assert.ok(names.has('money.plan') && names.has('mail.post'), unsent); assert.ok(names.has('draft:pacing') && names.has('route.draft'), [...names].join());
  for (const n of names) { if (isHalf(n) || isHalf(`${n}x`)) continue; assert.ok(waits.includes(`'${n}'`), `${n} is kept on the device: it’s sent by something in parts/waits.ts, or it’s half written (HALF in packages/client/src/store.ts, and parts/half.ts)`); }
  // (and what sends each is asked to before anyone signs out)
  for (const [, path] of waits.matchAll(/import\('(?:\.\.\/|\.\/)([^']+)'\)/g)) { const f = all.find(([name]) => name.endsWith(path!))!; assert.ok(/onFlush\(/.test(f[1]) || path === 'post.ts', path); }
});
test('each is called what it is, and opens where it’s finished', () => {
  for (const [name, said, to] of [['route.draft', 'a route you were planning', '/fitness/routes/new'], ['draft:plan', 'a plan you were making', '/fitness/plan/new'], ['draft:workout:new', 'a workout you were writing', '/fitness/workouts/new'], ['draft:workout:file', 'a workout you were writing', '/fitness/workouts/new?file=1'], ['draft:workout:change:wko_1', 'a workout you were writing', '/fitness/workouts/new?change=wko_1'], ['draft:workout:copy:wko_1', 'a workout you were writing', '/fitness/workouts/new?from=wko_1'], ['draft:doc_x', 'a note you were writing', '/note/doc_x']] as const) {
    assert.ok(isHalf(name), name); assert.deepEqual([halfSaid([name]), placeOf(name)], [said, to]); const w = look(to); assert.notEqual((w.pane ?? w.list).screen, 'not-found', to);
  }
  for (const name of ['mail.post', 'money.plan', 'draft:pacing', 'draft:fit-numbers', 'draft:outings']) assert.ok(!isHalf(name), name);
  assert.equal(halfSaid(['draft:workout:new', 'route.draft', 'draft:workout:file'], 'they'), '2 workouts they were writing and a route they were planning');
});
test('signing out says what’s waiting to be sent and what isn’t finished, each as what it is', () => {
  assert.equal(lostBy(lostOf(1, [])), '1 thing from this device is still waiting to be sent. If you sign out now, it’s lost.'); assert.equal(lostBy(lostOf(3, [])), '3 things from this device are still waiting to be sent. If you sign out now, they’re lost.');
  assert.equal(lostBy(lostOf(1, ['route.draft'])), 'A route you were planning isn’t finished. If you sign out now, it’s lost.'); assert.equal(lostBy(lostOf(2, ['route.draft', 'draft:plan'])), 'A route you were planning and a plan you were making aren’t finished. If you sign out now, they’re lost.');
  assert.equal(lostBy(lostOf(3, ['route.draft'])), '2 things from this device are still waiting to be sent, and a route you were planning isn’t finished. If you sign out now, they’re lost.');
  assert.deepEqual([lostOf(1, []), lostOf(1, ['route.draft']), lostOf(2, ['route.draft', 'draft:plan'])].map(lostTitle), ['Some things haven’t been sent', 'Something isn’t finished', 'Some things aren’t finished']); assert.equal(unfinished(['draft:doc_a', 'draft:doc_b']), '2 notes you were writing aren’t finished');
});
