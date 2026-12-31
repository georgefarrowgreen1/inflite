// What Astra's drawing goes by on an iPhone: how warm the app says it is, and the size that's kept for Speed's Copy.
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { drawnSays, drew, forgetDrawn, hearHeat, heatNow } from '../src/screens/astra/drawn.ts'; import type { FromApp } from '../src/native.ts';

const from = new EventTarget(), say = (detail: unknown) => { from.dispatchEvent(Object.assign(new Event('inflite:native'), { detail })); };
beforeEach(forgetDrawn);
test('what the app says of the heat is known at once, and only while Astra’s open', () => {
  say({ t: 'heat', level: 1, low: false } satisfies FromApp); assert.equal(heatNow(), null, 'nobody’s listening'); const off = hearHeat(from); assert.equal(heatNow(), null);
  say({ t: 'heat', level: 2, low: false } satisfies FromApp); assert.deepEqual(heatNow(), { level: 2, low: false }); say({ t: 'heat', level: 0, low: true } satisfies FromApp); assert.deepEqual(heatNow(), { level: 0, low: true });
  off(); assert.equal(heatNow(), null, 'the next time begins without it'); say({ t: 'heat', level: 3, low: false }); assert.equal(heatNow(), null);
});
test('one that isn’t right, or is about something else, changes nothing', () => {
  const off = hearHeat(from); say({ t: 'heat', level: 1, low: false }); for (const d of [null, undefined, 'heat', {}, { t: 'tv', here: true, on: true }, { t: 'heat' }, { t: 'heat', level: 4, low: false }, { t: 'heat', level: 1.5, low: false }, { t: 'heat', level: '2', low: false }, { t: 'heat', level: NaN, low: false }, { t: 'heat', level: 2 }, { t: 'heat', level: 2, low: 1 }]) say(d);
  assert.deepEqual(heatNow(), { level: 1, low: false }); off();
});
test('every example the app’s tested against is heard', () => {
  const said = (JSON.parse(readFileSync(new URL('../../ios/Fixtures/bridge.json', import.meta.url), 'utf8')) as { events: { detail?: { t: string } }[] }).events.map((e) => e.detail ?? e).filter((d) => (d as { t?: string }).t === 'heat'); assert.ok(said.length >= 2);
  for (const d of said) { const off = hearHeat(from); say(d); assert.equal(heatNow()?.level, (d as { level?: number }).level); off(); }
});
test('Speed’s Copy has a line for each way Astra’s been shown, the last size it was drawn at there, and nothing before it’s been open', () => {
  assert.equal(drawnSays(), undefined); drew({ canvas: [2868, 1320], world: [1911, 879] }); drew({ canvas: [1920, 1080], world: [1728, 972] }); drew({ canvas: [1920, 1080], world: [1920, 1080] });
  assert.equal(drawnSays(), 'Astra: canvas 2868 x 1320, world 1911 x 879\nAstra: canvas 1920 x 1080, world 1920 x 1080\nAstra’s heat: 0 at most');
  const off = hearHeat(from); say({ t: 'heat', level: 2, low: true }); say({ t: 'heat', level: 0, low: false }); off(); assert.match(drawnSays()!, /Astra’s heat: 2 at most, saving power$/);
  for (let i = 0; i < 40; i++) drew({ canvas: [3840, 2000 + i], world: [2560, 1440] }); assert.ok(drawnSays()!.length < 2000, 'the app takes no more'); assert.equal(drawnSays()!.split('\n').length, 7);
});
