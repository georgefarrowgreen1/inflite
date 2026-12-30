// Their heart as the app has it (../src/native/heart-paper.ts), and the made-up one the app's own tests draw: `node --test` with WRITE=1 writes it. Nobody in it is real.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import type { Night } from '@inflite/contract';
import { TODAY, answers, fitness, on } from './fit-answers.ts'; import { fixture, renamed } from './native-fit-made.ts';
import { heartPaper, type Asked } from '../src/native/heart-paper.ts'; import type { Part } from '../src/native/paper.ts';
const REST = [50, 49, 51, 52, 50, 49, 48, 50, 51, 53, 50, 49, 50, 49], HRV = [55, 58, 52, 50, 57, 60, 63, 58, 54, 47, 56, 59, 57, 58], SLEEP = [430, 452, 401, 388, 440, 465, 472, 436, 415, 372, 444, 450, 428, 432];
const nights: Night[] = REST.flatMap((rest, i) => i === 4 ? [] : [{ day: on(i - 13), source: 'watch', rest, hrv: HRV[i]!, minutes: SLEEP[i]!, asleep: rest + 1 }]), d = answers['fitness.heart'], paper = (o: Partial<Asked> = {}) => heartPaper({ d, nights: { nights, usual: answers['fitness.nights'].usual }, fit: fitness, today: TODAY, online: true, busy: false, notes: [], ...o });
const part = (p: { parts: Part[] }, id: string) => p.parts.find((x) => x.id === id);
test('it beats as theirs does, and two weeks of each are dots against what’s usual', () => {
  const p = paper(), b = part(p, 'beat') as Extract<Part, { k: 'beat' }>; assert.deepEqual([b.rate, b.value, b.label, b.detail], [49, '49', 'Resting', 'Your heart is as it usually is.']); for (const id of ['rest', 'hrv', 'sleep']) { const x = part(p, id) as Extract<Part, { k: 'dots' }>; assert.equal(x.items.length, 14, id); assert.equal(x.items[4]!.part, null); assert.ok(x.low! < x.high! && x.low! >= 0 && x.high! <= 1); assert.ok(x.items.every((i) => i.part === null || i.part >= 0 && i.part <= 1)); assert.deepEqual(x.items.filter((i) => i.on).length, 1); }
  assert.deepEqual([(part(p, 'rest') as { detail: string }).detail, (part(p, 'hrv') as { value: string }).value, (part(p, 'sleep') as { value: string }).value], ['Usually 47 to 52', '58 ms', '7 h 12']); const last = (part(p, 'forget') as Extract<Part, { k: 'acts' }>).acts[0]!; assert.equal(last.sure!.label, 'Take them away'); assert.equal((part(paper({ online: false }), 'forget') as typeof part extends never ? never : Extract<Part, { k: 'acts' }>).acts[0]!.off, true); assert.ok(JSON.stringify(p).includes('/fitness/progress/heart'));
});
test('with nothing here yet it says how to begin, and with one night it’s only said', () => {
  const none = paper({ d: { ...d, first: null, night: null, beats: [], hrv: [], why: [], usual: {} }, nights: { nights: [], usual: {} } }); assert.equal(none.title, 'Nothing from your heart yet'); assert.equal((part(none, 'begin') as Extract<Part, { k: 'acts' }>).acts[0]!.href, '/settings/connections/apple-health');
  const one = paper({ nights: { nights: nights.slice(-1), usual: {} } }); assert.equal(part(one, 'rest'), undefined); assert.equal((part(one, 'rows') as Extract<Part, { k: 'list' }>).rows.length, 3);
});
test('the made-up one the app draws', () => { fixture('heart', { at: '/fitness/heart', ...renamed(paper()) }); });
