// Hive 10.0 sync keys on the server (docs/hive-sync-keys.md). The server stores only values it can't open: the
// recovery identity wrapped under R, grants sealed to members, and the signed log. It checks every entry with the same
// code devices run, so a session alone (without a member's signing key) can't add a member or undo a removal.
import { checkLog, checkReveal, entryHash, KINDS, syncLimits, unb64, verifyHead, verifyWrite } from '../public/hive/roof/local-sync-keys.js';

export const SYNC_SCHEMA_VERSION = 17, RECORDS_SCHEMA_VERSION = 18;
export const recordLimits = Object.freeze({ bytes: 262144, batch: 10, request: 1600000, page: 40, pageBytes: 3000000, records: 3000 });
const CLAIM_MS = 15 * 60 * 1000, PAIR_MS = 10 * 60 * 1000, PAIRS = 3;
const ID = /^[a-f0-9]{32}$/, HEX64 = /^[a-f0-9]{64}$/;
const fail = (code, message, status = 400) => { throw Object.assign(new Error(message), { code, status }); };
const invalid = () => fail('sync_invalid', 'Hive could not read this sync change.', 400);
const db = env => env.HIVE_DB;
const first = (env, sql, ...args) => db(env).prepare(sql).bind(...args).first();
const all = async (env, sql, ...args) => (await db(env).prepare(sql).bind(...args).all())?.results || [];
const run = (env, sql, ...args) => db(env).prepare(sql).bind(...args).run();
const batch = (env, commands) => db(env).batch(commands.map(([sql, ...args]) => db(env).prepare(sql).bind(...args)));

// A base64url value whose decoded length is one of `sizes` (or within [min, max]).
function bytes(value, min, max = min) {
  if (typeof value !== 'string' || !/^[\w-]{1,1400}$/.test(value)) invalid();
  let n;
  try { n = unb64(value).length; } catch { invalid(); }
  if (n < min || n > max) invalid();
  return value;
}
const GRANT = 65 + 1 + 12 + 32 + 16, SEALED_GENESIS = 1 + 12 + 64 + 16;
function recoveryFields(body) {
  return { salt: bytes(body?.salt, 32), recoveryE: bytes(body?.recoveryE, 100, 400), recoveryA: bytes(body?.recoveryA, 100, 400), genesis: bytes(body?.genesis, SEALED_GENESIS) };
}
function signedEntries(list, max) {
  if (!Array.isArray(list) || list.length < 1 || list.length > max) invalid();
  return list.map(signed => {
    if (!signed || typeof signed !== 'object' || JSON.stringify(signed).length > 2048 || typeof signed.sig !== 'string' || !signed.entry || typeof signed.entry !== 'object') invalid();
    return { entry: signed.entry, sig: signed.sig };
  });
}
function grantList(list, state) {
  if (!Array.isArray(list) || list.length > syncLimits.members + 1) invalid();
  const seen = new Set();
  return list.map(g => {
    const to = g?.to;
    if (!state.members.has(to) || g.epoch !== state.epoch || seen.has(to)) invalid();
    seen.add(to);
    return { to, epoch: g.epoch, grant: bytes(g.grant, GRANT) };
  });
}
async function checked(marker, log) {
  try { return await checkLog(marker, log, { genesis: await entryHash(marker, log[0]) }); }
  catch { fail('sync_refused', 'This sync change isn\u2019t signed by one of your devices.', 422); }
}
const readLog = async (env, owner) => (await all(env, 'SELECT entry FROM hive_sync_log WHERE owner=? ORDER BY seq', owner)).map(r => JSON.parse(r.entry));
const account = (env, owner) => first(env, 'SELECT * FROM hive_sync_accounts WHERE owner=?', owner);

export async function recordsStorageReady(env, schemaVersion) {
  if (schemaVersion < RECORDS_SCHEMA_VERSION) return false;
  const row = await first(env, "SELECT COUNT(*) AS n FROM sqlite_schema WHERE type='table' AND name IN ('hive_sync_records','hive_sync_revs')").catch(() => null);
  return row?.n === 2;
}
export async function syncStorageReady(env, schemaVersion) {
  if (schemaVersion < SYNC_SCHEMA_VERSION) return false;
  const row = await first(env, "SELECT COUNT(*) AS n FROM sqlite_schema WHERE type='table' AND name IN ('hive_sync_accounts','hive_sync_log','hive_sync_grants','hive_sync_heads','hive_sync_pairings')").catch(() => null);
  return row?.n === 5;
}

// Routes under /hive/api/sync. `fresh` is the fresh identity check; `marker` is the owner marker both sides bind to.
export async function handleSync({ env, owner, marker, path, method, input, fresh, url, now = Date.now(), schemaVersion = SYNC_SCHEMA_VERSION }) {
  if (path === '/sync' && method === 'GET') {
    const row = await account(env, owner);
    if (!row || (row.state === 'claimed' && row.claim_until <= now)) return { sync: 'off' };
    if (row.state === 'claimed') return { sync: 'claimed', until: row.claim_until };
    const [grants, heads] = await Promise.all([
      all(env, 'SELECT member,epoch,grant_value FROM hive_sync_grants WHERE owner=? AND epoch=? ORDER BY member', owner, row.epoch),
      all(env, 'SELECT head FROM hive_sync_heads WHERE owner=? ORDER BY member', owner)]);
    const rev = await first(env, 'SELECT rev FROM hive_sync_revs WHERE owner=?', owner).catch(() => null);
    return { sync: 'on', seq: row.seq, epoch: row.epoch, rev: rev?.rev ?? 0, salt: row.salt, recoveryE: row.recovery_e, recoveryA: row.recovery_a, genesis: row.genesis,
      log: await readLog(env, owner), grants: grants.map(g => ({ to: g.member, epoch: g.epoch, grant: g.grant_value })), heads: heads.map(h => JSON.parse(h.head)) };
  }
  if (path === '/sync/claim' && method === 'POST') {
    const body = await input(1024), claim = body.claim;
    if (!ID.test(claim)) invalid();
    await fresh();
    const row = await account(env, owner);
    if (row?.state === 'on') fail('sync_exists', 'Sync is already on for your account. Join it from this device instead.', 409);
    if (row?.state === 'claimed' && row.claim_until > now && row.claim !== claim) fail('sync_claimed', 'Another device is turning on sync. Try again in a few minutes.', 409);
    await run(env, `INSERT INTO hive_sync_accounts(owner,state,claim,claim_until,created_at,updated_at) VALUES(?,'claimed',?,?,?,?)
      ON CONFLICT(owner) DO UPDATE SET claim=excluded.claim,claim_until=excluded.claim_until,updated_at=excluded.updated_at
      WHERE hive_sync_accounts.state='claimed' AND (hive_sync_accounts.claim_until<=? OR hive_sync_accounts.claim=excluded.claim)`,
      owner, claim, now + CLAIM_MS, now, now, now);
    const after = await account(env, owner);
    if (after?.state !== 'claimed' || after.claim !== claim) fail('sync_claimed', 'Another device is turning on sync. Try again in a few minutes.', 409);
    return { sync: 'claimed', until: after.claim_until };
  }
  if (path === '/sync/start' && method === 'POST') {
    const body = await input(16384), fields = recoveryFields(body);
    if (!ID.test(body.claim)) invalid();
    const log = signedEntries(body.log, 1), state = await checked(marker, log);
    if (state.epoch !== 1 || state.members.size !== 2) invalid();
    const grants = grantList(body.grants, state);
    if (grants.length !== 2) invalid();
    const row = await account(env, owner);
    if (row?.state === 'on') fail('sync_exists', 'Sync is already on for your account.', 409);
    if (row?.state !== 'claimed' || row.claim !== body.claim || row.claim_until <= now) fail('sync_claim_expired', 'Turning on sync took too long. Start again.', 409);
    try {
      await batch(env, [
        ['INSERT INTO hive_sync_log(owner,seq,entry,created_at) VALUES(?,1,?,?)', owner, JSON.stringify(log[0]), now],
        ...grants.map(g => ['INSERT INTO hive_sync_grants(owner,member,epoch,grant_value) VALUES(?,?,?,?)', owner, g.to, g.epoch, g.grant]),
        [`UPDATE hive_sync_accounts SET state='on',claim=NULL,claim_until=NULL,salt=?,recovery_e=?,recovery_a=?,genesis=?,seq=1,epoch=1,updated_at=?
          WHERE owner=? AND state='claimed' AND claim=?`, fields.salt, fields.recoveryE, fields.recoveryA, fields.genesis, now, owner, body.claim],
      ]);
    } catch { fail('sync_changed', 'Sync changed on another device. Reload and try again.', 409); }
    const after = await account(env, owner);
    if (after?.state !== 'on' || after.seq !== 1) fail('sync_changed', 'Sync changed on another device. Reload and try again.', 409);
    return { sync: 'on', seq: 1, epoch: 1, head: state.head };
  }
  if (path === '/sync/append' && method === 'POST') {
    const body = await input(32768), base = body.base;
    if (!Number.isSafeInteger(base) || base < 1) invalid();
    const entries = signedEntries(body.entries, 4);
    const row = await account(env, owner);
    if (row?.state !== 'on') fail('sync_off', 'Sync isn\u2019t on for your account.', 409);
    if (row.seq !== base) fail('sync_changed', 'Sync changed on another device. Reload and try again.', 409);
    if (base + entries.length > syncLimits.entries) fail('sync_log_full', 'This sync log is full.', 409);
    const before = await readLog(env, owner);
    if (before.length !== base) fail('sync_changed', 'Sync changed on another device. Reload and try again.', 409);
    const prior = await checked(marker, before), state = await checked(marker, [...before, ...entries]);
    const kinds = entries.map(s => s.entry.kind), grants = grantList(body.grants, state);
    // Every member must hold a grant for a new epoch, in the same change, so nobody is left without the key.
    if (state.epoch !== prior.epoch && grants.length !== state.members.size) invalid();
    for (const s of entries) if (s.entry.kind === 'add' && !grants.some(g => g.to === s.entry.member.id) && state.members.has(s.entry.member.id)) invalid();
    let recovery = null;
    if (kinds.includes('recovery')) { recovery = recoveryFields(body.recovery); await fresh(); }
    else if (body.recovery !== undefined) invalid();
    const removed = [...prior.members.keys()].filter(id => !state.members.has(id));
    try {
      await batch(env, [
        ...entries.map((s, i) => ['INSERT INTO hive_sync_log(owner,seq,entry,created_at) VALUES(?,?,?,?)', owner, base + i + 1, JSON.stringify(s), now]),
        ...grants.map(g => ['INSERT INTO hive_sync_grants(owner,member,epoch,grant_value) VALUES(?,?,?,?)', owner, g.to, g.epoch, g.grant]),
        ...removed.flatMap(id => [['DELETE FROM hive_sync_grants WHERE owner=? AND member=?', owner, id], ['DELETE FROM hive_sync_heads WHERE owner=? AND member=?', owner, id]]),
        // A superseded key is no use to anyone still a member, so it isn't kept to be served later.
        ...(state.epoch !== prior.epoch ? [['DELETE FROM hive_sync_grants WHERE owner=? AND epoch<?', owner, state.epoch]] : []),
        recovery
          ? ['UPDATE hive_sync_accounts SET seq=?,epoch=?,salt=?,recovery_e=?,recovery_a=?,genesis=?,updated_at=? WHERE owner=? AND seq=?',
            state.seq, state.epoch, recovery.salt, recovery.recoveryE, recovery.recoveryA, recovery.genesis, now, owner, base]
          : ['UPDATE hive_sync_accounts SET seq=?,epoch=?,updated_at=? WHERE owner=? AND seq=?', state.seq, state.epoch, now, owner, base],
      ]);
    } catch { fail('sync_changed', 'Sync changed on another device. Reload and try again.', 409); }
    return { sync: 'on', seq: state.seq, epoch: state.epoch, head: state.head };
  }
  // A member's signed view of the log, kept for the other devices to compare against theirs.
  if (path === '/sync/head' && method === 'POST') {
    const body = await input(2048), h = body.head;
    if (!h || typeof h !== 'object' || Object.keys(h).length !== 8) invalid();
    const row = await account(env, owner);
    if (row?.state !== 'on') fail('sync_off', 'Sync isn\u2019t on for your account.', 409);
    const state = await checked(marker, await readLog(env, owner));
    if (!await verifyHead(marker, state, h) || h.at > now + 5 * 60 * 1000) fail('sync_refused', 'This sync change isn\u2019t signed by one of your devices.', 422);
    const clean = { by: h.by, seq: h.seq, head: h.head, epoch: h.epoch, at: h.at, book: h.book, digest: h.digest, sig: h.sig };
    await run(env, `INSERT INTO hive_sync_heads(owner,member,head,at) VALUES(?,?,?,?)
      ON CONFLICT(owner,member) DO UPDATE SET head=excluded.head,at=excluded.at WHERE excluded.at>hive_sync_heads.at`, owner, h.by, JSON.stringify(clean), h.at);
    return { stored: true };
  }
  if (path === '/sync/reset' && method === 'POST') {
    const body = await input(1024);
    if (body.confirm !== 'start over') fail('confirmation_required', 'Confirm that you want to start sync over.', 409);
    await fresh();
    await batch(env, [...(await recordsStorageReady(env, schemaVersion) ? ['hive_sync_records', 'hive_sync_revs'] : []), 'hive_sync_log', 'hive_sync_grants', 'hive_sync_heads', 'hive_sync_pairings', 'hive_sync_accounts'].map(t => [`DELETE FROM ${t} WHERE owner=?`, owner]));
    return { sync: 'off' };
  }

  // Records: the change feed after a revision, and writes, each the next version of its record, sealed under the
  // current epoch and signed by a current member. A write that isn't the next version is a conflict, not an error.
  if (path === '/sync/records') {
    if (!await recordsStorageReady(env, schemaVersion)) fail('sync_storage_upgrade_required', 'Update Hive storage to sync.', 409);
    const row = await account(env, owner);
    if (row?.state !== 'on') fail('sync_off', 'Sync isn\u2019t on for your account.', 409);
    if (method === 'GET') {
      const after = Number(url.searchParams.get('after') || 0);
      if (!Number.isSafeInteger(after) || after < 0) invalid();
      const rows = await all(env, 'SELECT kind,id,version,epoch,sealed,writer,sig,rev FROM hive_sync_records WHERE owner=? AND rev>? ORDER BY rev LIMIT ?', owner, after, recordLimits.page + 1);
      const records = [];
      let size = 0;
      for (const r of rows.slice(0, recordLimits.page)) {
        if (records.length && size + r.sealed.length > recordLimits.pageBytes) break;
        size += r.sealed.length;
        records.push({ kind: r.kind, id: r.id, version: r.version, epoch: r.epoch, sealed: r.sealed, by: r.writer, sig: r.sig, rev: r.rev });
      }
      const rev = (await first(env, 'SELECT rev FROM hive_sync_revs WHERE owner=?', owner))?.rev ?? 0;
      return { rev, records, more: records.length < rows.length };
    }
    if (method === 'POST') {
      const body = await input(recordLimits.request), list = body.records;
      if (!Array.isArray(list) || list.length < 1 || list.length > recordLimits.batch) invalid();
      const state = await checked(marker, await readLog(env, owner)), seen = new Set();
      const writes = [];
      for (const w of list) {
        if (!w || typeof w !== 'object' || !KINDS.includes(w.kind) || typeof w.id !== 'string' || !/^[a-z0-9._-]{1,80}$/.test(w.id) || seen.has(w.kind + '/' + w.id)) invalid();
        seen.add(w.kind + '/' + w.id);
        if (typeof w.sealed !== 'string' || w.sealed.length > Math.ceil(recordLimits.bytes * 4 / 3) + 4) fail('sync_record_too_large', 'This item is too large to sync.', 413);
        let sealed;
        try { sealed = unb64(w.sealed); } catch { invalid(); }
        if (sealed.length < 29 || sealed.length > recordLimits.bytes) invalid();
        if (w.epoch !== state.epoch) fail('sync_changed', 'Sync changed on another device. Reload and try again.', 409);
        // (a member's book, the list of what it holds, is written only by that member)
        if (w.kind === 'meta' && w.id.startsWith('book-') && w.id !== 'book-' + w.by) invalid();
        if (!await verifyWrite(marker, state.members, { ...w, sealed })) fail('sync_refused', 'This sync change isn\u2019t signed by one of your devices.', 422);
        writes.push(w);
      }
      const current = new Map((await all(env, `SELECT kind,id,version FROM hive_sync_records WHERE owner=? AND (${writes.map(() => '(kind=? AND id=?)').join(' OR ')})`,
        owner, ...writes.flatMap(w => [w.kind, w.id]))).map(r => [r.kind + '/' + r.id, r.version]));
      // (only new records count against the limit: an edit always fits)
      const count = (await first(env, 'SELECT COUNT(*) AS n FROM hive_sync_records WHERE owner=?', owner))?.n || 0;
      if (count + writes.filter(w => !current.has(w.kind + '/' + w.id)).length > recordLimits.records) fail('sync_full', 'Sync holds as much as it can. Delete some conversations and try again.', 409);
      const next = writes.filter(w => w.version === (current.get(w.kind + '/' + w.id) ?? 0) + 1);
      if (next.length) await batch(env, [
        ['INSERT OR IGNORE INTO hive_sync_revs(owner,rev) VALUES(?,0)', owner],
        // (each write lands only if the log is still the one its writer was checked against: a removal that commits
        // between the check and here makes it lose, so a device being removed can't slip one in after)
        ...next.flatMap(w => [
          ['UPDATE hive_sync_revs SET rev=rev+1 WHERE owner=?', owner],
          [`INSERT INTO hive_sync_records(owner,kind,id,version,epoch,sealed,writer,sig,rev,updated_at)
            SELECT ?,?,?,?,?,?,?,?,(SELECT rev FROM hive_sync_revs WHERE owner=?),?
            WHERE EXISTS(SELECT 1 FROM hive_sync_accounts WHERE owner=? AND state='on' AND seq=? AND epoch=?)
            ON CONFLICT(owner,kind,id) DO UPDATE SET version=excluded.version,epoch=excluded.epoch,sealed=excluded.sealed,writer=excluded.writer,
              sig=excluded.sig,rev=excluded.rev,updated_at=excluded.updated_at WHERE hive_sync_records.version=excluded.version-1`,
            owner, w.kind, w.id, w.version, w.epoch, w.sealed, w.by, w.sig, owner, now, owner, state.seq, state.epoch]]),
      ]);
      // (each write either landed as that version, or another device's write got there first)
      const stored = new Map((await all(env, `SELECT kind,id,version,sig,rev FROM hive_sync_records WHERE owner=? AND (${writes.map(() => '(kind=? AND id=?)').join(' OR ')})`,
        owner, ...writes.flatMap(w => [w.kind, w.id]))).map(r => [r.kind + '/' + r.id, r]));
      const rev = (await first(env, 'SELECT rev FROM hive_sync_revs WHERE owner=?', owner))?.rev ?? 0;
      return { rev, results: writes.map(w => {
        const r = stored.get(w.kind + '/' + w.id);
        return r?.version === w.version && r.sig === w.sig ? { kind: w.kind, id: w.id, ok: true, version: w.version, rev: r.rev } : { kind: w.kind, id: w.id, ok: false, version: r?.version ?? 0 };
      }) };
    }
  }

  // Pairing: the new device commits, a member posts its nonce and head, the new device reveals. Words are made on each.
  if (path === '/sync/pairs' && method === 'POST') {
    const body = await input(1024);
    if (!HEX64.test(body.commit)) invalid();
    await run(env, 'DELETE FROM hive_sync_pairings WHERE owner=? AND expires_at<=?', owner, now);
    const live = await first(env, 'SELECT COUNT(*) AS n FROM hive_sync_pairings WHERE owner=?', owner);
    if ((live?.n || 0) >= PAIRS) fail('sync_pairing_busy', 'Too many devices are waiting to be approved. Try again in a few minutes.', 429);
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    await run(env, 'INSERT INTO hive_sync_pairings(owner,id,device_commit,created_at,expires_at) VALUES(?,?,?,?,?)', owner, id, body.commit, now, now + PAIR_MS);
    return { id, expires: now + PAIR_MS };
  }
  if (path === '/sync/pairs' && method === 'GET') {
    const rows = await all(env, 'SELECT * FROM hive_sync_pairings WHERE owner=? AND expires_at>? ORDER BY created_at', owner, now);
    return { pairs: rows.map(pairing) };
  }
  const pair = /^\/sync\/pairs\/([a-f0-9]{32})(?:\/(member|reveal))?$/.exec(path);
  if (pair) {
    const [, id, step] = pair;
    const row = await first(env, 'SELECT * FROM hive_sync_pairings WHERE owner=? AND id=? AND expires_at>?', owner, id, now);
    if (!row) fail('sync_pairing_expired', 'This approval has expired. Start again on the new device.', 404);
    if (!step && method === 'GET') return pairing(row);
    if (!step && method === 'DELETE') { await run(env, 'DELETE FROM hive_sync_pairings WHERE owner=? AND id=?', owner, id); return { deleted: true }; }
    if (step === 'member' && method === 'POST') {
      const body = await input(1024);
      bytes(body.memberNonce, 16);
      if (!HEX64.test(body.head)) invalid();
      const r = await run(env, 'UPDATE hive_sync_pairings SET member_nonce=?,head=? WHERE owner=? AND id=? AND member_nonce IS NULL', body.memberNonce, body.head, owner, id);
      if (!r?.meta?.changes) fail('sync_pairing_taken', 'Another device is already approving this one.', 409);
      return pairing({ ...row, member_nonce: body.memberNonce, head: body.head });
    }
    if (step === 'reveal' && method === 'POST') {
      const body = await input(2048);
      if (!row.member_nonce) fail('sync_pairing_waiting', 'Open Hive on one of your devices to approve this one.', 409);
      if (!ID.test(body.id)) invalid();
      bytes(body.deviceNonce, 16); bytes(body.ePublic, 65); bytes(body.aPublic, 65);
      if (!await checkReveal(marker, row.device_commit, unb64(body.deviceNonce), { id: body.id, ePublic: unb64(body.ePublic), aPublic: unb64(body.aPublic) })) invalid();
      const keys = JSON.stringify({ id: body.id, ePublic: body.ePublic, aPublic: body.aPublic });
      const r = await run(env, 'UPDATE hive_sync_pairings SET device_nonce=?,device_keys=? WHERE owner=? AND id=? AND device_nonce IS NULL', body.deviceNonce, keys, owner, id);
      if (!r?.meta?.changes) fail('sync_pairing_taken', 'This device has already been shown.', 409);
      return pairing({ ...row, device_nonce: body.deviceNonce, device_keys: keys });
    }
  }
  return null;
}
function pairing(row) {
  const keys = row.device_keys ? JSON.parse(row.device_keys) : null;
  return { id: row.id, commit: row.device_commit, memberNonce: row.member_nonce ?? null, head: row.head ?? null,
    deviceNonce: row.device_nonce ?? null, device: keys, expires: row.expires_at };
}
