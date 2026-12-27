// What a release and the watch from outside look at (`wrong` in tools/release.mjs), asked of the real Workers: it's right when they are, and says which part isn't.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import { siteOf } from '../../tools/cloud.mjs'; import { NUMBER, wrong } from '../../tools/release.mjs'; import { stack, type Stack } from './stack.ts';

let s: Stack; before(async () => { s = await stack(); }, { timeout: 120_000 }); after(() => s?.stop());
const look = (o = {}) => wrong({ ...siteOf('next'), origin: s.url }, o), rows = async () => (await Promise.all((['identity', 'core', 'mail', 'live'] as const).map(async (d) => { const db = await s.db(d), { results } = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf%' ESCAPE '\\' AND name NOT LIKE 'sqlite%'").all<{ name: string }>(); return Promise.all(results.map(async ({ name }) => [`${d}.${name}`, (await db.prepare(`SELECT count(*) n FROM "${name}"`).first<{ n: number }>())!.n] as const)); }))).flat();

test('a site that works has nothing wrong with it, and is left as it was', { timeout: 60_000 }, async () => {
  const had = new Map(await rows()); assert.equal(await look({ release: NUMBER }), null); assert.match((await look({ release: '1.0.0' }))!, /and not 1\.0\.0/);
  // (beginning to sign in keeps its question for a few minutes, as it does for anyone, and so does what the weather services were asked today)
  assert.deepEqual((await rows()).filter(([t, n]) => n !== had.get(t)).map(([t]) => t).filter((t) => !/^(identity\.(ceremonies|challenges)|core\.cache)$/.test(t)), []);
});
test('one part broken behind the front door is found, and named', { timeout: 60_000 }, async () => {
  await (await s.db('core')).prepare('ALTER TABLE cache RENAME TO away').run(); assert.match((await look())!, /core answered 500/); await (await s.db('core')).prepare('ALTER TABLE away RENAME TO cache').run(); assert.equal(await look(), null);
  await (await s.db('live')).prepare('ALTER TABLE connections RENAME TO away').run(); assert.match((await look())!, /live answered 500/);
});
