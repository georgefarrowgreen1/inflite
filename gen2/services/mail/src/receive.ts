// Mail coming in: to an InFlite address from Cloudflare's Email Routing, or from a mailbox someone's connected.
// Nothing that comes is lost. An original is kept before it's read, and one that can't be read is still there to open.
import type { FoundJob, Actor } from '@inflite/contract';
import { replied } from './asks.ts';
import { newId, together } from '@inflite/server';
import { whatIs, type What } from './files.ts';
import { isNew, regard } from './guard.ts';
import { flat } from './mime.ts';
import { publish, spot } from './found.ts';
import { inWords } from './plainer.ts';
import { proof, read, type Kept, type Letter } from './read.ts';
import { ownOf, type Held } from './addresses.ts';
import { hasMail, isOn, opened } from './allowed.ts';
import { heard } from './chase.ts';
import { KEPT, nameHash, plainOf, worksAt } from './names.ts';
import { placed } from './senders.ts';
import { headers as headersOf, stopIn } from './stop.ts';
import { rethread, subjectOf, timeIn } from './store.ts';
import { DAY, MB, MIN, binned, broke, bytesOf, domainOf, keyOf, lower, parsed, type Body, type Env, type State, type Who } from './env.ts';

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
// (each after the last, as many come in the same moment and no two may share one)
let last = 0; const word = () => last = Math.max(last + 1, Date.now() * 4096 + (crypto.getRandomValues(new Uint16Array(1))[0]! & 4095));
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
  const { results } = await db.prepare(`SELECT m.thread, m.state, m.from_address, m.people, m.subject FROM messages m JOIN threads t ON t.account = m.account AND t.id = m.thread WHERE m.account = ?1 AND (m.message_id IN (SELECT value FROM json_each(?2)) OR m.id IN (SELECT message FROM copies WHERE account = ?1 AND message_id IN (SELECT value FROM json_each(?2)))) AND m.state <> 'draft' AND t.box NOT IN ('bin', 'spam') ORDER BY m.at DESC LIMIT 20`)
    .bind(account, JSON.stringify(ids)).all<{ thread: string; state: State; from_address: string; people: string; subject: string }>();
  const who = l.from.address, about = lower(subjectOf(l.subject)), named = !!l.subject.trim(), part = (m: { people: string }) => !!who && m.people.includes(` ${who} `), same = (m: { subject: string }) => named && lower(subjectOf(m.subject)) === about;
  const rank = (m: (typeof results)[number]) => who && m.from_address === who ? 4 : m.state !== 'received' && (part(m) || same(m)) ? 3 : part(m) ? 2 : same(m) ? 1 : 0;
  return results.map((m) => [rank(m), m.thread] as const).filter(([r]) => r).sort((a, b) => b[0] - a[0])[0]?.[1] ?? null;
}

export interface Arrival { account: string; id: string; raw: Uint8Array<ArrayBuffer>; mailbox: string; uid: string | null; seen: boolean; /** it was in that mailbox's Sent folder */ sent?: boolean; /** which of their addresses it came to; left out, its mailbox's own */ came?: string | null; envelope: string; /** the server whose word on who sent it counts */ host: string | null; zone: string; now: number; /** tried before, and it stopped the run: not read again */ unread?: boolean }
export interface In { id: string; thread: string; fresh: boolean; tell: Tell | null }
/** Keeps one message. The same one again is the one already here. */
export async function arrive(env: Env, a: Arrival): Promise<In> {
  const { account, id, now } = a, db = env.DB; let l: Letter;
  try { if (a.unread) throw new Error('unread'); l = await read(env, a.raw, a); } catch (e) { broke('read', e); l = unreadable(a); }
  const all = await ownOf(env, account), mine = new Set(all.map((o) => o.address)), own = mine.has(l.from.address), toMe = [...l.to, ...l.cc].some((p) => mine.has(p.address));
  // (a connected mailbox gives its Sent folder too. Only where it was says so, never who it says it's from)
  const state: State = a.sent && !toMe ? 'sent' : 'received';
  const unwanted = state === 'received' && !own && !!(await db.prepare('SELECT 1 FROM unwanted WHERE account = ?1 AND address = ?2').bind(account, l.from.address).first()), turned = state === 'received' && (l.proof.junk || unwanted), whats = l.files.map((f): What => { try { return state === 'received' ? whatIs(f.name, f.bytes) : ''; } catch (e) { broke('file', e); return ''; } }),
    // (what they've had somewhere else already, or for days, they've made up their own mind about)
    told = state === 'received' && !own && !turned && !a.seen && l.at > now - 2 * DAY ? await regard(env, { account, id }, l, whats).catch((e) => { broke('guard', e); return null; }) : null, junk = turned || !!told?.out, wary = told?.wary ?? null, shady = !!wary && wary.is !== 'namesake', came = state === 'received' ? a.came || all.find((o) => o.mailbox === a.mailbox && !o.home)?.address || null : null;
  // (one that failed its sender's check may be a stranger's copy, sent first: it doesn't stand for the real one)
  const same = `account = ?1 AND message_id = ?2 AND from_address = ?3 AND subject = ?4 AND state ${state === 'sent' ? "<> 'draft'" : `= 'received'${l.proof.from === 'false' ? '' : ' AND doubt = 0'}`}`;
  const had = l.ownId ? await db.prepare(`SELECT id, thread FROM messages WHERE ${same} LIMIT 1`).bind(account, l.messageId, l.from.address, l.subject).first<{ id: string; thread: string }>() : null;
  if (had) return again(env, a, l, had, came, all);

  const thread = (junk ? null : await conversation(db, account, l)) ?? id, body = keyOf.body(account, id), files = l.files.map((f, pos) => ({ ...f, id: newId('fil'), pos })), keys = [keyOf.raw(account, id), body, ...files.map((f) => keyOf.file(account, f.id))];
  const text = l.text.slice(0, 2_000_000), shownFiles = files.filter((f) => !f.cid || !l.html.includes(f.cid)).length, unread = state === 'received' && !a.seen, time = state === 'received' && !l.bulk ? timeIn({ id, preview: l.preview }) : null;
  await Promise.all([env.MAIL.put(keys[0]!, a.raw, { httpMetadata: { contentType: 'message/rfc822' } }), env.MAIL.put(body, JSON.stringify({ text, html: l.html.slice(0, 5_000_000) } satisfies Body)), ...files.map((f) => env.MAIL.put(keyOf.file(account, f.id), f.bytes))]);
  const isIn = 'EXISTS (SELECT 1 FROM messages WHERE account = ?1 AND id = ?2)';
  try {
    await together(db, [
      db.prepare(`INSERT INTO messages (account, id, thread, mailbox, uid, state, message_id, reply, refs, from_name, from_address, to_json, cc_json, reply_to, people, subject, preview, at, unread, files, size, bulk, doubt, found, body, raw, came, stop, proved, wary)
        SELECT ?1, ?5, ?6, ?7, ?8, ?9, ?2, ?10, ?11, ?12, ?3, ?13, ?14, ?15, ?16, ?4, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, 1, ?27, ?28, ?29, ?30 WHERE NOT (?26 AND EXISTS (SELECT 1 FROM messages WHERE ${same})) AND NOT EXISTS (SELECT 1 FROM threads WHERE account = ?1 AND id = ?6 AND box IN ('spam', 'bin')) ON CONFLICT DO NOTHING`)
        .bind(account, l.messageId, l.from.address, l.subject, id, thread, a.mailbox, a.uid, state, l.reply, l.refs.join(' ') || null, l.from.name, JSON.stringify(l.to), JSON.stringify(l.cc), l.replyTo, peopleIn([l.from], l.to, l.cc), l.preview, l.at, Number(unread), shownFiles, a.raw.length, Number(l.bulk), Number(l.proof.from === 'false'), time ? JSON.stringify([time]) : null, body, Number(l.ownId), came, state === 'received' && !junk && !a.unread ? stopOf(a.raw, l) : null, state === 'received' ? Number(l.proof.from === 'proved') : null, wary && JSON.stringify(wary)),
      ...files.map((f) => db.prepare(`INSERT INTO files (account, id, message, name, mime, size, cid, pos, key, at, what) SELECT ?1, ?3, ?2, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11 WHERE ${isIn}`).bind(account, id, f.id, f.name, f.mime, f.bytes.length, f.cid, f.pos, keyOf.file(account, f.id), now, whats[f.pos]!)),
      ...indexed(db, { account, id, thread, people: [l.from, ...l.to, ...l.cc], files: l.files.map((f) => f.name), subject: l.subject, text: wordsOf(l) }),
      // (something new brings its conversation back to the inbox, wherever it had been put. Something old, read in from a connected mailbox, doesn't)
      db.prepare(`INSERT INTO threads (account, id, box, at, binned) SELECT ?1, ?3, ?4, ?5, ?7 WHERE ${isIn} ON CONFLICT (account, id) DO UPDATE SET
        later = CASE WHEN ?6 AND ?5 >= threads.at THEN NULL ELSE later END, woke = CASE WHEN ?6 AND ?5 >= threads.at THEN NULL ELSE woke END, box = CASE WHEN ?6 AND (box = 'sent' OR (box = 'archive' AND ?5 >= threads.at)) THEN 'inbox' ELSE box END`)
        .bind(account, id, thread, state === 'sent' ? 'sent' : junk ? 'spam' : 'inbox', l.at, Number(state === 'received'), junk ? now : null),
      ...(state === 'received' ? [placed(db, account, { id })] : []), ...(state === 'received' && !own && !junk && !l.auto ? heard(db, account, { id, thread, at: l.at, answers: [...(l.reply ? [l.reply] : []), ...l.refs] }) : []),
      ...rethread(db, account, thread),
    ]);
  } catch (e) {
    // (the answer lost, though it was kept: then its files stay too)
    if (!(await db.prepare('SELECT 1 FROM messages WHERE account = ?1 AND id = ?2').bind(account, id).first().catch(() => true))) await binned(env, keys).catch(() => {}); throw e;
  }
  const kept = await db.prepare('SELECT news, bulk FROM messages WHERE account = ?1 AND id = ?2').bind(account, id).first<{ news: number | null; bulk: number }>();
  if (!kept) {
    await binned(env, keys); const other = await db.prepare(`SELECT id, thread FROM messages WHERE (${same}) OR (account = ?1 AND mailbox = ?5 AND uid = ?6) LIMIT 1`).bind(account, l.messageId, l.from.address, l.subject, a.mailbox, a.uid).first<{ id: string; thread: string }>();
    // (its conversation was binned while this was being read: it starts one of its own, or it would go with the rest)
    if (!other) { if (thread !== id) return arrive(env, a); throw new Error('not kept'); } return again(env, a, l, other, came, all);
  }
  // (it's kept by now, so nothing after this may fail it)
  // (nor is anything taken from one that isn't what it says: a bill in it would go in with their own)
  let found = false; if (state === 'received' && !junk && !shady) try {
    const chips = await spot(env, { account, message: id, letter: l, zone: a.zone, now });
    found = chips.length > 0; if (chips.length) { await db.prepare('UPDATE messages SET found = ?3 WHERE account = ?1 AND id = ?2').bind(account, id, JSON.stringify([...chips, ...(time ? [time] : [])])).run(); await publish(env, account, now); }
  } catch (e) { broke('found', e); }
  // (someone new goes with the others who are, and nobody's phone goes for it. Not in a conversation somebody they know has them in)
  let fresh = false; if (told && !junk && isNew(l, { known: told.known, now, news: !!(kept.news ?? kept.bulk), found, seen: !!a.seen })) try {
    fresh = !!(await db.prepare(`UPDATE messages SET stranger = 1 WHERE account = ?1 AND id = ?2 AND NOT EXISTS (SELECT 1 FROM messages o WHERE o.account = ?1 AND o.thread = ?3 AND o.id <> ?2 AND (o.state IN ('sending', 'sent') OR (o.state = 'received' AND (o.stranger = 0 OR o.fine = 1) AND o.from_address <> ?4))) RETURNING id`).bind(account, id, thread, l.from.address).first());
  } catch (e) { broke('new', e); }
  // (an answer from their calendar is told as that, and not as a message as well)
  const said = state === 'received' && !junk && !own && l.at > now - DAY ? await replied(env, account, l, now).catch((e) => { broke('reply', e); return null; }) : null; if (said) return { id, thread, fresh: true, tell: { ...said, url: said.url } };
  return { id, thread, fresh: true, tell: unread && !junk && !shady && (!fresh || manner(all, came) === 'all') && !own && l.at > now - DAY && worth(all, came, kept.news ?? kept.bulk) ? telling(account, thread, l) : null };
}
/** Whether what comes to one of their addresses is worth telling them of. When, and whether at all, is live's to say. */
const manner = (all: Held[], address: string | null) => all.find((o) => o.address === address)?.notify ?? 'people';
const worth = (all: Held[], address: string | null, news: number) => { const n = manner(all, address); return n === 'all' || (n === 'people' && !news); };
const telling = (account: string, thread: string, l: Letter): Tell => ({ account, title: l.from.name || l.from.address || 'New mail', body: `${l.proof.from === 'false' ? 'Unverified: ' : ''}${subjectOf(l.subject)}`.slice(0, 200), url: `/people/mail/${thread}`, tag: thread, kind: 'mail' });
/** The same message, to another of their addresses: it's kept once, under both. It's a person's if it would be at either, and they're told once if either would have them told. */
async function again(env: Env, a: Arrival, l: Letter, had: { id: string; thread: string }, came: string | null, all: Held[]): Promise<In> {
  const db = env.DB, { account } = a, same: In = { ...had, fresh: false, tell: null }, sort = (x: string) => all.find((o) => o.address === x)?.sort ?? null; if (!came) return same;
  for (let tries = 0; ; tries++) {
    const m = await db.prepare("SELECT came, also, coalesce(news, bulk) AS news, unread, at, fine = 0 AND (stranger = 1 OR wary IS NOT NULL) AS quiet FROM messages WHERE account = ?1 AND id = ?2 AND state = 'received' AND came IS NOT NULL").bind(account, had.id).first<{ came: string; also: string | null; news: number; unread: number; at: number; quiet: number }>(), others = parsed<string[]>(m?.also, []);
    if (!m || m.came === came || others.includes(came)) return same;
    // (which of them it came to first is chance: it's the one that makes it a person's that counts. All of it at once, so that a run that's stopped here can begin again)
    const first = !!m.news && sort(came) !== 'updates' && !!(sort(came) ?? sort(m.came)), said = first ? [came, m.came, ...others] : [m.came, ...others, came];
    const [r] = await together(db, [db.prepare('UPDATE messages SET came = ?3, also = ?4 WHERE account = ?1 AND id = ?2 AND came = ?5 AND also IS ?6 RETURNING id').bind(account, had.id, said[0], JSON.stringify(said.slice(1)), m.came, m.also), first && placed(db, account, { id: had.id })]);
    // (another of theirs got in between)
    if (!r!.results.length) { if (tries < 5) continue; throw new Error('busy'); }
    const news = first ? await db.prepare('SELECT news FROM messages WHERE account = ?1 AND id = ?2').bind(account, had.id).first<number>('news') ?? m.news : m.news;
    if (news !== m.news) await env.FOUND.send({ do: 'found', account, items: [], touched: [{ space: account, kind: 'mail' }] }).catch((e) => broke('tell', e));
    if ([m.came, ...others].some((x) => worth(all, x, m.news)) || a.seen || !m.unread || (m.quiet && manner(all, came) !== 'all') || m.at <= a.now - DAY || all.some((o) => o.address === l.from.address) || !worth(all, came, news)) return same;
    const there = await db.prepare("SELECT 1 FROM threads WHERE account = ?1 AND id = ?2 AND box = 'inbox' AND later IS NULL").bind(account, had.thread).first(); return there ? { ...same, tell: telling(account, had.thread, l) } : same;
  }
}
/** How it says to stop; null when that couldn't be looked for, so that it's looked for again when it's opened. */
function stopOf(raw: Uint8Array, l: Letter): string | null { try { return stopIn(raw, l.from.address, l.proof.from === 'proved'); } catch (e) { broke('stop', e); return null; } }
/** What a message says, to be searched: its plain words, then any its page has that they don't. */
function wordsOf(l: Letter): string {
  const text = l.text.slice(0, 200_000), said = new Set(text.split(/\s+/)), more = inWords(l.html.slice(0, 1_000_000)).split(/\s+/).filter((w) => w && !said.has(w)); return [text, more.join(' ')].join('\n').trim() || l.preview;
}
/** (Whoever it says it's from can't be read, nor so whether it is: that it couldn't be is said, and anything the server found wrong with it still counts) */
const unreadable = (a: Arrival): Letter => ({
  from: { name: '', address: lower(flat(a.envelope, 320)) }, to: [], cc: [], replyTo: null, subject: UNREADABLE, messageId: `${a.id}@inflite.invalid`, ownId: false, reply: null, refs: [], at: a.now, text: 'The original is attached. Another mail app may be able to open it.', html: '', preview: 'The original is attached.',
  files: [{ name: 'message.eml', mime: 'message/rfc822', bytes: a.raw, cid: null, method: null } satisfies Kept], bulk: false, auto: false, fromName: '', proof: { from: 'false', junk: proof(headersOf(a.raw)('authentication-results'), '', a.host).junk },
});

/* ---- InFlite addresses ---- */
/** Whose an address is, and which of theirs it is. Null: nobody's, or somebody's whose Mail is off. */
export async function whose(env: Env, to: string): Promise<{ account: string; address: string } | null> {
  const [, local, domain] = /^(.+)@([^@]+)$/.exec(lower(to).replace(/^<|>$/g, '')) ?? []; if (!local || !domain) return null;
  const ours = domain === domainOf(env), home = domain === lower(env.HOME_DOMAIN), plain = plainOf(local), bare = local.replace(/\+.*$/, '') || local, plus = `${bare}@${domain}`;
  // (what someone chose comes first: at the owner's own domain it's still theirs, or nobody's. It never falls to the owner, who isn't who it was written to, though their Mail is off or they've left)
  const r = await env.DB.prepare(`SELECT a.address AS chosen, a.account AS theirs, ${isOn('a.account')} AS may, EXISTS (SELECT 1 FROM retired WHERE hash = ?6) AS left, d.account, d.others, EXISTS (SELECT 1 FROM crossings c WHERE c.account = d.account AND c.area = 'mail' AND c.state <> 'on') AS moving, h.address AS made
    FROM (SELECT 1) LEFT JOIN addresses a ON a.plain = ?5 AND ?4 AND ${worksAt('?1', 'a.address')} LEFT JOIN domains d ON d.domain = ?1 LEFT JOIN home_addresses h ON h.address = (SELECT address FROM home_addresses WHERE domain = ?1 AND address IN (?2, ?3) ORDER BY address = ?2 DESC LIMIT 1)`).bind(domain, `${local}@${domain}`, plus, Number(ours && !!plain), plain, ours ? await nameHash(`${plain}@${domain}`) : '')
    .first<{ chosen: string | null; theirs: string; may: number; left: number; account: string | null; others: 'keep' | 'away'; moving: number; made: string | null }>();
  if (r!.chosen) return r!.may ? { account: r!.theirs, address: r!.chosen } : null; if (r!.left) return null;
  // (a domain that's to be someone's and isn't yet: their servers try again for days, and nothing's turned away for good)
  if (!r!.account) { if (home) throw new Error('nobody has this domain yet'); return null; }
  // (while their mail's on its way here, or back, its addresses aren't all written down here: it's all kept, for whichever has them to say)
  return r!.made || r!.others === 'keep' || r!.moving || KEPT.has(bare) ? { account: r!.account, address: r!.made ?? flat(plus, 320) } : null;
}

/** What Cloudflare hands over. `email()`'s message, as far as it's used. */
export interface Incoming { from: string; to: string; raw: ReadableStream<Uint8Array>; rawSize: number; setReject(why: string): void }
export async function incoming(env: Env, m: Incoming, now: number): Promise<void> {
  const turn = async (why: string) => { await m.raw.cancel().catch(() => {}); m.setReject(why); };
  if (m.rawSize > BIG) return turn(TOO_BIG);
  // (the database not answering isn't the sender's fault: failing here has their server try again)
  const them = await whose(env, m.to); if (!them) return turn('This address doesn’t exist.');
  // (nobody's room, or the database everyone's is in, is filled by strangers: past this many in a day their servers are left to try again)
  const today = await (async () => env.DB.prepare("SELECT count(*) AS n FROM messages WHERE account = ?1 AND state = 'received' AND at > ?2 AND mailbox = 'inflite'").bind(them.account, now - DAY).first<number>('n'))().catch(() => 0);
  if ((today ?? 0) >= 3000) throw new Error('more than a day’s mail');
  const raw = await bytesOf(m.raw, BIG); if (!raw) return m.setReject(TOO_BIG);
  const id = newId('msg'); await env.MAIL.put(`in/${id}.eml`, raw, { customMetadata: note({ account: them.account, came: them.address, from: m.from, tries: 0 }) });
  // (it's safe now: whatever goes wrong from here, the timer reads it in)
  try { await take(env, id, raw, { account: them.account, came: them.address, from: m.from, tries: 0 }, now); } catch (e) { broke('incoming', e); }
  if (!them.address.endsWith(`@${lower(env.HOME_DOMAIN)}`)) return;
  // (the first to come straight here once their mail has moved: the old way's needed for thirty days more, and then not at all. From then on people can choose addresses there)
  await env.DB.prepare("UPDATE crossings SET direct = ?2 WHERE account = ?1 AND area = 'mail' AND state = 'on' AND direct IS NULL RETURNING account").bind(them.account, now).first().then((r) => r ? opened(env) : null).catch((e) => broke('direct', e));
  // (and one that's come to a name the owner never made is the owner's from then on)
  await env.DB.prepare('INSERT INTO met (plain) SELECT ?1 WHERE EXISTS (SELECT 1 FROM domains WHERE account = ?2) AND (SELECT count(*) FROM met) < 5000 ON CONFLICT DO NOTHING').bind(plainOf(them.address.split('@')[0]!), them.account).run().catch((e) => broke('met', e));
}
interface Note { account: string; came: string | null; from: string; tries: number }
const note = (n: Note) => ({ account: n.account, ...(n.came ? { came: encodeURIComponent(n.came) } : {}), from: encodeURIComponent(flat(n.from, 320)), tries: String(n.tries) });
async function take(env: Env, id: string, raw: Uint8Array<ArrayBuffer>, n: Note, now: number) {
  const zone = await env.DB.prepare('SELECT (SELECT zone FROM accounts WHERE account = ?1) AS zone WHERE EXISTS (SELECT 1 FROM addresses WHERE account = ?1) OR EXISTS (SELECT 1 FROM domains WHERE account = ?1) OR EXISTS (SELECT 1 FROM home_addresses WHERE account = ?1)').bind(n.account).first<{ zone: string | null }>();
  // (gone, or already in: a run that kept it and was stopped before it could say so)
  if (zone && !(await env.DB.prepare('SELECT 1 FROM messages WHERE account = ?1 AND id = ?2').bind(n.account, id).first())) {
    const got = await arrive(env, { account: n.account, id, raw, mailbox: 'inflite', uid: null, seen: false, came: n.came, envelope: n.from, host: 'cloudflare', zone: zone.zone ?? 'Europe/London', now, unread: n.tries >= 2 });
    // (let in before their Mail was turned off, so it's kept for them. They aren't told of it)
    if (got.tell && !await hasMail(env, n.account)) got.tell = null;
    if (got.fresh || got.tell) await env.FOUND.send({ do: 'found', account: n.account, items: [], ...(got.fresh ? { received: [got.thread] } : {}), touched: [{ space: n.account, kind: 'mail' }], ...(got.tell ? { tell: [got.tell] } : {}) }).catch((e) => broke('tell', e));
  }
  await env.MAIL.delete(`in/${id}.eml`);
}
/** Mail that was kept but not read in: the run stopped, or the database wasn't there. */
export async function waiting(env: Env, now: number): Promise<void> {
  const { objects } = await env.MAIL.list({ prefix: 'in/', limit: 25, include: ['customMetadata'] });
  for (const o of objects) try {
    if (+o.uploaded > now - 5 * MIN) continue; const id = o.key.slice(3, -4), m = o.customMetadata, got = m?.account ? await env.MAIL.get(o.key) : null; if (!m?.account || !got) { await env.MAIL.delete(o.key); continue; }
    const raw = new Uint8Array(await got.arrayBuffer()), n: Note = { account: m.account, came: m.came ? decodeURIComponent(m.came) : null, from: decodeURIComponent(m.from ?? ''), tries: Number(m.tries) || 0 };
    if (n.tries < 3) await env.MAIL.put(o.key, raw, { customMetadata: note({ ...n, tries: n.tries + 1 }) });
    await take(env, id, raw, { ...n, tries: n.tries }, now);
  } catch (e) { broke('waiting', e); }
}
