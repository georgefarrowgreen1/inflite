// A heart through the day: sent again and again and only ever counted once, what it says of a night, and that it eases a hard day only with something else.
import { after, before, mock, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Actor, Fitness, HeartDay } from '@inflite/contract'; import { nightSeen, wallOf } from '@inflite/fit'; import { background } from '@inflite/server'; import { testActor } from '@inflite/server/testing.ts';
import { joined, nightIn } from '../src/fitness/heart.ts'; import { readySaid } from '../src/fitness/nights.ts'; import { addDays, dayAt, startOf } from '../src/views/when.ts'; import { ada, maya, shared } from './scene.ts'; import { HOUR, NOW, says, stage } from './fit-rides.ts';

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

/* ---- what the score's made of ---- */
const key = (via: 'token' | 'app' | 'ask') => testActor({ account: 'acc_ada', name: 'Ada', via, ...(via === 'ask' ? {} : { scopes: ['rides:read', 'rides:write', 'health:write'] as never }) });
const nights = (s: S, all: object[], source = 'garmin') => s.core.ok(live, 'fitness.nights.apply', { body: { connector: source, nights: all.map((n) => ({ source, ...n })) } } as never), night = (n: number, o: object = {}) => ({ day: day(n), hrv: 60, low: 50, high: 70, rest: 48, minutes: 420, ...o });
const rides = (s: S, all: [n: number, secs: number, load: number][]) => s.list('garmin', all.map(([n, secs, load]) => says(`r${n}`, startOf('Europe/London', day(n)) + 8 * HOUR, { secs, data: { load } }))), check = (s: S, body: object | null, who: Actor = ada) => s.core.ok(who, 'fitness.check', { params: { day: today }, body } as never);
const get = async (s: S, who: Actor = ada) => (await s.core.ok(who, 'fitness.get', {})).today.ready, made = (r: Fitness['today']['ready']) => r?.parts?.map((p) => p.say) ?? null, steady = Array.from({ length: 40 }, (_, i): [number, number, number] => [-i - 1, 3600, 50]);
/** Whatever's sent adds up, to the score and to a hundred, and says why in a sentence or two. */
const whole = (r: Fitness['today']['ready']) => { if (!r?.parts) return; assert.equal(r.parts.reduce((n, p) => n + p.got, 0), r.score); assert.equal(r.parts.reduce((n, p) => n + p.of, 0), 100); for (const p of r.parts) { assert.ok(p.got >= 0 && p.got <= p.of); assert.match(p.say, /^[A-Z][^.]+\.$/); assert.doesNotMatch(p.say, /undefined|null|NaN|false|,,/); } };

test('how long they usually sleep is there from seven nights on, as far either side as theirs are, and only for them', async () => {
  const s = await stage(), long = [400, 430, 415, 460, 380, 445, 410, 470], ask = (who: Actor = ada) => s.core.ok(who, 'fitness.nights', { query: { from: day(-13), to: day(1) } }).then((x) => x.usual); await nights(s, long.slice(0, 6).map((minutes, i) => night(-i, { minutes }))); assert.equal((await ask()).minutes, undefined); assert.ok((await ask()).hrv, 'a watch’s own is there all the same');
  await nights(s, long.map((minutes, i) => night(-i, { minutes }))); const sum = long.reduce((a, b) => a + b), squares = long.reduce((a, b) => a + b * b, 0), one = Math.sqrt(squares / 8 - (sum / 8) ** 2); assert.deepEqual((await ask()).minutes, [Math.round(sum / 8 - one), Math.round(sum / 8 + one)]); assert.deepEqual((await see(s)).usual.minutes, (await ask()).minutes);
  // (a night with no length to it is no night of none)
  await nights(s, [night(-8, { minutes: 0 })]); assert.deepEqual((await ask()).minutes, [Math.round(sum / 8 - one), Math.round(sum / 8 + one)]); for (const via of ['token', 'app', 'ask'] as const) { const u = await ask(key(via)); assert.equal(u.minutes, undefined, via); assert.ok(u.hrv && u.rest); }
});
test('the 82 comes apart as it’s drawn: a good night, said so, in good spirits and with legs that are fine', async () => {
  const usual = [{ what: 'sleep' as const, now: 425, low: 380, high: 450, ok: true }, { what: 'hrv' as const, now: 64, low: 52, high: 70, ok: true }, { what: 'rest' as const, now: 52, low: 48, high: 56, ok: true }], well = Object.fromEntries(Array.from({ length: 80 }, (_, i) => [wallOf(day(-i)), { hrv: 64, hrv_lo: 52, hrv_hi: 70, rhr: 52, sleep: (i ? 420 : 425) * 60 }])), n = nightSeen(well, wallOf(today))!; assert.equal(n.green, true);
  const r = readySaid({ form: -1, fitness: 44 }, { sleep: 2, legs: 1, mood: 2 }, n, usual)!; whole(r); assert.equal(r.score, 82); assert.deepEqual(r.parts, [{ what: 'sleep', got: 30, of: 30, say: 'A good night, and you said so.' }, { what: 'body', got: 26, of: 26, say: 'Your heart’s as usual, and you’re in good spirits.' }, { what: 'legs', got: 26, of: 44, say: 'Neither fresh nor tired, and your legs are fine.' }]);
  // (out at the top is as far out as at the foot: none of these is as usual, and nor is one with nothing else to go by)
  const body = (hrv: number | null, rest: number | null) => readySaid({ form: -1, fitness: 44 }, null, { ...n, green: false }, [usual[0]!, ...hrv ? [{ ...usual[1]!, now: hrv, low: 54, high: 66 }] : [], ...rest ? [{ ...usual[2]!, now: rest, low: 50, high: 54 }] : []])!.parts![1]!.say;
  const ODD = 'One reading’s out of its usual, but nothing else agrees with it.'; assert.deepEqual([[60, 52], [66, 50], [68, 52], [60, 47], [110, 52], [60, 38], [30, 52], [110, 38], [110, 49], [110, null], [null, 38]].map(([h, r]) => body(h!, r!)), ['Your heart’s as usual.', 'Your heart’s as usual.', 'Your heart’s close to its usual.', 'Your heart’s close to its usual.', ODD, ODD, ODD, ...Array.from({ length: 4 }, () => 'Your heart’s out of its usual.')]);
  // (whoever isn't to be told gets the rest just as it was)
  const { parts: _, ...was } = r; assert.deepEqual(readySaid({ form: -1, fitness: 44 }, { sleep: 2, legs: 1, mood: 2 }, n), was);
});
test('it comes apart only when all three are really known', async () => {
  const s = await stage(); await rides(s, steady.slice(0, 5)); await nights(s, Array.from({ length: 20 }, (_, i) => night(-i))); let r = await get(s); assert.ok(r, 'a score there is'); assert.equal(r.parts, undefined, 'a watch and five rides: nothing’s known of their legs');
  await rides(s, steady); r = await get(s); whole(r); assert.deepEqual(made(r), ['A good night.', 'Your heart’s as usual.', 'Neither fresh nor tired.']); assert.deepEqual(r!.parts!.map((p) => p.got), [23, 19, r!.score - 42]);
  for (const via of ['token', 'app', 'ask'] as const) { const x = await get(s, key(via)); assert.ok(x); assert.equal(x.parts, undefined, via); assert.deepEqual(x, { score: r!.score, word: r!.word, say: r!.say }); }
  assert.equal((await check(s, { sleep: 1, legs: 1, mood: 1 }, key('token'))).ready?.parts, undefined); const mine = await check(s, { sleep: 1, legs: 1, mood: 1 }); whole(mine.ready); assert.ok(mine.ready?.parts); assert.deepEqual(mine.ready, await get(s));
  // a heart with no usual to set it beside, from a watch that says none of its own
  const t = await stage(); await rides(t, steady); await nights(t, [0, -1, -2].map((n) => ({ day: day(n), hrv: 60, rest: 48, minutes: 440 })), 'apple-health'); assert.equal((await get(t))!.parts, undefined); await check(t, { sleep: 1, legs: 1, mood: 1 }); assert.deepEqual(made(await get(t)), ['You slept 7 h 20.', 'You said you feel fine.', 'Neither fresh nor tired, and your legs are fine.']);
  // a night with no length to it, and one with no heart
  const u = await stage(); await rides(u, steady); await nights(u, Array.from({ length: 20 }, (_, i) => ({ ...night(-i), minutes: undefined }))); assert.equal((await get(u))!.parts, undefined); const v = await stage(); await rides(v, steady); await nights(v, Array.from({ length: 20 }, (_, i) => ({ day: day(-i), minutes: 420 }))); assert.equal((await get(v))!.parts, undefined);
  // and with only what they said, all three are; with training alone, none
  const w = await stage(); await check(w, { sleep: 0, legs: 2, mood: 0 }); r = await get(w); whole(r); assert.deepEqual(made(r), ['You slept badly.', 'You’re not feeling up to much.', 'Your legs are good.']); assert.deepEqual(r!.parts!.map((p) => p.got), [7, 8, 34]); await check(w, null); await rides(w, steady); assert.equal((await get(w))!.parts, undefined);
});
test('three short nights are said of their sleep, and a heart that’s out of its usual of their body', async () => {
  const s = await stage(), usually = Array.from({ length: 30 }, (_, i) => night(-i - 3)); await rides(s, steady); await nights(s, [...usually, ...[0, -1, -2].map((n) => night(n, { minutes: 375 }))]); let r = await get(s); whole(r); assert.deepEqual(made(r)!.slice(0, 2), ['You’ve had three short nights.', 'Your heart’s as usual.']); assert.equal(r!.parts![0]!.got, 12);
  await check(s, { sleep: 2, legs: 1, mood: 1 }); r = await get(s); whole(r); assert.equal(made(r)![0], 'You slept 6 h 15, and you said you slept well.'); assert.equal(r!.parts![0]!.got, 25); await check(s, { sleep: 0, legs: 1, mood: 1 }); r = await get(s); assert.equal(made(r)![0], 'You’ve had three short nights, and you said you slept badly.'); assert.equal(r!.parts![0]!.got, 1); await check(s, null);
  await nights(s, [night(0, { minutes: 310, hrv: 42, rest: 57 })]); r = await get(s); whole(r); assert.deepEqual(made(r)!.slice(0, 2), ['You slept 5 h 10.', 'Your heart rate variability is under its usual, and your resting heart rate is 9 over its usual.']); assert.deepEqual(r!.parts!.slice(0, 2).map((p) => p.got), [12, 1]);
  // (with nothing in the mood for it too there'd be less than nothing, so it's whole, with its reasons)
  await check(s, { sleep: 1, legs: 1, mood: 0 }); r = await get(s); assert.ok(r); assert.equal(r.parts, undefined); await check(s, null);
  await nights(s, [night(0, { rest: 57 }), night(-1), night(-2)]); r = await get(s); whole(r); assert.equal(made(r)![1], 'One reading’s out of its usual, but nothing else agrees with it.'); assert.equal(r!.parts![1]!.got, 19);
});
test('every mix of night, check and form that comes apart adds up, and no sentence says what isn’t so', () => {
  // (sixty nights before, that differ as people's do, and then a last week of each sort)
  const base = Array.from({ length: 70 }, (_, i) => ({ hrv: 60 + (i * 7) % 9 - 4, rhr: 48 + i % 3, sleep: (430 + (i * 13) % 40 - 20) * 60 })); let came = 0; const seen = new Set<string>();
  for (const hrv of [60, 46, 53, 75]) for (const rhr of [49, 50, 58]) for (const minutes of [300, 375, 420, 480]) for (const week of [60, 52]) for (const own of [true, false]) {
    const well = Object.fromEntries(base.map((b, i) => [wallOf(day(-i)), { ...b, ...(own ? { hrv_lo: 53, hrv_hi: 67 } : {}), ...(i < 7 ? { hrv: week + i % 2, ...(i < 3 ? { sleep: minutes * 60 } : {}) } : {}), ...(i ? {} : { hrv, rhr }) }])), n = nightSeen(well, wallOf(today))!, low = own ? 53 : 57, high = own ? 67 : 63, facts = [{ what: 'hrv' as const, now: hrv, low, high, ok: true }, { what: 'rest' as const, now: rhr, low: 48, high: 50, ok: true }];
    for (const c of [null, ...[0, 1, 2].flatMap((sleep) => [0, 1, 2].flatMap((legs) => [0, 1, 2].map((mood) => ({ sleep, legs, mood }))))]) for (const form of [null, ...Array.from({ length: 23 }, (_, i) => ({ form: i * 5 - 80, fitness: 50 }))]) {
      const r = readySaid(form, c, n, facts); whole(r); if (!r?.parts) continue; came++; const [sleep, body, legs] = r.parts.map((p) => p.say) as [string, string, string]; for (const x of [sleep, body, legs]) seen.add(x); assert.ok(form || c, 'legs from nothing');
      const as = /as usual/.test(body); assert.equal(as && (hrv < low || rhr > 50), false, body); if (/good night/.test(sleep)) assert.ok(minutes >= 420 && c?.sleep !== 0); assert.equal(/rested/.test(legs), !!form && form.form >= 5); assert.equal(/more than usual/.test(legs), !!form && form.form <= -5);
      // a sentence with a reason in it is where the points went, and one without cost nothing
      assert.equal(r.parts[1]!.got, 19 + (c?.mood === 0 ? -11 : c?.mood === 2 ? 7 : 0) + (/under its usual/.test(body) ? -10 : 0) + (/over its usual/.test(body) ? -8 : 0) + (/all week/.test(body) ? -8 : 0), body);
    }
  }
  assert.ok(came > 5000, `${came}`); assert.ok(seen.size > 30);
});
