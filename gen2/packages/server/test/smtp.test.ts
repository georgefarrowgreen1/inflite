import { test } from 'node:test'; import assert from 'node:assert/strict';
import { envelope, smtpSend, SmtpError, stuffed, type Wire } from '../src/smtp.ts';
const enc = new TextEncoder(), dec = new TextDecoder(), text = (b: Uint8Array) => dec.decode(b);
/** A mail server that says what it's told to, and remembers what it heard, a write at a time. */
function server(o: { starttls?: boolean; auth?: string; says?: (line: string) => string | null; drop?: string; extra?: string } = {}) {
  const heard: string[] = [], log = { heard, secured: false, closed: 0, data: '' };
  const open = (greet: boolean): Wire => {
    let out!: ReadableStreamDefaultController<Uint8Array>, buf = '', data = false; const tell = (s: string) => out.enqueue(enc.encode(s));
    const readable = new ReadableStream<Uint8Array>({ start(c) { out = c; if (greet) tell('220-mx.example\r\n220 ready\r\n'); } });
    const writable = new WritableStream<Uint8Array>({ write(b) {
      buf += text(b);
      for (;;) {
        if (data) { const end = buf.startsWith('.\r\n') ? 0 : buf.indexOf('\r\n.\r\n'); if (end < 0) return; log.data = buf.slice(0, end + (buf.startsWith('.\r\n') ? 0 : 2)); buf = buf.slice(end + (end || !buf.startsWith('.\r\n') ? 5 : 3)); data = false; heard.push('<message>'); const s = o.says?.('.'); if (o.drop === '.') { out.close(); return; } tell(s ?? '250 taken\r\n'); continue; }
        const at = buf.indexOf('\r\n'); if (at < 0) return; const line = buf.slice(0, at); buf = buf.slice(at + 2); heard.push(line);
        if (o.drop && line.startsWith(o.drop)) { out.close(); return; }
        const own = o.says?.(line); if (own) { tell(own); continue; }
        if (line.startsWith('EHLO')) tell(`250-hello\r\n${o.starttls && !log.secured ? '250-STARTTLS\r\n' : ''}250-SIZE 1000000\r\n250-8BITMIME\r\n250 AUTH ${o.auth ?? 'PLAIN LOGIN'}\r\n`);
        else if (line === 'STARTTLS') { tell(`220 go\r\n${o.extra ?? ''}`); }
        else if (line.startsWith('AUTH LOGIN')) tell('334 VXNlcm5hbWU6\r\n'); else if (/^AUTH (PLAIN|XOAUTH2)/.test(line)) tell('235 in\r\n');
        else if (line === 'DATA') { data = true; tell('354 go on\r\n'); } else if (line === 'QUIT') tell('221 bye\r\n'); else if (/^(MAIL|RCPT)/.test(line)) tell('250 ok\r\n');
        else tell(heard.filter((h) => /^[A-Za-z0-9+/=]+$/.test(h) && h !== 'DATA').length === 1 ? '334 UGFzc3dvcmQ6\r\n' : '235 in\r\n');
      }
    } });
    return { readable, writable, close: async () => { log.closed++; }, ...(o.starttls && greet ? { secure: () => { log.secured = true; return open(false); } } : {}) };
  };
  return { log, wire: open(true) };
}
const login = { user: 'maya@home.example', password: 'pass word' }, raw = enc.encode('Subject: Hi\r\n\r\nHello\r\n');
const send = (w: Wire, o = {}) => smtpSend(w, { login, from: 'maya@home.example', to: ['tom@work.example'], raw, wait: 500, ...o });
const kind = (k: string, maybe = false) => (e: unknown) => e instanceof SmtpError && e.kind === k && e.maybe === maybe;

test('a message goes: hello, sign in, who it’s from and to, the message, goodbye', async () => {
  const s = server(), r = await send(s.wire, { to: ['tom@work.example', 'ada@school.example'] });
  assert.deepEqual(r, { refused: [] }); assert.equal(s.log.data, 'Subject: Hi\r\n\r\nHello\r\n');
  assert.deepEqual(s.log.heard, ['EHLO [127.0.0.1]', `AUTH PLAIN ${btoa('\0maya@home.example\0pass word')}`, 'MAIL FROM:<maya@home.example> SIZE=22 BODY=8BITMIME', 'RCPT TO:<tom@work.example>', 'RCPT TO:<ada@school.example>', 'DATA', '<message>', 'QUIT']); assert.equal(s.log.closed, 1);
});
test('a line that is only a full stop doesn’t end the message early, and bare line ends are mended', async () => {
  const s = server(); await send(s.wire, { raw: enc.encode('Subject: x\n\n.\n..two\r\n.end') });
  assert.equal(s.log.data, 'Subject: x\r\n\r\n..\r\n...two\r\n..end\r\n'); assert.equal(text(stuffed(enc.encode('a\rb'))), 'a\r\nb\r\n'); assert.equal(text(stuffed(enc.encode('a\r\n'))), 'a\r\n');
});
test('on 587 nothing private is said before TLS, and a server without it is refused', async () => {
  const s = server({ starttls: true }); await send(s.wire); assert.ok(s.log.secured); assert.deepEqual(s.log.heard.slice(0, 3), ['EHLO [127.0.0.1]', 'STARTTLS', 'EHLO [127.0.0.1]']);
  const no = server({ starttls: true, says: (l) => l.startsWith('EHLO') ? '250-hi\r\n250 AUTH PLAIN\r\n' : null }); await assert.rejects(send(no.wire), kind('refused')); assert.ok(!no.log.heard.some((l) => l.startsWith('AUTH')));
  const middle = server({ starttls: true, extra: '250 injected\r\n' }); await assert.rejects(send(middle.wire), kind('lost')); assert.ok(!middle.log.secured, 'words slipped in before TLS end it');
});
test('LOGIN where it’s all there is; a token by XOAUTH2, and one turned down', async () => {
  const s = server({ auth: 'LOGIN' }); await send(s.wire); assert.deepEqual(s.log.heard.slice(1, 4), ['AUTH LOGIN', btoa('maya@home.example'), btoa('pass word')]);
  const t = server({ auth: 'XOAUTH2' }); await send(t.wire, { login: { user: 'maya@home.example', token: 'tok' } }); assert.equal(t.log.heard[1], `AUTH XOAUTH2 ${btoa('user=maya@home.example\x01auth=Bearer tok\x01\x01')}`);
  const no = server({ says: (l) => l.startsWith('AUTH') ? '334 eyJzdGF0dXMiOiI0MDEifQ==\r\n' : l === '' ? '535 no\r\n' : null }); await assert.rejects(send(no.wire, { login: { user: 'maya@home.example', token: 'old' } }), kind('signed-out')); assert.equal(no.log.heard.at(-1), '');
});
test('what went wrong is a kind, and never the server’s words', async () => {
  await assert.rejects(send(server({ says: (l) => l.startsWith('AUTH') ? '535 5.7.8 maya@home.example bad\r\n' : null }).wire), (e: Error) => kind('signed-out')(e) && !/maya|bad/.test(e.message));
  await assert.rejects(send(server({ says: (l) => l.startsWith('AUTH') ? '454 busy\r\n' : null }).wire), kind('later'));
  await assert.rejects(send(server({ says: (l) => l.startsWith('MAIL') ? '452 full\r\n' : null }).wire), kind('later'));
  await assert.rejects(send(server({ says: (l) => l.startsWith('RCPT') ? '550 nobody\r\n' : null }).wire), kind('refused'));
  await assert.rejects(send(server({ says: (l) => l === '.' ? '554 spam\r\n' : null }).wire), kind('refused'));
  await assert.rejects(send(server({ drop: 'MAIL' }).wire), kind('lost')); await assert.rejects(send(server({ says: (l) => l.startsWith('EHLO') ? 'nonsense\r\n' : null }).wire), kind('lost'));
  await assert.rejects(send(server({ drop: '.' }).wire), kind('lost', true), 'gone after the last word: it may have been sent');
  const quiet: Wire = { readable: new ReadableStream(), writable: new WritableStream(), close: async () => {} }; await assert.rejects(send(quiet, { wait: 20 }), kind('lost'));
  await assert.rejects(send(server().wire, { raw: new Uint8Array(1000001) }), kind('refused'), 'bigger than it takes');
});
test('one address turned away doesn’t stop the others', async () => { const s = server({ says: (l) => l.includes('gone@') ? '550 no\r\n' : null }); assert.deepEqual(await send(s.wire, { to: ['gone@work.example', 'tom@work.example'] }), { refused: ['gone@work.example'] }); assert.ok(s.log.heard.includes('<message>')); });
test('an address can’t carry a command', async () => {
  for (const to of ['a@b.example>\r\nRCPT TO:<x@y.example', 'a b@c.example', '<a@b.example>', 'nobody', '']) { const s = server(); await assert.rejects(send(s.wire, { to: [to] }), kind('refused')); assert.equal(s.log.heard.length, 0); }
  await assert.rejects(send(server().wire, { to: [] }), kind('refused')); await assert.rejects(send(server().wire, { to: ['jörg@work.example'] }), kind('refused'), 'no SMTPUTF8 here');
});
test('the envelope comes from the message, and Bcc never goes out in it', () => {
  const m = 'From: "Maya, at home" <maya@home.example>\r\nTo: Tom <tom@work.example>,\r\n "a@trap.example" <ada@school.example>\r\nCc: tom@work.example\r\nBcc: Quiet\r\n <quiet@home.example>\r\nSubject: Caf\u00e9, bcc: no\r\n\r\nBcc: this line is text\r\n';
  const e = envelope(enc.encode(m)); assert.equal(e.from, 'maya@home.example'); assert.deepEqual(e.to, ['tom@work.example', 'ada@school.example', 'quiet@home.example']);
  assert.equal(text(e.raw), m.replace('Bcc: Quiet\r\n <quiet@home.example>\r\n', '')); assert.deepEqual(envelope(enc.encode('nonsense')).to, []);
});
