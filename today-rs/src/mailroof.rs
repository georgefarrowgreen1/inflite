//! today/src/mailroof.js: Mail under the roof. With Mail's switch on, /mail/ is the framework's page and Mail's module
//! files (scripts and stylesheets only) and its version are passed through from Mail's Worker. No cookie goes to Mail,
//! no header but Accept and If-None-Match.
use crate::api::SAFE;
use crate::body::response_up_to;
use crate::js::{any, as_response, call_fetch, cancel_body, fetch_global, header, headers, log_error, object, request as new_request, response, timeout_signal, Body, Env, Js};
use crate::json::{self, Value};
use crate::roof::{roof_on, roof_page};
use crate::text::{digits, js_len};
use crate::upstream::fetch_upstream;
use url::Url;
use wasm_bindgen::prelude::*;
use web_sys::{Request, Response};

/// `originOf(v)`: /^https?:\/\/[a-z0-9.-]+(:\d{1,5})?$/i, lower-cased
pub fn origin_of(v: Option<String>) -> Option<String> {
    let v = v?;
    let l = v.to_ascii_lowercase();
    let rest = l.strip_prefix("https://").or_else(|| l.strip_prefix("http://"))?;
    let (host, port) = match rest.find(':') {
        Some(i) => (&rest[..i], Some(&rest[i + 1..])),
        None => (rest, None),
    };
    let host_ok = !host.is_empty() && host.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'.' || b == b'-');
    let port_ok = port.is_none_or(|p| digits(p, 1, 5));
    (host_ok && port_ok && v.is_ascii()).then_some(l)
}

pub fn said(status: u16, words: &str, extra: &[(&str, &str)]) -> Js<Response> {
    let mut pairs = vec![("Content-Type", "text/plain; charset=utf-8")];
    pairs.extend(SAFE);
    pairs.extend_from_slice(extra);
    response(Body::Text(words.into()), status, None, &headers(&pairs))
}

/// `/^\/mail\/roof\/([\w-][\w.-]{0,79}\.(?:js|css))$/`: the file's name
fn file_name(p: &str) -> Option<&str> {
    let name = p.strip_prefix("/mail/roof/")?;
    let b = name.as_bytes();
    let word = |c: u8| c.is_ascii_alphanumeric() || c == b'_' || c == b'-';
    if b.is_empty() || !word(b[0]) {
        return None;
    }
    let stem = name.strip_suffix(".js").or_else(|| name.strip_suffix(".css"))?;
    // [\w.-]{0,79} between the first character and the extension
    let middle = &stem.as_bytes()[1.min(stem.len())..];
    if stem.is_empty() || middle.len() > 79 || !middle.iter().all(|&c| word(c) || c == b'.') {
        // (with backtracking, a name like "a.js.js" still matches with the middle "a.js": the check above takes the
        // stem without the last extension, the same split)
        return None;
    }
    Some(name)
}

/// One request to Mail's Worker for one of its files
async fn ask_mail(env: &Env, path: &str, request: &Request, method: &str) -> Js<Option<JsValue>> {
    let Some(mail) = origin_of(env.str("MAIL_ORIGIN")) else { return Ok(None) };
    let h = headers(&[]);
    let rh = request.headers();
    for k in ["Accept", "If-None-Match"] {
        if let Some(v) = header(&rh, k).filter(|v| !v.is_empty() && js_len(v) <= 512) {
            let _ = h.set(k, &v);
        }
    }
    let init = object(&[("method", &JsValue::from_str(method)), ("headers", &h), ("redirect", &JsValue::from_str("manual"))]);
    let signal = request.signal();
    if let Some(binding) = env.fetcher("MAIL") {
        return fetch_upstream(move |u, o| new_request(u, o).and_then(|r| call_fetch(&binding, &r)), format!("{mail}{path}"), init, Some(&signal), 12000.0).await.map(Some);
    }
    let via = origin_of(env.str("MAIL_VIA")).unwrap_or(mail);
    fetch_upstream(move |u, o| fetch_global(&JsValue::from_str(u), o), format!("{via}{path}"), init, Some(&signal), 12000.0).await.map(Some)
}

/// `/^\d{1,8}(?:\.\d{1,8}){0,2}$/`
fn build_ok(s: &str) -> bool {
    let parts: Vec<&str> = s.split('.').collect();
    parts.len() <= 3 && parts.iter().all(|p| digits(p, 1, 8))
}

/// `mailRoof(request, env)`: the answer for a path of Mail's under the roof, or None for mailPage to answer
pub async fn mail_roof(request: &Request, env: &Env, url: &Url) -> Js<Option<Response>> {
    let p = url.path();
    let method = request.method();
    let read = method == "GET" || method == "HEAD";
    let file = p.starts_with("/mail/roof/");
    let version = p == "/mail/version";
    if !file && !version && p != "/mail/" && p != "/mail/index.html" {
        return Ok(None);
    }
    if !roof_on(env, "mail") {
        return if file || version { said(404, "Not found.", &[]).map(Some) } else { Ok(None) };
    }
    if !read {
        return if file || version { said(405, "Mail’s files don’t do that.", &[("Allow", "GET, HEAD")]).map(Some) } else { Ok(None) };
    }
    if !file && !version {
        return roof_page(request, env).await.map(Some);
    }
    let name = if file { file_name(p) } else { None };
    if file && name.is_none() {
        return said(404, "Not found.", &[]).map(Some);
    }
    let path = match name {
        Some(n) => format!("/roof/{n}"),
        None => "/roof/version".to_string(),
    };
    let res = match ask_mail(env, &path, request, if file && method == "HEAD" { "HEAD" } else { "GET" }).await {
        Ok(r) => r,
        Err(_) => {
            log_error("mail roof upstream failed");
            return said(502, "Mail can’t be reached just now.", &[]).map(Some);
        }
    };
    let Some(res) = res.and_then(as_response) else {
        return said(503, "Mail isn’t ready here yet.", &[]).map(Some);
    };
    if res.status() == 404 {
        cancel_body(&res);
        return said(404, "Not found.", &[]).map(Some);
    }
    if version {
        // ({ build } and nothing else, read and written again here)
        let mut build = Value::Undefined;
        let json_type = header(&res.headers(), "Content-Type").is_some_and(|t| crate::text::starts_with_ci(&t, "application/json") && crate::text::boundary_after(&t, 16));
        if res.status() == 200 && json_type {
            let signal = any(&[&request.signal(), &timeout_signal(5000)]);
            if let Ok(Some(text)) = response_up_to(&res, 4096.0, Some(&signal)).await {
                if let Some(v) = json::parse(&text) {
                    build = v.prop("build").cloned().unwrap_or(Value::Undefined);
                }
            }
        }
        let ok = match &build {
            Value::Str(s) => build_ok(&String::from_utf8_lossy(s)) && std::str::from_utf8(s).is_ok(),
            Value::Num(n) => build_ok(&crate::json::num_to_string(*n)),
            _ => false,
        };
        if !ok {
            cancel_body(&res);
            return said(502, "Mail can’t be reached just now.", &[]).map(Some);
        }
        let mut o = json::Obj::new();
        o.set_str("build", build);
        let mut pairs = vec![("Content-Type", "application/json; charset=utf-8")];
        pairs.extend(SAFE);
        let body = if method == "HEAD" { Body::None } else { Body::Text(json::stringify(&Value::Obj(o))) };
        return response(body, 200, None, &headers(&pairs)).map(Some);
    }
    let css = name.is_some_and(|n| n.ends_with(".css"));
    let kind = header(&res.headers(), "Content-Type").unwrap_or_default();
    let h = headers(&[("Cache-Control", "no-cache"), ("X-Content-Type-Options", "nosniff")]);
    if let Some(etag) = header(&res.headers(), "ETag").filter(|e| !e.is_empty() && js_len(e) <= 200) {
        let _ = h.set("ETag", &etag);
    }
    if res.status() == 304 {
        cancel_body(&res);
        return response(Body::None, 304, None, &h).map(Some);
    }
    let type_ok = if css {
        crate::text::starts_with_ci(&kind, "text/css") && crate::text::boundary_after(&kind, 8)
    } else {
        (crate::text::starts_with_ci(&kind, "text/javascript") && crate::text::boundary_after(&kind, 15))
            || (crate::text::starts_with_ci(&kind, "application/javascript") && crate::text::boundary_after(&kind, 22))
    };
    if res.status() != 200 || !type_ok {
        cancel_body(&res);
        return said(502, "Mail can’t be reached just now.", &[]).map(Some);
    }
    let _ = h.set("Content-Type", if css { "text/css; charset=utf-8" } else { "text/javascript; charset=utf-8" });
    if method == "HEAD" {
        cancel_body(&res);
        return response(Body::None, 200, None, &h).map(Some);
    }
    response(res.body().map(Body::Stream).unwrap_or(Body::None), 200, None, &h).map(Some)
}
