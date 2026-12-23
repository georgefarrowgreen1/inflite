// The first generation’s own tests of these files, word for word but for where they are and who’s in them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { localHistory, keptTurn, titleFor, limits } from '../roof/local-history.js';

const memory = () => {
  const rows = new Map();
  return { rows,
    all: async scope => [...rows.values()].filter(r => r.scope === scope).map(r => structuredClone(r)),
    get: async key => structuredClone(rows.get(key)),
    put: async row => { rows.set(row.key, structuredClone(row)); },
    remove: async key => { rows.delete(key); } };
};
const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
const keyFor = async () => key;
const id = () => crypto.randomUUID();

test('a local conversation round-trips encrypted, newest first, and nothing readable is stored', async () => {
  const store = memory(), h = localHistory('owner-a', () => true, { keyFor, store });
  const first = id(), second = id();
  await h.save({ id: first, turns: [{ prompt: 'Tell me about honeybees', answer: 'Bees make honey from nectar.', status: 'completed' }] });
  await new Promise(r => setTimeout(r, 2));
  await h.save({ id: second, turns: [{ prompt: 'What is the weather?', app: 'weather', answer: 'Rain at 15:00 in Norwich', status: 'completed' }] });
  const listed = await h.list();
  assert.deepEqual(listed.map(t => t.id), [second, first]);
  assert.equal(listed[1].title, 'Tell me about honeybees');
  const opened = await h.get(first);
  assert.equal(opened.turns[0].answer, 'Bees make honey from nectar.');
  const weather = await h.get(second);
  assert.deepEqual(Object.keys(weather.turns[0]).sort(), ['app', 'at', 'prompt', 'status'], 'an app answer keeps which app, never its data');
  const raw = JSON.stringify([...store.rows.values()].map(r => [r.key, r.scope, Buffer.from(r.sealed).toString('latin1')]));
  for (const secret of ['honeybees', 'nectar', 'owner-a', 'Norwich']) assert.doesNotMatch(raw, new RegExp(secret));
});

test('another account sees none of it, and a row moved between conversations or accounts does not open', async () => {
  const store = memory(), a = localHistory('owner-a', () => true, { keyFor, store }), b = localHistory('owner-b', () => true, { keyFor, store });
  const one = id(), two = id();
  await a.save({ id: one, turns: [{ prompt: 'Private question', answer: 'Private answer.' }] });
  await a.save({ id: two, turns: [{ prompt: 'Second', answer: 'Second answer.' }] });
  assert.deepEqual(await b.list(), []);
  assert.equal(await b.get(one), null);
  // (the sealed bytes of one conversation put under another's id: the additional data no longer matches)
  const rows = [...store.rows.values()];
  const swapped = { ...rows[1], sealed: rows[0].sealed };
  store.rows.set(swapped.key, swapped);
  assert.equal(await a.get(two), null);
  assert.deepEqual((await a.list()).map(t => t.id), [one]);
  // (the same bytes under another account's scope)
  const theirs = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('hive-history:owner-b'));
  const scope = btoa(String.fromCharCode(...new Uint8Array(theirs))).replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' })[c]);
  store.rows.set(scope + '/' + one, { ...rows[0], key: scope + '/' + one, scope });
  assert.deepEqual(await b.list(), []);
});

test('a session that changes mid-read stops the read, and delete and clear are per account', async () => {
  const store = memory();
  let live = true;
  const a = localHistory('owner-a', () => live, { keyFor, store }), b = localHistory('owner-b', () => true, { keyFor, store });
  const mine = id(), theirs = id();
  await a.save({ id: mine, turns: [{ prompt: 'Mine', answer: 'Yes.' }] });
  await b.save({ id: theirs, turns: [{ prompt: 'Theirs', answer: 'Yes.' }] });
  live = false;
  await assert.rejects(a.list(), /session/);
  live = true;
  await a.remove(mine);
  assert.deepEqual(await a.list(), []);
  await a.save({ id: mine, turns: [{ prompt: 'Mine again', answer: 'Yes.' }] });
  await a.clear();
  assert.deepEqual(await a.list(), []);
  assert.equal((await b.list()).length, 1, 'clearing one account leaves another');
});

test('limits keep the newest turns and conversations, and only reviewed turns are kept', async () => {
  const store = memory(), h = localHistory('owner-a', () => true, { keyFor, store });
  const turns = Array.from({ length: limits.turns + 5 }, (_, i) => ({ prompt: 'Q' + i, answer: 'A' + i + '.' }));
  const big = id();
  await h.save({ id: big, turns });
  const saved = await h.get(big);
  assert.equal(saved.turns.length, limits.turns);
  assert.equal(saved.turns[0].prompt, 'Q5');
  const ids = [];
  for (let i = 0; i < limits.threads + 2; i++) { const n = id(); ids.push(n); await h.save({ id: n, turns: [{ prompt: 'T' + i, answer: 'ok.' }] }); }
  const listed = await h.list();
  assert.equal(listed.length, limits.threads);
  assert.equal(listed.some(t => t.id === big || t.id === ids[0]), false, 'the oldest go first');
  assert.equal(keptTurn({ prompt: 'Only a question' }), null);
  assert.equal(keptTurn({ prompt: 'x', answer: 'y', status: 'running' }).status, 'completed');
  assert.equal(keptTurn({ prompt: 'x', app: 'https://evil' }), null, 'an app is a name, not anything else');
  await assert.rejects(h.save({ id: 'not-an-id', turns }), /invalid/);
  assert.equal(titleFor([{ prompt: 'A very long first question that goes on and on about the weather this weekend' }]).length <= 48, true);
});

test('export is Markdown of what was kept', async () => {
  const h = localHistory('owner-a', () => true, { keyFor, store: memory() });
  const n = id();
  await h.save({ id: n, title: 'Bees', turns: [{ prompt: 'Bees?', answer: 'They make honey.', status: 'stopped' }, { prompt: 'Rain?', app: 'weather' }] });
  const text = h.exported(await h.get(n));
  assert.match(text, /^# Bees/);
  assert.match(text, /\*\*Hive:\*\* They make honey\. \(stopped early\)/);
  assert.match(text, /Checked Weather on this device\./);
});
