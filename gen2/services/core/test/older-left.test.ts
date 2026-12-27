// Whose things live here now: every line of the table, each way, and nobody passes for finished because nothing was said of them.
import { beforeEach, describe, test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { MoveId, PARTS, type Standing, type Part } from '@inflite/contract';
import { COPIED, LIVES, olderViews, standsOf } from '../src/older-left.ts'; import { HOUR, at, pretend, stage, type Stage } from './carry-fit.ts'; import { five, whole } from './carry-whole.ts'; import { newHere } from '../src/carry/fit-new.ts'; import { crossing } from './carrying.ts'; import { add, ada, ctx, envWith, maya, tom } from './scene.ts';

const [ADA, MAYA, TOM] = [ada, maya, tom].map((a) => a.account) as [string, string, string], MINE = (Object.keys(PARTS) as Part[]).filter((p) => PARTS[p] === 'core');
function world() {
  const env = envWith(), run = (sql: string, ...v: unknown[]) => env.DB.prepare(sql).bind(...v).run();
  return { env, run, asked: async (...accounts: string[]) => (await olderViews['core.stands']({ env, body: { accounts } } as never)).rows as Standing[],
    lives: (account: string, part: string, was: object = {}, back: number | null = null) => run('INSERT OR REPLACE INTO homes (account, part, at, back, was) VALUES (?, ?, 1, ?, ?)', account, part, back, JSON.stringify(was)),
    crossed: (account: string, area: string, state = 'on', kept: object = { id: 'theirs' }) => run('INSERT OR REPLACE INTO crossings (account, area, state, kept, started) VALUES (?, ?, ?, ?, 1)', account, area, state, JSON.stringify(kept)),
    carried: (account: string, area: string, ref: string, state: string, kind = 'file', error: string | null = null, more: object = {}, at = 1) => run('INSERT OR REPLACE INTO carried (account, area, ref, kind, state, error, more, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', account, area, ref, kind, state, error, JSON.stringify(more), at),
    async whole(account: string) { for (const home of Object.values(LIVES)) await this.lives(account, home); for (const area of new Set(Object.values(COPIED))) await this.crossed(account, area); } };
}
/** The parts said to be here, and how many of those they left some of behind. */
const here = (rows: Awaited<ReturnType<ReturnType<typeof world>['asked']>>, account = ADA) => rows.filter((r) => r.account === account && r.is === 'here').map((r) => r.part).sort();
const without = (...parts: Part[]) => MINE.filter((p) => !parts.includes(p)).sort();

test('someone with no rows at all isn’t said to be anywhere, whoever else has finished', async () => {
  const w = world(); assert.deepEqual(await w.asked(ADA, TOM), []); await w.whole(ADA); const rows = await w.asked(ADA, TOM, ADA);
  assert.deepEqual(here(rows), without()); assert.equal(rows.length, MINE.length, 'and once each, though asked twice'); assert.ok(rows.every((r) => r.account === ADA && !r.chose)); assert.deepEqual(await w.asked(), []);
});
test('only who was asked about is said', async () => { const w = world(); await w.whole(MAYA); assert.deepEqual(await w.asked(ADA), []); });
test('each part that changed homes is here while its row has no way back in it, and there again once it has', async () => {
  for (const [part, home] of Object.entries(LIVES) as [Part, string][]) {
    const w = world(), also = part === 'fitness' ? ['routes'] : []; if (also.length) await w.crossed(ADA, 'fitness'); await w.lives(ADA, home); assert.deepEqual(here(await w.asked(ADA)), [part, ...also]); await w.lives(ADA, home, {}, 5); assert.deepEqual(here(await w.asked(ADA)), also, part);
  }
});
test('something of theirs that still says it’s from there keeps the part there, unless it’s only to be read, or removed, or somebody else’s', async () => {
  for (const [part, home] of Object.entries(LIVES) as [Part, string][]) {
    const w = world(); await w.whole(ADA); const it = await add(w.env, ada, { type: 'person', title: 'Tom', data: {} }), of = (sql: string) => w.run(`UPDATE items SET ${sql} WHERE id = ?`, it.id);
    await of(`source = '${home}', ref = 'r1'`); assert.deepEqual(here(await w.asked(ADA)), without(part)); await of('readonly = 1'); assert.deepEqual(here(await w.asked(ADA)), without());
    await of('readonly = 0, deleted = 5'); assert.deepEqual(here(await w.asked(ADA)), without()); await of(`deleted = NULL, owner = '${TOM}'`); assert.deepEqual(here(await w.asked(ADA)), without());
  }
});
test('a change still waiting to be sent there keeps the part there, and one for another service doesn’t', async () => {
  const w = world(), waits = (id: string, account: string, connector: string) => w.run("INSERT INTO outbox (id, account, connector, item, did, version, due, at) VALUES (?1, ?2, ?3, ?1, 'changed', 1, 1, 1)", id, account, connector);
  await w.whole(ADA); await waits('o1', ADA, 'google-calendar'); await waits('o2', TOM, 'gen1-notes'); assert.deepEqual(here(await w.asked(ADA)), without()); await waits('o3', ADA, 'gen1-notes'); assert.deepEqual(here(await w.asked(ADA)), without('notes'));
});
test('one they had disconnected before it moved is here, and it’s said they chose that', async () => {
  const w = world(); await w.lives(ADA, 'gen1-notes', { closed: true }); await w.lives(ADA, 'gen1-people', { here: 4 }); assert.deepEqual((await w.asked(ADA)).map((r) => [r.part, r.is, r.chose]), [['people', 'here', false], ['notes', 'here', true]]);
});
test('each area that was copied is here only once it’s on', async () => {
  for (const [part, area] of Object.entries(COPIED) as [Part, string][]) { const w = world(); for (const state of ['copying', 'checked', 'back']) { await w.crossed(ADA, area, state); assert.deepEqual(await w.asked(ADA), [], `${part} ${state}`); } await w.crossed(ADA, area); assert.deepEqual(here(await w.asked(ADA)), [part]); }
});
test('files they went on without don’t keep files there, and it’s said', async () => {
  const w = world(); await w.crossed(ADA, 'files'); await w.crossed(MAYA, 'files'); await w.carried(ADA, 'files', 'f1', 'left'); await w.carried(ADA, 'files', 'f2', 'here');
  assert.deepEqual((await w.asked(ADA, MAYA)).map((r) => [r.account, r.part, r.chose]), [[ADA, 'files', true], [MAYA, 'files', false]]);
});
test('a file or a ride that came to light there after the switch keeps that part there until it’s here, or they go on without it', async () => {
  for (const [area, part, kind] of [['files', 'files', 'file'], ['fitness', 'fitness', 'activity']] as const) {
    const w = world(); await w.lives(ADA, 'gen1-fitness'); await w.crossed(ADA, area); const is = async () => (await w.asked(ADA)).find((r) => r.part === part);
    for (const state of ['found', 'copied', 'stuck']) { await w.carried(ADA, area, 'x1', state, kind); assert.equal(await is(), undefined, `${part} ${state}`); } await w.carried(ADA, area, 'x1', 'here', kind); assert.equal((await is())!.chose, false); await w.carried(ADA, area, 'x1', 'left', kind); assert.equal((await is())!.chose, true);
  }
});
test('a place that can’t be put on a map doesn’t keep weather there: it’s named, and left out of the count', async () => { const w = world(); await w.crossed(ADA, 'weather'); await w.carried(ADA, 'weather', '0,0', 'stuck', 'place'); assert.deepEqual(here(await w.asked(ADA)), ['weather']); });
test('a photo set here that hasn’t reached the first one yet keeps photos there', async () => {
  const w = world(), owed = (n: number) => w.run("INSERT OR REPLACE INTO photos (account, v, at, owed) VALUES (?, 'v', 1, ?)", ADA, n); await w.crossed(ADA, 'photo'); await owed(1); assert.deepEqual(await w.asked(ADA), []); await owed(0); assert.deepEqual(here(await w.asked(ADA)), ['photo']);
});
test('a planned route is looked at by itself: Fitness can be here and a route still not be', async () => {
  const w = world(); await w.lives(ADA, 'gen1-fitness'); await w.crossed(ADA, 'fitness'); await w.carried(ADA, 'fitness', 'a1', 'here', 'activity');
  for (const state of ['found', 'copied', 'stuck']) { await w.carried(ADA, 'fitness', 'r1', state, 'route'); assert.deepEqual(here(await w.asked(ADA)), ['fitness'], state); }
  await w.carried(ADA, 'fitness', 'r1', 'here', 'route'); assert.deepEqual(here(await w.asked(ADA)), ['fitness', 'routes']);
  await w.carried(ADA, 'fitness', 'r1', 'left', 'route', 'too long'); assert.deepEqual((await w.asked(ADA)).map((r) => [r.part, r.chose]), [['fitness', false], ['routes', true]]); await w.carried(ADA, 'fitness', 'a1', 'left', 'activity'); assert.deepEqual((await w.asked(ADA)).map((r) => [r.part, r.chose]), [['fitness', true], ['routes', true]]);
});
test('what they’d put in the Bin here, a route the same way round as one that came, and an outing that’s over aren’t things they chose to go without', async () => {
  const w = world(); await w.lives(ADA, 'gen1-fitness'); await w.crossed(ADA, 'fitness'); const is = async () => (await w.asked(ADA)).map((r) => [r.part, r.is, r.chose]), fine = [['fitness', 'here', false], ['routes', 'here', false]];
  await w.carried(ADA, 'fitness', 'a1', 'left', 'activity', null, { removed: true }); await w.carried(ADA, 'fitness', 'r1', 'left', 'route'); await w.carried(ADA, 'fitness', 'o1', 'left', 'outing', 'Sunday’s ride is in your diary.'); assert.deepEqual(await is(), fine);
  await w.carried(ADA, 'fitness', 'a2', 'left', 'activity', 'came out differently'); assert.deepEqual(await is(), [['fitness', 'here', true], fine[1]]);
});
test('a file they’ve since deleted there isn’t still there, nor something they went on without', async () => {
  const w = world(); await w.crossed(ADA, 'files'); const is = async () => (await w.asked(ADA)).map((r) => [r.part, r.chose]);
  for (const state of ['found', 'copied', 'stuck']) { await w.carried(ADA, 'files', 'f1', state); assert.deepEqual(await is(), [], state); await w.carried(ADA, 'files', 'f1', state, 'file', null, { gone: true }); assert.deepEqual(await is(), [['files', false]], state); }
  await w.carried(ADA, 'files', 'f1', 'left', 'file', 'too big', { gone: true }); assert.deepEqual(await is(), [['files', false]]);
});
test('a route that couldn’t come holds nothing up once another’s been planned over it there, and the newest one still does', async () => {
  const w = world(); await w.crossed(ADA, 'fitness'); const route = (ref: string, state: string, at: number, who = ADA) => w.carried(who, 'fitness', ref, state, 'route', state === 'here' ? null : 'too long', {}, at), is = async () => here(await w.asked(ADA));
  await route('r1', 'here', 1); await route('r2', 'stuck', 2); assert.deepEqual(await is(), []); await route('r9', 'here', 9, TOM); await w.carried(ADA, 'fitness', 'a1', 'here', 'activity', null, {}, 9); assert.deepEqual(await is(), [], 'only another route of theirs'); await route('r3', 'here', 3); assert.deepEqual(await is(), ['routes']); await route('r4', 'stuck', 4); assert.deepEqual(await is(), []);
});
test('Fitness that began here, before anyone signed in there, isn’t Fitness that came from there', async () => {
  const w = world(); await w.lives(ADA, 'gen1-fitness', { none: true }); await w.crossed(ADA, 'fitness', 'on', {}); assert.deepEqual(await w.asked(ADA), []); await w.crossed(ADA, 'fitness', 'copying'); assert.deepEqual(await w.asked(ADA), [], 'nor while it’s on its way'); await w.crossed(ADA, 'fitness'); assert.deepEqual(here(await w.asked(ADA)), ['fitness', 'routes']);
});
test('five hundred people are asked about at once', async () => {
  const w = world(), all = Array.from({ length: 500 }, (_, i) => `acc_${String(i).padStart(4, '0')}`); await w.crossed(all[499]!, 'astra'); assert.deepEqual(await w.asked(...all), [{ account: all[499], part: 'astra', is: 'here', chose: false }]);
});

test('every part of core’s is looked for in one place, and nothing can move that isn’t a part', () => {
  assert.deepEqual([...Object.keys(LIVES), ...Object.keys(COPIED)].sort(), [...MINE].sort()); for (const [part, home] of Object.entries(LIVES)) assert.equal(home, `gen1-${part}`);
  // (each area someone can move, and the parts it is. A new one has to be said here, and be a part, before anything can be shut without it)
  const areas: Record<MoveId, readonly Part[]> = { diary: ['people', 'calendar', 'notes', 'reminders', 'rules'], files: ['files'], photo: ['photo'], weather: ['weather'], money: ['markets'], mail: ['mail'], fitness: ['fitness', 'routes'], astra: ['astra'], chat: ['chat'] };
  assert.deepEqual(Object.keys(areas).sort(), [...MoveId.options].sort()); assert.deepEqual(Object.values(areas).flat().sort(), Object.keys(PARTS).sort());
});
test('no name is used for a home, a copy or a move that isn’t one of the parts', () => {
  const root = new URL('../../../', import.meta.url), read = (dir: string): string[] => readdirSync(new URL(dir, root), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(new URL(`${dir}/${f}`, root), 'utf8'));
  // (what its Today knew from their mail is mail's to hand over, and is never moved by itself; a file a device still had is noted under `left`)
  const homes = new Set<string>([...Object.keys(PARTS).map((p) => `gen1-${p}`), 'gen1-day']), areas = new Set<string>([...MoveId.options, 'left']), said = [...read('services/core/src'), ...read('services/live/src'), ...read('connectors')];
  const used = said.flatMap((s) => [...s.matchAll(/'(gen1-[a-z]+)'/g)].map((m) => m[1]!)); assert.ok(used.includes('gen1-notes')); assert.deepEqual([...new Set(used)].filter((n) => !homes.has(n)), []);
  const copies = said.flatMap((s) => [...s.matchAll(/\barea = '([a-z]+)'/g)].map((m) => m[1]!)); assert.deepEqual([...new Set(copies)].filter((n) => !areas.has(n)), []);
});

/* ---- Fitness as it really moves (src/carry/fitness.ts) ---- */
describe('someone’s real Fitness', () => {
  beforeEach(() => pretend()); const says = async (s: Stage) => (await standsOf(s.db, [s.me.account])).filter((r) => r.part === 'fitness' || r.part === 'routes').map((r) => [r.part, r.is, r.chose]), HERE = [['fitness', 'here', false], ['routes', 'here', false]];
  test('is there until the moment it’s switched, here from then on, and there again once it’s gone back', async () => {
    const s = await whole(); assert.deepEqual(await says(s), []); await s.until('copy', 'checked'); assert.deepEqual(await says(s), []); await s.until('here', 'on'); assert.deepEqual(await says(s), HERE);
    await s.until('back', 'back'); assert.deepEqual(await says(s), []); await s.until('here', 'on'); assert.deepEqual(await says(s), HERE);
  });
  test('a ride added there afterwards keeps it there only until the next look has brought it', async () => {
    const s = await whole(); await s.until('here', 'on'); await s.wrong('second', { times: null }); await s.ride('g900', at(-1, 7), { name: 'From the watch' }); s.wait(HOUR); await s.carry('here'); assert.deepEqual(await says(s), HERE.slice(1));
    await s.well(); s.wait(HOUR); await s.carry('here'); assert.ok((await s.alive()).some((r) => r.title === 'From the watch')); assert.deepEqual(await says(s), HERE);
  });
  test('one they’d thrown away here isn’t left behind, and those they went on without are', async () => {
    const s = await whole(); await s.until('copy', 'checked'); await s.run('UPDATE items SET deleted = ?2, version = version + 1 WHERE id = ?1', (await s.by('gen1-fitness', 'g105')).id, s.now()); await s.until('here', 'on'); assert.equal(await s.one("SELECT count(*) FROM carried WHERE state = 'left'"), 1); assert.deepEqual(await says(s), HERE);
    const t = await stage(); await five(t); await t.wrong('second', { times: null }); await t.until('copy', 'checked', { turns: 300 }); await t.well(); await t.until('here', 'on', { without: true }); assert.deepEqual(await says(t), [['fitness', 'here', true], HERE[1]]);
  });
  test('and someone who has never opened it, with nothing there, is still there until it’s looked at', async () => { const s = await stage('ada'); assert.deepEqual(await says(s), []); await s.until('here', 'on'); assert.deepEqual(await says(s), HERE); });
  test('and someone whose Fitness began here, signed in there since, has it all still to come', async () => {
    const s = await stage(); assert.equal(await newHere(ctx(s.env, { ...s.me, gen1: undefined } as typeof s.me, Date.now())), true); await five(s); assert.deepEqual(await says(s), []);
    await s.until('copy', 'checked'); assert.deepEqual(await says(s), []); await s.until('here', 'on'); assert.deepEqual(await says(s), HERE);
  });
});
test('real files, gone back from, with one deleted there meanwhile: all that’s left there is here again', async () => {
  const t = await crossing(), says = async () => (await standsOf(t.db, [t.me.account])).map((r) => [r.part, r.is, r.chose]); assert.deepEqual(await says(), []); await t.all(); assert.deepEqual(await says(), [['files', 'here', false]]);
  await t.go('back'); assert.deepEqual(await says(), []); t.hands.trash(t.id('none')); assert.equal((await t.all()).state, 'on'); assert.deepEqual(await says(), [['files', 'here', false]]);
});
