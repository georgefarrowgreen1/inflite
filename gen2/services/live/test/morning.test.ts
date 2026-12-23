// Bringing the morning here: wherever it stops there's a morning, and once it's done there's one. And the rest of what the
// older InFlite says, quiet once it's said from here. (Its `today/notify` is below, small enough to see through: it takes
// a change a part at a time, in the real one's order, and answers with what's usual for a part it can't read.)
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor } from '@inflite/contract';
import { quietOlder, wakeOlder, type Loud } from '../src/hush.ts'; import { rowIn, wasOf, writeRow } from '../src/moving.ts'; import { ME, browser, world } from './stand.ts';

type Part = 'chat' | 'weather' | 'fitness' | 'markets' | 'today' | 'mail'; const SPOT = { name: 'Home', lat: 51.5, lon: -0.1 };
const start = () => ({
  weather: { on: 1, places: [{ ...SPOT, rain: true, warn: true }] as object[], brief: SPOT as typeof SPOT | null, briefAt: '06:45', email: { warn: true, brief: true } }, fitness: { on: 1, morning: true, at: 420 as number | null }, today: { on: true, at: 435, devices: 1 }, markets: { on: 1, off: false, wrap: true, alerts: [{ symbol: 'X', pct: 5 }] },
  mail: null as null | { inflite: boolean }, chat: { on: 1, kinds: { messages: true, landed: false, weekly: true } as Record<string, boolean>, names: true, emails: { messages: true, weekly: false } as Record<string, boolean> },
});
type There = ReturnType<typeof start>; const clone = <T>(v: T) => structuredClone(v);
async function ready(change: (t: There) => void = () => {}, o: { morning?: string | null; device?: boolean; role?: Actor['role'] } = {}) {
  const there = start(); change(there); const blind = new Set<Part>(), sent: Record<string, any>[] = []; let me = { ...ME, morning: o.morning ?? null as string | null }, down = false, stopAfter = null as null | number, lose = false, steps = 0; const each: { on?: () => void } = {};
  const plan = { goal: null, adding: 0, reinvest: true, growth: 5, evening: false }, w = await world({ core: { 'money.plan': (c) => Object.assign(plan, c.body) }, identity: { 'me.get': () => me, 'me.change': (c) => { me = { ...me, ...c.body as unknown as { morning: string | null } }; each.on?.(); return me; } } }), ada: Actor = { ...w.ada, role: o.role ?? 'member', gen1: { id: 'g1', cookie: 'c' } };
  const usual: Record<string, object> = { weather: { on: 0, places: [], brief: null, briefAt: '07:00', email: { warn: false, brief: false } }, fitness: { on: 0, morning: true, at: null }, today: { on: false, at: 420, devices: 1 }, markets: { on: 0, off: false, alerts: [] } };
  const answer = () => Response.json(Object.fromEntries((Object.keys(there) as Part[]).map((k) => [k, blind.has(k) ? usual[k] ?? null : clone(there[k])])));
  const take: Record<string, (b: any) => void> = {
    chat: (b) => { for (const k of Object.keys(there.chat.kinds)) if (b[k] !== undefined) there.chat.kinds[k] = b[k]; if (b.email !== undefined) for (const k of Object.keys(there.chat.emails)) there.chat.emails[k] = b.email; Object.assign(there.chat.emails, b.emails); }, weather: (b) => { if (b.brief !== undefined) there.weather.brief = b.brief; if (b.briefAt) there.weather.briefAt = b.briefAt; Object.assign(there.weather.email, b.email); }, fitness: (b) => { there.fitness.morning = b.morning; },
    markets: (b) => { there.markets.off = !b.alerts; there.markets.wrap = b.wrap; }, today: (b) => { there.today.on = b.on; if (b.at !== undefined) there.today.at = b.at; }, mail: (b) => { there.mail = b; },
  };
  w.env.GEN1 = { fetch: async (r: Request | string, i?: RequestInit) => {
    const u = new URL(typeof r === 'string' ? r : r.url); if (down) return new Response('', { status: 502 });
    if (u.hostname.startsWith('weather.')) return blind.has('weather') ? new Response('', { status: 500 }) : Response.json({ signedIn: true, data: { notify: clone(there.weather) } }); if (u.pathname.endsWith('/today/morning')) return blind.has('today') ? new Response('', { status: 500 }) : Response.json(there.today); if (!u.pathname.endsWith('/today/notify')) return new Response('{}', { status: 404 });
    if (i?.method !== 'PATCH') return answer(); const b = JSON.parse(String(i.body)); sent.push(b); for (const k of ['chat', 'weather', 'fitness', 'markets', 'today', 'mail'] as const) if (b[k] !== undefined) { if (stopAfter === steps || blind.has(k)) { each.on?.(); return new Response('', { status: 502 }); } take[k]!(b[k]); steps++; each.on?.(); } return lose ? new Response('', { status: 502 }) : answer();
  } } as never;
  if (o.device !== false) await w.t.ok(ada, 'push.on', { body: (await browser()).sub });
  /** the mornings they'd get, theirs there and ours */ const comes = () => [...there.today.on && there.today.devices ? ['today'] : [there.weather.brief && there.weather.on ? 'weather' : '', there.fitness.morning && there.fitness.on && there.fitness.at !== null ? 'fitness' : ''].filter(Boolean), ...me.morning ? ['ours'] : []];
  return { w, ada, there, /** whether the evening's summary comes from here */ evening: () => plan.evening, blind, sent, comes, each, morning: () => me.morning, choose: (m: string | null) => { me = { ...me, morning: m }; }, set: (x: { down?: boolean; stopAfter?: number | null; lose?: boolean }) => { down = x.down ?? false; steps = 0; stopAfter = x.stopAfter ?? null; lose = x.lose ?? false; }, older: async () => (await w.t.ok(ada, 'notices.older')).morning, bring: () => w.t.call(ada, 'morning.bring'), leave: () => w.t.call(ada, 'morning.leave') };
}
type Ready = Awaited<ReturnType<typeof ready>>; const said = (r: Awaited<ReturnType<Ready['bring']>>) => r.ok ? 'done' : r.error.message;
/** Someone whose morning there is each of the three. */
const WHO: Record<string, (t: There) => void> = { today: () => {}, weather: (t) => { t.today.on = false; }, fitness: (t) => { t.today.on = false; t.weather.brief = null; t.weather.email.brief = false; }, 'both without Today': (t) => { t.today = { on: false, at: 420, devices: 0 }; } };

test('which one reaches them now, and only one that has a device', async () => {
  const which = async (c: (t: There) => void) => (await ready(c)).older(); assert.deepEqual(await which(() => {}), { at: '07:15', from: 'today', email: true, brought: false }); assert.deepEqual(await which((t) => { t.today.devices = 0; }), { at: '06:45', from: 'weather', email: true, brought: false });
  assert.deepEqual(await which((t) => { t.today.on = false; t.weather.on = 0; t.weather.email.brief = false; }), { at: '07:00', from: 'fitness', email: false, brought: false }); assert.equal(await which((t) => { t.today.on = false; t.weather.brief = null; t.fitness.morning = false; }), null); const x = await ready(); assert.equal((await x.w.t.ok(x.w.ada, 'notices.older')).morning, null, 'with no older account');
});
test('bringing the morning leaves none in the older InFlite, not even Weather’s or Fitness’s', async () => {
  for (const [who, c] of Object.entries(WHO)) {
    const x = await ready(c), from = (await x.older())!; for (let i = 0; i < 2; i++) assert.deepEqual((await x.w.t.ok(x.ada, 'morning.bring')), { at: from.at }, who); assert.deepEqual(x.comes(), ['ours'], who); assert.equal(x.there.weather.brief, null); assert.equal(x.there.weather.email.brief, false); assert.deepEqual([x.there.weather.email.warn, x.there.weather.places.length], [true, 1], 'its warnings are left'); assert.equal(x.sent.length, 2);
    assert.deepEqual(await x.older(), { ...from, brought: true }); assert.deepEqual((await x.w.t.ok(x.ada, 'moves.list')).moves, [], 'and it isn’t one of the things that move');
  }
});
test('it tells their screens, and the clock here is set', async () => { const x = await ready(); const r = await x.bring(); assert.ok(r.ok && r.touched?.some((t) => t.kind === 'account')); });
test('stopped after any one of the three, there’s still one or two, never none', async () => {
  for (const [who, c] of Object.entries(WHO)) for (const how of [{ stopAfter: 0 }, { stopAfter: 1 }, { stopAfter: 2 }, { lose: true }]) for (const deaf of [false, true]) {
    const x = await ready(c), was = clone(x.there), least: number[] = [], label = `${who} ${JSON.stringify(how)}${deaf ? ', and then nothing answers' : ''}`; x.each.on = () => { least.push(x.comes().length); if (deaf && x.sent.length) x.set({ down: true }); }; x.set(how); const r = await x.bring(); if (deaf) assert.equal(r.ok, false, label);
    least.push(x.comes().length); assert.ok(Math.min(...least) >= 1, `${label}: ${least}`);
    // (and pressed again once it's answering, it's done, and still knows what there was at first)
    x.each.on = undefined; x.set({}); assert.equal(said(await x.bring()), 'done', label); assert.deepEqual(x.comes(), ['ours'], label); assert.equal(said(await x.leave()), 'done', label); assert.deepEqual(x.there, was, label); assert.equal(x.morning(), null, label);
  }
});
test('nothing answering at all: nothing has changed, and it says so', async () => {
  const x = await ready(); x.set({ down: true }); assert.match(said(await x.bring()), /didn’t answer, so nothing has changed/); assert.equal(x.morning(), null); x.set({ stopAfter: 0 }); assert.match(said(await x.bring()), /so nothing has changed/); assert.deepEqual([x.morning(), x.comes()], [null, ['today']]);
});
test('when it may have gone quiet there and nobody can say, ours comes the next morning, though they don’t look again', async () => {
  const x = await ready(); x.w.actors.acc_ada = x.ada; x.w.core['day.morning'] = () => ({ title: 'Good morning', body: 'Dry until noon.' }); await x.w.pass(1000); x.each.on = () => { if (x.sent.length) x.set({ down: true }); }; x.set({ lose: true }); assert.match(said(await x.bring()), /comes from here for now/); const n = x.w.out.length; await x.w.pass(24 * 60 * 60e3); assert.equal(x.w.out.length, n + 1);
});
test('twice keeps what was there the first time; and gone back, it has just what it had', async () => {
  for (const [who, c] of Object.entries(WHO)) { const x = await ready(c), was = clone(x.there); await x.bring(); await x.bring(); assert.equal(x.sent.length, 2, 'and asks once'); assert.equal(said(await x.leave()), 'done'); assert.deepEqual(x.there, was, who); assert.equal(x.morning(), null); assert.equal(said(await x.leave()), 'done', 'twice'); assert.equal((await x.older())!.brought, false); assert.equal(said(await x.bring()), 'done', 'and again'); assert.deepEqual(x.comes(), ['ours']); }
});
test('pressed twice at once, or on two devices, it’s brought once; and gone back, both are as they were', async () => {
  for (const [who, c] of Object.entries(WHO)) for (let n = 0; n < 12; n++) {
    const x = await ready(c), was = clone(x.there), from = (await x.older())!, label = `${who}, ${n} later`, real = x.w.env.GEN1!.fetch; let asked = 0, second: ReturnType<typeof x.bring> | undefined;
    // (the other comes as the first is asking for this or that)
    x.w.env.GEN1!.fetch = ((...a: Parameters<typeof real>) => { if (asked++ === n) second = x.bring(); return real(...a); }) as typeof real; const first = await x.bring(); second ??= x.bring(); assert.deepEqual([said(first), said(await second)], ['done', 'done'], label);
    assert.deepEqual([x.comes(), await x.older()], [['ours'], { ...from, brought: true }], label); assert.equal(said(await x.leave()), 'done', label); assert.deepEqual([x.there, x.morning()], [was, null], label);
  }
});
test('pressed twice at once, and one of them isn’t answered: there’s never none, and it can still be brought and given back', async () => {
  for (let n = 0; n < 12; n++) for (const stopAfter of [0, 1, 2]) {
    const x = await ready(WHO.weather!), was = clone(x.there), label = `${n} later, stopped at ${stopAfter}`, real = x.w.env.GEN1!.fetch; let asked = 0, second: ReturnType<typeof x.bring> | undefined; x.w.env.GEN1!.fetch = (async (...a: Parameters<typeof real>) => { if (asked++ === n) second = x.bring(); const r = await real(...a); if (r.status === 502) x.set({}); return r; }) as typeof real;
    x.set({ stopAfter }); await x.bring(); second ??= x.bring(); await second; assert.ok(x.comes().length >= 1, label); if (!(await x.older())!.brought) assert.equal(said(await x.bring()), 'done', label); assert.ok(x.comes().includes('ours'), label); assert.equal(said(await x.leave()), 'done', label); assert.deepEqual([x.there, x.morning()], [was, null], label);
  }
});
test('brought already, and ours turned off since: pressed again, it comes', async () => { const x = await ready(); await x.bring(); x.choose(null); assert.deepEqual(await x.w.t.ok(x.ada, 'morning.bring'), { at: '07:15' }); assert.deepEqual([x.morning(), x.comes()], ['07:15', ['ours']]); await x.leave(); assert.equal(x.morning(), null); });
test('going back, stopped anywhere, there’s one or two, never none', async () => {
  for (const how of [{ stopAfter: 0 }, { stopAfter: 1 }, { stopAfter: 2 }, { lose: true }, { down: true }]) { const x = await ready(WHO.weather!), was = clone(x.there), least: number[] = []; await x.bring(); x.each.on = () => { least.push(x.comes().length); }; x.set(how); await x.leave(); least.push(x.comes().length); assert.ok(Math.min(...least) >= 1, `${JSON.stringify(how)}: ${least}`); x.set({}); assert.equal(said(await x.leave()), 'done'); assert.deepEqual(x.there, was, JSON.stringify(how)); assert.equal(x.morning(), null); }
});
test('a time chosen here is kept, and one chosen since isn’t undone by going back', async () => {
  const x = await ready(() => {}, { morning: '08:30' }); assert.deepEqual((await x.w.t.ok(x.ada, 'morning.bring')).at, '08:30'); assert.equal(x.morning(), '08:30'); await x.leave(); assert.equal(x.morning(), '08:30'); const y = await ready(); await y.bring(); assert.equal(y.morning(), '07:15'); y.choose('09:00'); await y.leave(); assert.equal(y.morning(), '09:00');
});
test('with no device here that works, nothing’s quietened until there is one', async () => {
  const x = await ready(() => {}, { device: false }); assert.equal(said(await x.bring()), 'Turn on notifications on this device first.'); assert.deepEqual([x.sent, x.morning(), x.comes()], [[], null, ['today']]); await x.w.t.ok(x.ada, 'push.on', { body: (await browser()).sub }); await x.w.env.DB.prepare('UPDATE devices SET failing = 1').run(); assert.match(said(await x.bring()), /Turn on notifications/); await x.w.env.DB.prepare('UPDATE devices SET failing = NULL').run(); assert.equal(said(await x.bring()), 'done');
});
test('the usual answer, given because it couldn’t read, isn’t kept as what was there', async () => {
  for (const part of ['today', 'weather', 'fitness'] as const) {
    const x = await ready((t) => { if (part === 'fitness') t.fitness.morning = false; }), was = clone(x.there); x.blind.add(part); const r = await x.bring(); assert.equal(r.ok, false, part); assert.ok(x.comes().length >= 1, part); const row = await rowIn(x.w.env, 'acc_ada', 'notices', 'morning'); if (row) assert.equal(wasOf(row).older, undefined, part);
    x.blind.clear(); assert.equal(said(await x.bring()), 'done', part); assert.deepEqual(x.comes(), ['ours'], part); await x.leave(); assert.deepEqual(x.there, was, part);
  }
});
test('it had gone quiet though its answer was lost: looking again says it’s been brought', async () => {
  const x = await ready(WHO.weather!), was = clone(x.there); x.each.on = () => { if (x.sent.length && !x.there.fitness.morning) x.set({ down: true }); }; x.set({ lose: true }); const r = await x.bring(); assert.match(said(r), /Your morning summary comes from here for now/); assert.equal(x.morning(), '06:45'); x.each.on = undefined; x.set({ down: true }); assert.equal((await x.w.t.call(x.ada, 'notices.older')).ok, false); x.set({}); x.there.today.on = false;
  assert.equal(said(await x.bring()), 'done'); assert.equal((await x.older())!.brought, true); await x.leave(); assert.deepEqual(x.there, was);
});
test('the older account not signed in to, or gone', async () => {
  const x = await ready(); await x.bring(); const gone: Actor = { ...x.w.ada, gen1gone: true }; assert.equal((await x.w.t.ok(gone, 'notices.older')).morning, null); const r = await x.w.t.call(gone, 'morning.leave'); assert.ok(!r.ok && /has gone/.test(r.error.message)); const s = await x.w.t.call(x.w.ada, 'morning.leave'); assert.ok(!s.ok && /Sign in to the older InFlite/.test(s.error.message)); assert.deepEqual(x.comes(), ['ours']);
});

/* ---- the other areas ---- */
const area = async (x: Ready, id: Loud, was: object = {}) => writeRow(x.w.env, x.w.now(), { account: 'acc_ada', area: id, part: id, state: 'moved' }, was as Record<string, unknown>), quiet = (x: Ready, id: Loud) => quietOlder(x.w.env, x.w.deps, x.ada, id), wake = (x: Ready, id: Loud) => wakeOlder(x.w.env, x.w.deps, x.ada, id);
test('money, chat and mail go quiet once each lives here, and have just what they had if it goes back', async () => {
  const x = await ready((t) => { t.mail = { inflite: true }; }, { role: 'owner' }), was = clone(x.there); for (const id of ['money', 'chat', 'mail'] as const) { await area(x, id); assert.equal(await quiet(x, id), true, id); assert.equal(await quiet(x, id), true); } assert.deepEqual(x.sent, [{ markets: { alerts: false, wrap: false } }, { chat: { messages: false, landed: false, weekly: false, email: false } }, { mail: { inflite: false } }]);
  assert.deepEqual([x.there.markets.off, x.there.markets.wrap, x.there.markets.alerts.length, x.there.chat.names, x.there.mail], [true, false, 1, true, { inflite: false }]); assert.equal(x.evening(), true, 'and the evening’s summary is ours now'); for (const id of ['money', 'chat', 'mail'] as const) { assert.equal(await wake(x, id), true, id); assert.equal(await wake(x, id), true); } assert.deepEqual(x.there, was); assert.equal(x.sent.length, 6); assert.equal(x.evening(), false);
});
test('it isn’t done, and is to be asked again, while nothing here can tell them, while it’s only being tried out for them, and before the area has a row', async () => {
  const x = await ready(() => {}, { device: false }); assert.equal(await quiet(x, 'money'), false); await area(x, 'money', { run: true }); assert.equal(await quiet(x, 'money'), false); await x.w.t.ok(x.ada, 'push.on', { body: (await browser()).sub }); assert.equal(await quiet(x, 'money'), false, 'brought by the owner: they haven’t come yet'); assert.equal(x.sent.length, 0); await area(x, 'money', { run: null }); assert.equal(await quiet(x, 'money'), true);
});
test('Markets answering with what’s usual isn’t believed, nor is mail that’s missing for its owner', async () => {
  const x = await ready((t) => { t.markets.wrap = false; }), was = clone(x.there); await area(x, 'money'); x.blind.add('markets'); assert.equal(await quiet(x, 'money'), false); assert.equal(x.sent.length, 0); x.blind.clear(); assert.equal(await quiet(x, 'money'), true); assert.equal(await wake(x, 'money'), true); assert.deepEqual(x.there, was);
  await area(x, 'mail'); assert.equal(await quiet(x, 'mail'), true, 'only its owner’s mail is told of there'); const y = await ready(() => {}, { role: 'owner' }); await area(y, 'mail'); assert.equal(await quiet(y, 'mail'), false);
});
test('Fitness’s reminder and the morning each turn it off, and it comes back only when both have gone back', async () => {
  for (const first of ['fitness', 'morning'] as const) for (const back of ['fitness', 'morning'] as const) {
    const x = await ready(), was = clone(x.there), on = { fitness: async () => { await area(x, 'fitness'); assert.equal(await quiet(x, 'fitness'), true); }, morning: async () => assert.equal(said(await x.bring()), 'done') }, off = { fitness: async () => assert.equal(await wake(x, 'fitness'), true), morning: async () => assert.equal(said(await x.leave()), 'done') }, other = (a: 'fitness' | 'morning') => a === 'fitness' ? 'morning' : 'fitness';
    await on[first](); await on[other(first)](); await off[back](); assert.equal(x.there.fitness.morning, false, `${first} first, ${back} back`); await off[other(back)](); assert.deepEqual(x.there, was, `${first} first, ${back} back first`);
  }
});
test('leaving: all that went quiet there is told of there again, and quiet once more if they stay; stopped anywhere, too', async () => {
  for (const how of [{}, { stopAfter: 0 }, { stopAfter: 2 }, { stopAfter: 4 }, { lose: true }]) {
    const x = await ready(() => {}, {}), was = clone(x.there), label = JSON.stringify(how), stays = x.w.ada, said: string[] = [], real = console.error; await x.bring(); for (const id of ['money', 'chat', 'fitness'] as const) { await area(x, id); assert.equal(await quiet(x, id), true, id); } const still = clone(x.there); assert.deepEqual(x.comes(), ['ours']);
    x.w.actors.acc_ada = null; x.set(how); console.error = (l) => { said.push(String(l)); }; try { await x.w.t.ok({ ...x.ada, via: 'system' }, 'live.end', { body: { keep: x.ada.access } }); await x.w.pass(1000); x.set({}); await x.w.pass(10 * 60e3); } finally { console.error = real; }
    assert.deepEqual(x.there, was, label); x.w.actors.acc_ada = stays; await x.w.t.ok({ ...x.ada, via: 'system' }, 'live.sync'); assert.deepEqual(x.there, still, label); assert.equal(said.some((l) => l.includes('"rouse"')), false, label);
    for (const id of ['money', 'chat', 'fitness'] as const) assert.equal(await wake(x, id), true, id); assert.equal((await x.bring()).ok, true); assert.equal((await x.leave()).ok, true); assert.deepEqual(x.there, was, `${label}, and it’s still known what there was`);
  }
});
test('deleted at once, with their screens looking meanwhile: it’s all told of there again', async () => {
  for (let n = 1; n <= 6; n++) {
    const x = await ready(), was = clone(x.there); await x.bring(); await area(x, 'money'); assert.equal(await quiet(x, 'money'), true); x.w.actors.acc_ada = x.ada; let k = 0; const went: Promise<unknown>[] = []; x.each.on = () => { if (++k === n) went.push(x.w.t.ok({ ...x.ada, via: 'system' }, 'live.sync')); };
    await x.w.t.ok({ ...x.ada, via: 'system' }, 'live.remove'); await Promise.all(went); await x.w.pass(1000); assert.deepEqual(x.there, was, `at ${n}`);
  }
});
