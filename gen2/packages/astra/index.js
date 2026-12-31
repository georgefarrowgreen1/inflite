// The one way into Astra's engine. index.d.ts says what it takes; here that's put into the words the engine has always read, and what comes back into the app's.
import { fitFromActivity, summarise } from '@inflite/fit';
import { createWorld } from './engine/alpine.js';
import { files } from './engine/files.js';
import { openRecorder } from './engine/ride-recorder.js';
import { eligibleCourse, venueOf } from './rules/race-rules.js';

export const BUILD = typeof ASTRA_BUILD === 'undefined' ? 'here' : ASTRA_BUILD;
const failed = (code, words) => Object.assign(new Error(words), { code });
const STATUS = { signed_out: 401, not_allowed: 403, not_found: 404, changed_elsewhere: 409, already_done: 409, cannot: 422, slow_down: 429 };

/** An answer, or an end to waiting for it when `signal` says so, whether or not the host heeds it. The engine goes by an error's `status`; the contract gives a `code`. */
const ask = (signal, of) => new Promise((yes, no) => {
  const stop = () => no(signal.reason); if (signal?.aborted) return stop(); signal?.addEventListener('abort', stop, { once: true });
  Promise.resolve().then(of).then(yes, (e) => { try { if (e && !e.status && STATUS[e.code]) e.status = STATUS[e.code]; } catch { /* it's not one that can be written on */ } no(e); }).finally(() => signal?.removeEventListener('abort', stop));
});
/** For what's worth a word when nothing's heard. */
async function soon(of, signal, ms = 8500) {
  const late = AbortSignal.timeout(ms); try { return await ask(signal ? AbortSignal.any([signal, late]) : late, () => of(late)); } catch (e) { if (signal?.aborted || !late.aborted) throw e; throw Object.assign(new Error('Couldn’t reach InFlite. Check your connection and try again.'), { cause: e }); }
}
/** From this device, so it's here already or it isn't. */
const here = (of) => soon(of, undefined, 3000).catch(() => []);

const row = (r) => ({ id: r.account, name: r.name, mine: r.me, team: r.team, metres: r.metres, finish: r.finish, ruling: r.ruling, sensor: r.sensor == null ? null : Number(r.sensor), captain: r.captain, grid: r.grid });
const SAYS = {
  board: [(p) => p, (a) => ({ times: a.times.map((t) => ({ id: t.account, name: t.name, mine: t.me, seconds: t.seconds })) })],
  ghost: [(p) => ({ course: p.course, account: p.id }), (a) => ({ label: a.name, seconds: a.seconds, trace: a.trace })],
  results: [(p) => p, (a) => ({ now: a.now, plan: a.plan, rows: a.rows.map((r) => r.me && a.slot ? { ...row(r), relaySlot: a.slot } : row(r)) })],
  bases: [() => ({}), (a) => ({ clubs: a.bases.map((b) => ({ id: b.space, name: b.name, cafe: b.cafe })) })],
};
const CODE = { sun: 0, moon: 0, part: 2, cloud: 3, fog: 45, rain: 61, snow: 73, storm: 95 };
export const netOf = (net) => ({
  world: { ask: (op, body, signal) => ask(signal, () => net.world.ask(op, body, signal)), connect: () => net.world.connect() },
  async ask(op, p = {}, signal) { const [to, from] = SAYS[op] ?? [(x) => x, (x) => x]; return from(await soon((s) => net.ask(op, to(p), s), signal)); },
  pair: { share: (read, receive, say) => net.pair.share(read, receive, say), ready: () => soon(() => net.pair.ready()) },
  weather: async (at) => ({ hours: (await soon(() => net.weather(at || undefined))).hours.map((h) => ({ t: Date.parse(h.at), temp: h.temp, rain: h.mm, wind: h.wind, dir: h.dir, code: h.sky === 'rain' && h.mm >= 2.5 ? 63 : CODE[h.sky] ?? 3 })) }),
});

const RAD = Math.PI / 180, apart = ([a, b], [c, d]) => 12742000 * Math.asin(Math.min(1, Math.sqrt(Math.sin((c - a) * RAD / 2) ** 2 + Math.cos(a * RAD) * Math.cos(c * RAD) * Math.sin((d - b) * RAD / 2) ** 2)));
/** A route's points as [lon, lat, height], close enough together that no hill's missed: a kept line has none along a straight, and its heights are evenly along it. */
export function coordsOf({ line, heights }) {
  const long = line.slice(1).map((p, i) => apart(line[i], p)), all = long.reduce((n, d) => n + d, 0), many = heights?.length ?? 0, step = Math.max(10, Math.min(500, many > 1 ? all / (many - 1) : 500));
  const high = (d) => { if (!many) return null; const x = all ? d / all * (many - 1) : 0, i = Math.min(many - 1, Math.floor(x)), up = heights[Math.min(many - 1, i + 1)]; return heights[i] + (up - heights[i]) * (x - i); };
  const out = line.length ? [[line[0][1], line[0][0], high(0)]] : []; let d = 0;
  long.forEach((far, i) => { const [a, b] = [line[i], line[i + 1]], n = Math.max(1, Math.ceil(far / step)); let east = b[1] - a[1]; if (Math.abs(east) > 180) east -= 360 * Math.sign(east); for (let k = 1; k <= n; k++) out.push([k === n ? b[1] : a[1] + east * k / n, a[0] + (b[0] - a[0]) * k / n, high(d + far * k / n)]); d += far; });
  return out;
}

/** The engine's sheet, once for as long as the page is open, and before anything's drawn. */
let sheet;
function dressed(href, coast) {
  // (a stylesheet can't know what the picture's called)
  if (coast) document.documentElement.style.setProperty('--astra-coast', `url("${new URL(coast, location.href)}")`);
  if (!href || sheet?.href === href) return sheet?.ready;
  const link = document.createElement('link'), was = sheet?.link; Object.assign(link, { rel: 'stylesheet', href }); link.dataset.astra = '';
  const ready = new Promise((yes, no) => { link.onload = yes; link.onerror = no; }).then(() => { was?.remove(); }, () => { link.remove(); sheet = undefined; throw failed('engine', 'Couldn’t load all of Astra. Check your connection and try again.'); });
  sheet = { href, link, ready }; document.head.append(link); return ready;
}
function download(name, bytes) { const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' })), a = Object.assign(document.createElement('a'), { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }

export async function openAstra(host, { route, area, quick = false, event, watch, join, against, tour } = {}) {
  const gone = () => failed('gone', 'You’ve signed out, or someone else has signed in.'); if (!host.current()) throw gone();
  Object.assign(files, host.files);
  const [history, routes] = await Promise.all([here(() => host.rides()), here(() => host.routes()), dressed(host.files.css, host.files.coast)]); if (!host.current()) throw gone();
  const { ftp, lthr, best5, weight, heightCm } = host.profile, summary = (a) => summarise(a, { ...(ftp && { ftp }), ...(lthr && { lthr }) }), fit = (a) => fitFromActivity(a, summary(a));
  const known = event && (venueOf(event.kind) || eligibleCourse(event.kind, event.course)); if (event && !known) host.toast('That one’s road isn’t in the Astra you have open. Reload InFlite and try again.');
  let open = false, shut = false;
  const how = {
    owner: host.owner, current: host.current, storage: host.store, net: netOf(host.net), metric: host.metric, astra: true, loadWorld: async () => ({ createWorld }), summary,
    profile: { weight: weight ?? null, heightCm: heightCm ?? null }, ftp: ftp ?? null, lthr: lthr ?? null, best5: best5 ?? 0, saveNumbers: (n) => { if (host.current()) host.saveNumbers(n); },
    mine: host.mine, planned: host.planned, history, activities: history.filter((r) => r.sport === 'ride' && !r.indoor), loadActivity: (a) => soon(() => host.loadRide(a.id)),
    routes, loadRoute: async (id) => { const w = await soon(() => host.loadRoute(id)); return { title: w.title, coords: coordsOf(w), gravel: w.by === 'gravel' || w.by === 'mtb' }; },
    astraRoute: route && { route: route.id, dir: route.dir }, area, quickRide: quick, onboarding: !!host.first, event: known ? { ...event, start: Date.parse(event.starts) } : undefined, watch, join, against, tour,
    heat: host.heat && (() => host.heat()), drew: host.drew && ((size) => host.drew(size)), bluetooth: host.bluetooth, ...(host.mac && { mac: true, bluetooth: host.mac.bluetooth, fan: host.mac.fan && ((n) => host.mac.fan(n)), connected: host.mac.connected }),
    save: (a) => host.save(a, fit(a)), download: async (a) => { await (host.download ?? download)(a.raw.name, fit(a)); }, toast: host.toast, open: host.open, done: () => { shut = true; if (open) { open = false; host.done(); } },
  };
  // (a ride that's just been left lets go of its lock a moment later, as does a page that's been reloaded)
  let ride; for (let i = 0; !ride; i++) try { ride = await openRecorder(how); if (!ride) throw host.current() ? failed('engine', 'Couldn’t draw Astra on this device. Close other tabs and try again.') : gone(); } catch (e) { if (e?.code !== 'elsewhere' || i > 3) throw e?.code ? e : Object.assign(failed('engine', 'Couldn’t open Astra on this device. Reload InFlite and try again.'), { cause: e }); await new Promise((r) => setTimeout(r, 120)); }
  // (it can be closed while a sensor's still being found, before it's all there to be given back)
  if (shut) host.done(); else open = true;
  return { suspend: async () => (await ride.suspend()) !== false, leave: () => ride.leave(), phase: () => ride.phase(), resume: () => ride.resume(), finish: () => ride.finish() };
}
