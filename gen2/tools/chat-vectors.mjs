// Fixed examples of everything Chat locks, for packages/crypto/test/chat-vectors.json: node tools/chat-vectors.mjs [--check] [--from <the first generation's repository>]
// `gen1` is made by the first generation's own file, run as it is with the same "random" bytes every time. `now` is made from docs/keys.md with Node's own
// crypto and none of packages/crypto, so that the page, this and the package can't all be wrong together. Everyone in them is invented.
import { createCipheriv, createECDH, createHash, hkdfSync } from 'node:crypto'; import { existsSync, readFileSync, writeFileSync } from 'node:fs'; import { join, resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
const HERE = resolve(import.meta.dirname, '..'), OUT = join(HERE, 'packages/crypto/test/chat-vectors.json');
/** Where the first generation is, when it's beside this repository. */
export const BESIDE = resolve(HERE, '../../georgefarrowgreen');

const sha = (alg, ...b) => { const h = createHash(alg); for (const x of b) h.update(x); return h.digest(); }, b64u = (b) => Buffer.from(b).toString('base64url');
/** Bytes that look random and are the same every time. */
const stream = (seed) => { let n = 0, left = Buffer.alloc(0); return (size) => { while (left.length < size) left = Buffer.concat([left, sha('sha256', `${seed}/${n++}`)]); const out = left.subarray(0, size); left = left.subarray(size); return out; }; };
const person = (name, id) => { const e = createECDH('prime256v1'), d = sha('sha256', `an invented key for ${name}`); e.setPrivateKey(d); const p = e.getPublicKey(); return { id, key: b64u(p), jwk: { kty: 'EC', crv: 'P-256', x: b64u(p.subarray(1, 33)), y: b64u(p.subarray(33)), d: b64u(d) } }; };
const people = () => ({ maya: person('Maya', '0a1b2c3d-0000-4000-8000-000000000001'), tom: person('Tom', '0a1b2c3d-0000-4000-8000-000000000002'), ada: person('Ada', '0a1b2c3d-0000-4000-8000-000000000003') });
const pub = ({ jwk: { kty, crv, x, y } }) => ({ kty, crv, x, y });

/** The first generation's, from its own `E2E`. */
export async function gen1(E2E) {
  const random = stream('gen1'), all = people(), { maya, tom } = all;
  crypto.getRandomValues = (a) => { a.set(random(a.length)); return a; };
  try {
    const priv = Object.fromEntries(await Promise.all(Object.entries(all).map(async ([k, p]) => [k, await E2E.importPriv(p.jwk)]))), base = (a, b) => E2E.pair(priv[a], pub(all[b])), id = (n) => `0a1b2c3d-1111-4000-8000-${String(n).padStart(12, '0')}`, group = id(900), pairs = [];
    // one of every type it knows…
    const said = { msg: { t: 'Kites on Saturday?' }, react: { r: '❤️', m: id(1) }, wrap: { k: 'a2V5', h: 'aGFzaA==' }, via: { t: 'Left at the harbour' }, note: { t: 'Windy here' }, pins: { pins: { [tom.id]: `${tom.jwk.x}.${tom.jwk.y}` }, at: 1767225600000 }, draft: { d: { [tom.id]: 'Bring the' } } };
    let n = 0; for (const type of E2E.TYPES) { const own = type === 'pins' || type === 'draft', meta = { type, id: own ? (type === 'pins' ? 'pins' : 'drafts') : id(++n), from: maya.id, to: own ? maya.id : tom.id }; pairs.push({ meta, sealed: await E2E.seal(await base('maya', own ? 'maya' : 'tom'), meta, said[type]), says: said[type] }); }
    // …and one from before the type was bound, which it only opens now
    const old = { id: id(50), from: tom.id, to: maya.id }, salt = random(16), iv = random(12), b64 = (b) => Buffer.from(b).toString('base64'), aes = async (key, aad, o) => b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(aad) }, key, new TextEncoder().encode(JSON.stringify(o))));
    pairs.push({ meta: { type: 'msg', ...old }, sealed: JSON.stringify({ v: 1, s: b64(salt), iv: b64(iv), d: await aes(await E2E.msgKey(await base('tom', 'maya'), salt), `inflight/v1|${old.id}|${old.from}|${old.to}`, { t: 'The first one' }) }), says: { t: 'The first one' } });
    const wrapped = async (mid, inside) => { const out = {}; for (const [k, p] of Object.entries(all)) out[k] = await E2E.seal(await base('maya', k), { type: 'wrap', id: mid, from: maya.id, to: p.id }, inside); return out; }, groups = [];
    for (const [type, says] of [['msg', { t: 'Tea at four?' }], ['react', { r: '👍', m: id(1) }]]) { const meta = { type, id: id(++n), from: maya.id, group }, { body, key, h } = await E2E.sealGroup(meta, says); groups.push({ meta, body, boxes: await wrapped(meta.id, { k: key, h }), says }); }
    const raw = random(32), first = { type: 'msg', id: id(51), from: maya.id, group }, says = { t: 'The first in a group' };
    groups.push({ meta: first, body: JSON.stringify({ v: 1, iv: b64(iv), d: await aes(await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']), `inflight/group/v1|${first.id}|${first.from}|${group}`, says) }), boxes: await wrapped(first.id, { k: b64(raw) }), says });
    const files = []; for (const kind of ['photo', 'voice']) { const plain = random(200), mid = id(++n), { k, iv: with_, data } = await E2E.sealPhoto(mid, plain, kind); files.push({ id: mid, kind, k, iv: with_, data: b64u(data), plain: b64u(plain) }); }
    return { pairs, groups, files, safety: { of: ['maya', 'tom'], digits: await E2E.safety(maya.id, pub(maya), tom.id, pub(tom)) } };
  } finally { delete crypto.getRandomValues; }
}

/* This generation's, by the page: `ctx`, HKDF, AES-256-GCM, and the shapes under "Chat". */
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; }, ctx = (...p) => Buffer.concat(p.flatMap((x) => { const b = Buffer.from(String(x)); return [u32(b.length), b]; }));
const LOCK = (random, ikm, salt, c, plain) => { const iv = random(12), a = createCipheriv('aes-256-gcm', Buffer.from(hkdfSync('sha256', ikm, salt ?? Buffer.alloc(32), c, 32)), iv).setAAD(c); return Buffer.concat([iv, a.update(plain), a.final(), a.getAuthTag()]); };
const Z = (from, to) => { const e = createECDH('prime256v1'); e.setPrivateKey(Buffer.from(from.jwk.d, 'base64url')); return e.computeSecret(Buffer.from(to.key, 'base64url')); };
const pad = (o) => { const n = Buffer.byteLength(JSON.stringify({ ...o, z: '' })), size = [1024, 4096, 8192].find((s) => s >= n) ?? Math.ceil(n / 4096) * 4096; return Buffer.from(JSON.stringify({ ...o, z: ' '.repeat(size - n) })); };
const CHAT = 'inflite2/chat/1';
export function now() {
  const random = stream('now'), all = people(), { maya, tom, ada } = all, chat = 'cht_kites', to = { acc_maya: maya, acc_tom: tom, acc_ada: ada };
  const seal = (from, parts, what, whom) => { const k = random(32), body = LOCK(random, k, null, ctx(CHAT, 'body', ...parts, from.key), pad(what)), hash = b64u(sha('sha256', body));
    return { k: b64u(k), body, wraps: Object.fromEntries(Object.entries(whom).map(([who, p]) => { const salt = random(16); return [who, Buffer.concat([salt, LOCK(random, Z(from, p), salt, ctx(CHAT, 'wrap', ...parts, from.key, p.key, hash), k)])]; })) }; };
  const list = (n, ps) => b64u(sha('sha256', ctx('inflite2/chat-list/1', chat, n, ...ps.map((p) => p.key).sort()))), everyone = Object.values(to), every = Object.entries(to).map(([account, p]) => ({ account, key: p.key }));
  const said = [
    [{ kind: 'said', chat, id: 'msg_saturday', n: 0 }, { v: 1, t: 'Kites on Saturday?', list: { n: 3, h: list(3, everyone) } }], [{ kind: 'said', chat, id: 'msg_saturday', n: 1 }, { v: 1, t: 'Kites on Sunday? 🪁', list: { n: 3, h: list(3, everyone) } }],
    [{ kind: 'mark', chat, id: 'mrk_yes', n: 0, on: 'msg_saturday' }, { say: 'yes' }], [{ kind: 'later', chat, id: 'msg_reminder', n: 0 }, { v: 1, t: 'Bring string' }], [{ kind: 'join', chat, id: 'msg_joined', n: 3 }, { v: 1, n: 3, add: ['acc_ada'], all: every }],
  ].map(([about, what]) => { const { k, body, wraps } = seal(maya, [about.kind, about.chat, about.id, about.n, ...(about.on ? [about.on] : [])], what, to); return { about, k, body: b64u(body), wraps: Object.fromEntries(Object.entries(wraps).map(([w, b]) => [w, b64u(b)])), what }; });
  const keys = { v: 1, who: { acc_tom: { key: tom.key, old: [] } } }, own = seal(maya, ['kept', 'me', 'keys', 4], keys, { me: maya }), bytes = random(100), fk = random(32), inside = Buffer.concat([u32(bytes.length), bytes]);
  const sixty = sha('sha512', ctx('inflite2/chat-safety/1', ...[maya.key, tom.key].sort())), digits = Array.from({ length: 12 }, (_, i) => String([...sixty.subarray(i * 5, i * 5 + 5)].reduce((v, b) => (v * 256 + b) % 100000, 0)).padStart(5, '0'));
  return { from: 'maya', said, kept: { name: 'keys', version: 4, box: b64u(Buffer.concat([own.wraps.me, own.body])), what: keys },
    file: { chat, file: 'cfl_kite', k: b64u(fk), data: b64u(LOCK(random, fk, null, ctx(CHAT, 'file', chat, 'cfl_kite'), Buffer.concat([inside, Buffer.alloc(16384 - inside.length)]))), plain: b64u(bytes) }, list: { chat, n: 3, hash: list(3, everyone) }, safety: { of: ['maya', 'tom'], digits } };
}

export const made = async (E2E) => ({ people: people(), gen1: await gen1(E2E), now: now() });
export const olderOf = async (at = BESIDE) => existsSync(join(at, 'pigeon/crypto.js')) ? (await import(pathToFileURL(join(at, 'pigeon/crypto.js')).href)).E2E : null;
if (import.meta.main) {
  const from = process.argv.indexOf('--from'), E2E = await olderOf(from > 0 ? resolve(process.argv[from + 1]) : BESIDE); if (!E2E) { console.error('The first generation isn’t beside this repository. Say where it is: --from <folder>.'); process.exit(2); }
  const text = `${JSON.stringify(await made(E2E), null, 1)}\n`;
  if (process.argv.includes('--check')) { const same = existsSync(OUT) && readFileSync(OUT, 'utf8') === text; console.log(same ? 'Chat’s examples: just as they’d be made now.' : 'Chat’s examples aren’t what would be made now. A format may never change: a new one gets a new label.'); process.exitCode = same ? 0 : 1; }
  else { writeFileSync(OUT, text); console.log(`Written: ${OUT}`); }
}
