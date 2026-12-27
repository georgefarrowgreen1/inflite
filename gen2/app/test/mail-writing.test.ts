// What writing a message works out without a browser: a forgotten file, whose signature goes, and a new address.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { fromName, homeName, homeWrong, mentionsFile, signatureOf, signedAlready } from '../src/parts/writing.ts';

test('a file that’s been mentioned, by whoever’s writing', () => {
  for (const s of ['The plan is attached.', 'Please see the attachment', 'I’ve enclosed the form.', 'I have enclosed two photos', 'I attach the minutes', 'Attached: the rota', 'Please find enclosed our quote', 'Hello\n\nAttached to this email is the lease', 'I’m attaching it now']) assert.equal(mentionsFile(s), true, s);
  for (const s of ['', 'See you on Friday', 'Thanks for the attachment!', 'Thank you for your attachments', 'I read the plan you attached', 'The form you’ve attached is the old one', 'I’m rather attached to the old one', 'It’s attached to the wall', 'There was no attachment', 'It came without an attachment', 'A small enclosed garden', '> The plan is attached.\nLooks good to me', 'I’ll bring a file']) assert.equal(mentionsFile(s), false, s);
});
test('a signature: the address’s own, or the one for all of them, and never twice', () => {
  assert.equal(signatureOf({ signature: 'Ada\nMarsh and Lane\n' }, 'Ada Marsh'), 'Ada\nMarsh and Lane'); assert.equal(signatureOf({ signature: ' ' }, 'Ada Marsh\r\nReading'), 'Ada Marsh\nReading'); assert.equal(signatureOf(undefined, ''), '');
  assert.equal(signedAlready('See you then\n\nAda Marsh\n', 'Ada Marsh'), true); assert.equal(signedAlready('Ada Marsh', 'Ada Marsh'), true); assert.equal(signedAlready('I saw Ada Marsh', 'Ada Marsh'), false);
});
test('an address in a list is by its name only when it has one', () => {
  const a = { address: 'ada@lind.example', name: '', state: 'on' as const }; assert.equal(fromName(a), 'ada@lind.example'); assert.equal(fromName({ ...a, name: 'Ada at work' }), 'Ada at work, ada@lind.example'); assert.equal(fromName({ ...a, state: 'signed-out' }), 'ada@lind.example (signed out)');
});
test('another address on a domain that’s all theirs', () => {
  const D = 'lind.example', wrong = (s: string) => homeWrong(homeName(s, D), D, ['ada@lind.example']); assert.equal(homeName(' Shop@Lind.example ', D), 'shop'); for (const s of ['shop', 'a', 'shop.2027', 'shop@lind.example']) assert.equal(wrong(s), '', s);
  assert.equal(wrong(''), 'Type a name first.'); assert.equal(wrong('shop@other.example'), 'It has to be at lind.example.'); assert.equal(wrong('my shop'), 'Use letters, numbers, full stops and dashes.'); assert.equal(wrong('.shop'), 'Begin and end with a letter or a number.'); assert.equal(wrong('a..b'), 'Two dots can’t be next to each other.'); assert.equal(wrong('Ada'), 'You already have ada@lind.example.');
});
