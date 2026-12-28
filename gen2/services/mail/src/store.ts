// Conversations and their messages: keeping them in step, and reading them back as lists and threads.
import type { Wary } from './guard.ts';
import { Refused, type AnswerOf } from '@inflite/contract';
import { b64u, iso, marks } from '@inflite/server';
import { proposedTime } from '../reader/time-change.js';
import { clean } from './clean.ts';
import { MB, bodyOf, lower, parsed, type Chip, type Env, type FileRow, type Row, type Who } from './env.ts';
import { inWords } from './plainer.ts';
import { sought, withOne } from './search.ts';
import { pictured } from './senders.ts';

export type MailRow = AnswerOf<'mail.list'>['threads'][number];
export type MailMessage = AnswerOf<'mail.thread'>['messages'][number];
export type Box = 'inbox' | 'later' | 'sent' | 'drafts' | 'archive' | 'spam' | 'bin';
export interface Thread { account: string; id: string; box: 'inbox' | 'archive' | 'spam' | 'bin' | 'sent'; at: number; woke: number | null; later: number | null; binned: number | null; was: Exclude<Thread['box'], 'bin'> | null; last: string | null; lead: string | null; sent: string | null; count: number; unread: number; files: number }

/** Messages by their conversation. (Named wherever it's looked up for many: this database guesses that reading all of someone's messages each time is quicker) */
export const THREADED = 'INDEXED BY messages_thread';
/** A thread's row, made again from its messages; one with none left has gone. */
export function rethread(db: D1Database, account: string, id: string): D1PreparedStatement[] {
  const of = `FROM messages m ${THREADED} WHERE m.account = ?1 AND m.thread = ?2 AND m.state`, newest = 'ORDER BY m.at DESC, m.id DESC LIMIT 1';
  return [
    db.prepare(`UPDATE threads SET last = (SELECT m.id ${of} <> 'draft' ${newest}), lead = (SELECT m.id ${of} = 'received' ${newest}), sent = (SELECT m.id ${of} IN ('sending', 'sent', 'failed') ${newest}),
      count = (SELECT count(*) ${of} <> 'draft'), unread = (SELECT count(*) ${of} = 'received' AND m.unread = 1), files = (SELECT coalesce(sum(m.files), 0) ${of} <> 'draft'), at = max(coalesce(woke, 0), coalesce((SELECT max(m.at) ${of} <> 'draft'), at))
      WHERE account = ?1 AND id = ?2`).bind(account, id),
    db.prepare('DELETE FROM threads WHERE account = ?1 AND id = ?2 AND count = 0').bind(account, id),
  ];
}
/** What's been removed for good has gone, though what's stored of it may be a moment longer going: `binned` is 0, and nothing here finds it. */
export const gone = (t = 'threads') => `(${t}.box = 'bin' AND ${t}.binned IS 0)`;
export const threadOf = (db: D1Database, account: string, id: string) => db.prepare(`SELECT * FROM threads WHERE account = ?1 AND id = ?2 AND NOT ${gone()}`).bind(account, id).first<Thread>();
/** Where a conversation is, as the boxes are named: one put off isn't in the inbox until its time. */
export const placeOf = <B extends Thread['box']>(box: B, later: number | null, now = Date.now()): B | 'later' => box === 'inbox' && later !== null && later > now ? 'later' : box;
export const messageOf = (db: D1Database, account: string, id: string) => db.prepare('SELECT * FROM messages WHERE account = ?1 AND id = ?2').bind(account, id).first<Row>();
export async function filesOf(db: D1Database, account: string, messages: string[]): Promise<Map<string, FileRow[]>> {
  const by = new Map<string, FileRow[]>(messages.map((m) => [m, []]));
  for (let i = 0; i < messages.length; i += 90) { const some = messages.slice(i, i + 90); for (const f of (await db.prepare(`SELECT * FROM files WHERE account = ?1 AND message IN (${marks(some.length, 2)}) ORDER BY pos, id`).bind(account, ...some).all<FileRow>()).results) by.get(f.message!)!.push(f); }
  return by;
}

/* ---- addresses ---- */
export interface Own { address: string; name: string | null; mailbox: string; state: 'on' | 'signed-out' }

/* ---- lists ---- */
/** One of theirs, as its list needs it: `home` when it's on a domain that's all one person's. */
type Mine = Own & { home?: boolean };
interface Listed { id: string; box: Thread['box']; at: number; later: number | null; binned: number | null; was: Thread['was']; count: number; unread: number; files: number; flag: number | null; chase: number | null; quiet: number | null; last: string; state: Row['state']; subject: string; from_name: string; from_address: string; to_json: string; news: number; doubt: number; mailbox: string; came: string | null; preview: string; found: string | null; stranger: number; wary: string | null }
/** Whether a conversation is an update rather than a person's: as its newest message that came was put, or as it says of itself. `h` is that message. */
export const NEWS = 'coalesce(h.news, h.bulk)';
const LISTED = `SELECT t.id, t.box, t.at, t.later, t.binned, t.was, t.count, t.unread, t.files, t.flag, t.chase, t.quiet, t.last, h.state, h.subject, h.from_name, h.from_address, h.to_json, ${NEWS} AS news, h.doubt, h.mailbox, h.came, CASE h.fine WHEN 0 THEN h.wary END AS wary, h.stranger = 1 AND h.fine = 0 AND t.sent IS NULL AS stranger, l.preview,
  (SELECT json_group_array(json_object('id', f.id, 'found', json(f.found))) FROM (SELECT id, found FROM messages WHERE account = t.account AND thread = t.id AND found IS NOT NULL ORDER BY at DESC LIMIT 5) f) AS found`;
/** Conversations, each with that message. */
export const LED = 'FROM threads t JOIN messages h ON h.account = t.account AND h.id = coalesce(t.lead, t.last)';
const HEAD = `${LED} JOIN messages l ON l.account = t.account AND l.id = t.last`;
const bare = (s: string) => { let t = s; for (let i = 0; i < 6; i++) { const n = t.replace(/^\s*(?:re|fwd?|aw|sv|antw)\s*(?:\[\d+\])?\s*:\s*/i, ''); if (n === t) break; t = n; } return t.trim(); };
export const subjectOf = (s: string) => bare(s) || s.trim() || '(No subject)';
const names = (json: string) => { const all = parsed<Who[]>(json, []), one = all[0]; return one ? `To ${one.name || one.address}${all.length > 1 ? ` and ${all.length - 1} more` : ''}` : 'To nobody yet'; };
function chips(json: string | null, last: string): Chip[] {
  const out: Chip[] = []; for (const m of parsed<{ id: string; found: Chip[] }[]>(json, [])) for (const c of m.found ?? []) if (!c.wrong && (c.kind !== 'time' || m.id === last) && !out.some((x) => x.kind === c.kind && x.say === c.say)) out.push(c);
  return out.slice(0, 3);
}
/** What's wrong with one, when something is. (A name that's somebody else's as well is only said on the letter) */
const waryOf = (json: string | null): Wary | null => { const w = parsed<Wary | null>(json, null); return w && w.is !== 'namesake' ? w : null; };
function rowOf(t: Listed, own: Mine[], also: boolean): MailRow {
  const mine = t.state !== 'received', to = parsed<Who[]>(t.to_json, []), news = !!t.news && !mine, from = reached(t, own, also), bin = t.box === 'bin', place = bin && t.was ? placeOf(t.was, t.later) : null;
  return {
    id: t.id, subject: subjectOf(t.subject), from: mine ? names(t.to_json) : t.from_name || t.from_address || 'Unknown sender', address: mine ? to[0]?.address ?? '' : t.from_address, preview: t.preview, at: iso(t.at), unread: t.unread > 0, count: t.count,
    labels: [...(t.doubt && !mine ? ['Unverified'] : []), ...(news ? ['Updates'] : []), ...(t.quiet !== null && t.box === 'inbox' ? ['No answer yet'] : []), ...(from ? [from] : [])], ...(t.later && (!bin || place === 'later') ? { later: iso(t.later) } : {}), ...(bin && t.binned ? { binned: iso(t.binned) } : {}), ...(place ? { was: place } : {}), ...(t.flag === null ? {} : { flag: true }), ...(news ? { news } : {}), ...(t.chase === null ? {} : { waits: iso(t.chase) }), files: t.files, found: chips(t.found, t.last), ...(t.stranger && !mine ? { stranger: true } : {}), ...(!mine && waryOf(t.wary) ? { wary: true } : {}),
  };
}
/** The address one came to, or went from: worth saying when there's more than one, or it's none of theirs (all that comes to someone's own domain can be kept). Mail from before that was written down came to the one its mailbox had. */
function reached(t: Pick<Listed, 'state' | 'came' | 'from_address' | 'mailbox'>, own: Mine[], also: boolean): string | undefined {
  const inIt = own.find((o) => o.mailbox === t.mailbox && !o.home)?.address, it = t.state === 'received' ? t.came ?? inIt : t.mailbox === 'inflite' || own.some((o) => o.address === t.from_address) ? t.from_address : inIt;
  return own.length + Number(also) > 1 || !own.some((o) => o.address === it) ? it : undefined;
}

export interface Ask { box: Box; q?: string; person?: string; limit: number; /** the last row had: its time and id */ after: [number, string] | null; /** another mailbox is shown beside these */ also: boolean; /** only this one of theirs, by its mailbox and what it's called */ mailbox?: string; address?: string; sort?: 'people' | 'updates'; show?: 'unread' | 'flagged' | 'files'; /** only those who are new to them, or only the rest */ strangers?: boolean }
export interface Page { rows: { sort: number; row: MailRow }[]; more: boolean }
/** In the inbox now: not what's been put off. */
export const inboxed = (now: string) => `t.box = 'inbox' AND (t.later IS NULL OR t.later <= ${now})`;
/** A message `b` that came to one of their addresses, or went from it. One read in from a mailbox elsewhere is that mailbox's, whoever it's to. */
export function atAddress(own: Mine[], o: { mailbox?: string; address?: string }, use: (x: unknown) => string): string {
  if (!o.address) return `b.mailbox = ${use(o.mailbox)}`; const it = own.find((x) => x.address === o.address), a = use(o.address), here = o.mailbox === 'inflite';
  return `(b.came = ${a} OR instr(coalesce(b.also, ''), ${use(JSON.stringify(o.address))}) > 0 OR ${here ? `(b.state <> 'received' AND b.from_address = ${a})${it?.home ? '' : " OR (b.state = 'received' AND b.mailbox = 'inflite' AND b.came IS NULL)"}` : `b.mailbox = ${use(o.mailbox)}`})`;
}
export async function listed(env: Env, account: string, own: Mine[], o: Ask): Promise<Page> {
  const v: unknown[] = [account], use = (x: unknown) => { v.push(x); return `?${v.length}`; }, where = ['t.account = ?1'], none: Page = { rows: [], more: false };
  if (o.box === 'drafts') return drafts(env, account, o);
  const said = o.q ? await sought(env, account, o.q, use) : null; if (o.q && !said) return none; if (said) where.push(...said.where);
  if (o.person) { const p = withOne(account, lower(o.person), use); if (!p) return none; where.push(p); }
  // (looking from the inbox is looking everywhere, but for Spam and the Bin. `up`: soonest first, whichever box “in:” names)
  const box = said?.box ?? ((o.q || o.person) && o.box === 'inbox' ? null : o.box), up = o.box === 'later'; let time = 't.at', from = HEAD;
  if (o.mailbox) where.push(`EXISTS (SELECT 1 FROM messages b ${THREADED} WHERE b.account = ?1 AND b.thread = t.id AND ${atAddress(own, o, use)})`);
  if (o.sort) where.push(`${NEWS} = ${Number(o.sort === 'updates')}`); if (o.show) where.push({ unread: 't.unread > 0', flagged: 't.flag IS NOT NULL', files: 't.files > 0' }[o.show]);
  if (o.strangers !== undefined) where.push(`${o.strangers ? '' : 'NOT '}(h.stranger = 1 AND h.fine = 0 AND h.state = 'received' AND t.sent IS NULL)`);
  if (!box) where.push("t.box NOT IN ('spam', 'bin')");
  else if (box === 'inbox') where.push(inboxed(use(Date.now())));
  else if (box === 'later') { where.push(`t.later > ${use(Date.now())} AND t.box NOT IN ('spam', 'bin')`); time = 't.later'; }
  else if (box === 'sent') { from = `FROM messages s JOIN threads t ON t.account = s.account AND t.id = s.thread AND t.sent = s.id JOIN messages h ON h.account = s.account AND h.id = s.id JOIN messages l ON l.account = s.account AND l.id = s.id`; where.push("s.account = ?1 AND s.state IN ('sending', 'sent', 'failed') AND t.box NOT IN ('spam', 'bin')"); time = 's.at'; }
  else { where.push(`t.box = ${use(box)}`); if (box === 'bin') { where.push(`NOT ${gone('t')}`); time = 'coalesce(t.binned, t.at)'; } }
  if (o.after) { const a = use(o.after[0]), b = use(o.after[1]); where.push(`(${time} ${up ? '>' : '<'} ${a} OR (${time} = ${a} AND t.id ${up ? '>' : '<'} ${b}))`); }
  const { results } = await env.DB.prepare(`${LISTED}, ${time} AS sort ${from} WHERE ${where.join(' AND ')} ORDER BY ${time} ${up ? 'ASC' : 'DESC'}, t.id ${up ? 'ASC' : 'DESC'} LIMIT ${use(o.limit + 1)}`).bind(...v).all<Listed & { sort: number }>();
  return { more: results.length > o.limit, rows: results.slice(0, o.limit).map((r) => ({ sort: r.sort, row: { ...rowOf(r, own, o.also), ...(box === 'sent' ? { at: iso(r.sort) } : {}) } })) };
}
async function drafts(env: Env, account: string, o: Ask): Promise<Page> {
  const v: unknown[] = [account], use = (x: unknown) => { v.push(x); return `?${v.length}`; }, where = ["m.account = ?1 AND m.state = 'draft'"], none: Page = { rows: [], more: false };
  // (nobody's sent one, so there's nothing to have read, or flagged, and none is an update)
  if (o.sort === 'updates' || o.show === 'unread' || o.show === 'flagged') return none; if (o.show) where.push('m.files > 0');
  const said = o.q ? await sought(env, account, o.q, use, true) : null; if (o.q && !said) return none; if (said) where.push(...said.where);
  if (o.person) where.push(`instr(m.people, ${use(` ${lower(o.person)} `)}) > 0`); if (o.mailbox) where.push(o.address ? `m.from_address = ${use(o.address)}` : `m.mailbox = ${use(o.mailbox)}`);
  if (o.after) { const a = use(o.after[0]), b = use(o.after[1]); where.push(`(m.at < ${a} OR (m.at = ${a} AND m.id < ${b}))`); }
  const { results } = await env.DB.prepare(`SELECT m.* FROM messages m WHERE ${where.join(' AND ')} ORDER BY m.at DESC, m.id DESC LIMIT ${use(o.limit + 1)}`).bind(...v).all<Row>();
  return { more: results.length > o.limit, rows: results.slice(0, o.limit).map((m) => ({ sort: m.at, row: draftRow(m) })) };
}
const draftRow = (m: Row): MailRow => ({ id: m.id, subject: subjectOf(m.subject), from: names(m.to_json), address: parsed<Who[]>(m.to_json, [])[0]?.address ?? '', preview: m.preview, at: iso(m.at), unread: false, count: 1, labels: ['Draft'], files: m.files, found: [] });
export const unreadOf = async (env: Env, account: string) => (await env.DB.prepare("SELECT count(*) AS n FROM threads WHERE account = ?1 AND box = 'inbox' AND unread > 0 AND (later IS NULL OR later <= ?2)").bind(account, Date.now()).first<{ n: number }>())?.n ?? 0;
export async function oneRow(env: Env, account: string, id: string, own: Mine[], also: boolean): Promise<MailRow> {
  const r = await env.DB.prepare(`${LISTED} ${HEAD} WHERE t.account = ?1 AND t.id = ?2 AND NOT ${gone('t')}`).bind(account, id).first<Listed>(); if (!r) throw new Refused('not_found');
  return rowOf(r, own, also);
}

/* ---- one conversation ---- */
const PAGE = 40, HEAVY = 6_000_000, PICTURE = 1.5 * MB, PICTURES = 4 * MB, SHOWN = /^image\/(png|jpeg|jpg|gif|webp|avif|bmp)$/;
/** What it passed on is part of what was sent: it's shown whole. */
const passed = (w: Awaited<ReturnType<typeof bodyOf>>['written']) => w?.quote === 'forward';
/** One message as it's shown. `room` is what's left for pictures in this answer. */
export async function shown(env: Env, m: Row, files: FileRow[], images: boolean, room = { left: PICTURES }): Promise<MailMessage> {
  const b = await bodyOf(env, m), mine = m.state !== 'received', typed = mine && !!b.written && !(m.state === 'sent' && passed(b.written)), html = typed ? b.written!.html ?? '' : b.html, pictures = new Map<string, string>();
  if (/\bcid:/i.test(html)) for (const f of files) {
    if (!f.cid || !SHOWN.test(f.mime) || f.size > PICTURE || f.size > room.left) continue; const got = await env.MAIL.get(f.key); if (!got) continue;
    room.left -= f.size; pictures.set(f.cid, `data:${f.mime.replace('/jpg', '/jpeg')};base64,${plain64(new Uint8Array(await got.arrayBuffer()))}`);
  }
  // (what was typed here is all theirs. One sent from another app holds what it answers, and that sender's pictures with it)
  const safe = html.trim() ? clean(html, { images: images || typed, picture: (cid) => pictures.get(cid) ?? null }) : null, text = mine && b.written && m.state !== 'sent' ? b.written.text : b.card ? `${b.text.slice(0, b.card.text[0]).trimEnd()}${b.text.slice(b.card.text[1])}`.trim() : b.text;
  const bcc = parsed<Who[]>(m.bcc_json, []);
  return {
    id: m.id, from: { name: m.from_name, address: m.from_address }, to: parsed<Who[]>(m.to_json, []), cc: parsed<Who[]>(m.cc_json, []), ...(bcc.length ? { bcc } : {}), ...(m.reply_to && m.reply_to !== m.from_address ? { replyTo: m.reply_to } : {}), subject: m.subject, at: iso(m.at),
    html: safe?.html || null, text: text.trim() ? text : html ? inWords(html) : '', images: safe?.images ?? 'none', files: files.filter((f) => !f.cid || !safe?.used.has(f.cid)).map((f) => ({ id: f.id, name: f.name, mime: f.mime, size: f.size, ...(f.what ? { what: f.what } : {}) })),
    state: m.state, ...(m.doubt && !mine ? { unproved: true } : {}), ...(m.stranger && !m.fine && !mine ? { stranger: true } : {}), ...(m.wary && !m.fine && !mine ? { wary: parsed<Wary | undefined>(m.wary, undefined) } : {}), ...(m.problem ? { problem: m.problem } : {}), ...(m.state === 'sending' && m.leaves && !m.claimed ? { leaves: iso(m.leaves) } : {}), ...(b.written?.reply ? { reply: b.written.reply } : {}), ...(b.written?.quote ? { quote: b.written.quote } : {}), ...(b.written?.plan ? { plan: b.written.plan } : {}),
    ...(m.state === 'draft' ? { ...(m.chase ? { chase: iso(m.chase) } : {}), ...(m.sign === 0 ? { sign: false } : {}), ...(m.older ? { older: m.older } : {}) } : mine ? {} : { ...(m.came ? { came: m.came } : {}), ...(m.proved === null ? {} : { proved: !!m.proved }), ...(m.raw ? { original: true } : {}) }),
  };
}
const plain64 = (b: Uint8Array) => { const s = b64u(b).replaceAll('-', '+').replaceAll('_', '/'); return s + '='.repeat((4 - s.length % 4) % 4); };
export async function thread(env: Env, account: string, id: string, own: Mine[], o: { images: boolean; older?: string; also: boolean }): Promise<AnswerOf<'mail.thread'>> {
  const t = await threadOf(env.DB, account, id);
  if (!t) { const d = await messageOf(env.DB, account, id); if (d?.state !== 'draft') throw new Refused('not_found'); return { thread: draftRow(d), messages: [await shown(env, d, (await filesOf(env.DB, account, [id])).get(id)!, o.images)], older: null }; }
  const from = o.older ? /^(\d{1,15})\.([\w-]{1,100})$/.exec(o.older) : null; if (o.older && !from) throw new Refused('bad_request');
  const [row, { results }] = await Promise.all([oneRow(env, account, id, own, o.also), env.DB.prepare(`SELECT * FROM messages WHERE account = ?1 AND thread = ?2${from ? ' AND (at < ?4 OR (at = ?4 AND id < ?5))' : ''} ORDER BY at DESC, id DESC LIMIT ?3`).bind(account, id, PAGE + 1, ...(from ? [Number(from[1]), from[2]!] : [])).all<Row>()]);
  const files = await filesOf(env.DB, account, results.slice(0, PAGE).map((m) => m.id)), out: MailMessage[] = [], room = { left: PICTURES }; let heavy = 0, i = 0;
  // (the newest first, a few at a time and big ones alone, until there's as much as one answer should hold)
  // (those from someone whose pictures they always want are shown without asking)
  const always = o.images ? null : await pictured(env.DB, account, results);
  while (i < Math.min(PAGE, results.length) && (heavy < HEAVY || !i)) { let n = 1, size = results[i]!.size; while (n < 5 && i + n < Math.min(PAGE, results.length) && (size += results[i + n]!.size) < HEAVY) n++; const some = await Promise.all(results.slice(i, i += n).map((m) => shown(env, m, files.get(m.id)!, o.images || !!always?.has(m.id), room))); for (const m of some) heavy += (m.html?.length ?? 0) + m.text.length; out.push(...some); }
  const last = results[out.length - 1]; return { thread: row, messages: out.reverse(), older: last && results.length > out.length ? `${last.at}.${last.id}` : null };
}

/** A time proposed in the newest message, which only counts while nobody has answered it. */
export const timeIn = (m: { id: string; preview: string }): Chip | null => { const t = proposedTime({ id: m.id, folder: 'inbox', snippet: m.preview }); return t ? { kind: 'time', say: `Suggests ${t.time}` } : null; };
