import { readMessage as readJs } from "./read.js";

// Which reader reads incoming mail, by MAIL_READER (../src/read.ts asks for "rust" unless that says otherwise):
// - "js": read.js (postal-mime) alone, as Mail always has.
// - "rust": read-rs.js (mail-parser, Rust in WebAssembly); read.js where the Rust reader fails (can't be loaded, throws or
//   traps). One line to the log per message, as shadow writes.
// - "shadow", the default (unset, or anything else): both, read.js's Read kept, while the Rust reader is tried out on
//   real mail. The Rust reader goes first: it's quick on anything (milliseconds where postal-mime takes seconds, fuzz/),
//   and says how the message is built (its shape). A message within BOUNDS is then read by read.js too, and its Read is
//   the one kept, unchanged; the two are compared field by field. A message past them is postal-mime's slow kind, and
//   the Rust reader's Read is kept without read.js reading it. So is one read.js can't read (it throws). One the Rust
//   reader can't read (it throws, traps, or isn't there) goes to read.js alone, as before.
// Each message read in shadow writes one line to the log: the path it took, the names of the fields where the two
// differed, how long each took, and its shape (counts). Never anything of the message itself: no address, subject,
// content, filename or id (../test/readers.test.ts).
export function readerMode(setting) {
  const s = String(setting ?? "").trim().toLowerCase();
  return s === "js" || s === "rust" ? s : "shadow";
}

// Past any of these (the Rust reader's shape), read.js isn't asked: postal-mime 4.2.1's cost goes with the bytes and
// lines it reads (some 50 ms a megabyte, here), and a message forwarded inline is read again by a parser of its own,
// so the Rust reader counts its lines and bytes once more for each level it's nested at (shape.lines, shape.bytes);
// thousands of parts cost it too. These put every input known to take postal-mime over ~40 ms (on an idle
// machine: mail-read/fuzz/, 40,000 fuzzed inputs and the saved ones) on the Rust reader, and every message of the
// corpus (mail-read/corpus/, 390: at most 150 KB, 1,509 lines and 49 parts) on read.js. mail-read/README.md.
export const BOUNDS = { bytes: 768 * 1024, lines: 100_000, parts: 1000 };

export function pastBounds(shape) {
  return !shape || shape.bytes > BOUNDS.bytes || shape.lines > BOUNDS.lines || shape.parts > BOUNDS.parts;
}

// (the Wasm reader, imported the first time it's needed. An import that fails is tried again with the next message)
let rust = null;
export function loadRust() {
  rust ??= import("./read-rs.js").catch((err) => {
    rust = null;
    throw err;
  });
  return rust;
}

// The fields of a Read, as the log names them (a fixed list: names never come from the message)
const FIELDS = ["subject", "references", "from", "to", "cc", "replyTo", "messageId", "ownId", "inReplyTo", "date", "text",
  "html", "snippet", "unsub", "unsubPost", "bulk", "fromName", "authResults"];
const ATTACHMENT_FIELDS = ["id", "filename", "type", "size", "contentId", "disposition", "method", "content"];

function same(a, b) {
  if (a === b) return true;
  if (binary(a) || binary(b)) {
    const x = toBytes(a), y = toBytes(b);
    if (!x || !y || x.length !== y.length) return false;
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
    return true;
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    const ka = Object.keys(a), kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && same(a[k], b[k]));
  }
  return false;
}

const binary = (v) => v instanceof ArrayBuffer || ArrayBuffer.isView(v);

function toBytes(v) {
  if (v instanceof Uint8Array) return v;
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  if (ArrayBuffer.isView(v)) return new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
  if (typeof v === "string") return new TextEncoder().encode(v);
  return null;
}

// The names of the fields where two Reads differ: "attachments" for their number, "attachments.<field>" for a field of
// one of them
export function differences(js, rs) {
  const out = FIELDS.filter((k) => !same(js[k], rs[k]));
  const a = js.attachments || [], b = rs.attachments || [];
  if (a.length !== b.length) out.push("attachments");
  const n = Math.min(a.length, b.length);
  for (const k of ATTACHMENT_FIELDS) {
    for (let i = 0; i < n; i++) {
      if (!same(a[i][k], b[i][k])) {
        out.push(`attachments.${k}`);
        break;
      }
    }
  }
  return out;
}

const SHAPE_KEYS = ["bytes", "lines", "parts", "depth", "headers", "longestLine"];
const counts = (shape) => (shape ? Object.fromEntries(SHAPE_KEYS.map((k) => [k, Number(shape[k]) || 0])) : null);
const msSince = (t) => Math.round((performance.now() - t) * 100) / 100;

// readMessage's signature (read.js), with the setting to read by. (`log` and `load`, where the line goes and how the
// Rust reader is loaded, are for the tests)
export async function readIncoming(raw, opts, setting, { log = console.log, load = loadRust } = {}) {
  const mode = readerMode(setting);
  // (one time for both readers, so that a message without a usable Date gets the same one from each)
  const o = { ...opts, now: opts?.now ?? Date.now() };
  if (mode === "js") return readJs(raw, o);
  if (mode === "rust") {
    // (the Rust reader's Read; read.js's where it fails (can't be loaded, throws or traps), so a message the Rust reader
    // can't read is read as it was before. One line to the log, as shadow's: the path, its shape, how it failed)
    let rs = null, rustFailed = null;
    const t = performance.now();
    try {
      const reader = await Promise.resolve().then(load).catch((err) => {
        rustFailed = "load";
        throw err;
      });
      rs = await reader.readMessageShaped(raw, o);
    } catch (err) {
      rustFailed ??= err instanceof WebAssembly.RuntimeError ? "trap" : "error";
    }
    const ms = { rust: msSince(t) };
    const say = (path) => log(JSON.stringify({ mailReader: "rust", path, ms, shape: counts(rs?.shape), ...(rustFailed ? { rustFailed } : {}) }));
    if (rs) {
      say("rust");
      return rs.read;
    }
    say("js-fallback");
    return readJs(raw, o);
  }

  const ms = { js: null, rust: null };
  let rs = null, rustFailed = null;
  let t = performance.now();
  try {
    const reader = await Promise.resolve().then(load).catch((err) => {
      rustFailed = "load";
      throw err;
    });
    rs = await reader.readMessageShaped(raw, o);
  } catch (err) {
    rustFailed ??= err instanceof WebAssembly.RuntimeError ? "trap" : "error";
  }
  ms.rust = msSince(t);
  const say = (path, differs = []) =>
    log(JSON.stringify({ mailReader: "shadow", path, differs, ms, shape: counts(rs?.shape), ...(rustFailed ? { rustFailed } : {}) }));

  if (rs && pastBounds(rs.shape)) {
    say("rust-guard");
    return rs.read;
  }
  let js;
  t = performance.now();
  try {
    js = await readJs(raw, o);
  } catch (err) {
    ms.js = msSince(t);
    if (rs) {
      say("rust-fallback");
      return rs.read;
    }
    say("js-only");
    throw err;
  }
  ms.js = msSince(t);
  if (!rs) {
    say("js-only");
    return js;
  }
  let differs;
  try {
    differs = differences(js, rs.read);
  } catch {
    differs = ["(compare failed)"];
  }
  say("js", differs);
  return js;
}
