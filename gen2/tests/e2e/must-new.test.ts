// Somebody new, before and after everybody's things have to come from the older InFlite: they joined InFlite 2 by a link, and all they know is this one. An account was
// made for them there all the same, and one of each thing they make here is given to it. Then a release has every area come, and they never hear a word of an older one:
// not as they come in, nor the next day, nor a week later. What they made is kept here from then on, each once. All of InFlite 2 is real, beside the stand-in.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join as at } from 'node:path';
import { MoveId } from '@inflite/contract';
import { launch } from '../../tools/browser.mjs'; import { still } from '../../tools/shots.mjs'; import * as chat from '../../tools/older/chat.mjs'; import * as diary from '../../tools/older/diary.mjs'; import * as files from '../../tools/older/files.mjs'; import * as fitness from '../../tools/older/fitness.mjs'; import type { Area } from '../../tools/older/index.mjs'; import * as money from '../../tools/older/money.mjs'; import * as weather from '../../tools/older/weather.mjs';
import { standIn } from './older.ts'; import { device, join } from './people.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

const until = async <T>(what: string, f: () => Promise<T | null | undefined | false>, ms = 60_000, said = async () => ''): Promise<T> => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 200))) { const x = await f(); if (x) return x; } throw new Error(`never happened: ${what} ${await said()}`); };
const AREAS = ['diary', 'files', 'photo', 'weather', 'money', 'fitness'], SCREENS = ['/', '/week', '/people', '/library', '/money', '/weather', '/fitness', '/settings', '/settings/rules', '/settings/notifications', '/settings/storage', '/settings/moved', '/settings/bring', '/settings/delete', '/settings/chats'];

test('one of each thing they make is given to the older one, and once it all has to come nobody tells them of it, whenever they’re back; and it’s all here, once', { timeout: 175_000 }, async (t) => {
  const state = mkdtempSync(at(tmpdir(), 'inflite2-new-')), g = await standIn({ diary, files, weather, money: money as unknown as Area, fitness: fitness as unknown as Area, chat: chat as unknown as Area }), b = await launch(); g.state('diary').put('pace', 1e6);
  const begin = (MOVES: string, port?: number) => stack({ entry: 'tests/e2e/hands.ts', gen1: g.folder, state, ...port ? { port } : {}, vars: { live: { MOVES } } }); let s: Stack = await begin(''); t.after(async () => { await b.close(); await s.stop(); await g.stop(); rmSync(state, { recursive: true, force: true }); });
  const d = await device(b, s), p = d.page; p.setDefaultTimeout(20_000); const { account } = await join(d, await s.invite(), 'Hana');
  const theirs = async () => (await (await s.db('core')).prepare("SELECT id, title, source, ref FROM items WHERE owner = ?1 AND deleted IS NULL AND title LIKE 'New %' ORDER BY title").bind(account).all<{ id: string; title: string; source: string; ref: string | null }>()).results;
  await p.evaluate(async () => {
    const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString(), make = (body: object) => hands.data.call('items.make', { body: body as never });
    await make({ type: 'event', title: 'New event', starts: day(1), ends: day(1.05), data: {} }); await make({ type: 'document', title: 'New note', data: { kind: 'note', body: '<p>Milk</p>' } }); await make({ type: 'person', title: 'New person', data: { emails: ['new@else.example'] } });
    await make({ type: 'task', title: 'New reminder', data: { due: day(2) } }); await make({ type: 'money', title: 'New holding', data: { kind: 'holding', symbol: 'RR.L', units: 10, amount: 5000, currency: 'GBP' } });
  });
  const given = await until('the older one has one of each', async () => { const all = await theirs(); return all.length === 5 && all.every((i) => i.ref) && all; }, 40_000, async () => JSON.stringify(await theirs())); assert.deepEqual(given.map((i) => i.source).sort(), ['gen1-calendar', 'gen1-markets', 'gen1-notes', 'gen1-people', 'gen1-reminders']);

  const port = Number(new URL(s.url).port); await s.stop(); s = await begin(MoveId.options.map((a) => `${a}:must`).join(), port); const live = () => s.db('live');
  const rows = async () => (await (await live()).prepare("SELECT area, part, state, step, note FROM moves WHERE account = ?1 AND area <> 'offer' ORDER BY area, part").bind(account).all<{ area: string; part: string; state: string }>()).results;
  const never = async (when: string) => { for (const path of SCREENS) { await p.goto(path); await p.locator('.i-title, h1').first().waitFor(); await still(p); assert.doesNotMatch(await p.locator('body').innerText(), /older InFlite|(is|are) on (its|their) way|coming from the older|Your things are/i, `${path} ${when}`); } assert.deepEqual(await p.evaluate(() => hands.data.call('moves.list')), { moves: [] }, when); };
  await never('as it’s on its way');
  const o = await s.mf.getDurableObjectNamespace('ACCOUNT', 'live') as unknown as { idFromName(n: string): unknown; get(id: unknown): { run(a: string, op: string, args: unknown[]): Promise<unknown> } }, round = (area: string) => o.get(o.idFromName(account)).run(account, 'stir', [area]);
  await until('it’s all kept here', async () => { await round('files'); const r = (await rows()).filter((x) => x.area !== 'chat'); return AREAS.every((a) => r.some((x) => x.area === a)) && r.every((x) => x.state === 'moved'); }, 60_000, async () => JSON.stringify(await rows()));
  // (a day and a week on: whatever was known of the older one is too old to go by, and it's looked at again)
  for (const when of ['the next day', 'a week later']) { await (await live()).prepare("UPDATE moves SET started = started - 604800000, done = done - 604800000, was = json_set(was, '$.there.next', 0) WHERE account = ?1").bind(account).run(); for (const a of AREAS) await round(a); await p.goto('/'); await never(when); }
  assert.deepEqual((await theirs()).map((i) => [i.id, i.title, i.source]), given.map((i) => [i.id, i.title, 'inflite']), 'each is here once, is the one they made, and is kept here'); assert.deepEqual(d.errors, []);
});
