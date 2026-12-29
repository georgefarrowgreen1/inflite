// The app itself. One page for every place in it, its files, and the few addresses other programs look for.
import type { Env, World } from './env.ts';
import { b64std } from './hash.ts';
import { staysAlone } from '@inflite/contract/alone.ts';
import { aloneAt, homeNow, mayGoBack } from './old.ts';
import { fitnessFrame, mailFrame, pagePolicy, policyOf } from './headers.ts';
import { resourceInfo, resourcesOf } from './apps.ts';

/** The first part of every address the app has. Anything else gets the same page, which says it isn't here, and a 404. */
export const PLACES = new Set(['', ...'day week month people library ask weather fitness money mail astra status settings welcome join signin qr recover undo apps about privacy terms chat chats markets item items trip trips space spaces note notes list lists file files bin trash storage search add new alerts changes connections coming contact stayed today os roof calendar hive atlas tracker pigeon'.split(' ')]);
const text = (s: string, type = 'text/plain; charset=utf-8', cache = 'public, max-age=3600') => new Response(s, { headers: { 'content-type': type, 'cache-control': cache } });
const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=3600', 'cross-origin-resource-policy': 'cross-origin' } });
const go = (to: string, status = 302) => new Response(null, { status, headers: { location: to } });
/** To the tidier address of the same page, for good: except where the first generation was, which sends people the other way. A browser that remembered both would go round and round once it's back. */
const tidy = (w: World, path: string) => mayGoBack(w.env, w.own) ? forNow(w.own + path) : go(w.own + path, 308), forNow = (to: string) => new Response(null, { status: 302, headers: { location: to, 'cache-control': 'no-store' } });

function wellKnown(w: World, path: string): Response | null {
  switch (path) {
    case '/.well-known/security.txt': case '/security.txt': return text(`Contact: ${w.own}/contact\nExpires: ${new Date(Math.floor(Date.now() / 864e5) * 864e5 + 180 * 864e5).toISOString()}\nPreferred-Languages: en\nCanonical: ${w.own}/.well-known/security.txt\n`);
    case '/robots.txt': return text('User-agent: *\nDisallow: /v2/\nDisallow: /api/\nDisallow: /gen1/\nDisallow: /join/\nAllow: /\n');
    case '/.well-known/change-password': return go(`${w.own}/settings`);
    case '/.well-known/passkey-endpoints': return json({ enroll: `${w.own}/settings`, manage: `${w.own}/settings` });
    case '/.well-known/oauth-protected-resource': case '/.well-known/oauth-protected-resource/mcp': return open(resourceInfo(w.own, resourcesOf(w.own).mcp));
    case '/.well-known/oauth-protected-resource/v2': return open(resourceInfo(w.own, resourcesOf(w.own).api));
    case '/.well-known/apple-app-site-association': return w.env.APPLE_APP ? json({ applinks: { details: [{ appIDs: [w.env.APPLE_APP], components: [...['/v2/*', '/oauth/*', '/mcp', '/apps/*', '/api/*', '/gen1/*', '/frame/*', '/assets/*', '/hive/*', '/.well-known/*', /* (the older InFlite's, at the same address) */ '/auth*', '/account*', '/identity-recovery*'].map((x) => ({ '/': x, exclude: true })), { '/': '/*' }] }] }, webcredentials: { apps: [w.env.APPLE_APP] } }) : null;
    default: return null;
  }
}
/** The site passkeys belong to is the first generation's. Until inflite.ai comes here (tools/doors.mjs, `home`), only this one path of
 *  it may be answered, so that iPhones let the app use them. It names the app for passkeys alone: links there go on opening what they always did. */
export const PASSKEY_HOST = 'inflite.ai';
export function passkeyHost(env: Env, r: Request): Response {
  const read = r.method === 'GET' || r.method === 'HEAD', app = env.APPLE_APP; return read && app && new URL(r.url).pathname === '/.well-known/apple-app-site-association' ? json({ webcredentials: { apps: [app] } }) : new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
/** Read by programs on other sites, and says nothing private. */
const open = (x: unknown) => { const r = json(x); r.headers.set('access-control-allow-origin', '*'); return r; };

const asset = (env: Env, own: string, path: string, r?: Request) => env.ASSETS.fetch(new Request(own + path, { headers: Object.fromEntries(['if-none-match', 'range'].flatMap((k) => { const v = r?.headers.get(k); return v ? [[k, v]] : []; })) }));
/** What an app by itself has of its own, under the names every page and browser asks for them by. The build puts them in a folder (tools/build.mjs). */
const ITS_OWN = /^\/(index\.html|manifest\.webmanifest|sw\.js|icon\.svg|icon(-maskable)?-\d+\.png)$/, fileAt = (w: World, path: string) => { const app = ITS_OWN.test(path) && aloneAt(w.env, w.own); return app ? `/alone/${app}${path}` : path; };
/** The page as it is at each address that has one of its own, with what's written into it. */
const kept = new Map<string, { html: string; scripts: string[]; styles: string[] }>();
async function shell(w: World, status: number): Promise<Response> {
  const at = fileAt(w, '/index.html'); let a = await asset(w.env, w.own, at); if (a.status >= 300 && a.status < 400) a = await asset(w.env, w.own, '/');
  if (a.status !== 200) return new Response('InFlite is being updated. Try again in a moment.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'retry-after': '10' } });
  let html = await a.text(); if (html.includes('__HOME__')) { const home = w.env.ORIGIN ? await homeNow(w.env) : w.own; html = html.replace('__HOME__', () => home); }
  // (anything written into the page itself is allowed by its hash, never by allowing all of it)
  let is = kept.get(at); if (is?.html !== html) { const inside = (tag: string) => Promise.all([...html.matchAll(new RegExp(`<${tag}(?![^>]*\\ssrc=)[^>]*>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => m[1]!).filter(Boolean).map(b64std)); const [scripts, styles] = await Promise.all([inside('script'), inside('style')]); kept.set(at, is = { html, scripts, styles }); }
  // (sent as it is: otherwise Cloudflare writes a script of its own into it, to count visits, which the policy then stops)
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache, no-transform', 'content-security-policy': pagePolicy(w.own, is, w.env.STATUS_ORIGIN) } });
}
/** One of the app's own files, if there's one at that address. */
export async function file(w: World, r: Request, path: string): Promise<Response | null> {
  if (path.startsWith('/alone/')) return null; const a = await asset(w.env, w.own, fileAt(w, path), r);
  if (a.status !== 200 && a.status !== 206 && a.status !== 304) { a.body?.cancel().catch(() => {}); return null; }
  const out = new Response(a.body, a), h = out.headers;
  // (a name with its content's hash in it, its own or its folder's, never changes; anything else is asked about each time)
  h.set('cache-control', /-[A-Z2-7]{8}\.\w+$/.test(path) || path.startsWith('/assets/hive-local/') || /^\/assets\/radar-[A-Z2-7]{8}\//.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache');
  const p = policyOf(path); if (p) h.set('content-security-policy', p); return out;
}
export async function page(w: World, r: Request): Promise<Response> {
  const u = new URL(r.url), path = u.pathname;
  // (what another app shares to InFlite is taken in by its service worker, on the device: app/public/sw.js. Sent here, there wasn't one yet. It's let go of unread, and the app says to share it again)
  if (path === '/share' && !aloneAt(w.env, w.own)) { if (r.method === 'POST') { r.body?.cancel().catch(() => {}); return go('/?share=later', 303); } if (r.method === 'GET' || r.method === 'HEAD') return forNow(`${w.own}/`); }
  if (r.method !== 'GET' && r.method !== 'HEAD') return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const known = wellKnown(w, path); if (known) return known;
  if (path === '/frame/mail') return mailFrame(u.searchParams.get('images') === '1');
  if (path === '/frame/fitness') return fitnessFrame(w.own);
  // (asked for by the app as somebody goes from this browser: files and pictures of theirs that it has kept by itself go too. Never at another site's asking)
  if (path === '/signed-out') return new Response(null, { status: 204, headers: { 'cache-control': 'no-store', ...(['same-origin', null].includes(r.headers.get('sec-fetch-site')) ? { 'clear-site-data': '"cache"' } : {}) } });
  if (path === '/index.html') return tidy(w, '/');
  if (path.startsWith('/.well-known/') || /\.\w{1,12}$/.test(path)) return await file(w, r, path) ?? new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  if (path.length > 1 && path.endsWith('/')) return tidy(w, (path.replace(/(?<!\/)\/+$/, '').replace(/^\/{2,}/, '/') || '/') + u.search);
  const app = aloneAt(w.env, w.own), ours = PLACES.has(path.split('/')[1]!); if (app && ours && w.env.ORIGIN && !staysAlone(app, path)) return forNow(await homeNow(w.env) + path + u.search);
  return shell(w, ours ? 200 : 404);
}
