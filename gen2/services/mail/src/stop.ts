// Asking a sender to stop. Only ever in a way the message itself gives, from a sender that's proved, and only when it's
// pressed: anything less certain is a page for the person to open themselves. InFlite never opens one for them.
import { Refused, type AnswerOf } from '@inflite/contract';
import { hashText, newId, together, type Context, type Handlers } from '@inflite/server';
import { sameSender, siteOf } from '../reader/parcels.js';
import { ownOf } from './addresses.ts';
import { hasMail } from './allowed.ts';
import * as gen1 from './gen1box.ts';
import { wished, wishes } from './marks.ts';
import { flat } from './mime.ts';
import { usesGen1 } from './old/index.ts';
import { proof } from './read.ts';
import { send } from './send.ts';
import { writesTo } from './senders.ts';
import { messageOf, threadOf } from './store.ts';
import { DAY, broke, domainOf, keyOf, lower, parsed, type Env, type Row } from './env.ts';

export type MailStop = AnswerOf<'mail.unsubscribe'>['stop'];
/** How a message says to stop, as it's kept with it (`messages.stop`). `list`: its List-Id and the site that stops it, or its sender. `url`: for press and page, and for mail the page to fall back on. */
export interface Way { way: MailStop['way']; list: string; to: string; subject?: string; url?: string }
/** What a message's own headers say, and whether its sender is proved. */
export interface Asked { unsubscribe: string | null; post: string | null; list: string | null; from: string; proved: boolean }

/* ---- what a message says ---- */
// (live looks harder at where a press goes, just before it goes: services/live/src/safe.ts. This is so that nothing it would refuse is offered)
const INSIDE = /(^|\.)(localhost|localdomain|local|internal|intranet|private|corp|home|lan|arpa|onion|invalid|inflite\.ai)$/;
const outside = (h: string) => h.length <= 253 && /^([a-z0-9_]([a-z0-9_-]*[a-z0-9])?\.)+[a-z]([a-z0-9-]*[a-z0-9])?$/.test(h) && !INSIDE.test(h);
const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, '');
function page(s: string): string | null {
  let u: URL; try { u = new URL(s); } catch { return null; }
  return u.protocol === 'https:' && !u.username && !u.password && !u.port && outside(u.hostname) && u.href.length <= 2000 ? u.href : null;
}
/** One plain address, and what to put as the subject. Words given for the body are never used; anything else it asks for (a copy to someone, say) and it isn't used at all. */
function letter(s: string): { to: string; subject: string } | null {
  const m = /^mailto:([^?]*)(?:\?(.*))?$/i.exec(s); if (!m) return null;
  try {
    const to = lower(decodeURIComponent(m[1]!)), said = (m[2] ?? '').split('&').filter(Boolean).map((p) => { const i = p.indexOf('='); return i < 0 ? [p, ''] : [p.slice(0, i), p.slice(i + 1)]; }).map(([k, v]) => [lower(decodeURIComponent(k!)), decodeURIComponent(v!)] as const);
    if (to.length > 254 || !/^[\w+=~/-]+(\.[\w+=~/-]+)*@[^@]+$/.test(to) || !outside(to.split('@')[1]!)) return null;
    const subjects = said.filter(([k]) => k === 'subject'); if (subjects.length > 1 || said.some(([k, v]) => !['subject', 'body'].includes(k) || (k === 'subject' && /[\r\n]/.test(v)))) return null;
    // (what's shown is what goes: nothing in it that can't be seen)
    return { to, subject: flat((subjects[0]?.[1] ?? '').replace(/\p{Cf}/gu, ''), 120).trim() || 'Unsubscribe' };
  } catch { return null; }
}
/** Where anyone can have an address, besides those the reader knows of. */
const SHARED = new Set('fastmail.com gmx.de gmx.net hey.com mail.com ntlworld.com rocketmail.com sky.com talktalk.net tuta.com tutanota.com virginmedia.com web.de ymail.com zoho.com'.split(' '));
/** The same sender's by its domain. Where that may be a country's own ending that anyone can have a name under (me.uk, edu.au), only at that very domain, or above or below it; and at a mail service, only the very same address. */
function theirs(from: string, to: string): boolean {
  const a = from.split('@')[1] ?? '', b = to.split('@')[1] ?? ''; return from === to || (sameSender(from, to) && !SHARED.has(b) && (!/^[a-z]{2,3}\.[a-z]{2}$/.test(siteOf(to)) || a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`)));
}
/** The best way there is. Null: none that's safe to offer. */
export function wayOf(a: Asked): Way | null {
  // (one can be folded over lines, so spaces mean nothing in it)
  const all = [...(a.unsubscribe ?? '').matchAll(/<([^<>]*)>/g)].slice(0, 10).map((m) => m[1]!.replace(/\s+/g, '')), from = lower(a.from);
  const url = all.map(page).find((x) => x) ?? undefined, mail = a.proved ? all.map(letter).find((x) => x && theirs(from, x.to)) : null, to = url ? hostOf(url) : mail?.to; if (!to) return null;
  // (a List-Id is only what the sender says: with the site it goes to, one list can't pass for having been asked because another was)
  const id = lower(flat(/<([^<>]*)>/.exec(a.list ?? '')?.[1] ?? a.list ?? '', 200)), list = id ? `${id} ${siteOf(to)}` : from;
  if (url && a.proved && /^\s*list-unsubscribe\s*=\s*one-click\s*$/i.test(a.post ?? '')) return { way: 'press', list, to, url };
  return mail ? { way: 'mail', list, ...mail, ...(url ? { url } : {}) } : { way: 'page', list, to, url: url! };
}
const HEAD = 64 * 1024;
/** Every value of each header, from the top, each on one line. One that's cut off isn't there. */
export function headers(raw: Uint8Array): (k: string) => string[] {
  const s = new TextDecoder().decode(raw.subarray(0, 4 * HEAD)), end = /\r?\n\r?\n/.exec(s), lines = (end ? s.slice(0, end.index) : s).replace(/\r?\n[ \t]/g, ' ').split(/\r?\n/); if (!end) lines.pop();
  return (k) => lines.flatMap((l) => { const i = l.indexOf(':'); return i > 0 && l.slice(0, i).trim().toLowerCase() === k ? [l.slice(i + 1).replace(/\s+/g, ' ').trim()] : []; });
}
/** What to keep in `messages.stop` for a message as it came: '' when there's no way. A header that's there twice may be someone's who passed it on, so it counts for nothing. */
export function stopIn(raw: Uint8Array, from: string, proved: boolean): string {
  const h = headers(raw), one = (k: string) => { const all = h(k); return all.length === 1 ? all[0]! : null; };
  const w = wayOf({ unsubscribe: one('list-unsubscribe'), post: one('list-unsubscribe-post'), list: one('list-id'), from, proved }); return w ? JSON.stringify(w) : '';
}
/** The message with `stop` and `proved` said. One that came before either was kept has them read from its original, once. */
export async function looked(env: Env, account: string, m: Row): Promise<Row> {
  if (m.stop !== null || m.state !== 'received') return m;
  try {
    const [got, host] = await Promise.all([m.raw ? env.MAIL.get(keyOf.raw(account, m.id), { range: { offset: 0, length: HEAD } }) : null, m.mailbox === 'inflite' ? 'cloudflare' : env.DB.prepare("SELECT coalesce(nullif(host, ''), address) AS host FROM mailboxes WHERE account = ?1 AND id = ?2").bind(account, m.mailbox).first<string>('host')]);
    const raw = got ? new Uint8Array(await got.arrayBuffer()) : new Uint8Array(), proved = m.proved ?? Number(proof(headers(raw)('authentication-results'), m.from_address, host).from === 'proved'), stop = stopIn(raw, m.from_address, proved === 1);
    await env.DB.prepare('UPDATE messages SET stop = ?3, proved = coalesce(proved, ?4) WHERE account = ?1 AND id = ?2 AND stop IS NULL').bind(account, m.id, stop, proved).run(); return { ...m, stop, proved };
  } catch (e) { broke('stop:look', e); return m; }
}

/* ---- what's offered ---- */
const LONG = 10 * DAY, WORDS = 'Please unsubscribe me.', YOURSELF = 'Their site needs you to do it yourself.', SILENT = 'Their site didn’t answer. Try again later.', STILL = 'They’re still writing.';
interface Stop { id: string; way: 'press' | 'mail'; url: string | null; state: 'asked' | 'done' | 'failed'; said: string | null; at: number; /** how the message that asks is getting on */ went: Row['state'] | null; problem: string | null }
interface Offer { way: Way; stop: MailStop; had: Stop | null; /** mail only: which of theirs it's from */ from?: string }
/** Which of theirs a request to stop by mail goes from: the one it came to, and never another, which would tell the sender of it. Null when it may not be sent: nobody but the sender gets to choose who's written to, and never someone this person knows. */
async function sender(env: Env, account: string, m: Row, to: string): Promise<string | null> {
  const own = await ownOf(env, account), at = to.split('@')[1]!, under = (d: string) => at === d || at.endsWith(`.${d}`);
  // (before it was kept which one that was, each mailbox had only one)
  const from = own.find((o) => m.came ? o.address === lower(m.came) : o.mailbox === m.mailbox && !o.home);
  if (!from || !theirs(m.from_address, to) || own.some((o) => o.address === to) || under(domainOf(env)) || (env.HOME_DOMAIN && under(env.HOME_DOMAIN))) return null;
  if (await env.DB.prepare("SELECT 1 FROM domains WHERE domain = ?1 OR substr(?1, -length(domain) - 1) = '.' || domain").bind(at).first() || await writesTo(env.DB, account, to)) return null;
  return from.address;
}
async function offerOf(env: Env, account: string, row: Row): Promise<Offer | null> {
  const m = await looked(env, account, row), kept = parsed<Way | null>(m.stop, null), sure = m.proved === 1; if (m.state !== 'received' || !kept || (await threadOf(env.DB, account, m.thread))?.box === 'spam') return null;
  const from = kept.way === 'mail' && sure ? await sender(env, account, m, kept.to) : null, open = (): Way | null => kept.url ? { way: 'page', list: kept.list, to: hostOf(kept.url), url: kept.url } : null, way = (kept.way === 'press' && sure) || from ? kept : open(); if (!way) return null;
  // (only a proved one is known to be from a list that's been asked)
  const had = sure ? await env.DB.prepare('SELECT s.id, s.way, s.url, s.state, s.said, s.at, m.state AS went, m.problem FROM stops s LEFT JOIN messages m ON m.account = s.account AND m.id = s.id WHERE s.account = ?1 AND s.list = ?2').bind(account, way.list).first<Stop>() : null;
  const said = (w: Way, state: MailStop['state'], why?: string | null): Offer => ({ way: w, had, ...(from ? { from } : {}), stop: { way: w.way, to: w.to, ...(w.way === 'mail' ? { subject: w.subject } : {}), ...(w.way === 'page' ? { href: w.url } : {}), message: m.id, state, ...(why ? { said: why } : {}) } });
  if (!had) return said(way, 'can'); const late = m.at > had.at + LONG ? STILL : null;
  if (had.way === 'mail') {
    // (`done` is that it's gone, which isn't a yes. One taken back before it went, or thrown away, was never asked)
    if (had.state === 'done' || had.went === 'sending' || had.went === 'sent') return said(way, 'asked', late); return had.went === 'failed' ? said(way, 'failed', had.problem) : said(way, 'can');
  }
  // (no address to ask at any more: their site has said that it's for the person to do)
  const theirsToDo = had.state === 'failed' && !had.url ? open() : null; return theirsToDo ? said(theirsToDo, 'failed', had.said) : said(way, had.state, had.state === 'done' ? late : had.said);
}
/** What to offer for a message, and how asking has gone. Null when there's nothing to offer. `said` with one that's asked or done: they're still writing, ten days on. */
export const stopFor = async (env: Env, account: string, m: Row): Promise<MailStop | null> => (await offerOf(env, account, m))?.stop ?? null;

/* ---- asking ---- */
/** What that list has sent, out of the inbox. Not a conversation anyone else has written in, or one that's been put off. */
async function archived(env: Env, account: string, m: Row, list: string, now: number): Promise<string[]> {
  // (one that's never been looked at goes by who it's from. The index is named, or this database reads all of a person's messages for each conversation)
  const its = "messages m INDEXED BY messages_thread WHERE m.account = ?1 AND m.thread = t.id AND m.state <> 'draft'", same = "(m.state = 'received' AND CASE WHEN m.stop IS NULL THEN m.from_address = ?2 AND m.bulk = 1 ELSE coalesce(json_extract(nullif(m.stop, ''), '$.list') = ?3, 0) END)";
  const { results } = await env.DB.prepare(`SELECT t.id FROM threads t WHERE t.account = ?1 AND t.box = 'inbox' AND (t.later IS NULL OR t.later <= ?4) AND EXISTS (SELECT 1 FROM ${its}) AND NOT EXISTS (SELECT 1 FROM ${its} AND NOT ${same}) ORDER BY t.at DESC`).bind(account, m.from_address, list, now).all<{ id: string }>();
  const ids = results.map((r) => r.id); if (!ids.length) return ids;
  await together(env.DB, [env.DB.prepare("UPDATE threads SET box = 'archive', later = NULL WHERE account = ?1 AND box = 'inbox' AND id IN (SELECT value FROM json_each(?2))").bind(account, JSON.stringify(ids)), ...wishes(env.DB, account, ids, { box: 'archive' }, now)]); return ids;
}
async function press(c: Context<'mail.unsubscribe', Env>, m: Row, o: Offer): Promise<void> {
  const { env, mine } = c, id = newId('stp'), had = o.had?.id ?? '';
  // (pressed twice at once, or on two devices, one of them asks)
  const r = await env.DB.prepare("INSERT INTO stops (account, id, list, address, message, way, url, state, at) VALUES (?1, ?2, ?3, ?4, ?5, 'press', ?6, 'asked', ?7) ON CONFLICT (account, list) DO UPDATE SET id = ?2, address = ?4, message = ?5, way = 'press', url = ?6, state = 'asked', said = NULL, at = ?7 WHERE stops.id = ?8 RETURNING id").bind(mine, id, o.way.list, m.from_address, m.id, o.way.url!, +c.now, had).first(); if (!r) return;
  try { await env.FOUND.send({ do: 'stop', account: mine, id }); }
  catch (e) { broke('stop:queue', e); await env.DB.prepare('DELETE FROM stops WHERE account = ?1 AND id = ?2').bind(mine, id).run(); throw new Refused('busy', 'InFlite couldn’t ask them just now. Try again in a minute.'); }
}
/** Written as any message is, so it's in Sent, and can be taken back until it goes. Its id comes from the list, so there's only ever one, and says that it isn't to someone they write to (./senders.ts). */
async function write(c: Context<'mail.unsubscribe', Env>, m: Row, o: Offer): Promise<void> {
  const { env, mine } = c, id = `ask_${await hashText(o.way.list)}`;
  try { await send(env, c.actor, { id, from: o.from, to: [o.way.to], cc: [], bcc: [], subject: o.way.subject!, text: WORDS, files: [] }, +c.now, true); } catch (e) { if (!(e instanceof Refused && e.code === 'already_done')) throw e; }
  await env.DB.prepare("INSERT INTO stops (account, id, list, address, message, way, state, at) VALUES (?1, ?2, ?3, ?4, ?5, 'mail', 'asked', ?6) ON CONFLICT (account, list) DO UPDATE SET id = ?2, address = ?4, message = ?5, way = 'mail', url = NULL, state = 'asked', said = NULL, at = ?6").bind(mine, id, o.way.list, m.from_address, m.id, +c.now).run();
}
async function unsubscribe(c: Context<'mail.unsubscribe', Env>): Promise<AnswerOf<'mail.unsubscribe'>> {
  const { env, mine, params: { id }, body: b } = c, m = await messageOf(env.DB, mine, b.message);
  if (!m || m.thread !== id || m.state !== 'received') throw gen1.isGen1(id) && await usesGen1(env, c.actor) ? new Refused('cannot', 'That one’s still in the older InFlite, so InFlite can’t ask them to stop from here yet.') : new Refused('not_found');
  const o = await offerOf(env, mine, m); if (!o) throw new Refused('cannot', 'This message doesn’t give a way to unsubscribe that InFlite can use.');
  // (everything about where it goes and what it says is worked out again here, never taken from what was asked)
  if (o.way.way !== 'page' && ['can', 'failed'].includes(o.stop.state)) await (o.way.way === 'mail' ? write : press)(c, m, o);
  const threads = b.archive ? await archived(env, mine, m, o.way.list, +c.now) : [], now = await offerOf(env, mine, m) ?? o;
  if (threads.length) c.later(wished(env, mine).catch((e) => broke('marks', e))); c.touch(mine, 'mail'); return { stop: now.stop, threads };
}

/** Every ten minutes: one that's had no answer for a day didn't work, and a message that asks has gone once it's sent. */
export async function unanswered(env: Env, now: number): Promise<void> {
  const [late] = await env.DB.batch<{ account: string }>([env.DB.prepare("UPDATE stops SET state = 'failed', said = ?2 WHERE way = 'press' AND state = 'asked' AND at < ?1 RETURNING account").bind(now - DAY, SILENT),
    env.DB.prepare("UPDATE stops SET state = 'done' WHERE way = 'mail' AND state = 'asked' AND EXISTS (SELECT 1 FROM messages m WHERE m.account = stops.account AND m.id = stops.id AND m.state = 'sent')")]);
  for (const account of new Set(late!.results.map((r) => r.account))) await env.FOUND.send({ do: 'found', account, items: [], touched: [{ space: account, kind: 'mail' }] }).catch((e) => broke('tell', e));
}

export const stopViews: Pick<Handlers<'mail', Env>, 'mail.unsubscribe' | 'mail.stopping' | 'mail.stopped'> = {
  'mail.unsubscribe': unsubscribe,
  'mail.stopping': async (c) => { const url = await hasMail(c.env, c.mine) && await c.env.DB.prepare("SELECT url FROM stops WHERE account = ?1 AND id = ?2 AND way = 'press' AND state = 'asked'").bind(c.mine, c.params.id).first<string>('url'); if (!url) throw new Refused('not_found'); return { url }; },
  'mail.stopped': async (c) => {
    const { ok, page: self } = c.body, r = await c.env.DB.prepare("UPDATE stops SET state = ?3, said = ?4, url = CASE WHEN ?5 THEN NULL ELSE url END WHERE account = ?1 AND id = ?2 AND way = 'press' AND state = 'asked'").bind(c.mine, c.params.id, ok ? 'done' : 'failed', ok ? null : self ? YOURSELF : SILENT, Number(!ok && !!self)).run();
    if (r.meta.changes) c.touch(c.mine, 'mail'); return { ok: true };
  },
};
