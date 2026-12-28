// Everything mail holds about someone: written out for them, or gone for good.
import { Refused } from '@inflite/contract';
import { b64u, iso } from '@inflite/server';
import { siteOf } from '../reader/parcels.js';
import { nameHash, remembered, worksAt } from './names.ts';
import { filesOf, rethread } from './store.ts';
import { binned, bodyOf, broke, domainOf, keyOf, parsed, type Chip, type Env, type FileRow, type Row, type Who } from './env.ts';

const enc = new TextEncoder(), plain64 = (b: Uint8Array) => { const s = b64u(b).replaceAll('-', '+').replaceAll('_', '/'); return s + '='.repeat((4 - s.length % 4) % 4); };
/** All that's new since the first generation's mailbox could come here, whole. (`marks` and `carried` are only work to do: they aren't given out) */
const HOME = ['domains', 'home_addresses', 'manners', 'settings', 'senders', 'stops', 'marks', 'misread', 'paid', 'crossings', 'carried', 'allowed', 'former'];
/** How much is read from storage for one answer: one request can only ask for so many things. */
const READS = 3000, PAGE = 100;
const TABLES = { domains: 'domain, others, at', home_addresses: 'address, domain, at', manners: 'address, name, signature, sort, notify, main', settings: 'signature', senders: 'address, name, sort, pictures, used, last', stops: 'list, address, way, state, said, at', misread: 'sender, kind, ref, at', paid: 'payee, at, pence, kind, per, category', crossings: 'area, state, started, switched, direct, old', allowed: 'mail, at, off', former: 'address, at',
  mailboxes: 'id, address, name, state, mirror', unwanted: 'address, at', bookings: 'id, message, kind, title, sub, starts, ends, zone, place, ref, from_place, to_place, status', occasions: 'series, was, starts, ends, off, title', parcels: 'id, message, shop, carrier, stage, win_from, win_to, due, delivered, return_by, ref, number', bills: 'id, message, kind, payee, category, amount, due, per', asks: 'id, message, item, title, place, starts, ends, all_day, all_day_until, zone, times, off, made', guests: 'ask, address, name, answer, note, said, by' };

/** As JSON, written as it's read, so that however much there is only a little is ever held at once. */
export async function exported(env: Env, account: string, cursor: string | undefined, wait: (p: Promise<unknown>) => void): Promise<Response> {
  if (cursor && !/^[\w-]{1,100}$/.test(cursor)) throw new Refused('bad_request');
  const first = cursor ? null : await env.DB.batch([env.DB.prepare('SELECT address, at FROM addresses WHERE account = ?1').bind(account), ...Object.entries(TABLES).map(([t, cols]) => env.DB.prepare(`SELECT ${cols} FROM ${t} WHERE account = ?1`).bind(account))]);
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>(), w = writable.getWriter(), put = (s: string) => w.write(enc.encode(s));
  wait((async () => {
    try {
      await put('{'); if (first) { await put(`"addresses":${JSON.stringify(first[0]!.results)}`); for (const [i, t] of Object.keys(TABLES).entries()) await put(`,${JSON.stringify(t)}:${JSON.stringify(first[i + 1]!.results)}`); await put(','); }
      await put('"messages":['); let from = cursor ?? '', reads = 0, some = false, next: string | null = null;
      for (;;) {
        const { results } = await env.DB.prepare('SELECT m.*, t.box, t.flag, t.chase AS waits FROM messages m LEFT JOIN threads t ON t.account = m.account AND t.id = m.thread WHERE m.account = ?1 AND m.id > ?2 ORDER BY m.id LIMIT ?3').bind(account, from, PAGE).all<Out>(), files = await filesOf(env.DB, account, results.map((m) => m.id));
        for (const m of results) { await put(some ? ',' : ''); await one(env, m, files.get(m.id)!, put); some = true; from = m.id; reads += 2 + files.get(m.id)!.length; if (reads >= READS) break; }
        if (reads >= READS) { next = from; break; } if (results.length < PAGE) break;
      }
      await put(`],"next":${JSON.stringify(next)}}`); await w.close();
    } catch (e) { broke('export', e); await w.abort(e).catch(() => {}); }
  })());
  return new Response(readable, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}
type Out = Row & { box: string | null; flag: number | null; waits: number | null };
async function one(env: Env, m: Out, files: FileRow[], put: (s: string) => Promise<void>) {
  const b = await bodyOf(env, m), people = (s: string) => parsed<Who[]>(s, []);
  await put(JSON.stringify({ id: m.id, thread: m.thread, box: m.state === 'draft' ? 'drafts' : m.box, state: m.state, mailbox: m.mailbox, at: iso(m.at), from: { name: m.from_name, address: m.from_address }, to: people(m.to_json), cc: people(m.cc_json), bcc: people(m.bcc_json), subject: m.subject, unread: !!m.unread, ...(m.came ? { came: [m.came, ...parsed<string[]>(m.also, [])] } : {}), ...(m.flag ? { flagged: iso(m.flag) } : {}), ...(m.waits ? { waits: iso(m.waits) } : {}), found: parsed<Chip[]>(m.found, []), text: b.written?.text ?? b.text, html: b.written ? b.written.html ?? null : b.html || null }).slice(0, -1));
  // (as it came, it has its files in it already)
  const raw = m.raw ? await env.MAIL.get(keyOf.raw(m.account, m.id)) : null; await put(',"files":[');
  for (const [i, f] of files.entries()) { await put(`${i ? ',' : ''}${JSON.stringify({ name: f.name, type: f.mime, size: f.size }).slice(0, -1)}`); if (!raw) await contents(await env.MAIL.get(f.key), put); await put('}'); }
  await put(']'); if (raw) { await put(',"original":'); await contents(raw, put, false); } await put('}');
}
/** Bytes as base64, a piece at a time. */
async function contents(o: R2ObjectBody | null, put: (s: string) => Promise<void>, named = true) {
  if (!o) { if (!named) await put('null'); return; } await put(named ? ',"content":"' : '"'); let left = new Uint8Array(); const read = o.body.getReader();
  for (;;) { const { done, value } = await read.read(); if (done) break; const all = new Uint8Array(left.length + value.length); all.set(left); all.set(value, left.length); const n = all.length - all.length % 3; if (n) await put(plain64(all.subarray(0, n))); left = all.slice(n); }
  await put(`${plain64(left)}"`);
}

/** Messages and all that's theirs, a few hundred at a time until none are left. */
export async function dropped(env: Env, account: string, where: string, ...v: string[]) {
  const db = env.DB; for (;;) {
    const { results } = await db.prepare(`SELECT id, thread, body, raw, came, also, from_address, people FROM messages WHERE account = ?1 AND ${where} LIMIT 200`).bind(account, ...v).all<Pick<Row, 'id' | 'thread' | 'body' | 'raw' | 'came' | 'also' | 'from_address' | 'people'>>(); if (!results.length) return;
    const files = await filesOf(db, account, results.map((m) => m.id)), ids = JSON.stringify(results.map((m) => m.id)), those = '(SELECT value FROM json_each(?2))';
    // (what's stored goes first: stopped halfway, the rows are still here to say what's left)
    await binned(env, results.flatMap((m) => [m.body, m.raw ? keyOf.raw(account, m.id) : null, ...files.get(m.id)!.map((f) => f.key)]));
    await db.batch([...await remembered(env, account, results), db.prepare(`DELETE FROM words WHERE rowid IN (SELECT word FROM messages WHERE account = ?1 AND id IN ${those})`).bind(account, ids), db.prepare(`DELETE FROM files WHERE account = ?1 AND message IN ${those}`).bind(account, ids), db.prepare(`DELETE FROM messages WHERE account = ?1 AND id IN ${those}`).bind(account, ids)]);
    const threads = [...new Set(results.map((m) => m.thread))]; for (let i = 0; i < threads.length; i += 40) await db.batch(threads.slice(i, i + 40).flatMap((t) => rethread(db, account, t)));
  }
}
/** What was found in messages that have gone goes too. */
const orphans = (db: D1Database, account: string, ids?: string) => ['bookings', 'occasions', 'parcels', 'bills'].map((t) => ids ? db.prepare(`DELETE FROM ${t} WHERE account = ?1 AND message IN (SELECT id FROM messages WHERE account = ?1 AND mailbox = ?2)`).bind(account, ids) : db.prepare(`DELETE FROM ${t} WHERE account = ?1`).bind(account));
/** Which of theirs an address is once a mailbox (?2) has gone: 'inflite', the id of another they've connected, or null when it's no longer theirs. A domain counts, but not for what the first generation has read in for itself: it shows that. */
const boxOf = (x: string, id: string) => `coalesce((SELECT 'inflite' FROM addresses WHERE account = ?1 AND address = ${x}), (SELECT 'inflite' FROM home_addresses WHERE account = ?1 AND address = ${x}), (SELECT id FROM mailboxes WHERE account = ?1 AND address = ${x} AND id <> ?2 ORDER BY at, id LIMIT 1),
  (SELECT 'inflite' FROM domains WHERE account = ?1 AND ${x} LIKE '%@' || domain AND NOT EXISTS (SELECT 1 FROM carried WHERE account = ?1 AND kind = 'returned' AND ref = ${id} AND state = 'read back')))`;
/** What came by a mailbox and to another of their addresses too is that one's from now on, with its files, its conversation and what was found in it. */
const rehomed = (db: D1Database, account: string, mailbox: string) => { const all = "(SELECT -1 AS n, m.came AS a UNION ALL SELECT key, value FROM json_each(coalesce(m.also, '[]')))"; return db.prepare(`WITH named AS (SELECT m.id, m.came AS a, -1 AS n FROM messages m WHERE m.account = ?1 AND m.mailbox = ?2 AND m.state = 'received' AND m.came IS NOT NULL UNION ALL SELECT m.id, j.value, j.key FROM messages m, json_each(m.also) j WHERE m.account = ?1 AND m.mailbox = ?2 AND m.state = 'received'),
  to_be AS (SELECT id, a, box, min(n) FROM (SELECT id, a, n, ${boxOf('named.a', 'named.id')} AS box FROM named) WHERE box IS NOT NULL GROUP BY id)
  UPDATE messages AS m SET mailbox = t.box, uid = NULL, came = t.a, also = (SELECT CASE WHEN count(*) THEN json_group_array(a) END FROM (SELECT o.a FROM ${all} o WHERE o.a <> t.a AND (o.a NOT IN (SELECT address FROM mailboxes WHERE account = ?1 AND id = ?2) OR ${boxOf('o.a', 'm.id')} IS NOT NULL) ORDER BY o.n)) FROM to_be t WHERE m.account = ?1 AND m.id = t.id`).bind(account, mailbox); };
/** What a mailbox's bills came to, which goes with them unless one that stays came to the same on the same day. */
async function billsPaid(db: D1Database, account: string, mailbox: string): Promise<D1PreparedStatement> {
  const { results } = await db.prepare("SELECT sender, due, amount, kind, message IN (SELECT id FROM messages WHERE account = ?1 AND mailbox = ?2) AS goes FROM bills WHERE account = ?1").bind(account, mailbox).all<{ sender: string; due: number; amount: number; kind: string; goes: number }>();
  const keyed = (goes: number) => results.filter((b) => b.goes === goes && b.kind !== 'trial').map((b) => JSON.stringify([siteOf(b.sender), b.due, b.amount])), stay = new Set(keyed(0)), gone = [...new Set(keyed(1))].filter((k) => !stay.has(k));
  return db.prepare("DELETE FROM paid WHERE account = ?1 AND (payee, at, pence) IN (SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]'), json_extract(value, '$[2]') FROM json_each(?2))").bind(account, `[${gone.join()}]`);
}
/** A connected mailbox, and what came by it alone. What was being written stays, to be sent from another address. */
export async function unboxed(env: Env, account: string, mailbox: string): Promise<void> {
  const db = env.DB; if (mailbox === 'inflite' || mailbox === 'gen1') throw new Refused('not_found');
  // (how its address was treated goes too, unless that address is also theirs here)
  await rehomed(db, account, mailbox).run(); const paid = await billsPaid(db, account, mailbox);
  await db.batch([paid, db.prepare('DELETE FROM manners WHERE account = ?1 AND address IN (SELECT address FROM mailboxes WHERE account = ?1 AND id = ?2) AND address NOT IN (SELECT address FROM mailboxes WHERE account = ?1 AND id <> ?2 UNION SELECT address FROM addresses WHERE account = ?1 UNION SELECT address FROM home_addresses WHERE account = ?1)').bind(account, mailbox),
    db.prepare('DELETE FROM marks WHERE account = ?1 AND mailbox = ?2').bind(account, mailbox), db.prepare('DELETE FROM mailboxes WHERE account = ?1 AND id = ?2').bind(account, mailbox), ...orphans(db, account, mailbox), db.prepare("UPDATE messages SET state = 'failed', problem = 'That mailbox isn’t connected any more.', leaves = NULL WHERE account = ?1 AND mailbox = ?2 AND state = 'sending'").bind(account, mailbox), db.prepare("UPDATE messages SET mailbox = '', from_address = '' WHERE account = ?1 AND mailbox = ?2 AND state IN ('draft', 'failed')").bind(account, mailbox)]);
  await dropped(env, account, 'mailbox = ?2', mailbox);
  // (with no address left of any kind, nor is there a use for who wrote to them, or what they'd decided about those who did)
  await db.batch(['senders', 'unwanted', 'misread'].map((t) => db.prepare(`DELETE FROM ${t} WHERE account = ?1 AND NOT EXISTS (SELECT 1 FROM mailboxes WHERE account = ?1) AND NOT EXISTS (SELECT 1 FROM addresses WHERE account = ?1) AND NOT EXISTS (SELECT 1 FROM home_addresses WHERE account = ?1)`).bind(account)));
}
export async function removed(env: Env, account: string): Promise<void> {
  // (first, so that nothing more comes in while the rest goes. A name that's been somebody's is never anyone else's, and one that worked is nobody's to be written to by either)
  const db = env.DB, { results } = await db.prepare(`SELECT plain, ${worksAt('?2')} AS works FROM addresses WHERE account = ?1 UNION ALL SELECT plain, 0 FROM former WHERE account = ?1`).bind(account, domainOf(env)).all<{ plain: string; works: number }>(), over = await Promise.all(results.flatMap((r) => [r.plain, ...r.works ? [`${r.plain}@${domainOf(env)}`] : []]).map(nameHash));
  // (the owner's own names there go the same way, while it's still known whose the domain was)
  for (;;) {
    const names = (await db.prepare('SELECT plain FROM met WHERE EXISTS (SELECT 1 FROM domains WHERE account = ?1 AND domain = ?2) LIMIT 50').bind(account, domainOf(env)).all<{ plain: string }>()).results.map((r) => r.plain); if (!names.length) break;
    const hashes = await Promise.all(names.map(nameHash)); await db.batch([db.prepare('INSERT INTO retired (hash, at) SELECT value, ?2 FROM json_each(?1) WHERE true ON CONFLICT DO NOTHING').bind(JSON.stringify(hashes), Date.now()), db.prepare('DELETE FROM met WHERE plain IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(names))]);
  }
  await db.batch([...over.map((h) => db.prepare('INSERT INTO retired (hash, at) VALUES (?1, ?2) ON CONFLICT DO NOTHING').bind(h, Date.now())), ...['addresses', 'home_addresses', 'domains'].map((t) => db.prepare(`DELETE FROM ${t} WHERE account = ?1`).bind(account)), db.prepare('DELETE FROM mailboxes WHERE account = ?1').bind(account)]);
  await dropped(env, account, '1 = 1');
  for (;;) { const l = await env.MAIL.list({ prefix: keyOf.all(account), limit: 1000 }); await binned(env, l.objects.map((o) => o.key)); if (!l.truncated) break; }
  await db.batch([...orphans(db, account), ...['threads', 'older_bin', 'files', 'unwanted', 'told', 'accounts', 'once', 'asks', 'guests', 'copies', ...HOME].map((t) => db.prepare(`DELETE FROM ${t} WHERE account = ?1`).bind(account))]);
}
