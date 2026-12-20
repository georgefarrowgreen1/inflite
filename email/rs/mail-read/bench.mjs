// Times reading a message, per message, with the JS reader (email/src/read.js: postal-mime) and the Rust one
// (email/src/read-rs.js: mail-parser in Wasm, the JS↔Wasm crossing included: bytes in, the Read's JSON and attachment
// bytes out, JSON.parse), over every message in corpus/. Each message is read by each reader in turn (so any drift on a
// busy machine falls on both alike), after warm-up passes; each read is timed on its own. Prints the median, p90, p99
// and mean per message, and a whole pass over the corpus; with --json, the same as JSON.
//
// With --swb (after FEATURES=swb OUT=pkg-swb ./build.sh) it also measures the two ways the Read can cross from Wasm to
// JS against each other: one JSON string (+ a Uint8Array per attachment), as read-rs.js does, against one object built
// by serde-wasm-bindgen; and a read that returns nothing, to take the crossing out.
//
// From email/rs/mail-read, after ./build.sh:
//   TZ=UTC node bench.mjs [--iterations 30] [--warmup 3] [--only <substring>] [--swb] [--json]
import { readFileSync } from "node:fs";
import { corpus, OPTS } from "./tools/compare.mjs";
import { readMessage as readJs } from "../../src/read.js";
import { readMessage as readRs, readNow } from "../../src/read-rs.js";

const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i < 0 ? dflt : process.argv[i + 1]; };
const iterations = +arg("--iterations", 30), warmup = +arg("--warmup", 3), only = arg("--only", "");
const json = process.argv.includes("--json"), swbToo = process.argv.includes("--swb");

const messages = corpus().filter((m) => m.name.includes(only));
if (!messages.length) throw new Error("no messages");
await readRs(new Uint8Array(0), OPTS).catch(() => {}); // (starts the Wasm reader: not counted)

const readers = {
  js: (raw) => readJs(raw, OPTS),
  rust: (raw) => readRs(raw, OPTS),
};
if (swbToo) {
  const swb = await import("./pkg-swb/mail_read.js");
  swb.initSync({ module: readFileSync(new URL("./pkg-swb/mail_read_bg.wasm", import.meta.url)) });
  const args = [OPTS.envelopeFrom, OPTS.id, OPTS.domain, OPTS.now];
  readers["rust-json"] = (raw) => {
    const out = swb.read_message(raw, ...args);
    const read = JSON.parse(out[0]);
    for (let i = 0; i < read.attachments.length; i++) read.attachments[i].content = out[i + 1];
    return read;
  };
  readers["rust-swb"] = (raw) => swb.read_message_swb(raw, ...args);
  readers["rust-none"] = (raw) => swb.read_message_none(raw, ...args);
}

// each reader's times: all reads, and per message (its median)
const times = Object.fromEntries(Object.keys(readers).map((k) => [k, { all: [], perMessage: [] }]));
async function once(read, raw) {
  const t = performance.now();
  try { await read(raw); } catch {} // (a message a reader can't read is timed all the same: it's work done)
  return performance.now() - t;
}
for (let w = 0; w < warmup; w++) for (const { raw } of messages) for (const read of Object.values(readers)) await once(read, raw);

const started = performance.now();
for (const { raw } of messages) {
  const mine = Object.fromEntries(Object.keys(readers).map((k) => [k, []]));
  for (let i = 0; i < iterations; i++) for (const [k, read] of Object.entries(readers)) mine[k].push(await once(read, raw));
  for (const k of Object.keys(readers)) {
    times[k].all.push(...mine[k]);
    times[k].perMessage.push(quantile(mine[k], 0.5));
  }
}

function quantile(xs, q) {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}
const us = (ms) => +(ms * 1000).toFixed(1);
const result = {
  messages: messages.length,
  bytes: messages.reduce((n, m) => n + m.raw.length, 0),
  iterations, warmup,
  seconds: +((performance.now() - started) / 1000).toFixed(1),
  node: process.version,
  readers: {},
};
for (const [k, t] of Object.entries(times)) {
  const mean = t.all.reduce((a, b) => a + b, 0) / t.all.length;
  result.readers[k] = {
    medianUs: us(quantile(t.all, 0.5)),
    p90Us: us(quantile(t.all, 0.9)),
    p99Us: us(quantile(t.all, 0.99)),
    maxUs: us(Math.max(...t.all)),
    meanUs: us(mean),
    corpusPassMs: +(t.perMessage.reduce((a, b) => a + b, 0)).toFixed(2), // (the sum of each message's median)
  };
}
const r = result.readers;
result.ratio = { median: +(r.js.medianUs / r.rust.medianUs).toFixed(2), p99: +(r.js.p99Us / r.rust.p99Us).toFixed(2),
  corpusPass: +(r.js.corpusPassMs / r.rust.corpusPassMs).toFixed(2) };
if (swbToo) {
  result.crossing = {
    jsonPerMessageUs: us((r["rust-json"].corpusPassMs - r["rust-none"].corpusPassMs) / messages.length),
    swbPerMessageUs: us((r["rust-swb"].corpusPassMs - r["rust-none"].corpusPassMs) / messages.length),
  };
}

if (json) console.log(JSON.stringify(result, null, 2));
else {
  console.log(`${result.messages} messages (${(result.bytes / 1e6).toFixed(2)} MB), ${iterations} reads each after ${warmup} warm-up passes, ${result.seconds}s, Node ${result.node}`);
  console.log("reader        median     p90       p99       max       mean      corpus pass");
  for (const [k, v] of Object.entries(r))
    console.log(`${k.padEnd(12)} ${[v.medianUs, v.p90Us, v.p99Us, v.maxUs, v.meanUs].map((x) => (x + "µs").padStart(9)).join(" ")} ${(v.corpusPassMs + "ms").padStart(11)}`);
  console.log(`JS ÷ Rust: median ${result.ratio.median}×, p99 ${result.ratio.p99}×, corpus pass ${result.ratio.corpusPass}×`);
  if (swbToo) console.log(`crossing, per message: JSON ${result.crossing.jsonPerMessageUs}µs, serde-wasm-bindgen ${result.crossing.swbPerMessageUs}µs`);
}
