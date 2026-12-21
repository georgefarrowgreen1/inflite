// Hive 10.0: the keys for end-to-end encrypted sync, as docs/hive-sync-keys.md (v2) describes. Only Web Crypto.
// Nothing here talks to the server: it makes and checks the values the server stores, and the server never sees a key
// that opens them, nor can it choose one (a K is accepted only against its commit in a log signed by members).
const encoder = new TextEncoder(), decoder = new TextDecoder();
const subtle = () => globalThis.crypto.subtle;
const FORMAT = 1;
export const syncLimits = Object.freeze({ members: 9, name: 40, entries: 2000, entry: 2048, epoch: 1e6 });
const ECDH = { name: "ECDH", namedCurve: "P-256" }, ECDSA = { name: "ECDSA", namedCurve: "P-256" }, SIGN = { name: "ECDSA", hash: "SHA-256" };
const HEX32 = /^[a-f0-9]{32}$/, HEX64 = /^[a-f0-9]{64}$/;

const random = n => globalThis.crypto.getRandomValues(new Uint8Array(n));
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
function check(ok, code = "invalid") { if (!ok) throw Error(code); }
// (in slices: spreading a record's bytes into one call overflows the stack past about 100 KB)
export const b64 = bytes => {
  let text = "";
  for (let at = 0; at < bytes.length; at += 32768) text += String.fromCharCode.apply(null, bytes.subarray(at, at + 32768));
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
export const unb64 = text => {
  check(typeof text === "string" && text.length <= 360000 && /^[\w-]*$/.test(text) && text.length % 4 !== 1, "refused");
  const out = Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  check(b64(out) === text, "refused"); // one spelling per value, so strings can be compared
  return out;
};
const sha256 = async bytes => new Uint8Array(await subtle().digest("SHA-256", bytes));
// (labels: fixed words, lower-case hex and decimal numbers only, so joining with "/" is unambiguous)
const label = (...parts) => {
  for (const p of parts) check(typeof p === "number" ? Number.isSafeInteger(p) && p >= 0 : typeof p === "string" && /^[a-z0-9 ._-]+$/.test(p));
  return parts.join("/");
};
const epochOf = epoch => { check(Number.isSafeInteger(epoch) && epoch >= 1 && epoch <= syncLimits.epoch); return epoch; };
const markerOf = marker => { check(HEX32.test(marker)); return marker; };
export const newId = () => hex(random(16));

// ---- sealing: format ‖ iv ‖ AES-GCM
async function seal(key, aad, plain) {
  const iv = random(12);
  return concat(Uint8Array.of(FORMAT), iv, new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv, additionalData: encoder.encode(aad) }, key, plain)));
}
async function open(key, aad, sealed) {
  check(sealed instanceof Uint8Array && sealed.length >= 29 && sealed[0] === FORMAT, "refused");
  try { return new Uint8Array(await subtle().decrypt({ name: "AES-GCM", iv: sealed.subarray(1, 13), additionalData: encoder.encode(aad) }, key, sealed.subarray(13))); }
  catch { throw Error("refused"); }
}
async function hkdf(secret, salt, info, algorithm = { name: "AES-GCM", length: 256 }, usage = ["encrypt", "decrypt"]) {
  const base = await subtle().importKey("raw", secret, "HKDF", false, ["deriveKey"]);
  return subtle().deriveKey({ name: "HKDF", hash: "SHA-256", salt, info: encoder.encode(info) }, base, algorithm, false, usage);
}

// ---- the recovery key R: 32 Crockford base32 characters (160 bits) in groups of four, then two check characters
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
function base32(bytes) {
  let bits = 0, value = 0, out = "";
  for (const b of bytes) { value = ((value << 8) | b) & 0xffff; bits += 8; while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; } }
  return out;
}
function unbase32(text) {
  let bits = 0, value = 0; const out = [];
  for (const c of text) {
    const n = ALPHABET.indexOf(c); check(n >= 0, "mistyped");
    value = ((value << 5) | n) & 0xffff; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return new Uint8Array(out);
}
// Two check characters: one from a hash, then one that makes x -> 2x + d over GF(32) (x^5 + x^2 + 1) end at zero. The
// second catches every single mistyped character and every swap of two neighbours, check characters included.
const times2 = x => ((x << 1) ^ (x & 16 ? 0x25 : 0)) & 31;
const gf = text => [...text].reduce((x, c) => times2(x) ^ ALPHABET.indexOf(c), 0);
async function checkChars(bytes) {
  const d = await sha256(concat(encoder.encode("inflite hive recovery check v2"), bytes));
  const body = base32(bytes) + ALPHABET[d[0] >> 3];
  return ALPHABET[d[0] >> 3] + ALPHABET[times2(gf(body))];
}
export async function recoveryText(bytes) {
  check(bytes instanceof Uint8Array && bytes.length === 20);
  return [...base32(bytes).match(/.{4}/g), await checkChars(bytes)].join("-");
}
export async function parseRecovery(text) {
  check(typeof text === "string" && text.length <= 80, "mistyped");
  const plain = text.toUpperCase().replace(/[\s-]+/g, "").replace(/O/g, "0").replace(/[IL]/g, "1").replace(/U/g, "V");
  check(plain.length === 34 && [...plain].every(c => ALPHABET.includes(c)) && gf(plain) === 0, "mistyped");
  const bytes = unbase32(plain.slice(0, 32));
  check(bytes.length === 20 && await checkChars(bytes) === plain.slice(32), "mistyped");
  return bytes;
}

// ---- the words two screens compare (one byte, one word; 256 words)
export const WORDS = Object.freeze(("acid acorn actor adapt alarm album alley amber angle apple apron arena armor arrow atlas attic audio badge " +
  "bagel baker bamboo banjo barn basil beach beard berry bison blade blaze blend bloom board bonus boost brain brave " +
  "bread brick brook brush bucket buffalo bugle cabin cable cactus camel candle canoe canyon carbon cargo carpet castle " +
  "cedar cello chalk charm cherry chess chief chimney cider circus citrus clam clay cliff clock cloud clover coach " +
  "cobra cocoa comet copper coral cotton cougar crane crater crayon crisp crown crystal cube cupid daisy dance delta " +
  "denim desert diesel dingo dolphin donut dragon drum dune eagle easel echo eclipse elbow elder ember emerald engine " +
  "falcon feather fern ferry fiddle flame flint flute forest fossil fox frost galaxy garden garlic gecko geyser ginger " +
  "glacier globe goblet granite grape gravel guitar hammer harbor harp hazel helmet heron hippo honey hornet husky " +
  "igloo island ivory jacket jaguar jasmine jelly jewel jigsaw jungle kayak kernel kettle kiwi koala ladder lagoon " +
  "lantern lava lemon lily linen lizard llama lobster locket lotus lunar magnet mango maple marble meadow melon meteor " +
  "mint mirror mocha monkey mosaic moss motor mountain muffin nectar needle nickel noodle nutmeg oasis ocean olive " +
  "onion orbit orchid otter oyster paddle panda papaya parrot pastel peach pebble pepper piano pickle pigeon pillow " +
  "pine pirate pixel planet plum polar poppy pretzel prism pumpkin puzzle quartz quill rabbit radar radish raven reef " +
  "rhino ribbon river robin rocket rose ruby saddle saffron salmon sapphire satin scarf shadow shell silver sketch " +
  "sled slipper snail socket sonar spice spider spruce").split(" "));
if (WORDS.length !== 256 || new Set(WORDS).size !== 256) throw Error("words");

// ---- a member's keys: E receives grants (ECDH), A signs the log (ECDSA). Private parts never leave the device.
export async function newMemberKeys(extractable = false) {
  const [e, a] = await Promise.all([subtle().generateKey(ECDH, extractable, ["deriveBits"]), subtle().generateKey(ECDSA, extractable, ["sign", "verify"])]);
  const raw = async k => new Uint8Array(await subtle().exportKey("raw", k));
  return { e: e.privateKey, a: a.privateKey, ePublic: await raw(e.publicKey), aPublic: await raw(a.publicKey) };
}
const point = raw => { check(raw instanceof Uint8Array && raw.length === 65 && raw[0] === 4, "refused"); return raw; };
const ecdhPublic = raw => subtle().importKey("raw", point(raw), ECDH, true, []);
const ecdsaPublic = raw => subtle().importKey("raw", point(raw), ECDSA, true, ["verify"]);
const bytesOf = (value, n) => { check(value instanceof Uint8Array && value.length === n, "invalid"); return value; };

// ---- grants: K for one member's E, ECIES with a new ephemeral key each time
const grantInfo = (marker, to, epoch) => label("inflite hive sync grant v1", markerOf(marker), to, epochOf(epoch));
export async function grantKey(K, recipientRaw, { marker, to, epoch }) {
  check(K instanceof Uint8Array && K.length === 32);
  const info = grantInfo(marker, to, epoch), eph = await subtle().generateKey(ECDH, false, ["deriveBits"]);
  const ephRaw = new Uint8Array(await subtle().exportKey("raw", eph.publicKey));
  const shared = new Uint8Array(await subtle().deriveBits({ name: "ECDH", public: await ecdhPublic(recipientRaw) }, eph.privateKey, 256));
  return concat(ephRaw, await seal(await hkdf(shared, concat(ephRaw, recipientRaw), info), info, K));
}
export async function openGrant(grant, ePrivate, ownRaw, { marker, to, epoch }) {
  check(grant instanceof Uint8Array && grant.length > 65 + 29, "refused");
  const info = grantInfo(marker, to, epoch), ephRaw = grant.subarray(0, 65);
  const shared = new Uint8Array(await subtle().deriveBits({ name: "ECDH", public: await ecdhPublic(ephRaw) }, ePrivate, 256));
  const K = await open(await hkdf(shared, concat(ephRaw, ownRaw), info), info, grant.subarray(65));
  check(K.length === 32, "refused");
  return K;
}

// ---- keys made from K for one epoch, and its commit
export async function epochKeys(K, marker, epoch) {
  check(K instanceof Uint8Array && K.length === 32);
  const salt = encoder.encode(label("inflite hive sync v1", markerOf(marker), epochOf(epoch)));
  const [history, memory, index, meta, commit] = await Promise.all([
    hkdf(K, salt, "seal/history"), hkdf(K, salt, "seal/memory"), hkdf(K, salt, "seal/index"), hkdf(K, salt, "seal/meta"),
    hkdf(K, salt, "commit", { name: "HMAC", hash: "SHA-256", length: 256 }, ["sign"])]);
  const tag = hex(new Uint8Array(await subtle().sign("HMAC", commit, encoder.encode(label("inflite hive sync commit v1", marker, epoch)))));
  return Object.freeze({ epoch, history, memory, index, meta, commit: tag });
}
const recordAad = (marker, kind, id, version, epoch) => label("inflite hive sync record v1", markerOf(marker), kind, id, version, epochOf(epoch));
export const KINDS = Object.freeze(["history", "memory", "index", "meta"]);
const kindOf = c => { check(KINDS.includes(c)); return c; };
const recordId = id => { check(typeof id === "string" && /^[a-z0-9._-]{1,80}$/.test(id)); return id; };
export async function sealRecord(keys, marker, kind, id, version, value) {
  check(Number.isSafeInteger(version) && version >= 0);
  return seal(keys[kindOf(kind)], recordAad(marker, kind, recordId(id), version, keys.epoch), encoder.encode(JSON.stringify(value)));
}
export async function openRecord(keys, marker, kind, id, version, sealed) {
  return JSON.parse(decoder.decode(await open(keys[kindOf(kind)], recordAad(marker, kind, recordId(id), version, keys.epoch), sealed)));
}

// ---- the log: an append-only hash chain of entries, each signed by a member of the state before it
const canonical = value => {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") return "{" + Object.keys(value).sort().map(k => JSON.stringify(k) + ":" + canonical(value[k])).join(",") + "}";
  return JSON.stringify(value);
};
const entryBytes = (marker, entry) => encoder.encode(label("inflite hive sync log v1", markerOf(marker)) + "\n" + canonical(entry));
// The hash covers the signed bytes only: ECDSA signatures can be re-spelled ((r, s) and (r, n - s) both verify), so a
// hash over the signature would let the server give devices different heads for the same log.
export const entryHash = async (marker, { entry }) => hex(await sha256(entryBytes(marker, entry)));
const member = (id, keys) => ({ id, e: b64(keys.ePublic), a: b64(keys.aPublic) });
// A new entry after the checked state `state` (null for genesis), signed by `signer` = { id, a }.
export async function appendEntry(marker, state, fields, signer, at = Date.now()) {
  const entry = { v: 1, seq: state ? state.seq + 1 : 1, prev: state ? state.head : null, at, by: signer.id, ...fields };
  return { entry, sig: b64(new Uint8Array(await subtle().sign(SIGN, signer.a, entryBytes(marker, entry)))) };
}
// Only the fields each kind needs, so nothing unchecked rides along in a signed entry.
const FIELDS = { genesis: ["epoch", "commit", "members"], add: ["member"], remove: ["id", "epoch", "commit"], recovery: ["member", "epoch", "commit"], rotate: ["epoch", "commit"] };
function wellFormed(entry) {
  const keys = FIELDS[entry?.kind];
  check(keys && entry.v === 1 && Number.isSafeInteger(entry.at) && entry.at >= 0 && typeof entry.by === "string", "refused");
  const allowed = new Set(["v", "seq", "prev", "at", "by", "kind", ...keys]);
  check(Object.keys(entry).every(k => allowed.has(k)) && keys.every(k => k in entry), "refused");
}
async function validMember(m) {
  try {
    check(m && typeof m === "object" && Object.keys(m).length === 3 && (HEX32.test(m.id) || m.id === "recovery"));
    await ecdhPublic(unb64(m.e)); await ecdsaPublic(unb64(m.a)); // on the curve, or the import refuses
    return true;
  } catch { return false; }
}
// Every entry checked in order, from a genesis the device trusts; the state after the last. `seen` = { seq, head } the
// device checked before: the log must contain it and go no shorter. The state keeps each entry's hash and a short
// history, so a device can check other members' heads and show changes it didn't make.
export async function checkLog(marker, log, { genesis, seen = null } = {}) {
  check(Array.isArray(log) && log.length >= 1 && log.length <= syncLimits.entries, "refused");
  check(HEX64.test(genesis), "refused");
  let state = null;
  const hashes = [], history = [];
  for (const signed of log) {
    const { entry, sig } = signed ?? {};
    check(typeof sig === "string" && entryBytes(marker, entry ?? {}).length <= syncLimits.entry, "refused");
    wellFormed(entry);
    const signer = state ? state.members.get(entry.by) : entry.kind === "genesis" && Array.isArray(entry.members) ? entry.members.find(m => m?.id === entry.by) : null;
    check(signer && entry.seq === (state ? state.seq + 1 : 1) && entry.prev === (state ? state.head : null), "refused");
    let ok = false;
    try { ok = await subtle().verify(SIGN, await ecdsaPublic(unb64(signer.a)), unb64(sig), entryBytes(marker, entry)); } catch {}
    check(ok, "refused");
    for (const m of entry.kind === "genesis" ? entry.members : entry.member ? [entry.member] : []) check(await validMember(m), "refused");
    state = applyEntry(state, entry);
    state.head = await entryHash(marker, signed);
    hashes.push(state.head);
    history.push(state.last);
    if (state.seq === 1) check(state.head === genesis, "refused");
    if (seen && state.seq === seen.seq) check(state.head === seen.head, "fork");
  }
  if (seen) check(state.seq >= seen.seq, "rollback");
  return Object.assign(state, { hashes, history });
}
function applyEntry(state, entry) {
  const next = state ? { ...state, members: new Map(state.members), known: new Map(state.known) } : { members: new Map(), known: new Map(), epoch: 0, commit: null, seq: 0 };
  next.seq = entry.seq;
  next.last = { seq: entry.seq, kind: entry.kind, by: entry.by, at: entry.at, id: entry.id ?? entry.member?.id ?? null };
  const newEpoch = () => {
    check(entry.epoch === next.epoch + 1 && HEX64.test(entry.commit), "refused");
    next.epoch = entry.epoch; next.commit = entry.commit;
  };
  // The recovery identity only adds a device: anything else is done from a member, where every device can see it.
  check(entry.kind === "add" || entry.by !== "recovery", "refused");
  switch (entry.kind) {
    case "genesis":
      check(!state && entry.members.length === 2 && new Set(entry.members.map(m => m.id)).size === 2 &&
        entry.members.some(m => m.id === "recovery") && entry.members.some(m => m.id === entry.by), "refused");
      for (const m of entry.members) { next.members.set(m.id, m); next.known.set(m.id, m); }
      newEpoch(); break;
    case "add":
      check(state && entry.member.id !== "recovery" && !next.members.has(entry.member.id) && next.members.size < syncLimits.members + 1, "refused");
      next.members.set(entry.member.id, entry.member); next.known.set(entry.member.id, entry.member); break;
    case "remove":
      check(state && HEX32.test(entry.id) && next.members.has(entry.id) && entry.id !== entry.by, "refused");
      next.members.delete(entry.id); newEpoch(); break;
    case "recovery":
      check(state && entry.member.id === "recovery", "refused");
      next.members.set("recovery", entry.member); next.known.set("recovery", entry.member); newEpoch(); break;
    case "rotate":
      check(state, "refused"); newEpoch(); break;
    default: check(false, "refused");
  }
  return next;
}
// K is accepted only if it's the one the log committed to for the current epoch.
export async function acceptKey(K, marker, state) {
  const keys = await epochKeys(K, marker, state.epoch);
  check(keys.commit === state.commit, "refused");
  return keys;
}
// Membership changes after `seq` that another device (or the recovery key) made: shown to the person before this
// device writes again, because a removed device working with the server could make one that looks genuine.
export const changesSince = (state, seq, self) => state.history.filter(h => h.seq > seq && h.kind !== "genesis" && h.by !== self);

// ---- heads: each member signs the log as it last checked it. A head that disagrees with this device's log at the
// same seq is a fork; one past it means the server is holding entries back from this device. A member whose head is
// older than `within` hasn't confirmed: the device warns and doesn't write until it has, or the person says to.
// A head also names the version of the member's list of the records it holds (its `meta/book-<id>` record, see
// roof/local-sync.js) and that list's digest, so a device served fewer or older records than another finds out.
const ZERO = "0".repeat(64);
const headBytes = (marker, h) => encoder.encode(label("inflite hive sync head v2", markerOf(marker)) + "\n" + canonical({ by: h.by, seq: h.seq, head: h.head, epoch: h.epoch, at: h.at, book: h.book, digest: h.digest }));
export async function signHead(marker, state, signer, at = Date.now(), { book = 0, digest = ZERO } = {}) {
  check(Number.isSafeInteger(book) && book >= 0 && HEX64.test(digest), "invalid");
  const h = { by: signer.id, seq: state.seq, head: state.head, epoch: state.epoch, at, book, digest };
  return { ...h, sig: b64(new Uint8Array(await subtle().sign(SIGN, signer.a, headBytes(marker, h)))) };
}
export async function verifyHead(marker, state, h) {
  try {
    const m = state.members.get(h?.by);
    check(m && h.by !== "recovery" && Number.isSafeInteger(h.seq) && h.seq >= 1 && HEX64.test(h.head) && Number.isSafeInteger(h.epoch) && Number.isSafeInteger(h.at) &&
      Number.isSafeInteger(h.book) && h.book >= 0 && HEX64.test(h.digest) && typeof h.sig === "string");
    return await subtle().verify(SIGN, await ecdsaPublic(unb64(m.a)), unb64(h.sig), headBytes(marker, h));
  } catch { return false; }
}
export async function checkHeads(marker, state, heads, { self, now = Date.now(), within = 14 * 864e5 } = {}) {
  const out = { fork: [], ahead: [], unconfirmed: [], latest: [], ok: false };
  const latest = new Map();
  for (const h of Array.isArray(heads) ? heads : []) {
    if (!await verifyHead(marker, state, h)) continue;
    if (h.seq <= state.seq ? state.hashes[h.seq - 1] !== h.head : false) out.fork.push(h.by);
    else if (h.seq > state.seq) out.ahead.push(h.by);
    if (!latest.has(h.by) || latest.get(h.by).at < h.at) latest.set(h.by, h);
  }
  for (const id of state.members.keys())
    if (id !== self && id !== "recovery" && !(latest.get(id)?.at >= now - within)) out.unconfirmed.push(id);
  out.latest = [...latest.values()].filter(h => h.by !== self);
  out.ok = !out.fork.length && !out.ahead.length && !out.unconfirmed.length;
  return out;
}

// ---- record writes: each signed by the member that sealed it, over the sealed bytes' hash, so the server (or a stolen
// session) can't overwrite a record, and a device knows who wrote what it opens.
export const recordHash = async sealed => hex(await sha256(sealed));
const writeBytes = (marker, w) => encoder.encode(label("inflite hive sync write v1", markerOf(marker)) + "\n" + canonical({ kind: kindOf(w.kind), id: recordId(w.id), version: w.version, epoch: epochOf(w.epoch), hash: w.hash, by: w.by }));
export async function signWrite(marker, signer, { kind, id, version, epoch, sealed }) {
  check(Number.isSafeInteger(version) && version >= 1, "invalid");
  const w = { kind, id, version, epoch, hash: await recordHash(sealed), by: signer.id };
  return { kind, id, version, epoch, sealed, by: signer.id, sig: b64(new Uint8Array(await subtle().sign(SIGN, signer.a, writeBytes(marker, w)))) };
}
// `members`: whose signatures count (the server: current members; a device: anyone who was ever one, since a removed
// device's last writes stay readable until they're sealed again, and it can't open a later epoch to write in).
export async function verifyWrite(marker, members, w) {
  try {
    const m = members.get(w?.by);
    check(m && w.by !== "recovery" && Number.isSafeInteger(w.version) && w.version >= 1 && w.sealed instanceof Uint8Array && typeof w.sig === "string");
    const bytes = writeBytes(marker, { ...w, hash: await recordHash(w.sealed) });
    return await subtle().verify(SIGN, await ecdsaPublic(unb64(m.a)), unb64(w.sig), bytes);
  } catch { return false; }
}
// What a member holds, one line a record: kind (one letter), id, version, epoch and the start of its hash. The lines are
// the member's book (sealed as its `meta/book-<id>` record) and their digest goes in its signed head.
const LETTER = { history: "h", memory: "m", meta: "x", index: "i" }, KIND_OF = { h: "history", m: "memory", x: "meta", i: "index" };
export const bookLine = e => [LETTER[kindOf(e.kind)], recordId(e.id), e.version, epochOf(e.epoch), String(e.hash).slice(0, 16)].join(" ");
export const readBookLine = line => {
  const [k, id, version, epoch, hash] = String(line).split(" ");
  return { kind: KIND_OF[k], id, version: Number(version), epoch: Number(epoch), hash };
};
export async function recordsDigest(lines) {
  return hex(await sha256(encoder.encode(label("inflite hive sync records v1") + "\n" + [...lines].sort().join("\n"))));
}

// ---- the recovery identity, wrapped under R, with the genesis hash it trusts
const recoveryAad = (marker, part) => label("inflite hive sync recovery v1", markerOf(marker), part);
const rKey = (R, salt, marker) => hkdf(R, salt, recoveryAad(marker, "key"), { name: "AES-GCM", length: 256 }, ["encrypt", "decrypt", "wrapKey", "unwrapKey"]);
async function wrapPrivate(key, aad, privateKey) {
  const iv = random(12);
  return concat(Uint8Array.of(FORMAT), iv, new Uint8Array(await subtle().wrapKey("pkcs8", privateKey, key, { name: "AES-GCM", iv, additionalData: encoder.encode(aad) })));
}
async function unwrapPrivate(key, aad, wrapped, algorithm, usages) {
  check(wrapped instanceof Uint8Array && wrapped.length > 29 && wrapped[0] === FORMAT, "refused");
  try { return await subtle().unwrapKey("pkcs8", wrapped.subarray(13), key, { name: "AES-GCM", iv: wrapped.subarray(1, 13), additionalData: encoder.encode(aad) }, algorithm, false, usages); }
  catch { throw Error("refused"); }
}
async function newRecovery(marker) {
  const R = random(20), salt = random(32), q = await newMemberKeys(true), key = await rKey(R, salt, marker);
  const wrapped = { e: await wrapPrivate(key, recoveryAad(marker, "e"), q.e), a: await wrapPrivate(key, recoveryAad(marker, "a"), q.a) };
  return { R, salt, key, member: member("recovery", q), ePublic: q.ePublic, wrapped };
}
const sealGenesis = (key, marker, genesis) => seal(key, recoveryAad(marker, "genesis"), encoder.encode(genesis));
async function openRecoveryKeys(text, marker, account) {
  const R = await parseRecovery(text), key = await rKey(R, account.salt, marker);
  R.fill(0);
  const genesis = decoder.decode(await open(key, recoveryAad(marker, "genesis"), account.genesis));
  check(HEX64.test(genesis), "refused");
  return { genesis,
    e: await unwrapPrivate(key, recoveryAad(marker, "e"), account.recoveryE, ECDH, ["deriveBits"]),
    a: await unwrapPrivate(key, recoveryAad(marker, "a"), account.recoveryA, ECDSA, ["sign"]) };
}

// ---- pairing a new device from a member: commit, reveal, then words checked on both screens
// The new device's id and the account are in the commitment and the words, so the server can't swap either.
export const newNonce = () => random(16);
const pairKeys = keys => { check(HEX32.test(keys?.id), "invalid"); return concat(encoder.encode(keys.id), point(keys.ePublic), point(keys.aPublic)); };
export const pairCommit = async (marker, nonce, keys) =>
  hex(await sha256(concat(encoder.encode(label("inflite hive sync pair commit v2", markerOf(marker)) + "\n"), bytesOf(nonce, 16), pairKeys(keys))));
// The member's check of the new device's reveal against the commitment it posted first.
export const checkReveal = async (marker, commit, nonce, keys) => { try { return commit === await pairCommit(marker, nonce, keys); } catch { return false; } };
// Two sets: `first` (six words) is shown on the new device and picked from three on the member, before the member adds
// it; `second` (four words) is then shown on the member and picked from three on the new device, before it trusts the log.
export async function pairWords(marker, { memberNonce, deviceNonce, device, head }) {
  check(HEX64.test(head), "invalid");
  const d = await sha256(concat(encoder.encode(label("inflite hive sync pair v2", markerOf(marker), head) + "\n"), bytesOf(memberNonce, 16), bytesOf(deviceNonce, 16), pairKeys(device)));
  return { first: Array.from(d.subarray(0, 6), b => WORDS[b]), second: Array.from(d.subarray(6, 10), b => WORDS[b]) };
}
// The words and two near misses (one or two words changed), in a random order: matching only the first word isn't enough.
export function wordChoices(words) {
  const sets = [words];
  while (sets.length < 3) {
    const set = [...words], change = 1 + (random(1)[0] & 1), at = new Set();
    while (at.size < change) at.add(random(1)[0] % words.length);
    for (const i of at) { let w; do w = WORDS[random(1)[0]]; while (w === words[i]); set[i] = w; }
    if (sets.every(x => x.join(" ") !== set.join(" "))) sets.push(set);
  }
  const at = random(1)[0] % 3;
  return [...sets.slice(1, 1 + at), words, ...sets.slice(1 + at)];
}

// ---- the flows. Each returns what to send, and what this device keeps (trust: { genesis, seq, head }).
const newK = () => random(32);
const grantFor = (account, to, epoch) => {
  const row = account.grants?.find(g => g.to === to && g.epoch === epoch);
  check(row, "missing");
  return row.grant;
};
export async function startSync({ marker, device, at = Date.now() }) {
  const K = newK(), recovery = await newRecovery(marker), keys = await epochKeys(K, marker, 1);
  const genesis = await appendEntry(marker, null, { kind: "genesis", epoch: 1, commit: keys.commit, members: [member(device.id, device), recovery.member] }, device, at);
  const head = await entryHash(marker, genesis), state = await checkLog(marker, [genesis], { genesis: head });
  const upload = {
    salt: recovery.salt, recoveryE: recovery.wrapped.e, recoveryA: recovery.wrapped.a, genesis: await sealGenesis(recovery.key, marker, head),
    log: [genesis], grants: [
      { to: device.id, epoch: 1, grant: await grantKey(K, device.ePublic, { marker, to: device.id, epoch: 1 }) },
      { to: "recovery", epoch: 1, grant: await grantKey(K, recovery.ePublic, { marker, to: "recovery", epoch: 1 }) }],
  };
  const text = await recoveryText(recovery.R);
  recovery.R.fill(0); K.fill(0);
  return { text, upload, keys, state, trust: { genesis: head, seq: state.seq, head: state.head } };
}
// The account as the server holds it: { salt, recoveryE, recoveryA, genesis (sealed), log, grants: [{ to, epoch, grant }] }.
export async function joinWithRecovery({ marker, device, text, account, at = Date.now() }) {
  const q = await openRecoveryKeys(text, marker, account);
  const state = await checkLog(marker, account.log, { genesis: q.genesis });
  const K = await openGrant(grantFor(account, "recovery", state.epoch), q.e, unb64(state.members.get("recovery").e), { marker, to: "recovery", epoch: state.epoch });
  try {
    const keys = await acceptKey(K, marker, state);
    const add = await appendEntry(marker, state, { kind: "add", member: member(device.id, device) }, { id: "recovery", a: q.a }, at);
    const next = await checkLog(marker, [...account.log, add], { genesis: q.genesis });
    return { keys, state: next, last: state.last, trust: { genesis: q.genesis, seq: next.seq, head: next.head },
      upload: { base: state.seq, entries: [add], grants: [{ to: device.id, epoch: state.epoch, grant: await grantKey(K, device.ePublic, { marker, to: device.id, epoch: state.epoch }) }] } };
  } finally { K.fill(0); }
}
async function memberKey({ marker, device, account, trust }) {
  const state = await checkLog(marker, account.log, { genesis: trust.genesis, seen: trust });
  const own = state.members.get(device.id);
  check(own && own.e === b64(device.ePublic) && own.a === b64(device.aPublic), "removed");
  const K = await openGrant(grantFor(account, device.id, state.epoch), device.e, device.ePublic, { marker, to: device.id, epoch: state.epoch });
  return { K, state, keys: await acceptKey(K, marker, state).catch(e => { K.fill(0); throw e; }) };
}
// A member opening sync on its next start: the log checked against what it trusts, its grant against the commit.
export async function openAsMember(input) {
  const { K, state, keys } = await memberKey(input);
  K.fill(0);
  return { keys, state, trust: { genesis: input.trust.genesis, seq: state.seq, head: state.head } };
}
// A member approving a new device once the person has matched the words. `pending` = { id, ePublic, aPublic }.
export async function approveDevice({ marker, device, account, trust, pending, at = Date.now() }) {
  const { K, state } = await memberKey({ marker, device, account, trust });
  try {
    check(HEX32.test(pending?.id), "invalid");
    const add = await appendEntry(marker, state, { kind: "add", member: member(pending.id, pending) }, { id: device.id, a: device.a }, at);
    const next = await checkLog(marker, [...account.log, add], { genesis: trust.genesis });
    return { state: next, trust: { genesis: trust.genesis, seq: next.seq, head: next.head },
      upload: { base: state.seq, entries: [add], grants: [{ to: pending.id, epoch: state.epoch, grant: await grantKey(K, pending.ePublic, { marker, to: pending.id, epoch: state.epoch }) }] } };
  } finally { K.fill(0); }
}
// The new device's side of pairing: it accepts the log only if it reaches the head the person matched.
export async function joinByPairing({ marker, device, account, head }) {
  const genesis = await entryHash(marker, account.log[0]);
  const state = await checkLog(marker, account.log, { genesis });
  check(account.log.length >= 2 && await Promise.all(account.log.map(s => entryHash(marker, s))).then(h => h.includes(head)), "refused");
  return openAsMember({ marker, device, account, trust: { genesis, seq: state.seq, head: state.head } });
}
// Removing a device: a new epoch, granted to every remaining member and the recovery identity, never to the removed one.
export async function removeDevice({ marker, device, account, trust, remove, at = Date.now() }) {
  const own = await openAsMember({ marker, device, account, trust });
  check(remove !== device.id && remove !== "recovery" && own.state.members.has(remove), "invalid");
  const K = newK(), epoch = own.state.epoch + 1;
  try {
    const keys = await epochKeys(K, marker, epoch);
    const entry = await appendEntry(marker, own.state, { kind: "remove", id: remove, epoch, commit: keys.commit }, { id: device.id, a: device.a }, at);
    const next = await checkLog(marker, [...account.log, entry], { genesis: trust.genesis });
    const grants = [];
    for (const [id, m] of next.members) grants.push({ to: id, epoch, grant: await grantKey(K, unb64(m.e), { marker, to: id, epoch }) });
    return { keys, previous: own.keys, state: next, trust: { genesis: trust.genesis, seq: next.seq, head: next.head },
      upload: { base: own.state.seq, entries: [entry], grants } };
  } finally { K.fill(0); }
}

// ---- the wire: requests and replies are JSON, with every byte value in base64url
const BYTES = ["salt", "recoveryE", "recoveryA", "genesis"];
export const toWire = upload => {
  const out = { ...upload };
  for (const k of BYTES) if (upload[k] instanceof Uint8Array) out[k] = b64(upload[k]);
  if (upload.grants) out.grants = upload.grants.map(g => ({ to: g.to, epoch: g.epoch, grant: b64(g.grant) }));
  return out;
};
export const fromWire = account => {
  const out = { ...account };
  for (const k of BYTES) if (typeof account[k] === "string") out[k] = unb64(account[k]);
  out.grants = (account.grants ?? []).map(g => ({ to: g.to, epoch: g.epoch, grant: unb64(g.grant) }));
  return out;
};

// ---- Hive 10.0.1: can this browser keep sync's keys? Runs every step on this device with throwaway keys and a
// throwaway account, keeping the device keys where sync will (IndexedDB), and sends nothing. `store` is for tests.
const CHECK_DB = "hive-sync-check";
const idbStore = () => ({
  async put(value) {
    const db = await new Promise((ok, bad) => { const o = indexedDB.open(CHECK_DB, 1); o.onupgradeneeded = () => o.result.createObjectStore("k"); o.onsuccess = () => ok(o.result); o.onerror = () => bad(o.error); });
    try {
      await new Promise((ok, bad) => { const t = db.transaction("k", "readwrite"); t.objectStore("k").put(value, "device"); t.oncomplete = ok; t.onerror = t.onabort = () => bad(t.error); });
      return await new Promise((ok, bad) => { const r = db.transaction("k").objectStore("k").get("device"); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
    } finally { db.close(); }
  },
  clear: () => new Promise(ok => { const r = indexedDB.deleteDatabase(CHECK_DB); r.onsuccess = r.onerror = r.onblocked = () => ok(); }),
});
export async function readinessCheck({ store = idbStore() } = {}) {
  const marker = newId(), steps = [], started = Date.now();
  const step = async (name, run) => {
    try { await run(); steps.push({ name, ok: true }); return true; } catch { steps.push({ name, ok: false }); return false; }
  };
  let one, two, setup, joined, account;
  const ok = await step("keys", async () => {
    const made = { id: newId(), ...await newMemberKeys() };
    one = await store.put(made);
    check(one?.e?.type === "private" && one.e.extractable === false && one.a.extractable === false && one.ePublic instanceof Uint8Array);
    let exported = false;
    try { await subtle().exportKey("pkcs8", one.e); exported = true; } catch {}
    check(!exported);
  }) && await step("recovery", async () => {
    setup = await startSync({ marker, device: one });
    account = { ...setup.upload, grants: [...setup.upload.grants] };
    two = { id: newId(), ...await newMemberKeys() };
    joined = await joinWithRecovery({ marker, device: two, text: setup.text.toLowerCase(), account });
    account = { ...account, log: [...account.log, ...joined.upload.entries], grants: [...account.grants, ...joined.upload.grants] };
    const sealed = await sealRecord(setup.keys, marker, "history", "check", 1, { ok: true });
    check((await openRecord(joined.keys, marker, "history", "check", 1, sealed)).ok === true);
  }) && await step("devices", async () => {
    const again = await openAsMember({ marker, device: one, account, trust: setup.trust });
    check((await checkHeads(marker, again.state, [await signHead(marker, joined.state, two)], { self: one.id })).ok);
    const nonce = newNonce(), other = newNonce(), head = again.state.head;
    check(await checkReveal(marker, await pairCommit(marker, nonce, two), nonce, two));
    const a = await pairWords(marker, { memberNonce: other, deviceNonce: nonce, device: two, head });
    const b = await pairWords(marker, { memberNonce: other, deviceNonce: nonce, device: { id: two.id, ePublic: two.ePublic, aPublic: two.aPublic }, head });
    check(a.first.join() === b.first.join() && a.second.join() === b.second.join());
    const removed = await removeDevice({ marker, device: one, account, trust: again.trust, remove: two.id });
    check(removed.state.epoch === 2);
  });
  await store.clear?.().catch?.(() => {});
  return { ok, steps, ms: Date.now() - started };
}
