#!/usr/bin/env node
// The whole of InFlite Gen 1, locally, on fixed ports, with two linked accounts and a realistic few weeks of data.
//   node tools/gen1.mjs            starts it all, seeds it, writes <state>/accounts.json and <state>/up, stays until killed
//   node tools/gen1.mjs --keep     the same database and accounts as last time (code taken afresh from the repos)
//   node tools/gen1.mjs --no-seed  the servers alone, an empty database
//   node tools/gen1.mjs --diary    and the member has the whole invented diary too (tools/older/diary.mjs: 40 people, 260 events, 180 notes, 520 reminders, five calendars), to try moving it by hand
//   node tools/gen1.mjs --files    and the awkward files too (tools/older/files.mjs: folders in folders, an empty one, one as big as may be, earlier versions, one in the Trash), and a photo
//   node tools/gen1.mjs --from DIR  on the databases of a backup (tools/backup.mjs): ready once somebody new can join and be
//                                  let in. Nobody already in it can sign in, as the real secrets aren't here, and its files aren't put in
// In the environment: GEN1_PORT (8700, the front door; the rest are counted from it), GEN1_STATE (.state/gen1
// here), GF_ROOT, IFL_ROOT (the two repos, or worktrees of them), GEN1_HUB_ORIGINS (more of them for the account's
// HUB_ORIGINS, comma-separated: where a Gen 2 page may be spoken for), GEN1_REGISTRY (wrangler's dev registry: default
// <state>/registry), GEN1_ROUTES ("next.ifl.test=8900,…": more hosts the front door passes on, to a Gen 2 Worker's
// port, so its page is at http://next.ifl.test:8700 with the account's cookie), GEN1_VARS ("K=V;K=V": more variables for the apps' Worker).
// GEN1_DOORS ("home,weather"): steps of tools/doors.mjs that are laid, so InFlite 2 answers at those addresses, the holes in them
// left to Gen 1 as they are live, with GEN1_GEN2 ("web=8900,doors=8901"): the ports it answers at. <state>/doors holds the same
// list, and is read again for each thing asked: write in it to switch and to go back while it runs (an empty file is nothing laid).
// Nothing is written in the repos: both are copied to <state>/src first (node_modules linked), as the build rewrites
// two of GF's files while it runs. Stop it with SIGTERM or SIGINT: it stops only what it started.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync, renameSync } from 'node:fs';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import http from 'node:http';
import net from 'node:net';
import { stepsOf, whose, ZONE } from './doors.mjs';

const arg = new Set(process.argv.slice(2)), E = process.env, from = arg.has('--from') ? process.argv[process.argv.indexOf('--from') + 1] : null;
if (arg.has('--from') && !existsSync(`${from}/manifest.json`)) { console.error('Say which backup: --from DIR, one that tools/backup.mjs opened.'); process.exit(2); }
const P = Number(E.GEN1_PORT || 8700), S = E.GEN1_STATE || new URL('../.state/gen1', import.meta.url).pathname;
const IFL0 = E.IFL_ROOT || new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), GF0 = E.GF_ROOT || `${IFL0}/../georgefarrowgreen`;
const REG = E.GEN1_REGISTRY || `${S}/registry`, keep = !from && arg.has('--keep') && existsSync(`${S}/gf`);
const port = { front: P, site: P + 1, hub: P + 2, mail: P + 3, typing: P + 4,
  account: P + 11, chat: P + 12, weather: P + 13, fitness: P + 14, finance: P + 15, email: P + 16, auth: P + 17, ifl: P + 18,
  insSite: P + 21, insHub: P + 22, insMail: P + 23, insTyping: P + 24,
  push: P + 31, resend: P + 32, giphy: P + 33, wx: P + 34, pwned: P + 35, markets: P + 36, meteo: P + 37 };
const GF = `${S}/src/georgefarrowgreen`, IFL = `${S}/src/inflite`, L = (n) => `http://127.0.0.1:${n}`, at = (h) => `http://${h}.ifl.test:${P}`, HUB = `http://ifl.test:${P}`;
const GEN2_KEY = E.GEN2_KEY || 'gen2-test-key-for-local-tests-only-0123456789';   // (functions/_gen2.js, X-Gen2-Key: at least 32 characters)
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const env = { ...E, WRANGLER_SEND_METRICS: 'false', WRANGLER_REGISTRY_PATH: REG, CI: '1' };
for (const p of Object.values(port)) await new Promise((ok, no) => { const s = net.createServer(); s.once('error', () => no(new Error(`port ${p} is in use: stop what holds it, or set GEN1_PORT`))); s.listen(p, '127.0.0.1', () => s.close(ok)); });

// ---- what's started, and stopping it (each in a process group of its own) ----
const kids = []; let stopping = false;
function stop(code = 0) {
  if (stopping) return; stopping = true; rmSync(`${S}/up`, { force: true });
  for (const k of kids) { try { process.kill(-k.pid, 'SIGTERM'); } catch (_) {} }
  setTimeout(() => { for (const k of kids) { try { process.kill(-k.pid, 'SIGKILL'); } catch (_) {} } process.exit(code); }, 2000);
}
for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(s, () => stop(0));
process.on('uncaughtException', (e) => { console.error(e); stop(1); }); process.on('unhandledRejection', (e) => { console.error(e); stop(1); });
/** How a log ends: a backup's proof takes its folder away with it, so what went wrong is said too. */
const ends = (name) => { try { return readFileSync(`${S}/log/${name}.log`, 'utf8').replace(/\x1b\[[0-9;]*m/g, '').split('\n').filter((l) => l.trim()).slice(-12).join('\n'); } catch (_) { return ''; } };
function start(name, cmd, args, cwd) {
  const f = openSync(`${S}/log/${name}.log`, 'a'), k = spawn(cmd, args, { cwd, detached: true, stdio: ['ignore', f, f], env });
  kids.push(k); k.on('exit', (c) => { if (!stopping) { console.error(`${ends(name)}\n${name} stopped (${c}): see ${S}/log/${name}.log`); stop(1); } }); return k;
}
const run = (name, cmd, args, cwd) => { const f = openSync(`${S}/log/${name}.log`, 'a'), r = spawnSync(cmd, args, { cwd, stdio: ['ignore', f, f], env }); if (r.status !== 0) throw new Error(`${ends(name)}\n${name} failed: see ${S}/log/${name}.log`); };

// ---- the copies ----
mkdirSync(S, { recursive: true });
for (const d of ['src', 'log', 'up', ...(keep ? [] : ['gf', 'ifl', 'mailbox', 'live', 'registry', 'accounts.json'])]) rmSync(`${S}/${d}`, { recursive: true, force: true });
for (const d of ['log', 'box', 'registry', 'src/georgefarrowgreen', 'src/inflite']) mkdirSync(`${S}/${d}`, { recursive: true });
log('copying the two repos to', `${S}/src`);
const copy = (from, to, skip = []) => { const r = spawnSync('bash', ['-c', `tar -C "$1" --exclude=.git --exclude=node_modules --exclude=.wrangler --exclude=.state ${skip.map((x) => `--exclude='${x}'`).join(' ')} -cf - . | tar -C "$2" -xf -`, 'x', from, to]); if (r.status) throw new Error(String(r.stderr)); };
copy(GF0, GF); copy(IFL0, IFL, ['./gen2']);
for (const [a, b] of [[`${GF0}/.tools/tests/node_modules`, `${GF}/.tools/tests/node_modules`], [`${IFL0}/node_modules`, `${IFL}/node_modules`], [`${IFL0}/email/node_modules`, `${IFL}/email/node_modules`]]) if (existsSync(a)) symlinkSync(a, b);
const edit = (f, fn) => { const was = readFileSync(f, 'utf8'), now = fn(was); if (now === was) log(`(nothing changed in ${f}: has it moved on?)`); writeFileSync(f, now); };
for (const [f, a, b] of [['pushmock', 8798, port.push], ['mailmock2', 8799, port.resend], ['giphymock', 8797, port.giphy], ['weathermock', 8796, port.wx], ['pwnedmock', 8795, port.pwned], ['marketsmock', 8801, port.markets]]) edit(`${GF}/.tools/tests/mocks/${f}.mjs`, (t) => t.replaceAll(`listen(${a}`, `listen(${b}`));
edit(`${IFL}/today/src/roof.js`, (t) => t.replaceAll('email.ifl.test:8788', `email.ifl.test:${P}`));   // (the one address it knows the tests' Mail by)
const WR = `${GF}/.tools/tests/node_modules/.bin/wrangler`, WR2 = existsSync(`${IFL}/node_modules/.bin/wrangler`) ? `${IFL}/node_modules/.bin/wrangler` : WR;

// ---- the stand-ins for the outside world ----
const M = `${GF}/.tools/tests/mocks`; writeFileSync(`${S}/box/mode`, 'ok');
start('push', process.execPath, [`${M}/pushmock.mjs`, `${S}/box/push.jsonl`], S);
start('resend', process.execPath, [`${M}/mailmock2.mjs`, `${S}/box/email.jsonl`, `${S}/box/mode`], S);
start('giphy', process.execPath, [`${M}/giphymock.mjs`, `${M}/giphy`, `${S}/box/giphy.jsonl`], S);
start('wx', process.execPath, [`${M}/weathermock.mjs`, `${S}/box/wx.jsonl`], S);
start('pwned', process.execPath, [`${M}/pwnedmock.mjs`, `${S}/box/pwned.jsonl`], S);
start('markets', process.execPath, [`${M}/marketsmock.mjs`, `${S}/box/markets.jsonl`], S);
const F = await import(pathToFileURL(`${M}/wxappdata.mjs`));
// (a Garmin for whoever gives it this key: a short ride every other hour, more of them than the older Fitness will name at once)
const WATCH = { key: 'test-garmin-personal-api-key', token: `x.${Buffer.from(JSON.stringify({ sub: 'watch', exp: Math.round(Date.now() / 1000) + 86400 })).toString('base64url')}.x`, rides: Array.from({ length: 56 }, (_, i) => ({ id: 5001 + i, start: Math.floor(Date.now() / 1000) * 1000 - (2 + (55 - i) * 2) * 36e5 })) };
async function watch(q, s, u) {
  const { fileOf } = await import('./older/rides.mjs'), { zipped } = await import('./older/fitness.mjs'), say = (code, body, type) => { s.writeHead(code, { 'Content-Type': type }); s.end(body); }, data = (x) => say(200, JSON.stringify(x), 'application/json');
  if (u.pathname.endsWith('/personal-api-key/token')) return q.headers.authorization === `ApiKey ${WATCH.key}` ? say(200, WATCH.token, 'text/plain') : say(401, '', 'text/plain'); if (q.headers.authorization !== `Bearer ${WATCH.token}`) return say(401, '{}', 'application/json');
  const day = (t) => new Date(t).toISOString().slice(0, 10), last = day(Date.now() - 2 * 36e5), one = /^\/download-service\/files\/activity\/(\d+)$/.exec(u.pathname), r = one && WATCH.rides.find((x) => String(x.id) === one[1]);
  if (r) return say(200, Buffer.from(zipped(`${r.id}_ACTIVITY.fit`, await fileOf({ start: r.start, sport: 'ride', secs: 300, watts: 170, beats: 140, every: 5 }))), 'application/zip');
  if (u.pathname.includes('/activities/search/')) return data(Number(u.searchParams.get('start')) ? [] : WATCH.rides.filter((x) => day(x.start) >= u.searchParams.get('startDate') && day(x.start) <= u.searchParams.get('endDate')).map((x) => ({ activityId: x.id, activityName: `By the watch ${x.id}`, startTimeGMT: new Date(x.start).toISOString().slice(0, 19).replace('T', ' '), activityType: { typeKey: 'road_biking' }, duration: 300 })));
  if (u.pathname.startsWith('/hrv-service/')) return data({ hrvSummaries: [{ calendarDate: last, lastNightAvg: 61 }] }); return data([]);
}
http.createServer((q, s) => {   // Open-Meteo, MeteoAlarm, the Environment Agency, the aviation reports
  const u = new URL(q.url, 'http://x'), send = (o) => { s.writeHead(200, { 'Content-Type': 'application/json' }); s.end(JSON.stringify(o)); };
  if (/^\/(personalapitoken|activitylist|download|hrv|sleep|usersummary)-service\//.test(u.pathname)) return void watch(q, s, u).catch((e) => { s.writeHead(500); s.end(String(e)); });
  try {
    if (u.pathname === '/v1/forecast') { const n = (u.searchParams.get('latitude') || '').split(',').length, f = F.forecast(Date.now(), { rainIn: 90 });
      if (u.searchParams.get('timeformat') === 'unixtime') for (const k of ['minutely_15', 'hourly', 'daily']) if (f[k]?.time) f[k].time = f[k].time.map((x) => (typeof x === 'string' ? Date.parse(x.length === 10 ? x + 'T00:00Z' : x + 'Z') / 1000 : x));
      return send(n > 1 ? Array(n).fill(f) : f); }
    if (u.pathname.startsWith('/api/v1/warnings/feeds-')) return send({ warnings: [] });
    if (u.pathname === '/flood-monitoring/id/floods') return send({ items: [] });
    if (u.pathname === '/api/data/stationinfo') return send([]);
  } catch (e) { s.writeHead(500); return s.end(String(e)); }
  s.writeHead(404); s.end();
}).listen(port.meteo, '127.0.0.1');

// ---- one front door, by Host, and a port for each address (a Worker's fetch can't choose its Host) ----
const agent = new http.Agent({ keepAlive: true, maxSockets: 128 });
const more = Object.fromEntries((E.GEN1_ROUTES || '').split(',').filter(Boolean).map((x) => x.split('=')).map(([h, p]) => [h, Number(p)]));
const gen2 = Object.fromEntries((E.GEN1_GEN2 || '').split(',').filter(Boolean).map((x) => x.split('=')).map(([w, p]) => [`inflite2-${w}`, Number(p)]));
const laid = () => { let t; try { t = readFileSync(`${S}/doors`, 'utf8'); } catch (_) { t = E.GEN1_DOORS || ''; } return t.split(/[\s,]+/).filter((s) => stepsOf('live').includes(s)); };
/** The port of the InFlite 2 Worker that answers there now, as live's table has it, or null when it's Gen 1's. One that was given no port is nobody's (1 is never listened at). */
const door = (h, url) => { const w = h.endsWith('ifl.test') ? whose('live', `https://${h.replace(/ifl\.test$/, ZONE)}${url}`, laid()) : null; return w && (gen2[w] || 1); };
for (const s of (E.GEN1_DOORS || '').split(',').filter(Boolean)) if (!stepsOf('live').includes(s)) throw new Error(`GEN1_DOORS: there’s no step called ${s}`);
const where = (host, url = '/') => { const h = String(host || '').split(':')[0]; return more[h] || door(h, url) || (h === 'ifl.test' ? port.hub : h === 'email.ifl.test' ? port.mail : port.site); };
function pass(to, host) {
  const srv = http.createServer((q, s) => {
    const h = host || q.headers.host, out = http.request({ host: '127.0.0.1', port: to || where(h, q.url), method: q.method, path: q.url, agent, headers: { ...q.headers, host: h } }, (r) => { s.writeHead(r.statusCode, r.statusMessage, r.rawHeaders); r.pipe(s); });
    out.on('error', () => { if (!s.headersSent) s.writeHead(502, { 'Content-Type': 'text/plain' }); s.end('Gen 1 isn’t answering there'); }); s.on('close', () => out.destroy()); q.pipe(out);
  });
  srv.on('upgrade', (q, sock, head) => {
    const h = host || q.headers.host, up = net.connect(to || where(h, q.url), '127.0.0.1', () => { up.write(`${q.method} ${q.url} HTTP/1.1\r\n` + Object.entries({ ...q.headers, host: h }).map(([k, v]) => `${k}: ${v}\r\n`).join('') + '\r\n'); up.write(head); sock.pipe(up).pipe(sock); });
    up.on('error', () => sock.destroy()); sock.on('error', () => up.destroy());
  });
  return srv;
}
pass().listen(port.front, '127.0.0.1');
for (const a of ['account', 'chat', 'weather', 'fitness', 'finance', 'auth']) pass(port.site, `${a}.ifl.test:${P}`).listen(port[a], '127.0.0.1');
pass(port.mail, `email.ifl.test:${P}`).listen(port.email, '127.0.0.1');
pass(port.hub, `ifl.test:${P}`).listen(port.ifl, '127.0.0.1');

// ---- the Workers ----
const vars = (o) => Object.entries(o).flatMap(([k, v]) => ['--var', `${k}:${v}`]), dev = (p, i, d) => ['--port', String(p), '--inspector-port', String(i), '--show-interactive-dev-session=false', '--persist-to', `${S}/${d}`];
const CFG = '.tools/workers/dist/wrangler.test.json', host = (h, l = true) => `${l ? `${h}.localhost,` : ''}${h}.ifl.test`;
log('building the apps’ Worker');
run('build', process.execPath, [`${GF}/.tools/workers/build.mjs`], GF);
{ const c = JSON.parse(readFileSync(`${GF}/wrangler.worker.jsonc`, 'utf8').replace(/^\s*\/\/.*$/gm, ''));
  delete c.routes; delete c.$schema; c.main = '../site.js'; c.assets.directory = '../../..'; c.d1_databases[0].migrations_dir = '../../../migrations';
  writeFileSync(`${GF}/${CFG}`, JSON.stringify(c, null, 1)); }
const back = from ? { ...await import('./backup.mjs'), made: JSON.parse(readFileSync(`${from}/manifest.json`, 'utf8')) } : null;
/** Puts one of the backup's databases where wrangler keeps this one: it's made empty by asking it something, then filled as it lies there. */
const restore = async (what, name, bin, args, dir, cwd) => { if (!back) return; log(`putting back ${what}`); run(`restore-${dir}`, bin, ['d1', 'execute', ...args, '--local', '--persist-to', `${S}/${dir}`, '--command', 'SELECT 1'], cwd); await back.fill(back.kept(`${S}/${dir}/v3/d1`), from, name); };
await restore('the accounts', 'bio-db', WR, ['bio-db', '-c', CFG], 'gf', GF);
run('migrate', WR, ['d1', 'migrations', 'apply', 'bio-db', '--local', '-c', CFG, '--persist-to', `${S}/gf`], GF);
start('typing', WR, ['dev', ...dev(port.typing, port.insTyping, 'live')], `${GF}/workers/live`);
start('site', WR, ['dev', '-c', CFG, ...dev(port.site, port.insSite, 'gf'), ...vars({
  RESEND_API_KEY: 'test-key', PIGEON_FROM: 'noreply@georgefarrowgreen.com', PIGEON_ADMIN_EMAIL: 'owner@example.com', RESEND_API_URL: `${L(port.resend)}/emails`, PIGEON_PUSH_URL: `${L(port.push)}/push`, EMAIL_DELIVERY_TEST_INBOXES: 'delivery@example.net',
  PIGEON_TICK_SECRET: 'tick-test-secret', WX_TRAFFIC_TICK: '0', GIPHY_API_KEY: 'giphy-test-key', GIPHY_API_URL: L(port.giphy), GIPHY_MEDIA_URL: L(port.giphy),
  WEATHER_URL: L(port.wx), MET_URL: L(port.wx), SWPC_URL: L(port.wx), EONET_URL: L(port.wx), ENSEMBLE_URL: L(port.wx), PIGEON_OPEN_SIGNUP: '1',
  CHAT_HOST: host('chat'), WEATHER_HOST: host('weather'), FITNESS_HOST: host('fitness'), MARKETS_HOST: host('finance'), ACCOUNT_HOST: host('account'), AUTH_HOST: host('auth', false),
  MARKETS_DATA: L(port.markets), MARKETS_PAGE: L(port.markets), MARKETS_TTL: '0', ACCOUNT_SITE: 'gfg.test', APPS_SITE: 'ifl.test', PASSKEY_SITE: 'ifl.test',
  WXAPP_URL: L(port.meteo), RAINVIEWER_URL: L(port.meteo), AWC_URL: L(port.meteo), METEOALARM_URL: L(port.meteo), NWS_URL: L(port.meteo), EA_URL: L(port.meteo), WARN_TTL: '0', PWNED_URL: L(port.pwned),
  GARMIN_API: L(port.meteo), STRAVA_API: L(port.meteo), STRAVA_CLIENT_ID: '4242', STRAVA_CLIENT_SECRET: 'test-strava-secret-for-local-tests', PIGEON_PEPPER: 'test-pepper-for-local-tests-only', PIGEON_COUNT_DB: '1', WX_NET_DAY: '1000',
  HUB_KEY: 'hub-test-key', HUB_ORIGINS: [HUB, E.GEN1_HUB_ORIGINS].filter(Boolean).join(','), HUB_PUSH: '1', TODAY_TEST_AT: '1', MAIL_KEY: 'mail-test-key', MAIL_VIA: L(port.email), GEN2_KEY,
  PIGEON_TEST_PIGEONS: '0', PIGEON_STREAK_ANYTIME: '0', ...Object.fromEntries((E.GEN1_VARS || '').split(';').filter(Boolean).map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)])) })], GF);
mkdirSync(`${IFL}/.wrangler`, { recursive: true });
writeFileSync(`${IFL}/.wrangler/test.toml`, readFileSync(`${IFL}/wrangler.toml`, 'utf8').replace(/^(?:routes|TODAY_AS) = .*$/gm, '')
  .replace(/^\[\[(?:env\.next\.)?services\]\]\nbinding = "MAIL"\nservice = "inflite-email"\n/gm, '').replace(/^main = "today\//m, 'main = "../today/').replace(/^directory = "\.\/today\//m, 'directory = "../today/').replace(/^(\s*migrations_dir = ")(?!\.\.)(?:\.\/)?/gm, '$1../'));
await restore('Today', 'inflite-atlas-production', WR2, ['HIVE_DB', '-c', '.wrangler/test.toml'], 'ifl', IFL); await restore('Mail', back?.made.mailbox, WR2, ['DB', '-c', 'wrangler.jsonc'], 'mailbox', `${IFL}/email`);
run('hive', WR2, ['d1', 'migrations', 'apply', 'HIVE_DB', '--local', '-c', '.wrangler/test.toml', '--persist-to', `${S}/ifl`], IFL);
start('hub', WR2, ['dev', '-c', '.wrangler/test.toml', ...dev(port.hub, port.insHub, 'ifl'), ...vars({ ACCOUNT_ORIGIN: L(port.account), AUTH_ORIGIN: at('auth'), MAIL_ORIGIN: at('email'), MAIL_VIA: L(port.email),
  CHAT_ORIGIN: at('chat'), CHAT_VIA: L(port.chat), WEATHER_ORIGIN: at('weather'), WEATHER_VIA: L(port.weather), FITNESS_ORIGIN: at('fitness'), FITNESS_VIA: L(port.fitness), MARKETS_ORIGIN: at('finance'), MARKETS_VIA: L(port.finance),
  HUB_KEY: 'hub-test-key', TEST_AT: '1', ROOF_MAIL: '1', ROOF_MARKETS: '1', ROOF_FITNESS: '1', ROOF_CHATS: '1' })], IFL);
start('mail', WR2, ['dev', '-c', 'wrangler.jsonc', ...dev(port.mail, port.insMail, 'mailbox'), '--local-upstream', `email.ifl.test:${P}`, ...vars({ ACCOUNT_ORIGIN: L(port.account), HUB_ORIGIN: HUB, MAIL_KEY: 'mail-test-key', PUSH_URL: `${L(port.push)}/push`, HUB_API_TEST: '1' })], `${IFL}/email`);
log('waiting for the Workers');
const up = async (u) => { try { return (await fetch(u, { signal: AbortSignal.timeout(8000) })).status < 500; } catch (_) { return false; } };
const need = [...['account', 'chat', 'weather', 'fitness', 'finance', 'email', 'ifl'].map((a) => `${L(port[a])}/version`), `${L(port.mail)}/`];
for (let i = 0, left = need; left.length; i++) { const r = await Promise.all(left.map(up)); left = left.filter((_, j) => !r[j]); if (!left.length) break; if (i > 180) throw new Error('not up after three minutes: ' + left.join(' ')); await sleep(1000); }
await fetch(`${L(port.wx)}/mode`, { method: 'POST', body: '{"speed":0,"down":false,"pattern":"","kp":2,"eonet":[]}' });
log('up:', HUB, `(connect to 127.0.0.1:${P})`);

// ---- asking it, as each address ----
export function ask(h, path, { method = 'GET', body, cookie, token, ip, headers = {}, raw } = {}) {
  const data = raw ?? (body === undefined ? null : Buffer.from(JSON.stringify(body)));
  return new Promise((ok, no) => {
    const q = http.request({ host: '127.0.0.1', port: P, path, method, agent: false, headers: { Host: h, Origin: `http://${h}`, ...(data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}), ...(cookie ? { Cookie: cookie } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(ip ? { 'CF-Connecting-IP': ip } : {}), ...headers } }, (r) => {
      const a = []; r.on('data', (c) => a.push(c)); r.on('end', () => { const t = Buffer.concat(a).toString(); let j = null; try { j = JSON.parse(t); } catch (_) {} ok({ s: r.statusCode, j, t, cookie: (r.headers['set-cookie'] || []).map((x) => x.split(';')[0]).find((x) => /^(__Secure-)?account=./.test(x)) || null }); });
    }); q.on('error', no); q.end(data || undefined);
  });
}
const H = (a) => `${a}.ifl.test:${P}`, IF = `ifl.test:${P}`;
const good = (what, r, ...codes) => { if (!(codes.length ? codes : [200, 201]).includes(r.s)) throw new Error(`${what}: ${r.s} ${r.t.slice(0, 400)}`); return r.j; };
const sql = (q) => { for (let i = 0; ; i++) { const r = spawnSync(WR, ['d1', 'execute', 'bio-db', '--local', '-c', CFG, '--persist-to', `${S}/gf`, '--json', '--command', q], { cwd: GF, env, encoding: 'utf8' }); if (r.status === 0) return JSON.parse(r.stdout.slice(r.stdout.indexOf('[')))[0].results; if (i > 8) throw new Error(`sql: ${r.stderr || r.stdout}`); spawnSync('sleep', ['0.5']); } };

const { E2E } = await import(pathToFileURL(`${GF}/pigeon/crypto.js`)), { padPayload } = await import(pathToFileURL(`${GF}/pigeon/cards.js`));
const hex = () => randomBytes(16).toString('hex'), op = () => randomBytes(18).toString('base64url'), DAY = 864e5, TZ = 'Europe/London';
async function account({ name, handle, email, password, ip }) {
  const id = await E2E.newIdentity(), salt = E2E.newSalt(), k = await E2E.fromPassword(password, salt);
  const r = await ask(H('auth'), '/api/account/signup', { method: 'POST', ip, body: { name, handle, email, salt, proof: k.proof, vault: await E2E.lock(k.lockKey, { ecdh: id.privJwk }), pub: id.pub } });
  good(`${name}'s account`, r, 201); if (!r.cookie) throw new Error('no cookie');
  const word = randomBytes(32).toString('base64url'), h = good('hand-back', await ask(H('auth'), '/api/account/handback', { method: 'POST', ip, cookie: r.cookie, body: { app: 'inflight', ask: createHash('sha256').update(word).digest('base64url'), box: 'x'.repeat(48) } }));
  const c = good('chat', await ask(H('chat'), '/api/pigeon/handback', { method: 'POST', ip, body: { code: h.code, verifier: word } }));
  return { id: c.me.id, name, handle, email, password, cookie: r.cookie, chatToken: c.token, privJwk: id.privJwk, pub: id.pub, ip };
}
const chat = (a, path, o = {}) => ask(H('chat'), `/api/pigeon/${path}`, { ip: a.ip, token: a.chatToken, ...o });
const hub = (a, path, o = {}) => ask(IF, path, { ip: a.ip, cookie: a.cookie, ...o, headers: { 'X-Inflite': '1', 'X-Inflite-Owner': a.id, 'X-Inflite-Files-Owner': a.id, 'X-Inflite-Route-Owner': a.id, ...(o.headers || {}) } });
const day0 = (() => { const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()); return Date.parse(`${p}T00:00:00Z`) - offset(Date.parse(`${p}T12:00:00Z`)); })();
function offset(t) { const o = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(t).map((x) => [x.type, Number(x.value)])); return Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute) - t; }
const when = (d, h, m = 0) => day0 + d * DAY + (h * 60 + m) * 6e4, ymd = (d) => new Date(day0 + d * DAY + 12 * 36e5).toISOString().slice(0, 10);

/** Fitness as someone has it who has used it for years: files from each place in each kind, one packed, one cut short, one of 25 MB; numbers, nights, a plan changed by hand, a session asked for and what they said of it, and outings. */
async function rider(a, friend) {
  const { fileOf, sumOf, unusual, clock, dayOf, keyOf } = await import('./older/rides.mjs'), { settle } = await import('./older/fitness.mjs'), now = Date.now(), kept = new Map(), fit = async (what, path, method, body) => good(what, await hub(a, `/api/fitness/${path}`, { method, body }));
  settle({ now: () => now, put: (k, v) => kept.set(k, v) }, 'maya'); const { data } = kept.get('me/maya'), day = (d) => dayOf(clock(now, d, 12));
  // (a session she's put on today herself, the one her phone tells below: her own week has a day off in it, and on that one there'd be nothing to start)
  data.swaps[keyOf(now, 0)] = 'rh:endurance:45';
  await fit('Maya’s record', 'me', 'PUT', { base: (await fit('Maya’s Fitness', 'me')).ver || 0, data });
  for (const o of unusual(now)) {
    const kind = o.kind ?? 'fit', meta = { id: o.id, start: o.start, sport: o.sport, indoor: false, name: o.name, device: o.device ?? 'Garmin Edge 840', file: `${o.id}.${kind}`, type: kind, sum: sumOf(o, { ftp: 245, lthr: 168, runPace: 292, css: 112 }) }, f = new FormData(); f.set('meta', JSON.stringify(meta)); f.set('file', new Blob([await fileOf(o)]), meta.file);
    const form = new Response(f), r = good(`Maya’s ${o.name}`, await hub(a, '/api/fitness/acts', { method: 'POST', raw: Buffer.from(await form.arrayBuffer()), headers: { 'Content-Type': form.headers.get('Content-Type') } })); if (!r.kept) throw new Error(`Maya’s ${o.name} wasn’t kept`);
  }
  await fit('what she thought of it', 'acts/i-packed/review', 'PUT', { base: 0, review: { workoutId: 'rh:threshold:60:3', effort: 7, notes: 'The second one hurt.' } });
  const { key } = await fit('her nights’ key', 'health/key', 'POST', {}); for (const n of kept.get('well/maya').health.slice(0, 5)) good('a night', await ask(IF, `/api/fitness/health/${key}`, { method: 'POST', ip: a.ip, body: { day: n.day, hrv: n.hrv, rhr: n.rhr, sleep: `${n.sleep} s` } }));
  // (the week as her phone works it out: today's, a day off she asked for, her own, and the event)
  const own = data.workouts[0], card = (id, name, kind, secs, steps) => ({ state: 'session', id, sport: 'ride', name, kind, secs, tss: Math.round(secs / 60), hard: false, why: 'Steady work that builds the week.', steps }), easy = [[600, .5, .65], [1800, .68, .68], [300, .6, .45]];
  await fit('her week', 'today', 'POST', { tz: TZ, units: 'metric', days: { [day(0)]: card('rh:endurance:45', 'Endurance 45 min', 'Endurance', 2700, easy), [day(1)]: { state: 'rest', why: 'A day off lets the work settle.' }, [day(2)]: card(own.id, own.name, own.kind, 2820, [[600, .5, .7], [300, 1, 1], [180, .5, .5], [300, 1, 1], [180, .5, .5], [300, 1, 1], [180, .5, .5], [300, 1, 1], [180, .5, .5], [300, .6, .45]]), [day(3)]: card('rh:endurance:45', 'Endurance 45 min', 'Endurance', 2700, easy) } });
  await fit('an hour of her own', 'time', 'PUT', { day: day(3), start: clock(now, 3, 6, 30), stop: clock(now, 3, 7, 30), tz: TZ });
  const asked = { ftp: 245, objective: 'threshold', workout: { id: 'r2:threshold:3:600', family: 'threshold', sport: 'ride', kind: 'Threshold', name: 'Three tens', steps: [{ kind: 'warmup', secs: 600, from: .5, to: .7 }, ...[0, 1, 2].flatMap(() => [{ kind: 'work', secs: 600, from: .97 }, { kind: 'rest', secs: 300, from: .55 }]), { kind: 'cooldown', secs: 300, from: .6, to: .45 }], dose: { reps: 3, work: 600, recovery: 300, intensity: .97 } } };
  const { record } = await fit('a session asked for yesterday', 'rhythm2/prescriptions', 'POST', { ...asked, day: day(-1) }); await fit('what she said of it', 'rhythm2/feedback', 'POST', { id: record.id, revision: record.revision, completion: 'skipped', reason: 'fatigue', effort: 0 }); await fit('today’s', 'rhythm2/prescriptions', 'POST', { ...asked, day: day(0) });
  // Outings a friend arranged: one in her calendar, one she's going to with its way round, one she isn't, and one that's been. (A way round comes of a planned route, and one that's been can't be arranged, so those two are put straight in.)
  const club = async (who, op, b = {}) => good(op, await hub(who, '/api/fitness/social', { method: 'POST', body: { op, owner: who.id, ...b } })); await club(friend, 'enable'); await club(a, 'enable'); const c = (await club(friend, 'createClub', { name: 'Southdown Riders', place: 'Lewes', about: '', sport: 'ride', goal: 400 })).id;
  const going = async (title, d, how) => { const e = await club(friend, 'createEvent', { club: c, title, place: 'Lewes station', description: 'A stop half way.', sport: 'ride', pace: 'Steady', start: clock(now, d, 9), end: clock(now, d, 12), distance: 41000 }); if (how) await club(a, 'join', { id: e.id, calendar: how === 'calendar', timezone: TZ }); return e.id; };
  await going('Beacon and back', 6, 'calendar'); const long = await going('Sunday’s long one', 8, 'yes'), been = await going('Last week’s', 10, 'yes'); await going('Not for her', 9);
  const line = Array.from({ length: 80 }, (_, i) => [.01 + .04 * Math.sin(i / 80 * 2 * Math.PI), 50.87 + .03 * (1 - Math.cos(i / 80 * 2 * Math.PI))].map((x) => Math.round(x * 1e5) / 1e5));
  sql(`INSERT INTO fs_tracks (outing, coords) VALUES ('${long}', '${JSON.stringify(line)}'); UPDATE fs_outings SET start = ${clock(now, -7, 9)}, end = ${clock(now, -7, 12)} WHERE id = '${been}'`);
}

/** Astra as she has it who has ridden it a while: a garage changed three times, a road of her own, times on four courses, one of them for anyone to see, and events a friend holds: one to come and one over. */
async function rides3d(a, friend) {
  const { garage, road, run } = await import('./older/astra.mjs'), at = async (who, what, path, body) => good(what, await hub(who, `/api/fitness/${path}`, { method: 'POST', body })); let { revision } = good('Maya’s garage', await hub(a, '/api/fitness/astra-setup'));
  for (const bike of [8.8, 8, 7.4]) ({ revision } = await at(a, 'Maya’s garage', 'astra-setup', { revision, setup: garage(bike) })); await at(a, 'Maya’s road', 'astra-road', { revision: 0, road: road() });
  for (const [course, secs, scope] of [['lake', 2412.6, 'friends'], ['summit4', 2951, 'friends'], ['moor', 4020.3, 'friends'], ['riviera', 2480, 'public']]) await at(a, `Maya’s time on ${course}`, 'astra', { op: 'share', course, scope, trace: run(course, secs).trace });
  await at(friend, 'an event in Astra', 'astra', { op: 'create', kind: 'race', scope: 'public', title: 'Sunday on the lake', course: 'lake', start: Date.now() + 4 * DAY }); const { id } = await at(friend, 'one that’s over', 'astra', { op: 'create', kind: 'race', scope: 'public', title: 'Last week’s', course: 'lake', start: Date.now() + DAY }); sql(`UPDATE fs_astra_events SET start = ${Date.now() - 2 * DAY} WHERE id = '${id}'`);
}

async function seed() {
  log('seeding: three accounts');
  const admin = await account({ name: 'Ada Admin', handle: 'ada', email: 'owner@example.com', password: 'correct-horse-ada-1', ip: '203.0.113.10' });
  const member = await account({ name: 'Max Member', handle: 'max', email: 'max@example.com', password: 'correct-horse-max-1', ip: '203.0.113.20' });
  sql(`INSERT OR REPLACE INTO pg_meta (k, v) VALUES ('admin_user', '${admin.id}'); INSERT OR IGNORE INTO pg_passkeys (id, user_id, public_key, alg, created_at) VALUES ('admin-test-key', '${admin.id}', 'x', -7, ${Date.now()}); UPDATE pg_users SET email_ok = 1`);
  // friends, a place each, and a few messages, sealed as Chat seals them
  good('asked', await chat(admin, 'friends', { method: 'POST', body: { handle: 'max' } }));
  good('accepted', await chat(member, 'friends-respond', { method: 'POST', body: { id: admin.id, accept: true } }));
  good('place', await chat(admin, 'me', { method: 'PATCH', body: { lat: 51.5, lon: -0.12, place: 'London' } })); good('place', await chat(member, 'me', { method: 'PATCH', body: { lat: 51.45, lon: -2.59, place: 'Bristol' } }));
  const sent = [];
  const say = async (from, to, t) => { const id = randomUUID(), base = await E2E.pair(await E2E.importPriv(from.privJwk), to.pub);
    sent.push(good('message', await chat(from, 'messages', { method: 'POST', body: { id, to: to.id, instant: true, ct: await E2E.seal(base, { id, from: from.id, to: to.id, type: 'msg' }, padPayload({ t })) } })).message?.id); await sleep(30); };
  await say(member, admin, 'Morning! Still on for the ride on Saturday?'); await say(admin, member, 'Yes. Nine at the bridge, the flat route.'); await say(member, admin, 'Perfect. I’ll bring the spare tube.'); await say(member, admin, 'And cake.');
  const out = { admin, member };
  for (const a of [admin, member]) {
    const mine = a === admin, rec = async (kind, value) => { const id = hex(); return good(`${kind} ${value.title}`, await hub(a, '/api/organise/record', { method: 'PUT', body: { kind, id, version: 0, operationId: hex(), value, deleted: false } })).record; };
    const p1 = await rec('people', { title: mine ? 'Priya Shah' : 'Tom Reid', email: mine ? 'priya@example.com' : 'tom@example.com', phone: '+44 20 7946 0123', organisation: mine ? 'Northlight Studio' : 'Harbour Cycles', details: 'Met at the spring workshop. Prefers email.', links: [] });
    const p2 = await rec('people', { title: 'Dr Lena Fox', email: 'reception@example.com', phone: '+44 117 496 0456', organisation: 'Clifton Dental', details: '', links: [] });
    const note = await rec('notes', { title: mine ? 'Kitchen renovation' : 'Alps trip', text: mine ? 'Quotes so far: Harlow £8,200, Webb £7,650.\nAsk about lead times for the worktop.' : 'Three passes, four days.\nCheck the hut bookings before March.', checklist: [{ id: hex(), text: mine ? 'Measure the alcove' : 'Book the train', done: true }, { id: hex(), text: mine ? 'Choose tiles' : 'New brake pads', done: false }, { id: hex(), text: mine ? 'Pay the deposit' : 'Hut confirmations', done: false }], links: [{ app: 'people', id: p1.id }] });
    await rec('notes', { title: 'Books to read', text: 'The Living Mountain\nA Pattern Language\nThe Overstory', checklist: [], links: [] });
    await rec('notes', { title: 'Shopping', text: '', checklist: ['Oats', 'Coffee', 'Olive oil', 'Lemons'].map((text, i) => ({ id: hex(), text, done: i === 0 })), links: [] });
    const ev = (title, d, h, m, mins, description = '', links = []) => rec('calendar', { title, description, allDay: false, start: when(d, h, m), end: when(d, h, m) + mins * 6e4, timezone: TZ, links });
    await ev(mine ? 'Design review with Priya' : 'Team stand-up', 0, 10, 0, 45, 'Bring the second round of drawings.', [{ app: 'people', id: p1.id }, { app: 'notes', id: note.id }]);
    await ev('Lunch at Koya', 0, 13, 0, 60, '50 Frith Street'); await ev('Film with Sam', 0, 21, 0, 110); await ev('Dentist', 1, 9, 30, 30, 'Clifton Dental', [{ app: 'people', id: p2.id }]);
    await ev('Choir', 2, 19, 0, 120); await ev(mine ? 'Ride with Max' : 'Ride with Ada', 5, 9, 0, 150, 'Nine at the bridge.', [{ app: 'fitness' }]); await ev('Project kick-off', 7, 14, 0, 60); await ev('Accountant', -3, 11, 0, 60);
    await rec('calendar', { title: 'Family visiting', description: '', allDay: true, startDate: ymd(3), endDate: ymd(6), timezone: TZ, links: [] });
    // reminders
    const act = (title, dueAt, more = {}) => hub(a, '/api/system/actions', { method: 'POST', body: { title, notes: '', dueAt, notify: dueAt != null && dueAt > Date.now(), source: null, files: [], operationId: op(), ...more } }).then((r) => good(`reminder ${title}`, r).action);
    await act('Renew passport', when(0, 18)); await act('Send Priya the measurements', when(1, 9), { notes: 'All four walls.', source: { app: 'notes', id: note.id } }); await act('Call the bank', when(-1, 12), { notify: false }); await act('Water the plants', when(2, 8), { recurrence: { frequency: 'weekly', timezone: TZ } }); await act('Find the spare keys', null, { notify: false });
    const done = await act('Book the train', when(0, 9), { notify: false }); good('done', await hub(a, '/api/system/action', { method: 'PATCH', body: { id: done.id, version: done.version, operationId: op(), status: 'done' } }));
    // weather's places
    const wx = good('weather', await hub(a, '/api/weather/me')); good('places', await hub(a, '/api/weather/me', { method: 'PUT', body: { base: wx.ver || 0, data: { ...(wx.data || {}), places: [mine ? { name: 'London', region: 'England, United Kingdom', lat: 51.5085, lon: -0.1257 } : { name: 'Bristol', region: 'England, United Kingdom', lat: 51.4552, lon: -2.5967 }, { name: 'Edinburgh', region: 'Scotland, United Kingdom', lat: 55.9521, lon: -3.1965 }, { name: 'Girona', region: 'Catalonia, Spain', lat: 41.9831, lon: 2.8249 }], settings: { ...(wx.data?.settings || {}) } } } }));
    // fitness: Rhythm, a week of sessions as the phone works them out, today's hour, and three weeks of rides and runs
    const monday = (() => { const d = new Date(day0 + 12 * 36e5).getUTCDay(); return day0 - ((d + 6) % 7) * DAY; })();
    // (minutes from today on, turned to Rhythm's Monday first, so the app's own plan has a session today as the week below does)
    const wd = Math.round((day0 - monday) / DAY), week = Array.from({ length: 7 }, (_, i) => [60, 45, 60, 0, 120, 75, 0][(i - wd + 7) % 7]);
    const fx = good('fitness', await hub(a, '/api/fitness/me')), ftp = mine ? 245 : 268;
    good('rhythm', await hub(a, '/api/fitness/me', { method: 'PUT', body: { base: fx.ver || 0, data: { profile: { ftp, weight: mine ? 68 : 74, maxHr: 186, lthr: 168, set: ['ftp'], ftpLog: [[monday - 60 * DAY, ftp - 12, 0], [monday - 14 * DAY, ftp, 1]] }, plan: null, rhythm: { days: week, run: false, swim: false, lean: 'balanced', mode: 'build', start: monday - 21 * DAY, at: Date.now() - 21 * DAY, event: { date: day0 + 70 * DAY, kind: 'sportive', name: 'Spring Classic' } }, swaps: {}, feel: { [ymd(0)]: { sleep: 2, legs: 1, mood: 2 }, [ymd(-1)]: { sleep: 1, legs: 1, mood: 1 } }, workouts: [], prefs: { units: 'metric', examples: false, onboarded: true } } } }));
    const plan = [['Threshold 2 × 10', 'Threshold', 3600, 68, true, [[720, .5, .72], [600, .97, .97], [300, .55, .55], [600, .97, .97], [780, .68, .68], [600, .6, .45]], 'threshold:60:3'], ['Endurance 45 min', 'Endurance', 2700, 34, false, [[600, .5, .65], [1800, .68, .68], [300, .6, .45]], 'endurance:45'], ['Sweet spot 3 × 10', 'Sweet spot', 3600, 60, true, [[600, .5, .72], [600, .9, .9], [300, .55, .55], [600, .9, .9], [300, .55, .55], [600, .9, .9], [600, .6, .45]], 'sweet:60:3'], null, ['Long ride 2 h', 'Endurance', 7200, 92, false, [[900, .5, .65], [5400, .67, .67], [900, .6, .45]], 'long:120'], ['Tempo 2 × 15', 'Tempo', 4500, 64, false, [[600, .5, .72], [900, .83, .83], [300, .55, .55], [900, .83, .83], [1200, .68, .68], [600, .6, .45]], 'tempo:75:2'], null];
    good('the week', await hub(a, '/api/fitness/today', { method: 'POST', body: { tz: TZ, units: 'metric', days: Object.fromEntries(plan.map((x, i) => [ymd(i), x ? { state: 'session', id: `rh:${x[6]}`, sport: 'ride', name: x[0], kind: x[1], secs: x[2], tss: x[3], hard: x[4], why: i === 0 ? 'Two easy days behind you, so today can be a hard one.' : 'Steady work that builds the week.', steps: x[5] } : { state: 'rest', why: 'A day off lets the work settle.' }])) } }));
    // (this evening at half past five, or the next half hour there's still room for: a time that's passed is refused)
    const from = Math.max(when(0, 17, 30), Math.ceil((Date.now() + 6e5) / 18e5) * 18e5);
    if (from + 36e5 <= when(0, 23, 30)) good('today’s hour', await hub(a, '/api/fitness/time', { method: 'PUT', body: { day: ymd(0), start: from, stop: from + 36e5, tz: TZ } }));
    for (const [i, [d, sport, name, mins, km, watts, hr]] of [[-2, 'ride', 'Morning spin', 45, 19.6, 128, 118], [-4, 'run', 'Easy run', 32, 5.8, null, 138], [-6, 'ride', 'Tempo', 60, 30.1, 176, 142], [-9, 'ride', 'Long loop', 148, 71.2, 171, 138], [-11, 'ride', 'Threshold work', 60, 31, 198, 152], [-13, 'ride', 'Hills', 121, 54.3, 182, 146], [-16, 'run', 'Park run', 26, 5, null, 164], [-18, 'ride', 'Group ride', 135, 66, 176, 143],
      // (and the weeks before, steady, so the app's own reading of form is of someone rested, and offers a session today)
      ...Array.from({ length: 9 }, (_, w) => [[-21 - 7 * w, 'ride', 'Steady hour', 60, 29.4, 168, 139], [-23 - 7 * w, 'ride', 'Intervals', 65, 32.2, 192, 150], [-25 - 7 * w, 'ride', 'Weekend ride', 140 - 4 * w, 66 - 2 * w, 172, 140]]).flat()].entries()) {
      const t0 = when(d, 7, 30), secs = mins * 60, np = watts && Math.round(watts * 1.07), iF = np && np / ftp, tss = np ? Math.round((secs * np * iF) / (ftp * 3600) * 100) : Math.round(mins * 0.9);
      const pts = Array.from({ length: 60 }, (_, n) => { const x = (n / 60) * 2 * Math.PI, r = km / 900; return `<trkpt lat="${(51.47 + r * Math.sin(x)).toFixed(6)}" lon="${(-0.17 + r * 1.6 * Math.cos(x)).toFixed(6)}"><ele>${Math.round(30 + 22 * Math.sin(2 * x))}</ele><time>${new Date(t0 + (n / 59) * secs * 1000).toISOString()}</time><extensions>${watts ? `<power>${watts}</power>` : ''}<gpxtpx:TrackPointExtension xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1"><gpxtpx:hr>${hr}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>`; }).join('');
      const gpx = `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="gen1up" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${name}</name><trkseg>${pts}</trkseg></trk></gpx>`;
      const meta = { id: `seed-${mine ? 'a' : 'm'}${i}`, start: t0, sport, indoor: false, name, device: 'Garmin Edge', file: `${name.toLowerCase().replaceAll(' ', '-')}.gpx`, type: 'gpx', sum: { secs, moving: secs - 120, dist: km * 1000, ascent: Math.round(km * 8), ftp, avgHr: hr, maxHr: hr + 24, avgSpd: (km * 1000) / secs, kcal: Math.round(mins * 9.5), tss, kind: watts ? 'power' : 'hr', ...(watts ? { avgPwr: watts, np, iF: Math.round(iF * 1000) / 1000, maxPwr: watts * 3, kj: Math.round((watts * secs) / 1000), curve: { 5: watts * 3, 60: Math.round(watts * 1.7), 300: Math.round(watts * 1.35), 1200: Math.round(watts * 1.2) }, zones: [600, secs - 1500, 600, 200, 100, 0, 0] } : {}) } };
      const b = `----gen1${hex()}`, raw = Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="meta"\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Disposition: form-data; name="file"; filename="${meta.file}"\r\nContent-Type: application/gpx+xml\r\n\r\n${gpx}\r\n--${b}--\r\n`);
      good(`activity ${name}`, await hub(a, '/api/fitness/acts', { method: 'POST', raw, headers: { 'Content-Type': `multipart/form-data; boundary=${b}` } }));
    }
    // markets (each cost in the price's own main unit: pounds for London's, dollars for New York's), My Drive
    for (const h of mine ? [{ symbol: 'RR.L', qty: 120, cost: 5.12, account: 'isa', since: when(-400, 12) }, { symbol: 'VWRL.L', qty: 42, cost: 98.7, account: 'isa', since: when(-300, 12) }, { symbol: 'AAPL', qty: 8, cost: 189.2, since: when(-200, 12) }, { symbol: 'NVDA', qty: 0 }] : [{ symbol: 'VUSA.L', qty: 30, cost: 81.2, account: 'isa' }, { symbol: 'TSCO.L', qty: 300, cost: 3.55 }, { symbol: 'MSFT', qty: 0 }]) good(`holding ${h.symbol}`, await hub(a, '/api/markets/holding', { method: 'PUT', body: h }));
    // (and what there is to bring from there besides: buys and a sale in dollars, one that's all sold, savings with two rates, an ISA, and alerts)
    const market = async (path, body, method = 'PUT') => good(path, await hub(a, `/api/markets/${path}`, { method, body }));
    if (mine) {
      for (const [symbol, held] of [['GOOGL', 'sipp'], ['LLOY.L', null], ['FCIT.L', null]]) await market('holding', { symbol, qty: 0, account: held });
      for (const [symbol, qty, price, days, sold] of [['GOOGL', 10, 141.5, -420], ['GOOGL', 5, 168.25, -200], ['GOOGL', 4, 201.1, -45, true], ['LLOY.L', 1000, .52, -380], ['LLOY.L', 1000, .7, -60, true]]) await market('buy', { symbol, qty, price, at: when(days, 12), ...(sold ? { sold } : {}) }, 'POST');
      for (const [symbol, pct] of [['GOOGL', 5], ['NVDA', 8]]) await market('alert', { symbol, on: true, pct });
      const end = new Date(); end.setUTCMonth(end.getUTCMonth() + 1, 0); await market('isa', { paid: 4250 });
      await market('cash', { id: randomUUID(), name: 'Café & travel savings', amount: 6200.55, rate: 4.1, tier: { limit: 5000, rate: 1.5 }, payout: { date: end.toISOString().slice(0, 10), repeat: 'monthly', monthEnd: true }, account: null });
      await market('cash', { id: randomUUID(), name: 'Premium Bonds', amount: 1500, rate: 0, tier: null, payout: null, account: null });
    }
    const folder = good('folder', await hub(a, '/api/files/folders', { method: 'POST', body: { parentId: null, name: 'House', operationId: op() } })).item;
    for (const [parentId, name, mime, text] of [[folder.id, 'Measurements.txt', 'text/plain', 'North wall 3.42 m\nEast wall 2.88 m\nAlcove 0.91 m\n'], [null, 'Budget.csv', 'text/csv', 'item,cost\nTiles,640\nWorktop,1850\nPlumbing,720\n']]) {
      const raw = Buffer.from(text), f = good('upload', await hub(a, '/api/files/uploads', { method: 'POST', body: { parentId, name, size: raw.length, mime, operationId: op() } })).item;
      good('its content', await hub(a, `/api/files/content?id=${f.id}`, { method: 'PUT', raw, headers: { 'Content-Type': mime } }));
    }
  }
  // Maya, who has the rides that have gone wrong for somebody once, and the rest of what Fitness keeps (tools/older has the same, pretended). Nobody else's figures are touched by them.
  const maya = out.maya = await account({ name: 'Maya Rider', handle: 'maya', email: 'maya@example.com', password: 'correct-horse-maya-1', ip: '203.0.113.30' }); sql('UPDATE pg_users SET email_ok = 1'); await rider(maya, member); await rides3d(maya, member);
  // Mail (the admin's alone): people, a receipt, one with an attachment, through Mail's own email handler
  const mail = async (from, subject, text, extra) => { const b = `b${hex()}`, addr = /<(.+)>/.exec(from)[1], head = [`From: ${from}`, 'To: hello@inflite.ai', `Subject: ${subject}`, `Message-ID: <${hex()}@example.com>`, `Date: ${new Date().toUTCString()}`, 'MIME-Version: 1.0'];
    const raw = Buffer.from([...head, ...(extra ? [`Content-Type: multipart/mixed; boundary="${b}"`, '', `--${b}`, 'Content-Type: text/plain; charset=utf-8', '', text, `--${b}`, `Content-Type: text/csv; name="${extra}"`, `Content-Disposition: attachment; filename="${extra}"`, '', 'room,area', 'kitchen,14', `--${b}--`] : ['Content-Type: text/plain; charset=utf-8', '', text]), ''].join('\r\n'));
    await new Promise((ok, no) => { const q = http.request({ host: '127.0.0.1', port: port.mail, method: 'POST', agent: false, path: `/cdn-cgi/handler/email?from=${encodeURIComponent(addr)}&to=hello%40inflite.ai`, headers: { 'Content-Type': 'message/rfc822', 'Content-Length': raw.length } }, (r) => { r.resume(); r.on('end', () => (r.statusCode < 300 ? ok() : no(new Error(`mail: ${r.statusCode}`)))); }); q.on('error', no); q.end(raw); }); };
  await mail('Priya Shah <priya@example.com>', 'Second round of drawings', 'Hi Ada,\n\nThe second round is attached. Could you check the alcove before ten?\n\nPriya', 'rooms.csv'); await mail('Tom Reid <tom@example.com>', 'Saturday', 'Are you both riding on Saturday? I can bring the van.\n\nTom'); await mail('Harlow Kitchens <quotes@harlow.example>', 'Your quote', 'Your quote is £8,200, good for 30 days.'); await mail('Rail Tickets <receipts@rail.example>', 'Your receipt for order 48213', 'Thank you for your order. Total £46.20.');
  return out;
}

const file = `${S}/accounts.json`;
let accounts = keep && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
if (from) {
  // (everyone in it is counted by asking it, not by name; then somebody new joins, and what each part gives them is read)
  const n = sql('SELECT count(*) AS n FROM pg_users')[0].n; if (n !== back.made.d1['bio-db'].tables.pg_users) throw new Error('it doesn’t have everyone the backup has');
  const p = hex(), ada = await account({ name: 'Ada', handle: `ada${p.slice(0, 8)}`, email: `ada-${p}@inflite.example`, password: `correct-horse-${p}`, ip: '203.0.113.30' });
  for (const [what, r] of [['who they are', await hub(ada, '/api/session')], ['their diary', await hub(ada, '/api/organise/list', { method: 'POST', body: { kind: 'notes' } })], ['Weather', await hub(ada, '/api/weather/me')], ['Fitness', await hub(ada, '/api/fitness/me')], ['Chat', await chat(ada, 'sync')]]) good(what, r); log('somebody new can join, and sign in');
}
if (!accounts && !from && !arg.has('--no-seed')) {
  const { admin, member, maya } = await seed();
  accounts = { at: Date.now(), hub: HUB, connect: `127.0.0.1:${P}`, ports: port, registry: REG, persist: { gf: `${S}/gf`, hub: `${S}/ifl`, mail: `${S}/mailbox` }, src: { gf: GF, inflite: IFL }, keys: { hub: 'hub-test-key', mail: 'mail-test-key', tick: 'tick-test-secret', gen2: GEN2_KEY }, origins: Object.fromEntries(['account', 'auth', 'chat', 'weather', 'fitness', 'finance', 'email'].map((a) => [a, at(a)])), admin, member, maya };
}
if (accounts && arg.has('--diary')) {
  // (straight into its tables: by its own routes it would take five minutes, and nothing could be older than today. And once, or --keep would undo whatever's been done to it since)
  const { rowsOf, ...d } = await import('./older/diary.mjs'), { older } = await import('./older/index.mjs'), g = older({ diary: d }), { id, name } = accounts.member, { words } = await g.order({ area: 'diary', do: 'fill' }), first = d.hands(g.state('diary'), 'maya').id('long-note');
  if (sql(`SELECT 1 FROM ifl_records WHERE user_id = '${id}' AND id = '${first}'`).length) log(`${name} has the invented diary already`); else {
    const rows = `${S}/diary.sql`; writeFileSync(rows, rowsOf(g.state('diary'), 'maya', id).join('\n')); const r = spawnSync(WR, ['d1', 'execute', 'bio-db', '--local', '-c', CFG, '--persist-to', `${S}/gf`, '--yes', '--file', rows], { cwd: GF, env, encoding: 'utf8' }); if (r.status !== 0) throw new Error(`the diary: ${r.stderr || r.stdout}`); log(`${name} has the invented diary, as Maya’s: ${words}`);
  }
}
if (accounts && arg.has('--files')) {
  // (through its own routes, as only they put a file where it's kept: and once, since a name may be there twice)
  const { seedFiles } = await import('./older/files.mjs'), { id, ip, cookie } = accounts.member, headers = { Origin: HUB, 'X-Inflite': '1', 'X-Inflite-Owner': id, 'X-Inflite-Files-Owner': id };
  const mine = async (path, o = {}) => { for (;;) { const r = await ask(H('account'), path, { ip, cookie, ...o, headers: { ...headers, ...o.headers } }); if (r.s !== 429) return r; await sleep(5000); } };
  if (good('the files there', await mine('/api/account/today/files/list?view=search&sort=name')).items.some((x) => x.name === 'Papers')) log(`${accounts.member.name} has the awkward files already`); else { await seedFiles({ ask: mine, good, op, account: at('account') }); log(`${accounts.member.name} has the awkward files, and a photo`); }
}
if (accounts) {
  // (a passkey said as used just now, as the admin's pages and Mail need it, each time it's started)
  sql(`UPDATE pg_sessions SET auth_at = ${Date.now()}`);
  writeFileSync(`${file}.new`, JSON.stringify(accounts, null, 2)); renameSync(`${file}.new`, file);
  for (const a of ['admin', 'member', 'maya']) if (accounts[a]) writeFileSync(`${S}/${a}.cookie`, accounts[a].cookie);
}
writeFileSync(`${S}/up`, String(process.pid)); log('ready:', accounts ? file : 'no accounts', '· pid', process.pid);
setInterval(() => {}, 1 << 30);
