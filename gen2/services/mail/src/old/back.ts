// Going back. The only file that writes to the first generation's Mail, and only ever to add to it: what came here is
// left where it keeps what it hasn't read yet, so it's read in there by its own hand, and nothing it has changed since is
// written over. Every name it's given is made from ours, so doing any of it twice does it once.
import { hashText, together } from '@inflite/server';
import { filesOf, rethread, subjectOf } from '../store.ts';
import { isOn } from '../allowed.ts';
import { worksAt } from '../names.ts';
import { DAY, binned, bodyOf, broke, keyOf, parsed, type Env, type FileRow, type Row, type Who } from '../env.ts';
import { forgotten, many, over, room, type Room } from './carry.ts';
import { here, type Copied, type Kind } from './map.ts';
import { KINDS, OTHER, markOf, messageThere, stampOf, stored, type Older } from './read.ts';
import { follow, kept, keptOf, olderOf, type Crossed, type Crossing } from './row.ts';
import { MARK, THEIRS, allOut, begun, goingOut, homeOf, mineNow, ownNow, type Begun } from './switch.ts';

/** What's kept of one that was given back. `row`, `files`: all of it, once only the older one shows it. */
interface Given { uuid: string; subject: string; from: string; row?: Row; files?: FileRow[] }
/** A name in the older one's own way, always the same for the same thing here. */
export const uuidOf = async (id: string) => { const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`inflite back\n${id}`))), h = [...b.slice(0, 16)].map((x, i) => (i === 6 ? x & 15 | 64 : i === 8 ? x & 63 | 128 : x).toString(16).padStart(2, '0')).join(''); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; };
const people = (json: string) => JSON.stringify(parsed<Who[]>(json, []).map((p) => ({ name: p.name, email: p.address })));
const notGiven = "id NOT IN (SELECT ref FROM carried WHERE account = ?1 AND kind = 'returned')";
const given = (db: D1Database, account: string, id: string, g: Given, state: 'sent back' | 'read back', now: number, error: string | null = null) => db.prepare("INSERT INTO carried (account, kind, ref, hash, raw, state, error, at) VALUES (?1, 'returned', ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT (account, kind, ref) DO UPDATE SET state = excluded.state, raw = excluded.raw, error = excluded.error, at = excluded.at").bind(account, id, g.uuid, JSON.stringify(g), state, error, now);
/** What came straight here: to the domain that moved, whichever of their mailboxes had it first, and never from there. */
const DIRECT = `account = ?1 AND state = 'received' AND NOT (mailbox = 'inflite' AND uid IS NOT NULL) AND (came LIKE '%@' || ?2 OR also LIKE '%@' || ?2 || '"%')`, CAME = `${DIRECT} AND ${notGiven}`;
/** One that's another of their addresses' too is still shown here once the older one has it. */
const alsoOurs = (m: Pick<Row, 'state' | 'mailbox' | 'came'>, home: string) => m.state === 'received' && (m.mailbox !== 'inflite' || !m.came?.endsWith(`@${home}`));
/** What went from there: written here, or begun there and finished here. */
const WENT = `account = ?1 AND mailbox = 'inflite' AND state = 'sent' AND from_address LIKE '%@' || ?2 AND (uid IS NULL OR substr(id, 4) IN (SELECT ref FROM carried WHERE account = ?1 AND kind = 'draft')) AND ${notGiven}`;

/* ---- what's given ---- */
/** Kept there only if every byte of it arrived. */
async function carriedIn(o: Older, key: string, what: Uint8Array | ArrayBuffer | string, type: string, r: Room) { const b = typeof what === 'string' ? new TextEncoder().encode(what) : new Uint8Array(what); r.asks--; await o.files.put(key, b, { httpMetadata: { contentType: type }, sha256: await crypto.subtle.digest('SHA-256', b) }); }
/** Its original, and a note beside it: just how the older one keeps a message that has come and that it hasn't read. */
async function received(env: Env, c: Crossed, o: Older, now: number, r: Room): Promise<boolean> {
  for (;;) {
    const { results } = await env.DB.prepare(`SELECT * FROM messages WHERE ${CAME} ORDER BY at, id LIMIT 25`).bind(c.account, homeOf(env)).all<Row>(); if (!results.length) return true;
    for (const m of results) {
      if (over(r)) return false; const uuid = await uuidOf(m.id), g: Given = { uuid, subject: m.subject, from: m.from_name || m.from_address }, raw = await env.MAIL.get(keyOf.raw(c.account, m.id)); r.asks--; r.rows--;
      if (raw) { const b = await raw.arrayBuffer(); r.bytes -= b.byteLength; const to = m.came?.endsWith(`@${homeOf(env)}`) ? m.came : parsed<string[]>(m.also, []).find((x) => x.endsWith(`@${homeOf(env)}`)) ?? ''; await carriedIn(o, `raw/${uuid}.eml`, b, 'message/rfc822', r); await carriedIn(o, `pending/${uuid}`, JSON.stringify({ to, from: m.from_address, at: now }), 'application/json', r); }
      await given(env.DB, c.account, m.id, g, 'sent back', now, raw ? null : 'not read').run();
    }
  }
}
/** The conversation there that one from here belongs in: the one it's part of here, or that has what it answers, or one named as the older one will name it when it reads the first of it in. */
async function talkThere(env: Env, o: Older, account: string, m: Row): Promise<string> {
  const from = await env.DB.prepare(`SELECT json_extract(c.raw, '$.place.t') AS t FROM messages m JOIN carried c ON c.account = ?1 AND c.kind = 'message' AND c.ref = substr(m.id, 4) WHERE m.account = ?1 AND m.thread = ?2 AND m.${THEIRS.replaceAll(' AND ', ' AND m.')} LIMIT 1`).bind(account, m.thread).first<string>('t'); if (from) return from;
  const answers = m.reply ? await o.db.prepare("SELECT thread_id FROM messages WHERE message_id = ?1 AND folder <> 'drafts' LIMIT 1").bind(m.reply).first<string>('thread_id') : null; if (answers) return answers;
  const first = await env.DB.prepare("SELECT id FROM messages WHERE account = ?1 AND thread = ?2 AND state IN ('received', 'sent') ORDER BY at, id LIMIT 1").bind(account, m.thread).first<string>('id'); return uuidOf(first ?? m.id);
}
/** A message that was sent is a row there, with its words and files put first. */
async function sent(env: Env, c: Crossed, o: Older, now: number, r: Room): Promise<boolean> {
  for (;;) {
    const { results } = await env.DB.prepare(`SELECT * FROM messages WHERE ${WENT} ORDER BY at, id LIMIT 25`).bind(c.account, homeOf(env)).all<Row>(); if (!results.length) return true; const files = await filesOf(env.DB, c.account, results.map((m) => m.id));
    for (const m of results) {
      if (over(r)) return false; r.rows--; const uuid = await uuidOf(m.id), b = await bodyOf(env, m), t = await talkThere(env, o, c.account, m), there: { id: string; f: FileRow; size: number }[] = []; await carriedIn(o, `body/${uuid}.json`, JSON.stringify({ text: b.text, html: b.html }), 'application/json', r);
      for (const f of files.get(m.id)!) { const got = await env.MAIL.get(f.key); if (!got) continue; const bytes = await got.arrayBuffer(), id = await uuidOf(f.id); r.bytes -= bytes.byteLength; r.asks--; await carriedIn(o, `att/${id}`, bytes, f.mime, r); there.push({ id, f, size: bytes.byteLength }); }
      const chase = await env.DB.prepare('SELECT chase FROM threads WHERE account = ?1 AND id = ?2 AND chasing = ?3').bind(c.account, m.thread, m.id).first<number>('chase');
      await o.db.batch([o.db.prepare(`INSERT OR IGNORE INTO messages (id, folder, thread_id, message_id, in_reply_to, refs, mailbox, from_name, from_email, to_json, cc_json, bcc_json, subject, snippet, date, unread, has_attachments, size, category)
        VALUES (?1, 'sent', ?2, ?3, ?4, ?5, ?6, ?7, ?6, ?8, ?9, ?10, ?11, ?12, ?13, 0, ?14, ?15, 'people')`).bind(uuid, t, m.message_id, m.reply, m.refs, m.from_address, m.from_name, people(m.to_json), people(m.cc_json), people(m.bcc_json), m.subject, m.preview, m.at, Number(there.length > 0), m.size),
      ...there.map(({ id, f, size }) => o.db.prepare("INSERT OR IGNORE INTO attachments (id, message_id, filename, type, size, content_id, disposition) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)").bind(id, uuid, f.name, f.mime, size, f.cid, f.cid ? 'inline' : 'attachment')),
      ...chase ? [o.db.prepare('INSERT OR IGNORE INTO mail_followups (thread_id, message_id, due, notified) VALUES (?1, ?2, ?3, 0)').bind(t, uuid, chase)] : []]);
      await given(env.DB, c.account, m.id, { uuid, subject: m.subject, from: m.from_name || m.from_address }, 'read back', now).run();
    }
  }
}
interface Since { ref: string; hash: string; raw: string; here: string; mark: string; unread: number; state: string; box: string; later: number | null; binned: number | null; flag: number | null; last: string }
/** What's been done here to what came from there: read, filed, put off, flagged, binned. Only to one that's still as it was last seen there. */
async function done(env: Env, c: Crossed, o: Older, now: number, r: Room): Promise<boolean> {
  for (;;) {
    const { results } = await env.DB.prepare(`SELECT c.ref, c.hash, c.raw, c.here, ${MARK} AS mark, m.unread, m.state, t.box, t.later, t.binned, t.flag, (SELECT n.id FROM messages n WHERE n.account = ?1 AND n.thread = t.id AND n.id >= 'g1_' AND n.id < 'g1\`' AND substr(n.id, 4) IN (SELECT ref FROM carried WHERE account = ?1 AND kind = 'message') ORDER BY n.at DESC, n.id DESC LIMIT 1) AS last FROM carried c JOIN messages m ON m.account = ?1 AND m.id = 'g1_' || c.ref JOIN threads t ON t.account = ?1 AND t.id = m.thread WHERE c.account = ?1 AND c.kind = 'message' AND c.state = 'here' AND c.here <> ${MARK} LIMIT 50`).bind(c.account).all<Since>(); if (!results.length) break; if (over(r)) return false;
    const got = await Promise.all(results.map((x) => messageThere(o, x.ref))), ops: D1PreparedStatement[] = []; r.asks -= results.length * 2; r.rows -= results.length;
    for (const [i, x] of results.entries()) {
      const g = got[i]; if (!g || await hashText(markOf(g.m, g.files)) !== x.hash) continue; const { m } = g, [, , wasBox, , wasFlag] = x.here.split('|'), moved = wasBox !== x.box, away = x.box === 'bin' || x.box === 'spam';
      let folder = m.folder; if (moved) folder = away ? 'trash' : m.folder === 'trash' ? m.prev_folder || 'inbox' : m.folder; if (moved && !away && folder !== 'sent') folder = x.box === 'archive' ? 'archive' : x.box === 'inbox' ? 'inbox' : folder;
      const star = (x.flag === null ? '' : String(x.flag)) === wasFlag ? m.starred : x.flag === null ? 0 : Number(x.last === here(x.ref) || !!m.starred), binnedAt = folder !== 'trash' ? null : m.folder === 'trash' ? m.trashed_at : x.binned ?? now;
      ops.push(o.db.prepare('UPDATE messages SET unread = ?2, starred = ?3, folder = ?4, prev_folder = ?5, trashed_at = ?6, snooze_until = ?7 WHERE id = ?1 AND folder = ?8 AND unread = ?9 AND starred = ?10 AND snooze_until IS ?11').bind(m.id, x.state === 'received' ? x.unread : m.unread, star, folder, folder === 'trash' ? m.folder === 'trash' ? m.prev_folder : m.folder : m.folder === 'trash' ? null : m.prev_folder, binnedAt, folder === 'inbox' ? x.later : null, m.folder, m.unread, m.starred, m.snooze_until));
    }
    if (ops.length) await o.db.batch(ops); await env.DB.batch(results.map((x) => env.DB.prepare("UPDATE carried SET here = ?3 WHERE account = ?1 AND kind = 'message' AND ref = ?2").bind(c.account, x.ref, x.mark)));
  }
  // (binned here, and gone for good since: it's in the Bin there, or it would be back where it was)
  for (;;) {
    const { results } = await env.DB.prepare("SELECT ref, hash FROM carried WHERE account = ?1 AND kind = 'message' AND state = 'here' AND here IS NOT NULL AND NOT EXISTS (SELECT 1 FROM messages WHERE account = ?1 AND id = 'g1_' || carried.ref) LIMIT 50").bind(c.account).all<Pick<Since, 'ref' | 'hash'>>(); if (!results.length) return true; if (over(r)) return false;
    const got = await Promise.all(results.map((x) => messageThere(o, x.ref))), ops: D1PreparedStatement[] = []; r.asks -= results.length * 2; r.rows -= results.length;
    for (const [i, x] of results.entries()) { const g = got[i]; if (g && g.m.folder !== 'trash' && await hashText(markOf(g.m, g.files)) === x.hash) ops.push(o.db.prepare("UPDATE messages SET folder = 'trash', prev_folder = ?2, trashed_at = ?3, snooze_until = NULL WHERE id = ?1 AND folder = ?2").bind(x.ref, g.m.folder, now)); }
    if (ops.length) await o.db.batch(ops); await env.DB.prepare("UPDATE carried SET here = NULL WHERE account = ?1 AND kind = 'message' AND ref IN (SELECT value FROM json_each(?2))").bind(c.account, JSON.stringify(results.map((x) => x.ref))).run();
  }
}
/** Addresses and rules made here that it hasn't got. */
async function added(env: Env, c: Crossed, o: Older): Promise<void> {
  const db = env.DB, [homes, rules] = await db.batch<Record<string, string | number | null>>([db.prepare('SELECT h.address, h.at, m.name, m.signature, m.sort, m.notify FROM home_addresses h LEFT JOIN manners m ON m.account = h.account AND m.address = h.address WHERE h.account = ?1').bind(c.account), db.prepare('SELECT address, sort FROM senders WHERE account = ?1 AND sort IS NOT NULL').bind(c.account)]);
  const ops = [...homes!.results.map((a) => o.db.prepare('INSERT OR IGNORE INTO addresses (email, name, color, category, notify, is_default, created_at, signature) VALUES (?1, ?2, NULL, ?3, ?4, 0, ?5, ?6)').bind(a.address, a.name ?? '', a.sort, Number(a.notify !== 'none'), a.at, a.signature)), ...rules!.results.map((x) => o.db.prepare('INSERT OR IGNORE INTO sender_rules (email, category) VALUES (?1, ?2)').bind(x.address, x.sort))];
  for (let i = 0; i < ops.length; i += 100) await o.db.batch(ops.slice(i, i + 100));
}
/** So that its open pages look again. */
const raised = (o: Older, now: number) => o.db.prepare("INSERT INTO meta (k, v) VALUES ('v', ?1) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(`${now}${Math.random().toString(36).slice(2, 6)}`).run();

/* ---- what doesn't go back ---- */
/** What going back won't do as they'd expect, in words, by name. */
export async function leftHere(env: Env, c: Crossed): Promise<string[]> {
  if (c.state !== 'on') return keptOf(c).left ?? []; const all = await begun(env, c.account), nameless = all.filter((d) => d.subject === null).map((d) => d.ref), o = olderOf(env);
  // (what one that's gone from here said isn't kept here: the older one still has it)
  const there = new Map(nameless.length && o ? (await o.db.prepare('SELECT id, subject FROM messages WHERE id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(nameless)).all<{ id: string; subject: string | null }>()).results.map((m) => [m.id, m.subject]) : []), called = (some: Begun[]) => { const s = some.slice(0, 5).map((d) => subjectOf(d.subject ?? there.get(d.ref) ?? '').slice(0, 40)).join(', '); return some.length > 5 ? `${s} and ${some.length - 5} more` : s; };
  const own = all.filter(mineNow), went = all.filter((d) => d.state === 'sent' || d.state === 'sending'), thrown = all.filter((d) => d.state === null && d.here !== null), one = (n: number) => n === 1 ? '1 draft' : `${n} drafts`;
  return [...own.length ? [`You changed ${one(own.length)} here that began there. Yours ${own.length === 1 ? 'stays' : 'stay'} here, and the older ${own.length === 1 ? 'one is' : 'ones are'} there too: ${called(own)}.`] : [], ...went.length ? [`${one(went.length)} you’ve sent since ${went.length === 1 ? 'is still a draft' : 'are still drafts'} there. Don’t send ${went.length === 1 ? 'it' : 'them'} twice: ${called(went)}.`] : [], ...thrown.length ? [`${one(thrown.length)} you’ve thrown away here ${thrown.length === 1 ? 'is' : 'are'} still there: ${called(thrown)}.`] : [], 'Notifications: turn them on again in the older InFlite, on each device you want told.'];
}

/* ---- all of it ---- */
/** Told of by a name that only ours has: a repeat that's one thing here, and any of the dates of one from today on (?2). */
const OURS = "(ref IN (SELECT 'booking:' || id FROM bookings WHERE account = ?1 AND rule IS NOT NULL) OR ref IN (SELECT 'booking:' || ref FROM carried WHERE account = ?1 AND kind = 'booking' AND json_extract(raw, '$.rule') IS NOT NULL) OR ref LIKE 'booking:%~____-__-__' AND substr(ref, -10) >= ?2)", today = (now: number) => new Date(now).toISOString().slice(0, 10);
/** Lets go of every copy, whether or not it was ever shown. */
async function unCopied(env: Env, account: string): Promise<void> {
  const db = env.DB, of = "FROM carried WHERE account = ?1 AND here IS NOT NULL AND kind";
  // (and what it added to people, and put as their signature and their rules, if that's still just as it was put: it may all come again)
  await db.batch([db.prepare(`UPDATE senders SET used = max(0, senders.used - p.n) FROM (SELECT json_extract(raw, '$.address') AS a, sum(CAST(here AS INTEGER)) AS n ${of} = 'person' GROUP BY 1) p WHERE senders.account = ?1 AND senders.address = p.a`).bind(account),
    db.prepare(`UPDATE senders SET sort = NULL WHERE account = ?1 AND (address, sort) IN (SELECT json_extract(raw, '$.address'), here ${of} = 'rule')`).bind(account), db.prepare(`UPDATE settings SET signature = '' WHERE account = ?1 AND signature IN (SELECT here ${of} = 'setting' AND json_extract(raw, '$.others') IS NULL)`).bind(account),
    db.prepare("UPDATE carried SET here = NULL WHERE account = ?1 AND kind IN ('person', 'rule', 'setting')").bind(account)]);
  for (const kind of KINDS as Kind[]) for (;;) { const { results } = await db.prepare('SELECT ref FROM carried WHERE account = ?1 AND kind = ?2 LIMIT 500').bind(account, kind).all<{ ref: string }>(); if (!results.length) break; await forgotten(env, account, kind, results.map((x) => x.ref)); }
}
/** What came here by another way and is in one of those conversations goes by a name of its own from now on: the older one's has that one. */
async function apart(db: D1Database, account: string): Promise<void> {
  const { results } = await db.prepare("SELECT thread, min(id) AS id FROM messages WHERE account = ?1 AND thread >= 'g1_' AND thread < 'g1`' GROUP BY thread").bind(account).all<{ thread: string; id: string }>();
  for (const t of results) await db.batch([db.prepare('UPDATE messages SET thread = ?3 WHERE account = ?1 AND thread = ?2').bind(account, t.thread, t.id), db.prepare('UPDATE words SET thread = ?3 WHERE rowid IN (SELECT word FROM messages WHERE account = ?1 AND thread = ?3) AND thread = ?2').bind(account, t.thread, t.id), db.prepare('UPDATE OR REPLACE threads SET id = ?3 WHERE account = ?1 AND id = ?2').bind(account, t.thread, t.id), ...rethread(db, account, t.id)]);
}
/** Takes ours out of the lists, now that the older one shows it. All of it is kept as it was until it's let go of. `day`: whether Day can be asked to follow just now, for what was found in one. */
async function put(env: Env, account: string, refs: { ref: string; raw: string }[], now: number, day = true): Promise<boolean> {
  const db = env.DB; let found = false; if (!refs.length) return false; const files = await filesOf(db, account, refs.map((x) => x.ref));
  for (const { ref, raw } of refs) {
    const g = parsed<Given>(raw, null!), row = await db.prepare('SELECT * FROM messages WHERE account = ?1 AND id = ?2').bind(account, ref).first<Row>(); if (!row || alsoOurs(row, homeOf(env))) { await db.prepare("UPDATE carried SET state = 'read back', error = NULL, at = ?3 WHERE account = ?1 AND kind = 'returned' AND ref = ?2 AND state = 'sent back'").bind(account, ref, now).run(); continue; }
    const of = 'WHERE account = ?1 AND message = ?2', names = (await db.prepare(`SELECT 'booking:' || id AS ref FROM bookings ${of} UNION ALL SELECT 'parcel:' || id FROM parcels ${of} UNION ALL SELECT 'bill:' || id FROM bills ${of} UNION ALL SELECT 'booking:' || series FROM occasions ${of}`).bind(account, ref).all<{ ref: string }>()).results.map((x) => x.ref); if (names.length && !day) continue; found ||= names.length > 0;
    // (what was found in it is the older one's to give from now on: forgotten here without a word, and handed over as it is)
    await together(db, [given(db, account, ref, { ...g, row, files: files.get(ref)! }, 'read back', now), ...names.length ? [db.prepare(`DELETE FROM told WHERE account = ?1 AND NOT ${OURS} AND EXISTS (SELECT 1 FROM json_each(?3) n WHERE told.ref = n.value OR told.ref LIKE n.value || '~%' OR told.ref LIKE 'trip:%' OR (n.value LIKE 'parcel:%' AND told.ref = 'return:' || substr(n.value, 8)))`).bind(account, today(now), JSON.stringify(names)), ...['bookings', 'occasions', 'parcels', 'bills'].map((t) => db.prepare(`DELETE FROM ${t} ${of}`).bind(account, ref))] : [],
      db.prepare('DELETE FROM words WHERE rowid = (SELECT word FROM messages WHERE account = ?1 AND id = ?2)').bind(account, ref), db.prepare(`DELETE FROM files ${of}`).bind(account, ref), db.prepare('DELETE FROM messages WHERE account = ?1 AND id = ?2').bind(account, ref), ...rethread(db, account, row.thread)]);
  }
  return found;
}
/** Gives it back, going on from wherever it had got to. Before the switch, that's only letting go of the copy. */
export async function goneBack(env: Env, c0: Crossed, o: Older, now: number): Promise<Crossed> {
  const r = room(), db = env.DB, home = homeOf(env); let c = c0; if (c.state === 'back') return c;
  if (c.state === 'switching' || c.state === 'on') { const going = await goingOut(env, c.account); if (going) return kept(env, c, { error: `${many(going, 'One message is', 'messages are')} still going. Try again in a minute.` }); }
  if (c.state === 'copying' || c.state === 'copied' || c.state === 'switching') {
    if (c.state === 'switching') { if (!await allOut(env, c.account, false)) return c; await apart(db, c.account); } await unCopied(env, c.account);
    // (nobody has seen anything of it here, so the domain goes too, unless mail that came to it is still here)
    await db.batch([db.prepare(`DELETE FROM domains WHERE domain = ?2 AND account = ?1 AND NOT EXISTS (SELECT 1 FROM carried WHERE account = ?1 AND kind = 'returned') AND NOT EXISTS (SELECT 1 FROM messages WHERE ${DIRECT})`).bind(c.account, home), ...gone(db, c.account, home)]); return kept(env, c, { state: 'back', told: Number(!keptOf(c).owed), stamp: null, error: null, counted: { counts: [], full: 0, pending: 0, left: [] } });
  }
  if (c.state === 'on') {
    const no = await others(env, c.account, home); if (no) return kept(env, c, { error: no });
    if (!(await stampOf(o)).known) return kept(env, c, { error: OTHER }); c = await kept(env, c, { state: 'going back', error: null, told: 0, counted: { left: await leftHere(env, c), queued: 0 } }, ['on']); if (c.state !== 'going back') return c;
    // (chosen in that very moment. From here on nobody can)
    const late = await others(env, c.account, home); if (late) return kept(env, c, { state: 'on', error: late, told: 1 }, ['going back']);
  }
  if (!await received(env, c, o, now, r) || !await sent(env, c, o, now, r) || !await done(env, c, o, now, r)) return c;
  await added(env, c, o); await raised(o, now); await ownNow(env, c.account);
  // (what the older one gives Day from now on is forgotten here without a word: it's handed over as it is, not taken away. A repeat still to come has another name there, so ours of that is left to be let go of)
  await db.prepare(`DELETE FROM told WHERE account = ?1 AND NOT ${OURS} AND (ref IN (SELECT kind || ':' || ref FROM carried WHERE account = ?1 AND kind IN ('booking', 'parcel', 'bill')) OR ref IN (SELECT 'return:' || ref FROM carried WHERE account = ?1 AND kind = 'parcel') OR ref IN (SELECT 'trip:trip-' || ref FROM carried WHERE account = ?1 AND kind = 'booking') OR (instr(ref, '~') > 0 AND substr(ref, 1, instr(ref, '~') - 1) IN (SELECT 'booking:' || ref FROM carried WHERE account = ?1 AND kind = 'booking')))`).bind(c.account, today(now)).run();
  const { results } = await db.prepare("SELECT ref, raw FROM carried WHERE account = ?1 AND kind = 'returned' AND state = 'read back' AND json_extract(raw, '$.row') IS NULL").bind(c.account).all<{ ref: string; raw: string }>(); for (let i = 0; i < results.length; i += 50) await put(env, c.account, results.slice(i, i + 50), now);
  if (!await allOut(env, c.account, true)) return c; await apart(db, c.account);
  // (sent since it was begun: it's given with the rest once it has gone)
  if (await goingOut(env, c.account)) return c;
  await unCopied(env, c.account); await db.batch(gone(db, c.account, home));
  c = await kept(env, c, { state: 'back', stamp: null, counted: { counts: [], full: 0, pending: 0, queued: 0, asking: now } }, ['going back']); await env.FOUND.send({ do: 'found', account: c.account, items: [], touched: [{ space: c.account, kind: 'mail' }] }).catch((e) => broke('changed', e)); await follow(env, c, 'back', now).catch((e) => broke('crossing', e)); return c;
}
/** Why it can't go back yet: the older one gives the owner whatever's sent to the domain, so anyone else's mail there would be theirs to read. */
async function others(env: Env, account: string, home: string): Promise<string | null> {
  const n = await env.DB.prepare(`SELECT count(*) AS n FROM addresses WHERE account <> ?1 AND ${worksAt('?2')} AND ${isOn('addresses.account')}`).bind(account, home).first<number>('n') ?? 0;
  return n ? `${n === 1 ? 'Someone else has' : `${n} people have`} an address at ${home}, and the older InFlite would give you their mail. Turn Mail off for them first, in Settings, under Mail.` : null;
}
/** Its addresses are the older one's again, so they're shown from there alone. */
const gone = (db: D1Database, account: string, home: string) => [db.prepare("DELETE FROM manners WHERE account = ?1 AND address LIKE '%@' || ?2").bind(account, home), db.prepare('DELETE FROM home_addresses WHERE account = ?1 AND domain = ?2').bind(account, home)];

/* ---- after it ---- */
/** Whether there's anything still to hand over: the domain is theirs here, so more may come, or it hasn't read in all it was given. */
const handing = async (db: D1Database, account: string) => !!await db.prepare("SELECT 1 FROM domains WHERE account = ?1 UNION ALL SELECT 1 FROM carried WHERE account = ?1 AND kind = 'returned' AND state = 'sent back' LIMIT 1").bind(account).first();
/** Whether it has read in what it was given. Until it has, ours is shown; from then on, only its own is. */
export async function readBack(env: Env, c: Crossed, o: Older, now: number): Promise<void> {
  const db = env.DB, { account } = c, r = room(); if (c.state === 'back' && !await handing(db, account) || !(await stampOf(o)).known) return;
  // (the rule may have been put back a while after they pressed: what came meanwhile goes too)
  if (c.state === 'back') await received(env, c, o, now, r); let found = false, raise = false, notes: Map<string, number> | null = null;
  for (let after = ''; ;) {
    const { results } = await db.prepare("SELECT c.ref, c.raw, c.at, m.message_id, m.from_address, m.subject, m.unread, t.box, t.later, t.binned, t.flag FROM carried c LEFT JOIN messages m ON m.account = ?1 AND m.id = c.ref LEFT JOIN threads t ON t.account = ?1 AND t.id = m.thread WHERE c.account = ?1 AND c.kind = 'returned' AND c.state = 'sent back' AND c.ref > ?2 ORDER BY c.ref LIMIT 50").bind(account, after).all<{ ref: string; raw: string; at: number; message_id: string | null; from_address: string | null; subject: string | null; unread: number | null; box: string | null; later: number | null; binned: number | null; flag: number | null }>(); if (!results.length || over(r)) break; after = results.at(-1)!.ref; const seen: typeof results = [];
    for (const x of results) {
      const { uuid } = parsed<Given>(x.raw, null!), at = await o.db.prepare("SELECT id FROM messages WHERE id = ?1 OR (?2 IS NOT NULL AND message_id = ?2 AND lower(from_email) = ?3 AND coalesce(subject, '') = ?4 AND folder NOT IN ('sent', 'drafts')) ORDER BY id = ?1 DESC LIMIT 1").bind(uuid, x.message_id, x.from_address ?? '', x.subject ?? '').first<string>('id'); r.asks--;
      if (at) {
        // (it comes in there as new, whatever had been done with it here: so that's done there once)
        if (at === uuid && x.box && (!x.unread || x.box !== 'inbox' || x.flag || x.later)) { const bin = x.box === 'bin' || x.box === 'spam'; await o.db.prepare("UPDATE messages SET unread = ?2, folder = ?3, prev_folder = ?4, trashed_at = ?5, starred = ?6, snooze_until = ?7 WHERE id = ?1 AND folder = 'inbox' AND unread = 1 AND starred = 0 AND snooze_until IS NULL").bind(uuid, x.unread, bin ? 'trash' : x.box === 'archive' ? 'archive' : 'inbox', bin ? 'inbox' : null, bin ? x.binned ?? now : null, Number(!!x.flag), x.box === 'inbox' && x.later && x.later > now ? x.later : null).run(); raise = true; }
        seen.push(x); continue;
      }
      if (now - x.at > DAY) { const why = (notes ??= await stored(o.files, 'pending/')).has(`pending/${uuid}`) ? 'being read' : 'not read'; await db.prepare("UPDATE carried SET error = ?3 WHERE account = ?1 AND kind = 'returned' AND ref = ?2 AND state = 'sent back'").bind(account, x.ref, why).run(); }
    }
    found = await put(env, account, seen, now, c.state === 'back') || found;
  }
  if (raise) await raised(o, now); if (found) await follow(env, await kept(env, c, { told: 0, counted: { queued: 0, asking: now } }), 'back', now);
}
/** How that's going: how many of what was given have been read, and which haven't been after a day. */
export async function returning(env: Env, c: Crossed): Promise<Pick<Crossing, 'counts' | 'waiting' | 'stuck'> | null> {
  const db = env.DB; if (c.state !== 'going back' && !(c.state === 'back' && await handing(db, c.account))) return null; const home = homeOf(env), [had, still, stuck] = await Promise.all([db.prepare("SELECT count(*) AS n, coalesce(sum(state = 'sent back'), 0) AS out FROM carried WHERE account = ?1 AND kind = 'returned'").bind(c.account).first<{ n: number; out: number }>(), c.state === 'back' ? 0 : db.prepare(`SELECT (SELECT count(*) FROM messages WHERE ${CAME}) + (SELECT count(*) FROM messages WHERE ${WENT}) AS n`).bind(c.account, home).first<number>('n'), db.prepare("SELECT raw, error FROM carried WHERE account = ?1 AND kind = 'returned' AND state = 'sent back' AND error IS NOT NULL ORDER BY at, ref LIMIT 50").bind(c.account).all<{ raw: string; error: string }>()]);
  const n = had!.n, left = still ?? 0; return { counts: [{ what: 'Messages taken back', there: c.state === 'back' ? n - had!.out : n, here: n + left }], waiting: c.state === 'back' ? had!.out : left, stuck: stuck.results.map((x) => { const g = parsed<Given>(x.raw, null!); return { what: `${g.from ? `${g.from}: ` : ''}${subjectOf(g.subject)}`, why: x.error }; }) };
}
/** One the older one has read is kept for thirty days after it was seen there, and never let go of by the calendar alone. */
export async function letGo(env: Env, c: Crossed, now: number): Promise<void> {
  const { results } = await env.DB.prepare("SELECT ref, raw FROM carried WHERE account = ?1 AND kind = 'returned' AND state = 'read back' AND at < ?2 LIMIT 90").bind(c.account, now - 30 * DAY).all<{ ref: string; raw: string }>(); if (!results.length) return;
  await binned(env, results.flatMap((x) => { const g = parsed<Given>(x.raw, null!); return g.row ? [g.row.body, g.row.raw ? keyOf.raw(c.account, x.ref) : null, ...(g.files ?? []).map((f) => f.key)] : []; }));
  await env.DB.batch(results.map((x) => { const { uuid, subject, from } = parsed<Given>(x.raw, null!); return env.DB.prepare("UPDATE carried SET state = 'gone', raw = ?3 WHERE account = ?1 AND kind = 'returned' AND ref = ?2").bind(c.account, x.ref, JSON.stringify({ uuid, subject, from })); }));
}
