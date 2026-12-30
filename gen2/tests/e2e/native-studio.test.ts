// Astra's inner pages as the newest iPhone app has them: its garage, events, times and second screen. With the real engine and the real Workers, and a pretend app.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Paper, Part } from '../../app/src/native/paper.ts';
import { astra, go, type Astra, type Maya } from './astra-hands.ts'; import { PHONE } from './people.ts'; import { standIn } from './pretend.ts';

let a: Astra, m: Maya; const GARAGE = '/astra/garage', EVENTS = '/astra/events', TIMES = '/astra/times', SECOND = '/astra/phone';
before(async () => { a = await astra(); m = await a.maya({ ...PHONE } as never); await m.context.addInitScript(() => sessionStorage.setItem('pretend.native', '8')); await m.context.addInitScript(standIn); await m.page.reload(); await m.page.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); }, { timeout: 120_000 }); after(async () => { await a?.stop(); });
async function paper(path: string, is: (x: Paper) => boolean = () => true): Promise<Paper> { let was = ''; for (let i = 0; i < 200; i++) { const now = await m.page.evaluate((at) => JSON.stringify(pretend.papers[at] ?? null), path), x = JSON.parse(now) as Paper | null; if (x && !x.waiting && now === was && is(x)) return x; was = now; await m.page.waitForTimeout(120); } throw new Error(`Nothing like that at ${path}: ${was.slice(0, 1500)}`); }
const press = (at: string, id: string, value?: string) => m.page.evaluate(([at, id, value]) => pretend.says({ t: 'press', at, id, ...(value === undefined ? {} : { value }) }), [at, id, value] as const);
const part = <K extends Part['k']>(x: Paper, id: string, k: K) => { const p = x.parts.find((y) => y.id === id); return p?.k === k ? p as Extract<Part, { k: K }> : undefined; };

test('events: none, then one that’s over its hills, left and joined again from its own page', { timeout: 60_000 }, async () => {
  await go(m.page, EVENTS); await paper(EVENTS, (x) => !!part(x, 'none', 'none'));
  const id = await m.page.evaluate(async () => (await hands.data.call('astra.event.make', { body: { title: 'Head of the lake', kind: 'race', course: 'pass1', starts: new Date(Date.now() + 5 * 36e5).toISOString(), people: [] } } as never) as { id: string }).id); await m.page.evaluate(() => hands.data.refresh((n: string) => n.startsWith('astra.')));
  const x = await paper(EVENTS, (y) => !!part(y, 'event', 'event')), e = part(x, 'event', 'event')!; assert.equal(e.name, 'Head of the lake'); assert.ok(e.heights!.length > 40); assert.ok(e.href!.endsWith(id));
  const at = `/astra/event/${id}`, joined = (y: Paper) => part(y, 'event', 'event')?.acts?.[0]?.id; await go(m.page, at); let one = await paper(at, (y) => !!joined(y)); if (joined(one) === 'out') { await press(at, 'out'); one = await paper(at, (y) => joined(y) === 'in1'); } await press(at, 'in1'); one = await paper(at, (y) => joined(y) === 'out'); assert.ok(part(one, 'in', 'list')!.rows.some((r) => r.title === 'You')); assert.ok(one.acts![0]!.acts!.some((b) => b.label === 'Cancel event'));
});
test('times: a course with nobody on it yet, and another that’s chosen', { timeout: 40_000 }, async () => {
  await go(m.page, TIMES); const x = await paper(TIMES, (y) => !!part(y, 'none', 'none')), c = part(x, 'course', 'pick')!, to = c.items.find((i) => i.id !== c.on)!; assert.equal(x.title, c.items.find((i) => i.id === c.on)!.label); await press(TIMES, 'course', to.id); const y = await paper(TIMES, (z) => z.title === to.label && !!part(z, 'none', 'none')); assert.ok(part(y, 'none', 'none')!.acts![0]!.href!.includes(to.id));
});
test('the second screen says where to open the ride until there is one', { timeout: 40_000 }, async () => { await go(m.page, SECOND); const x = await paper(SECOND, (y) => part(y, 'tv', 'tv')?.title === 'Waiting for your ride.'); assert.match(part(x, 'tv', 'tv')!.big, /\/astra$/); await press(SECOND, 'send'); await m.page.getByRole('dialog').getByText('Send a route to your ride').first().waitFor(); await m.page.keyboard.press('Escape'); });
test('the garage has each colour as itself, and what sets off is at its foot', { timeout: 90_000 }, async () => {
  await go(m.page, GARAGE); let x = await paper(GARAGE, (y) => y.parts.some((p) => p.k === 'model')); const inks = x.parts.filter((p) => p.k === 'paints'); assert.deepEqual(inks.map((p) => p.label), ['Jersey', 'Skin tone', 'Frame colour']); assert.equal(part(x, 'foot', 'acts')!.acts[0]!.kind, 'go'); assert.deepEqual(x.acts ?? [], []);
  const frame = inks[2]!, to = frame.items.find((i) => i.id !== frame.on)!; await press(GARAGE, frame.id, to.id); x = await paper(GARAGE, (y) => y.parts.some((p) => p.k === 'paints' && p.id === frame.id && p.on === to.id)); assert.ok(x.parts.some((p) => p.k === 'model'));
});
