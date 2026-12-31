// What the iPhone app leans on in Ask's mind: words put right on its page are the words that are kept, and a picture the model can't take doesn't cost them the answer.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { brainOver } from '../src/screens/ask/mind/brain.ts';
import { retold } from '../src/screens/ask/mind/change.ts';
import { edit, minded } from '../src/screens/ask/mind/mind.ts';
import { replyOfTurn } from '../src/screens/ask/mind/reply.ts';
import { put } from '../src/screens/ask/mind/store.ts';
import type { Change, Minded, Run } from '../src/screens/ask/mind/types.ts';
import type { Step } from '../src/screens/ask/records.ts';

beforeEach(() => { minded.value = []; });
const letter = (id: string, name: string, text: string) => ({ id, do: 'draft', when: 'Draft', say: `to ${name}: “${text}”`, draft: { to: [{ name, address: `${name.toLowerCase()}@lind.example` }], subject: 'Tonight', text, via: 'mail' } }) as unknown as Step;
const plain = (steps: Step[]): Minded => { const { reply, change } = replyOfTurn({ id: 't', asked: 'Email Ada to say I’ll be late', at: 0, offer: { id: 'plan_1', title: 'An email to Ada', state: 'open', steps, off: [], notes: [], made: 0 } } as unknown as Parameters<typeof replyOfTurn>[0]); return { id: 'm1', asked: 'Email Ada to say I’ll be late', on: '/', at: Date.now(), state: 'made', finds: [], reply, ...(change ? { change } : {}) }; };

test('a message Ask’s own rules put forward is sent as they’ve put it right', () => {
  const steps = [letter('s1', 'Ada', 'I’ll be late.'), letter('s2', 'Ben', 'Start without me.')]; put(plain(steps)); const said = 'I’ll be there at nine,\nnot eight.'; edit('m1', 'draft-s1', said); const m = minded.value[0]!, c = m.change!;
  assert.deepEqual(c.steps.map((s) => s.draft!.text), [said, 'Start without me.']); assert.equal(c.steps[0]!.say, 'to Ada: “I’ll be there at nine, not eight.”'); assert.notEqual(c.steps, steps, 'the plan that was made of the old words isn’t the one that’s done');
  for (const all of [c.blocks, m.reply!.blocks]) assert.deepEqual(all.flatMap((b) => b.b === 'draft' ? [[b.id, b.to, b.text]] : []), [['draft-s1', 'Ada', said], ['draft-s2', 'Ben', 'Start without me.']]);
  // (and again, from what's there now)
  edit('m1', 'draft-s1', 'Nine, not eight.'); assert.equal(minded.value[0]!.change!.steps[0]!.draft!.text, 'Nine, not eight.'); assert.equal(steps[0]!.draft!.text, 'I’ll be late.');
});
test('nothing else on it is taken for one', () => { const { change } = plain([letter('s1', 'Ada', 'I’ll be late.')]); for (const id of ['draft-s9', 'draft~s1', 'steps', 'draft-']) assert.equal(retold(change as Change, id, 'Other words'), change); assert.equal(retold(change as Change, 'draft-s1', '  '), change); });

test('too long with a picture: it’s asked again without it, with the words that were read off it', async () => {
  const runs: { pic?: string; text: string }[] = [], native = { minding: { on: null }, ask: async (name: string, o: { pic?: string; text: string }) => { if (name !== 'mind.run') return {}; runs.push(o); if (o.pic) throw Object.assign(new Error('too long'), { code: 'wrong' }); return { text: 'Sunday 16 May' }; } } as unknown as Parameters<typeof brainOver>[0];
  const got = await brainOver(native, { size: 'large', room: 8192, name: 'x' }).run({ instructions: 'Hello', text: 'FELL HUNDRED, Sunday 16 May, Keswick\n\nWhen is it?', pic: 'eye:1', signal: new AbortController().signal } as Run);
  assert.equal(got?.text, 'Sunday 16 May'); assert.deepEqual(runs.map((r) => r.pic), ['eye:1', undefined]); assert.match(runs[1]!.text, /FELL HUNDRED/);
});
