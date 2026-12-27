// The switch, and all that comes the old way after it. What was copied is put where the rest of someone's mail is, under
// names it always has, so it may be stopped anywhere and gone on with. From then on, whatever they've done here stands.
import { marks, newId, together } from '@inflite/server';
import { ownOf } from '../addresses.ts';
import { publish } from '../found.ts';
import { inWords } from '../plainer.ts';
import { conversation, type Tell } from '../receive.ts';
import { filesOf, rethread, subjectOf } from '../store.ts';
import { opened } from '../allowed.ts';
import { DAY, HOUR, MIN, binned, bodyOf, broke, lower, parsed, type Chip, type Env, type Who } from '../env.ts';
import { ASIDE, copyAll, leftOf, many, look, over, room, slice, twin, type Room } from './carry.ts';
import { allOf, chipOf, conversationsOf, here, uidOf, type Conversation, type Copied, type Kind, type Place } from './map.ts';
import { OTHER, stampOf, type Older } from './read.ts';
import { follow, kept, keptOf, type Crossed, type Kept } from './row.ts';

type Old = Record<string, string | number | null>;
/** All here that came from there, whatever it has become since. */
export const THEIRS = "mailbox = 'inflite' AND uid >= 'g1:' AND uid < 'g1;'";
export const homeOf = (env: Env) => lower(env.HOME_DOMAIN) || 'inflite.ai';
/** Where a message is and how it's treated, in one line, to tell whether anyone has touched it since that was written. (Coming back from Later is only the clock's doing) */
export const MARK = "m.unread || '|' || t.id || '|' || t.box || '|' || coalesce(t.later, t.woke, '') || '|' || coalesce(t.flag, '')";
const marked = (db: D1Database, account: string, refs: string[]) => db.prepare(`UPDATE carried SET here = (SELECT ${MARK} FROM messages m JOIN threads t ON t.account = m.account AND t.id = m.thread WHERE m.account = ?1 AND m.id = 'g1_' || carried.ref) WHERE account = ?1 AND kind = 'message' AND ref IN (SELECT value FROM json_each(?2))`).bind(account, JSON.stringify(refs));

/* ---- drafts that began there ---- */
export interface Begun { ref: string; raw: string; here: string | null; state: string | null; body: string | null; subject: string | null; thread: string | null; given: number | null }
export const begun = (env: Env, account: string) => env.DB.prepare("SELECT c.ref, c.raw, c.here, m.state, m.body, m.subject, m.thread, m.mailbox = 'gen1' OR EXISTS (SELECT 1 FROM carried r WHERE r.account = ?1 AND r.kind = 'returned' AND r.ref = 'g1_' || c.ref) AS given FROM carried c LEFT JOIN messages m ON m.account = ?1 AND m.id = 'g1_' || c.ref WHERE c.account = ?1 AND c.kind = 'draft' AND (c.state = 'here' OR m.id IS NOT NULL) ORDER BY c.at").bind(account).all<Begun>().then((r) => r.results);
export const mineNow = (d: Begun) => (d.state === 'draft' && d.body !== d.here) || d.state === 'failed';
/** Those they've gone on with here become messages of their own, before anything's taken out: drafts, and what was sent and isn't given back. What's stored of one is its own from then on. */
export async function ownNow(env: Env, account: string): Promise<void> {
  const db = env.DB; for (const d of await begun(env, account)) if (mineNow(d) || (d.state === 'sent' && !d.given)) {
    const id = newId('msg'), was = here(d.ref), used = new Set([d.body, ...(await filesOf(db, account, [was])).get(was)!.map((f) => f.key)]), left = (parsed<Partial<Copied>>(d.raw, {}).keys ?? []).filter((k) => !used.has(k)), thread = d.state === 'draft' || d.thread === was ? id : d.thread!, words = 'SELECT word FROM messages WHERE account = ?1';
    await together(db, [db.prepare('UPDATE messages SET id = ?3, thread = ?4, uid = NULL WHERE account = ?1 AND id = ?2').bind(account, was, id, thread), db.prepare('UPDATE files SET message = ?3 WHERE account = ?1 AND message = ?2').bind(account, was, id), db.prepare(`UPDATE words SET id = ?2 WHERE rowid = (${words} AND id = ?2)`).bind(account, id), db.prepare("UPDATE carried SET here = NULL, raw = json_set(raw, '$.keys', json(?3)) WHERE account = ?1 AND kind = 'draft' AND ref = ?2").bind(account, d.ref, JSON.stringify(left)),
      // (a conversation it began goes with it, and whatever has answered it)
      ...d.thread === was ? [db.prepare('UPDATE messages SET thread = ?3 WHERE account = ?1 AND thread = ?2').bind(account, was, id), db.prepare(`UPDATE words SET thread = ?2 WHERE rowid IN (${words} AND thread = ?2)`).bind(account, id), db.prepare('UPDATE OR REPLACE threads SET id = ?3 WHERE account = ?1 AND id = ?2').bind(account, was, id)] : [], db.prepare('UPDATE threads SET chasing = ?3 WHERE account = ?1 AND chasing = ?2').bind(account, was, id), ...rethread(db, account, thread)]);
  }
}
/** How many are on their way out that it can't go on without: from there, or begun there. */
export const goingOut = async (env: Env, account: string) => (await env.DB.prepare("SELECT count(*) AS n FROM messages WHERE account = ?1 AND state = 'sending' AND (id >= 'g1_' AND id < 'g1`' OR mailbox = 'inflite' AND from_address LIKE '%@' || ?2)").bind(account, homeOf(env)).first<number>('n')) ?? 0;

/* ---- a message, a draft, a conversation ---- */
/** Which row a message's words are in. So many are put in at once that a time and a number by chance would clash, as they never do when mail comes: each is after the last. */
let last = 0; const word = () => last = Math.max(last + 1, Date.now() * 4096 + (crypto.getRandomValues(new Uint16Array(1))[0]! & 4095));
/** Puts in one message with its files and its words. One that's here already stays as it is. */
async function put(env: Env, account: string, ref: string, c: Copied, thread: string, now: number): Promise<D1PreparedStatement[]> {
  const db = env.DB, id = here(ref), draft = c.row.state === 'draft', row = { account, id, thread, ...c.row, word: draft ? null : word() }, cols = Object.keys(row), theirs = 'EXISTS (SELECT 1 FROM messages WHERE account = ?1 AND id = ?2 AND uid = ?3 AND body = ?13)', people = [c.row.to_json, c.row.cc_json, c.row.bcc_json].flatMap((j) => parsed<Who[]>(j as string, []));
  let text = ''; if (!draft) { const b = await bodyOf(env, c.row), said = new Set(b.text.split(/\s+/)); text = `${b.text}\n${inWords(b.html).split(/\s+/).filter((w) => w && !said.has(w)).join(' ')}`.trim() || c.row.preview as string; }
  return [
    db.prepare(`INSERT INTO messages (${cols.join(', ')}) VALUES (${marks(cols.length)}) ON CONFLICT DO NOTHING`).bind(...Object.values(row)),
    ...c.parts.map((p) => db.prepare(`INSERT INTO files (account, id, message, name, mime, size, cid, origin, pos, key, at) SELECT ?1, ?4, ?2, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12 WHERE ${theirs} ON CONFLICT DO NOTHING`).bind(account, id, uidOf(ref), p.id, p.name, p.mime, p.size, p.cid, p.origin, p.pos, p.key, now, c.row.body)),
    ...draft ? [] : [db.prepare('INSERT INTO words (rowid, who, id, thread, people, subject, body) SELECT ?3, ?1, ?2, ?4, ?5, ?6, ?7 WHERE EXISTS (SELECT 1 FROM messages WHERE account = ?1 AND id = ?2 AND word = ?3)').bind(account, id, row.word, thread, [...[{ name: c.row.from_name, address: c.row.from_address }, ...people].map((p) => `${p.name} ${p.address}`), ...c.parts.map((p) => p.name)].join(' ').slice(0, 20_000), c.row.subject, text.slice(0, 60_000))],
  ];
}
const isHere = (db: D1Database, account: string, kind: Kind, ref: string, mark: string | null = null) => db.prepare("UPDATE carried SET state = 'here', here = ?4 WHERE account = ?1 AND kind = ?2 AND ref = ?3 AND state = 'copied'").bind(account, kind, ref, mark);
/** The same, just before it's put: `mark` is only what was put if nobody had said otherwise here. */
const putHere = (db: D1Database, account: string, kind: Kind, ref: string, mark: string, still: string) => db.prepare(`UPDATE carried SET state = 'here', here = CASE WHEN ${still} THEN ?4 ELSE here END WHERE account = ?1 AND kind = ?2 AND ref = ?3 AND state = 'copied'`).bind(account, kind, ref, mark);
const same = (db: D1Database, account: string, ref: string, as: string) => db.prepare("UPDATE carried SET state = 'here', raw = json_set(raw, '$.as', ?3) WHERE account = ?1 AND kind = 'message' AND ref = ?2 AND state = 'copied'").bind(account, ref, as);
const made = (db: D1Database, account: string, t: Conversation) => db.prepare('INSERT INTO threads (account, id, box, at, woke, later, binned, flag) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8) ON CONFLICT DO NOTHING').bind(account, t.id, t.box, t.at, t.woke, t.later, t.binned, t.flag);
interface Row { ref: string; raw: string; here: string | null }
const waiting = (env: Env, account: string, kind: Kind, most: number, after = '') => env.DB.prepare("SELECT ref, raw, here FROM carried WHERE account = ?1 AND kind = ?2 AND state = 'copied' AND ref > ?3 ORDER BY ref LIMIT ?4").bind(account, kind, after, most).all<Row>().then((r) => r.results);
/** Drafts. One that's here already is the one they went on with, so it stands, and what was copied of it goes. */
async function drafts(env: Env, account: string, now: number, r: Room): Promise<boolean> {
  const db = env.DB; for (;;) {
    const some = await waiting(env, account, 'draft', 25); if (!some.length) return true; if (over(r)) return false; r.rows -= some.length;
    for (const w of some) {
      const c = parsed<Copied>(w.raw, null!), id = here(w.ref), was = await db.prepare('SELECT state, body, uid FROM messages WHERE account = ?1 AND id = ?2').bind(account, id).first<{ state: string; body: string; uid: string | null }>();
      // (changed there, and nobody has touched it here since it was put in: it's put in again)
      const again = was?.state === 'draft' && w.here !== null && was.body === w.here && was.body !== c.row.body, old = again ? [was.body, ...(await filesOf(db, account, [id])).get(id)!.map((f) => f.key)] : [];
      // (they may be saving it at this very moment: then theirs stands)
      const still = "account = ?1 AND id = ?2 AND body = ?3 AND state = 'draft'";
      if (was ? again : w.here === null) await together(db, [...again ? [db.prepare(`DELETE FROM files INDEXED BY files_message WHERE account = ?1 AND message = ?2 AND EXISTS (SELECT 1 FROM messages WHERE ${still})`).bind(account, id, was.body), db.prepare(`DELETE FROM messages WHERE ${still}`).bind(account, id, was.body)] : [], ...await put(env, account, w.ref, c, id, now), isHere(db, account, 'draft', w.ref, c.row.body)]);
      else if (was?.uid === uidOf(w.ref) && was.body === c.row.body) await isHere(db, account, 'draft', w.ref, c.row.body).run();
      else { await binned(env, c.keys.filter((k) => k !== was?.body)); await db.prepare("UPDATE carried SET state = 'here', raw = json_set(raw, '$.keys', json('[]')) WHERE account = ?1 AND kind = 'draft' AND ref = ?2 AND state = 'copied'").bind(account, w.ref).run(); }
      if (old.length && await db.prepare('SELECT body FROM messages WHERE account = ?1 AND id = ?2').bind(account, id).first<string>('body') === c.row.body) await binned(env, old.filter((k) => !c.keys.includes(k)));
    }
  }
}

/* ---- all the rest ---- */
/** Addresses, settings, people and rules. What's been said here already stands. */
async function settled(env: Env, account: string, r: Room): Promise<boolean> {
  const db = env.DB, home = homeOf(env);
  for (let after = ''; ;) {
    const some = await waiting(env, account, 'person', 500, after); if (!some.length) break; if (over(r)) return false; after = some.at(-1)!.ref; const refs = JSON.stringify(some.map((x) => x.ref)), of = "FROM carried WHERE account = ?1 AND kind = 'person' AND state = 'copied' AND ref IN (SELECT value FROM json_each(?2))";
    // (only what's more than was added before)
    await db.batch([db.prepare(`INSERT INTO senders (account, address, name, used, last) SELECT ?1, json_extract(raw, '$.address'), json_extract(raw, '$.name'), max(0, json_extract(raw, '$.used') - coalesce(CAST(here AS INTEGER), 0)), json_extract(raw, '$.last') ${of} ON CONFLICT (account, address) DO UPDATE SET name = CASE WHEN senders.name = '' THEN excluded.name ELSE senders.name END, used = senders.used + excluded.used, last = max(senders.last, excluded.last)`).bind(account, refs),
      db.prepare("UPDATE carried SET state = 'here', here = json_extract(raw, '$.used') WHERE account = ?1 AND kind = 'person' AND state = 'copied' AND ref IN (SELECT value FROM json_each(?2))").bind(account, refs)]);
  }
  for (const w of await waiting(env, account, 'address', 500)) {
    const m = parsed<Old>(w.raw, {}), said = (x: Old) => JSON.stringify([x.name, x.signature, x.sort, x.notify, x.main]), was = await db.prepare('SELECT name, signature, sort, notify, main FROM manners WHERE account = ?1 AND address = ?2').bind(account, m.address).first<Old>(), take = was ? w.here === said(was) : w.here === null;
    // (one of them is the main one: what they've chosen here stays that)
    await together(db, [w.here === null && String(m.address).endsWith(`@${home}`) && db.prepare('INSERT INTO home_addresses (address, domain, account, at) SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM domains WHERE domain = ?2 AND account = ?3) ON CONFLICT DO NOTHING').bind(m.address, home, account, m.at),
      take && db.prepare('INSERT INTO manners (account, address, name, signature, sort, notify, main) VALUES (?1, ?2, ?3, ?4, ?5, ?6, CASE WHEN ?7 = 1 AND NOT EXISTS (SELECT 1 FROM manners WHERE account = ?1 AND main = 1 AND address <> ?2) THEN 1 ELSE 0 END) ON CONFLICT (account, address) DO UPDATE SET name = excluded.name, signature = excluded.signature, sort = excluded.sort, notify = excluded.notify, main = excluded.main').bind(account, m.address, m.name, m.signature, m.sort, m.notify, m.main),
      isHere(db, account, 'address', w.ref, w.here), take && db.prepare("UPDATE carried SET here = (SELECT json_array(name, signature, sort, notify, main) FROM manners WHERE account = ?1 AND address = ?3) WHERE account = ?1 AND kind = 'address' AND ref = ?2").bind(account, w.ref, m.address)]);
  }
  for (const w of await waiting(env, account, 'setting', 9)) {
    const m = parsed<Old>(w.raw, {}); if (m.others) await together(db, [db.prepare('UPDATE domains SET others = ?2 WHERE domain = ?3 AND account = ?1 AND (?4 IS NULL OR others = ?4)').bind(account, m.others, home, w.here), isHere(db, account, 'setting', w.ref, m.others as string)]);
    else await together(db, [putHere(db, account, 'setting', w.ref, m.signature as string, "coalesce((SELECT signature FROM settings WHERE account = ?1), '') = coalesce(here, '')"), db.prepare("INSERT INTO settings (account, signature) VALUES (?1, ?2) ON CONFLICT (account) DO UPDATE SET signature = excluded.signature WHERE settings.signature = coalesce(?3, '')").bind(account, m.signature, w.here), ]);
  }
  for (let after = ''; ;) { const some = await waiting(env, account, 'rule', 50, after); if (!some.length) return true; if (over(r)) return false; after = some.at(-1)!.ref; await db.batch(some.flatMap((w) => { const m = parsed<Old>(w.raw, {}); return [putHere(db, account, 'rule', w.ref, m.sort as string, "(SELECT sort FROM senders WHERE account = ?1 AND address = json_extract(raw, '$.address')) IS here"), db.prepare('INSERT INTO senders (account, address, sort) VALUES (?1, ?2, ?3) ON CONFLICT (account, address) DO UPDATE SET sort = excluded.sort WHERE senders.sort IS ?4').bind(account, m.address, m.sort, w.here)]; })); }
}
const TABLES = { booking: ['bookings', ['id']], occasion: ['occasions', ['series', 'was']], parcel: ['parcels', ['id']], bill: ['bills', ['id']], paid: ['paid', ['payee', 'at', 'pence']], misread: ['misread', ['sender', 'kind']] } as const, FOUND = Object.keys(TABLES) as (keyof typeof TABLES)[];
/** Follow-ups, and all that was found in the mail, by the ids it has on both sides. Whether there was any. */
async function found(env: Env, account: string, r: Room): Promise<{ done: boolean; any: boolean }> {
  const db = env.DB; let any = false; const zone = (await db.prepare('SELECT zone FROM accounts WHERE account = ?1').bind(account).first<string>('zone')) ?? 'Europe/London';
  const late = new Set((await db.prepare("SELECT 'g1_' || ref AS id FROM carried WHERE account = ?1 AND kind = 'message' AND state IN ('found', 'stuck')").bind(account).all<{ id: string }>()).results.map((x) => x.id));
  for (const w of await waiting(env, account, 'chase', 500)) {
    // (what it waits on isn't here yet: it's set once that is)
    const m = parsed<Old>(w.raw, {}); if (late.has(m.of as string)) continue; const mark = `${m.due}|${m.of}`, t = `(SELECT thread FROM messages WHERE account = ?1 AND id = ?2)`;
    // (one the older one has said already is only shown; that it has now said one that's here is its own clock's doing)
    await together(db, [w.here !== mark && db.prepare(`UPDATE threads SET chase = ?3, chasing = ?2, quiet = ?4 WHERE account = ?1 AND id = ${t} AND (?5 IS NULL AND chase IS NULL AND chasing IS NULL OR coalesce(chase, quiet) || '|' || chasing = ?5)`).bind(account, m.of, m.said ? null : m.due, m.said ? m.due : null, w.here), isHere(db, account, 'chase', w.ref, mark)]);
  }
  for (const kind of FOUND) for (let after = ''; ;) {
    const some = await waiting(env, account, kind, 50, after); if (!some.length) break; if (over(r)) return { done: false, any }; after = some.at(-1)!.ref; const [table, keys] = TABLES[kind], rows = some.map((w) => { const x = parsed<Old>(w.raw, {}); return kind === 'booking' && x.zone === null ? { ...x, zone } : x; }), cols = Object.keys(rows[0]!);
    const had = await db.batch<Old>(rows.map((x) => db.prepare(`SELECT ${cols.join(', ')} FROM ${table} WHERE account = ?1 AND ${keys.map((k, i) => `${k} = ?${i + 2}`).join(' AND ')}`).bind(account, ...keys.map((k) => x[k]))));
    // (found here first, or taken away here since: it stays so)
    const take = some.map((w, i) => { const h = had[i]!.results[0]; return h ? w.here === JSON.stringify(h) : w.here === null; }); any ||= take.includes(true);
    await together(db, some.flatMap((w, i) => { const x = rows[i]!; return [...take[i] ? [db.prepare(`INSERT OR REPLACE INTO ${table} (account, ${cols.join(', ')}) VALUES (${marks(cols.length + 1)})`).bind(account, ...cols.map((c) => x[c])), (kind === 'booking' || kind === 'parcel' || kind === 'bill') && !!x.message && chipped(db, account, x.message as string, chipOf(kind, x, zone))] : [], isHere(db, account, kind, w.ref, take[i] ? JSON.stringify(x) : w.here)]; }));
  }
  return { done: true, any };
}
/** What was found in a message is said on it, once. */
const chipped = (db: D1Database, account: string, message: string, c: Chip) => db.prepare("UPDATE messages SET found = (SELECT json_group_array(json(value)) FROM (SELECT value FROM (SELECT ?3 AS value UNION ALL SELECT value FROM json_each(coalesce(messages.found, '[]')) WHERE coalesce(json_extract(value, '$.ref'), '') <> ?4) ORDER BY json_extract(value, '$.ref') DESC)) WHERE account = ?1 AND id = ?2").bind(account, message, JSON.stringify(c), c.ref!);

/* ---- switching ---- */
/** Puts everything in, going on from wherever it had got to. False: there's more to do. */
async function putIn(env: Env, c: Crossed, now: number, r: Room): Promise<boolean> {
  const { account } = c, db = env.DB, all: { id: string; place: Place }[] = []; if (!await settled(env, account, r)) return false;
  // (as many as there are, but only where each is: a message's conversation depends on all the others in it)
  for (let from = ''; ;) { const { results } = await db.prepare("SELECT ref, json_extract(raw, '$.place') AS place, json_extract(raw, '$.as') AS twin FROM carried WHERE account = ?1 AND kind = 'message' AND state IN ('copied', 'here') AND ref > ?2 ORDER BY ref LIMIT 2000").bind(account, from).all<{ ref: string; place: string; twin: string | null }>(); for (const m of results) if (!m.twin) all.push({ id: m.ref, place: JSON.parse(m.place) as Place }); if (results.length < 2000) break; from = results.at(-1)!.ref; }
  const talk = allOf(all), into = new Map(talk.flatMap((t) => t.of.map((id) => [id, t.id])));
  for (let after = ''; ;) {
    const some = await waiting(env, account, 'message', 50, after); if (!some.length) break; if (over(r)) return false; after = some.at(-1)!.ref; r.rows -= some.length; const ops: D1PreparedStatement[] = [];
    // (ten at a time: their words are read to be searched by)
    for (let i = 0; i < some.length; i += 10) ops.push(...(await Promise.all(some.slice(i, i + 10).map(async (w) => { const m = parsed<Copied>(w.raw, null!), as = await twin(env, account, m.row, homeOf(env)); return as ? [same(db, account, w.ref, as)] : [...await put(env, account, w.ref, m, into.get(w.ref) ?? here(w.ref), now), isHere(db, account, 'message', w.ref)]; }))).flat());
    await db.batch(ops);
  }
  if (!await drafts(env, account, now, r)) return false;
  const had = new Set((await db.prepare("SELECT id FROM threads WHERE account = ?1 AND id >= 'g1_' AND id < 'g1`'").bind(account).all<{ id: string }>()).results.map((t) => t.id)), left = talk.filter((t) => !had.has(t.id));
  for (let i = 0; i < left.length; i += 40) { if (over(r)) return false; const some = left.slice(i, i + 40); await db.batch(some.flatMap((t) => [made(db, account, t), ...rethread(db, account, t.id), marked(db, account, t.of)])); }
  return (await found(env, account, r)).done;
}
/** Counted from what's shown, not from the notes: every message that was copied (so not one that was set aside), in a conversation, with its files. */
async function whole(env: Env, account: string): Promise<boolean> {
  const mine = "c.account = ?1 AND c.kind = 'message' AND c.state NOT IN ('found', 'stuck') AND json_extract(c.raw, '$.as') IS NULL", n = (await env.DB.prepare(`SELECT (SELECT count(*) FROM carried c WHERE ${mine} AND NOT EXISTS (SELECT 1 FROM messages m JOIN threads t ON t.account = m.account AND t.id = m.thread WHERE m.account = ?1 AND m.id = 'g1_' || c.ref)) AS lost,
    (SELECT coalesce(sum(c.files), 0) FROM carried c WHERE ${mine}) AS files, (SELECT count(*) FROM files f WHERE f.account = ?1 AND f.message IN (SELECT 'g1_' || c.ref FROM carried c WHERE ${mine})) AS filed`).bind(account).first<{ lost: number; files: number; filed: number }>())!;
  return n.lost === 0 && n.files === n.filed;
}
/** A draft that's still just as it was put in. One they've saved since is left for `ownNow`, though it was saved a moment ago. */
const ASPUT = "(messages.state <> 'draft' AND messages.state <> 'failed' OR messages.state = 'draft' AND messages.body = (SELECT c.here FROM carried c WHERE c.account = messages.account AND c.kind = 'draft' AND 'g1_' || c.ref = messages.id))";
/** Takes out of the lists everything that came from there, and what was found in it. What's stored stays, unless `stored`, and so does whatever they've begun or sent here since, once `ownNow` has made it theirs. */
async function takenOut(env: Env, account: string, stored: boolean): Promise<void> {
  const db = env.DB;
  for (const kind of ['booking', 'occasion', 'parcel', 'bill'] as const) { const [table, keys] = TABLES[kind]; await db.batch([db.prepare(`DELETE FROM ${table} WHERE account = ?1 AND ${kind === 'occasion' ? 'series' : keys[0]} IN (SELECT ${kind === 'occasion' ? "json_extract(raw, '$.series')" : 'ref'} FROM carried WHERE account = ?1 AND kind = ?2 AND state = 'here' AND here IS NOT NULL)`).bind(account, kind), db.prepare("UPDATE carried SET state = 'copied', here = NULL WHERE account = ?1 AND kind = ?2 AND state = 'here'").bind(account, kind)]); }
  for (;;) {
    const { results } = await db.prepare(`SELECT id, thread, state, body, raw FROM messages WHERE account = ?1 AND ${THEIRS} AND state <> 'sending' AND ${ASPUT} ORDER BY state = 'draft' LIMIT 200`).bind(account).all<{ id: string; thread: string; state: string; body: string | null; raw: number }>(); if (!results.length) break; const ids = JSON.stringify(results.map((m) => m.id)), some = `(SELECT id FROM messages WHERE account = ?1 AND id IN (SELECT value FROM json_each(?2)) AND ${ASPUT})`;
    // (a draft's stay until the note of it goes, by the names that has: someone may be saving it at this very moment)
    if (stored) { const files = await filesOf(db, account, results.map((m) => m.id)); await binned(env, results.filter((m) => m.state !== 'draft').flatMap((m) => [m.body, m.raw ? `a/${account}/raw/${m.id}` : null, ...files.get(m.id)!.map((f) => f.key)])); }
    await db.batch([db.prepare(`DELETE FROM words WHERE rowid IN (SELECT word FROM messages WHERE account = ?1 AND id IN ${some})`).bind(account, ids), db.prepare(`DELETE FROM files INDEXED BY files_message WHERE account = ?1 AND message IN ${some}`).bind(account, ids), db.prepare(`DELETE FROM messages WHERE account = ?1 AND id IN ${some}`).bind(account, ids), db.prepare(`UPDATE carried SET state = 'copied', here = NULL WHERE account = ?1 AND kind IN ('message', 'draft') AND 'g1_' || ref IN (SELECT value FROM json_each(?2)) AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.account = ?1 AND m.id = 'g1_' || carried.ref)`).bind(account, ids)]);
    const threads = [...new Set(results.map((m) => m.thread))]; for (let i = 0; i < threads.length; i += 40) await db.batch(threads.slice(i, i + 40).flatMap((t) => rethread(db, account, t)));
  }
  await db.prepare(`DELETE FROM threads WHERE account = ?1 AND id >= 'g1_' AND id < 'g1\`' AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.account = ?1 AND m.thread = threads.id)`).bind(account).run();
  await db.prepare("UPDATE carried SET state = 'copied', here = NULL WHERE account = ?1 AND kind = 'chase' AND state = 'here'").bind(account).run();
}
/** Makes theirs what they've gone on with, and takes out the rest, until there's nothing left of it. False: they're still saving one, so it's gone on with in a minute. */
export async function allOut(env: Env, account: string, stored: boolean): Promise<boolean> {
  for (let i = 0; i < 5; i++) { await ownNow(env, account); await takenOut(env, account, stored); if (!(await begun(env, account)).some((d) => d.state === 'draft' || d.state === 'failed')) return true; } return false;
}
/** One last look and copy, so that the counts are of now; then all of it is put in, but for what's set aside: that's tried again now and then, and put in as what comes the old way is. */
export async function switchOver(env: Env, c0: Crossed, o: Older, now: number): Promise<Crossed> {
  const r = room(); let c = c0;
  if (c.state === 'copying' || c.state === 'copied') {
    c = await slice(env, c, o, now, r, true); const left = await leftOf(env, c.account); if (c.state !== 'copied' || c.error || left.found || left.stuck > ASIDE || !matches(keptOf(c))) return c;
    const going = (await env.DB.prepare("SELECT count(*) AS n FROM messages WHERE account = ?1 AND state = 'sending' AND mailbox = 'gen1'").bind(c.account).first<number>('n')) ?? 0; if (going) return kept(env, c, { error: `${many(going, 'One message is', 'messages are')} still being sent by the older InFlite. Try again in a minute.` });
    c = await kept(env, c, { state: 'switching', error: null, told: 0, switched: null, direct: null, old: null, quiet: null, spare: 0, asked: null }, ['copied']);
  }
  return c.state === 'switching' ? finished(env, c, now, r) : c;
}
/** Nothing's left to be read there, and every count is the same on both sides. */
export const matches = (k: Kept) => k.counts.length > 1 && !k.pending && k.counts.every((x) => x.there === x.here);
/** Goes on with a switch that's been begun. */
export async function finished(env: Env, c: Crossed, now: number, r = room()): Promise<Crossed> {
  if (!await putIn(env, c, now, r)) return c;
  if (!await whole(env, c.account)) { if (!await allOut(env, c.account, false)) return c; return kept(env, c, { state: 'copied', stamp: null, error: 'What was put in here didn’t match what was copied, so nothing was switched. Try again.' }, ['switching']); }
  const on = await kept(env, c, { state: 'on', switched: now, error: null }, ['switching']);
  // (if it can't be asked for just now, the clock asks again)
  await env.FOUND.send({ do: 'found', account: c.account, items: [], touched: [{ space: c.account, kind: 'mail' }] }).catch((e) => broke('tell', e)); await follow(env, on, 'on', now).catch((e) => broke('follow', e)); return on;
}

/* ---- what still comes the old way ---- */
/** How long the older one is still asked after nothing has come by it, and how often then. */
const QUIET = 30 * DAY, WEEK = 7 * DAY;
export const over30 = (c: Crossed, now: number) => c.direct !== null && now > Math.max(c.direct, c.old ?? 0, c.switched ?? 0) + QUIET;
/** Whether it's time to look there again. */
export const due = (c: Crossed, now: number) => now - c.looked >= (over30(c, now) ? DAY : c.direct === null || now - (c.switched ?? 0) < HOUR ? MIN : 5 * MIN) - 5000;
export async function behind(env: Env, c0: Crossed, o: Older, now: number): Promise<void> {
  let c = c0; const r = room(), done = over30(c, now);
  if (c.direct === null && now - Math.max(c.switched ?? now, c.asked ?? 0) >= WEEK) { await env.FOUND.send({ do: 'found', account: c.account, items: [], tell: [{ account: c.account, title: 'New mail still arrives at the older InFlite', body: 'Move the rule in Cloudflare to have it come straight here', url: '/settings/moved', tag: 'mail:rule', kind: 'account' }] }); c = await kept(env, c, { asked: now }); }
  const { stamp, known } = await stampOf(o); if (!known) { if (c.error !== OTHER) await kept(env, c, { error: OTHER }); return; } if (c.error) c = await kept(env, c, { error: null });
  // (once an hour it's looked at without asking, as the older one can keep a message and fail to say so)
  if (stamp !== c.stamp || now - (keptOf(c).full ?? 0) >= HOUR) {
    if (c.direct === null) { const at = await env.DB.prepare("SELECT min(at) AS at FROM messages WHERE account = ?1 AND state = 'received' AND mailbox = 'inflite' AND uid IS NULL AND at >= ?2 AND came LIKE '%@' || ?3").bind(c.account, c.switched, homeOf(env)).first<number>('at'); if (at) { c = await kept(env, c, { direct: at }); await opened(env).catch((e) => broke('opened', e)); } }
    await look(env, c, o, now); c = await kept(env, c, { stamp, counted: { full: now } });
  }
  await copyAll(env, c, o, now, r); const got = await takenIn(env, c, o, now, r); if (!got.fresh) return;
  // (what was found in one is written there a moment after it, and nothing says so: the next look is a whole one)
  c = await kept(env, c, { old: now, stamp: null });
  if (done) await env.FOUND.send({ do: 'found', account: c.account, items: [], tell: [{ account: c.account, title: 'New mail has arrived at the older InFlite again', body: 'It’s here too. If you didn’t mean it to, look at the rule in Cloudflare', url: '/settings/moved', tag: 'mail:rule', kind: 'account' }] });
}
/** Puts in what's been copied since the switch: what's new, and what's changed there if nobody has touched it here. How many messages were new. */
export async function takenIn(env: Env, c: Crossed, o: Older, now: number, r: Room): Promise<{ fresh: number }> {
  const { account } = c, db = env.DB; let fresh = 0, moved = false; if (!await settled(env, account, r)) return { fresh }; const touched = new Set<string>();
  for (let from = ''; ;) {
    const some = await waiting(env, account, 'message', 50, from); if (!some.length) break; from = some.at(-1)!.ref; const all = some.map((w) => ({ ref: w.ref, m: parsed<Copied>(w.raw, null!) })).sort((a, b) => a.m.row.at - b.m.row.at);
    for (const { ref, m } of all) { if (m.as) await same(db, account, ref, m.as).run(); else if (!m.was) { await arrived(env, c, ref, m, now); fresh++; } else touched.add(m.place.t); } if (over(r)) break;
  }
  for (const t of touched) { await changed(env, account, o, t, now); moved = true; } if (moved) await env.FOUND.send({ do: 'found', account, items: [], touched: [{ space: account, kind: 'mail' }] }).catch((e) => broke('tell', e));
  await drafts(env, account, now, r); if ((await found(env, account, r)).any && c.told) await publish(env, account, now); return { fresh };
}
/** Those in these conversations that nobody has touched since they were put in. */
const untouched = async (db: D1Database, account: string, refs: string[]) => (await db.prepare(`SELECT c.ref, c.here = (${MARK}) AS same, m.thread FROM carried c JOIN messages m ON m.account = ?1 AND m.id = 'g1_' || c.ref JOIN threads t ON t.account = ?1 AND t.id = m.thread WHERE c.account = ?1 AND c.kind = 'message' AND c.ref IN (SELECT value FROM json_each(?2))`).bind(account, JSON.stringify(refs)).all<{ ref: string; same: number | null; thread: string }>()).results;
/** One that has come the old way: put where one that comes straight here would be. */
async function arrived(env: Env, c: Crossed, ref: string, m: Copied, now: number): Promise<void> {
  const { account } = c, db = env.DB, { row, place } = m, box = place.folder === 'trash' ? 'bin' : place.folder === 'archive' ? 'archive' : row.state === 'sent' ? 'sent' : 'inbox', own = await ownOf(env, account), mine = own.some((x) => x.address === row.from_address);
  const unwanted = box === 'inbox' && !mine && !!(await db.prepare('SELECT 1 FROM unwanted WHERE account = ?1 AND address = ?2').bind(account, row.from_address).first()), at = async (id: string) => db.prepare('SELECT box FROM threads WHERE account = ?1 AND id = ?2').bind(account, id).first<string>('box');
  let thread = here(ref); if (box !== 'bin' && !unwanted) { thread = await conversation(db, account, { reply: row.reply, refs: row.refs?.split(' ') ?? [], from: { name: '', address: row.from_address }, subject: row.subject }) ?? here(place.t); const is = await at(thread); if (is === 'bin' || is === 'spam') thread = here(ref); } if (thread === here(ref) && await at(thread)) thread = here(`${ref}_new`);
  const inThread = (await db.prepare(`SELECT substr(id, 4) AS ref FROM messages WHERE account = ?1 AND thread = ?2 AND ${THEIRS}`).bind(account, thread).all<{ ref: string }>()).results.map((x) => x.ref), as = (await untouched(db, account, inThread)).filter((x) => x.same).map((x) => x.ref), came = box === 'inbox' && !unwanted;
  await together(db, [...await put(env, account, ref, m, thread, now),
    // (as one that comes straight here does: it brings its conversation back, and answers whatever was waiting)
    db.prepare(`INSERT INTO threads (account, id, box, at, later, binned, flag) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT (account, id) DO UPDATE SET later = CASE WHEN ?8 AND ?4 >= threads.at THEN NULL ELSE threads.later END, woke = CASE WHEN ?8 AND ?4 >= threads.at THEN NULL ELSE threads.woke END, flag = coalesce(threads.flag, ?7),
      box = CASE WHEN ?8 AND (threads.box = 'sent' OR (threads.box = 'archive' AND ?4 >= threads.at)) THEN 'inbox' ELSE threads.box END${mine || row.bulk ? '' : ', chase = CASE WHEN ?8 THEN NULL ELSE threads.chase END, chasing = CASE WHEN ?8 AND threads.chase IS NOT NULL THEN NULL ELSE threads.chasing END'}`).bind(account, thread, unwanted ? 'spam' : box, row.at, came ? place.later : null, box === 'bin' ? place.binned ?? now : null, place.star ? place.at : null, Number(came)),
    ...rethread(db, account, thread), isHere(db, account, 'message', ref), marked(db, account, [...as, ref])]);
  const notify = own.find((x) => x.address === row.came)?.notify ?? 'people', worth = notify === 'all' || (notify === 'people' && !(row.news ?? row.bulk));
  // (until the older one was made quiet it told of this itself; when a message reached it is the word of its storage, not of whoever wrote it)
  const tell: Tell[] = came && row.unread && !mine && worth && !place.later && c.quiet !== null && m.came !== null && m.came > c.quiet && m.came > now - DAY ? [{ account, title: row.from_name || row.from_address || 'New mail', body: subjectOf(row.subject).slice(0, 200), url: `/people/mail/${thread}`, tag: thread, kind: 'mail' }] : [];
  await env.FOUND.send({ do: 'found', account, items: [], ...came ? { received: [thread] } : {}, touched: [{ space: account, kind: 'mail' }], ...tell.length ? { tell } : {} }).catch((e) => broke('tell', e));
}
/** What's been done there since, to a conversation that's here: done here too, but only if everything in it is just as it was put. */
async function changed(env: Env, account: string, o: Older, t: string, now: number): Promise<void> {
  const db = env.DB, ids = (await o.db.prepare('SELECT id FROM messages WHERE coalesce(thread_id, id) = ?1 LIMIT 2000').bind(t).all<{ id: string }>()).results.map((x) => x.id), rows = (await db.prepare("SELECT ref, raw, here, state FROM carried WHERE account = ?1 AND kind = 'message' AND ref IN (SELECT value FROM json_each(?2))").bind(account, JSON.stringify(ids)).all<Row & { state: string }>()).results.map((w) => ({ ...w, m: parsed<Copied>(w.raw, null!) })).filter((w) => w.m?.place && !w.m.as && (w.state === 'here' || w.m.was));
  const now1 = await untouched(db, account, rows.map((w) => w.ref)), at = new Map(now1.map((x) => [x.ref, x])), threads = [...new Set(now1.map((x) => x.thread))], ops: D1PreparedStatement[] = [];
  const others = threads.length ? await db.prepare(`SELECT 1 FROM messages WHERE account = ?1 AND thread IN (SELECT value FROM json_each(?2)) AND state <> 'draft' AND id NOT IN (SELECT 'g1_' || value FROM json_each(?3)) LIMIT 1`).bind(account, JSON.stringify(threads), JSON.stringify(rows.map((w) => w.ref))).first() : null;
  const known = rows.filter((w) => at.has(w.ref)), take = !others && known.length > 0 && now1.every((x) => x.same) && rows.some((w) => w.state === 'copied' && w.m.was && JSON.stringify(w.m.was.place) !== JSON.stringify(w.m.place));
  for (const w of rows) if (w.state === 'copied' && w.m.was && w.m.row.news !== w.m.was.news) ops.push(db.prepare('UPDATE messages SET news = ?3 WHERE account = ?1 AND id = ?2 AND news IS ?4').bind(account, here(w.ref), w.m.row.news, w.m.was.news));
  if (take) {
    // (put off until a time that's passed by now: it has come back already, and was told of)
    const place = (p: Place): Place => p.later !== null && p.later <= now ? { ...p, later: null, woke: p.later } : p, made1 = conversationsOf(t, known.map((w) => ({ id: w.ref, place: place(w.m.place) }))), used = new Set<string>();
    for (const x of made1) {
      const was = threads.includes(x.id) ? x.id : at.get(x.of[0]!)!.thread, id = used.has(was) || (x.box === 'bin' && made1.length > 1 && made1[0]!.of.some((y) => at.get(y)!.thread === was)) ? used.has(x.id) || threads.includes(x.id) ? here(`${x.of[0]}_bin`) : x.id : was; used.add(id);
      for (const y of x.of) { const m = known.find((w) => w.ref === y)!.m; ops.push(db.prepare('UPDATE messages SET unread = ?3, thread = ?4 WHERE account = ?1 AND id = ?2').bind(account, here(y), m.row.state === 'received' ? m.place.unread : 0, id)); if (at.get(y)!.thread !== id) ops.push(db.prepare('UPDATE words SET thread = ?3 WHERE rowid = (SELECT word FROM messages WHERE account = ?1 AND id = ?2)').bind(account, here(y), id)); }
      ops.push(made(db, account, { ...x, id }), db.prepare('UPDATE threads SET box = ?3, later = ?4, woke = ?5, binned = ?6, flag = ?7 WHERE account = ?1 AND id = ?2').bind(account, id, x.box, x.later, x.woke, x.binned, x.flag), ...rethread(db, account, id));
    }
    for (const x of threads) if (!used.has(x)) ops.push(...rethread(db, account, x));
  }
  for (const w of rows) if (w.state === 'copied') ops.push(db.prepare("UPDATE carried SET state = 'here' WHERE account = ?1 AND kind = 'message' AND ref = ?2 AND state = 'copied'").bind(account, w.ref)); if (take) ops.push(marked(db, account, known.map((w) => w.ref)));
  if (ops.length) await db.batch(ops);
}
