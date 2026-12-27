// Everything moving by itself, for whoever joins InFlite 2 by a link: all of InFlite 2 is real here, beside the stand-in for the older one, so
// what each part says it holds is core's own count. Somebody new with nothing there never hears that anything moved; somebody with things there does.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { still } from '../../tools/shots.mjs'; import * as diary from '../../tools/older/diary.mjs'; import * as files from '../../tools/older/files.mjs'; import * as fitness from '../../tools/older/fitness.mjs'; import type { Area } from '../../tools/older/index.mjs'; import * as weather from '../../tools/older/weather.mjs';
import { standIn, type StandIn } from './older.ts'; import { device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

const OLDER = /older InFlite/i, FIVE = ['diary', 'files', 'photo', 'weather', 'fitness']; let s: Stack, b: Browser, g: StandIn;
before(async () => { g = await standIn({ diary, files, weather, fitness: fitness as unknown as Area }); g.state('diary').put('pace', 1e6); [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', gen1: g.folder, vars: { live: { MOVES: FIVE.map((a) => `${a}:all`).join() } } }), launch()]); }, { timeout: 100_000 });
after(async () => { await b?.close(); await s?.stop(); await g?.stop(); });

const until = async <T>(what: string, f: () => Promise<T | null | undefined | false>, ms = 30_000): Promise<T> => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) { const x = await f(); if (x) return x; } throw new Error(`never happened: ${what}`); };
const list = (d: Device) => d.page.evaluate(() => hands.data.call('moves.list')), body = (d: Device) => d.page.locator('body').innerText();
const rows = async (account: string) => (await (await s.db('live')).prepare("SELECT area, part, state, note, json_extract(was, '$.needs') AS needs FROM moves WHERE account = ?1 AND area <> 'offer' ORDER BY area, part").bind(account).all<{ area: string; part: string; state: string; note: string | null; needs: string | null }>()).results;

test('somebody new, with nothing there: all of it’s used here straight away, and nobody says a word of it, though no device of theirs can be told anything', { timeout: 90_000 }, async (t) => {
  const d = await device(b, s); t.after(() => d.close()); d.page.setDefaultTimeout(20_000); const { account } = await join(d, await s.invite(), 'Hana'), said = new Set<string>();
  const all = await until('all of it’s here', async () => { for (const m of (await list(d)).moves) said.add(`${m.id} ${m.state}`); const r = await rows(account); return new Set(r.map((x) => x.area)).size === FIVE.length && r.every((x) => x.state === 'moved') && r; }, 60_000);
  assert.deepEqual([[...said], all.filter((r) => r.note || r.needs)], [[], []], 'nor while it was on its way'); assert.deepEqual(await list(d), { moves: [] });
  for (const at of ['/', '/settings', '/settings/rules', '/settings/notifications', '/settings/moved', '/settings/bring', '/fitness']) { await d.page.goto(at); await d.page.locator('.i-title, h1').first().waitFor(); await still(d.page); assert.doesNotMatch(await body(d), OLDER, at); } assert.deepEqual(d.errors, []);
});
test('somebody whose account there was made for them and has things in it is told what came, all of it', { timeout: 60_000 }, async (t) => {
  const d = await device(b, s); t.after(() => d.close()); d.page.setDefaultTimeout(20_000); await join(d, await s.invite(), 'Tom'); await until('it’s said', async () => (await list(d)).moves.length === FIVE.length); await d.page.goto('/settings'); await d.page.getByRole('link', { name: /From the older InFlite/ }).waitFor(); assert.deepEqual(d.errors, []);
});
