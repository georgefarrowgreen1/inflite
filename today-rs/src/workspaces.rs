//! today/src/workspaces.js: a fixed, same-origin proxy for private layout metadata. The expected owner is a
//! precondition; the account service always resolves authority from its cookie.
use crate::account::{forward_headers, geo_of, today_origin};
use crate::apps::app_fetch;
use crate::body::{request_up_to, response_up_to};
use crate::hub::{origin, search};
use crate::js::{any, cancel_body, cf, controller, has, header, headers, hset, js_string, object, response, type_error, Body, Env, Js, Timer};
use crate::json::{self, Value};
use crate::text::{all_in, trim};
use crate::upstream::fetch_upstream;
use url::Url;
use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;
use web_sys::{Request, Response};

const LIMIT: f64 = 16384.0;
const SAFE: [(&str, &str); 5] = [
    ("Cache-Control", "private, no-store"),
    ("X-Content-Type-Options", "nosniff"),
    ("Cross-Origin-Resource-Policy", "same-origin"),
    ("Referrer-Policy", "no-referrer"),
    ("Content-Security-Policy", "sandbox; default-src 'none'; frame-ancestors 'none'"),
];
const UNEXPECTED: &str = "Workspace sync received an unexpected answer.";

/// `Response.json({ error }, { status, headers: SAFE })`
fn fail(status: u16, error: &str) -> Js<Response> {
    let mut pairs = SAFE.to_vec();
    pairs.push(("Content-Type", "application/json"));
    response(Body::Text(json::error_body(error)), status, None, &headers(&pairs))
}

fn media_type(v: Option<String>) -> Option<String> {
    v.map(|t| trim(t.split(';').next().unwrap_or("")).to_string())
}

/// `workspacesAPI(request, env)`
pub async fn workspaces_api(request: &Request, env: &Env, url: &Url) -> Js<Response> {
    let method = request.method();
    let read = method == "GET";
    if url.path() != "/api/workspaces" || !(method == "GET" || method == "PUT") {
        return fail(404, "That workspace action was not found.");
    }
    if !search(url).is_empty() {
        return fail(400, "That workspace request is invalid.");
    }
    if request.signal().aborted() {
        return fail(499, "Workspace sync was cancelled.");
    }
    let rh = request.headers();
    let here = origin(url);
    let source = header(&rh, "Origin");
    let site = header(&rh, "Sec-Fetch-Site").filter(|s| !s.is_empty());
    let owner = header(&rh, "X-Inflite-Workspace-Owner");
    if (has(&rh, "Origin") && source.as_deref() != Some(here.as_str()))
        || site.is_some_and(|s| s != "same-origin")
        || (!read && (source.as_deref() != Some(here.as_str()) || header(&rh, "X-Inflite").as_deref() != Some("1")))
    {
        return fail(403, "That request didn’t come from InFlite.");
    }
    let owner = owner.unwrap_or_default();
    if !all_in(&owner, 1, 128, |b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-') {
        return fail(401, "Your account changed. Refresh InFlite before continuing.");
    }
    let h = forward_headers(request, &today_origin(env, request), false, "application/json");
    hset(&h, "X-Inflite-Workspace-Owner", &owner)?;
    if let Some(ip) = header(&rh, "CF-Connecting-IP").filter(|v| !v.is_empty()) {
        if env.truthy("HUB_KEY") {
            hset(&h, "X-Hub-Key", &env.template("HUB_KEY"))?;
            hset(&h, "X-Hub-IP", &ip)?;
            hset(&h, "X-Hub-Geo", &geo_of(&cf(request)))?;
        }
    }
    let mut body = JsValue::UNDEFINED;
    if !read {
        if media_type(header(&rh, "Content-Type")).as_deref() != Some("application/json") {
            return fail(415, "Workspace sync needs a JSON request.");
        }
        let text = match request_up_to(request, LIMIT, false).await {
            Ok(t) => t,
            Err(_) => return fail(if request.signal().aborted() { 499 } else { 400 }, "That workspace request couldn’t be read."),
        };
        let Some(text) = text else {
            return fail(413, "That workspace layout is too large.");
        };
        body = JsValue::from(text.text());
        hset(&h, "Content-Type", "application/json")?;
    }
    let answered: Js<Response> = async {
        let target = format!("{}/api/account/today/workspaces", js_string(&env.raw("ACCOUNT_ORIGIN")));
        let init = object(&[("method", &JsValue::from_str(&method)), ("headers", &h), ("body", &body), ("redirect", &JsValue::from_str("manual"))]);
        let e = env.clone();
        let signal = request.signal();
        let res = fetch_upstream(move |u, init| app_fetch(&e, u, init), target, init, Some(&signal), 20000.0).await?;
        let res: Response = res.dyn_into().map_err(|_| type_error("Cannot read properties of undefined (reading 'status')"))?;
        let status = res.status();
        if (300..400).contains(&status) || media_type(header(&res.headers(), "Content-Type")).as_deref() != Some("application/json") {
            cancel_body(&res);
            return fail(502, "Workspace sync couldn’t reach your account.");
        }
        let deadline = controller();
        let d = deadline.clone();
        let timer = Timer::new(20000.0, move || d.abort());
        let signal = any(&[&request.signal(), &deadline.signal()]);
        let text = response_up_to(&res, LIMIT + 1024.0, Some(&signal)).await;
        drop(timer);
        let Some(text) = text? else {
            return fail(502, UNEXPECTED);
        };
        if !matches!(json::parse(&text), Some(Value::Obj(_))) {
            return fail(502, UNEXPECTED);
        }
        let mut pairs = SAFE.to_vec();
        pairs.push(("Content-Type", "application/json; charset=utf-8"));
        response(Body::Text(text), status, None, &headers(&pairs))
    }
    .await;
    match answered {
        Ok(r) => Ok(r),
        Err(_) => fail(if request.signal().aborted() { 499 } else { 502 }, "Workspace sync couldn’t finish. Your layout is kept on this device."),
    }
}
