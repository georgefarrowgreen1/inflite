// Ask's mind as it runs on a phone, with InFlite's own core behind it: what's asked goes to a model that does what a test says, what's kept goes through core and can be put back, and
// mail and chat keep what's sent to them. Only the page itself, the app's bridge and the two ways anything leaves are stood in for. Nobody in it is real.
import { readFileSync } from 'node:fs'; import { createRequire, registerHooks } from 'node:module'; import { fileURLToPath } from 'node:url';
import { signal } from '@preact/signals'; import { CallFailed, failed } from '@inflite/client'; import { newId } from '@inflite/client/call.ts'; import type { Item, NewItem, RouteName } from '@inflite/contract'; import { testActor, tester } from '@inflite/server/testing.ts';
import { handlers } from '../../services/core/src/handlers.ts'; import { envWith } from '../../services/core/test/scene.ts'; import { addDays, instantOn } from '../src/parts/words.ts';
import type { Asking } from '../src/screens/ask/mind/mind.ts'; import type { Minded } from '../src/screens/ask/mind/types.ts';

/* ---- what's stood in for ---- */
type Any = Record<string, unknown>; type Ask = { params?: { id: string }; body?: Any & { id: string }; query?: Any };
export interface Mail { id: string; text: string; to: { address: string }[]; plan?: { starts?: string }; gone?: true; /** it's left, so it can't come back */ went?: true } export interface Said { msg: string; to: string; t: string; at: number; back?: true }
export const world = { online: signal(true), /** goes up when anything of theirs may have changed */ stirred: signal(0), model: false, /** the app can keep a conversation */ holds: false, chats: [] as Any[], /** what goes wrong, by the route's name (or `chat`) */ fail: {} as Record<string, ((a: Ask) => unknown) | undefined>, mails: [] as Mail[], said: [] as Said[], told: [] as string[], asked: [] as string[], went: [] as string[], /** Ask's own key: whether it's open on this phone. Shut, nothing of a talk's held here */ key: 'locked' as 'open' | 'locked' | 'none', /** which of Apple's models it has */ size: 'large' as 'large' | 'small', /** what the second reader says of something they've said (../src/screens/ask/next/how-read.ts), and none of the model's turns are its. None: it comes to nothing */ reads: null as ((said: string) => unknown) | null, /** whether a name in the diary is something they’d do themselves, by the phone’s model: null, it doesn’t answer */ sorts: null as ((title: string) => unknown) | null };
/** This phone's own small store, and the page being put away and come back to. */
export const store = new Map<string, string>(), heard = new EventTarget();
const storage = new Proxy({ getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } }, { ownKeys: () => [...store.keys()], getOwnPropertyDescriptor: (_, k) => typeof k === 'string' && store.has(k) ? { enumerable: true, configurable: true, value: store.get(k) } : undefined });
/** The very vault it's locked in, as the app has it. */
const VAULT = await import(String(new URL('../../packages/hive/roof/local-private.js', import.meta.url))) as object;
const G = globalThis as unknown as { pretend: Record<string, Any> }, page = new EventTarget();
Object.assign(globalThis, { location: new URL('https://inflite.ai/ask'), history: { state: null }, addEventListener: page.addEventListener.bind(page), document: { documentElement: { dataset: {} }, visibilityState: 'visible', addEventListener: heard.addEventListener.bind(heard), removeEventListener: heard.removeEventListener.bind(heard) } }); Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
const PLACES: [RegExp, string][] = [[/\/data\.ts$/, 'data'], [/^@inflite\/ui$/, 'ui'], [/\/router\.ts$/, 'router'], [/chat\/index\.ts$/, 'chat'], [/\/engine\.ts$/, 'engine'], [/(?:^|\/)native\.ts$/, 'native'], [/\/hive\.ts$/, 'hive'], [/\/memory\.ts$/, 'memory'], [/\/post\.ts$/, 'post'], [/\/session\.ts$/, 'session']], esbuild = createRequire(import.meta.url)('esbuild') as typeof import('esbuild');
/** What a file takes from one of them, so that it's there to be taken, whether or not a test has any use for it. */
const taken = (parent: string, s: string): string[] => { if (!parent.startsWith('file:')) return []; const src = readFileSync(fileURLToPath(parent), 'utf8'); return [...src.matchAll(/import \{([^}]*)\} from '([^']+)'/g)].flatMap((m) => m[2] === s ? m[1]!.split(',').map((x) => x.trim()).filter((x) => x && !x.startsWith('type ')).map((x) => x.split(' as ')[0]!) : []); };
registerHooks({
  resolve(s, c, next) { const p = c.parentURL ?? ''; if (!p.includes('/app/src/')) return next(s, c); const is = PLACES.find(([r]) => r.test(s))?.[1]; if (!is) return next(s, c); return { url: `pretend:${is}/${[...new Set([...Object.keys(G.pretend[is]!), ...taken(p, s)])].join(',')}`, shortCircuit: true }; },
  load(u, c, next) { const m = /^pretend:(\w+)\/(.*)$/.exec(u); if (m) return { format: 'module', shortCircuit: true, source: `const p = globalThis.pretend.${m[1]}; export const { ${m[2]} } = p;` }; return u.endsWith('.tsx') ? { format: 'module', shortCircuit: true, source: esbuild.transformSync(readFileSync(fileURLToPath(u), 'utf8'), { loader: 'tsx', jsx: 'automatic', jsxImportSource: 'preact', format: 'esm' }).code } : next(u, c); },
});

/* ---- InFlite ---- */
const env = envWith(), core = tester('core', handlers, env), me = testActor({ account: 'acc_ada', name: 'Ada', role: 'owner' }); let copy: Item[] = [], kept: { id: string; text: string }[] = [];
const run = async <T>(name: string, a: object = {}): Promise<T> => await core.ok(me, name as 'items.get', a as never) as T;
/** Anything else of InFlite's own, as the page would ask for it. */
export { run as route };
export const sync = async (): Promise<void> => { copy = (await run<{ items: Item[] }>('items.list', { query: { limit: 100 } })).items; };
async function call(name: RouteName, a: Ask = {}): Promise<unknown> {
  world.asked.push(name); if (!world.online.peek()) throw new CallFailed('offline', 'You’re offline.'); const got = await world.fail[name]?.(a); if (got !== undefined) return got; const { mails } = world;
  if (name === 'mail.access') return { on: true }; if (name === 'mail.send') { const m = a.body as unknown as Mail; if (mails.some((x) => x.id === m.id && !x.gone)) throw new CallFailed('already_done', 'That’s already been sent.'); mails.push({ ...m }); return { id: m.id }; }
  if (name === 'mail.unsend') { const m = mails.find((x) => x.id === a.params!.id && !x.gone); if (!m || m.went) throw new CallFailed('cannot', 'It’s already gone.'); m.gone = true; return { ok: true }; } if (name.startsWith('mail.')) return { threads: [], next: null, unread: 0, missing: [] };
  if (name === 'chat.sync') return { home: 'here', seq: 0, more: false, chats: world.chats, people: [], said: [], marks: [], asks: [], later: [], kept: [], out: { chats: [], said: [], asks: [], later: [] } };
  const r = await core.call(me, name as 'items.get', a as never) as { ok: boolean; body?: unknown; error?: { code: string; message: string } }; if (!r.ok) throw new CallFailed(r.error!.code as 'cannot', r.error!.message); await core.settled(); return JSON.parse(JSON.stringify(r.body)) as unknown;
}
const load = Object.assign(<T>(g: () => T) => g(), { quietly: <T>(g: () => T) => g(), later: <T>(g: () => T) => g() }), one = (id: string) => copy.find((x) => x.id === id)!, put = (id: string, now: Item | undefined) => { copy = copy.flatMap((x) => x.id === id ? now ? [now] : [] : [x]); };
type Undo = { undo(): Promise<void> };
/** Changes made on the device itself, with no connection. */
const items = { all: async () => [...copy], fetch: async () => {}, undo: async (x: Undo) => { await x.undo(); return true; }, make: (i: Item): Undo => { copy = [...copy, { ...i, version: 1 }]; return { undo: async () => put(i.id, undefined) }; }, change: (id: string, p: Partial<Item>): Undo => { const was = one(id); put(id, { ...was, ...p, data: { ...was.data, ...p.data } } as Item); return { undo: async () => put(id, was) }; }, remove: (id: string): Undo => { const was = one(id); put(id, undefined); return { undo: async () => { copy = [...copy, was]; } }; } };

/* ---- the model ---- */
export interface Turn { o: { text: string; looks?: { name: string }[]; talk?: { id: string; more?: string } }; look(name: string, a?: Any): Promise<string>; wrote(x: unknown): void } type Does = (t: Turn) => unknown;
export const runs: Turn['o'][] = [], /** what the second reader was asked, and how many had been thought about by then */ readings: (Turn['o'] & { after: number })[] = [], /** the names it was asked about, as something they'd do themselves or not */ sorted: string[] = []; const steps: Does[] = [], waits = new Map<string, (t: string) => void>(); let nth = 0;
/** What it does each time it's run, in turn. With none, there's no model on this phone. */
export const model = (...s: Does[]): void => { world.model = s.length > 0; steps.splice(0, steps.length, ...s); };
const minding: { on: ((d: Any) => void) | null } = { on: null };
async function bridge(name: string, o: Any & Turn['o']): Promise<unknown> {
  if (name === 'mind.found') waits.get(o['call'] as string)?.(o.text); if (name !== 'mind.run') return null; if ((o['shape'] as { name: string }[] | undefined)?.[0]?.name === 'whose') { readings.push({ ...o, after: runs.length }); const x = await world.reads?.(o.text.replace(/^“|”$/g, '')); return x == null ? null : typeof x === 'string' ? { text: x } : { text: '', json: JSON.stringify(x) }; } if ((o['shape'] as { name: string }[] | undefined)?.[0]?.name === 'does') { const title = o.text.replace(/^“|”$/g, ''), x = world.sorts?.(title); sorted.push(title); return x == null ? null : { text: '', json: JSON.stringify({ does: x ? 'sport' : 'not' }) }; } runs.push(o); const f = steps.shift(); if (!f) return null;
  const look = (n: string, a: Any = {}) => new Promise<string>((ok, no) => { if (!o.looks?.some((l) => l.name === n)) return no(new Error(`it has no ${n}`)); const id = `c${++nth}`; waits.set(id, ok); minding.on!({ t: 'look', id: o['id'], call: id, name: n, args: JSON.stringify(a) }); });
  const got = await f({ o, look, wrote: (x) => minding.on!({ t: 'wrote', id: o['id'], text: typeof x === 'string' ? x : JSON.stringify(x) }) }); return got == null ? null : typeof got === 'string' ? { text: got } : { text: '', json: JSON.stringify(got), ...(world.holds && o.talk ? { held: true, ...(o.talk.more ? { on: true } : {}) } : {}) };
}
const ASK = crypto.subtle.importKey('raw', new Uint8Array(32).fill(7), 'AES-GCM', false, ['encrypt', 'decrypt']), whoami = signal({ account: 'acc_ada', name: 'Ada', role: 'owner', zone: 'Europe/London', epoch: 1, has: {} }), stands = signal('in');
export { whoami as me, stands as state };
G.pretend = {
  data: { CallFailed, failed, call, newId, load, items, confirmThen: <T>(g: () => T) => g(), answer: async (n: RouteName, a: Ask) => ({ data: await call(n, a), old: false }), refresh: async () => { if (world.online.peek()) await sync(); }, echoed: async () => { if (world.online.peek()) await sync(); }, online: world.online, stirred: world.stirred, me: whoami, state: stands, useRoute: () => ({ data: undefined }), did: () => {}, kept: { get: async () => undefined, set: async () => {} }, lock: <T>(_: string, g: () => T) => g(), flush: async () => {} },
  ui: { say: (t: string) => { world.told.push(t); } }, router: { at: signal({ path: '/ask' }), go: (to: string) => { world.went.push(to); }, back: () => { world.went.push('back'); }, isPlace: () => true },
  chat: { say: async (to: string, m: { t: string }) => { await world.fail['chat']?.({}); world.said.push({ msg: `msg_${world.said.length}`, to, at: Date.now(), t: m.t }); }, search: async (q: string, to: string) => world.said.filter((c) => !c.back && c.to === to && c.t.includes(q)), takeBack: async (id: string) => { world.said.find((c) => c.msg === id)!.back = true; } },
  engine: { mindHere: async () => world.model ? { size: world.size, room: world.size === 'large' ? 8192 : 4096, name: 'stand-in' } : null, apple: signal(null), canWrite: () => false, engine: signal({ state: 'off' }), look: async () => ({ state: 'off' }), grounded: async () => null, thinker: async () => null },
  hive: { hive: async (name: string) => name === 'private' ? VAULT : null, helpers: async () => undefined }, session: { lookForKey: async () => world.key }, memory: { memory: signal({ state: 'open', rows: [] }), recall: async () => ({ state: 'open', rows: kept }), remember: async (text: string) => { kept.push({ id: `m${kept.length}`, text }); }, forget: async (ids: string[]) => { kept = kept.filter((r) => !ids.includes(r.id)); }, facts: async () => kept.map((r) => r.text), keyFor: () => ASK },
  post: { keepDraft: async () => {}, binDraft: async () => {}, flush: async () => {} }, native: { minding, plainly: <T>(p: T) => p, hello: signal({ can: { mind: true } }), spoken: signal(null), latest: async () => ({}), ask: bridge },
};

/* ---- what a test does with it ---- */
export const M = await import('../src/screens/ask/mind/mind.ts'), D = await import('../src/native/mind-does.ts'), S = await import('../src/screens/ask/mind/store.ts'), T = await import('../src/screens/ask/talk.ts'), W = await import('../src/screens/ask/mind/talk-wait.ts'), N = await import('../src/screens/ask/mind/talk-now.ts'), K = await import('../src/screens/ask/mind/talk-keep.ts'), H = await import('../src/screens/ask/next/how-keep.ts');
// (nobody waits ten seconds in a test but those that are about them)
W.PACE.wait = 0;
export const make = async (item: NewItem): Promise<Item> => { const r = await run<{ item: Item }>('items.make', { body: item }); await sync(); return r.item; };
/** As InFlite has it now. Undefined: it's gone. */
export const item = async (id: string): Promise<Item | undefined> => { const r = await core.call(me, 'items.get', { params: { id } }) as { ok: boolean; body: { item: Item } }; return r.ok ? r.body.item : undefined; };
export const live = async (q: string): Promise<Item[]> => { await sync(); return copy.filter((i) => i.title.includes(q)); };
export const plans = async (state?: string) => (await run<{ plans: { id: string; state: string; title: string }[] }>('plans.list')).plans.filter((p) => !state || p.state === state);
export const today = (): string => new Date().toISOString().slice(0, 10), when = (d: number, t: string): string => new Date(instantOn('Europe/London', addDays(today(), d), t)).toISOString();
export const event = (title: string, d: number, a: string, b: string, data: Any = {}) => make({ type: 'event', title, starts: when(d, a), ends: when(d, b), data: { zone: 'Europe/London', ...data } } as NewItem), person = (name: string, address: string) => make({ type: 'person', title: name, data: { kind: 'person', emails: [address], phones: [] } } as NewItem);
/** Changed by somebody else, or on another device of theirs. */
export const elsewhere = async (id: string, body: Any): Promise<void> => { const { version } = (await item(id))!; await run('items.change', { params: { id }, body: { version, ...body } }); await sync(); }, taken_ = async (id: string): Promise<void> => { const { version } = (await item(id))!; await run('items.remove', { params: { id }, query: { version } }); await sync(); };
export const asks = (q: string, o: Partial<Asking> = {}): Promise<Minded> => M.mind(q, { on: '/ask', ...o }), last = (): Minded => M.minded.peek().at(-1)!, of = (id: string): Minded => M.minded.peek().find((m) => m.id === id)!;
/** One that moves something. */
export const moves = (what: string, to: string, title: string): Does => async ({ look }) => { await look('move_thing', { what, to }); return { title, keep: 'Move it' }; };
/** With nothing in it but the people, and nothing asked. */
export const clear = async (): Promise<void> => { wipe(); await sync(); for (const i of copy) if (i.type !== 'person') await taken_(i.id); }, soon = () => new Promise<void>((ok) => { setTimeout(ok, 60); });
export const wipe = (): void => { M.minded.value = []; W.noneSending(); W.PACE.wait = 0; N.rests.value = false; void K.dropTalk(); H.dropHow(); store.clear(); T.startAfresh(); Object.assign(world, { fail: {}, model: false, holds: false, key: 'locked', size: 'large', reads: null, sorts: null, mails: [], said: [], told: [], asked: [], went: [], chats: [] }); world.online.value = true; runs.length = 0; readings.length = 0; sorted.length = 0; steps.length = 0; };
