// Which addresses InFlite 2 takes over from the first InFlite, and how each goes back. Plain data, read by the switch, the
// readiness check, the tests and services/doors. No wrangler.jsonc holds a route of the zone: they're all here, and
// tools/switch.mjs is the only thing that lays one or takes one back (tools/lint-walls.mjs holds them to it).
//
//   routesOf('live', 'home')                                  the routes of one step, in the order they're laid
//   whose('live', 'https://inflite.ai/auth/', ['home'])       which Worker answers there once that's laid. Null: whoever has the domain, which is the first InFlite
export const ZONE = 'inflite.ai';
/** The address people will be at, and the one its owner's page is at for now. */
export const HOMES = { live: ZONE, next: `1.2-next.${ZONE}` };
const pages = (...hosts) => ({ stay: [], holes: hosts.map((h) => [`${h}/api/*`, null]), wide: hosts.map((h) => [`${h}/*`, 'doors']) });
// (what's sent before the switch can still arrive after going back, so /v2 stays: the first InFlite has nothing there. Its own sign-in, accounts and their two files stay with it)
const home = (h) => ({ stay: [[`${h}/v2/*`, 'web']], holes: [[`${h}/auth*`, null], [`${h}/account*`, null], [`${h}/identity-recovery*`, null]], wide: [[`${h}/*`, 'web']] });
// (Weather by itself. What anything asked its older one's own API still goes there: the older InFlite's own pages ask it for the weather)
const alone = (h) => ({ stay: [[`${h}/v2/*`, 'web']], holes: [[`${h}/api/*`, null]], wide: [[`${h}/*`, 'web']] });
const on = (...names) => names.map((n) => `${n}.${ZONE}`);
/** Each step's routes. stay: laid first, and left when going back. holes (no Worker: whoever has the domain answers): laid before `wide`, and taken off after it, so what's in one never belongs to the wrong one, even for a second. */
export const DOORS = {
  spare: pages(...on('os', 'next')), money: pages(...on('finance')), weather: alone(`weather.${ZONE}`), mail: pages(...on('email')), chat: pages(...on('chat')), fitness: pages(...on('fitness')), astra: pages(...on('astra')),
  status: { stay: [], holes: [], wide: [[`status.${ZONE}/*`, 'status']] },
  home: home(HOMES.live),
};
/** The same on staging, for the addresses that are practised with. */
export const PRACTICE = { weather: alone(`1-weather.2-next.${ZONE}`), mail: pages(`1-mail.2-next.${ZONE}`), chat: pages(`1-chat.2-next.${ZONE}`), fitness: pages(`1-fitness.2-next.${ZONE}`), home: home(HOMES.next) };
/** The steps that give an address to one app by itself, and which (packages/contract/src/alone.ts). Everyone's page changes at once there, as at home, so it's tried and watched the same way. */
export const BY_ITSELF = { weather: 'weather' };
/** Routes the first InFlite's own Worker still has over its addresses, from before they were domains of its own. They're in none of its settings, and with them or without
 *  them the same Worker answers. An address takes one route of a pattern, so giving one of these changes whose it is, in one go, and giving it back makes it theirs again.
 *  At staging the stand-in's is laid by hand, to practise it as live is (docs/staging.md). */
export const THEIRS = { live: Object.fromEntries(on('weather', 'finance', 'fitness', 'chat').map((h) => [`${h}/*`, 'inflite-apps'])), next: { [`1-weather.2-next.${ZONE}/*`]: 'inflite2-next-gen1' } };
/** One at a time, in this order. */
export const ORDER = ['spare', 'status', 'money', 'weather', 'mail', 'home', 'chat', 'fitness', 'astra'];

/** 'live' or 'next', or a site as tools/cloud.mjs describes it. */
const called = (site) => { const n = typeof site === 'string' ? site : site?.name; if (n !== 'live' && n !== 'next') throw new Error('Say which: live, or next for staging.'); return n; };
export const tableOf = (site) => called(site) === 'live' ? DOORS : PRACTICE;
/** The first InFlite's Worker that had this very route before, or null. */
export const theirsAt = (site, pattern) => { const t = THEIRS[called(site)]; return Object.hasOwn(t, pattern) ? t[pattern] : null; };
/** The steps there are at a site, in order. */
export const stepsOf = (site) => { const t = tableOf(site); return ORDER.filter((s) => t[s]); };
/** One step's routes, in the order they're laid, with the names Workers have at that site. `script: null` is a hole. Going back takes them off the other way round, and leaves any that `stay`. */
export function routesOf(site, step) {
  const t = tableOf(site); if (!Object.hasOwn(t, step)) throw new Error(`There’s no step called ${step} there. There’s ${stepsOf(site).join(', ')}.`);
  return ['stay', 'holes', 'wide'].flatMap((part) => t[step][part].map(([pattern, who]) => ({ pattern, script: who && `inflite2-${called(site) === 'next' ? 'next-' : ''}${who}`, part })));
}
/** As Cloudflare has it: the address without its scheme, against a pattern whose `*` is anything at all. */
const fits = (pattern, at) => new RegExp(`^${pattern.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`).test(at);
/** Which Worker answers an address. `laid`: steps by name, or routes themselves, for a step that's only partly there. The most exact pattern wins, however they're ordered. */
export function whose(site, url, laid) {
  const u = new URL(url), at = `${u.hostname}${u.pathname}${u.search}`, all = laid.flatMap((x) => typeof x === 'string' ? routesOf(site, x) : [x]).filter((r) => fits(r.pattern, at));
  return all.reduce((best, r) => !best || r.pattern.length > best.pattern.length ? r : best, null)?.script ?? null;
}
