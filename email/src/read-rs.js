import { initSync, read_message, __wbg_reset_state } from "../rs/mail-read/pkg/mail_read.js";
import { withoutCss } from "./without-css.js";

// The Rust reader: readMessage as read.js has it (the same input, the same Read), done by email/rs/mail-read (the
// mail-parser crate, compiled to WebAssembly) in place of postal-mime. store() (receive.js) uses it where MAIL_READER is
// "rust"; tests/mail-read-diff.test.cjs holds the two to the same output, and records where they differ.

let ready = false;
const RESET_OVER = 4 * 1024 * 1024;

// Starts the reader with its module: in workerd, the WebAssembly.Module importing the .wasm gives; in Node (the tests,
// bench.mjs), the .wasm's bytes. Done for itself the first time it's needed, or beforehand with one of these.
export function initReader(module) {
  initSync({ module });
  ready = true;
}

async function start() {
  if (ready) return;
  if (globalThis.navigator?.userAgent === "Cloudflare-Workers") {
    initReader((await import("../rs/mail-read/pkg/mail_read_bg.wasm")).default);
  } else {
    const fs = globalThis.process?.getBuiltinModule?.("node:fs");
    if (!fs) throw new Error("The Rust reader needs its module: initReader()");
    initReader(fs.readFileSync(new URL("../rs/mail-read/pkg/mail_read_bg.wasm", import.meta.url)));
  }
}

export async function readMessage(raw, { envelopeFrom = "", id, domain, now = Date.now() } = {}) {
  await start();
  return readNow(raw, { envelopeFrom, id, domain, now });
}

// The same, once the reader's started (as bench.mjs measures it)
export function readNow(raw, opts) {
  return readShaped(raw, opts).read;
}

// The Read, and the message's shape: how it's built, in the counts (bytes and lines read, over every reading of a message
// forwarded inline; parts; nesting; header fields; longest line) that receive.js's shadow reading weighs postal-mime's
// cost by. Starts the reader first, as readMessage does.
export async function readMessageShaped(raw, opts = {}) {
  await start();
  return readShaped(raw, opts);
}

function readShaped(raw, { envelopeFrom = "", id, domain, now = Date.now() } = {}) {
  const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
  let out;
  try {
    out = read_message(bytes, String(envelopeFrom || ""), String(id), String(domain), +now);
  } catch (err) {
    // (a trap: a panic, which Rust here never means to make, or out of memory. The instance can't be trusted after one,
    // so the next message is read by a new one; this one goes down the couldn't-read path, as a postal-mime throw does)
    if (err instanceof WebAssembly.RuntimeError) __wbg_reset_state();
    throw err;
  }
  // (WebAssembly memory only grows: after a big message (some twice its size: 46 MB for a 24 MB one) the next is read by
  // a new instance, so the isolate, which serves Mail's pages too, doesn't keep it. The Read is copied out already)
  if (bytes.length > RESET_OVER) __wbg_reset_state();
  const { shape, ...read } = JSON.parse(out[0]);
  for (let i = 0; i < read.attachments.length; i++) read.attachments[i].content = out[i + 1];
  // (the preview without a stylesheet said as words, as read.js makes it)
  const plain = withoutCss(read.snippet);
  if (plain !== read.snippet) read.snippet = plain.replace(/\s+/g, " ").trim();
  return { read, shape };
}
