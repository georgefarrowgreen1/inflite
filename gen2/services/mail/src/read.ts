// A message as it came, read into what's kept: who it's from and whether that can be believed, its words, its files.
import { readIncoming } from '../../../../email/src/reader.js';
import { siteOf } from '../../../../email/src/parcels.js';
import { flat } from './mime.ts';
import { isTnef, unpack } from './tnef.ts';
import { DAY, MIN, domainOf, lower, type Env, type Who } from './env.ts';

export interface Kept { name: string; mime: string; bytes: Uint8Array; cid: string | null; method: string | null }
export interface Letter {
  from: Who; to: Who[]; cc: Who[]; replyTo: string | null; subject: string; messageId: string; /** its own, not one made here */ ownId: boolean; reply: string | null; refs: string[];
  at: number; text: string; html: string; preview: string; files: Kept[]; bulk: boolean; fromName: string; proof: Proof;
}
/** Whether the address it says it's from is where it came from, as the server that took it in found. `junk`: it wasn't, and the owner of that address asks for such mail to be turned away. */
export interface Proof { from: 'proved' | 'unknown' | 'false'; junk: boolean; /** a server took it in, and said so: a copy of something sent never has that */ taken: boolean }

const enc = new TextEncoder(), DEAR = 5 * DAY;
const SERVERS: Record<string, string[]> = { 'gmail.com': ['google.com'], 'googlemail.com': ['google.com'], 'googleapis.com': ['google.com'], 'me.com': ['icloud.com', 'me.com'], 'mac.com': ['icloud.com'], 'fastmail.com': ['messagingengine.com', 'fastmail.com'], 'aol.com': ['yahoo.com', 'aol.com'] };
/** Anyone can write an Authentication-Results header. Only those at the very top, by the server this mailbox is on, are its word. */
function ours(results: string[], host: string | null): string[] {
  if (!host) return []; const site = siteOf(host), ids = host === 'cloudflare' ? ['cloudflare.net'] : SERVERS[site] ?? [site], out: string[] = [];
  for (const r of results) {
    const id = /^\s*([^\s;]+)/.exec(r)?.[1]?.toLowerCase() ?? '';
    // (Outlook doesn't sign its own: they begin with what it found)
    if (!(ids.some((x) => id === x || id.endsWith(`.${x}`)) || (/^(outlook|office365|hotmail|live|msn)\./.test(site) && /^(spf|dkim)=/.test(id)))) break;
    out.push(r);
  }
  return out;
}
export function proof(results: string[], from: string, host: string | null): Proof {
  const mine = ours(results, host), said = mine.flatMap((r) => /\bdmarc\s*=\s*([a-z]+)\b([^;]*)/i.exec(r) ?? []), verdict = said[1]?.toLowerCase(), rest = said[2] ?? '', all = results.some((r) => /\bdmarc\s*=\s*fail\b/i.test(r));
  if (mine.some((r) => /\bdmarc\s*=\s*fail\b/i.test(r))) return { from: 'false', taken: true, junk: /\b(?:policy\.dmarc|p|action|dis)\s*=\s*["']?(?:quarantine|reject|oreject)\b/i.test(mine.join(' ')) };
  const named = lower(/\bheader\.from\s*=\s*<?(?:[^\s;()<>@]*@)?([^\s;()<>]+)/i.exec(rest)?.[1]), d = lower(from).replace(/^.*@/, '');
  return { from: verdict === 'pass' && !all && !!d && (!named || d === named || d.endsWith(`.${named}`)) ? 'proved' : 'unknown', junk: false, taken: results.length > 0 };
}

const bytes = (c: Uint8Array | ArrayBuffer | string) => typeof c === 'string' ? enc.encode(c) : c instanceof Uint8Array ? c : new Uint8Array(c);
const MAILISH = /[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"'.,;)]+/;
/** A name that is itself another address is there to be mistaken for it: it isn't shown. */
const nameOf = (name: string, address: string) => { const n = flat(name, 200), other = MAILISH.exec(n)?.[0]; return other && lower(other) !== lower(address) ? '' : lower(n) === lower(address) ? '' : n; };
const who = (p: { name: string; email: string }): Who => ({ name: nameOf(p.name, p.email), address: lower(flat(p.email, 320)) });

const WANTED = new Set('from to cc reply-to subject date message-id in-reply-to references authentication-results list-id list-unsubscribe list-unsubscribe-post precedence auto-submitted mime-version content-type content-transfer-encoding content-disposition content-id feedback-id'.split(' ')), latin = new TextDecoder('windows-1252'), HEAD = 60_000;
/** A header too long for the reader (a message to thousands, say), with only what's read from it, each cut where it folds. */
function slim(raw: Uint8Array): Uint8Array {
  let end = 0, line = 0; for (let i = 0; i < raw.length; i++) if (raw[i] === 10) { if (i - line < 2 && (i === line || raw[line] === 13)) { end = line; break; } line = i + 1; }
  if (end <= HEAD) return raw; const seen = new Map<string, number>(), parts: Uint8Array[] = []; let at = 0, left = HEAD;
  // (a field runs on over each line that starts with a space)
  const next = (from: number) => { const n = raw.indexOf(10, from); return n < 0 || n >= end ? end : n + 1; };
  while (at < end) {
    let to = next(at), cut = to; while (to < end && (raw[to] === 32 || raw[to] === 9)) { to = next(to); if (to - at <= 8000) cut = to; }
    const k = latin.decode(raw.subarray(at, Math.min(at + 60, to))).split(':')[0]!.trim().toLowerCase(), n = seen.get(k) ?? 0; if (WANTED.has(k) && n < 10 && cut - at <= Math.min(8000, left)) { seen.set(k, n + 1); parts.push(raw.subarray(at, cut)); left -= cut - at; }
    at = to;
  }
  parts.push(raw.subarray(end)); const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}

export interface From { id: string; envelope: string; /** 'cloudflare', or the server a connected mailbox is on */ host: string | null; now: number }
export async function read(env: Env, raw: Uint8Array, o: From): Promise<Letter> {
  const m = await readIncoming(slim(raw), { envelopeFrom: o.envelope, id: o.id, domain: domainOf(env), now: o.now }, env.MAIL_READER ?? 'rust', { log: () => {} });
  let { text, html } = m; const files: Kept[] = [];
  for (const a of m.attachments) {
    const b = bytes(a.content), inside = isTnef(a.type, a.filename) ? unpack(b) : null;
    if (!inside) { files.push({ name: flat(a.filename, 255) || 'attachment', mime: lower(a.type) || 'application/octet-stream', bytes: b, cid: a.contentId, method: a.method }); continue; }
    if (!text.trim() && !html.trim()) { text = inside.text; html = inside.html; }
    for (const f of inside.files) files.push({ name: flat(f.name, 255) || 'attachment', mime: /^[\w.+-]+\/[\w.+-]+$/.test(f.mime) ? lower(f.mime) : 'application/octet-stream', bytes: f.bytes, cid: null, method: null });
  }
  const from = who(m.from), refs = [...new Set(m.references.split(/\s+/).map((x) => x.replace(/^<|>$/g, '').replace(/[^\x21-\x7e]/g, '').slice(0, 500)).filter(Boolean))].slice(-50);
  // (a message says when it was written, to the second. Said to be tomorrow, or last year, it's when it came; so is one that's just been written, which keeps a quick exchange in order)
  const at = m.date > o.now || (o.host === 'cloudflare' && (m.date < o.now - DEAR || m.date > o.now - 5 * MIN)) || !(m.date > 0) ? o.now : m.date;
  return {
    from, to: m.to.map(who), cc: m.cc.map(who), replyTo: m.replyTo ? lower(flat(m.replyTo, 320)) : null, subject: flat(m.subject), messageId: m.messageId.slice(0, 900), ownId: m.ownId, reply: m.inReplyTo.slice(0, 900) || null, refs,
    at, text, html, preview: flat(m.snippet || text.slice(0, 1000), 240), files, bulk: m.bulk, fromName: flat(m.fromName, 200), proof: proof(m.authResults, from.address, o.host),
  };
}
