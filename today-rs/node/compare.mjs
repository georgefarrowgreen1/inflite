// Differential check: the JS Worker and the Rust Worker answer the same requests the same way (status, status
// text, every header, the body). Run from the repository root: node today-rs/node/compare.mjs
// SHOW=<url part> or SHOWSTATUS=<status> prints the JS answers that match; ROUNDS=<n> (default 5) times both.
import { load } from "./adapter.mjs";
const js = (await import(new URL("../../today/src/index.js", import.meta.url).href)).default;
const rust = await load();
const cookie = "__Secure-account=" + "a".repeat(40);
globalThis.fetch = async (input, init) => {
  const r = new Request(input, init);
  return Response.json({ current: { time: Math.floor(Date.now() / 1000), temperature_2m: 9.5, weather_code: 3, is_day: 1, wind_speed_10m: 12 }, hourly: { time: [Math.floor(Date.now() / 1000) + 3600], temperature_2m: [10] }, daily: { time: [0], temperature_2m_max: [12], temperature_2m_min: [4] }, url: r.url });
};
const echo = async (r) => {
  const u = new URL(r.url);
  const body = r.body ? await r.text() : null;
  const said = { method: r.method, url: r.url, headers: [...r.headers].sort(), body };
  const type = u.searchParams.get("type") || (u.pathname.endsWith(".js") ? "text/javascript" : "application/json");
  const status = +(u.searchParams.get("status") || 200);
  const h = { "Content-Type": type, "Set-Cookie": "account=abc; Path=/", "Access-Control-Allow-Origin": "*", "Content-Security-Policy": "default-src 'self' https://static.cloudflareinsights.com;  script-src  https://cloudflareinsights.com/x 'self'", ETag: '"e"', Vary: "Accept" };
  if (u.searchParams.get("loc")) h.Location = u.searchParams.get("loc");
  if (u.pathname.endsWith("manifest.webmanifest")) return new Response(JSON.stringify({ name: "S", icons: [{ src: "/a.png" }, { src: "b.png", sizes: "1" }, 3] }), { headers: { "Content-Type": "application/manifest+json", ETag: "x" } });
  if (u.pathname === "/_hub/version") return Response.json({ ok: true });
  if (u.pathname.startsWith("/api/account/")) return new Response(JSON.stringify({ ok: true, said }), { status: status === 200 ? 200 : status, headers: { "Content-Type": "application/json", "Set-Cookie": "x=1" } });
  if (u.pathname.includes("/content")) return new Response("bytes", { headers: { "Content-Type": "application/octet-stream", "Content-Length": "5", "Content-Disposition": "attachment" } });
  return new Response([101, 204, 304].includes(status) ? null : JSON.stringify(said), { status, statusText: "Fine", headers: h });
};
const assets = async (r) => {
  const u = new URL(r.url);
  if (u.pathname === "/404") return new Response("<!doctype html><html><head><title>Missing</title></head><body><a href=\"/x\">x</a><img src=\"/i.png\"></body></html>", { status: 404, headers: { "Content-Type": "text/html" } });
  if (u.pathname === "/app.js") return new Response('export const BUILD = "9.8.7";\n', { headers: { "Content-Type": "text/javascript" } });
  if (u.pathname === "/missing") return new Response("nope", { status: 404, headers: { "Content-Type": "text/plain" } });
  return new Response("<!doctype html><title>" + u.pathname + "</title>", { headers: { "Content-Type": "text/html", ETag: '"a"', "Last-Modified": "x", "Content-Security-Policy-Report-Only": "x" } });
};
const env = () => ({
  HIVE_ENABLED: "0", ACCOUNT_ORIGIN: "https://account.inflite.ai", TODAY_AS: "https://inflite.ai", HUB_KEY: "k".repeat(32),
  CHAT_ORIGIN: "https://chat.inflite.ai", WEATHER_ORIGIN: "https://weather.inflite.ai", FITNESS_ORIGIN: "https://fitness.inflite.ai",
  MARKETS_ORIGIN: "https://finance.inflite.ai", MAIL_ORIGIN: "https://email.inflite.ai", AUTH_ORIGIN: "https://auth.inflite.ai",
  ROOF_MARKETS: "1", ROOF_CHATS: "1",
  APPS: { fetch: echo }, MAIL: { fetch: echo }, ASSETS: { fetch: assets },
});
const same = { "Sec-Fetch-Site": "same-origin", Origin: "https://inflite.ai", "X-Inflite": "1", Cookie: cookie + "; other=1", "X-Inflite-Owner": "owner_a", "X-Inflite-Files-Owner": "owner_a", "X-Inflite-Workspace-Owner": "owner_a", "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.9", "User-Agent": "UA" };
const cross = { "Sec-Fetch-Site": "cross-site", Origin: "https://evil.test", Cookie: cookie };
const doc = { "Sec-Fetch-Dest": "document", Accept: "text/html", "Sec-Fetch-Mode": "navigate" };
const reqs = [];
const add = (url, init = {}) => reqs.push([url.startsWith("http") ? url : "https://inflite.ai" + url, init]);
for (const p of ["/", "/index.html", "/version", "/hello.js", "/missing", "/api/hub", "/weather", "/weather/", "/weather/?x=1", "/weather/index.html", "/weather/sw.js", "/weather/roof/a.js", "/markets", "/markets/", "/fitness", "/fitness/x.js?type=text/plain", "/fitness/roof/x.js", "/chats", "/chats/", "/chats/?engine=1", "/chats/in/", "/chats/x?type=text/plain", "/chats/sw.js", "/fitness/..%2Fapi/x", "/markets/%2e%2e/api", "/markets/%2E%2E%2Fweather%2Froof%2Fa.js", "/weather/x?status=302&loc=https://weather.inflite.ai/y?z#h", "/weather/x?status=302&loc=//evil.test/a", "/weather/x?status=302&loc=https://chat.inflite.ai/_hub/q", "/weather/x?status=302&loc=https://email.inflite.ai/a", "/weather/x?status=302&loc=https://inflite.ai//evil", "/weather/x?status=204", "/weather/x?status=304", "/mail", "/mail?x=1", "/mail/", "/mail/standalone/", "/mail/host.css", "/mail/x", "/calendar", "/calendar/", "/calendar/version", "/calendar/a.js", "/notes/x", "/people", "/auth", "/auth/", "/account/x%2fy", "/settings/account/?embed=1", "/settings/account/", "/status", "/status/?q=1", "/status/app.js", "/status/manifest.webmanifest", "/status/secret", "/api/status/day", "/api/status/report", "/api/status?status=302&loc=/status/x", "/hive", "/hive/x", "/atlas", "/atlas.svg", "/hive.svg", "/hivex", "/_errors/404", "https://os.inflite.ai/about", "https://os.inflite.ai/contact/index.html", "https://os.inflite.ai/about/x", "/api/about/weather", "/api/files/list?id=1", "/api/files/list?id=1&id=2", "/api/files/content?id=1", "/api/files/nope", "/api/system/actions", "/api/system/actions?status=x", "/api/security/summary", "/api/organise/record?id=1", "/api/workspaces", "/api/workspaces?x", "/api/status-banner?app=Weather!", "/api/session", "/api/today?only=a&launch=" + "a".repeat(36), "/api/avatar", "/api/unknown", "/api/prefs", "/api/weather/forecast?x=1", "/api/weather/tick", "/api/pigeon/x", "/api/markets/%2e%2e/weather/x", "/api/fitness/routes/generate"]) {
  add(p); add(p, { headers: same }); add(p, { headers: cross }); add(p, { method: "HEAD", headers: same }); add(p, { headers: doc });
  add(p, { method: "POST", headers: same, body: '{"a":1}' }); add(p, { method: "PUT", headers: same, body: "" }); add(p, { method: "DELETE", headers: same });
}
add("/mail/host.css", { headers: { "If-None-Match": 'W/"mh-17f2idd", "x"' } });
add("/mail/host.css", { headers: { "If-None-Match": "*" } });
add("/api/contact", { method: "POST", headers: { ...same, "Idempotency-Key": "01234567-89ab-cdef-0123-456789abcdef" }, body: '{"name":"a"}' });
add("/api/files/content?id=1", { method: "PUT", headers: { ...same, "Content-Type": "application/octet-stream" }, body: "abc" });
add("/api/files/content?id=1", { headers: { ...same, Range: "bytes=0-1" } });
add("/api/files/content?id=1", { headers: { ...same, Range: "bytes=x" } });
add("/api/weather/x", { method: "POST", headers: { ...same, "Content-Length": "999999999" }, body: "x" });
add("/api/pigeon/y", { method: "PATCH", headers: { ...same, Authorization: "Bearer t" }, body: "hi" });
add("/auth/api/account/x?status=500", { method: "POST", headers: same, body: "x" });
add("/auth/?status=503");
add("/settings/account/?embed=1&type=text/html", { headers: same });
add("/api/bugs", { method: "POST", headers: same, body: '{"m":"x"}' });
add("/api/vitals", { method: "POST", headers: same, body: '{"m":1}' });
let diffs = 0, n = 0; const statuses = {};
const norm = async (r) => {
  if (!(r instanceof Response)) return { notResponse: String(r) };
  const text = r.body ? await r.text() : null;
  return { status: r.status, statusText: r.statusText, headers: [...r.headers].sort(), text };
};
const run = async (w, url, init) => { try { return await norm(await w.fetch(new Request(url, init), env(), { waitUntil() {} })); } catch (e) { return { threw: String(e) }; } };
const origErr = console.error; let logs = [];
console.error = (...a) => logs.push(a.join(" "));
for (const [url, init] of reqs) {
  n++;
  const a = await run(js, url, init), b = await run(rust, url, init);
  const sa = JSON.stringify(a), sb = JSON.stringify(b); statuses[a.status ?? (a.threw ? "threw" : "?")] = (statuses[a.status ?? (a.threw ? "threw" : "?")] || 0) + 1; if ((process.env.SHOW && url.includes(process.env.SHOW)) || (process.env.SHOWSTATUS && String(a.status) === process.env.SHOWSTATUS)) origErr(init.method || "GET", url, sa.slice(0, 900));
  if (sa !== sb) { diffs++; origErr("DIFF", init.method || "GET", url, JSON.stringify(init.headers || {}).slice(0, 60), "\n  js:", sa.slice(0, 700), "\n  rs:", sb.slice(0, 700)); }
}
console.log(`${n} requests, ${diffs} differences`, JSON.stringify(statuses));
// speed: every request again, ROUNDS times per Worker, alternating which goes first
const rounds = +(process.env.ROUNDS ?? 5), took = { js: 0, rust: 0 };
for (let i = 0; i < rounds; i++) {
  for (const [name, w] of i % 2 ? [["rust", rust], ["js", js]] : [["js", js], ["rust", rust]]) {
    const t = performance.now();
    for (const [url, init] of reqs) await run(w, url, init);
    took[name] += performance.now() - t;
  }
}
console.error = origErr;
if (rounds) console.log(`${rounds} rounds of ${n}: JS ${(took.js / rounds).toFixed(1)} ms/round, Rust ${(took.rust / rounds).toFixed(1)} ms/round`);
process.exitCode = diffs ? 1 : 0;
