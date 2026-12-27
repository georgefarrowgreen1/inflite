// Every area moved here, gone back and moved again, all of them together: the diary, files, a photo and Weather's places, beside the
// stand-in for the first generation. What one area does by itself is in its own tests (practice.test.ts for the diary); what's here is
// that they don't get in each other's way, wherever each is stopped and whatever somebody changes meanwhile.
// Each test has an InFlite and an older one of its own, so any of them runs by itself.
import { after, before, test, type TestContext } from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join as at } from 'node:path';
import type { Browser } from 'playwright'; import type { AnswerOf, Item, ItemOf, MoveId } from '@inflite/contract';
import { launch } from '../../tools/browser.mjs'; import { run as build } from '../../tools/build.mjs'; import * as diary from '../../tools/older/diary.mjs'; import * as files from '../../tools/older/files.mjs'; import type { Area } from '../../tools/older/index.mjs'; import * as weather from '../../tools/older/weather.mjs';
import { back, calendarsAt, change, here, later, named, notified, pretend, same, start, until, type Move, type There } from './moving.ts'; import { standIn, type StandIn } from './older.ts'; import { device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

const AREAS = ['diary', 'files', 'photo', 'weather'] as const satisfies readonly MoveId[]; type Name = typeof AREAS[number]; type Part = 'diary' | 'files' | 'weather';
let b: Browser, built: string;
before(async () => { built = mkdtempSync(at(tmpdir(), 'moves-app-')); [b] = await Promise.all([launch(), build({ out: built, quick: true, entry: 'tests/e2e/hands.ts', say: () => {} })]); }, { timeout: 120_000 });
after(async () => { await b?.close(); if (built) rmSync(built, { recursive: true, force: true }); });

/* ---- the two of them ---- */
interface World { s: Stack; g: StandIn; /** has it go wrong after `n` more answers, for good or so many times, and says once that part of it has been asked more than that */ stop(part: Part, as: string, n: number, times?: number): Promise<() => boolean>; mend(): Promise<void> }
/** `who`: 'all', and each area begins by itself; or 'ask'. */
async function world(t: TestContext, who: 'all' | 'ask', areas: readonly Name[] = AREAS): Promise<World> {
  // (it's counted as it's answered, so that a test knows when it has stopped, and needn't guess how long that takes)
  const given: Record<string, number> = {}, counted = (name: Part, a: Area): Area => ({ ...a, async answers(r, state) { const x = await a.answers(r, state); if (x) given[name] = (given[name] ?? 0) + 1; return x; } });
  const g = await standIn({ diary: counted('diary', diary), files: counted('files', files), weather: counted('weather', weather) }); t.after(() => g.stop()); g.state('diary').put('pace', 1e6);
  const s = await stack({ app: built, gen1: g.folder, vars: { live: { MOVES: areas.map((a) => `${a}:${who}`).join() } }, outside: calendarsAt(g.state('diary')) }); t.after(() => s.stop());
  return { s, g, async stop(part, as, n, times) { const from = given[part] ?? 0; await g.order({ area: part, do: 'stop', as, after: n, ...times ? { times } : {} }); return () => (given[part] ?? 0) > from + n; }, async mend() { for (const area of ['diary', 'files', 'weather']) await g.order({ area, do: 'back' }); } };
}
const moves = async (d: Device) => new Map((await d.page.evaluate(async () => (await hands.data.call('moves.list')).moves)).map((m) => [m.id as string, m]));
/** Waits for every one of them to be so. What one stopped for, when one stops, is the error. */
async function all(d: Device, state: Move['state'], areas: readonly Name[] = AREAS, secs = 150): Promise<Map<string, Move>> {
  let last = new Map<string, Move>(); return until(state, async () => { last = await moves(d); if (state !== 'stuck') for (const a of areas) assert.notEqual(last.get(a)?.state, 'stuck', JSON.stringify(last.get(a))); return areas.every((a) => last.get(a)?.state === state) && last; }, secs).catch((e: Error) => { throw e instanceof assert.AssertionError ? e : new Error(`${e.message}. They’re ${JSON.stringify([...last.values()].map((m) => [m.id, m.state, m.parts.map((p) => [p.id, p.state, p.there, p.here, p.note])]))}`); });
}
const together = (areas: readonly Name[], f: (a: Name) => Promise<unknown>) => Promise.all(areas.map(f));
const begin = (d: Device, areas: readonly Name[] = AREAS) => together(areas, (a) => start(d, {}, a)), goBack = (d: Device, areas: readonly Name[] = AREAS) => together(areas, (a) => back(d, a));
/** It answers again, and they go on at once. (A file that couldn't be read is tried again five minutes later: they're up.) */
async function goOn(w: World, d: Device, areas: readonly Name[] = AREAS): Promise<void> { await w.mend(); await (await w.s.db('core')).prepare('UPDATE carried SET at = 0 WHERE state = \'found\'').run(); await begin(d, areas); }
/** Waits for something that comes of their having InFlite open. (That's noticed once a minute, so what has to be looked at again may take two.) */
const open = <T>(d: Device, what: string, f: () => Promise<T | null | undefined | false>) => until(what, async () => { await d.page.evaluate(() => hands.data.call('me.get')); return f(); }, 200);
/** Every part of them says as many here as there. */
const even = (m: Map<string, Move>, areas: readonly Name[] = AREAS) => { for (const a of areas) for (const p of m.get(a)!.parts) { assert.equal(typeof p.there, 'number', `${a}, ${p.name}, counted`); assert.equal(p.here, p.there, `${a}, ${p.name}`); } };

/* ---- what's on each side ---- */
const sha = (x: Uint8Array) => createHash('sha256').update(x).digest('hex');
/** The hash of what's at an address here, as somebody opening it gets it; or why there's nothing. */
const opened = (d: Device, paths: string[]) => d.page.evaluate((all) => Promise.all(all.map(async (p) => { const r = await fetch(p, { cache: 'no-store' }); return r.ok ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer()))].map((x) => x.toString(16).padStart(2, '0')).join('') : `${r.status}`; })), paths);
const papers = async (d: Device) => (await here(d, 'document')).filter((i) => i.data.kind === 'file' || i.data.kind === 'folder');
const nodes = (g: StandIn, who: string) => files.hands(g.state('files'), who).all().filter((n) => !n.trashed && !n.pending), itemOf = (id: string) => `itm_${id}`, clean = (name: string) => name.replaceAll('\u200f', '');
/** Each file and folder there is here once, in its place, as old as it was, and holds the same, and so does each earlier version. `but`: ids here that aren't from there, or have been changed on one side only. */
async function sameFiles(d: Device, g: StandIn, who: string, but: string[] = []): Promise<void> {
  const there = nodes(g, who).filter((n) => !but.includes(itemOf(n.id))), mine = (await papers(d)).filter((i) => !but.includes(i.id)), sorted = <T>(x: T[]) => x.map((y) => JSON.stringify(y)).sort();
  assert.deepEqual(sorted(mine.map((i) => [i.id, i.title, i.data.folder ?? null, i.created])), sorted(there.map((n) => [itemOf(n.id), clean(n.name), n.parentId ? itemOf(n.parentId) : null, new Date(n.createdAt).toISOString()])), 'files and folders');
  const held = there.filter((n) => n.kind === 'file'); assert.deepEqual(await opened(d, held.map((n) => `/v2/files/${itemOf(n.id)}`)), held.map((n) => sha(files.bytesOf(n.has!))), 'what they hold');
  for (const n of held.filter((x) => x.history?.length)) { const { versions } = await d.page.evaluate((id) => hands.data.call('file.versions', { params: { id } }), itemOf(n.id)); assert.deepEqual(await opened(d, versions.map((v) => `/v2/files/${itemOf(n.id)}/versions/${v.id}`)), n.history!.map((v) => sha(files.bytesOf(v.has))), `${n.name}, earlier`); }
}
const photoThere = (g: StandIn, who: string) => { const p = g.state('files').get<{ has: Uint8Array }>(`photo/${who}`); return p ? sha(p.has) : '404'; };
const photoHere = async (d: Device) => (await opened(d, [`/v2/photos/${await d.page.evaluate(async () => (await hands.data.call('me.get')).account)}`]))[0]!;
const setPhoto = (d: Device, colour: files.Colour) => d.page.evaluate(async (a) => { const r = await fetch('/v2/photos/me', { method: 'PUT', headers: { 'x-inflite': '1' }, body: new Uint8Array(a) }); if (!r.ok) throw new Error(`${r.status} ${await r.text()}`); }, [...files.photoOf(colour)]);
interface Weather { ver: number; data: { places: { name: string }[]; notify: object } }
const weatherThere = (g: StandIn, who: string) => g.state('weather').get<Weather>(`${who}/kept`), placesThere = (g: StandIn, who: string) => (weatherThere(g, who)?.data.places ?? []).map((p) => p.name).sort();
const places = (d: Device): Promise<AnswerOf<'weather.places'>['places']> => d.page.evaluate(async () => (await hands.data.call('weather.places')).places), labels = async (d: Device) => (await places(d)).map((p) => p.label).sort();
const make = (d: Device, body: object) => d.page.evaluate(async (body) => (await hands.data.call('items.make', { body } as never) as { item: Item }).item, body);
/** A file of their own, put in the Library here. */
const add = (d: Device, name: string, words: string) => d.page.evaluate(async ({ name, words }) => {
  const b = new TextEncoder().encode(words), { upload: id } = await hands.data.call('file.start', { body: { name, size: b.length, mime: 'text/plain' } } as never) as { upload: string }, r = await fetch(`/v2/files/${encodeURIComponent(id)}/parts/1`, { method: 'PUT', headers: { 'x-inflite': '1' }, body: b }); if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  return (await hands.data.call('file.finish', { params: { id }, body: { etags: [(await r.json() as { etag: string }).etag] } }) as { item: Item }).item;
}, { name, words });
/** What each thing here is, by its id, so that it can be known again. A calendar somebody follows is read from elsewhere, and isn't one of theirs. */
async function ids(d: Device): Promise<Map<string, string>> { const some = await Promise.all((['person', 'event', 'document', 'task', 'place'] as const).map((t) => here<Item['type']>(d, t))); return new Map(some.flat().filter((i) => !i.readonly).map((i) => [i.id, `${i.type} ${i.title}`])); }
/** All four, both sides, each in its own way. */
async function matches(d: Device, w: World, who: string, there: There, but: { titles?: string[]; files?: string[] } = {}): Promise<void> {
  // (files are documents here too, and aren't notes there)
  await sameFiles(d, w.g, who, but.files); await same(d, there, [...but.titles ?? [], ...(await papers(d)).map((i) => i.title)]); assert.equal(await photoHere(d), photoThere(w.g, who), 'the photo'); assert.deepEqual(await labels(d), placesThere(w.g, who), 'the places');
}
/** All that the older one keeps for anybody, to see whether any of it's different. */
const held = (g: StandIn) => JSON.stringify([...['rec/', 'act/', 'cal/', 'rules/'].flatMap((x) => g.state('diary').list(x)), ...['node/', 'photo/'].flatMap((x) => g.state('files').list(x)), ...['maya/', 'tom/', 'ada/'].flatMap((x) => g.state('weather').list(x))]);
const bells = (there: There) => there.actions().filter((a) => a.status === 'open' && a.notify), titles = (x: { title: string }[]) => x.map((a) => a.title).sort(), rings = (there: There) => bells(there).length;
/** What's still to ring there, by its title. */
const toRing = (there: There) => titles(bells(there).filter((a) => a.dueAt! > Date.now()));
/** Each of these rings here, and nothing does there: nobody's told twice, and nobody's never told. (The last thing a move does. A list that's being read, a page at a time, misses what's changed meanwhile: so this comes before looking at the rest) */
async function ringsHere(d: Device, there: There, due: string[]): Promise<void> {
  await open(d, 'it’s quiet there', async () => !rings(there)); let now: string[] = [];
  await until('each of them rings here', async () => { now = titles((await here(d, 'task')).filter((x) => x.data.alert && !x.data.done && Date.parse(x.data.alert) > Date.now())); return JSON.stringify(now) === JSON.stringify(due); }, 60).catch((e: Error) => { assert.deepEqual(now, due, e.message); });
}
/** Everything it had to make quiet there is quiet, and it's done with it. */
const atRest = async (s: World['s']) => { const db = await s.db('live'); await until('it has done with the reminders there', async () => await db.prepare("SELECT step FROM moves WHERE part = 'gen1-reminders'").first<string>('step') === 'done', 90); };
/** Gone back: each of those rings there again, and nothing else does. */
const ringsThere = async (there: There, due: string[]) => { await until('it rings there again', async () => JSON.stringify(toRing(there)) === JSON.stringify(due), 60).catch((e: Error) => { assert.deepEqual(toRing(there), due, e.message); }); };
/** Someone joins as one of the invented people, on a device that notifications reach unless it's said not to be. */
async function comes(t: TestContext, w: World, name: string, o: { told?: false } = {}): Promise<Device> { const d = await device(b, w.s); t.after(() => d.close()); await join(d, await w.s.invite(), name); if (o.told !== false) await notified(d); return d; }
/** Anything it was asked that it would have refused, or has no answer to. */
const nothingWrong = (g: StandIn) => assert.deepEqual(Object.keys(g.noted()).filter((k) => /broke at|another GEN2_KEY|organise|system\/|rules|files|photo|weather/.test(k)), []);

test('all four at once: moved, added to there afterwards, gone back and moved again, and everything is the one it was', { timeout: 560_000 }, async (t) => {
  const w = await world(t, 'all'), { s, g } = w, there = pretend(g.state('diary'), 'maya'), due = toRing(there), told = JSON.stringify(weatherThere(g, 'maya')!.data.notify), d = await comes(t, w, 'Maya');
  // (each begins by itself, as she opens InFlite)
  const m = await all(d, 'moved'); even(m); assert.deepEqual([...m.keys()], [...AREAS]); assert.ok([...m.values()].every((x) => x.canGoBack)); assert.deepEqual(m.get('files')!.parts.map((p) => p.here), [6, 3, 1]); assert.equal(m.get('weather')!.parts[0]!.here, weather.PLACES.length);
  await ringsHere(d, there, due); await matches(d, w, 'maya', there); const names = placesThere(g, 'maya'); assert.equal(JSON.stringify(weatherThere(g, 'maya')!.data.notify), told, 'the older one still tells her of the weather, as nobody has said otherwise'); const first = await ids(d);

  // She changes one of each here, and a phone that was asleep changes several of each there. What's new there comes; what she did stays, and nothing goes back
  const budget = (await papers(d)).find((i) => i.title === 'Budget.csv')!, ideas = (await named(d, 'document', 'Everything about the kitchen'))!; await change(d, budget, { title: 'What it all cost.csv' }); await change(d, ideas, { title: 'The new kitchen' }); const mine = await add(d, 'Paint.txt', 'Two tins of white.\n');
  // (not while anything there is being read or made quiet: what's made just then is services/live/test/moving.test.ts's)
  await atRest(s); await later(d, s); await atRest(s); for (const area of ['diary', 'files', 'weather']) await g.order({ area, do: 'late' });
  await (await s.db('live')).prepare("UPDATE moves SET was = json_set(was, '$.looked', 0) WHERE area IN ('files', 'photo', 'weather')").run(); await later(d, s); await open(d, 'the note', () => named(d, 'document', 'Written on the train')); await open(d, 'the new file', async () => (await papers(d)).some((i) => i.title === 'Seeds.txt')); await open(d, 'the new photo', async () => await photoHere(d) === photoThere(g, 'maya')); await open(d, 'the new place', async () => (await labels(d)).includes('Keswick'));
  const none = itemOf(files.idOf('maya', 'none')), but = { titles: ['The new kitchen', 'Everything about the kitchen', 'Fireworks', 'Nothing in this yet'], files: [budget.id, mine.id, none] }; assert.ok((await papers(d)).some((i) => i.id === none), 'one that’s been removed there stays here'); await sameFiles(d, g, 'maya', but.files); assert.equal((await papers(d)).find((i) => i.id === budget.id)!.title, 'What it all cost.csv'); assert.ok(nodes(g, 'maya').some((n) => n.name === 'Budget.csv')); const still = [...due, 'Charge the lights'].sort(); await ringsHere(d, there, still);

  // Back, all four at once
  const photo = await photoHere(d); await goBack(d); await all(d, 'offered');
  await ringsThere(there, still); await until('what she changed here is there', async () => there.records('notes').some((n) => n.title === 'The new kitchen'), 60); assert.deepEqual((await papers(d)).map((i) => i.id).filter((id) => ![budget.id, mine.id, none].includes(id)), [], 'what came as it was is in the Bin'); assert.deepEqual([await photoHere(d), photoThere(g, 'maya')], [photo, photo]);
  assert.deepEqual(await labels(d), placesThere(g, 'maya'), 'and no place shows twice');
  // (opening it again starts none of them: she has said)
  await d.page.reload(); await d.page.waitForFunction(() => !!globalThis.hands && hands.data.state.value !== 'opening'); await later(d, s); assert.deepEqual([...(await moves(d)).values()].map((x) => x.state), AREAS.map(() => 'offered'));

  // And again, all four at once: with the same ids, and nothing twice
  await begin(d); const n = await all(d, 'moved'); await ringsHere(d, there, still); assert.equal(n.get('weather')!.parts[0]!.here, names.length + 1); await sameFiles(d, g, 'maya', but.files); await same(d, there, [...but.titles, ...(await papers(d)).map((i) => i.title)]); assert.equal(await photoHere(d), photoThere(g, 'maya')); assert.deepEqual(await labels(d), placesThere(g, 'maya'));
  const now = await ids(d), gone = [...first].filter(([id]) => !now.has(id)).map(([, x]) => x); assert.deepEqual(gone.filter((x) => !/^event Fireworks$|^document /.test(x)), []); assert.ok(gone.length <= 2, `only what was removed there has gone: ${gone.join(', ')}`); assert.ok(now.has(budget.id) && now.has(mine.id)); nothingWrong(g); assert.deepEqual(d.errors, []);
});

test('two at once, both stopped half way, and something changed on either side while each waits, there and back', { timeout: 420_000 }, async (t) => {
  const two = ['diary', 'files'] as const, w = await world(t, 'ask', two), { g } = w, there = pretend(g.state('diary'), 'tom'), d = await comes(t, w, 'Tom');
  // (whoever's just joined is told nothing until the older one has said that there's something of theirs)
  await until('he’s offered them', async () => (await moves(d)).size, 60); assert.deepEqual([...(await moves(d)).values()].map((m) => m.state), ['offered', 'offered'], 'nothing has begun by itself'); await until('his diary shows, from there', async () => (await here(d, 'task')).length === there.actions().length, 90);
  const halted = await Promise.all([w.stop('diary', '503', 3), w.stop('files', '503', 3)]); await begin(d, two); await until('both have stopped', async () => halted.every((x) => x()), 60); const half = await moves(d); assert.ok(two.every((a) => half.get(a)!.state !== 'moved' && half.get(a)!.canGoBack), JSON.stringify([...half.values()])); assert.deepEqual(await papers(d), [], 'no file shows until all of them can');
  // (its reminders are the last to move, so this one hasn't)
  await change(d, (await named(d, 'task', 'Buy inner tubes'))!, { title: 'Buy two inner tubes' }); await make(d, { type: 'document', title: 'Written while it moved', data: { kind: 'note', body: '<p>Once on each side.</p>' } }); const song = await add(d, 'Song.mp3', 'His own, with the same name.\n');
  // (and there too, on his old phone)
  diary.hands(g.state('diary'), 'tom').make('notes', 'packing', 'Packing list', { text: 'Two bottles, one pump.' }); files.hands(g.state('files'), 'tom').file('map', 'Map.txt', 'text/plain', 'Left at the bridge.\n');
  await goOn(w, d, two); even(await all(d, 'moved', two), two); await ringsHere(d, there, ['Buy two inner tubes', 'Wash the bike']); assert.ok(there.actions().some((a) => a.title === 'Buy two inner tubes'), 'what he changed went there first'); assert.equal(there.records('notes').filter((n) => n.title === 'Written while it moved').length, 1, 'and so did what he wrote'); const his = [song.id], FILES = ['Song.mp3', 'The whole film.mp4', 'Map.txt']; await same(d, there, FILES); await sameFiles(d, g, 'tom', his); assert.ok(await named(d, 'document', 'Packing list')); assert.equal((await papers(d)).filter((i) => i.title === 'Song.mp3').length, 2); const first = await ids(d);

  // The way back is stopped as well. (Nothing's asked there for files to go back, so those are back whatever it says)
  const again = await w.stop('diary', '503', 2); await goBack(d, two); await until('the diary has stopped', async () => again(), 60); await until('files are back', async () => (await moves(d)).get('files')!.state === 'offered', 60); assert.notEqual((await moves(d)).get('diary')!.state, 'offered'); assert.deepEqual((await papers(d)).map((i) => i.id), his);
  await change(d, (await named(d, 'document', 'Alps trip'))!, { title: 'Alps trip, in June' }); await w.mend(); await until('the diary is back', async () => { const m = (await moves(d)).get('diary')!; if (m.state === 'returning') await back(d, 'diary'); return m.state === 'offered'; }, 150); await until('what he changed on the way is there', async () => there.records('notes').some((n) => n.title === 'Alps trip, in June'), 90); await ringsThere(there, ['Buy two inner tubes', 'Wash the bike']);
  await begin(d, two); even(await all(d, 'moved', two), two); await ringsHere(d, there, ['Buy two inner tubes', 'Wash the bike']); await same(d, there, FILES); await sameFiles(d, g, 'tom', his); assert.deepEqual([...(await ids(d)).keys()].sort(), [...first.keys()].sort(), 'each is the one it was'); nothingWrong(g); assert.deepEqual(d.errors, []);
});

test('the other two at once, both stopped half way, and a photo and places changed on either side while each waits, there and back', { timeout: 300_000 }, async (t) => {
  const two = ['photo', 'weather'] as const, w = await world(t, 'ask', two), { g } = w, there = files.hands(g.state('files'), 'maya'), d = await comes(t, w, 'Maya'), photo = (c: files.Colour) => sha(files.photoOf(c)), photos = async () => [await photoHere(d), photoThere(g, 'maya')], kept = () => weatherThere(g, 'maya')!;
  const put = (name: string, lat: number, lon: number) => make(d, { type: 'place', title: name, data: { lat, lon, saved: true } }), taveuni = weather.PLACES.find((p) => p.name === 'Taveuni')!;
  // (a photo is read from where files are)
  const halted = await Promise.all([w.stop('files', '503', 2), w.stop('weather', '503', 1)]); await begin(d, two); await until('both have stopped', async () => halted.every((x) => x()), 60); assert.ok([...(await moves(d)).values()].every((m) => m.state !== 'moved' && m.canGoBack)); assert.equal(await photoHere(d), '404', 'none shows until it has come whole');
  // (another photo there, and then one here, which is the later. One of her places saved here by hand, one that’s only here, and one more there)
  there.photo('dusk'); await setPhoto(d, 'moss'); await put('Taveuni', taveuni.lat, taveuni.lon); await put('Skye', 57.27, -6.21); await g.order({ area: 'weather', do: 'late' });
  await goOn(w, d, two); even(await all(d, 'moved', two), two); await until('the later photo is in both', async () => (await photos()).every((x) => x === photo('moss')), 60); const names = [...placesThere(g, 'maya'), 'Skye'].sort(); assert.ok(names.includes('Keswick')); assert.deepEqual(await labels(d), names, 'each once'); const first = await ids(d);

  // Back. From now on neither side has anything to do with the other, until they move again
  await goBack(d, two); await all(d, 'offered', two); assert.deepEqual(await labels(d), names); const keswick = (await named(d, 'place', 'Keswick'))!; await d.page.evaluate(({ id, version }) => hands.data.call('items.remove', { params: { id }, query: { version } } as never), keswick); await setPhoto(d, 'sea'); assert.deepEqual(await photos(), [photo('sea'), photo('moss')]);
  there.photo('plum'); g.state('weather').put('maya/kept', { ver: kept().ver + 1, data: { ...kept().data, places: [...kept().data.places, { name: 'Rhossili', region: 'Swansea, Wales', lat: 51.5693, lon: -4.2906 }] } });
  // (pressed twice, as by two devices. This time each does as it’s asked, and its answer never comes. A photo is asked after once and read twice, and then it’s here: it’s the second reading that’s lost)
  const again = await Promise.all([w.stop('files', 'lost', 2), w.stop('weather', 'lost', 1)]); await Promise.all([begin(d, two), begin(d, two)]); await until('both have stopped again', async () => again.every((x) => x()), 60);
  await goOn(w, d, two); even(await all(d, 'moved', two), two); assert.deepEqual(await photos(), [photo('plum'), photo('plum')], 'the later, which is the one there'); assert.deepEqual(await labels(d), [...names.filter((n) => n !== 'Keswick'), 'Rhossili'].sort(), 'what she removed here stays removed'); const now = await ids(d); assert.deepEqual([...first.keys()].filter((id) => !now.has(id)), [keswick.id], 'each is the one it was'); nothingWrong(g); assert.deepEqual(d.errors, []);
});

test('wherever each is stopped, and however it goes wrong, all of them end up whole', { timeout: 560_000 }, async (t) => {
  // (he has never opened Weather there, so he’s given her places: with none, there’d be nothing to lose)
  const w = await world(t, 'ask'), { g } = w; g.state('weather').put('tom/kept', weatherThere(g, 'maya')); const there = pretend(g.state('diary'), 'tom'), due = toRing(there), d = await comes(t, w, 'Tom'), his = files.hands(g.state('files'), 'tom'), now = () => JSON.stringify([nodes(g, 'tom'), photoThere(g, 'tom'), weatherThere(g, 'tom'), ...(['notes', 'people', 'calendar'] as const).map((k) => there.records(k).map((r) => r.title))]), core = await w.s.db('core'); let first: string[] = [];
  // Each a different way, and after more answers each time: at the first thing it's asked, part way through reading, and as it's nearly done. (One spoilt reading can be told from the others. A photo is read from the same place, so that waits, or the bad one might be its)
  const rounds: [as: string, after: number, times?: number][][] = [[['503', 0], ['503', 0], ['503', 0]], [['half', 7], ['lost', 2], ['none', 0]], [['lost', 16], ['spoil', 1, 1], ['list', 1]], [['401', 11], ['short', 3], ['half', 1]]];
  for (const [round, [a, f, p]] of rounds.entries()) {
    // (what has come once needn't be read again, so there's something new each time: another song, and other bytes in the one he had)
    if (round) { his.file(`take-${round}`, `Take ${round}.mp3`, 'audio/mpeg', { n: 20 + round, size: 200_000 + round }); his.replace(files.idOf('tom', 'song'), { n: 30 + round, size: 300_000 + round }); } const had = now();
    await until('his diary shows', async () => (await here(d, 'task')).length === there.actions().length, 90); const halted = await Promise.all([w.stop('diary', ...a!), w.stop('files', ...f!), w.stop('weather', ...p!)]); const bytes = f![0] === 'spoil' || f![0] === 'short'; await begin(d, AREAS.filter((x) => !bytes || x !== 'photo')); await until(`round ${round + 1}: all have stopped`, async () => halted.every((x) => x()), 90);
    // (bytes spoilt on the way are known to be, and named. The rest of one that stopped short is waited for, for a minute)
    if (bytes) await until('it’s caught', async () => (await core.prepare("SELECT error FROM carried WHERE area = 'files' AND tries > 0").first<string>('error'))?.match(f![0] === 'spoil' ? /differently each time/ : /arrive whole/), 150);
    // (what has come so far is what's there, and nothing of it twice. Files show all together or not at all)
    await same(d, there, (await papers(d)).map((i) => i.title)); if ((await moves(d)).get('files')!.state !== 'moved') assert.deepEqual(await papers(d), []);
    await goOn(w, d); even(await all(d, 'moved')); await ringsHere(d, there, due); await matches(d, w, 'tom', there); const is = [...(await ids(d)).keys()]; assert.deepEqual(first.filter((id) => !is.includes(id)), [], 'each is the one it was'); if (round) assert.equal(is.length, first.length + 1); first = is; await goBack(d); await all(d, 'offered'); assert.deepEqual(await papers(d), []); assert.deepEqual(await labels(d), placesThere(g, 'tom'), 'and no place shows twice'); await ringsThere(there, due); assert.equal(now(), had, 'and nothing there is different');
  }
  nothingWrong(g); assert.deepEqual(d.errors, []);
});

test('one that can’t move says so, and holds none of the others up', { timeout: 300_000 }, async (t) => {
  // (what the older one keeps for Ada's weather can't be read)
  const w = await world(t, 'all'), { g } = w, there = pretend(g.state('diary'), 'ada'), due = toRing(there), d = await comes(t, w, 'Ada'), rest = ['diary', 'files', 'photo'] as const; even(await all(d, 'moved', rest), rest); const m = (await all(d, 'stuck', ['weather'])).get('weather')!; assert.match(m.parts[0]!.note!, /couldn’t be read/); assert.ok(m.canGoBack); await ringsHere(d, there, due); await matches(d, w, 'ada', there); const first = await ids(d); assert.ok(first.size > 240);
  await goBack(d); await all(d, 'offered'); g.state('weather').put('ada/kept', { ver: 4, data: { ...weatherThere(g, 'ada')!.data, places: [{ name: 'Whitby', region: 'North Yorkshire, England', lat: 54.4858, lon: -.6206 }], settings: {} } });
  await ringsThere(there, due); await begin(d); even(await all(d, 'moved')); await ringsHere(d, there, due); assert.deepEqual(placesThere(g, 'ada'), ['Whitby']); await matches(d, w, 'ada', there); assert.deepEqual([...(await ids(d)).keys()].sort(), [...first.keys()].sort()); nothingWrong(g); assert.deepEqual(d.errors, []);
});

test('moved for someone who never came: a row in every area, and nothing there made quiet until she does', { timeout: 420_000 }, async (t) => {
  const w = await world(t, 'ask'), { s, g } = w, there = pretend(g.state('diary'), 'maya'), rang = rings(there), due = toRing(there), rides = there.rides(), kept = JSON.stringify(weatherThere(g, 'maya')), d = await comes(t, w, 'Maya', { told: false }), noor = await comes(t, w, 'Noor', { told: false }), live = await s.db('live');
  const [maya, nobody] = await Promise.all([d, noor].map(async (x) => { const me = await x.page.evaluate(async () => (await hands.data.call('me.get')).account); await x.page.close(); return me; })) as [string, string];
  // (as the owner's own tools will ask it, from one service to another)
  const run = async (account: string) => { const r = await (await s.mf.getWorker('live') as unknown as { call(c: object): Promise<{ ok: boolean; body: AnswerOf<'moves.run'>; error?: object }> }).call({ route: 'moves.run', actor: { account, access: 'system', name: '', role: 'owner', scopes: '*', fresh: false, via: 'system', zone: 'Europe/London', gen1: null }, params: {}, query: {}, body: { account }, request: 'req_moves', origin: '' }); assert.ok(r.ok, JSON.stringify(r.error)); return r.body.moves; };
  // (but for what's kept of the offer itself, which begins nothing: services/live/src/moves/nothing.ts)
  interface Row { area: string; part: string; state: string; step: string; there: number | null; here: number | null; note: string | null; was: string } const rows = async (account: string) => (await live.prepare("SELECT area, part, state, step, there, here, note, was FROM moves WHERE account = ?1 AND area <> 'offer' ORDER BY area, part").bind(account).all<Row>()).results;
  const NAMES = ['diary gen1-calendar', 'diary gen1-notes', 'diary gen1-people', 'diary gen1-reminders', 'files files', 'files folders', 'files versions', 'photo photo', 'weather places'], before = held(g);
  for (const who of [maya, nobody]) { assert.deepEqual((await run(who)).map((m) => m.id), [...AREAS]); const done = await until('every part has moved', async () => { const r = await rows(who); assert.ok(!r.some((x) => x.state === 'stuck'), JSON.stringify(r)); return r.length === NAMES.length && r.every((x) => x.state === 'moved') && r; }, 180); assert.deepEqual(done.map((r) => `${r.area} ${r.part}`), NAMES); for (const r of done) assert.equal(r.here, r.there, `${r.area} ${r.part}`); if (who === nobody) assert.deepEqual(done.map((r) => r.here), NAMES.map(() => 0), 'someone with nothing there has a row for each as well'); }

  // Its reminders get as far as they can without her, and nothing there has been told anything
  const settled = await until('all but the last step of her reminders is done', async () => { const r = (await rows(maya)).find((x) => x.part === 'gen1-reminders')!; return r.step === 'hush' && r; }, 120); assert.equal((JSON.parse(settled.was) as { silenced?: object }).silenced, undefined); assert.equal(held(g), before, 'it’s only been read'); assert.equal(rings(there), rang); assert.equal(there.rides(), rides);
  // (asked again, it's done already)
  const had = await rows(maya); assert.ok((await run(maya)).every((m) => m.state === 'moved')); assert.deepEqual((await rows(maya)).map((r) => [r.area, r.part, r.state, r.there, r.here]), had.map((r) => [r.area, r.part, r.state, r.there, r.here]));

  // She comes. It's all here, and from now on it rings here and not there
  const { page } = Object.assign(d, { page: await d.tab() }); assert.ok(page); await matches(d, w, 'maya', there); assert.equal(rings(there), rang, 'still there, until something here can ring'); await notified(d); await ringsHere(d, there, due); await open(d, 'and so is its rule for rides', async () => there.rides() !== rides); assert.equal(there.rides(), 'quiet'); even(await moves(d)); assert.equal(JSON.stringify(weatherThere(g, 'maya')), kept); nothingWrong(g); assert.deepEqual(d.errors, []);
});
