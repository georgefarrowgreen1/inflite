//! today/src/system.js, security.js and organise.js: fixed private capabilities over one bounded transport. A
//! captured owner is a precondition, never authority; the account service resolves its cookie before any body.
use crate::account::{forward_headers, geo_of, today_origin};
use crate::apps::app_fetch;
use crate::body::{request_up_to, response_up_to};
use crate::hub::{origin, search};
use crate::js::{any, call_fetch, cancel_body, cf, header, headers, hset, js_string, object, response, settle, timeout_signal, type_error, Body, Env, Js};
use crate::json::{self, Obj, Value};
use crate::roof::{roof_on, roof_page};
use crate::text::{all_in, has_control, js_len, trim};
use crate::upstream::fetch_upstream;
use url::Url;
use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;
use web_sys::{Request, Response};

const SAFE: [(&str, &str); 5] = [
    ("Cache-Control", "private, no-store"),
    ("X-Content-Type-Options", "nosniff"),
    ("Cross-Origin-Resource-Policy", "same-origin"),
    ("Referrer-Policy", "no-referrer"),
    ("Content-Security-Policy", "sandbox; default-src 'none'; frame-ancestors 'none'"),
];

/// `Response.json({ error }, { status, headers: SAFE })`
fn fail(status: u16, error: &str) -> Js<Response> {
    let mut pairs = SAFE.to_vec();
    pairs.push(("Content-Type", "application/json"));
    response(Body::Text(json::error_body(error)), status, None, &headers(&pairs))
}

/// One capability: which routes, which parts of an address, how much may be sent, and where at the account.
pub struct Capability {
    prefix: &'static str,
    upstream: &'static str,
    routes: &'static [&'static str],
    query: &'static [&'static str],
    max_body: Option<f64>,
    security: bool,
}

const SYSTEM: Capability = Capability {
    prefix: "/api/system/",
    upstream: "today/system/",
    routes: &["GET actions", "GET action", "POST actions", "PATCH action", "DELETE action", "POST search", "GET focus", "POST focus-dismiss", "GET devices", "DELETE device", "POST device-remember", "GET drafts", "GET draft", "PUT draft"],
    query: &["id", "version", "status", "view", "cursor", "device", "operation"],
    max_body: None,
    security: false,
};

const SECURITY: Capability = Capability {
    prefix: "/api/security/",
    upstream: "today/security/",
    routes: &["GET summary", "GET permissions", "PUT permission", "POST authorise", "POST confirmation", "POST sessions/revoke", "POST file-transfer"],
    query: &[],
    max_body: Some(2048.0),
    security: true,
};

const ORGANISE_ROUTES: [&str; 12] = ["POST list", "GET record", "PUT record", "POST document-search", "GET calendars", "POST calendar-preview", "PUT calendar", "DELETE calendar", "POST calendar-refresh", "POST calendar-events", "GET preferences", "PUT preferences"];

/// `systemAPI(request, env)`
pub async fn system_api(request: &Request, env: &Env, url: &Url) -> Js<Response> {
    capability_api(request, env, url, &SYSTEM).await
}

/// `securityAPI(request, env)`
pub async fn security_api(request: &Request, env: &Env, url: &Url) -> Js<Response> {
    capability_api(request, env, url, &SECURITY).await
}

/// `organiseAPI(request, env)`
pub async fn organise_api(request: &Request, env: &Env, url: &Url) -> Js<Response> {
    let p = url.path();
    let big = p.ends_with("/calendar") || p.ends_with("/calendar-preview");
    let c = Capability {
        prefix: "/api/organise/",
        upstream: "today/organise/",
        routes: &ORGANISE_ROUTES,
        query: &["id", "kind", "version"],
        max_body: Some(if big { 768.0 * 1024.0 } else { 512.0 * 1024.0 }),
        security: true,
    };
    capability_api(request, env, url, &c).await
}

fn word(b: u8) -> bool {
    b.is_ascii_alphanumeric() || b == b'_' || b == b'-'
}

fn media_type(v: Option<String>) -> Option<String> {
    v.map(|t| trim(t.split(';').next().unwrap_or("")).to_string())
}

async fn capability_api(request: &Request, env: &Env, u: &Url, c: &Capability) -> Js<Response> {
    let action = u.path().get(c.prefix.len()..).unwrap_or("").to_string();
    let method = request.method();
    let read = method == "GET";
    if !c.routes.contains(&format!("{method} {action}").as_str()) {
        return fail(404, "That action was not found.");
    }
    let rh = request.headers();
    let site = header(&rh, "Sec-Fetch-Site").filter(|s| !s.is_empty());
    let source = header(&rh, "Origin");
    let owner = header(&rh, "X-Inflite-Owner");
    let here = origin(u);
    let source_bad = source.as_deref().is_some_and(|o| !o.is_empty() && o != here);
    if site.is_some_and(|s| s != "same-origin") || source_bad || (!read && (source.as_deref() != Some(here.as_str()) || header(&rh, "X-Inflite").as_deref() != Some("1"))) {
        return fail(403, "That request did not come from InFlite.");
    }
    let owner = owner.unwrap_or_default();
    if !all_in(&owner, 1, 80, word) {
        return fail(401, "Your account changed. Refresh before continuing.");
    }
    let mut query: Vec<(String, String)> = Vec::new();
    for (k, v) in u.query_pairs() {
        if !c.query.contains(&k.as_ref()) || query.iter().any(|(n, _)| *n == k) || js_len(&v) > 100 || has_control(&v) {
            return fail(400, "That request is invalid.");
        }
        query.push((k.into_owned(), v.into_owned()));
    }
    let h = forward_headers(request, &today_origin(env, request), false, "application/json");
    hset(&h, "X-Inflite-Owner", &owner)?;
    if c.security {
        if let Some(token) = header(&rh, "X-Inflite-Security").filter(|t| !t.is_empty()) {
            if !all_in(&token, 40, 100, word) {
                return fail(400, "That approval is invalid.");
            }
            hset(&h, "X-Inflite-Security", &token)?;
        }
    }
    if let Some(ip) = header(&rh, "CF-Connecting-IP").filter(|v| !v.is_empty()) {
        if env.truthy("HUB_KEY") {
            hset(&h, "X-Hub-Key", &env.template("HUB_KEY"))?;
            hset(&h, "X-Hub-IP", &ip)?;
            hset(&h, "X-Hub-Geo", &geo_of(&cf(request)))?;
        }
    }
    let mut body = JsValue::UNDEFINED;
    if !read {
        if method != "DELETE" && media_type(header(&rh, "Content-Type")).as_deref() != Some("application/json") {
            return fail(415, "Use a JSON request.");
        }
        let max = c.max_body.unwrap_or(if action == "draft" { 384.0 * 1024.0 } else { 8192.0 });
        let text = match request_up_to(request, max, false).await {
            Ok(t) => t,
            Err(_) => return fail(if request.signal().aborted() { 499 } else { 400 }, "That request could not be read."),
        };
        let Some(text) = text else {
            return fail(413, "That request is too large.");
        };
        let text = text.text();
        body = JsValue::from_str(if text.is_empty() { "{}" } else { &text });
        hset(&h, "Content-Type", "application/json")?;
    }
    let answered: Js<Response> = async {
        let suffix = if query.is_empty() { String::new() } else { format!("?{}", crate::api::query_string(query.iter().map(|(k, v)| (k.as_str(), v.as_str())))) };
        let target = format!("{}/api/account/{}{action}{suffix}", js_string(&env.raw("ACCOUNT_ORIGIN")), c.upstream);
        let init = object(&[("method", &JsValue::from_str(&method)), ("headers", &h), ("body", &body), ("redirect", &JsValue::from_str("manual"))]);
        let e = env.clone();
        let signal = request.signal();
        let res = fetch_upstream(move |u, init| app_fetch(&e, u, init), target, init, Some(&signal), 20000.0).await?;
        let res: Response = res.dyn_into().map_err(|_| type_error("Cannot read properties of undefined (reading 'status')"))?;
        let status = res.status();
        if (300..400).contains(&status) || media_type(header(&res.headers(), "Content-Type")).as_deref() != Some("application/json") {
            cancel_body(&res);
            return fail(502, "Your account could not be reached.");
        }
        let signal = any(&[&request.signal(), &timeout_signal(20000)]);
        let Some(content) = response_up_to(&res, 512.0 * 1024.0, Some(&signal)).await? else {
            return fail(502, "The account response was too large.");
        };
        if !matches!(json::parse(&content), Some(Value::Obj(_))) {
            return fail(502, "The account response could not be read.");
        }
        let mut pairs = SAFE.to_vec();
        pairs.push(("Content-Type", "application/json; charset=utf-8"));
        response(Body::Text(content), status, None, &headers(&pairs))
    }
    .await;
    match answered {
        Ok(r) => Ok(r),
        Err(_) => fail(if request.signal().aborted() { 499 } else { 502 }, "Your change could not finish. Try again when connected."),
    }
}

const BUILD: &str = "4.38.2";

/// `organisePage(request, env)`: Calendar, Notes and People's documents, with the same shell and CSP as Today
pub async fn organise_page(request: &Request, env: &Env, u: &Url) -> Js<JsValue> {
    let p = u.path();
    let m = ["calendar", "notes", "people"].into_iter().find_map(|a| p.strip_prefix('/').and_then(|r| r.strip_prefix(a)).map(|rest| (a, rest)));
    let method = request.method();
    let Some((app, rest)) = m.filter(|_| method == "GET" || method == "HEAD") else {
        return Ok(response(Body::Text("Not found".into()), 404, None, &headers(&[]))?.into());
    };
    if !roof_on(env, app) {
        return Ok(response(Body::Text("App unavailable".into()), 503, None, &headers(&[]))?.into());
    }
    if rest.is_empty() {
        let location = format!("/{app}/{}", search(u));
        return Ok(response(Body::None, 308, None, &headers(&[("Location", &location), ("Cache-Control", "no-store")]))?.into());
    }
    if rest == "/" || rest == "/index.html" {
        return Ok(roof_page(request, env).await?.into());
    }
    if rest == "/version" {
        let mut o = Obj::new();
        o.set_str("app", Value::str(app));
        o.set_str("v", Value::str(BUILD));
        o.set_str("build", Value::str(BUILD));
        return Ok(response(Body::Text(json::stringify(&Value::Obj(o))), 200, None, &headers(&[("Cache-Control", "no-store"), ("Content-Type", "application/json")]))?.into());
    }
    settle(call_fetch(&env.raw("ASSETS"), request)?).await
}
