// One thing in the older InFlite that can't be had, whichever way it goes wrong, with all of InFlite 2 real beside the stand-in and everything set to move as it
// ships: the rest comes, that one's tried again as docs/moving-across.md says, it's named in Settings and never counted as here, and it comes by itself once the
// older one is well. (A day goes by here by what's written down of each try being put back by one.)
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { still } from '../../tools/shots.mjs'; import * as files from '../../tools/older/files.mjs';
import { here, move, until, wait } from './moving.ts'; import { standIn, type Amiss, type StandIn } from './older.ts'; import { device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './chat-move-hands.ts';

const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, AREAS = ['files', 'photo'] as const; type Name = typeof AREAS[number];
let s: Stack, b: Browser, g: StandIn;
before(async () => { g = await standIn({ files }, { wire: true }); [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', gen1: g.folder, vars: { live: { MOVES: AREAS.map((a) => `${a}:must`).join() } } }), launch()]); }, { timeout: 100_000 });
after(async () => { await b?.close(); await s?.stop(); await g?.stop(); });

/** Live's clock comes round for one of theirs. */
const round = async (account: string, area: Name) => { const o = await s.mf.getDurableObjectNamespace('ACCOUNT', 'live') as unknown as { idFromName(n: string): unknown; get(id: unknown): { run(a: string, op: string, args: unknown[]): Promise<unknown> } }; await o.get(o.idFromName(account)).run(account, 'stir', [area]); };
/** So long goes by for whatever has gone wrong. */
const pass = async (account: string, ms: number) => { const db = await s.db('core'); await db.batch([db.prepare('UPDATE carried SET at = at - ?2 WHERE account = ?1 AND error IS NOT NULL').bind(account, ms), db.prepare("UPDATE crossings SET looked = looked - ?2, counted = CASE WHEN area = 'photo' AND json_extract(counted, '$.next') IS NOT NULL THEN json_set(counted, '$.next', json_extract(counted, '$.next') - ?2) ELSE counted END WHERE account = ?1").bind(account, ms)]); };
/** Somebody who came from there, and isn't new with an account made for them there: those never hear of any of it (must-new.test.ts). */
const comes = async (d: Device, name: string) => { const { account } = await join(d, await s.invite(), name); await (await s.db('identity')).prepare('UPDATE accounts SET gen1_made = 0 WHERE id = ?1').bind(account).run(); await until('it’s to be told', async () => (await move(d, 'files')) && (await move(d, 'photo')));
  // (the one page that tells them comes before any other)
  await d.page.goto('/settings/bring'); await d.page.getByRole('button', { name: 'Go on', exact: true }).click(); return account; };
/** What's in Settings, as somebody sees it. */
const settings = async (d: Device, at = '/settings/bring') => { await d.page.goto(at); await d.page.locator('#pane h1, #pane h2').first().waitFor(); await still(d.page); const more = d.page.locator('#pane').getByText('What stayed in the older InFlite', { exact: true }); if (await more.count()) { await more.click(); await still(d.page); } return d.page.locator('#pane').innerText(); };
const moved = (d: Device, account: string, area: Name, secs = 40) => until(`${area} is here`, async () => { const m = await move(d, area); if (m?.state === 'moved') return m; await round(account, area); return null; }, secs);
/** It's asked for as often as its clock says, and no oftener: the older one is asked again only once so long has gone. */
const counting = (make: (nth: number, has: Buffer) => ReturnType<Amiss>) => { const it = { asked: 0, does: ((has, nth) => { it.asked = nth; return make(nth, has); }) as Amiss }; return it; };
const id = (w: string, x: string) => files.idOf(w, x);

test('files: each that can’t be had is tried five times in a day and named, the rest comes, and it comes by itself once it can', { timeout: 110_000 }, async (t) => {
  const maya = files.hands(g.state('files'), 'maya'), LONG = Buffer.alloc(30_000_000, 7); maya.file('list', 'Shopping.txt', 'text/plain', 'Eggs, flour, butter, sugar.\n');
  const BAD = {
    sizes: ['Measurements.txt', counting(() => ({ status: 500 })), 'couldn’t be opened there'], lease: ['Lease.pdf', counting(() => ({ status: 404 })), 'couldn’t be opened there'], budget: ['Budget.csv', counting(() => ({ cut: true })), 'didn’t arrive whole'],
    beach: ['Beach.jpg', counting((nth, has) => { const x = Buffer.from(has); x[9] = nth % 251; return { has: x }; }), 'came across differently each time it was read'], cafe: ['Café menu 🍰.txt', counting(() => ({ has: LONG })), 'didn’t arrive whole'], list: ['Shopping.txt', counting((_, has) => ({ has: has.subarray(1) })), 'didn’t arrive whole'],
  } as const, all = Object.values(BAD); for (const [word, [, x]] of Object.entries(BAD)) g.amiss.set(`files/content?id=${id('maya', word)}`, x.does); t.after(() => g.amiss.clear());
  const d = await device(b, s); t.after(() => d.close()); d.page.setDefaultTimeout(20_000); const account = await comes(d, 'Maya'), core = await s.db('core');
  const tries = async () => Object.fromEntries((await core.prepare("SELECT ref, tries FROM carried WHERE account = ?1 AND area = 'files' AND part = '' AND ref IN (SELECT value FROM json_each(?2))").bind(account, JSON.stringify(Object.keys(BAD).map((w) => id('maya', w)))).all<{ ref: string; tries: number }>()).results.map((r) => [r.ref, r.tries]));
  /** each of them has been tried so often */
  const tried = (n: number) => until(`each was tried ${n} times`, async () => { const all = Object.values(await tries()); if (all.length === 6 && all.every((x) => x === n)) return true; await round(account, 'files'); return false; }, 30).catch(async (e: Error) => { throw new Error(`${e.message}: ${JSON.stringify([await tries(), BAD, await move(d, 'files')])}`); });

  // first go, and nothing's said to be here
  await tried(1); const rest = (await core.prepare("SELECT count(*) AS n FROM carried WHERE account = ?1 AND area = 'files' AND kind = 'file' AND state = 'copied'").bind(account).first<number>('n')); assert.equal(rest, 1, 'the other one is copied'); assert.notEqual((await move(d, 'files'))!.state, 'moved');
  // (asked again at once, none of them is)
  const asks = all.map(([, x]) => x.asked); await round(account, 'files'); await wait(1500); assert.deepEqual(all.map(([, x]) => x.asked), asks, 'not before it’s time');
  let n = 1; for (const ms of [5 * MIN, HOUR, 5 * HOUR]) { await pass(account, ms); await tried(++n); assert.notEqual((await move(d, 'files'))!.state, 'moved'); } assert.doesNotMatch(await settings(d), /Everything’s here/);

  // five times, and it goes on without them
  await pass(account, 18 * HOUR); const m = await moved(d, account, 'files'), says = (x: typeof all) => x.map(([name, , why]) => `“${name}” ${why}.`).sort(); assert.deepEqual([...m.left].sort(), says(all)); assert.deepEqual(m.parts.map((p) => [p.name, p.there, p.here]), [['Files', 1, 1], ['Folders', 3, 3], ['Earlier versions', 0, 0]]);
  assert.deepEqual((await here(d, 'document')).map((i) => i.title).sort(), ['Empty.txt', 'House', 'Nothing yet', 'Plans']);
  const named = async (x: typeof all) => { const text = await settings(d); for (const l of says(x)) assert.ok(text.includes(l), `${l} isn’t in: ${text}`); assert.doesNotMatch(text, /Everything’s here/); }; await named(all);

  // once a day after that, still named
  const had = all.map(([, x]) => x.asked); await round(account, 'files'); await wait(1500); assert.deepEqual(all.map(([, x]) => x.asked), had, 'not before a day has gone'); await pass(account, DAY);
  await until('each is tried again', async () => { if (all.every(([, x], i) => x.asked > had[i]!)) return true; await round(account, 'files'); return false; }, 30); await round(account, 'files'); await wait(1000); assert.equal((await move(d, 'files'))!.state, 'moved'); await named(all);

  // the older one is well again
  g.amiss.clear(); await pass(account, DAY); await until('all of it’s here', async () => { const m = await move(d, 'files'); if (m && !m.left.length && m.parts[0]!.here === 7) return true; await round(account, 'files'); return false; }, 30);
  assert.deepEqual((await move(d, 'files'))!.parts.map((p) => [p.name, p.there, p.here]), [['Files', 7, 7], ['Folders', 3, 3], ['Earlier versions', 1, 1]]); assert.deepEqual((await here(d, 'document')).map((i) => i.title).sort(), ['Empty.txt', 'House', 'Nothing yet', 'Plans', ...all.map(([name]) => name)].sort(), 'each of them once');
  const text = await settings(d); for (const [name] of all) assert.ok(!text.includes(name), `${name} is still said`); assert.deepEqual(d.errors.filter((e) => !/404|500/.test(e)), []);
});

test('a photo: whichever way it goes wrong the rest comes, it’s said in Settings, and it comes once the older one is well', { timeout: 110_000 }, async (t) => {
  const maya = files.hands(g.state('files'), 'maya'), tom = files.hands(g.state('files'), 'tom'), ada = files.hands(g.state('files'), 'ada'), core = await s.db('core'); t.after(() => g.amiss.clear());
  for (const x of tom.all()) if (x.name !== 'Song.mp3') g.state('files').delete(`node/tom/${x.id}`); for (const x of ada.all()) g.state('files').delete(`node/ada/${x.id}`); ada.file('walk', 'Walk.txt', 'text/plain', 'By the river.\n');
  const sees = async (d: Device, line: RegExp) => assert.match(await settings(d), line), got = (account: string) => core.prepare('SELECT sha FROM photos WHERE account = ?1').bind(account).first<string | null>('sha'), left = async (d: Device) => (await move(d, 'photo'))!.left, NEVER = /Your photo there couldn’t be brought: it has never arrived whole, and is tried again once a day/;

  // cut off half way, and then not to be found though it's said to be there: five times in a day, and then once a day
  const cut = counting(() => ({ cut: true })), lost = counting(() => ({ status: 404 })), d = await device(b, s); t.after(() => d.close()); d.page.setDefaultTimeout(20_000); g.amiss.set('me/photo', cut.does);
  const a = await comes(d, 'Tom'); await moved(d, a, 'photo'); await moved(d, a, 'files'); assert.deepEqual((await here(d, 'document')).map((i) => i.title), ['Song.mp3']); await sees(d, /Your photo there didn’t arrive whole\. It’s tried again by itself\./); assert.doesNotMatch(await settings(d), /Everything’s here/);
  const tries = () => core.prepare("SELECT json_extract(counted, '$.tries') AS n FROM crossings WHERE account = ?1 AND area = 'photo'").bind(a).first<number>('n'), tried = (n: number) => until(`tried ${n} times`, async () => { if (await tries() === n) return true; await round(a, 'photo'); return false; }, 20);
  await tried(1); const asked = cut.asked; await round(a, 'photo'); await wait(1000); assert.equal(cut.asked, asked, 'not before it’s time'); let n = 1; for (const ms of [5 * MIN, HOUR, 5 * HOUR]) { await pass(a, ms); await tried(++n); }
  g.amiss.set('me/photo', lost.does); await pass(a, 18 * HOUR); await tried(5); assert.ok(lost.asked > 0); await until('it’s said', async () => NEVER.test((await left(d))[0] ?? '')); await sees(d, NEVER); assert.equal((await move(d, 'photo'))!.parts[0]!.here, 0, 'it isn’t counted as here'); await pass(a, DAY); await tried(6); await sees(d, NEVER);
  g.amiss.clear(); assert.equal(await got(a), null); await pass(a, DAY); await until('the photo has come', async () => { if (await got(a) && !(await left(d)).length) return true; await round(a, 'photo'); return false; }, 30); assert.doesNotMatch(await settings(d), /Your photo there/); void maya;

  // more than there may be: said at once with why, and not asked for again until there's another
  const big = counting(() => ({ has: Buffer.concat([Buffer.from(files.photoOf('sea')), Buffer.alloc(600_000)]) })), e = await device(b, s); t.after(() => e.close()); e.page.setDefaultTimeout(20_000); g.amiss.set('me/photo', big.does); const c = await comes(e, 'Ada'); await moved(e, c, 'photo'); await moved(e, c, 'files');
  await sees(e, /Your photo there couldn’t be brought: that picture is over 400 KB\. Choose one here, or another there/); const once = big.asked; await pass(c, DAY); await round(c, 'photo'); await wait(1500); assert.equal(big.asked, once); await sees(e, /over 400 KB/);
  g.amiss.clear(); ada.photo('dusk'); await until('the other has come', async () => { if (await got(c) && !(await left(e)).length) return true; await round(c, 'photo'); return false; }, 30); assert.doesNotMatch(await settings(e), /Your photo there/);
});
