// Conversations and their messages: keeping them in step, and reading them back as lists and threads.
import { Refused, type AnswerOf } from '@inflite/contract';
import { b64u, iso, marks } from '@inflite/server';
import { proposedTime } from '../reader/time-change.js';
import { clean } from './clean.ts';
import { MB, bodyOf, lower, parsed, type Chip, type Env, type FileRow, type Row, type Who } from './env.ts';
import { inWords } from './plainer.ts';

export type MailRow = AnswerOf<'mail.list'>['threads'][number];
export type MailMessage = AnswerOf<'mail.thread'>['messages'][number];
export type Box = 'inbox' | 'later' | 'sent' | 'drafts' | 'archive' | 'spam' | 'bin';
export interface Thread { account: string; id: string; box: 'inbox' | 'archive' | 'spam' | 'bin' | 'sent'; at: number; woke: number | null; later: number | null; binned: number | null; was: Exclude<Thread['box'], 'bin'> | null; last: string | null; lead: string | null; sent: string | null; count: number; unread: number; files: number }

/** A thread's row, made again from its messages; one with none left has gone. */
export function rethread(db: D1Database, account: string, id: string): D1PreparedStatement[] {
  const of = 'FROM messages m WHERE m.account = ?1 AND m.thread = ?2 AND m.state', newest = 'ORDER BY m.at DESC, m.id DESC LIMIT 1';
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
/** The account's addresses here: its InFlite one first, then those of the mailboxes it's connected. */
export async function owned(env: Env, account: string): Promise<Own[]> {
  const [a, b] = await env.DB.batch<{ address: string; id?: string; name?: string | null; state?: Own['state'] }>([env.DB.prepare('SELECT address FROM addresses WHERE account = ?1').bind(account), env.DB.prepare("SELECT id, address, name, state FROM mailboxes WHERE account = ?1 AND address <> '' ORDER BY at, id").bind(account)]);
  return [...a!.results.map((r): Own => ({ address: r.address, name: null, mailbox: 'inflite', state: 'on' })), ...b!.results.map((r): Own => ({ address: r.address, name: r.name ?? null, mailbox: r.id!, state: r.state! }))];
}

/* ---- lists ---- */
interface Listed { id: string; box: Thread['box']; at: number; later: number | null; binned: number | null; was: Thread['was']; count: number; unread: number; files: number; flag: number | null; last: string; state: Row['state']; subject: string; from_name: string; from_address: string; to_json: string; bulk: number; doubt: number; mailbox: string; preview: string; found: string | null }
const LISTED = `SELECT t.id, t.box, t.at, t.later, t.binned, t.was, t.count, t.unread, t.files, t.flag, t.last, h.state, h.subject, h.from_name, h.from_address, h.to_json, h.bulk, h.doubt, h.mailbox, l.preview,
  (SELECT json_group_array(json_object('id', f.id, 'found', json(f.found))) FROM (SELECT id, found FROM messages WHERE account = t.account AND thread = t.id AND found IS NOT NULL ORDER BY at DESC LIMIT 5) f) AS found`;
const HEAD = 'JOIN messages h ON h.account = t.account AND h.id = coalesce(t.lead, t.last) JOIN messages l ON l.account = t.account AND l.id = t.last';
const bare = (s: string) => { let t = s; for (let i = 0; i < 6; i++) { const n = t.replace(/^\s*(?:re|fwd?|aw|sv|antw)\s*(?:\[\d+\])?\s*:\s*/i, ''); if (n === t) break; t = n; } return t.trim(); };
export const subjectOf = (s: string) => bare(s) || s.trim() || '(No subject)';
const names = (json: string) => { const all = parsed<Who[]>(json, []), one = all[0]; return one ? `To ${one.name || one.address}${all.length > 1 ? ` and ${all.length - 1} more` : ''}` : 'To nobody yet'; };
function chips(json: string | null, last: string): Chip[] {
  const out: Chip[] = []; for (const m of parsed<{ id: string; found: Chip[] }[]>(json, [])) for (const c of m.found ?? []) if ((c.kind !== 'time' || m.id === last) && !out.some((x) => x.kind === c.kind && x.say === c.say)) out.push(c);
  return out.slice(0, 3);
}
function rowOf(t: Listed, many: Map<string, string> | null): MailRow {
  const mine = t.state !== 'received', to = parsed<Who[]>(t.to_json, []), from = mailboxOf(many, t.mailbox), bin = t.box === 'bin', place = bin && t.was ? placeOf(t.was, t.later) : null;
  return {
    id: t.id, subject: subjectOf(t.subject), from: mine ? names(t.to_json) : t.from_name || t.from_address || 'Unknown sender', address: mine ? to[0]?.address ?? '' : t.from_address, preview: t.preview, at: iso(t.at), unread: t.unread > 0, count: t.count,
    labels: [...(t.doubt && !mine ? ['Unverified'] : []), ...(t.bulk && !mine ? ['Updates'] : []), ...(from ? [from] : [])], ...(t.later && (!bin || place === 'later') ? { later: iso(t.later) } : {}), ...(bin && t.binned ? { binned: iso(t.binned) } : {}), ...(place ? { was: place } : {}), ...(t.flag === null ? {} : { flag: true }), files: t.files, found: chips(t.found, t.last),
  };
}
const mailboxOf = (many: Map<string, string> | null, id: string) => many?.get(id);
/** Which mailbox a message is in is worth saying only when there's more than one. */
const several = (own: Own[], also: boolean) => own.length + Number(also) > 1 ? new Map(own.map((o) => [o.mailbox, o.address])) : null;

/** Words someone typed, as a search: each has to be there, and may be only the start of one. */
export function wanted(account: string, q: string): string | null {
  const all = q.replace(/["\0]/g, ' ').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).slice(0, 8);
  return all.length ? [`who : "${account}"`, ...all.map((w) => `{people subject body} : "${w.slice(0, 100)}" *`)].join(' AND ') : null;
}
export interface Ask { box: Box; q?: string; person?: string; limit: number; /** the last row had: its time and id */ after: [number, string] | null; /** another mailbox is shown beside these */ also: boolean; /** only this one of theirs */ mailbox?: string; sort?: 'people' | 'updates'; show?: 'unread' | 'flagged' | 'files' }
export interface Page { rows: { sort: number; row: MailRow }[]; more: boolean }
export async function listed(env: Env, account: string, own: Own[], o: Ask): Promise<Page> {
  // (refused until it's built: all of it, called unread or flagged, would be believed)
  if (o.sort || o.show) throw new Refused('cannot', 'InFlite can’t do that yet.', { field: o.show ? 'show' : 'sort' });
  const many = several(own, o.also), v: unknown[] = [account], use = (x: unknown) => { v.push(x); return `?${v.length}`; }, where = ['t.account = ?1'], now = Date.now();
  if (o.box === 'drafts') return drafts(env, account, o);
  let time = 't.at', id = 't.id', up = false, from = `FROM threads t ${HEAD}`, state = '';
  const looking = !!(o.q || o.person), everywhere = looking && o.box === 'inbox';
  if (o.q) { const m = wanted(account, o.q); if (!m) return { rows: [], more: false }; where.push(`t.id IN (SELECT thread FROM words WHERE words MATCH ${use(m)})`); }
  if (o.person) {
    // (the words find it quickly, near enough; the addresses themselves say)
    const p = lower(o.person), m = wanted(account, p); if (!m) return { rows: [], more: false };
    where.push(`t.id IN (SELECT m.thread FROM words JOIN messages m ON m.account = ?1 AND m.id = words.id WHERE words MATCH ${use(m)} AND instr(m.people, ${use(` ${p} `)}) > 0)`);
  }
  if (o.mailbox) where.push(`EXISTS (SELECT 1 FROM messages b WHERE b.account = ?1 AND b.thread = t.id AND b.mailbox = ${use(o.mailbox)})`);
  if (everywhere) where.push("t.box NOT IN ('spam', 'bin')");
  else if (o.box === 'inbox') where.push(`t.box = 'inbox' AND (t.later IS NULL OR t.later <= ${use(now)})`);
  else if (o.box === 'later') { where.push(`t.later > ${use(now)} AND t.box NOT IN ('spam', 'bin')`); time = 't.later'; up = true; }
  else if (o.box === 'sent') { from = `FROM messages s JOIN threads t ON t.account = s.account AND t.id = s.thread AND t.sent = s.id JOIN messages h ON h.account = s.account AND h.id = s.id JOIN messages l ON l.account = s.account AND l.id = s.id`; where.push("s.account = ?1 AND s.state IN ('sending', 'sent', 'failed') AND t.box NOT IN ('spam', 'bin')"); time = 's.at'; state = ', s.at AS sort'; }
  else { where.push(`t.box = ${use(o.box)}`); if (o.box === 'bin') { where.push(`NOT ${gone('t')}`); time = 'coalesce(t.binned, t.at)'; } }
  if (o.after) { const a = use(o.after[0]), b = use(o.after[1]); where.push(`(${time} ${up ? '>' : '<'} ${a} OR (${time} = ${a} AND ${id} ${up ? '>' : '<'} ${b}))`); }
  const { results } = await env.DB.prepare(`${LISTED}${state || `, ${time} AS sort`} ${from} WHERE ${where.join(' AND ')} ORDER BY ${time} ${up ? 'ASC' : 'DESC'}, ${id} ${up ? 'ASC' : 'DESC'} LIMIT ${use(o.limit + 1)}`).bind(...v).all<Listed & { sort: number }>();
  return { more: results.length > o.limit, rows: results.slice(0, o.limit).map((r) => ({ sort: r.sort, row: { ...rowOf(r, many), ...(o.box === 'sent' ? { at: iso(r.sort) } : {}) } })) };
}
async function drafts(env: Env, account: string, o: Ask): Promise<Page> {
  const words = o.q ? o.q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8) : [], v: unknown[] = [account], use = (x: unknown) => { v.push(x); return `?${v.length}`; };
  const where = ["m.account = ?1 AND m.state = 'draft'", ...words.map((w) => `instr(lower(m.subject || ' ' || m.preview || ' ' || m.to_json), ${use(w)}) > 0`), ...(o.person ? [`instr(m.people, ${use(` ${lower(o.person)} `)}) > 0`] : []), ...(o.mailbox ? [`m.mailbox = ${use(o.mailbox)}`] : [])];
  if (o.after) { const a = use(o.after[0]), b = use(o.after[1]); where.push(`(m.at < ${a} OR (m.at = ${a} AND m.id < ${b}))`); }
  const { results } = await env.DB.prepare(`SELECT m.* FROM messages m WHERE ${where.join(' AND ')} ORDER BY m.at DESC, m.id DESC LIMIT ${use(o.limit + 1)}`).bind(...v).all<Row>();
  return { more: results.length > o.limit, rows: results.slice(0, o.limit).map((m) => ({ sort: m.at, row: draftRow(m) })) };
}
const draftRow = (m: Row): MailRow => ({ id: m.id, subject: subjectOf(m.subject), from: names(m.to_json), address: parsed<Who[]>(m.to_json, [])[0]?.address ?? '', preview: m.preview, at: iso(m.at), unread: false, count: 1, labels: ['Draft'], files: m.files, found: [] });
export const unreadOf = async (env: Env, account: string) => (await env.DB.prepare("SELECT count(*) AS n FROM threads WHERE account = ?1 AND box = 'inbox' AND unread > 0 AND (later IS NULL OR later <= ?2)").bind(account, Date.now()).first<{ n: number }>())?.n ?? 0;
export async function oneRow(env: Env, account: string, id: string, own: Own[], also: boolean): Promise<MailRow> {
  const r = await env.DB.prepare(`${LISTED} FROM threads t ${HEAD} WHERE t.account = ?1 AND t.id = ?2 AND NOT ${gone('t')}`).bind(account, id).first<Listed>(); if (!r) throw new Refused('not_found');
  return rowOf(r, several(own, also));
}

/* ---- one conversation ---- */
const PAGE = 40, HEAVY = 6_000_000, PICTURE = 1.5 * MB, PICTURES = 4 * MB, SHOWN = /^image\/(png|jpeg|jpg|gif|webp|avif|bmp)$/;
/** What it passed on is part of what was sent: it's shown whole. */
const passed = (w: Awaited<ReturnType<typeof bodyOf>>['written']) => w?.quote === 'forward';
/** One message as it's shown. `room` is what's left for pictures in this answer. */
export async function shown(env: Env, m: Row, files: FileRow[], images: boolean, room = { left: PICTURES }): Promise<MailMessage> {
  const b = await bodyOf(env, m), mine = m.state !== 'received', html = mine && !(m.state === 'sent' && passed(b.written)) ? b.written?.html ?? (b.written ? '' : b.html) : b.html, pictures = new Map<string, string>();
  if (/\bcid:/i.test(html)) for (const f of files) {
    if (!f.cid || !SHOWN.test(f.mime) || f.size > PICTURE || f.size > room.left) continue; const got = await env.MAIL.get(f.key); if (!got) continue;
    room.left -= f.size; pictures.set(f.cid, `data:${f.mime.replace('/jpg', '/jpeg')};base64,${plain64(new Uint8Array(await got.arrayBuffer()))}`);
  }
  const safe = html.trim() ? clean(html, { images: images || mine, picture: (cid) => pictures.get(cid) ?? null }) : null, text = mine && b.written && m.state !== 'sent' ? b.written.text : b.text;
  const bcc = parsed<Who[]>(m.bcc_json, []);
  return {
    id: m.id, from: { name: m.from_name, address: m.from_address }, to: parsed<Who[]>(m.to_json, []), cc: parsed<Who[]>(m.cc_json, []), ...(bcc.length ? { bcc } : {}), ...(m.reply_to && m.reply_to !== m.from_address ? { replyTo: m.reply_to } : {}), subject: m.subject, at: iso(m.at),
    html: safe?.html || null, text: text.trim() ? text : html ? inWords(html) : '', images: safe?.images ?? 'none', files: files.filter((f) => !f.cid || !safe?.used.has(f.cid)).map((f) => ({ id: f.id, name: f.name, mime: f.mime, size: f.size })),
    state: m.state, ...(m.problem ? { problem: m.problem } : {}), ...(m.state === 'sending' && m.leaves && !m.claimed ? { leaves: iso(m.leaves) } : {}), ...(b.written?.reply ? { reply: b.written.reply } : {}), ...(b.written?.quote ? { quote: b.written.quote } : {}),
  };
}
const plain64 = (b: Uint8Array) => { const s = b64u(b).replaceAll('-', '+').replaceAll('_', '/'); return s + '='.repeat((4 - s.length % 4) % 4); };
export async function thread(env: Env, account: string, id: string, own: Own[], o: { images: boolean; older?: string; also: boolean }): Promise<AnswerOf<'mail.thread'>> {
  const t = await threadOf(env.DB, account, id);
  if (!t) { const d = await messageOf(env.DB, account, id); if (d?.state !== 'draft') throw new Refused('not_found'); return { thread: draftRow(d), messages: [await shown(env, d, (await filesOf(env.DB, account, [id])).get(id)!, o.images)], older: null }; }
  const from = o.older ? /^(\d{1,15})\.([\w-]{1,100})$/.exec(o.older) : null; if (o.older && !from) throw new Refused('bad_request');
  const [row, { results }] = await Promise.all([oneRow(env, account, id, own, o.also), env.DB.prepare(`SELECT * FROM messages WHERE account = ?1 AND thread = ?2${from ? ' AND (at < ?4 OR (at = ?4 AND id < ?5))' : ''} ORDER BY at DESC, id DESC LIMIT ?3`).bind(account, id, PAGE + 1, ...(from ? [Number(from[1]), from[2]!] : [])).all<Row>()]);
  const files = await filesOf(env.DB, account, results.slice(0, PAGE).map((m) => m.id)), out: MailMessage[] = [], room = { left: PICTURES }; let heavy = 0, i = 0;
  // (the newest first, a few at a time and big ones alone, until there's as much as one answer should hold)
  while (i < Math.min(PAGE, results.length) && (heavy < HEAVY || !i)) { let n = 1, size = results[i]!.size; while (n < 5 && i + n < Math.min(PAGE, results.length) && (size += results[i + n]!.size) < HEAVY) n++; const some = await Promise.all(results.slice(i, i += n).map((m) => shown(env, m, files.get(m.id)!, o.images, room))); for (const m of some) heavy += (m.html?.length ?? 0) + m.text.length; out.push(...some); }
  const last = results[out.length - 1]; return { thread: row, messages: out.reverse(), older: last && results.length > out.length ? `${last.at}.${last.id}` : null };
}

/** A time proposed in the newest message, which only counts while nobody has answered it. */
export const timeIn = (m: { id: string; preview: string }): Chip | null => { const t = proposedTime({ id: m.id, folder: 'inbox', snippet: m.preview }); return t ? { kind: 'time', say: `Suggests ${t.time}` } : null; };
