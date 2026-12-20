//! today/src/roof.js: One roof. A module app's document is InFlite's one page (Today's index.html, the framework),
//! with the page's own headers; each app has its own switch; an app's old service worker at the hub is retired.
use crate::js::{call_fetch, cancel_body, copy_headers, hdel, hset, object, request as new_request, response, settle, type_error, Body, Env, Js};
use crate::json::{Obj, Value};
use url::Url;
use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;
use web_sys::{Request, Response};

pub const MODS: [&str; 9] = ["weather", "markets", "fitness", "mail", "chats", "calendar", "notes", "people", "hive"];

/// `roofOn(env, app)`. Hive isn't part of this Worker: it's off, as with HIVE_ENABLED "0".
pub fn roof_on(env: &Env, app: &str) -> bool {
    if env.is("ROOF_OFF", "1") {
        return false;
    }
    match app {
        "hive" => false,
        "calendar" | "notes" | "people" => true,
        "weather" => !env.is("ROOF_OFF_WEATHER", "1"),
        _ => env.is(&format!("ROOF_{}", app.to_uppercase()), "1"),
    }
}

/// `appsOn(env)`
pub fn apps_on(env: &Env) -> Value {
    let mut o = Obj::new();
    for a in MODS {
        o.set_str(a, Value::Bool(roof_on(env, a)));
    }
    Value::Obj(o)
}

/// `filesOf(app).test(p)`: /^\/<app>\/roof\//
pub fn files_of(app: &str, p: &str) -> bool {
    p.strip_prefix('/').and_then(|r| r.strip_prefix(app)).is_some_and(|r| r.starts_with("/roof/"))
}

/// `modOf(p, q)`: the app whose document this path is (/<app>/, /<app>/index.html); Chats' only without ?engine
pub fn mod_of(p: &str, q: &str) -> Option<&'static str> {
    let a = MODS.into_iter().find(|a| {
        p.strip_prefix('/').and_then(|r| r.strip_prefix(a)).is_some_and(|r| r == "/" || r == "/index.html")
    })?;
    if a == "chats" && engine(q) {
        return None;
    }
    Some(a)
}

/// `new URLSearchParams(q).has("engine")`
fn engine(q: &str) -> bool {
    let q = q.strip_prefix('?').unwrap_or(q);
    url::form_urlencoded::parse(q.as_bytes()).any(|(k, _)| k == "engine")
}

const CSP: &str = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob: https://tilecache.rainviewer.com https://tile.openstreetmap.org https://tiles.openfreemap.org; font-src 'self'; connect-src 'self' wss://streamer.finance.yahoo.com wss://fitness.inflite.ai/api/fitness/ride-stream https://email.inflite.ai https://api.open-meteo.com https://ensemble-api.open-meteo.com https://air-quality-api.open-meteo.com https://marine-api.open-meteo.com https://archive-api.open-meteo.com https://geocoding-api.open-meteo.com https://previous-runs-api.open-meteo.com https://api.bigdatacloud.net https://nominatim.openstreetmap.org https://api.rainviewer.com https://tiles.openfreemap.org; media-src 'self' blob:; frame-src 'self' https://email.inflite.ai; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'";
const MAIL_FIXTURE: &str = "http://email.ifl.test:8788";

/// `usesLocalMailFixture(env)`
pub fn uses_local_mail_fixture(env: &Env) -> bool {
    env.is("TEST_AT", "1") && env.is("MAIL_ORIGIN", MAIL_FIXTURE)
}

pub const PAGE_HEADERS: [(&str, &str); 9] = [
    ("Content-Security-Policy", CSP),
    ("Permissions-Policy", "camera=(self), microphone=(self), geolocation=(self)"),
    ("X-Frame-Options", "DENY"),
    ("X-Content-Type-Options", "nosniff"),
    ("Referrer-Policy", "strict-origin-when-cross-origin"),
    ("Cross-Origin-Opener-Policy", "same-origin"),
    ("Strict-Transport-Security", "max-age=63072000; includeSubDomains"),
    ("Cache-Control", "no-cache"),
    ("X-Robots-Tag", "noindex"),
];

/// `roofPage(request, env)`: the assets' / asked afresh, with the page's headers set over theirs
pub async fn roof_page(request: &Request, env: &Env) -> Js<Response> {
    let method = if request.method() == "HEAD" { "HEAD" } else { "GET" };
    let page = Url::parse(&request.url()).and_then(|u| u.join("/")).map_err(|_| type_error("Invalid URL"))?;
    let asked = new_request(page.as_str(), &object(&[("method", &JsValue::from_str(method))]))?;
    let res: Response = settle(call_fetch(&env.raw("ASSETS"), &asked)?).await?.dyn_into().map_err(|_| type_error("not a Response"))?;
    let h = copy_headers(&res.headers())?;
    for k in ["ETag", "Last-Modified", "Content-Security-Policy-Report-Only"] {
        hdel(&h, k);
    }
    for (k, v) in PAGE_HEADERS {
        hset(&h, k, v)?;
    }
    if uses_local_mail_fixture(env) {
        hset(&h, "Content-Security-Policy", &CSP.replace("https://email.inflite.ai", &format!("https://email.inflite.ai {MAIL_FIXTURE}")))?;
    }
    hset(&h, "X-InFlite-Shell", "1")?;
    let text = res.status_text();
    if method == "HEAD" {
        cancel_body(&res);
        return response(Body::None, res.status(), Some(&text), &h);
    }
    response(res.body().map(Body::Stream).unwrap_or(Body::None), res.status(), Some(&text), &h)
}

fn cache_prefix(app: &str) -> Option<&'static str> {
    Some(match app {
        "weather" => "wx-",
        "markets" => "markets-app-",
        "fitness" => "fitness-app-",
        "chats" => "inflight-shell",
        _ => return None,
    })
}

fn name(app: &str) -> &'static str {
    match app {
        "weather" => "Weather",
        "markets" => "Markets",
        "fitness" => "Fitness",
        "mail" => "Mail",
        "chats" => "Chats",
        _ => "undefined",
    }
}

fn send_again(app: &str) -> String {
    if app == "chats" {
        return r#"  const asked = async (c) => {
    const u = new URL(c.url);
    if (c.frameType === "nested" || u.searchParams.has("engine") || (u.pathname !== "/chats/" && u.pathname !== "/chats/index.html")) return;
    const routed = await new Promise((ok) => {
      let ch = null;
      try { ch = new MessageChannel(); } catch {}
      if (!ch) return ok(false);
      const t = setTimeout(() => { try { ch.port1.close(); } catch {} ok(false); }, 1000);
      ch.port1.onmessage = (m) => { if (m.data?.ifl === "routed") { clearTimeout(t); try { ch.port1.close(); } catch {} ok(true); } };
      try { c.postMessage({ ifl: "route", url: u.pathname + u.search + u.hash }, [ch.port2]); } catch { clearTimeout(t); ok(false); }
    });
    if (!routed) await c.navigate(c.url);
  };
  await Promise.all((await self.clients.matchAll({ type: "window", includeUncontrolled: true })).map((c) => asked(c).catch(() => {})));
"#
        .to_string();
    }
    format!(
        r#"  for (const c of await self.clients.matchAll({{ type: "window" }})) {{
    try {{ if (new URL(c.url).pathname.startsWith("/{app}/")) await c.navigate(c.url); }} catch {{}}
  }}
"#
    )
}

/// `retireSw(app)`: the old worker at /<app>/, which deletes that app's caches here and unregisters itself
pub fn retire_sw(app: &str) -> String {
    let n = name(app);
    let prefix = cache_prefix(app).unwrap_or("undefined");
    format!(
        r#"// InFlite: {n}'s old worker at /{app}/, retired ({n} opens in InFlite's one page now)
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {{
  try {{ for (const k of await caches.keys()) if (k.startsWith("{prefix}")) await caches.delete(k); }} catch {{}}
  try {{ await self.registration.unregister(); }} catch {{}}
{again}}})()));
"#,
        again = send_again(app)
    )
}

/// `retireWorker(request, app)`
pub fn retire_worker(request: &Request, app: &str) -> Js<Response> {
    let h = crate::js::headers(&[
        ("Content-Type", "text/javascript; charset=utf-8"),
        ("Cache-Control", "no-cache"),
        ("X-Content-Type-Options", "nosniff"),
        ("X-Robots-Tag", "noindex"),
    ]);
    let body = if request.method() == "HEAD" {
        Body::None
    } else if cache_prefix(app).is_some() {
        Body::Text(retire_sw(app))
    } else {
        Body::Text(String::new())
    };
    response(body, 200, None, &h)
}
