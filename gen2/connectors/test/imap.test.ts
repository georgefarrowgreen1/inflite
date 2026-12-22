import test from 'node:test'; import assert from 'node:assert/strict';
import { TryLater, type Api } from '@inflite/contract';
import gmail, { unbase64 } from '../gmail.ts'; import imap, { servers } from '../imap.ts';
import { Imap, quoted, since, values } from '../lib/imap.ts';
import { fake, later, refuses, signedOut, type Asked } from './fake.ts';

const enc = new TextEncoder(), dec = new TextDecoder('latin1'), DAY = 864e5, NOW = Date.parse('2026-12-21T09:00:00Z');
interface Msg { uid: number; raw: string; at: number; flags?: string; size?: number }
interface Folder { validity: number; next: number; flags: string; all: Msg[] }
/** A mail server that says what a real one does, in pieces of an awkward size. */
function server(o: { chunk?: number; password?: string; deny?: string } = {}) {
  const folders: Record<string, Folder> = { INBOX: { validity: 7, next: 1, flags: '\\HasNoChildren', all: [] }, 'Sent Messages': { validity: 9, next: 1, flags: '\\HasNoChildren \\Sent', all: [] } }, heard: string[] = []; let open = 0;
  const add = (f: string, subject: string, ago = 1, more: Partial<Msg> = {}) => { const b = folders[f]!, raw = more.raw ?? `From: maya@home.example\r\nSubject: ${subject}\r\n\r\nHello {5}\r\n) ${subject}\r\n`; b.all.push({ uid: b.next++, at: NOW - ago * DAY, ...more, raw }); };
  const connect: Api['connect'] = async () => {
    open++; let push!: (s: string) => void, end!: () => void, here: Folder | null = null, held = '', literal: { left: number; got: string } | null = null, line = '';
    const readable = new ReadableStream<Uint8Array>({ start(c) { push = (s) => { const b = Uint8Array.from(s, (x) => x.charCodeAt(0)), n = o.chunk ?? 1000; for (let i = 0; i < b.length; i += n) c.enqueue(b.slice(i, i + n)); }; end = () => { try { c.close(); } catch { /* closed */ } }; } });
    push('* OK [CAPABILITY IMAP4rev1] ready\r\n');
    const run = (l: string) => {
      heard.push(l); const [tag, ...rest] = l.split(' '), c = rest.join(' '), ok = (s = 'done') => push(`${tag} OK ${s}\r\n`); let m: RegExpExecArray | null;
      if (/^LOGIN/.test(c)) return o.deny ? push(`${tag} NO ${o.deny}\r\n`) : c.endsWith(quotedOr(o.password ?? 'pass')) ? ok() : push(`${tag} NO [AUTHENTICATIONFAILED] Invalid credentials for ada@home.example\r\n`);
      if (/^LIST/.test(c)) { for (const [n, f] of Object.entries(folders)) push(`* LIST (${f.flags}) "/" ${/ /.test(n) ? `"${n}"` : n}\r\n`); return ok(); }
      if ((m = /^EXAMINE "(.*)"$/.exec(c))) { here = folders[m[1]!]!; push(`* ${here.all.length} EXISTS\r\n* FLAGS (\\Seen)\r\n* OK [UIDVALIDITY ${here.validity}] ok\r\n* OK [UIDNEXT ${here.next}] ok\r\n`); return ok('[READ-ONLY] done'); }
      if ((m = /^UID SEARCH UID (\d+):\* SINCE (\S+)$/.exec(c))) { const from = Date.parse(`${m[2]} UTC`), n = Number(m[1]), last = here!.all.at(-1), uids = here!.all.filter((x) => (x.uid >= n || x === last) && x.at >= from - DAY).map((x) => x.uid); push(`* SEARCH${uids.map((u) => ` ${u}`).join('')}\r\n`); return ok(); }
      if ((m = /^UID FETCH (\S+) \(UID (.*)\)$/.exec(c))) {
        for (const u of m[1]!.split(',').map(Number)) {
          const x = here!.all.find((y) => y.uid === u); if (!x) continue; const d = new Date(x.at);
          if (m[2]!.startsWith('FLAGS')) push(`* ${u} FETCH (FLAGS (${x.flags ?? ''}) INTERNALDATE "${String(d.getUTCDate()).padStart(2, ' ')}-${since(x.at).split('-')[1]}-${d.getUTCFullYear()} ${d.toISOString().slice(11, 19)} +0000" RFC822.SIZE ${x.size ?? x.raw.length} UID ${u})\r\n`);
          else { const head = /HEADER/.test(m[2]!), body = head ? x.raw.slice(0, x.raw.indexOf('\r\n\r\n') + 4) : x.raw; push(`* ${u} FETCH (UID ${u} ${head ? 'BODY[HEADER]' : 'BODY[]'} {${body.length}}\r\n${body} FLAGS (\\Recent))\r\n`); }
        } return ok();
      }
      if (c === 'LOGOUT') { push('* BYE\r\n'); ok(); return end(); } push(`${tag} BAD what\r\n`);
    };
    const quotedOr = (s: string) => { const q = quoted(s); return typeof q === 'string' ? q : `{${dec.decode(q)}}`; };
    const writable = new WritableStream<Uint8Array>({ write(b) {
      held += dec.decode(b);
      for (;;) {
        if (literal) { const take = held.slice(0, literal.left); literal.got += take; literal.left -= take.length; held = held.slice(take.length); if (literal.left) return; line += `{${literal.got}}`; literal = null; }
        const n = held.indexOf('\r\n'); if (n < 0) return; line += held.slice(0, n); held = held.slice(n + 2); const m = /\{(\d+)\}$/.exec(line); if (m) { line = line.slice(0, m.index); literal = { left: Number(m[1]), got: '' }; push('+ go on\r\n'); continue; } const l = line; line = ''; run(l);
      }
    } });
    return { readable, writable, close: async () => { open--; } };
  };
  return { folders, add, heard, connect, get open() { return open; } };
}
const FIELDS = { email: 'ada@home.example', password: 'pass' };
async function all(api: ReturnType<typeof fake>, cursor: string | null = null) { let pages = 0; for (;;) { const p = await imap.pull!({ since: cursor, api }); assert.ok(++pages < 50); assert.deepEqual(p.items, []); if (p.more) assert.notEqual(p.cursor, cursor); cursor = p.cursor; if (!p.more) return { cursor, pages }; } }
const subjects = (api: ReturnType<typeof fake>) => api.mailed.map((m) => /Subject: (.*?)\r/.exec(m.raw)![1]);

test('reading what a server says', () => {
  assert.deepEqual(values(['12 FETCH (FLAGS (\\Seen "a \\"b") BODY[HEADER.FIELDS (DATE)] ', enc.encode('x) y'), ' UID 4 X NIL)']), ['12', 'FETCH', ['FLAGS', ['\\Seen', 'a "b'], 'BODY[HEADER.FIELDS (DATE)]', enc.encode('x) y'), 'UID', '4', 'X', null]]);
  assert.equal(quoted('a"\\b'), '"a\\"\\\\b"'); assert.ok(quoted('a\r\nLOGOUT') instanceof Uint8Array); assert.ok(quoted('pâss') instanceof Uint8Array); assert.equal(since(Date.parse('2026-09-02T00:00:00Z')), '2-Sep-2026');
  for (const s of ['(((', ')))', '"x', 'a[b', '']) assert.doesNotThrow(() => values([s]));
});
for (const chunk of [1, 7, 5000]) test(`a mailbox copied: oldest first, both folders, whole messages (${chunk} bytes at a time)`, async () => {
  const s = server({ chunk }); s.add('INBOX', 'ancient', 200); s.add('INBOX', 'one', 5, { flags: '\\Seen \\Flagged' }); s.add('Sent Messages', 'my answer', 4); s.add('INBOX', 'two', 3);
  const api = fake({ connect: s.connect, fields: FIELDS }), a = await all(api); assert.deepEqual(subjects(api), ['one', 'my answer', 'two']); assert.deepEqual(api.mailed.map((m) => [m.uid, m.seen, m.sent]), [['7:2', true, false], ['sent:9:1', true, true], ['7:3', false, false]]); assert.equal(api.mailed[0]!.raw, s.folders.INBOX!.all[1]!.raw);
  api.mailed.length = 0; const b = await all(api, a.cursor); assert.equal(api.mailed.length, 0); s.add('INBOX', 'three', 0); await all(api, b.cursor); assert.deepEqual(subjects(api), ['three']);
  assert.equal(s.open, 0, 'every connection is closed'); assert.ok(s.heard.every((l) => !/ (SELECT|STORE|EXPUNGE|COPY|MOVE|APPEND)/.test(l) && !/BODY\[/.test(l)), 'nothing there is changed, or marked read');
});
test('a lot of mail comes a page at a time, and a failure in the middle loses nothing', async () => {
  const s = server(); for (let i = 0; i < 60; i++) s.add(i % 3 ? 'INBOX' : 'Sent Messages', `m${i}`, 60 - i); const api = fake({ connect: s.connect, fields: FIELDS }), one = await imap.pull!({ since: null, api }); assert.equal(one.more, true);
  const mail = api.mail; let n = 0; api.mail = async (r, a) => { if (++n === 5) throw new TryLater(60); return mail(r, a); }; await assert.rejects(async () => imap.pull!({ since: one.cursor, api }), later); api.mail = mail; assert.equal(s.open, 0); await all(api, one.cursor);
  assert.deepEqual([...new Set(subjects(api))], Array.from({ length: 60 }, (_, i) => `m${i}`));
});
test('numbered again by its server, it’s all read again', async () => {
  const s = server(); s.add('INBOX', 'one', 5); s.add('INBOX', 'two', 4); const api = fake({ connect: s.connect, fields: FIELDS }), a = await all(api); s.folders.INBOX!.validity = 8; api.mailed.length = 0; await all(api, a.cursor); assert.deepEqual(api.mailed.map((m) => m.uid), ['8:1', '8:2']);
});
test('one that’s too big arrives as a note of itself', async () => {
  const s = server(); s.add('INBOX', 'photos', 2, { size: 40 * 1048576, raw: 'From: maya@home.example\r\nSubject: =?utf-8?B?w6k=?=\r\n =?utf-8?Q?_x?=\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed;\r\n boundary=x\r\nMessage-ID: <1@x>\r\n\r\nbig' }); const api = fake({ connect: s.connect, fields: FIELDS }); await all(api);
  const { raw } = api.mailed[0]!; assert.match(raw, /^From: .*\r\nSubject: =\?utf-8\?B\?w6k=\?=\r\n =\?utf-8\?Q\?_x\?=\r\nMessage-ID: <1@x>\r\nMIME-Version: 1\.0\r\nContent-Type: text\/plain; charset=utf-8\r\n\r\nThis message is 40 MB/); assert.doesNotMatch(raw, /multipart|boundary/);
});
test('signing in: wrong, busy, unusual passwords, and nothing private in what’s said', async () => {
  const bad = fake({ connect: server({ password: 'other' }).connect, fields: FIELDS }); await assert.rejects(async () => imap.pull!({ since: null, api: bad }), (e) => { assert.doesNotMatch(String(e), /ada|pass/); return signedOut(e); }); await assert.rejects(async () => imap.who!({ api: bad }), refuses(/app password/));
  const busy = fake({ connect: server({ deny: '[UNAVAILABLE] try later' }).connect, fields: FIELDS }); await assert.rejects(async () => imap.pull!({ since: null, api: busy }), later); await assert.rejects(async () => imap.who!({ api: fake({ fields: FIELDS }) }), refuses(/couldn’t reach/));
  await assert.rejects(async () => imap.who!({ api: fake({ fields: { email: 'ada@hotmail.co.uk', password: 'x' } }) }), refuses(/Outlook/));
  for (const password of ['p"a\\ss', 'pâss wörd', 'a\r\ni9 LOGOUT']) { const s = server({ password }); assert.equal(await imap.who!({ api: fake({ connect: s.connect, fields: { ...FIELDS, password } }) }), 'ada@home.example'); assert.equal(s.open, 0); }
});
test('a server that stops, or says nothing sensible, is tried later', async () => {
  const say = (...s: string[]) => { let closed = false; return { wire: { readable: new ReadableStream<Uint8Array>({ start(c) { for (const x of s) c.enqueue(enc.encode(x)); } }), writable: new WritableStream<Uint8Array>(), close: async () => { closed = true; } }, closed: () => closed }; };
  for (const s of [['* BYE no\r\n'], ['HTTP/1.1 400 Bad\r\n'], ['\r\n'], []]) { const m = new Imap(say(...s).wire, 30); await assert.rejects(m.hello(), later); }
  const big = new Imap(say('* OK\r\n', '* 1 FETCH (UID 1 BODY[] {4000000000}\r\n').wire, 30); await big.hello(); await assert.rejects(big.message(1), later); const bye = new Imap(say('* OK\r\n* BYE bored\r\n').wire, 30); await bye.hello(); await assert.rejects(bye.open('INBOX'), later);
});
test('which servers', () => {
  const f = (email: string, more = {}) => Object.values(servers({ email, ...more })); assert.deepEqual(f('a@iCloud.com'), ['imap.mail.me.com', 'smtp.mail.me.com']); assert.deepEqual(f('a@home.example'), ['imap.home.example', 'smtp.home.example']);
  assert.deepEqual(f('a@home.example', { server: ' imap.x.example:993/ ' }), ['imap.x.example', 'smtp.x.example']); assert.deepEqual(f('a@home.example', { server: 'mail.x.example', outgoing: 'https://out.x.example' }), ['mail.x.example', 'out.x.example']);
});

/* ---- sending ---- */
function outgoing(o: { ports?: number[]; rcpt?: number; auth?: number; after?: 'drop' | number } = {}) {
  const sent: string[] = [], tried: number[] = [], connect: Api['connect'] = async (_h, port) => {
    tried.push(port); if (!(o.ports ?? [465]).includes(port)) throw new TryLater(300);
    const wire = (hello: boolean, tls: boolean) => {
      let push!: (s: string) => void, end!: () => void, held = '', data = false; const readable = new ReadableStream<Uint8Array>({ start(c) { push = (s) => c.enqueue(enc.encode(s)); end = () => { try { c.close(); } catch { /* closed */ } }; if (hello) push('220 hi\r\n'); } });
      const writable = new WritableStream<Uint8Array>({ write(b) {
        held += dec.decode(b); if (data) { if (!held.endsWith('\r\n.\r\n')) return; sent.push(held); held = ''; data = false; if (o.after === 'drop') return end(); return push(`${o.after ?? 250} ok\r\n`); }
        for (let n; (n = held.indexOf('\r\n')) >= 0;) { const l = held.slice(0, n); held = held.slice(n + 2); if (/^EHLO/.test(l)) push(`250-x\r\n${tls ? '250 AUTH PLAIN' : '250 STARTTLS'}\r\n`); else if (/^AUTH/.test(l)) { assert.ok(tls, 'never in the clear'); push(`${o.auth ?? 235} x\r\n`); } else if (/^RCPT/.test(l)) push(`${/tom/.test(l) ? o.rcpt ?? 250 : 250} x\r\n`); else if (l === 'DATA') { data = true; push('354 go\r\n'); } else if (l === 'STARTTLS') push('220 go\r\n'); else push('250 ok\r\n'); }
      } }); return { readable, writable, close: async () => {} };
    };
    return port === 587 ? { ...wire(true, false), secure: async () => wire(false, true) } : wire(true, true);
  };
  return { sent, tried, connect };
}
const RAW = enc.encode('From: Ada <ada@home.example>\r\nTo: tom@home.example\r\nBcc: maya@home.example\r\nSubject: Hi\r\n\r\nHello\r\n'), send = (s: { connect: Api['connect'] }) => imap.send!({ raw: RAW, api: fake({ connect: s.connect, fields: FIELDS }) });
test('sending: privately, on whichever port there is, without its Bcc', async () => {
  for (const ports of [[465], [587]]) { const s = outgoing({ ports }); await send(s); assert.equal(s.sent.length, 1); assert.doesNotMatch(s.sent[0]!, /Bcc|maya/); assert.deepEqual(s.tried, ports[0] === 465 ? [465] : [465, 587]); }
});
test('sending: what went wrong, and never twice', async () => {
  const lost = outgoing({ ports: [465, 587], after: 'drop' }); await assert.rejects(send(lost), refuses(/couldn’t confirm/)); assert.equal(lost.sent.length, 1);
  await assert.rejects(send(outgoing({ auth: 535 })), signedOut); await assert.rejects(send(outgoing({ after: 554 })), refuses(/wouldn’t send/)); await assert.rejects(send(outgoing({ after: 451 })), later); await assert.rejects(send(outgoing({ ports: [] })), later);
  const some = outgoing({ rcpt: 550 }), api = fake({ connect: some.connect, fields: FIELDS }); await imap.send!({ raw: RAW, api }); assert.match(api.said.join(), /One address wasn’t accepted/); assert.doesNotMatch(api.said.join(), /@/);
});

/* ---- Gmail ---- */
function google() {
  const all: { id: string; at: number; raw: string; labels: string[]; size?: number }[] = [], added: { n: number; id: string }[] = [], sent: string[] = []; let n = 100, old = 0;
  const b64 = (s: string) => btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  const world = (a: Asked) => {
    const u = new URL(a.url), q = u.searchParams, id = /\/messages\/([^/?]+)$/.exec(u.pathname)?.[1]; if (u.pathname.startsWith('/upload/')) { assert.equal(a.headers.get('content-type'), 'message/rfc822'); sent.push(a.body); return { id: 's' }; }
    if (u.pathname.endsWith('/profile')) return { emailAddress: 'ada@home.example', historyId: String(n) };
    if (u.pathname.endsWith('/history')) { const from = Number(q.get('startHistoryId')); if (from < old) return 404; const since = added.filter((x) => x.n > from), at = Number(q.get('pageToken') ?? 0), page = since.slice(at, at + 2); return { historyId: String(n), history: page.map((x) => ({ id: String(x.n), messagesAdded: [{ message: { id: x.id } }] })), ...(since.length > at + 2 ? { nextPageToken: String(at + 2) } : {}) }; }
    if (id) { const m = all.find((x) => x.id === id); if (!m) return 404; const f = q.get('format'), base = { id, labelIds: m.labels, sizeEstimate: m.size ?? m.raw.length }; return f === 'raw' ? { ...base, raw: b64(m.raw) } : f === 'metadata' ? { ...base, payload: { headers: [{ name: 'Subject', value: 'Big\r\nX-Evil: 1' }, { name: 'Content-Type', value: 'multipart/mixed' }] } } : base; }
    const s = q.get('q')!, m = /after:(\d+)(?: before:(\d+))?/.exec(s); if (!m) return { messages: sent.some((r) => r.includes(s.split('rfc822msgid:')[1]!)) ? [{ id: 's' }] : [] };
    const list = all.filter((x) => x.at / 1000 >= Number(m[1]) && x.at / 1000 < Number(m[2] ?? Infinity)).sort((x, y) => y.at - x.at), at = Number(q.get('pageToken') ?? 0); return { messages: list.slice(at, at + 20).map((x) => ({ id: x.id })), ...(list.length > at + 20 ? { nextPageToken: String(at + 20) } : {}) };
  };
  return { all, sent, world, add(id: string, ago: number, labels = ['INBOX', 'UNREAD'], size?: number) { all.push({ id, at: NOW - ago * DAY, raw: `Subject: ${id}\r\n\r\n\xff${id}`, labels, size }); added.push({ n: ++n, id }); }, forget() { old = n; } };
}
async function drain(api: ReturnType<typeof fake>, cursor: string | null) { for (let i = 0; i < 100; i++) { const p = await gmail.pull!({ since: cursor, api }); if (p.more) assert.notEqual(p.cursor, cursor); cursor = p.cursor; if (!p.more) return cursor; } throw new Error('going round'); }
test('Gmail: three months oldest first, then its history', async () => {
  const g = google(), api = fake({ web: g.world }); assert.ok(gmail.soon); for (let i = 0; i < 70; i++) g.add(`m${i}`, 3 - i * 0.04, i === 3 ? ['SENT', 'UNREAD'] : i === 4 ? ['DRAFT'] : ['INBOX']); g.add('old', 200); g.add('early', 60);
  let c = await drain(api, null); assert.deepEqual(api.mailed.map((m) => m.uid), ['early', ...Array.from({ length: 70 }, (_, i) => `m${i}`).filter((x) => x !== 'm4')]); assert.ok(api.mailed.every((m) => m.uid === 'early' ? !m.seen : m.seen)); assert.ok(api.mailed[1]!.raw.endsWith('\xffm0'));
  api.mailed.length = 0; c = await drain(api, c); assert.equal(api.mailed.length, 0); for (let i = 0; i < 5; i++) g.add(`n${i}`, 0); g.add('big', 0, ['INBOX'], 60 * 1048576); g.all.splice(g.all.findIndex((x) => x.id === 'n1'), 1); c = await drain(api, c);
  assert.deepEqual(api.mailed.map((m) => m.uid), ['n0', 'n2', 'n3', 'n4', 'big']); assert.match(api.mailed.at(-1)!.raw, /^Subject: Big X-Evil: 1\r\nMIME-Version: 1\.0\r\nContent-Type: text\/plain; charset=utf-8\r\n\r\nThis message is 60 MB/);
  g.add('late', 0); g.forget(); api.mailed.length = 0; await drain(api, c); assert.ok(api.mailed.some((m) => m.uid === 'late'), 'its history gone, it’s looked at again');
});
test('Gmail: sent once, though asked twice', async () => {
  const g = google(), api = fake({ web: g.world }), raw = enc.encode('From: ada@home.example\r\nMessage-ID: <x1@home.example>\r\nTo: tom@home.example\r\n\r\nHi'); await gmail.send!({ raw, api }); await gmail.send!({ raw, api }); assert.equal(g.sent.length, 1);
  await assert.rejects(async () => gmail.send!({ raw, api: fake({ web: (a) => a.method === 'POST' ? 400 : { messages: [] } }) }), refuses(/wouldn’t send/)); await assert.rejects(async () => gmail.send!({ raw, api: fake({ web: (a) => a.method === 'POST' ? 500 : { messages: [] } }) }), refuses(/couldn’t confirm/));
});
test('Gmail: a message comes out of its letters exactly as it was, and one too long for them is only its headers', async () => {
  for (const n of [0, 1, 2, 3, 49151, 49152, 49153, 200_000]) { const b = Uint8Array.from({ length: n }, (_, i) => i * 7 % 256); assert.deepEqual(unbase64(Buffer.from(b).toString('base64url')), b); assert.deepEqual(unbase64(Buffer.from(b).toString('base64')), b); }
  const g = google(), api = fake({ web: g.world }); g.add('mine', 1, ['SENT']); g.add('long', 0, ['INBOX'], 24 * 1048576); let cursor: string | null = null; for (;;) { const p = await gmail.pull!({ since: cursor, api }); cursor = p.cursor; if (!p.more) break; } assert.deepEqual(api.mailed.map((m) => [m.uid, m.sent]), [['mine', true], ['long', false]]); assert.match(api.mailed[1]!.raw, /too big for InFlite to copy/);
});
