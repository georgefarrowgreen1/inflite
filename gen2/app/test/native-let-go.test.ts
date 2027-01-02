// What a page has in its own hands goes from it as Money, Mail or Chats is locked on this iPhone, and is there again once that's open: what was approved on it and what couldn't be, what it had read on to, and the day that's held against an assistant's.
// It's the real pages, and the real way of taking things out (app/src/native/locks.ts), with only InFlite's answers made up, as all that's in them is.
import { afterEach, test } from 'node:test'; import assert from 'node:assert/strict'; import { createRequire, registerHooks } from 'node:module'; import { readFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { signal } from '@preact/signals'; import { options, type ComponentType } from 'preact'; import { CallFailed, sift, sifted } from '@inflite/client'; import type { Paper } from '../src/native/paper.ts'; import type { Does, MakerProps } from '../src/native/made.ts';

/* ---- a page with nothing on it, which is all these draw ---- */
delete (globalThis as { BroadcastChannel?: unknown }).BroadcastChannel; /* (an open one would keep this going) */
class Bare extends EventTarget { childNodes: unknown[] = []; dataset = {}; style = {}; nodeType = 1; localName = 'div'; namespaceURI = 'http://www.w3.org/1999/xhtml'; firstChild = null; ownerDocument: unknown = null; insertBefore(x: unknown) { this.childNodes.push(x); return x; } removeChild() { /* nothing's ever drawn */ } querySelector() { return null; } querySelectorAll() { return []; } getAttribute() { return null; } setAttribute() { /* nor set */ } }
const page = new EventTarget(), doc = Object.assign(new Bare(), { documentElement: new Bare(), body: new Bare(), head: new Bare(), visibilityState: 'visible', createElement: () => new Bare(), createElementNS: () => new Bare(), createTextNode: () => new Bare(), cookie: '' });
Object.assign(globalThis, { document: doc, location: new URL('https://inflite.ai/'), history: { state: null, replaceState: () => {}, pushState: () => {} }, addEventListener: page.addEventListener.bind(page), removeEventListener: page.removeEventListener.bind(page), dispatchEvent: page.dispatchEvent.bind(page), matchMedia: () => ({ matches: false, addEventListener: () => {} }), requestAnimationFrame: (f: () => void) => setTimeout(f, 0), cancelAnimationFrame: clearTimeout, HTMLElement: Bare, INFLITE_ALONE: false });
for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(globalThis, k, { value: { getItem: () => null, setItem: () => {}, removeItem: () => {} }, configurable: true }); options.debounceRendering = (f) => { setTimeout(f, 0); };

/* ---- InFlite, as it answers ---- */
type Any = Record<string, unknown>; type Ask = { query?: Any; params?: Any } | null; const said = signal<Record<string, (ask: Ask) => unknown>>({}), keyed = new Map<string, unknown>();
/** (the same answer's the same thing each time it's asked for, as it is there) */
const whole = (name: string, ask: Ask): unknown => { const f = said.value[name]; if (!f) return undefined; const k = `${name} ${JSON.stringify(ask)}`; if (!keyed.has(k)) keyed.set(k, f(ask)); return keyed.get(k); }, now = (x: Record<string, (ask: Ask) => unknown>) => { keyed.clear(); said.value = { ...said.peek(), ...x }; };
/** What's left of it is one thing too, until what's locked changes. */
const left = new WeakMap<object, Map<unknown, unknown>>(), held = (name: string, ask: Ask): unknown => { const x = whole(name, ask), by = sift.value; if (!by) return x; const all = left.get(by) ?? new Map<unknown, unknown>(); left.set(by, all); if (!all.has(x)) all.set(x, by(name, x)); return all.get(x); };
let does: Record<string, (ask: Ask) => unknown> = {}; const quiet = async () => {}, tick = signal(0);
const DATA: Any = {
  me: signal({ account: 'acc_ada', name: 'Ada Lind', role: 'owner', zone: 'Europe/London', has: {} }), online: signal(true), problems: signal([]), waiting: signal(0), state: signal('in'), stirred: tick, changes: signal(new Map()), disk: { all: async () => [] }, asOf: () => 0, refresh: quiet, filed: new Map(),
  useRoute: (name: string, ask: Ask) => { const data = ask ? held(name, ask) : undefined; return { data, error: null, waiting: !!ask && data === undefined, stale: false, at: 1, refresh: quiet }; }, useItem: () => ({ item: null, waiting: false }), useHad: () => ({ data: undefined, at: 0 }),
  call: async (name: string, ask: Ask = null) => { const f = does[name]; return sifted(`>${name}`, f ? await f(ask) : whole(name, ask)); }, answer: async (name: string, ask: Ask) => ({ data: sifted(`>${name}`, whole(name, ask)), old: false }), failed: (e: unknown) => e, CallFailed, confirmThen: (f: () => unknown) => f(), load: Object.assign((f: () => unknown) => f(), { quietly: (f: () => unknown) => f(), later: (f: () => unknown) => f(), able: quiet }),
};
Object.assign(globalThis, { pretend: { data: DATA, native: { hello: signal({ native: 'on', can: { native: 14, locks: true } }) }, router: { at: signal({ path: '/' }), go: () => {}, asks: signal(null), back: () => {}, useTitle: () => {} }, other: {} } });
/** What draws for a browser, and what these only open a sheet of or ask of somewhere else, is there by name and does nothing. */
const PLACES: [RegExp, string][] = [[/(?:^|\/)data\.ts$/, 'data'], [/(?:^|\/)native\.ts$/, 'native'], [/\/router\.ts$/, 'router'], [/^@inflite\/ui(?:\/|$)|\/session\.ts$|\/chat\.ts$|\/chat\/|\/run\.tsx$|\/acts\.tsx$|\/offer\.tsx$|\/ask-people\.tsx$|\/copy\.ts$|\/connect\.tsx$|\/reach\.tsx$|\/ender\.tsx$|\/assistant\.tsx$|\/library\/bin\.tsx$|\/likes\.tsx$|\/put-back\.ts$|\/this-iphone\.tsx$|\/why\.tsx$/, 'other']], esbuild = createRequire(import.meta.url)('esbuild') as typeof import('esbuild');
const taken = (parent: string, s: string): string[] => { const src = readFileSync(fileURLToPath(parent), 'utf8'); return [...src.matchAll(/(?:import|export) (?:(\w+)(?:, )?)?(?:\{([^}]*)\} )?from '([^']+)'/g)].flatMap((m) => m[3] === s ? [...(m[1] ? ['default'] : []), ...(m[2] ?? '').split(',').map((x) => x.trim()).filter((x) => x && !x.startsWith('type ')).map((x) => x.split(' as ')[0]!)] : []); };
registerHooks({
  resolve(s, c, next) { const p = (c.parentURL ?? '').split('?')[0]!; if (!p.startsWith('file:') || !p.includes('/app/src/')) return next(s, c); const is = PLACES.find(([r]) => r.test(s))?.[1]; if (!is) return next(s, c); return { url: `pretend:${is}/${[...new Set(taken(p, s))].join(',')}`, shortCircuit: true }; },
  load(u, c, next) { const m = /^pretend:(\w+)\/(.*)$/.exec(u); if (m) return { format: 'module', shortCircuit: true, source: `const p = globalThis.pretend.${m[1]}, no = () => null;\n${m[2]!.split(',').filter(Boolean).map((n) => n === 'default' ? 'export default no;' : `export const ${n} = '${n}' in p ? p.${n} : no;`).join('\n')}` }; return u.endsWith('.tsx') ? { format: 'module', shortCircuit: true, source: esbuild.transformSync(readFileSync(fileURLToPath(u), 'utf8'), { loader: 'tsx', jsx: 'automatic', jsxImportSource: 'preact', format: 'esm' }).code } : next(u, c); },
});
Object.assign((globalThis as unknown as { pretend: { other: Any } }).pretend.other, { approving: async (id: string, steps?: string[]) => await (DATA.call as (n: string, a: Ask) => Promise<unknown>)('plans.approve', { params: { id }, query: { steps } }), home: signal('here'), useShared: () => ({ spaces: [] }), useSpaces: () => ({ spaces: [], ready: true, nameOf: () => '' }), its: (x: unknown) => x, things: (x: Any[]) => x.map((row) => ({ of: 'thing', row })), letters: () => [], useHold: () => ({ hold: null, busy: '' }) });
const { render, h } = await import('preact'), { sieveOf } = await import('../src/native/locks.ts'), OF: Record<string, 'money' | null> = { itm_bill: 'money', itm_bill2: 'money', itm_walk: null }, rest = (ms = 120) => new Promise((ok) => { setTimeout(ok, ms); });
const shuts = (is: boolean) => { sift.value = is ? sieveOf(new Set(['money']), (id) => OF[id]) : null; };
const open = new Set<() => void>(); /* (a page that's left there keeps its clock going, and nothing would end) */ afterEach(() => { for (const f of open) f(); open.clear(); shuts(false); });
async function opens(file: string, name: string, at: string, more: object = {}) {
  const Made = (await import(`../src/native/${file}`) as Record<string, ComponentType<MakerProps>>)[name]!, got: { paper: Paper | null; does: Does } = { paper: null, does: {} }, box = new Bare(); box.ownerDocument = doc;
  render(h(Made, { at, query: {}, shows: true, say: (p: Paper | null, d?: Does, _?: unknown, only?: boolean) => { if (!only) got.paper = p; got.does = d ?? {}; }, ...more } as never), box as never); open.add(() => render(null, box as never)); await rest();
  return { says: () => JSON.stringify(got.paper), press: async (id: string, v?: string) => { assert.ok(got.does[id], `${id} isn’t there: ${Object.keys(got.does).join(' ')}`); await got.does[id](v); await rest(); } };
}
/** It's there, it's gone as Money's locked with all else still there, and it's back. */
async function letsGo(p: Awaited<ReturnType<typeof opens>>, its: RegExp, stays?: RegExp) { assert.match(p.says(), its); shuts(true); await rest(); assert.doesNotMatch(p.says(), its); if (stays) assert.match(p.says(), stays); shuts(false); await rest(); assert.match(p.says(), its); }

const AT = new Date(Date.now() - 36e5).toISOString(), bill = (id: string, title: string) => ({ id, do: 'create', say: `Add the bill ${title}, £22.`, item: { type: 'money', title, data: { kind: 'bill', amount: -2200, currency: 'GBP' } } }), walk = { id: 'w1', do: 'create', say: 'Add “Walk at Keswick”.', item: { type: 'task', title: 'Walk at Keswick', data: {} } };
const plan = (id: string, steps: object[], o: object = {}) => ({ id, title: `Plan ${id}`, state: 'proposed', by: 'connector', created: AT, steps, results: [], mark: `m${id}`, was: [], from: { id: 'app_1', name: 'Hollin' }, ...o });
const yes = (x: ReturnType<typeof plan>, ok = true) => ({ ...x, state: ok ? 'done' : 'part-done', results: x.steps.map((s) => ({ step: (s as { id: string }).id, ok, ...(ok ? { item: 'itm_new' } : { message: 'It couldn’t be done.' }) })) });

test('a plan that was approved on its own page, and is off the list since, isn’t said once Money’s locked', async () => {
  const p = plan('pln_1', [bill('b1', 'Boiler cover')]); now({ 'plans.list': () => ({ plans: [p] }), 'plans.hidden': () => ({ clashes: [] }), 'day.get': () => ({ days: [], missing: [] }), 'access.list': () => ({ access: [] }) }); does = { 'plans.approve': () => { now({ 'plans.list': () => ({ plans: [] }) }); return { plan: yes(p) }; } };
  const one = await opens('yes.tsx', 'default', '/ask/plan/pln_1', { id: 'pln_1' }); await one.press('yes:go'); await letsGo(one, /Boiler cover/);
});
test('what a yes couldn’t do is said by name only while that can be seen, and what else was done stays', async () => {
  const a = plan('pln_a', [walk], { run: 'run_1' }), b = plan('pln_b', [bill('b1', 'Boiler cover')], { run: 'run_1', title: 'Boiler cover for the year' }), job = { id: 'job_1', name: 'Morning look', state: 'on', days: [1], at: '08:00', app: { id: 'app_1', name: 'Hollin', known: true }, runs: [{ id: 'run_1', started: AT, ended: AT, put: 2, kept: 0 }] };
  for (const [file, name, at, press, more] of [['ask-asked.tsx', 'default', '/ask/left/run_1', 'yes:go', { id: 'run_1' }], ['jobs.tsx', 'default', '/settings/jobs', 'keep', {}]] as const) {
    now({ 'plans.list': () => ({ plans: [a, b] }), 'jobs.list': () => ({ jobs: [job] }) }); does = { 'plans.approve': (x) => { if (x!.params!.id === 'pln_b') throw new CallFailed('offline', 'There’s no connection.'); return { plan: yes(a) }; } };
    const p = await opens(file, name, at, more); await p.press(press); await letsGo(p, /Boiler cover for the year: There’s no connection/, /Kept 1/);
  }
});
test('where all that was kept is locked since, it’s never said that nothing was', async () => {
  const b = plan('pln_b', [bill('b1', 'Boiler cover')], { run: 'run_1' }), job = { id: 'job_1', name: 'Morning look', state: 'on', days: [1], at: '08:00', app: { id: 'app_1', name: 'Hollin', known: true }, runs: [{ id: 'run_1', started: AT, ended: AT, put: 1, kept: 1 }] }; now({ 'plans.list': () => ({ plans: [b] }), 'jobs.list': () => ({ jobs: [job] }) }); does = { 'plans.approve': () => ({ plan: yes(b) }) };
  const p = await opens('ask-asked.tsx', 'default', '/ask/left/run_1', { id: 'run_1' }); await p.press('yes:go'); assert.match(p.says(), /Kept 1/); shuts(true); await rest(); assert.doesNotMatch(p.says(), /Nothing was kept|Nothing has changed|Boiler/); assert.match(p.says(), /You kept 1 of 1/);
});
test('the second page of their changes lets go of a bill as the first does', async () => {
  const e = (id: string, item: string, say: string) => ({ id, at: AT, by: 'you', who: 'Ada', say, item, undo: 'can' }); now({ 'journal.list': (x) => x?.query?.cursor ? { entries: [e('j3', 'itm_bill2', 'Changed “Boiler cover £18 second”'), e('j4', 'itm_walk', 'Moved “Walk at Keswick”')], next: null } : { entries: [e('j1', 'itm_bill', 'Added “Boiler cover first”'), e('j2', 'itm_walk', 'Added “Walk at Keswick”')], next: 'c2' } }); does = {};
  const p = await opens('data-page.tsx', 'Changes', '/settings/changes'); await p.press('more'); assert.match(p.says(), /Boiler cover first/); await letsGo(p, /Boiler cover £18 second/, /Moved “Walk at Keswick”/);
});
test('and so does the Bin', async () => {
  const row = (id: string, type: string, title: string) => ({ id, type, title, removed: AT, goes: new Date(Date.now() + 2e9).toISOString(), mine: true, inside: 0, space: 'me', kind: type === 'money' ? 'bill' : undefined }); now({ 'bin.list': (x) => x?.query?.cursor ? { items: [row('itm_bill2', 'money', 'Boiler cover second'), row('itm_walk2', 'task', 'Pack the boots')], next: null, kinds: [] } : { items: [row('itm_bill', 'money', 'Boiler cover first'), row('itm_walk', 'task', 'Walk at Keswick')], next: 'c2', kinds: [] } });
  now({ 'mail.list': () => ({ threads: [], next: null, count: 0, missing: [] }) }); const p = await opens('bin.tsx', 'default', '/bin'); await p.press('more'); await rest(); assert.match(p.says(), /Boiler cover first/); await letsGo(p, /Boiler cover second/, /Pack the boots/);
});
test('what an assistant sees is held against the day as it can be seen now, before it’s been asked again', async () => {
  const m = (id: string, type: string, title: string) => ({ id, type, title, slot: 'all-day', space: 'me', kind: type === 'money' ? 'bill' : type }), day = { days: [{ date: '2026-12-31', moments: [m('itm_bill', 'money', 'Boiler cover'), m('itm_walk', 'task', 'Walk at Keswick')] }], missing: [] }, reach = { scopes: ['day:read'], spaces: 'all', acts: 'ask' };
  now({ 'day.get': () => day, 'access.list': () => ({ access: [{ id: 'app_1', kind: 'app', name: 'Hollin', site: 'https://inflite.ai', reach }] }) }); let n = 0; does = { 'access.sees': async () => { if (n++) await new Promise(() => {}); return { open: true, days: day.days, missing: [] }; } };
  const p = await opens('assistant-page.tsx', 'SeesIt', '/settings/access/app_1/sees', { id: 'app_1' }); await letsGo(p, /Boiler cover/, /Walk at Keswick/);
});
