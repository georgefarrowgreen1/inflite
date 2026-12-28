// A whole message, written out as it goes over the wire (RFC 5322, 2045-2047, 2231), for a mailbox that sends its own.
import { b64u } from '@inflite/server';
export interface Person { name: string; address: string }
export interface File { name: string; mime: string; bytes: Uint8Array }
export interface Letter { from: Person; to: Person[]; cc: Person[]; bcc: Person[]; subject: string; text: string; html: string; files: File[]; id: string; date: number; reply: string | null; references: string[]; /** something for their calendar: as another way of saying the words, which is where a mail app looks for it, and as a file */ calendar?: { method: string; text: string } }
const enc = new TextEncoder(), A = enc.encode('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/');
/** One line, whatever was in it: nothing typed can start a header of its own. */
export const flat = (s: string, most = 998) => s.replace(/[\x00-\x1f\x7f\u2028\u2029]+/g, ' ').trim().slice(0, most).replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');
/** A message's id, as it may go in a header: one word, with nothing in it that could end it or the line it's on. */
export const idOf = (s: string) => s.replace(/[^\x21-\x7e]|[<>]/g, '').slice(0, 500);
export const letterId = (address: string) => `${b64u(crypto.getRandomValues(new Uint8Array(18)))}@${address.split('@')[1] ?? 'localhost'}`;

/** Base64, 76 to a line. */
export function base64(b: Uint8Array): Uint8Array {
  const chars = Math.ceil(b.length / 3) * 4, out = new Uint8Array(chars + Math.ceil(chars / 76) * 2); let n = 0, col = 0;
  for (let i = 0; i < b.length; i += 3) {
    const v = b[i]! << 16 | (b[i + 1] ?? 0) << 8 | (b[i + 2] ?? 0);
    out[n++] = A[v >> 18]!; out[n++] = A[v >> 12 & 63]!; out[n++] = i + 1 < b.length ? A[v >> 6 & 63]! : 61; out[n++] = i + 2 < b.length ? A[v & 63]! : 61;
    if ((col += 4) === 76) { out[n++] = 13; out[n++] = 10; col = 0; }
  }
  if (col) { out[n++] = 13; out[n++] = 10; } return out.subarray(0, n);
}
/** Words for people, readable as they are where they're plain. */
export function printable(text: string): string {
  const hex = (x: number) => `=${x.toString(16).toUpperCase().padStart(2, '0')}`;
  return text.replace(/\r\n?|\n/g, '\n').split('\n').map((line) => {
    let out = '', row = ''; const b = enc.encode(line);
    for (let i = 0; i < b.length; i++) { const x = b[i]!, last = i === b.length - 1, c = x === 61 || x > 126 || x < 32 && x !== 9 || last && (x === 32 || x === 9) ? hex(x) : String.fromCharCode(x); if (row.length + c.length > 75) { out += `${row}=\r\n`; row = ''; } row += c; }
    return out + row;
  }).join('\r\n');
}
/** A header's words, coded where they aren't plain, 75 characters at most to each piece and never splitting a character. */
export function coded(s: string): string {
  if (/^[\x20-\x7e]*$/.test(s) && !/=\?/.test(s) && s.length < 900) return s;
  const pieces: string[] = []; let now = ''; for (const c of s) { if (enc.encode(now + c).length > 42) { pieces.push(now); now = ''; } now += c; } if (now) pieces.push(now);
  return pieces.map((p) => `=?UTF-8?B?${btoa(String.fromCharCode(...enc.encode(p)))}?=`).join('\r\n ');
}
const person = (p: Person) => { const name = flat(p.name, 200); return !name ? p.address : /^[\x20-\x7e]*$/.test(name) && !/=\?/.test(name) ? `"${name.replace(/["\\]/g, '\\$&')}" <${p.address}>` : `${coded(name)} <${p.address}>`; };
const people = (k: string, all: Person[]) => all.length ? [`${k}: ${all.map(person).join(',\r\n ')}`] : [];
const mimeOf = (m: string) => /^[a-z0-9][\w.+-]*\/[\w.+-]+$/i.test(m) && !/^(multipart|message)\//i.test(m) ? m : 'application/octet-stream';

export function write(l: Letter): Uint8Array {
  const mark = () => `=_${b64u(crypto.getRandomValues(new Uint8Array(18)))}`, date = new Date(l.date).toUTCString().replace('GMT', '+0000'), out: Uint8Array[] = [], say = (s: string) => { out.push(enc.encode(`${s}\r\n`)); };
  const words = () => {
    const alt = mark(); say(`Content-Type: multipart/alternative; boundary="${alt}"\r\n`);
    for (const [kind, body] of [['plain', l.text], ['html', l.html]] as const) say(`--${alt}\r\nContent-Type: text/${kind}; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n${printable(body)}`);
    if (l.calendar) { say(`--${alt}\r\nContent-Type: text/calendar; charset=utf-8; method=${l.calendar.method}\r\nContent-Transfer-Encoding: base64\r\n`); out.push(base64(enc.encode(l.calendar.text))); }
    say(`--${alt}--`);
  };
  say([`From: ${person(l.from)}`, ...people('To', l.to), ...people('Cc', l.cc), ...people('Bcc', l.bcc), ...(l.to.length || l.cc.length ? [] : ['To: undisclosed-recipients:;']), `Subject: ${coded(flat(l.subject))}`, `Date: ${date}`, `Message-ID: <${idOf(l.id)}>`,
    ...(l.reply ? [`In-Reply-To: <${idOf(l.reply)}>`] : []), ...(l.references.length ? [`References: ${l.references.map((r) => `<${idOf(r)}>`).join('\r\n ')}`] : []), 'MIME-Version: 1.0'].join('\r\n'));
  const files = [...l.files, ...(l.calendar ? [{ name: 'invite.ics', mime: 'application/ics', bytes: enc.encode(l.calendar.text) }] : [])];
  if (!files.length) words();
  else {
    const mixed = mark(); say(`Content-Type: multipart/mixed; boundary="${mixed}"\r\n\r\n--${mixed}`); words();
    for (const f of files) {
      const name = flat(f.name, 200) || 'attachment', plain = /^[\x20-\x7e]*$/.test(name) && !/["\\]|=\?/.test(name), wide = encodeURIComponent(name).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
      // (a name that isn't plain is said as the standard has it, and again as older mail apps look for it)
      say(`--${mixed}\r\nContent-Type: ${mimeOf(f.mime)}${plain ? '' : `;\r\n name="${coded(name)}"`}\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment;\r\n ${plain ? `filename="${name}"` : `filename*=UTF-8''${wide}`}\r\n`); out.push(base64(f.bytes));
    }
    say(`--${mixed}--`);
  }
  const all = new Uint8Array(out.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of out) { all.set(x, at); at += x.length; } return all;
}
