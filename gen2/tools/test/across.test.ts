// What the switch and the counts ask, asked of real databases: made by the services' own migrations, so a column that's renamed there is found here.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { DatabaseSync } from 'node:sqlite'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { PARTS } from '@inflite/contract/older.ts'; import { before, older } from '../across.mjs'; import { siteOf, type Run, type Site } from '../cloud.mjs'; import { routesOf, stepsOf } from '../doors.mjs'; import { looked } from '../switch.mjs'; import type { Ask } from '../zone.mjs';

const NOW = Date.parse('2027-05-04T10:00:00Z'), DAY = 864e5, live = siteOf('live'), next = siteOf('next');
const made = (service: string, /** tables an earlier release brings, as it has them, until its migrations are here */ until: Record<string, string> = {}) => {
  const at = new URL(`../../services/${service}/migrations/`, import.meta.url), db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false }); let files: string[] = []; try { files = readdirSync(at).filter((f) => f.endsWith('.sql')).sort(); } catch { /* a service that's still to come */ }
  for (const f of files) db.exec(readFileSync(new URL(f, at), 'utf8')); for (const [name, sql] of Object.entries(until)) if (!db.prepare('SELECT 1 FROM sqlite_schema WHERE name = ?').get(name)) db.exec(sql); return db;
};
/** The first InFlite's three databases, as far as they're asked (its own migrations have the rest). */
const first = () => { const all = new DatabaseSync(':memory:'); all.exec(`CREATE TABLE pg_users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, delete_at INTEGER); CREATE TABLE pg_passkeys (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, alg INTEGER NOT NULL); ${['pg', 'td', 'mk', 'fx'].map((p) => `CREATE TABLE ${p}_push (endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL);`).join(' ')}
  CREATE TABLE hive_routines (user_id TEXT NOT NULL, kind TEXT NOT NULL, expires INTEGER NOT NULL); CREATE TABLE atlas_ride_watch (user_id TEXT PRIMARY KEY, data TEXT NOT NULL); CREATE TABLE wx_accts (user_id TEXT PRIMARY KEY, data TEXT NOT NULL, ver INTEGER NOT NULL); CREATE TABLE wx_devs (dev TEXT PRIMARY KEY, user_id TEXT);
  INSERT INTO wx_accts VALUES ('g-maya', '{}', 1); INSERT INTO wx_devs VALUES ('d1', 'g-tom'), ('d2', NULL);
  INSERT INTO pg_users VALUES ('g-maya', 'maya@home.example', NULL), ('g-tom', 'tom@home.example', NULL), ('g-going', 'going@home.example', 5), ('g-here', 'x@gen2.invalid', NULL); INSERT INTO pg_passkeys VALUES ('k1', 'g-maya', -7), ('k2', 'g-maya', -8), ('k3', 'g-tom', -257), ('k4', 'g-going', -7);`); return all; };
/** Everyone brought, everything moved, and nobody told twice. */
function world(site: Site) {
  const dbs = {
    identity: made('identity'), core: made('core'), doors: made('doors'), bio: first(), hive: new DatabaseSync(':memory:'), box: new DatabaseSync(':memory:'),
    live: made('live', { left_devices: 'CREATE TABLE left_devices (account TEXT NOT NULL, device TEXT NOT NULL, found INTEGER NOT NULL, sent INTEGER NOT NULL, kept INTEGER NOT NULL, waiting INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (account, device))', older_seen: 'CREATE TABLE older_seen (part TEXT PRIMARY KEY, n INTEGER NOT NULL, chose INTEGER NOT NULL DEFAULT 0, say TEXT NOT NULL, at INTEGER NOT NULL)' }),
    mail: made('mail', { crossings: 'CREATE TABLE crossings (account TEXT NOT NULL, area TEXT NOT NULL, state TEXT NOT NULL, started INTEGER NOT NULL, direct INTEGER, old INTEGER, spare INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (account, area))' }),
    status: made('status', { days: 'CREATE TABLE days (part TEXT, day TEXT)', incidents: 'CREATE TABLE incidents (id TEXT PRIMARY KEY, ended INTEGER, real INTEGER NOT NULL DEFAULT 1)' }),
  };
  dbs.hive.exec('CREATE TABLE atlas_project_briefs (owner TEXT NOT NULL, id TEXT NOT NULL)'); dbs.box.exec('CREATE TABLE push_subs (endpoint TEXT PRIMARY KEY)');
  dbs.identity.exec(`INSERT INTO accounts (id, name, known, role, zone, gen1, created) VALUES ('acc_maya', 'Maya', 'maya', 'owner', 'Europe/London', 'g-maya', 1), ('acc_tom', 'Tom', 'tom', 'member', 'Europe/London', 'g-tom', 1); INSERT INTO older (account, kept, at) VALUES ('acc_maya', 'x', 1), ('acc_tom', 'x', 1);
    INSERT INTO passkeys (id, account, key, alg, count, rp, carried, created) VALUES ('k1', 'acc_maya', 'x', -7, 0, 'inflite.ai', 1, 1), ('k3', 'acc_tom', 'x', -257, 0, 'inflite.ai', 1, 1); INSERT INTO settings VALUES ('found_at', 'x', ${NOW - 1000}); INSERT INTO found VALUES ('g-maya', 1, 2, NULL), ('g-tom', 1, NULL, NULL);`);
  dbs.core.exec("INSERT INTO crossings (account, area, state, started) VALUES ('acc_maya', 'weather', 'on', 1), ('acc_tom', 'weather', 'on', 1), ('acc_tom', 'files', 'on', 1)");
  for (const p of Object.keys(PARTS)) dbs.live.prepare('INSERT INTO older_seen (part, n, say, at) VALUES (?, 0, ?, ?)').run(p, p, NOW - 60_000); dbs.mail.exec(`INSERT INTO crossings (account, area, state, started, direct) VALUES ('acc_maya', 'mail', 'on', 1, ${NOW - 40 * DAY})`);
  const s = structuredClone(site), mail = s.services.mail as unknown as { d1_databases: { binding: string; database_name: string }[] }; mail.d1_databases = [mail.d1_databases[0]!, { binding: 'OLD_DB', database_name: 'box' }]; const calls: string[] = [], /** tables that aren't there */ gone = new Set<string>();
  const of = (name: string) => ({ 'bio-db': dbs.bio, 'inflite-atlas-production': dbs.hive, box: dbs.box, status: dbs.status })[name] ?? dbs[/-(identity|core|live|mail|doors)$/.exec(name)![1] as 'live'];
  const run: Run = async (_s, _v, a) => { calls.push(a.at(-1)!); if (a[0] !== 'd1') return { ok: true, out: '{"token":"t"}', err: '' }; try { return { ok: true, out: JSON.stringify([{ results: of(a[2]!).prepare(a.at(-1)!).all() }]), err: '' }; } catch (e) { if (gone.has(/no such table: (\w+)/.exec((e as Error).message)?.[1] ?? '')) return { ok: false, out: '', err: (e as Error).message }; assert.fail(`${(e as Error).message}: ${a.at(-1)}`); } };
  const ask: Ask = async () => Response.json({ version: '2.5.1' }), state = mkdtempSync(join(tmpdir(), 'across-')); writeFileSync(join(state, 'backup.json'), JSON.stringify({ at: NOW - DAY, hash: 'h', proved: true })); writeFileSync(join(state, 'practice.json'), JSON.stringify({ home: NOW - DAY })); writeFileSync(join(state, 'index.html'), '');
  return { ...dbs, site: s, run, calls, drop: (db: DatabaseSync, table: string) => { gone.add(table); db.exec(`DROP TABLE ${table}`); }, weather: async (without?: number) => (await before(s, 'weather', { run, fetch: (async () => Response.json({ version: '2.8.2' })) as unknown as typeof fetch, now: NOW, state, without, status: 'status', said: { weather: { without: NOW + DAY, week: NOW + DAY } } })).filter((f) => / only in the older /.test(f.what)).map((f) => `${f.kind}: ${f.what}`).join('\n'), end: () => { rmSync(state, { recursive: true }); }, stops: async (step: string) => (await before(s, step, { run, fetch: ask as unknown as typeof fetch, now: NOW, state, returns: true, status: 'status' })).filter((f) => f.kind === 'switch').map((f) => f.what), found: async (step: string) => (await before(s, step, { run, fetch: ask as unknown as typeof fetch, now: NOW, state, returns: true, status: 'status' })).map((f) => f.what),
    wrong: async () => (await older(s, { run, now: NOW, built: state })).filter((r) => r.ok === false).map((r) => r.what), rows: () => older(s, { run, now: NOW, built: state }) };
}

test('with everyone brought and everything moved, nothing stops home, and both sides agree', async () => {
  const w = world(live), n = world(next); try { assert.deepEqual(await w.stops('home'), []); assert.deepEqual(await n.stops('home'), []); assert.deepEqual(await w.wrong(), []); } finally { w.end(); n.end(); }
});
test('every question, of every step, is one the databases as they’re made can answer', async () => {
  for (const site of [live, next]) { const w = world(site); try { for (const step of [...stepsOf(site), 'settle']) await w.stops(step); w.doors.exec("INSERT INTO seen VALUES ('2027-05-03', 'chat.inflite.ai', 'opened', 2)"); w.live.exec(`INSERT INTO left_devices VALUES ('acc_tom', 'd', 3, 2, 1, 0, ${NOW})`);
    const said = await looked(w.site, { run: w.run, env: { CLOUDFLARE_API_TOKEN: 't' }, pause: 0, now: NOW, fetch: (async (u: string) => Response.json({ success: true, result: u.includes('/routes') ? routesOf(site, 'home') : [{ id: 'z' }] })) as unknown as typeof fetch }); assert.match(said, /1 device came across, nothing waiting \(3 found, 2 sent, 1 kept\)/); assert.match(said, /chat\.inflite\.ai: opened 2 times/); assert.ok(w.calls.length >= stepsOf(site).length); } finally { w.end(); } }
});
test('a device the older Weather tells with nobody signed in is counted apart', async () => { const w = world(live); try { assert.match((await w.found('weather')).join('\n'), /also tells 1 device with nobody signed in/); assert.ok(!(await w.stops('weather')).some((x) => /nobody signed in/.test(x))); } finally { w.end(); } });
test('whoever has weather there and hasn’t moved it here is left, once, whether or not they’re here; and nobody who has none there', async () => {
  const w = world(live), NOBODY = 'done: Nobody has their weather only in the older InFlite.', here = (id: string, more = '') => { w.identity.exec(`INSERT INTO accounts (id, name, known, role, zone, gen1, created) VALUES ('acc_${id}', '${id}', '${id}', 'member', 'Europe/London', 'g-${id}', ${NOW - 60_000})`); if (more) w.identity.exec(`UPDATE accounts SET ${more} WHERE id = 'acc_${id}'`); }, only = (n: string, h: string) => `switch: ${n} places or notices only in the older Weather, and ${h}.`; try {
    assert.equal(await w.weather(), NOBODY, 'here and moved'); here('none'); assert.equal(await w.weather(), NOBODY, 'here, with none there'); w.live.exec("UPDATE older_seen SET n = 9 WHERE part = 'weather'"); assert.equal(await w.weather(), NOBODY, 'whatever’s said of those who are here');
    // (several devices and places of one person's)
    w.bio.exec("INSERT INTO wx_devs VALUES ('d3', 'g-ada'), ('d4', 'g-ada'), ('d5', 'g-ada'); INSERT INTO wx_accts VALUES ('g-ada', '{}', 1)"); assert.equal(await w.weather(), only('1 person has', 'no account here'));
    // (brought a minute ago: older_seen can't have counted them yet)
    here('ada'); assert.equal(await w.weather(), only('1 person has', 'an account here')); w.core.exec("INSERT INTO crossings (account, area, state, started) VALUES ('acc_ada', 'weather', 'copying', 1), ('acc_ada', 'files', 'on', 1)"); assert.equal(await w.weather(), only('1 person has', 'an account here'), 'not until it has moved');
    // (being removed: what's here goes, moved or not)
    w.identity.exec(`UPDATE accounts SET gone = ${NOW} WHERE id = 'acc_tom'`); assert.equal(await w.weather(1), only('2 people have', '1 of them has an account here'), 'more than they said'); assert.match(await w.weather(2), /^note: 2 people have [^]* 1 of them has an account here\. The owner has said to go on all the same\.$/); w.identity.exec("DELETE FROM accounts WHERE id = 'acc_tom'"); assert.match(await w.weather(), /^switch: 2 people have /, 'and once they’ve gone');
    w.core.exec("UPDATE crossings SET state = 'on' WHERE account = 'acc_ada'"); assert.equal(await w.weather(), only('1 person has', 'no account here')); w.core.exec("UPDATE crossings SET state = 'back' WHERE account = 'acc_ada'"); assert.match(await w.weather(), /^switch: 2 people have /, 'it went back');
  } finally { w.end(); }
});
test('a table that isn’t there is one that couldn’t be read, and never nobody', async () => {
  for (const [db, table] of [['bio', 'wx_accts'], ['bio', 'wx_devs'], ['core', 'crossings'], ['identity', 'accounts']] as const) { const w = world(live); try { w.drop(w[db], table); assert.equal(await w.weather(99), 'switch: Who has their weather only in the older InFlite couldn’t be read.', table); } finally { w.end(); } }
});
test('a device with something to send stops the end of it, unless it hasn’t been heard from for sixty days, and then that’s said', async () => {
  const w = world(live), add = (d: string, waiting: number, days: number) => w.live.prepare('INSERT INTO left_devices VALUES (?, ?, 3, 1, 1, ?, ?)').run('acc_tom', d, waiting, NOW - days * DAY), of = (all: string[]) => all.filter((s) => /device/i.test(s)); try {
    assert.deepEqual(of(await w.found('settle')), ['No device has anything left to send.']); add('a', 2, 61); add('b', 0, 1); assert.deepEqual(of(await w.stops('settle')), []); assert.deepEqual(of(await w.found('settle')), ['No device has anything left to send, but one that hasn’t been heard from for 60 days.']); add('c', 1, 59); assert.deepEqual(of(await w.stops('settle')), ['1 device still has things to send.']);
  } finally { w.end(); }
});
test('somebody only there stops it, and somebody who has left doesn’t', async () => {
  const w = world(live); try {
    w.bio.exec("INSERT INTO pg_users VALUES ('g-ada', 'ada@home.example', NULL); INSERT INTO pg_passkeys VALUES ('k5', 'g-ada', -7)"); assert.deepEqual(await w.stops('home'), ['1 account in the older InFlite has nobody here, and was never looked for.']);
    w.identity.exec("INSERT INTO found VALUES ('g-ada', 1, NULL, 'busy')"); assert.deepEqual(await w.stops('home'), ['1 person in the older InFlite hasn’t been brought here.']); assert.deepEqual(await w.wrong(), ['Accounts', 'Their old names and Chat keys, kept here', 'Passkeys']);
    w.identity.exec("UPDATE found SET done = 9, why = 'left' WHERE gen1 = 'g-ada'"); assert.deepEqual(await w.stops('home'), []); assert.ok((await w.found('home')).includes('Everyone in the older InFlite is here, but 1 person who left.')); assert.deepEqual(await w.wrong(), []);
    // (and back again by their own doing, they're somebody here like anyone)
    w.identity.exec("INSERT INTO accounts (id, name, known, role, zone, gen1, created) VALUES ('acc_ada', 'Ada', 'ada', 'member', 'Europe/London', 'g-ada', 1)"); assert.deepEqual(await w.stops('home'), []); assert.ok((await w.wrong()).includes('Their old names and Chat keys, kept here'));
  } finally { w.end(); }
});
test('whoever the older one still tells is counted: by what’s been quietened, not by what was thought to be', async () => {
  const w = world(live), put = (area: string, account: string, was: object, step = 'done', part = area) => { w.live.prepare("INSERT INTO moves (account, area, part, state, step, was, started) VALUES (?, ?, ?, 'moved', ?, ?, 1)").run(account, area, part, step, JSON.stringify(was)); }, n = async (what: string) => (await w.rows()).find((r) => r.what === what)!.there; try {
    put('money', 'acc_maya', { hushed: true, older: { alerts: true, wrap: true } }); put('files', 'acc_maya', {}); put('weather', 'acc_maya', {}); assert.equal(await n('Parts moved that it still tells people of'), 0);
    put('chat', 'acc_maya', { older: { kinds: {} } }); put('chat', 'acc_tom', {}, 'done', 'one'); put('chat', 'acc_tom', { hushed: true }, 'done', 'two'); put('diary', 'acc_tom', {}, 'hush'); assert.equal(await n('Parts moved that it still tells people of'), 2);
    w.box.exec("INSERT INTO push_subs VALUES ('a'), ('b')"); assert.equal(await n('Devices the older Mail tells by itself'), 2); assert.ok((await w.wrong()).includes('Devices the older Mail tells by itself')); w.mail.exec('UPDATE crossings SET spare = 1'); assert.ok(!(await w.wrong()).includes('Devices the older Mail tells by itself'));
    const LATE = 'Mailboxes it was still sent mail for in the last 30 days'; for (const [set, late] of [[`old = ${NOW - DAY}`, 1], [`old = ${NOW - 31 * DAY}`, 0], ['direct = NULL', 1], [`direct = 1, state = 'copied'`, 1]] as const) { w.mail.exec(`UPDATE crossings SET ${set}`); assert.equal(await n(LATE), late, set); } w.mail.exec('DELETE FROM crossings'); assert.ok((await w.wrong()).includes(LATE), 'mail that hasn’t moved at all isn’t nothing left');
  } finally { w.end(); }
});
test('somebody whose account there has been deleted, and who’s still here, isn’t counted on one side alone', async () => {
  const w = world(live); try { w.identity.exec(`INSERT INTO accounts (id, name, known, role, zone, gen1, gen1_gone, created, email, email_own) VALUES ('acc_ada', 'Ada', 'ada', 'member', 'Europe/London', 'g-ada', 5, 1, 'ada@home.example', 1); INSERT INTO older (account, kept, at) VALUES ('acc_ada', 'x', 1); INSERT INTO passkeys (id, account, key, alg, count, rp, carried, created) VALUES ('k9', 'acc_ada', 'x', -7, 0, 'inflite.ai', 1, 1); INSERT INTO removed VALUES ('k8', 'acc_ada')`); assert.deepEqual(await w.wrong(), []); } finally { w.end(); }
});
test('a way back in is one that works here, by itself', async () => {
  const w = world(live), WAYS = 'Accounts with no way back in', none = async () => (await w.rows()).find((r) => r.what === WAYS)!, tom = "WHERE account = 'acc_tom'"; try {
    // (one made at the older address can't be used here, nor can a recovery key that was never proved)
    w.identity.exec(`UPDATE passkeys SET rp = 'georgefarrowgreen.com' ${tom}`); assert.equal((await none()).say, 'acc_tom'); const key = (kind: string, proof: string | null) => { w.identity.exec(`DELETE FROM wraps ${tom}`); w.identity.prepare("INSERT INTO wraps (id, account, kind, whose, alg, box, epoch, proof, created) VALUES ('w', 'acc_tom', ?, 'x', 'x', 'x', 1, ?, 1)").run(kind, proof); };
    key('recovery', null); assert.equal((await none()).here, 1); key('recovery', 'x'); assert.equal((await none()).here, 0); key('trusted', null); assert.equal((await none()).here, 0); w.identity.exec(`DELETE FROM wraps ${tom}`);
    w.identity.exec("UPDATE accounts SET email = 'tom@home.example' WHERE id = 'acc_tom'"); assert.equal((await none()).here, 0, 'the first InFlite had proved it'); w.identity.exec("UPDATE accounts SET gen1_made = 1 WHERE id = 'acc_tom'"); assert.equal((await none()).here, 1, 'and nobody has, for one made from here'); w.identity.exec("UPDATE accounts SET email_own = 1 WHERE id = 'acc_tom'"); assert.equal((await none()).here, 0);
  } finally { w.end(); }
});
