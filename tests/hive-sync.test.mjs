// Hive 10.0: the sync key routes, end to end with the devices' own code and a real (local) D1. No data syncs yet: this
// is the recovery flow and the log, which docs/hive-sync-keys.md says must be tested before anything else is built on it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { hive } from '../today/src/hive.js';
import { upgradeStorage } from '../today/src/hive-store.js';
import * as K from '../today/public/hive/roof/local-sync-keys.js';

const origin = 'https://inflite.ai', admin = { signedIn: true, user: { id: 'owner' }, apps: { mail: true } };

async function setup() {
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: 'export default {fetch(){return new Response("fixture")}}', compatibilityDate: '2026-10-01', cf: false, d1Databases: ['HIVE_DB'] }));
  const env = { HIVE_DB: await mf.getD1Database('HIVE_DB') };
  await upgradeStorage(env);
  const calls = { fresh: 0 };
  let freshOk = true;
  const account = async (_env, _request, options) => {
    if (options.path === 'hive/fresh') { calls.fresh++; return Response.json({ fresh: freshOk, owner: 'owner' }); }
    return Response.json(admin);
  };
  const raw = async (path, method = 'GET', body, headers = {}) => hive(new Request(origin + '/hive/api' + path, { method, headers: {
    Cookie: 'account=abcdefghijklmnopqrstuvwxyz', ...(method === 'GET' ? {} : { Origin: origin, 'X-Inflite': '1', 'Content-Type': 'application/json' }), ...headers },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), env, { account });
  const marker = (await raw('/session')).headers.get('X-Hive-Owner');
  const api = async (path, method, body, headers) => {
    const response = await raw(path, method, body, { 'X-Hive-Owner': marker, ...headers });
    return { status: response.status, body: await response.json() };
  };
  return { mf, env, api, raw, marker, calls, setFresh: v => { freshOk = v; } };
}
const device = async () => ({ id: K.newId(), ...await K.newMemberKeys() });
const fetchAccount = async api => { const r = await api('/sync', 'GET'); assert.equal(r.status, 200); return r.body; };

test('sync is off until a device claims it, and the claim needs a fresh identity check', async () => {
  const { mf, api, calls, setFresh } = await setup();
  try {
    assert.deepEqual((await fetchAccount(api)), { sync: 'off' });
    setFresh(false);
    assert.equal((await api('/sync/claim', 'POST', { claim: K.newId() })).body.code, 'identity_confirmation_required');
    setFresh(true);
    const mine = K.newId(), claimed = await api('/sync/claim', 'POST', { claim: mine });
    assert.equal(claimed.status, 200);
    assert.equal(calls.fresh, 2);
    assert.equal((await fetchAccount(api)).sync, 'claimed');
    const rival = await api('/sync/claim', 'POST', { claim: K.newId() });
    assert.equal(rival.status, 409);
    assert.equal(rival.body.code, 'sync_claimed');
    assert.equal((await api('/sync/claim', 'POST', { claim: mine })).status, 200, 'the same device may renew its claim');
    assert.equal((await api('/sync/claim', 'POST', { claim: 'nope' })).body.code, 'sync_invalid');
  } finally { await mf.dispose(); }
});

test('turn on, join with the recovery key, and both devices hold the same key; R never reaches the server', async () => {
  const { mf, env, api, marker } = await setup();
  try {
    const a = await device(), claim = K.newId();
    await api('/sync/claim', 'POST', { claim });
    const started = await K.startSync({ marker, device: a });
    const start = await api('/sync/start', 'POST', { claim, ...K.toWire(started.upload) });
    assert.equal(start.status, 200, JSON.stringify(start.body));
    assert.equal(start.body.head, started.trust.head);
    assert.equal((await api('/sync/start', 'POST', { claim, ...K.toWire(started.upload) })).body.code, 'sync_exists');
    assert.equal((await api('/sync/claim', 'POST', { claim: K.newId() })).body.code, 'sync_exists');

    // Nothing the server stores contains R, in any form the person could type it.
    const compact = started.text.replace(/[\s-]/g, '');
    for (const table of ['hive_sync_accounts', 'hive_sync_log', 'hive_sync_grants']) {
      const rows = JSON.stringify((await env.HIVE_DB.prepare(`SELECT * FROM ${table}`).all()).results);
      assert.ok(!rows.includes(compact) && !rows.includes(started.text), table + ' must not hold R');
    }

    const b = await device();
    const wrong = await K.joinWithRecovery({ marker, device: b, text: started.text.replace(/^./, c => c === 'A' ? 'B' : 'A'), account: K.fromWire(await fetchAccount(api)) }).catch(e => e.message);
    assert.ok(['mistyped', 'refused'].includes(wrong));
    const joined = await K.joinWithRecovery({ marker, device: b, text: started.text, account: K.fromWire(await fetchAccount(api)) });
    const append = await api('/sync/append', 'POST', K.toWire(joined.upload));
    assert.equal(append.status, 200, JSON.stringify(append.body));
    assert.equal(append.body.seq, 2);

    const now = K.fromWire(await fetchAccount(api));
    const forA = await K.openAsMember({ marker, device: a, account: now, trust: started.trust });
    const forB = await K.openAsMember({ marker, device: b, account: now, trust: joined.trust });
    const sealed = await K.sealRecord(forA.keys, marker, 'history', 'c1', 1, { title: 'Trip' });
    assert.deepEqual(await K.openRecord(forB.keys, marker, 'history', 'c1', 1, sealed), { title: 'Trip' });
    assert.equal(forB.state.members.size, 3);

    // A stale base loses the compare-and-swap rather than forking the log.
    const c = await device();
    const late = await K.joinWithRecovery({ marker, device: c, text: started.text, account: K.fromWire(await fetchAccount(api)) });
    const d = await device();
    const race = await K.joinWithRecovery({ marker, device: d, text: started.text, account: K.fromWire(await fetchAccount(api)) });
    assert.equal((await api('/sync/append', 'POST', K.toWire(late.upload))).status, 200);
    const lost = await api('/sync/append', 'POST', K.toWire(race.upload));
    assert.equal(lost.status, 409);
    assert.equal(lost.body.code, 'sync_changed');
  } finally { await mf.dispose(); }
});

test('the server refuses entries no member signed, edited entries and grants for non-members', async () => {
  const { mf, api, marker } = await setup();
  try {
    const a = await device(), claim = K.newId();
    await api('/sync/claim', 'POST', { claim });
    const started = await K.startSync({ marker, device: a });
    await api('/sync/start', 'POST', { claim, ...K.toWire(started.upload) });
    const account = K.fromWire(await fetchAccount(api));
    const state = await K.checkLog(marker, account.log, { genesis: started.trust.genesis });

    // A session alone can't add a device: an outsider's signature isn't a member's.
    const outsider = await device(), stranger = await device();
    const forged = await K.appendEntry(marker, state, { kind: 'add', member: { id: stranger.id, e: K.b64(stranger.ePublic), a: K.b64(stranger.aPublic) } }, outsider);
    const fakeGrant = K.b64(await K.grantKey(crypto.getRandomValues(new Uint8Array(32)), stranger.ePublic, { marker, to: stranger.id, epoch: 1 }));
    const refused = await api('/sync/append', 'POST', { base: 1, entries: [forged], grants: [{ to: stranger.id, epoch: 1, grant: fakeGrant }] });
    assert.equal(refused.status, 422);
    assert.equal(refused.body.code, 'sync_refused');

    // A member's genuine entry, edited after signing, is refused too.
    const genuine = await K.appendEntry(marker, state, { kind: 'add', member: { id: stranger.id, e: K.b64(stranger.ePublic), a: K.b64(stranger.aPublic) } }, a);
    const edited = { ...genuine, entry: { ...genuine.entry, at: genuine.entry.at + 1 } };
    assert.equal((await api('/sync/append', 'POST', { base: 1, entries: [edited], grants: [{ to: stranger.id, epoch: 1, grant: fakeGrant }] })).body.code, 'sync_refused');
    // An add with no grant for the new device, or a grant for someone who isn't a member, is malformed.
    assert.equal((await api('/sync/append', 'POST', { base: 1, entries: [genuine], grants: [] })).body.code, 'sync_invalid');
    assert.equal((await api('/sync/append', 'POST', { base: 1, entries: [genuine], grants: [{ to: outsider.id, epoch: 1, grant: fakeGrant }] })).body.code, 'sync_invalid');
    assert.equal((await fetchAccount(api)).seq, 1, 'nothing was stored');
    // Even a K the server chose and granted would be refused by a device, against the commit in the log.
    await assert.rejects(K.acceptKey(crypto.getRandomValues(new Uint8Array(32)), marker, state), /refused/);
  } finally { await mf.dispose(); }
});

test('pairing through the server gives both devices the same words, then the approval adds the new device', async () => {
  const { mf, api, marker } = await setup();
  try {
    const m = await device(), claim = K.newId();
    await api('/sync/claim', 'POST', { claim });
    const started = await K.startSync({ marker, device: m });
    await api('/sync/start', 'POST', { claim, ...K.toWire(started.upload) });

    const n = await device(), nonceN = K.newNonce();
    const posted = await api('/sync/pairs', 'POST', { commit: await K.pairCommit(marker, nonceN, n) });
    assert.equal(posted.status, 200);
    const id = posted.body.id;
    // The new device can't reveal before a member has committed its nonce.
    const early = await api(`/sync/pairs/${id}/reveal`, 'POST', { id: n.id, deviceNonce: K.b64(nonceN), ePublic: K.b64(n.ePublic), aPublic: K.b64(n.aPublic) });
    assert.equal(early.body.code, 'sync_pairing_waiting');

    const nonceM = K.newNonce();
    assert.equal((await api(`/sync/pairs/${id}/member`, 'POST', { memberNonce: K.b64(nonceM), head: started.trust.head })).status, 200);
    assert.equal((await api(`/sync/pairs/${id}/member`, 'POST', { memberNonce: K.b64(K.newNonce()), head: started.trust.head })).body.code, 'sync_pairing_taken');
    // Keys that don't match the commitment are refused.
    const other = await device();
    assert.equal((await api(`/sync/pairs/${id}/reveal`, 'POST', { id: n.id, deviceNonce: K.b64(nonceN), ePublic: K.b64(other.ePublic), aPublic: K.b64(n.aPublic) })).body.code, 'sync_invalid');
    assert.equal((await api(`/sync/pairs/${id}/reveal`, 'POST', { id: n.id, deviceNonce: K.b64(nonceN), ePublic: K.b64(n.ePublic), aPublic: K.b64(n.aPublic) })).status, 200);

    // Each side reads the pairing and makes the words itself.
    const seen = (await api(`/sync/pairs/${id}`, 'GET')).body;
    const revealed = { id: seen.device.id, ePublic: K.unb64(seen.device.ePublic), aPublic: K.unb64(seen.device.aPublic) };
    assert.ok(await K.checkReveal(marker, seen.commit, K.unb64(seen.deviceNonce), revealed), 'the member checks the reveal itself too');
    const onM = await K.pairWords(marker, { memberNonce: nonceM, deviceNonce: K.unb64(seen.deviceNonce), device: revealed, head: started.trust.head });
    const onN = await K.pairWords(marker, { memberNonce: K.unb64(seen.memberNonce), deviceNonce: nonceN, device: n, head: seen.head });
    assert.deepEqual(onM, onN);

    const approved = await K.approveDevice({ marker, device: m, account: K.fromWire(await fetchAccount(api)), trust: started.trust,
      pending: revealed });
    assert.equal((await api('/sync/append', 'POST', K.toWire(approved.upload))).status, 200);
    const onNew = await K.joinByPairing({ marker, device: n, account: K.fromWire(await fetchAccount(api)), head: seen.head });
    const onOld = await K.openAsMember({ marker, device: m, account: K.fromWire(await fetchAccount(api)), trust: approved.trust });
    assert.equal(onNew.keys.commit, onOld.keys.commit);
    assert.equal((await api(`/sync/pairs/${id}`, 'DELETE')).status, 200);
    assert.equal((await api(`/sync/pairs/${id}`, 'GET')).body.code, 'sync_pairing_expired');
  } finally { await mf.dispose(); }
});

test('removing a device moves everyone else to a new key; the removed device can neither open nor sign; recovery still opens', async () => {
  const { mf, env, api, marker } = await setup();
  try {
    const a = await device(), b = await device(), claim = K.newId();
    await api('/sync/claim', 'POST', { claim });
    const started = await K.startSync({ marker, device: a });
    await api('/sync/start', 'POST', { claim, ...K.toWire(started.upload) });
    const joined = await K.joinWithRecovery({ marker, device: b, text: started.text, account: K.fromWire(await fetchAccount(api)) });
    await api('/sync/append', 'POST', K.toWire(joined.upload));

    const removal = await K.removeDevice({ marker, device: a, account: K.fromWire(await fetchAccount(api)), trust: started.trust, remove: b.id });
    // Every remaining member needs its grant for the new epoch in the same change.
    assert.equal((await api('/sync/append', 'POST', { ...K.toWire(removal.upload), grants: K.toWire(removal.upload).grants.slice(1) })).body.code, 'sync_invalid');
    const removed = await api('/sync/append', 'POST', K.toWire(removal.upload));
    assert.equal(removed.status, 200, JSON.stringify(removed.body));
    assert.equal(removed.body.epoch, 2);
    assert.equal((await env.HIVE_DB.prepare('SELECT COUNT(*) AS n FROM hive_sync_grants WHERE member=?').bind(b.id).first()).n, 0, 'the removed device has no grants left');
    assert.equal((await env.HIVE_DB.prepare('SELECT COUNT(*) AS n FROM hive_sync_grants WHERE epoch<2').first()).n, 0, 'nor is any superseded key kept');

    const now = K.fromWire(await fetchAccount(api));
    await assert.rejects(K.openAsMember({ marker, device: b, account: now, trust: joined.trust }), /removed/);
    // B tries to put itself back: it isn't a member, so the server refuses its signature.
    const state = await K.checkLog(marker, now.log, { genesis: started.trust.genesis });
    const back = await K.appendEntry(marker, state, { kind: 'add', member: { id: K.newId(), e: K.b64(b.ePublic), a: K.b64(b.aPublic) } }, b);
    assert.equal((await api('/sync/append', 'POST', { base: now.seq, entries: [back], grants: [] })).body.code, 'sync_refused');

    // Serving the log from before the removal doesn't fool a device that has seen it.
    const rolledBack = { ...now, log: now.log.slice(0, 2) };
    await assert.rejects(K.openAsMember({ marker, device: a, account: rolledBack, trust: removal.trust }), /rollback/);

    const c = await device();
    const restored = await K.joinWithRecovery({ marker, device: c, text: started.text, account: now });
    assert.equal(restored.keys.epoch, 2);
    assert.equal(restored.keys.commit, removal.keys.commit);
    assert.equal(restored.last.kind, 'remove', 'the new device can show the last change');
  } finally { await mf.dispose(); }
});

test('members post signed heads; the server keeps the newest from each current member and refuses others', async () => {
  const { mf, api, marker } = await setup();
  try {
    const a = await device(), b = await device(), claim = K.newId();
    await api('/sync/claim', 'POST', { claim });
    const started = await K.startSync({ marker, device: a });
    await api('/sync/start', 'POST', { claim, ...K.toWire(started.upload) });
    const joined = await K.joinWithRecovery({ marker, device: b, text: started.text, account: K.fromWire(await fetchAccount(api)) });
    await api('/sync/append', 'POST', K.toWire(joined.upload));
    const t = Date.now();
    assert.equal((await api('/sync/head', 'POST', { head: await K.signHead(marker, joined.state, b, t) })).status, 200);
    assert.equal((await api('/sync/head', 'POST', { head: await K.signHead(marker, joined.state, b, t - 1000) })).status, 200);
    const outsider = await device();
    assert.equal((await api('/sync/head', 'POST', { head: await K.signHead(marker, joined.state, { ...outsider }, t) })).body.code, 'sync_refused');
    const forged = { ...await K.signHead(marker, joined.state, b, t), seq: 1 };
    assert.equal((await api('/sync/head', 'POST', { head: forged })).body.code, 'sync_refused');
    const account = K.fromWire(await fetchAccount(api));
    assert.equal(account.heads.length, 1);
    assert.equal(account.heads[0].at, t, 'an older head never replaces a newer one');
    const onA = await K.openAsMember({ marker, device: a, account, trust: started.trust });
    const view = await K.checkHeads(marker, onA.state, account.heads, { self: a.id, now: t });
    assert.equal(view.ok, true);
  } finally { await mf.dispose(); }
});

test('start over needs the words and a fresh identity check, and clears everything', async () => {
  const { mf, env, api, marker, setFresh } = await setup();
  try {
    const a = await device(), claim = K.newId();
    await api('/sync/claim', 'POST', { claim });
    const started = await K.startSync({ marker, device: a });
    await api('/sync/start', 'POST', { claim, ...K.toWire(started.upload) });
    assert.equal((await api('/sync/reset', 'POST', { confirm: true })).body.code, 'confirmation_required');
    setFresh(false);
    assert.equal((await api('/sync/reset', 'POST', { confirm: 'start over' })).body.code, 'identity_confirmation_required');
    setFresh(true);
    assert.equal((await api('/sync/reset', 'POST', { confirm: 'start over' })).status, 200);
    assert.deepEqual(await fetchAccount(api), { sync: 'off' });
    for (const table of ['hive_sync_accounts', 'hive_sync_log', 'hive_sync_grants', 'hive_sync_heads', 'hive_sync_pairings'])
      assert.equal((await env.HIVE_DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first()).n, 0);
  } finally { await mf.dispose(); }
});

test('sync routes need the account marker and upgraded storage', async () => {
  const { mf, env, api } = await setup();
  try {
    assert.equal((await api('/sync', 'GET', undefined, { 'X-Hive-Owner': '0'.repeat(32) })).body.code, 'session_changed');
    await env.HIVE_DB.prepare('DROP TABLE hive_sync_pairings').run();
    assert.equal((await api('/sync', 'GET')).body.code, 'sync_storage_upgrade_required');
  } finally { await mf.dispose(); }
});
