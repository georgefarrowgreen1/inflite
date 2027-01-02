// Whether the app's own pages are used (../src/native.ts): an app that was built from the ground up always draws them, so where that was turned off, when it could be, it's turned back on.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { HELLO, app, fresh, plug, settle, signIn } from './native-world.ts'; import type { Hello } from '../src/native.ts';
const native = await import('../src/native.ts');

test('they’re turned back on, and the app’s asked only once; one from before is left as it was', async () => {
  const off = (pages: number): Hello => { const h = { ...structuredClone(HELLO), native: 'off', can: { ...HELLO.can, native: pages } } as unknown as Hello; app.does.hello = app.does['token.set'] = app.does['native.use'] = () => h; return h; }; plug(); native.begin();
  off(3); await signIn(); await settle(); assert.deepEqual(app.asked('native.use'), []); await fresh(); off(13); await signIn(); await settle(); assert.deepEqual(app.asked('native.use'), [{ v: 1, do: 'native.use', on: true }]);
  app.says({ t: 'state', hello: structuredClone(off(13)) }); await settle(); assert.equal(app.asked('native.use').length, 1, 'it may not, and that’s the end of it');
});
