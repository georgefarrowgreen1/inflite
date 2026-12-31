// Files kept in someone's own Google Drive. What's here says where each one is, and what's to be done next: live, which
// has their sign-in, does it and says how it went (services/live/src/store.ts). A file always comes to InFlite first and
// leaves only once what's in Drive has been checked against it, byte for byte. So with a Drive that's full, signed out or
// not answering, a new file simply stays here. Who may open a file is decided here as it always was, wherever it is.
import { Refused, type AnswerOf } from '@inflite/contract';
import { ask, type Handlers } from '@inflite/server';
import { putBack } from './bin.ts';
import { fromDrive, itself, md5Of } from './bytes.ts';
import { broke, type Ctx, type Env } from './env.ts';
import { roomFor, roomThere, type Drive } from './room.ts';
import { dataOf, erase, write, type Row } from './store.ts';
import { clip } from './views/say.ts';

const PART = 8 * 1024 ** 2, HOUR = 36e5, /** a picture waits this long to see whether it's for a note, which isn't saved until after it's up */ LOOK = 2 * 60e3, FILE = "json_extract(i.data, '$.file')", DOC = "i.type = 'document'";
export const driveOf = (db: D1Database, account: string) => db.prepare('SELECT * FROM drives WHERE account = ?1').bind(account).first<Drive>();
/** Someone other than `who` has it too, as it is or as it was. (`+` keeps to the index on what's named: ./stored.ts) */
const OTHERS = (who: string) => `(EXISTS (SELECT 1 FROM items i WHERE ${DOC} AND ${FILE} = +s.key AND +i.owner <> ${who}) OR EXISTS (SELECT 1 FROM versions v JOIN items i ON i.id = v.item WHERE v.key = s.key AND +i.owner <> ${who}))`;
const THEIRS = `(EXISTS (SELECT 1 FROM items i WHERE ${DOC} AND ${FILE} = +s.key AND +i.owner = ?1) OR EXISTS (SELECT 1 FROM versions v JOIN items i ON i.id = v.item WHERE v.key = s.key AND +i.owner = ?1))`;
/** The pictures in ?1's notes, which stay with the note. Each note is cut once, wherever it names one, and not gone through again for each: so it's no slower for somebody with a great many of both. */
const AT = '/v2/files/itm_', FIRST = 'substr(e.value, 1, 64)';
const NOTED = `(WITH ids (id) AS (SELECT DISTINCT substr(${FIRST}, 1, instr(${FIRST} || '?', '?') - 1) FROM items n, json_each('["' || replace(replace(replace(n.data, '\\', '?'), '"', '?'), '${AT}', '","itm_') || '"]') e WHERE n.owner = ?1 AND n.type = 'document' AND n.deleted IS NULL AND instr(n.data, '${AT}') AND e.key > 0)
  SELECT json_extract(p.data, '$.file') FROM ids CROSS JOIN items p ON p.id = ids.id WHERE p.owner = ?1 AND p.type = 'document' AND json_extract(p.data, '$.file') IS NOT NULL)`;
/** Those of ?1's that may go to their Drive: a file of theirs, that they put here themselves (what somebody else did may say where they were, or be a draft of theirs), that nobody else has a copy of, that isn't in a note, and that isn't just being brought from the older InFlite. */
export const GOES = `s.account = ?1 AND s.gone IS NULL AND s.place IS NULL AND s.size > 0 AND coalesce(s.who, '') IN ('', s.account) AND ${THEIRS} AND NOT ${OTHERS('?1')} AND s.key NOT IN ${NOTED}
  AND NOT EXISTS (SELECT 1 FROM carried c WHERE c.key = s.key AND json_extract(c.more, '$.fresh') IS NOT NULL) AND NOT EXISTS (SELECT 1 FROM crossings x WHERE x.account = ?1 AND x.area = 'files' AND x.state IN ('copying', 'checked'))`;
/** Those in ?1's Drive that InFlite still has. */
const IN = 's.holder = ?1 AND s.place IS NOT NULL AND s.gone IS NULL AND s.lost IS NULL';
const NAME = `coalesce((SELECT i.title FROM items i WHERE ${DOC} AND ${FILE} = +s.key ORDER BY i.deleted IS NOT NULL, i.created, i.id LIMIT 1), (SELECT i.title FROM versions v JOIN items i ON i.id = v.item WHERE v.key = s.key ORDER BY i.created, i.id LIMIT 1), '')`;
const USED = `EXISTS (SELECT 1 FROM items i WHERE ${DOC} AND ${FILE} = +s.key AND i.deleted IS NULL)`, OLD = `NOT EXISTS (SELECT 1 FROM items i WHERE ${DOC} AND ${FILE} = +s.key)`;
const named = (s: string) => s || 'File';
/** Room as Storage says it: to a tenth of a GB. Null: it isn't known, or has no end. */
const tenth = (n: number | null) => n === null ? null : Math.round(n / 1e8);
/** Whether Storage would say something else of their Drive now. The number is for all they have with Google, their mail too, so it's a little different nearly every time it's looked at. */
async function saysOther(db: D1Database, was: Drive, now: Drive): Promise<boolean> {
  if (tenth(was.used) !== tenth(now.used) || tenth(was.most) !== tenth(now.most) || !!was.full !== !!now.full) return true;
  // (it says it's full, too, when nothing that waits would fit: room.ts, `drive`)
  const [less, more] = [roomThere(was), roomThere(now)].sort((a, b) => a - b); if (less === more) return false;
  return !!await db.prepare(`SELECT 1 AS x FROM stored s WHERE ${GOES} AND s.made > ?2 AND s.size > ?3 AND s.size <= ?4 LIMIT 1`).bind(now.account, now.after, less, more).first();
}

/** Has live see to someone's Drive now, if they keep files in one. Never waited for: it looks every so often anyway. */
export async function tended(env: Env, account: string): Promise<void> {
  if (!env.LIVE || !['on', 'back'].includes((await driveOf(env.DB, account))?.state ?? '')) return;
  await ask(env.LIVE, itself(account), 'drive.tend').catch((e: unknown) => { if (!(e instanceof Refused)) broke('drive:tend', e); });
}
/** Brings one back from a Drive, checked as it was on the way there. It's still there afterwards: nothing here deletes it. False: it's not there to bring, or has changed. */
export async function bring(env: Env, key: string): Promise<boolean> {
  const db = env.DB, r = await db.prepare('SELECT place, holder, size, md5, mime FROM stored WHERE key = ?1 AND place IS NOT NULL AND gone IS NULL AND lost IS NULL').bind(key).first<{ place: string; holder: string; size: number; md5: string; mime: string }>(); if (!r) return false;
  await db.prepare('UPDATE stored SET spare = NULL WHERE key = ?1').bind(key).run(); const how = { httpMetadata: { contentType: r.mime } };
  if (!r.size) await env.FILES.put(key, new Uint8Array(0), how); else {
    // (each piece says how long the whole is there: one that isn't as long as it was has been changed, and is looked at again first)
    const up = await env.FILES.createMultipartUpload(key, how), etags: string[] = [];
    try {
      for (let at = 0; at < r.size; at += PART) {
        const length = Math.min(PART, r.size - at), body = await fromDrive(env, r, { offset: at, length }), sized = new FixedLengthStream(length); body.pipeTo(sized.writable).catch(() => { /* told by the upload */ });
        etags.push((await up.uploadPart(etags.length + 1, sized.readable)).etag);
      }
      await up.complete(etags.map((etag, i) => ({ partNumber: i + 1, etag })));
    } catch (e) { await up.abort().catch(() => {}); throw e; }
  }
  const same = (await env.FILES.head(key))?.size === r.size && await md5Of(env, key) === r.md5;
  const done = same && await db.prepare('UPDATE stored SET place = NULL, holder = NULL, md5 = NULL, called = NULL, old = NULL, trashed = NULL, wait = NULL WHERE key = ?1 AND place = ?2 AND md5 = ?3 AND gone IS NULL RETURNING key').bind(key, r.place, r.md5).first();
  if (done) return true;
  // (brought by somebody else at the same moment: then what's here is the file)
  if (await db.prepare('SELECT 1 AS x FROM stored WHERE key = ?1 AND place IS NULL AND gone IS NULL').bind(key).first()) return true; await env.FILES.delete(key); return false;
}
/** Someone's leaving InFlite, and their Drive goes with them: what others have too is brought here first. What can't be in the time there is stays only in their Drive. */
async function leaving(c: Ctx): Promise<void> {
  const env = c.env, account = c.actor.account;
  // (from here on nothing more goes there: if they stay after all, it has all come back and it's disconnected)
  await env.DB.prepare("UPDATE drives SET state = 'back', many = NULL WHERE account = ?1 AND state = 'on'").bind(account).run();
  const tried: string[] = [], until = Date.now() + 100e3, one = () => env.DB.prepare(`SELECT s.key, s.place FROM stored s WHERE ${IN} AND s.key NOT IN (SELECT value FROM json_each(?2)) AND (${OTHERS('?1')} OR EXISTS (SELECT 1 FROM items i JOIN members m ON m.space = i.space AND m.account <> ?1 WHERE ${DOC} AND ${FILE} = +s.key AND i.deleted IS NULL)) LIMIT 1`).bind(account, JSON.stringify(tried)).first<{ key: string; place: string }>();
  for (let r; Date.now() < until && (r = await one());) { const { key, place: file } = r; tried.push(key);
    // (as they last left it there. Twice, as they may be changing it at that moment)
    for (let i = 0; i < 2; i++) try { const { now } = env.LIVE ? (await ask(env.LIVE, itself(account), 'drive.now', { query: { file } })).body : {}; if (now) await seen(c, [now]); if (await bring(env, key)) break; } catch (e) { if (!(e instanceof Refused)) broke('drive:leaving', e); }
  }
}
/** For the batch that takes the rest of them. */
export const driveGone = (db: D1Database, account: string): D1PreparedStatement[] => [db.prepare("UPDATE stored SET holder = '', lost = 1 WHERE holder = ?1 AND place IS NOT NULL").bind(account), db.prepare('DELETE FROM drives WHERE account = ?1').bind(account)];
/** Refuses a copy of what's in somebody else's Drive: it would stop opening the day they disconnected it. */
export async function notElsewhere(db: D1Database, me: string, keys: string[]): Promise<void> {
  if (await db.prepare('SELECT 1 AS x FROM json_each(?1) k JOIN stored s ON s.key = k.value WHERE s.place IS NOT NULL AND s.holder <> ?2 LIMIT 1').bind(JSON.stringify(keys), me).first()) throw new Refused('cannot', keys.length > 1 ? 'Something in there is kept in someone else’s Google Drive, so it can’t be copied here. Save it to your device, then add it.' : 'That’s kept in someone else’s Google Drive, so it can’t be copied here. Save it to your device, then add it.');
}

type Job = AnswerOf<'drive.next'>['job'];
// (not one that was here when they last connected it, or asked for all of them to go)
const FRESH = `(s.mime LIKE 'image/%' AND s.made > ?2 - ${LOOK} AND s.made > (SELECT at FROM drives WHERE account = ?1))`;
async function next(c: Ctx, d: Drive): Promise<Job> {
  const db = c.env.DB, me = d.account, now = +c.now, one = <T>(sql: string, ...v: unknown[]) => db.prepare(sql).bind(me, now, ...v).first<T>(), ready = '(s.wait IS NULL OR s.wait <= ?2)';
  // what they've let go of for good here goes to Google's bin, where it can still be found for a while
  const bin = await one<{ key: string; place: string }>(`SELECT s.key, s.place FROM stored s WHERE s.holder = ?1 AND s.place IS NOT NULL AND s.gone IS NOT NULL AND s.lost IS NULL AND ${ready} LIMIT 1`); if (bin) return { do: 'bin', key: bin.key, file: bin.place };
  // what somebody else has too can't stay in this one's Drive; nor can anything, once they've asked for it all back
  const back = await one<{ key: string; place: string }>(`SELECT s.key, s.place FROM stored s WHERE ${IN} AND ${ready} ${d.state === 'back' ? '' : `AND ${OTHERS('?1')}`} ORDER BY s.size LIMIT 1`); if (back) return { do: 'back', key: back.key, file: back.place };
  if (d.state === 'back') return await one(`SELECT 1 AS x FROM stored s WHERE ${IN} AND ?2 LIMIT 1`) ? { do: 'none' } : { do: 'end' };
  const put = await one<{ key: string; place: string; name: string; old: number }>(`SELECT * FROM (SELECT s.key, s.place, s.called, coalesce(s.old, 0) AS was, coalesce(s.trashed, 0) AS trashed, ${NAME} AS name, ${OLD} AS old, ${USED} AS used FROM stored s WHERE ${IN} AND ${ready}) WHERE (name <> '' AND name <> called) OR old <> was OR (trashed AND (used OR old)) LIMIT 1`);
  if (put) return { do: 'put', key: put.key, file: put.place, name: named(put.name), old: !!put.old };
  if (d.full && d.full > now) return { do: 'none' };
  // (one that doesn't fit there waits, and doesn't keep a smaller one from going)
  const send = await one<{ key: string; size: number; mime: string; name: string; old: number }>(`SELECT s.key, s.size, s.mime, ${NAME} AS name, ${OLD} AS old FROM stored s WHERE ${GOES} AND s.made > ?3 AND s.size <= ?4 AND ${ready} AND NOT ${FRESH} ORDER BY s.made DESC, s.key LIMIT 1`, d.after, roomThere(d));
  if (send) return { do: 'send', key: send.key, name: named(send.name), mime: send.mime, size: send.size, old: !!send.old };
  if (await one(`SELECT 1 AS x FROM stored s WHERE ${GOES} AND s.made > ?3 AND ${ready} AND ${FRESH} LIMIT 1`, d.after)) return { do: 'none', in: LOOK / 1000 };
  // (all that could go has gone: what they asked for is done)
  if (d.many !== null && !await one(`SELECT 1 AS x FROM stored s WHERE ${GOES} AND s.made > ?3 AND ?2 LIMIT 1`, d.after)) { await db.prepare('UPDATE drives SET many = NULL WHERE account = ?1').bind(me).run(); c.touch(me); }
  return { do: 'none' };
}
const mine = async (c: Ctx): Promise<Drive> => { const d = await driveOf(c.env.DB, c.actor.account); if (!d || d.state === 'off') throw new Refused('not_found', 'Google Drive isn’t connected.'); return d; };
/** Clears what's still here of files that have moved, once nothing can be half way through reading one. */
async function spared(env: Env, account: string, keys?: string[]) {
  const all = keys ?? (await env.DB.prepare('SELECT key FROM stored WHERE holder = ?1 AND place IS NOT NULL AND spare IS NOT NULL LIMIT 500').bind(account).all<{ key: string }>()).results.map((r) => r.key); if (!all.length) return;
  await env.FILES.delete(all); await env.DB.prepare('UPDATE stored SET spare = NULL WHERE place IS NOT NULL AND key IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(all)).run();
}
/** What there is in their Drive now, or has changed: a file that went goes from here too, to the Bin, and comes back out if it does; one with something else in it has it here as well. */
async function seen(c: Ctx, all: { file: string; gone?: boolean; trashed?: boolean; md5?: string; size?: number }[]): Promise<void> {
  const db = c.env.DB, me = c.actor.account, now = +c.now, had = new Map<string, { key: string; place: string; md5: string; trashed: number | null; lost: number | null; gone: number | null }>();
  for (const r of (await db.prepare('SELECT s.key, s.place, s.md5, s.trashed, s.lost, s.gone FROM json_each(?2) f CROSS JOIN stored s ON s.holder = ?1 AND s.place = f.value').bind(me, JSON.stringify(all.map((x) => x.file))).all<{ key: string; place: string; md5: string; trashed: number | null; lost: number | null; gone: number | null }>()).results) had.set(r.place, r);
  for (const x of all) {
    const s = had.get(x.file); if (!s) continue; const away = x.gone || x.trashed;
    const rows = async (which = 'i.deleted IS NULL') => (await db.prepare(`SELECT i.* FROM items i WHERE ${DOC} AND ${FILE} = ?1 AND ${which}`).bind(s.key).all<Row>()).results;
    // (let go of here for good. One they'd put in Google's bin themselves and have taken out again is theirs to keep, so it isn't binned after them)
    if (s.gone !== null) { if (s.trashed && !away) { await c.env.FILES.delete(s.key); await db.prepare('DELETE FROM stored WHERE key = ?1 AND gone IS NOT NULL').bind(s.key).run(); } continue; }
    if (away) {
      if (x.gone ? s.lost : s.trashed) continue;
      const here = await rows(), when = here.length ? now : s.lost ?? s.trashed ?? now;
      for (const r of here) await erase(c, r, { say: `“${clip(r.title, 80)}” was deleted in Google Drive` });
      await db.batch([x.gone ? db.prepare('UPDATE stored SET lost = ?2 WHERE key = ?1').bind(s.key, when) : db.prepare('UPDATE stored SET trashed = ?2, lost = NULL WHERE key = ?1').bind(s.key, when), ...x.gone ? [db.prepare('DELETE FROM versions WHERE key = ?1').bind(s.key)] : []]); continue;
    }
    // it's there. If it wasn't, whatever went to the Bin for that comes out of it, and what they'd put there themselves stays
    const went = s.lost ?? s.trashed; if (went) {
      await db.prepare('UPDATE stored SET trashed = NULL, lost = NULL WHERE key = ?1').bind(s.key).run();
      for (const r of await rows(`i.deleted = ${Number(went)} AND i.gone IS NULL`)) await putBack(c, r, r, null).catch((e: unknown) => { if (!(e instanceof Refused)) broke('drive:back', e); });
    }
    if (!x.md5 || x.size === undefined || x.md5 === s.md5) continue;
    await db.batch([db.prepare('UPDATE stored SET md5 = ?2, size = ?3 WHERE key = ?1').bind(s.key, x.md5, x.size), db.prepare('DELETE FROM inside WHERE key = ?1').bind(s.key)]);
    for (const r of await rows()) await write(c, r, { ...r, data: JSON.stringify({ ...dataOf<'document'>(r), size: x.size }) }, {}, `Changed “${clip(r.title, 80)}” in Google Drive`);
  }
}

export const driveViews: Pick<Handlers<'core', Env>, 'drive.look' | 'drive.set' | 'drive.on' | 'drive.off' | 'drive.next' | 'drive.part' | 'drive.did' | 'drive.told' | 'drive.leave'> = {
  async 'drive.look'(c) {
    const d = await driveOf(c.env.DB, c.actor.account); if (!d) return { files: [] };
    const { results } = await c.env.DB.prepare(`SELECT i.id AS item, s.place AS file FROM stored s JOIN items i ON ${DOC} AND ${FILE} = +s.key AND i.deleted IS NULL WHERE ${IN} AND i.owner = ?1 LIMIT 20000`).bind(c.actor.account).all<{ item: string; file: string }>(); return { files: results, ...d.folder && d.state !== 'off' ? { folder: d.folder } : {} };
  },
  async 'drive.set'(c) {
    const db = c.env.DB, me = c.actor.account, d = await mine(c), n = async (sql: string) => (await db.prepare(`SELECT count(*) AS n, coalesce(sum(s.size), 0) AS size FROM stored s WHERE ${sql}`).bind(me).first<{ n: number; size: number }>())!;
    if (c.body.do === 'all') { const { n: many } = await n(GOES); await db.prepare("UPDATE drives SET state = 'on', after = 0, many = ?2, full = NULL, at = ?3 WHERE account = ?1").bind(me, many || null, +c.now).run(); await db.prepare('UPDATE stored SET wait = NULL WHERE account = ?1 AND place IS NULL AND wait IS NOT NULL').bind(me).run(); }
    // (whatever hasn't gone, or has come back, stays here; what's added from now on still goes)
    if (c.body.do === 'stop') await db.prepare("UPDATE drives SET state = 'on', after = ?2, many = NULL WHERE account = ?1").bind(me, +c.now).run();
    if (c.body.do === 'back' && d.state !== 'back') { const { n: many, size } = await n(IN); await roomFor(c.env, me, size, +c.now); await db.prepare("UPDATE drives SET state = 'back', many = ?2 WHERE account = ?1").bind(me, many || null).run(); await db.prepare('UPDATE stored SET wait = NULL WHERE holder = ?1').bind(me).run(); }
    c.touch(me); c.later(tended(c.env, me)); return { ok: true };
  },
  async 'drive.on'(c) {
    const db = c.env.DB, me = c.actor.account, who = c.body.who, had = await driveOf(db, me);
    if (had && had.who.toLowerCase() !== who.toLowerCase() && await db.prepare(`SELECT 1 AS x FROM stored s WHERE ${IN} LIMIT 1`).bind(me).first()) throw new Refused('cannot', `Your files are in ${had.who}’s Google Drive. Choose that account.`, { field: 'who' });
    const same = had?.who.toLowerCase() === who.toLowerCase(), on = same && had!.state !== 'off';
    await db.prepare(`INSERT INTO drives (account, who, state, after, at) VALUES (?1, ?2, 'on', ?3, ?3) ON CONFLICT (account) DO UPDATE SET who = ?2, at = ?3, full = NULL${on ? '' : ", state = 'on', after = ?3, many = NULL"}${same ? '' : ', folder = NULL, older = NULL, used = NULL, most = NULL'}`).bind(me, who, +c.now).run(); c.touch(me); return { ok: true };
  },
  async 'drive.off'(c) { await c.env.DB.prepare("UPDATE drives SET state = 'off', many = NULL, full = NULL, used = NULL, most = NULL WHERE account = ?1").bind(c.actor.account).run(); c.touch(c.actor.account); return { ok: true }; },
  async 'drive.next'(c) {
    const d = await driveOf(c.env.DB, c.actor.account); if (!d || d.state === 'off') return { job: { do: 'none' }, folder: null, older: null };
    await spared(c.env, d.account).catch((e: unknown) => broke('drive:spare', e)); return { job: await next(c, d), folder: d.folder, older: d.older };
  },
  async 'drive.part'(c) {
    const { key, from, size } = c.query, r = await c.env.DB.prepare('SELECT 1 AS x FROM stored WHERE key = ?1 AND account = ?2 AND gone IS NULL AND place IS NULL').bind(key, c.actor.account).first(), o = r && await c.env.FILES.get(key, { range: { offset: from, length: size } }); if (!o || !('body' in o)) throw new Refused('not_found');
    return new Response((o as R2ObjectBody).body, { headers: { 'content-type': 'application/octet-stream' } });
  },
  async 'drive.did'(c) {
    const db = c.env.DB, me = c.actor.account, b = c.body, d = await mine(c), key = b.key;
    if (b.did === 'wait') { await db.prepare('UPDATE stored SET wait = ?3 WHERE key = ?1 AND (account = ?2 OR holder = ?2)').bind(key, me, +c.now + b.seconds * 1000).run(); return { ok: true }; }
    if (b.did === 'binned') { await db.prepare('DELETE FROM stored WHERE key = ?1 AND holder = ?2 AND gone IS NOT NULL').bind(key, me).run(); return { ok: true }; }
    if (b.did === 'put') { await db.prepare('UPDATE stored SET called = ?3, old = ?4, trashed = NULL WHERE key = ?1 AND holder = ?2').bind(key, me, b.name, b.old ? 1 : 0).run(); return { ok: true }; }
    if (b.did === 'back') { const ok = await bring(c.env, key); if (!ok) await db.prepare('UPDATE stored SET wait = ?3 WHERE key = ?1 AND holder = ?2').bind(key, me, +c.now + HOUR).run(); c.touch(me); return { ok }; }
    // sent. It leaves here only if what's there is what's here, and it's still wanted
    const s = await db.prepare('SELECT size FROM stored WHERE key = ?1 AND account = ?2 AND gone IS NULL AND place IS NULL').bind(key, me).first<{ size: number }>();
    if (!s || d.state !== 'on' || s.size !== b.size || await md5Of(c.env, key) !== b.md5) { if (s) await db.prepare('UPDATE stored SET wait = ?2 WHERE key = ?1').bind(key, +c.now + HOUR).run(); return { ok: false }; }
    // (asked again as it's written down: checking a large one takes a while, and they may have let go of their Drive meanwhile)
    const moved = await db.prepare("UPDATE stored SET place = ?3, holder = ?2, md5 = ?4, called = ?5, old = ?6, spare = 1, wait = NULL WHERE key = ?1 AND account = ?2 AND gone IS NULL AND place IS NULL AND EXISTS (SELECT 1 FROM drives WHERE account = ?2 AND state = 'on' AND who = ?7) RETURNING key").bind(key, me, b.file, b.md5, b.name, b.old ? 1 : 0, b.who).first(); if (!moved) return { ok: false };
    await db.prepare('UPDATE drives SET used = used + ?2 WHERE account = ?1').bind(me, b.size).run(); await spared(c.env, me, [key]).catch((e: unknown) => broke('drive:spare', e)); c.touch(me); return { ok: true };
  },
  async 'drive.told'(c) {
    const db = c.env.DB, me = c.actor.account, b = c.body, d = await driveOf(db, me); if (!d || d.state === 'off') return { ok: true };
    if (b.folder !== undefined || b.older !== undefined) { await db.prepare('UPDATE drives SET folder = CASE WHEN ?2 THEN ?3 ELSE folder END, older = CASE WHEN ?4 THEN ?5 ELSE older END WHERE account = ?1').bind(me, b.folder === undefined ? 0 : 1, b.folder ?? null, b.older === undefined ? 0 : 1, b.older ?? null).run(); if (b.folder !== undefined && b.folder !== d.folder) c.touch(me); }
    if (b.used !== undefined) { await db.prepare('UPDATE drives SET used = ?2, most = ?3, full = CASE WHEN ?3 - ?2 > most - used THEN NULL ELSE full END WHERE account = ?1').bind(me, b.used, b.most ?? null).run(); const now = await driveOf(db, me); if (now && await saysOther(db, d, now)) c.touch(me); }
    // (looked at again in a while: they may have made room)
    if (b.full !== undefined) { await db.prepare('UPDATE drives SET full = ?2 WHERE account = ?1').bind(me, b.full ? +c.now + 6 * HOUR : null).run(); if (!!d.full !== b.full) c.touch(me); }
    if (b.changes?.length) await seen(c, b.changes); return { ok: true };
  },
  async 'drive.leave'(c) { await leaving(c); return { ok: true }; },
};
