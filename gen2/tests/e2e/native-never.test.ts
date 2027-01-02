// Whoever's signed in to the iPhone app never sees the web's own page: at every address there is (app/src/router.ts), whatever becomes of what makes it. The app shows this page where it's told there's none for an address
// (`native.none`), or is told nothing of it for six seconds, so neither's ever so.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright'; import type { Paper } from '../../app/src/native/paper.ts'; import { MOST } from '../../app/src/native/paper.ts'; import type { Maker } from '../../app/src/native/made.ts';
import { launch } from '../../tools/browser.mjs'; import { PHONE } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './never.ts';

type Way = 'late' | 'throws' | 'null' | 'big' | 'refused' | 'lost';
interface Told { at: string; none: boolean; stands: boolean; waits: boolean; size: number; title: string; words: string }
declare global { var neverTold: Told[]; var toldAt: string; /** what it has for each address: none is null */ var holds: Record<string, Told | null>; var refuses: boolean; var mended: boolean }
/** The app that's out now: it draws every page, and has none of what it's told is `refuses` but what stands in for a page. */
const standIn = () => {
  const hello = { v: 1, app: { version: '3.85.0', build: '34.1' }, ios: '27.0', can: { health: false, model: 'cannot', native: 13 }, native: sessionStorage.getItem('pretend.off') ?? 'on', pass: null, health: 'off', notices: 'off', waiting: 0 } as Record<string, unknown>; Object.assign(globalThis, { neverTold: [], toldAt: '', holds: {}, refuses: false });
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: { do: string; path?: string; paper?: Paper; on?: boolean; id?: string; account?: string; expires?: string }) => {
    m = JSON.parse(JSON.stringify(m)) as typeof m; if (m.do === 'native.at') toldAt = m.path!; const hear = (x: Told) => { neverTold.push(x); holds[x.at] = x.none ? null : x; }; if (m.do === 'native.none') hear({ at: m.path!, none: true, stands: false, waits: false, size: 0, title: '', words: '' });
    if (m.do === 'native.paper') { const x = m.paper!, stands = x.parts.some((y) => y.id === 'stand'), words = JSON.stringify(x), size = new TextEncoder().encode(words).length; if (refuses && !stands && !x.waiting || size > 256 * 1024 || !/^\/(?!\/)[A-Za-z0-9_.:~%@+/-]{0,511}$/.test(x.at)) throw new Error('wrong'); hear({ at: x.at, none: false, stands, waits: !!x.waiting, size, title: x.title, words: words.slice(0, 600) }); }
    if (m.do === 'token.set') hello.pass = { account: m.account, id: m.id, expires: m.expires }; if (m.do === 'native.use') hello.native = m.on ? 'on' : 'off';
    return ['hello', 'token.set', 'native.use'].includes(m.do) ? JSON.parse(JSON.stringify(hello)) as unknown : m.do === 'shares.take' ? { shares: [] } : null;
  } } } } });
};
let s: Stack, b: Browser, c: Scene, p: Page;
before(async () => { s = await stack({ entry: 'tests/e2e/never.ts', outside: (u) => outside(u), vars: { live: { MOVES: '' } } }); b = await launch(); c = await scene(s, b, { open: ['maya'], context: { ...PHONE } }); p = c.maya.device.page; await c.maya.device.context.addInitScript(standIn); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });

/** Opens InFlite with everything that makes a page made to go wrong in one way. The waits are short, so that each address is soon over. */
async function opened(way: Way | null): Promise<void> {
  await p.goto('/'); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in' && neverTold.some((x) => x.at === '/' && !x.waits)); if (!way) return;
  await p.evaluate((way) => {
    Object.assign(never.WAITS, { quiet: 120, late: 500, long: 1000, unread: 120, sheet: 120 }); refuses = way === 'refused';
    const big = { title: 'So much', look: 'plain' as const, parts: [{ id: 'l', k: 'list' as const, rows: Array.from({ length: 3000 }, (_, i) => ({ id: `r${i}`, title: `Row ${i} ${'x'.repeat(100)}` })) }] }, { useEffect } = never;
    const Is: Maker = ({ say }) => { if (way === 'throws') throw new Error('made to'); useEffect(() => { if (way === 'null') say(null); if (way === 'big') say(big); if (way === 'refused') say({ title: 'Odd', look: 'plain', parts: [{ id: 'x', k: 'list', rows: [] }] }); }, []); return null; };
    for (const k of Object.keys(never.PAGES) as (keyof typeof never.PAGES)[]) never.PAGES[k] = way === 'lost' ? () => Promise.reject(new Error('no file')) : () => Promise.resolve({ default: Is });
  }, way);
}
/** An address of each sort: with something real there, where there's something in the scene, and with nothing. */
const every = (all: string[]): string[] => { const { ids } = c, real: Record<string, string> = { '/item/:id': ids.dinner, '/people/:id': ids.nan, '/note/:id': ids.note, '/list/:id': ids.packing, '/file/:id': ids.warranty, '/trip/:id': ids.lisbon, '/space/:id': ids.home, '/library/folder/:folder': ids.folder, '/fitness/routes/:id': ids.route };
  return [...new Set(all.map((w) => w.replace(/[:*]\w+/g, (x) => x === ':date' || x === ':day' ? '2031-05-06' : x === ':year' ? '2026' : x === ':rest' || x === '*rest' ? 'somewhere' : real[w] ?? 'nothing_1')))]; };
/** Those that are for somebody who isn't signed in, or to sign another device in: a page of steps, which the app has one of its own for or has never covered. */
const STEPS = ['/welcome', '/join', '/signin', '/recover', '/undo', '/welcome/back', '/welcome/stop'];

const SAYS: Record<Way, string> = { late: 'never says anything', throws: 'goes wrong', null: 'has nothing to say', big: 'says more than the app can be given', refused: 'says what the app won’t have', lost: 'never comes' };
for (const way of Object.keys(SAYS) as Way[]) test(`what makes each page ${SAYS[way]}: the app has something to show at every address, and never the web’s own`, { timeout: 400_000 }, async () => {
  await opened(way); const all = every(await p.evaluate(() => never.ways.map((w) => w.at))).filter((x) => !STEPS.includes(x)), wrong: string[] = []; assert.ok(all.length > 60);
  for (const at of all) {
    const got = await p.evaluate(async (at) => {
      neverTold.length = 0; dispatchEvent(new CustomEvent('inflite:native', { detail: { t: 'go', url: at } })); const from = performance.now(), wait = (ms: number) => new Promise((r) => setTimeout(r, ms)); let first = 0;
      while (performance.now() - from < 4000) { await wait(25); const has = holds[toldAt]; if (has && !first) first = performance.now() - from; if (has && performance.now() - from > 250 && !has.waits) break; if (first && performance.now() - from > 1300) break; }
      return { at: toldAt, first, has: holds[toldAt] ?? null, neverTold: neverTold.slice(), state: hands.data.state.value };
    }, at);
    if (got.state !== 'in') { wrong.push(`${at}: signed out`); await opened(way); continue; } const nones = got.neverTold.filter((x) => x.none && x.at !== '/~over'), here = got.neverTold.filter((x) => x.at === got.at && !x.none);
    if (nones.length) wrong.push(`${at}: there’s none for ${nones.map((x) => x.at).join(', ')}`); if (!got.has) wrong.push(`${at} (${got.at}): nothing said`); else if (got.first > 3000) wrong.push(`${at}: first said after ${Math.round(got.first)} ms`); if (here.some((x) => !x.title.trim())) wrong.push(`${at}: no name`); if (here.some((x) => x.size > MOST)) wrong.push(`${at}: too big`);
  }
  assert.deepEqual(wrong, []); const counted = await p.evaluate(() => never.missed()); assert.doesNotMatch(JSON.stringify(counted), /nothing_1|itm_|per_|2031/, 'what’s counted says which page it was');
});
test('a page that went wrong is tried again from the app, and is there once it can be', { timeout: 60_000 }, async () => {
  await opened(null); await p.evaluate(() => { const real = never.PAGES['/money']!; const no = new Error('no file'); mended = false; never.PAGES['/money'] = () => mended ? real() : Promise.reject(no); neverTold.length = 0; dispatchEvent(new CustomEvent('inflite:native', { detail: { t: 'go', url: '/money' } })); });
  await p.waitForFunction(() => neverTold.some((x) => x.at === '/money' && x.stands && !x.waits)); const x = (await p.evaluate(() => neverTold.filter((x) => x.at === '/money').at(-1)!)); assert.equal(x.title, 'Money'); assert.match(x.words, /This couldn’t be opened/); assert.match(x.words, /stand:again/);
  await p.evaluate(() => { mended = true; dispatchEvent(new CustomEvent('inflite:native', { detail: { t: 'press', at: '/money', id: 'stand:again' } })); }); await p.waitForFunction(() => { const x = neverTold.filter((x) => x.at === '/money').at(-1); return !!x && !x.none && !x.stands && !x.waits; }, undefined, { timeout: 20_000 }); assert.ok(!await p.evaluate(() => neverTold.some((x) => x.none && x.at !== '/~over')));
});
test('where the app’s own pages had been turned off, they’re back on, and Settings has nothing to turn them off with', { timeout: 60_000 }, async () => {
  await p.evaluate(() => sessionStorage.setItem('pretend.off', 'off')); await p.goto('/settings'); await p.waitForFunction(() => neverTold.some((x) => x.at === '/settings' && !x.waits)); await p.goto('/settings/iphone').catch(() => {}); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); assert.equal(await p.getByText('Pages drawn by this iPhone').count(), 0); await p.evaluate(() => sessionStorage.removeItem('pretend.off'));
});
