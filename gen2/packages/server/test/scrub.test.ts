// What a report keeps: the first generation's own cases, with the same words in and the same codes out. (Its parts of
// InFlite were apps, and are services and screens here, so two of the letters have another name.)
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { LETTER, fnv, issueCode, sameness, scrub } from '../src/scrub.ts';

const READ = 'TypeError: Cannot read properties of undefined (reading ';
test('one thing going wrong has one code, however often it’s seen', () => {
  const a = issueCode('chat', 'crash', `${READ}'x') at 12`, '/pigeon/app.js:120'); assert.match(a, /^IF-C-[0-9A-HJKMNP-TV-Z]{5}$/);
  assert.equal(issueCode('chat', 'crash', `${READ}'y') at 99`, '/pigeon/app.js:121'), a, 'numbers, quoted words and the line aside');
  assert.notEqual(issueCode('chat', 'crash', 'TypeError: x is not a function', '/pigeon/app.js:120'), a);
  assert.notEqual(issueCode('weather', 'crash', `${READ}'x')`, '/pigeon/app.js:120').slice(3, 4), 'C');
  assert.equal(sameness('Failed 404 for https://x.test/a?b=1 id 0123456789abcdef'), 'failed # for <url> id #');
});
test('the codes are the first generation’s', () => {
  for (const [part, kind, words, where, code] of [
    ['chat', 'crash', `${READ}'x') at 12`, '/pigeon/app.js:120', 'IF-C-G4EX6'], ['chat', 'crash', 'TypeError: x is not a function', '/pigeon/app.js:120', 'IF-C-A5TX4'], ['weather', 'crash', 'RangeError: bad', '/weather/app.js:5', 'IF-W-T5449'],
    ['ride', 'crash', 'NSException: the ride view closed', 'WKWebView', 'IF-R-Z3HVT'], ['chat', 'server', 'Something went wrong on our side.', '/api/pigeon/sync', 'IF-C-HW3YQ'],
  ] as const) assert.equal(issueCode(part, kind, words, where), code);
  assert.equal(fnv(''), 2166136261); assert.equal(fnv('a'), 0xe40c292c, 'FNV-1a, 32 bits');
});
test('each service has a letter, a part nobody’s heard of has X, and nothing comes of what every object has', () => {
  for (const s of ['web', 'identity', 'core', 'mail', 'live', 'routes']) assert.match(LETTER[s] ?? '', /^[A-Z]$/, s);
  for (const s of ['nowhere', 'constructor', '__proto__', '']) assert.match(issueCode(s, 'crash', 'x'), /^IF-X-/, s);
  assert.match(issueCode('core', 'crash', ''), /^IF-[A-Z]-[0-9A-Z]{5}$/, 'nor does it need to have been told anything');
});
test('nothing of anyone’s: addresses, long keys and any address’s query taken out', () => {
  assert.equal(scrub('from ada@post.example: token AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA at https://chat.inflite.ai/x?code=1#k'), 'from <email>: token <long> at https://chat.inflite.ai/x');
  assert.equal(scrub(null), ''); assert.equal(scrub('x'.repeat(20), 5), 'xxxxx'); assert.equal(scrub('a b '.repeat(400)).length, 500);
});
test('a header that signs someone in goes whole, and so does what follows a ? in any address', () => {
  for (const [said, want] of [
    ['401 for Authorization: Basic YWRhOnNlY3JldA==\nthen this', '401 for Authorization=<redacted>\nthen this'], ['authorization: Token abcd1234', 'authorization=<redacted>'], ['Proxy-Authorization: Digest username="ada", response="abcd"', 'Proxy-Authorization=<redacted>'],
    ['cookie: a=x1; __Host-inflite=secretvalue', 'cookie=<redacted>'], ['Set-Cookie: a=x1; Path=/; b=secret two', 'Set-Cookie=<redacted>'], ['{"authorization":"Basic YWRh","at":"/day"}', '{authorization=<redacted>,"at":"/day"}'], ["{ cookie: 'a=1; b=2', at: 3 }", '{ cookie=<redacted>, at: 3 }'], ['{\\"authorization\\":\\"Basic YWRh\\"}', '{authorization=<redacted>'], ['{\\"password\\":\\"two words\\",\\"n\\":1}', '{password=<redacted>,\\"n\\":1}'],
    ['GET /signin?code=ABC123&x=1 failed', 'GET /signin failed'], ['at /recover#k=ABC123', 'at /recover'], ['wss://2.inflite.ai/v2/live?t=1 closed', 'wss://2.inflite.ai/v2/live closed'], ['either/or is fine at /day/2026-12-21', 'either/or is fine at /day/2026-12-21'],
  ] as const) assert.equal(scrub(said), want);
});
test('however much it’s given, it’s quick, and what was cut through isn’t kept in part', () => {
  const from = performance.now(); for (const s of ['a'.repeat(2e5), 'a'.repeat(2e5) + '@', '/'.repeat(2e5), 'password="'.repeat(2e4), 'Unexpected token '.repeat(12e3), 'a@'.repeat(1e5)]) assert.ok(scrub(s, 1500).length <= 1500);
  assert.ok(performance.now() - from < 1000, `${performance.now() - from} ms`); assert.equal(scrub('a'.repeat(2e5)), '<long>');
  // (each of these is short once what's in front of it has been taken out, so its end would be seen)
  const front = (n: number) => `${'a'.repeat(n - 1)} `; for (const [s, seen] of [[`${front(3990)}ada@post.example`, 'ada'], [`${front(3980)}password="two words more"`, 'words']] as const) assert.ok(!scrub(s).includes(seen), scrub(s));
});
test('what a reader of JSON echoes, and anything that says it’s a key, go too', () => {
  for (const [said, secrets] of [
    [`SyntaxError: Unexpected token 'p', "private-message-echo" is not valid JSON`, ['private-message-echo']], [`JSON Parse error: Unexpected identifier "private-message-echo"`, ['private-message-echo']],
    [`Expected property name or '}' in JSON at position 37: {"note":"private-message-echo"}`, ['private-message-echo']],
    [`password="private-password" token=short-key Authorization: Bearer short-bearer refresh_token='short-refresh'`, ['private-password', 'short-key', 'short-bearer', 'short-refresh']],
  ] as const) for (const x of secrets) assert.ok(!scrub(said, 1500).includes(x), scrub(said, 1500));
  assert.equal(scrub(`Expected property name or '}' in JSON at position 37: {"note":"x"}`), 'JSON parse failed (position 37)');
  // (where it broke is what's worth having)
  assert.match(scrub(`SyntaxError: Unexpected token 'p', "private-message-echo" is not valid JSON\n    at read (https://inflite.ai/notes/app.js:45:9)`), /notes\/app\.js:45:9/);
});
