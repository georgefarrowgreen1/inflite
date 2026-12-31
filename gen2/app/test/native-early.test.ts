import assert from 'node:assert/strict';
import { test } from 'node:test';
import { earlyOf } from '../src/native/early.ts';

const made = () => { const did: string[] = []; return { did, early: earlyOf((path, id, value) => did.push([path, id, ...(value === undefined ? [] : [value])].join(' ')), 40) }; }, wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
test('everything pressed before a page is there is done once it is, in order and once', async () => {
  const { did, early } = made(); early.wait('/chat/sam', 'send', 'Hello'); early.wait('/chat/sam', 'send', 'Are you in?'); early.here('/', () => true); assert.deepEqual(did, []);
  early.here('/chat/sam', () => true); early.here('/chat/sam', () => true); await wait(60); assert.deepEqual(did, ['/chat/sam send Hello', '/chat/sam send Are you in?']);
});
test('it waits for what was pressed to be on the page, but not for ever', async () => {
  const { did, early } = made(); early.wait('/list/one', 'tick:Milk', 'on'); early.wait('/list/one', 'tick:Bread', 'on'); early.here('/list/one', (id) => id === 'tick:Milk'); assert.deepEqual(did, []); await wait(60); assert.deepEqual(did, ['/list/one tick:Milk on', '/list/one tick:Bread on']);
});
test('it’s dropped if they leave the page, or press something on another', async () => {
  const { did, early } = made(); early.wait('/chat/sam', 'send', 'Hello'); early.drop('/'); early.drop('/chat/sam'); early.here('/chat/sam', () => true);
  early.wait('/chat/sam', 'send', 'Hello'); early.wait('/library', 'add'); early.here('/chat/sam', () => true); early.here('/library', () => true); await wait(60); assert.deepEqual(did, ['/library add']);
});
test('which page is open there is said once, so it waits for as long as it takes, and only the last that was said', async () => {
  const did: string[] = [], early = earlyOf((path, id, value) => did.push([path, id, ...(value === undefined ? [] : [value])].join(' ')), 40, (id) => id === 'page'); early.wait('/fitness', 'page', 'all'); early.wait('/fitness', 'felt:one', '4'); early.wait('/fitness', 'page', 'race'); await wait(60); assert.deepEqual(did, ['/fitness felt:one 4'], 'a press is still only good for so long');
  // (and what's pressed after that has as long again)
  early.wait('/fitness', 'start'); await wait(20); assert.equal(did.length, 1); await wait(40); assert.deepEqual(did.splice(0), ['/fitness felt:one 4', '/fitness start']); early.here('/fitness', (id) => id !== 'page'); assert.deepEqual(did, []); early.here('/fitness', () => true); early.here('/fitness', () => true); assert.deepEqual(did.splice(0), ['/fitness page race']);
  early.wait('/fitness', 'page', 'ride'); early.drop('/fitness'); early.here('/fitness', () => true); await wait(60); assert.deepEqual(did, [], 'nor after they’ve left');
});
