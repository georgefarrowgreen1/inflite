// The routes Cloudflare has for inflite.ai: read, laid and taken off, and nothing more. tools/switch.mjs changes them by what's in
// tools/doors.mjs; tools/release.mjs only reads them, and tools/backup.mjs what else is there. It speaks to Cloudflare itself, as wrangler lays a route only with a Worker's release.
import { request } from 'node:https'; import { setTimeout as wait } from 'node:timers/promises';
import { jsonIn, wrangler } from './cloud.mjs'; import { BY_ITSELF, HOMES, routesOf, stepsOf, theirsAt, ZONE } from './doors.mjs';

const API = 'https://api.cloudflare.com/client/v4', NEEDS = `It needs Workers Routes: Edit and Zone: Read on ${ZONE}.`;
export const list = (all, and = 'and') => all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} ${and} ${all.at(-1)}`;
export const same = (a, b) => a.pattern === b.pattern && (a.script ?? null) === (b.script ?? null);
/** The address a route is for, without its path or scheme. `*` in it is any beginning at all. */
const hostOf = (pattern) => pattern.replace(/^\w+:\/\//, '').split('/')[0];
const covers = (pattern, host) => new RegExp(`^${hostOf(pattern).split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`).test(host);
/** The addresses a step is about. */
export const hostsOf = (site, step) => [...new Set(routesOf(site, step).map((r) => hostOf(r.pattern)))];
/** Every route the table has for a site, whichever step it's in. */
export const known = (site) => stepsOf(site).flatMap((s) => routesOf(site, s));
/** What's laid at one of a step's addresses that the table doesn't have: somebody else's work, which nothing here may guess about. (What the first InFlite has had there all along is known: doors.mjs, THEIRS) */
export const strange = (site, step, now) => { const ours = known(site), hosts = hostsOf(site, step); return now.filter((r) => hosts.some((h) => covers(r.pattern, h)) && !ours.some((o) => same(o, r)) && !(r.script && theirsAt(site, r.pattern) === r.script)); };
/** The steps that are laid: `all` of one's routes, or only `some`. What stays after going back doesn't count. */
export function laidOf(site, now) {
  const all = [], some = []; for (const s of stepsOf(site)) { const want = routesOf(site, s).filter((r) => r.part !== 'stay'), n = want.filter((w) => now.some((r) => same(w, r))).length; if (n === want.length) all.push(s); else if (n) some.push(s); }
  return { all, some };
}

/** What opens Cloudflare: the token in the environment, or wrangler's own sign-in. Kept in here and said nowhere. */
async function opens(site, run, env) {
  if (env.CLOUDFLARE_API_TOKEN) return { authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}` };
  const r = await run(site, 'web', ['auth', 'token', '--json']), said = r.ok ? jsonIn(r.out) : null;
  if (said?.token) return { authorization: `Bearer ${said.token}` }; if (said?.key) return { 'x-auth-key': said.key, 'x-auth-email': said.email };
  throw new Error('You aren’t signed in to Cloudflare here. npx wrangler login, or set CLOUDFLARE_API_TOKEN.');
}
const FINAL = /may not do that|signed in|can’t see/;
/** Cloudflare's own way in, for what wrangler has no command for. Nothing's asked until something is. Every failure is an Error in words, without the token. */
export function cloudflare(site, { run = wrangler, fetch: get = fetch, env = process.env, pause = 1_500, needs = NEEDS } = {}) {
  let way, whose; const start = () => way ??= opens(site, run, env).catch((e) => { way = undefined; throw e; });
  const call = async (path, method = 'GET', body) => {
    const headers = { ...await start(), ...body ? { 'content-type': 'application/json' } : {} };
    try { return await get(API + path, { method, headers, signal: AbortSignal.timeout(method === 'GET' ? 120_000 : 20_000), ...(body ? { body: JSON.stringify(body) } : {}) }); } catch { throw new Error('Cloudflare couldn’t be reached.'); }
  };
  // (only its number: nothing's repeated that might have what was sent in it)
  const no = (r, said) => new Error(r.status === 401 || r.status === 403 ? `This sign-in to Cloudflare may not do that. ${needs}` : `Cloudflare answered ${r.status}${said?.errors?.[0]?.code ? ` (${said.errors[0].code})` : ''}.`);
  const whole = async (path, method, body) => { const r = await call(path, method, body), said = await r.json().catch(() => null); if (!r.ok || !said?.success) throw no(r, said); return said; }, ask = async (...a) => (await whole(...a)).result;
  const again = async (f) => { for (let i = 1; ; i++) try { return await f(); } catch (e) { if (i >= 3 || FINAL.test(e.message)) throw e; await wait(pause * i); } };
  return {
    ask, again,
    /** Everything in a list that comes in parts. */
    async all(path) { const out = []; for (let at = ''; ;) { const { result, result_info: more } = await again(() => whole(`${path}${path.includes('?') ? '&' : '?'}${at && `cursor=${encodeURIComponent(at)}`}`)); out.push(...result); if (!more?.cursor || more.cursor === at || more.is_truncated === false) return out; at = more.cursor; } },
    /** What's kept under an address, as it is; null when it isn't there any more. */
    bytes: (path) => again(async () => { const r = await call(path); if (r.status === 404) return null; if (!r.ok) throw no(r); try { return Buffer.from(await r.arrayBuffer()); } catch { throw new Error('Cloudflare couldn’t be reached.'); } }),
    /** The account it's all in: the one named, or the only one this sign-in has. */
    account: () => whose ??= (async () => { if (env.CLOUDFLARE_ACCOUNT_ID) return env.CLOUDFLARE_ACCOUNT_ID; const all = await again(() => ask('/accounts')); if (all.length !== 1) throw new Error('This sign-in to Cloudflare has more than one account. Say which with CLOUDFLARE_ACCOUNT_ID.'); return all[0].id; })(),
  };
}
/** The zone's routes, to read and change. */
export function zone(site, { pause = 1_500, ...o } = {}) {
  const { ask, again } = cloudflare(site, { pause, ...o }); let found; const at = () => found ??= ask(`/zones?name=${ZONE}`).then((z) => { if (!z?.[0]?.id) throw new Error(`This sign-in to Cloudflare can’t see ${ZONE}. ${NEEDS}`); return `/zones/${z[0].id}/workers/routes`; }).catch((e) => { found = undefined; throw e; });
  const routes = () => again(async () => (await ask(await at())).map((r) => ({ id: r.id, pattern: r.pattern, script: r.script || null })));
  /** Asked for until it's so. (An answer that never came may still have been done, so what's there is looked at again before it's asked twice) */
  const until = async (so, change) => { for (let i = 1; ; i++) { const now = await routes(); if (so(now)) return i > 1; let failed = null; try { await change(now); } catch (e) { failed = e; } if (!failed) return true; if (so(await routes())) return true; if (i >= 3 || FINAL.test(failed.message)) throw failed; await wait(pause * i); } };
  return {
    routes,
    /** Whether it had to be laid: false when it was there. */
    lay: ({ pattern, script }) => until((now) => now.some((r) => same(r, { pattern, script })), async (now) => {
      // (the first InFlite's own over the same pattern is changed and never taken off first, so there's no moment when neither has it)
      const had = script && now.find((r) => r.pattern === pattern && r.script && r.script === theirsAt(site, pattern)); if (had) await ask(`${await at()}/${had.id}`, 'PUT', { pattern, script }); else await ask(await at(), 'POST', script ? { pattern, script } : { pattern });
    }),
    /** Whether it had to be taken off: false when it wasn't there. Another Worker's on the same address is left. One that was the first InFlite's is made theirs again, and then it's whose. */
    async take({ pattern, script }) {
      const off = (now) => !now.some((r) => same(r, { pattern, script })), ours = async (now) => `${await at()}/${now.find((r) => same(r, { pattern, script })).id}`, theirs = script && theirsAt(site, pattern);
      // (if theirs won't be laid, it's only taken off: whoever has the domain answers then, which is the first InFlite as well)
      if (theirs) try { return await until(off, async (now) => { await ask(await ours(now), 'PUT', { pattern, script: theirs }); }) && theirs; } catch (e) { if (FINAL.test(e.message)) throw e; }
      return until(off, async (now) => { await ask(await ours(now), 'DELETE'); });
    },
  };
}

/** The address a service has had since it began, which no switch changes: web's, or the status page's. */
export const ownOf = (site, service = 'web') => { const given = stepsOf(site).flatMap((s) => hostsOf(site, s)), at = site.services[service].routes?.map((r) => r.pattern).find((h) => !given.includes(h)); return at ? `https://${at}` : service === 'web' ? site.origin : site.status; };
/** The site by an address that's this InFlite's just now. It calls itself inflite.ai in time, and that can still be given back: then what answers there says nothing of
 *  a release. The first InFlite is known by its `/version`: there's a build in it, and this one's gives that as its `app` too. Anything else there, or nothing, is this one's to answer for. */
export async function placeOf(site, get = fetch) {
  const own = ownOf(site); if (site.origin === own || site.origin !== `https://${HOMES[site.name]}`) return site;
  try { const r = await get(`${site.origin}/version`, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(10_000) }), is = r.ok ? await r.json() : null; return typeof is?.build === 'string' && is.app !== is.build ? { ...site, origin: own } : site; } catch { return site; }
}

/** The first release that knows both addresses. An older one answers inflite.ai as nowhere at all. */
export const KNOWS = '2.5.0';
/** The first that may be at a step's address: Weather by itself came later. (ANSWERS is the first that answers there, but until NEWEST one can lose a place kept near one of the account's, and shows an older account's to nobody) */
export const NEWEST = '2.8.2', knowsOf = (step) => step in BY_ITSELF ? NEWEST : KNOWS;
const ANSWERS = '2.8.1'; export const losesAt = (step, v) => step in BY_ITSELF && atLeast(v, ANSWERS) && !atLeast(v, NEWEST);
export const atLeast = (v, least) => { const [a, b] = [v, least].map((x) => /^\d+(\.\d+){0,2}$/.test(x ?? '') ? [...x.split('.').map(Number), 0, 0] : null); return !!a && (a[0] - b[0] || a[1] - b[1] || a[2] - b[2]) >= 0; };
/** Whether an address one app has by itself is all the first InFlite's just now, as someone outside sees it: its page's version is that one's, and /v2 there isn't answered by this one. Anything that can't be told counts as not. */
async function olderAt(h, get) {
  const ask = (path) => get(`https://${h}${path}`, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(10_000) });
  try {
    const r = await ask('/version'), is = r.ok ? await r.json() : null; if (typeof is?.build !== 'string' || is.app === is.build) return false;
    // (/v2 stays this one's after the pages have gone back, until --all)
    const v = await ask('/v2/health'); if (v.status >= 500) return false; const said = await v.json().catch(() => null); return typeof said?.version !== 'string';
  } catch { return false; }
}
/** Why a site can't go back to what a release noted: it's from before both addresses were known, or could lose something at one, and that one is this InFlite's now. Null when it can. (Only a release from before says nothing of doors. Newer notes have its number too) */
export async function tooFar(site, kept, routes = () => zone(site).routes(), { fetch: get = fetch, say = () => {} } = {}) {
  const has = (step) => kept.release ? atLeast(kept.release, knowsOf(step)) : !(step in BY_ITSELF) && !!(kept.services ?? kept).doors; const lacks = stepsOf(site).filter((s) => !has(s)); if (!lacks.length) return null; let now;
  const hostsIn = (steps) => list([...new Set(steps.flatMap((s) => hostsOf(site, s)))]), loses = lacks.every((s) => losesAt(s, kept.release)) && `InFlite ${kept.release} answers at ${hostsIn(lacks)}, but can lose a place kept only on a device`;
  try { now = await routes(); } catch (e) {
    const hosts = [...new Set(lacks.flatMap((s) => hostsOf(site, s)))]; let older = lacks.every((s) => s in BY_ITSELF); for (const h of hosts) older &&= await olderAt(h, get);
    if (older) { say(`What’s laid couldn’t be read. ${e.message} But ${list(hosts)} answers as the older InFlite’s, so going back is safe for it.`); return null; }
    return `${loses ? `${loses}, and whether that’s laid` : 'That release is from before InFlite knew its other addresses, and whether one of them is laid'} couldn’t be read, so it counts as being. ${e.message}`;
  }
  const steps = lacks.filter((s) => routesOf(site, s).some((r) => now.some((x) => same(r, x)))); return steps.length ? `${loses || `That release is from before InFlite knew its other addresses, and would answer nobody at ${hostsIn(steps)}`}. Give ${steps.length > 1 ? 'them' : 'it'} back first:\n${steps.map((s) => `  node tools/switch.mjs ${site.name} ${s} --back${s === 'home' || s in BY_ITSELF ? ' --all' : ''}`).join('\n')}` : null;
}
/** What changed in the zone while something else was done, in words. A release has no business there. */
export function changed(before, after) {
  if (!before || !after) return 'Whether the routes laid over the older addresses are as they were couldn’t be read. To look: node tools/switch.mjs live --look';
  const at = (all, r) => all.find((x) => x.pattern === r.pattern), whose = (r) => r.script ? `${r.script}’s` : 'nobody’s', [gone, come] = [[before, after], [after, before]].map(([a, b]) => a.filter((r) => !at(b, r)).map((r) => r.pattern)), turned = before.filter((r) => at(after, r) && !same(r, at(after, r))).map((r) => `${r.pattern} is ${whose(at(after, r))} now, and was ${whose(r)}`);
  return gone.length || come.length || turned.length ? `The routes at ${ZONE} changed while this was done, which a release never does: ${[gone.length && `${list(gone)} went`, come.length && `${list(come)} came`, ...turned].filter(Boolean).join(', and ')}. Look into it now: node tools/switch.mjs live --look` : null;
}

/** Asks as someone outside would, on a connection of its own each time: a kept one could go on reaching what was there before. */
export const outside = (url, { method = 'GET', headers = {}, body } = {}) => new Promise((done, fail) => {
  const q = request(url, { method, agent: false, headers: { 'user-agent': 'InFlite-switch', 'cache-control': 'no-cache', ...headers, ...(body ? { 'content-length': Buffer.byteLength(body) } : {}) }, timeout: 10_000 }, (r) => {
    const all = []; r.on('data', (c) => all.push(c)).on('error', fail).on('end', () => { const h = new Headers(); for (const [k, v] of Object.entries(r.headers)) for (const x of [v].flat()) h.append(k, x); done(new Response([101, 204, 205, 304].includes(r.statusCode) ? null : Buffer.concat(all), { status: r.statusCode, headers: h })); });
  }); q.on('timeout', () => q.destroy(new Error('no answer'))).on('error', fail).end(body);
});
