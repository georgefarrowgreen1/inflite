// Writing and sending. A message waits here a few seconds so that it can be taken back, then leaves by the mailbox it's
// from: Cloudflare for InFlite addresses, live (which has the sign-in) for a connected one, Gen 1's Mail for the owner's
// first one. Each leaves once: it's claimed before it's handed over, and one whose fate isn't known is never sent again
// by itself.
import { Refused, type Actor, type BodyOf, type FoundJob } from '@inflite/contract';
import { hashText, iso, keep, marks, newId, reveal } from '@inflite/server';
import { personalMessage, withQuote } from '../../../../email/src/quote.js';
import { snippet } from '../../../../email/src/read.js';
import { clean, laidOut } from './clean.ts';
import * as gen1 from './gen1box.ts';
import { flat, idOf, letterId, write } from './mime.ts';
import { indexed, peopleIn } from './receive.ts';
import { filesOf, messageOf, owned, rethread, threadOf, type Own } from './store.ts';
import { DAY, MB, MIN, binned, bodyOf, broke, holdOf, keyOf, lower, parsed, type Body, type Env, type FileRow, type Row, type Who, works } from './env.ts';
import { inWords } from './plainer.ts';

/** Everything together, files and all: 25 MB once it's written out for sending, which makes files a third bigger. */
export const FILES = 18 * MB; const TODAY = 200, UNSURE = 'InFlite couldn’t confirm it was sent. Check it didn’t arrive before you send it again.';
type Compose = Partial<BodyOf<'mail.send'>>;
const good = (id: string) => { if (!/^[A-Za-z0-9][A-Za-z0-9_-]{7,79}$/.test(id)) throw new Refused('bad_request', 'That draft’s id isn’t right.', { field: 'id' }); return id; };

/* ---- what it's made from ---- */
type Quoting = NonNullable<Compose['quote']>;
interface Answered { reply: string | null; refs: string[]; thread: string | null; mailbox: string; quote: gen1.Quote; of: string | null }
const named = (w: Who) => w.name ? `${w.name} <${w.address}>` : w.address, dated = (at: number, zone: string) => { const d = new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at), p = (t: string) => d.find((x) => x.type === t)?.value ?? ''; return `${p('day')} ${p('month')} ${p('year')} at ${p('hour')}:${p('minute')}`; };
const said = (at: number, zone: string, from: Who) => `On ${dated(at, zone)}, ${named(from)} wrote:`, passed = (at: number, zone: string, from: Who, subject: string, to: string[]) => `Begin forwarded message:\n\nFrom: ${named(from)}\nSubject: ${subject}\nDate: ${dated(at, zone)}\nTo: ${to.join(', ')}`;
const quotable = (html: string, text: string) => html.trim() ? clean(html, { images: false, picture: () => null }).html : laidOut(text);
/** The message being answered; null when it's gone since, and what was written still goes. Its pictures from the web are left behind: they'd tell its sender whenever the answer was opened. */
async function answered(env: Env, a: Actor, id: string, forward = false): Promise<Answered | null> {
  if (gen1.isGen1(id)) {
    if (!gen1.hasGen1(env, a)) return null; const m = await gen1.full(env, a, id).catch((e) => { if (e instanceof Refused && e.code === 'not_found') return null; throw e; }); if (!m) return null; const from = { name: m.from?.name ?? '', address: lower(m.from?.email) }, own = idOf(m.messageId ?? '') || null;
    return { reply: own, refs: refsOf(m.references, own), thread: null, mailbox: 'gen1', quote: { header: forward ? passed(m.date, a.zone, from, flat(m.subject ?? ''), (m.to ?? []).map((p) => lower(p.email))) : said(m.date, a.zone, from), html: quotable(m.html ?? '', m.text ?? ''), text: m.text?.trim() ? m.text : inWords(m.html ?? ''), forward }, of: m.id };
  }
  const m = await messageOf(env.DB, a.account, id); if (!m || m.state === 'draft') return null;
  // (its conversation being removed for good as this is written would take the answer too, so that starts one of its own)
  const b = await bodyOf(env, m); return { reply: m.message_id, refs: refsOf(m.refs, m.message_id), thread: await threadOf(env.DB, a.account, m.thread) ? m.thread : null, mailbox: m.mailbox, quote: { header: forward ? passed(m.at, a.zone, { name: m.from_name, address: m.from_address }, m.subject, parsed<Who[]>(m.to_json, []).map((p) => p.address)) : said(m.at, a.zone, { name: m.from_name, address: m.from_address }), html: quotable(b.html, b.text), text: b.text.trim() ? b.text : inWords(b.html), forward }, of: null };
}
/** The first and the latest few: a long conversation's whole list would be too big a header. */
function refsOf(refs: string | null | undefined, own: string | null) { const all = [...new Set([...(refs ?? '').split(/\s+/), own ?? ''].map(idOf).filter(Boolean))]; return all.length > 20 ? [all[0]!, ...all.slice(-19)] : all; }

interface From extends Own { gen1?: boolean }
/** Which of this person's addresses it's from: the one asked for, or the one the message being answered came to, or their main one. */
async function from(env: Env, a: Actor, asked: string | undefined, reply: Answered | null): Promise<From> {
  const own = await owned(env, a.account), want = lower(asked), first = gen1.hasGen1(env, a), g = (address: string): From => ({ address, name: null, mailbox: 'gen1', state: 'on', gen1: true });
  const hit = want ? own.find((o) => o.address === want) : reply && reply.mailbox !== 'gen1' ? own.find((o) => o.mailbox === reply.mailbox) : undefined; if (hit) return hit;
  let t: Awaited<ReturnType<typeof gen1.addresses>> | null = null; if (first && (want || !reply || reply.mailbox === 'gen1')) { t = await gen1.addresses(env, a); if (!want ? t.main : t.all.includes(want)) return g(want || t.main); }
  // (written from an InFlite address that no longer works: with only one other there's nothing to ask)
  if (want) { if (own.length + (t?.all.length ?? 0) > 1 || !await env.DB.prepare('SELECT 1 FROM addresses WHERE account = ?1 AND address = ?2').bind(a.account, want).first()) throw new Refused('cannot', 'That isn’t one of your addresses.', { field: 'from' }); if (t?.main) return g(t.main); }
  if (own[0]) return own[0]; throw new Refused('cannot', 'Connect a mailbox first, in Settings, under Connections.', { field: 'from' });
}

/* ---- files ---- */
type Ops = (body: string) => D1PreparedStatement[];
/** The files a message should have, by the ids asked for. One from another message is copied; one no longer wanted waits a day, in case it was a mistake. */
async function gathered(env: Env, a: Actor, message: string, ids: string[], now: number): Promise<{ files: FileRow[]; ops: Ops }> {
  const db = env.DB, had = (await filesOf(db, a.account, [message])).get(message)!, files: FileRow[] = [], lost = () => new Refused('not_found', 'One of the files isn’t here any more. Add it again.', { field: 'files' });
  const other = ids.filter((id) => !had.some((f) => f.id === id || f.origin === id)), rows = other.length ? (await db.prepare(`SELECT * FROM files WHERE account = ?1 AND id IN (${marks(other.length, 2)})`).bind(a.account, ...other).all<FileRow>()).results : [];
  const total = () => { if (files.reduce((n, f) => n + f.size, 0) > FILES) throw new Refused('too_big', 'The files come to more than 18 MB. Take one out, or share it from Files.', { field: 'files' }); };
  const copied = async (origin: string, name: string, mime: string, bytes: Uint8Array): Promise<FileRow> => { const id = newId('fil'), key = keyOf.file(a.account, id); await env.MAIL.put(key, bytes); return { account: a.account, id, message, name, mime, size: bytes.length, cid: null, origin, pos: 0, key, at: now }; };
  for (const id of [...new Set(ids)]) {
    const mine = had.find((f) => f.id === id || f.origin === id), row = rows.find((f) => f.id === id); if (mine) { files.push(mine); total(); continue; }
    if (row && row.message === null) { files.push(row); total(); continue; }
    if (row) { const got = await env.MAIL.get(row.key); if (!got) throw lost(); files.push(await copied(id, row.name, row.mime, new Uint8Array(await got.arrayBuffer()))); total(); continue; }
    if (!gen1.isGen1(id) || !gen1.hasGen1(env, a)) throw lost();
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
interface Write { state: 'draft' | 'sending'; body: Body; from: { name: string; address: string; mailbox: string }; to: Who[]; cc: Who[]; bcc: Who[]; subject: string; reply: string | null; refs: string[]; thread: string; messageId: string | null; leaves: number | null; pass: string | null; files: FileRow[]; ops: Ops }
async function put(env: Env, account: string, id: string, w: Write, now: number): Promise<boolean> {
  const db = env.DB, body = keyOf.body(account, id), before = await db.prepare('SELECT body, thread FROM messages WHERE account = ?1 AND id = ?2').bind(account, id).first<{ body: string | null; thread: string }>(), words = w.body.written!, people = [...w.to, ...w.cc, ...w.bcc];
  await env.MAIL.put(body, JSON.stringify(w.body));
  let kept = false; try {
    const [r] = await db.batch([
      db.prepare(`INSERT INTO messages (account, id, thread, mailbox, state, message_id, reply, refs, from_name, from_address, to_json, cc_json, bcc_json, people, subject, preview, at, files, size, body, leaves, pass)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22) ON CONFLICT (account, id) DO UPDATE SET thread = ?3, mailbox = ?4, state = ?5, message_id = ?6, reply = ?7, refs = ?8, from_name = ?9, from_address = ?10, to_json = ?11, cc_json = ?12, bcc_json = ?13,
        people = ?14, subject = ?15, preview = ?16, at = ?17, files = ?18, size = ?19, body = ?20, leaves = ?21, pass = ?22, claimed = NULL, fetched = NULL, tries = 0, problem = NULL WHERE messages.state IN ('draft', 'failed') RETURNING id`)
        .bind(account, id, w.thread, w.from.mailbox, w.state, w.messageId, w.reply, w.refs.join(' ') || null, w.from.name, w.from.address, JSON.stringify(w.to), JSON.stringify(w.cc), JSON.stringify(w.bcc), peopleIn([w.from], people), w.subject, snippet(words.text, words.html), now, w.files.length, w.files.reduce((n, f) => n + f.size, words.text.length + (words.html?.length ?? 0)), body, w.leaves, w.pass),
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

export async function draft(env: Env, a: Actor, id: string, c: Compose, now: number): Promise<{ id: string; saved: string }> {
  good(id); const was = await messageOf(env.DB, a.account, id), no = gone(was); if (no) throw no; const from1 = gen1.isGen1(id) && !was; if (from1) { if (!gen1.hasGen1(env, a)) throw new Refused('not_found'); await gen1.movable(env, a, id); }
  const native = c.reply && !gen1.isGen1(c.reply) ? await messageOf(env.DB, a.account, c.reply) : null, own = await owned(env, a.account), address = lower(c.from), mine = own.find((o) => o.address === address), { files, ops } = await gathered(env, a, id, c.files ?? [], now);
  const kept = await put(env, a.account, id, {
    state: 'draft', body: { text: '', html: '', written: { text: c.text ?? '', ...(c.html ? { html: c.html } : {}), ...(c.reply ? { reply: c.reply } : {}), ...(c.quote ? { quote: c.quote } : {}) } }, from: { name: mine?.name ?? a.name, address, mailbox: mine?.mailbox ?? '' }, to: listed(c.to), cc: listed(c.cc), bcc: listed(c.bcc), subject: flat(c.subject ?? ''),
    reply: native?.message_id ?? null, refs: [], thread: native && native.state !== 'draft' && c.quote !== 'forward' ? native.thread : id, messageId: null, leaves: null, pass: null, files, ops,
  }, now);
  if (!kept) throw new Refused('already_done', 'That’s already been sent.'); if (from1) await moved(env, a, id); return { id, saved: iso(now) };
}
export async function undraft(env: Env, a: Actor, id: string): Promise<void> {
  const db = env.DB, files = (await filesOf(db, a.account, [id])).get(id)!, r = await db.prepare("DELETE FROM messages WHERE account = ?1 AND id = ?2 AND state IN ('draft', 'failed') RETURNING body, thread, word").bind(a.account, id).first<{ body: string | null; thread: string; word: number | null }>();
  if (r) { await db.batch([db.prepare('DELETE FROM files WHERE account = ?1 AND message = ?2').bind(a.account, id), db.prepare('DELETE FROM words WHERE rowid = ?1').bind(r.word), ...rethread(db, a.account, r.thread)]); await binned(env, [r.body, ...files.map((f) => f.key)]); return; }
  const no = gone(await messageOf(db, a.account, id)); if (no) throw no;
  if (gen1.isGen1(id) && gen1.hasGen1(env, a)) await gen1.removeDraft(env, a, id).catch((e) => { if (!(e instanceof Refused && e.code === 'not_found')) throw e; });
}

/* ---- sending it ---- */
export async function send(env: Env, a: Actor, c: BodyOf<'mail.send'>, now: number): Promise<{ id: string; leaves: number }> {
  const db = env.DB, id = good(c.id ?? newId('msg')), was = await messageOf(db, a.account, id), no = gone(was); if (no) throw no;
  const from1 = gen1.isGen1(id) && !was; if (from1) { if (!gen1.hasGen1(env, a)) throw new Refused('not_found'); await gen1.movable(env, a, id); }
  const seen = new Set<string>(), once = (l: string[]) => listed(l).filter((p) => !seen.has(p.address) && seen.add(p.address)), to = once(c.to), cc = once(c.cc), bcc = once(c.bcc);
  if (!seen.size) throw new Refused('bad_request', 'Add someone to send it to.', { field: 'to' }); if (seen.size > 50) throw new Refused('cannot', 'A message can go to 50 people at most.', { field: 'to' });
  const forward = c.quote === 'forward', of = c.reply ? await answered(env, a, c.reply, forward) : null; if (forward && !of) throw new Refused('cannot', 'The message you’re forwarding isn’t here any more.');
  // (something passed on starts a conversation of its own)
  const reply = forward ? null : of, f = await from(env, a, c.from, of), name = flat(f.name || a.name, 200);
  if (f.state === 'signed-out') throw new Refused('source_signed_out', `Sign in to ${f.address} again, then send it.`);
  if (f.mailbox === 'inflite' && ((await db.prepare("SELECT count(*) AS n FROM messages WHERE account = ?1 AND state IN ('sending', 'sent') AND at > ?2 AND mailbox = 'inflite'").bind(a.account, now - DAY).first<number>('n')) ?? 0) >= TODAY) throw new Refused('slow_down', 'You’ve sent 200 messages since yesterday, which is as many as InFlite sends in a day.', { retry: 3600 });
  const { files, ops } = await gathered(env, a, id, c.files, now), subject = flat(c.subject), rich = c.html?.trim() ? clean(c.html, { images: true, picture: () => null }).html : '';
  // (Gen 1's Mail puts the name and the message it answers in itself, so it's given the parts)
  const text = c.text.trim() ? c.text : inWords(rich), under: Quoting = c.quote ?? (rich ? 'none' : 'reply'), quote = of && under !== 'none' ? of.quote : null;
  // (words with their own formatting have the original put under them here; plain ones, by whatever lays them out)
  const whole = rich && quote ? withQuote(text, quote, rich) : { text, html: rich }, who = { name, from: f.address }, cooked = f.gen1 ? whole : rich ? { text: whole.text, html: personalMessage('', who, { richHtml: whole.html }).html } : personalMessage(text, who, { quote });
  const thread = reply?.thread ?? id, leaves = now + holdOf(env), kept = await put(env, a.account, id, {
    state: 'sending', body: { ...cooked, written: { text: c.text, ...(rich ? { html: rich } : {}), ...(c.reply ? { reply: c.reply } : {}), ...(c.quote ? { quote: c.quote } : {}) }, ...(f.gen1 && quote && !rich ? { quote: of!.of ? { of: of!.of, mode: under } : quote } : {}) }, from: { name, address: f.address, mailbox: f.mailbox }, to, cc, bcc, subject,
    reply: reply?.reply ?? null, refs: reply?.refs ?? [], thread, messageId: f.mailbox === 'inflite' || f.gen1 ? null : letterId(f.address), leaves, files, ops, pass: f.gen1 ? await keep(env.KEEP_KEY, 'gen1', `${a.account} ${id}`, JSON.stringify({ id: a.gen1!.id, cookie: a.gen1!.cookie })) : null,
  }, now);
  if (!kept) throw new Refused('already_done', 'That’s already been sent.'); if (from1) await moved(env, a, id); return { id, leaves };
}
/** Takes one back, while it's still here; or one that couldn't be sent. It's a draft again. */
export async function unsend(env: Env, account: string, id: string): Promise<Row> {
  const db = env.DB, r = await db.prepare("UPDATE messages SET state = 'draft', leaves = NULL, claimed = NULL, fetched = NULL, tries = 0, problem = NULL, pass = NULL, message_id = NULL WHERE account = ?1 AND id = ?2 AND (state = 'failed' OR (state = 'sending' AND claimed IS NULL)) RETURNING *").bind(account, id).first<Row>();
  if (!r) { const m = await messageOf(db, account, id); if (!m || m.state === 'received') throw new Refused('not_found'); if (m.state === 'draft') return m; throw new Refused('cannot', 'It’s already gone.'); }
  await db.batch([...unsaid(db, account, id), ...rethread(db, account, r.thread)]); return { ...r, word: null };
}

/* ---- its going ---- */
type After = Pick<FoundJob, 'touched' | 'tell'>;
/** How it went. A message that's already been settled stays as it was. */
export async function settled(env: Env, account: string, id: string, how: { ok: true; messageId?: string } | { ok: false; say: string; /** only if live never came for it */ unfetched?: boolean }): Promise<After | null> {
  const db = env.DB, r = await db.prepare("UPDATE messages SET state = ?3, message_id = coalesce(?4, message_id), problem = ?5, leaves = NULL, pass = NULL WHERE account = ?1 AND id = ?2 AND state = 'sending' AND claimed IS NOT NULL AND (NOT ?6 OR fetched IS NULL) RETURNING thread, subject, mailbox, body").bind(account, id, how.ok ? 'sent' : 'failed', how.ok ? how.messageId ?? null : null, how.ok ? null : flat(how.say, 300), Number(!how.ok && !!how.unfetched)).first<Pick<Row, 'thread' | 'subject' | 'mailbox' | 'body'>>();
  if (!r) return null;
  // (Gen 1's Mail has its own copy of what it sent)
  if (how.ok && r.mailbox === 'gen1') { const files = (await filesOf(db, account, [id])).get(id)!; await db.batch([db.prepare('DELETE FROM words WHERE rowid = (SELECT word FROM messages WHERE account = ?1 AND id = ?2)').bind(account, id), db.prepare('DELETE FROM messages WHERE account = ?1 AND id = ?2').bind(account, id), db.prepare('DELETE FROM files WHERE account = ?1 AND message = ?2').bind(account, id), ...rethread(db, account, r.thread)]); await binned(env, [r.body, ...files.map((f) => f.key)]); }
  else await db.batch(rethread(db, account, r.thread));
  return { touched: [{ space: account, kind: 'mail' }], ...(how.ok ? {} : { tell: [{ account, title: 'Your message wasn’t sent', body: how.say, url: `/people/mail/${r.thread}`, tag: id, kind: 'mail' as const }] }) };
}
const spread = async (env: Env, account: string, x: After | null) => { if (x) await env.FOUND.send({ do: 'found', account, items: [], ...x }).catch((e) => broke('tell', e)); };
const REFUSED: Record<string, string> = {
  E_DAILY_LIMIT_EXCEEDED: 'InFlite can’t send any more mail today. Try again tomorrow.', E_CONTENT_TOO_LARGE: 'It’s too big to send. Take a file out and try again.', E_RECIPIENT_SUPPRESSED: 'Mail to one of those addresses has bounced before, so it wasn’t sent. Check them and try again.',
  E_RECIPIENT_NOT_ALLOWED: 'InFlite can’t send to one of those addresses.', E_RECIPIENT_PLAN_RESTRICTED: 'InFlite can’t send to one of those addresses.', E_DELIVERY_FAILED: 'It couldn’t be delivered. Check the addresses and try again.', E_VALIDATION_ERROR: 'One of the addresses isn’t right. Check them and try again.',
};
const filesFor = async (env: Env, account: string, id: string) => Promise.all((await filesOf(env.DB, account, [id])).get(id)!.map(async (row) => { const got = await env.MAIL.get(row.key); if (!got) throw new Error('a file has gone'); return { row, bytes: new Uint8Array(await got.arrayBuffer()) }; }));
const plain = (w: Who) => w.name ? { email: w.address, name: w.name } : w.address;

/** Sends one whose time has come. Asked twice at once, it goes once. */
export async function leave(env: Env, account: string, id: string, now: number): Promise<void> {
  const db = env.DB, m = await db.prepare("UPDATE messages SET claimed = ?3 WHERE account = ?1 AND id = ?2 AND state = 'sending' AND claimed IS NULL AND leaves <= ?3 RETURNING *").bind(account, id, now).first<Row>(); if (!m) return;
  const back = (wait: number) => db.prepare("UPDATE messages SET claimed = NULL, tries = tries + 1, leaves = ?3 WHERE account = ?1 AND id = ?2 AND state = 'sending'").bind(account, id, now + wait).run();
  const end = async (how: Parameters<typeof settled>[3]) => spread(env, account, await settled(env, account, id, how)), people = (s: string) => parsed<Who[]>(s, []);
  if (m.mailbox !== 'inflite' && m.mailbox !== 'gen1') { try { await env.FOUND.send({ do: 'send', account, mailbox: m.mailbox, id }); } catch (e) { broke('send:queue', e); await back(MIN); } return; }
  // (until it's handed over nothing has left, so anything that goes wrong is only worth another go)
  let b: Body, files: Awaited<ReturnType<typeof filesFor>>; try { [b, files] = await Promise.all([bodyOf(env, m), filesFor(env, account, id)]); } catch (e) { broke('send:read', e); await (m.tries < 5 ? back(MIN) : end({ ok: false, say: 'One of its files couldn’t be read. Take it out and try again.' })); return; }
  const refs = m.refs?.split(' ') ?? [], to = people(m.to_json), cc = people(m.cc_json), bcc = people(m.bcc_json);
  if (m.mailbox === 'gen1') {
    let who: { id: string; cookie: string }; try { who = JSON.parse(await reveal(env.KEEP_KEY, 'gen1', `${account} ${id}`, m.pass ?? '')) as typeof who; } catch { return end({ ok: false, say: 'Sign in to your first InFlite Mail again, then send it.' }); }
    const r = await gen1.send(env, who, { key: (await hashText(`${account} ${id}`)).slice(0, 43), from: m.from_address, to, cc, bcc, subject: m.subject, text: b.text, html: b.html || undefined, reply: m.reply, refs, quote: (b.quote ?? null) as gen1.Out['quote'], files });
    return end(r.ok ? { ok: true } : { ok: false, say: r.say });
  }
  if (!works(env, m.from_address)) return end({ ok: false, say: 'The address it was from doesn’t work. Open it, and send it from another.' });
  let sent: { messageId?: string } | void;
  try {
    sent = await env.EMAIL.send({
      from: m.from_name ? { email: m.from_address, name: m.from_name } : m.from_address, subject: m.subject, text: b.text, html: b.html, ...(to.length ? { to: to.map(plain) } : {}), ...(cc.length ? { cc: cc.map(plain) } : {}), ...(bcc.length ? { bcc: bcc.map(plain) } : {}),
      ...(m.reply ? { headers: { 'In-Reply-To': `<${m.reply}>`, References: refs.map((r) => `<${r}>`).join(' ') } } : {}), ...(files.length ? { attachments: files.map((f) => ({ disposition: 'attachment' as const, filename: f.row.name, type: f.row.mime, content: f.bytes })) } : {}),
    } as EmailMessageBuilder);
  } catch (e) {
    const code = String((e as { code?: unknown })?.code ?? ''); broke('send', e);
    if (['E_RATE_LIMIT_EXCEEDED', 'E_EMAIL_SENDING_NOT_READY'].includes(code)) { await (m.tries < 5 ? back((m.tries + 1) * MIN) : end({ ok: false, say: 'InFlite is sending too much mail just now. Try again later.' })); return; }
    await end({ ok: false, say: REFUSED[code] ?? (e instanceof TypeError || (/^E_/.test(code) && code !== 'E_INTERNAL_SERVER_ERROR') ? 'InFlite couldn’t send it. Try again later.' : UNSURE) }); return;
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
/** One on its way out through a connected mailbox, whole. */
export async function out(env: Env, account: string, id: string, now: number): Promise<Uint8Array> {
  const m = await env.DB.prepare("UPDATE messages SET fetched = ?3 WHERE account = ?1 AND id = ?2 AND state = 'sending' AND claimed IS NOT NULL AND mailbox NOT IN ('inflite', 'gen1') RETURNING *").bind(account, id, now).first<Row>(); if (!m) throw new Refused('not_found');
  const [b, files] = await Promise.all([bodyOf(env, m), filesFor(env, account, id)]), people = (s: string) => parsed<Who[]>(s, []);
  return write({ from: { name: m.from_name, address: m.from_address }, to: people(m.to_json), cc: people(m.cc_json), bcc: people(m.bcc_json), subject: m.subject, text: b.text, html: b.html, files: files.map((f) => ({ name: f.row.name, mime: f.row.mime, bytes: f.bytes })), id: m.message_id ?? letterId(m.from_address), date: m.at, reply: m.reply, references: m.refs?.split(' ') ?? [] });
}
