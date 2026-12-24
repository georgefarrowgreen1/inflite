// What the first generation's own pages and workers ask of inflite.ai once this InFlite answers there, and which address
// someone is at when there's more than one.
import type { Alone } from '@inflite/contract/alone.ts';
import type { Env, World } from './env.ts';
import { RELEASE } from './openapi.ts';

/** What this says it is, to a page of the older InFlite: never what one of those would. */
const SAID = `InFlite ${RELEASE}`;
/** Every address this answers at: `ORIGIN`, then those in `ALSO`. */
export const oursOf = (env: Pick<Env, 'ORIGIN' | 'ALSO'>) => [env.ORIGIN ?? 'https://inflite.ai', ...(env.ALSO ?? '').split(',').map((s) => s.trim()).filter(Boolean)];
/** Whether `HOME` is this InFlite's just now, null when that couldn't be told. It's given by laying a route and can be taken back in seconds, when no release could follow, so it's asked:
 *  here `/version` gives its build as its `app` too (`old`, below), and the first InFlite's doesn't. */
async function isHere(home: string): Promise<boolean | null> {
  try { const r = await fetch(`${home}/version`, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(2500) }); if (r.status >= 500) return null; const is = r.ok ? await r.json().catch(() => null) as { app?: unknown; build?: unknown } | null : null; return typeof is?.app === 'string' && is.app === is.build; } catch { return null; }
}
/** (only ever an answer: what one request is waiting for ends with it, so another that waited for the same would never be told) */
const seen = new WeakMap<object, { till: number; is: boolean }>();
/** Where InFlite is, for what goes to somebody else: a link in an email, an invitation. That's `HOME` from the minute it's this InFlite's until the minute it isn't, and `ORIGIN`, which always is, on either side.
 *  Never where a passkey was used or somebody comes back to: that's wherever they are. A moment when it can't be told changes nothing. */
export async function homeNow(env: Pick<Env, 'ORIGIN' | 'HOME'>): Promise<string> {
  const own = env.ORIGIN ?? 'https://inflite.ai', { HOME } = env; if (!HOME || HOME === own) return own; const had = seen.get(env); if (had && Date.now() < had.till) return had.is ? HOME : own;
  const is = await isHere(HOME) ?? seen.get(env)?.is ?? false; seen.set(env, { till: Date.now() + 60e3, is }); return is ? HOME : own;
}
/** The address people should be at, once the one they're used to only sends them on: null while it doesn't, which is until `HOME` has been this InFlite's for `SEND_ON` days, and while it isn't. (`moved`: when it came here, as identity has it.)
 *  Asked afresh every time, and never on a guess: whoever was sent there after it was given back would find the first InFlite. */
export async function movedTo(env: Pick<Env, 'ORIGIN' | 'HOME' | 'SEND_ON'>, moved: string | undefined): Promise<string | null> {
  const days = /^[1-9]\d?$/.test(env.SEND_ON ?? '') ? Number(env.SEND_ON) : 0; return days && env.HOME && moved && Date.now() - Date.parse(moved) >= days * 864e5 && await isHere(env.HOME) ? env.HOME : null;
}
/** inflite.ai, where the first generation was: staging's, then the one a test gives itself. */
const HOME = new Set(['inflite.ai', '1.2-next.inflite.ai', 'home.localhost']);
/** Whether that's where they are. (`own` is only ever one of ours, so until that address is, nobody's there) */
export const atHome = (own: string) => HOME.has(new URL(own).hostname);
/** Which app that address is, when it's one by itself, or null: all of InFlite's there. */
export function aloneAt(env: Pick<Env, 'ALONE'>, own: string): Alone | null { return (env.ALONE ?? '').split(',').some((x) => x.trim() === `${own}=weather`) ? 'weather' : null; }
/** Whether the first generation answered there once, and may again: nothing said there may outlast that. */
export const mayGoBack = (env: Pick<Env, 'ALONE'>, own: string) => atHome(own) || aloneAt(env, own) !== null;

/** Each of its apps had a worker of its own once, over its own folder, and one of those is asked before ours is. What each called what it kept. */
const KEPT: Record<string, string> = { weather: 'wx-', fitness: 'fitness-app-', markets: 'markets-app-', chats: 'inflight-shell', mail: 'mail-app-', status: '' };
/** What each is replaced with, as the first generation did it: it lets go of what that one kept and of the folder, and opens again a page it had
 *  open there. A page that says it can find its own way isn't touched: someone may be writing in it. */
const retired = (app: string) => `const APP = ${JSON.stringify(app)}, KEPT = ${JSON.stringify(KEPT[app])};
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  try { if (KEPT) for (const k of await caches.keys()) if (k.startsWith(KEPT)) await caches.delete(k); } catch { /* storage is off */ }
  await self.registration.unregister();
  await Promise.all((await self.clients.matchAll({ type: 'window' })).map(async (page) => {
    const u = new URL(page.url); if (page.frameType === 'nested' || u.pathname !== '/' + APP + '/' && u.pathname !== '/' + APP + '/index.html') return;
    const knows = await new Promise((ok) => { const c = new MessageChannel(), t = setTimeout(() => ok(false), 1000); c.port1.onmessage = (m) => { if (m.data?.ifl === 'routed') { clearTimeout(t); ok(true); } }; page.postMessage({ ifl: 'route', url: u.pathname + u.search + u.hash }, [c.port2]); });
    if (!knows) await page.navigate(page.url);
  }).map((x) => x.catch(() => { /* it's been closed */ })));
})()));
`;
/** The page this InFlite shows the older Fitness in, and what its sums run in, which asks for the rest of itself. */
const FRAMED = /^\/(frame\/fitness|api\/fitness\/time-trial\/model)$/, within = (own: string, from: string | null) => { try { const u = new URL(from ?? ''); return u.origin === own ? u.pathname : ''; } catch { return ''; } };
const answer = (body: string, type: string, status = 200, more: Record<string, string> = {}) => new Response(body, { status, headers: { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store', ...more } });
/** What the first generation's pages and workers go on asking for on devices that still have them, at an address that was its own. Null for all the rest, which is a page's.
 *  Nothing's kept by a browser or for good, as the address may be given back. */
export function old(w: World, r: Request): Response | null {
  if (!mayGoBack(w.env, w.own)) return null; const p = new URL(r.url).pathname, read = r.method === 'GET' || r.method === 'HEAD';
  // (a page of its own that's open keeps what it couldn't send while it's told to wait. Told anything else, it would call that a failure, or empty itself.
  // Nobody's asked who they are, and nothing's counted, so that this is all it's ever told)
  // (Chat's client, which this InFlite still runs for anyone whose chats have gone back, asks by the same names: a sign-in that's no sign-in of anybody's, which only
  // app/src/chat-gen1.ts gives it, says it's that one. It's then asked who they are like everything else that goes through)
  if (atHome(w.own) && p.startsWith('/api/pigeon/') && r.headers.get('authorization') === 'Bearer the-front-door-has-it') return null;
  // (so does the page this InFlite shows the older Fitness in, for as long as somebody's training is still there. Which page asked is all that tells it from the older one's own)
  if (atHome(w.own) && p.startsWith('/api/fitness/') && FRAMED.test(within(w.own, r.headers.get('referer')))) return null;
  if (p === '/api' || p.startsWith('/api/')) { r.body?.cancel().catch(() => {}); return answer('{"error":"InFlite has changed. Close it and open it again."}', 'application/json', 503, { 'retry-after': '3600' }); }
  if (!read) return null;
  // (what that page looks at to see whether there's a newer one, before it asks our worker to take over: app/public/sw.js. It goes by whether this is the very
  // one it is, and the older apps have numbers of the same kind: so it's said in a way none of theirs ever was: SAID)
  if (p === '/version') return answer(JSON.stringify({ app: SAID, build: SAID, min: null }), 'application/json');
  const app = /^\/(\w+)\/sw\.js$/.exec(p)?.[1]; return app && Object.hasOwn(KEPT, app) ? answer(retired(app), 'text/javascript') : null;
}
