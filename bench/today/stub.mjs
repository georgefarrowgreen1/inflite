// Fixed answers for the Today benchmark: the account (/api/account/today/*) and the apps' hosts (/_hub/version, a
// Markets page). The same bytes for every request, so the stub costs the same whichever Worker is in front of it.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
const PORT = Number(process.argv[2]) || 8789;
const here = (f) => readFileSync(new URL(f, import.meta.url));
const SESSION = here("./session.json"), CARDS = here("./cards.json");
const COOKIE = "account=stubsession0123456789abcdefABCDEF; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000";
// a page shaped like an app's: a head with a manifest, icon, Cloudflare's beacon and 30 KB of body
const PAGE = Buffer.from(`<!doctype html><html><head><meta charset="utf-8"><title>Markets</title>
<link rel="manifest" href="/m.webmanifest"><link rel="apple-touch-icon" href="/i.png"><meta name="ifl-hub" content="x">
<script defer src="https://static.cloudflareinsights.com/beacon.min.js"></script><link rel="stylesheet" href="/app.css"></head>
<body>${'<section class="card"><h2>FTSE 100</h2><p>8,123.4 <span>+0.4%</span></p></section>\n'.repeat(400)}<script src="/app.js"></script></body></html>`);
const send = (res, status, type, body, extra = {}) => { res.writeHead(status, { "Content-Type": type, "Content-Length": body.length, ...extra }); res.end(body); };
createServer((req, res) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    const p = req.url.split("?")[0];
    if (p === "/api/account/today/me") return send(res, 200, "application/json", SESSION, { "Set-Cookie": COOKIE });
    if (p === "/api/account/today/cards") return send(res, 200, "application/json", CARDS);
    if (p === "/api/account/today/prefs") return send(res, 200, "application/json", Buffer.from(`{"ok":true,"got":${Buffer.concat(chunks).length}}`));
    if (p === "/_hub/version") return send(res, 200, "application/json", Buffer.from('{"build":"1"}'));
    if (p === "/page.html") return send(res, 200, "text/html; charset=utf-8", PAGE, { "Content-Security-Policy": "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com", ETag: '"p1"' });
    send(res, 404, "text/plain", Buffer.from("not found"));
  });
}).listen(PORT, "127.0.0.1", () => console.log(`bench stub on ${PORT}`));
