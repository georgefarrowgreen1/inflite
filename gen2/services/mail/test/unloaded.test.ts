// The quick reader can't be loaded here, as if its .wasm hadn't come with a release: mail is still read, and the log says why
// it's slower. By itself, because once it's loaded it stays.
import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { read } from '../src/read.ts';
import type { Env } from '../src/env.ts';

// (as a Worker it asks for the .wasm by importing it, and there's nothing here to do that)
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Cloudflare-Workers' } });
test('with no quick reader, every message is read by the other, and one line each says so and nothing of it', async () => {
  const said: string[] = []; mock.method(console, 'error', (l: string) => { said.push(l); });
  const take = (body: string, MAIL_READER?: string) => read({ MAIL_READER } as Env, new TextEncoder().encode(`From: Maya Lane <maya@lane.example>\r\nTo: ada@me.inflite.ai\r\nSubject: The allotment\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary=m\r\n\r\n--m\r\nContent-Type: text/plain\r\n\r\nMeet at eight\r\n--m\r\nContent-Disposition: attachment; filename=plan.txt\r\n\r\n${body}\r\n--m--\r\n`), { id: 'msg_1', envelope: 'maya@lane.example', host: null, now: Date.now() });
  // (a big one too: it isn't the message that's to blame)
  for (const size of [10, 2_000_000]) { said.length = 0; const l = await take('x'.repeat(size)); assert.deepEqual([l.from.address, l.text.trim(), l.files[0]!.bytes.length], ['maya@lane.example', 'Meet at eight', size]); assert.equal(said.length, 1); assert.deepEqual(Object.keys(JSON.parse(said[0]!) as object), ['mailReader', 'path', 'ms', 'shape', 'rustFailed']); assert.doesNotMatch(said[0]!, /maya|ada|allotment|eight|plan|msg_1|@/i); }
  said.length = 0; await take('x', 'js'); assert.deepEqual(said, [], 'not asked for, so not missed');
});
