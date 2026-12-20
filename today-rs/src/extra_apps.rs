//! today/src/extra-apps.js: InFlite Status shares the public origin. A fixed service route, never an arbitrary URL
//! proxy; its operational report and tick endpoints stay private.
use crate::apps::app_fetch;
use crate::body::{request_up_to, response_up_to};
use crate::hub::{origin, search};
use crate::js::{any, cancel_body, hdel, header, headers, hset, js_string, object, response, timeout_signal, type_error, Body, Env, Js};
use crate::json::{self, Value};
use crate::upstream::fetch_upstream;
use url::Url;
use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;
use web_sys::{Headers, Request, Response};

const SAFE: [(&str, &str); 4] = [("Cache-Control", "no-store"), ("X-Content-Type-Options", "nosniff"), ("Cross-Origin-Resource-Policy", "same-origin"), ("Referrer-Policy", "no-referrer")];
const UPSTREAM: &str = "https://status.inflite.ai";

fn fail(status: u16) -> Js<Response> {
    response(Body::Text("Couldn’t open Status.".into()), status, None, &headers(&SAFE))
}

/// `API`: /^\/api\/status(?:\/(?:day|hours|code|push-key|subscribe|unsubscribe))?$/
fn api_ok(p: &str) -> bool {
    match p.strip_prefix("/api/status") {
        Some("") => true,
        Some(r) => r.strip_prefix('/').is_some_and(|n| ["day", "hours", "code", "push-key", "subscribe", "unsubscribe"].contains(&n)),
        None => false,
    }
}

/// `FILE`: the few files of Status's page
fn file_ok(p: &str) -> bool {
    let Some(f) = p.strip_prefix('/') else { return false };
    if f.is_empty() || ["index.html", "app.js", "theme.js", "styles.css", "icon.svg", "icon-180.png", "sw.js", "manifest.webmanifest", "feed.xml"].contains(&f) {
        return true;
    }
    f.strip_prefix("icons/")
        .and_then(|i| i.strip_suffix(".svg"))
        .is_some_and(|n| ["today", "chat", "weather", "fitness", "markets", "mail", "account", "home"].contains(&n))
}

/// `isExtraPath(path)`
pub fn is_extra_path(p: &str) -> bool {
    p.strip_prefix("/status").is_some_and(|r| r.is_empty() || r.starts_with('/')) || p == "/api/status" || p.starts_with("/api/status/")
}

/// The manifest, as Status's at /status/: `null` where the JS throws or refuses (→ 502)
fn manifest(text: Option<String>) -> Option<String> {
    let text = text.filter(|t| !t.is_empty())?;
    let mut data = json::parse(&text)?;
    let Value::Obj(o) = &mut data else { return None };
    o.set_str("start_url", Value::str("/status/"));
    o.set_str("scope", Value::str("/status/"));
    let icons = match o.get("icons") {
        Some(v) if v.truthy() => match v {
            Value::Arr(a) => a.clone(),
            // (`.map` of anything else: a TypeError)
            _ => return None,
        },
        _ => Vec::new(),
    };
    let mut out = Vec::with_capacity(icons.len());
    for icon in icons {
        if matches!(icon, Value::Null | Value::Undefined) {
            // (`icon.src` of null: a TypeError)
            return None;
        }
        let mut spread = icon.spread();
        let src = icon.prop("src").filter(|s| s.truthy()).map(|s| s.to_js_string()).unwrap_or_default();
        let src = src.strip_prefix(b"/").unwrap_or(&src);
        let mut full = b"/status/".to_vec();
        full.extend_from_slice(src);
        spread.set(b"src".to_vec(), Value::Str(full));
        out.push(Value::Obj(spread));
    }
    o.set_str("icons", Value::Arr(out));
    Some(json::stringify(&data))
}

/// `extraApp(request, env)`
pub async fn extra_app(request: &Request, env: &Env, url: &Url) -> Js<Response> {
    let p = url.path();
    let api = p.starts_with("/api/");
    let method = request.method();
    let read = method == "GET" || method == "HEAD";
    let q = search(url);
    if !env.truthy("HUB_KEY") {
        return fail(503);
    }
    if p == "/status" {
        let location = format!("/status/{q}");
        let mut pairs = SAFE.to_vec();
        pairs.push(("Location", &location));
        return response(Body::None, 308, None, &headers(&pairs));
    }
    let path = if api {
        p.to_string()
    } else {
        match &p[7.min(p.len())..] {
            "" => "/".to_string(),
            r => r.to_string(),
        }
    };
    if if api { !api_ok(&path) } else { !file_ok(&path) } {
        return fail(404);
    }
    let subscription = path == "/api/status/subscribe" || path == "/api/status/unsubscribe";
    if if read { subscription } else { !subscription || method != "POST" } {
        return fail(405);
    }
    let rh = request.headers();
    let site = header(&rh, "Sec-Fetch-Site").filter(|s| !s.is_empty());
    if api && site.as_deref().is_some_and(|s| s != "same-origin" && !(read && s == "none")) {
        return fail(403);
    }
    if !read && header(&rh, "Origin").as_deref() != Some(origin(url).as_str()) {
        return fail(403);
    }
    let mut body = JsValue::UNDEFINED;
    if !read {
        match request_up_to(request, 8192.0, true).await {
            Err(_) => return fail(if request.signal().aborted() { 499 } else { 400 }),
            Ok(None) => return fail(413),
            Ok(Some(b)) => body = b.raw().into(),
        }
    }
    let accept = header(&rh, "Accept").filter(|a| !a.is_empty()).unwrap_or_else(|| "*/*".into());
    let h = headers(&[("Accept", &accept), ("Origin", UPSTREAM), ("Sec-Fetch-Site", "same-origin"), ("X-Hub-Key", &js_string(&env.raw("HUB_KEY")))]);
    for key in ["User-Agent", "CF-Connecting-IP", "If-None-Match", "If-Modified-Since"] {
        if let Some(v) = header(&rh, key).filter(|v| !v.is_empty()) {
            hset(&h, key, &v)?;
        }
    }
    if !read {
        hset(&h, "Content-Type", "application/json")?;
    }
    let init = object(&[("method", &JsValue::from_str(&method)), ("headers", &h), ("body", &body), ("redirect", &JsValue::from_str("manual"))]);
    let e = env.clone();
    let signal = request.signal();
    let res = match fetch_upstream(move |u, init| app_fetch(&e, u, init), format!("{UPSTREAM}{path}{q}"), init, Some(&signal), 15000.0).await {
        Ok(r) => r,
        Err(_) => return fail(if request.signal().aborted() { 499 } else { 503 }),
    };
    let res: Response = res.dyn_into().map_err(|_| type_error("Cannot read properties of undefined (reading 'headers')"))?;
    let out = Headers::new_with_headers(&res.headers())?;
    for key in ["Set-Cookie", "Service-Worker-Allowed", "Clear-Site-Data", "Content-Length"] {
        hdel(&out, key);
    }
    hset(&out, "X-Content-Type-Options", "nosniff")?;
    hset(&out, "Cross-Origin-Resource-Policy", "same-origin")?;
    if let Some(loc) = header(&out, "Location").filter(|l| !l.is_empty()) {
        let from = if res.url().is_empty() { format!("{UPSTREAM}{path}") } else { res.url() };
        let to = Url::parse(&from).and_then(|b| b.join(&loc)).ok();
        match to {
            Some(to) if origin(&to) == UPSTREAM && to.username().is_empty() && to.password().is_none() => {
                let hash = to.fragment().filter(|f| !f.is_empty()).map(|f| format!("#{f}")).unwrap_or_default();
                let at = format!("{}{}{}{hash}", if api_ok(to.path()) { "" } else { "/status" }, to.path(), search(&to));
                hset(&out, "Location", &at)?;
            }
            _ => {
                cancel_body(&res);
                return fail(502);
            }
        }
    }
    if !api && path == "/manifest.webmanifest" && res.ok() && method != "HEAD" {
        let signal = any(&[&request.signal(), &timeout_signal(5000)]);
        let text = match response_up_to(&res, 16.0 * 1024.0, Some(&signal)).await {
            Ok(t) => t,
            Err(_) => return fail(if request.signal().aborted() { 499 } else { 502 }),
        };
        let Some(data) = manifest(text) else {
            return fail(if request.signal().aborted() { 499 } else { 502 });
        };
        hdel(&out, "ETag");
        return response(Body::Text(data), res.status(), None, &out);
    }
    if method == "HEAD" {
        cancel_body(&res);
        return response(Body::None, res.status(), None, &out);
    }
    response(res.body().map(Body::Stream).unwrap_or(Body::None), res.status(), None, &out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn paths() {
        assert!(api_ok("/api/status") && api_ok("/api/status/day") && !api_ok("/api/status/") && !api_ok("/api/status/report"));
        assert!(file_ok("/") && file_ok("/icons/mail.svg") && !file_ok("/icons/x.svg") && !file_ok(""));
        assert!(is_extra_path("/status") && is_extra_path("/status/x") && !is_extra_path("/statusx"));
        assert_eq!(manifest(Some(r#"{"icons":[{"src":"/a.png","sizes":"1"}],"name":"S"}"#.into())).as_deref(), Some(r#"{"icons":[{"src":"/status/a.png","sizes":"1"}],"name":"S","start_url":"/status/","scope":"/status/"}"#));
        assert_eq!(manifest(Some("[]".into())), None);
        assert_eq!(manifest(Some(r#"{"icons":"x"}"#.into())), None);
        assert_eq!(manifest(Some(r#"{"icons":[null]}"#.into())), None);
    }
}
