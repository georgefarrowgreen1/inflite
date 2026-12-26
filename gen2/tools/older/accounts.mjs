// Who's in the first InFlite, and how to tell this one, so that everyone there can be brought across:
//   node tools/older/accounts.mjs live    asks the first InFlite's own database
//   node tools/older/accounts.mjs next    asks staging's stand-in for it (tools/older/accounts-stand.mjs)
//   node tools/older/accounts.mjs list    what to try on staging with each of the invented people there, as a list to tick
// It only reads, and only ids: no name or address passes through here. What it prints adds whoever's new to `found`, for the owner's page to
// bring, and notes when it was looked. Run it again on the day inflite.ai moves, and on the day the first one stops being used: neither is
// allowed unless somebody looked within a day.
import { askOf, THEIRS } from '../across.mjs'; import { siteOf, wrangler } from '../cloud.mjs'; import { HOMES } from '../doors.mjs'; import { told } from '../practice.mjs'; import { invented, PASSWORDS } from './accounts-stand.mjs';

const ME = 'node tools/older/accounts.mjs', LONG = 50_000, some = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** As the first InFlite has it (functions/_gen2.js), and identity: one that isn't, and it answers for none of those asked about with it. */
export const isId = (v) => typeof v === 'string' && v.length > 0 && v.length <= 64;
/** An id in SQL that's inside double quotes in a shell. Any that isn't only letters, digits, - and _ goes as bytes, so nothing in it can mean anything to either. */
export const quoted = (id) => /^[\w-]+$/.test(id) ? `'${id}'` : `CAST(X'${Buffer.from(id).toString('hex')}' AS TEXT)`;

/** What to do about them. `theirs`: every id there. `found`: { gen1, done, why } already told of. `here`: the older ids of whoever's here. */
export function sorted(theirs, found, here) {
  const there = new Set(theirs), all = [...there], good = all.filter(isId), had = new Map(found.map((f) => [f.gen1, f])), have = new Set(here), away = good.filter((id) => !have.has(id)), of = (f) => away.filter((id) => had.has(id) && f(had.get(id)));
  // (left: they were here and chose to go, so they aren't brought back. back: once said to have gone from there, and there after all.
  //  off: still waited for, and not among those there: they've gone, or are going)
  return { all: good.length, odd: all.length - good.length, here: good.length - away.length, fresh: away.filter((id) => !had.has(id)), waits: of((f) => !f.done).length, left: of((f) => f.done && f.why === 'left').length, back: of((f) => f.done && f.why !== 'left'), off: found.filter((f) => !f.done && isId(f.gen1) && !have.has(f.gen1) && !there.has(f.gen1)).length, clear: found.map((f) => f.gen1).filter((id) => !isId(id)) };
}
/** The commands' SQL, in order. When it was looked goes last, so it's only noted once everyone's been added. */
export function added({ fresh, back, clear }, at) {
  // (a statement can be 100 KB, and what a shell is given 128)
  const each = (ids, f) => { const parts = [[]]; let size = 0; for (const id of ids) { size += quoted(id).length + 20; if (size > LONG) { parts.push([]); size = quoted(id).length + 20; } parts.at(-1).push(id); } return parts.filter((p) => p.length).map(f); };
  return [
    // (by what's wrong with them, as one could be as long as it likes. SQL counts some letters as one that are two here, so what it might miss is named)
    ...clear.length ? ['DELETE FROM found WHERE length(gen1) NOT BETWEEN 1 AND 64', ...each(clear.filter((id) => [...id].length <= 64 && id), (ids) => `DELETE FROM found WHERE gen1 IN (${ids.map(quoted).join(', ')})`)] : [],
    ...each(fresh, (ids) => `INSERT INTO found (gen1, at) VALUES ${ids.map((id) => `(${quoted(id)}, ${at})`).join(', ')} ON CONFLICT DO NOTHING`),
    // (not anyone who's been settled since it was looked: the same command run again could bring back somebody who's left)
    ...each(back, (ids) => `UPDATE found SET at = ${at}, done = NULL, why = NULL WHERE done < ${at} AND gen1 IN (${ids.map(quoted).join(', ')})`),
    `INSERT INTO settings (k, v, at) VALUES ('found_at', '', ${at}) ON CONFLICT (k) DO UPDATE SET at = excluded.at`,
  ];
}
/** SQL a few at a time: a command can only be so long. */
function commands(sql, env) {
  const all = []; for (const s of sql) if (all.length && all.at(-1).length + s.length < LONG) all[all.length - 1] += `; ${s}`; else all.push(s);
  return all.map((s) => `npx wrangler d1 execute DB --remote${env ? ` --env ${env}` : ''} --command "${s}"`);
}

/** Looks, and says what it found and what to do. Returns whether it could. */
export async function look(site, { run = wrangler, say = console.log, now = Date.now(), ask = told } = {}) {
  const q = askOf(site, run), live = site.name === 'live', lost = (what, how) => { say(`${what} Nothing was changed.${how ? ` ${how}` : ''}`); return false; };
  const theirs = live ? (await q('web', THEIRS, 'bio-db'))?.map((r) => r.id) : (await ask({ area: 'accounts', do: 'look' }, { run, say }))?.ids;
  // (the stand-in has said why itself, unless it's one from before it could)
  if (!theirs) return live ? lost('Who’s in the older InFlite couldn’t be read.', 'This sign-in to Cloudflare has to be able to read bio-db.') : lost('Who’s in the stand-in couldn’t be read.', 'If it’s an earlier one, send it again: node tools/practice.mjs send --env next --go');
  if (!theirs.length) return lost(`Nobody was found in ${live ? 'the older InFlite, which can’t be right' : 'the stand-in'}.`, live ? '' : 'To fill it: node tools/practice.mjs accounts --env next');
  // (the count is a row whatever's in it, so no rows at all is no table)
  const there = await q('identity', 'SELECT count(*) AS n FROM found'), found = there && await q('identity', 'SELECT gen1, done, why FROM found'), here = found && await q('identity', 'SELECT gen1 FROM accounts WHERE gen1 IS NOT NULL');
  if (!there || !found || !here) return lost(`Who’s on ${site.called} already couldn’t be read.`, 'Try again. If it goes on, npm run ready says what’s wrong.'); if (!there.length) return lost(`InFlite on ${site.called} has nowhere to keep who’s found yet.`, `Release 2.5 there first: node tools/release.mjs ${site.name} --go`);
  const s = sorted(theirs, found, here.map((r) => r.gen1)), n = s.fresh.length + s.back.length, cmds = commands(added(s, now), site.env), lines = [`${some(s.all, 'account')} in ${live ? 'the older InFlite' : 'the stand-in'}.`];
  if (s.here) lines.push(`  ${s.here} here already`); if (s.waits) lines.push(`  ${s.waits} found before, and still to be brought`); if (s.left) lines.push(`  ${s.left} who left InFlite 2, and ${s.left === 1 ? 'isn’t' : 'aren’t'} brought back`); if (s.off) lines.push(`  ${s.off} found before who ${s.off === 1 ? 'isn’t' : 'aren’t'} there any more, or ${s.off === 1 ? 'is' : 'are'} being deleted there. InFlite waits for them until the night after they’ve gone`); lines.push(`  ${n || 'Nobody'} new`);
  if (s.odd) lines.push('', `${some(s.odd, 'more has', 'more have')} an id that’s blank or over 64 characters. The older InFlite answers for nobody when it’s asked about one, so ${s.odd === 1 ? 'it’s' : 'they’re'} left out, and inflite.ai can’t move until ${s.odd === 1 ? 'it’s' : 'they’re'} put right there.`);
  if (s.clear.length) lines.push('', `${some(s.clear.length, 'id')} noted here before ${s.clear.length === 1 ? 'is' : 'are'} blank or over 64 characters. This clears ${s.clear.length === 1 ? 'it' : 'them'} too.`);
  lines.push('', `${n ? `To tell InFlite of ${n === 1 ? 'them' : `all ${n}`}` : 'To note that you looked'}, in services/identity run${cmds.length > 1 ? `, in this order` : ''}:`, '', ...cmds.flatMap((c) => [c, '']));
  lines.push(n || s.waits || s.off ? 'Then open Settings, People on the owner’s page, and bring everyone.' : 'Then there’s nobody left to bring.', `It’s good for a day. Look again just before ${HOMES[site.name]} moves, and before you stop using the older InFlite.`); say(lines.join('\n')); return true;
}

/* ---- what to try on staging ---- */
const P = 'node tools/practice.mjs', NEXT = (sql, service = 'identity') => `in services/${service}: npx wrangler d1 execute DB --remote --env next --command "${sql}"`, idOf = (who) => invented(who).id, SWITCH = 'node tools/switch.mjs next home --go', MONTH = '(unixepoch() - 31 * 86400) * 1000';
/** Only ever for staging, whose people are invented: days that needn't be waited for there. Those with a person in them are good for that one alone. */
export const STAGING = {
  address: `UPDATE accounts SET email = 'YOUR-ADDRESS', email_own = 1 WHERE gen1 = '${idOf('tom')}'`,
  forward: `UPDATE backs SET ready = unixepoch() * 1000 WHERE by = 'owner' AND used IS NULL AND stopped IS NULL AND ready > unixepoch() * 1000 AND account = (SELECT id FROM accounts WHERE gen1 = '${idOf('ada')}')`,
  /** in identity: the address moved a month ago. quiet, in live: so did whatever came late */
  month: `UPDATE settings SET at = min(at, ${MONTH}) WHERE k = 'moved_at'`,
  quiet: `UPDATE moves SET was = json_set(was, '$.lateSeen.at', min(json_extract(was, '$.lateSeen.at'), ${MONTH})) WHERE json_extract(was, '$.lateSeen.at') IS NOT NULL`,
  goes: `UPDATE accounts SET leaves = unixepoch() * 1000, leaves_told = min(leaves_told, (unixepoch() - 3 * 86400) * 1000) WHERE gen1 = '${idOf('kit')}' AND waiting IS NOT NULL AND gen1_gone IS NOT NULL AND leaves IS NOT NULL`,
  afresh: `DELETE FROM found WHERE why = 'left' AND gen1 IN (${['tom', 'ada', 'kit', 'noor'].map((who) => `'${idOf(who)}'`).join(', ')})`,
};
/** What's done, in order, and what should be seen each time. */
export const LIST = [
  ['Before', [`Send the stand-in, and staging’s own release: ${P} send --env next --go, then node tools/release.mjs next --go`, `Fill who’s there, then what they have: ${P} accounts --env next, then each other area there is. It says who has joined staging already: Tom, Ada, Kit and Noor have to be nobody yet`, 'Join staging as Maya, who runs it, and as Bea, from an invitation she sends to an address you can read. Each has a passkey. Move everything of Maya’s, and everything of Bea’s but Files', 'Look at “Stop using it” on the owner’s page. It can’t be pressed, and it says that nobody has looked for people yet']],
  ['Bring everyone', [`${ME} next, and run what it prints. Sam isn’t counted: he was made from here`, `Have the stand-in stop halfway, ${P} accounts stop --env next --after 5, and bring everyone on the owner’s page. It says how many couldn’t be brought, and nobody’s half here`, `${P} accounts back --env next, and bring them again. Tom, Ada and Kit are here, and nobody comes twice when it’s pressed once more`, 'Move everything of Tom’s, Ada’s and Kit’s, each by their name on the owner’s page. Kit’s can’t be once he’s being deleted']],
  ['Somebody nobody knew of', [`${P} accounts late --env next. Noor has joined there, Kit is being deleted, and Tom has another password`, `${ME} next counts one new. Run what it prints: ${SWITCH} and “Stop using it” both say no, as one person hasn’t been brought. (The switch goes by a look that’s taken every ten minutes)`, 'Bring her. Both still say no, and now it’s for Noor’s things, by name. Move them, the parts she has nothing in too', 'Both say no for Bea’s files, by name, which nobody ever started. Move them. Now nothing of anyone’s stands in the way of the address']],
  ['Tom comes back by email', [`Give him an address you can read, ${NEXT(STAGING.address)}`, 'In a browser that has never been signed in, ask for a code to it, and use it. Then add a passkey', `Open his old messages with the password he has there now, “${PASSWORDS[1]}”. The one before, “${PASSWORDS[0]}”, doesn’t open them`]],
  ['Ada comes back by a link', ['A code sent to her address never comes, since nobody proved it’s hers. The answer is the same as for anyone', 'Make her a link on the owner’s page. Her things are here by now, so it starts in three days, and using it sooner says when', 'Make another. The first doesn’t work any more', `Bring it forward, ${NEXT(STAGING.forward)}. Use it: she’s in, and it works once. Don’t add a passkey yet`, 'Make one for Bea too. She’s been here this week, so it starts in a day, and a letter goes to the address she was invited at. Stop it from there: it never works, the owner’s told, and there can’t be another for a day']],
  ['Bea starts again with a new key', ['Start again on one device, and stop it from another', 'Start again, and let it finish. What was sealed before is closed, and she’s told why', 'Bring the earlier key back from a device that still has it. Do it all once more, and bring it back with the printed recovery key']],
  ['The status page', ['Go back to a version of web that answers 500. It says so, tells whoever follows it, and says when it’s over', 'Stop its database: the page still answers, by looking for itself', 'Plan some work, and send a release during it. Nobody’s told that anything’s broken']],
  ['Many at once', ['Send a hundred letters from the contact page. Five are kept from one place, and fifty in a day from everywhere. Each is answered the same, and the owner’s told once that it’s being flooded', 'Follow the status page from 2,000 browsers that are gone. A real one still hears within two minutes']],
  ['Stop using the older one', [`Give the address: ${SWITCH}. “Stop using it” now says from when it can be: a month after, with nothing sent there meanwhile`, `Bring that forward, ${NEXT(STAGING.month)}, and ${NEXT(STAGING.quiet, 'live')}`, 'Sign Ada in by carrying on from the older InFlite, with no passkey here. “Stop using it” says no, and names her. Give her one', `${ME} next again if it’s been a day, then “Stop using it”`, `Have the stand-in refuse everything: ${P} accounts stop --env next --after 0, and the same for each other area. Open every screen as each of them, and nothing notices`]],
  ['And back', [`${P} accounts back --env next, and the same for each other area. Then start using it again. Everything is as it was`, 'Stop using it and start again, twice more. It’s the same each time']],
  ['Kit goes', [`With it in use again, ${P} accounts late --env next: his deletion there finishes`, 'The second night after, the owner’s told that his copy here goes in a month, as he’d never come. Nobody else is said to have gone', `Bring that forward, ${NEXT(STAGING.goes)}. After the next night his copy has gone, and nobody else’s has`]],
  ['To do it all afresh', ['Remove Noor, Ada and Tom on the owner’s page. Someone who’s never come goes at once, and the others in fourteen days', `Then they and Kit can be found again, ${NEXT(STAGING.afresh)}`, 'Begin again from the top']],
];
export const list = () => `Bringing people across, on staging. Everyone in it is invented.\n\n${LIST.map(([title, all]) => `${title}\n${all.map((x) => `  [ ] ${x}.`).join('\n')}`).join('\n\n')}`;

if (import.meta.main) {
  const [what, ...more] = process.argv.slice(2); if (more.length || !['live', 'next', 'list'].includes(what)) { console.error('Say which: live, or next for staging. Or list, for what to try there.'); process.exitCode = 2; } else if (what === 'list') console.log(list()); else if (!await look(siteOf(what))) process.exitCode = 1;
}
