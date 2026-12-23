// Finding a company or a fund, and headlines about it: what's asked, how it's put in order, whose it is, and what's said when nobody answers.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Refused, type NewItem } from '@inflite/contract'; import { tester } from '@inflite/server/testing.ts'; import type { Handlers } from '@inflite/server';
import type { Env } from '../src/env.ts'; import { heldBy, type Chart, type Found, type Kept, type Kind, type Prices, type Story, type Why } from '../src/prices/index.ts';
import { findWith, headlines, search, theirs } from '../src/views/find.ts'; import { market } from '../../../tools/older/prices.mjs'; import { handlers } from '../src/handlers.ts'; import { ada, add, addAll, ctx, envWith, maya, online, shared, tom } from './scene.ts';

type Asks = Pick<Prices, 'news' | 'chart' | 'find' | 'stories' | 'named'>; const NOW = Date.now(), kept = <T>(value: T): Kept<T> => ({ value, at: NOW, stale: false });
const f = (symbol: string, name: string, where = 'London', kind: Kind = 'share'): Found => ({ symbol, name, kind, where, currency: where === 'London' ? 'GBP' : 'USD' });
const chart = (symbol: string, name: string, kind: Kind = 'share', price: number | null = 2): Chart => ({ symbol, name, kind, currency: 'GBP', where: 'London', zone: 'Europe/London', price, before: 2, time: NOW, day: null, year: null, hours: null, range: 'day', points: [] });
const story = (title: string, url: string, about: string[] = [], at = NOW - 60e3): Story => ({ title, url: `https://news.example/${url}`, by: 'The Example', at, about });
const down = () => new Refused('source_down', 'Prices aren’t answering. Try again in a few minutes.');
/** Somebody who gives prices, with only these in it. What was asked is in `asked`, in order. */
function giver(o: { find?: Record<string, Found[] | Error>; charts?: Record<string, Chart | Error>; news?: boolean; stories?: Record<string, Story[] | Error | Promise<Story[]>> } = {}): Asks & { asked: string[] } {
  const asked: string[] = [], give = async <T>(what: string, why: Why, v: T | Error | Promise<T>) => { asked.push(`${what} ${why}`); if (v instanceof Error) throw v; return kept(await v); };
  return { asked, news: o.news ?? true, find: (w, why = 'looking') => give(`find ${w}`, why, o.find?.[w] ?? []), chart: (s, r, why = 'looking') => give(`chart ${s} ${r}`, why, o.charts?.[s] ?? null as Chart | null), named: async (s, why = 'looking') => (await give(`named ${s}`, why, o.charts?.[s] ?? null as Chart | null)).value, stories: (w, why = 'looking') => give(`stories ${w}`, why, o.stories?.[w] ?? []) };
}
const names = (all: { symbol: string }[]) => all.map((x) => x.symbol), core = (env: Env, asks: Asks) => tester('core', findWith(() => asks) as unknown as Handlers<'core', Env>, env);
const holding = (title: string, symbol: string, data: Record<string, unknown> = {}): NewItem => ({ type: 'money', title, data: { kind: 'holding', amount: 100_00, currency: 'GBP', units: 10, symbol, ...data } } as NewItem);
const follow = (title: string, symbol: string): NewItem => ({ type: 'money', title, data: { kind: 'watch', amount: 0, currency: 'GBP', symbol } });

/* ---- finding ---- */
test('a name is asked for once, as one question however it’s typed', async () => {
  const g = giver({ find: { 'rolls royce': [f('RR.L', 'Rolls-Royce'), f('RYCEY', 'Rolls-Royce', 'OTC')] } });
  assert.deepEqual(names(await search(g, 'Rolls  Royce ')), ['RR.L', 'RYCEY']); await search(g, 'rolls\u200b royce'); assert.deepEqual(g.asked, ['find rolls royce looking', 'find rolls royce looking']);
  const phone = giver(); await search(phone, 'Sainsbury’s'); assert.deepEqual(phone.asked, ["find sainsbury's looking"], 'a phone’s curly apostrophe is an apostrophe');
});
test('with nothing found, it’s asked again without the words people add', async () => {
  const g = giver({ find: { 'city of london': [f('CTY.L', 'City of London', 'London', 'trust')] } }); assert.deepEqual(names(await search(g, 'The City of London Investment Trust plc')), ['CTY.L']); assert.deepEqual(g.asked, ['find the city of london investment trust plc looking', 'find city of london looking']);
  const none = giver(); assert.deepEqual(await search(none, 'plc'), []); assert.equal(none.asked.length, 1, 'with nothing left, it isn’t asked for nothing');
});
test('a symbol typed as it’s said finds London’s, first, and only looks when it wasn’t there', async () => {
  const g = giver({ find: { jam: [f('JAMF', 'Jamf', 'Nasdaq'), f('JAM', 'Jam City', 'NYSE')] }, charts: { 'JAM.L': chart('JAM.L', 'JPMorgan American', 'trust') } });
  assert.deepEqual(names(await search(g, 'JAM')), ['JAM.L', 'JAM', 'JAMF']); assert.deepEqual(g.asked, ['find jam looking', 'chart JAM.L day looking']);
  const had = giver({ find: { 'bp.': [f('BP', 'BP', 'NYSE'), f('BP.L', 'BP')] } }); assert.deepEqual(names(await search(had, 'BP.')), ['BP.L', 'BP']); assert.equal(had.asked.length, 1);
  const lon = giver({ find: { rr: [f('RR.L', 'Rolls-Royce')] } }); assert.deepEqual(names(await search(lon, 'LON:RR')), ['RR.L']);
  const full = giver({ charts: { 'BT-A.L': chart('BT-A.L', 'BT') } }); assert.deepEqual(names(await search(full, 'bt-a.l')), ['BT-A.L']); assert.deepEqual(full.asked, ['find bt-a.l looking', 'chart BT-A.L day looking']);
});
test('an exchange that’s named is the one that’s meant, and a class of share is found as its exchange writes it', async () => {
  const g = giver({ find: { next: [f('NEXT', 'NextDecade', 'Nasdaq')] }, charts: { 'NEXT.L': chart('NEXT.L', 'Somebody in London'), KSTL: chart('KSTL', 'Kestrel Robotics') } });
  assert.deepEqual(names(await search(g, 'NASDAQ:NEXT')), ['NEXT']); assert.deepEqual(names(await search(g, 'nasdaq: kstl')), ['KSTL']); assert.ok(!g.asked.some((x) => x.includes('.L')), 'London isn’t asked');
  for (const q of ['BT.A', 'LON:BT.A', 'bt-a', 'BT.A.L']) assert.deepEqual(names(await search(giver({ charts: { 'BT-A.L': chart('BT-A.L', 'BT') } }), q)), ['BT-A.L'], q);
});
test('a class of share that isn’t found as it’s said is asked for as its exchange writes it, wherever it’s sold', async () => {
  const g = giver({ find: { 'brk-b': [f('BRK-B', 'Berkshire Hathaway', 'NYSE')] } }); assert.deepEqual(names(await search(g, 'BRK.B')), ['BRK-B']); assert.deepEqual(g.asked, ['find brk.b looking', 'find brk-b looking', 'chart BRK-B.L day looking']);
});
test('a long name, several words, or a name with a hyphen or a dot in it, is never tried as a symbol: that would use up someone’s day', async () => {
  for (const q of ['Tesco', 'Marks and Spencer', 'Rolls-Royce', 'Co-op', 'Amazon.com']) { const g = giver(); await search(g, q); assert.deepEqual(g.asked, [`find ${q.toLowerCase()} looking`]); }
});
test('its very name comes before a symbol somewhere else that’s spelt the same', async () => assert.deepEqual(names(await search(giver({ find: { next: [f('NEXT', 'NextDecade', 'Nasdaq'), f('NXT.L', 'Next')] } }), 'Next')), ['NXT.L', 'NEXT']));
test('one that has no price, or can’t be asked about, isn’t offered; nor is one twice, nor more than twelve', async () => {
  assert.deepEqual(await search(giver({ charts: { 'ZZZ.L': chart('ZZZ.L', 'Gone', 'share', null) } }), 'zzz'), []);
  const many = [f('AB C', 'Spaces'), f('X'.repeat(21), 'Long'), f('acme.l', 'Acme'), f('ACME.L', 'Acme'), ...Array.from({ length: 20 }, (_, i) => f(`A${i}.L`, `Acme ${i}`))], out = await search(giver({ find: { 'acme works': many } }), 'acme works'); assert.equal(out.length, 12); assert.deepEqual(names(out).slice(0, 2), ['ACME.L', 'A0.L']);
});
test('what isn’t letters or figures isn’t sent to anyone', async () => { const g = giver(); assert.deepEqual(await search(g, ' \u200b… '), []); assert.deepEqual(g.asked, []); });
test('nobody answering is said, never “nothing found”; and what was found is still given when a second look isn’t', async () => {
  await assert.rejects(search(giver({ find: { tesco: down() } }), 'tesco'), { code: 'source_down' });
  await assert.rejects(search(giver({ charts: { 'JAM.L': new Refused('slow_down', 'Enough for today.') } }), 'jam'), { code: 'slow_down' });
  assert.deepEqual(names(await search(giver({ find: { jam: [f('JAMF', 'Jamf', 'Nasdaq')] }, charts: { 'JAM.L': down() } }), 'jam')), ['JAMF']);
});
test('money.find says which are already theirs: only what they can see, a holding before something followed, their own before a shared one', async () => {
  const env = envWith(); await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [tom, 'view']]); const inHome = (i: NewItem) => ({ ...i, space: 'spc_home' });
  await add(env, maya, holding('Maya’s own', 'RR.L')); await add(env, ada, follow('Rolls', 'RR.L')); const both = await add(env, ada, inHome(holding('Ours', 'rr.l '))), mine = await add(env, ada, holding('Mine', 'RR.L')), tesco = await add(env, ada, follow('Tesco', 'TSCO.L'));
  const c = core(env, giver({ find: { acme: [f('RR.L', 'Rolls-Royce'), f('TSCO.L', 'Tesco'), f('VOD.L', 'Vodafone')] } })), found = async (who: typeof ada) => (await c.ok(who, 'money.find', { query: { q: 'acme' } })).found.map((x) => x.item);
  assert.deepEqual(await found(ada), [mine.id, tesco.id, null]); assert.deepEqual(await found(tom), [both.id, null, null]);
  const one = (await c.ok(tom, 'money.find', { query: { q: 'acme' } })).found[0]!; assert.deepEqual(one, { symbol: 'RR.L', name: 'Rolls-Royce', kind: 'share', where: 'London', quoted: 'GBP', item: both.id });
  await env.DB.prepare('UPDATE items SET deleted = 1 WHERE id = ?1').bind(mine.id).run(); assert.equal((await theirs(env.DB, ada, ['RR.L'])).get('RR.L'), both.id, 'one that’s been removed isn’t theirs');
});

test('a currency nobody could make out isn’t given as one', async () => {
  const c = core(envWith(), giver({ charts: { 'ZZZ.L': { ...chart('ZZZ.L', 'Harbour Lights'), currency: 'XXX' } } })), [one] = (await c.ok(ada, 'money.find', { query: { q: 'zzz' } })).found; assert.equal(one!.symbol, 'ZZZ.L'); assert.ok(!('quoted' in one!), 'XXX is the world’s word for none of them');
});

/* ---- news ---- */
test('where there’s no news to give, nothing is asked and nothing is offered', async () => { const env = envWith(), g = giver({ news: false }); await add(env, ada, holding('Rolls', 'RR.L')); assert.deepEqual(await core(env, g).ok(ada, 'money.news'), { stories: [], offered: false }); assert.deepEqual(await core(env, g).ok(ada, 'money.news', { query: { symbol: 'RR.L' } }), { stories: [], offered: false }); assert.deepEqual(g.asked, []); });
test('news is about what someone holds or follows, and each story says which', async () => {
  const env = envWith(); await addAll(env, ada, [holding('My nest egg', 'RR.L'), follow('Tesco', 'TSCO.L'), holding('Sold it', 'VOD.L', { units: 0 }), holding('A house share', 'NOT A SYMBOL')]); await add(env, maya, holding('Hers', 'AAPL'));
  const g = giver({ stories: { 'RR.L': [story('Rolls-Royce wins an engine order', 'a', ['rr.l', 'BA.L'], NOW - 9e6)], 'TSCO.L': [story('Tesco opens in Lewes', 'b')] } }), { stories, offered } = await core(env, g).ok(ada, 'money.news'); assert.equal(offered, true);
  assert.deepEqual(stories.map((s) => [s.title, s.about]), [['Tesco opens in Lewes', ['TSCO.L']], ['Rolls-Royce wins an engine order', ['RR.L']]]);
  assert.deepEqual(g.asked.filter((x) => x.startsWith('stories')), ['stories RR.L held', 'stories TSCO.L held'], 'what’s sold, somebody else’s and what isn’t a symbol aren’t asked about'); assert.ok(!g.asked.some((x) => /nest|acc_|Ada/.test(x)), 'nor is anything they called it');
  assert.deepEqual(await core(envWith(), giver()).ok(ada, 'money.news'), { stories: [], offered: true });
});
test('one symbol: theirs is asked for as held, and any other as looking', async () => {
  const env = envWith(); await add(env, ada, holding('Rolls', 'RR.L')); const g = giver({ stories: { AAPL: [story('A new watch', 'w')] } }), c = core(env, g);
  assert.deepEqual((await c.ok(ada, 'money.news', { query: { symbol: 'aapl' } })).stories[0]!.about, ['AAPL']); await c.ok(ada, 'money.news', { query: { symbol: 'RR.L' } }); assert.deepEqual(g.asked.filter((x) => x.startsWith('stories')), ['stories AAPL looking', 'stories RR.L held']);
});
test('with more than are kept up to date, the ones asked for as theirs are the very ones that are', async () => {
  const env = envWith(), symbols = Array.from({ length: 101 }, (_, i) => `H${i}.L`); await addAll(env, ada, symbols.slice(0, 60).map((s, i) => holding(s, s, { amount: i * 100 }))); await addAll(env, ada, symbols.slice(60).map((s, i) => holding(s, s, { amount: 9000 - i })));
  const g = giver(), c = core(env, g), kept = await heldBy(ctx(env, ada, NOW)); assert.equal(kept.size, 100); for (const symbol of symbols) await c.ok(ada, 'money.news', { query: { symbol } }); assert.deepEqual(g.asked.filter((x) => x.startsWith('stories')), symbols.map((s) => `stories ${s} ${kept.has(s) ? 'held' : 'looking'}`));
});
test('a trust is looked for by its exchange’s name for it too, and only what’s about it is kept', async () => {
  const g = giver({ charts: { 'CTY.L': chart('CTY.L', 'City of London', 'trust') }, stories: { 'City of London investment trust': [story('City of London raises its dividend again', 'a'), story('Trusts to know', 'b', ['CTY.L']), story('London Bridge shut for repairs', 'c')] } });
  assert.deepEqual((await headlines(g, [{ symbol: 'CTY.L', why: 'held' }], new Set(['CTY.L']), NOW, () => {})).map((s) => s.title).sort(), ['City of London raises its dividend again', 'Trusts to know']);
});
test('a company is looked for by name only where nothing’s filed under its symbol, and only what names it is kept', async () => {
  const about = async (symbol: string, name: string, all: Story[], filed: Story[] | Error = [], kind: Kind = 'share') => { const g = giver({ charts: { [symbol]: chart(symbol, name, kind) }, stories: { [symbol]: filed, [name]: all, [`${name} plc`]: all } }), out = await headlines(g, [{ symbol, why: 'held' }], new Set([symbol]), NOW, () => {}); return { titles: out.map((s) => s.title).sort(), asked: g.asked.filter((x) => x.startsWith('stories')) }; };
  assert.deepEqual(await about('TSCO.L', 'Tesco', [story('Tesco raises its forecast', 'a'), story('What a tescoed high street looks like', 'b'), story('Grocers to know', 'c', ['tsco.l']), story('Tractor sales are up', 'd', ['TSCO'])]), { titles: ['Grocers to know', 'Tesco raises its forecast'], asked: ['stories TSCO.L held', 'stories Tesco held'] });
  assert.deepEqual(await about('RR.L', 'Rolls-Royce', [story('Rolls-Royce by name', 'a')], [story('Engines', 'b')]), { titles: ['Engines'], asked: ['stories RR.L held'] }, 'what’s filed is enough');
  // (as it's said in a headline: without its founder's initial, with either and, and short only in capitals)
  assert.deepEqual((await about('SBRY.L', 'J Sainsbury', [story('Sainsbury’s opens ten shops', 'a'), story('J is for jam', 'b')])).titles, ['Sainsbury’s opens ten shops']); assert.deepEqual((await about('MKS.L', 'Marks and Spencer', [story('Marks & Spencer has a good winter', 'a')])).titles, ['Marks & Spencer has a good winter']); assert.deepEqual((await about('BP.L', 'BP', [story('BP finds a new chief', 'a'), story('Yields rise 12bp', 'b')])).titles, ['BP finds a new chief']);
  // (a name that's a word like any other is only it where that's plain)
  assert.deepEqual(await about('NXT.L', 'Next', [story('Next week’s results to watch', 'a'), story('What Happens Next', 'b'), story('Next’s sales beat its own guess', 'c'), story('Why Next shares rose', 'd'), story('Next plc to buy a rival', 'e'), story('Shops to know', 'f', ['NXT.L'])]), { titles: ['Next plc to buy a rival', 'Next’s sales beat its own guess', 'Shops to know', 'Why Next shares rose'], asked: ['stories NXT.L held', 'stories Next plc held'] });
  assert.deepEqual((await about('^FTSE', 'FTSE 100', [story('FTSE 100 closes higher', 'a')], [], 'index')).asked, ['stories ^FTSE held'], 'nor an index'); await assert.rejects(about('TSCO.L', 'Tesco', [], down()), { code: 'source_down' });
});
test('two stories found under one company aren’t one for that: only for what they say they’re about', async () => {
  const g = (about: string[]) => giver({ stories: { 'RR.L': [story('London stocks close higher as housebuilders gain', 'a', about), story('London stocks open higher after a rate cut', 'b', about)] } }), out = (x: Asks) => headlines(x, [{ symbol: 'RR.L', why: 'held' }], new Set(['RR.L']), NOW, () => {});
  const apart = await out(g(['^FTSE'])); assert.equal(apart.length, 2); assert.ok(apart.every((s) => s.about.join() === 'RR.L'), 'and each still says whose it is'); assert.equal((await out(g(['HVL.L']))).length, 1, 'one company they both name');
});
test('some not answering leaves the rest; none answering is said, and so is a day’s asking used up', async () => {
  const two = [{ symbol: 'RR.L', why: 'held' as const }, { symbol: 'TSCO.L', why: 'held' as const }], ask = (g: Asks, all: { symbol: string; why: Why }[] = two) => headlines(g, all, new Set(), NOW, () => {});
  assert.equal((await ask(giver({ stories: { 'RR.L': down(), 'TSCO.L': [story('Tesco', 't')] } }))).length, 1); assert.equal((await ask(giver({ charts: { 'TSCO.L': down() as never }, stories: { 'TSCO.L': [story('Tesco', 't')] } }))).length, 1, 'nor does not knowing what it is');
  await assert.rejects(ask(giver({ stories: { 'RR.L': down(), 'TSCO.L': down() } })), { code: 'source_down', message: 'The news isn’t answering. Try again in a few minutes.' });
  await assert.rejects(ask(giver({ stories: { 'RR.L': down() } })), { code: 'source_down' }, 'nor is it “no news” when only some could say'); await assert.rejects(ask(giver({ charts: { 'RR.L': down() } })), { code: 'source_down' }); assert.deepEqual(await ask(giver()), [], 'everyone answered, and there’s none');
  await assert.rejects(ask(giver({ stories: { AAPL: new Refused('slow_down', 'Enough for today.', { retry: 60 }) } }), [{ symbol: 'AAPL', why: 'looking' }]), { code: 'slow_down', message: 'Enough for today.' });
});
test('one that’s slow isn’t waited for, and goes on being got for next time', async () => {
  let done!: (s: Story[]) => void; const slow = new Promise<Story[]>((ok) => { done = ok; }), after: Promise<unknown>[] = [], g = giver({ stories: { 'RR.L': slow, 'TSCO.L': [story('Tesco', 't')] } });
  const out = await headlines(g, [{ symbol: 'RR.L', why: 'held' }, { symbol: 'TSCO.L', why: 'held' }], new Set(), NOW, (p) => { after.push(p); }, 30); assert.deepEqual(out.map((s) => s.title), ['Tesco']); assert.equal(after.length, 2); done([]); await Promise.all(after);
  const trust = giver({ charts: { 'CTY.L': chart('CTY.L', 'City of London', 'trust') }, stories: { 'CTY.L': [story('Filed', 'f')], 'City of London investment trust': new Promise<Story[]>(() => {}) } });
  assert.deepEqual((await headlines(trust, [{ symbol: 'CTY.L', why: 'held' }], new Set(), NOW, () => {}, 30)).map((s) => s.title), ['Filed'], 'nor does the second look hold up the first');
});
test('only so many are asked about at once: their own, and what they have most in, before the rest', async () => {
  const env = envWith(); await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [tom, 'edit']]);
  await add(env, tom, { ...holding('Theirs', 'BIG.L', { amount: 9e9 }), space: 'spc_home' } as NewItem); await addAll(env, ada, [follow('F', 'FOLLOW.L'), ...Array.from({ length: 12 }, (_, i) => holding(`H${i}`, `H${i}.L`, { amount: i * 100 }))]);
  const g = giver(); await core(env, g).ok(ada, 'money.news'); const asked = g.asked.filter((x) => x.startsWith('stories')); assert.equal(asked.length, 12); assert.equal(asked[0], 'stories H11.L held'); assert.ok(!asked.some((x) => /BIG|FOLLOW/.test(x)));
});

/* ---- the whole way, to whoever gives the prices ---- */
const inside = (o: Record<string, string> = {}) => envWith({ PRICES_URL: 'https://prices.example', RATES_URL: 'https://bank.example/eurofxref-daily.xml', ...o } as Partial<Env>);
const answering = (m: ReturnType<typeof market>) => (url: URL) => { const a = m.answer(url.href); return a ? new Response(a.text, { status: a.status, headers: { 'content-type': a.type } }) : undefined; };
test('through the routes: found by name and by London’s symbol as it’s said, and kept, so it’s asked once', async () => {
  const env = inside(), m = market({ open: true }), c = tester('core', handlers, env), it = await add(env, ada, follow('The harbour', 'HVL.L')), find = async (q: string) => (await c.ok(ada, 'money.find', { query: { q } })).found;
  await online(answering(m), async () => {
    assert.deepEqual(await find('Harbour'), [{ symbol: 'HVL.L', name: 'Harbour & Vale', kind: 'share', where: 'London', item: it.id }]); assert.equal((await find('tide'))[0]!.symbol, 'TIDE.L'); assert.equal((await find('northern lights trust plc'))[0]!.kind, 'trust');
    const n = m.asked.length; assert.equal((await find(' harbour ')).length, 1); assert.equal(m.asked.length, n, 'the same question isn’t asked again that day'); assert.deepEqual(await find('nothing like it'), []);
  });
  assert.ok(m.asked.every((x) => !/acc_|ada|maya|the%20harbour|the\+harbour/i.test(x)), 'nobody is named'); await c.settled();
});
test('through the routes: with nobody answering, it’s said in words', async () => {
  const m = market({ open: true }), c = tester('core', handlers, inside({ PRICES_NEWS: 'yes' })); m.goes(503); await add(c.env, ada, holding('Harbour', 'HVL.L'));
  await online(answering(m), async () => { const f = await c.call(ada, 'money.find', { query: { q: 'harbour' } }); assert.equal(!f.ok && f.error.message, 'Prices aren’t answering. Try again in a few minutes.'); const n = await c.call(ada, 'money.news'); assert.equal(!n.ok && n.error.message, 'The news isn’t answering. Try again in a few minutes.'); }); await c.settled();
});
test('through the routes: news only with its setting, and what’s held costs nothing of a day’s looking, a trust’s name too', async () => {
  const m = market({ open: true }), off = tester('core', handlers, inside()); await add(off.env, ada, holding('Harbour', 'HVL.L')); await online(answering(m), async () => assert.deepEqual(await off.ok(ada, 'money.news'), { stories: [], offered: false })); assert.deepEqual(m.asked, []);
  const on = tester('core', handlers, inside({ PRICES_NEWS: 'yes' })), spent = () => on.env.DB.prepare("SELECT value FROM cache WHERE key LIKE 'asked:%'").first<string>('value'); await addAll(on.env, ada, [holding('Harbour', 'HVL.L'), holding('Lights', 'NLT.L')]);
  await online(answering(m), async () => {
    const { stories, offered, credit } = await on.ok(ada, 'money.news'); assert.equal(offered, true); assert.equal(credit, 'Headlines found by Yahoo Finance. InFlite doesn’t choose or check them.'); assert.deepEqual([...new Set(stories.flatMap((s) => s.about))].sort(), ['HVL.L', 'NLT.L']); assert.ok(stories.every((s) => s.url.startsWith('https://') && s.by)); assert.deepEqual(stories.map((s) => s.at), stories.map((s) => s.at).toSorted().reverse());
    assert.ok(m.asked.some((x) => /q=Northern%20Lights%20investment%20trust/i.test(x)), 'by its exchange’s name'); assert.equal(await spent(), null);
    await on.ok(ada, 'money.news', { query: { symbol: 'KSTL' } }); assert.equal(await spent(), null, 'nor does somebody else’s company, for its news or for finding out what it is'); assert.equal(await on.env.DB.prepare("SELECT value FROM cache WHERE key LIKE 'news-asked:%'").first('value'), '2', 'both are news’s own');
  }); await on.settled();
});
