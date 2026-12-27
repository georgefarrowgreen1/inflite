// The first generation’s own tests of these files, word for word but for where they are and who’s in them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { appleMobile, standalone, gpuBlocked, gpuPaused, gpuStarting, gpuSettled, gpuFailed, gpuReset, gpuAvailable, useGpu, keepFiles, filesKept, storageAdvice } from '../roof/local-device.js';
import { exchange } from '../roof/local-storage.js';

function memory() {
  const map = new Map();
  return { getItem: key => map.has(key) ? map.get(key) : null, setItem: (key, value) => map.set(key, String(value)), removeItem: key => map.delete(key), map };
}
const iphone = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 Version/26.1 Mobile/15E148 Safari/604.1', maxTouchPoints: 5 };
const ipad = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.1 Safari/605.1.15', maxTouchPoints: 5 };
const mac = { userAgent: ipad.userAgent, maxTouchPoints: 0 };
const gpu = limit => ({ requestAdapter: async () => ({ limits: { maxStorageBufferBindingSize: limit } }) });

test('Hive Local recognises an iPhone or iPad, including iPadOS reporting itself as a Mac', () => {
  assert.equal(appleMobile(iphone), true);
  assert.equal(appleMobile(ipad), true);
  assert.equal(appleMobile(mac), false);
  assert.equal(appleMobile({}), false);
  assert.equal(standalone({ standalone: true }, () => ({ matches: false })), true);
  assert.equal(standalone({}, () => ({ matches: true })), true);
  assert.equal(standalone({}, () => ({ matches: false })), false);
  assert.equal(standalone({}, () => { throw Error('no'); }), false);
});

test('A GPU load that took the page down leaves a guard, and the next load uses the processor for three days', () => {
  const storage = memory(), day = 24 * 60 * 60 * 1000, start = 1_000_000_000_000;
  assert.equal(gpuBlocked(start, storage), false);
  gpuStarting(start, storage);
  // iOS ended the tab: no pagehide, so the guard is still there.
  assert.equal(gpuPaused(start + 1, storage), false, 'Display never turns a guard into a pause');
  assert.equal(gpuBlocked(start + 1000, storage), true);
  assert.equal(gpuPaused(start + 1000, storage), true);
  assert.equal(gpuBlocked(start + 2 * day, storage), true);
  assert.equal(gpuBlocked(start + 3 * day + 1001, storage), false);
  assert.equal(storage.map.size, 0, 'An expired pause is cleared');

  gpuStarting(start, storage); gpuSettled(storage);
  assert.equal(gpuBlocked(start + 1, storage), false, 'A load that settled is not a crash');
  gpuFailed(start, storage);
  assert.equal(gpuBlocked(start + 1, storage), true);
  gpuReset(storage);
  assert.equal(gpuBlocked(start + 1, storage), false);
});

test('Hive Local offers the GPU only when the adapter can hold the Writing model', async () => {
  assert.equal(await gpuAvailable({}), false);
  assert.equal(await gpuAvailable({ gpu: { requestAdapter: async () => null } }), false);
  assert.equal(await gpuAvailable({ gpu: { requestAdapter: async () => { throw Error('lost'); } } }), false);
  assert.equal(await gpuAvailable({ gpu: gpu(64 * 1024 * 1024) }), false);
  assert.equal(await gpuAvailable({ gpu: gpu(256 * 1024 * 1024) }), true);
  assert.equal(await gpuAvailable({ gpu: { requestAdapter: () => new Promise(() => {}) } }, 20), false, 'A stalled adapter request times out');

  const storage = memory(), nav = { gpu: gpu(1 << 30) };
  assert.equal(await useGpu({ nav, storage }), true);
  assert.equal(await useGpu({ enabled: false, nav, storage }), false);
  gpuFailed(Date.now(), storage);
  assert.equal(await useGpu({ nav, storage }), false);
});

test('Hive Local asks to keep its files and explains Safari eviction on an iPhone', async () => {
  assert.equal(await keepFiles({}), 'unsupported');
  assert.equal(await keepFiles({ storage: { persisted: async () => true, persist: async () => assert.fail('Already kept') } }), 'kept');
  assert.equal(await keepFiles({ storage: { persisted: async () => false, persist: async () => false } }), 'evictable');
  assert.equal(await keepFiles({ storage: { persist: async () => { throw Error('denied'); } } }), 'unsupported');
  assert.equal(await filesKept({ storage: { persisted: async () => false } }), 'evictable');

  const browser = () => ({ matches: false }), home = () => ({ matches: true });
  assert.match(storageAdvice('evictable', iphone, browser), /iPhone.*Add to Home Screen/);
  assert.match(storageAdvice('evictable', ipad, browser), /iPad/);
  assert.doesNotMatch(storageAdvice('evictable', iphone, home), /Home Screen/);
  assert.match(storageAdvice('kept', iphone, browser), /keeps these files/);
  assert.doesNotMatch(storageAdvice('evictable', mac, browser), /Home Screen/);
});

test('The engine exchange forwards streamed text and backend notices without ending the request', async () => {
  const posted = [], notices = [];
  const worker = { postMessage(message) { posted.push(message); } };
  const abort = new AbortController();
  const result = exchange(worker, { text: 'Hi' }, 'result', abort.signal, undefined, data => notices.push(data));
  worker.onmessage({ data: { type: 'backend', gpu: false, failed: true } });
  worker.onmessage({ data: { type: 'partial', text: 'Hel' } });
  worker.onmessage({ data: { type: 'partial', text: 'Hello' } });
  worker.onmessage({ data: { type: 'result', text: 'Hello.' } });
  assert.deepEqual(await result, { type: 'result', text: 'Hello.' });
  assert.deepEqual(notices.map(n => n.type), ['backend', 'partial', 'partial']);
  assert.deepEqual(posted, [{ text: 'Hi' }]);
  assert.equal(worker.onmessage, null);

  // A notice handler that throws can't break the request, and errors still end it.
  const broken = exchange(worker, { text: 'Hi' }, 'result', abort.signal, undefined, () => { throw Error('render'); });
  worker.onmessage({ data: { type: 'partial', text: 'x' } });
  worker.onmessage({ data: { type: 'error', code: 'changed' } });
  await assert.rejects(broken, /changed/);
});
