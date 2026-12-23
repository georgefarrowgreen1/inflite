// Practises moving across on staging, against the stand-in for InFlite 1.0 (tools/older) and its invented people:
//   node tools/practice.mjs diary --env next         fills its diary afresh, and says what's in it
//   node tools/practice.mjs diary late --env next    changes a few things there, as a phone that was asleep would
//   node tools/practice.mjs diary stop --env next    has it stop halfway: --as 401, 409, 429, 503, half or lost, or a way of the area's own; --after 3, answers it still
//                                                    gives well; --times 1, how many go wrong (without it, all of them do until `back`)
//   node tools/practice.mjs diary back --env next    has it answer as it should again, and says what's there now beside what there was: the thing to look at after going back
//   node tools/practice.mjs astra page --env next    prints what puts a device's own part there (a career, a paused ride): paste it in a page of staging's
//   node tools/practice.mjs send --env next [--go]   puts the stand-in on staging, or says what that would do
// It's staging's alone, and nothing here can reach the live site. The stand-in has no address, so what's asked is left in its database, and it answers there.
import { randomUUID } from 'node:crypto'; import { setTimeout as wait } from 'node:timers/promises';
import { jsonIn, notThere, siteOf, wrangler } from './cloud.mjs'; import { areas, mark } from './older/gather.mjs'; import { TABLE, WAYS, WITH } from './older/index.mjs';

// (its own file has one site and no environments, and it's in its own folder)
const NAME = 'inflite2-next-gen1', HERE = { env: '' }, AT = '../tools/older', SEND = 'node tools/practice.mjs send --env next', DO = { late: 'late', stop: 'stop', back: 'back' };
const HOLD = ['web', 'identity', 'core', 'live'], NAMES = { maya: 'Maya', tom: 'Tom', ada: 'Ada' }, MOVES = ['diary', 'files', 'photo', 'weather', 'money', 'mail', 'fitness', 'astra', 'chat'];
const last = (r) => `${r.err}\n${r.out}`.trim().split('\n').filter(Boolean).slice(-12).join('\n'), list = (all, and = 'and') => all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} ${and} ${all.at(-1)}`;

/** What was asked for, from the command line. Throws, in words, when it can't be told. */
export function asked(args, known) {
  const flags = {}, plain = []; for (let i = 0; i < args.length; i++) { const f = /^--(env|as|after|times|go)$/.exec(args[i])?.[1]; if (f) flags[f] = f === 'go' ? true : args[++i] ?? ''; else if (args[i].startsWith('-')) throw new Error(`${args[i]} isn’t something this knows.`); else plain.push(args[i]); }
  if (flags.env !== 'next') throw new Error('Say --env next. It’s only ever practised on staging.');
  const [area, what, ...more] = plain; if (area === 'send' && !what) return { send: true, go: !!flags.go };
  if (flags.go) throw new Error('Only send takes --go.');
  const can = [...known, ...Object.keys(WITH).filter((a) => known.includes(WITH[a]))].sort(); if (!can.includes(area)) throw new Error(`${area ? `There’s nothing to practise for ${area} yet` : 'Say what to practise'}. ${can.length ? `There’s ${list(can)}.` : 'No area has a part in tools/older yet.'}`);
  if (area === 'astra' && what === 'page' && !more.length) return { area, page: true };
  if (more.length || what !== undefined && !Object.hasOwn(DO, what)) throw new Error(`After ${area}, say late, stop or back, or nothing to fill it.`);
  const o = { area, do: what ?? 'fill' }; if (what !== 'stop') { if (['as', 'after', 'times'].some((f) => f in flags)) throw new Error('--as, --after and --times are for stop.'); return o; }
  if ('as' in flags) { if (!/^[\w-]{1,30}$/.test(flags.as)) throw new Error('Say how after --as.'); o.as = flags.as; }
  for (const f of ['after', 'times']) if (f in flags) { if (!/^\d{1,6}$/.test(flags[f]) || f === 'times' && !Number(flags[f])) throw new Error(`Say how many after --${f}.`); o[f] = Number(flags[f]); } return o;
}

/** What came of it, in words. `made`: what's here, to say when what's on staging is older. */
export function words(site, said, o, made = said.made) {
  const lines = [], add = (...l) => lines.push(...l), holds = Object.entries(said.holds ?? {}), first = said.first ?? {}, pad = Math.max(0, ...holds.map(([k]) => k.length)), at = `node tools/practice.mjs ${o.area}`, page = `${site.origin}/settings/moved`;
  if (said.did === 'fill') add(`Filled ${o.area}${WITH[o.area] ? `, with ${WITH[o.area]}, which it’s part of` : ''}${said.words ? `: ${said.words}` : '.'}`); if (said.did === 'late') add(said.words ? `Changed since: ${said.words}` : 'Changed a few things there.');
  if (said.did === 'stop') { const after = o.after ?? 3; add(`${after ? `After ${after} more ${after === 1 ? 'answer' : 'answers'} for ${o.area}, it` : `From the next thing it’s asked for ${o.area}, it`} ${said.words}${o.times ? `, ${o.times === 1 ? 'once' : `${o.times} times`}` : ''}.`); }
  if (said.did === 'back') add('It answers as it should.');
  if (holds.length) add('', said.did === 'fill' ? 'There now:' : 'There now, and at first where that’s different:', ...holds.map(([k, v]) => `  ${k.padEnd(pad)}  ${v}${k in first && first[k] === v ? '' : `  (${first[k] ?? 0})`}`), ...Object.keys(first).filter((k) => !(k in said.holds)).map((k) => `  ${k.padEnd(pad)}  0  (${first[k]})`));
  const here = Object.keys(NAMES).filter((p) => said.people[p]).map((p) => NAMES[p]), not = Object.values(NAMES).filter((n) => !here.includes(n));
  add('', `${here.length ? `${list(here)} ${here.length === 1 ? 'has' : 'have'} joined. ` : ''}${not.length ? `Nobody has joined as ${list(not, 'or')}: accept an invitation at ${site.origin} with that name to be them.` : ''}`.trim());
  const noted = Object.entries(said.noted).sort((a, b) => b[1] - a[1]); if (noted.length) add('', 'Since it was last asked:', ...noted.map(([k, n]) => `  - ${k}${n > 1 ? ` (${n} times)` : ''}`));
  if (made !== said.made) add('', `What’s on staging isn’t what’s here. To send this: ${SEND} --go`);
  const moves = site.services.live.vars.MOVES ?? ''; if (said.did === 'fill' && MOVES.includes(o.area) && !moves.split(',').some((m) => m.trim().startsWith(`${o.area}:`))) add('', `Moving ${o.area} isn’t turned on for staging. Add ${o.area}:all to MOVES in services/live/wrangler.jsonc, under next, and release it there.`);
  add('', said.did === 'fill' ? `${o.area === 'chat' ? `Now have it copied at ${page} as each of them, and compare the counts. Everyone’s chats move together, once the owner says so there.` : `Now move it at ${page}, and compare the counts.`} Then: ${at} late --env next` : said.did === 'late' ? `Now open InFlite as they would, and see it arrive. After going back at ${page}: ${at} back --env next` : said.did === 'stop' ? `Now move it at ${page}, and see it wait. Then: ${at} back --env next` : `Now move it again at ${page}: nothing should be there twice.`);
  return lines.join('\n');
}

/** What a device keeps for itself, which only a page can put there. */
export function pasted(script, say = console.log) { say(`Open ${siteOf('next').origin} signed in as Maya, before Astra has moved here, and paste this where the browser’s own tools take a line of script:\n\n${script}\n\nThen move Astra, open it, and see 46 rides in the career, the bike, and the ride round the lake to carry on with. Nothing should ever show the 900 rides that are somebody else’s.`); return true; }

const query = (run, sql) => run(HERE, AT, ['d1', 'execute', 'DB', '--remote', '--json', '--command', sql]), quoted = (s) => `'${s.replaceAll('\'', '\'\'')}'`;
/** Leaves it for the stand-in and waits for what came of it. Returns whether it was done. It looks each minute, and whenever it's asked anything. */
export async function practise(site, o, { run = wrangler, say = console.log, made = mark(), tries = 30, every = 3_000 } = {}) {
  const id = randomUUID(), r = await query(run, `${TABLE}; INSERT INTO asked (id, what, at) VALUES ('${id}', ${quoted(JSON.stringify(o))}, ${Date.now()})`);
  if (!r.ok) { say(notThere(r) ? `The stand-in isn’t on staging yet. To put it there: ${SEND}` : `${last(r)}\nNothing was changed.`); return false; }
  say('Asked. It can take a minute.'); let missed = null;
  for (let i = 0; i < tries; i++) {
    if (i) await wait(every); const a = await query(run, `SELECT said FROM asked WHERE id = '${id}'`); if (!a.ok) { missed = last(a); continue; } missed = null; const text = jsonIn(a.out)?.[0]?.results?.[0]?.said; if (!text) continue;
    const said = JSON.parse(text); if (!said.cannot) { say(words(site, said, o, made)); return true; } say(`${said.cannot}${said.made === made ? '' : `\nWhat’s on staging isn’t what’s here. To send this: ${SEND} --go`}`); return false;
  }
  say(missed ? `${missed}\nIt was asked, but its answer couldn’t be read.` : `It hasn’t answered, so it may not have been sent, or not be running. It will still do this when it next looks. To send it: ${SEND}`); return false;
}

const KEY = `K=$(openssl rand -base64 48); (cd tools/older && printf %s "$K" | npx wrangler secret put GEN2_KEY); for s in ${HOLD.join(' ')}; do (cd services/$s && printf %s "$K" | npx wrangler secret put GEN2_KEY --env next); done; unset K`;
/** Puts the stand-in on staging. Its database and key come first, and are only looked for: they're made by hand, once. */
export async function send(site, { run = wrangler, say = console.log, go = false } = {}) {
  const todo = [['Build it, without sending it', ['deploy', '--dry-run']], ['Send it', ['deploy', '--message', 'The stand-in for InFlite 1.0']]];
  if (!go) { say(`For staging, in this order:\n${todo.map(([w, a], i) => `${i + 1}. ${w}\n   tools/older: npx wrangler ${a.map((x) => /\s/.test(x) ? `"${x}"` : x).join(' ')}`).join('\n')}\n\nThe first time, before that, from this folder:\n   npx wrangler d1 create ${NAME}\n   ${KEY}\nThe second makes one key, gives it to the stand-in and to staging’s ${list(HOLD)}, and shows it to nobody.\n\nStaging’s own services can be bound to it only once it’s there, so it goes before they’re released. Add --go to do it.`); return true; }
  const missing = [], dbs = await run(HERE, AT, ['d1', 'list', '--json']), names = dbs.ok ? jsonIn(dbs.out)?.map((d) => d.name) : null; if (!names) { say(`${last(dbs)}\nCouldn’t ask Cloudflare what’s there. Nothing was changed.`); return false; }
  if (!names.includes(NAME)) missing.push(`The database ${NAME} isn’t there.\n    npx wrangler d1 create ${NAME}`);
  const lacks = []; for (const [who, s, path] of [['the stand-in', HERE, AT], ...HOLD.map((h) => [h, site, h])]) { const r = await run(s, path, ['secret', 'list', '--format', 'json']), had = r.ok ? jsonIn(r.out)?.map((x) => x.name) : notThere(r) ? [] : null; if (!had) { say(`${last(r)}\nCouldn’t ask which secrets ${who} has. Nothing was changed.`); return false; } if (!had.includes('GEN2_KEY')) lacks.push(who); }
  if (lacks.length) missing.push(`GEN2_KEY isn’t set for ${list(lacks)}. It has to be the same in all five, so this makes a new one for them all:\n    ${KEY}`);
  if (missing.length) { say(`Not yet:\n${missing.map((m) => `  - ${m}`).join('\n')}\nNothing was changed.`); return false; }
  for (const [what, args] of todo) { say(what); const r = await run(HERE, AT, args, { show: !args.includes('--dry-run') }); if (!r.ok) { say(args.includes('--dry-run') ? `${last(r)}\nNothing was changed.` : 'It couldn’t be sent. What was there before is still running.'); return false; } }
  say('The stand-in is on staging. To fill part of it: node tools/practice.mjs diary --env next, or another area.'); return true;
}

if (import.meta.main) {
  try { const site = siteOf('next'), all = await areas(), o = asked(process.argv.slice(2), Object.keys(all)), ok = o.page ? pasted(all[o.area].page()) : o.send ? await send(site, o) : await practise(site, o); if (!ok) process.exitCode = 1; } catch (e) { console.error(e.message); process.exitCode = 2; }
}
