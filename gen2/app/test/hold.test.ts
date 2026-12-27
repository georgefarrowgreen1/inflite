// While a ride's being recorded nothing takes the page away; and maps kept here are only for whoever kept them.
import { test } from 'node:test'; import assert from 'node:assert/strict';
const on = new Set<string>(); Object.assign(globalThis, { addEventListener: (t: string) => { on.add(t); }, removeEventListener: (t: string) => { on.delete(t); } });
const { holding, whenFree } = await import('../src/parts/hold.ts'), { forgetMaps, mapsFor, openMaps } = await import('../src/parts/map/kept.ts');

test('the page asks before it goes only while there’s a reason, and what was put off happens once there isn’t', () => {
  let freed = 0; const stop = whenFree(() => { freed++; }); assert.equal(on.has('beforeunload'), false); assert.equal(freed, 0);
  holding.value = 'Your ride is being recorded.'; assert.ok(on.has('beforeunload')); holding.value = 'Your ride is being saved.'; assert.ok(on.has('beforeunload')); assert.equal(freed, 0, 'still held, for another reason'); holding.value = null; assert.equal(on.has('beforeunload'), false); assert.equal(freed, 1);
  holding.value = null; assert.equal(freed, 1); stop(); holding.value = 'x'; holding.value = null; assert.equal(freed, 1);
});
test('maps go when anyone else signs in, stay for whoever kept them, and none are made by looking', async () => {
  const { caches: pretend, had } = await import('./caches.ts'); Object.assign(globalThis, { caches: pretend });
  await mapsFor('acc_maya'); await forgetMaps(); assert.deepEqual([...had.keys()], []); const mine = await openMaps('acc_maya'); await mine.put('https://maps.kept/14/1/2', new Response('land')); await mapsFor('acc_maya'); assert.ok(await (await openMaps('acc_maya')).match('https://maps.kept/14/1/2'));
  await mapsFor('acc_tom'); assert.deepEqual([...had.keys()], []); await (await openMaps('acc_tom')).put('https://maps.kept/14/1/3', new Response('land')); assert.equal(await (await openMaps('acc_maya')).match('https://maps.kept/14/1/3'), undefined, 'even if nobody looked in between'); await forgetMaps(); assert.deepEqual([...had.keys()], []);
});
