// Official warnings: who's in one and who isn't, what each service's own words become, what's kept, and that a service not answering is never taken for good news.
import { mock, test } from 'node:test'; import assert from 'node:assert/strict'; import { existsSync } from 'node:fs'; import { pathToFileURL } from 'node:url';
import type { Handlers } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts'; import { weatherViews } from '../src/views/weather.ts';
import { inside, kmFrom, nameOf, onClocks, outlineOf, polygon, shapeEa, shapeMeteoalarm, shapeNws, simplify, titleOf, warningsAt, warningsFor } from '../src/weather/warnings.ts';
import { BACTON, BERLIN, BRISTOL, HOUR, LONDON, NEW_YORK, alert, box, eaFloods, eaOutline, feeds, flood, nwsAlerts, ukFeed } from './feeds.ts'; import { ada, envWith, online } from './scene.ts';
const NOW = Date.UTC(2026, 9, 19, 9), MIN = 60e3, core = (env: Env) => tester('core', weatherViews as unknown as Handlers<'core', Env>, env), quiet = <T,>(run: () => Promise<T>): Promise<T> => { const m = mock.method(console, 'error', () => {}); return run().finally(() => m.mock.restore()); };
const ids = (r: { warnings: { id?: string }[] }) => r.warnings.map((w) => w.id), only = (asked: string[], part: string) => asked.filter((u) => u.includes(part)).length;
const kept = async (env: Env) => (await env.DB.prepare('SELECT key FROM cache ORDER BY key').all<{ key: string }>()).results.map((r) => r.key);

test('a drawn area, and whether a place is in it', () => {
  const sq = polygon(box(51.3, -.5, 51.7, .3))!; assert.deepEqual(sq.b, [51.3, -.5, 51.7, .3]); assert.ok(inside(51.51, -.13, sq)); assert.ok(!inside(51.45, -2.59, sq)); assert.ok(!inside(51.8, -.13, sq));
  const ell = polygon('0,0 0,2 1,2 1,1 2,1 2,0 0,0')!; assert.ok(inside(.5, 1.5, ell)); assert.ok(inside(1.5, .5, ell)); assert.ok(!inside(1.5, 1.5, ell), 'the notch in an L is outside it');
  for (const [s, why] of [['51,0 52,1', 'too few points'], ['51,0 52,x 53,1 51,0', 'not numbers'], ['91,0 52,1 53,1 91,0', 'off the globe'], [null, 'nothing'], ['51 52 53 54', 'half of each']] as const) assert.equal(polygon(s), null, why);
  const [hole, far] = [outlineOf({ type: 'MultiPolygon', coordinates: [[[[0, 50], [1, 50], [1, 51], [0, 50]]], [[[2, 50], [3, 50], [3, 51], [2, 50]], [['x']]]] }), kmFrom(50, 0, [])]; assert.equal(hole.length, 2); assert.equal(far, Infinity); assert.deepEqual(outlineOf(null), []);
  assert.equal(kmFrom(51.5, 0, [sq]), 0); const off = kmFrom(51.8, 0, [sq]); assert.ok(off > 11 && off < 11.3, String(off));
});
test('an outline is made light for the map, with its shape kept', () => {
  const p = Array.from({ length: 401 }, (_, k) => { const a = k / 400 * 2 * Math.PI, r = .5 + (k % 2 ? .0004 : 0); return [51.5 + r * Math.sin(a), -.1 + r * 1.6 * Math.cos(a)]; }).flat(), s = simplify(p), n = s.length / 2;
  assert.ok(n <= 120 && n >= 20, `${n} points`); assert.ok(s.every((v) => Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-6)); assert.deepEqual(s.slice(0, 2), s.slice(-2), 'still closed'); assert.deepEqual(simplify([1, 2, 3, 4, 5, 6, 1, 2]), [1, 2, 3, 4, 5, 6, 1, 2]);
  const rough = Array.from({ length: 4000 }, (_, k) => [50 + k / 1000, Math.sin(k) * .3]).flat(); assert.ok(simplify(rough).length / 2 <= 120);
});
test('cancelled, green and test ones never show, nor one that’s over, replaced, or not drawn', () => {
  const list = shapeMeteoalarm(ukFeed(NOW), NOW); assert.deepEqual(list.map((w) => w.id), ['ldn-rain', 'ldn-storm', 'brs-wind', 'brs-wind-again']); const rain = list[0]!;
  assert.deepEqual([rain.issuer, rain.via, rain.level, rain.type, rain.event, rain.impacts.length, rain.url], ['Met Office', 'MeteoAlarm', 2, 10, 'Yellow rain warning', 2, 'https://weather.example/warnings']); assert.equal(list[1]!.level, 3);
  assert.deepEqual(shapeMeteoalarm(null, NOW), []); assert.deepEqual(shapeMeteoalarm({ warnings: [{}, null, 7, { alert: { status: 'Actual', msgType: 'Alert', info: [] } }] }, NOW), []);
  assert.deepEqual(shapeNws(nwsAlerts(NOW), 40.71, -74.01, NOW).map((w) => w.id), ['nws-1']); assert.deepEqual(shapeEa(eaFloods(NOW)).map((w) => [w.event, w.level]), [['Flood alert', 2], ['Flood warning', 3]], 'one no longer in force is let go');
  assert.deepEqual(shapeEa({ items: [{ severityLevel: 1, floodAreaID: '../../secrets' }, null, { severityLevel: 2 }] }), [], 'an area’s id goes in an address');
});
test('what they say is made fit to read', () => {
  const said = (o: Parameters<typeof alert>[2]) => shapeMeteoalarm({ warnings: [alert('x', NOW, o)] }, NOW)[0]!, both = alert('m', NOW, { event: 'COASTAL EVENT', sender: 'MET Norway', web: 'javascript:alert(1)' }); both.alert.info.unshift({ ...both.alert.info[0]!, language: 'no', event: 'Kraftige vindkast' });
  const m = shapeMeteoalarm({ warnings: [both] }, NOW)[0]!; assert.deepEqual([m.event, m.issuer, m.url], ['Coastal event', 'MET Norway', null], 'the English one of several, its capitals calmed, and no link that isn’t one');
  assert.equal(said({ headline: 'Strong wind gusts, yellow level, Troms, 2026-10-19T04:00:00+00:00, 2026-10-19T19:00:00+00:00', description: 'locally strong wind gusts around 27-33 m/s. The wind will ease.' }).headline, 'Locally strong wind gusts around 27-33 m/s.');
  assert.equal(said({ headline: 'Flood warning yellow level for Troms 2026-10-19' }).headline, 'Flood warning yellow level for Troms'); assert.equal(said({ headline: 'Heavy rain may lead to flooding.', description: 'Rain will turn heavy.' }).headline, 'Heavy rain may lead to flooding.', 'one a person wrote stays');
  const long = said({ impacts: ['Roads may be closed, and there could be a lot of water on the road. '.repeat(15)] }).impacts[0]!; assert.ok(long.length <= 700 && /\s\S+…$/.test(long), long.slice(-40)); assert.equal(said({ sender: 'The Office for Weather and All Other Kinds of Water' }).issuer, 'The Office for Weather and All…');
  const [us] = shapeNws(nwsAlerts(NOW), 40.71, -74.01, NOW); assert.equal(us!.headline, 'West winds 20 to 30 mph with gusts up to 50 mph.', 'not its headline in capitals'); assert.equal(us!.url, 'https://forecast.weather.gov/MapClick.php?lat=40.71&lon=-74.01');
  assert.equal(shapeEa({ items: [flood('A1', 1, NOW)] })[0]!.onset, '2026-10-19T07:00:00Z', 'its times are UTC, and don’t say so');
  const [rain, storm] = shapeMeteoalarm(ukFeed(NOW), NOW); assert.deepEqual([titleOf(rain!), nameOf(rain!), nameOf(storm!), nameOf(us!), nameOf(shapeEa(eaFloods(NOW))[1]!)], ['Rain warning', 'Yellow rain warning', 'Amber thunderstorm warning', 'Wind advisory', 'Flood warning'], 'only colours the service uses itself are said'); assert.equal(titleOf({ event: 'Yellow', via: 'MeteoAlarm' }), 'Yellow');
  const flag = shapeNws({ features: [{ ...nwsAlerts(NOW).features[0]!, properties: { ...nwsAlerts(NOW).features[0]!.properties, event: 'Red Flag Warning' } }] }, 40.71, -74.01, NOW)[0]!; assert.deepEqual([titleOf(flag), nameOf(flag)], ['Red Flag Warning', 'Red flag warning'], 'which is its name, not how bad it is');
});
test('a warning is shown only inside its drawn area, the worst first, and once', async () => {
  const env = envWith(); await online(feeds(NOW), async () => {
    const london = await warningsAt(env, LONDON, NOW); assert.deepEqual(ids(london), ['ldn-storm', 'ldn-rain']); assert.deepEqual([london.missing, london.uncovered], [[], false]); assert.ok(london.warnings.every((w) => w.src === 'meteoalarm:united-kingdom' && !('polys' in w) && w.areas.length === 1 && w.areas[0]!.length >= 8 && w.areas[0]!.length <= 240));
    assert.deepEqual(ids(await warningsAt(env, BRISTOL, NOW)), ['brs-wind'], 'given out twice, shown once'); assert.deepEqual(ids(await warningsAt(env, { lat: 53.8, lon: -1.55 }, NOW)), [], 'and Leeds isn’t in any');
    const ny = await warningsAt(env, NEW_YORK, NOW); assert.deepEqual(ids(ny), ['nws-1']); assert.deepEqual(ny.warnings[0]!.areas, [[40.68, -74.06, 40.68, -73.93, 40.88, -73.93, 40.88, -74.06, 40.68, -74.06]]);
    assert.deepEqual([51.6995, 51.7005].map((lat) => inside(lat, 0, polygon(box(51.3, -.5, 51.7, .3))!)), [true, false]); assert.deepEqual([ids(await warningsAt(env, { lat: 51.7005, lon: 0 }, NOW)), ids(await warningsAt(env, { lat: 51.6995, lon: 0 }, NOW)).length], [[], 2], 'by where they are, not by the kilometre that’s asked about');
    assert.deepEqual(ids(await warningsAt(env, LONDON, NOW + 28 * HOUR)), ['ldn-storm'], 'one that’s run out since is gone, whenever it was read');
  });
});
test('a flood is shown where its area is, or within 3 km, and with no end it stays while it’s listed', async () => {
  const env = envWith(); let items = [...eaFloods(NOW).items, flood('054WAFNEARX', 3, NOW)]; await online((u) => feeds(NOW, { floods: { items } })(u), async (asked) => {
    const r = await warningsAt(env, BACTON, NOW); assert.deepEqual(ids(r), ['ea-054FWCBACTN-2', 'ea-054WAFNEARX-3'], 'not the one 10 km off'); assert.equal(r.warnings[0]!.expires, null); assert.ok(r.warnings[0]!.areas[0]!.length >= 8); assert.equal(only(asked, '/polygon'), 3);
    assert.equal(ids(await warningsAt(env, BACTON, NOW + 3 * 24 * HOUR)).length, 2); assert.equal(only(asked, '/polygon'), 3, 'an outline’s kept a week'); items = []; assert.deepEqual(ids(await warningsAt(env, BACTON, NOW + 4 * 24 * HOUR)), []);
  });
});
test('the worst floods close by are looked at first, and an area that can’t be read is said to be missing', () => quiet(async () => {
  const items = [...Array.from({ length: 50 }, (_, i) => flood(`FAR${i}`, 3, NOW)), flood('054FWCBACTN', 1, NOW)], far = (id: string) => eaOutline(id === '054FWCBACTN' ? id : '054WAFARAWY');
  await online(feeds(NOW, { floods: { items }, outline: far }), async (asked) => { const r = await warningsAt(envWith(), BACTON, NOW); assert.deepEqual(ids(r), ['ea-054FWCBACTN-1']); assert.deepEqual(r.missing, ['floods']); assert.equal(only(asked, '/polygon'), 40); });
  const env = envWith(); let down = true; await online((u) => down && u.pathname.includes('054WAFARAWY') ? undefined : feeds(NOW)(u), async () => {
    const r = await warningsAt(env, BACTON, NOW); assert.deepEqual(ids(r), ['ea-054FWCBACTN-2']); assert.deepEqual(r.missing, ['floods'], 'it might have been the one they’re in'); down = false; assert.deepEqual((await warningsAt(env, BACTON, NOW + 61e3)).missing, [], 'and it’s asked again in a minute');
  });
  await online(feeds(NOW, { outline: () => ({ features: [] }) }), async () => { assert.deepEqual((await warningsAt(envWith(), BACTON, NOW)).missing, ['floods'], 'nothing drawn isn’t nowhere'); });
}));
test('England’s floods are asked for once, whoever’s looking, and an area’s found however far it reaches from its middle', () => quiet(async () => {
  const env = envWith(), wide = (id: string) => id === 'LONG' ? { type: 'Polygon', coordinates: [[[.5, 52.8], [1.5, 52.8], [1.5, 52.9], [.5, 52.9], [.5, 52.8]]] } : { type: 'Polygon', coordinates: [[[-3, 50], [-2.9, 50], [-2.9, 50.1], [-3, 50]]] }, items = [flood('LONG', 3, NOW), flood('DEVON', 1, NOW), flood('NEW', 2, NOW)], areas = { items: [{ notation: 'LONG', lat: 52.85, long: .6 }, { notation: 'DEVON', lat: 50.05, long: -2.95 }] };
  await online(feeds(NOW, { floods: { items }, areas, outline: wide }), async (asked) => {
    const r = await warningsAt(env, BACTON, NOW); assert.deepEqual([ids(r), r.missing], [['ea-LONG-3'], []], 'its middle’s 59 km off'); assert.equal(only(asked, 'DEVON'), 0, 'one that’s nowhere near isn’t read'); assert.equal(only(asked, 'NEW'), 1, 'one that isn’t on the list of areas is');
    await warningsAt(env, { lat: 52.6, lon: 1.3 }, NOW + MIN); await warningsAt(env, LONDON, NOW + MIN); assert.equal(asked.filter((u) => u.endsWith('/floods')).length, 1); assert.equal(only(asked, '/polygon'), 2, 'nor are those read again'); assert.equal(only(asked, '/floodAreas?'), 1);
    asked.length = 0; await warningsAt(env, BACTON, NOW + 6 * MIN); assert.equal(only(asked, 'environment.data'), 1, 'and only what’s in force is asked for again');
  });
  // (one with nothing drawn is only missing from what’s known where it might reach)
  await online(feeds(NOW, { floods: { items: [flood('BLANK', 3, NOW)] }, areas: { items: [{ notation: 'BLANK', lat: 52.86, long: 1.4 }] }, outline: () => ({ features: [] }) }), async () => { const e = envWith(); assert.deepEqual((await warningsAt(e, BACTON, NOW)).missing, ['floods']); assert.deepEqual((await warningsAt(e, { lat: 52.2, lon: .9 }, NOW)).missing, []); });
}));
test('which of them couldn’t be checked is said', () => quiet(async () => {
  const said = async (o: Parameters<typeof feeds>[1]) => { let r: unknown; await online(feeds(NOW, o), async () => { const { checked, unread } = await warningsFor(envWith(), LONDON, NOW, 'in'); r = [checked, unread]; }); return r; };
  assert.deepEqual([await said({}), await said({ floods: undefined }), await said({ uk: undefined })], [[true, undefined], [false, 'floods'], [false, undefined]]);
}));
test('one source failing leaves the others, and says so', () => quiet(async () => {
  for (const floods of [undefined, new Response('<p>Sorry</p>'), { error: 'Busy' }, new Response('', { status: 404 })]) await online(feeds(NOW, { floods }), async () => { const r = await warningsAt(envWith(), LONDON, NOW); assert.deepEqual(ids(r), ['ldn-storm', 'ldn-rain']); assert.deepEqual(r.missing, ['floods']); assert.equal(r.uncovered, false); });
  await online(feeds(NOW, { uk: undefined }), async () => { const r = await warningsAt(envWith(), BACTON, NOW); assert.deepEqual(ids(r), ['ea-054FWCBACTN-2']); assert.deepEqual(r.missing, ['meteoalarm:united-kingdom']); });
}));
test('all failing isn’t none in force', () => quiet(async () => {
  await online(() => undefined, async () => {
    await assert.rejects(warningsAt(envWith(), LONDON, NOW), /Official warnings couldn’t be checked/); assert.deepEqual(await warningsFor(envWith(), LONDON, NOW, 'in'), { warnings: [], checked: false, covered: true }); assert.deepEqual(await core(envWith()).ok(null, 'weather.warnings', { query: LONDON }), { warnings: [], checked: false, covered: true });
  });
}));
test('what was in force stands while its source is down, and isn’t asked about again for a minute', () => quiet(async () => {
  const env = envWith(); let up = true; await online((u) => up ? feeds(NOW)(u) : undefined, async (asked) => {
    await warningsAt(env, LONDON, NOW); up = false; asked.length = 0; const r = await warningsAt(env, LONDON, NOW + 6 * MIN); assert.deepEqual(ids(r), ['ldn-storm', 'ldn-rain']); assert.deepEqual(r.missing, [], 'minutes ago is as good as checked'); assert.equal(asked.length, 2);
    assert.deepEqual(ids(await warningsAt(env, LONDON, NOW + 6.5 * MIN)), ['ldn-storm', 'ldn-rain']); assert.equal(asked.length, 2); await warningsAt(env, LONDON, NOW + 8 * MIN); assert.equal(asked.length, 4); assert.deepEqual((await warningsAt(env, LONDON, NOW + 36 * MIN)).missing, ['meteoalarm:united-kingdom', 'floods'], 'half an hour on, there may be more by now');
    assert.deepEqual(ids(await warningsAt(env, LONDON, NOW + 7 * HOUR)), ['ldn-storm'], 'the one that ran out meanwhile isn’t said'); await assert.rejects(warningsAt(env, LONDON, NOW + 13 * HOUR), /couldn’t be checked/); up = true; assert.deepEqual((await warningsAt(env, LONDON, NOW + 14 * HOUR)).missing, []);
  });
}));
test('a source that’s slow doesn’t keep anyone waiting: what it said last will do, and what it says late is kept', () => quiet(async () => {
  let go = () => {}; const env = envWith(), kept: Promise<unknown>[] = [], soon = { ms: 40, later: (p: Promise<unknown>) => { kept.push(p); } }, till = new Promise<void>((ok) => { go = ok; }); await online(feeds(NOW), async (asked) => {
    await warningsAt(env, BRISTOL, NOW); const quick = globalThis.fetch; globalThis.fetch = (async (u: string) => { if (u.includes('meteoalarm') || u.endsWith('/floods')) await till; return quick(u); }) as typeof fetch;
    const r = await warningsAt(env, BRISTOL, NOW + 6 * MIN, { soon }); assert.deepEqual(ids(r), ['brs-wind']); assert.deepEqual(r.missing, [], 'what it said six minutes ago will do'); await assert.rejects(warningsAt(envWith(), LONDON, NOW, { soon }), /couldn’t be checked/, 'and with nothing from before, that isn’t none');
    go(); await Promise.all(kept); asked.length = 0; const after = await warningsAt(env, BRISTOL, NOW + 7 * MIN); assert.deepEqual([ids(after), after.missing, asked], [['brs-wind'], [], []], 'slow isn’t down, so nobody after them is held off');
  });
}));
test('weather.warnings waits for no slow service either', { timeout: 9000 }, () => quiet(async () => {
  const kept: Promise<unknown>[] = [], env = envWith(); let go = () => {}; const till = new Promise<void>((ok) => { go = ok; }); await online(feeds(NOW), async () => {
    const quick = globalThis.fetch; globalThis.fetch = (async (u: string) => { if (u.includes('meteoalarm')) await till; return quick(u); }) as typeof fetch;
    const ask = () => weatherViews['weather.warnings']({ env, actor: null, query: LONDON, now: new Date(NOW), later: (p: Promise<unknown>) => { kept.push(p); } } as never); assert.deepEqual(await ask(), { warnings: [], checked: false, covered: true });
    go(); await Promise.all(kept); assert.deepEqual((await ask()).warnings.map((w) => w.id), ['ldn-storm', 'ldn-rain'], 'and what came late is there for the next');
  });
}));
test('a place that no source speaks for is said to be uncovered, and nobody’s asked', async () => {
  const env = envWith(); await online(feeds(NOW), async (asked) => {
    assert.deepEqual(await warningsAt(env, BERLIN, NOW), { warnings: [], missing: [], uncovered: true }); assert.deepEqual(asked, []); const toronto = { lat: 43.65, lon: -79.38 };
    assert.deepEqual(await warningsAt(env, toronto, NOW), { warnings: [], missing: [], uncovered: true }, 'in a box, but the service says it isn’t on its map'); assert.deepEqual(await warningsFor(env, toronto, NOW, 'in'), { warnings: [], checked: false, covered: false }); assert.equal(asked.length, 1);
  });
  // (a box round one country takes in some of the next)
  const none = { warnings: [], checked: true, covered: true }; for (const z of ['Europe/London', 'Europe/Oslo', 'America/New_York', 'America/Indiana/Knox', 'Pacific/Honolulu', 'Etc/GMT', 'UTC']) assert.equal(onClocks(none, z), none, z);
  for (const z of ['Europe/Dublin', 'Europe/Paris', 'Europe/Copenhagen', 'Europe/Helsinki', 'America/Toronto', 'America/Tijuana']) assert.deepEqual(onClocks(none, z), { warnings: [], checked: false, covered: false }, z);
  const one = { ...none, warnings: [{ title: 'Wind warning', level: 'amber' as const, from: new Date(NOW).toISOString(), text: '' }] }; assert.equal(onClocks(one, 'Europe/Dublin'), one, 'one that reaches over a border is still told');
});
test('the same feed is asked once for two places, and only to a kilometre', async () => {
  const env = envWith(); await online(feeds(NOW), async (asked) => {
    await warningsAt(env, { lat: 51.51234, lon: -.12987 }, NOW); await warningsAt(env, BRISTOL, NOW + MIN); assert.equal(only(asked, 'meteoalarm'), 1); assert.ok(asked.every((u) => !/51\.|0\.1|-2\.5/.test(u)), 'and neither’s told where anyone is'); assert.ok(asked.every((u) => !/\d\.\d{3}/.test(u)));
    await warningsAt(env, { lat: 51.5149, lon: -.1349 }, NOW + 2 * MIN); assert.equal(asked.length, 3, 'nothing for the same kilometre'); await warningsAt(env, LONDON, NOW + 6 * MIN); assert.equal(only(asked, 'meteoalarm'), 2, 'five minutes on, it is'); assert.deepEqual((await kept(env)).filter((k) => /51\.51\d/.test(k)), []);
  });
  await online(feeds(NOW), async (asked) => { const asking = new Map(), env2 = envWith(); await Promise.all([LONDON, BRISTOL, BACTON].map((s) => warningsAt(env2, s, NOW, { asking }))); assert.equal(only(asked, 'meteoalarm'), 1, 'nor at the same moment, for someone with several'); });
  await online(feeds(NOW), async (asked) => { const env0 = { ...envWith(), WARN_TTL: '0', METEOALARM_URL: 'https://feeds.meteoalarm.org' }; await warningsAt(env0, LONDON, NOW); await warningsAt(env0, LONDON, NOW); assert.equal(only(asked, 'meteoalarm'), 2); assert.deepEqual(await kept(env0), []); });
});
test('strangers can’t have a service asked about more than 300 new places a day, and that takes nothing from anyone signed in', async () => {
  const env = envWith(), day = '2026-10-19', at = (i: number) => ({ lat: 35 + i / 100, lon: -100 }), one = (i: number, now = NOW, stranger = true) => warningsAt(env, at(i), now, { stranger }); await online(feeds(NOW, { nws: { features: [] } }), async (asked) => {
    for (let i = 0; i < 300; i++) await one(i); assert.equal(asked.length, 300); assert.equal((await kept(env)).filter((k) => k.startsWith(`spots:${day}:nws:`)).length, 300);
    await assert.rejects(one(300), /couldn’t be checked/); assert.deepEqual(await warningsFor(env, at(301), NOW, 'out'), { warnings: [], checked: false, covered: true }); assert.equal(asked.length, 300);
    assert.deepEqual((await one(7, NOW + 6 * MIN)).missing, [], 'one it’s been asked about already isn’t new'); assert.deepEqual((await one(300, NOW, false)).missing, [], 'someone signed in is never held up by it'); assert.deepEqual((await one(300)).missing, [], 'and what they had read is there for anyone'); assert.deepEqual((await one(301, NOW + 24 * HOUR)).missing, [], 'tomorrow’s another day');
    asked.length = 0; assert.deepEqual((await warningsAt(env, LONDON, NOW, { stranger: true })).missing, [], 'nor is it the other service’s room');
  });
});
test('a feed of 5 MB on a stormy day is read in time, and one too big to keep is used all the same', () => quiet(async () => {
  const env = envWith(), far = (n: number, o: object) => Array.from({ length: n }, (_, i) => alert(`far-${i}`, NOW, { polygon: box(58, -6, 58.4, -5), event: `Yellow wind warning ${i}`, ...o })), feed = (...w: unknown[]) => ({ warnings: [...ukFeed(NOW).warnings, ...w] });
  const over = feed(...far(900, { description: 'Over. '.repeat(900), expires: NOW - HOUR })); assert.ok(JSON.stringify(over).length > 5e6); const from = performance.now(); assert.equal(shapeMeteoalarm(over, NOW).length, 4); assert.ok(performance.now() - from < 3000);
  await online(feeds(NOW, { uk: over }), async () => { assert.deepEqual(ids(await warningsAt(env, LONDON, NOW)), ['ldn-storm', 'ldn-rain']); assert.ok((await kept(env)).includes('feed:united-kingdom')); });
  const env2 = envWith(); await online(feeds(NOW, { uk: feed(...far(600, { description: 'Strong winds. '.repeat(280) })) }), async (asked) => { assert.deepEqual(ids(await warningsAt(env2, LONDON, NOW)), ['ldn-storm', 'ldn-rain']); assert.ok(!(await kept(env2)).includes('feed:united-kingdom')); await warningsAt(env2, LONDON, NOW); assert.equal(only(asked, 'meteoalarm'), 2); });
}));
test('what’s written down when one fails names the source, and never the place', async () => {
  const said: string[] = [], m = mock.method(console, 'error', (s: string) => { said.push(s); }); try { await online(() => undefined, async () => { await assert.rejects(warningsAt(envWith(), BACTON, NOW)); await assert.rejects(warningsAt(envWith(), NEW_YORK, NOW)); }); } finally { m.mock.restore(); }
  assert.deepEqual(said.map((s) => (JSON.parse(s) as { where: string; status: number }).where).sort(), ['warnings:feed:floods', 'warnings:feed:nws', 'warnings:feed:united-kingdom', 'warnings:floodareas']); assert.ok(said.every((s) => /"status":503/.test(s) && !/52\.86|40\.71/.test(s)));
});
test('weather.warnings: signed out too, with where each covers', async () => {
  await online(feeds(Date.now()), async () => {
    const env = envWith(), r = await core(env).ok(null, 'weather.warnings', { query: LONDON }); assert.deepEqual(r.warnings.map((w) => [w.id, w.title, w.level, w.issuer, !!w.to, w.areas.length]), [['ldn-storm', 'Thunderstorm warning', 'amber', 'Met Office', true, 1], ['ldn-rain', 'Rain warning', 'yellow', 'Met Office', true, 1]]); assert.deepEqual([r.checked, r.covered], [true, true]);
    const [f] = (await core(env).ok(ada, 'weather.warnings', { query: BACTON })).warnings; assert.deepEqual([f!.title, f!.level, f!.to], ['Flood warning', 'amber', undefined]); assert.deepEqual(await core(env).ok(null, 'weather.warnings', { query: BERLIN }), { warnings: [], checked: false, covered: false });
  });
});
// The first generation's own reading of the same, wherever its repository is beside this one.
const beside = new URL('../../../../../georgefarrowgreen/', import.meta.url), was = new URL('functions/_wxwarn.js', process.env.GF_ROOT ? pathToFileURL(`${process.env.GF_ROOT}/`) : beside);
test('two hundred made-up feeds are read just as the first generation reads them', { skip: !existsSync(was) && 'the first generation isn’t beside this' }, async () => {
  type Was = Record<'shapeMeteoalarm' | 'shapeNws' | 'shapeEa' | 'outlineOf' | 'simplify' | 'polygon' | 'kmFrom' | 'inside', (...a: unknown[]) => unknown>; const old = await import(was.href) as Was; let seed = 7; const any = () => (seed = seed * 16807 % 2147483647) / 2147483647, of = <T,>(x: T[]) => x[Math.floor(any() * x.length)]!, plain = (x: unknown) => JSON.parse(JSON.stringify(x, (k, v: unknown) => k === 'open' ? undefined : v)) as unknown;
  const words = ['', 'Yellow wind warning', 'COASTAL EVENT', 'Heavy rain, 2026-10-19T04:00:00+00:00', 'rain is on its way. Take care!', 'Very wet. '.repeat(500), '* WHAT...Gusts\nof 50 mph.\n\n* WHERE...Here.', 'Cancelled: fog'], outline = () => { const s = 50 + any() * 4, w = -5 + any() * 6, n = 3 + Math.floor(any() * 300); return Array.from({ length: n }, (_, i) => `${s + Math.sin(i / n * 6.28) * (.3 + any() / 10)},${w + Math.cos(i / n * 6.28)}`).join(' '); };
  for (let k = 0; k < 200; k++) {
    const feed = { warnings: Array.from({ length: 6 }, (_, i) => alert(`w${i}`, NOW, { msgType: of(['Alert', 'Update', 'Cancel']), status: of(['Actual', 'Actual', 'Test']), references: of(['', '', `s,w${Math.floor(any() * 6)},t`]), level: of(['1; green', '2; yellow', '3; orange', '4; red', '', '9']), type: of(['1; Wind', '10; Rain', '']), event: of(words), headline: of(words), description: of(words), instruction: of(words), impacts: [of(words)], area: of(words), sender: of(['UK Met Office', 'SMHI', 'Somebody Else Entirely With a Long Name', '']), web: of(['https://a.example/x', 'http://a.example', 'ftp://a', '']), onset: NOW + (any() - .5) * 30 * HOUR, expires: NOW + (any() - .3) * 30 * HOUR, polygon: of([outline(), outline(), 'x', null]), language: of(['en', 'no']) })) };
    const mine = shapeMeteoalarm(feed, NOW); assert.deepEqual(plain(mine), plain(old.shapeMeteoalarm(feed, NOW)), `feed ${k}`);
    const us = { features: Array.from({ length: 4 }, (_, i) => { const x = nwsAlerts(NOW).features[0]!; return { ...x, geometry: of([x.geometry, null]), properties: { ...x.properties, id: `n${i}`, severity: of(['Extreme', 'Severe', 'Moderate', 'Unknown']), status: of(['Actual', 'Test']), messageType: of(['Alert', 'Cancel']), event: of(words), description: of(words), headline: of(words), ends: of([null, new Date(NOW + (any() - .3) * 9 * HOUR).toISOString()]) } }; }) }; assert.deepEqual(plain(shapeNws(us, 40.71, -74.01, NOW)), plain(old.shapeNws(us, 40.71, -74.01, NOW)), `alerts ${k}`);
    const ea = { items: Array.from({ length: 4 }, (_, i) => flood(`F${i}`, 1 + Math.floor(any() * 5), NOW, { description: of(['', 'The river']), message: of(words), timeSeverityChanged: of([null, '2026-10-19T04:00:00', '2026-10-19T04:00:00+01:00']) })) }; assert.deepEqual(plain(shapeEa(ea).map(({ polys: _, ...w }) => w)), plain(old.shapeEa(ea)), `floods ${k}`);
    for (const w of mine) { const [lat, lon] = [50 + any() * 4, -5 + any() * 6]; for (const r of w.polys) { assert.equal(inside(lat, lon, r), old.inside(lat, lon, r)); assert.deepEqual(simplify(r.p), old.simplify(r.p)); } assert.equal(kmFrom(lat, lon, w.polys), old.kmFrom(lat, lon, w.polys)); }
  }
  for (const id of ['054FWCBACTN', 'NOWHERE']) assert.deepEqual(outlineOf(eaOutline(id)), old.outlineOf(eaOutline(id)));
});
