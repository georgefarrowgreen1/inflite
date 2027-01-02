// What opens over a file, a person, a trip, a space, a letter, a chat and a group in an iPhone app that has the rebuilt pages (can.native 14): each sheet is the app's own, with the shape it was drawn with, and shuts again. With a pretend app, a real household, and Chat's real service behind the chats. Nobody in it is real.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright'; import type { Act, Paper } from '../../app/src/native/paper.ts';
import { isPaper } from '../../app/test/native-good.ts'; import { launch } from '../../tools/browser.mjs'; import { ADA, MAYA, TOM, place, town } from './chat-whole.ts'; import { PHONE } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack } from './stack.ts'; import { standIn } from './pretend.ts';
import type {} from './hands.ts';

const OVER = '/~over', BAD = /undefined|\[object|NaN|Invalid Date/;
/** What's pressed, what the sheet's called, and its shape: '' for one that's laid out plainly, as a menu is, or somebody and what can be done about them. */
type Want = readonly [press: string | RegExp, title: RegExp, shape: string];
const acts = (v: unknown): Act[] => !v || typeof v !== 'object' ? [] : [...('id' in v && 'label' in v && !('value' in v) ? [v as Act] : []), ...('press' in v && typeof v.press === 'string' ? [{ id: v.press, label: 'title' in v ? String(v.title) : '' } as Act] : []), ...Object.values(v).flatMap(acts)];
function hand(p: Page) {
  const told = (at: string) => p.evaluate((x) => pretend.papers[x] ?? null, at) as Promise<Paper | null>, press = (at: string, id: string, value?: string) => p.evaluate(([at, id, value]) => pretend.says({ t: 'press', at, id, ...(value === undefined ? {} : { value }) }), [at, id, value] as const);
  const once = async (at: string, good: (x: Paper) => unknown = () => true): Promise<Paper> => { let was = '', x: Paper | null = null; for (let i = 0; i < 100; i++) { x = await told(at); const now = JSON.stringify(x); if (x && !x.waiting && now === was && good(x)) return x; was = now; await p.waitForTimeout(150); } assert.fail(`${at} stayed as ${JSON.stringify(x)?.slice(0, 900)}`); };
  const shut = async () => { await press(OVER, 'close'); for (let i = 0; i < 40; i++) { if (!await told(OVER) && !await p.evaluate(() => !!document.querySelector('dialog[open]'))) return; await p.waitForTimeout(100); } assert.fail('it stayed open'); };
  /** Every one of them in turn, and all that's wrong with any of them at once. */
  const each = async (at: string, wants: readonly Want[]) => {
    const wrong: string[] = []; await once(at); for (const [what, title, shape] of wants) { const find = (x: Paper) => acts(x).find((a) => typeof what === 'string' ? a.id === what : what.test(a.label)), a = await once(at, find).then(find, () => undefined); if (!a) { wrong.push(`${what}: not there`); continue; }
      await press(at, a.id); const x = await once(OVER, (y) => title.test(y.title)).catch(async () => null); if (!x) { wrong.push(`${what}: ${JSON.stringify(await told(OVER))?.slice(0, 300)}`); if (await told(OVER)) await shut(); continue; }
      try { isPaper(x); } catch (e) { wrong.push(`${what}: ${String(e).slice(0, 200)}`); } if ((x.shape ?? '') !== shape) wrong.push(`${what}: its shape is “${x.shape ?? ''}” [${x.parts.map((q) => q.k).join(' ')}]`); const bad = BAD.exec(JSON.stringify(x)); if (bad) wrong.push(`${what}: says ${bad[0]}`); await shut(); }
    assert.deepEqual(wrong, [], `\n${at}\n  ${wrong.join('\n  ')}\n`);
  };
  return { told, press, once, shut, each };
}
/** An app at 14, before the page opens. */
const app = async (c: { addInitScript(f: () => void): Promise<unknown> }) => { await c.addInitScript(() => { sessionStorage.setItem('pretend.native', '14'); }); await c.addInitScript(standIn); };

test('over what’s kept, people, a trip, a space and letters', { timeout: 420_000 }, async (t) => {
  const s = await stack({ entry: 'tests/e2e/hands.ts', outside: (u) => outside(u), vars: { live: { MOVES: '' } } }); let b: Browser | undefined; try {
    b = await launch(); const c: Scene = await scene(s, b, { open: ['maya'], context: { ...PHONE } }), d = c.maya.device, p = d.page, { press, once, each } = hand(p); await app(d.context); let n = 0;
    const go = async (to: string) => { await d.context.setExtraHTTPHeaders({ 'cf-connecting-ip': `203.0.113.${++n}` }); await p.goto(to); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); return to.split('?')[0]!; }, over = (name: string, to: string, wants: readonly Want[]) => t.test(name, { timeout: 120_000 }, async () => { await each(await go(to), wants); assert.deepEqual(d.errors.splice(0), []); });
    await over('a file', `/file/${c.ids.warranty}`, [[/^Who can see it$/, /^Who can see this\?$/, 'p'], [/^Change$/, /^Change file$/, 'f'], [/^Replace it$/, /^Replace/, 'd'], [/^Earlier versions$/, /^Earlier versions$/, 'c'], [/^Make a copy$/, /copy/i, 'f'], [/^Link something$/, /./, 'i']]);
    await over('somebody', `/people/${c.ids.tomPerson}`, [['plan', /^New event$/, 'f'], ['edit', /./, 'f'], ['join', /./, 'i'], ['report', /^Report/, 'f']]);
    await over('a trip', `/trip/${c.ids.lisbon}`, [[/^Add to the trip$/, /^Add to the trip$/, 'c'], [/^Flight to Lisbon$/, /^Change booking$/, 'f'], [/^Who can see it$/, /^Who can see this trip\?$/, 'p']]);
    await over('who’s in a space', `/space/${c.ids.home}?show=people`, [[/^Tom Reyes$/, /^Tom Reyes$/, ''], ['ask', /^Invite someone/, 'f'], ['name', /^Rename Home$/, 'f'], ['leave', /^Leave Home\?$/, 'q'], ['close', /^Close Home\?$/, 'q']]);
    await over('Mail’s own settings', '/settings/mail', [[/^Signature$/, /^Signature$/, 'f']]);
    const box = await c.maya.ok('mail.list' as never, '/v2/mail/threads?box=inbox') as unknown as { threads: { id: string; subject: string }[] }; assert.ok(box.threads.length, 'there’s a letter to open');
    await over('a letter', `/mail/${box.threads[0]!.id}`, [[/^Later$/, /./, 'w'], [/nobody answers$/i, /./, 'w'], [/^(More from|Mail from|About) /, /./, 'c']]);
  } finally { await b?.close(); await s.stop(); }
});
test('over a chat, a group and People', { timeout: 420_000 }, async (t) => {
  const on = await place(); try {
    const w = await town(), m = await on.on(w.w, MAYA, { hand: true }); await app(m.context()); const tom = await w.w.pair(MAYA, TOM), his = await w.on(TOM); await w.w.pair(MAYA, ADA); await w.w.pair(TOM, ADA); await his.h.say(tom, { t: 'Nine at the bridge?' });
    const group = await his.h.group('Sunday riders', [MAYA, ADA]), { each } = hand(m); await his.h.say(group, { t: 'Who’s in?' }); const over = (name: string, to: string, wants: readonly Want[]) => t.test(name, { timeout: 120_000 }, async () => { await m.at(to); await each(to, wants); });
    await over('People', '/people', [['chat', /./, 'p'], ['group', /./, 'p'], ['person', /^New person$/, 'f']]);
    await over('about somebody', `/people/chat/${tom}/about`, [['plan:times', /./, 'f'], ['end', /./, 'q'], ['block', /^Block/, 'q'], ['report', /^Report/, 'f']]);
    await over('about a group', `/people/group/${group}/about`, [['add', /./, 'p'], ['name', /./, 'f'], ['picture', /./, 'd'], ['leave', /^Leave/, 'q'], [/^Tom Reyes/, /^Tom Reyes$/, '']]);
    await his.gone(); w.end(); await m.done();
  } finally { await on.shut(); }
});
