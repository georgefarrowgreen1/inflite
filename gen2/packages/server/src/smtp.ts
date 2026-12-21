// Handing one message to someone's own mail server (SMTP submission: RFC 6409, 5321, 4954, 3207), over streams somebody
// else opened: 465, where it's TLS from the start, or 587, where `secure` turns TLS on before anything private is said.
// It decides nothing and keeps nothing. What went wrong is a kind the caller can act on, never the server's own words,
// which can hold an address.

export interface Wire { readable: ReadableStream<Uint8Array>; writable: WritableStream<Uint8Array>; close(): Promise<void>; /** only on a connection opened in the clear: the same one, with TLS */ secure?(): Promise<Wire> | Wire }
export interface Login { user: string; password?: string; /** OAuth, in place of a password */ token?: string }
/** signed-out: the sign-in was turned down. refused: it won't take this message. later: not just now. lost: the connection went. `maybe`: it may have been sent all the same, so it mustn't be sent again by itself. */
export class SmtpError extends Error {
  kind: 'signed-out' | 'refused' | 'later' | 'lost'; code: number; maybe: boolean;
  constructor(kind: SmtpError['kind'], code = 0, maybe = false) { super(`smtp ${kind}${code ? ` ${code}` : ''}`); this.name = 'SmtpError'; this.kind = kind; this.code = code; this.maybe = maybe; }
}
const enc = new TextEncoder(), dec = new TextDecoder('latin1');
const base64 = (s: string) => { let b = ''; for (const x of enc.encode(s)) b += String.fromCharCode(x); return btoa(b); };
const ADDRESS = /^[^\s<>()[\],;:\\"@\x00-\x1f\x7f]+@[^\s<>()[\],;:\\"@\x00-\x1f\x7f]+$/;
const kindOf = (code: number): SmtpError['kind'] => code >= 400 && code < 500 ? 'later' : 'refused';

interface Answer { code: number; lines: string[] }
class Talk {
  reader: ReadableStreamDefaultReader<Uint8Array>; writer: WritableStreamDefaultWriter<Uint8Array>; held = ''; wait: number;
  constructor(w: Wire, wait: number) { this.reader = w.readable.getReader(); this.writer = w.writable.getWriter(); this.wait = wait; }
  async within<T>(p: Promise<T>, ms: number): Promise<T> {
    let t: ReturnType<typeof setTimeout> | undefined;
    try { return await Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new SmtpError('lost')), ms); })]); }
    catch (e) { throw e instanceof SmtpError ? e : new SmtpError('lost'); } finally { clearTimeout(t); }
  }
  async answer(ms = this.wait): Promise<Answer> {
    const lines: string[] = [], until = Date.now() + ms;
    for (;;) {
      let at: number;
      while ((at = this.held.indexOf('\n')) < 0) {
        if (this.held.length > 8192) throw new SmtpError('lost');
        const { value, done } = await this.within(this.reader.read(), Math.max(1, until - Date.now()));
        if (done) throw new SmtpError('lost'); this.held += dec.decode(value);
      }
      const line = this.held.slice(0, at).replace(/\r$/, ''); this.held = this.held.slice(at + 1);
      const m = /^(\d{3})([ -]?)(.*)$/.exec(line); if (!m || lines.length > 100) throw new SmtpError('lost');
      lines.push(m[3]!); if (m[2] !== '-') return { code: Number(m[1]), lines };
    }
  }
  say(line: string) { return this.within(this.writer.write(enc.encode(`${line}\r\n`)), this.wait); }
  async ask(line: string) { await this.say(line); return this.answer(); }
  async expect(line: string, ...codes: number[]) { const a = await this.ask(line); if (!codes.includes(a.code)) throw new SmtpError(kindOf(a.code), a.code); return a; }
  /** gives the streams back, so that TLS can take them over */
  free() { this.reader.releaseLock(); this.writer.releaseLock(); }
}
async function hello(t: Talk, me: string) {
  const a = await t.ask(`EHLO ${me}`); if (a.code !== 250) throw new SmtpError(kindOf(a.code), a.code);
  const can = new Map<string, string>(); for (const l of a.lines.slice(1)) { const [k = '', ...v] = l.trim().split(/[ =]+/); can.set(k.toUpperCase(), v.join(' ').toUpperCase()); }
  return can;
}
async function signIn(t: Talk, can: Map<string, string>, { user, password, token }: Login) {
  const ways = (can.get('AUTH') ?? '').split(' '), turned = (a: Answer) => { if (a.code !== 235) throw new SmtpError(a.code >= 400 && a.code < 500 ? 'later' : 'signed-out', a.code); };
  if (token !== undefined) {
    const a = await t.ask(`AUTH XOAUTH2 ${base64(`user=${user}\x01auth=Bearer ${token}\x01\x01`)}`);
    // (a token turned down is answered with a question, which wants an empty line before it says no)
    return turned(a.code === 334 ? await t.ask('') : a);
  }
  if (password === undefined) throw new SmtpError('signed-out');
  if (ways.includes('PLAIN') || !ways.includes('LOGIN')) return turned(await t.ask(`AUTH PLAIN ${base64(`\0${user}\0${password}`)}`));
  await t.expect('AUTH LOGIN', 334); await t.expect(base64(user), 334); turned(await t.ask(base64(password)));
}
/** Sends it. Answers with the addresses the server wouldn't take, when it took others. */
export async function smtpSend(wire: Wire, m: { login: Login; from: string; to: string[]; raw: Uint8Array; me?: string; wait?: number }): Promise<{ refused: string[] }> {
  // (an address goes into a command: one that could end the line and start another never gets that far)
  if (!ADDRESS.test(m.from) || !m.to.length || m.to.some((a) => !ADDRESS.test(a))) throw new SmtpError('refused');
  const me = m.me ?? '[127.0.0.1]', wait = m.wait ?? 30000; let on = wire, t = new Talk(on, wait), sent = false;
  try {
    const hi = await t.answer(); if (hi.code !== 220) throw new SmtpError(kindOf(hi.code), hi.code);
    let can = await hello(t, me);
    if (on.secure) {
      if (!can.has('STARTTLS')) throw new SmtpError('refused');
      await t.expect('STARTTLS', 220);
      // (anything already here was said in the clear, by whoever is in the middle)
      if (t.held) throw new SmtpError('lost');
      t.free(); on = await on.secure(); t = new Talk(on, wait); can = await hello(t, me);
    }
    await signIn(t, can, m.login);
    const wide = [m.from, ...m.to].some((a) => /[^\x00-\x7f]/.test(a)); if (wide && !can.has('SMTPUTF8')) throw new SmtpError('refused');
    const most = Number(can.get('SIZE')); if (most > 0 && m.raw.length > most) throw new SmtpError('refused', 552);
    await t.expect(`MAIL FROM:<${m.from}>${can.has('SIZE') ? ` SIZE=${m.raw.length}` : ''}${can.has('8BITMIME') ? ' BODY=8BITMIME' : ''}${wide ? ' SMTPUTF8' : ''}`, 250);
    const refused: string[] = []; let last = 0;
    for (const a of m.to) { const r = await t.ask(`RCPT TO:<${a}>`); if (r.code === 250 || r.code === 251) continue; if (r.code === 421) throw new SmtpError('later', 421); refused.push(a); last = r.code; }
    if (refused.length === m.to.length) throw new SmtpError(kindOf(last), last);
    await t.expect('DATA', 354);
    const body = stuffed(m.raw), slow = Math.max(wait, 60000);
    for (let i = 0; i < body.length; i += 65536) await t.within(t.writer.write(body.subarray(i, i + 65536)), slow);
    sent = true; await t.within(t.writer.write(enc.encode('.\r\n')), slow);
    const a = await t.answer(slow); sent = false; if (a.code !== 250) throw new SmtpError(kindOf(a.code), a.code);
    await t.say('QUIT').catch(() => {});
    return { refused };
  } catch (e) { const x = e instanceof SmtpError ? e : new SmtpError('lost'); if (sent && x.kind === 'lost') x.maybe = true; throw x; }
  finally { await on.close().catch(() => {}); }
}
/** Every line ending CRLF, a line that starts with a full stop given another, and the last line ended. */
export function stuffed(raw: Uint8Array): Uint8Array {
  let extra = 2, start = true;
  for (let i = 0; i < raw.length; i++) { const c = raw[i]!; if (start && c === 46) extra++; if (c === 10 && raw[i - 1] !== 13) extra++; if (c === 13 && raw[i + 1] !== 10) extra++; start = c === 10 || (c === 13 && raw[i + 1] !== 10); }
  const out = new Uint8Array(raw.length + extra); let n = 0; start = true;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i]!; if (start && c === 46) out[n++] = 46;
    if (c === 13) { out[n++] = 13; if (raw[i + 1] !== 10) out[n++] = 10; } else if (c === 10) { if (raw[i - 1] !== 13) out[n++] = 13; out[n++] = 10; } else out[n++] = c;
    start = c === 10 || (c === 13 && raw[i + 1] !== 10);
  }
  if (n && !(out[n - 2] === 13 && out[n - 1] === 10)) { out[n++] = 13; out[n++] = 10; }
  return out.subarray(0, n);
}
/** Who a whole message is from and to, by its own headers, and the message without its Bcc: what a server is told apart from what people are sent. */
export function envelope(raw: Uint8Array): { from: string; to: string[]; raw: Uint8Array } {
  let end = raw.length; for (let i = 0; i + 1 < raw.length; i++) if (raw[i] === 10 && (raw[i + 1] === 10 || (raw[i + 1] === 13 && raw[i + 2] === 10))) { end = i + 1; break; }
  const fields = dec.decode(raw.subarray(0, end)).split(/\r?\n(?![ \t])/).filter(Boolean), of = (...names: string[]) => fields.flatMap((f) => { const m = /^([!-9;-~]+)[ \t]*:([\s\S]*)$/.exec(f); return m && names.includes(m[1]!.toLowerCase()) ? addressesIn(m[2]!) : []; });
  const kept = fields.filter((f) => !/^(resent-)?bcc[ \t]*:/i.test(f)).join('\r\n') + '\r\n', head = Uint8Array.from(kept, (c) => c.charCodeAt(0)), out = new Uint8Array(head.length + raw.length - end);
  out.set(head); out.set(raw.subarray(end), head.length);
  return { from: of('from')[0] ?? '', to: [...new Set(of('to', 'cc', 'bcc'))], raw: out };
}
function addressesIn(v: string): string[] {
  // (UTF-8 read a byte at a time to find the fields: put back together for the address)
  const s = new TextDecoder().decode(Uint8Array.from(v, (c) => c.charCodeAt(0))).replace(/"(?:[^"\\]|\\[\s\S])*"/g, ' ').replace(/\([^()]*\)/g, ' ');
  return s.split(/[,;]/).flatMap((p) => { const a = (/<([^<>]*)>/.exec(p)?.[1] ?? p.split(':').at(-1) ?? '').trim(); return ADDRESS.test(a) ? [a] : []; });
}
