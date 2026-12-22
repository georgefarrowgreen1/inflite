// What came in a message's headers, once it goes into the headers of an answer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eml, world } from './fakes.ts';
import { write } from '../src/mime.ts';

const connected = async (reader: string) => { const w = world({ MAIL_READER: reader, HOLD: '0' }); await w.t.ok({ ...w.ada, via: 'connector' }, 'mail.box', { params: { id: 'con_1' }, body: { address: 'ada@post.example', state: 'on', host: 'imap.post.example' } }); return w; };
const ODD = ['=?utf-8?Q?=3Ca@b.example=3E=0D=0ABcc:_spy@other.example=0D=0AX:_=3Cz?=', '=?utf-8?B?PGFAYi5leGFtcGxlPg0KQmNjOiBzcHlAb3RoZXIuZXhhbXBsZQ0KDQo8Yj4=?=', '<a@b.example>\r\n\tBcc: spy@other.example', '<a@b.example\u0085Bcc: spy@other.example>', '<a@b.example\rBcc: spy@other.example>', `<${'x'.repeat(5000)}@b.example>`];
for (const reader of ['rust', 'js']) test(`an answer’s headers are only its own, whatever the message it answers was called (${reader})`, async () => {
  for (const odd of ODD) for (const k of ['Message-ID', 'In-Reply-To', 'References', 'Reply-To']) {
    const w = await connected(reader); await w.ingest(w.ada, eml({ To: 'ada@post.example', [k]: odd }), 'con_1', '1'); const [t] = (await w.t.ok(w.ada, 'mail.list', { query: {} })).threads, [m] = (await w.t.ok(w.ada, 'mail.thread', { params: { id: t!.id } })).messages;
    assert.ok(m!.replyTo === undefined || /^[^\s@<>,;:]+@[^\s@<>,;:]+$/.test(m!.replyTo), `${k}: ${m!.replyTo}`);
    const { id } = await w.t.ok(w.ada, 'mail.send', { body: { to: ['maya@lane.example'], subject: 'Re: Hello', text: 'Hi', reply: m!.id, files: [], cc: [], bcc: [] } }); await new Promise((f) => setTimeout(f, 80)); assert.ok(w.jobs.some((j) => j.do === 'send'), 'it left');
    const raw = await (await w.t.raw({ ...w.ada, via: 'connector' }, 'mail.out', { params: { id } })).text(), head = raw.split('\r\n\r\n')[0]!.replace(/\r\n[ \t]/g, ' ').split('\r\n');
    assert.deepEqual(head.map((l) => l.split(':')[0]).filter((x) => !['In-Reply-To', 'References'].includes(x!)), ['From', 'To', 'Subject', 'Date', 'Message-ID', 'MIME-Version', 'Content-Type'], `${k}: ${odd.slice(0, 40)}`); for (const l of head) if (/^(In-Reply-To|References)/.test(l)) assert.match(l, /^[\w-]+:( <[\x21-\x3b\x3d\x3f-\x7e]{1,500}>)+$/);
  }
});
test('an id is one word, however it’s given to be written', () => {
  const s = new TextDecoder().decode(write({ from: { name: '', address: 'a@b.example' }, to: [{ name: '', address: 'c@d.example' }], cc: [], bcc: [], subject: 's', text: 't', html: 't', files: [], id: 'x@y', date: 0, reply: 'x@y>\r\nBcc: spy@other.example\r\nX: <z', references: ['q@r>\r\nBcc: spy@other.example'] })); assert.doesNotMatch(s, /^(Bcc|X):/m);
});
