// Differential test: InFlite Mail's two readers of incoming mail, email/src/read.js (postal-mime, the default) and
// email/src/read-rs.js (mail-parser compiled to Wasm, used when MAIL_READER = "rust"), read every message in
// email/rs/mail-read/corpus/ and are compared field by field. Where they differ is recorded by cause, with which is right
// per the RFCs, in corpus/disagreements.json; a new disagreement (or one that stops happening) fails here until it is
// recorded (cd email/rs/mail-read && TZ=UTC node tools/diff-report.mjs --write, then sort it into a cause by hand).
// Needs the Wasm build in email/rs/mail-read/pkg/ (email/rs/mail-read/build.sh).
process.env.TZ = 'UTC'; // as workerd: V8 reads zoneless dates in local time
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

const recorded = JSON.parse(readFileSync(resolve(__dirname, '../email/rs/mail-read/corpus/disagreements.json'), 'utf8'));
const compare = () => import('../email/rs/mail-read/tools/compare.mjs');
let surveyed;
const survey = () => (surveyed ||= compare().then((c) => c.survey()));

test('the two mail readers disagree over the corpus only in the recorded ways', async () => {
  const s = await survey();
  const owner = new Map();
  for (const [cause, c] of Object.entries(recorded.causes)) {
    assert.ok(['rust', 'js', 'neither'].includes(c.right), `${cause}: who's right is recorded`);
    assert.ok(c.why, `${cause}: why is recorded`);
    for (const e of c.entries) {
      assert.ok(!owner.has(e), `${e} is under one cause (${owner.get(e)} and ${cause})`);
      owner.set(e, cause);
    }
  }
  const actual = Object.keys(s.pairs).sort();
  const unexplained = actual.filter((k) => !owner.has(k));
  const gone = [...owner.keys()].filter((k) => !(k in s.pairs)).sort();
  assert.deepEqual(unexplained, [], 'new disagreements: record them (tools/diff-report.mjs --write) and give each a cause');
  assert.deepEqual(gone, [], 'recorded disagreements that no longer happen: rerun tools/diff-report.mjs --write');
  assert.equal(s.total, recorded.total, 'corpus size');
  assert.equal(s.identical, recorded.identical, 'messages read identically');
  assert.ok(s.total >= 390, 'the whole corpus was read');
});

test('neither reader is the only one to fail on a message, except where recorded', async () => {
  const s = await survey();
  assert.deepEqual(s.classes['throws-rust-only'] ?? [], []);
  assert.deepEqual(s.classes['throws-js-only'] ?? [], ['generated/forward-rfc822-bad-date.eml']);
  assert.deepEqual(s.classes.shape ?? [], [], 'both readers return the same fields');
});

test('a plain message reads the same through both readers, attachments as bytes', async () => {
  const { readBoth, OPTS } = await compare();
  const raw = new TextEncoder().encode([
    'From: "Ada Lovelace" <ada@example.com>', 'To: Bob <bob@example.org>, carol@example.net', 'Subject: =?utf-8?q?Caf=C3=A9?= plans',
    'Message-ID: <m1@example.com>', 'Date: Tue, 1 Dec 2026 10:00:00 +0000', 'MIME-Version: 1.0',
    'Content-Type: multipart/mixed; boundary="b"', '', '--b', 'Content-Type: text/plain; charset=utf-8', '',
    'See you at 10.', '--b', 'Content-Type: application/octet-stream; name="x.bin"', 'Content-Transfer-Encoding: base64', '',
    'AAEC/w==', '--b--', ''].join('\r\n'));
  const { js, rs } = await readBoth(raw);
  assert.deepEqual(rs, js);
  assert.equal(rs.subject, 'Café plans');
  assert.deepEqual([...rs.attachments[0].content], [0, 1, 2, 255]);
  assert.equal(rs.date, Date.UTC(2026, 11, 1, 10));
  assert.ok(OPTS.now > rs.date);
});
