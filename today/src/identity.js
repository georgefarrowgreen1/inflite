// Public identity pages stay on InFlite. Their native service hosts still choose
// the sign-in/account role; the browser's Origin and WebAuthn data are untouched.
import { appFetch } from './apps.js';
import { geoOf } from './account.js';
import { fetchUpstream } from './upstream.js';
import { bodyUpTo } from './body.js';
import { sameOriginAPI } from '../../shared/browser-origin.js';

const PREFIX = /^\/(settings\/account|auth|account)(?=\/|$)/;
const SAFE = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
const fail = (status, error) => Response.json({ error }, { status, headers: SAFE });
export const isIdentityPath = path => PREFIX.test(path);
// This is an identity boundary, not a general proxy: unrelated cookies, bearer
// credentials and caller-supplied trusted headers never cross it.
export function identityCookies(request) {
  return (request.headers.get('Cookie') || '').split(';').map(s => s.trim()).filter(s =>
    /^(?:__Secure-)?account=[A-Za-z0-9_-]{20,100}$/.test(s) || s === 'ifl_rw=1' ||
    /^(?:(?:__Secure-|__Host-))?known-[a-f0-9]{8}=[a-f0-9]{32}\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{32}$/.test(s)
  ).slice(0, 24).join('; ');
}
function publicLocation(value, source) {
  if (!value) return null;
  const u = new URL(value, source);
  const paths = { auth: '/auth', account: '/account', chat: '/chats', weather: '/weather', fitness: '/fitness', finance: '/markets', email: '/mail' };
  const m = /^(auth|account|chat|weather|fitness|finance|email)\.inflite\.ai$/.exec(u.hostname);
  if (m && u.protocol === 'https:' && !u.port && !u.username && !u.password) return `https://inflite.ai${paths[m[1]]}${u.pathname}${u.search}${u.hash}`;
  if (u.origin === 'https://inflite.ai' && !u.username && !u.password) return u.href;
  return null; // identity never redirects a browser to an unreviewed origin
}
export async function identity(request, env) {
  const url = new URL(request.url), match = PREFIX.exec(url.pathname);
  if (!match) return fail(404, 'That identity page was not found.');
  const settings = match[1] === 'settings/account';
  const role = settings ? 'account' : match[1], base = '/' + match[1], path = url.pathname.slice(base.length) || '/';
  if (url.origin !== 'https://inflite.ai') return fail(404, 'Open identity on InFlite.');
  if (url.pathname === base) return new Response(null, { status: 308, headers: { ...SAFE, Location: base + '/' + url.search } });
  if (/%(?:2f|5c|00)/i.test(path) || path.includes('\\') || url.search.length > 8192) return fail(400, 'That identity request is invalid.');
  const api = path.startsWith('/api/'), read = request.method === 'GET' || request.method === 'HEAD';
  if (settings && (api || !read)) return fail(404, 'Use the account API for account actions.');
  if ((!read && !api) || (api && !path.startsWith('/api/account/'))) return fail(404, 'That identity action was not found.');
  if (api && !sameOriginAPI(request, url.origin)) return fail(403, 'That request didn’t come from InFlite.');
  const page = read && (path === '/' || path === '/index.html');
  const embedded = settings && read && path === "/" && url.search === "?embed=1";
  const unavailable = status => page ? unavailablePage(request, role, status, embedded) : fail(status, 'Sign-in could not be reached. Please try again.');
  if (!env.HUB_KEY && page) return unavailable(503);
  if (!env.HUB_KEY) return fail(503, 'Sign-in is temporarily unavailable. Please try again.');
  const headers = new Headers({ 'X-Hub-Key': env.HUB_KEY, 'X-Inflite-Identity': role });
  const cookies = identityCookies(request); if (cookies) headers.set('Cookie', cookies);
  // A captured account is a precondition checked against the upstream cookie,
  // never a trusted identity. Preserve it across canonical Account requests.
  const owner=request.headers.get('X-Inflite-Owner');
  if(api&&owner!==null){if(!/^[A-Za-z0-9_-]{1,128}$/.test(owner))return fail(401,'Your account changed. Reopen this action.');headers.set('X-Inflite-Owner',owner);}
  for (const name of ['Accept', 'Content-Type', 'User-Agent', 'X-Home-Screen', 'Range']) {
    const value = request.headers.get(name); if (value) headers.set(name, value);
  }
  if (read && !api && !page) {
    for (const name of ['If-None-Match', 'If-Modified-Since', 'If-Range']) {
      const value = request.headers.get(name); if (value) headers.set(name, value);
    }
  }
  const origin = request.headers.get('Origin'); if (origin) headers.set('Origin', origin);
  const ip = request.headers.get('CF-Connecting-IP');
  if (ip) { headers.set('X-Hub-IP', ip); headers.set('X-Hub-Geo', geoOf(request.cf)); }
  let body;
  if (!read) {
    try { body = await bodyUpTo(request, 32 * 1024 * 1024, { raw: true }); }
    catch { return fail(request.signal.aborted ? 499 : 400, 'That request could not be read.'); }
    if (body === null) return fail(413, 'That identity request is too large.');
  }
  try {
    const upstreamURL = `https://${role}.inflite.ai${path}${url.search}`;
    const response = await fetchUpstream((target, init) => appFetch(env, target, init), upstreamURL, { method: request.method, headers, body, redirect: 'manual' }, { signal: request.signal, timeout: 30000 });
    if (page && response.status >= 500) {
      response.body?.cancel().catch(() => {});
      return unavailable(response.status);
    }
    const out = new Headers(response.headers);
    for (const name of ['Access-Control-Allow-Origin', 'Access-Control-Allow-Credentials', 'Access-Control-Allow-Headers', 'Access-Control-Allow-Methods', 'Service-Worker-Allowed']) out.delete(name);
    const redirect = [301, 302, 303, 307, 308].includes(response.status);
    const document = /^text\/html(?:;|$)/i.test(out.get('Content-Type') || '');
    if (api || page || document || redirect || out.has('Set-Cookie')) {
      out.set('Cache-Control', 'private, no-store');
      for (const name of ['CDN-Cache-Control', 'Cloudflare-CDN-Cache-Control', 'Surrogate-Control']) out.delete(name);
    }
    if (redirect) {
      response.body?.cancel().catch(() => {});
      const location = publicLocation(out.get('Location'), upstreamURL);
      if (!location) return fail(502, 'That identity destination is unavailable.');
      out.set('Location', location); return new Response(null, { status: response.status, headers: out });
    }
    if (embedded && response.ok && document) {
      const policy = out.get("Content-Security-Policy") || "";
      if (/(?:^|;\s*)frame-ancestors 'none'(?=;|$)/.test(policy)) {
        out.set("Content-Security-Policy", policy.replace("frame-ancestors 'none'", "frame-ancestors 'self'"));
        out.set("X-Frame-Options", "SAMEORIGIN");
      }
    }
    if (request.method === 'HEAD') response.body?.cancel().catch(() => {});
    return new Response(request.method === 'HEAD' ? null : response.body, { status: response.status, headers: out });
  } catch { return unavailable(request.signal.aborted ? 499 : 502); }
}

function unavailablePage(request, role, status, embedded) {
  const account = role === 'account';
  const title = account ? 'Account is temporarily unavailable' : 'Sign-in is temporarily unavailable';
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark">
    <title>${title} · InFlite</title><link rel="stylesheet" href="/identity-recovery.css"><main>
    <img src="/icon-180.png" width="48" height="48" alt="InFlite"><h1>${title}</h1><p>Try again to continue where you left off.</p>
    <button type="button" hidden>Try again</button><a href="/#settings" target="_top">Back to Settings</a></main><script src="/identity-recovery.js"></script></html>`;
  return new Response(request.method === 'HEAD' ? null : html, {status,headers:{...SAFE,'Content-Type':'text/html; charset=utf-8','X-Frame-Options':embedded ? 'SAMEORIGIN' : 'DENY','Content-Security-Policy':`default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors ${embedded ? "'self'" : "'none'"}; form-action 'none'`}});
}
