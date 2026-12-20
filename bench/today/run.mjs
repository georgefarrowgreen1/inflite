// Today's Worker, JavaScript vs Rust, under the same local workerd (wrangler dev), the same stub (stub.mjs) and the
// same load (autocannon). For each scenario: requests/s, latency p50/p99, and workerd's own CPU time per request (from
// /proc, user + system). Rounds alternate which Worker goes first, to spread machine drift over both.
//   node bench/today/run.mjs [--rounds 5] [--seconds 10] [--connections 32] [--only js|rs] [--json out.json]
import { spawn, execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { setTimeout as sleep } from "node:timers/promises";
import autocannon from "autocannon";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const ROUNDS = Number(arg("rounds", 5)), SECONDS = Number(arg("seconds", 10)), CONNECTIONS = Number(arg("connections", 32));
const ONLY = arg("only", null), OUT = arg("json", null);
const ROOT = new URL("../../", import.meta.url).pathname;
const KINDS = { js: { port: 8787 }, rs: { port: 8788 } };
const TICK = Number(execFileSync("getconf", ["CLK_TCK"]).toString()) || 100;
const COOKIE = "account=stubsession0123456789abcdefABCDEF";

// Each scenario: what Today's page (or a stranger) sends, and what the Worker must answer, checked before measuring.
const scenarios = (origin) => {
  const page = { Origin: origin, "Sec-Fetch-Site": "same-origin" };
  return [
    { name: "session (GET /api/session: cookie on, JSON rewritten, Set-Cookie back)", path: "/api/session", headers: { ...page, Cookie: COOKIE }, status: 200 },
    { name: "cards (GET /api/today: 9 KB JSON passed through)", path: "/api/today", headers: page, status: 200 },
    { name: "write (PUT /api/prefs: body read, capped, forwarded)", method: "PUT", path: "/api/prefs", headers: { ...page, "X-Inflite": "1", "Content-Type": "application/json", Cookie: COOKIE }, body: JSON.stringify({ order: ["weather", "chat", "fitness", "markets"], hidden: [] }), status: 200 },
    { name: "hub page (GET /markets/page.html: 33 KB HTML streamed and rewritten)", path: "/markets/page.html", headers: page, status: 200 },
    { name: "mail host (GET /mail/: page built in the Worker)", path: "/mail/", headers: {}, status: 200 },
    { name: "version (GET /version: build read from assets once, then cached)", path: "/version", headers: {}, status: 200 },
    { name: "refusal (GET /api/today from another site: 403, no upstream)", path: "/api/today", headers: { Origin: "https://evil.example", "Sec-Fetch-Site": "cross-site" }, status: 403 },
  ];
};

const children = [];
const env = { ...process.env, WRANGLER_SEND_METRICS: "false", NO_PROXY: "127.0.0.1,localhost" };
for (const k of ["HTTPS_PROXY", "HTTP_PROXY", "https_proxy", "http_proxy"]) delete env[k];
const start = (cmd, args, opts = {}) => { const c = spawn(cmd, args, { cwd: ROOT, env, stdio: ["ignore", "ignore", "pipe"], detached: true, ...opts }); children.push(c); return c; };
const stop = (c) => { try { process.kill(-c.pid, "SIGTERM"); } catch {} };
process.on("exit", () => children.forEach(stop));
process.on("SIGINT", () => process.exit(130));

async function up(url, ms = 90000) {
  for (const t = Date.now(); Date.now() - t < ms; await sleep(250)) {
    try { if ((await fetch(url)).ok) return; } catch {}
  }
  throw new Error(`${url} never answered`);
}
// workerd's pid: the newest workerd process started after `since` under the given wrangler process group
function workerdOf(group) {
  const out = execFileSync("ps", ["-eo", "pid,pgid,comm"]).toString().trim().split("\n").slice(1).map((l) => l.trim().split(/\s+/));
  const found = out.filter(([, pgid, comm]) => Number(pgid) === group && comm.startsWith("workerd")).map(([pid]) => Number(pid));
  if (!found.length) throw new Error("no workerd process found");
  return found;
}
const cpu = (pids) => pids.reduce((s, pid) => { const f = readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1].split(" "); return s + (Number(f[11]) + Number(f[12])) / TICK; }, 0);
const rss = (pids) => pids.reduce((s, pid) => s + Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, "utf8"))[1]) * 1024, 0);

async function check(origin, s) {
  const res = await fetch(origin + s.path, { method: s.method || "GET", headers: s.headers, body: s.body });
  await res.arrayBuffer();
  if (res.status !== s.status) throw new Error(`${s.name}: expected ${s.status}, got ${res.status}`);
}
const load = (origin, s, seconds) => new Promise((ok, no) => autocannon({
  url: origin + s.path, method: s.method || "GET", headers: s.headers, body: s.body, connections: CONNECTIONS, duration: seconds,
}, (err, r) => (err ? no(err) : ok(r))));

async function measure(kind) {
  const { port } = KINDS[kind], origin = `http://localhost:${port}`;
  const w = start("npx", ["wrangler", "dev", "-c", `bench/today/wrangler.${kind}.toml`, "--port", String(port), "--ip", "127.0.0.1", "--log-level", "error", "--show-interactive-dev-session=false"]);
  try {
    await up(`${origin}/version`);
    const pids = workerdOf(w.pid);
    const rows = [];
    for (const s of scenarios(origin)) {
      await check(origin, s);
      await load(origin, s, 2); // warm-up
      const before = cpu(pids);
      const r = await load(origin, s, SECONDS);
      const used = cpu(pids) - before, n = r.requests.total;
      const bad = r.non2xx - (s.status >= 300 ? n : 0) + r.errors + r.timeouts;
      rows.push({ scenario: s.name, rps: r.requests.average, p50: r.latency.p50, p99: r.latency.p99, cpuMsPerReq: (used * 1000) / n, requests: n, failures: bad });
    }
    rows.push({ scenario: "workerd memory after the run (RSS, MB)", rssMB: rss(pids) / 2 ** 20 });
    return rows;
  } finally { stop(w); await sleep(1500); }
}

function sizes() {
  const s = {};
  const rsJs = `${ROOT}today-rs/build/index.js`, rsWasm = `${ROOT}today-rs/build/index_bg.wasm`;
  if (existsSync(rsWasm)) {
    const both = Buffer.concat([readFileSync(rsJs), readFileSync(rsWasm)]);
    s.rs = { raw: both.length, gzip: gzipSync(both, { level: 9 }).length, wasm: statSync(rsWasm).size };
  }
  // the JS Worker as wrangler would upload it (Hive included: it's part of today/src/index.js's bundle)
  execFileSync("npx", ["wrangler", "deploy", "--dry-run", "-c", "bench/today/wrangler.js.toml", "--outdir", "/tmp/bench-today-js-out"], { cwd: ROOT, env, stdio: "ignore" });
  const js = readFileSync("/tmp/bench-today-js-out/index.js");
  s.js = { raw: js.length, gzip: gzipSync(js, { level: 9 }).length };
  return s;
}

const stub = start("node", ["bench/today/stub.mjs", "8789"]);
await up("http://127.0.0.1:8789/_hub/version");
const kinds = ONLY ? [ONLY] : Object.keys(KINDS).filter((k) => k === "js" || existsSync(`${ROOT}today-rs/build/index.js`));
const results = Object.fromEntries(kinds.map((k) => [k, []]));
for (let round = 0; round < ROUNDS; round++) {
  for (const kind of round % 2 ? [...kinds].reverse() : kinds) {
    process.stderr.write(`round ${round + 1}/${ROUNDS}: ${kind}\n`);
    results[kind].push(await measure(kind));
  }
}
const median = (xs) => { const v = xs.filter(Number.isFinite).sort((a, b) => a - b); return v.length ? v[(v.length - 1) >> 1] : null; };
const spread = (xs) => { const v = xs.filter(Number.isFinite); return v.length ? [Math.min(...v), Math.max(...v)] : null; };
const summary = {};
for (const [kind, rounds] of Object.entries(results)) {
  summary[kind] = rounds[0].map((row, i) => {
    const out = { scenario: row.scenario };
    for (const k of Object.keys(row)) if (k !== "scenario") { const xs = rounds.map((r) => r[i][k]); out[k] = median(xs); out[`${k}Range`] = spread(xs); }
    return out;
  });
}
const report = { method: { rounds: ROUNDS, seconds: SECONDS, connections: CONNECTIONS, runtime: "wrangler dev (local workerd)", machine: `${execFileSync("nproc").toString().trim()} cores`, node: process.version }, sizes: sizes(), summary, raw: results };
if (OUT) writeFileSync(OUT, JSON.stringify(report, null, 2));
for (const [kind, rows] of Object.entries(summary)) {
  console.log(`\n${kind}`);
  console.table(rows.map((r) => ({ scenario: r.scenario.split(" (")[0], "req/s": r.rps?.toFixed(0), "p50 ms": r.p50, "p99 ms": r.p99, "CPU ms/req": r.cpuMsPerReq?.toFixed(3), failures: r.failures, "RSS MB": r.rssMB?.toFixed(0) })));
}
console.log("\nsizes", report.sizes);
process.exit(0);
