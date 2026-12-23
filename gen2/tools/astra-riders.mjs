// Riders to ride with on staging, when nobody else is there, so that a tester sees company and the world is tried with many in it:
//   node tools/astra-riders.mjs --site next --for spc_…              eight invented people join that space, and ride with whoever in it is riding
//   node tools/astra-riders.mjs --site next --for spc_… --riders 30 --minutes 20
//   node tools/astra-riders.mjs --site next --clear                  takes away any that were left, if this was stopped halfway
// They ride over real sockets, each with a sign-in of their own that's made here and kept nowhere, and they and all that was made for them go again when it ends.
// It's staging's alone, and nothing here can reach the live site. (A space's id is at the end of its address, when it's open)
import { randomBytes } from 'node:crypto'; import { setTimeout as wait } from 'node:timers/promises';
import { hashText } from '@inflite/server'; import { fork, roads, spawn, travel } from '../packages/astra/engine/alpine-course.js';
import { jsonIn, siteOf, wrangler } from './cloud.mjs';

/** Every one of them has this in front, which is how they're found again to be taken away. */
const MARK = 'acc_practicerider', NAMES = ['Maya', 'Tom', 'Ada'], MOST = 60, DAY = 864e5;

/** What was asked for, from the command line. Throws, in words, when it can't be told. */
export function asked(args) {
  const o = { site: '', space: '', riders: 8, minutes: 10, clear: false }; for (let i = 0; i < args.length; i++) { const [, name, eq] = /^--(site|for|riders|minutes|clear)(?:=(.*))?$/.exec(args[i]) ?? []; if (!name) throw new Error(`${args[i]} isn’t something this knows.`); if (name === 'clear') { o.clear = true; continue; } const v = eq ?? args[++i] ?? ''; if (name === 'site') o.site = v; else if (name === 'for') o.space = v; else { if (!/^\d{1,4}$/.test(v)) throw new Error(`Say how many after --${name}.`); o[name] = Number(v); } }
  if (o.site !== 'next') throw new Error('Say --site next. Invented people only ever ride on staging.'); if (o.clear) return o;
  if (!/^spc_[A-Za-z0-9_-]{1,80}$/.test(o.space)) throw new Error('Say whose space after --for, by its id: spc_…'); if (o.riders < 1 || o.riders > MOST) throw new Error(`From 1 to ${MOST} riders.`); if (o.minutes < 1 || o.minutes > 720) throw new Error('From 1 to 720 minutes.'); return o;
}

/** The people, each with the cookie only they have, and what puts them there. (Every value is one just made here, or was checked above) */
export async function people(n, space, now = Date.now()) {
  const all = await Promise.all(Array.from({ length: n }, async (_, i) => { const token = randomBytes(32).toString('base64url'), k = String(i + 1).padStart(3, '0'); return { account: MARK + k, name: NAMES[i % 3] + (i < 3 ? '' : ` ${Math.floor(i / 3) + 1}`), session: `ses_practicerider${k}`, token, hash: await hashText(token) }; }));
  const rows = (f) => all.map((p) => `(${f(p)})`).join(', ');
  return { all, sql: {
    identity: `INSERT INTO accounts (id, name, known, role, zone, created) VALUES ${rows((p) => `'${p.account}', '${p.name}', '${p.name.toLowerCase()}', 'guest', 'Europe/London', ${now}`)}; INSERT INTO sessions (id, hash, account, created, seen, device) VALUES ${rows((p) => `'${p.session}', '${p.hash}', '${p.account}', ${now}, ${now}, 'A practice rider'`)};`,
    core: `INSERT INTO members (space, account, name, role, joined) VALUES ${rows((p) => `'${space}', '${p.account}', '${p.name}', 'view', ${now}`)}; INSERT INTO crossings (account, area, state, started, switched) VALUES ${rows((p) => `'${p.account}', 'astra', 'on', ${now}, ${now}`)};`,
  } };
}
/** Takes them all away again, from this time or any other. */
export const away = { core: `DELETE FROM members WHERE account GLOB '${MARK}*'; DELETE FROM crossings WHERE account GLOB '${MARK}*';`, identity: `DELETE FROM accounts WHERE id GLOB '${MARK}*';` };

const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
/** One rider, on one socket, saying what the app says and as often. `tally` is what's come of them all. It gives a way to stop.
 *  They ride a route by themselves, until someone who isn't one of them is out: then they sit in a line behind them. */
export function rider(open, i, tally, { route = 'lake', every = 1300, now = () => performance.now(), ours = (id) => id.startsWith(MARK) } = {}) {
  const st = { ...spawn(route), speed: 8 + i % 5 * .3, lane: -1.5 + i % 4 }; travel(st, 30 + i * 9); let ws = null, session = '', n = 0, seq = 0, asked = 0, sent = 0, ack = 0, last = now(), tried = 1600, over = false, again, lead = null, met = 0;
  const say = (m) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); }, at = () => ({ edge: st.edge, s: st.s, dir: st.dir, speed: st.speed, pick: fork(st).choice });
  const heard = (m, t) => {
    if (m.t === 'at') { tally.answers.push(t - asked); asked = 0; tried = 1600; if (m.session) session = m.session; tally.seen = Math.max(tally.seen, m.riders.length); const them = m.riders.filter((r) => !ours(r.id)).sort((a, b) => a.id < b.id ? -1 : 1)[0]; if (them) { met++; lead = { ...st, ...them, name: st.name, pick: them.pick, at: t }; } else lead = null; }
    else if (m.t === 'no') { asked = 0; tally.no[m.code] = (tally.no[m.code] ?? 0) + 1; if (m.code === 'changed_elsewhere') session = ''; } else if (m.t === 'ack') { ack = m.ack; tally.acks.push(t - sent); } else if (m.t === 'p') tally.poses++; else if (m.t === 'bye') { tally.byes.push(m.why); if (m.why !== 'again') stop(); }
  };
  const start = () => { if (over) return; const mine = ws = open(i); mine.onopen = () => { tally.open++; asked = 0; ack = seq; }; mine.onmessage = (e) => { if (e.data !== 'pong') heard(JSON.parse(e.data), now()); }; mine.onerror = () => {}; mine.onclose = (e) => { if (ws !== mine) return; ws = null; if (over) return; tally.closed[e.code] = (tally.closed[e.code] ?? 0) + 1; again = setTimeout(start, tried); tried = Math.min(30_000, tried * 2); }; };
  start(); let due = now() + i * 37 % every;
  const tick = setInterval(() => {
    const t = now(), gone = (t - last) / 1000; last = t;
    // (behind whoever's really riding: five metres for the first, four more for each after. Close enough, they ease into place, and from anywhere else they come up from a little further back)
    if (lead && t - lead.at < 4000) { const want = 5 + i * 4, theirs = travel({ ...lead }, lead.speed * (t - lead.at) / 1000), gap = theirs.edge === st.edge && theirs.dir === st.dir ? (theirs.s - st.s) * st.dir : Infinity; if (Math.abs(gap - want) > 120) { Object.assign(st, { edge: theirs.edge, dir: theirs.dir, s: clamp(theirs.s - theirs.dir * (want + 40), 0, roads[theirs.edge].length), pick: theirs.pick }); } else st.speed = clamp(lead.speed + (gap - want) * .12, 0, 20); st.pick = theirs.pick; } else st.speed = clamp(st.speed + Math.sin(t / 7000 + i) * .02, 7, 12);
    travel(st, st.speed * gone); if (ws?.readyState !== 1) return;
    if (t >= due && !asked) { due = t + every; asked = t; say({ t: 'at', n: ++n, op: session ? 'move' : 'join', paths: 4, volcano: true, ...at(), session, sampleMs: 0, kit: [i % 10, i % 6, i % 8, i % 7, i % 10, i % 6, i % 3, i % 3], style: { build: i % 3, stature: i % 2 }, lane: st.lane, standing: false, ...i % 4 ? {} : { broadcast: { metres: Math.round(n * 12), seconds: n } } }); }
    // (one in three is always steering, as in a bunch: ten a second. The rest are steady, at two)
    if (session && ack === seq && t - sent >= (i % 3 ? 480 : 100)) { sent = t; tally.sent++; say({ t: 'p', seq: ++seq, ...at(), lane: st.lane, standing: false, coasting: false, sampleMs: 0 }); } else if (asked && t - asked > 6000) asked = 0;
  }, 50);
  const stop = () => { if (over) return; over = true; clearInterval(tick); clearTimeout(again); if (session) say({ t: 'at', n: ++n, op: 'leave', session }); ws?.close(1000); }; return { stop, st, met: () => met };
}
export const tallied = () => ({ open: 0, sent: 0, poses: 0, seen: 0, answers: [], acks: [], no: {}, closed: {}, byes: [] });
const nth = (all, p) => all.length ? Math.round(all.toSorted((a, b) => a - b)[Math.min(all.length - 1, Math.floor(all.length * p))]) : null, some = (o) => Object.entries(o).map(([k, n]) => `${k} ${n}`).join(', ');
/** What came of it, in words. */
export function words(t) {
  const lines = [`${t.answers.length} answers from the world: half within ${nth(t.answers, .5) ?? '–'} ms, all but one in twenty within ${nth(t.answers, .95) ?? '–'} ms.`, `${t.sent} poses sent and ${t.poses} received; heard back within ${nth(t.acks, .5) ?? '–'} ms, and ${nth(t.acks, .95) ?? '–'} ms.`, `The most any of them saw at once: ${t.seen}.`];
  if (Object.keys(t.no).length) lines.push(`Refused: ${some(t.no)}.`); if (Object.keys(t.closed).length) lines.push(`Closed before the end: ${some(t.closed)}.`); if (t.byes.length) lines.push(`Told goodbye: ${[...new Set(t.byes)].join(', ')}.`); return lines.join('\n');
}

/** Puts them there, has them ride, and takes them away again, whatever happens in between. */
export async function ride(site, o, { run = wrangler, say = console.log, until, open } = {}) {
  const d1 = (service, sql) => run(site, service, ['d1', 'execute', 'DB', '--remote', '--json', '--command', sql]), last = (r) => `${r.err}\n${r.out}`.trim().split('\n').slice(-8).join('\n');
  const clear = async () => { let ok = true; for (const s of ['identity', 'core']) { const r = await d1(s, away[s]); if (!r.ok) { ok = false; say(last(r)); } } say(ok ? 'The practice riders are gone.' : 'Some of the practice riders may still be there. To try again: node tools/astra-riders.mjs --site next --clear'); return ok; };
  if (site.name !== 'next') throw new Error('Invented people only ever ride on staging.'); if (o.clear) return clear();
  const there = await d1('core', `SELECT name FROM spaces WHERE id = '${o.space}'`), space = there.ok ? jsonIn(there.out)?.[0]?.results?.[0]?.name : null; if (!space) { say(there.ok ? 'There’s no such space on staging. Its id is at the end of its address, when it’s open.' : last(there)); return false; }
  const { all, sql } = await people(o.riders, o.space), tally = tallied(), riders = [];
  try {
    for (const s of ['identity', 'core']) { const r = await d1(s, `${away[s]} ${sql[s]}`); if (!r.ok) { say(last(r)); say('They couldn’t be put there.'); return false; } }
    const url = `${site.origin.replace(/^http/, 'ws')}/v2/astra/world`, dial = open ?? ((i) => new WebSocket(url, { headers: { cookie: `__Host-inflite=${all[i].token}`, origin: site.origin } })); say(`${o.riders} riders are out with ${space}, for ${o.minutes} minutes. Join a free ride with friends to see them; Ctrl+C sends them home.`);
    for (let i = 0; i < o.riders; i++) { riders.push(rider(dial, i, tally)); await wait(60); } await (until ?? wait(o.minutes * 60e3)); return tally.answers.length > 0;
  } finally { for (const r of riders) r.stop(); await wait(300); say(words(tally)); await clear(); }
}

if (import.meta.main) {
  try { const o = asked(process.argv.slice(2)), done = Promise.withResolvers(); if (!o.clear) { process.once('SIGINT', done.resolve); process.once('SIGTERM', done.resolve); } const ok = await ride(siteOf('next'), o, o.clear ? {} : { until: Promise.race([wait(o.minutes * 60e3, undefined, { ref: false }), done.promise]) }); process.exit(ok ? 0 : 1); } catch (e) { console.error(e.message); process.exit(2); }
}
