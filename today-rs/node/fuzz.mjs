// Differential fuzz: random paths, methods, cookies and upstream answers (status, type, CSP, Location), then random
// mutations of an upstream JSON manifest; the JS Worker and the Rust Worker must answer each the same way.
// Run from the repository root: node today-rs/node/fuzz.mjs  (SEED=<n>, N=<requests> to vary it)
import { load } from "./adapter.mjs";
const js = (await import(new URL("../../today/src/index.js", import.meta.url).href)).default;
const rust = await load();
let seed = +(process.env.SEED ?? 11); const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >>> 8) % n; };
const pick = (a) => a[rnd(a.length)];
const heads = ["/", "/weather", "/markets/", "/fitness/", "/chats/", "/chats/in/", "/mail", "/mail/", "/auth/", "/account/", "/settings/account/", "/settings/account/?embed=1", "/auth/?embed=1", "/status/", "/api/status", "/api/files/", "/api/", "/api/hub", "/api/weather/", "/api/account/", "/_hub/", "/calendar/", "/notes", "/people/", "/hive", "/atlas", "/api/workspaces", "/api/organise/", "/api/system/", "/api/security/", "/api/contact", "/api/status-banner"];
const bits = ["a", "x.js", "index.html", "%2e%2e", "..", "%2F", "%", "%zz", "é", "%C3%A9", "😀", "//", "\\", "?q=1", "#h", "?a=%ff", ";", "roof/", "sw.js", "manifest.webmanifest", "api", "_hub", "version", "content", "list", "day", "%00", " ", "%20"];
const locs = ["/x", "//evil", "https://weather.inflite.ai/a?b#c", "https://status.inflite.ai/api/status/day", "http://[::1", "https://u:p@status.inflite.ai/", "../../a", "https://inflite.ai/\\x", "\u00e9"];
const csps = ["frame-ancestors 'none'", ";frame-ancestors 'none'", " ;  frame-ancestors 'none';x", "a; frame-ancestors 'none' b", "frame-ancestors 'none'frame-ancestors 'none'", "é;frame-ancestors 'none'"];
const cookies = ["account=" + "a".repeat(20), "__Secure-account=" + "b".repeat(101), "x=1;account=" + "c".repeat(30) + ";ifl_rw=1", "; \u00a0account=" + "d".repeat(50), "ifl_rw=1x", "é=é;account=" + "e".repeat(100)];
let cur;
const up = async (r) => { const u = new URL(r.url); const h = { "Content-Type": cur.type, "Content-Security-Policy": cur.csp, "Set-Cookie": cur.cookie }; if (cur.loc) h.Location = cur.loc; return new Response([204, 304].includes(cur.status) ? null : "ok " + u.pathname, { status: cur.status, headers: h }); };
const env = () => ({ HIVE_ENABLED: "0", HUB_KEY: "k".repeat(32), ACCOUNT_ORIGIN: "https://account.inflite.ai", TODAY_AS: "https://inflite.ai", WEATHER_ORIGIN: "https://weather.inflite.ai", CHAT_ORIGIN: "https://chat.inflite.ai", MARKETS_ORIGIN: "https://finance.inflite.ai", FITNESS_ORIGIN: "https://fitness.inflite.ai", MAIL_ORIGIN: "https://email.inflite.ai", AUTH_ORIGIN: "https://auth.inflite.ai", APPS: { fetch: up }, MAIL: { fetch: up }, ASSETS: { fetch: async (r) => new Response("asset", { headers: { "Content-Type": "text/plain" } }) } });
const norm = async (r) => ({ status: r.status, headers: [...r.headers].sort(), text: r.body ? await r.text() : null });
const run = async (w, u, init) => { try { return await norm(await w.fetch(new Request(u, init), env(), { waitUntil() {} })); } catch (e) { return { threw: String(e) }; } };
let diffs = 0, n = 0, skipped = 0; const st = {}; const err = console.error; console.error = () => {};
for (let i = 0; i < +(process.env.N ?? 6000); i++) {
  let p = pick(heads); for (let k = rnd(4); k > 0; k--) p += pick(bits) + (rnd(2) ? "/" : "");
  cur = { type: pick(["text/html", "text/html; charset=utf-8", "text/plain", "application/json", "text/javascript", "image/png"]), csp: pick(csps), cookie: pick(["a=1", "account=x; Path=/"]), loc: rnd(3) ? null : pick(locs), status: pick([200, 200, 302, 404, 204, 304, 500]) };
  const method = pick(["GET", "GET", "HEAD", "POST", "PUT", "OPTIONS"]);
  const headers = { Cookie: pick(cookies), "Sec-Fetch-Site": pick(["same-origin", "none", "cross-site", "same-site"]), Origin: pick(["https://inflite.ai", "null", "https://evil.test"]), Accept: pick(["text/html", "*/*", "text/html;q=0", "application/json"]), "Sec-Fetch-Dest": pick(["document", "empty", "iframe"]), "Content-Type": "application/json", "X-Inflite": "1" };
  let u; try { u = new URL(p, pick(["https://inflite.ai", "https://os.inflite.ai"])).href; } catch { continue; }
  const init = { method, headers, body: ["POST", "PUT"].includes(method) ? pick(['{"a":1}', "", "[", '{"name":"é"}']) : undefined };
  n++;
  const a = JSON.stringify(await run(js, u, init)), b = JSON.stringify(await run(rust, u, init));
  st[a.slice(10, 13)] = (st[a.slice(10, 13)] || 0) + 1;
  const ra = JSON.parse(a), rb = JSON.parse(b);
  if (a !== b && ra.status === 500 && ra.text?.includes("Something went wrong") && rb.headers?.some(([k, v]) => k === "content-type" && v.startsWith("text/html"))) { skipped++; continue; }
  if (process.env.DUMP) err(method, u, a.slice(0, 160));
  if (a !== b) { diffs++; if (diffs < 6) err("DIFF", method, u, JSON.stringify(cur), JSON.stringify(headers).slice(0, 150), "\n js", a.slice(0, 400), "\n rs", b.slice(0, 400)); }
}
console.error = err; let failed = diffs; console.log(n, "requests", diffs, "diffs", skipped, "skipped (HTML the JS rewrites with HTMLRewriter, absent in Node)", JSON.stringify(st));

const pieces = ['{', '}', '[', ']', ',', ':', '"', '\\', '\\u', 'd800', 'dc00', '\\ud83d\\ude00', '1', '-', '0', '.', 'e', 'E+', '1e400', 'true', 'fals', 'null', ' ', '\n', '\t', '\u00a0', '\ufeff', 'é', '😀', '"name"', '"icons"', '"src"', '"/a.png"', '"sizes"', '"__proto__"', '9007199254740993', '-0', '1.5e-7', '\u0001', '\\n', '\\/', '"start_url"', '"https://x.test/"'];
const base = ['{"icons":["ab",true,1.5,[7,8],{"src":2,"0":"z"}],"x":{"y":[{}]}}', '{"icons":[null]}', '{"icons":{"length":2}}', '{"icons":0,"start_url":1}', '{"name":"S","icons":[{"src":"/a.png"},{"src":"b.png","sizes":"1"},3]}', '{"icons":"x"}', '[]', '{"icons":[{"src":"//evil/x"}],"start_url":"/a","__proto__":{"x":1}}', '{"a":"\\ud800","b":[1e400,-0,0.1],"icons":[{"src":"a\\u0000b"}]}'];
let body = ""; const cases = [];
for (let i = 0; i < 4000; i++) {
  let s = base[rnd(base.length)];
  const k = rnd(4);
  for (let j = 0; j < k; j++) { const at = rnd(s.length + 1); s = s.slice(0, at) + (rnd(3) ? pieces[rnd(pieces.length)] : "") + s.slice(at + rnd(3)); }
  cases.push(s);
}
cases.push("[".repeat(5000) + "]".repeat(5000), '{"icons":' + "[".repeat(3000) + "]".repeat(3000) + "}");
const envM = () => ({ HIVE_ENABLED: "0", HUB_KEY: "k".repeat(32), APPS: { fetch: async () => new Response(body, { headers: { "Content-Type": "application/manifest+json" } }) }, ASSETS: { fetch: async () => new Response("x") } });
const normM = async (r) => ({ status: r.status, headers: [...r.headers].sort(), text: await r.text() });
const runM = async (w) => { try { return await normM(await w.fetch(new Request("https://inflite.ai/status/manifest.webmanifest"), envM(), { waitUntil() {} })); } catch (e) { return { threw: String(e) }; } };
diffs = 0; for (const k in st) delete st[k]; console.error = () => {};
for (const c of cases) { body = c; const a = JSON.stringify(await runM(js)), b = JSON.stringify(await runM(rust)); st[a.slice(10, 13)] = (st[a.slice(10, 13)] || 0) + 1; if (a !== b) { diffs++; if (diffs < 6) err("DIFF", JSON.stringify(c).slice(0, 200), "\n js", a.slice(0, 300), "\n rs", b.slice(0, 300)); } }
console.error = err; console.log(cases.length, "manifest cases", diffs, "diffs", JSON.stringify(st));
process.exitCode = failed + diffs ? 1 : 0;
