// What the page at an old address finds on the device, what it says of it, and where it goes: with small stand-ins for a browser's stores and page.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { createContext, runInContext } from 'node:vm'; import { build } from 'esbuild';
import { look, words, type Found } from '../src/look.ts';

type Rows = [IDBValidKey, unknown][]; interface Shape { [db: string]: { [store: string]: Rows } }
interface Quirks { /** the names it won't open, and how often it says so */ bad?: Record<string, number>; /** the one that never answers */ stuck?: string; list?: 'none' | 'fails' }
/** Enough of IndexedDB to be looked in. It keeps what was made and what was written, which should be nothing. */
function stores(has: Shape, q: Quirks = {}) {
  const made: string[] = [], shut: string[] = [], opened: string[] = [], ask = <T>(result: T) => { const r = { result, error: null, onsuccess: null as null | (() => void), onerror: null }; queueMicrotask(() => r.onsuccess?.()); return r; };
  const store = (rows: Rows, indexed: boolean) => ({ indexNames: { contains: (n: string) => indexed && n === 'kind' }, getAll: () => ask(rows.map(([, v]) => v)), getAllKeys: () => ask(rows.map(([k]) => k)), count: () => ask(rows.length), get: (k: IDBValidKey) => ask(rows.find(([x]) => x === k)?.[1]),
    index: () => ({ openKeyCursor: () => { let i = 0; const keys = rows.map(([, v]) => (v as { kind: string }).kind).sort(), r = { result: null as unknown, error: null, onsuccess: null as null | (() => void), onerror: null }, step = () => { r.result = i < keys.length ? { key: keys[i++], continue: () => { queueMicrotask(step); } } : null; r.onsuccess?.(); }; queueMicrotask(step); return r; } }) });
  const idb = {
    ...(q.list === 'none' ? {} : { databases: async () => { if (q.list === 'fails') throw new Error('no'); return Object.keys(has).map((name) => ({ name, version: 1 })); } }),
    open(name: string) {
      opened.push(name); let stopped = false; const r = { result: null as unknown, error: null as Error | null, transaction: { abort() { stopped = true; } }, onsuccess: null as null | (() => void), onerror: null as null | ((e: object) => void), onupgradeneeded: null as null | (() => void) }; if (q.stuck === name) return r;
      queueMicrotask(() => { if ((q.bad?.[name] ?? 0) > 0) { q.bad![name]!--; r.error = new Error('no'); r.onerror?.({ preventDefault() {} }); return; }
        if (!has[name]) { r.onupgradeneeded?.(); if (stopped) { r.error = new Error('AbortError'); r.onerror?.({ preventDefault() {} }); } else { made.push(name); r.onsuccess?.(); } return; }
        r.result = { objectStoreNames: { contains: (s: string) => s in has[name]! }, transaction: (s: string, mode = 'readonly') => { assert.equal(mode, 'readonly'); return { objectStore: () => store(has[name]![s]!, name.startsWith('ifl:') && !name.endsWith('old')) }; }, close() { shut.push(name); } }; r.onsuccess?.(); }); return r;
    },
  };
  return { idb: idb as unknown as IDBFactory, made, shut, opened };
}
const small = (o: Record<string, unknown> = {}) => { const m = Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)] as const); return { length: m.length, key: (i: number) => m[i]?.[0] ?? null, getItem: (k: string) => m.find(([x]) => x === k)?.[1] ?? null } as unknown as Storage; };
const NOW = Date.UTC(2026, 11, 26), seek = (has: Shape = {}, keys: Record<string, unknown> = {}, q?: Quirks) => { const s = stores(has, q); return look(s.idb, small(keys), NOW, 40).then((f) => ({ f, ...s })); };
const NOTHING: Found = { sends: { message: 0, change: 0, file: 0 }, back: 0, withFile: false, begun: 0, ride: false, places: '', unsure: false }, unpack = (s: string) => JSON.parse(Buffer.from(s, 'base64url').toString()) as { name: string; lat: number; lon: number }[];
const says = (f: Partial<Omit<Found, 'sends'>> & { sends?: Partial<Found['sends']> }, old = 'Chat') => words({ ...NOTHING, ...f, sends: { ...NOTHING.sends, ...f.sends } }, old);

test('nothing there: nothing found, nothing said, and no database made by looking', async () => {
  for (const list of [undefined, 'none', 'fails'] as const) { const r = await seek({}, {}, { list }); assert.deepEqual(r.f, NOTHING); assert.deepEqual(r.made, []); assert.equal(words(r.f, 'Chat'), null); }
  const empty = await seek({ 'mail-outbox': { outbox: [] }, inflight: { kv: [['session', { token: 'x' }], ['outbox:u1', []], ['drafts:u1', { d: [] }]] }, fitness: { files: [['me:last', {}], ['s_12', 'bytes']] } }, { 'wx:places': [], 'fitness:files': ['s_12'] }); assert.deepEqual(empty.f, NOTHING, 'an app that was used, with all of it sent'); assert.deepEqual(empty.shut.sort(), empty.opened.sort(), 'each is closed, so that the older app can open it');
  assert.deepEqual((await seek({ inflight: {} })).f, NOTHING, 'and one without what it should have'); assert.deepEqual(await look(undefined, small(), NOW), NOTHING);
});
test('Chat’s: what goes by itself, and what was turned down', async () => {
  const { f } = await seek({ inflight: { kv: [['outbox:u1', [{ id: 'a' }, { id: 'b', err: 'No' }]], ['outbox:u2', [{ id: 'c' }]], ['outbox:u3', 'odd']] } }); assert.equal(f.sends.message, 2); assert.equal(f.back, 1);
  assert.deepEqual(says({ sends: { message: 1 } }), { title: 'Before you go on', lines: ['The older Chat still has 1 message to send from this device.', 'Open it, stay online, and it will send it by itself. Then this address will take you to InFlite.'] }); assert.match(says({ sends: { message: 2 } })!.lines.join(' '), /still has 2 messages to send .* it will send them by itself\./);
});
test('Mail’s are kept, not sent by themselves, and it says so', async () => {
  const { f } = await seek({ 'mail-outbox': { outbox: [['1', { owner: 'o', id: '1', c: { attachments: [{ bytes: 1 }] } }]] } }); assert.equal(f.back, 1); assert.ok(f.withFile); assert.deepEqual(words(f, 'Mail')!.lines, ['The older Mail has 1 message with a file that didn’t go.', 'Open it to send it again, or let it go. Then this address will take you to InFlite.']);
  assert.equal((await seek({}, { 'mail:unsent:v1:o': { at: NOW - 13 * 864e5 } })).f.back, 1, 'its one copy, when it had nowhere better'); for (const x of [{ at: NOW - 15 * 864e5 }, {}, 'not json']) assert.equal((await seek({}, { 'mail:unsent:v1:o': x })).f.back, 0, 'one its own page would let go of isn’t sent back to it');
  assert.equal((await seek({ 'mail-outbox': { outbox: [['1', { c: { composeId: 'c1' } }]] } }, { 'mail:unsent:v1:o': { at: NOW, composeId: 'c1' }, 'mail:unsent:v1:p': { at: NOW, composeId: 'c2' } })).f.back, 2, 'one in both places is one'); assert.match(says({ back: 3, withFile: true }, 'Mail')!.lines[0]!, /^The older Mail has 3 messages that didn’t go\.$/);
});
test('Mail inside the older InFlite had places of its own for them, and those aren’t passed by either', async () => {
  const kept = (value: unknown) => ({ v: 1, owner: 'u1', value }), back = async (keys: Record<string, unknown>) => (await seek({}, keys)).f.back; assert.equal(await back({ 'mail:outbox:v1': kept([{ key: 'ifl-1', at: 1, draft: { text: 'Hi' } }, { key: 'ifl-2', draft: {}, failed: true }]) }), 2, 'sent with no connection'); assert.equal(await back({ 'mail:unsent:v1': kept({ text: 'Hi', at: NOW - 30 * 864e5 }) }), 1, 'being written: it lets go of none by itself');
  for (const v of [kept([]), kept(null), {}, [], 'not json', 'null']) assert.equal(await back({ 'mail:outbox:v1': v, 'mail:unsent:v1': v }), 0, JSON.stringify(v));
});
test('a ride that isn’t saved is never passed by, nor what Fitness hasn’t sent', async () => {
  const { f } = await seek({ fitness: { files: [[['ride-in-progress', 'u1'], { ride: {} }], [['sensors', 'u1'], {}]] } }); assert.ok(f.ride); assert.deepEqual(words(f, 'Fitness')!.lines, ['The older Fitness has a ride that isn’t saved.', 'Open it to finish the ride and save it. Then this address will take you to InFlite.']);
  assert.equal((await seek({ fitness: { files: [['me:outbox', JSON.stringify({ v: 1, id: 'u1', parts: ['plan', 'feel'] })]] } })).f.sends.change, 2); for (const x of ['not json', 'null', '{}', null]) assert.deepEqual((await seek({ fitness: { files: [['me:outbox', x]] } })).f, NOTHING, String(x));
});
test('what the front kept offline is counted by what it is, and never opened', async () => {
  const row = (kind: string, i: number): [string, unknown] => [`${kind}${i}`, { get data() { throw new Error('opened'); }, kind }], has = { 'ifl:offline:v1:u1': { work: ['organise-notes', 'organise-calendar', 'action', 'upload', 'organise-form-notes', 'capture', 'preferences', 'life-preferences'].map(row) }, 'ifl:offline:v1:u2old': { work: [row('organise-notes', 1)] } };
  for (const q of [{}, { list: 'none' }] as Quirks[]) { const { f } = await seek(has, { 'ifl:offline:v1:u1': '1', 'ifl:offline:v1:u2old': '1' }, q); assert.deepEqual([f.sends, f.begun], [{ message: 0, change: 4, file: 1 }, 2]); } assert.equal((await seek(has)).f.sends.change, 4, 'found by the browser’s own list too');
  assert.equal(says({ sends: { change: 4, file: 1 }, begun: 2, back: 1, ride: true }, 'InFlite')!.lines[0], 'The older InFlite has a ride that isn’t saved, 1 message that didn’t go, 2 things half written, 4 changes and 1 file to send.'); assert.equal(says({ sends: { change: 1 }, begun: 1 })!.lines[0], 'The older Chat has something half written and 1 change to send.'); assert.match(says({ begun: 1 }, 'InFlite')!.lines[0]!, /has something half written\.$/);
});
test('Weather’s places go along when nobody signed in there, and only what makes one', async () => {
  const p = (name: string, lat: number, lon: number, more = {}) => ({ name, region: 'x', lat, lon, ...more }), at = async (places: unknown, more = {}) => (await seek({}, { 'wx:places': places, ...more })).f.places;
  assert.deepEqual(unpack(await at([p('Here', 51.123456, 0, { gps: true }), p('Leeds', 53.80091, -1.5491), p('Łódź', 51.76, 19.46), p('London', 51.5, -0.13, { standin: true }), p('About here', 52, 0, { approx: true }), p('Leeds again', 53.8, -1.55), p(' ', 1, 1), p('Nowhere', 91, 0), null, { name: 'x' }])), [{ name: 'Leeds', lat: 53.8, lon: -1.55 }, { name: 'Łódź', lat: 51.76, lon: 19.46 }]);
  assert.equal(await at([p('Leeds', 53.8, -1.55)], { 'wx:acct': { id: 'u1' } }), '', 'an account has them already'); for (const x of ['not json', 'null', {}, []]) assert.equal(await at(x), '');
  assert.equal(unpack(await at(Array.from({ length: 30 }, (_, i) => p(`Place ${i}`, i, i)))).length, 20); const long = await at(Array.from({ length: 20 }, (_, i) => p('é'.repeat(300), i, i))); assert.ok(long.length <= 4096 && unpack(long).length > 5); assert.equal([...unpack(long)[0]!.name].length, 100); assert.match(long, /^[\w-]+$/);
});
test('one that won’t open is tried again, and then said, never passed by', async () => {
  const once = await seek({ inflight: { kv: [['outbox:u', [{}]]] } }, {}, { bad: { inflight: 1 } }); assert.equal(once.f.sends.message, 1); assert.ok(!once.f.unsure);
  for (const q of [{ bad: { inflight: 9 } }, { stuck: 'inflight' }]) { const { f } = await seek({ fitness: { files: [] }, inflight: { kv: [] } }, {}, q); assert.ok(f.unsure); const s = words(f, 'Chat')!; assert.equal(s.title, 'This device couldn’t be looked at'); assert.match(s.lines.join(' '), /older Chat .* If not, go on\./); }
  const both = await seek({ 'mail-outbox': { outbox: [['1', {}]] } }, {}, { bad: { fitness: 9 } }); assert.match(words(both.f, 'Mail')!.lines[0]!, /1 message that didn’t go/, 'what was found is still what’s said');
});

/* ---- the page ---- */
// (put together as wrangler does it, which renames things and marks them, then run as the browser is given it)
const out = await build({ entryPoints: [new URL('../src/look.ts', import.meta.url).pathname], bundle: true, write: false, format: 'cjs', keepNames: true, target: 'es2024' }), packed = { exports: {} as { LOOK: string } }; new Function('module', out.outputFiles[0]!.text)(packed); const LOOK = packed.exports.LOOK;
class El { tag; text = ''; className = ''; href = ''; tabIndex = 0; children: El[] = []; focused = false; tap?: () => void; constructor(tag: string) { this.tag = tag; } set textContent(x: string) { this.text = x; } appendChild(x: El) { this.children.push(x); } replaceChildren(...x: El[]) { this.children = x; } focus() { this.focused = true; } addEventListener(_: string, f: () => void) { this.tap = f; } all(): El[] { return [this, ...this.children.flatMap((x) => x.all())]; } }
async function open(o: { has?: Shape; keys?: Record<string, unknown>; q?: Quirks; hash?: string; to?: string; old?: string; gone?: boolean; icon?: 'mode' | 'ios'; agent?: string; touch?: number; refused?: boolean } = {}) {
  const box = new El('div'), last = new El('a'), went: string[] = [], told: string[] = [], root = { className: '' }, doc = { title: 'Weather', documentElement: root, body: { dataset: { to: o.to ?? 'https://inflite.ai/weather/', old: o.old ?? 'Weather', title: 'Weather is part of InFlite now', host: 'inflite.ai', ...(o.gone ? { gone: '1' } : {}) } }, querySelector: () => box, querySelectorAll: () => [last], createElement: (t: string) => new El(t) };
  const world: Record<string, unknown> = { document: doc, location: { hash: o.hash ?? '', replace: (x: string) => { went.push(x); } }, indexedDB: stores(o.has ?? {}, o.q).idb, navigator: { userAgent: o.agent ?? 'x', maxTouchPoints: o.touch ?? 0, standalone: o.icon === 'ios' || undefined, sendBeacon: (at: string, b: string) => { told.push(`${at} ${b}`); return true; } }, matchMedia: (m: string) => ({ matches: o.icon === 'mode' && m.includes('standalone') }), setTimeout: (f: () => void, ms: number) => setTimeout(f, ms / 100), clearTimeout, TextEncoder, btoa };
  Object.defineProperty(world, 'localStorage', { get() { if (o.refused) throw new Error('SecurityError'); return small(o.keys); } }); await (runInContext(LOOK, createContext(world)) as Promise<void>);
  return { box, went, told, doc, root, last, words: box.all().map((x) => x.text).filter(Boolean), ways: box.all().filter((x) => x.tag === 'a') };
}
test('nothing unsent: it goes on at once, hash and all, and leaves no step behind it', async () => {
  const r = await open({ hash: '#day=2026-12-26' }); assert.deepEqual(r.went, ['https://inflite.ai/weather/#day=2026-12-26']); assert.deepEqual(r.told, ['/~/seen {"what":"on"}']); assert.equal(r.box.children.length, 0); assert.equal(r.root.className, 'js'); assert.deepEqual((await open({ refused: true })).went, ['https://inflite.ai/weather/'], 'a browser that keeps nothing has nothing waiting');
});
test('something unsent: it offers the older app first, with the hash, and goes nowhere by itself', async () => {
  const r = await open({ old: 'Chat', to: 'https://inflite.ai/chats/', hash: '#open=x', has: { inflight: { kv: [['outbox:u', [{}]]] } } }); assert.deepEqual(r.went, []); assert.deepEqual(r.told, ['/~/seen {"what":"waiting"}']); assert.deepEqual(r.ways.map((a) => [a.text, a.href, a.className]), [['Open the older Chat', '/~/older#open=x', 'go'], ['Go to InFlite now', 'https://inflite.ai/chats/#open=x', '']]);
  const h = r.box.children[0]!; assert.equal(h.tag, 'h1'); assert.ok(h.focused && h.tabIndex === -1, 'the words are where the cursor is'); assert.equal(r.doc.title, 'Before you go on · InFlite'); assert.ok(r.words.includes('If you go now, it stays on this device until you come back here.'));
});
test('when it couldn’t look, going on comes first and both are there', async () => { const r = await open({ q: { stuck: 'fitness' } }); assert.deepEqual(r.went, []); assert.deepEqual(r.ways.map((a) => [a.text, a.className]), [['Go to InFlite', 'go'], ['Open the older Weather', '']]); });
test('from an icon, it says how to have the new one', async () => {
  const phone = await open({ icon: 'ios', agent: 'Mozilla/5.0 (iPhone; CPU)' }); assert.deepEqual(phone.went, []); assert.deepEqual(phone.told, []); assert.deepEqual(phone.words, ['Weather is part of InFlite now', 'To have it on your Home Screen, open inflite.ai in Safari, tap Share, then Add to Home Screen.', 'Then remove this icon.', 'Open InFlite']); phone.ways[0]!.tap!(); assert.deepEqual(phone.told, ['/~/seen {"what":"on"}'], 'counted once they go');
  assert.match((await open({ icon: 'mode', agent: 'Linux; Android 16' })).words[1]!, /Chrome/); assert.match((await open({ icon: 'mode', agent: 'Macintosh', touch: 5 })).words[1]!, /Safari/); assert.match((await open({ icon: 'mode', agent: 'Windows NT' })).words[1]!, /your browser and choose Install/); assert.match((await open({ icon: 'ios', has: { fitness: { files: [[['ride-in-progress', 'u'], {}]] } }, old: 'Fitness' })).words[1]!, /a ride that isn’t saved/, 'what’s waiting comes before that');
});
test('places go along only where nothing else is asked for', async () => {
  const keys = { 'wx:places': [{ name: 'Leeds', lat: 53.8, lon: -1.55 }] }, [at] = (await open({ keys })).went; assert.match(at!, /^https:\/\/inflite\.ai\/weather\/#places=[\w-]+$/); assert.deepEqual(unpack(at!.split('=')[1]!), [{ name: 'Leeds', lat: 53.8, lon: -1.55 }]); assert.deepEqual((await open({ keys, hash: '#radar' })).went, ['https://inflite.ai/weather/#radar']); assert.deepEqual((await open({ keys, to: 'https://inflite.ai/weather/?lat=1&lon=2' })).went, ['https://inflite.ai/weather/?lat=1&lon=2']); assert.deepEqual((await open({ keys, to: 'https://inflite.ai/chats/' })).went, ['https://inflite.ai/chats/']);
});
test('with the older app gone, it doesn’t look: the one way on has the hash', async () => { const r = await open({ gone: true, hash: '#open=x', has: { inflight: { kv: [['outbox:u', [{}]]] } } }); assert.equal(r.last.href, 'https://inflite.ai/weather/#open=x'); assert.deepEqual([r.went, r.told], [[], []]); });
