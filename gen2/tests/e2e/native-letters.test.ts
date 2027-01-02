// Lists, letters, notes and what opens over them in an iPhone app that has the rebuilt pages (can.native 14): each is the app's own, whatever state it's in, and every sheet says its shape. With a pretend app, and a real household.
import { after, before, beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright'; import type { Act, Paper, Part } from '../../app/src/native/paper.ts';
import { isPaper } from '../../app/test/native-good.ts'; import { launch } from '../../tools/browser.mjs'; import { PHONE } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import { standIn } from './pretend.ts';
import type {} from './hands.ts';

const OVER = '/~over'; let s: Stack, b: Browser, c: Scene, p: Page;
before(async () => {
  s = await stack({ entry: 'tests/e2e/hands.ts', outside: (u) => outside(u), vars: { live: { MOVES: '' } } }); b = await launch(); c = await scene(s, b, { open: ['maya', 'ada'], context: { ...PHONE } }); p = c.maya.device.page;
  for (const d of [c.maya.device, c.ada.device]) { await d.context.addInitScript(() => { sessionStorage.setItem('pretend.native', '14'); }); await d.context.addInitScript(standIn); }
}, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
let visits = 0; beforeEach(async () => { await c.maya.device.context.setExtraHTTPHeaders({ 'cf-connecting-ip': `203.0.113.${++visits}` }); });
const all = (ps: Part[]): Part[] => ps.flatMap((x) => [x, ...('parts' in x ? all(x.parts ?? []) : [])]), press = (at: string, id: string, value?: string) => p.evaluate(([at, id, value]) => pretend.says({ t: 'press', at, id, ...(value === undefined ? {} : { value }) }), [at, id, value] as const);
const told = (at: string) => p.evaluate((x) => JSON.stringify(pretend.papers[x] ?? null), at);
async function paper(at: string, is: (x: Paper) => boolean = () => true): Promise<Paper> { let was = ''; for (let i = 0; i < 80; i++) { const now = await told(at), x = JSON.parse(now) as Paper | null; if (x && !x.waiting && now === was && is(x)) return x; was = now; await p.waitForTimeout(150); } throw new Error(`Nothing like that at ${at}: ${was.slice(0, 1200)}`); }
/** Opens it, and is what the app's told of it. It's never told there's nothing to draw, which is when the web's own page would be seen. */
const go = async (to: string, is?: (x: Paper) => boolean) => { await p.goto(to); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); return paper(to.split('?')[0]!, is); };

const ids = (at: string) => at.replace(/\{(\w+)\}/g, (_, n: string) => (c.ids as unknown as Record<string, string>)[n]!), kinds = (x: Paper) => x.parts.map((q) => q.k as string);

for (const [at, title, kind] of [['/library?kind=note', /^Notes$/, 'rows'], ['/library?kind=all', /^Everything$/, 'rows'], ['/library/folder/{folder}', /^House$/, 'rows'], ['/library/folder/document_gone', /folder/, ''], ['/space/{home}?show=calendar', /^Calendar$/, 'rows'], ['/space/{home}?show=library', /^In Home$/, 'rows'], ['/space/{home}?show=people', /^People$/, 'rows'], ['/mail/box/sent', /^Sent$/, 'rows'], ['/note/{sealed}', /./, 'write'], ['/people/mail/thr_gone', /./, '']] as const) test(`${at} is the app’s own page`, { timeout: 60_000 }, async () => {
  const x = await go(ids(at)); assert.match(x.title, title, JSON.stringify(x).slice(0, 600)); isPaper(x, true); assert.ok(!kind || kinds(x).includes(kind), kinds(x).join(' ')); assert.doesNotMatch(JSON.stringify(x), /undefined|\[object|NaN|Invalid Date/); assert.deepEqual(c.maya.device.errors.splice(0), []);
});
test('a note that’s too long for the app’s keyboard, or has something in it that it can’t change, is there to be read', { timeout: 90_000 }, async () => {
  const note = async (body: string) => (await c.maya.make({ type: 'document', title: 'Everything about the kitchen', data: { kind: 'note', body } })).id;
  const long = await go(`/note/${await note(Array.from({ length: 1600 }, (_, i) => `<p>Line ${i}. The window is 1,180 wide, the long shelf goes over it, and the tap is the one Hollin Plumbing said.</p>`).join(''))}`); assert.deepEqual(kinds(long).filter((k) => k === 'framed' || k === 'write'), ['framed']); assert.ok(long.parts.some((q) => q.k === 'note' && /too long to change on your iPhone/.test(q.text))); assert.doesNotMatch(JSON.stringify(long), /Line 900/);
  const short = await go(`/note/${await note('<p>The tap is the one Hollin Plumbing said.</p>')}`, (y) => kinds(y).includes('write')); assert.ok(kinds(short).includes('write')); assert.deepEqual(c.maya.device.errors.splice(0), []);
});
test('a note somebody can only look at is there to be read, and says whose it is to change', { timeout: 60_000 }, async () => {
  const id = (await c.maya.make({ type: 'document', title: 'Where we meet', space: c.ids.club, data: { kind: 'note', body: '<h2>Sundays</h2><p>Nine at the bridge.</p>' } } as never)).id; p = c.ada.device.page; try { const x = await go(`/note/${id}`), json = JSON.stringify(x); assert.match(x.title, /Where we meet/); assert.ok(!kinds(x).includes('write'), kinds(x).join(' ')); assert.match(json, /Nine at the bridge/); isPaper(x, true); } finally { p = c.maya.device.page; }
});
test('who can see it is a row for each, with what that comes to, and choosing files isn’t a question', { timeout: 90_000 }, async () => {
  const at = `/file/${c.ids.warranty}`, x = await go(at), act = (y: Paper, label: string) => { const find = (v: unknown): string | undefined => !v || typeof v !== 'object' ? undefined : 'label' in v && v.label === label && 'id' in v ? v.id as string : Object.values(v).map(find).find(Boolean), id = find(y); assert.ok(id, `no ${label}`); return id; };
  await press(at, act(x, 'Who can see it')); const over = await paper(OVER, (y) => y.shape === 'p'), rows = (y: Paper) => all(y.parts).flatMap((q) => q.k === 'list' ? q.rows : []); assert.deepEqual(rows(over).map((r) => [r.title, r.chosen]), [['Only you', true], ['Home', false], ['Ride club', false]]); const named = rows(await paper(OVER, (y) => !!rows(y)[1]?.faces)); assert.deepEqual([named[0]!.glyph, named[1]!.detail, named[1]!.faces!.length, named[2]!.detail], ['lock', 'Tom Reyes', 2, 'Ada Lind and Tom Reyes']);
  await press(OVER, rows(over)[1]!.press!); await paper(OVER, (y) => rows(y)[1]?.chosen === true && /can see it/.test(JSON.stringify(y.parts))); await press(OVER, 'close'); const folder = `/library/folder/${c.ids.folder}`; await go(folder); await press(folder, 'add:files'); assert.equal((await paper(OVER)).shape, 'd'); assert.deepEqual(c.maya.device.errors.splice(0), []);
});
test('one thing in the Bin says what it was and where, and goes back', { timeout: 90_000 }, async () => {
  const id = (await c.maya.make({ type: 'document', title: 'Paint colours', data: { kind: 'note', body: '<p>Warm white.</p>' } })).id; await go(`/note/${id}`); await p.evaluate((x) => hands.data.items.remove(x).saved, id); const x = await go('/bin', (y) => JSON.stringify(y).includes('Paint colours')), row = x.parts.flatMap((q) => q.k === 'gone' ? q.rows : []).find((r) => r.title === 'Paint colours')!;
  await press('/bin', row.id); const over = await paper(OVER), json = JSON.stringify(over); assert.equal(over.title, 'Paint colours'); assert.match(json, /What it was/); assert.match(json, /Put back/); const back = all(over.parts).flatMap((q) => q.k === 'acts' ? q.acts : []).find((a) => a.label === 'Put back')!; await press(OVER, back.id); await paper('/bin', (y) => !JSON.stringify(y).includes('Paint colours')); assert.deepEqual(c.maya.device.errors.splice(0), []);
});
