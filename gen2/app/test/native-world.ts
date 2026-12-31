// For native.test.ts: the page round ../src/native.ts (its data, its sign-in, its addresses, its receipts) and the app on the
// other side of the bridge, all pretend. Importing this puts them in place, so load native.ts after it.
import { registerHooks } from 'node:module'; import { join } from 'node:path'; import { signal } from '@preact/signals';

const HERE = import.meta.url, HIVE = join(import.meta.dirname, '../../packages/hive/roof'), OURS = /\/app\/src\/(native|native\/watch-plan|session|parts\/in-app|screens\/ask\/engine)\.ts$/;
registerHooks({ resolve: (s, c, next) => c.parentURL && OURS.test(c.parentURL) && /^(\.\.?\/)*(data|router|session|parts\/rides)\.ts$|^@inflite\/ui$|^\.\/hive\.ts$/.test(s) ? { url: HERE, shortCircuit: true } : next(s, c) });
Object.assign(globalThis, { location: new URL('https://2.inflite.ai/'), addEventListener: (t: string, f: (e: Event) => void) => { page.addEventListener(t, f); } }); const page = new EventTarget();
Object.assign(globalThis, { isSecureContext: false, document: { documentElement: { dataset: {} }, visibilityState: 'visible', addEventListener: (t: string, f: (e: Event) => void) => { page.addEventListener(t, f); } } });
const { isPlace } = await import('../src/router.ts'); export { isPlace };

/* ---- the page ---- */
export interface Who { account: string; role: string; theme: string; fresh: boolean }
export class CallFailed extends Error { code: string; constructor(code: string, message = code) { super(message); this.code = code; } }
export const failed = (e: unknown) => e instanceof CallFailed ? e : new CallFailed('broken');
export const me = signal<Who | null>(null), state = signal<'opening' | 'in' | 'out' | 'shut'>('opening'), online = signal(true), changes = signal<ReadonlyMap<string, { item: object | null }>>(new Map());
export const at = { called: [] as { name: string; body?: Record<string, unknown>; params?: Record<string, string> }[], went: [] as string[], said: [] as string[], made: new Map<string, Record<string, unknown>>(), kept: new Map<string, unknown>(), key: 'open' as 'open' | 'locked' | 'none', confirmed: 0, notified: 0, answers: {} as Record<string, (a: { body?: Record<string, unknown> }) => unknown>, order: [] as string[], /** what was handed over as training files, and whether there's no room for another */ sent: [] as { name: string; file: ArrayBuffer }[], full: false, /** whose things aren't shown until InFlite says it's still them */ shut: '' };
export const shut = () => at.shut;
let n = 0;
export async function call(name: string, a: { body?: Record<string, unknown>; params?: Record<string, string> } = {}): Promise<unknown> {
  at.called.push({ name, ...a }); at.order.push(name); const mine = at.answers[name]; if (mine) return mine(a);
  if (name === 'token.make') { if (!me.peek()?.fresh) throw new CallFailed('confirm'); return { id: `tok_${++n}`, token: `if2_${'a'.repeat(43)}`, expires: new Date(Date.now() + 365 * 864e5).toISOString() }; } if (name === 'connections.start') return { state: 'on', key: `ifk_${'b'.repeat(43)}` }; return null;
}
export const confirmThen = async (go: () => Promise<unknown>) => { try { return await go(); } catch (e) { if (failed(e).code !== 'confirm') throw e; at.confirmed++; me.value = { ...me.peek()!, fresh: true }; return go(); } };
const from = <T>(go: () => Promise<T>) => go(); export const load = Object.assign(from, { quietly: from, later: from });
export const live = new Set<(n: object) => void>(), onLive = (f: (n: object) => void) => { live.add(f); return () => { live.delete(f); }; };
export const refresh = async () => {}, newId = (k: string) => `${k}_${++n}`, go = (to: string) => { at.went.push(to); }, say = (text: string) => { at.said.push(text); };
export const kept = { get: async (k: string) => at.kept.get(k), set: async (k: string, v: unknown) => { at.kept.set(k, v); } };
export const items = { all: async (want: (i: object) => boolean) => [...at.made.values()].filter(want), make: (i: { id: string }) => { at.made.set(i.id, i); at.order.push('make'); return { id: i.id, kept: Promise.resolve().then(() => { at.order.push('kept'); }), saved: new Promise(() => {}) }; } };
export const sendFile = async (f: { name: string; file: ArrayBuffer }) => { if (at.full) throw new CallFailed('broken'); at.sent.push(f); at.order.push('sent'); };
export const lookForKey = async () => at.key, sealNote = async (x: object) => `sealed:${JSON.stringify(x)}`, keepNotified = async () => { at.notified++; }, keyState = { peek: () => at.key };
/** Hive's own modules, the real ones. */
export const hive = async (name: string) => name === 'storage' || name === 'device' ? null : await import(join(HIVE, `local-${name}.js`)) as unknown;

/* ---- the app ---- */
export interface Heard { v: number; do: string; [k: string]: unknown }
export const HELLO = { v: 1, app: { version: '2.0.1', build: '1' }, ios: '26.1', can: { health: true, model: 'ready' } as { health: boolean; model: string; ride?: boolean }, pass: null as { account: string; id: string; expires: string } | null, health: 'off', notices: 'off', waiting: 0 };
export const app = { heard: [] as Heard[], hello: structuredClone(HELLO), shares: [] as { id: string; at: string; title: string; text?: string; link?: string }[], /** `short`: more was said of it than there is */ files: [] as { id: string; name: string; bytes: Uint8Array; short?: boolean }[], waiting: () => app.shares.length + new Set(app.files.map((f) => f.id)).size, does: {} as Record<string, (m: Heard) => unknown>, says: (d: unknown) => { page.dispatchEvent(new CustomEvent('inflite:native', { detail: d })); }, asked: (x: string) => app.heard.filter((m) => m.do === x) };
const DOES: Record<string, (m: Heard) => unknown> = {
  hello: (m) => { if (app.hello.pass && app.hello.pass.account !== m.account) { app.hello.pass = null; app.hello.health = 'off'; } return app.hello; }, 'token.set': (m) => { app.hello.pass = { account: m.account as string, id: m.id as string, expires: m.expires as string }; return app.hello; }, out: () => { app.hello.pass = null; return null; },
  'health.on': () => { app.hello.health = 'on'; return app.hello; }, 'health.off': () => { app.hello.health = 'off'; return app.hello; }, 'shares.take': () => ({ shares: app.shares.slice(0, 20) }), 'shares.done': (m) => { app.shares = app.shares.filter((s) => !(m.ids as string[]).includes(s.id)); app.hello.waiting = app.waiting(); return null; },
  'files.take': () => ({ files: app.files.map((f) => ({ id: f.id, n: app.files.filter((x) => x.id === f.id).indexOf(f), name: f.name, size: f.bytes.length + (f.short ? 1 : 0) })) }), 'files.done': (m) => { const left = app.files.filter((f) => !(m.ids as string[]).includes(f.id)); app.files.splice(0, app.files.length, ...left); app.hello.waiting = app.waiting(); return null; },
  'files.read': (m) => { const b = app.files.filter((f) => f.id === m.id)[m.n as number]?.bytes ?? new Uint8Array(), from = m.from as number, next = Math.min(b.length, from + 700_000); return { bytes: Buffer.from(b.subarray(from, next)).toString('base64'), next, whole: next >= b.length }; },
};
export const bridge = { async postMessage(m: Heard) { app.heard.push(structuredClone(m)); at.order.push(m.do); await Promise.resolve(); return structuredClone(await (app.does[m.do] ?? DOES[m.do] ?? (() => null))(m)); } };
export const plug = () => { Object.assign(globalThis, { webkit: { messageHandlers: { inflite: bridge } } }); };
/** Everything as it was before anyone signed in. */
export async function fresh() { state.value = 'opening'; me.value = null; online.value = true; await settle(); app.heard = []; app.hello = structuredClone(HELLO); app.shares = []; app.files.length = 0; app.does = {}; Object.assign(at, { called: [], went: [], said: [], made: new Map(), kept: new Map(), key: 'open', confirmed: 0, notified: 0, answers: {}, order: [], sent: [], full: false, shut: '' }); }
export const settle = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 1)); };
export const signIn = async (x: Partial<Who> = {}) => { me.value = { account: 'acc_ada', role: 'member', theme: 'auto', fresh: true, ...x }; state.value = 'in'; await settle(); };
