// Puts InFlite 2 on staging or live, in the right order, and puts it back if it doesn't answer.
//   node tools/release.mjs next               what it would do, and nothing else
//   node tools/release.mjs next --go          does it
//   node tools/release.mjs next --check       only whether the site answers
//   node tools/release.mjs next --back 3.0.0  back to that release, as Cloudflare has it
//   node tools/release.mjs next --back FILE   back to the versions noted in FILE, which every release writes first (.state/releases)
// The older InFlite's addresses are never its business (tools/switch.mjs): it says if they changed under it, and won't go back to a release that doesn't know them.
//   …next --only status, with any of these    the status page alone. An ordinary release never sends it, and it can go out while InFlite is down
// It won't put a site back, by hand or by itself, to a version that would spoil what's kept there now (tools/floor.mjs). --anyway is for the owner alone: it does, and says what will go wrong.
// Databases come first: a migration only ever adds, so the version that's running keeps working (tools/test/release.test.ts holds them to it).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { dirname, join, resolve } from 'node:path'; import { setTimeout as wait } from 'node:timers/promises';
import { ALONE, jsonIn, notThere, SERVICES, siteOf, wrangler } from './cloud.mjs'; import { below, exact, FIRST, FLOORS, order, reasons, says } from './floor.mjs'; import { list, look, lookAlone, migrations } from './ready.mjs'; import { here as hereNow, noteOf } from './practised.mjs'; import { fetchRoads } from './roads.mjs'; import { root } from './source.mjs'; import { NEWEST, changed, placeOf, tooFar, zone } from './zone.mjs';

export const stored = (site, which = SERVICES) => which.filter((s) => site.services[s].d1_databases?.length && migrations(s).length);
/** This release's own number. */
export const NUMBER = exact(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version);
/** Writes down what came of it, for the owner's page: a row of live's `checks`, as [what it is, the service, what wrangler's asked]. */
export const noted = (site, ok, number, say = null) => ['Note it for the owner’s page', 'live', ['d1', 'execute', site.services.live.d1_databases[0].database_name, '--remote', '--json', '--command', `INSERT INTO checks (at, by, ok, version, say) VALUES (unixepoch() * 1000, 'release', ${ok ? 1 : 0}, '${number}', ${say ? `'${say.slice(0, 300).replaceAll('\'', '\'\'')}'` : 'NULL'})`]];
/** Each step, as [what it is, the service, what wrangler's asked]. Each version carries its release's number, as its tag, so that it can be told later which it is; and in its message which commit it's `from` (tools/practised.mjs). */
export const steps = (site, note = 'By hand', number = NUMBER, which = SERVICES, from = which === ALONE ? null : hereNow()) => ({
  build: which.map((s) => [`Build ${s}, without sending it`, s, ['deploy', '--dry-run']]),
  add: stored(site, which).map((s) => [`Give ${s}’s database what’s new`, s, ['d1', 'migrations', 'apply', site.services[s].d1_databases[0].database_name, '--remote']]),
  send: which.map((s) => [`Send ${s}`, s, ['deploy', '--message', noteOf(note, from), '--tag', number]]),
});
const last = (r) => `${r.err}\n${r.out}`.trim().split('\n').filter(Boolean).slice(-12).join('\n');

/** Which version of each service is running now. One that isn't there yet has none. */
export async function running(site, run = wrangler, which = SERVICES) {
  const now = {}; for (const s of which) { const r = await run(site, s, ['deployments', 'status', '--json']); if (notThere(r)) { now[s] = null; continue; } const v = r.ok ? jsonIn(r.out)?.versions : null; if (!v?.length) throw new Error(`Couldn’t find out which version of ${s} is running, so there’d be nothing to go back to. Nothing was changed.\n${last(r)}`); now[s] = [...v].sort((a, b) => b.percentage - a.percentage)[0].version_id; }
  return now;
}
/** The releases that are on the site, the oldest first (`seen`: usually one), and whether there may be others (`unsure`). What each version was sent as says it even when the site doesn't answer, or when a release stopped halfway. One made by setting a secret has no number of its own, and the rest speak for it. `was`: what's running, or null if that couldn't be asked. */
export async function numbers(site, was, { run = wrangler, fetch: get = fetch } = {}) {
  const all = [await says(await placeOf(site, get), { fetch: get })]; let unsure = !was; for (const s of SERVICES) if (was?.[s]) { const r = await run(site, s, ['versions', 'view', was[s], '--json']), v = r.ok ? jsonIn(r.out) : null; if (v) all.push(exact(v.annotations?.['workers/tag'])); else unsure = true; }
  const seen = [...new Set(all.filter(Boolean))].sort(order); return { seen, unsure: unsure || !seen.length };
}
/** Asks an address, and reads the whole answer: one cut off halfway is no answer, and mustn't stop a release from putting itself back. */
const asker = (at, get) => async (path, o) => { try { const r = await get(at + path, { redirect: 'manual', signal: AbortSignal.timeout(10_000), ...o }); return { status: r.status, ok: r.ok, headers: r.headers, text: await r.text() }; } catch { return null; } };
const said = (r) => r?.status ?? 'nothing', read = (r) => { try { return JSON.parse(r.text); } catch { return null; } };
/** What's wrong with the site, or null. `version`: the build it should be sending. `release`: the number it should say it is. `least`: only whether there's a site at all, which people can get into. It signs nobody in, and all it leaves is a question for a passkey, which ends by itself. */
export async function wrong(whole, { version = null, release: number = null, least = false, fetch: get = fetch } = {}) {
  const site = await placeOf(whole, get);
  const at = site.origin, ask = asker(at, get), page = await ask('/'); if (page?.status !== 200 || !/<script type="module"/.test(page.text)) return `${at} doesn’t send the app.`;
  const sw = await ask('/sw.js', { cache: 'no-store' }), is = sw?.ok ? /VERSION = "([0-9a-f]+)"/.exec(sw.text)?.[1] : null; if (!is || version && is !== version) return is ? `${at} is still sending an older build.` : `${at} doesn’t send its service worker.`;
  // (this goes through the front door to identity and its database)
  const enter = await ask('/v2/signin/start', { method: 'POST', headers: { 'content-type': 'application/json', origin: at }, body: '{"purpose":"signin"}' }); if (enter?.status !== 200) return `Nobody can sign in at ${at}: it answered ${said(enter)}.`;
  if (least) return null;
  if (!/script-src/.test(page.headers.get('content-security-policy') ?? '')) return `${at} sends the app without saying what it may load and run.`;
  const about = await ask('/manifest.webmanifest'), icon = about?.ok ? read(about)?.icons?.[0]?.src : null; if (!icon) return `${at} can’t be added to a Home Screen: its manifest answered ${said(about)}.`;
  const picture = await ask(icon); if (!picture?.ok || !/^image\//.test(picture.headers.get('content-type') ?? '')) return `${at} doesn’t send its icon: it answered ${said(picture)}.`;
  if (number) { const now = await says(site, { fetch: get }); if (now !== number) return `${at} says it’s ${now ?? 'no release at all'}, and not ${number}.`; }
  // (and each of these to another service and its database. Live, with a key nobody has: it looks for it and refuses. A route that needs signing in is refused at the front door, and would say nothing of live)
  const key = await ask('/v2/in/watch', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ifk_${'0'.repeat(24)}` }, body: '{}' }); if (key?.status !== 401) return `Reminders, notifications and connections aren’t working at ${at}: live answered ${said(key)}.`;
  // (Core, by the name of a place, which it keeps for days. If whoever it asks about places is down, that isn't core's doing)
  const place = await ask('/v2/weather/places?q=london'); return place?.ok || place && read(place)?.error?.code === 'source_down' ? null : `Nothing anyone keeps can be opened at ${at}: core answered ${said(place)}.`;
}
/** Asks until it's right, or for as long as a new release may take to reach everywhere. */
export async function settled(site, o = {}, { tries = 24, every = 5_000 } = {}, is = wrong) { for (let i = 1; ; i++) { const w = await is(site, o); if (!w || i >= tries) return w; await wait(every); } }
/** The build that's in services/web/public. */
export const built = (at = join(root, 'services/web/public/sw.js')) => /VERSION = "([0-9a-f]+)"/.exec(readFileSync(at, 'utf8'))?.[1] ?? null;

/** Back to these versions, the front door first. Says which couldn't be. */
export async function back(site, was, { run = wrangler, say = console.log, only = SERVICES } = {}) {
  const left = []; for (const s of [...ALONE, ...SERVICES].reverse()) { if (!only.includes(s)) continue; if (!was[s]) { say(`${s} had no version before, so it’s left as it is.`); continue; } say(`Putting ${s} back.`); const r = await run(site, s, ['rollback', was[s], '--message', 'Going back', '--yes'], { show: true }); if (!r.ok) left.push(s); }
  return left;
}
const note = async (site, run, say, ...what) => { const [, s, args] = noted(site, ...what), r = await run(site, s, args); if (!r.ok) say('This couldn’t be noted for the owner’s page. Nothing else is different for that.'); };

const host = (site) => new URL(site.origin).host;
/** Said when what InFlite calls itself isn't its own just now, so that nobody takes the other's answers for a fault of this one's. */
const elsewhere = (site, here, say, more = '') => { if (here.origin !== site.origin) say(`${host(site)} is the older InFlite’s just now, so this is checked at ${host(here)}.${more}`); };

/** What's said of what was running, and the file it's in. What's in it too: a build trigger's machine goes once it's done, and the file with it. */
export const noteSaid = (name, file, was) => `To go back to what’s running now: node tools/release.mjs ${name} --back ${exact(was.release) && !was.services?.status ? `${was.release}, or --back ` : ''}${file}\nIf that file’s gone, make it again with this in it:\n${JSON.stringify(was)}`;
/** Whether anything stops this from going out, said if so. */
const stopped = (found, say) => { const missing = found.filter((f) => f.kind === 'release'); if (missing.length) say(`Not yet:\n${missing.map((f) => `  - ${f.what}${f.how ? `\n    ${f.how}` : ''}`).join('\n')}\nNothing was changed.`); return missing.length > 0; };
/** Builds them all before anything's touched, so that one that can't be stops it here; then the databases. Whether they can be sent now. */
async function prepared(site, todo, run, say) {
  for (const [what, s, args] of todo.build) { say(what); const r = await run(site, s, args); if (!r.ok) { say(`${last(r)}\nNothing was changed.`); return false; } }
  for (const [what, s, args] of todo.add) { say(what); const r = await run(site, s, args, { show: true }); if (!r.ok) { say(`That didn’t work, so nothing was sent. What the databases were already given stays: the version that’s running works with it.`); return false; } }
  return true;
}

/** Back to what a release noted before it began, as `keep` was given it (or, from before 2.1, the versions alone). Returns whether it's there. Below a floor it changes nothing, unless it's `anyway`. */
export async function goBack(site, kept, { run = wrangler, say = console.log, check = settled, fetch: get = fetch, floors = FLOORS, number = NUMBER, anyway = false, laid } = {}) {
  const was = kept.services ?? kept, to = (kept.services && exact(kept.release)) ?? FIRST; if (!SERVICES.some((s) => was[s])) { say('That file names no version to go back to. Nothing was changed.'); return false; }
  // (going back mustn't wait on this: with nothing known, what depends on it counts as so)
  const now = await running(site, run).catch(() => null), { seen, unsure } = await numbers(site, now, { run, fetch: get }), stops = await below(site, to, { seen, unsure, mine: number, run, floors });
  if (stops.length) {
    if (!anyway) { say(`It can’t go back to ${to}. The oldest it can go back to is ${stops[0].version}:\n${reasons(stops)}\nNothing was changed. Put it right with a new release instead.`); return false; }
    say(`Going back to ${to} all the same, as you asked. This is what goes wrong:\n${reasons(stops)}`);
  }
  const far = await tooFar(site, kept, laid, { fetch: get, say }); if (far) { say(anyway ? `Going back all the same, as you asked. ${far}` : `${far}\nNothing was changed.`); if (!anyway) return false; }
  const here = await placeOf(site, get); elsewhere(site, here, say);
  const left = await back(site, was, { run, say }); if (left.length) { say(`Couldn’t put back ${list(left)}. Do it by hand in each one’s folder: npx wrangler rollback`); return false; }
  const w = await check(here, { release: kept.services ? exact(kept.release) : null }); await note(site, run, say, !w, to, `Went back${seen.length ? ` from ${seen.at(-1)}` : ''}. ${w ?? ''}`.trim()); say(w ? `Every part was put back, and it’s still not right. ${w}` : `${here.origin} answers, and is ${to} again.`); return !w;
}
/** A release that was out before, by its number, as `goBack` wants it. Cloudflare says which version of each service that was: the last that was out under it, which one made by setting a secret since goes with, having no number of its own. Throws, in words, unless every service has one. */
export async function byNumber(site, to, run = wrangler) {
  const services = {}, without = []; await Promise.all(SERVICES.map(async (s) => {
    const [sent, all] = await Promise.all([run(site, s, ['deployments', 'list', '--json']), run(site, s, ['versions', 'list', '--json'])]); if (notThere(sent)) { services[s] = null; return; }
    const out = sent.ok ? jsonIn(sent.out) : null, known = all.ok ? jsonIn(all.out) : null; if (!Array.isArray(out) || !Array.isArray(known)) throw new Error(`Which versions of ${s} there have been couldn’t be read. Nothing was changed.\n${last(sent.ok ? all : sent)}`);
    const tags = new Map(known.map((v) => [v.id, exact(v.annotations?.['workers/tag'])])); let is = null, id = null;
    for (const d of [...out].sort((a, b) => Date.parse(a.created_on) - Date.parse(b.created_on))) { const v = [...d.versions ?? []].sort((a, b) => b.percentage - a.percentage)[0]?.version_id; if (!v) continue; is = tags.get(v) ?? (tags.has(v) ? is : null); if (is === to) id = v; }
    if (id) services[s] = id; else without.push(s);
  }));
  if (without.length || !SERVICES.some((s) => services[s])) throw new Error(`Cloudflare’s last few releases of ${list(without.length ? without : SERVICES)} have no ${to}, so it can’t be gone back to by its number. Use the file, or the line, that was written as the next one went out: --back FILE. Nothing was changed.`);
  return { release: to, services };
}
/** The routes laid just now, or null when they couldn't be read. */
const laidNow = (site) => zone(site).routes().catch(() => null);
/** A whole release. Returns whether it's out; if it isn't, what was running before is running again, unless that would spoil what's kept there now. Either way, it says if any route changed meanwhile. */
export async function release(site, { laid = laidNow, say = console.log, ...o } = {}) {
  const had = await laid(site); if (!had) say(`What’s laid over the older addresses couldn’t be read, so --back may refuse to go to anything from before ${NEWEST}. This sign-in to Cloudflare needs Workers Routes: Edit and Zone: Read on inflite.ai.`);
  const out = await send(site, { ...o, say }), odd = out || had ? changed(had, await laid(site)) : null; if (odd) say(odd); return out;
}
async function send(site, { run = wrangler, say, ready = look, check = settled, version = built, keep = () => {}, note: why, number = NUMBER, fetch: get = fetch, floors = FLOORS, anyway = false, made = hereNow(), roads = run === wrangler ? fetchRoads : async () => '' } = {}) {
  const todo = steps(site, why, number, SERVICES, made), found = await ready(site), plan = found.find((f) => f.plan); if (stopped(found, say)) return false;
  if (plan) say(`${plan.what} ${plan.how}`); if (!made) say(`Which commit this is can’t be told, or something in it isn’t committed. It can go out, but ${site.first ? 'inflite.ai can’t be given while it’s what’s out' : 'giving the address with it won’t count as practised'}.`);
  const here = await placeOf(site, get); elsewhere(site, here, say, ` What it sends people still links to ${host(site)}: until that’s given again, release it with ORIGIN at ${here.origin}, in web, live and the rest.`);
  const was = await running(site, run), worked = !await check(here, { least: true }, { tries: 3 }), { seen, unsure } = await numbers(site, was, { run, fetch: get }), from = seen[0] ?? FIRST;
  // (sending an older one is going back by another way)
  const old = await below(site, number, { seen, unsure, mine: number, run, floors }); if (old.length && !anyway) { say(`${number} can’t be sent here. The oldest that can is ${old[0].version}:\n${reasons(old)}\nNothing was changed.`); return false; }
  if (old.length) say(`Sending ${number} all the same, as you asked. This is what goes wrong:\n${reasons(old)}`);
  keep({ release: seen[0] ?? null, services: was });
  // (asked again if it comes to it: someone may move while this runs)
  const stuck = () => below(site, from, { seen: [...seen, number], unsure, run, floors }), ahead = worked ? await stuck() : []; if (ahead.length) say(`If this doesn’t work, it won’t go back to ${from} by itself:\n${reasons(ahead)}`);
  // (the route planner's map is too big for the repository, and goes with it)
  try { await roads({ say }); } catch (e) { say(`${e.message}\nNothing was changed.`); return false; }
  if (!await prepared(site, todo, run, say)) return false;
  const sent = [], put = async () => {
    // (setting a secret makes an empty Worker, so having a version before doesn't mean there was a site)
    if (!worked) return 'The site didn’t answer before this either, so there’s nothing to go back to. Put it right and release again.';
    const stops = await stuck(); if (stops.length) return `It wasn’t put back to ${from}: the oldest it can go back to is ${stops[0].version}.\n${reasons(stops)}\nSo ${list(sent)} ${sent.length > 1 ? 'stay' : 'stays'} as sent${sent.length < SERVICES.length ? ', and the rest as they were' : ''}. Put right what stopped it, and release again.`;
    const left = await back(site, was, { run, say, only: sent }); return left.length ? `Couldn’t put back ${list(left)}. Do it by hand in each one’s folder: npx wrangler rollback` : 'What was running before is running again.';
  }, undo = async (what) => { say(what); const then = await put(); say(then); await note(site, run, say, false, number, `${what} ${then.split('\n')[0]}`); return false; };
  // (one that fails may still have changed something, so it's put back too)
  for (const [what, s, args] of todo.send) { say(what); sent.push(s); const r = await run(site, s, args, { show: true }); if (!r.ok) return undo(`${s} couldn’t be sent.`); }
  say(worked ? 'Checking that the site answers' : 'Checking that the site answers. The first time, its address and certificate can take ten minutes'); const w = await check(here, { version: version(), release: number }, worked ? {} : { tries: 120 }); if (w) return undo(w);
  await note(site, run, say, true, number); say(`InFlite ${number} is out on ${site.called}: ${here.origin}`); return true;
}

/* ---- the status page, which goes out alone ---- */
const MIN = 60e3;
/** What it says when there's no such address, which is all that's wrong until it's first sent. */
export const NONE = 'There’s no status page yet';
/** What's wrong with the status page, or null. `since`: it has to have looked at InFlite after this. `old`: how long ago it may last have. `least`: only whether there's one at all. It changes nothing and leaves nothing. */
export async function wrongAlone(site, { since = 0, old = 6 * MIN, least = false, fetch: get = fetch, now: clock = Date.now } = {}) {
  let none = false; const at = site.status, ask = asker(at, async (...a) => { try { return await get(...a); } catch (e) { none ||= e?.cause?.code === 'ENOTFOUND'; throw e; } });
  const page = await ask('/'); if (page?.status !== 200 || !/^text\/html/.test(page.headers.get('content-type') ?? '')) return none ? `${NONE}: ${at} isn’t an address.` : `${at} doesn’t send the status page: it answered ${said(page)}.`;
  const says = await ask('/now.json', { cache: 'no-store' }), now = says?.ok ? read(says) : null; if (!Array.isArray(now?.parts) || !now.parts.length) return `${at} doesn’t say how InFlite is: it answered ${said(says)}.`;
  if (least) return null;
  // (the app reads that from another address, and shows it when nothing else answers)
  if (says.headers.get('access-control-allow-origin') !== '*') return `Nothing but ${at} itself may read what it says of InFlite, so the app can’t.`;
  if (!/default-src/.test(page.headers.get('content-security-policy') ?? '')) return `${at} sends its page without saying what it may load and run.`;
  const lost = now.parts.find((p) => !page.text.includes(p.name)); if (lost) return `${at} can’t be read until its script runs: “${lost.name}” isn’t in what it sends.`;
  // (it still answers then, and by a look of its own there and then, so that it last looked would say nothing of its clock)
  if (page.text.includes('The last ninety days can’t be shown')) return `${at} can’t read what it keeps: it only knows how InFlite is this minute.`;
  // (it's sent without them if they weren't made, and then nobody could ask to be told, or sign in)
  for (const [what, path] of [['stylesheet', /<link rel="stylesheet" href="(\/[^"]+)"/.exec(page.text)?.[1]], ['script', /<script type="module" src="(\/[^"]+)"/.exec(page.text)?.[1]], ['service worker', '/sw.js']]) { const r = path && await ask(path); if (!r?.ok) return `${at} doesn’t send its ${what}: it answered ${said(r)}.`; }
  // (its database, and the key browsers are told with. Nobody's asked for, or signed up)
  const key = await ask('/key'); if (!/^[\w-]{87}=*$/.test((key?.ok && read(key)?.key) ?? '')) return `Nobody can ask ${at} to tell them when something breaks: it answered ${said(key)}.`;
  // (sent with nothing in it, so that it would change nothing even if it were let in)
  const inside = await ask('/internal/owners', { method: 'PUT' }); if (inside?.status !== 404) return `${at} answers what only InFlite’s front door may ask: it answered ${said(inside)}.`;
  const looked = Date.parse(now.at ?? ''), when = (t) => `${new Date(t).toISOString().slice(11, 16)} UTC`; if (!looked) return `${at} hasn’t looked at InFlite yet.`;
  return looked < since ? `${at} hasn’t looked at InFlite since it was sent. It last did at ${when(looked)}.` : clock() - looked > old ? `${at} hasn’t looked at InFlite since ${when(looked)} on ${new Date(looked).toISOString().slice(0, 10)}, so what it says may be out of date.` : null;
}
const settledAlone = (site, o, tries) => settled(site, o, tries, wrongAlone);
/** Sends the status page, and nothing else. It asks nothing of InFlite, so it can go out while that's down. Returns whether it's out; if it isn't, the one before is back. */
export async function releaseAlone(site, { run = wrangler, say = console.log, ready = lookAlone, check = settledAlone, keep = () => {}, note: why, number = NUMBER, now = Date.now } = {}) {
  const todo = steps(site, why, number, ALONE); if (stopped(await ready(site), say)) return false;
  const was = await running(site, run, ALONE), worked = !await check(site, { least: true }, { tries: 3 }); keep({ release: null, services: was });
  if (!await prepared(site, todo, run, say)) return false;
  const undo = async (what) => { say(what); say(!worked || !was.status ? 'There was no status page that answered before this, so there’s nothing to go back to. Put it right and send it again.' : (await back(site, was, { run, say, only: ALONE })).length ? 'It couldn’t be put back. Do it by hand in services/status: npx wrangler rollback' : 'The one before is running again.'); return false; };
  for (const [what, s, args] of todo.send) { say(what); const r = await run(site, s, args, { show: true }); if (!r.ok) return undo('The status page couldn’t be sent.'); }
  // (it looks every five minutes, so only then is it known that this one does. A new address, and a new clock, can take a quarter of an hour to start)
  say(`Checking that it answers, and that it looks at InFlite again. That can take ${worked ? 'six' : 'twenty'} minutes`); const w = await check(site, { since: now() }, { tries: worked ? 45 : 130, every: 10_000 }); if (w) return undo(w);
  say(`The status page is out on ${site.called}: ${site.status}`); return true;
}
/** Back to the status page that was there before, as `releaseAlone` noted it. */
export async function goBackAlone(site, kept, { run = wrangler, say = console.log, check = settledAlone, now = Date.now } = {}) {
  const was = kept.services ?? {}; if (!was.status) { say('That file names no status page to go back to. Nothing was changed.'); return false; }
  if ((await back(site, was, { run, say, only: ALONE })).length) { say('It couldn’t be put back. Do it by hand in services/status: npx wrangler rollback'); return false; }
  const w = await check(site, { since: now() }, { tries: 45, every: 10_000 }); say(w ? `It was put back, and it’s still not right. ${w}` : `${site.status} answers, and is the one from before again.`); return !w;
}
/** The first release that can't be without it: from there on, no address is a fault. */
const WITH = '2.2.1';
/** For the watch: what's wrong with it, and whether that's only that it isn't there yet. The clock may miss a look or two before it's worth waking anyone. */
export async function watchAlone(site, { fetch: get = fetch, now = Date.now } = {}) {
  const w = await wrongAlone(site, { old: 20 * MIN, fetch: get, now }), is = w?.startsWith(NONE) ? await says(site, { fetch: get }) : null; return { say: w ?? `${site.status} answers, and has looked at InFlite lately.`, wrong: !!w, yet: !!w?.startsWith(NONE) && !(is && order(is, WITH) >= 0) };
}

/** What was asked for, from the command line. Throws, in words, when it can't be told. */
export function asked([name, ...rest]) {
  const o = { name, what: 'say', anyway: false }, does = (what) => { if (o.what !== 'say') throw new Error('Only one of --go, --check and --back at a time. --back does it at once.'); o.what = what; };
  for (let i = 0; i < rest.length; i++) { const f = rest[i]; if (f === '--go' || f === '--check') does(f.slice(2)); else if (f === '--anyway') o.anyway = true; else if (f === '--note') o.note = rest[++i]; else if (f === '--only') { o.only = rest[++i]; if (!ALONE.includes(o.only)) throw new Error('Only the status page is ever sent by itself: --only status'); } else if (f === '--back') { does('back'); o.file = rest[++i]; if (!o.file || o.file.startsWith('--')) throw new Error('Say which release, or which file: --back 3.0.0, or --back FILE'); } else throw new Error(`${f} isn’t something this knows.`); }
  return o;
}
if (import.meta.main) {
  let o, site; try { o = asked(process.argv.slice(2)); site = siteOf(o.name); } catch (e) { console.error(e.message); process.exit(2); }
  const { name, what, anyway, only } = o, fail = (e) => { console.error(e.message ?? e); process.exitCode = 1; };
  if (what === 'go') {
    const file = join(root, '.state/releases', `${name}-${new Date().toISOString().replace(/[:.]/g, '-')}${only ? `-${only}` : ''}.json`), keep = (was) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, `${JSON.stringify(was, null, 2)}\n`); console.log(noteSaid(name, file, was)); };
    await (only ? releaseAlone(site, { keep, note: o.note }) : release(site, { keep, anyway, note: o.note })).then((ok) => { if (!ok) process.exitCode = 1; }, fail);
  // (the file says which it's of, so going back asks for no more than the file; and a number is found among what's been out)
  } else if (what === 'back') await (async () => { if (only && exact(o.file)) throw new Error('The status page has numbers of its own: go back to one with its file, --back FILE.'); const kept = exact(o.file) ? await byNumber(site, exact(o.file)) : JSON.parse(readFileSync(resolve(o.file), 'utf8')); if (!await (only || kept.services?.status ? goBackAlone(site, kept) : goBack(site, kept, { anyway }))) process.exitCode = 1; })().catch(fail);
  // (3: there isn't one yet, which only the watch from outside lets pass)
  else if (what === 'check' && only) { const w = await watchAlone(site); console.log(w.say); process.exitCode = w.yet ? 3 : w.wrong ? 1 : 0; }
  else if (what === 'check') { const w = await wrong(site); console.log(w ?? `${(await placeOf(site)).origin} answers.`); process.exitCode = w ? 1 : 0; }
  else {
    const t = steps(site, undefined, NUMBER, only ? ALONE : SERVICES), all = [...t.build, ...t.add, ...t.send], line = ([w, s, a], i) => `${i + 1}. ${w}\n   services/${s}: npx wrangler ${a.map((x) => /\s/.test(x) ? `"${x}"` : x).join(' ')} --env ${site.env || '""'}`;
    console.log(`${only ? 'The status page' : 'InFlite'} ${NUMBER}, for ${site.called}, in this order:\n${all.map(line).join('\n')}\n${all.length + 1}. ${only ? `Check that ${site.status} answers and has looked at InFlite since, and go back if it doesn’t` : `Check that ${site.origin} answers, and go back if it doesn’t\n${line(noted(site, true, NUMBER), all.length + 1)}`}\n\nAdd --go to do it.`);
  }
}
