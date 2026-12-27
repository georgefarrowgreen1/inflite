// A file on its way up when whoever's here changes: it's only ever sent as whoever chose it.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module'; import { signal } from '@preact/signals'; import { CallFailed } from '@inflite/client';

const names = 'CallFailed call changes failed flushItems items me online pause'.split(' ');
registerHooks({
  resolve: (s, c, next) => /\/app\/src\//.test(c.parentURL ?? '') && /\/data\.ts$/.test(s) ? { url: 'pretend:data', shortCircuit: true } : next(s, c),
  load: (u, c, next) => u === 'pretend:data' ? { format: 'module', shortCircuit: true, source: `const p = globalThis.pretend; export const { ${names.join(', ')} } = p;` } : next(u, c),
});
const me = signal<{ account: string } | null>(null), online = signal(true), sent: string[] = []; let down = '', lost = () => {}, lets: (() => void)[] = [];
Object.assign(globalThis, { pretend: {
  CallFailed, me, online, changes: signal(new Map()), failed: (e: unknown) => e, flushItems: async () => {}, items: { fetch: async () => {} }, pause: () => new Promise<void>((ok) => { lets.push(ok); }),
  call: async (name: string) => { if (name === down) { lost(); throw new CallFailed('busy'); } sent.push(`${me.peek()?.account} ${name}`); return name === 'file.start' ? { upload: 'up_1', part: 4, parts: 3 } : name === 'file.part' ? { etag: 'e' } : { item: { id: 'itm_1' } }; },
} });
const { upload } = await import('../src/parts/upload.ts');

for (const at of ['file.start', 'file.part', 'file.finish']) for (const [then, next] of [['they’ve signed out', null], ['somebody else is here', { account: 'acc_tom' }]] as const) test(`a file waiting to try ${at} again isn’t sent on once ${then}`, async () => {
  me.value = { account: 'acc_ada' }; sent.length = 0; lets = []; down = at; const came = new Promise<void>((ok) => { lost = ok; });
  const going = upload(new File(['0123456789'], 'a.txt')); going.catch(() => {}); await came; await new Promise((ok) => setTimeout(ok, 5)); me.value = null; me.value = next; down = ''; for (const go of lets) go();
  await assert.rejects(going, (e: CallFailed) => e.code === 'signed_out'); assert.deepEqual(sent.filter((s) => !s.startsWith('acc_ada')), []);
});
test('and with them still here it goes', async () => {
  me.value = { account: 'acc_ada' }; sent.length = 0; lets = []; down = 'file.start'; const came = new Promise<void>((ok) => { lost = ok; }), going = upload(new File(['0123456789'], 'a.txt')); await came; await new Promise((ok) => setTimeout(ok, 5)); down = ''; me.value = { account: 'acc_ada' }; for (const go of lets) go(); assert.equal((await going).id, 'itm_1'); assert.equal(sent.length, 5);
});
