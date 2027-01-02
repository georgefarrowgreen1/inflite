// Lists, letters, notes and what opens over them in an iPhone app that has the rebuilt pages (can.native 14): each is the app's own, whatever state it's in, and every sheet says its shape. With a pretend app, and a real household.
import { after, before, beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright'; import type { Act, Paper, Part } from '../../app/src/native/paper.ts';
import { launch } from '../../tools/browser.mjs'; import { PHONE } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import { standIn } from './pretend.ts';
import type {} from './hands.ts';

const OVER = '/~over'; let s: Stack, b: Browser, c: Scene, p: Page;
before(async () => {
  s = await stack({ entry: 'tests/e2e/hands.ts', outside: (u) => outside(u), vars: { live: { MOVES: '' } } }); b = await launch(); c = await scene(s, b, { open: ['maya'], context: { ...PHONE } }); p = c.maya.device.page;
  await c.maya.device.context.addInitScript(() => { sessionStorage.setItem('pretend.native', '14'); }); await c.maya.device.context.addInitScript(standIn);
}, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
let visits = 0; beforeEach(async () => { await c.maya.device.context.setExtraHTTPHeaders({ 'cf-connecting-ip': `203.0.113.${++visits}` }); });
const all = (ps: Part[]): Part[] => ps.flatMap((x) => [x, ...('parts' in x ? all(x.parts ?? []) : [])]), press = (at: string, id: string, value?: string) => p.evaluate(([at, id, value]) => pretend.says({ t: 'press', at, id, ...(value === undefined ? {} : { value }) }), [at, id, value] as const);
const told = (at: string) => p.evaluate((x) => JSON.stringify(pretend.papers[x] ?? null), at);
async function paper(at: string, is: (x: Paper) => boolean = () => true): Promise<Paper> { let was = ''; for (let i = 0; i < 80; i++) { const now = await told(at), x = JSON.parse(now) as Paper | null; if (x && !x.waiting && now === was && is(x)) return x; was = now; await p.waitForTimeout(150); } throw new Error(`Nothing like that at ${at}: ${was.slice(0, 1200)}`); }
const go = async (to: string, is?: (x: Paper) => boolean) => { await p.goto(to); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); return paper(to.split('?')[0]!, is); };

const pressed = (x: unknown): (Act & { title?: string })[] => !x || typeof x !== 'object' ? [] : Array.isArray(x) ? x.flatMap(pressed) : [...('press' in x && typeof x.press === 'string' ? [{ id: x.press, label: (x as { title?: string }).title ?? x.press }] : []), ...('id' in x && 'label' in x && !('href' in x) && !('acts' in x) && !('k' in x) && typeof x.id === 'string' ? [x as Act] : []), ...Object.values(x).flatMap(pressed)];
for (const [n, at] of ['/library', '/note/{note}', '/file/{warranty}', '/trip/{lisbon}', '/space/{home}', '/bin', '/people', '/people/{tomPerson}', '/library/folder/{folder}', '/mail', '/mail/new', '/note/{sealed}', '/space/{home}?show=people', '/mail/box/sent', '/route/{route}', '/settings/mail'].entries()) test(`crawl-${n}-`, { timeout: 500_000 }, async () => {
  const i = c.ids as unknown as Record<string, string>, out: string[] = [], to = at.replace(/\{(\w+)\}/, (_, n: string) => i[n]!), bare = to.split('?')[0]!, seen = new Set<string>(); const x = await go(to);
  const again = async () => { await c.maya.device.context.setExtraHTTPHeaders({ 'cf-connecting-ip': `203.0.114.${++visits}` }); await go(to).catch(() => {}); };
  out.push(`== ${at} ${x.title} [${x.parts.map((q) => q.k).join(' ')}]`);
  for (const a of pressed(x)) { const key = a.label.slice(0, 40); if (seen.has(key) || a.sure || a.off || /Sign out|Download|Print/.test(a.label)) continue; seen.add(key); await press(bare, a.id); await p.waitForTimeout(900); const o = JSON.parse(await told(OVER)) as Paper | null, path = await p.evaluate(() => location.pathname);
    if (o) { out.push(`  ${key} (${a.id.slice(0, 30)}) -> ${o.shape ?? '-'} "${o.title}" [${all(o.parts).map((q) => q.k).join(' ')}] ${pressed(o).map((y) => y.label.slice(0, 18)).slice(0, 6).join('|')}`); await press(OVER, 'close'); await p.waitForTimeout(500); if (JSON.parse(await told(OVER))) await again(); } else if (await p.evaluate((q) => pretend.papers[q] === null && !!document.querySelector('dialog[open]'), OVER)) { out.push(`  ${key} -> WEB`); await again(); }
    if (path !== bare) { out.push(`  ${key} went to ${path}`); await again(); } }
  assert.fail(`\n${out.join('\n')}`);
});
