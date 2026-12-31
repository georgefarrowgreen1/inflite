// A ride recorded with the iPhone app's own page over it (`can.native` 6): from before it starts until it's saved, with nothing touched but what that page offers.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser } from 'playwright'; import type { Paper } from '../../app/src/native/paper.ts'; import { isPaper } from '../../app/test/native-good.ts';
import { launch } from '../../tools/browser.mjs'; import { PHONE, device, join } from './people.ts'; import { stack, type Stack } from './stack.ts'; import { standIn } from './pretend.ts'; import type {} from './hands.ts';

const AT = '/fitness/record', FROM = { latitude: 54.41, longitude: -.87, accuracy: 5 }; let s: Stack, b: Browser;
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts' }), launch()]); }, { timeout: 120_000 }); after(async () => { await b?.close(); await s?.stop(); });

test('a ride from Start to saved, all of it by the app’s own page', { timeout: 100_000 }, async () => {
  const d = await device(b, s, { ...PHONE, geolocation: FROM, permissions: ['geolocation'] }), p = d.page, { account } = await join(d, await s.invite(), 'Maya'); d.context.setDefaultTimeout(15_000);
  await d.context.addInitScript(() => { sessionStorage.setItem('pretend.native', '6'); }); await d.context.addInitScript(standIn); await p.goto(AT);
  type Ride = Extract<Paper['parts'][number], { k: 'ride' }>; const ride = async (state: string, is: (r: Ride) => boolean = () => true): Promise<Paper & { ride: Ride }> => {
    let last: Paper | null = null; for (const end = Date.now() + 20_000; Date.now() < end; await p.waitForTimeout(150)) { last = await p.evaluate((at) => pretend.papers[at] ?? null, AT); const r = last?.parts.find((x): x is Ride => x.k === 'ride'); if (last && r?.state === state && is(r)) { isPaper(last); assert.doesNotMatch(JSON.stringify(last), /undefined|NaN|\[object/); return { ...last, ride: r }; } }
    throw new Error(`never ${state}: ${JSON.stringify(last)?.slice(0, 900)}`);
  }, press = (id: string, value?: string) => p.evaluate(([at, id, value]) => { pretend.says({ t: 'press', at, id, ...(value ? { value } : {}) }); }, [AT, id, value] as const);

  const ready = await ride('ready', (r) => r.signs?.some((x) => x.text === 'GPS good') ?? false); assert.equal(ready.look, 'plain'); assert.equal(ready.ride.sports!.on, 'ride'); assert.deepEqual(ready.ride.acts.map((a) => a.id), ['start']);
  await press('sport', 'run'); await ride('ready', (r) => r.sports!.on === 'run'); await press('sport', 'ride'); await ride('ready', (r) => r.sports!.on === 'ride');
  // (a strap they've used is joined with nothing pressed. What's only nearby is offered)
  const worn = await ride('ready', (r) => r.signs!.some((x) => x.glyph === 'heart' && x.text === '121')); assert.deepEqual(worn.ride.more!.sensors.map((x) => [x.title, x.act?.id]), [['Chest strap', 'forget:s1'], ['Pedals', 'use:s2']]);
  await press('start'); await ride('on'); for (let i = 1; i <= 14; i++) { await d.context.setGeolocation({ ...FROM, latitude: FROM.latitude + i * 10 / 111_195 }); await p.waitForTimeout(1000); }
  const on = await ride('on', (r) => r.cells?.find((c) => c.id === 'distance')?.value === '0.1'); assert.deepEqual(on.ride.faces, ['road', 'figures']); assert.ok(on.ride.land?.me, 'where they are'); assert.deepEqual(on.ride.acts.map((a) => a.id), ['lap', 'pause']);
  // (it's the page that records here, as it does indoors, and what their strap says is the app's to tell it)
  await ride('on', (r) => r.side?.some((x) => x.id === 'hr' && x.value === '121') ?? false);
  await p.evaluate(() => { sessionStorage.setItem('pretend.away', '1'); }); await ride('on', (r) => /Finding it again/.test(r.more?.sensors[0]?.detail ?? '')); await p.evaluate(() => { sessionStorage.removeItem('pretend.away'); }); await ride('on', (r) => r.more?.sensors[0]?.value === '121');
  await press('lap'); await ride('on', (r) => (r.more?.laps.length ?? 0) > 0); await press('spare'); await ride('on', (r) => r.dim === true); await press('wake'); await ride('on', (r) => !r.dim);
  await press('pause'); const paused = await ride('paused'); assert.match(paused.ride.pill!.text, /^Paused/); assert.deepEqual(paused.ride.acts.map((a) => a.id), ['finish', 'carryOn']); await press('carryOn'); await ride('on'); await press('pause'); await ride('paused');
  await press('finish'); const done = await ride('finished'); assert.equal(done.look, 'full'); assert.ok(done.ride.drawn, 'the way they went'); await press('felt', '7'); await ride('finished', (r) => r.felt?.on === 7); assert.equal(done.ride.felt!.words.length, 10);
  // (a very short one asks first, and that's only a word beside it: Save is still there)
  await press('save'); const db = await s.db('core'), find = () => db.prepare('SELECT i.title, a.effort FROM fit_activities a JOIN items i ON i.id = a.item WHERE a.account = ? AND i.deleted IS NULL').bind(account).all<{ title: string; effort: number | null }>().then((r) => r.results);
  let its = await find(); for (const end = Date.now() + 20_000; Date.now() < end && !its.length;) { await p.waitForTimeout(200); its = await find(); } assert.equal(its.length, 1); assert.deepEqual(d.errors, []);
});
