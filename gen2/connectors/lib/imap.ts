// Reading a mailbox (IMAP4rev1, RFC 3501), over streams somebody else opened with TLS from the start. Only what copying
// one and keeping it in step need: it opens folders to look, asks for whole messages without marking them read, and only
// to do what the person did here opens one to change. What the server says is never repeated in an error, as it can hold
// an address.
import { SignedOut, TryLater } from '@inflite/contract';

export interface Wire { readable: ReadableStream<Uint8Array>; writable: WritableStream<Uint8Array>; close(): Promise<void> }
/** What a server answers with: atoms and strings as text, literals as bytes, NIL as null, and lists of them. */
export type Value = string | Uint8Array | null | Value[];
interface Reply { /** '*' for something said in passing, or the command's own tag */ tag: string; word: string; parts: (string | Uint8Array)[] }
export interface Folder { validity: number; next: number }
export interface Listed { uid: number; size: number; seen: boolean; at: number }
export interface Archive { name: string; all: boolean; move: boolean }
/** The server said no, with its reason if it gave one of the standard ones. */
export class No extends Error { code: string; busy: boolean; constructor(code: string, busy: boolean) { super('the mail server said no'); this.name = 'No'; this.code = code; this.busy = busy; } }

const enc = new TextEncoder(), dec = new TextDecoder('latin1'), LINE = 2 * 1024 * 1024, WORD = 65536, MESSAGE = 40 * 1024 * 1024, REPLIES = 20000;
const lost = () => new TryLater(300, 'the mail server stopped answering');
export const text = (v: Value | undefined) => typeof v === 'string' ? v : v instanceof Uint8Array ? dec.decode(v) : '';
/** Text for a command: in quotes if it can be, or else as bytes with their length first, so that nothing in it can end the line. */
export const quoted = (s: string): string | Uint8Array => /^[\x20-\x7e]*$/.test(s) ? `"${s.replace(/["\\]/g, '\\$&')}"` : enc.encode(s);

/** Reads the values in a reply: `FLAGS (\Seen) BODY[HEADER.FIELDS (DATE)] {12}…`. */
export function values(parts: (string | Uint8Array)[]): Value[] {
  const top: Value[] = [], open: Value[][] = [top], add = (v: Value) => { open.at(-1)!.push(v); };
  for (const p of parts) {
    if (typeof p !== 'string') { add(p); continue; }
    for (let i = 0; i < p.length;) {
      const c = p[i]!;
      if (c === ' ') i++;
      else if (c === '(') { const l: Value[] = []; add(l); if (open.length < 50) open.push(l); i++; }
      else if (c === ')') { if (open.length > 1) open.pop(); i++; }
      else if (c === '"') { let s = ''; for (i++; i < p.length && p[i] !== '"'; i++) { if (p[i] === '\\') i++; s += p[i] ?? ''; } i++; add(s); }
      else { const from = i; let deep = 0; for (; i < p.length; i++) { const x = p[i]!; if (x === '[') deep++; else if (x === ']') deep--; else if (deep < 1 && (x === ' ' || x === '(' || x === ')')) break; } const s = p.slice(from, i); add(s.toUpperCase() === 'NIL' ? null : s); }
    }
  }
  return top;
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const since = (at: number) => { const d = new Date(at); return `${d.getUTCDate()}-${MONTHS[d.getUTCMonth()]}-${d.getUTCFullYear()}`; };
/** What each was, and what it is now: `validity:uid` in the folder it went to. */
export type Copied = Map<number, string>;
/** From `[COPYUID 38505 304,319:320 3956:3958]`: the same number of each, in the same order. */
function copied(said: Reply[]): Copied {
  const out: Copied = new Map(), all = (s: string) => { const n: number[] = []; for (const p of s.split(',')) { const [a, b = a] = p.split(':').map(Number) as [number, number?]; for (let i = Math.min(a, b!); i <= Math.max(a, b!) && n.length < REPLIES; i++) n.push(i); } return n; };
  for (const r of said) { const m = /\[COPYUID (\d+) ([\d:,]+) ([\d:,]+)\]/i.exec(String(r.parts[0] ?? '')); if (!m) continue; const from = all(m[2]!), to = all(m[3]!); if (from.length === to.length) from.forEach((u, i) => out.set(u, `${m[1]}:${to[i]}`)); }
  return out;
}

export class Imap {
  wire: Wire; reader: ReadableStreamDefaultReader<Uint8Array>; writer: WritableStreamDefaultWriter<Uint8Array>; held = new Uint8Array(0); wait: number; asked = 0;
  constructor(wire: Wire, wait = 30000) { this.wire = wire; this.wait = wait; this.reader = wire.readable.getReader(); this.writer = wire.writable.getWriter(); }

  private async within<T>(p: Promise<T>): Promise<T> {
    let t: ReturnType<typeof setTimeout> | undefined;
    try { return await Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(lost()), this.wait); })]); } catch { throw lost(); } finally { clearTimeout(t); }
  }
  private async chunk(): Promise<Uint8Array> { for (;;) { const { value, done } = await this.within(this.reader.read()); if (done) throw lost(); if (value.length) return value; } }
  private async line(): Promise<string> {
    for (let from = 0; ;) {
      const at = this.held.indexOf(10, from);
      if (at >= 0) { const s = dec.decode(this.held.subarray(0, at)); this.held = this.held.subarray(at + 1); return s.replace(/\r$/, ''); }
      if (this.held.length > LINE) throw lost(); from = this.held.length;
      const more = await this.chunk(), both = new Uint8Array(from + more.length); both.set(this.held); both.set(more, from); this.held = both;
    }
  }
  private async bytes(n: number): Promise<Uint8Array> {
    const out = new Uint8Array(n); let at = 0;
    while (at < n) { if (!this.held.length) this.held = new Uint8Array(await this.chunk()); const some = this.held.subarray(0, n - at); out.set(some, at); at += some.length; this.held = this.held.subarray(some.length); }
    return out;
  }
  private async reply(most: number): Promise<Reply> {
    const parts: (string | Uint8Array)[] = []; let room = most;
    for (;;) {
      const l = await this.line(), m = /\{(\d{1,10})\+?\}$/.exec(l); parts.push(m ? l.slice(0, m.index) : l); if (!m) break;
      const n = Number(m[1]); if (n > room) throw lost(); room -= n; parts.push(await this.bytes(n));
    }
    const head = /^(\S+) ?(\S*) ?/.exec(parts[0] as string); if (!head) throw lost();
    parts[0] = (parts[0] as string).slice(head[0].length); return { tag: head[1]!, word: head[2]!.toUpperCase(), parts };
  }
  private send(b: Uint8Array | string) { return this.within(this.writer.write(typeof b === 'string' ? enc.encode(b) : b)); }

  /** The server's first words. */
  async hello() { const r = await this.reply(WORD); if (r.tag !== '*' || (r.word !== 'OK' && r.word !== 'PREAUTH')) throw lost(); }
  /** One command, and everything said up to its being done. */
  async ask(parts: (string | Uint8Array)[], most = WORD): Promise<Reply[]> {
    const tag = `i${++this.asked}`, said: Reply[] = []; let line = tag, all = 0;
    const done = (r: Reply): boolean => {
      for (const p of r.parts) all += p.length; if (all > most + 32 * 1024 ** 2) throw lost();
      if (r.tag === tag) { if (r.word === 'OK') { said.push(r); return true; } const why = String(r.parts[0] ?? ''), code = /^\[([A-Z-]+)/i.exec(why)?.[1]?.toUpperCase() ?? ''; throw new No(code, /^(UNAVAILABLE|INUSE|LIMIT|SERVERBUG)$/.test(code) || /too many|temporar|try again|unavailable|timed? ?out/i.test(why)); }
      if (r.tag === '*') { if (r.word === 'BYE') throw lost(); if (said.push(r) > REPLIES) throw lost(); } return false;
    };
    for (const p of parts) {
      if (typeof p === 'string') { line += ` ${p}`; continue; }
      await this.send(`${line} {${p.length}}\r\n`); line = '';
      for (;;) { const r = await this.reply(WORD); if (r.tag === '+') break; if (done(r)) throw lost(); }
      await this.send(p);
    }
    await this.send(`${line}\r\n`); for (;;) { const r = await this.reply(most); if (r.tag !== '+' && done(r)) return said; }
  }
  async login(user: string, password: string) { try { await this.ask(['LOGIN', quoted(user), quoted(password)]); } catch (e) { if (!(e instanceof No)) throw e; throw e.busy ? new TryLater(600, 'the mail server is busy') : new SignedOut(); } }
  /** Opens a folder to look and not change, unless it says so. */
  async open(name: string, change = false): Promise<Folder> {
    let validity = 0, next = 0; for (const r of await this.ask([change ? 'SELECT' : 'EXAMINE', quoted(name)])) { const m = /^\[(UIDVALIDITY|UIDNEXT) (\d+)\]/i.exec(String(r.parts[0] ?? '')); if (m) { if (m[1]!.toUpperCase() === 'UIDNEXT') next = Number(m[2]); else validity = Number(m[2]); } }
    if (!validity) throw lost(); return { validity, next };
  }
  /** What it can do beyond the least any server does. */
  async can(): Promise<Set<string>> { return new Set((await this.ask(['CAPABILITY'])).filter((r) => r.word === 'CAPABILITY').flatMap((r) => String(r.parts[0] ?? '').toUpperCase().split(' '))); }
  private async folders(): Promise<{ flags: string[]; name: string }[]> {
    return (await this.ask(['LIST', '""', '"*"'])).filter((r) => r.word === 'LIST').map((r) => { const [flags, , name] = values(r.parts); return { flags: Array.isArray(flags) ? flags.map((f) => text(f).toLowerCase()) : [], name: text(name) }; }).filter((f) => f.name && !f.flags.includes('\\noselect') && !f.flags.includes('\\nonexistent'));
  }
  /** Where what's been sent is kept, by the server's own mark for it (RFC 6154) or the names it usually has. */
  async sent(): Promise<string | null> { const all = await this.folders(); return (all.find((f) => f.flags.includes('\\sent')) ?? all.find((f) => /^(?:INBOX[./])?Sent(?: Messages| Items| Mail)?$/i.test(f.name)))?.name ?? null; }
  /** Where what's been dealt with goes, found the same way, if there's a safe way to move something there and know it again. `all`: Google's All Mail, which holds
   *  what's in the inbox too: a message is moved out of the inbox to it, only ever copied back, and never taken out of it. (Another server's \All may be no real folder.) */
  async archive(can: Set<string>): Promise<Archive | null> {
    const all = await this.folders(), google = can.has('X-GM-EXT-1'), f = google ? all.find((x) => x.flags.includes('\\all')) : all.find((x) => x.flags.includes('\\archive')) ?? all.find((x) => /^(?:INBOX[./])?Archives?$/i.test(x.name));
    return f && (can.has('MOVE') || (!google && can.has('UIDPLUS'))) ? { name: f.name, all: google, move: can.has('MOVE') } : null;
  }
  /** The messages after one, that came in since a day, oldest first. */
  async after(uid: number, from: number): Promise<number[]> {
    const said = await this.ask([`UID SEARCH UID ${uid + 1}:* SINCE ${since(from)}`]);
    // (asked for 9:*, a server with nothing past 8 answers with 8)
    return [...new Set(said.filter((r) => r.word === 'SEARCH').flatMap((r) => String(r.parts[0] ?? '').split(' ').map(Number)).filter((n) => Number.isSafeInteger(n) && n > uid))].sort((a, b) => a - b);
  }
  private async fetched(uids: number[], what: string, most?: number): Promise<Map<number, Map<string, Value>>> {
    const out = new Map<number, Map<string, Value>>(); if (!uids.length) return out;
    for (const r of await this.ask([`UID FETCH ${uids.join(',')} (UID ${what})`], most)) {
      const list = values(r.parts), kv = list[1]; if (list[0] !== 'FETCH' || !Array.isArray(kv)) continue; const m = new Map<string, Value>(); for (let i = 0; i + 1 < kv.length; i += 2) m.set(text(kv[i]).toUpperCase(), kv[i + 1]!);
      const uid = Number(text(m.get('UID'))); if (uids.includes(uid)) out.set(uid, new Map([...out.get(uid) ?? [], ...m]));
    }
    return out;
  }
  async about(uids: number[]): Promise<Listed[]> {
    const all = await this.fetched(uids, 'FLAGS RFC822.SIZE INTERNALDATE');
    return uids.flatMap((uid) => { const m = all.get(uid); if (!m) return []; const flags = m.get('FLAGS'), at = Date.parse(text(m.get('INTERNALDATE')).trim().replace(/^(\d+)-(\w+)-/, '$1 $2 ')); return [{ uid, size: Number(text(m.get('RFC822.SIZE'))) || 0, seen: Array.isArray(flags) && flags.some((f) => text(f).toLowerCase() === '\\seen'), at: at || 0 }]; });
  }
  /** A whole message, or only its headers. `size`: what the server said it was, as one that says less than it sends isn't believed for ever. Null if it has gone since. */
  async message(uid: number, headers = false, size = MESSAGE): Promise<Uint8Array | null> {
    const part = headers ? 'BODY[HEADER]' : 'BODY[]', v = (await this.fetched([uid], part.replace('BODY', 'BODY.PEEK'), Math.min(MESSAGE, size * 2 + 1024 ** 2))).get(uid)?.get(part);
    return v instanceof Uint8Array ? v : typeof v === 'string' && v ? enc.encode(v) : null;
  }
  /** Which of these are there, and what each is marked with. */
  async flags(uids: number[]): Promise<Map<number, string[]>> { return new Map([...await this.fetched(uids, 'FLAGS')].flatMap(([uid, m]) => { const f = m.get('FLAGS'); return Array.isArray(f) ? [[uid, f.map((x) => text(x).toLowerCase())]] : []; })); }
  /** Which of these are there, asked the other way. */
  async there(uids: number[]): Promise<Set<number>> { return new Set(uids.length ? (await this.ask([`UID SEARCH UID ${uids.join(',')}`])).filter((r) => r.word === 'SEARCH').flatMap((r) => String(r.parts[0] ?? '').split(' ').map(Number)) : []); }
  /** Marks them read, or unread. */
  async read(uids: number[], seen: boolean) { await this.ask([`UID STORE ${uids.join(',')} ${seen ? '+' : '-'}FLAGS.SILENT (\\Seen)`]); }
  /** Copies them to another folder, and says what they're called there, as far as the server does. */
  async copy(uids: number[], to: string, how: 'MOVE' | 'COPY' = 'COPY'): Promise<Copied> { return copied(await this.ask([`UID ${how} ${uids.join(',')}`, quoted(to)])); }
  /** Moves them. Without MOVE (RFC 6851) they're copied and then taken out of this folder, each by name (UIDPLUS, RFC 4315): a bare EXPUNGE would take whatever anyone else had marked too. */
  async move(uids: number[], to: string, move: boolean): Promise<Copied> {
    if (move) return this.copy(uids, to, 'MOVE');
    // (one already on its way out was copied by a run that was stopped: copied again, it would be there twice)
    const now = await this.flags(uids), left = uids.filter((u) => now.has(u) && !now.get(u)!.includes('\\deleted')); if (!left.length) return new Map();
    const ids = await this.copy(left, to); await this.ask([`UID STORE ${left.join(',')} +FLAGS.SILENT (\\Deleted)`]); await this.ask([`UID EXPUNGE ${left.join(',')}`]); return ids;
  }
  async bye() { await this.ask(['LOGOUT']).catch(() => {}); await this.wire.close().catch(() => {}); }
}
