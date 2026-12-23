// How bringing everyone's chats across is going, by the numbers, and the way back if the app itself is the trouble:
//   node services/chat/tools/move.mjs --next|--live         what there is on each side for each account, and why any of it differs. It only reads
//   node services/chat/tools/move.mjs back --next|--live    everyone's chats live in the older InFlite again. Chat's clock tells everyone within a minute
// Accounts are numbered, and nobody's named: nothing that's printed says whose it is. Going back is better done in Settings, which asks first.
import { jsonIn, siteOf, wrangler } from '../../../tools/cloud.mjs';

const MIN = 60e3, WHAT = { friends: 'friends', asks: 'asking', blocked: 'blocked', groups: 'groups', people: 'in groups', messages: 'messages', marks: 'marks', files: 'files', unread: 'unread' };
const WHY = { air: 'still on the way there', gone: 'files the older Chat had let go of', once: 'to be seen once, so not opened', faded: 'faded, or deleted here', held: 'more than it gives at once', outside: 'from outside what’s here' }, STATE = { new: 'not begun', copying: 'part of the way', checked: 'all here', failed: 'stopped' };
const ago = (ms) => ms < 2 * MIN ? 'just now' : ms < 120 * MIN ? `${Math.round(ms / MIN)} minutes ago` : ms < 48 * 60 * MIN ? `${Math.round(ms / 60 / MIN)} hours ago` : `${Math.round(ms / 1440 / MIN)} days ago`, parsed = (s) => { try { return s ? JSON.parse(s) : null; } catch { return null; } };
export const HOME = "SELECT v FROM facts WHERE k = 'home'", BACK = "UPDATE facts SET v = 'gen1' WHERE k = 'home' AND v = 'here'";
/** One line for each account, and no name, address or number of anyone's in what's asked for. */
export const LOOK = `SELECT m.state, m.there, m.here, json_extract(m.place, '$.apart') AS apart, m.tries, m."at", m.trouble FROM people p LEFT JOIN moved m ON m.account = p.account WHERE substr(p.account, 1, 4) = 'acc_' ORDER BY p.made, p.account`;

/** What was asked for. Throws, in words, when it can't be told. */
export function asked(args) {
  const sites = args.filter((a) => a === '--next' || a === '--live'), rest = args.filter((a) => !sites.includes(a)); if (sites.length !== 1) throw new Error('Say which: --next for staging, or --live.');
  if (rest.length > 1 || rest.length && rest[0] !== 'back') throw new Error(`${rest.find((a) => a !== 'back') ?? 'back twice'} isn’t something this knows. It’s back, or nothing to look.`); return { site: sites[0].slice(2), back: rest.length === 1 };
}
export function words(site, home, rows, now) {
  const lines = [`On ${site.called}, everyone’s chats live ${home === 'here' ? 'here' : 'in the older InFlite'}.`]; if (!rows.length) lines.push('Nobody has come across yet.');
  rows.forEach((r, i) => {
    const there = parsed(r.there), here = parsed(r.here), apart = Object.entries(parsed(r.apart) ?? {}).filter(([, n]) => n > 0); lines.push('', `account ${i + 1}: ${STATE[r.state ?? 'new'] ?? r.state}${r.at ? `, ${r.state === 'checked' ? 'counted' : 'looked at'} ${ago(now - r.at)}` : ''}${r.tries ? `, tried ${r.tries} ${r.tries === 1 ? 'time' : 'times'} since` : ''}`);
    if (there && here) for (const [k, called] of Object.entries(WHAT)) if (there[k] || here[k]) lines.push(`  ${called.padEnd(10)} ${String(there[k] ?? 0).padStart(6)} there ${String(here[k] ?? 0).padStart(6)} here${there[k] === here[k] ? '' : '  *'}`);
    if (apart.length) lines.push(`  * ${apart.map(([k, n]) => `${n} ${WHY[k] ?? k}`).join(', ')}`); if (r.trouble) lines.push(`  ${r.trouble}`);
  });
  return lines.join('\n');
}

const last = (r) => `${r.err}\n${r.out}`.trim().split('\n').filter(Boolean).slice(-12).join('\n');
/** Returns whether it was done. */
export async function move(o, { run = wrangler, say = console.log, now = Date.now(), site = siteOf(o.site) } = {}) {
  const ask = async (sql) => { const r = await run(site, 'chat', ['d1', 'execute', 'DB', '--remote', '--json', '--command', sql]), rows = r.ok ? jsonIn(r.out)?.[0]?.results : null; if (!Array.isArray(rows)) throw new Error(`${last(r)}\nIt couldn’t be ${sql === BACK ? 'told whether that was done. Look before trying again' : 'asked. Nothing was changed'}.`); return rows; };
  try {
    const home = (await ask(HOME))[0]?.v; if (home !== 'here' && home !== 'gen1') throw new Error('Chat’s database doesn’t say where chats live, so nothing was changed.');
    if (!o.back) { say(words(site, home, await ask(LOOK), now)); return true; }
    if (home === 'gen1') { say(`On ${site.called}, everyone’s chats live in the older InFlite already.`); return true; }
    await ask(BACK); if ((await ask(HOME))[0]?.v !== 'gen1') throw new Error('It didn’t change. Everyone’s chats still live here.');
    say(`On ${site.called}, everyone’s chats live in the older InFlite again. Open pages change over within a minute.\nWhat was said here since is kept, and each person’s own device puts it back there when they next open InFlite. Nothing waiting to be sent later goes from here meanwhile.`); return true;
  } catch (e) { say(e.message); return false; }
}
if (import.meta.main) { try { process.exitCode = await move(asked(process.argv.slice(2))) ? 0 : 1; } catch (e) { console.error(e.message); process.exitCode = 1; } }
