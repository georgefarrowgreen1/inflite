// The older mailbox staging practises moving mail from (tools/older/seed-mail.mjs), with wrangler itself and storage on this machine in place of Cloudflare's.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import * as cloud from '../cloud.mjs'; import type { Run } from '../cloud.mjs'; import { asked, placeOf, seed } from '../older/seed-mail.mjs';

const { jsonIn, siteOf, wrangler } = cloud as typeof cloud & { wrangler: Run }, site = siteOf('next'), NAME = 'inflite2-next-old-mail', MINE = 'inflite2-next-mail'; let kept: string; before(() => { kept = mkdtempSync(join(tmpdir(), 'seed-mail-')); }); after(() => rmSync(kept, { recursive: true, force: true }));
/** What each command was. Whatever would go to Cloudflare goes to a folder here instead. */
const ran: string[][] = []; let there = [NAME, MINE], bucket = true, cut = '';
const run: Run = async (s, service, args) => {
  ran.push(args); if (args[0] === 'd1' && args[1] === 'list') return { ok: true, out: JSON.stringify(there.map((name) => ({ name }))), err: '' }; if (args[0] === 'r2' && args[1] === 'bucket') return bucket ? { ok: true, out: '{}', err: '' } : { ok: false, out: '', err: 'The specified bucket does not exist. [code: 10006]' };
  if (cut && args.some((a) => a.includes(cut))) return { ok: false, out: '', err: 'fetch failed' };
  assert.ok(args.includes('--remote'), args.join(' ')); return wrangler(s, service, [...args.map((a) => a === '--remote' ? '--local' : a), '--persist-to', kept]);
};
const said: string[] = [], go = async (o: 'fill' | 'late' | 'read', yes = true) => { said.length = 0; const ok = await seed(site, { do: o, go: yes }, { run, say: (l) => { said.push(l); }, big: false }); return { ok, said: said.join('\n') }; };
const ask = async (sql: string, db = NAME) => { const r = await wrangler(site, 'mail', ['d1', 'execute', db, '--local', '--persist-to', kept, '--json', '--command', sql]); assert.ok(r.ok, r.err); return (jsonIn(r.out) as { results: Record<string, string | number | null>[] }[])[0]!.results; };
const file = async (key: string) => (await wrangler(site, 'mail', ['r2', 'object', 'get', `${NAME}/${key}`, '--local', '--persist-to', kept, '--file', join(kept, 'got')])).ok;
const put = async (key: string, text: string) => { const f = join(kept, 'put'); writeFileSync(f, text); assert.ok((await wrangler(site, 'mail', ['r2', 'object', 'put', `${NAME}/${key}`, '--local', '--persist-to', kept, '--file', f])).ok); };

test('it’s staging’s alone, and says what it would do before it does anything', async () => {
  assert.deepEqual(asked(['--env', 'next']), { do: 'fill', go: false }); assert.deepEqual(asked(['late', '--env', 'next', '--go']), { do: 'late', go: true });
  for (const args of [[], ['--env', 'live'], ['--env', ''], ['late'], ['read', '--go']]) assert.throws(() => asked(args), /only ever practised on staging/); for (const args of [['fill'], ['sideways'], ['late', 'read']]) assert.throws(() => asked([...args, '--env', 'next']), /late or read/); assert.throws(() => asked(['--env', 'next', '--force']), /isn’t something/);
  assert.deepEqual(placeOf(site), { db: NAME, bucket: NAME, home: 'home-next.inflite.ai', mine: MINE }); assert.throws(() => placeOf(siteOf('live')), /isn’t staging’s/); const odd = siteOf('next'); odd.services.mail!.d1_databases![1]!.database_name = 'inflite-email-db'; assert.throws(() => placeOf(odd), /isn’t staging’s/); await assert.rejects(seed(siteOf('live'), { do: 'fill', go: true }, { run }), /isn’t staging’s/);
  for (const what of ['fill', 'late', 'read'] as const) { const r = await go(what, false); assert.ok(r.ok); assert.match(r.said, /Nothing was done\. Add --go/); } assert.deepEqual(ran, []);
});
test('without the database or the storage, it says how to make each, and changes nothing', async () => {
  there = []; bucket = false; const r = await go('fill'); assert.equal(r.ok, false); assert.match(r.said, /wrangler d1 create inflite2-next-old-mail/); assert.match(r.said, /wrangler r2 bucket create inflite2-next-old-mail/); there = [NAME, MINE]; bucket = true;
  const e = await go('late'); assert.equal(e.ok, false); assert.match(e.said, /Fill it first/); assert.ok(!ran.some((a) => a.includes('--file') || a.includes('put')), 'nothing was written');
});
test('filled, one more arrives, and what going back left there is read in once', { timeout: 300_000 }, async () => {
  const f = await go('fill'); assert.ok(f.ok, f.said); const [{ n }] = await ask('SELECT count(*) AS n FROM messages') as [{ n: number }]; assert.ok(n > 60, `${n}`); assert.equal((await ask("SELECT count(*) AS n FROM meta WHERE k LIKE 'vapid%'"))[0]!.n, 0); assert.ok((await ask('SELECT from_email, mailbox FROM messages')).every((m) => /\.example$|^$|@home-next\.inflite\.ai$/.test(String(m.from_email))), 'everyone in it is made up');
  const [att] = await ask('SELECT r2_key AS k FROM attachments LIMIT 1').catch(() => [{ k: null }]); const [m] = await ask("SELECT id FROM messages WHERE subject = 'Dinner on Friday' LIMIT 1"); assert.ok(await file(`raw/${m!.id}.eml`)); if (att?.k) assert.ok(await file(String(att.k)));
  const l = await go('late'); assert.ok(l.ok, l.said); assert.match(l.said, /Came the old way/); const late = await ask("SELECT id, unread FROM messages WHERE subject LIKE 'Came the old way%'"); assert.equal(late.length, 1); assert.ok(await file(`raw/${late[0]!.id}.eml`)); assert.equal((await ask('SELECT count(*) AS n FROM messages'))[0]!.n, n + 1);
  // staging's own Mail, as far as this asks it: gone back, with two given and one of those read in already
  const [one, two] = ['11111111-2222-4333-8444-555555555555', '11111111-2222-4333-8444-666666666666'] as const; await ask(`CREATE TABLE crossings (account TEXT, state TEXT); CREATE TABLE carried (account TEXT, kind TEXT, ref TEXT, hash TEXT, at INTEGER)`, MINE); await ask(`INSERT INTO crossings VALUES ('a', 'back')`, MINE); await ask(`INSERT INTO carried VALUES ('a', 'returned', 'm1', '${one}', 1), ('a', 'returned', 'm2', '${two}', 2), ('a', 'message', 'm3', 'x', 3)`, MINE);
  await put(`raw/${one}.eml`, 'From: Maya <maya@lane.example>\r\nTo: hello@home-next.inflite.ai\r\nSubject: Straight here\r\nDate: Wed, 23 Dec 2026 10:00:00 +0000\r\nMessage-ID: <straight@lane.example>\r\n\r\nHello.\r\n'); await put(`pending/${one}`, JSON.stringify({ to: 'hello@home-next.inflite.ai', from: 'maya@lane.example', at: 1 }));
  // (a file that couldn't be fetched isn't one that's not there: its note has to stay)
  for (cut of ['/pending/', '/raw/']) { const no = await go('read'); assert.equal(no.ok, false, no.said); assert.match(no.said, /fetch failed\n.*Nothing was changed/s); assert.ok(await file(`pending/${one}`)); } cut = '';
  const r = await go('read'); assert.ok(r.ok, r.said); assert.match(r.said, /Read in 1 message:\n {2}- Straight here/); assert.deepEqual(await ask(`SELECT id, from_email FROM messages WHERE subject = 'Straight here'`), [{ id: one, from_email: 'maya@lane.example' }]); assert.equal(await file(`pending/${one}`), false); assert.equal((await ask('SELECT count(*) AS n FROM messages'))[0]!.n, n + 2);
  const again = await go('read'); assert.ok(again.ok); assert.match(again.said, /Nothing’s waiting to be read there: 2 messages put back/);
  await ask("UPDATE crossings SET state = 'on'", MINE); const no = await go('fill'); assert.equal(no.ok, false); assert.match(no.said, /Go back first/); assert.equal((await ask('SELECT count(*) AS n FROM messages'))[0]!.n, n + 2);
});
