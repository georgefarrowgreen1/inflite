//! today/src/files.js: InFlite Files' bounded binary API alongside Today's small JSON API. Storage and authorization
//! stay at the account service; uploads and downloads are streamed through, never held here.
use crate::account::{forward_headers, geo_of, today_origin};
use crate::apps::app_fetch;
use crate::body::{request_up_to, response_up_to};
use crate::browser_origin::same_origin_api;
use crate::hub::origin;
use crate::js::{any, cancel_body, cancel_stream, cf, controller, get, header, headers, hset, js_string, object, response, Body, Env, Js, Timer};
use crate::json;
use crate::text::{all_in, digits, has_control, js_len, trim};
use crate::upstream::fetch_upstream;
use futures_util::StreamExt;
use std::cell::Cell;
use std::rc::Rc;
use url::Url;
use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;
use web_sys::{ReadableStream, Request, Response};

const MAX_FILE: f64 = 25.0 * 1024.0 * 1024.0;
const MAX_JSON: f64 = 4096.0;
const MAX_REPLY: f64 = 128.0 * 1024.0;
const ROUTES: [&str; 29] = [
    "GET upload-parts", "PUT upload-parts", "POST upload-parts", "GET list", "GET item", "GET limits", "POST search", "POST folders", "POST uploads",
    "POST move", "POST trash", "POST restore", "POST copy", "POST favourite", "PATCH item", "DELETE item", "GET content", "PUT content",
    "GET history", "POST replacements", "DELETE replacements", "PUT replacement-content", "POST restore-version", "GET open-tabs",
    "PUT open-tabs", "GET continuity", "PUT continuity", "GET preferences", "PUT preferences",
];
const QUERY: [&str; 11] = ["id", "parentId", "view", "sort", "kind", "cursor", "version", "download", "versionId", "uploadId", "part"];
const SAFE: [(&str, &str); 5] = [
    ("Cache-Control", "private, no-store"),
    ("Content-Security-Policy", "sandbox; default-src 'none'; frame-ancestors 'none'"),
    ("X-Content-Type-Options", "nosniff"),
    ("Cross-Origin-Resource-Policy", "same-origin"),
    ("Referrer-Policy", "no-referrer"),
];
const UNREACHABLE: &str = "Files couldn’t reach your account. Try again.";
const UNEXPECTED: &str = "Files received an unexpected answer. Try again.";
const CANCELLED: &str = "Upload cancelled.";

fn json_answer(body: Body, status: u16) -> Js<Response> {
    let mut pairs = SAFE.to_vec();
    pairs.push(("Content-Type", "application/json; charset=utf-8"));
    response(body, status, None, &headers(&pairs))
}

fn fail(status: u16, error: &str) -> Js<Response> {
    json_answer(Body::Text(json::error_body(error)), status)
}

/// `isFilesAPI(pathname)`
pub fn is_files_api(p: &str) -> bool {
    p == "/api/files" || p.starts_with("/api/files/")
}

/// `type?.split(";")[0].trim()`
fn media_type(v: Option<String>) -> Option<String> {
    v.map(|t| trim(t.split(';').next().unwrap_or("")).to_string())
}

/// `/^bytes=(?:\d{1,12}-\d{0,12}|-\d{1,12})$/`
fn range_ok(r: &str) -> bool {
    let Some(r) = r.strip_prefix("bytes=") else { return false };
    match r.split_once('-') {
        Some(("", b)) => digits(b, 1, 12),
        Some((a, b)) => digits(a, 1, 12) && digits(b, 0, 12),
        None => false,
    }
}

/// the body passed on, counted as it goes (a TransformStream's): past the limit, the stream errors
fn counted(body: ReadableStream, limit: f64, overflow: Rc<Cell<bool>>) -> ReadableStream {
    let input = match wasm_streams::ReadableStream::from_raw(body).try_into_stream() {
        Ok(s) => s,
        Err((e, _)) => return wasm_streams::ReadableStream::from_stream(futures_util::stream::once(async move { Err::<JsValue, JsValue>(e.into()) })).into_raw(),
    };
    // (past the limit the source is dropped, which cancels it, as pipeThrough does when its transform errors)
    let out = futures_util::stream::unfold((Some(input), 0f64), move |(input, count)| {
        let overflow = overflow.clone();
        async move {
            let mut input = input?;
            let chunk = match input.next().await? {
                Ok(c) => c,
                Err(e) => return Some((Err(e), (None, count))),
            };
            let count = count + get(&chunk, "byteLength").as_f64().unwrap_or(f64::NAN);
            if count > limit {
                overflow.set(true);
                drop(input);
                return Some((Err(js_sys::Error::new("File upload is too large").into()), (None, count)));
            }
            Some((Ok(chunk), (Some(input), count)))
        }
    });
    wasm_streams::ReadableStream::from_stream(out).into_raw()
}

/// `filesAPI(request, env)`
pub async fn files_api(request: &Request, env: &Env, url: &Url) -> Js<Response> {
    let action = url.path().get("/api/files/".len()..).unwrap_or("").to_string();
    let head = request.method() == "HEAD";
    let method = if head { "GET".to_string() } else { request.method() };
    let read = method == "GET";
    if request.signal().aborted() {
        return fail(499, CANCELLED);
    }
    if !ROUTES.contains(&format!("{method} {action}").as_str()) {
        return fail(404, "That Files action was not found.");
    }
    let rh = request.headers();
    if !same_origin_api(request, &origin(url)) || (!read && header(&rh, "X-Inflite").as_deref() != Some("1")) {
        return fail(403, "That request didn’t come from InFlite.");
    }
    let expected_owner = header(&rh, "X-Inflite-Files-Owner");
    let native_download = read && action == "content";
    let owner_ok = |o: &str| all_in(o, 1, 80, |b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-');
    if !(native_download && expected_owner.is_none()) && !owner_ok(expected_owner.as_deref().unwrap_or("")) {
        return fail(401, "Your account changed. Refresh InFlite before continuing.");
    }
    let mut query: Vec<(String, String)> = Vec::new();
    for (key, value) in url.query_pairs() {
        if !QUERY.contains(&key.as_ref()) || query.iter().any(|(k, _)| *k == key) || js_len(&value) > 160 || has_control(&value) {
            return fail(400, "That file request is invalid.");
        }
        query.push((key.into_owned(), value.into_owned()));
    }
    let binary = method == "PUT" && ["content", "replacement-content", "upload-parts"].contains(&action.as_str());
    let h = forward_headers(request, &today_origin(env, request), false, "application/json");
    if let Some(o) = &expected_owner {
        hset(&h, "X-Inflite-Files-Owner", o)?;
    }
    if let Some(ip) = header(&rh, "CF-Connecting-IP").filter(|v| !v.is_empty()) {
        if env.truthy("HUB_KEY") {
            hset(&h, "X-Hub-Key", &env.template("HUB_KEY"))?;
            hset(&h, "X-Hub-IP", &ip)?;
            hset(&h, "X-Hub-Geo", &geo_of(&cf(request)))?;
        }
    }
    let size_error = if action == "upload-parts" { "Each upload part must be 1 MB or smaller." } else { "Choose a file no larger than 25 MB." };
    let overflow = Rc::new(Cell::new(false));
    let mut body = JsValue::UNDEFINED;
    let mut streamed = false;
    if !read {
        if binary {
            let limit = if action == "upload-parts" { 1024.0 * 1024.0 } else { MAX_FILE };
            let length = header(&rh, "Content-Length");
            if let Some(l) = &length {
                if !digits(l, 1, 10) || l.parse::<f64>().unwrap_or(f64::INFINITY) > limit {
                    if let Some(b) = request.body() {
                        cancel_stream(&b);
                    }
                    return fail(413, size_error);
                }
            }
            hset(&h, "Content-Type", "application/octet-stream")?;
            if let Some(l) = &length {
                hset(&h, "Content-Length", l)?;
            }
            if let Some(b) = request.body() {
                body = counted(b, limit, overflow.clone()).into();
                streamed = true;
            }
        } else {
            if media_type(header(&rh, "Content-Type")).as_deref() != Some("application/json") && method != "DELETE" {
                return fail(415, "Files needs a JSON request.");
            }
            let text = match request_up_to(request, MAX_JSON, false).await {
                Ok(t) => t,
                Err(_) => {
                    let gone = request.signal().aborted();
                    return fail(if gone { 499 } else { 400 }, if gone { CANCELLED } else { "That file request couldn’t be read." });
                }
            };
            let Some(text) = text else {
                return fail(413, "That file request is too large.");
            };
            hset(&h, "Content-Type", "application/json")?;
            let text = text.text();
            body = JsValue::from_str(if text.is_empty() { "{}" } else { &text });
        }
    }
    if read && action == "content" {
        if let Some(range) = header(&rh, "Range") {
            if !range_ok(&range) {
                return fail(416, "That file range is unavailable.");
            }
            hset(&h, "Range", &range)?;
        }
    }
    let answered: Js<Response> = async {
        let suffix = if query.is_empty() { String::new() } else { format!("?{}", crate::api::query_string(query.iter().map(|(k, v)| (k.as_str(), v.as_str())))) };
        let target = format!("{}/api/account/today/files/{action}{suffix}", js_string(&env.raw("ACCOUNT_ORIGIN")));
        let init = object(&[("method", &JsValue::from_str(&method)), ("headers", &h), ("body", &body), ("redirect", &JsValue::from_str("manual"))]);
        if streamed {
            crate::js::set(&init, "duplex", &JsValue::from_str("half"));
        }
        let e = env.clone();
        let signal = request.signal();
        let timeout = if binary || action == "upload-parts" || action == "copy" { 120e3 } else { 20e3 };
        let res = fetch_upstream(move |u, init| app_fetch(&e, u, init), target, init, Some(&signal), timeout).await?;
        let res: Response = res.dyn_into().map_err(|_| crate::js::type_error("Cannot read properties of undefined"))?;
        if overflow.get() {
            cancel_body(&res);
            return fail(413, size_error);
        }
        let status = res.status();
        if (300..400).contains(&status) {
            cancel_body(&res);
            return fail(502, UNREACHABLE);
        }
        let t = media_type(header(&res.headers(), "Content-Type"));
        if read && action == "content" && res.ok() {
            if t.as_deref() != Some("application/octet-stream") {
                cancel_body(&res);
                return fail(502, "That file couldn’t be downloaded.");
            }
            let output = headers(&SAFE);
            for name in ["Content-Type", "Content-Length", "Content-Range", "Accept-Ranges", "Content-Disposition"] {
                if let Some(v) = header(&res.headers(), name).filter(|v| !v.is_empty()) {
                    hset(&output, name, &v)?;
                }
            }
            if head {
                cancel_body(&res);
                return response(Body::None, status, None, &output);
            }
            return response(res.body().map(Body::Stream).unwrap_or(Body::None), status, None, &output);
        }
        if t.as_deref() != Some("application/json") {
            cancel_body(&res);
            return fail(502, UNREACHABLE);
        }
        let deadline = controller();
        let d = deadline.clone();
        let _timer = Timer::new(20e3, move || d.abort_with_reason(&js_sys::Error::new("Files answer timed out")));
        let signal = any(&[&request.signal(), &deadline.signal()]);
        let text = response_up_to(&res, MAX_REPLY, Some(&signal)).await?;
        drop(_timer);
        let Some(text) = text else {
            return fail(502, UNEXPECTED);
        };
        if !matches!(json::parse(&text), Some(json::Value::Obj(_))) {
            return fail(502, UNEXPECTED);
        }
        json_answer(if head { Body::None } else { Body::Text(text) }, status)
    }
    .await;
    match answered {
        Ok(r) => Ok(r),
        Err(_) => {
            let over = overflow.get();
            let gone = request.signal().aborted();
            fail(if over { 413 } else if gone { 499 } else { 502 }, if over { size_error } else if gone { CANCELLED } else { UNREACHABLE })
        }
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn ranges() {
        assert!(super::range_ok("bytes=0-"));
        assert!(super::range_ok("bytes=0-10"));
        assert!(super::range_ok("bytes=-10"));
        assert!(!super::range_ok("bytes=-"));
        assert!(!super::range_ok("bytes=1-2-3"));
        assert!(!super::range_ok("bytes=1,2"));
    }
}
