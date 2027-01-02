// What's over a ride in Astra, as the iPhone app is told it (../src/native/glass-paper.ts). `node --test` with WRITE=1 writes the made-up ones the app's gallery draws over a road of its own (ios/Fixtures/papers/paper-ride-glass*.json). Nobody in them is real.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Frame } from '@inflite/astra/rules/pair.js'; import type { PhoneSide } from '../src/screens/astra/phone-say.ts';
import { fixture } from './native-fit-made.ts'; import type { Paper } from '../src/native/paper.ts'; import type { Glass } from '../src/native/parts-astra.ts';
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
test('riding with somebody says so beside the road’s name, and alone it says nothing of it', () => {
  const with_ = (more: object) => rideGlass({ frame: F({ pack: { mode: 'friends', count: 2, wheels: [{ gap: 12, speed: 8.7 }, { gap: -30, speed: 8.1 }], ...more } }), roads: roads(), knobs: [] }).says; assert.equal(with_({}), 'Lap 1 of 2, 2 with you'); assert.equal(with_({ place: 3 }), 'Lap 1 of 2, 3rd of 3'); assert.equal(with_({ count: 0, wheels: [], left: 900 }), 'Lap 1 of 2');
});

/* ---- the made-up ones ---- */
const HILL = Array.from({ length: 41 }, (_, i) => Math.round((18 * Math.sin(i / 9) + 46 / (1 + Math.exp((20 - i) / 3)) + 3 * Math.sin(i / 2.3)) * 10) / 10);
const HEIGHTS = HILL.map((height, i) => ({ at: i * 25, height })), ROAD = HILL.map((h, i) => [0, i * 25, h] as [number, number, number]);
const way = (pick: number, name: string, hint: string, metres: number, climb: number, steepest: number) => ({ pick, name, angle: null, hint, metres, climb, steepest });
const THREE = { kind: 'turn' as const, key: 'k', distance: 240, pick: 0, open: true, ways: [way(0, 'Fell Hundred', 'Left', 2400, 120, 7), way(1, 'River loop', 'Straight', 5200, 2, 0), way(2, 'The long way round by the tarn', 'Right', 11800, 340, 9)] };
const made = (j: boolean, lap = true) => ({ roadName: () => 'Keswick hills', junction: () => j ? THREE : null, heights: () => HEIGHTS, lapOf: () => lap ? { lap: 1, laps: 2, left: 400 } : null }) as unknown as PhoneSide;
const FREE: Knob[] = [{ name: 'U-turn', of: 'more' }, { name: 'Brake', of: 'more' }, { name: 'Weather and sound', of: 'more' }], ERG: Knob[] = [{ name: 'Decrease Intensity', of: 'dial' }, { name: 'Increase Intensity', of: 'dial' }, { name: 'Release trainer control', of: 'dial' }, ...FREE];
const ON = F({ ahead: ROAD, seconds: 2892, metres: 21_640, speed: 7.89, grade: 4.2 }), CUE = { kind: 'work' as const, secs: 720, target: 225, step: 4, total: 8, unit: 'W' as const, scale: 100, left: 252, cad: [85, 95] as [number, number], next: { kind: 'rest' as const, secs: 240, target: 120 } };
const PACK = { mode: 'friends', count: 2, wheels: [{ gap: 12, speed: 8.1 }, { gap: -38, speed: 7.6 }] }, WHO = { title: 'Who’s on the road', lines: ['You’re 12 m behind Ada Lind'], riders: [{ id: 'ada', label: 'Ada Lind', says: '12 m ahead', end: '29.2 km/h', ink: '#e0763a' }, { id: 'you', label: 'You', says: '214 W', end: '28.4 km/h', you: true as const, ink: '#3f7fd6' }, { id: 'ben', label: 'Ben Nolan', says: '38 m behind', end: '27.4 km/h', ink: '#4aa86b' }], acts: [{ id: 'do:Ride together', label: 'Ride together', on: true as const }, { id: 'do:Wave', label: 'Wave' }] };
const MADE: Record<string, Glass> = {
  'ride-glass': rideGlass({ frame: ON, roads: made(false), ftp: 240, knobs: FREE, volume: 50 }),
  'ride-glass-session': rideGlass({ frame: { ...ON, cue: CUE }, roads: made(false, false), ftp: 240, knobs: ERG, volume: 50 }),
  'ride-glass-ways': rideGlass({ frame: ON, roads: made(true), ftp: 240, knobs: FREE }),
  'ride-glass-full': rideGlass({ frame: { ...ON, seconds: 11_892, metres: 102_640, pwr: 1214, hr: 188, cue: CUE, pack: PACK }, roads: made(true), ftp: 240, knobs: ERG, told: 'Your best up Fell Hundred, by 12 seconds', riders: 'Riders' }),
  'ride-glass-more': rideGlass({ frame: { ...ON, cue: CUE, pack: PACK }, roads: made(false, false), ftp: 240, knobs: ERG, riders: 'Riders', volume: 50 }),
  'ride-glass-with': rideGlass({ frame: { ...ON, pack: PACK }, roads: made(false, false), ftp: 240, knobs: FREE, riders: 'Riders' }),
  'ride-glass-who': rideGlass({ frame: { ...ON, pack: PACK }, roads: made(false, false), ftp: 240, knobs: FREE, riders: 'Riders', who: WHO }),
  'ride-glass-joining': rideGlass({ frame: ON, roads: made(false), ftp: 240, knobs: FREE, joins: { left: '4', who: 'Joining Ben Nolan' } }),
  'ride-glass-lost': rideGlass({ frame: (({ pwr: _, cad: __, ...f }) => f)(ON) as Frame, roads: made(false), ftp: 240, knobs: FREE, told: 'Trainer dropped, riding on. Joining it again' }),
  'ride-glass-look': lookGlass({ is: 'look', place: 'Keswick hills', says: '9.4 km, 120 m', slide: { value: 9400, to: 38_000, said: '9.4 km along' }, plays: { name: 'Pause preview', on: true }, knobs: [], choose: [] }),
};
test('the made-up ones are what’s said', () => {
  for (const [name, glass] of Object.entries(MADE)) {
    assert.ok(glass.acts.some((a) => a.id === (glass.is === 'ride' ? 'pause' : 'done')), name);
    // (a paper as well, as all of those are: what’s over the ride is beside it, and nothing but the gallery reads that)
    fixture(name, { at: '/astra/ride', title: glass.place, look: 'plain', parts: [{ id: 'world', k: 'world', title: glass.place }], glass } as unknown as Paper);
  }
});
