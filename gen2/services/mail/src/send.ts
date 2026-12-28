// Writing and sending. A message waits here a few seconds so that it can be taken back, then leaves by the mailbox it's
// from: Cloudflare for InFlite addresses, live (which has the sign-in) for a connected one, Gen 1's Mail for the owner's
// first one. Each leaves once: it's claimed before it's handed over, and one whose fate isn't known is never sent again
// by itself.
import { Refused, type Actor, type BodyOf, type FoundJob } from '@inflite/contract';
import { hashText, iso, keep, marks, newId, reveal, together } from '@inflite/server';
import { withQuote } from '../reader/quote.js';
import { snippet } from '../reader/read.js';
import { noChoice, ownOf, type Held } from './addresses.ts';
import { UNSENT, hasMail, toldTo } from './allowed.ts';
import { asking, cardOf, closed, ended, fileOf, fits, next, unasked, went } from './asks.ts';
import { dueAt, waits } from './chase.ts';
import { clean, laidOut } from './clean.ts';
import * as gen1 from './gen1box.ts';
import { clock, dayOf, letter, list } from './look.ts';
import { flat, idOf, letterId, write } from './mime.ts';
import { usesGen1 } from './old/index.ts';
import { indexed, peopleIn } from './receive.ts';
import { metNow, wrote } from './senders.ts';
import { filesOf, messageOf, rethread, threadOf, type Own } from './store.ts';
import { DAY, MB, MIN, binned, bodyOf, broke, holdOf, keyOf, lower, parsed, type Body, type Env, type FileRow, type Row, type Who } from './env.ts';
import { inWords } from './plainer.ts';

/** Everything together, files and all: 25 MB once it's written out for sending, which makes files a third bigger. */
export const FILES = 18 * MB; const TODAY = 200, UNSURE = 'InFlite couldn’t confirm it was sent. Check it didn’t arrive before you send it again.';
type Compose = Partial<BodyOf<'mail.send'>>;
const good = (id: string) => { if (!/^[A-Za-z0-9][A-Za-z0-9_-]{7,79}$/.test(id)) throw new Refused('bad_request', 'That draft’s id isn’t right.', { field: 'id' }); return id; };

/* ---- what it's made from ---- */
type Quoting = NonNullable<Compose['quote']>;
interface Answered { reply: string | null; refs: string[]; thread: string | null; mailbox: string; /** which of their addresses it was to, or from */ at: string | null; quote: gen1.Quote & { say?: string }; of: string | null }
const named = (w: Who) => w.name ? `${w.name} <${w.address}>` : w.address, dated = (at: number, zone: string) => { const d = new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at), p = (t: string) => d.find((x) => x.type === t)?.value ?? ''; return `${p('day')} ${p('month')} ${p('year')} at ${p('hour')}:${p('minute')}`; };
const said = (at: number, zone: string, from: Who) => `On ${dated(at, zone)}, ${named(from)} wrote:`, passed = (at: number, zone: string, from: Who, subject: string, to: string[]) => `Begin forwarded message:\n\nFrom: ${named(from)}\nSubject: ${subject}\nDate: ${dated(at, zone)}\nTo: ${to.join(', ')}`;
/** The same, as it's put above their words: Maya, Thursday 7 January at 18:42. */
const wrote_ = (at: number, zone: string, from: Who) => `${from.name || from.address}, ${dayOf(at, zone)} at ${clock(at, zone)}`;
// (how theirs is to look stays behind: a style sheet is for the whole page, so it could hide what's written above it)
const quotable = (html: string, text: string) => html.trim() ? clean(html, { images: false, picture: () => null }).html.replace(/<style\b[\s\S]*?<\/style>/gi, '') : laidOut(text);
/** The message being answered; null when it's gone since, and what was written still goes. Its pictures from the web are left behind: they'd tell its sender whenever the answer was opened. */
async function answered(env: Env, a: Actor, id: string, older: boolean, forward = false): Promise<Answered | null> {
  // (one from the first generation is looked for here first: it goes by the same name once it's moved)
  const it = await messageOf(env.DB, a.account, id);
  if (!it && gen1.isGen1(id)) {
    if (!older) return null; const m = await gen1.full(env, a, id).catch((e) => { if (e instanceof Refused && e.code === 'not_found') return null; throw e; }); if (!m) return null; const from = { name: m.from?.name ?? '', address: lower(m.from?.email) }, own = idOf(m.messageId ?? '') || null;
    return { reply: own, refs: refsOf(m.references, own), thread: null, mailbox: 'gen1', at: lower(m.mailbox) || null, quote: { header: forward ? passed(m.date, a.zone, from, flat(m.subject ?? ''), (m.to ?? []).map((p) => lower(p.email))) : said(m.date, a.zone, from), ...(!forward && { say: wrote_(m.date, a.zone, from) }), html: quotable(m.html ?? '', m.text ?? ''), text: m.text?.trim() ? m.text : inWords(m.html ?? ''), forward }, of: m.id };
  }
  const m = it; if (!m || m.state === 'draft') return null;
  // (its conversation being removed for good as this is written would take the answer too, so that starts one of its own)
  const b = await bodyOf(env, m); return { reply: m.message_id, refs: refsOf(m.refs, m.message_id), thread: await threadOf(env.DB, a.account, m.thread) ? m.thread : null, mailbox: m.mailbox, at: m.state === 'received' ? m.came : m.from_address, quote: { header: forward ? passed(m.at, a.zone, { name: m.from_name, address: m.from_address }, m.subject, parsed<Who[]>(m.to_json, []).map((p) => p.address)) : said(m.at, a.zone, { name: m.from_name, address: m.from_address }), ...(!forward && { say: wrote_(m.at, a.zone, { name: m.from_name, address: m.from_address }) }), html: quotable(b.html, b.text), text: b.text.trim() ? b.text : inWords(b.html), forward }, of: null };
}
/** The first and the latest few: a long conversation's whole list would be too big a header. */
function refsOf(refs: string | null | undefined, own: string | null) { const all = [...new Set([...(refs ?? '').split(/\s+/), own ?? ''].map(idOf).filter(Boolean))]; return all.length > 20 ? [all[0]!, ...all.slice(-19)] : all; }

interface From extends Own { gen1?: boolean; signature: string }
/** Their addresses that mail can be sent from here. Until their mail has moved, the first generation still has those on their own domain. */
const ownHere = async (env: Env, a: Actor, older: boolean): Promise<Held[]> => { const all = await ownOf(env, a.account); return older ? all.filter((o) => !o.home) : all; };
/** Which of this person's addresses it's from: the one asked for, or the one the message being answered came to, or that mailbox's, or their main one. */
async function from(env: Env, a: Actor, asked: string | undefined, reply: Answered | null, older: boolean): Promise<From> {
  const own = await ownHere(env, a, older), want = lower(asked), g = (address: string): From => ({ address, name: null, mailbox: 'gen1', state: 'on', gen1: true, signature: '' }), by = (address: string) => own.find((o) => o.address === address);
  const of = reply && reply.mailbox !== 'gen1' ? reply : null, near = own.filter((o) => o.mailbox === of?.mailbox);
  // (one kept before it was known where each came to: at InFlite's own domain, as that's all there was)
  const hit = want ? by(want) : of ? by(of.at ?? '') ?? (of.at ? undefined : near.find((o) => !o.home)) ?? near[0] : undefined; if (hit) return hit;
  let t: Awaited<ReturnType<typeof gen1.addresses>> | null = null;
  if (older) {
    const main = want || reply ? undefined : by(await env.DB.prepare('SELECT address FROM manners WHERE account = ?1 AND main = 1').bind(a.account).first<string>('address') ?? ''); if (main) return main;
    if (want || !of) { t = await gen1.addresses(env, a); if (!want ? t.main : t.all.includes(want)) return g(want || (reply?.at && t.all.includes(reply.at) ? reply.at : t.main)); }
  }
  // (written from an InFlite address that no longer works: with only one other there's nothing to ask)
  if (want) { if (own.length + (t?.all.length ?? 0) > 1 || !await env.DB.prepare('SELECT 1 FROM addresses WHERE account = ?1 AND address = ?2').bind(a.account, want).first()) throw new Refused('cannot', 'That isn’t one of your addresses.', { field: 'from' }); if (t?.main) return g(t.main); }
  if (own[0]) return own[0]; throw new Refused('cannot', await noChoice(env, a) ? 'Connect a mailbox first, in Settings, under Connections.' : 'Choose your InFlite address first, in Settings under Mail.', { field: 'from' });
}
/** The address's own signature, or the one for all of them, unless it's to be left off. */
const signatureFor = async (env: Env, account: string, f: From, sign: boolean | undefined) => sign === false ? '' : (f.signature.trim() ? f.signature : await env.DB.prepare('SELECT signature FROM settings WHERE account = ?1').bind(account).first<string>('signature') ?? '').replace(/\r\n?/g, '\n').trimEnd();
/** The words with it under them, on lines of its own. Once: some have it there already. */
const signed = (text: string, signature: string) => { const words = text.replace(/\r\n?/g, '\n').trimEnd(); return !signature || words === signature || words.endsWith(`\n${signature}`) ? text : words ? `${words}\n\n${signature}` : signature; };

/* ---- files ---- */
type Ops = (body: string) => D1PreparedStatement[];
/** The files a message should have, by the ids asked for. One from another message is copied; one no longer wanted waits a day, in case it was a mistake. */
async function gathered(env: Env, a: Actor, message: string, ids: string[], older: boolean, now: number): Promise<{ files: FileRow[]; ops: Ops }> {
  const db = env.DB, had = (await filesOf(db, a.account, [message])).get(message)!, files: FileRow[] = [], lost = () => new Refused('not_found', 'One of the files isn’t here any more. Add it again.', { field: 'files' });
  const other = ids.filter((id) => !had.some((f) => f.id === id || f.origin === id)), rows = other.length ? (await db.prepare(`SELECT * FROM files WHERE account = ?1 AND id IN (${marks(other.length, 2)})`).bind(a.account, ...other).all<FileRow>()).results : [];
  const total = () => { if (files.reduce((n, f) => n + f.size, 0) > FILES) throw new Refused('too_big', 'The files come to more than 18 MB. Take one out, or share it from Files.', { field: 'files' }); };
  const copied = async (origin: string, name: string, mime: string, bytes: Uint8Array): Promise<FileRow> => { const id = newId('fil'), key = keyOf.file(a.account, id); await env.MAIL.put(key, bytes); return { account: a.account, id, message, name, mime, size: bytes.length, cid: null, origin, pos: 0, key, at: now, what: null }; };
  for (const id of [...new Set(ids)]) {
    const mine = had.find((f) => f.id === id || f.origin === id), row = rows.find((f) => f.id === id); if (mine) { files.push(mine); total(); continue; }
    if (row && row.message === null) { files.push(row); total(); continue; }
    if (row) { const got = await env.MAIL.get(row.key); if (!got) throw lost(); files.push(await copied(id, row.name, row.mime, new Uint8Array(await got.arrayBuffer()))); total(); continue; }
    if (!gen1.isGen1(id) || !older) throw lost();
    const r = await gen1.file(env, a, id); if (Number(r.headers.get('content-length') ?? 0) > FILES) { await r.body?.cancel(); throw new Refused('too_big', undefined, { field: 'files' }); }
    files.push(await copied(id, flat(gen1.nameOf(r), 255) || 'attachment', lower(r.headers.get('content-type')?.split(';')[0]) || 'application/octet-stream', new Uint8Array(await r.arrayBuffer()))); total();
  }
  // (only if the message is kept as it is now: one sent a moment ago on another device keeps the files it went with)
  const still = 'EXISTS (SELECT 1 FROM messages WHERE account = ?1 AND id = ?2 AND body = ?3)';
  return { files, ops: (body) => [
    ...files.map((f, pos) => db.prepare(`INSERT INTO files (account, id, message, name, mime, size, origin, pos, key, at) SELECT ?1, ?4, ?2, ?5, ?6, ?7, ?8, ?9, ?10, ?11 WHERE ${still} ON CONFLICT (account, id) DO UPDATE SET message = ?2, pos = ?9`).bind(a.account, message, body, f.id, f.name, f.mime, f.size, f.origin, pos, f.key, now)),
    ...had.filter((f) => !files.includes(f)).map((f) => db.prepare(`UPDATE files SET message = NULL, at = ?5 WHERE account = ?1 AND id = ?4 AND ${still}`).bind(a.account, message, body, f.id, now)),
  ] };
}

/* ---- keeping it ---- */
const listed = (l: string[] | undefined): Who[] => [...new Set((l ?? []).map(lower))].map((address) => ({ name: '', address }));
interface Write { state: 'draft' | 'sending'; body: Body; from: { name: string; address: string; mailbox: string }; to: Who[]; cc: Who[]; bcc: Who[]; subject: string; reply: string | null; refs: string[]; thread: string; messageId: string | null; leaves: number | null; pass: string | null; chase: number | null; sign: number | null; older?: string; files: FileRow[]; ops: Ops; /** when the one it's written over was kept, if it matters that it's still that one */ over?: number }
async function put(env: Env, account: string, id: string, w: Write, now: number): Promise<boolean> {
  const db = env.DB, body = keyOf.body(account, id), before = await db.prepare('SELECT body, thread FROM messages WHERE account = ?1 AND id = ?2').bind(account, id).first<{ body: string | null; thread: string }>(), words = w.body.written!, people = [...w.to, ...w.cc, ...w.bcc];
  await env.MAIL.put(body, JSON.stringify(w.body));
  let kept = false; try {
    const [r] = await db.batch([
      db.prepare(`INSERT INTO messages (account, id, thread, mailbox, state, message_id, reply, refs, from_name, from_address, to_json, cc_json, bcc_json, people, subject, preview, at, files, size, body, leaves, pass, chase, sign, older)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25) ON CONFLICT (account, id) DO UPDATE SET thread = ?3, mailbox = ?4, state = ?5, message_id = ?6, reply = ?7, refs = ?8, from_name = ?9, from_address = ?10, to_json = ?11, cc_json = ?12, bcc_json = ?13,
        people = ?14, subject = ?15, preview = ?16, at = ?17, files = ?18, size = ?19, body = ?20, leaves = ?21, pass = ?22, chase = ?23, sign = ?24, older = coalesce(?25, messages.older), claimed = NULL, fetched = NULL, tries = 0, problem = NULL WHERE messages.state IN ('draft', 'failed') AND (?26 IS NULL OR messages.at = ?26) RETURNING id`)
        .bind(account, id, w.thread, w.from.mailbox, w.state, w.messageId, w.reply, w.refs.join(' ') || null, w.from.name, w.from.address, JSON.stringify(w.to), JSON.stringify(w.cc), JSON.stringify(w.bcc), peopleIn([w.from], people), w.subject, snippet(words.text, words.html), now, w.files.length, w.files.reduce((n, f) => n + f.size, words.text.length + (words.html?.length ?? 0)), body, w.leaves, w.pass, w.chase, w.sign, w.older ?? null, w.over ?? null),
      ...w.ops(body),
      ...(w.state === 'draft' ? unsaid(db, account, id) : [db.prepare("INSERT INTO threads (account, id, box, at) VALUES (?1, ?2, 'sent', ?3) ON CONFLICT DO NOTHING").bind(account, w.thread, now), ...indexed(db, { account, id, thread: w.thread, people: [w.from, ...people], files: w.files.map((f) => f.name), subject: w.subject, text: words.text || inWords(words.html ?? '') })]),
      ...rethread(db, account, w.thread), ...(before && before.thread !== w.thread ? rethread(db, account, before.thread) : []),
    ]);
    kept = !!r!.results.length;
  } finally { await binned(env, [kept ? before?.body : body]).catch(() => {}); }
  return kept;
}
/** A message's words are no longer to be found: it's a draft again. */
const unsaid = (db: D1Database, account: string, id: string) => [db.prepare("DELETE FROM words WHERE rowid = (SELECT word FROM messages WHERE account = ?1 AND id = ?2 AND state = 'draft')").bind(account, id), db.prepare("UPDATE messages SET word = NULL WHERE account = ?1 AND id = ?2 AND state = 'draft'").bind(account, id)];
const gone = (m: Row | null) => m && (m.state === 'sent' || m.state === 'sending' ? new Refused('already_done', 'That’s already been sent.') : m.state === 'received' ? new Refused('bad_request') : null);
/** A draft begun in Gen 1's Mail, once it's kept here, goes from there. */
async function moved(env: Env, a: Actor, id: string) { try { await gen1.removeDraft(env, a, id); } catch (e) { broke('gen1:draft', e); } }

/* ---- two devices ---- */
const typedIn = (text: string | undefined, html: string | undefined) => (text?.trim() ? text : inWords(html ?? '')).replace(/\r\n?/g, '\n').trim(), left = (m: Row) => m.state === 'sent' || m.state === 'sending';
/** Whether what's kept is what's being kept again. Of one that's been sent only the words count: nobody would miss the rest. */
async function alike(env: Env, m: Row, c: Compose): Promise<boolean> {
  const w = (await bodyOf(env, m)).written; if (typedIn(w?.text, w?.html) !== typedIn(c.text, c.html) || m.subject !== flat(c.subject ?? '')) return false; if (left(m)) return true;
  const had = (await filesOf(env.DB, m.account, [m.id])).get(m.id)!, ids = [...new Set(c.files)], to = (json: string) => parsed<Who[]>(json, []).map((p) => p.address).join(' '), said = (l: string[] | undefined) => listed(l).map((p) => p.address).join(' '), { chase, sign } = asked(c);
  return (w?.html ?? '') === (c.html ?? '') && JSON.stringify(w?.plan) === JSON.stringify(c.plan) && w?.reply === c.reply && w?.quote === c.quote && m.from_address === lower(c.from) && to(m.to_json) === said(c.to) && to(m.cc_json) === said(c.cc) && to(m.bcc_json) === said(c.bcc) && m.chase === chase && m.sign === sign && ids.length === had.length && ids.every((id) => had.some((f) => f.id === id || f.origin === id));
}
interface Placed { id: string; /** what's there now */ was: Row | null; beside?: 'changed' | 'sent'; /** the one it was meant to go over */ first: Row | null; same?: boolean }
/** Where something goes: over the draft it was written from, or beside it if that's been changed since on another device, or sent. Neither's ever lost.
 *  Its place beside it is named by what's in it, so that asking twice makes one, and what's been done to that one since is left alone too. */
async function placed(env: Env, account: string, id: string, c: Compose, sends = false): Promise<Placed> {
  const first = await messageOf(env.DB, account, id), at: Placed = { id, was: first, first }; if (!c.was) return at; const over = Date.parse(c.was);
  for (;;) {
    const m = at.was; if (!m || m.state === 'received' || (at.id === id && (left(m) ? sends : m.at === over))) return at; if (await alike(env, m, c)) return { ...at, same: true };
    at.beside ??= left(m) ? 'sent' : 'changed'; at.id = `msg_${(await hashText(`${account} ${at.id} ${JSON.stringify({ ...c, id: undefined })}`)).slice(0, 32)}`; at.was = await messageOf(env.DB, account, at.id);
  }
}
/** The files that are still here, for one whose other version may have had some taken out: its words are kept without them. */
const stillHere = async (env: Env, account: string, ids: string[]) => { const { results } = ids.length ? await env.DB.prepare(`SELECT id FROM files WHERE account = ?1 AND id IN (${marks(ids.length, 2)})`).bind(account, ...ids).all<{ id: string }>() : { results: [] }; return ids.filter((id) => gen1.isGen1(id) || results.some((r) => r.id === id)); };

/** When to say nobody's answered, and that there's no signature, as they're kept with it. */
const asked = (c: Compose) => ({ chase: c.chase ? Date.parse(c.chase) : null, sign: c.sign === false ? 0 : null });
export async function draft(env: Env, a: Actor, wanted: string, c: Compose & { older?: string }, now: number, tries = 0): Promise<{ id: string; saved: string; beside?: 'changed' | 'sent' }> {
  good(wanted); const [{ id, was, beside, first, same }, older] = await Promise.all([placed(env, a.account, wanted, c), usesGen1(env, a)]), no = gone(was); if (no) throw no; if (same) return { id, saved: iso(was!.at), ...(beside && { beside }) }; const from1 = gen1.isGen1(id) && !was; if (from1) { if (!older) throw new Refused('not_found'); await gen1.movable(env, a, id); }
  const native = c.reply ? await messageOf(env.DB, a.account, c.reply) : null, own = await ownHere(env, a, older), address = lower(c.from), mine = own.find((o) => o.address === address), { files, ops } = await gathered(env, a, id, beside ? await stillHere(env, a.account, c.files ?? []) : c.files ?? [], older, now);
  const kept = await put(env, a.account, id, {
    state: 'draft', body: { text: '', html: '', written: { text: c.text ?? '', ...(c.html ? { html: c.html } : {}), ...(c.reply ? { reply: c.reply } : {}), ...(c.quote ? { quote: c.quote } : {}), ...(c.plan ? { plan: c.plan } : {}) } }, from: { name: mine?.name ?? a.name, address, mailbox: mine?.mailbox ?? '' }, to: listed(c.to), cc: listed(c.cc), bcc: listed(c.bcc), subject: flat(c.subject ?? ''),
    reply: native?.message_id ?? null, refs: [], thread: native && native.state !== 'draft' && c.quote !== 'forward' ? native.thread : id, messageId: null, leaves: null, pass: null, ...asked(c), older: c.older ?? (beside && first?.older || undefined), files, ops, ...(c.was && was ? { over: was.at } : {}),
  }, now);
  // (changed, or sent, on another device in this same moment: it's looked at again)
  if (!kept) { if (c.was && tries < 3) return draft(env, a, wanted, c, now, tries + 1); throw new Refused('already_done', 'That’s already been sent.'); } if (from1) await moved(env, a, id); return { id, saved: iso(now), ...(beside && { beside }) };
}
export async function undraft(env: Env, a: Actor, id: string, /** the one they meant, by when it was kept */ was?: string): Promise<void> {
  const db = env.DB, files = (await filesOf(db, a.account, [id])).get(id)!, r = await db.prepare("DELETE FROM messages WHERE account = ?1 AND id = ?2 AND state IN ('draft', 'failed') AND (?3 IS NULL OR at = ?3) RETURNING body, thread, word").bind(a.account, id, was ? Date.parse(was) : null).first<{ body: string | null; thread: string; word: number | null }>();
  if (r) { await db.batch([db.prepare('DELETE FROM files WHERE account = ?1 AND message = ?2').bind(a.account, id), db.prepare('DELETE FROM words WHERE rowid = ?1').bind(r.word), ...rethread(db, a.account, r.thread)]); await binned(env, [r.body, ...files.map((f) => f.key)]); return; }
  const m = await messageOf(db, a.account, id), no = gone(m); if (no) throw no; if (m) throw new Refused('changed_elsewhere', 'That draft was changed on another device, so it’s still in Drafts.');
  if (gen1.isGen1(id) && await usesGen1(env, a)) await gen1.removeDraft(env, a, id).catch((e) => { if (!(e instanceof Refused && e.code === 'not_found')) throw e; });
}

/* ---- sending it ---- */
const SENT_THERE = 'The older InFlite has already sent this, so it hasn’t gone again. To send it again, copy it into a new message.';
export async function send(env: Env, a: Actor, c: BodyOf<'mail.send'>, now: number, /** only the words: no name of ours, signature or layout */ bare = false, tries = 0): Promise<{ id: string; leaves: number; beside?: 'changed' | 'sent' }> {
  const db = env.DB, [{ id, was, beside, first }, older] = await Promise.all([placed(env, a.account, good(c.id ?? newId('msg')), c, true), usesGen1(env, a)]), no = gone(was); if (no) throw no;
  // (it waited in the older Mail too, which may have sent it since. Asked here, it's the same whichever device sends it. While that can't say, it doesn't go)
  if (first?.older && gen1.hasGen1(env, a) && (await gen1.went(env, a, [first.older])).length) throw new Refused('cannot', SENT_THERE);
  const from1 = gen1.isGen1(id) && !was; if (from1) { if (!older) throw new Refused('not_found'); await gen1.movable(env, a, id); }
  const seen = new Set<string>(), once = (l: string[]) => listed(l).filter((p) => !seen.has(p.address) && seen.add(p.address)), to = once(c.to), cc = once(c.cc), bcc = once(c.bcc);
  if (!seen.size) throw new Refused('bad_request', 'Add someone to send it to.', { field: 'to' }); if (seen.size > 50) throw new Refused('cannot', 'A message can go to 50 people at most.', { field: 'to' });
  const forward = c.quote === 'forward', of = c.reply ? await answered(env, a, c.reply, older, forward) : null; if (forward && !of) throw new Refused('cannot', 'The message you’re forwarding isn’t here any more.');
  // (something passed on starts a conversation of its own)
  const reply = forward ? null : of, f = await from(env, a, c.from, of, older), name = flat(f.name || (bare ? '' : a.name), 200);
  if (f.state === 'signed-out') throw new Refused('source_signed_out', `Sign in to ${f.address} again, then send it.`);
  if (f.mailbox === 'inflite' && ((await db.prepare("SELECT count(*) AS n FROM messages WHERE account = ?1 AND state IN ('sending', 'sent') AND at > ?2 AND mailbox = 'inflite'").bind(a.account, now - DAY).first<number>('n')) ?? 0) + (await db.prepare('SELECT count(*) AS n FROM copies WHERE account = ?1 AND at > ?2').bind(a.account, now - DAY).first<number>('n') ?? 0) + (c.plan?.ask ? seen.size + (await db.prepare("SELECT coalesce(sum(json_array_length(to_json) + json_array_length(cc_json) + json_array_length(bcc_json)), 0) AS n FROM messages WHERE account = ?1 AND state = 'sending' AND mailbox = 'inflite'").bind(a.account).first<number>('n') ?? 0) : 1) > TODAY) throw new Refused('slow_down', 'You’ve sent 200 messages since yesterday, which is as many as InFlite sends in a day.', { retry: 3600 });
  // (and by a count of its own, which taking them out of Sent doesn't change)
  if (f.mailbox === 'inflite' && !await db.prepare('INSERT INTO sends (account, day, n) VALUES (?1, ?2, 1) ON CONFLICT (account, day) DO UPDATE SET n = n + 1 WHERE n < 400 RETURNING n').bind(a.account, new Date(now).toISOString().slice(0, 10)).first()) throw new Refused('slow_down', 'That’s as many as can be sent in a day. Try again tomorrow.');
  const plan = c.plan && !bare ? fits(c.plan, seen.size, !!f.gen1, now) : null, { files, ops } = await gathered(env, a, id, c.files, older, now), subject = flat(c.subject), rich = c.html?.trim() ? clean(c.html, { images: true, picture: () => null }).html : '';
  // (Gen 1's Mail puts the name and the message it answers in itself, so it's given the parts)
  const signature = await signatureFor(env, a.account, f, bare ? false : c.sign), typed = c.text.trim() ? c.text : inWords(rich), text = signed(typed, signature), under: Quoting = c.quote ?? (rich ? 'none' : 'reply'), quote = of && under !== 'none' ? of.quote : null;
  // (words with their own formatting have the original put under them here; plain ones, by whatever lays them out)
  const page = rich && text !== typed ? `${rich}<p style="margin:16px 0 0">${laidOut(signature)}</p>` : rich, whole = rich && quote ? withQuote(text, quote, page) : { text, html: page };
  const cooked = bare ? { text: typed, html: laidOut(typed) } : f.gen1 ? whole : letter({ text: typed, rich, signature, quote, card: plan && cardOf(plan) });
  const thread = reply?.thread ?? id, leaves = now + holdOf(env), kept = await put(env, a.account, id, {
    state: 'sending', body: { ...cooked, written: { text: c.text, ...(rich ? { html: rich } : {}), ...(c.reply ? { reply: c.reply } : {}), ...(c.quote ? { quote: c.quote } : {}), ...(plan ? { plan } : {}) }, ...(f.gen1 && quote && !rich ? { quote: of!.of ? { of: of!.of, mode: under } : quote } : {}) }, from: { name, address: f.address, mailbox: f.mailbox }, to, cc, bcc, subject,
    reply: reply?.reply ?? null, refs: reply?.refs ?? [], thread, messageId: f.mailbox === 'inflite' || f.gen1 ? null : letterId(f.address), leaves, files, ops, ...asked(c), ...(beside && first?.older ? { older: first.older } : {}), ...(c.was && was ? { over: was.at } : {}), pass: f.gen1 ? await keep(env.KEEP_KEY, 'gen1', `${a.account} ${id}`, JSON.stringify({ id: a.gen1!.id, cookie: a.gen1!.cookie })) : null,
  }, now);
  if (!kept) { if (c.was && tries < 3) return send(env, a, c, now, bare, tries + 1); throw new Refused('already_done', 'That’s already been sent.'); } if (from1) await moved(env, a, id); return { id, leaves, ...(beside && { beside }) };
}
/** Takes one back, while it's still here; or one that couldn't be sent. It's a draft again. */
export async function unsend(env: Env, account: string, id: string): Promise<Row> {
  const db = env.DB, r = await db.prepare("UPDATE messages SET state = 'draft', leaves = NULL, claimed = NULL, fetched = NULL, tries = 0, problem = NULL, pass = NULL, message_id = NULL WHERE account = ?1 AND id = ?2 AND (state = 'failed' OR (state = 'sending' AND claimed IS NULL)) AND NOT EXISTS (SELECT 1 FROM copies c WHERE c.account = ?1 AND c.message = ?2 AND c.state IN ('sent', 'going')) RETURNING *").bind(account, id).first<Row>();
  if (!r) { const m = await messageOf(db, account, id); if (!m || m.state === 'received') throw new Refused('not_found'); if (m.state === 'draft') return m; throw new Refused('cannot', 'It’s already gone.'); }
  await db.batch([...unsaid(db, account, id), ...unasked(db, account, id), ...rethread(db, account, r.thread)]); return { ...r, word: null };
}

/* ---- its going ---- */
type After = Pick<FoundJob, 'touched' | 'tell'>;
/** How it went. A message that's already been settled stays as it was. */
export async function settled(env: Env, account: string, id: string, how: { ok: true; messageId?: string } | { ok: false; say: string; /** only if live never came for it */ unfetched?: boolean }, now = Date.now()): Promise<After | null> {
  // (one that went as a copy each has gone if anyone's had it. Whoever sent it is told whom it didn't reach)
  const db = env.DB, each = await ended(db, account, id, how.ok), missed = each?.some ? each.missed : []; if (each && !how.ok && each.some) how = { ok: true };
  const ends = db.prepare("UPDATE messages SET state = ?3, message_id = coalesce(?4, message_id), problem = ?5, leaves = NULL, pass = NULL WHERE account = ?1 AND id = ?2 AND state = 'sending' AND claimed IS NOT NULL AND (NOT ?6 OR fetched IS NULL) RETURNING thread, subject, mailbox, body").bind(account, id, how.ok ? 'sent' : 'failed', how.ok ? how.messageId ?? null : null, how.ok ? null : flat(how.say, 300), Number(!how.ok && !!how.unfetched));
  const r = (await together(db, [how.ok && waits(db, account, id, now), ends])).at(-1)!.results[0] as Pick<Row, 'thread' | 'subject' | 'mailbox' | 'body'> | undefined; if (!r) return null; if (each) await closed(db, account, id, how.ok);
  // (Gen 1's Mail has its own copy of what it sent)
  if (how.ok && r.mailbox === 'gen1') { const files = (await filesOf(db, account, [id])).get(id)!; await db.batch([wrote(db, account, id), db.prepare('DELETE FROM words WHERE rowid = (SELECT word FROM messages WHERE account = ?1 AND id = ?2)').bind(account, id), db.prepare('DELETE FROM messages WHERE account = ?1 AND id = ?2').bind(account, id), db.prepare('DELETE FROM files WHERE account = ?1 AND message = ?2').bind(account, id), ...rethread(db, account, r.thread)]); await binned(env, [r.body, ...files.map((f) => f.key)]); }
  else await db.batch([...(how.ok ? [wrote(db, account, id), metNow(db, account, id)] : []), ...rethread(db, account, r.thread)]);
  return { touched: [{ space: account, kind: 'mail' }], ...(how.ok ? missed.length ? { tell: [{ account, title: `It didn’t reach ${missed.length > 3 ? `${missed.length} people` : list(missed)}`.slice(0, 200), body: 'Check the address, and ask again.', url: `/people/mail/${r.thread}`, tag: id, kind: 'mail' as const }] } : {} : { tell: [{ account, title: UNSENT, body: how.say, url: `/people/mail/${r.thread}`, tag: id, kind: 'mail' as const }] }) };
}
const spread = async (env: Env, account: string, x: After | null) => { if (x) await env.FOUND.send({ do: 'found', account, items: [], ...await toldTo(env, account, x) }).catch((e) => broke('tell', e)); };
const REFUSED: Record<string, string> = {
  E_DAILY_LIMIT_EXCEEDED: 'InFlite can’t send any more mail today. Try again tomorrow.', E_CONTENT_TOO_LARGE: 'It’s too big to send. Take a file out and try again.', E_RECIPIENT_SUPPRESSED: 'Mail to one of those addresses has bounced before, so it wasn’t sent. Check them and try again.',
  E_RECIPIENT_NOT_ALLOWED: 'InFlite can’t send to one of those addresses.', E_RECIPIENT_PLAN_RESTRICTED: 'InFlite can’t send to one of those addresses.', E_DELIVERY_FAILED: 'It couldn’t be delivered. Check the addresses and try again.', E_VALIDATION_ERROR: 'One of the addresses isn’t right. Check them and try again.',
};
const filesFor = async (env: Env, account: string, id: string) => Promise.all((await filesOf(env.DB, account, [id])).get(id)!.map(async (row) => { const got = await env.MAIL.get(row.key); if (!got) throw new Error('a file has gone'); return { row, bytes: new Uint8Array(await got.arrayBuffer()) }; }));
const plain = (w: Who) => w.name ? { email: w.address, name: w.name } : w.address;

/** Whether it goes as a copy for each, with a link of their own. */
const inCopies = (w: Body['written']) => !!w && (!!w.plan?.ask || !!w.tells);

/** Why one that was to go now can't: they may have lost Mail, or the address it's from, since they pressed Send. */
async function barred(env: Env, m: Row): Promise<string | null> {
  if (!await hasMail(env, m.account)) return 'Mail was turned off for you before this went.';
  return m.mailbox === 'gen1' || (await ownOf(env, m.account)).some((o) => o.address === m.from_address && o.mailbox === m.mailbox) ? null : `${m.from_address || 'The address it’s from'} isn’t yours to send from any more. Choose another, and send it again.`;
}
/** Sends one whose time has come. Asked twice at once, it goes once. */
export async function leave(env: Env, account: string, id: string, now: number): Promise<void> {
  const db = env.DB, m = await db.prepare("UPDATE messages SET claimed = ?3 WHERE account = ?1 AND id = ?2 AND state = 'sending' AND claimed IS NULL AND leaves <= ?3 RETURNING *").bind(account, id, now).first<Row>(); if (!m) return;
  const back = (wait: number) => db.prepare("UPDATE messages SET claimed = NULL, tries = tries + 1, leaves = ?3 WHERE account = ?1 AND id = ?2 AND state = 'sending'").bind(account, id, now + wait).run();
  const end = async (how: Parameters<typeof settled>[3]) => spread(env, account, await settled(env, account, id, how, now)), people = (s: string) => parsed<Who[]>(s, []);
  let no: string | null; try { no = await barred(env, m); } catch (e) { broke('send:may', e); await back(MIN); return; } if (no) return end({ ok: false, say: no });
  // (who's asked to what is written down as it goes, so that one that's taken back leaves nothing)
  let w: Body['written']; try { w = m.mailbox === 'gen1' ? undefined : (await bodyOf(env, m)).written; if (inCopies(w)) await asking(env, m, w!, now); } catch (e) { broke('send:ask', e); await (m.tries < 5 ? back(MIN) : end({ ok: false, say: 'InFlite couldn’t send it. Try again later.' })); return; }
  if (m.mailbox !== 'inflite' && m.mailbox !== 'gen1') { try { await env.FOUND.send({ do: 'send', account, mailbox: m.mailbox, id }); } catch (e) { broke('send:queue', e); await back(MIN); } return; }
  // (until it's handed over nothing has left, so anything that goes wrong is only worth another go)
  let b: Body, files: Awaited<ReturnType<typeof filesFor>>; try { [b, files] = await Promise.all([bodyOf(env, m), filesFor(env, account, id)]); } catch (e) { broke('send:read', e); await (m.tries < 5 ? back(MIN) : end({ ok: false, say: 'One of its files couldn’t be read. Take it out and try again.' })); return; }
  const refs = m.refs?.split(' ') ?? [], to = people(m.to_json), cc = people(m.cc_json), bcc = people(m.bcc_json);
  if (m.mailbox === 'gen1') {
    let who: { id: string; cookie: string }; try { who = JSON.parse(await reveal(env.KEEP_KEY, 'gen1', `${account} ${id}`, m.pass ?? '')) as typeof who; } catch { return end({ ok: false, say: 'Sign in to the older InFlite again, then send it.' }); }
    const r = await gen1.send(env, who, { key: (await hashText(`${account} ${id}`)).slice(0, 43), from: m.from_address, to, cc, bcc, subject: m.subject, text: b.text, html: b.html || undefined, reply: m.reply, refs, quote: (b.quote ?? null) as gen1.Out['quote'], files, chase: m.chase && Math.min(dueAt(m.chase, now), now + 366 * DAY) });
    return end(r.ok ? { ok: true } : { ok: false, say: r.say });
  }
  const mail = (to: Partial<Record<'to' | 'cc' | 'bcc', Who[]>>, text: string, html: string, calendar: { method: string; text: string } | null | undefined, plainer = false) => ({
    from: m.from_name ? { email: m.from_address, name: m.from_name } : m.from_address, subject: m.subject, text, html, ...Object.fromEntries(Object.entries(to).filter(([, l]) => l.length).map(([k, l]) => [k, l.map(plain)])),
    ...(m.reply ? { headers: { 'In-Reply-To': `<${m.reply}>`, References: refs.map((r) => `<${r}>`).join(' ') } } : {}),
    ...(files.length || calendar ? { attachments: [...files.map((f) => ({ disposition: 'attachment' as const, filename: f.row.name, type: f.row.mime, content: f.bytes })), ...(calendar ? [{ disposition: 'attachment' as const, filename: 'invite.ics', type: plainer ? 'text/calendar' : `text/calendar; method=${calendar.method}; charset=utf-8`, content: new TextEncoder().encode(calendar.text) }] : [])] } : {}),
  }) as EmailMessageBuilder;
  const codeOf = (e: unknown) => String((e as { code?: unknown })?.code ?? ''), busy = (code: string) => ['E_RATE_LIMIT_EXCEEDED', 'E_EMAIL_SENDING_NOT_READY'].includes(code), wrong = (e: unknown) => REFUSED[codeOf(e)] ?? (e instanceof TypeError || (/^E_/.test(codeOf(e)) && codeOf(e) !== 'E_INTERNAL_SERVER_ERROR') ? 'InFlite couldn’t send it. Try again later.' : UNSURE);
  // (a calendar file says what it's for in its type. Should that not be taken, it goes as any calendar file does)
  const sends = async (...x: Parameters<typeof mail> extends [infer A, infer B, infer C, infer D, ...unknown[]] ? [A, B, C, D] : never) => { try { return await env.EMAIL.send(mail(...x)); } catch (e) { if (!x[3] || !(e instanceof TypeError || codeOf(e) === 'E_VALIDATION_ERROR')) throw e; return env.EMAIL.send(mail(...x, true)); } };
  const LATER = 'InFlite is sending too much mail just now. Try again later.'; let sent: { messageId?: string } | void;
  if (inCopies(w)) {
    let say = '', messageId: string | undefined;
    for (let c; (c = await next(env, m, b, now));) try {
      const s = await sends({ to: [{ name: c.guest.name, address: c.guest.address }] }, c.text, c.html, c.calendar), its = idOf(s?.messageId ?? '') || null; messageId ??= its ?? undefined; await went(db, account, id, c.guest.id, { state: 'sent', messageId: its });
    } catch (e) {
      broke('send', e); if (busy(codeOf(e)) && m.tries < 5) { await went(db, account, id, c.guest.id, { state: 'waiting' }); await back((m.tries + 1) * MIN); return; }
      say = busy(codeOf(e)) ? LATER : wrong(e); await went(db, account, id, c.guest.id, { state: 'failed', problem: say });
    }
    return end(say ? { ok: false, say } : { ok: true, messageId });
  }
  try { sent = await sends({ to, cc, bcc }, b.text, b.html, w?.plan && fileOf(w.plan, m, now)); } catch (e) {
    broke('send', e); if (busy(codeOf(e))) { await (m.tries < 5 ? back((m.tries + 1) * MIN) : end({ ok: false, say: LATER })); return; }
    await end({ ok: false, say: wrong(e) }); return;
  }
  // (it's gone. Only saying so is left, which is worth trying more than once)
  const messageId = idOf(sent?.messageId ?? '') || undefined; for (let i = 0; ; i++) try { return await end({ ok: true, messageId }); } catch (e) { if (i === 2) throw e; await new Promise((f) => setTimeout(f, 300 * (i + 1))); }
}
/** Everything due, and anything whose sending was cut short. */
export async function flush(env: Env, now: number): Promise<void> {
  const db = env.DB, own = "mailbox IN ('inflite', 'gen1')", due = (await db.prepare("SELECT account, id FROM messages WHERE state = 'sending' AND claimed IS NULL AND leaves <= ?1 ORDER BY leaves LIMIT 30").bind(now).all<{ account: string; id: string }>()).results;
  for (let i = 0; i < due.length; i += 5) await Promise.all(due.slice(i, i + 5).map((m) => leave(env, m.account, m.id, now).catch((e) => broke('leave', e))));
  const { results: stuck } = await db.prepare(`SELECT account, id, mailbox, fetched, tries, claimed FROM messages WHERE state = 'sending' AND leaves <= ?1 AND claimed < CASE WHEN ${own} THEN ?2 ELSE ?3 END LIMIT 30`).bind(now, now - 10 * MIN, now - 15 * MIN).all<Pick<Row, 'account' | 'id' | 'mailbox' | 'fetched' | 'tries' | 'claimed'>>();
  for (const m of stuck) try {
    const connected = m.mailbox !== 'inflite' && m.mailbox !== 'gen1', never = connected && m.fetched === null;
    // (live never came for it, so it can't have gone: ask again. Once it has, live has the last word, given a day to say it)
    if (never && m.tries < 5) { await db.prepare("UPDATE messages SET claimed = ?3, tries = tries + 1 WHERE account = ?1 AND id = ?2 AND state = 'sending'").bind(m.account, m.id, now).run(); await env.FOUND.send({ do: 'send', account: m.account, mailbox: m.mailbox, id: m.id }); continue; }
    if (connected && !never && m.claimed! > now - DAY) continue;
    await spread(env, m.account, await settled(env, m.account, m.id, never ? { ok: false, say: 'The mailbox it’s from isn’t answering. Try again later.', unfetched: true } : { ok: false, say: UNSURE }));
  } catch (e) { broke('stuck', e); }
}
/** One on its way out through a connected mailbox, whole. One that goes as a copy for each is asked for again after each has been
 *  tried, with whose that was (`copy`), until there are no more. They've all the one id, as they're all the one message. */
export async function out(env: Env, account: string, id: string, last: { copy?: string; missed?: string }, now: number): Promise<{ raw: Uint8Array; copy?: string; more?: boolean }> {
  const it = await messageOf(env.DB, account, id), no = it?.state === 'sending' && await barred(env, it); if (no) { await spread(env, account, await settled(env, account, id, { ok: false, say: no, unfetched: true }, now)); throw new Refused('not_found'); }
  const m = await env.DB.prepare("UPDATE messages SET fetched = ?3 WHERE account = ?1 AND id = ?2 AND state = 'sending' AND claimed IS NOT NULL AND mailbox NOT IN ('inflite', 'gen1') RETURNING *").bind(account, id, now).first<Row>(); if (!m) throw new Refused('not_found');
  const [b, files] = await Promise.all([bodyOf(env, m), filesFor(env, account, id)]), people = (s: string) => parsed<Who[]>(s, []), from = { name: m.from_name, address: m.from_address };
  const whole = (to: { to: Who[]; cc: Who[]; bcc: Who[] }, text: string, html: string, calendar?: { method: string; text: string } | null) => write({ from, ...to, subject: m.subject, text, html, files: files.map((f) => ({ name: f.row.name, mime: f.row.mime, bytes: f.bytes })), id: m.message_id ?? letterId(m.from_address), date: m.at, reply: m.reply, references: m.refs?.split(' ') ?? [], ...(calendar && { calendar }) });
  if (!inCopies(b.written)) return { raw: whole({ to: people(m.to_json), cc: people(m.cc_json), bcc: people(m.bcc_json) }, b.text, b.html, b.written?.plan && fileOf(b.written.plan, m, now)) };
  if (last.copy) await went(env.DB, account, id, last.copy, last.missed ? { state: 'failed', problem: last.missed } : { state: 'sent' });
  const c = await next(env, m, b, now); if (!c) throw new Refused('not_found'); return { raw: whole({ to: [{ name: c.guest.name, address: c.guest.address }], cc: [], bcc: [] }, c.text, c.html, c.calendar), copy: c.guest.id, more: c.more };
}
