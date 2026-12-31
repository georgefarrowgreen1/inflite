// Astra's own screens as the iPhone app has them: read off the engine's (app/src/native/engine.ts), with the bike and rider to draw. With the real engine, and a pretend app.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { writeFileSync } from 'node:fs';
import type { Act, Paper, Part, Row } from '../../app/src/native/paper.ts';
import { astra, go, type Astra, type Maya } from './astra-hands.ts'; import { PHONE } from './people.ts'; import { standIn } from './pretend.ts';

let a: Astra, m: Maya; const OVER = '/~over', RIDE = '/astra/ride', GARAGE = '/astra/garage';
before(async () => { a = await astra(); m = await a.maya({ ...PHONE } as never); await m.context.addInitScript(standIn); await m.page.reload(); await m.page.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); }, { timeout: 120_000 }); after(async () => { await a?.stop(); });
const all = (ps: Part[]): Part[] => ps.flatMap((x) => [x, ...('parts' in x ? all(x.parts ?? []) : [])]), rows = (x: Paper): Row[] => all(x.parts).flatMap((q) => q.k === 'list' ? q.rows : []), acts = (x: Paper): Act[] => [...x.acts ?? [], ...all(x.parts).flatMap((q) => 'acts' in q ? q.acts ?? [] : [])];
async function paper(path: string, is: (x: Paper) => boolean = () => true): Promise<Paper> { let was = ''; for (let i = 0; i < 400; i++) { const now = await m.page.evaluate((at) => JSON.stringify(pretend.papers[at] ?? null), path), x = JSON.parse(now) as Paper | null; if (x && !x.waiting && now === was && is(x)) return x; was = now; await m.page.waitForTimeout(150); } throw new Error(`Nothing like that at ${path}: ${was.slice(0, 1500)}`); }
const press = (at: string, id: string, value?: string) => m.page.evaluate(([at, id, value]) => pretend.says({ t: 'press', at, id, ...(value === undefined ? {} : { value }) }), [at, id, value] as const);
const choice = (x: Paper, label: string) => { const c = all(x.parts).find((q) => q.k === 'choose' && q.label === label); assert.ok(c?.k === 'choose', `no choice of ${label}`); return { id: c.id, on: c.items.find((i) => i.id === c.on)?.label, of: (name: string) => c.items.find((i) => i.label === name)!.id }; };
const whole = (x: Paper) => { const json = JSON.stringify(x); assert.doesNotMatch(json, /undefined|\[object|NaN/); const ids = all(x.parts).map((y) => y.id); assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], 'the same id twice'); if (process.env.SHOTS) writeFileSync(`${process.env.SHOTS}/paper-${x.title.replace(/\W+/g, '-')}-${ids.length}.json`, JSON.stringify(x, null, 1)); };

test('the garage: the bike and rider to draw, turned about, and what they’ve chosen', { timeout: 110_000 }, async () => {
  await go(m.page, GARAGE); let x = await paper(GARAGE, (y) => all(y.parts).some((q) => q.k === 'model')); whole(x); assert.equal(x.title, 'Set up ride'); assert.equal(choice(x, 'Ride settings').on, 'Garage');
  const model = () => all(x.parts).find((q) => q.k === 'model')!;
  // (one rider's record is 1,504 bytes: how their body is first, and which frame and wheels at 364: the engine's ACTOR_LAYOUT)
  const seen = () => { const q = model(); assert.ok(q.k === 'model'); const b = Buffer.from(q.record, 'base64'); assert.equal(b.length, 1504); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }, was = seen(); assert.ok(was.slice(0, 240).some((n) => n !== 0) && was.every(Number.isFinite));
  await press(GARAGE, model().id, '200'); x = await paper(GARAGE, (y) => all(y.parts).some((q) => q.k === 'model' && q.angle === 200)); await press(GARAGE, choice(x, 'Inspect model').id, choice(x, 'Inspect model').of('Top')); x = await paper(GARAGE, (y) => all(y.parts).some((q) => q.k === 'model' && q.focus === 'fit')); assert.equal(choice(x, 'Inspect model').on, 'Top');
  const build = rows(x).find((r) => r.title === 'Time trial')!; assert.ok(build.detail); await press(GARAGE, build.press!); x = await paper(GARAGE, (y) => all(y.parts).some((q) => q.k === 'model') && !!rows(y).find((r) => r.title === 'Time trial')?.chosen); assert.deepEqual([...seen().slice(364, 366)], [3, 2]);
  assert.ok(all(x.parts).some((q) => q.k === 'pick' && q.label === 'Jersey')); await press(GARAGE, choice(x, 'Garage sections').id, choice(x, 'Garage sections').of('Rider setup')); x = await paper(GARAGE, (y) => all(y.parts).some((q) => q.k === 'pick' && q.label === 'Riding position')); whole(x);
});
test('each of the others, all of it read', { timeout: 100_000 }, async () => {
  for (const area of ['Ride', 'Devices', 'Display']) { let x = await paper(GARAGE); const c = choice(x, 'Ride settings'); await press(GARAGE, c.id, c.of(area)); x = await paper(GARAGE, (y) => all(y.parts).some((q) => q.k === 'choose' && q.label === 'Ride settings' && q.items.find((i) => i.id === q.on)?.label === area)); whole(x); assert.ok(x.parts.length > 2); assert.ok(acts(x).some((b) => b.kind === 'go'), 'nothing to set off with'); }
});
test('setting off gives the screen to the ride, and its own way back leaves the setting up', { timeout: 110_000 }, async () => {
  const p = m.page; await p.evaluate(() => pretend.says({ t: 'back' })); await p.waitForFunction(() => !document.querySelector('dialog.as-studio[open]')); await go(p, RIDE); const x = await paper(RIDE, (y) => y.acts?.[0]?.kind === 'go'); assert.equal(x.title, 'Set up ride');
  await press(RIDE, x.acts![0]!.id); await p.waitForFunction((at) => pretend.papers[at] === null && !document.querySelector('dialog.as-studio[open]'), RIDE, { timeout: 60_000 }); await p.waitForTimeout(1500); assert.equal(await p.evaluate((at) => pretend.papers[at], RIDE), null);
});
