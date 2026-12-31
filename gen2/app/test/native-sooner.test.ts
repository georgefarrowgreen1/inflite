// Where the app's own pages were on last time, what draws them is fetched before the app's said so (../src/native.ts), and nothing's drawn until it has.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module';
import { app, fresh, plug, settle, signIn } from './native-world.ts';
const did: string[] = []; Object.assign(globalThis, { didDraw: did }); const RUN = `data:text/javascript,${encodeURIComponent('didDraw.push("here"); export const fetchPage = () => { didDraw.push("page"); }, begin = () => { didDraw.push("begin"); };')}`;
registerHooks({ resolve: (s, c, next) => s === './native/run.tsx' ? { url: RUN, shortCircuit: true } : next(s, c) });
const has = new Map<string, string>([['inflite:glass', '1']]); Object.assign(globalThis, { localStorage: { getItem: (k: string) => has.get(k) ?? null, setItem: (k: string, v: string) => { has.set(k, v); }, removeItem: (k: string) => { has.delete(k); } } });

test('it’s fetched at once with the page that’s open, and begins only when the app has said', async () => {
  const native = await import('../src/native.ts'); plug(); native.begin(); await settle(); assert.deepEqual(did, ['here', 'page']); assert.equal(app.asked('hello').length, 0, 'nobody’s known to be here yet');
  Object.assign(app.hello, { native: 'on', can: { ...app.hello.can, native: 11 } }); await signIn(); assert.deepEqual([...new Set(did)], ['here', 'page', 'begin']); await fresh();
});
