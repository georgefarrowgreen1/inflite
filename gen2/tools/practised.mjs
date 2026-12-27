// That giving inflite.ai was practised on staging, and with what. It's kept in staging's own database, so that it's the same whichever computer asks: a
// build's machine goes once it's done, and what was noted on it with it. tools/switch.mjs writes that it was given and held, tools/practice.mjs that it was
// all seen, and tools/across.mjs reads it before the live address is given. Nothing here writes to the live site's, whatever it's asked.
// What was practised has to be what's out: so each release says, in each Worker's own message, which commit it was sent from and what its services were made of.
import { execFileSync } from 'node:child_process'; import { createHash } from 'node:crypto';
import { jsonIn, SERVICES } from './cloud.mjs'; import { root } from './source.mjs';

/** What an ordinary release sends is made of. (Not the status page, which goes out alone; nor what's built in from the older InFlite, whose files are its own.) */
const OF = [...SERVICES.map((s) => `services/${s}`), 'app', 'packages', 'package.json', 'package-lock.json', 'tools/build.mjs', 'tools/styles.mjs', 'tools/astra.mjs', 'tools/gen1-frame'];
/** The commit this is, and a mark of what's in it that's sent: the same in two commits when their services are, whatever else changed. Git has a name for what's in each file, which a clone of one commit has too.
 *  Null when it can't be told, or when something that would be sent isn't committed. */
export function here(at = root) {
  const git = (...a) => execFileSync('git', a, { cwd: at, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
  try { if (git('status', '--porcelain', '--', ...OF).trim()) return null; const all = git('ls-tree', '-r', 'HEAD', '--', ...OF).split('\n').filter((l) => l && !/\t(?:.*\/)?test\//.test(l)); return all.length ? { commit: git('rev-parse', 'HEAD').trim(), mark: createHash('sha256').update(all.join('\n')).digest('hex').slice(0, 16) } : null; } catch { return null; }
}
const FROM = /^From ([0-9a-f]{40}) \(([0-9a-f]{16})\)/;
/** What each Worker is sent with. It comes first, as Cloudflare may cut a long one. */
export const noteOf = (why, from) => from ? `From ${from.commit} (${from.mark}). ${why}` : why;
/** What's out on a site: { version, commit, mark }, as Cloudflare has it of every service. Null when that can't be read, or they don't all say the same. One made by setting a secret says nothing, and the rest speak for it. */
export async function sentAs(site, run) {
  const of = async (s) => {
    const said = async (args) => { const r = await run(site, s, [...args, '--json']); return r.ok ? jsonIn(r.out) : null; }, all = await said(['deployments', 'list']); if (!Array.isArray(all) || !all.length) return [null];
    const last = [...all].sort((a, b) => Date.parse(b.created_on) - Date.parse(a.created_on))[0], each = []; for (const v of last.versions ?? []) if (v.percentage !== 0) { const a = (await said(['versions', 'view', v.version_id]))?.annotations, m = FROM.exec(a?.['workers/message'] ?? ''); if (m && a['workers/tag']) each.push({ version: a['workers/tag'], commit: m[1], mark: m[2] }); else if (a?.['workers/triggered_by'] !== 'secret') each.push(null); }
    return each;
  }, all = (await Promise.all(SERVICES.map(of))).flat(); return all.length && all.every((x) => x && JSON.stringify(x) === JSON.stringify(all[0])) ? all[0] : null;
}

const KEY = "k = 'practised'", text = (x) => typeof x === 'string' && /^[\w.-]+$/.test(x);
/** Staging's own database, and never another, whatever a site says it is. */
const db = (site) => { const name = site.services.identity.d1_databases[0].database_name; if (site.name !== 'next' || site.env !== 'next' || !name.includes('-next-')) throw new Error('The practice is only ever staging’s.'); return name; };
const asks = async (site, run, sql) => { const r = await run(site, 'identity', ['d1', 'execute', db(site), '--remote', '--json', '--command', sql]); return r.ok ? jsonIn(r.out)?.[0]?.results ?? null : null; };
/** Something noted, if it's whole: { version, commit, mark, held, done? }. */
export const whole = (x) => x && ['version', 'commit', 'mark'].every((k) => text(x[k])) && Number.isFinite(x.held) && (x.done === undefined || Number.isFinite(x.done)) ? x : undefined;
/** What staging says of it: null when there's nothing, undefined when it can't be read. */
export async function readOf(site, run) { const r = await asks(site, run, `SELECT v, at FROM settings WHERE ${KEY}`); if (!r) return undefined; if (!r.length) return null; try { return whole(JSON.parse(r[0].v)); } catch { return undefined; } }
/** Writes it, and reads it again, so that it's never only thought to be there. Whether it is. */
async function put(site, x, { run, wait }) {
  db(site); for (let i = 0; i < 3; i++) { if (i) await wait(2_000); await asks(site, run, x ? `INSERT INTO settings (k, v, at) VALUES ('practised', '${JSON.stringify(x)}', ${x.held}) ON CONFLICT (k) DO UPDATE SET v = excluded.v, at = excluded.at` : `DELETE FROM settings WHERE ${KEY}`); const is = await readOf(site, run); if (x ? JSON.stringify(is) === JSON.stringify(x) : is === null) return true; } return false;
}
/** It was given there, and held: by which release, and when. */
export const held = async (site, { version, commit, mark }, at, how) => put(site, { version, commit, mark, held: at }, how);
/** …and it's all been seen. */
export const finished = async (site, was, at, how) => put(site, { ...was, done: at }, how);
/** It was given back, or is being given again, so what was noted before says nothing any more. */
export const forget = async (site, how) => put(site, null, how);

const DAY = 86_400_000, /** How long it's good for. */ GOOD = 14 * DAY;
/** How long ago, if it's lately enough. Clocks differ a little, and one that's still to come isn't known. */
export const lately = (at, now) => now - at < GOOD && now - at > -5 * 60_000;
const short = (x) => `InFlite ${x.version} as it was at ${x.commit.slice(0, 7)}`, ago = (ms) => ms < DAY ? 'today' : ms < 2 * DAY ? 'yesterday' : `${Math.floor(ms / DAY)} days ago`;
/** Whether it lets the live address be given, as { ok, what, how }: practised less than a fortnight ago, to the end, by what's out there (`out`, as `sentAs` has it).
 *  That's by the mark, and not by which commit came first: a build has only the one commit, so couldn't say, and what matters is that what's out is what was tried. A change to a tool or to what's written doesn't undo a practice; one to a service, or another number, does. */
export function judged(was, out, now) {
  const how = 'node tools/practice.mjs home --env next lists what to do. It has to be less than a fortnight old, and by the release that’s out.', no = (what, then = how) => ({ ok: false, what, how: then });
  if (was === undefined) return no('Whether the switch was practised on staging couldn’t be read.', 'Try again. If it goes on, practise it again: node tools/practice.mjs home --env next'); if (!was) return no('The switch hasn’t been practised on staging.');
  if (now - was.held <= -5 * 60_000) return no('When the switch was practised on staging couldn’t be read.'); if (!lately(was.held, now)) return no(`It was last practised on staging ${ago(now - was.held)}.`); if (!was.done) return no('The switch went forward on staging, and the practice of it wasn’t finished.');
  if (!out) return no('What the release that’s out was sent from couldn’t be read, so whether it’s the one that was practised isn’t known.', 'Try again. If it goes on, release it again with everything committed (docs/going-live.md).');
  if (out.version !== was.version || out.mark !== was.mark) return no(`What was practised on staging is ${short(was)}, and what’s out is ${short(out)}. Their services aren’t the same.`);
  return { ok: true, what: out.commit === was.commit ? `This very release was practised on staging ${ago(now - was.held)}.` : `It was practised on staging ${ago(now - was.held)}, with ${short(was)}: the services that are out are the same.` };
}
