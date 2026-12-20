//! today/src/identity.js: the public identity pages stay on InFlite (/auth, /account, /settings/account). An
//! identity boundary, not a general proxy: unrelated cookies, bearer credentials and caller-supplied trusted headers
//! never cross it.
use crate::account::geo_of;
use crate::apps::app_fetch;
use crate::body::request_up_to;
use crate::browser_origin::same_origin_api;
use crate::hub::{origin, search};
use crate::js::{cancel_body, cf, has, hdel, header, headers, hset, object, response, type_error, Body, Env, Js};
use crate::json;
use crate::text::{all_in, starts_with_ci, trim};
use crate::upstream::fetch_upstream;
use url::Url;
use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;
use web_sys::{Headers, Request, Response};

const SAFE: [(&str, &str); 3] = [("Cache-Control", "private, no-store"), ("X-Content-Type-Options", "nosniff"), ("Referrer-Policy", "no-referrer")];
const MAX_BODY: f64 = 32.0 * 1024.0 * 1024.0;

/// `Response.json({ error }, { status, headers: SAFE })`
fn fail(status: u16, error: &str) -> Js<Response> {
    let mut pairs = SAFE.to_vec();
    pairs.push(("Content-Type", "application/json"));
    response(Body::Text(json::error_body(error)), status, None, &headers(&pairs))
}

/// `PREFIX.exec(path)?.[1]`: /^\/(settings\/account|auth|account)(?=\/|$)/
fn prefix(p: &str) -> Option<&'static str> {
    let r = p.strip_prefix('/')?;
    ["settings/account", "auth", "account"].into_iter().find(|n| r.strip_prefix(n).is_some_and(|t| t.is_empty() || t.starts_with('/')))
}

/// `isIdentityPath(path)`
pub fn is_identity_path(p: &str) -> bool {
    prefix(p).is_some()
}

fn word(b: u8) -> bool {
    b.is_ascii_alphanumeric() || b == b'_' || b == b'-'
}

/// `/^(?:(?:__Secure-|__Host-))?known-[a-f0-9]{8}=[a-f0-9]{32}\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{32}$/`
fn known_cookie(s: &str) -> bool {
    let s = s.strip_prefix("__Secure-").or_else(|| s.strip_prefix("__Host-")).unwrap_or(s);
    let Some(s) = s.strip_prefix("known-") else { return false };
    let hex = |t: &str, n: usize| t.len() == n && t.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b));
    let Some((name, value)) = s.split_once('=') else { return false };
    let parts: Vec<&str> = value.split('.').collect();
    hex(name, 8) && parts.len() == 3 && hex(parts[0], 32) && all_in(parts[1], 16, 16, word) && all_in(parts[2], 32, 32, word)
}

/// `identityCookies(request)`
pub fn identity_cookies(request: &Request) -> String {
    let c = header(&request.headers(), "Cookie").unwrap_or_default();
    c.split(';')
        .map(trim)
        .filter(|s| {
            let a = s.strip_prefix("__Secure-").unwrap_or(s);
            a.strip_prefix("account=").is_some_and(|v| all_in(v, 20, 100, word)) || *s == "ifl_rw=1" || known_cookie(s)
        })
        .take(24)
        .collect::<Vec<_>>()
        .join("; ")
}

/// `publicLocation(value, source)`: Err where `new URL` throws
fn public_location(value: Option<String>, source: &str) -> Js<Option<String>> {
    let Some(value) = value.filter(|v| !v.is_empty()) else { return Ok(None) };
    let u = Url::parse(source).and_then(|b| b.join(&value)).map_err(|_| type_error("Invalid URL"))?;
    let host = u.host_str().unwrap_or("");
    let creds = !u.username().is_empty() || u.password().is_some();
    let rest = format!("{}{}{}", u.path(), search(&u), u.fragment().filter(|f| !f.is_empty()).map(|f| format!("#{f}")).unwrap_or_default());
    if let Some(sub) = host.strip_suffix(".inflite.ai") {
        let path = match sub {
            "auth" => Some("/auth"),
            "account" => Some("/account"),
            "chat" => Some("/chats"),
            "weather" => Some("/weather"),
            "fitness" => Some("/fitness"),
            "finance" => Some("/markets"),
            "email" => Some("/mail"),
            _ => None,
        };
        if let Some(path) = path {
            if u.scheme() == "https" && u.port().is_none() && !creds {
                return Ok(Some(format!("https://inflite.ai{path}{rest}")));
            }
        }
    }
    if origin(&u) == "https://inflite.ai" && !creds {
        return Ok(Some(u.as_str().to_string()));
    }
    Ok(None)
}

/// `unavailablePage(request, role, status, embedded)`
fn unavailable_page(request: &Request, role: &str, status: u16, embedded: bool) -> Js<Response> {
    let title = if role == "account" { "Account is temporarily unavailable" } else { "Sign-in is temporarily unavailable" };
    let html = format!(
        r##"<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark">
    <title>{title} · InFlite</title><link rel="stylesheet" href="/identity-recovery.css"><main>
    <img src="/icon-180.png" width="48" height="48" alt="InFlite"><h1>{title}</h1><p>Try again to continue where you left off.</p>
    <button type="button" hidden>Try again</button><a href="/#settings" target="_top">Back to Settings</a></main><script src="/identity-recovery.js"></script></html>"##
    );
    let csp = format!("default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors {}; form-action 'none'", if embedded { "'self'" } else { "'none'" });
    let mut pairs = SAFE.to_vec();
    pairs.push(("Content-Type", "text/html; charset=utf-8"));
    pairs.push(("X-Frame-Options", if embedded { "SAMEORIGIN" } else { "DENY" }));
    pairs.push(("Content-Security-Policy", &csp));
    response(if request.method() == "HEAD" { Body::None } else { Body::Text(html) }, status, None, &headers(&pairs))
}

/// `/(?:^|;\s*)frame-ancestors 'none'(?=;|$)/`
fn frames_none(policy: &str) -> bool {
    const D: &str = "frame-ancestors 'none'";
    let mut from = 0;
    while let Some(i) = policy[from..].find(D) {
        let at = from + i;
        let before = policy[..at].trim_end_matches(crate::text::is_js_space);
        // (what lies between `before` and the directive is JS whitespace by construction)
        let starts = at == 0 || before.ends_with(';');
        let end = at + D.len();
        if starts && (end == policy.len() || policy.as_bytes()[end] == b';') {
            return true;
        }
        from = at + 1;
    }
    false
}

/// `identity(request, env)`
pub async fn identity(request: &Request, env: &Env, url: &Url) -> Js<Response> {
    let p = url.path();
    let Some(m) = prefix(p) else {
        return fail(404, "That identity page was not found.");
    };
    let settings = m == "settings/account";
    let role = if settings { "account" } else { m };
    let base = format!("/{m}");
    let path = match &p[base.len()..] {
        "" => "/",
        rest => rest,
    };
    let q = search(url);
    if origin(url) != "https://inflite.ai" {
        return fail(404, "Open identity on InFlite.");
    }
    if p == base {
        let location = format!("{base}/{q}");
        let mut pairs = SAFE.to_vec();
        pairs.push(("Location", &location));
        return response(Body::None, 308, None, &headers(&pairs));
    }
    let lower = path.to_ascii_lowercase();
    if lower.contains("%2f") || lower.contains("%5c") || lower.contains("%00") || path.contains('\\') || q.len() > 8192 {
        return fail(400, "That identity request is invalid.");
    }
    let method = request.method();
    let api = path.starts_with("/api/");
    let read = method == "GET" || method == "HEAD";
    if settings && (api || !read) {
        return fail(404, "Use the account API for account actions.");
    }
    if (!read && !api) || (api && !path.starts_with("/api/account/")) {
        return fail(404, "That identity action was not found.");
    }
    if api && !same_origin_api(request, &origin(url)) {
        return fail(403, "That request didn’t come from InFlite.");
    }
    let page = read && (path == "/" || path == "/index.html");
    let embedded = settings && read && path == "/" && q == "?embed=1";
    let unavailable = |status: u16| if page { unavailable_page(request, role, status, embedded) } else { fail(status, "Sign-in could not be reached. Please try again.") };
    if !env.truthy("HUB_KEY") && page {
        return unavailable(503);
    }
    if !env.truthy("HUB_KEY") {
        return fail(503, "Sign-in is temporarily unavailable. Please try again.");
    }
    let h = headers(&[("X-Hub-Key", &env.template("HUB_KEY")), ("X-Inflite-Identity", role)]);
    let cookies = identity_cookies(request);
    if !cookies.is_empty() {
        hset(&h, "Cookie", &cookies)?;
    }
    let rh = request.headers();
    if let Some(owner) = header(&rh, "X-Inflite-Owner").filter(|_| api) {
        if !all_in(&owner, 1, 128, word) {
            return fail(401, "Your account changed. Reopen this action.");
        }
        hset(&h, "X-Inflite-Owner", &owner)?;
    }
    let pass = |names: &[&str], h: &Headers| -> Js<()> {
        for name in names {
            if let Some(v) = header(&rh, name).filter(|v| !v.is_empty()) {
                hset(h, name, &v)?;
            }
        }
        Ok(())
    };
    pass(&["Accept", "Content-Type", "User-Agent", "X-Home-Screen", "Range"], &h)?;
    if read && !api && !page {
        pass(&["If-None-Match", "If-Modified-Since", "If-Range"], &h)?;
    }
    pass(&["Origin"], &h)?;
    if let Some(ip) = header(&rh, "CF-Connecting-IP").filter(|v| !v.is_empty()) {
        hset(&h, "X-Hub-IP", &ip)?;
        hset(&h, "X-Hub-Geo", &geo_of(&cf(request)))?;
    }
    let mut body = JsValue::UNDEFINED;
    if !read {
        match request_up_to(request, MAX_BODY, true).await {
            Err(_) => return fail(if request.signal().aborted() { 499 } else { 400 }, "That request could not be read."),
            Ok(None) => return fail(413, "That identity request is too large."),
            Ok(Some(b)) => body = b.raw().into(),
        }
    }
    let answered: Js<Response> = async {
        let upstream = format!("https://{role}.inflite.ai{path}{q}");
        let init = object(&[("method", &JsValue::from_str(&method)), ("headers", &h), ("body", &body), ("redirect", &JsValue::from_str("manual"))]);
        let e = env.clone();
        let signal = request.signal();
        let res = fetch_upstream(move |u, init| app_fetch(&e, u, init), upstream.clone(), init, Some(&signal), 30000.0).await?;
        let res: Response = res.dyn_into().map_err(|_| type_error("Cannot read properties of undefined"))?;
        let status = res.status();
        if page && status >= 500 {
            cancel_body(&res);
            return unavailable(status);
        }
        let out = Headers::new_with_headers(&res.headers())?;
        for name in ["Access-Control-Allow-Origin", "Access-Control-Allow-Credentials", "Access-Control-Allow-Headers", "Access-Control-Allow-Methods", "Service-Worker-Allowed"] {
            hdel(&out, name);
        }
        let redirect = [301, 302, 303, 307, 308].contains(&status);
        let document = header(&out, "Content-Type").is_some_and(|t| starts_with_ci(&t, "text/html") && (t.len() == 9 || t.as_bytes()[9] == b';'));
        if api || page || document || redirect || has(&out, "Set-Cookie") {
            hset(&out, "Cache-Control", "private, no-store")?;
            for name in ["CDN-Cache-Control", "Cloudflare-CDN-Cache-Control", "Surrogate-Control"] {
                hdel(&out, name);
            }
        }
        if redirect {
            cancel_body(&res);
            let Some(location) = public_location(header(&out, "Location"), &upstream)? else {
                return fail(502, "That identity destination is unavailable.");
            };
            hset(&out, "Location", &location)?;
            return response(Body::None, status, None, &out);
        }
        if embedded && res.ok() && document {
            let policy = header(&out, "Content-Security-Policy").unwrap_or_default();
            if frames_none(&policy) {
                hset(&out, "Content-Security-Policy", &policy.replacen("frame-ancestors 'none'", "frame-ancestors 'self'", 1))?;
                hset(&out, "X-Frame-Options", "SAMEORIGIN")?;
            }
        }
        if method == "HEAD" {
            cancel_body(&res);
            return response(Body::None, status, None, &out);
        }
        response(res.body().map(Body::Stream).unwrap_or(Body::None), status, None, &out)
    }
    .await;
    match answered {
        Ok(r) => Ok(r),
        Err(_) => unavailable(if request.signal().aborted() { 499 } else { 502 }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn policies() {
        assert!(frames_none("default-src 'self'; frame-ancestors 'none'"));
        assert!(frames_none("frame-ancestors 'none'; x"));
        assert!(!frames_none("frame-ancestors 'none' 'self'"));
        assert!(!frames_none("xframe-ancestors 'none'"));
        // (no space after the semicolon: once a slice that panicked)
        assert!(frames_none(";frame-ancestors 'none'"));
        assert!(frames_none("a;\u{a0}\tframe-ancestors 'none';"));
        assert!(!frames_none("  frame-ancestors 'none'"));
        assert!(frames_none("é frame-ancestors 'none'x; frame-ancestors 'none'"));
        assert!(known_cookie(&format!("known-{}={}.{}.{}", "a".repeat(8), "b".repeat(32), "C".repeat(16), "_".repeat(32))));
        assert!(prefix("/settings/account/x") == Some("settings/account"));
        assert!(prefix("/accounts").is_none());
    }
}
