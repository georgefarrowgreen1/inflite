// Astra in the iPhone app: a trainer that the app joins, ridden by the real engine, and the ride on the TV with the phone as its controls. The app's a stand-in on the other side
// of the bridge, with a trainer that's always pedalled at 200 watts.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import { astra, clear, go, heading, press, ridden, rides, until, type Astra, type Maya } from './astra-hands.ts';

interface Heard { do: string; how?: string; on?: boolean; grade?: number; watts?: number; free?: true; path?: string; key?: string; jpeg?: string; paper?: { at: string; title: string; says?: string; parts: { id: string; k: string; acts?: { id: string }[]; items?: { value: string }[]; rows?: { id: string; title: string; detail?: string; acts?: { id: string }[] }[] }[] } }
interface AstraApp { heard: Heard[]; tv: { here: boolean; on: boolean }; aim: object | undefined; state: 'found' | 'on'; says(d: object): void }
const ID = '6f1c1f0e-3a54-4c55-9f1c-0d4b8a1f2c33';
const standIn = (id: string) => {
  const hello = { v: 1, app: { version: '2.1.1', build: '9' }, ios: '26.1', can: { health: false, model: 'none', ride: true, native: 1, trainer: true }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 }, app: AstraApp = { heard: [], tv: { here: false, on: false }, aim: undefined, state: 'found', says: (detail) => { dispatchEvent(new CustomEvent('inflite:native', { detail })); } };
  const now = () => ({ found: [{ id, name: 'Kestrel 5', state: app.state, steers: true }], ...(app.state === 'on' && { watts: 200, cadence: 88, speed: 31, range: [25, 1500], ...(app.aim && { aim: app.aim }) }) });
  setInterval(() => { if (app.state === 'on') app.says({ t: 'trainer', now: now() }); }, 250);
  const does: Record<string, (m: Heard) => unknown> = {
    trainer: (m) => { if (m.how === 'use') app.state = 'on'; if (m.how === 'aim') app.aim = m.free ? undefined : m.watts === undefined ? { grade: m.grade } : { watts: m.watts }; return now(); }, 'ride.sensors': () => ({ sensors: [] }), 'ride.look': () => null, 'native.paper': () => null, 'native.none': () => null, 'native.at': () => null, 'native.pic': () => null, 'native.said': () => null,
    tv: (m) => { if (m.on && !app.tv.here) throw new Error('off'); app.tv.on = !!m.on; return app.tv; }, 'shares.take': () => ({ shares: [] }), 'files.take': () => ({ files: [] }),
  };
  Object.assign(globalThis, { astraApp: app, webkit: { messageHandlers: { inflite: { postMessage: async (m: Heard) => { app.heard.push(structuredClone(m)); return structuredClone((does[m.do] ?? (() => hello))(m) ?? null); } } } } });
};
let a: Astra, m: Maya; before(async () => { a = await astra(); }, { timeout: 240_000 }); after(async () => { await a?.stop(); });
const app = <T>(f: (x: AstraApp) => T) => m.page.evaluate(`(${f.toString()})(globalThis.astraApp)`) as Promise<T>, heard = (what: string) => m.page.evaluate((w) => (globalThis as unknown as { astraApp: AstraApp }).astraApp.heard.filter((x) => x.do === w), what);
const papers = async (at: string) => (await heard('native.paper')).map((x) => x.paper!).filter((x) => x.at === at), paper = async (at: string) => (await papers(at)).at(-1), part = async (at: string, id: string) => (await paper(at))?.parts.find((x) => x.id === id);
const pressed = (at: string, id: string) => m.page.evaluate(([at, id]) => (globalThis as unknown as { astraApp: AstraApp }).astraApp.says({ t: 'press', at, id }), [at, id] as const), acts = async () => (await part('/astra/ride', 'does'))?.acts?.map((x) => x.id).join();

test('a trainer’s chosen in Astra by the app, felt on the road, and the ride goes to the TV and comes back to be saved; then Astra’s own page has them all', { timeout: 300_000 }, async () => {
  m = await a.maya(); const p = m.page; await m.context.addInitScript(standIn, ID); await p.reload(); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in');
  await go(p, '/astra/ride?route=lake&dir=1&area=Devices'); await p.locator('[data-sensor="trainer"]').first().click({ timeout: 90_000 }); const sheet = p.getByRole('dialog', { name: 'Your trainer' }); await sheet.getByText('Kestrel 5').click(); await until(() => app((x) => x.state), (x) => x === 'on'); await p.locator('[data-sensor="trainer"]').getByRole('button', { name: /Disconnect/ }).first().waitFor(); assert.equal(await p.locator('[data-sensor="power"], [data-sensor="cadence"]').count(), 0, 'only what the app can join');
  // (opened again, the engine finds it by itself: nothing's asked)
  await p.goBack().catch(() => {}); await go(p, '/astra'); await clear(p); await app((x) => { x.state = 'found'; }); await go(p, '/astra/ride?route=lake&dir=1'); await heading(p, 'Set up ride'); await until(() => app((x) => x.state), (x) => x === 'on', 40_000); await press(p, 'Ride'); await ridden(p); await until(() => heard('trainer'), (x) => x.some((y) => y.how === 'aim' && y.grade !== undefined));
  assert.equal((await papers('/astra/ride')).length, 0, 'with no TV, the ride’s the web’s own'); await app((x) => { x.tv.here = true; x.says({ t: 'tv', here: true, on: false }); }); await until(() => heard('tv'), (x) => !!x.at(-1)?.on);
  await until(acts, (x) => x === 'pause,lap'); await until(() => part('/astra/ride', 'now'), (x) => x?.items?.[0]?.value === '200'); await pressed('/astra/ride', 'pause'); await heading(p, 'Ride paused'); await until(acts, (x) => x === 'finish,resume'); assert.equal(await app((x) => x.tv.on), true);
  await pressed('/astra/ride', 'resume'); await until(acts, (x) => x === 'pause,lap'); await ridden(p, 2); await pressed('/astra/ride', 'pause'); await until(acts, (x) => x === 'finish,resume'); await pressed('/astra/ride', 'finish'); await until(() => app((x) => x.tv.on), (x) => !x); assert.equal(await app((x) => x.aim), undefined, 'nothing’s left on');
  await press(p, 'Save ride'); await clear(p); await until(() => rides(m), (x) => x.length === 1);
  // (what's pressed on the page as the app kept it, before this one's ready, is done once it is)
  await go(p, '/'); await go(p, '/astra'); await pressed('/astra', 'look:trainer'); await until(() => part('/astra', 'near'), (x) => !!x?.rows?.some((r) => r.title === 'Kestrel 5')); await pressed('/astra', 'look:trainer'); await until(() => part('/astra', 'near'), (x) => !x); await until(() => part('/astra', 'kit'), (x) => /^Kestrel 5\. /.test(x?.rows?.[0]?.detail ?? '')); await until(() => heard('native.pic'), (x) => x.some((y) => y.key === 'astra:world' && y.jpeg!.length > 1000 && y.jpeg!.length <= 200_000));
  await pressed('/astra', 'look:trainer'); await until(() => part('/astra', 'near'), (x) => !!x?.rows?.some((r) => r.title === 'Kestrel 5')); await pressed('/astra', `forget:trainer:${ID}`); await until(() => heard('trainer'), (x) => x.some((y) => y.how === 'forget')); await until(async () => (await part('/astra', 'kit'))!.rows![0]!, (r) => !r.detail!.includes('Kestrel'));
  assert.deepEqual(m.errors.splice(0), []); await m.close();
});
