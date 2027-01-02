// What's over a ride in Astra, as the iPhone app is told it (../src/native/glass-paper.ts).
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Frame } from '@inflite/astra/rules/pair.js'; import type { PhoneSide } from '../src/screens/astra/phone-say.ts';
import { knobOf, lookGlass, rideGlass, whoCalled, type Knob } from '../src/native/glass-paper.ts';

const F = (more: Partial<Frame> = {}) => ({ edge: 3, dir: 1, pick: 0, seconds: 754, metres: 6200, speed: 8.72, climb: 84, remaining: 240, grade: 4.2, turns: true, social: false, sim: false, ahead: [[0, 0, 10], [0, 25, 12], [0, 50, 15]], pwr: 214, hr: 142, cad: 88, ...more }) as Frame;
const WAYS = { kind: 'turn' as const, key: 'k', distance: 240, pick: 0, open: true, ways: [{ pick: 0, name: 'Fell Hundred', angle: -40, hint: 'Left', metres: 2400, climb: 120, steepest: 7 }, { pick: 1, name: 'River loop', angle: 0, hint: 'Straight', metres: 5200, climb: 2, steepest: 0 }] };
const roads = (open = true) => ({ roadName: () => 'Keswick hills', junction: () => ({ ...WAYS, open }), heights: () => [{ at: 0, height: 10 }, { at: 25, height: 12 }, { at: 50, height: 15 }], lapOf: () => ({ lap: 1, laps: 2, left: 400 }) }) as unknown as PhoneSide;
const K: Knob[] = [{ name: 'Decrease Intensity', of: 'dial' }, { name: 'Increase Intensity', of: 'dial' }, { name: 'Release trainer control', of: 'dial' }, { name: 'U-turn', of: 'more' }, { name: 'Brake', of: 'more', on: true }, { name: 'Move left', of: 'more', off: true }];

test('a ride has its figures, the road ahead, the ways on and always a way to stop it', () => {
  const g = rideGlass({ frame: F(), roads: roads(), ftp: 240, knobs: K, told: 'Trainer joined' }); assert.equal(g.place, 'Keswick hills'); assert.equal(g.says, 'Lap 1 of 2'); assert.equal(g.main?.value, '214'); assert.ok(g.main?.zone); assert.deepEqual(g.figs.map((f) => f.id), ['speed', 'heart', 'cadence', 'time', 'far', 'slope']); assert.equal(g.told, 'Trainer joined');
  assert.deepEqual(g.ways?.items.map((w) => [w.label, w.turn, !!w.on]), [['Fell Hundred', 'left', true], ['River loop', 'up', false]]); assert.equal(g.ahead?.points.length, 3); assert.deepEqual(g.acts.map((a) => a.id), ['lap', 'pause']);
  assert.equal(g.dial?.less.id, 'do:Decrease Intensity'); assert.deepEqual(g.more.map((a) => a.label), ['Map', 'Let the trainer go', 'Turn round', 'Brake', 'Move left', 'Show Astra’s own controls']); assert.equal(g.more[3]!.on, true); assert.equal(g.more[4]!.off, true); assert.equal(knobOf(g.more[2]!.id), 'U-turn'); assert.equal(knobOf('pause'), null);
});
test('what isn’t known isn’t there, and a way that can’t be chosen isn’t offered', () => {
  const g = rideGlass({ frame: F({ hr: undefined, cad: undefined, pwr: undefined } as never), roads: roads(false), knobs: [] }); assert.deepEqual(g.figs.map((f) => f.id), ['speed', 'time', 'far', 'slope']); assert.equal(g.main?.zone, undefined); assert.equal(g.main?.said, 'No power'); assert.equal(g.ways, undefined); assert.equal(g.dial, undefined); assert.equal(g.step, undefined);
  const bare = rideGlass({ frame: F(), roads: null, knobs: [] }); assert.equal(bare.place, 'Your ride'); assert.equal(bare.ahead, undefined); assert.ok(bare.acts.some((a) => a.id === 'pause'));
});
test('with the map open there’s a way to shut it, and to stop', () => { const g = rideGlass({ frame: F(), roads: roads(), knobs: K, map: true }); assert.deepEqual(g.acts.map((a) => a.id), ['map', 'pause']); assert.equal(g.ways, undefined); assert.ok(!g.more.some((a) => a.id === 'map')); });
test('with no 3D it’s all still there over the map, and there’s no map to shut', () => { const g = rideGlass({ frame: F(), roads: roads(), knobs: K, map: 'all' }); assert.deepEqual(g.acts.map((a) => a.id), ['lap', 'pause']); assert.equal(g.figs.length, 6); assert.ok(!g.more.some((a) => a.id === 'map')); });
test('who’s on the road is asked for by one button, and is only there while it’s open', () => {
  const g = rideGlass({ frame: F(), roads: roads(), knobs: K, riders: 'Riders' }); assert.deepEqual(g.more.find((a) => a.id === 'who')?.label, 'Who’s on the road'); assert.equal(g.who, undefined); assert.equal(whoCalled('Race controls'), 'The race'); assert.ok(!rideGlass({ frame: F(), roads: roads(), knobs: K }).more.some((a) => a.id === 'who'));
  const who = { title: 'Who’s on the road', lines: ['12 m behind'], riders: [{ id: 'a', label: 'Ada Lind', says: '12 m ahead', end: '31.2 km/h' }], acts: [] }; assert.deepEqual(rideGlass({ frame: F(), roads: roads(), knobs: [], who }).who, who);
});
test('joining a friend on the way is said over the road, and can be stopped as well as the ride', () => {
  const g = rideGlass({ frame: F(), roads: roads(), knobs: K, told: 'Trainer joined', joins: { left: '4', who: 'Rejoining Ben Nolan' } }); assert.equal(g.told, 'Rejoining Ben Nolan in 4'); assert.deepEqual(g.acts.map((a) => a.id), ['stop', 'pause']); assert.equal(g.ways, undefined); assert.equal(rideGlass({ frame: F(), roads: null, knobs: [], joins: { left: '', who: 'x' } }).told, 'Finding where they are');
});
test('made-up watts are the number they’re set at, and how loud it is can be changed', () => {
  const g = rideGlass({ frame: F(), roads: null, knobs: [{ name: 'Decrease Sim watts', of: 'dial' }, { name: 'Increase Sim watts', of: 'dial' }], watts: '180', volume: 60 }); assert.equal(g.dial?.value, '180 W'); assert.deepEqual(g.choose?.[0]?.items.map((i) => i.label), ['Off', '25%', '50%', '60%', '75%', '100%']); assert.equal(g.choose?.[0]?.on, '60'); assert.equal(rideGlass({ frame: F(), roads: null, knobs: [], volume: -40 }).choose?.[0]?.on, '0');
});
test('a road looked along, and a ride seen again', () => {
  const g = lookGlass({ is: 'look', place: 'Keswick hills', says: '2.4 km, 120 m', slide: { value: 200, to: 38000, said: '200 m' }, plays: { name: 'Pause preview', on: true }, knobs: [], choose: [] }); assert.deepEqual(g.acts.map((a) => [a.id, a.label]), [['do:Pause preview', 'Pause'], ['done', 'Done']]); assert.equal(g.slide?.to, 38000); assert.equal(g.choose, undefined);
  const w = lookGlass({ is: 'watch', place: 'Your ride', plays: { name: 'Play replay', on: false }, knobs: [{ name: 'Save video', of: 'more' }], choose: [{ label: 'Spectator camera', on: 'chase', items: [{ id: 'chase', label: 'Chase' }] }] }); assert.equal(w.acts[0]!.label, 'Play'); assert.equal(w.choose?.[0]?.id, 'pick:0'); assert.equal(w.more.length, 1); const live = lookGlass({ is: 'watch', place: 'Ben Nolan, River loop', knobs: [{ name: 'Go live', of: 'more' }], told: 'Seen again', choose: [{ id: 'who', label: 'Who to follow', on: 'a', items: [{ id: 'a', label: 'Ben Nolan' }, { id: 'b', label: 'Ada Lind' }] }] }); assert.equal(live.choose?.[0]?.id, 'who'); assert.equal(live.told, 'Seen again'); assert.equal(live.more[0]!.label, 'Back to now');
});
