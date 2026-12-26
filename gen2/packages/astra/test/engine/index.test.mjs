// The way in: what's asked of the host and what the engine hears, in the words of each. The whole ride, in a browser, is tests/e2e/astra-engine.test.ts.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import * as astra from '../../index.js'; import * as pretend from '../pretend.js'; import { plan, spawn, travel } from '../../engine/alpine-course.js'; import { riddenPath } from '../../engine/alpine-land.js'; import { setupSnapshot } from '../../engine/astra-garage.js'; import { validSetup } from '../../rules/identity.js';

const net = (over) => astra.netOf({ ...pretend.pretendHost().net, ...over });
const said = (code, words = 'Said so') => Object.assign(new Error(words), { code });

test('the engine and the pretend one are opened the same way, as index.d.ts says', () => {
  const says = readFileSync(new URL('../../index.d.ts', import.meta.url), 'utf8'), names = [...says.matchAll(/^export (?:const|function) (\w+)/gm)].map((m) => m[1]); assert.deepEqual(names, ['BUILD', 'openAstra']);
  for (const n of names) { assert.equal(typeof astra[n], typeof pretend[n], n); assert.ok(astra[n]); }
});
test('it isn’t opened for somebody who has gone', async () => {
  let asked = 0; await assert.rejects(astra.openAstra(pretend.pretendHost({ current: () => false, rides: async () => { asked++; return []; } })), (e) => e.code === 'gone' && e.message.length > 10); assert.equal(asked, 0);
});
test('results, times and cafés come from the contract’s words into the engine’s', async () => {
  const asked = [], answers = {
    results: { event: { id: 'e1' }, now: 5, plan: 'steady', captain: true, slot: 'waiting', rows: [{ account: 'maya', name: 'Maya', me: true, team: 1, metres: 900, finish: null, sensor: null, ruling: null, captain: true, grid: 2 }, { account: 'tom', name: 'Tom', me: false, team: 2, metres: 950, finish: 61000, sensor: true, ruling: 'cut', captain: false }] },
    board: { times: [{ account: 'tom', name: 'Tom', me: false, seconds: 1900 }] }, ghost: { name: 'Tom', seconds: 1900, trace: [[0, 0], [10, 80]] }, bases: { bases: [{ space: 's1', name: 'Mill Road', cafe: 25 }] }, voice: { id: 'v', peers: [], signals: [] } };
  const n = net({ ask: async (op, p) => { asked.push([op, p]); return answers[op]; } });
  assert.deepEqual(await n.ask('results', { id: 'e1' }), { now: 5, plan: 'steady', rows: [{ id: 'maya', name: 'Maya', mine: true, team: 1, metres: 900, finish: null, ruling: null, sensor: null, captain: true, grid: 2, relaySlot: 'waiting' }, { id: 'tom', name: 'Tom', mine: false, team: 2, metres: 950, finish: 61000, ruling: 'cut', sensor: 1, captain: false, grid: undefined }] });
  assert.deepEqual(await n.ask('board', { course: 'lake', week: true }), { times: [{ id: 'tom', name: 'Tom', mine: false, seconds: 1900 }] });
  assert.deepEqual(await n.ask('ghost', { course: 'lake', id: 'tom' }), { label: 'Tom', seconds: 1900, trace: [[0, 0], [10, 80]] });
  assert.deepEqual(await n.ask('bases'), { clubs: [{ id: 's1', name: 'Mill Road', cafe: 25 }] }); assert.deepEqual(await n.ask('voice', { session: 's', on: true }), answers.voice);
  assert.deepEqual(asked, [['results', { id: 'e1' }], ['board', { course: 'lake', week: true }], ['ghost', { course: 'lake', account: 'tom' }], ['bases', {}], ['voice', { session: 's', on: true }]]);
});
test('a refusal is told apart from no answer, and nobody’s waited for once the engine has given up', async () => {
  for (const [code, status] of [['signed_out', 401], ['not_allowed', 403], ['changed_elsewhere', 409], ['slow_down', 429], ['busy', undefined]]) await assert.rejects(net({ world: { ask: async () => { throw said(code); }, connect() {} } }).world.ask('move', {}), (e) => e.status === status && e.message === 'Said so', code);
  await assert.rejects(net({ world: { ask: async () => { throw Object.freeze(said('signed_out')); }, connect() {} } }).world.ask('move', {}), /Said so/);
  const stop = new AbortController(), never = net({ world: { ask: () => new Promise(() => {}), connect() {} } }).world.ask('move', {}, stop.signal); stop.abort(new Error('Long enough')); await assert.rejects(never, /Long enough/);
  await assert.rejects(net({ ask: () => { throw said('busy', 'Thrown, not refused'); } }).ask('bases'), /Thrown/);
});
test('a forecast is read as skies the engine can make', async () => {
  const at = '2026-06-06T09:00:00Z', skies = [['sun', 0, 0], ['moon', 0, 0], ['part', 0, 2], ['cloud', 0, 3], ['fog', 0, 45], ['rain', 1, 61], ['rain', 4, 63], ['snow', 1, 73], ['storm', 6, 95], ['something new', 0, 3]]; let where;
  const n = net({ weather: async (p) => { where = p; return { hours: skies.map(([sky, mm]) => ({ at, temp: 8, mm, wind: 20, dir: 270, sky })) }; } });
  assert.deepEqual((await n.weather(null)).hours, skies.map(([, mm, code]) => ({ t: Date.parse(at), temp: 8, rain: mm, wind: 20, dir: 270, code }))); assert.equal(where, undefined);
  await n.weather({ lat: 52, lon: 0 }); assert.deepEqual(where, { lat: 52, lon: 0 });
});
test('a kept route has all its hills: points are put in along a straight, at the heights they’re at', () => {
  const far = astra.coordsOf({ line: [[52, 0], [52, .02], [52.03, .02]], heights: [0, 40, 10, 30, 0] });
  assert.deepEqual([far[0], far.at(-1)], [[0, 52, 0], [.02, 52.03, 0]]); assert.ok(far.length >= 6 && far.length < 12); assert.ok(Math.max(...far.map((p) => p[2])) > 20); assert.ok(far.some(([lon, lat]) => lon === .02 && lat === 52), 'every corner’s kept');
  for (const p of far) assert.ok(p.every(Number.isFinite));
  assert.deepEqual(astra.coordsOf({ line: [[52, 0], [52.001, 0]], heights: null }), [[0, 52, null], [0, 52.001, null]]);
  const over = astra.coordsOf({ line: [[0, 179.99], [0, -179.99]], heights: [5, 5] }); assert.ok(over.every(([lon]) => Math.abs(lon) > 179.9), 'the short way over the date line');
  assert.deepEqual(astra.coordsOf({ line: [], heights: null }), []); assert.deepEqual(astra.coordsOf({ line: [[52, 0], [52, 0]], heights: [3, 3] }), [[0, 52, 3], [0, 52, 3]]);
  const long = astra.coordsOf({ line: [[50, 0], [52, 0]], heights: [0, 100] }); assert.ok(long.length > 400, 'and no gap’s wider than the engine takes'); 
});
test('a garage is kept whole, three builds and all, as core takes it, and with nothing of the rider’s body in it', () => {
  const build = { kit: [3, 5, 1, 6, 4, 2, 1, 0], style: { framePaint: '#216AEB', number: 250 }, parts: { ring: 46 }, psi: 50 }, all = setupSnapshot({ ...build, bike: 8.4, position: 'drops', weight: 72, heightCm: 179, ftp: 262, route: 'private', slots: [build, null, { ...build, style: { hair: 2, weight: 73 } }] });
  assert.ok(validSetup(all)); assert.deepEqual([all.bike, all.position, all.slots[1], all.slots[2].style], [8.4, 'drops', null, { hair: 2 }]); assert.doesNotMatch(JSON.stringify(all), /weight|height|ftp|route/); assert.ok(!('width' in all.parts), 'a width that wasn’t chosen isn’t made one that was'); assert.deepEqual(setupSnapshot(JSON.parse(JSON.stringify(all))), all); assert.ok(validSetup(setupSnapshot(build.kit)), 'and one from before there were builds');
});
test('a ride round the volcano is one line on its picture, over both bridges and either way', () => {
  for (const dir of [1, -1]) { const st = spawn('volcano', dir), replay = [], { length } = plan(st.name, dir); for (let m = 0; m < length; m += 10) { replay.push([m / 10, st.edge, st.s, dir, 10, m]); travel(st, 10); } const { route, paths } = riddenPath(replay); assert.deepEqual([paths.length, paths[0].length, route.length], [1, replay.length, 96]); }
});
