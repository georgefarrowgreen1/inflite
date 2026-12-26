// Gives one of the first InFlite's addresses to this one, and gives it back.
//   node tools/switch.mjs next home               what it would do, and nothing else
//   node tools/switch.mjs next home --go          does it, watches for two minutes, and goes back by itself if anything's wrong
//   node tools/switch.mjs next home --back        gives it back: at once, whatever state anything else is in. --all takes /v2 back too
//   node tools/switch.mjs live settle --go        once the first InFlite is closed: its last pages at inflite.ai go as well
//   node tools/switch.mjs live --look             what's laid, and which devices have come across
//   For live's home, --returns-done says the return addresses are changed; for astra, --mac-done that Astra for Mac signs in here; for weather,
//   --without N, typed on the day, how many people the owner has said may be left with theirs only in the older one. Without it, it says how many there are.
//   The same for home; and there --no-backup, that they've said to go on without one.
// An address is given by laying routes over it (tools/doors.mjs has them all). The first InFlite's Workers and domains aren't touched,
// so taking the routes off again is all there is to going back. (One of its own that's there already is changed, and made its own again: doors.mjs, THEIRS.) What has to be so first is tools/across.mjs.
import { mkdirSync, writeFileSync } from 'node:fs'; import { dirname, join } from 'node:path'; import { setTimeout as sleep } from 'node:timers/promises';
import { siteOf, wrangler } from './cloud.mjs'; import { askOf, before, OWNER_SAID, rpOf, STATE, telling, tells, versionAt } from './across.mjs'; import { BY_ITSELF, HOMES, routesOf, stepsOf, theirsAt, ZONE } from './doors.mjs'; import { forget, held, sentAs } from './practised.mjs'; import { hostsOf, laidOf, list, outside, ownOf, same, strange, zone } from './zone.mjs';

const some = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`, line = (r) => `${r.pattern}  ${r.script ?? 'stays with the older InFlite'}`, SETTLED = 'settle', isApp = (step) => step === 'home' || step in BY_ITSELF;
/** The way back, whole, so that it can be copied. */
export const wayBack = (site, step) => `node tools/switch.mjs ${site.name} ${step} --back`;
const text = async (r) => { try { return await r.text(); } catch { return ''; } }, kind = (r) => (r.headers.get('content-type') ?? '').split(';')[0];
/** The app's own script, as its page names it: which tells this InFlite's page from any other, and one build from the next. */
const entry = (html) => /<script type="module"[^>]* src="(\/assets\/[^"]+)"/.exec(html)?.[1] ?? null, buildOf = (js) => /VERSION = "([0-9a-f]+)"/.exec(js)?.[1] ?? null;
const PAGE = { accept: 'text/html', 'sec-fetch-dest': 'document', 'sec-fetch-mode': 'navigate' }, APPLE = '/.well-known/apple-app-site-association';
const sending = (at) => ({ method: 'POST', headers: { 'content-type': 'application/json', origin: at }, body: '{"purpose":"signin"}' });

/** Everything of a kind that was found, under its heading, or nothing. */
const told = (found, kind, title) => { const all = found.filter((f) => f.kind === kind); return all.length ? `${title}:\n${all.map((f) => `  - ${f.what}${f.how ? `\n    ${f.how}` : ''}`).join('\n')}\n` : ''; };
/** Somebody else's routes at an address, in words. */
const others = (odd) => `There’s a route at this address that isn’t one of InFlite’s:\n${odd.map((r) => `  - ${line({ ...r, script: r.script ?? 'no Worker' })}`).join('\n')}\nFind out whose it is first: Cloudflare, ${ZONE}, Workers Routes.`;
/** What's running, by this InFlite's own address: its release, its build, its page and what it tells iPhones. */
async function runningNow(site, ask) {
  const own = ownOf(site), get = (p, o) => ask(own + p, o), [page, sw, apple, version] = [await get('/', { headers: PAGE }), await get('/sw.js'), await get(APPLE), await versionAt(own, ask)], is = { version, entry: entry(await text(page)), build: buildOf(await text(sw)), apple: [apple.status, await text(apple)] };
  if (!is.version || !is.entry || !is.build) throw new Error(`${own} isn’t answering as InFlite does, so there’d be nothing to compare with.`); return is;
}
/** What has to stay as it is, whoever has the rest: where each is asked, and how it was answered before. */
const STAYS = { home: (h, live) => [`https://${h}/auth/`, `https://${h}/identity-recovery.js`, `https://${h}/identity-recovery.css`, ...live ? [`https://account.${ZONE}/version`] : []], door: (h) => [`https://${h}/api/version`] };
/** What only shares things with the first InFlite, and is in use: georgefarrowgreen.com and Fit Studio, each by its front page and by what it says to somebody who isn't signed in. No step is about them, so any that changed one would be wrong. */
const GFG = 'georgefarrowgreen.com', OTHERS = [`https://${GFG}/`, `https://${GFG}/.well-known/webauthn`, `https://${GFG}/api/account/me/photo`, `https://fitting.${GFG}/login`, `https://fitting.${GFG}/api/me`];
const othersOf = (site) => site.name === 'live' ? OTHERS : [], isOther = (u) => OTHERS.includes(u);
const staysOf = (site, step) => [...hostsOf(site, step).flatMap((h) => step === 'home' ? STAYS.home(h, site.name === 'live') : step === 'status' ? [] : STAYS.door(h)), ...othersOf(site)];
/** How each is asked for: a page as a browser would. */
const asking = (u) => /\/(auth\/|login)$|\.com\/$/.test(u) ? { headers: PAGE } : {};
async function answers(urls, ask) { return Promise.all(urls.map(async (u) => { const r = await ask(u, asking(u)), t = await text(r); return { url: u, status: r.status, kind: kind(r), ours: !!entry(t) }; })); }

/** What's wrong with something that has to be as it was, or null. */
const stayed = (x) => async (r) => { const other = isOther(x.url); return entry(await text(r)) ? `is this InFlite’s page, and has to stay ${other ? 'its own' : 'the older one’s'}.` : r.status !== x.status || kind(r) !== x.kind ? `answered ${r.status}, and was ${x.status}: it has to stay ${other ? 'as it was' : 'the older InFlite’s'}.` : null; };
/** What the first InFlite's own open pages ask, to see that there's something newer. */
const says = (is) => async (r) => { let v; try { v = JSON.parse(await text(r)); } catch { /* it isn't */ } return r.status === 200 && typeof v?.build === 'string' && v.build.replace(/^InFlite /, '') === is.version ? null : `doesn’t say it’s ${is.version}.`; };
/** Everything that's wrong at an address that's been given, in words; [] when it's all as it should be. */
export async function wrongAt(site, step, is, was, { ask = outside } = {}) {
  const wrong = [], add = (w) => { wrong.push(w); }, get = async (u, o) => { try { return await ask(u, o); } catch { return null; } };
  const look = async (u, o, f) => { const r = await get(u, o); if (!r) add(`${u.slice(8)} didn’t answer.`); else { const w = await f(r); if (w) add(`${u.slice(8)} ${w}`); } };
  const stays = was.map((x) => look(x.url, asking(x.url), stayed(x)));
  const mine = hostsOf(site, step).flatMap((h) => { const at = `https://${h}`; return step === 'home' ? [
    look(`${at}/`, { headers: PAGE }, async (r) => { const e = entry(await text(r)); return r.status !== 200 || !e ? 'isn’t this InFlite’s page.' : e !== is.entry ? 'is an older page of this InFlite’s.' : null; }),
    look(`${at}/version`, {}, says(is)),
    look(`${at}/sw.js`, {}, async (r) => buildOf(await text(r)) === is.build ? null : 'isn’t this InFlite’s service worker.'),
    // (anything but "not now" and an open page of the first InFlite's would let go of what it hasn't sent)
    look(`${at}/api/session`, {}, (r) => r.status === 503 ? null : `answered ${r.status}, and has to be 503.`),
    look(`${at}/weather/`, { headers: PAGE }, (r) => r.status === 302 ? null : `answered ${r.status}, and has to be 302: a browser keeps anything more lasting.`),
    look(at + APPLE, {}, async (r) => r.status === is.apple[0] && await text(r) === is.apple[1] ? null : 'isn’t what iPhones are told.'),
    look(`${at}/v2/signin/start`, sending(at), async (r) => await passkeys(r) === rpOf(site) ? null : `answered ${r.status}, so nobody could sign in.`),
  ] : step in BY_ITSELF ? [
    look(`${at}/`, { headers: PAGE }, async (r) => { const t = await text(r); return r.status !== 200 || !entry(t) || !t.includes(`<meta name="inflite-alone" content="${BY_ITSELF[step]}"`) ? 'isn’t this InFlite’s page for it.' : null; }),
    look(`${at}/version`, {}, says(is)),
    look(`${at}/sw.js`, {}, async (r) => { const js = await text(r); return buildOf(js) && /APP = "(?!InFlite")/.test(js) ? null : 'isn’t its service worker.'; }),
    look(`${at}/people`, { headers: PAGE }, (r) => r.status === 302 ? null : `answered ${r.status}, and has to be 302, on to InFlite.`),
    look(`${at}/v2/signin/start`, sending(at), async (r) => await passkeys(r) === rpOf(site) ? null : `answered ${r.status}, so nobody could sign in.`),
  ] : step === 'status' ? [
    look(`${at}/now.json`, {}, async (r) => { try { return r.status === 200 && Array.isArray(JSON.parse(await text(r)).parts) ? null : 'isn’t the new status page’s.'; } catch { return 'isn’t the new status page’s.'; } }),
    look(`${at}/sub`, telling(at), (r) => tells(r.status) ? null : `answered ${r.status}, so nobody could ask there to be told, and its owner couldn’t sign in.`),
  ] : [
    look(`${at}/`, { headers: PAGE }, async (r) => r.status === 200 && (await text(r)).includes('/~/look.js') ? null : 'isn’t the page that looks before it goes on.'),
    look(`${at}/sw.js`, {}, async (r) => { const js = await text(r); return r.status === 200 && /javascript/.test(kind(r)) && !/addEventListener\(\s*['"]fetch/.test(js) ? null : 'is still the older app’s service worker.'; }),
  ]; });
  await Promise.all([...mine, ...stays]); return wrong.sort();
}
/** What's wrong just now at an address that's been given, by what's out: [] when it's all as it should be. */
export async function wrongNow(site, step, { ask = outside } = {}) { try { return await wrongAt(site, step, await runningNow(site, ask), [], { ask }); } catch (e) { return [/^https/.test(e.message) ? e.message : 'What answers there now couldn’t be seen.']; } }
/** Whose passkeys may be used, as an address that begins a sign-in says it. */
async function passkeys(r) { try { return r.status === 200 ? (await r.json()).options?.rpId ?? null : null; } catch { return null; } }
/** Whether the first InFlite has its addresses again: null, or what's wrong. */
export async function backWrong(site, step, { ask = outside } = {}) {
  for (const h of hostsOf(site, step)) { let r; try { r = await ask(`https://${h}/`, { headers: PAGE }); } catch { return `${h} doesn’t answer.`; } const t = await text(r); if (entry(t) || t.includes('/~/look.js')) return `${h} is still this InFlite’s.`; if (r.status >= 500) return `${h} answered ${r.status}.`; } return null;
}

/** Whether the address moved, where identity keeps it: the quiet month is counted from it. When it began is kept if it's there. */
const NOTE = { home: (at) => `INSERT INTO settings (k, v, at) VALUES ('moved_at', '${at}', ${at}) ON CONFLICT (k) DO NOTHING`, back: "DELETE FROM settings WHERE k = 'moved_at'" };
/** `at`: when it moved, or null when it's gone back. Read again afterwards, so that it's never only thought to be there. */
async function written(site, at, { run, wait }) {
  const ask = askOf(site, run); for (let i = 0; i < 3; i++) { if (i) await wait(2_000); await ask('identity', at === null ? NOTE.back : NOTE.home(at)); const is = await ask('identity', "SELECT at FROM settings WHERE k = 'moved_at'"); if (is && !!is.length === (at !== null)) return true; } return false;
}
const UNNOTED = 'That it went back couldn’t be written down in identity’s database. The address has gone back all the same.';
const file = (site, step, at, state = STATE) => join(state, 'doors', `${site.name}-${step}-${new Date(at).toISOString().replace(/[:.]/g, '-')}.json`);
/** What was there, on this machine: for whoever looks into it afterwards. Going back never needs it. */
const keepIn = (site, step, at, state) => (note) => { const f = file(site, step, at, state); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, `${JSON.stringify(note, null, 2)}\n`); };
/** Whether this is the practice of giving the live site its home: what comes of it is written down on staging, for the live one to be let go ahead (tools/practised.mjs). */
const practises = (site, step) => site.name === 'next' && step === 'home';
const TIMES = { try: 120_000, watch: 120_000, bad: 20_000, every: 4_000 };

/** Watches until it has been right for long enough, or wrong for too long. Null, or what was wrong.
 *  `slow`: what may only not have reached everywhere yet. It has as long as /v2 does, until it's first right; anything else wrong hasn't. */
async function watched(look, { now, wait, times, say, slow = () => false }) {
  let from = now(), since = null, last = [], been = false; for (;;) {
    const wrong = await look(), at = now(); if (!wrong.length) { if (since !== null) say('It’s as it should be again.'); since = null; if (!been) from = at; been = true; } else { if (since === null) say(`Not right yet: ${wrong[0]}`); since ??= at; last = wrong; }
    if (since !== null && at - since >= (!been && last.every(slow) ? times.try : times.bad)) return last; if (since === null && at - from >= times.watch) return null; await wait(times.every);
  }
}
/** Gives an address, as { ok, back? }. What it can't finish it takes back. */
export async function give(site, step, { run = wrangler, fetch: get = fetch, ask = outside, say = console.log, now = Date.now, wait = sleep, returns, mac, without, bare, ready = before, state = STATE, keep, times = TIMES, env, pause } = {}) {
  const z = zone(site, { run, fetch: get, env, pause }), at = now(), want = step === SETTLED ? [] : routesOf(site, step), holes = step === SETTLED ? routesOf(site, 'home').filter((r) => r.part === 'holes') : [];
  let there; try { there = await z.routes(); } catch (e) { say(`${e.message}\nNothing was changed.`); return false; }
  const odd = strange(site, step === SETTLED ? 'home' : step, there); if (odd.length) { say(`${others(odd)} Nothing was changed.`); return false; }
  const found = await ready(site, step, { run, fetch: ask, now: at, state, returns, mac, without, bare }), stops = told(found, 'switch', 'Not yet'), know = told(found, 'note', 'To know'); if (stops) { say(`${stops}${know}Nothing was changed.`); return false; } if (know) say(know.trimEnd());
  if (step === SETTLED) return settle(site, z, holes, there, { ask, say, now, wait, times });

  let is, was; try { is = isApp(step) ? await runningNow(site, ask) : null; was = await answers(staysOf(site, step), ask); } catch (e) { say(`${/^https/.test(e.message) ? e.message : 'What answers there now couldn’t be seen.'}\nNothing was changed.`); return false; }
  const lost = was.find((x) => x.status >= 500 || x.ours || step === 'home' && x.status !== 200 && !isOther(x.url)); if (lost) { say(`${lost.url.slice(8)} answered ${lost.status}${lost.ours ? ' with this InFlite’s page' : ''}, and it has to be ${isOther(lost.url) ? 'working' : 'the older InFlite’s'} before and after. Nothing was changed.`); return false; }
  // (what was noted of the last time goes first, so that being stopped halfway can't leave it standing)
  const sent = practises(site, step) ? await sentAs(site, run) : null; if (practises(site, step) && !await forget(site, { run, wait })) { say('What’s written down on staging of the last practice couldn’t be taken off. Nothing was changed.'); return false; }
  if (practises(site, step) && !sent) say('What staging’s release was sent from couldn’t be read, so this won’t count as practised. For it to, release it there again first.');
  const note = { site: site.name, step, at, had: there.filter((r) => want.some((w) => w.pattern === r.pattern)).map(({ pattern, script }) => ({ pattern, script })), was, is: is && { version: is.version, build: is.build } }, put = keep ?? keepIn(site, step, at, state); try { put(note); } catch { say('What was there couldn’t be written down on this machine. Going back doesn’t need it.'); }
  say(`If this is stopped at any point, the way back is:\n  ${wayBack(site, step)}`);
  const mine = [], already = laidOf(site, there).all.includes(step), lay = async (r) => { say(`Laying ${line(r)}`); mine.push(r); if (!await z.lay(r)) mine.pop(); };
  /** `all`: with what stays, when nobody can have used it yet. */
  const undo = async (why, all) => {
    say(why); const left = await off(z, all ? mine : want.filter((r) => r.part !== 'stay'), say, site), noted = step !== 'home' || await written(site, null, { run, wait });
    const odd = left.length ? [] : await strangers(z, site, step);
    say(odd.length ? others(odd) : left.length ? `This couldn’t be taken off:\n${left.map((r) => `  - ${r.pattern}`).join('\n')}\nDo it by hand now: Cloudflare, ${ZONE}, Workers Routes. Then: ${wayBack(site, step)}` : `It’s as it was: ${list(hostsOf(site, step))} ${hostsOf(site, step).length > 1 ? 'are' : 'is'} the older InFlite’s.`);
    if (!noted) say(`${UNNOTED} To write it down: ${wayBack(site, step)}`); return false;
  };

  try {
    // One path first, which the first InFlite has nothing at: it proves the route, the Worker and passkeys at the real address before anybody's page changes.
    for (const r of want.filter((x) => x.part === 'stay')) await lay(r);
    if (isApp(step)) {
      say('Trying /v2 there, before anybody’s page changes'); const h = `https://${hostsOf(site, step)[0]}`, until = now() + times.try; let bad; do { bad = await tried(site, h, is, ask); if (bad) await wait(times.every); } while (bad && now() < until);
      if (bad) return await undo(bad, !already);
      // (if it was given back by hand, when it moved is still noted from the time before: it's counted from this time. Taken off before the address changes, so that being stopped just after can't keep it)
      if (step === 'home' && !wideAt(site, there) && !await written(site, null, { run, wait })) return await undo('When it last moved is still written down, and couldn’t be taken off, so the days would be counted from then. So it’s going back.', !already);
    }
    for (const r of want.filter((x) => x.part !== 'stay')) await lay(r);
  } catch (e) { return await undo(`${e.message} So it’s going back.`); }
  if (step === 'home' && !await written(site, now(), { run, wait })) return undo('When it moved couldn’t be written down, and the older InFlite can’t be closed without it. So it’s going back.');
  say('Watching it from outside for two minutes'); const bad = await watched(() => wrongAt(site, step, is, was, { ask }), { now, wait, times, say, ...!isApp(step) && { slow: (l) => hostsOf(site, step).some((h) => l.startsWith(h)) } }); if (bad) return undo(`${bad.join('\n')}\nSo it’s going back.`);
  try { put({ ...note, done: now() }); } catch { /* said already */ }
  if (sent) say(await held(site, sent, now(), { run, wait }) ? 'That it was given here and held is written down on staging. Once it’s all been seen: node tools/practice.mjs home done --env next' : 'That it was given here and held couldn’t be written down on staging, so it doesn’t count as practised yet. Run it again for that.');
  say(`${list(hostsOf(site, step))} ${hostsOf(site, step).length > 1 ? 'are' : 'is'} this InFlite’s now.${step === 'home' ? ' Open it on each of your devices, and see them counted: node tools/switch.mjs ' + site.name + ' --look' : ''}\nTo go back, at any time:\n  ${wayBack(site, step)}`); return true;
}
/** Whether the one path tried first answers as this release, and lets people begin to sign in with their passkeys. */
async function tried(site, h, is, ask) {
  const v = await versionAt(h, ask); if (v !== is.version) return v ? `${h.slice(8)}/v2 answers as ${v}, and ${is.version} is what’s out.` : `${h.slice(8)}/v2 doesn’t answer yet.`;
  let r; try { r = await ask(`${h}/v2/signin/start`, sending(h)); } catch { return `Nobody could sign in at ${h.slice(8)}: it didn’t answer.`; } const rp = await passkeys(r.clone()); return rp === rpOf(site) ? null : `Nobody could sign in at ${h.slice(8)}: it answered ${r.status}${rp ? `, for passkeys of ${rp}` : ''}.`;
}
/** Somebody else's at an address that's just gone back: laid meanwhile, or in place of this one's. */
const strangers = (z, site, step) => z.routes().then((now) => strange(site, step, now), () => []);
/** Takes routes off, the last laid first, so that what's in a hole is never anyone else's. Which couldn't be. */
async function off(z, routes, say, site) { const left = []; for (const r of [...routes].reverse()) { try { const whose = await z.take(r); if (whose) say(typeof whose === 'string' ? `Gave ${r.pattern} back to ${whose}` : `Took off ${r.pattern}`); } catch (e) { say(e.message); left.push(r); if (r.part === 'wide') { left.push(...routes.filter((x) => x !== r && x.part === 'holes')); break; } } } return left; }

/** Whether a site's home is this InFlite's, whatever's left of the holes in it: once it's settled, or half settled, there aren't all of them. */
const wideAt = (site, there) => routesOf(site, 'home').some((r) => r.part === 'wide' && there.some((x) => same(x, r)));
/** Once the first InFlite is closed: nothing at inflite.ai is its own any more. */
async function settle(site, z, holes, there, { ask, say, now, wait, times }) {
  if (!wideAt(site, there)) { say(`${HOMES[site.name]} isn’t this InFlite’s yet. Nothing was changed.`); return false; }
  let was; try { was = await answers(othersOf(site), ask); } catch { say('What only shares things with the older InFlite couldn’t be seen. Nothing was changed.'); return false; } const lost = was.find((x) => x.status >= 500); if (lost) { say(`${lost.url.slice(8)} answered ${lost.status}, and it has to be working before and after. Nothing was changed.`); return false; }
  say(`If this is stopped at any point, the way back is:\n  ${wayBack(site, SETTLED)}`); const left = await off(z, holes, say, site), undo = async (why) => { say(why); const not = []; for (const r of holes) await z.lay(r).catch((e) => { say(e.message); not.push(r); }); say(not.length ? `This couldn’t be put back:\n${not.map((r) => `  - ${r.pattern}`).join('\n')}\nTry again:\n  ${wayBack(site, SETTLED)}` : 'They’re the older InFlite’s again.'); return false; }; if (left.length) return undo('Some couldn’t be taken off, so they’re all being put back.');
  const at = `https://${HOMES[site.name]}`, bad = await watched(async () => { const all = []; for (const p of ['/auth/', '/account/']) try { const r = await ask(at + p, { headers: PAGE }), to = r.headers.get('location'); if (!(r.status === 200 && entry(await text(r)) || r.status >= 300 && r.status < 400 && to && new URL(to, at).origin === at)) all.push(`${HOMES[site.name]}${p} answered ${r.status}.`); } catch { all.push(`${HOMES[site.name]}${p} didn’t answer.`); } for (const x of was) try { const w = await stayed(x)(await ask(x.url, asking(x.url))); if (w) all.push(`${x.url.slice(8)} ${w}`); } catch { all.push(`${x.url.slice(8)} didn’t answer.`); } return all; }, { now, wait, times, say }); if (bad) return undo(`${bad.join('\n')}\nSo they’re being put back.`);
  say(`Everything at ${HOMES[site.name]} is this InFlite’s now.\nTo go back, while the older InFlite’s Workers are still there:\n  ${wayBack(site, SETTLED)}`); return true;
}

/** Gives an address back. It asks nothing of anyone first, and needs only a way in to Cloudflare. `all`: with /v2, once nobody can have this InFlite open there. */
export async function giveBack(site, step, { run = wrangler, fetch: get = fetch, ask = outside, say = console.log, now = Date.now, wait = sleep, all = false, state = STATE, keep, times = TIMES, env, pause } = {}) {
  const z = zone(site, { run, fetch: get, env, pause }), hosts = step === SETTLED ? [HOMES[site.name]] : hostsOf(site, step), by = `Do it by hand: Cloudflare, ${ZONE}, Workers Routes, and delete`;
  if (step === SETTLED) { try { for (const r of routesOf(site, 'home').filter((x) => x.part === 'holes')) if (await z.lay(r)) say(`Laid ${line(r)}`); } catch (e) { say(`${e.message} It isn’t finished: run it again.`); return false; } say('Its sign-in and accounts pages are the older InFlite’s again.'); return true; }
  const want = routesOf(site, step).filter((r) => all || r.part !== 'stay'), left = await off(z, want, say, site); if (left.length) { say(`It isn’t done. ${by} ${left.map((r) => r.pattern).join(', then ')}`); return false; }
  const odd = await strangers(z, site, step); if (odd.length) say(`This InFlite’s are off. ${others(odd)}`);
  const until = now() + times.try; let bad; do { bad = await backWrong(site, step, { ask }); if (bad) await wait(times.every); } while (bad && now() < until);
  const noted = (step !== 'home' || await written(site, null, { run, wait })) && (!practises(site, step) || await forget(site, { run, wait })); try { (keep ?? keepIn(site, `${step}-back`, now(), state))({ site: site.name, step, at: now(), back: true, done: bad ? null : now() }); } catch { /* it's only a note */ }
  if (!odd.length) say(bad ? `The routes are off, and ${bad} It can take a few minutes to reach everywhere. Look at it yourself, and if it goes on: the older InFlite’s own Workers, in Cloudflare.` : `${list(hosts)} ${hosts.length > 1 ? 'are' : 'is'} the older InFlite’s again. Devices go back the next time they’re opened with a connection.`); if (step === 'home') say('A message that waited in the older Mail on one device, and was sent from this InFlite on another, may go again from the first: look in Sent. One sent from the device it waited on won’t.');
  if (step === 'home') await rest(site, z, say); if (step === 'status' && hosts.some((h) => site.status === `https://${h}`)) say(`The new status page still sends people to ${site.status}. Release it by itself with OWN at ${ownOf(site, 'status')} (docs/status.md).`);
  if (!noted) say(`${UNNOTED} Run this again to write it down.`); return !bad && noted && !odd.length;
}

/** What else to do once inflite.ai has gone back: what goes on by itself, and what doesn't. */
async function rest(site, z, say) {
  const h = HOMES[site.name], own = ownOf(site).slice(8);
  say(`What InFlite sends people leads to ${own} again by itself, within ten minutes. It needs no release. A link it sent meanwhile opens there too, with ${own} in the place of ${h}.`);
  if (/^[1-9]/.test(site.services.web.vars.SEND_ON ?? '')) say(`If ${own} had begun sending people on, it stops within a minute: it sees that ${h} has gone back. InFlite 2 can be used there at once.`);
  if (site.origin === `https://${h}`) say(`Until ${h} is given again, the next release has to have ORIGIN at https://${own}, in web, live and the rest, and SEND_ON empty: what InFlite sends people links there.`);
  // (what's laid may not be known, and it has gone back all the same)
  if (stepsOf(site).includes('astra')) { let on = null; try { on = laidOf(site, await z.routes()); } catch { /* said below */ } if (!on || [...on.all, ...on.some].includes('astra')) say(`${on ? 'The old Astra address sends' : 'If the old Astra address has been given, it sends'} people to ${h}/astra, which the older InFlite doesn’t have. Give that back too:\n  ${wayBack(site, 'astra')}`); }
}

/** What a public log may have of it: that there are some, and not how many. (GitHub's is anyone's to read) */
export const forLog = (text) => text.replace(/\b(?:one|\d+) (person|people|device)s?\b/g, (_, of) => of === 'device' ? 'some devices' : 'some people').replace(/(some (?:people|devices)(?:’s)?) (is|has)\b/g, (_, who, was) => `${who} ${was === 'is' ? 'are' : 'have'}`);
/** The one thing going back can't be sure of: docs/moving-across.md, “What a device may still be holding”. */
export const TWICE = 'Before going back: a message that waited in the older Mail on one device, and was sent from this InFlite on another, can go again from the first if InFlite hasn’t been opened there since. So open it on each device first, and close any page of the older InFlite that’s still open.';
/** What it would do, in words. */
export async function plan(site, step, { run = wrangler, fetch: get = fetch, ask = outside, now = Date.now(), returns, mac, without, bare, ready = before, state = STATE, env, pause } = {}) {
  const home = step === 'home', want = step === SETTLED ? routesOf(site, 'home').filter((r) => r.part === 'holes') : routesOf(site, step), found = await ready(site, step, { run, fetch: ask, now, state, returns, mac, without, bare }), stops = told(found, 'switch', 'It would stop, until'), know = told(found, 'note', 'To know'); let there = null, why; try { there = await zone(site, { run, fetch: get, env, pause }).routes(); } catch (e) { why = e.message; }
  const odd = there ? strange(site, step === SETTLED ? 'home' : step, there) : [], had = (r) => there?.some((x) => same(x, r)), theirs = (r) => r.script && there?.some((x) => x.pattern === r.pattern && x.script === theirsAt(site, r.pattern)), n = (all) => all.map((t, i) => `${i + 1}. ${t}`).join('\n');
  const does = step === SETTLED ? [...want].reverse().map((r) => `Take off ${r.pattern}, so that it’s this InFlite’s${there && !had(r) ? ' (it’s off)' : ''}`) : want.flatMap((r) => [`Lay ${line(r)}${had(r) ? ' (it’s there)' : theirs(r) ? ` (it’s ${theirsAt(site, r.pattern)}’s now, and is changed in one go)` : ''}`, ...isApp(step) && r.part === 'stay' ? ['Try /v2 there, and stop if it isn’t this release or nobody could sign in'] : []]);
  return `${site.called.replace(/^t/, 'T').replace(/^s/, 'S')}, ${step}, in this order:\n${n([...does, ...home ? ['Write down when it moved'] : [], 'Watch it from outside for two minutes, and go back if anything’s wrong for 20 seconds', ...practises(site, step) ? ['Write down on staging that it held, for the live site’s to be given'] : []])}\n${why ? `\n${why} So what’s there now isn’t known.\n` : odd.length ? `\nIt would stop: there’s a route here that isn’t one of InFlite’s.\n${odd.map((r) => `  - ${r.pattern}`).join('\n')}\n` : ''}\n${stops || 'Nothing stands in the way.\n'}${know && `\n${know}`}${home ? `\n${TWICE}\n` : ''}\nNothing was changed. Add --go to do it. The way back is:\n  ${wayBack(site, step)}`;
}
/** What's laid, and who has come across. */
export async function looked(site, { run = wrangler, fetch: get = fetch, now = Date.now(), env, pause } = {}) {
  const lines = [], ask = askOf(site, run), day = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Europe/London' });
  try { const now2 = await zone(site, { run, fetch: get, env, pause }).routes(), { all: laid, some: partly } = laidOf(site, now2), settled = partly.includes('home') && wideAt(site, now2), all = stepsOf(site).filter((s) => laid.includes(s) || settled && s === 'home'), part = partly.filter((s) => !all.includes(s)); lines.push(all.length ? `This InFlite has: ${list(all.flatMap((s) => hostsOf(site, s)))}.` : 'Every address is still the older InFlite’s.', ...settled ? [routesOf(site, 'home').some((r) => r.part === 'holes' && now2.some((x) => same(x, r))) ? `${SETTLED} is only partly done. Finish it with ${SETTLED} --go, or put it back with ${SETTLED} --back.` : `The older InFlite’s last pages there have gone too. To have them back: ${wayBack(site, SETTLED)}`] : [], ...part.map((s) => `${s} is only partly laid. Finish it with --go, or take it off with --back.`)); const rest = stepsOf(site).filter((s) => !all.includes(s) && !part.includes(s)); if (all.length && rest.length) lines.push(`Still the older one’s: ${list(rest.flatMap((s) => hostsOf(site, s)))}.`);
    const odd = now2.filter((r) => stepsOf(site).some((s) => strange(site, s, [r]).length)); if (odd.length) lines.push(`There’s a route at one of these addresses that isn’t one of InFlite’s: ${list(odd.map((r) => `${r.pattern} (${r.script ?? 'no Worker'})`))}.`); } catch (e) { lines.push(`${e.message} So what’s laid isn’t known.`); }
  const moved = await ask('identity', "SELECT at FROM settings WHERE k = 'moved_at'"); if (moved?.[0]) lines.push(`${HOMES[site.name]} has been this InFlite’s since ${day(moved[0].at)}.`);
  const d = (await ask('live', 'SELECT count(*) AS n, coalesce(sum(found), 0) AS found, coalesce(sum(sent), 0) AS sent, coalesce(sum(kept), 0) AS kept, coalesce(sum(waiting), 0) AS waiting, count(CASE WHEN found <> sent + kept + waiting THEN 1 END) AS odd, max(at) AS at FROM left_devices'))?.[0];
  lines.push(!d ? 'Which devices have come across couldn’t be read.' : !d.n ? 'No device has come across yet.' : `${some(d.n, 'device')} came across, ${d.waiting ? `${some(d.waiting, 'thing')} still waiting to be sent` : 'nothing waiting'}${d.found ? ` (${d.found} found, ${d.sent} sent, ${d.kept} kept)` : ''}. The last was on ${day(d.at)}.`); if (d?.odd) lines.push(`On ${some(d.odd, 'device')}, what was sent, kept and waiting doesn’t come to what was found.`);
  const week = new Date(now - 7 * 86_400_000).toISOString().slice(0, 10), seen = await ask('doors', `SELECT host, sum(CASE WHEN what = 'opened' THEN n ELSE 0 END) AS opened, sum(CASE WHEN what = 'waiting' THEN n ELSE 0 END) AS waiting, sum(CASE WHEN what = 'older' THEN n ELSE 0 END) AS older FROM seen WHERE day >= '${week}' GROUP BY host ORDER BY host`);
  if (seen?.length) lines.push('', 'The old addresses, in the last week:', ...seen.map((s) => `  ${s.host}: opened ${s.opened === 1 ? 'once' : `${s.opened} times`}${s.waiting ? `, ${s.waiting} with something to send` : ''}${s.older ? `, and the older app ${s.older === 1 ? 'once' : `${s.older} times`}` : ''}`)); return lines.join('\n');
}

/** What was asked for, from the command line. Throws, in words, when it can't be told. */
export function asked(args) {
  const FLAGS = { '--go': 'go', '--back': 'back', '--look': 'look', '--all': 'all', '--returns-done': 'returns', '--mac-done': 'mac', '--no-backup': 'bare' }, o = {}, plain = []; for (let i = 0; i < args.length; i++) { const a = args[i]; if (Object.hasOwn(FLAGS, a)) o[FLAGS[a]] = true; else if (a === '--without') { if ('without' in o) throw new Error('--without is said once.'); const n = args[++i] ?? ''; if (!/^[1-9]\d?$/.test(n)) throw new Error('After --without, say how many people: a whole number from 1 to 99.'); o.without = Number(n); } else if (a.startsWith('-')) throw new Error(`${a} isn’t something this knows.`); else plain.push(a); }
  const [site, step, ...more] = plain; if (site !== 'live' && site !== 'next') throw new Error('Say which: live, or next for staging.'); if ([o.go, o.back, o.look].filter(Boolean).length > 1) throw new Error('Only one of --go, --back and --look at a time.');
  // (held to a count that's only made for these, it would stop nothing anywhere else)
  const may = Object.keys(OWNER_SAID).filter((s) => OWNER_SAID[s].without); if ('without' in o && (!may.includes(step) || o.back || o.look)) throw new Error(`--without is only for giving ${list(may, 'or')}, where the owner has said some may be left.`);
  if (o.bare && (!OWNER_SAID[step]?.backup || o.back || o.look)) throw new Error('--no-backup is only for giving home, where the owner has said it can go on without one.');
  if (o.look) { if (step) throw new Error('--look is for all of them at once.'); return { site, ...o }; } if (o.all && !o.back) throw new Error('--all is for --back.');
  const steps = [...stepsOf(site), SETTLED]; if (more.length || !steps.includes(step)) throw new Error(`Say which step: ${list(steps, 'or')}.`); return { site, step, ...o };
}
if (import.meta.main) {
  if (process.env.GITHUB_ACTIONS) for (const to of ['log', 'error']) { const as = console[to]; console[to] = (x) => as(forLog(String(x))); }
  let o, site; try { o = asked(process.argv.slice(2)); site = siteOf(o.site); } catch (e) { console.error(e.message); process.exit(2); }
  try { const ok = o.look ? (console.log(await looked(site)), true) : o.back ? await giveBack(site, o.step, o) : o.go ? await give(site, o.step, o) : (console.log(await plan(site, o.step, o)), true); if (!ok) process.exitCode = 1; } catch (e) { console.error(`${e.message}\n${o.go || o.back ? `It may be half done. The way back: ${wayBack(site, o.step)}` : ''}`); process.exitCode = 1; }
}
