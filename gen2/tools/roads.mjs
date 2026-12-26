// The route planner's road map: 1,400 files, too many to keep in the repository. .github/workflows/gen2-roads.yml makes it, and keeps it as one file with a release of its own.
// services/routes/roads.json says which one InFlite uses, and what it adds up to. It's unpacked into services/routes/.roads, and wrangler sends it from there with the Worker, which is all that can read it.
//   node tools/roads.mjs              gets the one that's named there, if it isn't here already. A release does this by itself
//   node tools/roads.mjs --take NAME  names another: a release of this repository, such as roads-2026-12-25-ab9c062
import { createHash } from 'node:crypto'; import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'; import { basename, join } from 'node:path'; import { Readable, Transform } from 'node:stream'; import { pipeline } from 'node:stream/promises'; import { createGunzip } from 'node:zlib';
import { root } from './source.mjs';

const FILE = join(root, 'services/routes/roads.json'), FROM = 'https://github.com/georgefarrowgreen1/inflite/releases/download';
export const lock = JSON.parse(readFileSync(FILE, 'utf8')), at = join(root, 'services/routes/.roads');
/** What's written beside the map once all of it's there. (it isn't sent: .assetsignore) */
const MARK = '.whole';
export const hereIs = ({ to = at, lock: l = lock } = {}) => { try { return readFileSync(join(to, MARK), 'utf8') === l.sha256; } catch { return false; } };

/** Files out of a tar, each into the one folder. Only plain files with names the map has: whatever else is in it isn't the map. */
export async function unpack(tar, to) {
  let held = Buffer.alloc(0), n = 0, file = null; const parts = [];
  for await (const bytes of tar instanceof Uint8Array ? [tar] : tar) {
    held = held.length ? Buffer.concat([held, bytes]) : Buffer.from(bytes);
    for (;;) {
      if (file) { const part = held.subarray(0, file.left); if (part.length) { parts.push(Buffer.from(part)); file.left -= part.length; held = held.subarray(part.length); } if (file.left) break; if (held.length < file.pad) break; held = held.subarray(file.pad); if (file.name) { writeFileSync(join(to, file.name), Buffer.concat(parts)); n++; } parts.length = 0; file = null; }
      if (held.length < 512) break; const head = held.subarray(0, 512); held = held.subarray(512); if (head.every((b) => !b)) continue;
      const text = (from, long) => head.toString('latin1', from, from + long).replace(/\0.*$/s, ''), size = parseInt(text(124, 12).trim(), 8), type = text(156, 1) || '0', name = text(0, 100).replace(/^\.\//, ''); if (!Number.isSafeInteger(size) || size < 0) throw new Error('that isn’t a road map');
      if (type === '5') continue; if (type !== '0' || !/^(?:\d{1,4}\.bin|kinds\.json|map\.json)$/.test(name)) throw new Error(`the road map has something else in it: ${JSON.stringify(name)}`); file = { name, left: size, pad: (512 - size % 512) % 512 };
    }
  }
  if (file || held.length) throw new Error('the road map isn’t whole'); return n;
}

export async function fetchRoads({ say = console.log, to = at, lock: l = lock, get = fetch } = {}) {
  if (hereIs({ to, lock: l })) return to; say(`Getting the road map: ${basename(new URL(l.url).pathname)}, ${Math.round(l.bytes / 1e6)} MB.`);
  const near = `${to}.new`, kept = `${to}.tar.gz`; rmSync(near, { recursive: true, force: true }); mkdirSync(near, { recursive: true });
  try {
    // (all of it is added up before any of it's opened)
    for (let i = 1; ; i++) { try { const r = await get(l.url); if (!r.ok) throw new Error(`${new URL(l.url).host} answered ${r.status}`); const sum = createHash('sha256'); await pipeline(Readable.fromWeb(r.body), new Transform({ transform(b, _, done) { sum.update(b); done(null, b); } }), createWriteStream(kept)); const is = sum.digest('hex'); if (is !== l.sha256) throw new Error(`it isn’t the road map that was asked for: it adds up to ${is}`); break; } catch (e) { if (i >= 3) throw new Error(`Couldn’t get the road map: ${e.message}`, { cause: e }); say(`That didn’t work (${e.message}). Trying again.`); } }
    const n = await unpack(createReadStream(kept).pipe(createGunzip()), near); if (n !== l.squares + 2) throw new Error(`the road map has ${n} files, and should have ${l.squares + 2}`);
    writeFileSync(join(near, '.assetsignore'), `${MARK}\n.assetsignore\n`); writeFileSync(join(near, MARK), l.sha256); rmSync(to, { recursive: true, force: true }); renameSync(near, to); say('The road map’s here.'); return to;
  } finally { rmSync(near, { recursive: true, force: true }); rmSync(kept, { force: true }); }
}

/** Another map: got, added up, and written down. */
async function take(name) {
  if (!/^roads-[\w.-]+$/.test(name)) throw new Error('Say which: roads-2026-12-25-ab9c062, or such.'); const url = `${FROM}/${name}/roads.tar.gz`, r = await fetch(url); if (!r.ok) throw new Error(`There’s no ${name}: ${r.status}.`);
  const sum = createHash('sha256'); let bytes = 0; const near = `${at}.look`; rmSync(near, { recursive: true, force: true }); mkdirSync(near, { recursive: true });
  try { await unpack(Readable.fromWeb(r.body).pipe(new Transform({ transform(b, _, done) { sum.update(b); bytes += b.length; done(null, b); } })).pipe(createGunzip()), near); const squares = readdirSync(near).filter((f) => f.endsWith('.bin')).length; writeFileSync(FILE, `${JSON.stringify({ url, sha256: sum.digest('hex'), bytes, squares }, null, 2)}\n`); console.log(`services/routes/roads.json says ${name} now: ${squares} squares. Try it (docs/roads.md), then release it.`); } finally { rmSync(near, { recursive: true, force: true }); }
}
if (import.meta.main) { const i = process.argv.indexOf('--take'); await (i > 0 ? take(process.argv[i + 1] ?? '') : fetchRoads()).catch((e) => { console.error(e.message); process.exitCode = 1; }); }
