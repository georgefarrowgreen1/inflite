// Weather by itself on a phone that has InFlite as well: rain is told of once, by Weather; and nothing but the weather comes to it.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { AnswerOf, NoticeKind } from '@inflite/contract';
import { tell } from '../src/notices.ts'; import type { Note } from '../src/types.ts'; import { browser, world } from './stand.ts';
const hush = async (go: () => Promise<unknown>) => { const real = console.error; console.error = () => {}; try { await go(); } finally { console.error = real; } };
const NOON = '2026-12-21T12:00:00Z', MIN = 60e3, HOUR = 60 * MIN;
/** Ada, with these devices. `says`: what the browser's own service answers for each; 201 unless it's here. */
async function ready(devices: { as: string; name: string; only?: 'weather' }[], chose: Partial<AnswerOf<'identity.reach'>> = {}, when = NOON) {
  const o = { riding: null as string | null }, w = await world({ at: when, identity: { 'identity.reach': () => ({ name: 'Ada', email: null, owner: null, zone: 'Europe/London', quiet: null, off: [], ride: null, ...chose }) }, core: { 'day.riding': () => ({ until: o.riding }) } }), says: Record<string, number> = {}, got: string[] = [], subs: Record<string, Awaited<ReturnType<typeof browser>>> = {};
  for (const d of devices) { const b = subs[d.as] = await browser(`https://updates.push.services.mozilla.com/wpush/v2/${d.as}`); await w.t.ok(w.ada, 'push.on', { body: { ...b.sub, device: d.name, ...d.only && { only: d.only } } }); await w.pass(1000); }
  w.web.answer = async (u, i) => { const as = String(u).split('/').at(-1)!, n = await subs[as]!.read(i.body as Uint8Array<ArrayBuffer>); got.push(`${as}: ${n.title}`); return new Response('', { status: says[as] ?? 201, ...says[as] === 429 && { headers: { 'retry-after': '60' } } }); };
  return { w, o, says, got: () => got.splice(0).sort(), say: async (title: string, kind: NoticeKind = 'weather', more: Partial<Note> = {}) => { await tell(w.env, w.deps, 'acc_ada', { title, url: '/weather', ...more }, { kind, urgent: more.urgent, until: more.until }); await hush(() => w.pass(1000)); }, list: () => w.t.ok(w.ada, 'push.list') };
}
const BOTH = [{ as: 'app', name: 'iPhone, Safari' }, { as: 'wx', name: 'iPhone, Safari', only: 'weather' as const }];

test('with both on a phone, rain comes from Weather and everything else from InFlite', async () => {
  const x = await ready(BOTH); await x.say('Rain at 13:00'); assert.deepEqual(x.got(), ['wx: Rain at 13:00']); for (const kind of ['chat', 'mail', 'reminder', 'account', 'morning'] as const) { await x.say(kind, kind); assert.deepEqual(x.got(), [`app: ${kind}`]); }
  assert.deepEqual((await x.list()).devices.map((d) => [d.name, d.only]), [['iPhone, Safari', undefined], ['iPhone, Safari', 'weather']]);
});
test('their other devices are told by InFlite as they were', async () => { const x = await ready([...BOTH, { as: 'mac', name: 'Mac, Safari' }]); await x.say('Rain'); assert.deepEqual(x.got(), ['mac: Rain', 'wx: Rain']); });
test('two phones alike and Weather on one of them: both of InFlite’s are told, as nobody can say which it is', async () => { const x = await ready([...BOTH, { as: 'other', name: 'iPhone, Safari' }]); await x.say('Rain'); assert.deepEqual(x.got(), ['app: Rain', 'other: Rain', 'wx: Rain']); });
test('Weather on one phone and only InFlite on another of the same name: it’s said that one leaves the weather to it, and it can be told too', async () => {
  const x = await ready([{ as: 'work', name: 'iPhone, Safari' }, { as: 'wx', name: 'iPhone, Safari', only: 'weather' }, { as: 'mac', name: 'Mac, Safari' }]), list = async () => (await x.list()).devices.map((d) => [d.name, d.only ?? d.weather]); await x.say('Rain'); assert.deepEqual(x.got(), ['mac: Rain', 'wx: Rain']);
  assert.deepEqual(await list(), [['iPhone, Safari', 'left'], ['iPhone, Safari', 'weather'], ['Mac, Safari', undefined]]); const id = (await x.list()).devices[0]!.id; await assert.rejects(x.w.t.ok(x.w.tom, 'push.also', { body: { id, also: true } }), /not_found/); await x.w.t.ok(x.w.ada, 'push.also', { body: { id, also: true } });
  assert.deepEqual((await list())[0], ['iPhone, Safari', 'also']); await x.say('Rain'); assert.deepEqual(x.got(), ['mac: Rain', 'work: Rain', 'wx: Rain']);
  // (an app says it's here each time it opens, and that isn't changing their mind)
  const b = await browser('https://updates.push.services.mozilla.com/wpush/v2/work'); await x.w.t.ok(x.w.ada, 'push.on', { body: { ...b.sub, device: 'iPhone, Safari' } }); assert.equal((await list()).filter(([, how]) => how === 'also').length, 1);
  await x.w.t.ok(x.w.ada, 'push.also', { body: { id, also: false } }); await x.say('Rain'); assert.deepEqual(x.got(), ['mac: Rain', 'wx: Rain']);
});
test('of two of InFlite’s on phones alike, saying which one is another phone leaves the other to Weather', async () => {
  const x = await ready([...BOTH, { as: 'other', name: 'iPhone, Safari' }]), at = (await x.list()).devices.filter((d) => !d.only); assert.deepEqual(at.map((d) => d.weather), [undefined, undefined]); await x.w.t.ok(x.w.ada, 'push.also', { body: { id: at[1]!.id, also: true } }); await x.say('Rain'); assert.deepEqual(x.got(), ['other: Rain', 'wx: Rain']);
});
test('Weather’s can’t be reached: InFlite’s is, and it’s said to have stopped, as Weather’s', async () => {
  const x = await ready(BOTH); x.says.wx = 410; await x.say('Rain'); assert.deepEqual(x.got(), ['app: Rain', 'wx: Rain']); await x.say('More rain'); assert.deepEqual(x.got(), ['app: More rain']); assert.deepEqual((await x.list()).devices.map((d) => [d.state, d.only]), [['ok', undefined], ['lost', 'weather']]);
  const y = await ready(BOTH); y.says.wx = 429; await y.say('Rain'); assert.deepEqual(y.got(), ['app: Rain', 'wx: Rain']); y.says.wx = 201; await hush(() => y.w.pass(10 * MIN)); assert.deepEqual(y.got(), [], 'InFlite’s has had it, so it isn’t tried again and told twice');
});
test('with Weather’s alone it’s tried again when its service asks it to wait; and nothing else is kept for someone who only has that', async () => {
  const x = await ready([BOTH[1]!]); x.says.wx = 429; await x.say('Rain'); x.got(); x.says.wx = 201; await hush(() => x.w.pass(10 * MIN)); assert.deepEqual(x.got(), ['wx: Rain']); await x.say('Hello', 'chat'); assert.deepEqual([x.got(), (await x.list()).missed], [[], []]);
  const y = await ready([BOTH[1]!], { quiet: '11:00-13:00' }); await y.say('Hello', 'mail'); assert.equal(await y.w.env.DB.prepare('SELECT count(*) n FROM missed').first('n'), 0);
});
test('what waited comes as one from each: the weather from Weather, the rest from InFlite', async () => {
  const quiet = { quiet: '11:00-13:00' }, x = await ready(BOTH, quiet); await x.say('Rain', 'weather', { tag: 'a' }); await x.say('Wind', 'weather', { tag: 'b' }); await x.say('Hi', 'chat', { tag: 'c' }); await x.say('Post', 'mail', { tag: 'd' }); assert.deepEqual(x.got(), []); await hush(() => x.w.pass(HOUR + MIN)); assert.deepEqual(x.got(), ['app: 2 notifications while it was quiet', 'wx: 2 notifications while it was quiet']);
  const y = await ready([BOTH[0]!], quiet); await y.say('Rain', 'weather', { tag: 'a' }); await y.say('Hi', 'chat', { tag: 'c' }); await hush(() => y.w.pass(HOUR + MIN)); assert.deepEqual(y.got(), ['app: 2 notifications while it was quiet'], 'without Weather’s it’s one, as it was');
});
test('a test comes to every one of them, and turning one on again on the same phone leaves the other as it was', async () => {
  const x = await ready(BOTH); x.says.app = 410; await x.say('Hi', 'chat'); x.got(); const b = await browser('https://updates.push.services.mozilla.com/wpush/v2/wx2'); await x.w.t.ok(x.w.ada, 'push.on', { body: { ...b.sub, device: 'iPhone, Safari', only: 'weather' } }); assert.equal((await x.list()).devices.filter((d) => d.state === 'lost').length, 1, 'InFlite’s stopped, and Weather’s coming on doesn’t hide that');
  const y = await ready(BOTH); assert.equal((await y.w.t.ok(y.w.ada, 'push.test')).devices.length, 2); assert.deepEqual(y.got(), ['app: It works', 'wx: It works']);
});
test('with neither to be reached just now, rain is told of once when they are; and by InFlite if Weather’s has gone by then', async () => {
  const x = await ready(BOTH); x.says.app = x.says.wx = 429; await x.say('Rain'); assert.deepEqual(x.got(), ['app: Rain', 'wx: Rain'], 'each was tried'); delete x.says.app; delete x.says.wx; await hush(() => x.w.pass(10 * MIN)); assert.deepEqual(x.got(), ['wx: Rain']);
  x.says.app = x.says.wx = 429; await x.say('More rain'); x.got(); delete x.says.app; x.says.wx = 410; await hush(() => x.w.pass(10 * MIN)); assert.deepEqual(x.got(), ['app: More rain', 'wx: More rain']);
});
test('if Weather’s can’t be reached to the end, InFlite’s is tried then', async () => { const x = await ready(BOTH); x.says.app = x.says.wx = 429; await x.say('Rain'); x.got(); delete x.says.app; await hush(() => x.w.pass(HOUR * 20)); const got = x.got(); assert.equal(got.filter((g) => g.startsWith('app')).length, 1, got.join()); });
