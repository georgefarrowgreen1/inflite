// Mail's choice of reader for incoming mail (email/src/reader.js, by MAIL_READER): "js" (read.js, postal-mime), "rust"
// (read-rs.js, mail-parser in Wasm) or "shadow", the default: the Rust reader first, then read.js within its bounds
// (whose Read is kept, and compared), the Rust reader's Read past them or where read.js throws, read.js where the Rust
// reader fails. And the line shadow logs: field names, counts and times, nothing of the message.
// Needs the Wasm build in email/rs/mail-read/pkg/ (email/rs/mail-read/build.sh).
process.env.TZ = 'UTC';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

const crashes = resolve(__dirname, '../email/rs/mail-read/fuzz/crashes');
const corpusDir = resolve(__dirname, '../email/rs/mail-read/corpus');
const OPTS = { envelopeFrom: 'envelope@sender.example', id: 'MSGID', domain: 'inflite.ai', now: Date.UTC(2026, 11, 20) };
const enc = (lines) => new TextEncoder().encode(lines.join('\r\n'));
let reader, js, rs;

before(async () => {
  reader = await import('../email/src/reader.js');
  js = await import('../email/src/read.js');
  rs = await import('../email/src/read-rs.js');
  await rs.readMessage(new Uint8Array(0), OPTS).catch(() => {}); // (the Wasm started, so timings are the reading's)
});

// Reads in shadow, returning the Read and the one line logged
async function shadow(raw, opts = OPTS, deps = {}) {
  const lines = [];
  let read, error;
  try {
    read = await reader.readIncoming(raw, opts, undefined, { log: (l) => lines.push(l), ...deps });
  } catch (err) {
    error = err;
  }
  assert.equal(lines.length, 1, 'one line logged per message');
  return { read, error, line: lines[0], log: JSON.parse(lines[0]) };
}

test('MAIL_READER: js, rust, and shadow when unset or anything else', () => {
  assert.equal(reader.readerMode('js'), 'js');
  assert.equal(reader.readerMode(' JS '), 'js');
  assert.equal(reader.readerMode('rust'), 'rust');
  assert.equal(reader.readerMode('Rust'), 'rust');
  assert.equal(reader.readerMode(undefined), 'shadow');
  assert.equal(reader.readerMode(''), 'shadow');
  assert.equal(reader.readerMode('shadow'), 'shadow');
  assert.equal(reader.readerMode('postal-mime'), 'shadow');
});

test('"js" reads exactly as read.js does, logging nothing', async () => {
  for (const name of ['postal-mime/mimetorture.eml', 'generated/forward-rfc822-attachment.eml', 'mail-parser/eml/legacy/016.eml']) {
    const raw = readFileSync(resolve(corpusDir, name));
    const logged = [];
    const got = await reader.readIncoming(raw, OPTS, 'js', { log: (l) => logged.push(l), load: () => assert.fail('no Rust in js mode') });
    assert.deepEqual(got, await js.readMessage(raw, OPTS), name);
    assert.deepEqual(logged, []);
  }
});

test('"rust" reads as read-rs.js does, and with read.js where the Rust reader fails', async () => {
  const raw = readFileSync(resolve(corpusDir, 'generated/forward-rfc822-attachment.eml'));
  const rustly = async (r, deps = {}) => {
    const lines = [];
    const read = await reader.readIncoming(r, OPTS, 'rust', { log: (l) => lines.push(l), ...deps });
    assert.equal(lines.length, 1, 'one line logged per message');
    return { read, log: JSON.parse(lines[0]), line: lines[0] };
  };
  const ok = await rustly(raw);
  assert.deepEqual(ok.read, await rs.readMessage(raw, OPTS));
  assert.equal(ok.log.mailReader, 'rust');
  assert.equal(ok.log.path, 'rust');
  assert.equal(typeof ok.log.shape.lines, 'number');
  assert.equal(ok.log.rustFailed, undefined);
  const want = await js.readMessage(raw, OPTS);
  const trap = { readMessageShaped: () => { throw new WebAssembly.RuntimeError('unreachable'); } };
  for (const [failed, deps] of [
    ['load', { load: () => Promise.reject(new Error('no wasm')) }],
    ['load', { load: () => { throw new Error('no import'); } }],
    ['trap', { load: async () => trap }],
    ['error', { load: async () => ({ readMessageShaped: async () => { throw new Error('ann@example.com'); } }) }],
  ]) {
    const r = await rustly(raw, deps);
    assert.deepEqual(r.read, want, failed);
    assert.equal(r.log.path, 'js-fallback');
    assert.equal(r.log.rustFailed, failed);
    assert.doesNotMatch(r.line, /ann@example\.com/, "the error's message isn't logged");
  }
  // (a message neither can read: read.js's error, the couldn't-read path, as before)
  const over = readFileSync(resolve(corpusDir, 'generated/headers-64k-plus-one.eml'));
  await assert.rejects(rustly(over), (e) => e.code === 'EMAXHEADERSIZE');
  // (and the line has nothing of the message)
  const marked = enc(['From: "Wilhelmina Quokkafeather" <quokka.zanzibar@example.org>', 'Subject: Zanzibar-Quokka-7731',
    'Message-ID: <quokka-7731@mx.example.org>', '', 'Quokka body text 7731', '']);
  const m = await rustly(marked);
  assert.deepEqual(Object.keys(m.log), ['mailReader', 'path', 'ms', 'shape']);
  for (const mark of ['Quokka', 'quokka', 'Zanzibar', 'MSGID', 'envelope@sender.example']) assert.ok(!m.line.includes(mark), mark);
});

test('shadow, within bounds: read.js\'s Read kept unchanged, compared field by field', async () => {
  for (const name of ['postal-mime/mimetorture.eml', 'mail-parser/eml/regressions/readme-example.eml', 'generated/subject-whitespace.eml']) {
    const raw = readFileSync(resolve(corpusDir, name));
    const { read, log } = await shadow(raw);
    assert.deepEqual(read, await js.readMessage(raw, OPTS), name);
    assert.equal(log.path, 'js');
    assert.equal(typeof log.ms.js, 'number');
    assert.equal(typeof log.ms.rust, 'number');
    assert.ok(log.shape.lines > 0 && log.shape.parts > 0);
  }
  // (where they're the same, no field named; where not, the fields: here the subject, header-whitespace in
  // corpus/disagreements.json)
  assert.deepEqual((await shadow(readFileSync(resolve(corpusDir, 'postal-mime/mimetorture.eml')))).log.differs, []);
  assert.deepEqual((await shadow(readFileSync(resolve(corpusDir, 'generated/subject-whitespace.eml')))).log.differs, ['subject']);
});

test('shadow keeps every corpus message on read.js', async () => {
  const { corpus } = await import('../email/rs/mail-read/tools/compare.mjs');
  const paths = {};
  for (const { name, raw } of corpus()) {
    const { log } = await shadow(raw);
    (paths[log.path] ||= []).push(name);
  }
  assert.deepEqual(paths['rust-guard'] ?? [], [], 'none past the bounds');
  assert.ok(paths.js.length >= 386, `read by read.js: ${paths.js.length}`);
  // (and the four both readers stop at the header size limit: read.js's throw, as before)
  assert.deepEqual((paths['js-only'] ?? []).sort(), ['generated/headers-64k-plus-one.eml', 'generated/headers-exactly-64k.eml',
    'generated/part-headers-over-64k.eml', 'generated/to-huge-over-limit.eml']);
});

test('shadow, past the bounds: the saved slow inputs are read by the Rust reader alone, quickly', async () => {
  for (const f of ['js-hang-seed1-13310.eml', 'js-hang-seed1-12.eml']) {
    const raw = readFileSync(resolve(crashes, f));
    const t = performance.now();
    const { read, log } = await shadow(raw);
    const ms = performance.now() - t;
    assert.equal(log.path, 'rust-guard', f);
    assert.equal(log.ms.js, null, 'read.js not asked');
    assert.ok(reader.pastBounds(log.shape));
    assert.ok(ms < 1000, `${f} read in ${ms.toFixed(0)} ms`);
    assert.deepEqual(read, await rs.readMessage(raw, OPTS));
  }
  // (the bounds: a message past any of them)
  assert.equal(reader.pastBounds({ bytes: 1000, lines: 100, parts: 1 }), false);
  assert.equal(reader.pastBounds({ bytes: reader.BOUNDS.bytes + 1, lines: 100, parts: 1 }), true);
  assert.equal(reader.pastBounds({ bytes: 1000, lines: reader.BOUNDS.lines + 1, parts: 1 }), true);
  assert.equal(reader.pastBounds({ bytes: 1000, lines: 100, parts: reader.BOUNDS.parts + 1 }), true);
  // (a message forwarded inline ten deep counts its lines for each reading: 13310 is 37 KB, 400,000 lines read)
  const { shape } = await rs.readMessageShaped(readFileSync(resolve(crashes, 'js-hang-seed1-13310.eml')), OPTS);
  assert.equal(shape.depth, 10);
  assert.ok(shape.lines > 300000);
});

test('shadow, where read.js throws: the Rust reader\'s Read', async () => {
  // (postal-mime 4 counts a header line it then finds isn't one, twice here: past its 64 KB of headers; the Rust reader
  // reads the message. fuzz/crashes/README)
  const raw = readFileSync(resolve(crashes, 'pm4-throw-seed1-28355.eml'));
  await assert.rejects(js.readMessage(raw, OPTS), { code: 'EMAXHEADERSIZE' });
  const { read, error, log } = await shadow(raw);
  assert.equal(error, undefined);
  assert.equal(log.path, 'rust-fallback');
  assert.deepEqual(read, await rs.readMessage(raw, OPTS));
  // (the two postal-mime 2 threw on read with postal-mime 4: the same Read from both readers)
  for (const f of ['js-throw-seed1-905.eml', 'js-throw-seed1-2256.eml']) {
    const r = await shadow(readFileSync(resolve(crashes, f)));
    assert.equal(r.log.path, 'js', f);
  }
});

test('shadow, where the Rust reader fails: read.js, as before', async () => {
  const raw = readFileSync(resolve(corpusDir, 'postal-mime/mimetorture.eml'));
  const want = await js.readMessage(raw, OPTS);
  const trap = { readMessageShaped: () => { throw new WebAssembly.RuntimeError('unreachable'); } };
  const cases = [
    ['load', { load: () => Promise.reject(new Error('no wasm')) }],
    ['load', { load: () => { throw new Error('no import'); } }],
    ['trap', { load: async () => trap }],
    ['error', { load: async () => ({ readMessageShaped: async () => { throw new Error('bad'); } }) }],
  ];
  for (const [failed, deps] of cases) {
    const { read, log } = await shadow(raw, OPTS, deps);
    assert.deepEqual(read, want);
    assert.equal(log.path, 'js-only');
    assert.equal(log.rustFailed, failed);
    assert.equal(log.shape, null);
  }
  // (and where read.js throws too, its error, as before: the couldn't-read path)
  const over = readFileSync(resolve(corpusDir, 'generated/headers-64k-plus-one.eml'));
  const { error, log } = await shadow(over);
  assert.equal(error?.code, 'EMAXHEADERSIZE');
  assert.equal(log.path, 'js-only');
});

test('the line shadow logs carries field names, counts and times, nothing of the message', async () => {
  const marks = ['Zanzibar-Quokka-7731', 'quokka.zanzibar@example.org', 'Wilhelmina Quokkafeather', 'quokka-receipt-7731.pdf',
    'quokka-7731@mx.example.org', 'Quokka body text 7731', 'MSGID', 'envelope@sender.example'];
  const raw = enc(['From: "Wilhelmina Quokkafeather" <quokka.zanzibar@example.org>', 'To: someone@example.net',
    'Subject: Zanzibar-Quokka-7731  (spaced)', 'Message-ID: <quokka-7731@mx.example.org>', 'Date: Tue, 1 Dec 2026 10:00:00 +0000',
    'MIME-Version: 1.0', 'Content-Type: multipart/mixed; boundary="b"', '', '--b', 'Content-Type: text/plain', '',
    'Quokka body text 7731', '--b', 'Content-Type: application/pdf; name="quokka-receipt-7731.pdf"',
    'Content-Transfer-Encoding: base64', '', 'JVBERi0=', '--b--', '']);
  const lines = [];
  for (const deps of [{}, { load: () => Promise.reject(new Error('quokka.zanzibar@example.org')) }]) {
    const { line, log } = await shadow(raw, OPTS, deps);
    lines.push(line);
    assert.deepEqual(Object.keys(log).filter((k) => k !== 'rustFailed'), ['mailReader', 'path', 'differs', 'ms', 'shape']);
    assert.equal(log.mailReader, 'shadow');
    for (const d of log.differs) assert.match(d, /^[a-zA-Z]+(\.[a-zA-Z]+)?$/);
  }
  const shadowed = (await shadow(raw)).log;
  assert.deepEqual(shadowed.differs, ['subject'], 'the subject differs (its spaces), and only its name is logged');
  // (a message past the bounds, and one read.js throws on, log the same kind of line)
  lines.push((await shadow(readFileSync(resolve(crashes, 'js-hang-seed1-13310.eml')))).line);
  for (const line of lines) {
    for (const m of marks) assert.ok(!line.includes(m), `"${m}" not in ${line}`);
    assert.ok(!/quokka|zanzibar|7731/i.test(line), line);
    assert.ok(!/@/.test(line), line);
  }
});

test('a big message is read past the bounds, and the reader after it (a new instance) reads the next as before', async () => {
  const body = Buffer.alloc(4.5 * 1024 * 1024, 7).toString('base64').replace(/.{76}/g, '$&\r\n');
  const big = enc(['From: a@example.com', 'Subject: big', 'MIME-Version: 1.0', 'Content-Type: multipart/mixed; boundary="X"', '',
    '--X', 'Content-Type: text/plain', '', 'hello', '--X', 'Content-Type: application/octet-stream',
    'Content-Transfer-Encoding: base64', 'Content-Disposition: attachment; filename="a.bin"', '', body, '--X--', '']);
  const first = await shadow(big);
  assert.equal(first.log.path, 'rust-guard');
  assert.equal(first.read.attachments[0].size, 4.5 * 1024 * 1024);
  const kept = Buffer.from(first.read.attachments[0].content);
  const small = enc(['From: Ann <ann@example.com>', 'To: bo@example.com', 'Subject: after', '', 'just text', '']);
  const next = await shadow(small);
  assert.equal(next.log.path, 'js');
  assert.deepEqual(next.log.differs, []);
  assert.equal(Buffer.compare(kept, Buffer.from(first.read.attachments[0].content)), 0, "the first message's attachment is its own copy");
});
