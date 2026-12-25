import test from 'node:test'; import assert from 'node:assert/strict';
import { TryLater, type Api, type Mark } from '@inflite/contract';
import gmail, { unbase64 } from '../gmail.ts'; import imap, { servers } from '../imap.ts';
import { Imap, quoted, since, values } from '../lib/imap.ts';
import { fake, later, refuses, signedOut, type Asked } from './fake.ts';

const enc = new TextEncoder(), dec = new TextDecoder('latin1'), DAY = 864e5, NOW = Date.parse('2026-12-21T09:00:00Z');
interface Msg { uid: number; raw: string; at: number; flags?: string; size?: number }
interface Folder { validity: number; next: number; flags: string; all: Msg[] }
/** A mail server that says what a real one does, in pieces of an awkward size. */
function server(o: { chunk?: number; password?: string; deny?: string; can?: string; archive?: string | null; no?: RegExp; busy?: RegExp; hides?: number } = {}) {
  const folders: Record<string, Folder> = { INBOX: { validity: 7, next: 1, flags: '\\HasNoChildren', all: [] }, 'Sent Messages': { validity: 9, next: 1, flags: '\\HasNoChildren \\Sent', all: [] }, ...o.archive ? { Kept: { validity: 11, next: 40, flags: o.archive, all: [] } } : {} }, heard: string[] = []; let open = 0;
  const add = (f: string, subject: string, ago = 1, more: Partial<Msg> = {}) => { const b = folders[f]!, raw = more.raw ?? `From: maya@home.example\r\nSubject: ${subject}\r\n\r\nHello {5}\r\n) ${subject}\r\n`; b.all.push({ uid: b.next++, at: NOW - ago * DAY, ...more, raw }); };
  const connect: Api['connect'] = async () => {
    open++; let push!: (s: string) => void, end!: () => void, here: Folder | null = null, held = '', literal: { left: number; got: string } | null = null, line = '', writes = false; const named = (s: string) => here!.all.filter((x) => s.split(',').includes(String(x.uid)));
    const readable = new ReadableStream<Uint8Array>({ start(c) { push = (s) => { const b = Uint8Array.from(s, (x) => x.charCodeAt(0)), n = o.chunk ?? 1000; for (let i = 0; i < b.length; i += n) c.enqueue(b.slice(i, i + n)); }; end = () => { try { c.close(); } catch { /* closed */ } }; } });
    push('* OK [CAPABILITY IMAP4rev1] ready\r\n');
    const run = (l: string) => {
      heard.push(l); const [tag, ...rest] = l.split(' '), c = rest.join(' '), ok = (s = 'done') => push(`${tag} OK ${s}\r\n`); let m: RegExpExecArray | null;
      if (/^LOGIN/.test(c)) return o.deny ? push(`${tag} NO ${o.deny}\r\n`) : c.endsWith(quotedOr(o.password ?? 'pass')) ? ok() : push(`${tag} NO [AUTHENTICATIONFAILED] Invalid credentials for ada@home.example\r\n`);
      if (/^LIST/.test(c)) { for (const [n, f] of Object.entries(folders)) push(`* LIST (${f.flags}) "/" ${/ /.test(n) ? `"${n}"` : n}\r\n`); return ok(); }
      if (o.no?.test(c)) return push(`${tag} NO [NOPERM] not here\r\n`); if (o.busy?.test(c)) return push(`${tag} NO [INUSE] try again\r\n`);
      if (c === 'CAPABILITY') { push(`* CAPABILITY IMAP4rev1 ${o.can ?? 'UIDPLUS MOVE'}\r\n`); return ok(); }
      if ((m = /^UID SEARCH UID ([\d,]+)$/.exec(c))) { push(`* SEARCH ${here!.all.filter((x) => m![1]!.split(',').includes(String(x.uid))).map((x) => x.uid).join(' ')}\r\n`); return ok(); }
      if ((m = /^UID STORE (\S+) ([+-])FLAGS\.SILENT \((\S+)\)$/.exec(c))) { assert.ok(writes, 'changed only in a folder opened to be'); for (const x of named(m[1]!)) x.flags = [...(x.flags ?? '').split(' ').filter((f) => f && f !== m![3]), ...m[2] === '+' ? [m[3]!] : []].join(' '); return ok(); }
      if ((m = /^UID (MOVE|COPY) (\S+) "(.*)"$/.exec(c))) {
        const move = m[1] === 'MOVE', to = folders[m[3]!]!, all = named(m[2]!); assert.ok(writes || !move); if (move) assert.match(o.can ?? 'MOVE', /MOVE/); const ids = all.map((x) => { const y = { ...x, uid: to.next++ }; to.all.push(y); return [x.uid, y.uid]; }); if (move) here!.all = here!.all.filter((x) => !all.includes(x));
        const said = all.length && /UIDPLUS/.test(o.can ?? 'UIDPLUS') ? `[COPYUID ${to.validity} ${ids.map((x) => x[0]).join()} ${ids.length > 1 ? `${ids[0]![1]}:${ids.at(-1)![1]}` : ids[0]![1]}] ` : ''; if (move && said) push(`* OK ${said}\r\n`); return ok(move ? 'done' : `${said}done`);
      }
      if ((m = /^UID EXPUNGE (\S+)$/.exec(c))) { assert.match(o.can ?? 'UIDPLUS', /UIDPLUS/); const all = named(m[1]!).filter((x) => /Deleted/.test(x.flags ?? '')); here!.all = here!.all.filter((x) => !all.includes(x)); return ok(); }
      if ((m = /^(EXAMINE|SELECT) "(.*)"$/.exec(c))) { writes = m[1] === 'SELECT'; here = folders[m[2]!]!; push(`* ${here.all.length} EXISTS\r\n* FLAGS (\\Seen)\r\n* OK [UIDVALIDITY ${here.validity}] ok\r\n* OK [UIDNEXT ${here.next}] ok\r\n`); return ok('[READ-ONLY] done'); }
      if ((m = /^UID SEARCH UID (\d+):\* SINCE (\S+)$/.exec(c))) { const from = Date.parse(`${m[2]} UTC`), n = Number(m[1]), last = here!.all.at(-1), uids = here!.all.filter((x) => (x.uid >= n || x === last) && x.at >= from - DAY).map((x) => x.uid); push(`* SEARCH${uids.map((u) => ` ${u}`).join('')}\r\n`); return ok(); }
      if ((m = /^UID FETCH (\S+) \(UID (.*)\)$/.exec(c))) {
        for (const u of m[1]!.split(',').map(Number)) {
          const x = here!.all.find((y) => y.uid === u); if (!x || u === o.hides) continue; const d = new Date(x.at);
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
  return { folders, add, heard, connect, opts: o, get open() { return open; } };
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
/* ---- kept in step ---- */
const ARCHIVE = '\\HasNoChildren \\Archive', CHANGES = / (SELECT|UID STORE|UID MOVE|UID COPY|UID EXPUNGE|EXPUNGE|APPEND|DELETE|CLOSE)/;
/** A mailbox with some mail in its inbox, copied, and looked at once. */
async function stepped(o: Parameters<typeof server>[0] = {}, n = 3) {
  const s = server({ archive: ARCHIVE, ...o }); for (let i = 1; i <= n; i++) s.add('INBOX', `m${i}`, 1 + (n - i) / 100, i === 1 ? { flags: '\\Seen' } : {});
  const api = fake({ connect: s.connect, fields: FIELDS, mirror: true }); let { cursor } = await all(api); const first = api.told.splice(0), inbox = s.folders.INBOX!;
  return { s, api, first, inbox, at: () => JSON.parse(cursor!), mark: async (...changes: Mark[]) => (await imap.mark!({ changes, api })).done, look: async () => { api.mailed.length = 0; ({ cursor } = await all(api, cursor)); return api.told.splice(0); }, there: (f = 'INBOX') => s.folders[f]!.all.map((x) => `${x.uid}${/Seen/.test(x.flags ?? '') ? ' read' : ''}`) };
}
test('what’s read, unread or put away there since is said, once, and only looking is done', async () => {
  const x = await stepped(); assert.deepEqual(x.first, [{ uid: '7:1', seen: true }], 'the first look says only what’s been read'); assert.deepEqual(await x.look(), []);
  x.inbox.all[0]!.flags = ''; x.inbox.all[1]!.flags = '\\Seen \\Flagged'; x.inbox.all.splice(2, 1); x.s.add('INBOX', 'new', 0); assert.deepEqual(await x.look(), [{ uid: '7:1', seen: false }, { uid: '7:2', seen: true }, { uid: '7:3', box: 'archive' }, { uid: '7:4', box: 'inbox' }]);
  assert.deepEqual(await x.look(), []); x.inbox.all.length = 0; assert.deepEqual((await x.look()).map((m) => m.box), ['archive', 'archive', 'archive']); assert.deepEqual(x.at().step, { validity: 7, last: 4, read: [], unread: [] });
  assert.ok(x.s.heard.every((l) => !CHANGES.test(l)), 'nothing there is changed by looking'); assert.equal(x.s.open, 0);
});
test('one the server only forgot to speak of hasn’t gone', async () => {
  const x = await stepped(); x.s.opts.hides = 1; assert.deepEqual(await x.look(), []); delete x.s.opts.hides; assert.deepEqual(await x.look(), [], 'and it’s still followed as it was'); x.inbox.all.shift(); assert.deepEqual(await x.look(), [{ uid: '7:1', box: 'archive' }]);
});
test('not kept in step, nothing’s looked at; kept in step again, it starts from how things are', async () => {
  const x = await stepped(); x.api.mirror = false; x.s.heard.length = 0; x.inbox.all[1]!.flags = '\\Seen'; assert.deepEqual(await x.look(), []); assert.equal(x.at().step, undefined); assert.ok(!x.s.heard.some((l) => l.includes('(UID FLAGS)')));
  x.inbox.all.splice(0, 1); x.api.mirror = true; assert.deepEqual(await x.look(), [{ uid: '7:2', seen: true }], 'what went meanwhile isn’t guessed at');
});
test('only the newest few hundred of the last month are followed, and one that’s only grown old hasn’t gone', async () => {
  const x = await stepped({}, 320); assert.equal(x.at().step.unread.length, 300); x.s.add('INBOX', 'one more', 0); assert.deepEqual(await x.look(), [{ uid: '7:321', box: 'inbox' }]); x.inbox.all.splice(20, 40); const gone = await x.look(); assert.deepEqual([gone.filter((m) => m.box === 'archive').length, gone.filter((m) => !m.box)], [39, [{ uid: '7:1', seen: true }]], 'an older one that’s back among them says only that it’s been read'); assert.deepEqual(await x.look(), []);
  const old = await stepped({}, 1); old.s.add('INBOX', 'last month', 40); assert.deepEqual(await old.look(), []);
});
test('numbered again by its server, it’s followed again by its new numbers, and nothing’s said to have gone', async () => {
  const x = await stepped(); x.inbox.validity = 8; assert.deepEqual(await x.look(), [{ uid: '8:1', seen: true }]); x.inbox.all.pop(); assert.deepEqual(await x.look(), [{ uid: '8:3', box: 'archive' }]);
});
test('mail not taking what was read there loses nothing: it’s said again', async () => {
  const x = await stepped(), seen = x.api.seen, was = JSON.stringify(x.at()); x.inbox.all[1]!.flags = '\\Seen'; x.api.seen = async () => { throw new TryLater(60); }; await assert.rejects(x.look(), later); assert.equal(JSON.stringify(x.at()), was); assert.equal(x.s.open, 0); x.api.seen = seen; assert.deepEqual(await x.look(), [{ uid: '7:2', seen: true }]);
});
test('read and archived here, it is there: moved, with the number it has now, and moved back it isn’t new', async () => {
  const x = await stepped(); assert.deepEqual(await x.mark({ uid: '7:1', seen: false }, { uid: '7:2', seen: true, box: 'archive' }, { uid: '7:3', box: 'archive' }), [{ uid: '7:1' }, { uid: '7:2', now: 'archive:11:40' }, { uid: '7:3', now: 'archive:11:41' }]);
  assert.deepEqual([x.there(), x.there('Kept')], [['1'], ['40 read', '41']]); assert.ok(!x.s.heard.some((l) => /EXPUNGE|COPY|EXAMINE/.test(l.split(' ').slice(1).join(' ')) && x.s.heard.indexOf(l) > x.s.heard.findIndex((h) => / SELECT/.test(h))), 'MOVE does it by itself');
  // (asked twice, as when the answer was lost, it does nothing more)
  assert.deepEqual(await x.mark({ uid: '7:2', box: 'archive' }), [{ uid: '7:2', now: 'away:7:2' }]); assert.deepEqual(x.there('Kept'), ['40 read', '41']);
  assert.deepEqual(await x.mark({ uid: 'archive:11:40', seen: false, box: 'inbox' }, { uid: 'archive:11:41', seen: true }), [{ uid: 'archive:11:40', now: '7:4' }, { uid: 'archive:11:41' }]); assert.deepEqual([x.there(), x.there('Kept')], [['1', '4'], ['41 read']]);
  await x.look(); assert.deepEqual(x.api.mailed.map((m) => m.uid), ['7:4'], 'given again by the number mail has for it'); assert.equal(x.s.open, 0);
});
test('without MOVE it’s copied and taken out by name; without a safe way it isn’t moved, and what’s read still is', async () => {
  const x = await stepped({ can: 'UIDPLUS' }); x.inbox.all[0]!.flags = '\\Deleted'; assert.deepEqual(await x.mark({ uid: '7:2', box: 'archive' }), [{ uid: '7:2', now: 'archive:11:40' }]); assert.deepEqual([x.there(), x.there('Kept')], [['1', '3'], ['40']], 'what someone else had marked stays'); assert.ok(x.s.heard.some((l) => l.endsWith('UID EXPUNGE 2')));
  // (stopped after it was copied: it isn't copied again)
  x.inbox.all[1]!.flags = '\\Deleted'; await x.mark({ uid: '7:3', box: 'archive' }); assert.deepEqual(x.there('Kept'), ['40']);
  const y = await stepped({ can: 'IDLE' }); assert.match(y.api.said.join(), /no Archive folder/); assert.deepEqual(await y.mark({ uid: '7:2', seen: true, box: 'archive' }), [{ uid: '7:2' }]); assert.deepEqual(y.there(), ['1 read', '2 read', '3']); assert.ok(y.s.heard.every((l) => !/EXPUNGE|MOVE|COPY|Deleted/.test(l)));
  const z = await stepped({ archive: null }); assert.match(z.api.said.join(), /only what’s read is kept in step/); assert.deepEqual(await z.mark({ uid: '7:2', seen: true, box: 'archive' }, { uid: 'archive:11:40', box: 'inbox' }), [{ uid: 'archive:11:40' }, { uid: '7:2' }].reverse()); assert.deepEqual(z.there(), ['1 read', '2 read', '3']); assert.deepEqual((await z.look()).filter((m) => m.box), []);
  for (const s of [x, y, z]) { assert.ok(s.s.heard.every((l) => !/^\S+ (EXPUNGE|CLOSE)/.test(l)), 'never a bare one, which takes everything marked'); assert.equal(s.s.open, 0); }
});
test('a server that moves it and doesn’t say where: it’s known to have gone, and isn’t said to have gone again', async () => {
  const x = await stepped({ can: 'MOVE' }); assert.deepEqual(await x.mark({ uid: '7:2', box: 'archive' }), [{ uid: '7:2', now: 'away:7:2' }]); assert.deepEqual(x.there('Kept'), ['40']); x.s.heard.length = 0; assert.deepEqual(await x.mark({ uid: 'away:7:2', box: 'inbox', seen: true }, { uid: 'sent:9:1', box: 'archive' }, { uid: 'what', seen: true }), [{ uid: 'away:7:2' }, { uid: 'sent:9:1' }, { uid: 'what' }]); assert.deepEqual(x.s.heard, [], 'and it isn’t even asked');
});
test('Google’s All Mail is its archive: moved there from the inbox, copied back, and never taken out of it', async () => {
  const x = await stepped({ can: 'UIDPLUS MOVE X-GM-EXT-1', archive: '\\HasNoChildren \\All' }); assert.deepEqual(await x.mark({ uid: '7:2', box: 'archive' }), [{ uid: '7:2', now: 'archive:11:40' }]); assert.deepEqual(await x.mark({ uid: 'archive:11:40', box: 'inbox' }), [{ uid: 'archive:11:40', now: '7:4' }]); assert.deepEqual([x.there(), x.there('Kept')], [['1 read', '3', '4'], ['40']]);
  for (const o of [{ can: 'UIDPLUS X-GM-EXT-1', archive: '\\All' }, { can: 'UIDPLUS MOVE', archive: '\\All' }, { can: 'UIDPLUS MOVE X-GM-EXT-1', archive: ARCHIVE }]) { const y = await stepped(o); await y.mark({ uid: '7:2', box: 'archive' }); assert.deepEqual([y.there().length, y.there('Kept')], [3, []], JSON.stringify(o)); }
});
test('what a server won’t have is said once and let go of; a busy one, or one that’s renumbering, is asked again', async () => {
  const x = await stepped({ no: /UID MOVE/ }); assert.deepEqual(await x.mark({ uid: '7:2', seen: true, box: 'archive' }), [{ uid: '7:2' }]); assert.deepEqual(x.there(), ['1 read', '2 read', '3']); assert.equal(x.api.said.length, 1); assert.match(x.api.said[0]!, /wouldn’t take something/);
  const shut = await stepped({ no: /^SELECT/ }); assert.deepEqual(await shut.mark({ uid: '7:2', seen: true }), [{ uid: '7:2' }]); const busy = await stepped({ busy: /UID STORE/ }); await assert.rejects(busy.mark({ uid: '7:2', seen: true }), later);
  const y = await stepped(); y.inbox.validity = 8; assert.deepEqual(await y.mark({ uid: '7:2', seen: true }, { uid: 'archive:3:9', seen: true }), [{ uid: 'archive:3:9' }], 'its new number is on its way'); for (const s of [x, shut, busy, y]) assert.equal(s.s.open, 0);
});

test('cut off when some of it’s been done, what was done is said, or their new numbers would be lost', async () => {
  const x = await stepped(); await x.mark({ uid: '7:3', box: 'archive' }); x.s.opts.busy = /^SELECT "Kept"/; assert.deepEqual(await x.mark({ uid: '7:2', box: 'archive' }, { uid: 'archive:11:40', box: 'inbox' }), [{ uid: '7:2', now: 'archive:11:41' }], 'the other’s left out, to be asked again'); await assert.rejects(x.mark({ uid: 'archive:11:40', box: 'inbox' }), later); assert.equal(x.s.open, 0);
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
  const all: { id: string; at: number; raw: string; labels: string[]; size?: number }[] = [], added: { n: number; id: string; add?: string[]; off?: string[] }[] = [], asked: any[] = [], sent: string[] = []; let n = 100, old = 0;
  const b64 = (s: string) => btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  const world = (a: Asked) => {
    const u = new URL(a.url), q = u.searchParams, id = /\/messages\/([^/?]+)$/.exec(u.pathname)?.[1]; if (u.pathname.startsWith('/upload/')) { assert.equal(a.headers.get('content-type'), 'message/rfc822'); sent.push(a.body); return { id: 's' }; }
    if (u.pathname.endsWith('/batchModify')) { const b = a.json(); asked.push(b); if (b.ids.some((x: string) => !all.some((m) => m.id === x))) return 400; for (const x of b.ids) label(x, b.addLabelIds, b.removeLabelIds); return 204; }
    if (u.pathname.endsWith('/profile')) return { emailAddress: 'ada@home.example', historyId: String(n) };
    if (u.pathname.endsWith('/history')) { const from = Number(q.get('startHistoryId')); if (from < old) return 404; const since = added.filter((x) => x.n > from), at = Number(q.get('pageToken') ?? 0), page = since.slice(at, at + 2), wants = q.getAll('historyTypes'); return { historyId: String(n), history: page.map((x) => ({ id: String(x.n), ...!x.add ? { messagesAdded: [{ message: { id: x.id } }] } : { ...x.add.length && wants.includes('labelAdded') ? { labelsAdded: [{ message: { id: x.id }, labelIds: x.add }] } : {}, ...x.off!.length && wants.includes('labelRemoved') ? { labelsRemoved: [{ message: { id: x.id }, labelIds: x.off }] } : {} } })), ...(since.length > at + 2 ? { nextPageToken: String(at + 2) } : {}) }; }
    if (id) { const m = all.find((x) => x.id === id); if (!m) return 404; const f = q.get('format'), base = { id, labelIds: m.labels, sizeEstimate: m.size ?? m.raw.length }; return f === 'raw' ? { ...base, raw: b64(m.raw) } : f === 'metadata' ? { ...base, payload: { headers: [{ name: 'Subject', value: 'Big\r\nX-Evil: 1' }, { name: 'Content-Type', value: 'multipart/mixed' }] } } : base; }
    const s = q.get('q')!, m = /after:(\d+)(?: before:(\d+))?/.exec(s); if (!m) return { messages: sent.some((r) => r.includes(s.split('rfc822msgid:')[1]!)) ? [{ id: 's' }] : [] };
    const list = all.filter((x) => x.at / 1000 >= Number(m[1]) && x.at / 1000 < Number(m[2] ?? Infinity)).sort((x, y) => y.at - x.at), at = Number(q.get('pageToken') ?? 0); return { messages: list.slice(at, at + 20).map((x) => ({ id: x.id })), ...(list.length > at + 20 ? { nextPageToken: String(at + 20) } : {}) };
  };
  function label(id: string, add: string[], off: string[]) { const m = all.find((x) => x.id === id)!; m.labels = [...m.labels.filter((l) => !off.includes(l) && !add.includes(l)), ...add]; added.push({ n: ++n, id, add, off }); }
  return { all, sent, asked, label, world, add(id: string, ago: number, labels = ['INBOX', 'UNREAD'], size?: number) { all.push({ id, at: NOW - ago * DAY, raw: `Subject: ${id}\r\n\r\n\xff${id}`, labels, size }); added.push({ n: ++n, id }); }, forget() { old = n; } };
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
  // (as many as Gmail lets through just now is no fault of the addresses)
  await assert.rejects(async () => gmail.send!({ raw, api: fake({ web: (a) => a.method === 'POST' ? Response.json({ error: { code: 403, errors: [{ reason: 'userRateLimitExceeded' }] } }, { status: 403 }) : { messages: [] } }) }), later);
});
test('Gmail: a message comes out of its letters exactly as it was, and one too long for them is only its headers', async () => {
  for (const n of [0, 1, 2, 3, 49151, 49152, 49153, 200_000]) { const b = Uint8Array.from({ length: n }, (_, i) => i * 7 % 256); assert.deepEqual(unbase64(Buffer.from(b).toString('base64url')), b); assert.deepEqual(unbase64(Buffer.from(b).toString('base64')), b); }
  const g = google(), api = fake({ web: g.world }); g.add('mine', 1, ['SENT']); g.add('long', 0, ['INBOX'], 24 * 1048576); let cursor: string | null = null; for (;;) { const p = await gmail.pull!({ since: cursor, api }); cursor = p.cursor; if (!p.more) break; } assert.deepEqual(api.mailed.map((m) => [m.uid, m.sent]), [['mine', true], ['long', false]]); assert.match(api.mailed[1]!.raw, /too big for InFlite to copy/);
});
test('Gmail: what’s read and archived there is said, after it’s been copied, and only when it’s wanted', async () => {
  const g = google(), api = fake({ web: g.world, mirror: true }); g.add('a', 2); g.add('b', 1, ['UNREAD']); g.add('c', 0, ['INBOX']); g.add('mine', 0, ['SENT']); let c = await drain(api, null); assert.deepEqual(api.told.splice(0), [{ uid: 'b', box: 'archive' }, { uid: 'c', seen: true }], 'one already out of the inbox there is put away here');
  g.label('a', [], ['UNREAD']); g.label('a', [], ['INBOX']); g.label('b', ['INBOX', 'STARRED'], []); g.label('c', ['UNREAD'], []); g.label('c', [], ['UNREAD']); g.label('b', ['IMPORTANT'], []); c = await drain(api, c); const last = new Map<string, Mark>(); for (const m of api.told.splice(0)) last.set(m.uid, { ...last.get(m.uid), ...m }); assert.deepEqual([...last.values()], [{ uid: 'a', seen: true, box: 'archive' }, { uid: 'b', box: 'inbox' }, { uid: 'c', seen: true }]);
  // (come, read and put away between two looks: known by the time it's spoken of)
  g.add('quick', 0); g.label('quick', [], ['UNREAD', 'INBOX']); let here = 0; const { mail, seen } = api; api.mail = async (...x) => { here++; await mail(...x); }; api.seen = async (m) => { assert.ok(here, 'copied first'); await seen(m); }; c = await drain(api, c); assert.deepEqual(api.told.splice(0).at(-1), { uid: 'quick', seen: true, box: 'archive' });
  api.mirror = false; g.label('c', ['UNREAD'], []); api.asked.length = 0; await drain(api, c); assert.deepEqual(api.told, []); assert.ok(api.asked.every((a) => !a.url.includes('labelAdded')));
});
test('Gmail: one that wasn’t spam after all, or was put back from the bin there, comes too', async () => {
  for (const mirror of [false, true]) {
    const g = google(), api = fake({ web: g.world, mirror }); g.add('a', 1); let c = await drain(api, null); g.add('invite', 0, ['SPAM', 'UNREAD']); g.add('slip', 0, ['TRASH', 'UNREAD']); g.add('junk', 0, ['SPAM', 'UNREAD']); c = await drain(api, c); assert.deepEqual(api.mailed.map((m) => m.uid), ['a']);
    g.label('invite', ['INBOX'], ['SPAM']); g.label('slip', ['INBOX'], ['TRASH']); g.label('a', [], ['UNREAD']); c = await drain(api, c); assert.deepEqual(api.mailed.map((m) => [m.uid, m.seen]), [['a', false], ['invite', false], ['slip', false]]); await drain(api, c); assert.equal(api.mailed.length, 3);
  }
});
test('Gmail: read and archived here, it is there, in as few asks as there are kinds; one that’s gone doesn’t hold up the rest', async () => {
  const g = google(), api = fake({ web: g.world }); for (const x of ['a', 'b', 'c', 'd']) g.add(x, 1); const mark = async (...changes: Mark[]) => (await gmail.mark!({ changes, api })).done.map((d) => d.uid), labels = () => g.all.map((x) => x.labels.join(' '));
  assert.deepEqual(await mark({ uid: 'a', seen: true }, { uid: 'b', seen: true }, { uid: 'c', seen: true, box: 'archive' }, { uid: 'd' }), ['a', 'b', 'c', 'd']); assert.deepEqual(g.asked, [{ ids: ['a', 'b'], addLabelIds: [], removeLabelIds: ['UNREAD'] }, { ids: ['c'], addLabelIds: [], removeLabelIds: ['UNREAD', 'INBOX'] }]); assert.deepEqual(labels(), ['INBOX', 'INBOX', '', 'INBOX UNREAD']);
  await mark({ uid: 'c', seen: false, box: 'inbox' }); assert.equal(labels()[2], 'UNREAD INBOX'); assert.deepEqual(await mark({ uid: 'a', box: 'archive' }, { uid: 'gone', box: 'archive' }, { uid: 'b', box: 'archive' }), ['a', 'gone', 'b']); assert.deepEqual(labels().slice(0, 2), ['', '']);
  await assert.rejects(async () => gmail.mark!({ changes: [{ uid: 'a', seen: true }], api: fake({ web: () => 503 }) }), later); await assert.rejects(async () => gmail.mark!({ changes: [{ uid: 'a', seen: true }], api: fake({ web: () => new Response('{"error":"insufficientPermissions"}', { status: 403 }) }) }), signedOut);
  assert.deepEqual(gmail.signIn.how === 'oauth' && gmail.signIn.scopes, ['https://www.googleapis.com/auth/gmail.modify'], 'which can’t delete for good');
});
