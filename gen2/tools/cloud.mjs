// What the release tools share: the two sites, as services/*/wrangler.jsonc describes them, and a way to run wrangler for one of them.
import { spawn } from 'node:child_process'; import { existsSync, readFileSync } from 'node:fs'; import { join, resolve } from 'node:path';
import { jsonc, root } from './source.mjs';

/** In the order they go out: each is bound only to the ones before it. (doors is bound to none of them, and nobody's sent to it until tools/switch.mjs lays an address.) */
export const SERVICES = ['routes', 'identity', 'core', 'mail', 'chat', 'live', 'web', 'doors'];
/** The status page, which no ordinary release sends, so that what says something's broken doesn't change at the moment it breaks: `release.mjs next --only status`. */
export const ALONE = ['status'];
/** The live site, or staging: each service's own settings there. */
export function siteOf(name, read = (service) => readFileSync(join(root, 'services', service, 'wrangler.jsonc'), 'utf8')) {
  if (name !== 'live' && name !== 'next') throw new Error('Say which: live, or next for staging.');
  const services = Object.fromEntries([...SERVICES, ...ALONE].map((s) => { const all = jsonc(read(s)); return [s, name === 'next' ? all.env.next : all]; }));
  return { name, called: name === 'next' ? 'staging' : 'the live site', env: name === 'next' ? 'next' : '', services, origin: services.web.vars.ORIGIN, status: services.status.vars.OWN, first: name === 'live' };
}
/** The accounts repository beside this one: Chat's client is built in from it. */
export const accounts = () => resolve(process.env.GF_ROOT ?? resolve(root, '../../georgefarrowgreen'));
export const chatHere = (at = accounts()) => existsSync(join(at, 'pigeon/roof/core.js'));

/** Runs wrangler in a service's folder, for one site. It never throws: what it said, and whether it worked. `show`: as it's said, too. */
export const wrangler = (site, service, args, { show = false } = {}) => new Promise((done) => {
  const child = spawn(process.execPath, [join(root, 'node_modules/wrangler/bin/wrangler.js'), ...args, '--env', site.env], { cwd: join(root, 'services', service), stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, CI: '1', NO_COLOR: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' } });
  let out = '', err = ''; child.stdout.on('data', (d) => { out += d; if (show) process.stdout.write(d); }); child.stderr.on('data', (d) => { err += d; if (show) process.stderr.write(d); });
  child.on('error', (e) => done({ ok: false, out, err: String(e) })); child.on('close', (code) => done({ ok: code === 0, out, err }));
});
/** The JSON in what a command said, past anything it said first. */
export function jsonIn(text) { const at = text.search(/^[[{]/m); if (at < 0) return null; try { return JSON.parse(text.slice(at)); } catch { return null; } }
/** Whether a command failed because what it asked about isn't there, rather than because it couldn't ask. */
export const notThere = (r) => !r.ok && /\b(10007|10090)\b|does not exist|has no deployments|could not be found|Couldn't find/i.test(`${r.out}\n${r.err}`);
