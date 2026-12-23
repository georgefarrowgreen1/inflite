// What mail answers. Every question carries an account, and only ever reaches that account's mail.
import { Refused, type AnswerOf } from '@inflite/contract';
import { iso, isoOr, newId, together, type Context, type Handlers } from '@inflite/server';
import { attachmentDisposition } from '../../../../email/src/attachment-export.js';
import { exported, removed, unboxed } from './account.ts';
import { changeThere, countOf, empty, erase, looked, said, wasIn } from './bin.ts';
import { publish } from './found.ts';
import * as gen1 from './gen1box.ts';
import { healthViews } from './health.ts';
import { flat } from './mime.ts';
import { noticeViews } from './notices.ts';
import { TOO_BIG, arrive, known, nameHash, plainOf } from './receive.ts';
import * as sending from './send.ts';
import { filesOf, gone, listed, messageOf, oneRow, owned, placeOf, shown, thread, threadOf, unreadOf } from './store.ts';
import { MB, bytesOf, broke, choosing, domainOf, holdOf, keyOf, lower, type Env, type FileRow, type Row } from './env.ts';

/** 25 MB of files, as another mail service sends them */
const CONNECTED = 36 * MB, ok = { ok: true } as const;
type Missing = AnswerOf<'mail.list'>['missing'][number];
/** Gen 1's Mail not answering, for whatever reason, never keeps what's here from being shown. */
const silent = (e: unknown): Missing => { if (!(e instanceof Refused)) broke('gen1', e); return { source: 'gen1-mail', label: 'Your first InFlite Mail', message: e instanceof Refused ? e.message : 'It isn’t answering.' }; };

/* ---- the list: this mailbox and, for the owner, Gen 1's beside it ---- */
type At = [number, string];
/** Where each of the two had got to: `time.id~time:id`. A dash is one with no more. */
const cursor = { write: (a: At | null | false, b: string | null | false) => `${a ? `${a[0]}.${a[1]}` : a === false ? '-' : ''}~${b === false ? '-' : b ?? ''}`,
  read(c: string | undefined): { a: At | null | false; b: string | null | false } { if (!c) return { a: null, b: null }; const m = /^(?:(-)|(\d{1,16})\.([\w-]{1,100}))?~(?:(-)|(-?\d{1,16}:[\w-]{1,128}))?$/.exec(c); if (!m) throw new Refused('bad_request'); return { a: m[1] ? false : m[2] ? [Number(m[2]), m[3]!] : null, b: m[4] ? false : m[5] ?? null }; } };
async function list(c: Context<'mail.list', Env>): Promise<AnswerOf<'mail.list'>> {
  const { env, actor, query: q } = c, first = gen1.hasGen1(env, actor), at = cursor.read(q.cursor), own = await owned(env, c.mine), missing: Missing[] = own.filter((o) => o.state === 'signed-out').map((o) => ({ source: o.mailbox, label: o.address, message: 'Sign in to it again to see new mail.' }));
  // (one address at a time: it's one of the mailboxes here, or one of Gen 1's)
  const one = lower(q.mailbox), box = one ? own.find((o) => o.address === one) : undefined, theirs = first && !box, counted = !q.cursor && !one && (q.box === 'bin' || q.box === 'spam') ? q.box : null;
  const [here, there, unread, n] = await Promise.all([
    at.a === false || (one && !box) ? { rows: [], more: false } : listed(env, c.mine, own, { box: q.box, q: q.q, person: q.person, limit: q.limit, after: at.a, also: first, mailbox: box?.mailbox }),
    !theirs || at.b === false ? null : gen1.list(env, actor, { box: q.box, q: q.q, person: q.person, limit: q.limit, after: at.b }).catch((e) => { missing.unshift(silent(e)); return null; }), unreadOf(env, c.mine), counted && countOf(env, c.mine, counted),
  ]);
  // (a draft being moved here is only ever shown once)
  const drafts = there && q.box === 'drafts' ? new Set((await env.DB.prepare("SELECT id FROM messages WHERE account = ?1 AND id IN (SELECT value FROM json_each(?2))").bind(c.mine, JSON.stringify(there.rows.map((r) => r.row.id))).all<{ id: string }>()).results.map((r) => r.id)) : null;
  const up = q.box === 'later' ? -1 : 1, all = [...here.rows.map((r) => ({ ...r, g: false })), ...(there?.rows ?? []).map((r) => ({ ...r, g: true }))].sort((x, y) => up * (y.sort - x.sort) || Number(x.g) - Number(y.g)).slice(0, q.limit);
  const got = (g: boolean) => all.filter((r) => r.g === g), a = got(false).at(-1), b = got(true).at(-1), moreA = here.more || got(false).length < here.rows.length, moreB = !!there && (there.more || got(true).length < there.rows.length);
  const next = moreA || moreB ? cursor.write(moreA ? a ? [a.sort, a.row.id] : at.a || null : false, moreB ? b ? `${b.sort}:${b.row.id.slice(3)}` : at.b || null : false) : null;
  let threads = all.filter((r) => !r.g || (!drafts?.has(r.row.id) && (!one || q.box === 'drafts' || r.row.labels.some((l) => lower(l) === one)))).map((r) => r.row);
  // (Gen 1 lists its Trash by the messages' own times. By when each went in, as far as that's known, is the order here)
  if (q.box === 'bin' && there) { const when = (t: typeof threads[number]) => Date.parse(t.binned ?? t.at), theirs = new Map((await said(env, c.mine, threads.filter((t) => gen1.isGen1(t.id)))).map((t) => [t.id, t])); threads = threads.map((t) => theirs.get(t.id) ?? t).sort((x, y) => when(y) - when(x)); if (counted && !q.q && !q.person) c.later(looked(env, actor, +c.now).catch((e) => broke('gen1:bin', e))); }
  return { threads, next, unread: unread + (there?.unread ?? 0), ...(n === null ? {} : { count: n + (counted === 'bin' ? there?.bin ?? 0 : 0), now: iso(+c.now) }), missing };
}

/* ---- one conversation ---- */
async function open(c: Context<'mail.thread', Env>): Promise<AnswerOf<'mail.thread'>> {
  const { env, actor, params: { id }, query: q } = c, o = { images: !!q.images, older: q.older }, also = gen1.hasGen1(env, actor);
  // (a draft begun in Gen 1's Mail and kept here since still goes by its old name)
  if (!gen1.isGen1(id) || await messageOf(env.DB, c.mine, id)) return thread(env, c.mine, id, await owned(env, c.mine), { ...o, also });
  if (!also) throw new Refused('not_found'); const { ids, trashed, ...t } = await gen1.thread(env, actor, id, o); if (trashed) [t.thread] = await said(env, c.mine, [t.thread]) as [typeof t.thread]; if (!ids.length || q.older) return t;
  // (what's just been written in answer waits here until it's gone, and is part of the conversation all the same)
  const { results } = await env.DB.prepare("SELECT * FROM messages WHERE account = ?1 AND mailbox = 'gen1' AND state IN ('sending', 'failed') AND reply IN (SELECT value FROM json_each(?2)) ORDER BY at LIMIT 20").bind(c.mine, JSON.stringify(ids)).all<Row>(), files = await filesOf(env.DB, c.mine, results.map((m) => m.id));
  return { ...t, messages: [...t.messages, ...await Promise.all(results.map((m) => shown(env, m, files.get(m.id)!, o.images)))] };
}
async function change(c: Context<'mail.change', Env>): Promise<AnswerOf<'mail.change'>> {
  const { env, actor, params: { id }, body: b } = c, db = env.DB, now = +c.now, later = b.later ? Date.parse(b.later) : null; if (later !== null && later <= now) throw new Refused('bad_request', 'Choose a time that’s still to come.', { field: 'later' });
  const t = await threadOf(db, c.mine, id);
  if (!t) { if (!gen1.isGen1(id) || !gen1.hasGen1(env, actor)) throw new Refused('not_found'); const r = await changeThere(c); c.touch(c.mine, 'mail'); return r; }
  const before = { unread: t.unread > 0, box: t.box === 'sent' ? 'archive' : t.box, later: isoOr(t.later) ?? null }, ops: (D1PreparedStatement | false)[] = [];
  // (one of your own that's been answered by nobody was never in the inbox, and goes back to where it was)
  const back = b.box === 'back', box = back ? t.box === 'bin' ? wasIn(t) : undefined : b.box === 'archive' && !t.lead ? 'sent' : b.box as Exclude<typeof b.box, 'back'>;
  if (box && box !== t.box) {
    // (when it had been put off to stays with it in the Bin, for if it's put back before then)
    ops.push(db.prepare(`UPDATE threads SET box = ?3, binned = ?4, was = ?5, later = CASE WHEN ?6 AND later > ?7 THEN later END WHERE account = ?1 AND id = ?2 AND NOT ${gone()}`).bind(c.mine, id, box, box === 'bin' || box === 'spam' ? now : null, box === 'bin' ? t.box : null, Number(back || box === 'bin'), now));
    // (its senders are remembered for next time, and forgotten when it's taken back out)
    const who = "SELECT DISTINCT from_address FROM messages WHERE account = ?1 AND thread = ?2 AND state = 'received' AND from_address <> ''";
    if (box === 'spam') ops.push(db.prepare(`INSERT INTO unwanted (account, address, at) SELECT ?1, from_address, ?3 FROM (${who}) WHERE from_address NOT IN (SELECT address FROM addresses WHERE account = ?1) AND from_address NOT IN (SELECT address FROM mailboxes WHERE account = ?1) ON CONFLICT DO NOTHING`).bind(c.mine, id, now), ...['bookings', 'occasions', 'parcels', 'bills'].map((x) => db.prepare(`DELETE FROM ${x} WHERE account = ?1 AND message IN (SELECT id FROM messages WHERE account = ?1 AND thread = ?2)`).bind(c.mine, id)));
    else if (box !== 'bin' && (t.box === 'spam' || t.was === 'spam')) ops.push(db.prepare(`DELETE FROM unwanted WHERE account = ?1 AND address IN (${who})`).bind(c.mine, id));
  }
  if (b.later !== undefined) ops.push(db.prepare("UPDATE threads SET later = ?3, box = CASE WHEN ?3 IS NOT NULL AND box IN ('archive', 'sent') THEN 'inbox' ELSE box END WHERE account = ?1 AND id = ?2 AND box NOT IN ('spam', 'bin')").bind(c.mine, id, later));
  if (b.unread === false) ops.push(db.prepare('UPDATE messages SET unread = 0 WHERE account = ?1 AND thread = ?2 AND unread = 1').bind(c.mine, id), db.prepare('UPDATE threads SET unread = 0 WHERE account = ?1 AND id = ?2').bind(c.mine, id));
  if (b.unread === true && !t.unread && t.lead) ops.push(db.prepare('UPDATE messages SET unread = 1 WHERE account = ?1 AND id = ?2').bind(c.mine, t.lead), db.prepare('UPDATE threads SET unread = 1 WHERE account = ?1 AND id = ?2').bind(c.mine, id));
  if (ops.length) { await together(db, ops); c.touch(c.mine, 'mail'); if (box === 'spam' && box !== t.box) c.later(publish(env, c.mine, now).catch((e) => broke('found', e))); }
  const [thread, is] = await Promise.all([oneRow(env, c.mine, id, await owned(env, c.mine), gen1.hasGen1(env, actor)), threadOf(db, c.mine, id)]); return { thread, before, ...(is ? { box: placeOf(is.box, is.later, now) } : {}) };
}

/* ---- files ---- */
const INLINE = /^(image\/(png|jpeg|gif|webp|avif|bmp)|audio\/[\w.+-]+|video\/[\w.+-]+|application\/pdf)$/;
const offered = (name: string, mime: string) => { const type = lower(mime).split(';')[0]!.trim().replace('image/jpg', 'image/jpeg'), seen = INLINE.test(type); return { 'content-type': seen ? type : 'application/octet-stream', 'content-disposition': attachmentDisposition(name, seen ? 'inline' : 'attachment'), 'cache-control': 'private, no-store', 'accept-ranges': 'bytes', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cross-origin-resource-policy': 'same-origin', 'content-security-policy': `default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'${type === 'application/pdf' ? "; frame-ancestors 'self'" : '; sandbox'}` }; };
async function file(c: Context<'mail.file', Env>): Promise<Response> {
  const { env, params: { id } } = c, range = c.headers.range, f = await env.DB.prepare('SELECT * FROM files WHERE account = ?1 AND id = ?2').bind(c.mine, id).first<FileRow>();
  if (!f) {
    if (!gen1.isGen1(id) || !gen1.hasGen1(env, c.actor)) throw new Refused('not_found'); const r = await gen1.file(env, c.actor, id, range ? { range } : {});
    return new Response(r.body, { status: r.status, headers: { ...offered(flat(gen1.nameOf(r), 255) || 'attachment', r.headers.get('content-type') ?? ''), ...Object.fromEntries(['content-length', 'content-range'].flatMap((k) => { const v = r.headers.get(k); return v ? [[k, v]] : []; })) } });
  }
  const headers: Record<string, string> = offered(f.name, f.mime), m = /^bytes=(\d*)-(\d*)$/.exec(range ?? ''), whole = !m || (!m[1] && !m[2]);
  if (whole) { const got = await env.MAIL.get(f.key); if (!got) throw new Refused('not_found'); return new Response(got.body, { headers: { ...headers, 'content-length': String(f.size) } }); }
  const from = m[1] ? Number(m[1]) : Math.max(0, f.size - Number(m[2])), to = m[1] && m[2] ? Math.min(Number(m[2]), f.size - 1) : f.size - 1;
  if (from > to || from >= f.size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${f.size}` } });
  const got = await env.MAIL.get(f.key, { range: { offset: from, length: to - from + 1 } }); if (!got) throw new Refused('not_found');
  return new Response(got.body, { status: 206, headers: { ...headers, 'content-length': String(to - from + 1), 'content-range': `bytes ${from}-${to}/${f.size}` } });
}
async function attach(c: Context<'mail.attach', Env>): Promise<AnswerOf<'mail.attach'>> {
  const big = () => new Refused('too_big', 'A file sent by mail can be up to 18 MB. Share a bigger one from Files.'); if (Number(c.headers['content-length'] ?? 0) > sending.FILES) throw big();
  const loose = await c.env.DB.prepare('SELECT coalesce(sum(size), 0) AS n FROM files WHERE account = ?1 AND message IS NULL').bind(c.mine).first<number>('n'); if ((loose ?? 0) > 250 * MB) throw new Refused('slow_down', 'There are a lot of files waiting to be sent. Send some, or try again tomorrow.', { retry: 3600 });
  const b = await bytesOf(c.raw, sending.FILES); if (!b) throw big(); if (!b.length) throw new Refused('bad_request', 'That file’s empty.');
  const id = newId('fil'), key = keyOf.file(c.mine, id), name = flat(c.query.name.split(/[\\/]/).pop() ?? '', 255) || 'attachment', mime = /^[\w.+-]+\/[\w.+-]+$/.test(c.query.mime.split(';')[0]!.trim()) ? lower(c.query.mime.split(';')[0]) : 'application/octet-stream';
  await c.env.MAIL.put(key, b); await c.env.DB.prepare('INSERT INTO files (account, id, name, mime, size, key, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)').bind(c.mine, id, name, mime, b.length, key, +c.now).run();
  return { id, size: b.length };
}

/* ---- addresses ---- */
async function addresses(c: Context<'mail.addresses', Env>): Promise<AnswerOf<'mail.addresses'>> {
  // (with none of their own here, Gen 1's Mail not answering means it isn't known, which is never said as having none)
  const own = await owned(c.env, c.mine), first = gen1.hasGen1(c.env, c.actor) ? await gen1.addresses(c.env, c.actor).catch((e) => { if (!own.length) throw e; silent(e); return null; }) : null;
  const all = [...(first?.all ?? []).map((address) => ({ address, main: address === first!.main, kind: 'inflite' as const, state: 'on' as const })), ...own.map((o) => ({ address: o.address, main: false, kind: o.mailbox === 'inflite' ? 'inflite' as const : 'connected' as const, state: o.state }))];
  if (all.length && !all.some((a) => a.main)) all[0]!.main = true; return { addresses: all, domain: domainOf(c.env), choose: choosing(c.env) };
}
// (names that would be taken for InFlite itself, or that mail servers and certificate makers write to)
const RESERVED = new Set('abuse account accounts admin administrator alert alerts all anonymous api billing bounce bounces calendar contact daemon dmarc everyone feedback ftp george guest hello help helpdesk hostmaster info inflite inflitesupport it legal localhost mail mailer mailerdaemon marketing me nobody noc noreply donotreply notification notifications office official owner payments postmaster press privacy recovery reply root sales security service settings signin sso ssladmin ssladministrator sslwebmaster staff status support sysadmin system team test trust undisclosedrecipients unsubscribe usenet user uucp verify verification webmaster welcome www'.split(' '));
async function claim(c: Context<'mail.claim', Env>): Promise<AnswerOf<'mail.claim'>> {
  if (!choosing(c.env)) throw new Refused('cannot', 'InFlite addresses can’t be chosen yet. You can connect a mailbox you have already, in Settings, under Connections.');
  const { env, mine } = c, db = env.DB, plain = plainOf(c.body.name), address = `${c.body.name}@${domainOf(env)}`, taken = () => new Refused('cannot', 'That one’s taken. Try another.', { field: 'name' });
  const had = await db.prepare('SELECT address FROM addresses WHERE account = ?1').bind(mine).first<string>('address'); if (had === address) return { address }; if (had) throw new Refused('cannot', `You already have ${had}. An address can’t be changed once it’s yours.`);
  if (plain.length < 3) throw new Refused('cannot', 'Use at least three letters or numbers.', { field: 'name' }); if (RESERVED.has(plain) || /^(inflite|postmaster|noreply|support)/.test(plain) || await db.prepare('SELECT 1 FROM retired WHERE hash = ?1').bind(await nameHash(plain)).first()) throw taken();
  await known(env, c.actor); const r = await db.prepare('INSERT INTO addresses (address, plain, account, at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT DO NOTHING RETURNING address').bind(address, plain, mine, +c.now).first();
  if (!r) { const now = await db.prepare('SELECT address FROM addresses WHERE account = ?1').bind(mine).first<string>('address'); if (now === address) return { address }; throw now ? new Refused('cannot', `You already have ${now}.`) : taken(); }
  c.touch(mine, 'mail'); return { address };
}

export const handlers: Handlers<'mail', Env> = {
  ...noticeViews, ...healthViews, 'mail.empty': (c) => empty(c, silent), 'mail.erase': erase,
  'mail.list': async (c) => { c.later(known(c.env, c.actor).catch((e) => broke('known', e))); return list(c); },
  'mail.thread': open, 'mail.change': change, 'mail.file': file, 'mail.attach': attach, 'mail.addresses': addresses, 'mail.claim': claim,
  'mail.send': async (c) => {
    const { id, leaves } = await sending.send(c.env, c.actor, c.body, +c.now); c.touch(c.mine, 'mail');
    // (prompt, while this is still running; if it's stopped first, the timer sends it within the minute)
    c.later(new Promise((f) => setTimeout(f, holdOf(c.env) + 50)).then(() => sending.leave(c.env, c.mine, id, Date.now())).catch((e) => broke('leave', e))); return { id, leaves: iso(leaves) };
  },
  'mail.unsend': async (c) => { const m = await sending.unsend(c.env, c.mine, c.params.id); c.touch(c.mine, 'mail'); return { draft: await shown(c.env, m, (await filesOf(c.env.DB, c.mine, [m.id])).get(m.id)!, true) }; },
  'mail.draft': async (c) => { const r = await sending.draft(c.env, c.actor, c.params.id, c.body, +c.now); c.touch(c.mine, 'mail'); return r; },
  'mail.draft.remove': async (c) => { await sending.undraft(c.env, c.actor, c.params.id); c.touch(c.mine, 'mail'); return ok; },

  'mail.ingest': async (c) => {
    const { mailbox, uid, seen, sent } = c.query, box = await c.env.DB.prepare('SELECT address, host, state FROM mailboxes WHERE account = ?1 AND id = ?2').bind(c.mine, mailbox).first<{ address: string; host: string | null; state: string }>();
    // (what's still on its way from a mailbox that's been disconnected isn't wanted any more)
    if (box?.state !== 'on') { await c.raw?.cancel().catch(() => {}); throw new Refused('not_found', 'That mailbox isn’t connected.'); }
    const had = await c.env.DB.prepare('SELECT id, thread FROM messages WHERE account = ?1 AND mailbox = ?2 AND uid = ?3').bind(c.mine, mailbox, uid).first<{ id: string; thread: string }>(); if (had) { await c.raw?.cancel().catch(() => {}); return { id: had.thread, fresh: false }; }
    const raw = await bytesOf(c.raw, CONNECTED); if (!raw) throw new Refused('too_big', TOO_BIG); if (!raw.length) throw new Refused('bad_request');
    const r = await arrive(c.env, { account: c.mine, id: newId('msg'), raw, mailbox, uid, seen, sent, envelope: '', host: box.host || box.address || null, zone: await known(c.env, c.actor), now: +c.now });
    if (r.fresh) c.touch(c.mine, 'mail'); if (r.tell) c.tell(r.tell); return { id: r.thread, fresh: r.fresh };
  },
  'mail.out': async (c) => new Response(await sending.out(c.env, c.mine, c.params.id, +c.now) as Uint8Array<ArrayBuffer>, { headers: { 'content-type': 'message/rfc822', 'cache-control': 'no-store' } }),
  'mail.sent': async (c) => { const r = await sending.settled(c.env, c.mine, c.params.id, c.body.ok ? { ok: true } : { ok: false, say: c.body.message ?? 'The mailbox it’s from wouldn’t send it.' }); if (r) { c.touch(c.mine, 'mail'); for (const t of r.tell ?? []) c.tell(t); } return ok; },
  'mail.box': async (c) => {
    await c.env.DB.prepare("INSERT INTO mailboxes (account, id, address, name, state, host, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT (account, id) DO UPDATE SET address = CASE WHEN ?3 = '' THEN address ELSE ?3 END, name = coalesce(?4, name), state = ?5, host = coalesce(?6, host)").bind(c.mine, c.params.id, lower(c.body.address), c.body.name ? flat(c.body.name, 200) : null, c.body.state, c.body.host ? lower(c.body.host) : null, +c.now).run();
    c.touch(c.mine, 'mail'); return ok;
  },
  'mail.export': async (c) => exported(c.env, c.mine, c.query.cursor, c.later),
  'mail.remove': async (c) => { if (c.body?.mailbox) { await unboxed(c.env, c.mine, c.body.mailbox); c.later(publish(c.env, c.mine, +c.now).catch((e) => broke('found', e))); } else await removed(c.env, c.mine); c.touch(c.mine, 'mail'); return ok; },
};
