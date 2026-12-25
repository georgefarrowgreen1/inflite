// What the night clears away of what 2.5 keeps, and what it leaves. (Accounts deleted in the first generation are in access.test.ts and first.test.ts.)
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { DAY, HOUR } from '../src/env.ts'; import { sweep } from '../src/sweep.ts'; import { join, world } from './support/people.ts';

const NOW = Date.parse('2027-03-10T02:30:00Z');
async function put() {
  const w = world({ gen1: false }), p = await join(w), run = (sql: string, ...v: unknown[]) => w.db.prepare(sql).bind(...v).run(), ids = async (sql: string) => (await w.db.prepare(sql).all<{ id: unknown }>()).results.map((r) => r.id);
  await run('UPDATE sessions SET created = ?1, seen = ?1', NOW - HOUR); return { ...w, p, run, ids };
}
test('a way back in goes a day after it ran out, but not while the sign-in it made is still there', async () => {
  const w = await put(), ses = (await w.row<{ id: string }>('SELECT id FROM sessions'))!.id, add = (id: string, expires: number, session: string | null = null) => w.run("INSERT INTO backs (id, account, by, hash, session, ready, created, expires) VALUES (?, ?, 'self', 'h', ?, 1, 1, ?)", id, w.p.id, session, expires);
  await add('open', NOW + HOUR); await add('just', NOW - DAY + HOUR); await add('old', NOW - DAY - HOUR); await add('came', NOW - 9 * DAY, ses); await add('left', NOW - 9 * DAY, 'ses_gone'); await sweep(w.env, NOW); assert.deepEqual(await w.ids('SELECT id FROM backs ORDER BY id'), ['came', 'just', 'open']);
  await w.run('DELETE FROM sessions'); await sweep(w.env, NOW); assert.deepEqual(await w.ids('SELECT id FROM backs ORDER BY id'), ['just', 'open']);
});
test('an earlier account key goes at its time and no sooner', async () => {
  const w = await put(), add = (e: number, until: number) => w.run("INSERT INTO old_keys (account, epoch, body, until) VALUES (?, ?, '{}', ?)", w.p.id, e, until); await add(1, NOW - 1); await add(2, NOW + 1); await sweep(w.env, NOW); assert.deepEqual(await w.ids('SELECT epoch AS id FROM old_keys'), [2]);
});
test('what apps used is kept thirty days; letters and what the owner did, a year', async () => {
  const w = await put(); for (const d of ['2027-02-07', '2027-02-08', '2027-03-10']) await w.run("INSERT INTO uses VALUES (?, 'app_1', ?, 'day.get', 1)", w.p.id, d);
  for (const [id, at] of [['old', NOW - 366 * DAY], ['new', NOW - 364 * DAY]] as const) { await w.run("INSERT INTO letters (id, name, email, words, at) VALUES (?, 'Ada', 'ada@home.example', 'Hello', ?)", id, at); await w.run('INSERT INTO owner_log (at, say) VALUES (?, ?)', at, id); }
  await sweep(w.env, NOW); assert.deepEqual(await w.ids('SELECT day AS id FROM uses ORDER BY day'), ['2027-02-08', '2027-03-10']); assert.deepEqual(await w.ids('SELECT id FROM letters'), ['new']); assert.deepEqual(await w.ids('SELECT say AS id FROM owner_log'), ['new']);
});
test('who’s written today isn’t known tomorrow: their marks and the day’s salt both go, and today’s stay', async () => {
  const w = await put(), add = (day: string, at: number) => Promise.all([w.run('INSERT INTO senders VALUES (?, ?, 1)', `who-${day}`, day), w.run("INSERT INTO settings (k, v, at) VALUES ('salt', 's', ?1) ON CONFLICT (k) DO UPDATE SET at = ?1", at)]);
  await w.run("INSERT INTO settings (k, v, at) VALUES ('first', 'on', 1)"); await add('2027-03-09', NOW - 3 * HOUR); await sweep(w.env, NOW); assert.deepEqual([await w.ids('SELECT who AS id FROM senders'), await w.ids('SELECT k AS id FROM settings WHERE k NOT LIKE 'tips:%'')], [[], ['first']]);
  await add('2027-03-10', NOW - HOUR); await sweep(w.env, NOW); assert.deepEqual([await w.ids('SELECT who AS id FROM senders'), await w.ids('SELECT k AS id FROM settings WHERE k NOT LIKE 'tips:%' ORDER BY k')], [['who-2027-03-10'], ['first', 'salt']]);
});
