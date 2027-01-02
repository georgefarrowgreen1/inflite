import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser, Page } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { PHONE } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import { standIn } from './pretend.ts'; import type {} from './hands.ts';
import { ADA, MAYA, TOM, place, town, type Place } from './chat-whole.ts';
const OVER = '/~over'; type Any = any;
class Out extends Array<string> { override push(...x: string[]) { for (const y of x) process.stdout.write(`CRAWL ${y}\n`); return super.push(...x); } }
setTimeout(() => { process.stdout.write('CRAWL out of time\n'); process.exit(1); }, 480_000);
async function crawl(p: Page, to: string, out: string[], skip = /^$/) {
  const at = to.split('?')[0]!, told = async (x: string): Promise<Any> => p.evaluate((y) => (globalThis as Any).pretend.papers[y] ?? null, x), settle = async () => { let was = ''; for (let i = 0; i < 60; i++) { const now = JSON.stringify(await told(at)); if (now !== 'null' && now === was && !JSON.parse(now).waiting) return JSON.parse(now); was = now; await p.waitForTimeout(150); } return null; };
  const open = async () => { await p.goto(to).catch(() => {}); return settle(); }; let x = await open(); if (!x) { out.push(`${to}: NO PAPER ${await p.evaluate(() => document.querySelector('#main')?.textContent?.slice(0, 200))}`); return; }
  const found = new Map<string, string>(), go = (v: Any) => { if (!v || typeof v !== 'object') return; if (Array.isArray(v)) return v.forEach(go); if (typeof v.id === 'string' && typeof v.label === 'string' && !v.href && !v.acts && !v.off) found.set(v.id, v.label); if (typeof v.press === 'string') found.set(v.press, v.title ?? v.label ?? ''); Object.values(v).forEach(go); }; go(x);
  out.push(`${to}: ${found.size} acts`);
  for (const [id, label] of found) { if (skip.test(id) || /^(choose|newest|read|more$|again|undo|because|bin:|folder:|call|send:0|type:|write:|press:(Move |Take out|Undo|Close|Send$))/.test(id) || /^(Remove|Bin|Archive|Spam|Delete)$/.test(label)) continue; if (!JSON.stringify(await told(at) ?? '').includes(JSON.stringify(id))) await open(); if (!JSON.stringify(await told(at) ?? '').includes(JSON.stringify(id))) { out.push(`  ${id} | ${label} GONE`); continue; } 
    try { await p.evaluate(([a, i]) => (globalThis as Any).pretend.says({ t: 'press', at: a, id: i }), [at, id] as const); let over: Any = null, dom = ''; for (let i = 0; i < 9; i++) { await p.waitForTimeout(150); dom = await p.evaluate(() => { const d = [...document.querySelectorAll('dialog[open], [role="menu"]')].filter((e) => (e as HTMLElement).getClientRects().length).at(-1); return d ? `${d.className} ${(d.querySelector('h2')?.textContent ?? '').slice(0, 50)}` : ''; }); over = await told(OVER); if (dom && over && !over.waiting) break; }
      if (dom || over) { await p.waitForTimeout(250); over = await told(OVER); const bad = over ? (JSON.stringify(over).match(/undefined|\[object|NaN|Invalid Date/) ?? [''])[0] : ''; out.push(`  ${id} | ${label} => ${over ? `"${over.title}" shape=${over.shape ?? '-'}${over.menu ? ' menu' : ''} ${over.parts.map((q: Any) => q.k).join(',')}` : `WEB ${dom}`} ${bad}`);
        await p.evaluate(() => (globalThis as Any).pretend.says({ t: 'press', at: '/~over', id: 'close' })); for (let i = 0; i < 10 && await p.evaluate(() => !!document.querySelector('dialog[open]')); i++) await p.waitForTimeout(120); if (await p.evaluate(() => !!document.querySelector('dialog[open]'))) { out.push('    (stayed open)'); await open(); } }
      else out.push(`  ${id} | ${label} => nothing over it, at ${await p.evaluate(() => location.pathname)}`);
      if (await p.evaluate(() => location.pathname) !== at) await open();
    } catch (e) { out.push(`  ${id} | ${label} THREW ${String(e).slice(0, 120)}`); await open(); } }
}
const groups: Record<string, (c: Scene, x: Any) => string[]> = {
  aone: (c, x) => ['/people', `/people/${c.ids.tomPerson}`, `/people/${c.ids.nan}`, `/file/${c.ids.warranty}`, '/mail'],
  cthree: (_, x) => x.threads.slice(0, 2).map((t: Any) => `/mail/${t.id}`),
  dfour: (_, x) => [...x.threads.slice(2, 5).map((t: Any) => `/mail/${t.id}`)] };
for (const [name, pages] of Object.entries(groups)) test(`crawl ${name}`, async () => {
  const s: Stack = await stack({ entry: 'tests/e2e/hands.ts', outside: (u) => outside(u), vars: { live: { MOVES: '' } } }), b: Browser = await launch(), c: Scene = await scene(s, b, { open: ['maya'], context: { ...PHONE } }), p = c.maya.device.page, out = new Out(); await c.maya.device.context.addInitScript(() => { sessionStorage.setItem('pretend.native', '14'); }); await c.maya.device.context.addInitScript(standIn);
  let visits = 0; const box: Any = await c.maya.ok('mail.list' as never, '/v2/mail/threads?box=inbox&apart=1').catch((e) => { out.push(String(e).slice(0, 200)); return {}; }), threads = [...(box.threads ?? []), ...(box.strangers ?? [])] as Any[]; const spare = (await c.maya.make({ type: 'document', title: 'Paint', data: { kind: 'note', body: '<p>Warm white</p>' } } as never)).id;
  for (const to of pages(c, { threads, spare })) { await c.maya.device.context.setExtraHTTPHeaders({ 'cf-connecting-ip': `203.0.113.${++visits}` }); await crawl(p, to, out).catch((e) => out.push(`${to} THREW ${String(e).slice(0, 200)}`)); }
  out.push(`errors ${JSON.stringify(c.maya.device.errors.splice(0)).slice(0, 1500)}`); process.exit(1);
});
test('crawl chats', async () => {
  const on: Place = await place(), out = new Out(), t = await town(), m = await on.on(t.w, MAYA, { hand: true }), tom = await t.w.pair(MAYA, TOM), his = await t.on(TOM); await m.context().addInitScript(() => { sessionStorage.setItem('pretend.native', '14'); }); await m.context().addInitScript(standIn); await his.h.say(tom, { t: 'Nine at the bridge?' });
  await t.w.pair(MAYA, ADA); await t.w.pair(TOM, ADA); const group: string = await his.h.group('Sunday riders', [MAYA, ADA] as never) as never; await his.h.say(group, { t: 'Hello all' });
  for (const to of [`/people/group/${group}/about`, `/people/chat/${tom}/about`, '/people', `/people/chat/${tom}`, `/people/group/${group}`]) await crawl(m as never, to, out, /^(call|chosen)/).catch((e) => out.push(`${to} THREW ${String(e).slice(0, 200)}`));
  process.exit(1);
});
