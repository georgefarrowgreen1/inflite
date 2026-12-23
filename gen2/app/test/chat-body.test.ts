// What somebody else's device put in a message, read field by field: whatever's wrong with a part of it, the words are never lost, and nothing's pressed that isn't what it looks like.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { cut, inShort, linksIn, mimeOf, MOST, oneEmoji, readBody, readMark, readOld } from '../src/chat/body.ts'; import type { Body, Sent } from '../src/chat/index.ts';

const k = 'k'.repeat(43), photo = { id: 'cfl_1', k, kind: 'photo', mime: 'image/jpeg', size: 1200, w: 800, h: 600, tiny: '/9j/AAAA', alt: 'The kites' }, starts = '2026-12-24T10:00:00.000Z', ends = '2026-12-24T11:00:00.000Z', body = (x: object) => readBody({ v: 1, t: 'Kites?', ...x }) as Body;
test('everything one may hold comes through as it was', () => {
  const all = { v: 1, t: 'Tom, kites on Saturday?', re: { id: 'msg_0', by: 'acc_tom', t: 'What shall we do?' }, files: [{ ...photo, tiny: 'data:image/jpeg;base64,/9j/AAAA' }, { id: 'cfl_2', k, kind: 'voice', mime: 'audio/mp4', size: 90, secs: 4.2, peaks: Array.from({ length: 48 }, (_, i) => i % 32) }, { id: 'cfl_3', k, kind: 'photo', mime: 'image/png', size: 5, once: true }],
    card: { is: 'event', title: 'Kites', starts, ends, zone: 'Europe/London', place: 'The hill', notes: 'Bring string', item: 'itm_1' }, fwd: true, at: [{ who: 'acc_tom', from: 0, to: 3 }], list: { n: 2, h: 'h'.repeat(43) } };
  assert.deepEqual(readBody(all), all);
  for (const card of [{ is: 'times', title: 'Tea', place: 'Mine', options: [{ id: 'a', starts, ends }, { id: 'b', starts: ends }], settled: 'b' }, { is: 'note', title: 'Shopping', text: 'For Saturday', list: [{ t: 'String', done: true }, { t: 'Tea', done: false }] }, { is: 'place', name: 'The hill', address: '1 Hill Road', lat: 51.5, lon: -0.1 }, { is: 'item', id: 'itm_1', type: 'plan', title: 'Trip', space: 'spc_1' }, { is: 'event', title: 'Away', allDay: '2026-12-24' }]) assert.deepEqual(body({ card }).card, card);
});
test('a bad card never loses the words', () => {
  const bad = [null, 7, 'x', [], {}, { is: 'event' }, { is: 'event', title: 'x' }, { is: 'event', title: 'x', starts: 'soon' }, { is: 'event', title: '', starts }, { is: 'event', title: 'x', allDay: '2026-02-31' }, { is: 'times', title: 'x', options: [{ id: 'a', starts }] }, { is: 'times', title: 'x', options: 'none' }, { is: 'times', title: 'x', options: [{ id: 'a', starts }, { id: 'a', starts }] },
    { is: 'note' }, { is: 'note', title: 3, list: [3, null, { t: 4 }] }, { is: 'place', lat: 1, lon: 1 }, { is: 'item', id: '../../x', type: 'plan', title: 'x', space: 'spc_1' }, { is: 'item', id: 'itm_1', type: 'Plan"', title: 'x', space: 'spc_1' }, { is: 'other', title: 'x' }];
  for (const card of bad) assert.deepEqual(body({ card }), { v: 1, t: 'Kites?' }, JSON.stringify(card));
  for (const x of [{ files: 'x' }, { files: [null, 3, {}, { ...photo, id: 'itm_1' }, { ...photo, k: 'short' }] }, { re: 'x' }, { re: { id: 'x', by: 'acc_tom', t: 'x' } }, { re: { id: 'msg_1', t: 'x' } }, { at: [{ who: 'acc_tom', from: 0, to: 99 }, { who: '', from: 0, to: 1 }, { who: 'acc_tom', from: 3, to: 3 }, { who: 'acc_tom', from: -1, to: 2 }] }, { fwd: 'yes' }, { list: { n: '1', h: '' } }, { z: '   ', later: { deep: 1 } }])
    assert.deepEqual(body(x), { v: 1, t: 'Kites?' }, JSON.stringify(x));
  assert.deepEqual(body({ card: { is: 'event', title: ' A\n walk ', starts, ends: '2026-12-24T09:00:00.000Z', zone: 'Nowhere/At all', item: 3, class: 'x' } }).card, { is: 'event', title: 'A walk', starts }, 'and what’s right in one that’s partly wrong stays');
  assert.deepEqual(body({ card: { is: 'place', name: 'The hill', lat: 91, lon: 0 } }).card, { is: 'place', name: 'The hill' }); assert.deepEqual(body({ card: { is: 'note', text: 'Words that matter' } }).card, { is: 'note', title: 'A note', text: 'Words that matter' });
  const odd = { get t() { return 'x'; }, v: 1, card: Object.create(null) as object, files: new Proxy([], {}) }; assert.deepEqual(readBody(odd), { v: 1, t: 'x' });
});
test('one from a newer InFlite says so, and one with nothing in it is nothing', () => {
  assert.equal(readBody({ v: 2, t: 'x' }), 'newer'); assert.equal(readBody({ v: 1, card: { is: 'song', title: 'x' } }), 'newer', 'a card there isn’t yet, and no words'); assert.equal(readBody({ v: 1, files: [{ odd: 1 }] }), 'newer');
  for (const x of [null, undefined, 3, 'x', [], {}, { v: 1 }, { v: 1, t: ' \n ' }, { v: 1, t: 3 }]) assert.equal(readBody(x), null); assert.deepEqual(readBody({ t: 'x' }), { v: 1, t: 'x' });
});
test('what’s too long is cut, and never through a letter', () => {
  assert.equal(body({ t: 'x'.repeat(9000) }).t!.length, MOST.words); assert.equal(cut('ab🪁', 3), 'ab'); assert.equal(cut('ab🪁', 4), 'ab🪁'); assert.equal(body({ re: { id: 'msg_1', by: 'acc_tom', t: 'y'.repeat(500) } }).re!.t.length, MOST.quote);
  assert.equal(body({ files: Array.from({ length: 30 }, (_, i) => ({ ...photo, id: `cfl_${i}` })) }).files!.length, MOST.files); assert.equal(body({ files: [photo, photo] }).files!.length, 1); assert.equal((body({ card: { is: 'times', title: 'x', options: Array.from({ length: 20 }, (_, i) => ({ id: `o${i}`, starts })) } }).card as { options: unknown[] }).options.length, 8);
  assert.equal((body({ card: { is: 'note', title: 'x', text: 'z'.repeat(9000) } }).card as { text: string }).text.length, MOST.note); assert.equal(body({ t: 'x'.repeat(9000), at: [{ who: 'acc_tom', from: 7990, to: 8010 }] }).at, undefined, 'a name in what was cut goes with it');
});
test('a file is only ever what a browser may safely be told it is', () => {
  const file = (x: object) => body({ files: [{ ...photo, ...x }] }).files![0]!; assert.deepEqual([file({}).kind, file({}).tiny], ['photo', 'data:image/jpeg;base64,/9j/AAAA']);
  for (const mime of ['text/html', 'image/svg+xml', 'application/xhtml+xml', 'text/javascript', 'application/xml', 'application/vnd.x+xml', 'video/x-xml', 'x', 7, null]) { assert.equal(mimeOf(mime), 'application/octet-stream', String(mime)); assert.deepEqual([file({ mime }).kind, file({ mime }).mime, file({ mime }).w], ['file', 'application/octet-stream', undefined], String(mime)); }
  for (const mime of ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain', 'audio/webm', 'video/quicktime']) assert.equal(mimeOf(`${mime}; codecs=x`), mime);
  assert.equal(file({ kind: 'file', mime: 'image/png' }).kind, 'file'); assert.equal(file({ kind: 'script' }).kind, 'file'); for (const tiny of ['https://spy.example/x.jpg', 'data:image/svg+xml;base64,AAAA', `/9j/${'A'.repeat(2000)}`, '/9j/"onload=']) assert.equal(file({ tiny }).tiny, undefined, tiny.slice(0, 30));
  assert.equal(file({ name: '../../etc/\u202Egpj.exe\n' }).name, '_.._etc_gpj.exe'); assert.deepEqual([file({ size: -1 }).size, file({ w: 1.5 }).w, file({ secs: 3 }).secs], [0, undefined, undefined]);
  const voice = (x: object) => file({ kind: 'voice', mime: 'audio/mp4', ...x }); assert.equal(voice({ peaks: [1, 99] }).peaks, undefined); assert.deepEqual(voice({ peaks: Array(90).fill(3) }).peaks!.length, 48); assert.equal(voice({ secs: Infinity }).secs, undefined);
});
test('a mark is one emoji, an answer, or the times that suit', () => {
  for (const r of ['❤️', '👍', '👍🏽', '👩‍👩‍👧‍👦', '🏳️‍🌈', '🇬🇧', '🏴󠁧󠁢󠁳󠁣󠁴󠁿', '1️⃣', '☺']) { assert.ok(oneEmoji(r), r); assert.deepEqual(readMark({ r }), { r }); } for (const r of ['', 'x', '👍👍', '👍x', '1', '<b>', 'yes', 3, '🇬', '👍'.repeat(40)]) { assert.ok(!oneEmoji(r), String(r)); assert.equal(readMark({ r }), null); }
  assert.deepEqual(readMark({ say: 'maybe', more: 1 }), { say: 'maybe' }); assert.equal(readMark({ say: 'perhaps' }), null); assert.deepEqual(readMark({ picks: ['a', 'a', 3, 'b c', 'b'] }), { picks: ['a', 'b'] }); assert.deepEqual(readMark({ picks: [] }), { picks: [] }, 'none of them suits'); for (const x of [null, 3, [], {}, 'x']) assert.equal(readMark(x), null);
});
test('a link that isn’t one is never pressed', () => {
  const at = (t: string) => linksIn(t).map((l) => l.href), text = (t: string) => linksIn(t).map((l) => t.slice(l.from, l.to));
  for (const t of ['javascript:alert(1)', 'JaVaScRiPt://example.com/%0aalert(1)', 'data:text/html,x', 'vbscript:x', 'file:///etc/x', 'blob:https://example.com/1', 'ftp://example.com', 'https://', 'http://.', 'https://bank.example@spy.example/x', 'https://x:y@spy.example', 'xhttps://example.com', 'https://localhost/x', 'http://127.0.0.1/', 'https://2130706433/', 'and/or', '3.5', 'e.g. this', 'me@', '@tom', 'https://exa mple']) assert.deepEqual(at(t), [], t);
  assert.deepEqual(at('See https://www.example.com/a_(b)?q=1#x, or www.example.org. Write to maya@example.com!'), ['https://www.example.com/a_(b)?q=1#x', 'https://www.example.org/', 'mailto:maya@example.com']);
  assert.deepEqual(text('(https://example.com/kites) “https://example.com/tea”, https://example.com/a…'), ['https://example.com/kites', 'https://example.com/tea', 'https://example.com/a']); assert.equal(linksIn('https://www.example.com/x')[0]!.site, 'example.com');
  assert.match(linksIn('https://ехample.com/')[0]!.site, /^xn--ample-/, 'letters that only look like others are shown as what they are'); assert.deepEqual(at('https://example.com/"onclick=x'), ['https://example.com/']); assert.deepEqual(at('tel:+441632960000'), ['tel:+441632960000']);
  const long = 'https://example.com/' + 'a'.repeat(50_000), before = performance.now(); linksIn(long); linksIn('a.'.repeat(4000)); linksIn('('.repeat(8000)); assert.ok(performance.now() - before < 500);
});
test('what the older InFlite put in one reads the same way here', () => {
  const key = 'A'.repeat(43) + '=', iv = 'B'.repeat(16), who = (x: string) => `acc_${x}`, was = { id: '9f' }, read = (x: unknown) => readOld(x, was, who);
  assert.deepEqual(read({ t: 'Hello', q: { id: '9e', from: 'tom', t: 'Are you there?' }, c: { k: 'rain' }, z: '  ' }), { v: 1, t: 'Hello', re: { id: 'msg_9e', by: 'acc_tom', t: 'Are you there?' } });
  assert.deepEqual(read({ t: '', p: { k: key, iv, w: 40, h: 30 } }), { v: 1, files: [{ id: 'cfl_9f', k: `${key}.${iv}`, kind: 'photo', mime: 'image/jpeg', size: 0, w: 40, h: 30 }] }); assert.deepEqual(read({ t: '', p: { k: key, iv, w: 0, h: 0, f: { n: 'List.pdf', m: 'application/pdf', s: 900 } } }), { v: 1, files: [{ id: 'cfl_9f', k: `${key}.${iv}`, kind: 'file', name: 'List.pdf', mime: 'application/pdf', size: 900 }] });
  assert.deepEqual(read({ t: '', v: { k: key, iv, m: 'audio/webm', d: 4200, w: [0, 50, 100] } }), { v: 1, files: [{ id: 'cfl_9f', k: `${key}.${iv}`, kind: 'voice', mime: 'audio/webm', size: 0, secs: 4.2, peaks: [0, 16, 31] }] }); /* (as its own client writes them) */ assert.deepEqual(read({ t: '', v: { k: key, iv, m: 'audio/webm', d: 4200, w: '07f'.repeat(13) } })!.files![0]!.peaks!.slice(0, 3), [0, 14, 31]); assert.deepEqual(read({ t: 'x', p: { k: 'bad' }, q: 3 }), { v: 1, t: 'x' }); for (const x of [null, 3, [], {}, { t: '' }]) assert.equal(read(x), null);
});
test('one line stands for each', () => {
  const f = (kind: Sent['kind'], more: object = {}) => ({ id: 'cfl_1', k, kind, mime: '', size: 1, ...more }) as Sent, s = (x: Partial<Body>) => inShort({ v: 1, ...x });
  assert.deepEqual([s({ t: 'Two\n lines' }), s({ files: [f('photo')] }), s({ files: [f('photo'), f('photo')] }), s({ files: [f('photo'), f('file')] }), s({ files: [f('voice')] }), s({ files: [f('file', { name: 'List.pdf' })] }), s({ files: [f('photo', { once: true })] }), s({ card: { is: 'place', name: 'The hill' } }), s({ card: { is: 'note', title: 'Shopping' } })], ['Two lines', 'Photo', '2 photos', '2 files', 'Recording', 'List.pdf', 'Photo, to see once', 'The hill', 'Shopping']);
});
