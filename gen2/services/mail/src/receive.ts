// Mail coming in: to an InFlite address from Cloudflare's Email Routing, or from a mailbox someone's connected.
// Nothing that comes is lost. An original is kept before it's read, and one that can't be read is still there to open.
import type { FoundJob, Actor } from '@inflite/contract';
import { hashText, newId, together } from '@inflite/server';
import { flat } from './mime.ts';
import { publish, spot } from './found.ts';
import { inWords } from './plainer.ts';
import { read, type Kept, type Letter } from './read.ts';
import { owned, rethread, subjectOf, timeIn } from './store.ts';
import { DAY, MB, MIN, binned, broke, bytesOf, domainOf, keyOf, lower, type Body, type Env, type State, type Who, works } from './env.ts';

export type Tell = NonNullable<FoundJob['tell']>[number];
const BIG = 25 * MB;
export const TOO_BIG = 'InFlite takes messages of up to 25 MB.';
const WORDS = 60_000, UNREADABLE = '(A message InFlite couldn’t read)';

/** Who mail works for: enough to read a time in a message when they aren't there. */
export async function known(env: Env, a: Actor): Promise<string> {
  const had = await env.DB.prepare('SELECT name, zone FROM accounts WHERE account = ?1').bind(a.account).first<{ name: string; zone: string }>();
  if (had?.name !== a.name || had.zone !== a.zone) await env.DB.prepare('INSERT INTO accounts (account, name, zone) VALUES (?1, ?2, ?3) ON CONFLICT (account) DO UPDATE SET name = ?2, zone = ?3').bind(a.account, a.name, a.zone).run();
  return a.zone;
}
export const peopleIn = (...all: Who[][]) => ` ${[...new Set(all.flat().map((p) => lower(p.address)).filter(Boolean))].join(' ').slice(0, 20_000)} `;
const word = () => Date.now() * 4096 + (crypto.getRandomValues(new Uint16Array(1))[0]! & 4095);
/** A message's words, for searching, in place of any it had. They're only kept if the message was. */
export function indexed(db: D1Database, m: { account: string; id: string; thread: string; people: Who[]; files: string[]; subject: string; text: string }): D1PreparedStatement[] {
  const row = word(), people = [...m.people.map((p) => `${p.name} ${p.address}`), ...m.files].join(' ').slice(0, 20_000);
  return [
    db.prepare('DELETE FROM words WHERE rowid = (SELECT word FROM messages WHERE account = ?1 AND id = ?2)').bind(m.account, m.id),
    db.prepare('UPDATE messages SET word = ?3 WHERE account = ?1 AND id = ?2').bind(m.account, m.id, row),
    db.prepare('INSERT INTO words (rowid, who, id, thread, people, subject, body) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE EXISTS (SELECT 1 FROM messages WHERE account = ?2 AND id = ?3 AND word = ?1)').bind(row, m.account, m.id, m.thread, people, m.subject, m.text.slice(0, WORDS)),
  ];
}

/** The conversation it belongs to: one with a message it answers, by someone who was part of it. An id alone isn't enough: anyone a message went to can pass that on. */
export async function conversation(db: D1Database, account: string, l: Pick<Letter, 'reply' | 'refs' | 'from' | 'subject'>): Promise<string | null> {
  const ids = [...new Set([l.reply, ...l.refs].filter((x): x is string => !!x))].slice(-60); if (!ids.length) return null;
  const { results } = await db.prepare(`SELECT m.thread, m.state, m.from_address, m.people, m.subject FROM messages m JOIN threads t ON t.account = m.account AND t.id = m.thread WHERE m.account = ?1 AND m.message_id IN (SELECT value FROM json_each(?2)) AND m.state <> 'draft' AND t.box NOT IN ('bin', 'spam') ORDER BY m.at DESC LIMIT 20`)
    .bind(account, JSON.stringify(ids)).all<{ thread: string; state: State; from_address: string; people: string; subject: string }>();
  const who = l.from.address, about = lower(subjectOf(l.subject)), named = !!l.subject.trim(), part = (m: { people: string }) => !!who && m.people.includes(` ${who} `), same = (m: { subject: string }) => named && lower(subjectOf(m.subject)) === about;
  const rank = (m: (typeof results)[number]) => who && m.from_address === who ? 4 : m.state !== 'received' && (part(m) || same(m)) ? 3 : part(m) ? 2 : same(m) ? 1 : 0;
  return results.map((m) => [rank(m), m.thread] as const).filter(([r]) => r).sort((a, b) => b[0] - a[0])[0]?.[1] ?? null;
}

export interface Arrival { account: string; id: string; raw: Uint8Array<ArrayBuffer>; mailbox: string; uid: string | null; seen: boolean; /** it was in that mailbox's Sent folder */ sent?: boolean; envelope: string; /** the server whose word on who sent it counts */ host: string | null; zone: string; now: number; /** tried before, and it stopped the run: not read again */ unread?: boolean }
export interface In { id: string; thread: string; fresh: boolean; tell: Tell | null }
/** Keeps one message. The same one again is the one already here. */
export async function arrive(env: Env, a: Arrival): Promise<In> {
  const { account, id, now } = a, db = env.DB; let l: Letter;
  try { if (a.unread) throw new Error('unread'); l = await read(env, a.raw, a); } catch (e) { broke('read', e); l = unreadable(a); }
  const mine = new Set((await owned(env, account)).map((o) => o.address)), own = mine.has(l.from.address), toMe = [...l.to, ...l.cc].some((p) => mine.has(p.address));
  // (a connected mailbox gives its Sent folder too. Only where it was says so, never who it says it's from)
  const state: State = a.sent && !toMe ? 'sent' : 'received';
  const unwanted = state === 'received' && !own && !!(await db.prepare('SELECT 1 FROM unwanted WHERE account = ?1 AND address = ?2').bind(account, l.from.address).first()), junk = state === 'received' && (l.proof.junk || unwanted);
  // (one that failed its sender's check may be a stranger's copy, sent first: it doesn't stand for the real one)
  const same = `account = ?1 AND message_id = ?2 AND from_address = ?3 AND subject = ?4 AND state ${state === 'sent' ? "<> 'draft'" : `= 'received'${l.proof.from === 'false' ? '' : ' AND doubt = 0'}`}`;
  const had = l.ownId ? await db.prepare(`SELECT id, thread FROM messages WHERE ${same} LIMIT 1`).bind(account, l.messageId, l.from.address, l.subject).first<{ id: string; thread: string }>() : null;
  if (had) return { ...had, fresh: false, tell: null };

  const thread = (junk ? null : await conversation(db, account, l)) ?? id, body = keyOf.body(account, id), files = l.files.map((f, pos) => ({ ...f, id: newId('fil'), pos })), keys = [keyOf.raw(account, id), body, ...files.map((f) => keyOf.file(account, f.id))];
  const text = l.text.slice(0, 2_000_000), shownFiles = files.filter((f) => !f.cid || !l.html.includes(f.cid)).length, unread = state === 'received' && !a.seen, time = state === 'received' && !l.bulk ? timeIn({ id, preview: l.preview }) : null;
  await Promise.all([env.MAIL.put(keys[0]!, a.raw, { httpMetadata: { contentType: 'message/rfc822' } }), env.MAIL.put(body, JSON.stringify({ text, html: l.html.slice(0, 5_000_000) } satisfies Body)), ...files.map((f) => env.MAIL.put(keyOf.file(account, f.id), f.bytes))]);
  const isIn = 'EXISTS (SELECT 1 FROM messages WHERE account = ?1 AND id = ?2)';
  try {
    await together(db, [
      db.prepare(`INSERT INTO messages (account, id, thread, mailbox, uid, state, message_id, reply, refs, from_name, from_address, to_json, cc_json, reply_to, people, subject, preview, at, unread, files, size, bulk, doubt, found, body, raw)
        SELECT ?1, ?5, ?6, ?7, ?8, ?9, ?2, ?10, ?11, ?12, ?3, ?13, ?14, ?15, ?16, ?4, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, 1 WHERE NOT (?26 AND EXISTS (SELECT 1 FROM messages WHERE ${same})) AND NOT EXISTS (SELECT 1 FROM threads WHERE account = ?1 AND id = ?6 AND box IN ('spam', 'bin')) ON CONFLICT DO NOTHING`)
        .bind(account, l.messageId, l.from.address, l.subject, id, thread, a.mailbox, a.uid, state, l.reply, l.refs.join(' ') || null, l.from.name, JSON.stringify(l.to), JSON.stringify(l.cc), l.replyTo, peopleIn([l.from], l.to, l.cc), l.preview, l.at, Number(unread), shownFiles, a.raw.length, Number(l.bulk), Number(l.proof.from === 'false'), time ? JSON.stringify([time]) : null, body, Number(l.ownId)),
      ...files.map((f) => db.prepare(`INSERT INTO files (account, id, message, name, mime, size, cid, pos, key, at) SELECT ?1, ?3, ?2, ?4, ?5, ?6, ?7, ?8, ?9, ?10 WHERE ${isIn}`).bind(account, id, f.id, f.name, f.mime, f.bytes.length, f.cid, f.pos, keyOf.file(account, f.id), now)),
      ...indexed(db, { account, id, thread, people: [l.from, ...l.to, ...l.cc], files: l.files.map((f) => f.name), subject: l.subject, text: wordsOf(l) }),
      // (something new brings its conversation back to the inbox, wherever it had been put. Something old, read in from a connected mailbox, doesn't)
      db.prepare(`INSERT INTO threads (account, id, box, at, binned) SELECT ?1, ?3, ?4, ?5, ?7 WHERE ${isIn} ON CONFLICT (account, id) DO UPDATE SET
        later = CASE WHEN ?6 AND ?5 >= threads.at THEN NULL ELSE later END, woke = CASE WHEN ?6 AND ?5 >= threads.at THEN NULL ELSE woke END, box = CASE WHEN ?6 AND (box = 'sent' OR (box = 'archive' AND ?5 >= threads.at)) THEN 'inbox' ELSE box END`)
        .bind(account, id, thread, state === 'sent' ? 'sent' : junk ? 'spam' : 'inbox', l.at, Number(state === 'received'), junk ? now : null),
      ...rethread(db, account, thread),
    ]);
  } catch (e) {
    // (the answer lost, though it was kept: then its files stay too)
    if (!(await db.prepare('SELECT 1 FROM messages WHERE account = ?1 AND id = ?2').bind(account, id).first().catch(() => true))) await binned(env, keys).catch(() => {}); throw e;
  }
  if (!(await db.prepare('SELECT 1 FROM messages WHERE account = ?1 AND id = ?2').bind(account, id).first())) {
    await binned(env, keys); const other = await db.prepare(`SELECT id, thread FROM messages WHERE (${same}) OR (account = ?1 AND mailbox = ?5 AND uid = ?6) LIMIT 1`).bind(account, l.messageId, l.from.address, l.subject, a.mailbox, a.uid).first<{ id: string; thread: string }>();
    // (its conversation was binned while this was being read: it starts one of its own, or it would go with the rest)
    if (!other) { if (thread !== id) return arrive(env, a); throw new Error('not kept'); } return { ...other, fresh: false, tell: null };
  }
  // (it's kept by now, so nothing after this may fail it)
  if (state === 'received' && !junk) try {
    const chips = await spot(env, { account, message: id, letter: l, zone: a.zone, now });
    if (chips.length) { await db.prepare('UPDATE messages SET found = ?3 WHERE account = ?1 AND id = ?2').bind(account, id, JSON.stringify([...chips, ...(time ? [time] : [])])).run(); await publish(env, account, now); }
  } catch (e) { broke('found', e); }
  const worth = unread && !junk && !l.bulk && !own && l.at > now - DAY;
  return { id, thread, fresh: true, tell: worth ? { account, title: l.from.name || l.from.address || 'New mail', body: subjectOf(l.subject).slice(0, 200), url: `/people/mail/${thread}`, tag: thread, kind: 'mail' } : null };
}
/** What a message says, to be searched: its plain words, then any its page has that they don't. */
function wordsOf(l: Letter): string {
  const said = new Set(l.text.split(/\s+/)), more = inWords(l.html).split(/\s+/).filter((w) => w && !said.has(w)); return [l.text, more.join(' ')].join('\n').trim() || l.preview;
}
const unreadable = (a: Arrival): Letter => ({
  from: { name: '', address: lower(flat(a.envelope, 320)) }, to: [], cc: [], replyTo: null, subject: UNREADABLE, messageId: `${a.id}@inflite.invalid`, ownId: false, reply: null, refs: [], at: a.now, text: 'The original is attached. Another mail app may be able to open it.', html: '', preview: 'The original is attached.',
  files: [{ name: 'message.eml', mime: 'message/rfc822', bytes: a.raw, cid: null, method: null } satisfies Kept], bulk: false, fromName: '', proof: { from: 'unknown', junk: false },
});

/* ---- InFlite addresses ---- */
/** Letters and digits alone: dots and dashes don't make another name, and what comes after a plus is for the person to use. */
export const plainOf = (local: string) => lower(local).replace(/\+.*$/, '').replace(/[._-]/g, '');
export async function whose(env: Env, address: string): Promise<string | null> {
  const m = /^(.+)@([^@]+)$/.exec(lower(address).replace(/^<|>$/g, '')); if (!m || m[2] !== domainOf(env)) return null;
  const plain = plainOf(m[1]!), a = plain ? await env.DB.prepare('SELECT address, account FROM addresses WHERE plain = ?1').bind(plain).first<{ address: string; account: string }>() : null;
  // (the same name at another domain isn't the same address)
  return a && works(env, a.address) ? a.account : null;
}
export const nameHash = (plain: string) => hashText(`inflite mail address\n${plain}`);

/** What Cloudflare hands over. `email()`'s message, as far as it's used. */
export interface Incoming { from: string; to: string; raw: ReadableStream<Uint8Array>; rawSize: number; setReject(why: string): void }
export async function incoming(env: Env, m: Incoming, now: number): Promise<void> {
  const turn = async (why: string) => { await m.raw.cancel().catch(() => {}); m.setReject(why); };
  if (m.rawSize > BIG) return turn(TOO_BIG);
  // (the database not answering isn't the sender's fault: failing here has their server try again)
  const account = await whose(env, m.to); if (!account) return turn('This address doesn’t exist.');
  const raw = await bytesOf(m.raw, BIG); if (!raw) return m.setReject(TOO_BIG);
  const id = newId('msg'); await env.MAIL.put(`in/${id}.eml`, raw, { customMetadata: note({ account, from: m.from, tries: 0 }) });
  // (it's safe now: whatever goes wrong from here, the timer reads it in)
  try { await take(env, id, raw, { account, from: m.from, tries: 0 }, now); } catch (e) { broke('incoming', e); }
}
interface Note { account: string; from: string; tries: number }
const note = (n: Note) => ({ account: n.account, from: encodeURIComponent(flat(n.from, 320)), tries: String(n.tries) });
async function take(env: Env, id: string, raw: Uint8Array<ArrayBuffer>, n: Note, now: number) {
  const zone = await env.DB.prepare('SELECT a.zone FROM addresses d LEFT JOIN accounts a ON a.account = d.account WHERE d.account = ?1').bind(n.account).first<{ zone: string | null }>();
  // (gone, or already in: a run that kept it and was stopped before it could say so)
  if (zone && !(await env.DB.prepare('SELECT 1 FROM messages WHERE account = ?1 AND id = ?2').bind(n.account, id).first())) {
    const got = await arrive(env, { account: n.account, id, raw, mailbox: 'inflite', uid: null, seen: false, envelope: n.from, host: 'cloudflare', zone: zone.zone ?? 'Europe/London', now, unread: n.tries >= 2 });
    if (got.fresh) await env.FOUND.send({ do: 'found', account: n.account, items: [], received: [got.thread], touched: [{ space: n.account, kind: 'mail' }], ...(got.tell ? { tell: [got.tell] } : {}) }).catch((e) => broke('tell', e));
  }
  await env.MAIL.delete(`in/${id}.eml`);
}
/** Mail that was kept but not read in: the run stopped, or the database wasn't there. */
export async function waiting(env: Env, now: number): Promise<void> {
  const { objects } = await env.MAIL.list({ prefix: 'in/', limit: 25, include: ['customMetadata'] });
  for (const o of objects) try {
    if (+o.uploaded > now - 5 * MIN) continue; const id = o.key.slice(3, -4), m = o.customMetadata, got = m?.account ? await env.MAIL.get(o.key) : null; if (!m?.account || !got) { await env.MAIL.delete(o.key); continue; }
    const raw = new Uint8Array(await got.arrayBuffer()), n: Note = { account: m.account, from: decodeURIComponent(m.from ?? ''), tries: Number(m.tries) || 0 };
    if (n.tries < 3) await env.MAIL.put(o.key, raw, { customMetadata: note({ ...n, tries: n.tries + 1 }) });
    await take(env, id, raw, { ...n, tries: n.tries }, now);
  } catch (e) { broke('waiting', e); }
}
