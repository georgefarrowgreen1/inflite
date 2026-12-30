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
