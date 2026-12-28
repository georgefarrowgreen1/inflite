// What mail answers. Every question carries an account, and only ever reaches that account's mail.
import { listFor, threadFor } from './secret.ts';
import { Refused, type AnswerOf } from '@inflite/contract';
import { iso, isoOr, newId, together, type Context, type Handlers } from '@inflite/server';
import { attachmentDisposition } from '../reader/attachment-export.js';
import { exported, removed, unboxed } from './account.ts';
import { addressViews, ownOf } from './addresses.ts';
import { changeThere, countOf, empty, erase, looked, said, wasIn } from './bin.ts';
import { askViews } from './asks.ts';
import { NOT_YOURS, allowedViews, asked, hasMail, mayUse, toldTo } from './allowed.ts';
import { chasing } from './chase.ts';
import { publish } from './found.ts';
import * as gen1 from './gen1box.ts';
import { healthViews } from './health.ts';
import { markViews, renamed, replaced, wished, wishes } from './marks.ts';
import { flat } from './mime.ts';
import { noticeViews } from './notices.ts';
import { crossViews, crossedOf, moving, staying, usesGen1 } from './old/index.ts';
import { olderViews } from './older-left.ts';
import { originalViews } from './original.ts';
import { readAllViews, splitOf } from './read-all.ts';
import { TOO_BIG, arrive, known } from './receive.ts';
import * as sending from './send.ts';
import { aboutOf, senderViews } from './senders.ts';
import { stillViews } from './still.ts';
import { stopViews } from './stop.ts';
import { filesOf, gone, listed, messageOf, oneRow, placeOf, shown, subjectOf, thread, threadOf, unreadOf, type Thread } from './store.ts';
import { plainName, whatIs, without, type What } from './files.ts';
import { letterViews } from './letter.ts';
import { wrongViews } from './wrong.ts';
import { MB, bytesOf, broke, holdOf, keyOf, lower, type Env, type FileRow, type Kept, type Row } from './env.ts';

/** 25 MB of files, as another mail service sends them */
const CONNECTED = 36 * MB, ok = { ok: true } as const;
type Missing = AnswerOf<'mail.list'>['missing'][number];
/** Gen 1's Mail not answering, for whatever reason, never keeps what's here from being shown. */
const silent = (e: unknown): Missing => { if (!(e instanceof Refused)) broke('gen1', e); return { source: 'gen1-mail', label: 'The older InFlite', message: e instanceof Refused ? e.message : 'It isn’t answering.' }; };

/* ---- the list: this mailbox and, for the owner, Gen 1's beside it ---- */
type At = [number, string];
/** How far down one of the two lists has been shown, and whether that's all of it. */
interface Reach { at: At | null; done: boolean }
/** Where each of the two had got to: `time.id~time:id`, with an x before one that has no more. (A dash is the same, from before it said where.) */
const cursor = {
  write: (a: Reach, b: Reach) => [a, b].map((r, i) => `${r.done ? 'x' : ''}${r.at ? r.at.join(i ? ':' : '.') : ''}`).join('~'),
  read(c: string | undefined): { a: Reach; b: Reach } { const m = /^(-|x?)(?:(\d{1,16})\.([\w-]{1,100}))?~(?:(-)$|(x?)(?:(-?\d{1,16}):([\w-]{1,128}))?$)/.exec(c || '~'); if (!m) throw new Refused('bad_request'); return { a: { at: m[2] ? [Number(m[2]), m[3]!] : null, done: !!m[1] }, b: { at: m[6] ? [Number(m[6]), m[7]!] : null, done: !!(m[4] || m[5]) } }; },
  /** One made while there were two lists, and used now there's one: all as far as the further of them has been shown, so it goes on from there. `up`: soonest first, and many can be for the same minute, so that whole minute comes again rather than any of it being missed. */
  one({ a, b }: { a: Reach; b: Reach }, up: boolean): { a: Reach; b: Reach } {
    const over = { at: null, done: true }; if (!b.at && (b.done || !up)) return { a: { at: a.at, done: false }, b: over };
    const there: At | null = b.at && [b.at[0], `g1_${b.at[1]}`], far = (!a.at || (there && (up ? there[0] > a.at[0] : there[0] < a.at[0] || (there[0] === a.at[0] && there[1] < a.at[1]))) ? there : a.at); return { a: { at: far && up ? [far[0], ''] : far, done: false }, b: over };
  } };
const midnight = (zone: string, now: number) => { const [h, m, s] = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(now).split(':').map(Number) as [number, number, number]; return now - now % 1000 - ((h * 60 + m) * 60 + s) * 1000; };
async function list(c: Context<'mail.list', Env>): Promise<AnswerOf<'mail.list'>> {
  const { env, actor, query: q } = c, [first, own] = await Promise.all([usesGen1(env, actor), ownOf(env, c.mine)]), had = cursor.read(q.cursor), at = first ? had : cursor.one(had, q.box === 'later'), missing: Missing[] = own.filter((o) => o.state === 'signed-out').map((o) => ({ source: o.mailbox, label: o.address, message: 'Sign in to it again to see new mail.' }));
  // (one address at a time: it's one of the mailboxes here, or one of Gen 1's)
  const one = lower(q.mailbox), box = one ? own.find((o) => o.address === one) : undefined, theirs = first && !box, counted = !q.cursor && !one && (q.box === 'bin' || q.box === 'spam') ? q.box : null;
  const ask = { box: q.box, q: q.q, person: q.person, limit: q.limit, after: at.a.at, also: first, mailbox: box?.mailbox, address: box?.address, sort: q.sort, show: q.show }, apart = !!q.apart && q.box === 'inbox' && !q.q && !q.person && q.sort !== 'updates';
  const [here, there, unread, n, split, fresh, out] = await Promise.all([
    at.a.done || (one && !box) ? { rows: [], more: false } : listed(env, c.mine, own, { ...ask, ...(apart ? { strangers: false } : {}) }),
    !theirs || at.b.done ? null : gen1.list(env, actor, { box: q.box, q: q.q, person: q.person, limit: q.limit, after: at.b.at ? at.b.at.join(':') : null, sort: q.sort, show: q.show }).catch((e) => { missing.unshift(silent(e)); return null; }), unreadOf(env, c.mine), counted && countOf(env, c.mine, counted), q.box === 'inbox' ? splitOf(env, c.mine) : undefined,
    apart && !q.cursor && !(one && !box) ? listed(env, c.mine, own, { ...ask, after: null, limit: 50, strangers: true }) : null,
    // (counted from their own midnight)
    apart && !q.cursor && !one ? env.DB.prepare("SELECT count(*) AS n FROM threads WHERE account = ?1 AND box = 'spam' AND binned >= ?2").bind(c.mine, midnight(actor.zone, +c.now)).first<number>('n') : null,
  ]);
  // (a draft being moved here is only ever shown once)
  const drafts = there && q.box === 'drafts' ? new Set((await env.DB.prepare("SELECT id FROM messages WHERE account = ?1 AND id IN (SELECT value FROM json_each(?2))").bind(c.mine, JSON.stringify(there.rows.map((r) => r.row.id))).all<{ id: string }>()).results.map((r) => r.id)) : null;
  const up = q.box === 'later' ? -1 : 1, all = [...here.rows.map((r) => ({ ...r, g: false })), ...(there?.rows ?? []).map((r) => ({ ...r, g: true }))].sort((x, y) => up * (y.sort - x.sort) || Number(x.g) - Number(y.g)).slice(0, q.limit);
  const got = (g: boolean) => all.filter((r) => r.g === g), a = got(false).at(-1), b = got(true).at(-1), moreA = here.more || got(false).length < here.rows.length, moreB = !!there && (there.more || got(true).length < there.rows.length);
  const next = moreA || moreB ? cursor.write({ at: a ? [a.sort, a.row.id] : at.a.at, done: !moreA }, { at: b ? [b.sort, b.row.id.slice(3)] : at.b.at, done: !moreB }) : null;
  let threads = all.filter((r) => !r.g || (!drafts?.has(r.row.id) && (!one || q.box === 'drafts' || r.row.labels.some((l) => lower(l) === one)))).map((r) => r.row);
  // (Gen 1 lists its Trash by the messages' own times. By when each went in, as far as that's known, is the order here)
  if (q.box === 'bin' && there) { const when = (t: typeof threads[number]) => Date.parse(t.binned ?? t.at), theirs = new Map((await said(env, c.mine, threads.filter((t) => gen1.isGen1(t.id)))).map((t) => [t.id, t])); threads = threads.map((t) => theirs.get(t.id) ?? t).sort((x, y) => when(y) - when(x)); if (counted && !q.q && !q.person) c.later(looked(env, actor, +c.now).catch((e) => broke('gen1:bin', e))); }
  return { threads, next, unread: unread + (there?.unread ?? 0), ...(n === null ? {} : { count: n + (counted === 'bin' ? there?.bin ?? 0 : 0), now: iso(+c.now) }), missing, ...(fresh ? { strangers: fresh.rows.map((r) => r.row) } : {}), ...(out ? { out } : {}), ...(split ? { split: { ...split, people: split.people + (there?.split.people ?? 0), updates: split.updates + (there?.split.updates ?? 0) } } : {}) };
}

/* ---- one conversation ---- */
async function open(c: Context<'mail.thread', Env>): Promise<AnswerOf<'mail.thread'>> {
  const { env, actor, params: { id }, query: q } = c, o = { images: !!q.images, older: q.older }, also = await usesGen1(env, actor);
  // (a draft begun in Gen 1's Mail and kept here since still goes by its old name, and so does everything that's moved here)
  if (!gen1.isGen1(id) || await threadOf(env.DB, c.mine, id) || await messageOf(env.DB, c.mine, id)) { const [t, about] = await Promise.all([thread(env, c.mine, id, await ownOf(env, c.mine), { ...o, also }), aboutOf(env, c.mine, id)]); return { ...t, about }; }
  if (!also) throw new Refused('not_found'); const { ids, trashed, ...t } = await gen1.thread(env, actor, id, o); if (trashed) [t.thread] = await said(env, c.mine, [t.thread]) as [typeof t.thread]; if (!ids.length || q.older) return t;
  // (what's just been written in answer waits here until it's gone, and is part of the conversation all the same)
  const { results } = await env.DB.prepare("SELECT * FROM messages WHERE account = ?1 AND mailbox = 'gen1' AND state IN ('sending', 'failed') AND reply IN (SELECT value FROM json_each(?2)) ORDER BY at LIMIT 20").bind(c.mine, JSON.stringify(ids)).all<Row>(), files = await filesOf(env.DB, c.mine, results.map((m) => m.id));
  return { ...t, messages: [...t.messages, ...await Promise.all(results.map((m) => shown(env, m, files.get(m.id)!, o.images)))] };
}
async function change(c: Context<'mail.change', Env>): Promise<AnswerOf<'mail.change'>> {
  const { env, actor, params: { id }, body: b } = c, db = env.DB, now = +c.now, later = b.later ? Date.parse(b.later) : null; if (later !== null && later <= now) throw new Refused('bad_request', 'Choose a time that’s still to come.', { field: 'later' });
  const chase = b.chase ? Date.parse(b.chase) : null; if (chase !== null && chase <= now) throw new Refused('bad_request', 'Choose a time that’s still to come.', { field: 'chase' });
  await staying(db, c.mine, [id]); const t = await threadOf(db, c.mine, id) as (Thread & Kept) | null;
  if (!t) {
    // (while it changes over it's in neither place for a moment: what's asked for then would be lost, or not be found)
    if (gen1.isGen1(id) && (await crossedOf(db, c.mine))?.state === 'switching') throw moving();
    if (!gen1.isGen1(id) || !await usesGen1(env, actor)) throw new Refused('not_found'); if (b.flag !== undefined || b.chase !== undefined) throw new Refused('cannot', `That one’s still in the older InFlite, so InFlite can’t ${b.flag !== undefined ? 'flag it' : 'watch for an answer'} here yet.`); const r = await changeThere(c); c.touch(c.mine, 'mail'); return r;
  }
  const before = { unread: t.unread > 0, box: t.box === 'sent' ? 'archive' : t.box, later: isoOr(t.later) ?? null, flag: t.flag !== null, chase: isoOr(t.chase) ?? null }, ops: (D1PreparedStatement | false)[] = [];
  // (one of your own that's been answered by nobody was never in the inbox, and goes back to where it was)
  const back = b.box === 'back', box = back ? t.box === 'bin' ? wasIn(t) : undefined : b.box === 'archive' && !t.lead ? 'sent' : b.box as Exclude<typeof b.box, 'back'>;
  if (box && box !== t.box) {
    // (when it had been put off to stays with it in the Bin, for if it's put back before then)
    ops.push(db.prepare(`UPDATE threads SET box = ?3, binned = ?4, was = ?5, later = CASE WHEN ?6 AND later > ?7 THEN later END WHERE account = ?1 AND id = ?2 AND NOT ${gone()}`).bind(c.mine, id, box, box === 'bin' || box === 'spam' ? now : null, box === 'bin' ? t.box : null, Number(back || box === 'bin'), now));
    // (its senders are remembered for next time, and forgotten when it's taken back out)
    const who = "SELECT DISTINCT from_address FROM messages WHERE account = ?1 AND thread = ?2 AND state = 'received' AND from_address <> ''";
    // (whoever's blocked isn't known any more, though they were let in)
    if (box === 'spam') ops.push(db.prepare(`UPDATE senders SET known = 0 WHERE account = ?1 AND known = 1 AND address IN (${who} AND doubt = 0)`).bind(c.mine, id), db.prepare('UPDATE messages SET fine = 0 WHERE account = ?1 AND thread = ?2 AND fine = 1').bind(c.mine, id), db.prepare(`INSERT INTO unwanted (account, address, at) SELECT ?1, from_address, ?3 FROM (${who} AND doubt = 0) WHERE from_address NOT IN (SELECT address FROM addresses WHERE account = ?1) AND from_address NOT IN (SELECT address FROM mailboxes WHERE account = ?1) AND from_address NOT IN (SELECT address FROM home_addresses WHERE account = ?1) ON CONFLICT DO NOTHING`).bind(c.mine, id, now), ...['bookings', 'occasions', 'parcels', 'bills'].map((x) => db.prepare(`DELETE FROM ${x} WHERE account = ?1 AND message IN (SELECT id FROM messages WHERE account = ?1 AND thread = ?2)`).bind(c.mine, id)));
    else if (box !== 'bin' && (t.box === 'spam' || t.was === 'spam')) ops.push(db.prepare(`DELETE FROM unwanted WHERE account = ?1 AND address IN (${who})`).bind(c.mine, id), db.prepare(`INSERT INTO senders (account, address, known) SELECT ?1, from_address, 1 FROM (${who} AND doubt = 0) WHERE 1 ON CONFLICT (account, address) DO UPDATE SET known = 1`).bind(c.mine, id), db.prepare(`UPDATE messages SET fine = 1 WHERE account = ?1 AND thread = ?2 AND (stranger = 1 OR wary IS NOT NULL)`).bind(c.mine, id));
  }
  if (b.later !== undefined) ops.push(db.prepare("UPDATE threads SET later = ?3, box = CASE WHEN ?3 IS NOT NULL AND box IN ('archive', 'sent') THEN 'inbox' ELSE box END WHERE account = ?1 AND id = ?2 AND box NOT IN ('spam', 'bin')").bind(c.mine, id, later));
  if (b.unread === false) ops.push(db.prepare('UPDATE messages SET unread = 0 WHERE account = ?1 AND thread = ?2 AND unread = 1').bind(c.mine, id), db.prepare('UPDATE threads SET unread = 0 WHERE account = ?1 AND id = ?2').bind(c.mine, id));
  if (b.unread === true && !t.unread && t.lead) ops.push(db.prepare('UPDATE messages SET unread = 1 WHERE account = ?1 AND id = ?2').bind(c.mine, t.lead), db.prepare('UPDATE threads SET unread = 1 WHERE account = ?1 AND id = ?2').bind(c.mine, id));
  if (b.flag !== undefined) ops.push(db.prepare('UPDATE threads SET flag = CASE WHEN ?3 THEN coalesce(flag, ?4) END WHERE account = ?1 AND id = ?2').bind(c.mine, id, b.flag ? 1 : 0, now));
  if (b.chase !== undefined) ops.push(...await chasing(db, c.mine, id, chase));
  // (a mailbox elsewhere knows of the inbox and what's out of it: not of Later, Spam or the Bin)
  const wish = { ...(b.unread === undefined ? {} : { unread: b.unread }), ...(b.box === 'inbox' || b.box === 'archive' ? { box: b.box } : {}) }, tells = Object.keys(wish).length > 0; if (tells) ops.push(...wishes(db, c.mine, [id], wish, now));
  if (ops.length) { await together(db, ops); if (tells) c.later(wished(env, c.mine).catch((e) => broke('marks', e))); c.touch(c.mine, 'mail'); if (box === 'spam' && box !== t.box) c.later(publish(env, c.mine, now).catch((e) => broke('found', e))); }
  const [thread, is] = await Promise.all([oneRow(env, c.mine, id, await ownOf(env, c.mine), await usesGen1(env, actor)), threadOf(db, c.mine, id)]); return { thread, before, ...(is ? { box: placeOf(is.box, is.later, now) } : {}) };
}

/* ---- files ---- */
const INLINE = /^(image\/(png|jpeg|gif|webp|avif|bmp)|audio\/[\w.+-]+|video\/[\w.+-]+|application\/pdf)$/;
const offered = (name: string, mime: string) => { const type = lower(mime).split(';')[0]!.trim().replace('image/jpg', 'image/jpeg'), seen = INLINE.test(type); return { 'content-type': seen ? type : 'application/octet-stream', 'content-disposition': attachmentDisposition(name, seen ? 'inline' : 'attachment'), 'cache-control': 'private, no-store', 'accept-ranges': 'bytes', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cross-origin-resource-policy': 'same-origin', 'content-security-policy': `default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'${type === 'application/pdf' ? "; frame-ancestors 'self'" : '; sandbox'}` }; };
async function file(c: Context<'mail.file', Env>): Promise<Response> {
  const { env, params: { id } } = c, range = c.headers.range, f = await env.DB.prepare('SELECT * FROM files WHERE account = ?1 AND id = ?2').bind(c.mine, id).first<FileRow>();
  if (!f) {
    if (!gen1.isGen1(id) || !await usesGen1(env, c.actor)) throw new Refused('not_found'); const r = await gen1.file(env, c.actor, id, range ? { range } : {});
    return new Response(r.body, { status: r.status, headers: { ...offered(flat(gen1.nameOf(r), 255) || 'attachment', r.headers.get('content-type') ?? ''), ...Object.fromEntries(['content-length', 'content-range'].flatMap((k) => { const v = r.headers.get(k); return v ? [[k, v]] : []; })) } });
  }
  // (what runs, or isn't what it says, isn't handed over at all. The whole message still can be, by whoever knows what they're doing)
  const what = await really(env, f); if (what === 'program' || what === 'unlike') throw new Refused('cannot', what === 'program' ? 'There’s a program in this file, so InFlite doesn’t open it.' : 'This file isn’t what its name says, so InFlite doesn’t open it.');
  if (what === 'macro') { const got = await env.MAIL.get(f.key); if (!got) throw new Refused('not_found'); const b = await without(new Uint8Array(await got.arrayBuffer())).catch(() => { throw new Refused('cannot', 'There’s a program in this file that couldn’t be left out, so InFlite doesn’t open it.'); }); return new Response(b, { headers: { ...offered(plainName(f.name), 'application/octet-stream'), 'accept-ranges': 'none', 'content-length': String(b.length) } }); }
  const headers: Record<string, string> = offered(f.name, f.mime), m = /^bytes=(\d*)-(\d*)$/.exec(range ?? ''), whole = !m || (!m[1] && !m[2]);
  if (whole) { const got = await env.MAIL.get(f.key); if (!got) throw new Refused('not_found'); return new Response(got.body, { headers: { ...headers, 'content-length': String(f.size) } }); }
  const from = m[1] ? Number(m[1]) : Math.max(0, f.size - Number(m[2])), to = m[1] && m[2] ? Math.min(Number(m[2]), f.size - 1) : f.size - 1;
  if (from > to || from >= f.size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${f.size}` } });
  const got = await env.MAIL.get(f.key, { range: { offset: from, length: to - from + 1 } }); if (!got) throw new Refused('not_found');
  return new Response(got.body, { status: 206, headers: { ...headers, 'content-length': String(to - from + 1), 'content-range': `bytes ${from}-${to}/${f.size}` } });
}
/** What a file is: one that came before anybody looked is looked at the beginning of now. What they attached themselves is theirs. */
async function really(env: Env, f: FileRow): Promise<What> {
  if (f.what !== null) return f.what; if (!f.message || !await env.DB.prepare("SELECT 1 FROM messages WHERE account = ?1 AND id = ?2 AND state = 'received'").bind(f.account, f.message).first()) return '';
  const got = await env.MAIL.get(f.key, { range: { offset: 0, length: 4096 } }); if (!got) return ''; const what = whatIs(f.name, new Uint8Array(await got.arrayBuffer()), f.size > 4096);
  await env.DB.prepare('UPDATE files SET what = ?3 WHERE account = ?1 AND id = ?2').bind(f.account, f.id, what).run(); return what;
}
async function attach(c: Context<'mail.attach', Env>): Promise<AnswerOf<'mail.attach'>> {
  const big = () => new Refused('too_big', 'A file sent by mail can be up to 18 MB. Share a bigger one from Files.'); if (Number(c.headers['content-length'] ?? 0) > sending.FILES) throw big();
  const loose = await c.env.DB.prepare('SELECT coalesce(sum(size), 0) AS n FROM files WHERE account = ?1 AND message IS NULL').bind(c.mine).first<number>('n'); if ((loose ?? 0) > 250 * MB) throw new Refused('slow_down', 'There are a lot of files waiting to be sent. Send some, or try again tomorrow.', { retry: 3600 });
  const b = await bytesOf(c.raw, sending.FILES); if (!b) throw big(); if (!b.length) throw new Refused('bad_request', 'That file’s empty.');
  const id = newId('fil'), key = keyOf.file(c.mine, id), name = flat(c.query.name.split(/[\\/]/).pop() ?? '', 255) || 'attachment', mime = /^[\w.+-]+\/[\w.+-]+$/.test(c.query.mime.split(';')[0]!.trim()) ? lower(c.query.mime.split(';')[0]) : 'application/octet-stream';
  await c.env.MAIL.put(key, b); await c.env.DB.prepare('INSERT INTO files (account, id, name, mime, size, key, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)').bind(c.mine, id, name, mime, b.length, key, +c.now).run();
  return { id, size: b.length };
}

const OFF = () => new Refused('busy', 'Mail is off for them, so nothing’s read in.', { retry: 3600 });
/** (every one of them asks first whether they've Mail at all: ./allowed.ts) */
export const handlers: Handlers<'mail', Env> = asked<Handlers<'mail', Env>>({
  ...allowedViews, ...noticeViews, ...olderViews, ...healthViews, ...addressViews, ...senderViews, ...readAllViews, ...stillViews, ...stopViews, ...markViews, ...originalViews, ...wrongViews, ...letterViews, ...crossViews, ...askViews, 'mail.empty': (c) => empty(c, silent), 'mail.erase': erase,
  'mail.list': async (c) => { c.later(known(c.env, c.actor).catch((e) => broke('known', e))); return listFor(c.actor, await list(c)); },
  // (by the first thing said in it, as the person has it here. One that's still in the older InFlite is only said to be there: asking after each would take too long)
  'mail.titles': async (c) => {
    const { results } = await c.env.DB.prepare(`SELECT t.id, (SELECT m.subject FROM messages m WHERE m.account = t.account AND m.thread = t.id ORDER BY m.at LIMIT 1) AS subject FROM threads t WHERE t.account = ?1 AND t.id IN (SELECT value FROM json_each(?2)) AND NOT ${gone('t')}`).bind(c.mine, JSON.stringify(c.body.ids)).all<{ id: string; subject: string | null }>(), had = new Set(results.map((r) => r.id));
    return { titles: [...results.map((r) => ({ id: r.id, title: subjectOf(r.subject ?? '') })), ...c.body.ids.filter((id) => gen1.isGen1(id) && !had.has(id)).map((id) => ({ id, title: 'a conversation in the older InFlite' }))] };
  },
  'mail.thread': async (c) => threadFor(c.actor, await open(c)), 'mail.change': change, 'mail.file': file, 'mail.attach': attach,
  'mail.send': async (c) => {
    await staying(c.env.DB, c.mine, [c.body.id]);
    const { id, leaves, beside } = await sending.send(c.env, c.actor, c.body, +c.now); c.touch(c.mine, 'mail');
    // (prompt, while this is still running; if it's stopped first, the timer sends it within the minute)
    c.later(new Promise((f) => setTimeout(f, holdOf(c.env) + 50)).then(() => sending.leave(c.env, c.mine, id, Date.now())).catch((e) => broke('leave', e))); return { id, leaves: iso(leaves), ...(beside && { beside }) };
  },
  'mail.unsend': async (c) => { const m = await sending.unsend(c.env, c.mine, c.params.id); c.touch(c.mine, 'mail'); return { draft: await shown(c.env, m, (await filesOf(c.env.DB, c.mine, [m.id])).get(m.id)!, true) }; },
  'mail.draft': async (c) => { await staying(c.env.DB, c.mine, [c.params.id]); const r = await sending.draft(c.env, c.actor, c.params.id, c.body, +c.now); c.touch(c.mine, 'mail'); return r; },
  'mail.draft.remove': async (c) => { await sending.undraft(c.env, c.actor, c.params.id, c.query.was); c.touch(c.mine, 'mail'); return ok; },

  'mail.left': async (c) => {
    const { env, mine } = c, [ids, keys] = [c.query.ids, c.query.keys].map((x) => x ? x.split(',') : []) as [string[], string[]];
    const [{ results }, there] = await Promise.all([env.DB.prepare('SELECT id, state FROM messages WHERE account = ?1 AND id IN (SELECT value FROM json_each(?2))').bind(mine, JSON.stringify(ids)).all<{ id: string; state: string }>(), keys.length && gen1.hasGen1(env, c.actor) ? gen1.went(env, c.actor, keys) : null]);
    return { here: results.map((m) => ({ id: m.id, state: m.state === 'sending' ? 'going' as const : m.state === 'draft' || m.state === 'failed' ? 'draft' as const : 'sent' as const })), there };
  },
  'mail.ingest': async (c) => {
    // (it waits where it is, for if Mail's turned on again: it's never counted as read)
    if (!await hasMail(c.env, c.mine)) { await c.raw?.cancel().catch(() => {}); throw OFF(); }
    const { mailbox, uid, seen, sent } = c.query, box = await c.env.DB.prepare('SELECT address, host, state FROM mailboxes WHERE account = ?1 AND id = ?2').bind(c.mine, mailbox).first<{ address: string; host: string | null; state: string }>();
    // (what's still on its way from a mailbox that's been disconnected isn't wanted any more)
    if (box?.state !== 'on') { await c.raw?.cancel().catch(() => {}); throw new Refused('not_found', 'That mailbox isn’t connected.'); }
    const had = await c.env.DB.prepare('SELECT id, thread FROM messages WHERE account = ?1 AND mailbox = ?2 AND uid = ?3').bind(c.mine, mailbox, uid).first<{ id: string; thread: string }>(); if (had) { await c.raw?.cancel().catch(() => {}); return { id: had.thread, fresh: false }; }
    const raw = await bytesOf(c.raw, CONNECTED); if (!raw) throw new Refused('too_big', TOO_BIG); if (!raw.length) throw new Refused('bad_request');
    const r = await arrive(c.env, { account: c.mine, id: newId('msg'), raw, mailbox, uid, seen, sent, envelope: '', host: box.host || box.address || null, zone: await known(c.env, c.actor), now: +c.now });
    // (here already, by an id it no longer has there. The copy in its Sent folder isn't the one that's read and put away)
    if (!r.fresh && !sent) await renamed(c.env, c.mine, mailbox, r.id, uid);
    if (r.fresh) c.touch(c.mine, 'mail'); if (r.tell) c.tell(r.tell); return { id: r.thread, fresh: r.fresh };
  },
  'mail.out': async (c) => { const o = await sending.out(c.env, c.mine, c.params.id, c.query, +c.now); return new Response(o.raw as Uint8Array<ArrayBuffer>, { headers: { 'content-type': 'message/rfc822', 'cache-control': 'no-store', ...(o.copy && { 'x-copy': o.copy }), ...(o.more && { 'x-more': '1' }) } }); },
  'mail.sent': async (c) => { const r = await sending.settled(c.env, c.mine, c.params.id, c.body.ok ? { ok: true } : { ok: false, say: c.body.message ?? 'The mailbox it’s from wouldn’t send it.' }); if (r) { c.touch(c.mine, 'mail'); for (const t of (await toldTo(c.env, c.mine, r)).tell ?? []) c.tell(t); } return ok; },
  'mail.box': async (c) => {
    // (one connected from now on is kept in step from the start, since its page says so first. One that was here before is asked about)
    // (one that's here can still be signed out, or disconnected. No other can begin)
    if (!await mayUse(c.env, c.actor, +c.now) && !await c.env.DB.prepare('SELECT 1 FROM mailboxes WHERE account = ?1 AND id = ?2').bind(c.mine, c.params.id).first()) throw new Refused('not_allowed', NOT_YOURS);
    const db = c.env.DB, address = lower(c.body.address); await db.batch([...replaced(db, c.mine, c.params.id, address), db.prepare("INSERT INTO mailboxes (account, id, address, name, state, host, at, marks, mirror) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, coalesce(?8, 0), coalesce(?8, 0)) ON CONFLICT (account, id) DO UPDATE SET address = CASE WHEN ?3 = '' THEN address ELSE ?3 END, name = coalesce(?4, name), state = ?5, host = coalesce(?6, host), marks = coalesce(?8, marks)").bind(c.mine, c.params.id, address, c.body.name ? flat(c.body.name, 200) : null, c.body.state, c.body.host ? lower(c.body.host) : null, +c.now, c.body.marks === undefined ? null : Number(c.body.marks))]);
    c.touch(c.mine, 'mail'); return ok;
  },
  'mail.export': async (c) => exported(c.env, c.mine, c.query.cursor, c.later),
  'mail.remove': async (c) => { if (c.body?.mailbox) { await unboxed(c.env, c.mine, c.body.mailbox); c.later(publish(c.env, c.mine, +c.now, undefined, true).catch((e) => broke('found', e))); } else await removed(c.env, c.mine); c.touch(c.mine, 'mail'); return ok; },
});
