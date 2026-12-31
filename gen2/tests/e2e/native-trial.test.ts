// Trying Ask out, in the iPhone app, from the web page's side: a pretend app with a pretend model.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, writeFileSync } from 'node:fs';
import type { Browser, Page } from 'playwright'; import type { Paper } from '../../app/src/native/paper.ts';
import { launch } from '../../tools/browser.mjs'; import { PHONE } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts';
import type {} from './hands.ts';

interface Says { do: string; path?: string; paper?: Paper }
interface Given { heard: Says[]; papers: Record<string, Paper | null>; slow: number; says(d: object): void }
declare global { var tryout: Given }
const standIn = (native: string) => {
  const hello = { v: 1, app: { version: '3.77.1', build: '9' }, ios: '27.0', can: { health: false, model: 'ready', native: 11, mind: { size: 'large', room: 32768, name: 'Pretend' } }, native, pass: null, health: 'off', notices: 'off', waiting: 0 } as Record<string, unknown>;
  const tryout: Given = globalThis.tryout = { heard: [], papers: {}, slow: 30, says: (detail) => { dispatchEvent(new CustomEvent('inflite:native', { detail })); } };
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: Says & { on?: boolean; id?: string; account?: string; expires?: string }) => {
    m = JSON.parse(JSON.stringify(m)) as typeof m; tryout.heard.push(m); if (m.do === 'native.paper') tryout.papers[m.paper!.at] = m.paper!; if (m.do === 'native.none') tryout.papers[m.path!] = null;
    if (m.do === 'native.use') hello.native = m.on ? 'on' : 'off'; if (m.do === 'token.set') hello.pass = { account: m.account, id: m.id, expires: m.expires };
    if (m.do === 'mind.run') { await new Promise((ok) => { setTimeout(ok, tryout.slow); }); const r = { title: 'I don’t know', says: 'That isn’t there.', blocks: [], next: [] }; tryout.says({ t: 'wrote', id: m.id, text: JSON.stringify(r) }); return { text: '', json: JSON.stringify(r) }; }
    return m.do === 'hello' || m.do === 'native.use' || m.do === 'token.set' ? JSON.parse(JSON.stringify(hello)) as unknown : m.do === 'shares.take' ? { shares: [] } : null;
  } } } } });
};
const OUT = process.env.SHOTS ?? '/tmp/inflite2-native-trial', AT = '/settings/iphone/ask';
let s: Stack, b: Browser, c: Scene, p: Page;
before(async () => { mkdirSync(OUT, { recursive: true }); s = await stack({ entry: 'tests/e2e/hands.ts', outside }); b = await launch(); c = await scene(s, b, { open: ['maya'], context: { ...PHONE } }); p = c.maya.device.page; await c.maya.device.context.addInitScript(standIn, process.env.NATIVE ?? 'on'); await c.maya.device.context.grantPermissions(['clipboard-read', 'clipboard-write']); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
const go = async (to: string) => { await p.goto(to); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); };
async function paper(path: string, name: string, ok: (x: Paper) => boolean = () => true): Promise<Paper> { for (let i = 0; ; i++) { const it = await p.evaluate((at) => tryout.papers[at], path); if (it && ok(it)) { writeFileSync(`${OUT}/${name}.json`, JSON.stringify(it, null, 1)); return it; } if (i > 120) { console.log(JSON.stringify(it)?.slice(0, 1500), await p.locator('body').innerText()); assert.fail(`no ${name}`); } await p.waitForTimeout(100); } }
const all = (x: Paper) => JSON.stringify(x), shot = async (name: string) => { for (const colorScheme of ['light', 'dark'] as const) { await p.emulateMedia({ colorScheme }); await p.waitForTimeout(150); await p.screenshot({ path: `${OUT}/${name}-${colorScheme}.png`, fullPage: true }); } };
const press = (path: string, label: string) => p.evaluate(([at, label]) => { let id = ''; JSON.stringify(tryout.papers[at!], (_, v: { id?: string; label?: string }) => { if (v && v.label === label && v.id) id = v.id; return v as unknown; }); if (!id) throw new Error(`no ${label}`); tryout.says({ t: 'act', path: at, id }); }, [path, label]);
test('it’s in Settings, This iPhone, and goes to a page of its own', { timeout: 60_000 }, async () => { await go('/settings/iphone'); const x = await paper('/settings/iphone', 'iphone', (x) => all(x).includes('Try Ask out')); assert.match(all(x), /"href":"\/settings\/iphone\/ask"/); await shot('iphone');
  // (both of Ask's own switches do what they say, and are still so after)
  for (const [name, key] of [['Offer things itself', 'ask:first'], ['Use what Ask remembers', 'ask:known']] as const) { const sw = p.getByRole('switch', { name }).filter({ visible: true }).last(); assert.ok(await sw.isChecked(), name); await sw.click(); await p.waitForFunction((k) => localStorage.getItem(k) === 'no', key); }
  await p.reload(); await paper('/settings/iphone', 'iphone-off', (x) => all(x).includes('Use what Ask remembers')); assert.equal(await p.getByRole('switch', { name: 'Offer things itself' }).filter({ visible: true }).last().isChecked(), false); await p.evaluate(() => { localStorage.removeItem('ask:first'); localStorage.removeItem('ask:known'); }); });
test('begun with one press, shows how far it’s got, stops, and says what it came to', { timeout: 90_000 }, async () => {
  await go(AT); const x = await paper(AT, 'ready', (x) => all(x).includes('ten minutes')); assert.equal(x.title, 'Try Ask out'); await shot('ready'); await p.evaluate(() => { tryout.slow = 250; });
  await p.getByRole('button', { name: 'Try Ask out' }).filter({ visible: true }).last().click(); await paper(AT, 'going', (x) => /"k":"going"/.test(all(x)) && /Question [3-9] of/.test(all(x))); await shot('going');
  await p.getByRole('button', { name: 'Stop' }).filter({ visible: true }).last().click(); await paper(AT, 'stopped', (x) => /Stopped before/.test(all(x))); await p.evaluate(() => { tryout.slow = 1; });
  await p.getByRole('button', { name: 'Try it again' }).filter({ visible: true }).last().click(); await paper(AT, 'done', (x) => /of \d+ right"/.test(all(x)) && !/Stopped before/.test(all(x))); await shot('done');
  await p.getByRole('button', { name: 'Copy' }).filter({ visible: true }).last().click(); const t = await p.evaluate(() => navigator.clipboard.readText()); writeFileSync(`${OUT}/copied.txt`, t); assert.match(t, /^Trying Ask out/); assert.deepEqual(c.maya.device.errors, []);
  await p.reload(); await paper(AT, 'kept', (x) => /of \d+ right"/.test(all(x)));
});
