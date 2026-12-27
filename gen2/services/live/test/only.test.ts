// Weather by itself on a phone that has InFlite as well: rain is told of once, by Weather; and nothing but the weather comes to it.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { AnswerOf, NoticeKind } from '@inflite/contract';
import { tell } from '../src/notices.ts'; import type { Note } from '../src/types.ts'; import { browser, world } from './stand.ts';
const hush = async (go: () => Promise<unknown>) => { const real = console.error; console.error = () => {}; try { await go(); } finally { console.error = real; } };
const NOON = '2026-12-21T12:00:00Z', MIN = 60e3, HOUR = 60 * MIN;
/** Ada, with these devices. `says`: what the browser's own service answers for each; 201 unless it's here. */
async function ready(devices: { as: string; name: string; only?: 'weather' }[], chose: Partial<AnswerOf<'identity.reach'>> = {}, when = NOON) {
  const o = { riding: null as string | null }, w = await world({ at: when, identity: { 'identity.reach': () => ({ name: 'Ada', email: null, owner: null, zone: 'Europe/London', quiet: null, off: [], ride: null, ...chose }) }, core: { 'day.riding': () => ({ until: o.riding }) } }), says: Record<string, number> = {}, got: string[] = [], subs: Record<string, Awaited<ReturnType<typeof browser>>> = {};
  const on = async (d: (typeof devices)[number]) => { const b = subs[d.as] = await browser(`https://updates.push.services.mozilla.com/wpush/v2/${d.as}`); await w.t.ok(w.ada, 'push.on', { body: { ...b.sub, device: d.name, ...d.only && { only: d.only } } }); await w.pass(1000); }; for (const d of devices) await on(d);
  w.web.answer = async (u, i) => { const as = String(u).split('/').at(-1)!, n = await subs[as]!.read(i.body as Uint8Array<ArrayBuffer>); got.push(`${as}: ${n.title}`); return new Response('', { status: says[as] ?? 201, ...says[as] === 429 && { headers: { 'retry-after': '60' } } }); };
  return { w, o, on, says, got: () => got.splice(0).sort(), say: async (title: string, kind: NoticeKind = 'weather', more: Partial<Note> = {}) => { await tell(w.env, w.deps, 'acc_ada', { title, url: '/weather', ...more }, { kind, urgent: more.urgent, until: more.until }); await hush(() => w.pass(1000)); }, list: () => w.t.ok(w.ada, 'push.list') };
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

/* Every way it can go the first time, and who has had it once everything's back: how many of InFlite's, and how many of Weather's.
   Down the side, how Weather's were found the first time, and along the top InFlite's: r reached, b busy, g gone. */
const FOUND = ['r', 'b', 'g', 'rr', 'rb', 'rg', 'bb', 'bg', 'gg'], ALIKE: Record<string, string> = {
  //    r   b   g   rr  rb  rg  bb  bg  gg
  r:  '0+1 0+1 0+1 2+1 2+1 1+1 2+1 1+1 0+1',
  b:  '1+0 0+1 0+1 2+0 2+0 1+1 2+1 1+1 0+1',
  g:  '1+0 1+0 0+0 2+0 2+0 1+0 2+0 1+0 0+0',
  rr: '0+2 0+2 0+2 0+2 0+2 0+2 0+2 0+2 0+2',
  rb: '0+2 0+2 0+2 2+1 1+2 1+2 0+2 0+2 0+2',
  rg: '0+1 0+1 0+1 2+1 2+1 1+1 2+1 1+1 0+1',
  bb: '1+2 0+2 0+2 2+0 2+0 1+2 0+2 0+2 0+2',
  bg: '1+1 0+1 0+1 2+0 2+0 1+1 2+1 1+1 0+1',
  gg: '1+0 1+0 0+0 2+0 2+0 1+0 2+0 1+0 0+0',
};
const SAYS = { r: 201, b: 429, g: 410 }, PHONE = 'iPhone, Safari', two = <T>(l: T[]): T[][] => l.length < 2 ? [l] : [l, [l[1]!, l[0]!]];
/** Told once with each found as it says, then again with all but those that are gone back. `then`: any that aren't, by what they are (a1, w2). Who has had it, and how many times. */
async function told(ours: string, weathers: string, { name = PHONE, then = {}, since, before = false }: { name?: string; then?: Record<string, number>; since?: string; before?: boolean } = {}) {
  const each = [...[...ours].map((s, i) => ({ as: `a${i + 1}`, name, s })), ...[...weathers].map((s, i) => ({ as: `w${i + 1}`, name: PHONE, only: 'weather' as const, s }))], x = await ready(each); let had: string[] = []; const answer = x.w.web.answer; x.w.web.answer = async (u, i) => { const r = await answer(u, i); if (r.ok) had.push(String(u).split('/').at(-1)!); return r; };
  if (before) { await x.w.t.ok(x.w.ada, 'push.test'); await x.w.pass(1000); had = []; }
  for (const d of each) x.says[d.as] = SAYS[d.s as 'r']; await x.say('Rain'); if (since) await x.on({ as: since, name: PHONE, only: 'weather' }); for (const d of each) x.says[d.as] = d.s === 'g' ? 410 : 201; Object.assign(x.says, then); await hush(() => x.w.pass(20 * HOUR)); had = had.sort(); assert.deepEqual(had, [...new Set(had)], `none of them twice: ${ours} ${weathers}`); return had;
}
test('one and two of InFlite’s and of Weather’s, all of one name: nobody is told twice, and nobody not at all', async () => {
  for (const w of FOUND) for (const [i, a] of FOUND.entries()) {
    const had = await told(a, w), at = `InFlite’s ${a}, Weather’s ${w}`, n = (k: string) => had.filter((d) => d[0] === k).length; assert.equal(`${n('a')}+${n('w')}`, ALIKE[w]!.split(' ')[i], at);
    // (whichever of them share a phone, something on it has had it. InFlite's is only left out where Weather's has reached as many as are called that)
    for (const pairs of two([...w].map((_, k) => k))) for (let p = 0; p < Math.max(a.length, w.length); p++) { const k = pairs[p], ours = p < a.length && a[p] !== 'g', theirs = k !== undefined && w[k] !== 'g', some = ours && had.includes(`a${p + 1}`) || theirs && had.includes(`w${k! + 1}`); if (theirs || ours && a.length > n('w')) assert.ok(some, `${at}: phone ${p + 1}`); }
  }
});
test('of different names, each has it by itself', async () => { for (const [a, w, had] of [['r', 'b', 'a1 w1'], ['b', 'b', 'a1 w1'], ['bb', 'b', 'a1 a2 w1'], ['b', 'bb', 'a1 w1 w2'], ['rb', 'gb', 'a1 a2 w2'], ['g', 'r', 'w1'], ['bg', 'gg', 'a1']] as const) assert.equal((await told(a, w, { name: 'Mac, Safari' })).join(' '), had, `${a} ${w}`); });
test('what was waited for doesn’t come back: whoever waited on it is told then, and once', async () => {
  for (const [a, w, then, had] of [
    ['b', 'b', { w1: 410 }, 'a1'], ['bb', 'b', { w1: 410 }, 'a1 a2'], ['b', 'bb', { w1: 410 }, 'w2'], ['b', 'bb', { w1: 410, w2: 410 }, 'a1'], ['b', 'rb', { w2: 410 }, 'w1'], ['bb', 'bb', { w1: 410, w2: 410 }, 'a1 a2'], ['bb', 'bb', { w1: 410 }, 'a1 a2 w2'],
    ['bb', 'rb', { w2: 410 }, 'a1 a2 w1'], ['rb', 'rb', { w2: 410 }, 'a1 a2 w1'], ['r', 'bb', { w1: 410, w2: 410 }, 'a1'], ['bb', 'bb', { w1: 429, w2: 429 }, 'a1 a2'],
    // (Weather's was let go, as InFlite's had it)
    ['rb', 'bb', { a2: 410 }, 'a1 w1 w2'], ['rb', 'b', { a2: 410 }, 'a1 w1'], ['rb', 'b', { a2: 429 }, 'a1 w1'],
  ] as const) assert.equal((await told(a, w, { then })).join(' '), had, `InFlite’s ${a}, Weather’s ${w}, then ${JSON.stringify(then)}`);
  // `since`: Weather's turned on after it was told of, under another address (w9), or opened again (w2). `before`: they'd all been told of something
  for (const [a, w, then, since, had, before] of [
    ['b', 'b', { w1: 410 }, 'w9', 'a1'], ['bb', 'bb', { w1: 410, w2: 410 }, 'w9', 'a1 a2'], ['b', 'bb', { w1: 410 }, 'w9', 'w2'], ['b', 'b', {}, 'w9', 'w1'], ['b', 'bb', { w1: 410 }, 'w2', 'w2', true],
  ] as const) assert.equal((await told(a, w, { then, since, before })).join(' '), had, `InFlite’s ${a}, Weather’s ${w}, then ${JSON.stringify(then)}, ${since} since`);
});
/** Told once of rain so many minutes off, with each asked to wait so many seconds, or answering as it says. InFlite's are there from then on; Weather's when it says. */
const rain = async (mins: number, waits: Record<string, number>, back: Record<string, number> = {}) => {
  const each = Object.keys(waits), x = await ready(each.map((as) => ({ as, name: PHONE, ...as[0] === 'w' && { only: 'weather' as const } }))), had: string[] = [], from = Date.parse(NOON) + each.length * 1000, answer = x.w.web.answer;
  x.w.web.answer = async (u, i) => { await answer(u, i); const as = String(u).split('/').at(-1)!, now = x.w.deps.now(), wait = waits[as]!; if (wait && now < from + (back[as] ?? 1 / 60) * MIN) return new Response('', { status: 429, headers: { 'retry-after': String(wait) } }); had.push(as); return new Response('', { status: 201 }); };
  await x.say('Rain', 'weather', { until: new Date(from + mins * MIN).toISOString() }); await hush(() => x.w.pass(20 * HOUR)); assert.deepEqual(had, [...new Set(had)], 'none of them twice'); return had.sort().join(' ');
};
test('rain that starts before Weather’s can be tried again is told of by InFlite’s; and it waits for as long as there’s time', async () => {
  for (const [mins, waits, back, had] of [
    // (Weather's stays busy until it has started: InFlite's is told at the last try there's time for)
    [5, { a1: 60, w1: 60 }, { w1: 60 }, 'a1'], [30, { a1: 60, w1: 60 }, { w1: 60 }, 'a1'], [5, { a1: 60, a2: 60, w1: 60, w2: 60 }, { w1: 60, w2: 60 }, 'a1 a2'],
    // (asked at once to wait for longer than that)
    [30, { a1: 60, w1: 1800 }, {}, 'a1'], [30, { a1: 60, w1: 1800, w2: 60 }, {}, 'w2'], [30, { a1: 60, w1: 1800, w2: 60 }, { w2: 60 }, 'a1'], [30, { a1: 0, a2: 1800, w1: 60 }, {}, 'a1 w1'],
    // (there in time: only Weather's)
    [30, { a1: 60, w1: 60 }, {}, 'w1'], [30, { a1: 60, w1: 1700 }, {}, 'w1'], [30, { a1: 60, w1: 60 }, { w1: 3 }, 'w1'],
  ] as const) assert.equal(await rain(mins, waits, back), had, `${mins} minutes off, ${JSON.stringify(waits)}, back ${JSON.stringify(back)}`);
});
test('Weather’s is turned off while InFlite’s waits on it: InFlite’s is told then', async () => {
  const x = await ready(BOTH); x.says.app = x.says.wx = 429; await x.say('Rain'); x.got(); x.says.app = 201; await x.w.t.ok(x.w.ada, 'push.off', { body: { endpoint: 'https://updates.push.services.mozilla.com/wpush/v2/wx' } }); await hush(() => x.w.pass(HOUR)); assert.deepEqual(x.got(), ['app: Rain']);
});
