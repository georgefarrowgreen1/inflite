import { test } from 'node:test'; import assert from 'node:assert/strict';
import { find, groups } from '../src/more/emoji.ts';

const every = groups.flatMap((g) => g.all), names = (q: string) => find(q).map((e) => e.name);
test('each emoji is one, is here once, and has a name of its own', () => {
  assert.ok(every.length >= 400, `${every.length} of them`); assert.equal(new Set(every.map((e) => e.emoji)).size, every.length); assert.equal(new Set(every.map((e) => e.name)).size, every.length);
  // (written as a regular expression at run time: the v flag is newer than what the types are for)
  const one = new RegExp('^\\p{RGI_Emoji}$', 'v'), newer = /\p{Extended_Pictographic}/u; for (const e of every) { assert.match(e.emoji, one, e.name); assert.match(e.emoji, newer); assert.match(e.name, /^[A-Z][\p{L}\p{N}’' -]*$/u, e.name); assert.ok(e.words.every((w) => w === w.toLowerCase())); }
});
test('one is found by the beginning of any of its words, in any order, and what’s called that comes first', () => {
  assert.equal(names('heart')[0], 'Heart'); assert.equal(names('birthday ca')[0], 'Birthday cake'); assert.deepEqual(names('cake birth'), names('birth cake')); assert.equal(names('THUMBS')[0], 'Thumbs up'); assert.equal(names('train')[0], 'Train'); assert.deepEqual(find(' 🦔 ').map((e) => e.name), ['Hedgehog']); assert.deepEqual(names('qqq'), []); assert.deepEqual(names('é'), names('e'));
  for (const [asked, emoji] of Object.entries({ thanks: '🙏', yes: '👍', love: '❤️', haha: '😆', tea: '🫖', santa: '🎅', telly: '📺', bike: '🚲', sorry: '🙇' })) assert.ok(find(asked).some((e) => e.emoji === emoji), asked);
});
