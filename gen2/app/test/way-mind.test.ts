// Right through Ask, as it's asked on a phone: nothing that's only asked is ever put forward as something to add, and where something was surely found nobody's told that there's no answer. way-in.test.ts has the way in by itself.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FIRST, LAST, LATER, type Q } from './way-asked.ts';
import { through, type Way } from './way-mind.ts';
const all = [...FIRST, ...LATER, ...LAST], theirs = (q: Q) => q.is !== 'old' && q.is !== 'does', some = (way: Way, qs: readonly Q[]) => Promise.all([]).then(async () => { const out: [Q, Awaited<ReturnType<typeof through>>][] = []; for (const q of qs) out.push([q, await through(q, way)]); return out; });
/** What each of those of their days may have come to nothing: how many, of all of them. They're ones where nothing could be found by any of its words. */
for (const [way, most] of [['none', 8], ['silent', 8]] as const) test(`asked right through, with ${way === 'none' ? 'no model' : 'one that says nothing'}: no question’s ever an entry, and hardly one is for nothing`, async () => {
  const got = await some(way, all.filter(theirs)); assert.deepEqual(got.filter(([, t]) => t.change).map(([q, t]) => `${q.say} → ${t.adds}`), []); const dead = got.filter(([, t]) => t.dead); assert.ok(dead.length <= most, dead.map(([q]) => q.say).join('\n')); /* (and what's on the page is what they asked for, whoever was silent) */ const right = got.filter(([q, t]) => q.has.every((r) => r.test(t.text)) && !q.not.some((r) => r.test(t.text))); assert.ok(right.length >= got.length * .95, `${right.length} of ${got.length}`);
});
test('one that’s told wrong, and puts their own question in the diary, isn’t listened to', async () => {
  const got = await some('lying', all.filter((q, i) => theirs(q) && /[?]$|^(?:when|what|where|who|how|is|are|am|do|does|can|could)/i.test(q.say) && i % 2)); assert.ok(got.length > 50); assert.deepEqual(got.filter(([, t]) => t.change).map(([q, t]) => `${q.say} → ${t.adds}`), []);
});
test('what they want done is still put forward, and waits', async () => {
  const say = ['add dentist friday at 3', 'move the vet to 5', 'lunch with Ben Tuesday 1pm', 'cancel yoga', 'remind me to call the plumber tomorrow'], got = await some('none', all.filter((q) => say.includes(q.say))); assert.equal(got.length, say.length); for (const [q, t] of got) assert.ok(t.change, q.say);
});
