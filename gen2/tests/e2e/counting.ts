// How many times a page asks InFlite for anything, and what for: each request by the name the contract gives it. What asks.test.ts stands on.
//
//   const c = counting(context)                         from here on, everything every page of theirs asks for
//   await c.during(() => p.goto('/'))                   what's asked while that's done, and until it's been still for a while: Asked[]
//   tally(asked)                                        { 'day.get': 1, … }, the most asked for first
//   await hidden(p, true)                               the page is put away, as a phone or another tab does;  false  they're back
//   await context.addInitScript(phone)                  the page finds itself in the iPhone app, which draws its pages (native), and says when it was given each
//
// Not counted: the page's own files, and the stream being opened. A picture is asked for as a file is (file.get, photo.get), so it's by itself in `pictures`.
import type { BrowserContext, Page } from 'playwright'; import { routes, type RouteName } from '@inflite/contract';

const TABLE = Object.entries(routes as Record<string, { method: string; path: string }>).map(([name, r]) => ({ name, method: r.method, is: new RegExp(`^${r.path.replace(/\{\w+\}/g, '[^/]+')}$`), holes: (r.path.match(/\{/g) ?? []).length })).sort((a, b) => a.holes - b.holes);
/** What the contract calls it: the one with the fewest parts left open, as /v2/mail/threads is mail.list and nobody's mail.thread. */
export const nameOf = (method: string, path: string): string => TABLE.find((r) => r.method === method && r.is.test(path))?.name ?? `${method} ${path}`;
export interface Asked { name: RouteName | string; path: string; at: number; page: Page | null }
/** Something the stream said: for seeing why anything was asked for. */
export interface Heard { said: string; at: number }
const PICTURES = /^(file\.(get|small|look)|photo\.get|space\.photo)$/;
/** Without the pictures: how many there are goes by what's on somebody's pages, and each is only fetched once. */
export const pictures = (all: Asked[]): Asked[] => all.filter((x) => PICTURES.test(x.name)); export const things = (all: Asked[]): Asked[] => all.filter((x) => !PICTURES.test(x.name));
export const tally = (all: Asked[]): Record<string, number> => { const n: Record<string, number> = {}; for (const x of all) n[x.name] = (n[x.name] ?? 0) + 1; return Object.fromEntries(Object.entries(n).sort(([, a], [, b]) => b - a)); };
export const wait = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms); });

export function counting(c: BrowserContext) {
  const all: Asked[] = [], heard: Heard[] = [];
  c.on('page', (p) => p.on('websocket', (w) => w.on('framereceived', ({ payload }) => { if (/^\{/.test(String(payload))) heard.push({ said: String(payload), at: Date.now() }); })));
  c.on('request', (r) => { const u = new URL(r.url()); if (!u.pathname.startsWith('/v2/') || u.pathname === '/v2/live') return; let page: Page | null = null; try { page = r.frame().page(); } catch { /* (the service worker's own) */ } all.push({ name: nameOf(r.method(), u.pathname), path: u.pathname.slice(3) + u.search, at: Date.now(), page }); });
  return { all, heard,
    /** What's asked for while this is done, and after it, until nothing has been for `still` ms, and for `least` whatever happens. */
    async during(go: () => Promise<unknown>, { still = 3000, least = 5000, most = 40_000 } = {}): Promise<Asked[]> { const n = all.length, from = Date.now(); await go(); const done = Date.now(); for (;;) { const now = Date.now(); if (now - from > most || now - done >= least && now - Math.max(done, all.at(-1)?.at ?? 0) >= still) return all.slice(n); await wait(100); } } };
}
/** Put away, or looked at again: a browser with nobody at it never hides a page by itself. */
export const hidden = (p: Page, away: boolean): Promise<void> => p.evaluate((x) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => x ? 'hidden' : 'visible' }); document.dispatchEvent(new Event('visibilitychange')); }, away);
/** What answers for the iPhone app, in the page: it draws every page, and has its own sign-in made, which it keeps. `papers`: when it was given each. */
export const phone = (): void => {
  const hello = { v: 1, app: { version: '3.78.1', build: '9' }, ios: '27.0', can: { health: false, model: 'cannot', native: 11 }, native: 'on', pass: JSON.parse(localStorage.getItem('phone:pass') ?? 'null') as object | null, health: 'off', notices: 'off', waiting: 0 }, papers: Record<string, number> = {};
  Object.assign(globalThis, { papers, webkit: { messageHandlers: { inflite: { postMessage: async (m: { do: string; account?: string; id?: string; expires?: string; paper?: { at: string } }) => {
    if (m.do === 'native.paper' && m.paper) papers[m.paper.at] ??= performance.now(); if (m.do === 'token.set') localStorage.setItem('phone:pass', JSON.stringify(hello.pass = { account: m.account, id: m.id, expires: m.expires }));
    return ['hello', 'native.use', 'token.set'].includes(m.do) ? structuredClone(hello) : m.do === 'shares.take' ? { shares: [] } : null;
  } } } } });
};
declare global { var papers: Record<string, number> }
