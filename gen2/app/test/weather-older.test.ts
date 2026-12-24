// At Weather's own address, in a browser the older Weather tells things to: it has one address for that, so whose it is, that nothing ends it by itself, and that
// being told from here begins with what it told them of. (In a real browser it's alone.test.ts's, and with the real older one weather-alone-gen1.test.ts's.)
import { test, beforeEach } from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module'; import { signal } from '@preact/signals';

const HERE = import.meta.url, names = 'CallFailed, answer, call, kept, load, me, online, refresh, signedIn'; registerHooks({ resolve: (s, c, next) => /\/app\/src\/.*\.ts(\?|$)/.test(c.parentURL ?? '') && /^\.\.?\/data\.ts$/.test(s) ? { url: `${HERE}?data`, shortCircuit: true } : s === '@inflite/ui' ? { url: `${HERE}?ui`, shortCircuit: true } : next(s, c), load: (u, c, next) => u === `${HERE}?data` ? { format: 'module', shortCircuit: true, source: `export const { ${names} } = globalThis.pretend;` } : u === `${HERE}?ui` ? { format: 'module', shortCircuit: true, source: 'export const { say } = globalThis.pretend;' } : next(u, c) });
class CallFailed extends Error { code: string; constructor(code: string, message = code) { super(message); this.code = code; } }
const OURS = 'BAAA', THEIRS = 'BBBB', bytes = (s: string) => Uint8Array.from(Buffer.from(s, 'base64url')).buffer; interface Sub { endpoint: string; options: { applicationServerKey: ArrayBuffer }; getKey(): ArrayBuffer; unsubscribe(): Promise<boolean> }
interface Choices { rain: string[]; warn: string[] } type Older = { rain: string[]; warn: string[]; emails: boolean; ready: boolean; left: boolean } | null;
const HOME = { label: 'Reading', lat: 51.45, lon: -.97 }, LEEDS = { id: 'itm_leeds', label: 'Leeds', lat: 53.81, lon: -1.54 }, who = (x: object = {}) => ({ account: 'acc_maya', role: 'member', off: [] as string[], has: { gen1: true }, home: HOME, ...x });
const at = { sub: null as Sub | null, store: new Map<string, string>(), down: new Set<string>(), called: [] as string[], said: [] as string[], n: 0, choices: { rain: [], warn: [] } as Choices, older: null as Older, places: [] as object[], first: 'u_maya' as string | null, rows: [] as string[], when: [] as [string, string | undefined][] }, me = signal<ReturnType<typeof who> | null>(who());
const make = (key: string): Sub => { const s: Sub = { endpoint: `https://push.example/${++at.n}`, options: { applicationServerKey: bytes(key) }, getKey: () => bytes('AAAA'), unsubscribe: async () => { at.sub = null; return true; } }; return s; };
async function call(name: string, a: { body?: Record<string, unknown> } = {}): Promise<unknown> {
  at.called.push(name); at.when.push([name, at.sub?.endpoint]); if (at.down.has(name)) throw new CallFailed('broken', `no ${name}`); const b = a.body ?? {};
  switch (name) {
    case 'push.key': return { key: OURS }; case 'push.list': return { devices: at.rows.map((id) => ({ id, here: true, state: 'ok' })), missed: [] }; case 'push.on': at.rows = [String(b.endpoint)]; return { ok: true, id: String(b.endpoint) }; case 'push.off': at.rows = at.rows.filter((r) => r !== b.endpoint); return { ok: true };
    case 'left.look': return { account: at.first, on: true }; case 'weather.places': return { places: at.places }; case 'weather.choices': return { choices: at.choices, places: [], older: at.older, olderSun: null };
    case 'weather.choose': at.choices = { ...at.choices, ...b as Partial<Choices> }; return { choices: at.choices }; case 'weather.bring': at.older = null; return { choices: at.choices, older: null }; case 'me.change': return { ...me.peek(), ...b }; default: throw new Error(name);
  }
}
const plain = <T,>(go: () => Promise<T>) => go();
Object.assign(globalThis, {
  INFLITE_ALONE: 'weather', document: { querySelector: () => null }, pretend: { CallFailed, call, me, online: signal(true), kept: {}, refresh: async () => {}, say: (s: string) => { at.said.push(s); }, signedIn: async (m: ReturnType<typeof who>) => { me.value = m; }, load: Object.assign(plain, { quietly: plain }), answer: async (name: string) => ({ data: await call(name), old: false }) },
  PushManager: class {}, Notification: { permission: 'granted', requestPermission: async () => 'granted' }, matchMedia: () => ({ matches: false }), localStorage: { getItem: (k: string) => at.store.get(k) ?? null, setItem: (k: string, v: string) => { at.store.set(k, v); }, removeItem: (k: string) => { at.store.delete(k); } },
});
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'iPhone Safari', maxTouchPoints: 5, serviceWorker: { getRegistration: async () => ({ active: {}, pushManager: { getSubscription: async () => at.sub, subscribe: async () => at.sub ??= make(OURS) } }) } } });
const { hush, letGoHere, notify, notifying, olderStops, olderTells, stayOn, stopNotifying } = await import('../src/notices.ts'), { along, hereSays, moveOver, olderHere } = await import('../src/left/weather.ts');
const spot = (name: string, lat: number, lon: number, rain = true, warn = true) => ({ name, lat, lon, rain, warn }), lay = (notify: object, more: object = {}) => at.store.set('wx:settings', JSON.stringify({ temp: 'f', notify: { places: [], brief: null, endpoint: 'x', devId: 'd', ...notify }, ...more })), their = () => JSON.parse(at.store.get('wx:settings')!) as { temp: string; solar?: object; notify: Record<string, unknown> };
/** In this browser: somebody's account there, told of Leeds, by an address of the older one's. */
beforeEach(() => { Object.assign(at, { sub: make(THEIRS), called: [], said: [], when: [], choices: { rain: [], warn: ['home'] }, older: { rain: ['Leeds'], warn: ['Leeds'], emails: false, ready: true, left: false }, places: [{ ...HOME, home: true }, LEEDS], first: 'u_maya', rows: [] }); at.down.clear(); at.store.clear(); at.store.set('wx:acct', JSON.stringify({ id: 'u_maya', ver: 3 })); lay({ places: [spot('Leeds', 53.8, -1.55)] }); me.value = who(); });

test('signing in, looking and signing out leave the older one’s address alone, whoever it is, and with InFlite not answering', async () => {
  const was = at.sub; for (const x of [who(), who({ account: 'acc_ivy', has: { gen1: false } })]) for (const down of [[], ['push.key', 'push.list', 'left.look']]) { me.value = x; at.down = new Set(down); await stayOn().catch(() => {}); assert.equal(await notifying(), 'older'); await letGoHere(); assert.equal(at.sub, was); await stopNotifying().catch(() => {}); assert.equal(at.sub, was); me.value = null; await hush(); assert.equal(at.sub, was); assert.ok(await olderTells()); assert.deepEqual(at.rows, []); assert.ok(!at.store.has('inflite:notices')); }
});
test('one that’s InFlite’s own ends as they sign out, and the older one’s that comes after isn’t taken back by itself', async () => {
  await notify(); assert.equal(await notifying(), 'on'); assert.equal(await olderTells(), false); at.sub = make(THEIRS); const was = at.sub; await stayOn(); assert.equal(at.sub, was); assert.equal(await notifying(), 'older'); at.sub = null; await stayOn(); await stopNotifying(); assert.equal(await notifying(), 'off');
  await notify(); me.value = null; await hush(); assert.equal(at.sub, null); assert.ok(at.store.has('inflite:notices'), 'and it’s remembered for when they’re back'); me.value = who(); await notify(); await letGoHere(); assert.equal(at.sub, null); assert.equal(await olderTells(), false);
  // (an address of ours that nobody's known by any more is still no sign of the older one)
  at.sub = make(OURS); me.value = null; assert.equal(await olderTells(), false);
});
test('whose it is, and nothing of where when it’s somebody else’s or can’t be told', async () => {
  assert.deepEqual(await olderHere(), { whose: 'mine', places: [spot('Leeds', 53.8, -1.55)], brief: false, sun: false }); me.value = who({ account: 'acc_ivy', has: { gen1: false } }); assert.deepEqual(await olderHere(), { whose: 'another', places: [], brief: false, sun: false }); assert.equal(at.called.filter((c) => c === 'left.look').length, 1, 'nothing’s asked for somebody who never had one');
  me.value = who(); at.first = 'u_tom'; assert.equal((await olderHere()).whose, 'another'); at.down.add('left.look'); assert.deepEqual((await olderHere()).places, []); assert.equal((await olderHere()).whose, 'unsure'); at.store.set('wx:acct', '{"handle":"maya"}'); assert.equal((await olderHere()).whose, 'unsure');
  // (signed out there, it's this device's own, as its places are)
  at.store.delete('wx:acct'); lay({ places: [spot('Leeds', 53.8, -1.55, false), { name: 'Nowhere', rain: true }, spot('Off', 1, 1, false, false)], brief: { name: 'Leeds', lat: 1, lon: 1 } }, { solar: { on: true, zones: [{}] } }); assert.deepEqual(await olderHere(), { whose: 'own', places: [spot('Leeds', 53.8, -1.55, false)], brief: true, sun: true });
  for (const bad of ['', 'null', '[]', '{"notify":7}', '{']) { at.store.set('wx:settings', bad); assert.deepEqual((await olderHere()).places, []); }
});
test('told from here, it begins with what the older one told them of: that’s theirs here before its address ends', async () => {
  const was = at.sub!.endpoint; assert.equal(await notify(), 'on'); assert.deepEqual(at.choices, { rain: ['itm_leeds'], warn: ['home', 'itm_leeds'] }); assert.equal(at.when.find(([n]) => n === 'weather.choose')![1], was); assert.notEqual(at.sub!.endpoint, was); assert.deepEqual(at.rows, [at.sub!.endpoint]);
  // (and if that can't be done, nothing has ended)
  for (const down of ['weather.choices', 'weather.places', 'weather.choose', 'push.key']) { at.sub = make(THEIRS); at.store.delete('inflite:notices'); at.choices = { rain: [], warn: [] }; at.down = new Set([down]); const had = at.sub; await assert.rejects(notify(), Error, down); assert.equal(at.sub, had, down); at.down.clear(); }
  at.choices = { rain: Array.from({ length: 12 }, (_, i) => `itm_${i}`), warn: [] }; const had = at.sub; await assert.rejects(notify(), /more than 12 places/); assert.equal(at.sub, had);
});
test('somebody else’s stops when it’s asked for here, and none of theirs comes with it', async () => { at.first = 'u_tom'; await notify(); assert.deepEqual(at.choices, { rain: [], warn: ['home'] }); assert.deepEqual(at.rows, [at.sub!.endpoint]); });
test('weather notices they’d turned off are on again when they ask to be told here in its place', async () => { me.value = who({ off: ['mail', 'weather'] }); await notify(); assert.deepEqual(me.value!.off, ['mail']); });
test('as themselves, with all of it able to be told from here, it moves in the one go; anything less and nothing changes', async () => {
  await moveOver(); assert.equal(at.older, null); assert.deepEqual([at.choices.rain, at.rows, at.said], [['itm_leeds'], [at.sub!.endpoint], ['Weather tells you about the weather from here now']]); assert.ok(at.called.indexOf('push.on') < at.called.indexOf('weather.bring'));
  const OLD = { rain: ['Leeds'], warn: ['Leeds'], emails: false, ready: true, left: false }, less: [string, () => void][] = [
    ['not moved yet', () => { at.older = { ...OLD, ready: false }; }], ['left as it is', () => { at.older = { ...OLD, left: true }; }], ['nothing told', () => { at.older = null; }], ['more told there than this browser knows of', () => { at.older = { ...OLD, warn: ['Leeds', 'Hull'] }; }], ['another’s', () => { at.first = 'u_tom'; }], ['the device’s own', () => { at.store.delete('wx:acct'); }],
    ['a place that isn’t here', () => { at.places = [{ ...HOME, home: true }]; }], ['its briefing', () => { lay({ places: [spot('Leeds', 53.8, -1.55)], brief: spot('Leeds', 53.8, -1.55) }); }], ['the sun', () => { lay({ places: [spot('Leeds', 53.8, -1.55)] }, { solar: { on: true, zones: [{}] } }); }], ['none of it wanted', () => { me.value = who({ off: ['weather'] }); }],
  ];
  for (const [what, set] of less) { Object.assign(at, { sub: make(THEIRS), older: OLD, rows: [], said: [], first: 'u_maya', choices: { rain: [], warn: [] }, places: [{ ...HOME, home: true }, LEEDS] }); at.store.clear(); at.store.set('wx:acct', '{"id":"u_maya"}'); lay({ places: [spot('Leeds', 53.8, -1.55)] }); me.value = who(); set(); const was = at.sub; await moveOver(); assert.equal(at.sub, was, what); assert.deepEqual([at.rows, at.said, at.choices], [[], [], { rain: [], warn: [] }], what); }
  // (and with the older one's own address gone, or this InFlite's already here, there's nothing to do)
  me.value = who(); at.sub = null; await moveOver(); assert.deepEqual(at.rows, []);
});
test('turned off here, the older page finds it turned off by a person, and the rest of what it keeps is as it was', async () => {
  me.value = null; await olderStops(); assert.equal(at.sub, null); assert.deepEqual(their().notify, { places: [spot('Leeds', 53.8, -1.55)], brief: null, endpoint: null, devId: null, off: true }); assert.equal(their().temp, 'f');
  // (signed out there, what's wanted is the device's own, and nothing's wanted: as its own page does it)
  at.sub = make(THEIRS); at.store.delete('wx:acct'); lay({ places: [spot('Leeds', 53.8, -1.55)], brief: spot('Leeds', 1, 1) }, { solar: { on: true, alert: true } }); await olderStops(); assert.deepEqual([their().notify.places, their().notify.brief, their().notify.off, their().solar], [[], null, true, { on: true, alert: false }]);
  // (InFlite's own is never ended by it)
  me.value = who(); at.sub = null; await notify(); const was = at.sub; await olderStops(); assert.equal(at.sub, was);
});
test('which of theirs each is, and what’s said before it’s asked for', () => {
  const ours = [{ ...HOME, home: true }, { ...LEEDS }, { ...LEEDS, id: 'itm_near', label: 'Headingley' }, { label: 'Not come across', lat: 54.6, lon: -3.13 }], got = along([spot('Leeds', 53.8, -1.55), spot('Reading', 51.455, -.98, true, false), spot('Keswick', 54.6, -3.13)], ours); assert.deepEqual(got, { rain: ['itm_leeds', 'home'], warn: ['itm_leeds'], rest: ['Keswick'] });
  const o = { whose: 'mine' as const, places: [spot('Leeds', 53.8, -1.55), spot('Keswick', 54.6, -3.13, false)], brief: false, sun: false }, ends = 'A browser can only be told by one of them, so that stops here when you’re told from here instead.';
  assert.equal(hereSays(o, []), `The older Weather tells this device about the weather: rain at Leeds; warnings at Leeds and Keswick. ${ends} You’ll be told about the same places.`); assert.equal(hereSays({ ...o, brief: true, sun: true }, ['Keswick']), `The older Weather tells this device about the weather: rain at Leeds; warnings at Leeds and Keswick. ${ends} Nothing would tell you about Keswick, as that isn’t one of your places here. Save it first to keep that. Its briefing and its word of sun on your panels stop here too.`);
  assert.equal(hereSays({ whose: 'another', places: [], brief: false, sun: false }, []), `The older Weather tells this device about somebody else’s places. ${ends}`); assert.equal(hereSays({ whose: 'unsure', places: [], brief: false, sun: false }, []), `The older Weather still tells this device. ${ends}`);
});
