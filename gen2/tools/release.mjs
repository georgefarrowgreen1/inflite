// Puts InFlite 2 on staging or live, in the right order, and puts it back if it doesn't answer.
//   node tools/release.mjs next               what it would do, and nothing else
//   node tools/release.mjs next --go          does it
//   node tools/release.mjs next --check       only whether the site answers
//   node tools/release.mjs next --back FILE   back to the versions noted in FILE, which every release writes first (.state/releases)
// Databases come first: a migration only ever adds, so the version that's running keeps working (tools/test/release.test.ts holds them to it).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { dirname, join, resolve } from 'node:path'; import { setTimeout as wait } from 'node:timers/promises';
import { jsonIn, notThere, SERVICES, siteOf, wrangler } from './cloud.mjs'; import { look, migrations } from './ready.mjs'; import { root } from './source.mjs';

export const stored = (site) => SERVICES.filter((s) => site.services[s].d1_databases?.length && migrations(s).length);
/** Each step, as [what it is, the service, what wrangler's asked]. */
export const steps = (site, note = 'By hand') => ({
  build: SERVICES.map((s) => [`Build ${s}, without sending it`, s, ['deploy', '--dry-run']]),
  add: stored(site).map((s) => [`Give ${s}’s database what’s new`, s, ['d1', 'migrations', 'apply', site.services[s].d1_databases[0].database_name, '--remote']]),
  send: SERVICES.map((s) => [`Send ${s}`, s, ['deploy', '--message', note]]),
});
const last = (r) => `${r.err}\n${r.out}`.trim().split('\n').filter(Boolean).slice(-12).join('\n');

/** Which version of each service is running now. One that isn't there yet has none. */
export async function running(site, run = wrangler) {
  const now = {}; for (const s of SERVICES) { const r = await run(site, s, ['deployments', 'status', '--json']); if (notThere(r)) { now[s] = null; continue; } const v = r.ok ? jsonIn(r.out)?.versions : null; if (!v?.length) throw new Error(`Couldn’t find out which version of ${s} is running, so there’d be nothing to go back to. Nothing was changed.\n${last(r)}`); now[s] = [...v].sort((a, b) => b.percentage - a.percentage)[0].version_id; }
  return now;
}
/** What's wrong with the site, or null. `version`: the build it should be sending. */
export async function wrong(site, { version = null, fetch: get = fetch } = {}) {
  const ask = (path, o) => get(site.origin + path, { redirect: 'manual', signal: AbortSignal.timeout(10_000), ...o }).catch(() => null);
  const page = await ask('/'); if (page?.status !== 200 || !/<script type="module"/.test(await page.text())) return `${site.origin} doesn’t send the app.`;
  const sw = await ask('/sw.js', { cache: 'no-store' }), is = sw?.ok ? /VERSION = "([0-9a-f]+)"/.exec(await sw.text())?.[1] : null; if (!is || version && is !== version) return is ? `${site.origin} is still sending an older build.` : `${site.origin} doesn’t send its service worker.`;
  // (this goes through the front door to identity and its database, and signs nobody in)
  const enter = await ask('/v2/signin/start', { method: 'POST', headers: { 'content-type': 'application/json', origin: site.origin }, body: '{"purpose":"signin"}' }); return enter?.status === 200 ? null : `Nobody can sign in at ${site.origin}: it answered ${enter?.status ?? 'nothing'}.`;
}
/** Asks until it's right, or for as long as a new release may take to reach everywhere. */
export async function settled(site, o = {}, { tries = 24, every = 5_000 } = {}) { for (let i = 1; ; i++) { const w = await wrong(site, o); if (!w || i >= tries) return w; await wait(every); } }
/** The build that's in services/web/public. */
export const built = (at = join(root, 'services/web/public/sw.js')) => /VERSION = "([0-9a-f]+)"/.exec(readFileSync(at, 'utf8'))?.[1] ?? null;

/** Back to these versions, the front door first. Says which couldn't be. */
export async function back(site, was, { run = wrangler, say = console.log, only = SERVICES } = {}) {
  const left = []; for (const s of [...SERVICES].reverse()) { if (!only.includes(s)) continue; if (!was[s]) { say(`${s} had no version before, so it’s left as it is.`); continue; } say(`Putting ${s} back.`); const r = await run(site, s, ['rollback', was[s], '--message', 'Going back', '--yes'], { show: true }); if (!r.ok) left.push(s); }
  return left;
}
/** A whole release. Returns whether it's out; if it isn't, what was running before is running again. */
export async function release(site, { run = wrangler, say = console.log, ready = look, check = settled, version = built, keep = () => {}, note } = {}) {
  const todo = steps(site, note), missing = (await ready(site)).filter((f) => f.kind === 'release'); if (missing.length) { say(`Not yet:\n${missing.map((f) => `  - ${f.what}${f.how ? `\n    ${f.how}` : ''}`).join('\n')}\nNothing was changed.`); return false; }
  const was = await running(site, run), worked = !await check(site, {}, { tries: 3 }); keep(was);
  // (all of them are built before anything's touched, so one that can't be stops it here)
  for (const [what, s, args] of todo.build) { say(what); const r = await run(site, s, args); if (!r.ok) { say(`${last(r)}\nNothing was changed.`); return false; } }
  for (const [what, s, args] of todo.add) { say(what); const r = await run(site, s, args, { show: true }); if (!r.ok) { say(`That didn’t work, so nothing was sent. What the databases were already given stays: the version that’s running works with it.`); return false; } }
  const sent = [], undo = async (why) => {
    // (setting a secret makes an empty Worker, so having a version before doesn't mean there was a site)
    say(why); if (!worked) { say('The site didn’t answer before this either, so there’s nothing to go back to. Put it right and release again.'); return false; }
    const left = await back(site, was, { run, say, only: sent }); say(left.length ? `Couldn’t put back ${left.join(', ')}. Do it by hand in each one’s folder: npx wrangler rollback` : 'What was running before is running again.'); return false;
  };
  // (one that fails may still have changed something, so it's put back too)
  for (const [what, s, args] of todo.send) { say(what); sent.push(s); const r = await run(site, s, args, { show: true }); if (!r.ok) return undo(`${s} couldn’t be sent.`); }
  say(worked ? 'Checking that the site answers' : 'Checking that the site answers. The first time, its address and certificate can take ten minutes'); const w = await check(site, { version: version() }, worked ? {} : { tries: 120 }); if (w) return undo(w);
  say(`InFlite 2 is out on ${site.called}: ${site.origin}`); return true;
}
if (import.meta.main) {
  const [name, ...rest] = process.argv.slice(2), after = (flag) => rest[rest.indexOf(flag) + 1]; let site; try { site = siteOf(name); } catch (e) { console.error(e.message); process.exit(2); }
  const fail = (e) => { console.error(e.message ?? e); process.exitCode = 1; };
  if (rest.includes('--go')) {
    const file = join(root, '.state/releases', `${name}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`), keep = (was) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, `${JSON.stringify(was, null, 2)}\n`); console.log(`To go back to what’s running now: node tools/release.mjs ${name} --back ${file}`); };
    await release(site, { keep, note: rest.includes('--note') ? after('--note') : undefined }).then((ok) => { if (!ok) process.exitCode = 1; }, fail);
  } else if (rest.includes('--back')) {
    const file = after('--back'); if (!file) fail('Say which file: --back FILE'); else await (async () => { const left = await back(site, JSON.parse(readFileSync(resolve(file), 'utf8'))); if (left.length) throw new Error(`Couldn’t put back ${left.join(', ')}.`); const w = await settled(site); if (w) throw new Error(w); console.log(`${site.origin} answers.`); })().catch(fail);
  } else if (rest.includes('--check')) { const w = await wrong(site); console.log(w ?? `${site.origin} answers.`); process.exitCode = w ? 1 : 0; }
  else { const t = steps(site); console.log(`For ${site.called}, in this order:\n${[...t.build, ...t.add, ...t.send].map(([w, s, a], i) => `${i + 1}. ${w}\n   services/${s}: npx wrangler ${a.map((x) => /\s/.test(x) ? `"${x}"` : x).join(' ')} --env ${site.env || '""'}`).join('\n')}\n${t.build.length + t.add.length + t.send.length + 1}. Check that ${site.origin} answers, and go back if it doesn’t\n\nAdd --go to do it.`); }
}
