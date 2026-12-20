//! today/src/account.js: requests to the account (account.inflite.ai) on the browser's behalf, carrying only the
//! account's cookie (and the ifl_rw mark) and a few of the browser's headers.
use crate::apps::app_fetch;
use crate::js::{as_response, cf, get, header, headers, hset, object, Env};
use crate::json::{stringify, Obj, Value};
use crate::text::{base64url, is_js_space, token_char};
use crate::upstream::fetch_upstream;
use url::Url;
use wasm_bindgen::prelude::*;
use web_sys::{Headers, Request, Response};

/// The cookie pairs COOKIE_RE takes, in order:
/// `/(?:^|;\s*)((?:__Secure-)?account=[A-Za-z0-9_-]{20,100}|ifl_rw=1)(?=;|$)/g`
pub fn cookie_matches(cookie: &str) -> Vec<&str> {
    let b = cookie.as_bytes();
    let mut found = Vec::new();
    // the group at `at`: its end, if it matches there
    let group = |at: usize| -> Option<usize> {
        let rest = &cookie[at..];
        let ends = |end: usize| end == b.len() || b[end] == b';';
        for prefix in ["__Secure-account=", "account="] {
            if rest.starts_with(prefix) {
                let start = at + prefix.len();
                let run = b[start..].iter().take_while(|&&c| token_char(c)).count();
                if (20..=100).contains(&run) && ends(start + run) {
                    return Some(start + run);
                }
            }
        }
        if rest.starts_with("ifl_rw=1") && ends(at + 8) {
            return Some(at + 8);
        }
        None
    };
    let mut p = 0;
    while p <= b.len() {
        let mut hit = None;
        if p == 0 {
            hit = group(0).map(|e| (0, e));
        }
        if hit.is_none() && p < b.len() && b[p] == b';' {
            let mut q = p + 1;
            while let Some(c) = cookie[q..].chars().next().filter(|&c| is_js_space(c)) {
                q += c.len_utf8();
            }
            hit = group(q).map(|e| (q, e));
        }
        match hit {
            Some((s, e)) => {
                found.push(&cookie[s..e]);
                p = e;
            }
            None => {
                p += cookie[p..].chars().next().map_or(1, char::len_utf8);
            }
        }
    }
    found
}

/// `accountCookie(request)`: the account's cookie (and the mark), or None when there's only the mark
pub fn account_cookie(request: &Request) -> Option<String> {
    let cookie = header(&request.headers(), "Cookie").unwrap_or_default();
    let found = cookie_matches(&cookie);
    found.iter().any(|c| *c != "ifl_rw=1").then(|| found.join("; "))
}

/// `forwardHeaders(request, origin, { body, accept })`
pub fn forward_headers(request: &Request, origin: &str, body: bool, accept: &str) -> Headers {
    let h = headers(&[("Accept", accept), ("Origin", origin)]);
    if let Some(c) = account_cookie(request) {
        let _ = hset(&h, "Cookie", &c);
    }
    let rh = request.headers();
    for k in ["User-Agent", "X-Home-Screen", "CF-Connecting-IP"] {
        if let Some(v) = header(&rh, k).filter(|v| !v.is_empty()) {
            let _ = hset(&h, k, &v);
        }
    }
    if body {
        let _ = hset(&h, "Content-Type", "application/json");
    }
    h
}

/// `todayOrigin(env, request)`
pub fn today_origin(env: &Env, request: &Request) -> String {
    if env.truthy("TODAY_AS") {
        if let Ok(u) = Url::parse(&env.template("TODAY_AS")) {
            return u.origin().ascii_serialization();
        }
    }
    Url::parse(&request.url()).map(|u| u.origin().ascii_serialization()).unwrap_or_else(|_| "null".into())
}

/// The hub's key and what it knows of the browser, where this Worker has the key and Cloudflare gave an address
/// (`if (env.HUB_KEY && ip) { … }`, as account.js, system.js, files.js and workspaces.js write it).
pub fn hub_proof(env: &Env, request: &Request, h: &Headers) {
    let ip = header(&request.headers(), "CF-Connecting-IP").filter(|v| !v.is_empty());
    if let (true, Some(ip)) = (env.truthy("HUB_KEY"), ip) {
        let _ = hset(h, "X-Hub-Key", &env.template("HUB_KEY"));
        let _ = hset(h, "X-Hub-IP", &ip);
        let _ = hset(h, "X-Hub-Geo", &geo_of(&cf(request)));
    }
}

const GEO: [&str; 6] = ["country", "region", "city", "latitude", "longitude", "timezone"];

/// `geoOf(cf)`: Cloudflare's few words on where the browser is, base64url JSON
pub fn geo_of(cf: &JsValue) -> String {
    let mut g = Obj::new();
    for k in GEO {
        let v = get(cf, k);
        if let Some(s) = v.as_string() {
            g.set_str(k, Value::str(&s));
        } else if let Some(n) = v.as_f64() {
            g.set_str(k, Value::Num(n));
        }
    }
    base64url(stringify(&Value::Obj(g)).as_bytes())
}

pub struct Ask<'a> {
    pub method: &'a str,
    pub path: &'a str,
    pub query: Option<String>,
    pub body: Option<String>,
    pub timeout: f64,
    pub accept: &'a str,
    pub headers: Vec<(String, String)>,
}

impl<'a> Ask<'a> {
    pub fn get(path: &'a str, timeout: f64) -> Ask<'a> {
        Ask { method: "GET", path, query: None, body: None, timeout, accept: "application/json", headers: Vec::new() }
    }
}

/// `ask(env, request, options)`: the account's answer, or None when it can't be reached or doesn't answer in time
pub async fn ask(env: &Env, request: &Request, o: Ask<'_>) -> Option<Response> {
    let origin = today_origin(env, request);
    let q = o.query.filter(|q| !q.is_empty()).map(|q| format!("?{q}")).unwrap_or_default();
    let h = forward_headers(request, &origin, o.body.is_some(), o.accept);
    hub_proof(env, request, &h);
    for (k, v) in &o.headers {
        let _ = hset(&h, k, v);
    }
    let url = format!("{}/api/account/{}{}", env.template("ACCOUNT_ORIGIN"), o.path, q);
    let body = o.body.map(JsValue::from).unwrap_or(JsValue::UNDEFINED);
    let init = object(&[
        ("method", &JsValue::from_str(o.method)),
        ("headers", &h),
        ("body", &body),
        ("redirect", &JsValue::from_str("manual")),
    ]);
    let e = env.clone();
    let signal = request.signal();
    match fetch_upstream(move |u, i| app_fetch(&e, u, i), url, init, Some(&signal), o.timeout).await {
        Ok(v) => as_response(v),
        Err(_) => None,
    }
}

/// The account's Set-Cookie headers, each one
pub fn set_cookies(res: &Response) -> Vec<String> {
    crate::js::set_cookies(&res.headers())
}

#[cfg(test)]
mod tests {
    use super::cookie_matches;
    #[test]
    fn cookies() {
        let a = "a".repeat(24);
        assert_eq!(cookie_matches(&format!("account={a}; extra=hidden")), vec![format!("account={a}")]);
        assert_eq!(cookie_matches(&format!("__Secure-account={a}; other=private; ifl_rw=1")), vec![format!("__Secure-account={a}"), "ifl_rw=1".into()]);
        assert_eq!(cookie_matches("ifl_rw=1"), vec!["ifl_rw=1"]);
        assert!(cookie_matches(&format!("xaccount={a}")).is_empty());
        assert!(cookie_matches(&format!("account={}", "a".repeat(101))).is_empty());
        assert_eq!(cookie_matches(&format!(";account={a}")), vec![format!("account={a}")]);
        assert!(cookie_matches(&format!("account={a} ;")).is_empty());
    }
}
