import test from 'node:test';
import assert from 'node:assert/strict';
import { recordSpeed, measuredSpeed, wordsPerSecond, loadStarting, loadSettled, crashesOf, clearCrashes, chooseTier, plusSpeed, crashWindow } from '../today/public/hive/roof/local-device.js';
import { promptCache, systemPrefix, keyOf, MAX_STATE } from '../today/public/hive/roof/local-prompt-cache.js';
import { slotFor, contextOf, sideContext, cachedSystem, localTasks, chatMessages, localPrompt } from '../today/public/hive/roof/local-model.js';

function memory() {
  const map = new Map();
  return { getItem: key => map.has(key) ? map.get(key) : null, setItem: (key, value) => map.set(key, String(value)), removeItem: key => map.delete(key), map };
}
const day = 24 * 60 * 60 * 1000, start = 1_800_000_000_000;

test('Hive 9.1 keeps the speed of real answers per model and processor, and reports a median after three', () => {
  const storage = memory();
  recordSpeed('writing', 'gpu', { tokens: 60, rate: 20 }, start, storage);
  recordSpeed('writing', 'gpu', { tokens: 60, rate: 10 }, start + 1, storage);
  assert.equal(measuredSpeed('writing', 'gpu', start + 2, storage), 0, 'two answers are not enough');
  recordSpeed('writing', 'gpu', { tokens: 60, rate: 16 }, start + 2, storage);
  assert.equal(measuredSpeed('writing', 'gpu', start + 3, storage), 16);
  assert.equal(measuredSpeed('writing', 'cpu', start + 3, storage), 0, 'the processor is measured on its own');
  recordSpeed('writing', 'gpu', { tokens: 10, rate: 99 }, start + 3, storage);
  recordSpeed('writing', 'gpu', { tokens: 60, rate: 5000 }, start + 3, storage);
  recordSpeed('writing', 'tpu', { tokens: 60, rate: 10 }, start + 3, storage);
  recordSpeed('writing', 'gpu', null, start + 3, storage);
  assert.equal(measuredSpeed('writing', 'gpu', start + 4, storage), 16, 'short, impossible and unknown answers are ignored');
  for (let i = 0; i < 10; i++) recordSpeed('writing', 'gpu', { tokens: 60, rate: 30 }, start + 10 + i, storage);
  assert.equal(JSON.parse(storage.getItem('hive-local-speed'))['writing:gpu'].length, 8);
  assert.equal(measuredSpeed('writing', 'gpu', start + 31 * day, storage), 0, 'old speeds expire');
  assert.doesNotMatch(storage.getItem('hive-local-speed'), /[a-z]{12,}/, 'no text is kept');
  assert.equal(wordsPerSecond(16), 12);
  assert.equal(wordsPerSecond(0.4), 1);
});

test('Hive 9.1 counts a load or first answer that took the page down, per model, for 14 days', () => {
  const storage = memory();
  assert.deepEqual(crashesOf(start, storage), {});
  loadStarting('writing', start, storage); loadSettled(storage);
  assert.deepEqual(crashesOf(start + 1, storage), {}, 'a settled load is not a crash');
  loadStarting('writing', start + 2, storage);
  assert.deepEqual(crashesOf(start + 3, storage), { writing: 1 }, 'a guard left behind is');
  assert.deepEqual(crashesOf(start + 4, storage), { writing: 1 }, 'and is counted once');
  loadStarting('writing', start + 5, storage);
  assert.deepEqual(crashesOf(start + 6, storage), { writing: 2 });
  assert.deepEqual(crashesOf(start + 2 + crashWindow, storage), { writing: 1 }, 'the first falls out after 14 days');
  storage.setItem('hive-local-crashes', 'not json');
  assert.deepEqual(crashesOf(start, storage), {}, 'a damaged log is ignored');
  loadStarting('writing', start, storage); clearCrashes(storage);
  assert.deepEqual(crashesOf(start + 1, storage), {});
});

test('Hive 9.1 chooses a model size from what is pinned, what crashed and what the GPU measured', () => {
  const all = ['compact', 'standard', 'plus'];
  assert.deepEqual(chooseTier(), { tier: 'standard', steppedDown: false, offerPlus: false });
  assert.deepEqual(chooseTier({ available: [] }), { tier: null, steppedDown: false, offerPlus: false });
  assert.equal(chooseTier({ available: all }).tier, 'standard', 'Automatic never picks the 1 GB download');
  assert.equal(chooseTier({ available: all, preference: 'plus' }).tier, 'plus');
  assert.equal(chooseTier({ available: ['standard'], preference: 'plus' }).tier, 'standard', 'an unpinned choice falls back');
  assert.deepEqual(chooseTier({ available: all, crashes: { standard: 2 } }), { tier: 'compact', steppedDown: true, offerPlus: false });
  assert.deepEqual(chooseTier({ available: all, crashes: { standard: 1 } }).tier, 'standard', 'one crash is not enough');
  assert.equal(chooseTier({ available: all, preference: 'plus', crashes: { plus: 2, standard: 2 } }).tier, 'compact', 'steps down as far as needed');
  assert.deepEqual(chooseTier({ available: ['standard'], crashes: { standard: 3 } }), { tier: 'standard', steppedDown: false, offerPlus: false }, 'nothing smaller to use');
  assert.equal(chooseTier({ available: all, gpu: true, gpuSpeed: plusSpeed }).offerPlus, true);
  assert.equal(chooseTier({ available: all, gpu: true, gpuSpeed: plusSpeed - 1 }).offerPlus, false, 'too slow');
  assert.equal(chooseTier({ available: all, gpu: false, gpuSpeed: 40 }).offerPlus, false, 'processor only');
  assert.equal(chooseTier({ available: all, gpu: true, gpuSpeed: 40, crashes: { compact: 1 } }).offerPlus, false, 'after any crash');
  assert.equal(chooseTier({ available: all, gpu: true, gpuSpeed: 40, preference: 'plus' }).offerPlus, false, 'already chosen');
});

test('Hive 9.1 runs chat in its own slot with a fixed system message, and side tasks in a bounded one', () => {
  assert.equal(slotFor('chat'), 0);
  for (const task of ['insight', 'rewrite', 'priority']) assert.equal(slotFor(task), 1);
  assert.equal(contextOf('chat', 4096), 4096);
  assert.equal(contextOf('insight', 4096), sideContext);
  assert.equal(contextOf('insight', 512), 512);
  assert.equal(cachedSystem(0), localTasks.chat[0]);
  assert.equal(cachedSystem(1), localTasks.insight[0]);
  const plain = chatMessages(localPrompt('chat', 'Hi'), [], false), brief = chatMessages(localPrompt('chat', 'Hi'), [], true);
  assert.equal(plain[0].content, brief[0].content);
});

test('Hive 9.1 keeps processed system prompts by model, processor and prompt, and forgets ones that did not help', async () => {
  const rows = new Map();
  const store = { get: async key => rows.get(key), all: async () => [...rows.values()], put: async row => { rows.set(row.key, row); }, remove: async key => { rows.delete(key); } };
  const cache = promptCache(store);
  assert.equal(await cache.get('a'), null);
  assert.equal(await cache.put('a', new Uint8Array([1, 2, 3])), true);
  assert.deepEqual([...await cache.get('a')], [1, 2, 3]);
  assert.equal(await cache.put('b', 'not bytes'), false);
  assert.equal(await cache.put('b', { byteLength: MAX_STATE + 1 }), false);
  await cache.useless('a');
  assert.equal((await cache.get('a')).byteLength, 0, 'an empty state marks a prompt not worth restoring');
  for (let i = 0; i < 9; i++) { await cache.put('k' + i, new Uint8Array([i])); await new Promise(r => setTimeout(r, 2)); }
  assert.equal(rows.size, 6, 'only the newest six are kept');
  assert.equal(rows.has('k8'), true);
  await cache.drop('k8');
  assert.equal(await cache.get('k8'), null);
  const broken = promptCache({ get: async () => { throw Error('x'); }, all: async () => { throw Error('x'); }, put: async () => { throw Error('x'); }, remove: async () => { throw Error('x'); } });
  assert.equal(await broken.get('a'), null);
  assert.equal(await broken.put('a', new Uint8Array(1)), false);
  await broken.drop('a');

  assert.equal(systemPrefix('{{ bos }}<|im_start|>{{ role }}<|im_end|>', 'Be brief.'), '<|im_start|>system\nBe brief.<|im_end|>\n');
  assert.equal(systemPrefix('<start_of_turn>', 'Be brief.'), null, 'another layout is never guessed');
  assert.equal(systemPrefix(null, 'x'), null);
  const one = await keyOf(['sha', 'gpu', 5120, 0, 'p']), two = await keyOf(['sha', 'cpu', 5120, 0, 'p']);
  assert.match(one, /^[0-9a-f]{32}$/);
  assert.notEqual(one, two);
});
