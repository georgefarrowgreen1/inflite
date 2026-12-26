// The whole app in a real browser, with everything InFlite answers pretended, for Astra's events in states a real one is seldom in: Maya's, on
// Tuesday 22 December 2026 at nine in the morning.
import { join, resolve } from 'node:path'; import { build } from 'esbuild'; import type { Browser, Page } from 'playwright';
import { routes, type AnswerOf, type AstraEntry, type AstraEvent, type AstraStanding, type RouteName } from '@inflite/contract'; import { styles } from '../../tools/styles.mjs'; import type {} from './hands.ts';

const root = resolve(import.meta.dirname, '../..'), HOME = 'https://in.example'; export const NOW = Date.parse('2026-12-22T09:00:00Z'), MIN = 6e4, HOUR = 60 * MIN, DAY = 24 * HOUR;
export interface Made { files: Map<string, Uint8Array>; html: string }
/** Astra's front page, where it hasn't been made yet: its events are only reached once there's one, so a plain one stands in. Gives the file back untouched when it's real. */
export const front = (name: string, text: string): string => /(^|\/)home-\w+\.js$/.test(name) && text.length < 300 && /= ?null/.test(text) ? text.replace(/= ?null/, '=()=>"Astra"') : text;
export async function made(): Promise<Made> {
  const [js, css] = await Promise.all([build({ absWorkingDir: root, entryPoints: { app: join(root, 'tests/e2e/hands.ts') }, bundle: true, minify: true, splitting: true, format: 'esm', target: 'es2022', jsx: 'automatic', jsxImportSource: 'preact', define: { INFLITE_ALONE: '""', INFLITE_VERSION: '"0"' }, outdir: '/a', write: false, external: ['/hive/*', '/chats/*', '/gen1/*'], logLevel: 'error' }), build({ stdin: styles(), bundle: true, write: false, logLevel: 'error' })]);
  return { files: new Map(js.outputFiles.map((f) => [f.path, f.contents.length < 300 ? new TextEncoder().encode(front(f.path, f.text)) : f.contents])), html: `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>InFlite</title><style>${css.outputFiles[0]!.text}</style></head><body><div id="app"></div><script type="module" src="/a/app.js"></script></body></html>` };
}
export type Says = Partial<Record<RouteName, unknown>>; class No { status: number; code: string; said: string; constructor(status: number, code: string, said: string) { this.status = status; this.code = code; this.said = said; } }
/** What a route says: an answer, something that makes one of what it was asked, or `no(…)`. */
export const no = (status: number, code: string, said = 'Something went wrong here. Try again in a minute.') => new No(status, code, said);

/** It was heard, and the answer never came back. */
export const LOST = Symbol('lost');

export const event = (over: Partial<AstraEvent> = {}): AstraEvent => ({ id: 'ast_hill', title: 'Sunday hill climb', kind: 'hill', course: 'summit8', starts: new Date(NOW + 5 * DAY + HOUR).toISOString(), space: 'spc_club', host: { account: 'acc_tom', name: 'Tom Reyes' }, mine: false, entered: null, riders: 3, ...over });
export const row = (name: string, over: Partial<AstraEntry> = {}): AstraEntry => ({ account: `acc_${name.split(' ')[0]!.toLowerCase()}`, name, me: name.startsWith('Maya'), team: 1, metres: 0, finish: null, sensor: null, ruling: null, captain: false, ...over });
export const got = (e: AstraEvent, rows: AstraEntry[], over: Partial<AnswerOf<'astra.event'>> = {}): AnswerOf<'astra.event'> => ({ event: { ...e, riders: rows.length, entered: (rows.find((r) => r.me)?.team ?? null) as AstraEvent['entered'] }, rows, plan: null, captain: false, ...over });
export const placed = (name: string, rank: number, points: number, over: Partial<AstraStanding> = {}): AstraStanding => ({ account: `acc_${name.split(' ')[0]!.toLowerCase()}`, name, me: name.startsWith('Maya'), team: 1, rank, points, wins: 0, starts: 1, division: 'Club', change: 0, qualifying: 80_000 + rank * 900, ...over });
const them = (role: string) => [{ account: 'acc_maya', name: 'Maya Lind', role }, { account: 'acc_tom', name: 'Tom Reyes', role: 'edit' }, { account: 'acc_ada', name: 'Ada Marsh', role: 'view' }];
export const usual = (): Says => ({
  'me.get': { account: 'acc_maya', name: 'Maya Lind', role: 'member', email: null, zone: 'Europe/London', home: { label: 'Lewes', lat: 50.87, lon: 0 }, theme: 'auto', morning: null, pinned: ['astra'], has: { password: false, passkeys: 1, recovery: true, trusted: 0, gen1: false }, epoch: 1, fresh: false, created: '2026-12-01T09:00:00Z' },
  'spaces.list': { spaces: [{ id: 'spc_club', name: 'Ride club', kind: 'group', role: 'owner', members: them('owner'), version: 1 }, { id: 'spc_family', name: 'Family', kind: 'household', role: 'edit', members: them('edit').slice(0, 2), version: 1 }] },
  'people.list': { people: [{ id: 'per_tom', name: 'Tom Reyes', account: 'acc_tom' }, { id: 'per_ada', name: 'Ada Marsh', account: 'acc_ada' }, { id: 'per_nan', name: 'Nan' }], shared: [] },
  'astra.home': { home: 'here', since: '2026-12-01T09:00:00.000Z', kept: [], road: null, times: [], events: [] }, 'astra.events': { events: [], bases: [] }, 'items.list': { items: [], next: null },
});
const MATCH = (Object.entries(routes) as [RouteName, { method: string; path: string }][]).map(([name, r]) => ({ name, method: r.method, of: new RegExp(`^${r.path.replace(/[.]/g, '\\.').replace(/\{[^}]+\}/g, '[^/]+')}$`), plain: !r.path.includes('{') })).sort((a, b) => Number(b.plain) - Number(a.plain));
export interface Seen { p: Page; errors: string[]; asked: { name: string; body: unknown; url: URL; key?: string }[]; says: Says; go(to: string): Promise<void>; offline(off: boolean): Promise<void>; close(): Promise<void> }
export async function open(b: Browser, m: Made, path: string, over: Says = {}): Promise<Seen> {
  const c = await b.newContext({ viewport: { width: 1366, height: 860 }, locale: 'en-GB', timezoneId: 'Europe/London', serviceWorkers: 'block' }), errors: string[] = [], asked: Seen['asked'] = [], says: Says = { ...usual(), ...over }; let off = false;
  await c.clock.install({ time: new Date(NOW) });
  await c.route('**/*', async (r) => {
    const u = new URL(r.request().url()); if (u.origin !== HOME) return r.abort(); const f = m.files.get(u.pathname); if (f) return r.fulfill({ contentType: 'text/javascript', body: Buffer.from(f) }); if (!u.pathname.startsWith('/v2/')) return r.fulfill({ contentType: 'text/html', body: m.html }); if (off) return r.abort('internetdisconnected');
    const way = MATCH.find((x) => x.method === r.request().method() && x.of.test(u.pathname)), post = r.request().postData(), body = post ? JSON.parse(post) as unknown : undefined; asked.push({ name: way?.name ?? u.pathname, body, url: u, key: r.request().headers()['idempotency-key'] }); let a = way && says[way.name]; if (typeof a === 'function') a = (a as (u: URL, b: unknown) => unknown)(u, body);
    const json = (status: number, x: unknown) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(x) }); return a === LOST ? r.abort('connectionreset') : a instanceof No ? json(a.status, { error: { code: a.code, message: a.said, request: 'r' } }) : a === undefined ? json(404, { error: { code: 'not_found', message: 'It isn’t here.', request: 'r' } }) : json(200, a);
  });
  await c.routeWebSocket('**/*', () => {}); const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(HOME + path); await p.waitForFunction(() => typeof hands !== 'undefined' && hands.data.state.value !== 'opening');
  return { p, errors, asked, says, go: (to) => p.evaluate((x) => hands.router.go(x), to), offline: async (x) => { off = x; await c.setOffline(x); await p.waitForFunction((y) => hands.data.online.value === !y, x); }, close: () => c.close() };
}
