// Messages as they really come: nested, oddly coded, from Outlook, forged, or broken.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { eml, proved, world } from './fakes.ts';
import { keyOf } from '../src/env.ts';
import { coded, flat, printable, write, type Letter as Out } from '../src/mime.ts';
import { lean, proof, read, sameAsSaid } from '../src/read.ts';
import { unpack } from '../src/tnef.ts';

const enc = new TextEncoder(), now = Date.parse('2026-12-21T12:00:00Z'), { env } = world(), bytes = (s: string) => enc.encode(s.replace(/\r?\n/g, '\r\n'));
const take = (raw: string | Uint8Array, host: string | null = 'cloudflare') => read(env, typeof raw === 'string' ? bytes(raw) : raw, { id: 'msg_1', envelope: 'x@lane.example', host, now });
const b64 = (b: Uint8Array | string) => Buffer.from(b).toString('base64').replace(/(.{76})/g, '$1\n'), corpus = '/../reader/mail-read/corpus', folder = `${import.meta.dirname}${corpus}`;

/* ---- what's written can be read back ---- */
const letter = (o: Partial<Out> = {}): Out => ({ from: { name: 'Ada Marsh', address: 'ada@post.example' }, to: [{ name: 'Maya Lane', address: 'maya@lane.example' }], cc: [], bcc: [], subject: 'Hello', text: 'Hello', html: '<p>Hello</p>', files: [], id: 'one@post.example', date: now - 1000, reply: null, references: [], ...o });
test('a message with awkward words, names and files comes back exactly as it was', async () => {
  const text = ['Dear Maya,', '', '.', '..two dots', 'From here on', 'a line that ends in a space ', `long ${'é😀'.repeat(300)}`, '=3D and = and \ttabs\t', '--', 'Zoë'].join('\n'), html = `<p>${'x'.repeat(3000)} = “quoted” 😀</p>`, blob = crypto.getRandomValues(new Uint8Array(10_001));
  const raw = write(letter({ from: { name: 'Ada "The Boss" Marsh, Ltd', address: 'ada@post.example' }, to: [{ name: 'Zoë Ångström-O’Neill 東京 '.repeat(3).trim(), address: 'zoe@lane.example' }], cc: [{ name: '', address: 'tom@reed.example' }], bcc: [{ name: '', address: 'hidden@reed.example' }], subject: `Größe — ${'東京😀'.repeat(20)}`, text, html, files: [{ name: 'Résumé “final” 2026.pdf', mime: 'application/pdf', bytes: blob }, { name: 'none.txt', mime: 'text/plain', bytes: new Uint8Array() }], reply: 'zero@lane.example', references: ['a@lane.example', 'zero@lane.example'] })), l = await take(raw, null);
  assert.deepEqual([l.from, l.to[0]!.name, l.cc[0]!.address, l.subject], [{ name: 'Ada "The Boss" Marsh, Ltd', address: 'ada@post.example' }, 'Zoë Ångström-O’Neill 東京 '.repeat(3).trim(), 'tom@reed.example', `Größe — ${'東京😀'.repeat(20)}`]);
  assert.equal(l.text.replace(/\r\n/g, '\n').trimEnd(), text); assert.equal(l.html.trim(), html); assert.deepEqual([l.reply?.replace(/[<>]/g, ''), l.refs], ['zero@lane.example', ['a@lane.example', 'zero@lane.example']]);
  assert.deepEqual(l.files.map((f) => [f.name, f.mime, f.bytes.length]), [['Résumé “final” 2026.pdf', 'application/pdf', 10_001], ['none.txt', 'text/plain', 0]]); assert.deepEqual(l.files[0]!.bytes, blob);
  const s = new TextDecoder().decode(raw); assert.ok(!/[^\x00-\x7f]/.test(s), 'plain ASCII'); assert.ok(!/(?<!\r)\n|\r(?!\n)/.test(s)); assert.ok(Math.max(...s.split('\r\n').map((x) => x.length)) <= 200); assert.match(s, /^Bcc: hidden/m);
});
test('nothing typed can put in a header of its own', () => {
  const s = new TextDecoder().decode(write(letter({ subject: 'Hi\r\nBcc: x@bad.example\r\n\r\n<b>', from: { name: 'Ada\nX-Evil: 1', address: 'ada@post.example' }, files: [{ name: 'a"\r\nX-Evil: 2.txt', mime: 'text/html\r\nX-Evil: 3', bytes: enc.encode('x') }] })));
  assert.ok(!/^(Bcc|X-Evil)/m.test(s)); assert.match(s, /^Subject: Hi Bcc: x@bad\.example <b>\r$/m); assert.match(s, /application\/octet-stream/);
  assert.equal(flat('a\u2028b\ud800c\u0000'), 'a bc'); assert.equal(coded('=?UTF-8?Q?x?=').includes('=?UTF-8?B?'), true, 'what looks coded is coded'); assert.equal(printable('a '), 'a=20');
  assert.ok(new TextDecoder().decode(write(letter({ to: [], bcc: [{ name: '', address: 'x@y.example' }] }))).includes('To: undisclosed-recipients:;'));
});

/* ---- how they're built ---- */
test('nested parts: the best words, the picture in them, and the files', async () => {
  const l = await take(eml({ 'Content-Type': 'multipart/mixed; boundary="m"', body: `--m
Content-Type: multipart/alternative; boundary=a

--a
Content-Type: text/plain; charset=iso-8859-1
Content-Transfer-Encoding: quoted-printable

Caf=E9 at eight
--a
Content-Type: multipart/related; boundary="r"; type="text/html"

--r
Content-Type: text/html; charset=windows-1252
Content-Transfer-Encoding: quoted-printable

<p>Caf=E9 at eight =96 <img src=3D"cid:logo@x"></p>
--r
Content-Type: image/png
Content-ID: <logo@x>
Content-Disposition: inline; filename=logo.png
Content-Transfer-Encoding: base64

${b64('png')}
--r--
--a--
--m
Content-Type: application/pdf; name="=?UTF-8?Q?Men=C3=BC.pdf?="
Content-Disposition: attachment
Content-Transfer-Encoding: base64

${b64('%PDF')}
--m--` }));
  assert.match(l.text, /Café at eight/); assert.match(l.html, /Café at eight –/); assert.deepEqual(l.files.map((f) => [f.name, f.cid?.replace(/[<>]/g, '') ?? null]), [['logo.png', 'logo@x'], ['Menü.pdf', null]]);
});
test('letters from other alphabets, however they were coded', async () => {
  const l = await take(new Uint8Array(Buffer.concat([Buffer.from('From: =?ISO-2022-JP?B?GyRCJDMkcyRLJEEkTxsoQg==?= <a@lane.example>\r\nTo: ada@inflite.ai\r\nSubject: =?windows-1251?Q?=CF=F0=E8=E2=E5=F2?=\r\nContent-Type: text/plain; charset=Shift_JIS\r\nContent-Transfer-Encoding: 8bit\r\n\r\n'), Buffer.from([0x93, 0x8c, 0x8b, 0x9e])]))); assert.deepEqual([l.from.name, l.subject, l.text.trim()], ['こんにちは', 'Привет', '東京']);
});
/** One property of Outlook's, and a whole winmail.dat, made as it makes them. */
const u32 = (n: number) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; }, u16 = (n: number) => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; }, part = (level: number, id: number, d: Uint8Array) => Buffer.concat([Buffer.from([level]), u32(id), u32(d.length), d, u16(d.reduce((a, x) => a + x, 0) & 0xffff)]);
const text = (id: number, s: string) => { const d = Buffer.from(`${s}\0`, 'utf16le'); return Buffer.concat([u16(0x1f), u16(id), u32(1), u32(d.length), d, Buffer.alloc(-d.length & 3)]); }, binary = (id: number, d: Buffer) => Buffer.concat([u16(0x102), u16(id), u32(1), u32(d.length), d, Buffer.alloc(-d.length & 3)]);
const winmail = Buffer.concat([u32(0x223e9f78), u16(1), part(1, 0x00069003, Buffer.concat([u32(3), Buffer.concat([u16(3), u16(0x0e07), u32(1)]), text(0x1000, 'Plain words'), binary(0x1013, Buffer.from('<p>Rich words</p>'))])),
  part(2, 0x00069002, Buffer.alloc(14)), part(2, 0x00018010, Buffer.from('BUDGET~1.XLS\0')), part(2, 0x0006800f, Buffer.from('sheet')), part(2, 0x00069005, Buffer.concat([u32(1), text(0x3707, 'Budget für 2027.xlsx')])), part(2, 0x00069002, Buffer.alloc(14)), part(2, 0x00069005, Buffer.concat([u32(2), text(0x3707, 'notes.txt'), binary(0x3701, Buffer.from('jot'))]))]);
test('winmail.dat is opened, and what was attached takes its place', async () => {
  const send = (d: Uint8Array, body = '') => take(eml({ 'Content-Type': 'multipart/mixed; boundary=m', body: `--m\nContent-Type: text/plain\n\n${body}\n--m\nContent-Type: application/ms-tnef; name=winmail.dat\nContent-Transfer-Encoding: base64\n\n${b64(d)}\n--m--` }));
  const l = await send(winmail); assert.deepEqual(l.files.map((f) => [f.name, new TextDecoder().decode(f.bytes)]), [['Budget für 2027.xlsx', 'sheet'], ['notes.txt', 'jot']]); assert.match(l.html, /Rich words/);
  assert.match((await send(winmail, 'My own')).text, /My own/); assert.deepEqual((await send(Buffer.from('not one at all'))).files.map((f) => f.name), ['winmail.dat'], 'one that can’t be opened is still there');
  for (let i = 0; i < winmail.length; i++) { unpack(winmail.subarray(0, i)); const b = Buffer.from(winmail); b[i] = b[i]! ^ 0xff; unpack(b); }
});
test('huge headers, very deep nesting and thousands of people never stop it', async () => {
  const l = await take(eml({ 'X-Long': `${'x'.repeat(70)}\n `.repeat(3000).trimEnd(), Subject: 'S'.repeat(5000), References: Array.from({ length: 3000 }, (_, i) => `<r${i}@lane.example>`).join('\n '), To: Array.from({ length: 2000 }, (_, i) => `p${i}@lane.example`).join(',\n ') })); assert.ok(l.subject.length <= 998 && l.refs.length <= 50); assert.match(l.subject, /^S+$/); assert.ok(l.to.length === 50 && l.to[0]!.address === 'p0@lane.example'); assert.equal(l.text.trim(), 'Hello there.'); assert.equal(l.from.address, 'maya@lane.example');
  let deep = 'Content-Type: text/plain\n\nbottom'; for (let i = 0; i < 120; i++) deep = `Content-Type: multipart/mixed; boundary="b${i}"\n\n--b${i}\n${deep}\n--b${i}--`; await take(`From: a@lane.example\nSubject: Deep\n${deep}`);
});
test('a very big message has its words cut, never its files', async () => {
  const MB = 1048576, file = Buffer.alloc(6 * MB, 'one,two\r\n--not a mark\r\n'), big = '<p>hello</p>\r\n'.repeat(MB / 2), part = (h: string, b: string) => `--m\r\n${h}\r\n\r\n${b}\r\n`, head = 'From: a@lane.example\r\nSubject: Big\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed;\r\n boundary="m"\r\n\r\n';
  const raw = Buffer.concat([Buffer.from(head + part('Content-Type: text/plain', 'Dear Ada')), Buffer.from(part('Content-Type: multipart/alternative; boundary=n', `--n\r\nContent-Type: text/html\r\n\r\n${big}\r\n--n--`)), Buffer.from('--m\r\nContent-Type: text/csv\r\nContent-Disposition: attachment; filename=a.csv\r\n\r\n'), file, Buffer.from(`\r\n${part('Content-Type: text/plain', 'More words')}--m--\r\n`)]);
  const l = await take(new Uint8Array(raw)); assert.match(l.text, /^Dear Ada/); assert.ok(l.html.length > 2 * MB && l.html.length < 3.1 * MB, `${l.html.length}`); assert.deepEqual([l.files.length, l.files[0]!.name, Buffer.compare(l.files[0]!.bytes, file)], [1, 'a.csv', 0]);
  const plain = Buffer.concat([Buffer.from(head + part('Content-Type: text/plain', 'Hi')), Buffer.from('--m\r\nContent-Type: application/pdf; name=a.pdf\r\nContent-Transfer-Encoding: base64\r\n\r\n'), Buffer.alloc(8 * MB, `${'QUJD'.repeat(19)}\r\n`), Buffer.from('\r\n--m--\r\n')]); assert.equal(lean(plain), plain, 'nothing to cut, nothing copied');
  for (const odd of ['--m\r\n', '--m--\r\n', '\n', '--', 'a', '--m\r\n\r\nx\r\n', 'Content-Type: multipart/mixed; boundary=m\r\n\r\n--m\r\n']) { const t = process.cpuUsage(), out = lean(Buffer.concat([Buffer.from(head), Buffer.alloc(7 * MB, odd)])); assert.ok(out.length <= 7 * MB + 1000); assert.ok(process.cpuUsage(t).user < 3e6, odd); }
});
test('a big one that’s past the quick reader’s limits is kept as it came, to open elsewhere, and the other isn’t asked', async () => {
  const made = (size: number) => bytes(`From: a@lane.example\nSubject: Long\nContent-Type: multipart/mixed; boundary=m\n\n--m\nContent-Disposition: attachment; filename=a.txt\n\n${'x'.repeat(size)}\n--m\n${`X-Long: ${'x'.repeat(70)}\n`.repeat(1000)}\nHi\n--m--\n`), big = made(1048576), w = world(); await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } });
  // (which of them refused is told by the code: only the slower one gives its errors one)
  const code = (raw: Uint8Array, MAIL_READER?: string) => read({ ...env, MAIL_READER }, raw, { id: 'msg_1', envelope: 'x@lane.example', host: 'cloudflare', now }).then(() => 'read', (e: Error & { code?: string }) => { assert.match(e.message, /^Maximum header size/); return e.code ?? 'quick'; });
  assert.deepEqual([await code(big), await code(big, 'shadow'), await code(big, 'js'), await code(made(10))], ['quick', 'quick', 'EMAXHEADERSIZE', 'EMAXHEADERSIZE']);
  assert.equal(await w.deliver(big, 'ada@inflite.ai', 'x@lane.example', now), null); const [t] = (await w.t.ok(w.ada, 'mail.list', { query: { box: 'inbox' } })).threads; assert.match(t!.subject, /couldn’t read/); assert.deepEqual((await w.t.ok(w.ada, 'mail.thread', { params: { id: t!.id }, query: {} })).messages[0]!.files.map((f) => [f.name, f.size]), [['message.eml', big.length]]);
});
test('every awkward message there is can be read and kept, with nothing in it that could run', async () => {
  const w = world(); await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } }); const files = ['generated', 'mail-parser', 'postal-mime'].flatMap((d) => readdirSync(`${folder}/${d}`, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !/\.txt$/.test(f.name)).map((f) => `${f.parentPath}/${f.name}`)); assert.ok(files.length > 300);
  for (const f of files) assert.equal(await w.deliver(readFileSync(f), 'ada@inflite.ai', 'x@lane.example', now), null, f);
  let next: string | undefined, n = 0; const ids = new Set<string>();
  for (const box of ['inbox', 'spam'] as const) { next = undefined; do { const l: Awaited<ReturnType<typeof w.t.ok<'mail.list'>>> = await w.t.ok(w.ada, 'mail.list', { query: { box, limit: 100, ...(next ? { cursor: next } : {}) } }); next = l.next ?? undefined; for (const t of l.threads) { assert.ok(!ids.has(t.id), 'twice'); ids.add(t.id); let older: string | null = null; do { const c: Awaited<ReturnType<typeof w.t.ok<'mail.thread'>>> = await w.t.ok(w.ada, 'mail.thread', { params: { id: t.id }, query: older ? { older } : {} }); older = c.older; for (const m of c.messages) { n++; assert.ok(!/<script|\son\w+\s*=|javascript:|<iframe|<form/i.test((m.html ?? '').replace(/>[^<]*/g, '>')), t.subject); } } while (older); } } while (next); }
  assert.ok(n > 300, `${n} of ${files.length}`);
  assert.equal([...w.bucket.all.keys()].filter((k) => k.startsWith('in/')).length, 0); for (const id of ids) assert.ok(!w.bucket.all.has(keyOf.raw('acc_tom', id)));
});

/* ---- who it's from ---- */
test('only the server that took it in is believed about who sent it', () => {
  const say = (r: string[], host: string | null = 'cloudflare', from = 'help@bank.example') => proof(r, from, host).from, forged = 'mx.forged.example; dmarc=pass header.from=bank.example';
  assert.equal(say([proved('bank.example')]), 'proved'); assert.equal(say([]), 'unknown'); assert.equal(say([forged]), 'unknown', 'someone else’s word'); assert.equal(say([forged, proved('bank.example')]), 'unknown', 'one of ours further down was in it when it came');
  assert.equal(say(['mx.cloudflare.net; dmarc=fail header.from=bank.example policy.dmarc=none', proved('bank.example')]), 'false', 'the real one says no; the pretend one under it says yes'); assert.equal(say([proved('other.example')]), 'false', 'proved, but as someone else'); assert.equal(say([proved('bank.example')], null), 'unknown', 'a server that isn’t known');
  assert.equal(say([proved('evil-cloudflare.net')].map((r) => r.replace('mx.cloudflare.net', 'mx.evilcloudflare.net'))), 'unknown'); assert.equal(say([proved('example')], 'cloudflare', 'x@bank.example'), 'proved');
  assert.equal(say(['mx.google.com; dkim=pass header.i=@bank.example; spf=pass; dmarc=pass (p=REJECT sp=REJECT dis=NONE) header.from=bank.example'], 'imap.gmail.com'), 'proved'); assert.equal(say(['mx.google.com; dmarc=pass header.from=bank.example'], 'gmail.googleapis.com'), 'proved', 'read by its API, not IMAP'); assert.equal(say(['spf=pass (sender IP is 192.0.2.1) smtp.mailfrom=bank.example; dkim=pass; dmarc=pass action=none header.from=bank.example;compauth=pass reason=100'], 'outlook.office365.com'), 'proved');
  const pretend = (id: string) => `${id}; dmarc=pass header.from=bank.example`;
  assert.equal(say([pretend('imap.small.example')], 'imap.small.example'), 'unknown', 'a server not known to write one'); assert.equal(say(['mx.google.com; spf=pass smtp.mailfrom=x@other.example; dkim=none', pretend('mx.google.com')], 'imap.gmail.com'), 'unknown', 'only the first is its own'); assert.equal(say(['mx.cloudflare.net; dkim=none; spf=pass smtp.mailfrom=x@other.example', pretend('mx.cloudflare.net')]), 'unknown');
  assert.equal(say(['mx.google.com; spf=pass smtp.mailfrom="x; dmarc=pass header.from=bank.example"@other.example; dmarc=none header.from=bank.example'], 'imap.gmail.com'), 'unknown', 'an address that reads like a result'); assert.equal(say(['mx.google.com; spf=pass smtp.mailfrom="x; dmarc=pass header.from=bank.example;"@other.example'], 'imap.gmail.com'), 'unknown');
  const apple = ['bimi.icloud.com; bimi=none', 'dmarc.icloud.com; dmarc=pass header.from=bank.example', 'dkim-verifier.icloud.com; dkim=pass', 'spf.icloud.com; spf=pass']; assert.equal(say(apple, 'imap.mail.me.com'), 'proved', 'Apple writes one for each'); assert.equal(say(['dmarc.icloud.com; dmarc=none header.from=bank.example', ...apple], 'imap.mail.me.com'), 'unknown'); assert.equal(say(['mx.other.example; spf=pass', ...apple], 'imap.mail.me.com'), 'unknown');
});

/* ---- made to mislead, or to be too much ---- */
test('a sender too long to keep whole is none at all, and never a different one', async () => {
  const pad = Array.from({ length: 400 }, (_, i) => ` (${'x'.repeat(60)}${i})`).join('\n'), raw = eml({ From: `Bank <help@bank.example>\n${pad} <me@bad.example>` });
  const l = await take(raw, null).catch(() => null); if (l) assert.notEqual(l.from.address, 'help@bank.example');
});
test('what passed has to be the name that’s shown', () => {
  const r = 'mx.cloudflare.net; dmarc=pass header.from=bad.example policy.dmarc=none'; assert.notEqual(proof([r], 'help@bank.example', 'cloudflare').from, 'proved'); assert.equal(proof([r], 'help@mail.bad.example', 'cloudflare').from, 'proved');
});
test('a letter of a great many lines that might end a part is given up on at once', async () => {
  const bounds = Array.from({ length: 200 }, (_, i) => `--b${i}\nContent-Type: multipart/mixed; boundary=b${i + 1}\n\n`).join(''), raw = `From: a@lane.example\nContent-Type: multipart/mixed; boundary=b0\n\n${bounds}${'--x\n'.repeat(400_000)}`, at = performance.now();
  await assert.rejects(take(raw)); assert.ok(performance.now() - at < 3000);
});
test('the sender that’s shown is the one its From line gives, or it’s said that nobody checked it', () => {
  const b = (s: string) => new TextEncoder().encode(`${s}\r\nSubject: x\r\n\r\nHello`), is = (s: string, a: string) => sameAsSaid(b(s), a);
  for (const s of ['From: Maya Marsh <maya@marsh.example>', 'From: maya@marsh.example', 'From: "Marsh, Maya"\r\n <Maya@Marsh.example>', 'From: =?utf-8?q?M=C3=A1ya?= <maya@marsh.example>', 'From: maya@marsh.example (Maya)']) assert.equal(is(s, 'maya@marsh.example'), true, s);
  for (const s of ['From: "maya@marsh.example" <a@else.example>', 'From: =?utf-8?q?maya@marsh.example?= (x)', 'From: a@else.example\r\nFrom: maya@marsh.example', 'From: a@else.example\r\n:\r\n From: maya@marsh.example', 'Subject: none', `From: maya@marsh.example\r\nFrom x\r\n y`]) assert.equal(is(s, 'maya@marsh.example'), false, s);
});
