// Astra as the iPhone app has it: the controls it draws while the ride's on the TV and what's pressed on them, its front page, when the ride goes to the TV and back, and
// which trainer it joins by itself. The two papers here are the app's own examples (ios/Fixtures/papers): `node --test` with WRITE=1 writes them.
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync, writeFileSync } from 'node:fs'; import { signal } from '@preact/signals';
import type { Frame } from '@inflite/astra/rules/pair.js'; import type { Handle } from '@inflite/astra';
import { asHeard, frontPaper, hearing, kitParts, ridePaper, wayAsked, wayId, type Front, type RideNow } from '../src/native/astra-paper.ts'; import type { Paper } from '../src/native/paper.ts';
import { followTv, going, shared, sharing, wanted, type Phase } from '../src/screens/astra/going.ts'; import { joinedOf, joins, storeWith } from '../src/screens/astra/joined.ts'; import { memoryAstra, mineOf } from '../src/screens/astra/db.ts'; import type { Junction } from '../src/screens/astra/phone-say.ts'; import { METRIC, units } from '../src/parts/words.ts';

const F = (more: Partial<Frame> = {}): Frame => ({ edge: 3, dir: 1, pick: 0, seconds: 754, metres: 6120, speed: 8.4, climb: 84, remaining: 130, grade: 3.7, turns: true, social: false, sim: false, pwr: 211, hr: 148, cad: 88, ahead: Array.from({ length: 41 }, (_, i) => [0, i * 25, Math.round(180 * Math.sin(i / 22)) / 10] as [number, number, number]), ...more });
const J: Junction = { kind: 'turn', key: 'turn/3/1', distance: 130, pick: 0, open: true, ways: [{ pick: 0, name: 'Kestrel Pass', angle: -60, hint: 'Left', metres: 6200, climb: 410, steepest: 9 }, { pick: 1, name: 'Mirror Lake', angle: 55, hint: 'Right', metres: 4800, climb: 2, steepest: 1 }] };
const roads = (j: Junction | null = J): NonNullable<RideNow['roads']> => ({ roadName: () => 'Coast road', junction: () => j, heights: (f) => f.ahead.map((p, i) => ({ at: i * 25, height: p[2] })), lapOf: () => null });
const part = (p: { parts: Paper['parts'] } | null, id: string) => p!.parts.find((x) => x.id === id) as any, acts = (p: { parts: Paper['parts'] } | null) => part(p, 'does').acts.map((a: { id: string }) => a.id);
/** As their legs have gone, a beat at a time. */
const TRACED = Array.from({ length: 60 }, (_, i) => Math.round(214 + 16 * Math.sin(i / 5) + 7 * Math.sin(i * 1.9)));
const FRONT: Front = {
  door: { title: 'Mirror Lake', says: '21.8 km, flat', acts: [{ id: 'choose', label: 'Choose a route', href: '/astra/ride' }, { id: 'ride', label: 'Ride', kind: 'go', href: '/astra/ride?quick=yes' }] }, notes: [null, false], shell: [],
  kit: { theirs: { trainer: { id: 'a', name: 'Kestrel 5' }, heart: { id: 'b', name: 'Strap 12' } }, now: { found: [{ id: 'a', name: 'Kestrel 5', state: 'found', steers: true }], heart: 61.6 }, tv: { here: true, wanted: true } },
  riding: [{ id: 'rider:acc_tom', title: 'Tom Example', detail: 'On Kestrel Pass', face: { id: 'acc_tom', name: 'Tom Example' }, acts: [{ id: 'join:acc_tom', label: 'Join', href: '/astra/ride?join=acc_tom' }] }], roads: { title: 'Favourites', rows: [{ id: 'road:lake:1', title: 'Mirror Lake', detail: '21.8 km, 12 m up', glyph: 'route', href: '/astra/ride?route=lake&dir=1' }] },
  coming: [{ id: 'event:evt_1', title: 'Sunday race', detail: 'Mirror Lake, 6 riders', end: 'Sun 10:00', glyph: 'flag', href: '/astra/event/evt_1' }], year: { figures: [{ label: 'distance this year', value: '412 km' }, { label: 'climbed', value: '3,180 m' }, { label: 'rides', value: '14' }], tours: [] }, rides: [{ id: 'ride:act_1', title: 'Mirror Lake', detail: 'Tuesday, 45 min, 21.8 km', glyph: 'bike', href: '/fitness/activities/act_1' }],
};
beforeEach(() => { units.value = METRIC; wanted.value = true; });

test('the app’s two examples are what’s said', () => {
  for (const [name, at, p] of [['astra', '/astra', frontPaper(FRONT)], ['astra-ride', '/astra/ride', ridePaper({ phase: 'recording', frame: F(), roads: roads(), whole: true, ftp: 215, trace: TRACED })]] as const) {
    const file = new URL(`../../ios/Fixtures/papers/paper-${name}.json`, import.meta.url), text = `${JSON.stringify({ at, ...p }, null, 1)}\n`; if (process.env.WRITE) writeFileSync(file, text); assert.equal(readFileSync(file, 'utf8'), text, name);
    const all = p!.parts.flatMap((x) => x.k === 'acts' ? x.acts : x.k === 'list' ? x.rows.flatMap((r) => r.acts ?? []) : []); assert.ok(all.filter((a) => a.kind === 'go').length <= 1); assert.equal(new Set(p!.parts.map((x) => x.id)).size, p!.parts.length); assert.ok(!('scene' in p!), 'Astra has worlds of its own');
  }
});
test('on the TV, the phone has the figures, the roads and what stops it', () => {
  const p = ridePaper({ phase: 'recording', frame: F(), roads: roads() }); assert.deepEqual(part(p, 'now').items.map((x: any) => [x.value, x.detail]), [['211', 'watts'], ['30.2', 'km/h'], ['148', 'heart rate'], ['3.7%', 'slope']]); assert.equal(p!.says, 'Coast road');
  assert.equal(part(p, 'roads').title, 'Next junction in 130 m'); assert.deepEqual(part(p, 'roads').rows.map((r: any) => [r.title, r.glyph, r.chosen]), [['Kestrel Pass', 'left', true], ['Mirror Lake', 'right', undefined]]); assert.deepEqual(acts(p), ['pause', 'lap']);
  const b = ridePaper({ phase: 'recording', frame: F({ hr: undefined }), roads: null }); assert.equal(part(b, 'now').items[2].value, '–'); assert.equal(part(b, 'roads'), undefined);
  const far = ridePaper({ phase: 'recording', frame: F(), roads: roads({ ...J, kind: 'earth', open: false, distance: 900 }) }); assert.equal(part(far, 'roads'), undefined); assert.equal(part(far, 'next').text, 'Junction in 900 m');
});
test('paused, it can go on or be finished; before and after it, there’s nothing to be the controls of', () => {
  const p = ridePaper({ phase: 'paused', frame: F(), roads: roads() }); assert.deepEqual(acts(p), ['finish', 'resume']); assert.equal(p!.says, 'Paused'); assert.equal(part(p, 'roads'), undefined); assert.equal(part(p, 'now').items[0].value, '211'); assert.deepEqual(acts(ridePaper({ phase: 'paused', frame: null, roads: null })), ['finish', 'resume']);
  assert.equal(ridePaper({ phase: 'countdown', frame: null, roads: null })!.waiting, true); for (const phase of ['setup', 'finished'] as const) assert.equal(ridePaper({ phase, frame: F(), roads: roads() }), null);
});
test('in the new app how hard it is is said, and one hold finishes it, paused or not', () => {
  const p = ridePaper({ phase: 'recording', frame: F(), roads: roads(), whole: true, ftp: 215, trace: TRACED }), z = part(p, 'zone').items[0]; assert.deepEqual([z.zone, z.label], [4, 'Threshold']); assert.equal(part(p, 'trace').points.length, 44); assert.deepEqual(part(p, 'trace').points, TRACED.slice(-44)); assert.deepEqual(acts(p), ['lap', 'finish', 'pause']); assert.equal(part(p, 'does').acts[1].sure.label, 'Finish');
  // (with no FTP nobody knows how hard it is, and with nothing read there's nothing to draw)
  const bare = ridePaper({ phase: 'recording', frame: F({ pwr: undefined }), roads: null, whole: true, trace: [null, null, 200] }); assert.equal(part(bare, 'zone'), undefined); assert.equal(part(bare, 'trace'), undefined); assert.equal(part(ridePaper({ phase: 'recording', frame: F(), roads: null, whole: true, ftp: 215, trace: [null, null] }), 'zone'), undefined);
  assert.deepEqual(acts(ridePaper({ phase: 'paused', frame: F(), roads: roads(), whole: true, ftp: 215, trace: TRACED })), ['finish', 'resume']); const from = (count?: number) => ridePaper({ phase: 'countdown', frame: null, roads: null, whole: true, ...(count ? { count } : {}) }); assert.equal(part(from(3), 'count').text, '3'); assert.equal(from(5)!.waiting, true); assert.equal(part(from(5), 'count'), undefined); assert.equal(from(1)!.waiting, false);
});
test('a road that’s pressed shows at once, and one for a junction that’s gone does nothing', () => {
  const id = wayId(J, 1), p = ridePaper({ phase: 'recording', frame: F(), roads: roads(), asked: id }); assert.deepEqual(part(p, 'roads').rows.map((r: any) => !!r.chosen), [false, true]); assert.deepEqual(wayAsked(id, F(), J), { command: { kind: 'turn', edge: 3, dir: 1, pick: 1 }, said: 'Right onto Mirror Lake. That’s set.' });
  assert.equal(wayAsked(id, F(), { ...J, key: 'turn/4/1' }), null); assert.equal(wayAsked(id, F(), null), null); assert.equal(wayAsked(id, F(), { ...J, open: false }), null);
  assert.deepEqual(wayAsked('road:e:1', F({ earth: { id: 7, pick: 0, distance: 90, options: [] } }), { ...J, kind: 'earth', key: 'e' })?.command, { kind: 'earth', junction: 7, dir: 1, pick: 1 });
});
test('what they ride with says how it is, and what’s near while they choose', () => {
  const rows = (k: Partial<NonNullable<Front['kit']>>) => part({ parts: kitParts({ ...FRONT.kit!, ...k }) }, 'kit').rows; assert.deepEqual(rows({}).map((r: any) => [r.detail, r.end]), [['Kestrel 5. Ready. It feels the hills', undefined], ['Strap 12', '62'], ['This iPhone has the controls.', undefined]]);
  const none = rows({ theirs: {}, now: null, tv: { here: false, wanted: true } }); assert.equal(none[0].acts[0].label, 'Choose'); assert.equal(none[0].left, undefined); assert.equal(none[2].turn, undefined);
  const near = part({ parts: kitParts({ ...FRONT.kit!, looking: { role: 'trainer', found: [{ id: 'a', name: 'Kestrel 5', state: 'found' }, { id: 'c', name: 'Heron', state: 'found' }] }, busy: 'c' }) }, 'near'); assert.deepEqual(near.rows.map((r: any) => [r.id, r.detail, r.chosen]), [['near:a', 'Near you', true], ['near:c', 'Connecting', undefined], ['near:looking', 'Turn it on, and shut any other app that’s using it.', undefined]]);
  assert.equal(part({ parts: kitParts({ ...FRONT.kit!, looking: { role: 'heart', found: [], error: 'Bluetooth is off.' } }) }, 'near').rows.at(-1).acts[0].id, 'look:again');
});

function telly(o: { here?: boolean; fails?: boolean } = {}) {
  const tv = signal({ here: o.here ?? true, on: false }), asked: boolean[] = [], t = { tv, asked, phase: 'setup' as Phase, can: true, fails: !!o.fails, look: () => {}, off: () => {}, async beat(n = 1) { for (let i = 0; i < n; i++) { t.look(); await new Promise((r) => setTimeout(r, 1)); } } };
  t.off = followTv({ tv, can: () => t.can, every: (f) => { t.look = f; return () => { t.look = () => {}; }; }, ask: async (_, { on }) => { asked.push(on); if (on && t.fails) throw new Error('off'); return { here: tv.peek().here, on: on && tv.peek().here }; } }, { phase: () => t.phase, resume: () => true, finish: () => true } as unknown as Handle); return t;
}
test('the ride’s on the TV from its countdown until it’s finished, paused or not, and is set up and saved in their hand', async () => {
  const t = telly(); await t.beat(2); assert.equal(t.tv.value.on, false); t.phase = 'countdown'; await t.beat(2); assert.equal(t.tv.value.on, true); assert.equal(going.value!.phase.value, 'countdown'); for (const p of ['recording', 'paused'] as const) { t.phase = p; await t.beat(2); assert.equal(t.tv.value.on, true, p); }
  t.phase = 'finished'; await t.beat(2); assert.equal(t.tv.value.on, false); t.phase = 'recording'; await t.beat(2); t.off(); await t.beat(); assert.equal(t.asked.at(-1), false); assert.equal(t.tv.value.on, false); assert.equal(going.value, null);
});
test('it isn’t put there against their wish, or where the app wouldn’t have the controls', async () => {
  const t = telly(); t.phase = 'recording'; t.can = false; await t.beat(2); assert.ok(!t.asked.includes(true)); t.can = true; await t.beat(2); assert.equal(t.tv.value.on, true); wanted.value = false; await t.beat(2); assert.equal(t.tv.value.on, false);
  t.tv.value = { here: false, on: false }; await t.beat(2); assert.equal(wanted.value, true, 'another screen is another question'); t.tv.value = { here: true, on: false }; await t.beat(2); assert.equal(t.tv.value.on, true);
  t.tv.value = { here: true, on: false }; await t.beat(3); assert.equal(t.tv.value.on, false, 'taken back on the phone, it stays there'); assert.equal(wanted.value, false); t.off();
});
test('a screen that won’t have it isn’t asked over and over', async () => { const t = telly({ fails: true }); t.phase = 'recording'; await t.beat(20); assert.equal(t.asked.filter(Boolean).length, 1); t.off(); });
test('the ride’s own end of a second screen is had here too, for as long as it’s ridden', () => {
  const said: string[] = [], stop = sharing((read, receive) => { said.push('on'); assert.equal(receive({ kind: 'lap' }), true); return () => { said.push('off'); }; })(() => F(), () => true, () => {}); assert.equal((shared.value!.read() as Frame).pwr, 211); stop(); assert.equal(shared.value, null); assert.deepEqual(said, ['on', 'off']);
});

test('Astra joins by itself what the app knows, until they say not to; and what’s forgotten there is forgotten in the app', async () => {
  const mine = await mineOf(memoryAstra(), 'acc_ada'), all = new Map<string, unknown>(), k = JSON.stringify, dropped: string[] = [], key = ['sensors', 'acc_ada'] as const;
  const s = storeWith({ get: async (n) => all.get(k(n)), put: async (n, v) => { all.set(k(n), v); if (n[0] === 'sensors') await mine.change([], () => [[['sensors'], v]]); }, del: async (n) => { all.delete(k(n)); } }, mine, async (role, id) => { dropped.push(`${role} ${id}`); await joins(mine, role, undefined); });
  assert.deepEqual(await s.get(key), {}); await joins(mine, 'trainer', { id: 'a', name: 'Kestrel 5' }); await joins(mine, 'heart', { id: 'b', name: 'Strap 12' }); assert.deepEqual(await s.get(key), { trainer: 'a', heart: 'b' });
  await s.put(key, { trainer: 'a' }); assert.deepEqual(dropped, ['heart b']); assert.deepEqual(await joinedOf(mine), { trainer: { id: 'a', name: 'Kestrel 5' } }); await s.del(key); assert.equal(await s.get(key), null); assert.deepEqual(await joinedOf(mine), { trainer: { id: 'a', name: 'Kestrel 5' } }, 'only not by itself');
  await s.put(['garage', 'acc_ada'], 1); assert.equal(await s.get(['garage', 'acc_ada']), 1);
});
test('a trainer that was heard is ready still once the app’s stopped looking, and isn’t once it’s dropped or a fresh look hears nothing', () => {
  const at = (state: 'found' | 'on' | 'away') => ({ found: [{ id: 'a', name: 'Kestrel 5', state, steers: true }] }), said = (now: any, h: any) => part({ parts: kitParts({ ...FRONT.kit!, now: asHeard(now, h) }) }, 'kit').rows[0].detail, run = (...all: ('found' | 'on' | 'away')[]) => all.reduce((h: any, s) => hearing(h, at(s), 'a'), null);
  assert.equal(said(at('away'), run('found', 'away')), 'Kestrel 5. Ready. It feels the hills'); assert.equal(said(at('on'), run('found', 'on')), 'Kestrel 5. Connected. It feels the hills'); for (const h of [null, run('away'), run('found', 'on', 'away')]) assert.equal(said(at('away'), h), 'Kestrel 5. Not heard just now');
  assert.equal(hearing(run('found'), at('away'), 'b'), null, 'another’s is another’s'); assert.equal(hearing(run('found'), null, undefined), null); assert.equal(asHeard(null, { id: 'a', on: false }), null);
});
test('what’s asked about first is pressed whole, by its act and not only its name, so that the app never does it again by itself (`Untold`)', () => {
  const all = new URL('../../ios/Native/', import.meta.url), views = readdirSync(all, { recursive: true, encoding: 'utf8' }).filter((x) => x.endsWith('.swift')).flatMap((x) => readFileSync(new URL(x, all), 'utf8').split(/^(?=(?:private |final )*(?:struct|class|extension|enum) )/m).map((text) => ({ x, text })));
  assert.ok(views.some(({ text }) => /act\.sure\?\.label[\s\S]*native\.press\(act\)/.test(text))); for (const { x, text } of views) for (const [said, act] of text.matchAll(/\.press\((\w+)\.id\b/g)) assert.ok(!text.includes(`${act}.sure`), `${x}: ${said}…`);
});
