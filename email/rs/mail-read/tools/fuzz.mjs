// Fuzzes the JS reader (email/src/read.js, postal-mime), and the Wasm build of the Rust one, on exactly the inputs
// `fuzz run` reads natively: they come from `target/fuzz/fuzz gen` (seeded mutations of the corpus; see fuzz/main.rs).
// Counts throws, Wasm traps and hangs (over 1 s; an input still running after 30 s is stopped), and saves the inputs
// that hang or trap to fuzz/crashes/ (at most 5 of each kind) (with --save-throws, the first of each kind of throw too).
// From email/rs/mail-read, after cargo build --profile fuzz --bin fuzz --ignore-rust-version and ./build.sh:
//   TZ=UTC node tools/fuzz.mjs [--seed 1] [--count 200000] [--from 0] [--secs N] [--hang 1000] [--prefix js]
//     [--no-wasm] [--save-throws] [--out DIR] [--json]
import { spawn } from "node:child_process";
import { Worker } from "node:worker_threads";
import { mkdirSync, writeFileSync, createWriteStream } from "node:fs";

const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i < 0 ? dflt : process.argv[i + 1]; };
const flag = (name) => process.argv.includes(name);
const seed = +arg("--seed", 1), count = +arg("--count", 200000), from = +arg("--from", 0), secs = +arg("--secs", Infinity);
const wasm = !flag("--no-wasm"), saveThrows = flag("--save-throws");
const root = new URL("../", import.meta.url).pathname;
const outDir = arg("--out", root + "fuzz/crashes/");
// (--log FILE: a line per input, "index jsMs wasmMs js-error", for choosing receive.js's bounds)
const log = arg("--log", "") ? createWriteStream(arg("--log", "")) : null;
const HANG = +arg("--hang", 1000), STUCK = 30000, prefix = arg("--prefix", "js");

const tally = { inputs: 0, bytes: 0, js: { ok: 0, throws: 0, hangs: 0, stuck: 0, kinds: {}, slowestMs: 0, slowest: -1 },
  wasm: wasm ? { ok: 0, errors: 0, traps: 0, hangs: 0, stuck: 0, kinds: {}, slowestMs: 0, slowest: -1 } : null, saved: [] };
const kind = (msg) => msg.replace(/\d+/g, "N").slice(0, 100);
const savedOf = {};
function save(what, i, bytes) {
  // (at most 5 of each kind, so a common slow shape doesn't fill the disk; the rest are counted, and can be made again
  // from their numbers with `target/fuzz/fuzz one <i> --seed <s>`)
  if ((savedOf[what] = (savedOf[what] || 0) + 1) > 5) return `(not saved: input ${i})`;
  mkdirSync(outDir, { recursive: true });
  const p = `${outDir}${what}-seed${seed}-${i}.eml`;
  writeFileSync(p, bytes);
  tally.saved.push(p);
  return p;
}

let worker, pending, running;
function startWorker() {
  worker = new Worker(new URL("./fuzz-worker.mjs", import.meta.url), { workerData: { wasm } });
  worker.on("message", (m) => { if (m.start) running = m.start; else pending?.resolve(m); });
  worker.on("error", (err) => pending?.resolve({ i: pending.i, crashed: String(err) }));
}
function readOne(i, bytes) {
  return new Promise((resolve) => {
    running = "js";
    const timer = setTimeout(() => resolve({ i, stuck: running }), STUCK);
    pending = { i, resolve: (m) => { clearTimeout(timer); resolve(m); } };
    worker.postMessage({ i, bytes });
  });
}

startWorker();
const gen = spawn(root + "target/fuzz/fuzz", ["gen", "--seed", String(seed), "--count", String(count), "--from", String(from)], { stdio: ["ignore", "pipe", "inherit"] });
const started = performance.now();
let buf = Buffer.alloc(0), i = from, stop = false;
for await (const chunk of gen.stdout) {
  buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
  while (buf.length >= 4 && buf.length >= 4 + buf.readUInt32LE(0)) {
    const n = buf.readUInt32LE(0);
    const bytes = new Uint8Array(buf.subarray(4, 4 + n)); // (a copy)
    buf = buf.subarray(4 + n);
    const r = await readOne(i, bytes);
    tally.inputs++;
    tally.bytes += n;
    if (r.stuck || r.crashed) {
      const who = r.stuck || "worker";
      tally[who === "wasm" ? "wasm" : "js"].stuck++;
      console.error(`input ${i}: ${r.crashed ? "worker crashed: " + r.crashed : `${who} still running after ${STUCK / 1000}s`}: ${save(`${who}-stuck`, i, bytes)}`);
      await worker.terminate();
      startWorker();
    } else {
      const j = tally.js;
      if (r.js) { j.throws++; const k = kind(r.js); if (!j.kinds[k]) { j.kinds[k] = 0; if (saveThrows) save(`${prefix}-throw`, i, bytes); } j.kinds[k]++; } else j.ok++;
      if (r.jsMs > j.slowestMs) { j.slowestMs = r.jsMs; j.slowest = i; }
      if (r.jsMs > HANG) { j.hangs++; (j.hangList ||= []).push([i, Math.round(r.jsMs)]); save(`${prefix}-hang`, i, bytes); }
      log?.write(`${i} ${r.jsMs.toFixed(2)} ${r.wasmMs?.toFixed(2) ?? "-"} ${r.js ? JSON.stringify(kind(r.js)) : "-"}\n`);
      if (wasm) {
        const w = tally.wasm;
        if (r.trap) { w.traps++; save("wasm-trap", i, bytes); }
        if (r.wasm) { w.errors += r.trap ? 0 : 1; const k = kind(r.wasm); w.kinds[k] = (w.kinds[k] || 0) + 1; } else w.ok++;
        if (r.wasmMs > w.slowestMs) { w.slowestMs = r.wasmMs; w.slowest = i; }
        if (r.wasmMs > HANG) { w.hangs++; save("wasm-hang", i, bytes); }
      }
    }
    i++;
    if (tally.inputs % 20000 === 0) console.error(`${tally.inputs} inputs, ${((performance.now() - started) / 1000).toFixed(0)}s`);
    if ((performance.now() - started) / 1000 >= secs) { stop = true; break; }
  }
  if (stop) break;
}
gen.kill();
await worker.terminate();
log?.end();
tally.seconds = +((performance.now() - started) / 1000).toFixed(1);
tally.range = [from, i];
if (flag("--json")) console.log(JSON.stringify(tally, null, 2));
else {
  console.log(`seed ${seed} inputs ${from}..${i}: ${tally.inputs} read in ${tally.seconds}s (${(tally.bytes / 1e6).toFixed(1)} MB)`);
  const j = tally.js;
  console.log(`JS (postal-mime): ok ${j.ok}, throws ${j.throws}, hangs (>${HANG} ms) ${j.hangs}, stuck (>30s) ${j.stuck}; slowest input ${j.slowest} in ${j.slowestMs.toFixed(0)} ms`);
  for (const [k, v] of Object.entries(j.kinds).sort((a, b) => b[1] - a[1])) console.log(`  throw ${v}× ${k}`);
  if (wasm) {
    const w = tally.wasm;
    console.log(`Rust (Wasm): ok ${w.ok}, errors ${w.errors}, traps ${w.traps}, hangs (>${HANG} ms) ${w.hangs}, stuck (>30s) ${w.stuck}; slowest input ${w.slowest} in ${w.slowestMs.toFixed(0)} ms`);
    for (const [k, v] of Object.entries(w.kinds).sort((a, b) => b[1] - a[1])) console.log(`  error ${v}× ${k}`);
  }
  for (const p of tally.saved) console.log(`  saved ${p}`);
}
