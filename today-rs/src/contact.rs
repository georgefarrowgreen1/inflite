//! today/src/contact.js: the contact form, passed on to the account's address through the APPS binding.
use crate::body::response_up_to;
use crate::hub::{origin, search};
use crate::js::{any, call_fetch, cancel_body, header, headers, object, request as new_request, response, timeout_signal, type_error, Body, Env, Js};
use crate::json::{self, Value};
use crate::text::{lower_hex, trim};
use crate::upstream::fetch_upstream;
use url::Url;
use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;
use web_sys::{Request, Response};

fn words(status: u16) -> Option<&'static str> {
    Some(match status {
        400 => "Enter your name, a valid email address and a message of up to 4,000 characters.",
        403 => "Open Contact on InFlite to send a message.",
        405 => "Use the contact form to send a message.",
        413 => "This message is too long. Please shorten it and try again.",
        415 => "Send your message using the contact form.",
        429 => "You’ve sent several messages. Please try again later.",
        503 => "We couldn’t confirm delivery. You can email hello@inflite.ai.",
        _ => return None,
    })
}

/// `reply(status, ok)`: Response.json
fn reply(status: u16, ok: bool) -> Js<Response> {
    let body = if ok {
        "{\"ok\":true}".to_string()
    } else {
        words(status).map(json::error_body).unwrap_or_else(|| "{}".into())
    };
    let mut pairs = vec![("Cache-Control", "no-store"), ("X-Content-Type-Options", "nosniff")];
    if status == 405 {
        pairs.push(("Allow", "POST"));
    }
    pairs.push(("Content-Type", "application/json"));
    response(Body::Text(body), status, None, &headers(&pairs))
}

/// `/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/`
fn attempt_ok(a: &str) -> bool {
    let parts: Vec<&str> = a.split('-').collect();
    parts.len() == 5 && parts.iter().zip([8, 4, 4, 4, 12]).all(|(p, n)| p.len() == n && p.bytes().all(lower_hex))
}

/// `contact(request, env)`
pub async fn contact(request: &Request, env: &Env, url: &Url) -> Js<Response> {
    if request.method() != "POST" {
        return reply(405, false);
    }
    let rh = request.headers();
    let here = origin(url);
    let site = header(&rh, "Sec-Fetch-Site").filter(|s| !s.is_empty());
    if !["https://inflite.ai", "https://os.inflite.ai"].contains(&here.as_str()) || header(&rh, "Origin").as_deref() != Some(here.as_str()) || site.is_some_and(|s| s != "same-origin") {
        return reply(403, false);
    }
    if !search(url).is_empty() {
        return reply(400, false);
    }
    let media = header(&rh, "Content-Type").map(|t| trim(t.split(';').next().unwrap_or("")).to_lowercase());
    if media.as_deref() != Some("application/json") {
        return reply(415, false);
    }
    let attempt = header(&rh, "Idempotency-Key");
    if attempt.as_deref().is_some_and(|a| !attempt_ok(a)) {
        return reply(400, false);
    }
    let ip = header(&rh, "CF-Connecting-IP").filter(|v| !v.is_empty());
    let (Some(ip), true, true) = (ip, env.truthy("HUB_KEY"), env.truthy("APPS")) else {
        return reply(503, false);
    };
    let signal = any(&[&request.signal(), &timeout_signal(10000)]);
    let body = match crate::body::body_up_to(&rh, request.body(), 24.0 * 1024.0, Some(&signal), false).await {
        Ok(Some(b)) => b.text(),
        Ok(None) => return reply(413, false),
        Err(_) => return reply(400, false),
    };
    let sent: Js<Response> = async {
        let h = object(&[("Content-Type", &JsValue::from_str("application/json")), ("X-Hub-Key", &env.raw("HUB_KEY")), ("X-Hub-IP", &JsValue::from_str(&ip))]);
        if let Some(a) = attempt.as_deref().filter(|a| !a.is_empty()) {
            crate::js::set(&h, "Idempotency-Key", &JsValue::from_str(a));
        }
        let init = object(&[("method", &JsValue::from_str("POST")), ("headers", &h), ("body", &JsValue::from_str(&body)), ("redirect", &JsValue::from_str("manual"))]);
        let apps = env.raw("APPS");
        let signal = request.signal();
        let res = fetch_upstream(move |u, init| new_request(u, init).and_then(|r| call_fetch(&apps, &r)), "https://account.inflite.ai/api/inflite-contact".into(), init, Some(&signal), 10000.0).await?;
        let res: Response = res.dyn_into().map_err(|_| type_error("Cannot read properties of undefined (reading 'status')"))?;
        let status = res.status();
        if status == 201 && header(&res.headers(), "Content-Type").is_some_and(|t| t.starts_with("application/json")) {
            let signal = any(&[&request.signal(), &timeout_signal(3000)]);
            if let Some(text) = response_up_to(&res, 256.0, Some(&signal)).await?.filter(|t| !t.is_empty()) {
                let v = json::parse(&text).ok_or_else(|| JsValue::from(js_sys::SyntaxError::new("Unexpected token")))?;
                if matches!(v.prop("ok"), Some(Value::Bool(true))) {
                    return reply(201, true);
                }
            }
        } else {
            cancel_body(&res);
        }
        reply(if [400, 413, 415, 429].contains(&status) { status } else { 503 }, false)
    }
    .await;
    sent.or_else(|_| reply(503, false))
}

#[cfg(test)]
mod tests {
    #[test]
    fn attempts() {
        assert!(super::attempt_ok("01234567-89ab-cdef-0123-456789abcdef"));
        assert!(!super::attempt_ok("01234567-89AB-cdef-0123-456789abcdef"));
        assert!(!super::attempt_ok("01234567-89ab-cdef-0123"));
    }
}
