// What has to be so before one of the first InFlite's addresses is given to this one, and what's still only in the first InFlite.
// It only reads, and only numbers: no name, address or word of anyone's passes through here. tools/ready.mjs shows it and
// tools/switch.mjs stops for it. What can't be read counts as not being so, since somebody could be cut off by a guess.
import { existsSync, readFileSync } from 'node:fs'; import { join } from 'node:path';
import { jsonIn, siteOf, wrangler } from './cloud.mjs'; import { BY_ITSELF, HOMES, routesOf } from './doors.mjs'; import { judged, readOf, sentAs } from './practised.mjs'; import { jsonc, root } from './source.mjs'; import { atLeast, knowsOf, losesAt, ownOf } from './zone.mjs';

const MIN = 60_000, DAY = 86_400_000, WEEK = 7 * DAY, some = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`, ago = (ms) => ms < DAY ? 'today' : ms < 2 * DAY ? 'yesterday' : `${Math.floor(ms / DAY)} days ago`, lasting = (ms) => ms < DAY ? 'less than a day' : some(Math.floor(ms / DAY), 'day');
export const STATE = join(root, '.state'), /** Under this, beside the parts: how many people have any of them there (services/web/src/older.ts) */ ANYONE = 'anyone';
/** What the first InFlite calls each part that has an address of its own (packages/contract/src/older.ts), and what this one's moves call it. */
const PART = { money: 'markets', weather: 'weather', mail: 'mail', chat: 'chat', fitness: 'fitness', astra: 'astra' };
/** Nobody's held up for these: they come by themselves but may be taken back, to an address that isn't given with this one (docs/moving-across.md). */
const STAYS = new Set(['astra']);
/** Which area of `MOVES` brings each part of what somebody has there (services/live/src/moves). */
export const AREA = { people: 'diary', calendar: 'diary', notes: 'diary', reminders: 'diary', rules: 'diary', weather: 'weather', files: 'files', photo: 'photo', markets: 'money', fitness: 'fitness', routes: 'fitness', astra: 'astra', chat: 'chat', mail: 'mail' };
/** What `MOVES` says of an area that everybody has to move as they sign in, and can't put off. */
const MUST = 'must';
/** Whom people sign in to from here, by the setting that says it's set up, and what each calls it in a return address. Strava is told a whole site, and only one. */
const GIVERS = { GOOGLE_ID: ['Google', 'google'], MICROSOFT_ID: ['Microsoft', 'microsoft'], STRAVA_ID: ['Strava', null], WAHOO_ID: ['Wahoo', 'wahoo'] };
const listed = (all) => all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`, dayOf = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Europe/London' });
const kept = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };

/** One question of a database: its rows, or null when it couldn't be asked. `none`: what it is when there's no such table, [] unless that would pass for nobody. */
export const askOf = (site, run) => async (service, sql, db = site.services[service]?.d1_databases[0].database_name, none = []) => {
  const r = await run(site, service, ['d1', 'execute', db, '--remote', '--json', '--command', sql]); return r.ok ? jsonIn(r.out)?.[0]?.results ?? null : /no such table/i.test(r.out + r.err) ? none : null;
};
/** The first InFlite's own accounts: ids alone. Those made there for someone who joined here aren't among them. */
export const THEIRS = "SELECT id FROM pg_users WHERE delete_at IS NULL AND email NOT LIKE '%@gen2.invalid'";
/** Whoever has something of their own in its Weather: places and settings, or a device it tells. */
const OWN_WEATHER = 'SELECT user_id AS id FROM wx_accts UNION SELECT user_id FROM wx_devs WHERE user_id IS NOT NULL', /** Whose has moved, in core's own words (services/core/src/older-left.ts). */ MOVED_WEATHER = "SELECT account AS id FROM crossings WHERE area = 'weather' AND state = 'on'", /** The devices it tells with nobody signed in, who can't be asked for by account. */ NOBODYS = 'SELECT count(*) AS n FROM wx_devs WHERE user_id IS NULL';
/** Those found there who aren't here. waits: still to be brought. went: they were here and chose to go, so aren't to be brought back, and whether their account there goes on is theirs to say. */
const FOUND = "SELECT f.gen1, f.done IS NULL AS waits, f.done IS NOT NULL AND f.why = 'left' AS went FROM found f WHERE NOT EXISTS (SELECT 1 FROM accounts a WHERE a.gen1 = f.gen1)";
/** Whose passkeys work at a site. */
export const rpOf = (site) => site.services.identity.vars.RP_ID;
/** The release a site says it is, asked of its health and then of its contract; or null. */
export async function versionAt(at, get = fetch) {
  for (const [path, of] of [['/v2/health', (b) => b.version], ['/v2/openapi.json', (b) => b.info?.version]]) try { const r = await get(at + path, { redirect: 'manual', signal: AbortSignal.timeout(10_000) }), v = r.ok ? of(await r.json()) : null; if (typeof v === 'string') return v; } catch { /* the next, then */ }
  return null;
}
/** How the status page is asked whether it takes an address for one of its own: a browser's ask to be told, with nothing in it, so that nobody's ever added. One it doesn't know is refused before that's looked at (services/status/src/routes.ts), and the owner's sign-in goes by the same list. */
export const telling = (origin) => ({ method: 'PUT', headers: { 'content-type': 'application/json', origin }, body: '{}' });
/** Whether that's the answer of one that does: "that's not right", or "that's a lot of times". */
export const tells = (status) => [400, 422, 429].includes(status);
/** What the release that's out calls itself for people, and since when: { is, since }, as Cloudflare has web's releases. That's its HOME, which it goes by for as long as that's its own. `since` is no earlier than `enough` has to be, and null for what couldn't be read. A copy of the code can say one thing and what's out another. */
export async function calls(site, run, enough = 0) {
  const said = async (args) => { const r = await run(site, 'web', [...args, '--json']); return r.ok ? jsonIn(r.out) : null; }, all = await said(['deployments', 'list']), had = new Map(); if (!Array.isArray(all) || !all.length) return { is: null, since: null };
  const of = async (id) => { if (!had.has(id)) { const b = (await said(['versions', 'view', id]))?.resources?.bindings, text = (name) => b?.find((x) => x.name === name)?.text; had.set(id, text('HOME') ?? text('ORIGIN') ?? null); } return had.get(id); };
  let is = null, since = null; for (const d of [...all].sort((a, b) => Date.parse(b.created_on) - Date.parse(a.created_on))) {
    const each = []; for (const v of d.versions ?? []) if (v.percentage !== 0) each.push(await of(v.version_id)); const one = each.length && each.every((x) => x && x === each[0]) ? each[0] : null;
    if (!one || is && one !== is) break; is = one; since = Date.parse(d.created_on) || null; if (!since || since <= enough) break;
  }
  return { is, since };
}
/** What a service that's out was given: { vars, joins }, its settings and whom it's joined to by name, as Cloudflare has them. A copy of the code can say one thing and what's out another. Null when it can't be read, or while two that differ are out at once. */
export async function givenTo(site, run, service) {
  const said = async (args) => { const r = await run(site, service, [...args, '--json']); return r.ok ? jsonIn(r.out) : null; }, all = await said(['deployments', 'list']); if (!Array.isArray(all) || !all.length) return null;
  const last = [...all].sort((a, b) => Date.parse(b.created_on) - Date.parse(a.created_on))[0], each = []; for (const v of last.versions ?? []) if (v.percentage !== 0) { const b = (await said(['versions', 'view', v.version_id]))?.resources?.bindings; if (!Array.isArray(b)) return null; each.push({ vars: Object.fromEntries(b.filter((x) => x.type === 'plain_text').map((x) => [x.name, x.text]).sort()), joins: b.filter((x) => x.type === 'service').map((x) => x.name).sort() }); }
  return each.length && each.every((x) => JSON.stringify(x) === JSON.stringify(each[0])) ? each[0] : null;
}
/** Where the status page keeps what's broken, once there is one. */
function statusOf(site, at = join(root, 'services/status/wrangler.jsonc')) { if (!existsSync(at)) return null; const all = jsonc(readFileSync(at, 'utf8')); return (site.env ? all.env[site.env] : all).d1_databases[0].database_name; }

/** What the owner has let by, by a step, each until when. week: it needn't have been here for a week. without: some may be left with it only in the older one. backup: there needn't be one of the older InFlite. fortnight: the status page needn't have run for one. early: inflite.ai needn't have been here for a fortnight, nor this InFlite have called itself that for a week.
 *  Each is a word of its own, and neither stands for the other. It's written here only once they've said it, knowing what it does. How many people that is never is, as anybody
 *  can read this: it's typed on the day (--without N), and what's counted is held to it.
 *  home, said on 24 December 2026: everyone who signs in there has to move, so not everyone need have beforehand; and there needn't be a backup. When each of those ends wasn't said, so it's no later than it need be.
 *  status, said on 24 December 2026: now, and not once it has run for a fortnight, which it will have when this ends.
 *  money, mail, chat and fitness, said on 31 December 2026, when they chose to close the older InFlite without the waits: now, and not a week after the last of it was moved, or 35 days for Chat. Chat and Fitness needn't wait for inflite.ai's fortnight either. Nobody's things may be only there all the same. When it ends wasn't said, so it's a week. */
export const OWNER_SAID = { weather: { week: Date.parse('2026-12-31T09:25:00Z'), without: Date.parse('2026-12-31T09:25:00Z') }, home: { without: Date.parse('2027-01-31T23:59:00Z'), backup: Date.parse('2027-01-31T23:59:00Z') }, status: { fortnight: Date.parse('2027-01-06T23:59:00Z') },
  money: { week: Date.parse('2027-01-07T23:59:00Z') }, mail: { week: Date.parse('2027-01-07T23:59:00Z') }, chat: { week: Date.parse('2027-01-07T23:59:00Z'), early: Date.parse('2027-01-07T23:59:00Z') }, fitness: { week: Date.parse('2027-01-07T23:59:00Z'), early: Date.parse('2027-01-07T23:59:00Z') } };
/** Everything that has to be so before a step, as { kind: 'switch' | 'note' | 'done', what, how? }. 'switch' stops it, and 'note' only informs.
 *  `returns`: the owner has said the return addresses are changed. `mac`: that Astra for Mac signs in here. `without`: how many people they've said may be left with it only there. `bare`: that it goes on without a backup. `state`: where the backup is noted, and the practice too, though that's staging's to say. */
export async function before(site, step, { run = wrangler, fetch: get = fetch, now = Date.now(), state = STATE, returns = false, mac = false, without = 0, bare = false, status = statusOf(site), said: word = OWNER_SAID } = {}) {
  const found = [], say = (ok, what, how) => { found.push(ok ? { kind: 'done', what } : { kind: 'switch', what, how }); }, ask = askOf(site, run), live = site.name === 'live', { PARTS, stillThere } = await import('../packages/contract/src/older.ts');
  if (step !== 'settle') routesOf(site, step);
  const moved = async () => { const r = await ask('identity', "SELECT at FROM settings WHERE k = 'moved_at'"); return r && (r[0]?.at ?? 0); };
  /** (`may`: how many the owner has said may be left) Whether nobody still has these parts only there, by what the front door last found (services/web/src/older.ts). A minute's answer, never an old one. */
  const parts = async (names, may = 0, except) => {
    const rows = await ask('live', 'SELECT part, n, say, at FROM older_seen'); if (!rows) return say(false, 'What’s still only in the older InFlite couldn’t be read.', 'Try again. If it goes on, npm run ready says what’s wrong.');
    const had = new Map(rows.filter((r) => now - r.at <= 15 * MIN && r.at - now <= MIN).map((r) => [r.part, r])), silent = names.filter((p) => !had.has(p)), left = names.map((p) => had.get(p)).filter((r) => r && r.n > 0);
    // (nobody's told of a part by its id: its name is the contract's)
    if (silent.length) say(false, `Whether anyone’s ${silent.length === names.length && names.length > 1 ? 'things are' : `${silent.map((p) => stillThere([], []).find((x) => x.part === p)?.say.split(':')[0] ?? p).join(', ')} is`} still only in the older InFlite isn’t known: nothing has said so in the last quarter of an hour.`, 'It’s looked at every ten minutes. Wait for the next, and try again.');
    if (except && left.length && !silent.length) return except(left, had.get(ANYONE)?.n ?? null);
    const n = left.reduce((sum, r) => sum + r.n, 0), ok = n > 0 && n <= may; for (const r of left) say(ok, `${r.say}${ok ? ' The owner has said to go on all the same.' : ''}`, `Settings, People, on the owner’s page says whose, and can move them.${may ? ` That’s more than the ${may} they said may be left.` : ''}`); if (!silent.length && !left.length) say(true, names.length > 1 ? 'Everyone’s things are here.' : 'Everyone’s is here.');
  };
  /** inflite.ai, while somebody has things only there. It goes on for no more people than the owner has said, and only where nobody's cut off from them by it: what's out makes each of them move as they sign in, and can go on reading the older one from behind the new address for as long as anybody's left. */
  const leaving = async (all, people) => {
    const left = all.filter((r) => !STAYS.has(r.part)); for (const r of all) if (STAYS.has(r.part)) found.push({ kind: 'note', what: `${r.say} It moves by itself as each of them opens InFlite, unless they’ve taken it back, so it isn’t waited for. The older one has to go on running for it.` });
    if (!left.length) return say(true, 'Everyone’s other things are here.');
    const until = word.home?.without ?? 0, called = (r) => stillThere([], []).find((x) => x.part === r.part)?.say.split(':')[0] ?? r.part, names = left.map(called).join(', '), how = now >= until ? until ? ` The owner’s word that some may be left ended on ${dayOf(until)}.` : '' : people === null ? ' How many people that is isn’t known: the release that’s out is from before it was said.' : !without ? ` Or go on, as each of them moves when they sign in: the owner has said they may be left. Add --without ${people}, which is how many people that is now.` : people > without ? ` That’s ${some(people, 'person', 'people')}, more than the ${without} they said may be left.` : null;
    if (how !== null) for (const r of left) say(false, r.say, `Settings, People, on the owner’s page says whose, and can move them.${how}`);
    const live = await givenTo(site, run, 'live'), moves = new Map((live?.vars.MOVES ?? '').split(',').map((x) => x.trim().split(':')).reverse()), not = left.filter((r) => moves.get(AREA[r.part]) !== MUST).map(called);
    // (said when it's only looked at too, with no number yet: it's not to be found out first on the day)
    if (!live) { if (how === null) say(false, 'Whether what’s out makes everyone move couldn’t be read.', 'This sign-in to Cloudflare has to be able to read the releases of live. Then try again.'); } else if (not.length) say(false, `What’s out doesn’t make everyone move their ${listed(not)} as they sign in, so theirs would be left behind.`, `Release live with ${[...new Set(left.map((r) => AREA[r.part]))].filter((a) => moves.get(a) !== MUST).map((a) => `${a}:${MUST}`).join(', ')} in its MOVES. Or move them first: Settings, People, on the owner’s page.`);
    if (how !== null) return;
    const ways = Object.entries(site.services).flatMap(([s, c]) => (c.services ?? []).filter((x) => /^GEN1/.test(x.binding)).map((x) => [s, x.binding])), off = [], blind = []; for (const [s, name] of ways) { const g = s === 'live' ? live : await givenTo(site, run, s); if (!g) blind.push(s); else if (!g.joins.includes(name)) off.push(s); }
    if (off.length) say(false, `The ${listed(off)} that’s out has no way to the older InFlite, so nobody’s things could be read from there.`, 'Release it with its GEN1 bindings.'); else if (!ways.length || blind.length) say(false, 'Whether what’s out can read the older InFlite couldn’t be seen.', 'This sign-in to Cloudflare has to be able to read the releases of each service. Then try again.');
    const first = await ask('identity', "SELECT v FROM settings WHERE k = 'first'"); if (!first) say(false, 'Whether the older InFlite is still used couldn’t be read.', 'Try again.'); else if (first[0]?.v === 'shut') say(false, 'InFlite has stopped using the older InFlite, so nobody’s things could be read from there.', '“Use it again”, on the owner’s page.');
    // (asked from outside, with no key: refused is there, and not found isn't)
    if (site.name === 'live') { let r = null; try { r = await get('https://account.inflite.ai/api/account/gen2/adopt', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', redirect: 'manual', signal: AbortSignal.timeout(10_000) }); r.body?.cancel().catch(() => {}); } catch { /* said below */ } if (r?.status !== 401) say(false, 'The older InFlite doesn’t answer InFlite 2, so nobody could bring their things from there.', 'npm run ready -- live says what’s wrong with it.'); }
    found.push({ kind: 'note', what: `${some(people, 'person has', 'people have')} things only in the older InFlite (${names}). Each of them moves as they sign in. The owner has said to go on all the same. The older one has to go on running until nobody’s left.` });
  };
  /** A backup of the older InFlite, less than a week old. (`may`: the owner has said it can go on without) */
  const backup = (may = false) => {
    const b = kept(join(state, 'backup.json')), ok = !!b?.hash && !!b.proved && now - b.at < WEEK, what = !b ? 'There’s no backup of the older InFlite noted here.' : !b.hash || !b.proved ? 'The last backup wasn’t finished.' : now - b.at < WEEK ? `The older InFlite was backed up ${ago(now - b.at)}.` : `The last backup is from ${ago(now - b.at)}.`, until = word[step]?.backup ?? 0;
    if (!ok && may && now < until && bare) return found.push({ kind: 'note', what: `There’s no backup of the older InFlite less than a week old. The owner has said to go on without one. So the older InFlite, running behind the address, is the only other copy of everyone’s things: nothing of it may be closed or emptied until there’s a backup.` });
    say(ok, what, `node tools/backup.mjs live --to FOLDER, on this machine. It has to be less than a week old.${!ok && may && now < until ? ' Or, as the owner has said it can go on without one, add --no-backup.' : ''}`);
  };
  /** Where people come back to from whoever they sign in to for a connection. There's nothing to change where none of those is set up, which its settings say by name. */
  const returning = async () => {
    const r = await run(site, 'live', ['secret', 'list', '--format', 'json']), all = r.ok ? jsonIn(r.out) : null, names = Array.isArray(all) && all.length && all.every((x) => typeof x?.name === 'string') ? all.map((x) => x.name) : null, set = Object.entries(GIVERS).filter(([k]) => !names || names.includes(k) || site.services.live.vars?.[k]).map(([, x]) => x), adds = set.filter(([, id]) => id), whole = set.find(([, id]) => !id);
    if (!set.length) return say(true, 'InFlite isn’t set up at Google, Microsoft, Strava or Wahoo, so there’s no return address to change.');
    say(returns, returns ? 'The return addresses have been changed.' : 'Nobody has said that the return addresses are changed.', `${[adds.length && `At ${listed(adds.map(([n]) => n))}, add https://${HOMES.live}/v2/connections/${adds.length > 1 ? `{${adds.map(([, id]) => id).join(',')}}` : adds[0][1]}/back beside the ${adds.length > 1 ? 'ones' : 'one'} there.`, whole && `Set ${whole[0]}’s callback domain to ${HOMES.live}.`].filter(Boolean).join(' ')} Then add --returns-done.`);
  };
  const everyone = async () => {
    const away = await ask('identity', FOUND), wait = away?.filter((x) => x.waits), n = wait?.length; if (!away) say(false, 'Whether everyone has been brought here couldn’t be read.', 'Try again.'); else if (n > 0) say(false, `${some(n, 'person', 'people')} in the older InFlite ${n === 1 ? 'hasn’t' : 'haven’t'} been brought here.`, 'Bring everyone on the owner’s page, and move their things.');
    if (live) {
      const theirs = await ask('web', THEIRS, 'bio-db'), ours = await ask('identity', 'SELECT gen1 FROM accounts WHERE gen1 IS NOT NULL'); if (!theirs?.length || !ours || !away) return say(false, 'Who’s in the older InFlite couldn’t be read, so somebody could be missed.', 'This sign-in to Cloudflare has to be able to read bio-db.');
      const have = new Set(ours.map((x) => x.gen1)), known = new Set(away.filter((x) => x.waits || x.went).map((x) => x.gen1)), off = theirs.filter((x) => away.some((a) => a.went && a.gen1 === x.id)).length, none = theirs.filter((x) => !have.has(x.id) && !known.has(x.id)).length; if (none) say(false, `${some(none, 'account')} in the older InFlite ${none === 1 ? 'has' : 'have'} nobody here, and ${none === 1 ? 'was' : 'were'} never looked for.`, 'node tools/older/accounts.mjs live looks for who’s there again. Then bring them.'); else if (!n) say(true, off ? `Everyone in the older InFlite is here, but ${some(off, 'person', 'people')} who left.` : `All ${theirs.length} accounts in the older InFlite are here.`);
    } else if (away && !n) {
      // (staging's stand-in can't be asked who's in it from here, so what counts is when it was last looked at)
      const at = (await ask('identity', "SELECT at FROM settings WHERE k = 'found_at'"))?.[0]?.at; say(at > now - DAY, at > now - DAY ? 'Everyone the stand-in has is here.' : 'Nobody has looked today who’s in the stand-in for the older InFlite.', 'node tools/older/accounts.mjs next looks for who’s there. Then bring them.');
    }
  };
  /** Who's left with their weather only in the older one: everybody who has any there, less those whose account here has moved it. It's judged here alone, against the owner's one number, whether or not they're here: `parts` knows only of those who are, and not whether they had any. (Ids alone, and only counted. Whoever has left here, or is being removed, has it there too) */
  const onlyThere = async () => {
    const [theirs, ours, on] = [await ask('web', OWN_WEATHER, 'bio-db', null), await ask('identity', 'SELECT id, gen1 FROM accounts WHERE gen1 IS NOT NULL AND gone IS NULL', undefined, null), await ask('core', MOVED_WEATHER, undefined, null)]; if (!theirs || !ours || !on) return say(false, 'Who has their weather only in the older InFlite couldn’t be read.', 'This sign-in to Cloudflare has to be able to read bio-db, and InFlite’s own databases. Then try again.');
    const moved = new Set(on.map((x) => x.id)), here = new Map(ours.map((x) => [x.gen1, x.id])), left = theirs.filter((x) => !moved.has(here.get(x.id))), n = left.length, h = left.filter((x) => here.has(x.id)).length, until = word[step]?.without ?? 0;
    if (!n) return say(true, 'Nobody has their weather only in the older InFlite.');
    const what = `${some(n, 'person has', 'people have')} places or notices only in the older Weather, and ${n === 1 ? h ? 'an account here' : 'no account here' : `${h || 'none'} of them ${h > 1 ? 'have' : 'has'} an account here`}.`; if (now < until && n <= without) return found.push({ kind: 'note', what: `${what} The owner has said to go on all the same.` });
    say(false, what, `${h ? 'For whoever’s here, Settings, People, on the owner’s page can move them. ' : ''}${n > h ? 'Anyone without one has to be brought here first, with their places. ' : ''}Or it’s the owner’s to say, knowing how many. ${now < until ? without ? `That’s more than the ${without} they said.` : 'They’ve said they may be left: add --without N, with how many.' : until ? `Their word on that ended on ${new Date(until).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Europe/London' })}.` : ''}`.trim());
  };
  const signedOut = async () => {
    const n = (await ask('web', NOBODYS, 'bio-db'))?.[0]?.n; if (n !== 0) found.push({ kind: 'note', what: n ? `The older Weather also tells ${some(n, 'device')} with nobody signed in. ${n === 1 ? 'It’s' : 'They’re'} not in that count, which is of accounts. ${n === 1 ? 'It goes' : 'They go'} on being told until somebody presses “Turn them off” there.` : 'How many devices the older Weather tells with nobody signed in couldn’t be read. They’re not in that count, which is of accounts.' });
  };
  const quiet = async () => {
    const [mid, open, down] = [await ask('live', "SELECT account, count(*) AS n FROM moves WHERE state IN ('moving', 'returning') GROUP BY account"), await ask('live', "SELECT count(*) AS n FROM troubles WHERE state = 'open'"), status ? await ask('status', 'SELECT count(*) AS n FROM incidents WHERE ended IS NULL AND real = 1', status) : [{ n: 0 }]];
    // (what somebody who's gone from here had begun would never be over. Ids alone, and only counted; and while who's here can't be read, it's all waited for)
    const ids = mid?.length ? new Set((await ask('identity', 'SELECT id FROM accounts'))?.map((x) => x.id)) : null, sum = (all) => all.reduce((a, r) => a + r.n, 0), on = mid && (ids?.size ? sum(mid.filter((r) => ids.has(r.account))) : sum(mid)), gone = mid ? sum(mid) - on : 0;
    if (gone) found.push({ kind: 'note', what: `${some(gone, 'thing')} of somebody who’s gone ${gone === 1 ? 'was' : 'were'} left half moved. ${gone === 1 ? 'It isn’t' : 'They aren’t'} waited for.` });
    say(on === 0, mid ? on ? `${some(on, 'thing is', 'things are')} being moved, or going back, just now.` : 'Nothing’s in the middle of being moved.' : 'Whether anything’s being moved just now couldn’t be read.', 'Wait until it’s done. The owner’s page says how it’s going.');
    const n = (open?.[0]?.n ?? 0) + (down?.[0]?.n ?? 0); say(open?.length && down?.length && !n, open?.length && down?.length ? n ? 'Something’s wrong with InFlite just now.' : 'Nothing’s known to be wrong with InFlite.' : 'Whether anything’s wrong with InFlite just now couldn’t be read.', 'The owner’s page, or the status page, says what. Put it right first.');
  };

  /** Whether what's out answers at this step's address, as itself. */
  const released = async () => {
    const h = step === 'home' ? HOMES[site.name] : new URL(`https://${routesOf(site, step)[0].pattern}`).host, vars = site.services.web.vars, has = (k) => (vars[k] ?? '').split(',').map((x) => x.trim()), least = knowsOf(step), v = await versionAt(site.origin, get), ok = atLeast(v, least) && has('ALSO').concat(site.origin).includes(`https://${h}`) && (step === 'home' || has('ALONE').includes(`https://${h}=${BY_ITSELF[step]}`));
    say(ok, !v ? `${site.origin} didn’t say which release it is.` : ok ? `InFlite ${v} is out, and knows ${step === 'home' ? 'both addresses' : h}.` : losesAt(step, v) ? `InFlite ${v} is out. It answers at ${h}, but can lose a place kept only on a device.` : `InFlite ${v} is out, and doesn’t know it’s to answer at ${h}.`, `Release ${least} or later first: node tools/release.mjs ${site.name} --go`);
  };

  if (step === 'home') {
    if (live) {
      backup(true);
      // (only staging says, whichever computer asks: while it can't be read, the answer's no)
      const was = await readOf(siteOf('next'), run), p = judged(was, was ? await sentAs(site, run) : null, now); say(p.ok, p.what, p.how);
      await returning();
    }
    await released(); await everyone(); await parts(Object.keys(PARTS), 0, leaving); await quiet();
  } else if (step === 'status') {
    const day = status ? (await ask('status', 'SELECT min(day) AS day FROM days', status))?.[0]?.day : null, for2 = day && now - Date.parse(day) >= 2 * WEEK; const anyway = !for2 && !!day && now < (word.status?.fortnight ?? 0); if (live && anyway) found.push({ kind: 'note', what: 'The new status page hasn’t run for a fortnight yet. The owner has said to go on all the same.' }); else if (live) say(for2, for2 ? 'The new status page has run for a fortnight.' : day ? 'The new status page hasn’t run for a fortnight yet.' : 'Whether the new status page has run for a fortnight couldn’t be read.', 'Leave it running at its own address until it has.');
    // (asked of the one that's out, at the address it has already)
    for (const { pattern } of routesOf(site, step)) { const h = pattern.split('/')[0], at = ownOf(site, 'status'); let r = null; try { r = await get(`${at}/sub`, telling(`https://${h}`)); } catch { /* it couldn't be asked */ } const ok = !!r && tells(r.status); say(ok, ok ? `The new status page knows ${h} as its own.` : r?.status === 403 ? `The new status page that’s out doesn’t know ${h}, so nobody could ask to be told there, nor could its owner sign in.` : `Whether the new status page knows ${h} couldn’t be seen${r ? `: it answered ${r.status}` : ''}.`, `Release it by itself first, with https://${h} in its ORIGINS: node tools/release.mjs ${site.name} --only status --go`); }
  } else if (step === 'settle') {
    const at = await moved(), [first, waits] = [await ask('identity', "SELECT v FROM settings WHERE k = 'first'"), await ask('live', `SELECT count(CASE WHEN at > ${now - 60 * DAY} THEN 1 END) AS n, count(CASE WHEN at <= ${now - 60 * DAY} THEN 1 END) AS asleep FROM left_devices WHERE waiting > 0`)], asleep = waits?.[0]?.asleep ?? 0, tied = (site.services.web.services ?? []).some((s) => s.binding === 'GEN1');
    if (live) backup();
    say(at && (!live || now - at >= 30 * DAY), at ? `${HOMES[site.name]} has been this InFlite’s for ${lasting(now - at)}.` : `${HOMES[site.name]} isn’t this InFlite’s, or that couldn’t be read.`, 'It has to have been for 30 days.');
    say(first?.[0]?.v === 'shut', first?.[0]?.v === 'shut' ? 'The older InFlite isn’t used any more.' : 'The older InFlite is still used.', '“Stop using it”, on the owner’s page.'); say(!tied, tied ? 'This InFlite is still released with its ways to the older one.' : 'This InFlite has no ways to the older one.', 'Release it without the GEN1 bindings first.');
    // (one that hasn't been heard from for sixty days may never be, and it's the same to live: services/live/src/older-left.ts)
    say(waits?.[0]?.n === 0, waits?.length ? waits[0].n ? `${some(waits[0].n, 'device')} still ${waits[0].n === 1 ? 'has' : 'have'} things to send.` : asleep ? `No device has anything left to send, but ${asleep === 1 ? 'one that hasn’t' : `${asleep} that haven’t`} been heard from for 60 days.` : 'No device has anything left to send.' : 'Whether devices still have things to send couldn’t be read.', 'node tools/switch.mjs live --look says how many. They send them when they’re next opened with a connection.');
  } else if (PART[step]) {
    const until = word[step]?.without ?? 0, may = now < until ? without : 0;
    // (staging's stand-in can't be asked who's in it from here, so there it's by who's here and hasn't moved)
    if (step in BY_ITSELF) await released(); if (live && step === 'weather') { await onlyThere(); await signedOut(); } else await parts([PART[step]], may);
    // (staging is practised in an afternoon)
    if (live) {
      const r = await ask('live', `SELECT max(done) AS at FROM moves WHERE area = '${step}' AND state = 'moved'`), last = r?.[0]?.at ?? 0, long = step === 'chat' ? 35 * DAY : WEEK, said = step === 'chat' ? '35 days' : 'a week';
      // (what's said in the older Chat still comes here for 35 days, services/chat/src/move/bring.ts: until then somebody may be saying it there)
      const been = r && now - last >= long, told = r && !been && now < (word[step]?.week ?? 0);
      say(been || told, !r ? 'When the last of it was moved couldn’t be read.' : been ? `It’s been here for ${said} without trouble.` : `The last of it was moved ${ago(now - last)}.${told ? ` That’s not ${said}, and the owner has said it needn’t be.` : ''}`, `Leave it ${said}.`);
      if (step === 'chat' || step === 'fitness') { const at = await moved(), { is, since } = at ? await calls(site, run, now - WEEK) : {}, named = is === `https://${HOMES.live}`, been = at && now - at >= 2 * WEEK && named && since && now - since >= WEEK, early = !been && at && named && since && now < (word[step]?.early ?? 0), ok = been || early; say(ok, early ? `${HOMES.live} has only been this InFlite’s for ${lasting(now - at)}. The owner has said that’s long enough.` : ok ? `InFlite has called itself ${HOMES.live} for a week.` : !at ? `${HOMES.live} isn’t this InFlite’s yet, or that couldn’t be read.` : !is || !since ? 'What the release that’s out calls itself, and since when, couldn’t be read.' : !named ? `InFlite still calls itself ${new URL(is).host}.` : now - at < 2 * WEEK ? `${HOMES.live} has only been this InFlite’s for ${lasting(now - at)}.` : `InFlite has only called itself ${HOMES.live} for ${lasting(now - since)}.`, `First ${HOMES.live}, and then a fortnight, with a release that has it as its HOME for at least the last week of that (docs/going-live.md).`); }
      // (its door leads to inflite.ai/astra, which only this InFlite has)
      if (step === 'astra') { const at = await moved(); say(at, at ? `${HOMES.live} is this InFlite’s, where the old Astra address leads.` : `${HOMES.live} isn’t this InFlite’s, or that couldn’t be read, and the older one has nothing where the old Astra address leads.`, `First ${HOMES.live} (docs/going-live.md).`); }
      if (step === 'astra') say(mac, mac ? 'Astra for Mac signs in here.' : 'Nobody has said that Astra for Mac signs in here.', 'It needs a release of its own first. Then add --mac-done.');
    }
  }
  return found;
}

/** What the first InFlite still has, counted on both sides: { what, there, here, ok, say? }. ok is null for a number that only informs. */
export async function older(site, { run = wrangler, now = Date.now(), built = join(root, 'services/web/public') } = {}) {
  if (site.name !== 'live') throw new Error('Only the live site has the older InFlite to count.');
  const ask = askOf(site, run), rows = [], add = (what, there, here, ok, say) => rows.push({ what, there, here, ok, say }), one = (r) => r?.[0] ?? null;
  const all = await ask('web', THEIRS, 'bio-db'), away = await ask('identity', FOUND), went = (all ?? []).map((x) => x.id).filter((id) => away?.some((x) => x.went && x.gen1 === id) && /^[\w-]+$/.test(id)), theirs = away && all?.filter((x) => !went.includes(x.id)), gone = went.length ? `${went.length} who left, not counted` : undefined;
  const t = one(await ask('web', `SELECT count(*) AS keys, count(CASE WHEN k.alg NOT IN (-7, -257) THEN 1 END) AS odd FROM pg_passkeys k JOIN pg_users u ON u.id = k.user_id WHERE u.delete_at IS NULL AND u.email NOT LIKE '%@gen2.invalid' AND u.id NOT IN (${went.map((id) => `'${id}'`).join(', ')})`, 'bio-db'));
  const ours = await ask('identity', 'SELECT gen1 FROM accounts WHERE gen1 IS NOT NULL AND gen1_made = 0'), had = new Set((ours ?? []).map((x) => x.gen1)), here = theirs && ours ? theirs.filter((x) => had.has(x.id)).length : null;
  add('Accounts', theirs?.length ?? null, here, !!theirs?.length && here === theirs.length, gone);
  const o = one(await ask('identity', 'SELECT count(*) AS n FROM older o JOIN accounts a ON a.id = o.account WHERE a.gen1_made = 0 AND a.gen1_gone IS NULL')); add('Their old names and Chat keys, kept here', theirs?.length ?? null, o?.n ?? null, !!theirs?.length && o?.n === theirs.length);
  const k = one(await ask('identity', 'SELECT (SELECT count(*) FROM passkeys p JOIN accounts a ON a.id = p.account WHERE a.gen1 IS NOT NULL AND a.gen1_made = 0 AND a.gen1_gone IS NULL AND p.carried = 1) AS n, (SELECT count(*) FROM removed r JOIN accounts a ON a.id = r.account WHERE a.gen1 IS NOT NULL AND a.gen1_made = 0 AND a.gen1_gone IS NULL) AS removed')), want = t && k ? t.keys - t.odd - k.removed : null;
  add('Passkeys', want, k?.n ?? null, want !== null && k.n === want, t && k && (t.odd || k.removed) ? `${[k.removed && `${k.removed} removed here`, t.odd && `${t.odd} of a kind no browser uses here`].filter(Boolean).join(' and ')}, not counted` : undefined);
  // (as identity counts them before the first InFlite can be stopped, services/identity/src/older-left.ts: a passkey that works here, an address somebody has proved, a recovery key or somebody trusted)
  const none = await ask('identity', `SELECT a.id FROM accounts a WHERE a.gen1 IS NOT NULL AND a.gen1_wanted = 0 AND a.gen1_gone IS NULL AND a.gone IS NULL AND NOT EXISTS (SELECT 1 FROM passkeys p WHERE p.account = a.id AND p.rp = '${rpOf(site)}') AND NOT (a.email IS NOT NULL AND (a.email_own = 1 OR a.gen1_made = 0)) AND NOT EXISTS (SELECT 1 FROM wraps w WHERE w.account = a.id AND (w.kind = 'trusted' OR w.kind = 'recovery' AND w.proof IS NOT NULL)) ORDER BY a.id`);
  add('Accounts with no way back in', null, none?.length ?? null, none?.length === 0, none?.length ? none.map((x) => x.id).join(', ') : undefined);
  const owner = one(await ask('identity', "SELECT count(*) AS n FROM accounts WHERE role = 'owner' AND gone IS NULL")); add('Owners', null, owner?.n ?? null, owner?.n === 1, owner && owner.n !== 1 ? 'There has to be exactly one' : undefined);
  const pages = existsSync(join(built, 'index.html')) ? existsSync(join(built, 'gen1')) ? 1 : 0 : null; add('Pages of the older InFlite in this build', null, pages, pages === 0, pages === null ? 'Nothing’s built here: npm run build' : undefined);
  // (what's the owner's to decide about, by name: docs/moving-across.md)
  const hive = one(await ask('web', "SELECT (SELECT count(*) FROM hive_routines WHERE expires > unixepoch() * 1000) AS routines, (SELECT count(*) FROM atlas_ride_watch WHERE json_extract(data, '$.status') IN ('watching', 'suggestion') AND json_extract(data, '$.expiresAt') > unixepoch() * 1000) AS watches", 'bio-db')), briefs = one(await ask('web', 'SELECT count(*) AS n FROM atlas_project_briefs', 'inflite-atlas-production'));
  add('Hive’s routines', hive?.routines ?? null, null, null); add('Hive’s ride watch', hive?.watches ?? null, null, null); add('Hive’s project briefs', briefs?.n ?? null, null, null);
  // What the first InFlite would stop telling people of, if it stopped: what live says of itself (services/live/src/running.ts, `telling`). Where they had none of it there (`bare`), it has nothing to tell. Rain and warnings are the person's own to turn off
  const m = one(await ask('live', "SELECT (SELECT count(*) FROM (SELECT 1 FROM moves WHERE state = 'moved' AND area IN ('money', 'mail', 'chat', 'fitness') GROUP BY account, area HAVING max(coalesce(json_extract(was, '$.hushed'), json_extract(was, '$.bare'), 0)) = 0)) + (SELECT count(*) FROM moves WHERE state = 'moved' AND step = 'hush' AND coalesce(json_extract(was, '$.bare'), 0) = 0) AS telling"));
  add('Parts moved that it still tells people of', m?.telling ?? null, null, m ? m.telling === 0 : false);
  // The older Mail tells devices of its own whatever an account says, and may still be sent the mail (services/mail/src/old)
  const box = site.services.mail?.d1_databases?.find((d) => d.binding === 'OLD_DB')?.database_name, subs = box ? one(await ask('mail', 'SELECT count(*) AS n FROM push_subs', box)) : null, x = one(await ask('mail', `SELECT count(*) AS n, coalesce(min(spare), 0) AS spare, count(CASE WHEN state <> 'on' OR direct IS NULL OR max(direct, coalesce(old, 0)) > ${now - 30 * DAY} THEN 1 END) AS late FROM crossings`));
  add('Devices the older Mail tells by itself', subs?.n ?? null, null, !!subs && (subs.n === 0 || x?.spare === 1), subs?.n && x?.spare === 1 ? 'They’ve said those are gone' : undefined);
  add('Mailboxes it was still sent mail for in the last 30 days', x?.n ? x.late : null, null, !!x?.n && x.late === 0, x?.late ? 'Or where mail doesn’t come straight here yet' : undefined);
  const told = one(await ask('web', "SELECT count(*) AS n FROM (SELECT user_id FROM pg_push UNION SELECT user_id FROM td_push UNION SELECT user_id FROM mk_push UNION SELECT user_id FROM fx_push)", 'bio-db')); add('People it has a device to tell', told?.n ?? null, null, told ? told.n === 0 : false, told?.n ? 'They’d stop being told. Each has to know first' : undefined);
  return rows;
}
/** It in words, as a table. */
export function table(rows) {
  const n = (v) => v === null ? '–' : String(v), wide = Math.max(...rows.map((r) => r.what.length)) + 2, unread = (r) => r.there === null && r.here === null;
  const wrong = rows.filter((r) => r.ok === false).length; return [`  ${''.padEnd(wide)}${'There'.padStart(7)}${'Here'.padStart(7)}`, ...rows.map((r) => `  ${r.what.padEnd(wide)}${unread(r) ? '?'.padStart(7).padEnd(14) : n(r.there).padStart(7) + n(r.here).padStart(7)}${r.ok === false ? '   No' : r.ok ? '   Yes' : ''}${r.say ? `  (${r.say})` : ''}`), '', wrong ? `${some(wrong, 'line isn’t', 'lines aren’t')} right yet.${rows.some(unread) ? ' A ? couldn’t be read.' : ''}` : 'Everything agrees.'].join('\n');
}
