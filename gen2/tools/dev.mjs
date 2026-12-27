// InFlite 2 on this machine, remade whenever its code changes:  npm run dev -- [--port 4321] [--fresh] [--gen1[=folder]] [--status] [--no-internet]
//   It prints a link to join with, as nobody can get in without one. Everything's kept in .state/dev until --fresh.
//   --gen1          starts the first generation beside it (tools/gen1.mjs, half a minute) and prints a way in as each of its two people.
//   --status        starts the status page too (docs/status.md), two ports up, looking at this one
//   --gen1=folder   uses one that's already running: the GEN1_STATE it was started with
//   --diary --files with --gen1, one of its people has the whole invented diary, or the awkward files, as well (tools/gen1.mjs)
//   --moves=…       what may move here from it, as MOVES says it (services/live/wrangler.jsonc): diary:ask,files:ask
import { spawn } from 'node:child_process'; import { existsSync, readFileSync, rmSync, watch } from 'node:fs'; import { createServer } from 'node:http'; import { join, resolve } from 'node:path';
import { gen1Of, stack } from '../tests/e2e/stack.ts'; import { at as map, hereIs as whole } from './roads.mjs';
const root = resolve(import.meta.dirname, '..'), arg = (n) => { const i = process.argv.findIndex((a) => a === `--${n}` || a.startsWith(`--${n}=`)); if (i < 0) return null; const a = process.argv[i]; return a.includes('=') ? a.slice(a.indexOf('=') + 1) : process.argv[i + 1]?.startsWith('--') === false ? process.argv[i + 1] : ''; };
const port = Number(arg('port') || 4321), state = join(root, '.state/dev'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (!Number.isInteger(port) || port < 1024 || port > 65533) { console.error('--port is a number from 1024 to 65533.'); process.exit(1); }
if (arg('fresh') !== null) rmSync(state, { recursive: true, force: true });

/* ---- the first generation ---- */
let child = null, folder = arg('gen1');
const alive = (dir) => { try { process.kill(Number(readFileSync(join(dir, 'up'), 'utf8')), 0); return existsSync(join(dir, 'accounts.json')); } catch { return false; } };
if (folder === '') {
  folder = join(root, '.state/gen1');
  if (!alive(folder)) {
    console.log('Starting the first generation. This takes about half a minute.'); rmSync(join(folder, 'up'), { force: true });
    child = spawn(process.execPath, [join(root, 'tools/gen1.mjs'), ...(arg('fresh') === null && existsSync(join(folder, 'accounts.json')) ? ['--keep'] : []), ...['diary', 'files'].filter((f) => arg(f) !== null).map((f) => `--${f}`)], { env: { ...process.env, GEN1_STATE: folder }, stdio: ['ignore', 'ignore', 'inherit'] });
    let ended = false; child.on('exit', () => { ended = true; }); while (!alive(folder)) { if (ended) { console.error(`The first generation didn’t start. Its own words are in ${folder}/log.`); process.exit(1); } await sleep(500); }
  }
}

/* ---- this one ---- */
let now = null, busy = null, again = false;
async function start() {
  const t = Date.now(); if (now) { const was = now; now = null; await was.stop(); }
  now = await stack({ port, state, log: true, ...(arg('status') === null ? {} : { status: port + 2 }), outside: arg('no-internet') === null ? true : undefined, roads: whole() ? map : true, ...(folder ? { gen1: folder } : {}), ...(arg('moves') ? { vars: { live: { MOVES: arg('moves') } } } : {}) }); return Date.now() - t;
}
/** Made again after a change; one that doesn't build leaves nothing running until it's put right. */
function remake(why) {
  if (busy) { again = true; return; }
  busy = (async () => { do { again = false; try { console.log(`${why} changed: ready again in ${await start()} ms.`); } catch (e) { console.error(e.errors?.length ? 'That doesn’t build yet. It’ll be tried again when something changes.' : e.message); } } while (again); })().finally(() => { busy = null; });
}
try { await start(); } catch (e) { console.error(e.message); child?.kill('SIGTERM'); process.exit(1); }
const { url } = now; console.log(`\nInFlite is at ${url}\n${now.status ? `The status page is at ${now.status}\n` : ''}Join with: ${await now.invite()}`);

// (the first generation's cookie, put on this address: what being signed in to inflite.ai already is on the live site)
let door = null;
if (folder) {
  const g = gen1Of(folder), who = { [g.admin.handle]: g.admin.cookie, [g.member.handle]: g.member.cookie };
  door = createServer((q, s) => { const cookie = who[q.url.slice(1)]; s.writeHead(cookie ? 302 : 404, cookie ? { location: `${url}/signin`, 'set-cookie': `account=${cookie.replace(/^\w+=/, '')}; Path=/; HttpOnly; SameSite=Lax` } : {}).end(); }).listen(port + 1, '127.0.0.1');
  for (const h of Object.keys(who)) console.log(`As ${h}, signed in to the first generation: http://localhost:${port + 1}/${h}`);
}
console.log('');

let soon; const seen = (dir) => watch(join(root, dir), { recursive: true }, (_, f) => { if (!f || /(^|\/)(node_modules|test|gallery|\.[^/]*)(\/|$)|^(web|status)\/public(\/|$)|~$/.test(f)) return; clearTimeout(soon); soon = setTimeout(() => remake(`${dir}/${f}`), 150); });
const watching = ['app', 'packages', 'services', 'connectors'].map(seen);
// (what a crontab does on the live site: mail and messages that are waiting to leave go on the minute, and whatever is due by itself every ten)
let minutes = 0; const clock = setInterval(() => { for (const s of ['mail', 'chat', ...(now?.status ? ['status'] : [])]) void now?.tick(s).catch(() => {}); if (++minutes % 10 === 0) void now?.tick('web', '*/10 * * * *').catch(() => {}); }, 60e3);
let ending = false;
async function end() { if (ending) return; ending = true; clearInterval(clock); clearTimeout(soon); for (const w of watching) w.close(); door?.close(); await busy; await now?.stop(); if (child && child.exitCode === null) { child.kill('SIGTERM'); await new Promise((r) => child.once('exit', r)); } process.exit(0); }
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { void end(); });
