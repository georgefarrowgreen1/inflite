// A message as it came, read into what's kept: who it's from and whether that can be believed, its words, its files.
import { BOUNDS, loadRust, readIncoming, readerMode, type As, type Read } from '../reader/reader.js';
import { siteOf } from '../reader/parcels.js';
import { flat, idOf } from './mime.ts';
import { spelt } from './plainer.ts';
import { isTnef, unpack } from './tnef.ts';
import { DAY, MB, MIN, domainOf, lower, type Env, type Who } from './env.ts';

export interface Kept { name: string; mime: string; bytes: Uint8Array; cid: string | null; method: string | null }
export interface Letter {
  from: Who; to: Who[]; cc: Who[]; replyTo: string | null; subject: string; messageId: string; /** its own, not one made here */ ownId: boolean; reply: string | null; refs: string[];
  at: number; text: string; html: string; preview: string; files: Kept[]; bulk: boolean; /** nobody wrote it: an out-of-office, say, which isn't an answer */ auto: boolean; fromName: string; proof: Proof;
}
/** Whether the address it says it's from is where it came from, as the server that took it in found. `junk`: it wasn't, and the owner of that address asks for such mail to be turned away. */
export interface Proof { from: 'proved' | 'unknown' | 'false'; junk: boolean }

const enc = new TextEncoder(), DEAR = 5 * DAY;
/** The servers known to put their own Authentication-Results on what they take in, by the site a mailbox is on, with how theirs begin. */
const GOOGLE = ['google.com'], APPLE = ['icloud.com'], YAHOO = ['yahoo.com', 'aol.com'], FASTMAIL = ['messagingengine.com', 'fastmail.com'], OUTLOOK = /^(spf|dkim)=/;
const SERVERS: Record<string, string[] | RegExp> = { cloudflare: ['cloudflare.net'], 'gmail.com': GOOGLE, 'googlemail.com': GOOGLE, 'google.com': GOOGLE, 'googleapis.com': GOOGLE, 'icloud.com': APPLE, 'me.com': APPLE, 'mac.com': APPLE, 'yahoo.com': YAHOO, 'yahoo.co.uk': YAHOO, 'ymail.com': YAHOO, 'aol.com': YAHOO, 'fastmail.com': FASTMAIL, 'messagingengine.com': FASTMAIL,
  // (Outlook doesn't sign its own: they begin with what it found)
  'outlook.com': OUTLOOK, 'office365.com': OUTLOOK, 'hotmail.com': OUTLOOK, 'live.com': OUTLOOK, 'msn.com': OUTLOOK };
/** Anyone can write an Authentication-Results header. Only those at the very top, by the server this mailbox is on, may be its word; and none are for a server that isn't known to write one, as then the first is the sender's. */
function ours(results: string[], host: string | null): string[] {
  const site = host === 'cloudflare' ? host : siteOf(host ?? ''), ids = Object.hasOwn(SERVERS, site) ? SERVERS[site]! : [], out: string[] = [];
  for (const r of results) { const id = serverOf(r); if (!(ids instanceof RegExp ? ids.test(id) : ids.some((x) => id === x || id.endsWith(`.${x}`)))) break; out.push(r); }
  return out;
}
const serverOf = (r: string) => /^\s*([^\s;]+)/.exec(r)?.[1]?.toLowerCase() ?? '';
export function proof(results: string[], from: string, host: string | null): Proof {
  const mine = ours(results, host), fails = (r: string) => /\bdmarc\s*=\s*fail\b/i.test(r);
  if (mine.some(fails)) return { from: 'false', junk: /\b(?:policy\.dmarc|p|action|dis)\s*=\s*["']?(?:quarantine|reject|oreject)\b/i.test(mine.join(' ')) };
  // (each writes one, above any that came with the message. Apple writes one for each thing it looked at)
  const own = mine[0] && serverOf(mine[0]).endsWith('.icloud.com') ? mine.find((r) => serverOf(r) === 'dmarc.icloud.com') : mine[0];
  // (what's in quotes is the sender's: an address can hold nearly anything)
  const said = [...`;${(own ?? '').replace(/"(?:\\.|[^"\\])*"?/g, '')}`.matchAll(/;\s*dmarc\s*=\s*([a-z]+)\b([^;]*)/gi)], one = said.length === 1 ? said[0]! : null;
  const named = lower(/\bheader\.from\s*=\s*<?(?:[^\s;()<>@]*@)?([^\s;()<>]+)/i.exec(one?.[2] ?? '')?.[1]), d = lower(from).replace(/^.*@/, '');
  // (what passed was somebody else's name: the one it shows isn't what was looked at)
  if (one?.[1]!.toLowerCase() === 'pass' && named && d && d !== named && !d.endsWith(`.${named}`) && !named.endsWith(`.${d}`)) return { from: 'false', junk: false };
  return { from: one?.[1]!.toLowerCase() === 'pass' && !results.some(fails) && !!d && (!named || d === named || d.endsWith(`.${named}`)) ? 'proved' : 'unknown', junk: false };
}

const bytes = (c: Uint8Array | ArrayBuffer | string) => typeof c === 'string' ? enc.encode(c) : c instanceof Uint8Array ? c : new Uint8Array(c);
const ADDRESS = /^[^\s@<>"'(),:;[\]\\]+@[^\s@<>"'(),:;[\]\\]+\.[^\s@<>"'(),:;[\]\\]+$/, MAILISH = /[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"'.,;)]+/;
/** A name that is itself another address is there to be mistaken for it: it isn't shown. */
const nameOf = (name: string, address: string) => { const n = flat(name, 200), other = MAILISH.exec(n)?.[0]; return other && lower(other) !== lower(address) ? '' : lower(n) === lower(address) ? '' : n; };
const who = (p: { name: string; email: string }): Who => ({ name: nameOf(p.name, p.email), address: lower(flat(p.email, 320)) });

const WANTED = new Set('from to cc reply-to subject date message-id in-reply-to references authentication-results list-id list-unsubscribe list-unsubscribe-post precedence auto-submitted x-autoreply mime-version content-type content-transfer-encoding content-disposition content-id feedback-id'.split(' ')), latin = new TextDecoder('windows-1252'), HEAD = 60_000, WORDS = 3 * MB;
/** A header too long for the reader (a message to thousands, say), with only what's read from it, each cut where it folds. */
function slim(raw: Uint8Array): Uint8Array {
  let end = 0, line = 0; for (let i = 0; i < raw.length; i++) if (raw[i] === 10) { if (i - line < 2 && (i === line || raw[line] === 13)) { end = line; break; } line = i + 1; }
  if (end <= HEAD) return raw; const seen = new Map<string, number>(), parts: Uint8Array[] = []; let at = 0, left = HEAD;
  // (a field runs on over each line that starts with a space)
  const next = (from: number) => { const n = raw.indexOf(10, from); return n < 0 || n >= end ? end : n + 1; };
  while (at < end) {
    let to = next(at), cut = to; while (to < end && (raw[to] === 32 || raw[to] === 9)) { to = next(to); if (to - at <= 8000) cut = to; }
    const k = latin.decode(raw.subarray(at, Math.min(at + 60, to))).split(':')[0]!.trim().toLowerCase(), n = seen.get(k) ?? 0; // (who it's from and what was made of that are never cut, as cut they could say something else: too long to keep whole, there's none)
    if (k === 'from' || k === 'authentication-results') { if (n < 10 && to - at <= 20_000) { seen.set(k, n + 1); parts.push(raw.subarray(at, to)); } }
    else if (WANTED.has(k) && n < 10 && cut - at <= Math.min(8000, left)) { seen.set(k, n + 1); parts.push(raw.subarray(at, cut)); left -= cut - at; }
    at = to;
  }
  parts.push(raw.subarray(end)); return joined(parts, parts.reduce((n, p) => n + p.length, 0));
}
const joined = (parts: Uint8Array[], size: number) => { const out = new Uint8Array(size); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
/** A big message, with its words cut where there are more than are ever kept: read whole, they'd take ten times their size to hold. Files stay as they came, up to a thousand parts. */
export function lean(raw: Uint8Array): Uint8Array {
  if (raw.length <= 2 * WORDS) return raw; const parts: Uint8Array[] = [], marks = new Set<string>(), line = (from: number) => { const n = raw.indexOf(10, from); return n < 0 ? raw.length : n; }; let at = 0, room = WORDS, header = true;
  for (let n = 0; at < raw.length && n < 1000; n++) {
    // (a part starts with the end of the line before it, then the line that marks it)
    let from = at ? line(at + 1) + 1 : 0, words = false;
    if (header) {
      const top = from; for (let blank = false; !blank && from < raw.length;) { const end = line(from); blank = end === from || (end === from + 1 && raw[from] === 13); from = end + 1; if (from - top > 2 * HEAD) { from = top; break; } }
      const head = latin.decode(raw.subarray(top, from)).replace(/\r?\n[ \t]+/g, ' '), type = /^content-type\s*:\s*([^\s;]*)/im.exec(head)?.[1]?.toLowerCase() ?? '', mark = /^content-type\s*:.*?\bboundary\s*=\s*(?:"([^"]+)"|([^\s;]+))/im.exec(head); if (mark) marks.add(`--${mark[1] ?? mark[2]}`);
      words = /^content-disposition\s*:\s*([^\s;]*)/im.exec(head)?.[1]?.toLowerCase() !== 'attachment' && (!/^[a-z]+\/./.test(type) || /^text\/(plain|html)$/.test(type) || (type.startsWith('multipart/') && !/^[!-~](?:[ -~]*[!-~])?$/.test(mark?.[1] ?? mark?.[2] ?? '')));
    }
    // (on to the next line that marks one)
    let to = raw.length; for (let i = line(Math.max(from - 1, 0)); i < raw.length; i = line(i + 1)) if (raw[i + 1] === 45 && raw[i + 2] === 45) { const z = line(i + 1); if (z - i > 1000) continue; const l = latin.decode(raw.subarray(i + 1, z)).trimEnd(), end = !marks.has(l) && l.endsWith('--') && marks.has(l.slice(0, -2)); if (end || marks.has(l)) { to = i; header = !end; break; } }
    from = Math.min(from, raw.length); to = Math.max(to, from); const kept = words ? Math.min(to - from, room) : to - from; if (words) room -= kept; parts.push(raw.subarray(at, from + kept)); at = to;
  }
  const size = parts.reduce((n, p) => n + p.length, 0); return size === raw.length ? raw : joined(parts, size);
}

/** The reader's own line, where there's something to look into: it couldn't be loaded, or refused a message, or both are being compared. Only times and counts are in it, nothing of the message. */
const told = (line: string) => { if (/"rustFailed"|"mailReader":"shadow"/.test(line)) console.error(line); };
/** By the quick reader, or by the slower one where that can't. Not a big one that the quick reader refuses: the other has much the same limits, and would only be longer saying so. It's kept as it came. */
async function opened(raw: Uint8Array, as: As, mode: string): Promise<Read> {
  const quick = raw.length > BOUNDS.bytes && readerMode(mode) !== 'js' ? await loadRust().catch(() => null) : null;
  // (one that can't read an empty message either isn't there at all: then the message isn't to blame, and the other reads it)
  if (quick) try { return await quick.readMessage(raw, as); } catch (e) { if (await quick.readMessage(new Uint8Array(), as).then(() => true, () => false)) throw e; }
  return readIncoming(raw, as, mode, { log: told });
}

/** Whether a machine says that it wrote it, in any of the ways they do. (A report is one that something couldn't be delivered, say, or was opened.) */
function machine(raw: Uint8Array): boolean {
  const head = latin.decode(raw.subarray(0, 2 * HEAD)).split(/\r?\n\r?\n/, 1)[0]!.replace(/\r?\n[ \t]+/g, ' '), said = (k: string) => new RegExp(`^${k}[ \\t]*:[ \\t]*([^\\s;(]*)`, 'im').exec(head)?.[1]?.toLowerCase() ?? '';
  return !['', 'no'].includes(said('auto-submitted')) || said('precedence') === 'auto_reply' || said('content-type') === 'multipart/report' || !['', 'no'].includes(said('x-autoreply'));
}

/** Whether the address that's shown is the one its From line gives, and there's one such line: what a server checked is what it read there. A line that isn't a header's, or a name put where an address goes, could have another shown in its place. */
export function sameAsSaid(raw: Uint8Array, address: string): boolean {
  const s = latin.decode(raw.subarray(0, 8 * HEAD)), lines = s.split(/\r?\n\r?\n/, 1)[0]!.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/), from = lines.filter((l) => /^from[ \t]*:/i.test(l)); if (from.length !== 1 || lines.some((l, i) => /^[ \t]*:/.test(l) || (i > 0 && /^>?from /i.test(l)))) return false;
  if (!address || /[^\x21-\x7e]/.test(address)) return !!address; const v = from[0]!.replace(/^[^:]*:/, '').replace(/"(?:\\.|[^"\\])*"(?!@)/g, ' ').replace(/=\?[^\s?]*\?[bq]\?[^\s?]*\?=/gi, ' ').toLowerCase(), a = address.toLowerCase();
  return v.split(/[\s<>(),;]+/).includes(a);
}
export interface From { id: string; envelope: string; /** 'cloudflare', or the server a connected mailbox is on */ host: string | null; now: number }
export async function read(env: Env, raw: Uint8Array, o: From): Promise<Letter> {
  const slimmed = slim(raw), m = await opened(lean(slimmed), { envelopeFrom: o.envelope, id: o.id, domain: domainOf(env), now: o.now }, env.MAIL_READER ?? 'rust');
  let { text, html } = m; const files: Kept[] = [];
  for (const a of m.attachments) {
    const b = bytes(a.content), inside = isTnef(a.type, a.filename) ? unpack(b) : null;
    if (!inside) { files.push({ name: flat(a.filename, 255) || 'attachment', mime: lower(a.type) || 'application/octet-stream', bytes: b, cid: a.contentId, method: a.method }); continue; }
    if (!text.trim() && !html.trim()) { text = inside.text; html = inside.html; }
    for (const f of inside.files) files.push({ name: flat(f.name, 255) || 'attachment', mime: /^[\w.+-]+\/[\w.+-]+$/.test(f.mime) ? lower(f.mime) : 'application/octet-stream', bytes: f.bytes, cid: null, method: null });
  }
  const from = who(m.from), refs = [...new Set(m.references.split(/[\s<>]+/).map(idOf).filter(Boolean))].slice(-50), own = idOf(m.messageId), answers = lower(flat(m.replyTo ?? '', 320));
  // (a message says when it was written, to the second. Said to be tomorrow, or last year, it's when it came; so is one that's just been written, which keeps a quick exchange in order)
  const at = m.date > o.now || (o.host === 'cloudflare' && (m.date < o.now - DEAR || m.date > o.now - 5 * MIN)) || !(m.date > 0) ? o.now : m.date;
  return {
    from, to: m.to.map(who), cc: m.cc.map(who), replyTo: ADDRESS.test(answers) ? answers : null, subject: flat(m.subject), messageId: own || `${o.id}@${domainOf(env)}`, ownId: m.ownId && !!own, reply: idOf(m.inReplyTo) || null, refs,
    at, text, html, preview: flat(html ? spelt(m.snippet || text.slice(0, 1000)) : m.snippet || text.slice(0, 1000), 240), files, bulk: m.bulk, auto: machine(slimmed), fromName: flat(m.fromName, 200), proof: sameAsSaid(slimmed, from.address) ? proof(m.authResults, from.address, o.host) : { ...proof(m.authResults, from.address, o.host), from: 'false' },
  };
}
