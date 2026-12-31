// A heart through the day: sent again and again and only ever counted once, what it says of a night, and that it eases a hard day only with something else.
import { after, before, mock, test } from 'node:test'; import assert from 'node:assert/strict'; import type { HeartDay } from '@inflite/contract'; import { background } from '@inflite/server'; import { testActor } from '@inflite/server/testing.ts';
import { joined, nightIn } from '../src/fitness/heart.ts'; import { addDays, dayAt } from '../src/views/when.ts'; import { ada, maya, shared } from './scene.ts'; import { NOW, stage } from './fit-rides.ts';

type S = Awaited<ReturnType<typeof stage>>; const today = dayAt('Europe/London', NOW), day = (n: number) => addDays(today, n), live = background(ada, 'connector');
// (it’s noon: a night isn’t told of until it’s over, so before six there’d be none of today’s)
before(() => { mock.timers.enable({ apis: ['Date'], now: Date.parse(`${today}T12:00:00Z`) }); }); after(() => { mock.timers.reset(); });
/** A night at one rate and a day at another, up to some hour of it. */
const heart = (n: number, asleep = 50, o: { to?: number; hrv?: number } = {}): HeartDay => ({ day: day(n), beats: Array.from({ length: (o.to ?? 24) * 4 }, (_, q) => [q, 3, (q < 24 ? asleep : 65) - 3, q < 24 ? asleep : 65, (q < 24 ? asleep : 65) + 4]), hrv: [[70, o.hrv ?? 60], [300, (o.hrv ?? 60) + 2], [900, 20]] });
const send = (s: S, days: HeartDay[], connector = 'apple-health') => s.core.ok(live, 'fitness.heart.apply', { body: { connector, days } }), see = (s: S, n = 0, who = ada) => s.core.ok(who, 'fitness.heart', { params: { day: day(n) } });

test('a quarter that was only part of the way through is put right by one with more in it, and never the other way', () => {
  const a = { beats: [[4, 2, 50, 51, 52]] as HeartDay['beats'], hrv: [[61, 50]] as HeartDay['hrv'] }, b = { beats: [[4, 5, 48, 50, 55], [5, 1, 60, 60, 60]] as HeartDay['beats'], hrv: [[61, 50], [130, 44]] as HeartDay['hrv'] };
  assert.deepEqual(joined(a, b), b); assert.deepEqual(joined(b, a), b); assert.deepEqual(joined(b, b), b);
});
test('a night is the middle of midnight to six, and says nothing until it’s over, or from an hour or two of it', () => {
  assert.deepEqual(nightIn(heart(0), true), { day: today, asleep: 50, hrv: 61 }, 'and what was taken at three in the afternoon isn’t the night’s'); assert.equal(nightIn(heart(0), false), null);
  assert.deepEqual(nightIn({ ...heart(0, 50, { to: 1 }), hrv: [[70, 60]] }, true), null, 'an hour, and one reading');
});
test('it’s kept once however often it’s sent, it makes their nights, and it’s nobody else’s', async () => {
  const s = await stage(); assert.deepEqual(await send(s, [heart(-1), heart(0, 52, { to: 7 })]), { changed: 2 }); assert.deepEqual(await send(s, [heart(-1), heart(0, 52, { to: 7 })]), { changed: 0 }); assert.deepEqual(await send(s, [heart(0, 52, { to: 9 })]), { changed: 1 });
  const d = await see(s); assert.equal(d.beats.length, 36); assert.deepEqual([d.first, d.last], [day(-1), today]); assert.deepEqual(d.night, { day: today, source: 'apple-health', hrv: 61, asleep: 52 }); assert.deepEqual((await see(s, -5)).beats, []); assert.equal((await see(s, 0, maya).catch(() => null))?.first ?? null, null);
  assert.deepEqual(await send(s, [heart(3)]), { changed: 0 }, 'a day that hasn’t come'); const { nights } = await s.core.ok(ada, 'fitness.nights', { query: { from: day(-3), to: day(1) } }); assert.deepEqual(nights.map((n) => n.asleep), [52, 50]);
  // no assistant's or app's key sees it, whatever it may read: it's for them
  const key = testActor({ account: 'acc_ada', name: 'Ada', via: 'token', scopes: ['rides:read', 'health:write'] as never }); assert.equal((await s.core.call(key, 'fitness.heart', { params: { day: today } })).ok, false);
  await s.core.ok(ada, 'fitness.heart.forget', {}); const gone = await see(s); assert.deepEqual([gone.first, gone.beats.length, gone.night?.asleep], [null, 0, 52]);
});
test('faster asleep eases nothing by itself, and with a low variability it’s why they aren’t ready', async () => {
  const s = await stage(); for (let n = -40; n < 0; n += 20) await send(s, Array.from({ length: 20 }, (_, i) => heart(n + i, 49 + i % 3, { hrv: 58 + i % 5 })));
  const ready = async () => (await s.core.ok(ada, 'fitness.get', {})).today.ready!; await send(s, [heart(0, 60)]); const one = await ready(); assert.doesNotMatch(one.say, /faster|variability/); await send(s, [{ ...heart(0, 60), hrv: [[70, 30], [300, 31]] }]); const two = await ready(); assert.ok(two.score <= one.score - 15, `${two.score} from ${one.score}`); assert.match(two.say, /variability is under its usual/i); assert.match(two.say, /10 faster than usual as you slept/); assert.deepEqual((await see(s)).usual.asleep?.length, 2);
});
test('readings taken away are said to have gone, as no list of changes says it, so what a phone keeps of them goes too; and ones that arrive or change aren’t', async () => {
  const s = await stage(), kinds = (r: { ok: boolean; touched?: { space: string; kind?: string }[] }) => { assert.ok(r.ok); return (r.touched ?? []).map((t) => `${t.kind ?? 'items'} ${t.space}`).toSorted(); }, me = ada.account, night = (body: object | null) => s.core.call(ada, 'fitness.night', { params: { day: today }, body } as never);
  assert.deepEqual(kinds(await s.core.call(live, 'fitness.heart.apply', { body: { connector: 'apple-health', days: [heart(0)] } })), [`fitness ${me}`]); assert.deepEqual(kinds(await night({ minutes: 400 })), [`fitness ${me}`]); assert.deepEqual(kinds(await night({ minutes: 410 })), [`fitness ${me}`]);
  assert.deepEqual(kinds(await night(null)), [`fitness ${me}`, `gone ${me}`]); assert.deepEqual(kinds(await night(null)), [], 'there’s none to go'); assert.deepEqual(kinds(await s.core.call(ada, 'fitness.heart.forget', {})), [`fitness ${me}`, `gone ${me}`]);
  await send(s, [heart(0)]); const end = (keep: boolean) => s.core.call(live, 'source.end', { body: { connector: 'apple-health', keep } }); assert.ok(!kinds(await end(true)).includes(`gone ${me}`), 'kept'); assert.ok(kinds(await end(false)).includes(`gone ${me}`));
});
test('somebody leaves a space, or is taken out of it: those who are left hear that something’s gone', async () => {
  const s = await stage(); await shared(s.env, 'spc_club', 'Book club', [[maya, 'owner'], [ada, 'edit']]);
  const left = await s.core.call(maya, 'spaces.leave', { params: { id: 'spc_club', account: ada.account } }); assert.ok(left.ok); assert.ok(left.touched?.some((t) => t.kind === 'gone' && t.space === 'spc_club')); assert.ok(left.touched?.some((t) => t.space === ada.account), 'and they see it’s gone from theirs');
});
