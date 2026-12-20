//! /version and shared/asset-build.js: which Today is deployed, read from the BUILD near the beginning of its app.js
//! (a 16 KiB range first, the whole file if the declaration is further in), kept in the isolate once found, per
//! deployment; a failed lookup is tried again on the next request.
use crate::api::json;
use crate::js::{any, as_response, call_fetch, cancel_body, controller, get, object, swallow, Env, Js, OnAbort, Timer};
use crate::json::{Obj, Value};
use crate::text::{is_js_space, is_word, js_len, Utf8Stream};
use crate::upstream::fetch_upstream;
use std::cell::RefCell;
use url::Url;
use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;
use wasm_bindgen_futures::JsFuture;
use web_sys::{AbortSignal, ReadableStreamDefaultReader, Request, Response};

const RELEASE_TIMEOUT: f64 = 5000.0;
const MAX_ASSET: f64 = 25.0 * 1024.0 * 1024.0;

thread_local! {
    /// (appBuild's `last`: the key it was found for, and the build)
    static LAST: RefCell<Option<(JsValue, String)>> = const { RefCell::new(None) };
}

/// `appBuild(env, request)` (assetBuild("/app.js"))
pub async fn app_build(env: &Env, request: &Request) -> Option<String> {
    asset_build("/app.js", &LAST, env, request).await
}

async fn asset_build(path: &str, last: &'static std::thread::LocalKey<RefCell<Option<(JsValue, String)>>>, env: &Env, request: &Request) -> Option<String> {
    // env.BUILD_ID || env.CF_VERSION_METADATA?.id || env.ASSETS
    let key = [env.raw("BUILD_ID"), get(&env.raw("CF_VERSION_METADATA"), "id")]
        .into_iter()
        .find(JsValue::is_truthy)
        .unwrap_or_else(|| env.raw("ASSETS"));
    if let Some(build) = last.with(|l| l.borrow().as_ref().filter(|(k, _)| *k == key).map(|(_, b)| b.clone())) {
        return Some(build);
    }
    let url = Url::parse(&request.url()).ok()?.join(path).ok()?.to_string();
    let deadline = controller();
    let d = deadline.clone();
    let _timer = Timer::new(RELEASE_TIMEOUT, move || d.abort());
    let signal = any(&[&request.signal(), &deadline.signal()]);
    let load = |range: bool| {
        let assets = env.raw("ASSETS");
        let headers = if range { object(&[("Range", &JsValue::from_str("bytes=0-16383"))]).into() } else { JsValue::UNDEFINED };
        let init = object(&[("headers", &headers)]);
        fetch_upstream(move |t, i| crate::js::request(t, i).and_then(|r| call_fetch(&assets, &r)), url.clone(), init, Some(&signal), RELEASE_TIMEOUT)
    };
    let found: Js<Option<String>> = async {
        let response = load(true).await?;
        let response = as_response(response).ok_or_else(|| crate::js::type_error("not a Response"))?;
        let mut build = read_build(&response, &signal).await?;
        if build.is_none() && (response.status() == 206 || response.status() == 416) {
            let response = as_response(load(false).await?).ok_or_else(|| crate::js::type_error("not a Response"))?;
            build = read_build(&response, &signal).await?;
        }
        Ok(build)
    }
    .await;
    let build = found.ok().flatten()?;
    last.with(|l| *l.borrow_mut() = Some((key, build.clone())));
    Some(build)
}

/// `/\bconst BUILD\s*=\s*"(\d{1,8}\.\d{1,8}(?:\.\d{1,8})?)"/.exec(text)?.[1]`
pub fn find_build(text: &str) -> Option<String> {
    let b = text.as_bytes();
    let mut from = 0;
    while let Some(i) = text[from..].find("const BUILD").map(|i| i + from) {
        from = i + 1;
        if i > 0 && is_word(b[i - 1]) {
            continue;
        }
        let mut j = i + "const BUILD".len();
        let skip = |j: &mut usize| {
            while let Some(c) = text[*j..].chars().next().filter(|&c| is_js_space(c)) {
                *j += c.len_utf8();
            }
        };
        skip(&mut j);
        if b.get(j) != Some(&b'=') {
            continue;
        }
        j += 1;
        skip(&mut j);
        if b.get(j) != Some(&b'"') {
            continue;
        }
        j += 1;
        let start = j;
        let run = |j: usize| b[j..].iter().take_while(|c| c.is_ascii_digit()).count();
        let n = run(j);
        if !(1..=8).contains(&n) || b.get(j + n) != Some(&b'.') {
            continue;
        }
        j += n + 1;
        let n = run(j);
        if !(1..=8).contains(&n) {
            continue;
        }
        j += n;
        if b.get(j) == Some(&b'.') {
            let n = run(j + 1);
            if (1..=8).contains(&n) && b.get(j + 1 + n) == Some(&b'"') {
                return Some(text[start..j + 1 + n].to_string());
            }
            continue;
        }
        if b.get(j) == Some(&b'"') {
            return Some(text[start..j].to_string());
        }
    }
    None
}

/// The last 128 UTF-16 code units of text (as `text.slice(-128)`, give or take a split surrogate pair, which
/// can't take part in a match)
fn tail(text: &str) -> String {
    if js_len(text) <= 128 {
        return text.to_string();
    }
    let mut units = 0;
    let mut at = text.len();
    for (i, c) in text.char_indices().rev() {
        if units + c.len_utf16() > 128 {
            break;
        }
        units += c.len_utf16();
        at = i;
    }
    text[at..].to_string()
}

async fn read_build(response: &Response, signal: &AbortSignal) -> Js<Option<String>> {
    let body = match response.body() {
        Some(b) if response.ok() => b,
        _ => {
            cancel_body(response);
            return Ok(None);
        }
    };
    let reader: ReadableStreamDefaultReader = body.get_reader().unchecked_into();
    let r = reader.clone();
    let listener = OnAbort::new(signal, move || swallow(&r.cancel()));
    let mut decoder = Utf8Stream::default();
    let mut kept = String::new();
    let mut bytes = 0f64;
    let result: Js<Option<String>> = async {
        loop {
            if signal.aborted() {
                swallow(&reader.cancel());
                return Ok(None);
            }
            let chunk = JsFuture::from(reader.read()).await?;
            if get(&chunk, "done").is_truthy() || signal.aborted() {
                return Ok(None);
            }
            let value: js_sys::Uint8Array = get(&chunk, "value").dyn_into().map_err(|_| crate::js::type_error("not bytes"))?;
            bytes += value.byte_length() as f64;
            if bytes > MAX_ASSET {
                swallow(&reader.cancel());
                return Ok(None);
            }
            let mut text = std::mem::take(&mut kept);
            decoder.push(&value.to_vec(), &mut text);
            if let Some(build) = find_build(&text) {
                swallow(&reader.cancel());
                return Ok(Some(build));
            }
            kept = tail(&text);
        }
    }
    .await;
    drop(listener);
    reader.release_lock();
    result
}

/// GET /version: `{ build, min: null }`
pub async fn version(env: &Env, request: &Request) -> Js<Response> {
    let build = app_build(env, request).await;
    let mut o = Obj::new();
    o.set_str("build", build.map(|b| Value::str(&b)).unwrap_or(Value::Null));
    o.set_str("min", Value::Null);
    json(&Value::Obj(o), 200)
}

#[cfg(test)]
mod tests {
    use super::find_build;
    #[test]
    fn builds() {
        assert_eq!(find_build(r#"x const BUILD = "4.38.2";"#).as_deref(), Some("4.38.2"));
        assert_eq!(find_build(r#"const BUILD="1.74""#).as_deref(), Some("1.74"));
        assert_eq!(find_build(r#"xconst BUILD = "1.2""#), None);
        assert_eq!(find_build(r#"const BUILD = "123456789.1""#), None);
        assert_eq!(find_build(r#"const BUILD = "1.2.3.4""#), None);
        assert_eq!(find_build(r#"const BUILD = "1.2" const BUILD = "3.4""#).as_deref(), Some("1.2"));
        assert_eq!(find_build(r#"const BUILD = "1.x" const BUILD = "3.4""#).as_deref(), Some("3.4"));
    }
}
