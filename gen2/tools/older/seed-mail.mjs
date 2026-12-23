#!/usr/bin/env node
// An older mailbox for staging, to practise moving mail from. Its Mail isn't there, only the database and the storage it
// would have kept, inflite2-next-old-mail: so what it would have done, and what would have come to it, is done here, by its own
// code in memory (mail.mjs), and what that changed is written there. Everyone in it is made up.
//
//   node tools/older/seed-mail.mjs --env next          fills it afresh: sixty messages, one of everything
//   node tools/older/seed-mail.mjs late --env next     one more message arrives there, as before the catch-all has moved
//   node tools/older/seed-mail.mjs read --env next     after going back: it reads in what was put back, as its timer would, and says what
//
// Each only says what it would do, until --go is added. It's staging's alone: nothing here can reach the live site, or the real mailbox.
import { randomUUID } from 'node:crypto'; import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { jsonIn, notThere, siteOf, wrangler } from '../cloud.mjs'; import { running, written } from './mail.mjs';

const OURS = /^inflite2-next-/, DO = ['fill', 'late', 'read'], quoted = (n) => `"${n.replaceAll('"', '""')}"`, value = (x) => x === null || x === undefined ? 'NULL' : typeof x === 'number' ? String(x) : `'${String(x).replaceAll('\'', '\'\'')}'`;
/** What's wrong, in words for whoever is practising. */
class Cannot extends Error {}

/** What was asked for, from the command line. */
export function asked(args) {
  const o = { do: 'fill', go: false }, plain = []; let env; for (let i = 0; i < args.length; i++) { if (args[i] === '--go') o.go = true; else if (args[i] === '--env') env = args[++i]; else if (args[i].startsWith('-')) throw new Error(`${args[i]} isn’t something this knows.`); else plain.push(args[i]); }
  if (env !== 'next') throw new Error('Say --env next. It’s only ever practised on staging.'); if (plain.length > 1 || plain[0] && !DO.includes(plain[0]) || plain[0] === 'fill') throw new Error('Say late or read, or nothing to fill it.'); if (plain[0]) o.do = plain[0]; return o;
}
/** Where it's kept, by the names staging's own Mail has for it. Refuses anything that isn't staging's. */
export function placeOf(site) {
  const { d1_databases: dbs = [], r2_buckets: buckets = [], vars } = site.services.mail, at = { db: dbs.find((d) => d.binding === 'OLD_DB')?.database_name, bucket: buckets.find((b) => b.binding === 'OLD_MAIL')?.bucket_name, home: vars.HOME_DOMAIN, mine: dbs.find((d) => d.binding === 'DB')?.database_name };
  if (site.name !== 'next' || ![at.db, at.bucket, at.mine].every((n) => OURS.test(n ?? '')) || !/-next\./.test(at.home ?? '')) throw new Error('That isn’t staging’s mailbox, so nothing was done.'); return at;
}

/* ---- what's there ---- */
/** A mailbox on staging, a command at a time. `folder`: where what's sent and fetched is put meanwhile. */
function cloud(site, at, run, folder) {
  let n = 0; const go = async (args, what) => { const r = await run(site, 'mail', args); if (!r.ok) throw new Cannot(`${`${r.err}\n${r.out}`.trim().split('\n').filter(Boolean).slice(-8).join('\n')}\n${what}`); return r.out; }, temp = (bytes) => { const f = join(folder, `${++n}`); if (bytes !== undefined) writeFileSync(f, bytes); return f; };
  return {
    ask: async (db, sql, what) => { const said = jsonIn(await go(['d1', 'execute', db, '--remote', '--json', '--command', sql], what)); if (!Array.isArray(said)) throw new Cannot(`Its answer couldn’t be read.\n${what}`); return said.map((x) => x.results ?? []); },
    write: (sql, what) => go(['d1', 'execute', at.db, '--remote', '--yes', '--file', temp(sql)], what),
    /** Null only when it's sure there's none: a note whose message seems to be missing is thrown away. */
    async file(key, what) { const f = temp(), r = await run(site, 'mail', ['r2', 'object', 'get', `${at.bucket}/${key}`, '--remote', '--file', f]); if (r.ok && existsSync(f)) return readFileSync(f); if (notThere(r)) return null; throw new Cannot(`${`${r.err}\n${r.out}`.trim().split('\n').slice(-8).join('\n')}\n${what}`); },
    /** Many at a time, those of one type together: a command says it once for all it sends. */
    async put(objects, what) { for (const type of new Set(objects.map((o) => o.type))) { const list = objects.filter((o) => o.type === type).map(({ key, bytes }) => ({ key, file: temp(bytes) })); await go(['r2', 'bulk', 'put', at.bucket, '--remote', '--force', '--content-type', type, '--filename', temp(JSON.stringify(list))], what); } },
    drop: (key, what) => go(['r2', 'object', 'delete', `${at.bucket}/${key}`, '--remote'], what),
    async made() {
      const missing = [], dbs = await run(site, 'mail', ['d1', 'list', '--json']), names = dbs.ok ? jsonIn(dbs.out)?.map((d) => d.name) : null, b = await run(site, 'mail', ['r2', 'bucket', 'info', at.bucket]); if (!names) throw new Cannot('Couldn’t ask Cloudflare what’s there. Nothing was changed.');
      if (!names.includes(at.db)) missing.push(`The database isn’t there: npx wrangler d1 create ${at.db}`); if (!b.ok) { if (!notThere(b) && !/10006|NoSuchBucket/i.test(`${b.err}${b.out}`)) throw new Cannot('Couldn’t ask Cloudflare what’s there. Nothing was changed.'); missing.push(`The storage isn’t there: npx wrangler r2 bucket create ${at.bucket}`); } if (missing.length) throw new Cannot(`Not yet:\n${missing.map((m) => `  - ${m}`).join('\n')}\nNothing was changed.`);
    },
  };
}
const PARTS = "SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\' ORDER BY type <> 'table', rowid", rowsOf = async (DB, name) => (await DB.prepare(`SELECT * FROM ${quoted(name)}`).all()).results;
/** The older Mail's own code, with what's on staging in it. `changed()` says what it has done to it since, as SQL and as files. */
async function brought(c, at) {
  const fault = 'Nothing was changed.', [parts] = await c.ask(at.db, PARTS, fault), tables = parts.filter((p) => p.type === 'table').map((p) => p.name); if (!tables.includes('messages')) throw new Cannot('There’s nothing in it yet. Fill it first: node tools/older/seed-mail.mjs --env next --go');
  const rows = await c.ask(at.db, tables.map((t) => `SELECT * FROM ${quoted(t)}`).join('; '), fault), x = await running({ home: at.home }), was = new Map(); if (rows.length !== tables.length) throw new Cannot(`Only part of it could be read.\n${fault}`);
  for (const p of parts) await x.DB.prepare(p.sql).run(); for (const [i, t] of tables.entries()) for (const r of rows[i]) await x.DB.prepare(`INSERT INTO ${quoted(t)} (${Object.keys(r).map(quoted).join(', ')}) VALUES (${Object.values(r).map(() => '?').join(', ')})`).bind(...Object.values(r)).run();
  for (const t of tables) was.set(t, await rowsOf(x.DB, t));
  return { ...x, async changed() {
    const sql = []; for (const t of tables) {
      const { results: cols } = await x.DB.prepare(`SELECT name FROM pragma_table_info(?1) WHERE pk > 0 ORDER BY pk`).bind(t).all(), own = (r) => JSON.stringify(cols.map((k) => r[k.name])), then = new Map(was.get(t).map((r) => [own(r), JSON.stringify(r)])), now = await rowsOf(x.DB, t), kept = new Set(now.map(own)); if (!cols.length) continue;
      // (a key it makes for notices when it finds it has none is no use to anyone, and doesn't belong there)
      const mine = (r) => t !== 'meta' || !String(r.k).startsWith('vapid'); for (const r of was.get(t)) if (!kept.has(own(r))) sql.push(`DELETE FROM ${quoted(t)} WHERE ${cols.map((k) => `${quoted(k.name)} = ${value(r[k.name])}`).join(' AND ')};`);
      for (const r of now) if (mine(r) && then.get(own(r)) !== JSON.stringify(r)) sql.push(`INSERT OR REPLACE INTO ${quoted(t)} (${Object.keys(r).map(quoted).join(', ')}) VALUES (${Object.values(r).map(value).join(', ')});`);
    }
    return sql.length ? `${sql.join('\n')}\n` : '';
  } };
}
const filed = (all) => [...all].map(([key, o]) => ({ key, type: o.type ?? 'application/octet-stream', bytes: o.bytes })), count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** How far staging has got with moving it. Nobody's there yet, or it has none of the tables: not at all. */
const stateOf = async (c, at) => { const [has] = await c.ask(at.mine, "SELECT name FROM sqlite_master WHERE name = 'crossings'", 'Nothing was changed.'); if (!has?.length) return null; return (await c.ask(at.mine, 'SELECT state FROM crossings LIMIT 1', 'Nothing was changed.'))[0]?.[0]?.state ?? null; };
/** What going back put there, by the names it was given. (Storage can't be listed from here, so staging's own Mail says) */
const givenBack = async (c, at, state) => state === null ? [] : (await c.ask(at.mine, "SELECT hash AS id FROM carried WHERE kind = 'returned' ORDER BY at", 'Nothing was changed.'))[0].map((r) => String(r.id)).filter((id) => /^[0-9a-f-]{36}$/.test(id));

/* ---- doing it ---- */
/** One of the three. Answers whether it was done; says so in words. */
export async function seed(site, o, { run = wrangler, say = console.log, now = Date.now(), big = true } = {}) {
  const at = placeOf(site), again = `node tools/older/seed-mail.mjs${o.do === 'fill' ? '' : ` ${o.do}`} --env next`, folder = mkdtempSync(join(tmpdir(), 'older-mail-')), c = cloud(site, at, run, folder), half = `It may be half done. The same command again puts it right: ${again} --go`;
  try {
    if (!o.go) { say(`${{ fill: `This empties ${at.db} and fills it with an invented mailbox: its database, and its files in the storage of the same name.`, late: `This has one more message from someone made up arrive in ${at.db}.`, read: `This reads in what going back has put in ${at.bucket}, as the older Mail would within five minutes, and takes each one’s note away.` }[o.do]}\nNothing was done. Add --go to do it.`); return true; }
    await c.made(); const state = await stateOf(c, at);
    if (o.do === 'fill') {
      if (['switching', 'on', 'going back'].includes(state)) throw new Cannot('Mail is on staging’s InFlite 2 now, so what’s here is what it came from. Go back first, in Settings, Moved from the older InFlite. Nothing was changed.');
      const { sql, objects } = await written({ now, home: at.home, big }); for (const id of await givenBack(c, at, state)) await c.drop(`pending/${id}`, half); await c.put(objects, half); await c.write(sql, half); say(`Filled ${at.db}: sixty-odd messages, and ${count(objects.length, 'file')}. Now copy it, in Settings, Moved from the older InFlite, and compare the counts. Then: node tools/older/seed-mail.mjs late --env next`); return true;
    }
    const x = await brought(c, at);
    if (o.do === 'late') {
      const from = 'tom@field.example', to = `hello@${at.home}`, subject = `Came the old way, ${new Date(now).toISOString().slice(11, 19)}`; await quietly(() => x.come(from, to, new TextEncoder().encode(`From: Tom Okoro <${from}>\r\nTo: ${to}\r\nSubject: ${subject}\r\nDate: ${new Date(now).toUTCString()}\r\nMessage-ID: <${randomUUID()}@field.example>\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nThe allotment gate is open until six.\r\n`)));
      await c.put(filed(x.MAIL.all), half); await c.write(await x.changed(), half); say(`“${subject}” has arrived there. ${state === 'on' ? 'It should be in Mail within a minute, once.' : 'Copy again, or switch, and it comes too.'}`); return true;
    }
    const given = await givenBack(c, at, state), notes = [], lost = [];
    for (const id of given) { const note = await c.file(`pending/${id}`, 'Nothing was changed.'); if (!note) continue; const raw = await c.file(`raw/${id}.eml`, 'Nothing was changed.'); notes.push(id); if (!raw) lost.push(id); else await x.MAIL.put(`raw/${id}.eml`, raw, { httpMetadata: { contentType: 'message/rfc822' } }); await x.MAIL.put(`pending/${id}`, note, { httpMetadata: { contentType: 'application/json' } }); }
    if (!notes.length) { say(`Nothing’s waiting to be read there${given.length ? `: ${count(given.length, 'message')} put back, and all of them in` : ''}.`); return true; }
    const before = new Set(x.MAIL.all.keys()), waiting = () => notes.filter((id) => x.MAIL.all.has(`pending/${id}`)); for (let n = Infinity; waiting().length && waiting().length < n;) { n = waiting().length; await quietly(() => x.read()); }
    const read = notes.filter((id) => !waiting().includes(id) && !lost.includes(id)), subjects = (await rowsOf(x.DB, 'messages')).filter((m) => read.includes(m.id)).map((m) => `  - ${m.subject || '(no subject)'}`);
    await c.put(filed(x.MAIL.all).filter((f) => !before.has(f.key)), half); const sql = await x.changed(); if (sql) await c.write(sql, half); for (const id of notes) if (!waiting().includes(id)) await c.drop(`pending/${id}`, half);
    say([`Read in ${count(read.length, 'message')}:`, ...subjects, ...lost.length ? [`${count(lost.length, 'note')} had no message with it.`] : [], ...waiting().length ? [`${count(waiting().length, 'message')} couldn’t be read yet.`] : [], 'Each should be in Mail once, within a minute, with nothing else changed.'].join('\n')); return !lost.length && !waiting().length;
  } catch (e) { if (!(e instanceof Cannot)) throw e; say(e.message); return false; } finally { rmSync(folder, { recursive: true, force: true }); }
}
/** Its own code says things as it goes, for its logs. */
async function quietly(f) { const { log, error } = console; console.log = console.error = () => {}; try { return await f(); } finally { console.log = log; console.error = error; } }

if (import.meta.main) { try { if (!await seed(siteOf('next'), asked(process.argv.slice(2)))) process.exitCode = 1; } catch (e) { console.error(e.message); process.exitCode = 2; } }
