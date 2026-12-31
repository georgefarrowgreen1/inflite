// The second lock from end to end (packages/crypto/docs/keys.md): people whose accounts are from before it are given a second key as they open InFlite, with nothing asked of them, and
// what they say from then on takes both; what was said before still opens, and so it does after a fresh account key. (Invented people, all three.)
import { after, afterEach, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join as at } from 'node:path';
import { look } from '../../tools/shots.mjs'; import { another, friends, group, person, town, until, type Person, type Town } from './talking.ts';

let t: Town, maya: Person, tom: Person, ada: Person, chat: string, walk: string; const out = process.env.SHOTS ?? mkdtempSync(at(tmpdir(), 'second-'));
const letters = { before: Math.ceil(76 * 4 / 3), own: Math.ceil(77 * 4 / 3), both: Math.ceil(1165 * 4 / 3) };
/** How what was said last in a chat is locked, for each: `both` for somebody else, `own` for whoever said it, or as it was before. */
const locked = async (id: string): Promise<Record<string, string>> => { const m = (await t.db.prepare('SELECT id FROM said WHERE chat = ?1 AND note IS NULL ORDER BY at DESC, id DESC LIMIT 1').bind(id).first<{ id: string }>()); /* (it isn't there yet) */ if (!m) return {}; const { results } = await t.db.prepare('SELECT account, box AS wrap FROM wraps WHERE msg = ?1').bind(m.id).all<{ account: string; wrap: string }>(); return Object.fromEntries(results.map((r) => [r.account, (Object.entries(letters).find(([, n]) => n === r.wrap.length) ?? [String(r.wrap.length)])[0]])); };
/** As an account that hasn't been opened since before there was a second lock. (What was locked with the one it had is lost with it, which nothing in InFlite does.) */
async function older(x: Person) {
  await x.p.evaluate(async () => { const k = await hands.data.kept.get('device') as { sealed: { name: string }[] }; await hands.data.kept.set('device', { ...k, sealed: k.sealed.filter((s) => s.name !== 'kem') }); });
  await (await t.s.db('identity')).prepare("DELETE FROM sealed WHERE account = ?1 AND name = 'kem'").bind(x.account).run(); await t.db.prepare('UPDATE people SET kem = NULL WHERE account = ?1').bind(x.account).run();
}
/** What this device was told of somebody, as it was then. */
const knew = async (x: Person, of: string) => { await x.p.evaluate(([me, of]) => new Promise<void>((ok, no) => { const r = indexedDB.open(`inflite2-chat-${me}`); r.onerror = () => no(r.error); r.onsuccess = () => { const db = r.result, tx = db.transaction('people', 'readwrite'), s = tx.objectStore('people'), had = s.get(of!); had.onsuccess = () => { const { kem: _, ...p } = had.result; s.put(p); }; tx.oncomplete = () => { db.close(); ok(); }; tx.onerror = () => no(tx.error); }; }), [x.account, of] as const); await x.p.reload(); await x.ready(); };
const has = async (x: Person) => !!(await (await t.s.db('identity')).prepare("SELECT 1 AS x FROM sealed WHERE account = ?1 AND name = 'kem' AND pub IS NOT NULL").bind(x.account).first());
before(async () => { t = await town(); maya = await person(t, 'Maya Lind', { phone: true }); await older(maya); await maya.p.reload(); await maya.ready(); await until('she has one', () => has(maya)); tom = await person(t, 'Tom Reyes', { friend: maya }); ada = await person(t, 'Ada Bell', { friend: maya }); chat = await friends(maya, tom); walk = await group(maya, 'Saturday walk', [tom, ada]); }, { timeout: 200_000 });
after(async () => { await t?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); }); afterEach(() => { for (const x of [maya, tom, ada]) x?.fine(); });

test('what two people say takes both keys from the first word', { timeout: 60_000 }, async () => {
  await maya.open(chat); await tom.open(chat); await maya.say('Eight at the bridge'); await tom.heard('Eight at the bridge'); assert.deepEqual(await locked(chat), { [maya.account]: 'own', [tom.account]: 'both' });
  await tom.say('Bring a lamp'); await maya.heard('Bring a lamp'); assert.deepEqual(await locked(chat), { [maya.account]: 'both', [tom.account]: 'own' });
});
test('someone from before: they’re written to as they were until they open InFlite, and then with both, with nobody told their key has changed', { timeout: 90_000 }, async () => {
  await ada.go('/people'); await older(ada); await ada.shut(); await knew(maya, ada.account); await maya.open(walk); await maya.say('Who has the map'); await until('it’s there', async () => (await locked(walk))[ada.account]); assert.deepEqual(await locked(walk), { [maya.account]: 'own', [tom.account]: 'both', [ada.account]: 'before' });
  await ada.back(); await until('she has one', () => has(ada)); await ada.open(walk); await ada.heard('Who has the map'); await ada.say('It’s in my bag'); await maya.heard('It’s in my bag'); await tom.open(walk); await tom.heard('It’s in my bag'); assert.deepEqual(await locked(walk), { [maya.account]: 'both', [tom.account]: 'both', [ada.account]: 'own' });
  await maya.look(); await maya.say('Good'); await ada.heard('Good'); assert.equal((await locked(walk))[ada.account], 'both');
  assert.equal(await maya.p.getByText(/key has changed|new key/i).count(), 0);
});
test('two devices of someone from before end with the same one, and each reads what the other’s sent', { timeout: 90_000 }, async () => {
  await tom.go('/people'); const desk = await another(tom); await desk.go('/people'); await older(desk); await older(tom); await Promise.all([desk.shut(), tom.shut()]); await Promise.all([desk.back(), tom.back()]); await until('he has one', () => has(tom)); await maya.look(); await maya.open(chat);
  await maya.say('Are you both there'); await tom.open(chat); await desk.open(chat); await tom.heard('Are you both there'); await desk.heard('Are you both there'); assert.equal((await locked(chat))[tom.account], 'both'); await desk.say('Both of me'); await tom.heard('Both of me'); await maya.heard('Both of me'); assert.equal((await locked(chat))[tom.account], 'own'); desk.fine(); await desk.shut();
});
test('they’re offered a fresh key in Ways back in; with one, everything said before opens, and what’s said next takes the new one', { timeout: 100_000 }, async () => {
  await maya.go('/people'); await maya.p.goto('/settings/recovery'); await maya.p.getByRole('link', { name: /^Make a fresh account key/ }).waitFor(); assert.deepEqual(await look(maya.p, 'second-offer', out), []);
  await maya.p.getByRole('link', { name: /^Make a fresh account key/ }).click(); await maya.p.getByRole('button', { name: 'Go on', exact: true }).click(); await maya.p.getByLabel('I’ve kept it somewhere safe').check(); await maya.p.getByRole('button', { name: 'Replace my key', exact: true }).click(); await maya.p.getByText('Your account key is replaced.').waitFor();
  await tom.look(); await tom.open(chat); await tom.say('Are you there yet');
  // (on the page she did it at, which has been open all along)
  await maya.open(chat); for (const was of ['Eight at the bridge', 'Bring a lamp', 'Both of me', 'Are you there yet']) await maya.heard(was); assert.equal((await locked(chat))[maya.account], 'both'); await maya.go('/settings/recovery'); await maya.p.getByText('For a lost device').waitFor(); assert.equal(await maya.p.getByText('Make a fresh account key').count(), 0);
  await maya.shut(); await maya.back(); await maya.open(chat); for (const was of ['Eight at the bridge', 'Bring a lamp', 'Both of me', 'Are you there yet']) await maya.heard(was); await tom.open(chat); await tom.say('Still on for eight'); await maya.heard('Still on for eight'); assert.equal((await locked(chat))[maya.account], 'both'); await maya.say('Yes'); await tom.heard('Yes'); assert.equal(await tom.p.getByText(/key has changed/i).count(), 0);
});
