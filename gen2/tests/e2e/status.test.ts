// The status page beside the InFlite it watches: read with no script and by anyone, right while InFlite's away, and its owner signs in to it and
// says what's happening when nothing else answers. Its minutes go by at once, by all it has kept becoming that much older.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join as path } from 'node:path';
import { StatusNow } from '@inflite/contract'; import { Response as Said, type Request as Asked } from 'miniflare'; import type { Browser, Page } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { siteOf } from '../../tools/cloud.mjs'; import { wrongAlone } from '../../tools/release.mjs'; import { look } from '../../tools/shots.mjs';
import { device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

const out = process.env.SHOTS ?? mkdtempSync(path(tmpdir(), 'status-')), TOLD = 'https://web.push.apple.com/tom';
let s: Stack, b: Browser, maya: Device; /** what Tom's browser has been sent: how many */ let told = 0;
/** What InFlite relies on, all of it well: the weather and prices have an answer, and the rest say they don't know who's asking. */
const outside = (u: URL, r: Asked) => u.href === TOLD ? (told += r.method === 'POST' ? 1 : 0, new Said(null, { status: 201 })) : u.hostname.endsWith('open-meteo.com') ? Said.json({ hourly: { time: ['2027-03-14T00:00'], temperature_2m: [8] }, results: [{ name: 'Leeds', latitude: 53.8, longitude: -1.5 }] }) : u.hostname.endsWith('finance.yahoo.com') ? Said.json({ chart: { result: [], error: null } }) : new Said('', { status: 401 });
before(async () => { [s, b] = await Promise.all([stack({ status: true, entry: 'tests/e2e/hands.ts', outside }), launch()]); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });

/** So many minutes go by, then its clock comes round. After five it looks at everything, and before that only at what was wrong. */
async function later(minutes: number) {
  const db = await s.db('status'), ms = minutes * 60e3; await db.batch([['parts', 'at'], ['checks', 'at'], ['incidents', 'started'], ['incidents', 'ended'], ['updates', 'at'], ['tell', 'next']].map(([table, at]) => db.prepare(`UPDATE ${table} SET ${at} = ${at} - ?1`).bind(ms))); await s.tick('status');
}
const now = async () => StatusNow.parse(await (await fetch(`${s.status}/now.json`)).json());
const emails = async () => (await s.sent()).filter((m) => [m.to].flat().join().includes('maya@okafor.example')), words = (p: Page) => p.locator('body').innerText();
const right = (o = {}) => wrongAlone({ ...siteOf('next'), status: s.status }, o);

test('sent for the first time, it says it can’t tell, and is what a release looks for once it has looked', { timeout: 60_000 }, async () => {
  const first = await now(); assert.equal(first.at, null); assert.equal(first.state, 'unknown'); assert.match((await right())!, /hasn’t looked at InFlite yet/); assert.equal(await right({ least: true }), null);
  const sent = Date.now(); await s.tick('status'); const then = await now(); assert.deepEqual(then.parts.filter((p) => p.state !== 'fine').map((p) => p.id), [], 'every part of a new InFlite is well'); assert.equal(then.state, 'fine'); assert.equal(await right({ since: sent }), null); assert.match((await right({ since: Date.now() + 1 }))!, /since it was sent/);
  for (const at of ['/internal/owners', '/v2/me', '/v2/health']) assert.equal((await fetch(s.status + at, { method: at.includes('owners') ? 'PUT' : 'GET' })).status, 404, at);
});
test('it reads whole with no script, at every width, in light and dark', { timeout: 120_000 }, async () => {
  const none = await b.newContext({ javaScriptEnabled: false, baseURL: s.status, locale: 'en-GB' }), bare = await none.newPage(), some = await b.newContext({ baseURL: s.status, locale: 'en-GB' }), page = await some.newPage(), errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  for (const at of ['/', '/signin']) { await bare.goto(at); await page.goto(at); assert.deepEqual(await look(page, `status${at === '/' ? '' : '-part'}`, out, { long: true }), [], at); }
  await bare.goto('/'); const said = await words(bare); assert.match(said, /Everything’s working/); for (const p of (await now()).parts) assert.ok(said.includes(p.name), p.name); assert.match(said, /follow the feed/, 'a way to be told that needs no script'); assert.equal(await bare.getByRole('button').count(), 0, 'and nothing to press that would do nothing');
  await bare.getByRole('link', { name: 'Signing in' }).click(); await bare.waitForURL('**/signin'); assert.equal(await bare.getByRole('heading', { level: 1 }).innerText(), 'Signing in'); assert.deepEqual(errors, []); await none.close(); await some.close();
});
test('Tom asks to be told, and is told at once that he will be', { timeout: 30_000 }, async () => {
  const { publicKey } = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair, raw = Buffer.from(await crypto.subtle.exportKey('raw', publicKey)).toString('base64url'), ask = (origin: string) => fetch(`${s.status}/sub`, { method: 'PUT', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ endpoint: TOLD, keys: { p256dh: raw, auth: Buffer.alloc(16, 7).toString('base64url') } }) });
  assert.ok(!(await ask('https://elsewhere.example')).ok); assert.equal(told, 0); const r = await ask(s.status); assert.ok(r.ok, `${r.status} ${await r.text()}`); assert.equal(told, 1);
});
test('InFlite stops answering: within a minute of the first bad look it’s said, and everyone who asked is told once', { timeout: 120_000 }, async () => {
  // (InFlite tells it whose it is before that, as it does each night)
  maya = await device(b, s); const { account } = await join(maya, await s.invite(), 'Maya'); await (await s.db('identity')).prepare("UPDATE accounts SET role = 'owner' WHERE id = ?").bind(account).run(); await s.tick('web', '41 3 * * *');
  const keys = async () => (await s.db('status')).prepare('SELECT count(*) AS n FROM owners').first<number>('n'); for (let i = 0; i < 50 && !await keys(); i++) await new Promise((r) => setTimeout(r, 100)); assert.equal(await keys(), 1);
  s.away(true); await later(5); assert.equal((await now()).incident, undefined, 'one bad look opens nothing'); assert.equal((await emails()).length, 0); assert.notEqual((await now()).state, 'fine');
  await later(1); const is = await now(); assert.equal(is.state, 'down'); assert.ok(is.incident?.parts.includes('open') && is.incident.parts.includes('signin'), JSON.stringify(is.incident)); assert.equal(is.parts.find((p) => p.id === 'x-strava')!.state, 'fine', 'and what isn’t InFlite’s goes on being looked at');
  const [mail, ...more] = await emails(); assert.ok(mail); assert.deepEqual(more, []); assert.ok(mail.subject.includes(is.incident!.title) || mail.text?.includes(is.incident!.title), mail.subject); assert.ok(mail.text?.includes(`${s.status}/i/`)); assert.equal(told, 2);
  await later(1); assert.equal((await emails()).length, 1, 'told once'); assert.equal(told, 2);
});
test('the owner signs in with their own passkey while InFlite’s away, and says what’s happening', { timeout: 120_000 }, async () => {
  const p = maya.page, had = await emails(); await p.goto(s.status); assert.ok((await words(p)).includes((await now()).incident!.title)); assert.equal(await p.getByRole('button', { name: 'Write an update' }).count(), 0, 'nobody else is offered it');
  await p.getByRole('button', { name: 'Sign in with your passkey' }).click(); await p.getByRole('button', { name: 'Sign out' }).waitFor(); assert.match(await words(p), /You’re signed in as the owner/); assert.deepEqual(await look(p, 'status-owner', out, { long: true }), []);
  await p.getByRole('button', { name: 'Write an update' }).click(); const sheet = p.getByRole('dialog'); await sheet.waitFor(); await sheet.getByLabel('How far it’s got').selectOption({ label: 'Found it' }); await sheet.getByLabel('What to say').fill('A change went out that shouldn’t have. It’s being put back.'); assert.deepEqual(await look(p, 'status-update', out), []);
  await sheet.getByRole('button', { name: 'Post it' }).click(); await sheet.waitFor({ state: 'hidden' }); await p.getByText('It’s being put back.').first().waitFor(); assert.match((await now()).incident!.words, /It’s being put back/);
  const anyone = await (await fetch(s.status)).text(); assert.match(anyone, /It’s being put back/); assert.doesNotMatch(anyone, /signed in as the owner|Write an update/); assert.equal((await emails()).length, had.length, 'she isn’t emailed what she’s just written');
  await later(1); assert.equal(told, 3); assert.equal((await fetch(s.status + '/owner/incidents', { method: 'POST', headers: { origin: s.status, 'content-type': 'application/json' }, body: '{"title":"No","words":"No","parts":[]}' })).ok, false);
});
test('InFlite’s back: two good looks close it, everyone’s told how long it was, and it’s kept', { timeout: 60_000 }, async () => {
  const { id, title } = (await now()).incident!, had = (await emails()).length, before = told; s.away(false); await later(1); assert.ok((await now()).incident, 'one good look closes nothing'); await later(1); const is = await now(); assert.equal(is.incident, undefined); assert.equal(is.state, 'fine'); assert.equal((await emails()).length, had + 1); assert.match((await emails()).at(-1)!.text!, /lasted \d+ minutes/); assert.equal(told, before + 1);
  const p = maya.page; await p.goto(`${s.status}/i/${id}`); assert.ok((await words(p)).includes(title)); assert.match(await words(p), /It’s being put back/, 'and what she said of it'); await p.goto(s.status); assert.match(await words(p), /Everything’s working/); assert.equal(await p.getByRole('link', { name: title }).count(), 1, 'under Before'); assert.match(await (await fetch(`${s.status}/feed.xml`)).text(), new RegExp(id));
});
test('its own database gone, it still says how InFlite is, by a look of its own', { timeout: 60_000 }, async () => {
  const db = await s.db('status'); await db.prepare('ALTER TABLE parts RENAME TO away').run(); try { const r = await fetch(s.status), page = await r.text(); assert.equal(r.status, 200); assert.match(page, /can’t be shown just now/); assert.match(page, /Everything’s working/); assert.match((await right({ since: Date.now() }))!, /can’t read what it keeps/, 'and a release or the watch isn’t taken in by it'); } finally { await db.prepare('ALTER TABLE away RENAME TO parts').run(); }
  assert.deepEqual(maya.errors, []);
});
