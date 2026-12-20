//! today/src/index.js's own API: Today's routes to the account (`api`), the avatar (`picture`), bug reports, vitals,
//! the status banner, and the answers every one of them gives (`json`, `refuse`, SAFE).
use crate::account::{ask, set_cookies, Ask};
use crate::body::{request_up_to, response_up_to};
use crate::browser_origin::{same_origin_api, same_origin_post};
use crate::js::{any, cancel_body, has, header, headers, response, timeout_signal, Body, Ctx, Env, Js};
use crate::json::{self, Value};
use crate::text::{all_in, digits, js_len};
use url::Url;
use wasm_bindgen::prelude::*;
use wasm_bindgen_futures::{future_to_promise, JsFuture};
use web_sys::{Request, Response};

struct Route {
    path: &'static str,
    timeout: f64,
    cookies: bool,
    view: bool,
    boot: bool,
    image: bool,
}

const fn r(path: &'static str, timeout: u32) -> Route {
    Route { path, timeout: timeout as f64, cookies: false, view: false, boot: false, image: false }
}

/// Today's API, each route as the account has it: its path there, how long it's waited for, and whether the
/// account's Set-Cookie comes back with it
fn route(method: &str, path: &str) -> Option<Route> {
    Some(match (method, path) {
        ("GET", "/api/session") => Route { cookies: true, view: true, ..r("today/me", 8000) },
        ("POST", "/api/notification-state") => r("today/notification-state", 3500),
        ("GET", "/api/notification-session") => r("today/notification-session", 3500),
        ("GET", "/api/boot") => Route { cookies: true, boot: true, ..r("today/boot", 12000) },
        ("POST", "/api/auth/handback") => Route { cookies: true, view: true, ..r("today/handback", 8000) },
        ("POST", "/api/logout") => Route { cookies: true, ..r("today/signout", 8000) },
        ("GET", "/api/today") => r("today/cards", 12000),
        ("PUT", "/api/prefs") => r("today/prefs", 8000),
        ("GET", "/api/morning") | ("PUT", "/api/morning") => r("today/morning", 12000),
        ("POST", "/api/morning/try") => r("today/morning/try", 15000),
        ("GET", "/api/push/key") => r("today/push-key", 8000),
        ("POST", "/api/push") | ("DELETE", "/api/push") => r("today/push", 8000),
        ("POST", "/api/push/move") => r("today/push-move", 8000),
        ("POST", "/api/account-link") => r("today/account-link", 8000),
        ("GET", "/api/avatar") => Route { image: true, ..r("today/avatar", 8000) },
        ("POST", "/api/act") => r("today/act", 8000),
        ("POST", "/api/act/undo") => r("today/act/undo", 8000),
        ("POST", "/api/plan") => r("today/plan", 8000),
        ("GET", "/api/rules") | ("PUT", "/api/rules") => r("today/rules", 8000),
        ("GET", "/api/notify") | ("PATCH", "/api/notify") => r("today/notify", 8000),
        ("POST", "/api/device") | ("DELETE", "/api/device") => r("today/device", 8000),
        ("GET", "/api/devices") | ("DELETE", "/api/devices") => r("today/devices", 8000),
        ("POST", "/api/mail/hide") => r("today/mail/hide", 8000),
        ("POST", "/api/mail/unhide") => r("today/mail/unhide", 8000),
        _ => return None,
    })
}

const PATHS: [&str; 24] = [
    "/api/session", "/api/notification-state", "/api/notification-session", "/api/boot", "/api/auth/handback",
    "/api/logout", "/api/today", "/api/prefs", "/api/morning", "/api/morning/try", "/api/push/key", "/api/push",
    "/api/push/move", "/api/account-link", "/api/avatar", "/api/act", "/api/act/undo", "/api/plan", "/api/rules",
    "/api/notify", "/api/device", "/api/devices", "/api/mail/hide", "/api/mail/unhide",
];
/// (the only parts of an address passed on)
const QUERY: [&str; 5] = ["only", "with", "device", "id", "v"];
const MAX_BODY: f64 = 64.0 * 1024.0;

pub const NOT_TODAY: &str = "That request didn’t come from Today.";
const HEADER: &str = "Missing request header";
const DOWN: &str = "Couldn’t reach your InFlite account. Try again in a moment.";
pub const WRONG: &str = "Something went wrong. Try again.";

/// what every answer of the API carries
pub const SAFE: [(&str, &str); 4] = [
    ("Cache-Control", "no-store"),
    ("X-Content-Type-Options", "nosniff"),
    ("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'"),
    ("Cross-Origin-Resource-Policy", "same-origin"),
];

/// `json(data, status)` with data already written as JSON
pub fn json_text(text: String, status: u16) -> Js<Response> {
    let mut pairs = vec![("Content-Type", "application/json; charset=utf-8")];
    pairs.extend(SAFE);
    response(Body::Text(text), status, None, &headers(&pairs))
}

pub fn json(data: &Value, status: u16) -> Js<Response> {
    json_text(json::stringify(data), status)
}

pub fn refuse(status: u16, error: &str) -> Js<Response> {
    json_text(json::error_body(error), status)
}

/// A JS value as JSON.parse would have given it (a var spread into an answer: a string, or nothing)
pub fn js_to_value(v: &JsValue) -> Value {
    if let Some(s) = v.as_string() {
        Value::str(&s)
    } else if let Some(n) = v.as_f64() {
        Value::Num(n)
    } else if let Some(b) = v.as_bool() {
        Value::Bool(b)
    } else if v.is_null() {
        Value::Null
    } else {
        Value::Undefined
    }
}

/// `new URLSearchParams(pairs).toString()`
pub fn query_string<'a>(pairs: impl IntoIterator<Item = (&'a str, &'a str)>) -> String {
    let mut s = url::form_urlencoded::Serializer::new(String::new());
    for (k, v) in pairs {
        s.append_pair(k, v);
    }
    s.finish()
}

/// `url.searchParams.get(k)`
pub fn param(url: &Url, k: &str) -> Option<String> {
    url.query_pairs().find(|(n, _)| n == k).map(|(_, v)| v.into_owned())
}

pub fn aborted(request: &Request) -> bool {
    request.signal().aborted()
}

/// `(status, statusText)`-free 204s and refusals of /api/vitals
fn none(status: u16) -> Js<Response> {
    response(Body::None, status, None, &headers(&SAFE))
}

/// (status.inflite.ai's banner for the app open here, as the shared menu asks for it)
pub async fn status_banner(request: &Request, env: &Env, url: &Url) -> Js<Response> {
    if request.method() != "GET" {
        return refuse(405, "Today doesn’t do that.");
    }
    let app = param(url, "app").filter(|a| !a.is_empty()).unwrap_or_else(|| "hub".into());
    let mut app: String = app.chars().filter(|c| c.is_ascii_lowercase()).take(20).collect();
    if app.is_empty() {
        app = "hub".into();
    }
    let res = ask(env, request, Ask { query: Some(query_string([("app", app.as_str())])), ..Ask::get("status-banner", 5000.0) }).await;
    let ok = res.as_ref().is_some_and(Response::ok);
    if let (false, Some(r)) = (ok, &res) {
        cancel_body(r);
    }
    if let (true, Some(res)) = (ok, &res) {
        let signal = any(&[&request.signal(), &timeout_signal(5000)]);
        if let Ok(Some(text)) = response_up_to(res, 32.0 * 1024.0, Some(&signal)).await {
            if !text.is_empty() {
                if let Some(v) = json::parse(&text) {
                    return json(&v, 200);
                }
            }
        }
    }
    json_text("{\"banner\":null}".into(), 200)
}

/// A bug report, passed on to the account's address
pub async fn bug_report(request: &Request, env: &Env) -> Js<Response> {
    if request.method() != "POST" {
        return refuse(405, "Today doesn’t do that.");
    }
    if !same_origin_post(request) {
        return refuse(403, NOT_TODAY);
    }
    let body = match request_up_to(request, 3.0 * 12000.0, false).await {
        Ok(b) => b.map(|b| b.text()),
        Err(_) => return refuse(if aborted(request) { 499 } else { 400 }, "The report could not be read."),
    };
    let Some(body) = body.filter(|b| js_len(b) <= 12000) else {
        return refuse(413, "That’s too much to send.");
    };
    let failed = |request: &Request| refuse(if aborted(request) { 499 } else { 502 }, "The report couldn’t be sent just now.");
    let Some(res) = ask(env, request, Ask { method: "POST", body: Some(body), ..Ask::get("bugs", 8000.0) }).await else {
        return failed(request);
    };
    let signal = any(&[&request.signal(), &timeout_signal(8000)]);
    if let Ok(Some(text)) = response_up_to(&res, 32.0 * 1024.0, Some(&signal)).await {
        let status = res.status();
        if !text.is_empty() && !(300..400).contains(&status) {
            if let Some(v) = json::parse(&text) {
                if let Ok(r) = json(&v, status) {
                    return Ok(r);
                }
            }
        }
    }
    failed(request)
}

/// How fast the page was on this device, passed on to the account, never waited on by the page
pub async fn vitals(request: &Request, env: &Env, ctx: &Ctx) -> Js<Response> {
    if request.method() != "POST" {
        return none(405);
    }
    if !same_origin_post(request) {
        return none(403);
    }
    let body = match request_up_to(request, 600.0, false).await {
        Ok(b) => b.map(|b| b.text()),
        Err(_) => return none(if aborted(request) { 499 } else { 400 }),
    };
    let Some(body) = body else { return none(413) };
    let (env, req) = (env.clone(), AsRef::<JsValue>::as_ref(request).clone().unchecked_into::<Request>());
    let go = async move {
        if let Some(res) = ask(&env, &req, Ask { method: "POST", body: Some(body), ..Ask::get("vitals", 5000.0) }).await {
            if let Some(b) = res.body() {
                let _ = JsFuture::from(b.cancel()).await;
            }
        }
    };
    if ctx.can_wait() {
        let p = future_to_promise(async move {
            go.await;
            Ok(JsValue::UNDEFINED)
        });
        ctx.wait_until(&p)?;
    } else {
        go.await;
    }
    none(204)
}

/// Today's API, checked here and passed on to the account
pub async fn api(request: &Request, env: &Env, url: &Url) -> Js<Response> {
    let method = request.method();
    let read = method == "GET" || method == "HEAD";
    let h = request.headers();
    let origin = url.origin().ascii_serialization();
    if !same_origin_api(request, &origin) {
        // An older client can supply a stale Origin for its anonymous Today cards: only the credential-free
        // same-origin read is passed on.
        let anonymous_cards = method == "GET"
            && url.path() == "/api/today"
            && header(&h, "Sec-Fetch-Site").as_deref() == Some("same-origin")
            && !has(&h, "Cookie")
            && !has(&h, "Authorization");
        if !anonymous_cards {
            return refuse(403, NOT_TODAY);
        }
    }
    if !read && header(&h, "X-Inflite").as_deref() != Some("1") {
        return refuse(403, HEADER);
    }
    let Some(route) = route(&method, url.path()) else {
        return if PATHS.contains(&url.path()) { refuse(405, "Today doesn’t do that.") } else { refuse(404, "Not found.") };
    };

    let mut body = None;
    if !read {
        let got = match request_up_to(request, MAX_BODY, false).await {
            Ok(b) => b,
            Err(_) => return refuse(if aborted(request) { 499 } else { 400 }, "The request could not be read."),
        };
        let Some(got) = got else { return refuse(413, "That’s too much to send.") };
        let text = got.text();
        body = Some(if text.is_empty() { "{}".to_string() } else { text });
    }
    let mut query: Vec<(String, String)> = Vec::new();
    for k in QUERY {
        for (n, v) in url.query_pairs() {
            if n == k {
                query.push((k.to_string(), v.into_owned()));
            }
        }
    }
    let launch = param(url, "launch");
    if let Some(l) = launch.filter(|l| (route.path == "today/me" || route.path == "today/cards") && all_in(l, 36, 36, |b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b) || b == b'-')) {
        query.push(("launch".into(), l));
    }
    if let Some(c) = param(url, "cardRev").filter(|c| route.path == "today/cards" && !c.is_empty() && js_len(c) <= 240) {
        query.push(("cardRev".into(), c));
    }
    // (tests only: the moment of the day to work it out at, where this Worker's TEST_AT says so)
    let at = if env.is("TEST_AT", "1") { header(&h, "X-Today-At") } else { None };
    let extra = at.filter(|a| digits(a, 13, 13)).map(|a| vec![("X-Today-At".to_string(), a)]).unwrap_or_default();
    let q = query_string(query.iter().map(|(k, v)| (k.as_str(), v.as_str())));
    let res = ask(env, request, Ask {
        method: &method,
        path: route.path,
        query: Some(q),
        body,
        timeout: route.timeout,
        accept: if route.image { "image/*" } else { "application/json" },
        headers: extra,
    })
    .await;
    if route.image {
        return picture(res);
    }
    let res = match res {
        Some(r) if !(300..400).contains(&r.status()) => r,
        other => {
            release(&other);
            return refuse(if aborted(request) { 499 } else { 502 }, DOWN);
        }
    };
    let signal = any(&[&request.signal(), &timeout_signal(route.timeout as u32)]);
    let data = match response_up_to(&res, 4.0 * 1024.0 * 1024.0, Some(&signal)).await {
        Ok(None) => return refuse(502, DOWN),
        Ok(Some(payload)) => json::parse(&payload),
        Err(_) => None,
    };
    let Some(mut data) = data else {
        return refuse(if aborted(request) { 499 } else { 502 }, DOWN);
    };
    let status = res.status();
    let out = if status >= 400 {
        // (the account's own words for what's wrong, and which field, as they are)
        let mut o = json::Obj::new();
        let error = data.prop("error").filter(|e| e.as_str().is_some()).cloned().unwrap_or(Value::str(WRONG));
        o.set_str("error", error);
        if let Some(f) = data.prop("field").filter(|f| f.as_str().is_some()) {
            o.set_str("field", f.clone());
        }
        json(&Value::Obj(o), status)?
    } else {
        let account = js_to_value(&env.raw("ACCOUNT_ORIGIN"));
        if route.view {
            if let Value::Obj(o) = &mut data {
                o.set_str("accountOrigin", account.clone());
            }
        }
        if route.boot {
            if let Some(view) = data.prop("view").filter(|v| v.truthy() && v.is_object()) {
                let mut v = view.spread();
                v.set_str("accountOrigin", account);
                let mut d = data.spread();
                d.set_str("view", Value::Obj(v));
                data = Value::Obj(d);
            }
        }
        json(&data, status)?
    };
    if route.cookies {
        let h = out.headers();
        for c in set_cookies(&res) {
            h.append("Set-Cookie", &c)?;
        }
    }
    Ok(out)
}

/// The header picture, reauthorized on every read so an HTTP cache can't show the previous account's
fn picture(res: Option<Response>) -> Js<Response> {
    let kind = res.as_ref().and_then(|r| header(&r.headers(), "Content-Type")).unwrap_or_default();
    let res = match res {
        Some(r) if r.ok() && crate::text::starts_with_ci(&kind, "image/") => r,
        other => {
            release(&other);
            return refuse(404, "No picture.");
        }
    };
    let mut pairs = vec![("Content-Type", kind.as_str())];
    pairs.extend(SAFE);
    pairs.push(("Cache-Control", "private, no-store"));
    let body = res.body().map(Body::Stream).unwrap_or(Body::None);
    response(body, 200, None, &headers(&pairs))
}

/// A redirect or failed answer has its body released before the refusal (JS: `res?.body?.cancel()`)
pub fn release(res: &Option<Response>) {
    if let Some(r) = res {
        cancel_body(r);
    }
}
