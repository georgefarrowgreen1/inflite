// Copies everything the first InFlite keeps, and what this one does, off Cloudflare, proves the copy by starting it, and locks it.
//   node tools/backup.mjs live --to FOLDER            a new folder outside any repository, with room for twice what's kept
//   node tools/backup.mjs open FILE --to FOLDER       opens one again, with the words it was locked with
// It only reads there, and says only how many. The words are typed, twice, and are kept nowhere: without them it's no use to anyone.
// With R2_KEY_ID and R2_KEY_SECRET set (a read-only key for the file stores, made for the day) files come that way, which has no limit
// on how many. Without, they come one at a time as wrangler gets them. While it works there's a plain copy in the folder. It's deleted however this ends.
import { spawn } from 'node:child_process'; import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scrypt } from 'node:crypto'; import { once } from 'node:events';
import { closeSync, createReadStream, createWriteStream, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'; import { dirname, join, resolve } from 'node:path'; import { createInterface } from 'node:readline'; import { Transform } from 'node:stream'; import { pipeline } from 'node:stream/promises'; import { promisify } from 'node:util';
import { askOf, STATE } from './across.mjs'; import { accounts, jsonIn, SERVICES, siteOf, wrangler } from './cloud.mjs'; import { root } from './source.mjs'; import { cloudflare, zone } from './zone.mjs';

const NEEDS = 'It has to be able to read D1, R2, Workers KV and Workers.', some = (n, one, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`, bytes = (n) => n < 1e6 ? `${Math.ceil(n / 1e3)} KB` : n < 1e9 ? `${(n / 1e6).toFixed(1)} MB` : `${(n / 1e9).toFixed(1)} GB`;
/** What Cloudflare never gives back, and without which some of the copy opens for nobody. */
export const SECRETS = ['PIGEON_PEPPER_KEY', 'MAIL_KEY', 'GEN2_KEY', 'KEEP_KEY'];
const hash = (b) => createHash('sha256').update(b).digest('hex'), q = (name) => `"${name.replaceAll('"', '""')}"`, last = (r) => `${r.err}\n${r.out}`.trim().split('\n').filter((l) => l && !/https?:/.test(l)).slice(-3).join('\n');
async function hashed(file) { const h = createHash('sha256'); for await (const b of createReadStream(file)) h.update(b); return h.digest('hex'); }

/* ---- the folder ---- */
/** Why a folder won't do, or null. */
export function unfit(folder) {
  let at = resolve(folder); while (!existsSync(at)) at = dirname(at); at = realpathSync(at); for (let d = at; ; d = dirname(d)) { if (existsSync(join(d, '.git'))) return 'That’s inside a repository, and a copy of everyone’s things must never be near one. Say another folder.'; if (dirname(d) === d) break; }
  return existsSync(folder) && (!statSync(folder).isDirectory() || readdirSync(folder).length) ? 'There’s something there already. Say a new folder.' : null;
}

/* ---- databases ---- */
/** What a database is made of. An index of words (a virtual table) can't be exported, so its rows are, and it's made again from them. */
export function shape(schema) {
  const own = schema.filter((s) => s.sql && !/^(_cf_|sqlite_)/.test(s.name)), words = own.filter((s) => s.type === 'table' && /^CREATE VIRTUAL TABLE/i.test(s.sql)).map((s) => s.name), under = new Set(words.flatMap((w) => ['data', 'idx', 'content', 'docsize', 'config'].map((x) => `${w}_${x}`)));
  const real = own.filter((s) => s.type === 'table' && !words.includes(s.name) && !under.has(s.name)).map((s) => s.name); return { own, words, real, all: [...real, ...words], numbered: schema.some((s) => s.name === 'sqlite_sequence') };
}
/** What puts the words' indexes back, and everything after them, once the rows are in. */
export function after({ own, words }, columns) {
  return words.length ? `${words.flatMap((w) => [`ALTER TABLE ${q(`${w}_content`)} RENAME TO ${q(`${w}_was`)};`, `${own.find((s) => s.name === w).sql};`, `INSERT INTO ${q(w)} (rowid, ${columns[w].map(q).join(', ')}) SELECT id, ${columns[w].map((_, i) => `c${i}`).join(', ')} FROM ${q(`${w}_was`)};`, `DROP TABLE ${q(`${w}_was`)};`]).concat(own.filter((s) => s.type !== 'table').map((s) => `${s.sql};`)).join('\n')}\n` : null;
}
const COUNTS = 40;
async function counted(ask, tables) { const out = {}; for (let i = 0; i < tables.length; i += COUNTS) { const some = tables.slice(i, i + COUNTS), r = (await ask(`SELECT ${some.map((t, n) => `(SELECT count(*) FROM ${q(t)}) AS t${n}`).join(', ')}`))?.[0]; if (!r) return null; some.forEach((t, n) => { out[t] = r[`t${n}`]; }); } return out; }
/** Puts a copied database's rows in a file SQLite made. */
export async function fill(file, folder, name) { const { DatabaseSync } = await import('node:sqlite'), db = new DatabaseSync(file, { enableForeignKeyConstraints: false }); try { db.exec('BEGIN'); for (const f of [`${name}.sql`, `${name}.after.sql`]) { const at = join(folder, 'd1', f); if (existsSync(at)) db.exec(readFileSync(at, 'utf8').replace(/^PRAGMA defer_foreign_keys\s*=\s*TRUE;/i, '')); } db.exec('COMMIT'); } finally { db.close(); } }
/** The one database in a folder where Miniflare keeps them. */
export const kept = (dir) => { const at = join(dir, 'miniflare-D1DatabaseObject'), all = existsSync(at) ? readdirSync(at).filter((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite') : []; if (all.length !== 1) throw new Error('There isn’t one database there to fill.'); return join(at, all[0]); };
/** One copied database, on this machine as D1 has it: each table counted. */
export async function restored(folder, name, tables, scratch) {
  const { convertV4MiniflareOptions, Miniflare } = await import('miniflare'), at = join(scratch, hash(name).slice(0, 12)), open = async (f) => { const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: 'export default {}', compatibilityDate: '2026-10-01', d1Databases: { DB: name }, resourcePersistencePath: at })); try { return await f(await mf.getD1Database('DB')); } finally { await mf.dispose(); } };
  await open((db) => db.prepare('SELECT 1').all()); await fill(kept(join(at, 'd1')), folder, name); return open((db) => counted(async (sql) => (await db.prepare(sql).all()).results, tables));
}
/** Between what was there just before and just after: people go on using it while it's copied. */
const agrees = (n, a, b) => Object.keys(n).every((t) => n[t] >= Math.min(a[t], b[t]) && n[t] <= Math.max(a[t], b[t]));
async function database(site, { name, service }, folder, { run, say, scratch, restore }) {
  const ask = (sql) => askOf(site, run)(service, sql, name), cannot = (why) => new Error(`The database ${name} couldn’t be copied. ${why}`), file = join(folder, 'd1', `${name}.sql`), more = join(folder, 'd1', `${name}.after.sql`);
  for (let i = 1; ; i++) {
    const schema = await ask('SELECT type, name, sql FROM sqlite_schema ORDER BY rowid'); if (!schema?.length) throw cannot('What’s in it couldn’t be read.'); const s = shape(schema), before = await counted(ask, s.all); if (!before) throw cannot('Its tables couldn’t be counted.');
    const columns = {}; for (const w of s.words) { const c = await ask(`SELECT name FROM pragma_table_info('${w.replaceAll('\'', '\'\'')}')`); if (!c?.length) throw cannot('What’s in it couldn’t be read.'); columns[w] = c.map((x) => x.name); }
    const only = s.words.length ? [...s.real, ...s.words.map((w) => `${w}_content`), ...s.numbered ? ['sqlite_sequence'] : []].flatMap((t) => ['--table', t]) : [], r = await run(site, service, ['d1', 'export', name, '--remote', '--output', file, '--skip-confirmation', ...only]); if (!r.ok || !existsSync(file)) throw cannot(last(r));
    const rest = after(s, columns); if (rest) writeFileSync(more, rest); const now = await counted(ask, s.all); if (!now) throw cannot('Its tables couldn’t be counted.');
    let tables; try { tables = await restore(folder, name, s.all, join(scratch, String(i))); } catch (e) { tables = null; if (i >= 3) throw cannot(`Its copy doesn’t open: ${e.message}`); }
    if (tables && agrees(tables, before, now)) { say(`${name}: ${some(s.all.length, 'table')}, ${some(Object.values(tables).reduce((a, b) => a + b, 0), 'row')}`); return { tables, files: await Promise.all([file, ...rest ? [more] : []].map(async (f) => ({ file: `d1/${f.slice(join(folder, 'd1').length + 1)}`, size: statSync(f).size, sha256: await hashed(f) }))) }; }
    if (i >= 3) throw cannot('What was copied doesn’t come to what’s there.'); rmSync(more, { force: true });
  }
}

/* ---- files ---- */
/** A file from R2 by the way in S3 has, signed with a key that may only read. */
export function signed({ account, bucket, key, id, secret, now = new Date() }) {
  const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`), host = `${account}.r2.cloudflarestorage.com`, path = `/${enc(bucket)}/${key.split('/').map(enc).join('/')}`, at = now.toISOString().replace(/[-:]|\.\d+/g, ''), day = at.slice(0, 8), scope = `${day}/auto/s3/aws4_request`, names = 'host;x-amz-content-sha256;x-amz-date', none = 'UNSIGNED-PAYLOAD';
  const mac = (k, v) => createHmac('sha256', k).update(v).digest(), asked = ['GET', path, '', `host:${host}`, `x-amz-content-sha256:${none}`, `x-amz-date:${at}`, '', names, none].join('\n'), sig = mac([day, 'auto', 's3', 'aws4_request'].reduce(mac, `AWS4${secret}`), ['AWS4-HMAC-SHA256', at, scope, hash(asked)].join('\n')).toString('hex');
  return { url: `https://${host}${path}`, headers: { 'x-amz-content-sha256': none, 'x-amz-date': at, authorization: `AWS4-HMAC-SHA256 Credential=${id}/${scope}, SignedHeaders=${names}, Signature=${sig}` } };
}
const each = async (all, most, f) => { const left = [...all.entries()], out = []; await Promise.all(Array.from({ length: most }, async () => { for (let x; (x = left.shift());) out[x[0]] = await f(x[1]); })); return out; };
/** What came is what's kept there: its length, and what R2 itself worked out of it (a file sent in parts has no such sum). */
const came = (body, o) => body.length === o.size && (!/^"?[0-9a-f]{32}"?$/.test(o.etag ?? '') || createHash('md5').update(body).digest('hex') === o.etag.replaceAll('"', ''));
async function bucket(cf, account, name, folder, { say, get, env }) {
  const at = `/accounts/${account}/r2/buckets/${name}/objects`, all = await cf.all(`${at}?per_page=1000`), dir = join(folder, 'r2', name), key = env.R2_KEY_ID && env.R2_KEY_SECRET; mkdirSync(dir, { recursive: true });
  const one = key ? (k) => cf.again(async () => { const s = signed({ account, bucket: name, key: k, id: env.R2_KEY_ID, secret: env.R2_KEY_SECRET }); let r; try { r = await get(s.url, { headers: s.headers, signal: AbortSignal.timeout(300_000) }); if (r.ok) return Buffer.from(await r.arrayBuffer()); } catch { throw new Error('The file store couldn’t be reached.'); } if (r.status === 404) return null; throw new Error(r.status === 403 ? `The key for the file stores can’t read ${name}.` : `The file store answered ${r.status}.`); }) : (k) => cf.bytes(`${at}/${k.split('/').map(encodeURIComponent).join('/')}`);
  const rows = (await each(all, key ? 8 : 3, async (o) => {
    // (changed since it was listed: it's asked for as it is now. Gone since: it's left out, as it is there)
    for (let i = 1, is = o; ; i++) { const b = await one(o.key); if (!b) return null; if (came(b, is)) { const f = hash(o.key); writeFileSync(join(dir, f), b); return { key: o.key, file: `r2/${name}/${f}`, size: b.length, sha256: hash(b), type: o.http_metadata ?? null, meta: o.custom_metadata ?? null }; } if (i >= 3) throw new Error(`A file in ${name} came cut short three times.`); is = (await cf.all(`${at}?per_page=1000&prefix=${encodeURIComponent(o.key)}`)).find((x) => x.key === o.key) ?? o; }
  })).filter(Boolean); say(`${name}: ${some(rows.length, 'file')}, ${bytes(rows.reduce((n, r) => n + r.size, 0))}`); return rows;
}
async function values(cf, account, { name, id }, folder, { say }) {
  const at = `/accounts/${account}/storage/kv/namespaces/${id}`, all = await cf.all(`${at}/keys?limit=1000`), dir = join(folder, 'kv', name); mkdirSync(dir, { recursive: true });
  const rows = (await each(all, 3, async (k) => { const b = await cf.bytes(`${at}/values/${encodeURIComponent(k.name)}`); if (!b) return null; const f = hash(k.name); writeFileSync(join(dir, f), b); return { key: k.name, file: `kv/${name}/${f}`, size: b.length, sha256: hash(b), expiration: k.expiration ?? null, meta: k.metadata ?? null }; })).filter(Boolean); say(`${name}: ${some(rows.length, 'value')}`); return rows;
}

/* ---- all of it ---- */
/** Everything there is to copy. The older Mail's database and files were named by Cloudflare as they were made, so its Worker is asked. */
export async function inventory(site, cf, { run = wrangler } = {}) {
  const account = await cf.account(), of = async (worker) => (await cf.again(() => cf.ask(`/accounts/${account}/workers/scripts/${worker}/settings`))).bindings ?? [], [mail, apps] = [await of('inflite-email'), await of('inflite-apps')];
  const listed = await run(site, 'core', ['d1', 'list', '--json']), names = listed.ok ? jsonIn(listed.out) : null; if (!names) throw new Error('Which databases there are couldn’t be read.');
  const box = mail.find((b) => b.type === 'd1' && b.name === 'DB'), mailbox = names.find((d) => d.uuid === (box?.id ?? box?.database_id))?.name, files = mail.find((b) => b.type === 'r2_bucket' && b.name === 'MAIL')?.bucket_name, kv = apps.find((b) => b.type === 'kv_namespace' && b.name === 'BIO_KV')?.namespace_id; if (!mailbox || !files || !kv) throw new Error('What the older Mail and accounts are kept in couldn’t be found.');
  // (chat and the status page have a home of their own in later releases, and theirs is found by its name)
  const ours = [...SERVICES.flatMap((s) => (site.services[s].d1_databases ?? []).map((d) => ({ name: d.database_name, service: s }))), ...['inflite2-chat', 'inflite2-status'].filter((n) => !SERVICES.some((s) => site.services[s].d1_databases?.some((d) => d.database_name === n))).map((name) => ({ name, service: 'core' }))].filter((d) => names.some((x) => x.name === d.name));
  // (mail is bound to the older one's while it's moved, so the same one can be named twice)
  const d1 = [{ name: 'bio-db', service: 'core' }, { name: 'inflite-atlas-production', service: 'core' }, { name: mailbox, service: 'core' }, ...ours]; return { account, mailbox, d1: d1.filter((d, i) => d1.findIndex((x) => x.name === d.name) === i), r2: [...new Set(['bio-media', 'inflite-private-files', files, ...SERVICES.flatMap((s) => (site.services[s].r2_buckets ?? []).map((b) => b.bucket_name))])], kv: [{ name: 'BIO_KV', id: kv }] };
}
/** What isn't as the manifest says: [] when the whole copy is there. */
export async function whole(folder) {
  const m = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')), all = [...Object.values(m.d1).flatMap((d) => d.files), ...Object.values(m.r2).flat(), ...Object.values(m.kv).flat()], bad = [];
  for (const f of all) { const at = join(folder, f.file); if (!existsSync(at)) bad.push(`${f.file} isn’t there.`); else if (statSync(at).size !== f.size) bad.push(`${f.file} is cut short.`); else if (await hashed(at) !== f.sha256) bad.push(`${f.file} isn’t as it was.`); } return bad;
}
/** What this machine lacks to start 1.0's own code with, in words, or null: said before anything's copied, as that can take an hour. */
export const lacking = (at = accounts()) => existsSync(join(at, '.tools/tests/node_modules/.bin/wrangler')) ? null : `The copy is proved by starting the older InFlite on it, which needs the accounts repository beside this one, or where GF_ROOT says, and its packages: npm ci, in its .tools/tests.`;
/** Where the proof's fifty ports begin: below those a machine gives its own connections (Linux's start at 32768), or one can be taken between looking and starting, and a good copy is thrown away. */
export const portFor = (at = Math.random()) => 20_000 + Math.floor(at * 250) * 50;
let older = null;
/** Starts 1.0's own code on the copy, until someone new can sign in to it. */
export const started = (folder, state) => new Promise((done, fail) => {
  const port = portFor(), kid = spawn(process.execPath, [join(root, 'tools/gen1.mjs'), '--from', folder], { env: { ...process.env, GEN1_STATE: state, GEN1_PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] }); older = kid; let said = '', up = false; const read = (d) => { said = (said + d).slice(-4000); };
  kid.stdout.on('data', read); kid.stderr.on('data', read); const look = setInterval(() => { if (existsSync(join(state, 'up'))) { up = true; kid.kill('SIGTERM'); } }, 500), late = setTimeout(() => kid.kill('SIGTERM'), 600_000);
  kid.on('error', fail).on('close', () => { clearInterval(look); clearTimeout(late); older = null; if (up) done(); else fail(new Error(`The older InFlite wouldn’t start on the copy.\n${said.trim().split('\n').slice(-16).join('\n')}`)); });
});

/* ---- locked ---- */
const MARK = Buffer.from('InFlite1'), HEAD = MARK.length + 16 + 12, TAG = 16, keyOf = (words, salt) => promisify(scrypt)(words.normalize('NFKC'), salt, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 2 ** 28 });
const tar = (args, stdio) => { const kid = spawn('tar', args, { stdio }), end = once(kid, 'close').then(([code]) => { if (code) throw new Error('tar didn’t finish.'); }); end.catch(() => {}); return { kid, end }; };
/** Locks a folder in one file: scrypt for the words, AES-256-GCM for the rest, as it's read, so none of it's written anywhere on the way. */
export async function lock(folder, file, words) {
  const salt = randomBytes(16), iv = randomBytes(12), c = createCipheriv('aes-256-gcm', await keyOf(words, salt), iv); c.setAAD(MARK); const { kid, end } = tar(['-C', folder, '-cf', '-', '.'], ['ignore', 'pipe', 'inherit']), out = createWriteStream(file, { flags: 'wx', mode: 0o600 }); out.write(Buffer.concat([MARK, salt, iv]));
  await pipeline(kid.stdout, c, new Transform({ transform(b, _, next) { next(null, b); }, flush(next) { this.push(c.getAuthTag()); next(); } }), out); await end; return { size: statSync(file).size, hash: await hashed(file) };
}
/** Opens it into a new folder. Nothing's left there if the words are wrong, or any of it has changed. */
export async function unlock(file, folder, words) {
  const size = statSync(file).size, head = Buffer.alloc(HEAD), tag = Buffer.alloc(TAG), fd = openSync(file, 'r'); try { readSync(fd, head, 0, HEAD, 0); readSync(fd, tag, 0, TAG, Math.max(0, size - TAG)); } finally { closeSync(fd); }
  if (size <= HEAD + TAG || !head.subarray(0, MARK.length).equals(MARK)) throw new Error('That isn’t one of these backups, or it’s cut short.');
  const d = createDecipheriv('aes-256-gcm', await keyOf(words, head.subarray(MARK.length, MARK.length + 16)), head.subarray(MARK.length + 16)); d.setAAD(MARK); d.setAuthTag(tag); const part = `${folder}.part`; rmSync(part, { recursive: true, force: true }); mkdirSync(part, { recursive: true, mode: 0o700 }); const { kid, end } = tar(['-C', part, '-xf', '-'], ['pipe', 'ignore', 'ignore']);
  try { await pipeline(createReadStream(file, { start: HEAD, end: size - TAG - 1 }), d, kid.stdin); await end; renameSync(part, folder); } catch { kid.kill(); await end.catch(() => {}); rmSync(part, { recursive: true, force: true }); throw new Error('It doesn’t open. Those aren’t the words, or the file has changed since.'); }
}

const drop = (all) => { for (const d of all) rmSync(d, { recursive: true, force: true, maxRetries: 20 }); };
/** Stopped from outside: whatever's in these goes first, once what's still writing there has ended (gen1.mjs gives its Workers two seconds). Returns what ends the watch for it. */
export function stopped(all, say) {
  const on = ['SIGINT', 'SIGTERM', 'SIGHUP'], stop = () => { if (older?.kill('SIGTERM')) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3000); try { drop(all); say('Stopped. The plain copy is gone.'); } catch { say(`Stopped, but some of the plain copy is still there. Delete it now: ${all[0]} and ${all[1]}`); } process.exit(130); };
  for (const s of on) process.on(s, stop); return () => { for (const s of on) process.off(s, stop); };
}
/** Opens one again, into a folder of its own, and sees that it's all there. Stopped before that, it leaves nothing that isn't locked. */
export async function reopened(file, to, { ask = typed, say = console.log } = {}) {
  const part = `${to}.part`, wrong = unfit(to) ?? unfit(part); if (wrong) throw new Error(wrong); const words = await ask('The words it was locked with: ', true), go = stopped([part, to], say);
  try { if (existsSync(to)) rmSync(to, { recursive: true }); await unlock(file, to, words); const bad = await whole(to); if (bad.length) throw new Error(`${bad.join('\n')}\nWhat did open is in ${to}. It isn’t locked now: delete it when you’ve done.`); } finally { go(); }
  say(`It’s open, and all there, in ${to}. It isn’t locked now: delete it when you’ve done.\nTo start the older InFlite on it: node tools/gen1.mjs --from ${to}`);
}
/** Something typed, that isn't shown if it's a secret. */
function typed(text, secret) {
  if (!process.stdin.isTTY) throw new Error('This has to be typed by someone, in a terminal.'); const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true }); return new Promise((done, fail) => { rl.question(text, (a) => { rl.close(); if (secret) process.stdout.write('\n'); done(a.trim()); }); if (secret) rl._writeToOutput = () => {}; rl.on('SIGINT', () => { rl.close(); fail(new Error('Stopped.')); }); });
}
/** The whole of it. Returns whether there's a proved, locked copy. */
export async function backup(site, to, { run = wrangler, fetch: get = fetch, env = process.env, say = console.log, ask = typed, prove = started, restore = restored, now = Date.now, state = STATE, pause } = {}) {
  const wrong = unfit(to); if (wrong) { say(`${wrong}\nNothing was copied.`); return false; } const lacks = prove === started ? lacking() : null; if (lacks) { say(`${lacks}\nNothing was copied.`); return false; }
  say(`Cloudflare never gives secrets back, so they aren’t in this. Without them some of it can’t be opened:\n${SECRETS.map((s) => `  - ${s}`).join('\n')}`); if (!/^y(es)?$/i.test(await ask('Does your password manager hold all four? (yes or no) '))) { say('Put them there first. Nothing was copied.'); return false; }
  const words = await ask('Words to lock it with, which aren’t shown: ', true); if (words.length < 16) { say('They’re all that keeps it from anyone who finds it, so at least 16 letters: four words will do. Nothing was copied.'); return false; } if (await ask('And again: ', true) !== words) { say('Those weren’t the same. Nothing was copied.'); return false; }
  const plain = join(to, 'plain'), scratch = join(to, 'scratch'), file = join(to, `inflite-${new Date(now()).toISOString().slice(0, 10)}.locked`), clear = () => drop([plain, scratch]);
  mkdirSync(to, { recursive: true, mode: 0o700 }); for (const d of ['d1', 'r2', 'kv']) mkdirSync(join(plain, d), { recursive: true, mode: 0o700 }); const go = stopped([plain, scratch, file], say);
  try {
    const cf = cloudflare(site, { run, fetch: get, env, pause, needs: NEEDS }), all = await inventory(site, cf, { run }), m = { at: new Date(now()).toISOString(), mailbox: all.mailbox, d1: {}, r2: {}, kv: {}, workers: {}, routes: [], domains: [], secrets: SECRETS, not: 'Durable Objects: they only hold what’s passing through.' };
    say('Copying. It only reads.'); for (const d of all.d1) m.d1[d.name] = await database(site, d, plain, { run, say, scratch, restore }); for (const b of all.r2) m.r2[b] = await bucket(cf, all.account, b, plain, { say, get, env }); for (const k of all.kv) m.kv[k.name] = await values(cf, all.account, k, plain, { say });
    for (const w of await cf.again(() => cf.ask(`/accounts/${all.account}/workers/scripts`))) m.workers[w.id] = (await cf.again(() => cf.ask(`/accounts/${all.account}/workers/scripts/${w.id}/deployments`))).deployments?.[0]?.versions ?? [];
    m.routes = (await zone(site, { run, fetch: get, env, pause }).routes()).map(({ pattern, script }) => ({ pattern, script })); m.domains = (await cf.again(() => cf.ask(`/accounts/${all.account}/workers/domains`))).map(({ hostname, service }) => ({ hostname, service })); writeFileSync(join(plain, 'manifest.json'), `${JSON.stringify(m, null, 1)}\n`);
    say('Proving it: every file against its sum, then the older InFlite itself, started on the copy. It takes a few minutes'); const bad = await whole(plain); if (bad.length) throw new Error(`${some(bad.length, 'file')} didn’t come whole.`); await prove(plain, join(scratch, 'gen1'));
    say('Locking it'); const { size, hash: sum } = await lock(plain, file, words); await unlock(file, join(scratch, 'again'), words); const odd = await whole(join(scratch, 'again')); if (odd.length) throw new Error('It was locked, and what opens again isn’t the same.'); clear();
    mkdirSync(state, { recursive: true }); writeFileSync(join(state, 'backup.json'), `${JSON.stringify({ at: now(), hash: sum, size, proved: true }, null, 2)}\n`);
    say(`It’s done, and it opens: ${file}\n${bytes(size)}. SHA-256 ${sum}\nThe plain copy is gone. Put this file in two places that aren’t Cloudflare, and the words in neither.`); return true;
  } catch (e) { rmSync(file, { force: true }); say(`${e.message}\nThere’s no backup, and nothing of it was left on this machine.`); return false; }
  finally { clear(); go(); }
}
/** What was asked for, from the command line. Throws, in words, when it can't be told. */
export function asked(args) {
  const i = args.indexOf('--to'), to = i < 0 ? null : args[i + 1], rest = i < 0 ? args : args.filter((_, n) => n !== i && n !== i + 1); if (!to || to.startsWith('--')) throw new Error(`Say where: --to FOLDER, a new one outside any repository.`);
  const [what, file, ...more] = rest; if (what === 'live' && file === undefined) return { to: resolve(to) }; if (what === 'open' && file && !more.length) return { open: resolve(file), to: resolve(to) }; throw new Error('Say live, or open FILE. Only the live site is backed up: everything on staging is invented.');
}
if (import.meta.main) {
  let o; try { o = asked(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(2); }
  try {
    if (!o.open) { if (!await backup(siteOf('live'), o.to)) process.exitCode = 1; }
    else await reopened(o.open, o.to);
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
