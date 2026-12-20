//! today/src/hub.js: InFlite's hub. Chats, Weather, Fitness and Markets as pages of inflite.ai, each fetched from the
//! app's own address, spoken for with that app's Origin once the checks are made, and given back with the hub's
//! headers and marker. Pages are streamed through lol_html (the engine under Workers' HTMLRewriter), never buffered.
use crate::account::{account_cookie, geo_of};
use crate::api::{json, refuse, SAFE};
use crate::apps::app_fetch;
use crate::body::request_up_to;
use crate::browser_origin::same_origin_api;
use crate::js::{cancel_body, cf, date_now, get, has, hdel, header, headers, hset, js_string, object, response, set_cookies, type_error, Body, Ctx, Env, Js};
use crate::json::{Obj, Value};
use crate::roof::{apps_on, files_of, mod_of, retire_worker, roof_on, roof_page};
use crate::text::{boundary_after, decode_uri_component, is_js_space, starts_with_ci};
use crate::upstream::fetch_upstream;
use futures_util::StreamExt;
use js_sys::{Array, Promise, Uint8Array};
use std::cell::{Cell, RefCell};
use std::collections::HashMap;
use std::rc::Rc;
use url::Url;
use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;
use wasm_bindgen_futures::{future_to_promise, JsFuture};
use web_sys::{Headers, Request, Response};

/// each hub path to the app that serves it, and where its files are there
const PAGES: [(&str, &str, Option<&str>); 4] = [("/chats/", "CHAT", Some("/_hub/")), ("/weather/", "WEATHER", None), ("/fitness/", "FITNESS", None), ("/markets/", "MARKETS", None)];
const APIS: [(&str, &str); 4] = [("/api/pigeon/", "CHAT"), ("/api/weather/", "WEATHER"), ("/api/fitness/", "FITNESS"), ("/api/markets/", "MARKETS")];
const APPS: [&str; 4] = ["CHAT", "WEATHER", "FITNESS", "MARKETS"];
const METHODS: [&str; 6] = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"];
const PASS: [&str; 8] = ["Content-Type", "Accept", "If-None-Match", "If-Modified-Since", "Range", "User-Agent", "X-Home-Screen", "X-Inflite-Route-Owner"];
const ROOF_APPS: [&str; 4] = ["weather", "markets", "fitness", "chats"];

const NOT_READY: &str = "InFlite isn’t ready here yet.";
const NOT_HUB: &str = "That request didn’t come from InFlite.";
const METHOD: &str = "InFlite doesn’t do that here.";
const BIG: &str = "That’s too much to send.";
const DOWN: &str = "Couldn’t reach that app. Try again in a moment.";
const GONE: &str = "Not found.";

/// the most each app's API is sent at once
fn cap(app: &str) -> f64 {
    match app {
        "CHAT" => (9u32 << 20) as f64,
        "FITNESS" => ((25u32 << 20) + (128 << 10)) as f64,
        _ => (64u32 << 10) as f64,
    }
}

/// `NEVER`: the apps' server-to-server routes
fn never(p: &str) -> bool {
    ["/api/pigeon/notify-tick", "/api/weather/tick", "/api/fitness/garmin-tick", "/api/fitness/strava/hook", "/api/markets/tick"]
        .iter()
        .any(|r| p.starts_with(r) && boundary_after(p, r.len()))
}

/// `/^\/(chats|weather|fitness|markets)(\/|$)/` (PAGE_RE, with the roof's own order of names alike)
fn page_of(p: &str, names: &[&'static str]) -> Option<&'static str> {
    let r = p.strip_prefix('/')?;
    names.iter().copied().find(|n| r.strip_prefix(n).is_some_and(|t| t.is_empty() || t.starts_with('/')))
}

fn api_path(p: &str) -> bool {
    APIS.iter().any(|(k, _)| p.starts_with(k))
}

/// `isHubPath(p)`
pub fn is_hub_path(p: &str) -> bool {
    page_of(p, &["chats", "weather", "fitness", "markets"]).is_some() || api_path(p) || p == "/api/hub"
}

/// `url.search` ("" for no query and for a bare ?)
pub fn search(url: &Url) -> String {
    match url.query() {
        Some(q) if !q.is_empty() => format!("?{q}"),
        _ => String::new(),
    }
}

/// `url.hash`
fn hash(url: &Url) -> String {
    match url.fragment() {
        Some(f) if !f.is_empty() => format!("#{f}"),
        _ => String::new(),
    }
}

pub fn origin(url: &Url) -> String {
    url.origin().ascii_serialization()
}

/// `new URL(String(v)).origin`
fn origin_of_value(v: &JsValue) -> Js<String> {
    Url::parse(&js_string(v)).map(|u| origin(&u)).map_err(|_| type_error("Invalid URL"))
}

// ---- whether the whole chain works (keyed, and the apps' hosts take the key) ----
const KEEP_OK: f64 = 300e3;
const KEEP_NO: f64 = 60e3;
const PROBE_WAIT: f64 = 5000.0;

struct Found {
    ok: bool,
    refused: bool,
    until: f64,
    key: JsValue,
    origin: JsValue,
    to: Option<String>,
}

thread_local! {
    static PROBED: RefCell<Option<Found>> = const { RefCell::new(None) };
    static PROBING: RefCell<HashMap<String, (u64, Promise)>> = RefCell::new(HashMap::new());
    static SERIAL: Cell<u64> = const { Cell::new(0) };
}

/// `forgetProbe()` (for tests)
#[cfg(feature = "test-hooks")]
pub fn forget_probe() {
    PROBED.with(|p| *p.borrow_mut() = None);
    PROBING.with(|p| p.borrow_mut().clear());
}

fn keyed(env: &Env) -> bool {
    env.truthy("HUB_KEY") && APPS.iter().all(|a| env.truthy(&format!("{a}_ORIGIN")))
}

/// `probeTo(env)`: Chat's /_hub/version
fn probe_to(env: &Env) -> Option<String> {
    let via = env.raw("CHAT_VIA");
    let v = if via.is_truthy() { via } else { env.raw("CHAT_ORIGIN") };
    origin_of_value(&v).ok().map(|o| format!("{o}/_hub/version"))
}

/// `probeId(env)`: JSON.stringify([env.HUB_KEY, env.CHAT_ORIGIN, probeTo(env)])
fn probe_id(env: &Env) -> String {
    let a = Array::new();
    a.push(&env.raw("HUB_KEY"));
    a.push(&env.raw("CHAT_ORIGIN"));
    a.push(&probe_to(env).map(JsValue::from).unwrap_or(JsValue::NULL));
    js_sys::JSON::stringify(&a).ok().and_then(|s| s.as_string()).unwrap_or_default()
}

/// `known(env, t)`: what was found, while it's fresh, for this key and this address of Chat's: (ok, refused)
fn known(env: &Env, t: f64) -> Option<(bool, bool)> {
    PROBED.with(|p| {
        let p = p.borrow();
        let f = p.as_ref()?;
        (keyed(env) && f.key == env.raw("HUB_KEY") && f.to == probe_to(env) && f.origin == env.raw("CHAT_ORIGIN") && t < f.until).then_some((f.ok, f.refused))
    })
}

/// `probe(env, t)`: one shared check, foreground or background; resolves to whether it answered 200
fn probe(env: &Env, t: f64) -> Promise {
    let id = probe_id(env);
    if let Some(p) = PROBING.with(|m| m.borrow().get(&id).map(|(_, p)| p.clone())) {
        return p;
    }
    let serial = SERIAL.with(|s| {
        s.set(s.get() + 1);
        s.get()
    });
    let to = probe_to(env);
    let key = env.raw("HUB_KEY");
    let chat = env.raw("CHAT_ORIGIN");
    let env = env.clone();
    let id2 = id.clone();
    let pending = future_to_promise(async move {
        let mut status = 0.0;
        let asked: Js<()> = async {
            let to = to.clone().ok_or_else(|| type_error("no address for Chat"))?;
            let h = object(&[
                ("X-Hub-Key", &JsValue::from(js_string(&key))),
                ("Origin", &JsValue::from(origin_of_value(&chat)?)),
                ("Sec-Fetch-Site", &JsValue::from_str("same-origin")),
                ("Accept", &JsValue::from_str("application/json")),
            ]);
            let init = object(&[("headers", &h), ("redirect", &JsValue::from_str("manual"))]);
            let e = env.clone();
            let res = fetch_upstream(move |u, init| app_fetch(&e, u, init), to, init, None, PROBE_WAIT).await?;
            if res.is_null() || res.is_undefined() {
                return Err(type_error("Cannot read properties of null (reading 'status')"));
            }
            status = get(&res, "status").as_f64().unwrap_or(f64::NAN);
            if let Some(r) = res.dyn_ref::<Response>() {
                cancel_body(r);
            }
            Ok(())
        }
        .await;
        if asked.is_err() {
            web_sys::console::error_1(&JsValue::from_str("hub probe failed"));
        }
        let ok = status == 200.0;
        let current = PROBING.with(|m| m.borrow().get(&id2).is_some_and(|(s, _)| *s == serial));
        if current {
            PROBED.with(|p| {
                *p.borrow_mut() = Some(Found { refused: status == 404.0, until: t + if ok { KEEP_OK } else { KEEP_NO }, key, origin: chat, to, ok });
            });
            PROBING.with(|m| m.borrow_mut().remove(&id2));
        }
        Ok(JsValue::from_bool(ok))
    });
    PROBING.with(|m| m.borrow_mut().insert(id, (serial, pending.clone())));
    pending
}

fn probing(env: &Env) -> bool {
    let id = probe_id(env);
    PROBING.with(|m| m.borrow().contains_key(&id))
}

/// `ready(env)`
async fn ready(env: &Env) -> bool {
    if !keyed(env) {
        return false;
    }
    let t = date_now();
    if let Some((ok, _)) = known(env, t) {
        return ok;
    }
    JsFuture::from(probe(env, t)).await.ok().and_then(|v| v.as_bool()).unwrap_or(false)
}

fn moved(location: &str) -> Js<Response> {
    let mut pairs = vec![("Location", location)];
    pairs.extend(SAFE);
    response(Body::None, 301, None, &headers(&pairs))
}

/// `hub(request, env, ctx)`
pub async fn hub(request: &Request, env: &Env, ctx: &Ctx, url: &Url) -> Js<Response> {
    let p = url.path();
    let method = request.method();
    let read = method == "GET" || method == "HEAD";
    let q = search(url);
    if p == "/api/hub" {
        if !read {
            return refuse(405, METHOD);
        }
        let mut o = Obj::new();
        o.set_str("ready", Value::Bool(ready(env).await));
        o.set_str("roof", Value::Bool(roof_on(env, "weather")));
        o.set_str("apps", apps_on(env));
        return json(&Value::Obj(o), 200);
    }
    let plain = plain_path(p);
    if read {
        for x in ROOF_APPS {
            if !roof_on(env, x) && (files_of(x, p) || files_of(x, &plain)) {
                return refuse(404, GONE);
            }
        }
    }
    let a = if read { page_of(p, &ROOF_APPS).or_else(|| page_of(&plain, &ROOF_APPS)) } else { None };
    if let Some(a) = a.filter(|a| roof_on(env, a)) {
        if mod_of(p, &q) == Some(a) {
            return roof_page(request, env).await;
        }
        if p == format!("/{a}/sw.js") {
            return retire_worker(request, a);
        }
        if p == format!("/{a}") && a != "chats" {
            return moved(&format!("{}/{a}/{q}", origin(url)));
        }
    }
    if !env.truthy("HUB_KEY") {
        return refuse(503, NOT_READY);
    }
    let t = date_now();
    let found = known(env, t);
    if found.is_some_and(|(_, refused)| refused) {
        return refuse(503, NOT_READY);
    }
    if found.is_none() && keyed(env) && ctx.can_wait() && !probing(env) {
        ctx.wait_until(&probe(env, t))?;
    }

    // ---- an app's API, at the same path as on its own host ----
    if let Some((api, app)) = APIS.iter().copied().find(|(k, _)| p.starts_with(k)) {
        if !METHODS.contains(&method.as_str()) {
            return refuse(405, METHOD);
        }
        if never(p) || never(&plain) || !plain.starts_with(api) {
            return refuse(404, GONE);
        }
        if !same_origin_api(request, &origin(url)) {
            return refuse(403, NOT_HUB);
        }
        if !env.truthy(&format!("{app}_ORIGIN")) {
            return refuse(503, NOT_READY);
        }
        return forward(env, request, app, &format!("{p}{q}"), true).await;
    }

    // ---- an app's pages and files ----
    let Some(m) = page_of(p, &["chats", "weather", "fitness", "markets"]) else {
        return refuse(404, GONE);
    };
    let prefix = format!("/{m}/");
    let (_, app, under) = PAGES.iter().copied().find(|(k, _, _)| *k == prefix).unwrap_or(PAGES[0]);
    let rest = p.get(prefix.len()..).unwrap_or("");
    if !read {
        return refuse(405, METHOD);
    }
    if !env.truthy(&format!("{app}_ORIGIN")) {
        return refuse(503, NOT_READY);
    }
    if p == &prefix[..prefix.len() - 1] {
        return moved(&format!("{}{prefix}{q}", origin(url)));
    }
    let inner = plain_path(&format!("/{rest}"));
    if starts_with_ci(&inner, "/api") && (inner.len() == 4 || inner.as_bytes()[4] == b'/') {
        return refuse(404, GONE);
    }
    forward(env, request, app, &format!("{}{rest}{q}", under.unwrap_or("/")), false).await
}

/// `forward(env, request, { app, path, api })`: one request to the app, on the browser's behalf
pub async fn forward(env: &Env, request: &Request, app: &str, path: &str, api: bool) -> Js<Response> {
    let as_ = env.raw(&format!("{app}_ORIGIN"));
    let via = env.raw(&format!("{app}_VIA"));
    let via = if via.is_truthy() { via } else { as_.clone() };
    let method = request.method();
    let read = method == "GET" || method == "HEAD";
    let url = Url::parse(&request.url()).map_err(|_| type_error("Invalid URL"))?;
    let h = hub_headers(env, request, app)?;
    if api {
        if let Some(cookie) = account_cookie(request) {
            hset(&h, "Cookie", &cookie)?;
        }
        if app == "CHAT" {
            if let Some(auth) = header(&request.headers(), "Authorization").filter(|a| !a.is_empty()) {
                hset(&h, "Authorization", &auth)?;
            }
        }
    }
    let mut body = JsValue::NULL;
    if api && !read && request.body().is_some() {
        match request_up_to(request, cap(app), true).await {
            Err(_) => return refuse(if request.signal().aborted() { 499 } else { 400 }, "The request could not be read."),
            Ok(None) => return refuse(413, BIG),
            Ok(Some(b)) => body = b.raw().into(),
        }
    }
    let planning_loop = api && app == "FITNESS" && method == "POST" && url.path() == "/api/fitness/routes/generate";
    let sent: Js<JsValue> = async {
        let to = format!("{}{path}", origin_of_value(&via)?);
        let init = object(&[("method", &JsValue::from_str(&method)), ("headers", &h), ("body", &body), ("redirect", &JsValue::from_str("manual"))]);
        let e = env.clone();
        let signal = request.signal();
        fetch_upstream(move |u, init| app_fetch(&e, u, init), to, init, Some(&signal), if planning_loop { 85000.0 } else { 30000.0 }).await
    }
    .await;
    let res = match sent {
        Ok(res) => res,
        Err(e) => {
            if request.signal().aborted() {
                return refuse(499, "Request cancelled.");
            }
            if planning_loop && get(&e, "name").as_string().as_deref() == Some("TimeoutError") {
                return refuse(504, "Route planning took too long. Try finding new loops again.");
            }
            web_sys::console::error_3(&JsValue::from_str("hub"), &JsValue::from_str(app), &JsValue::from_str("upstream failed"));
            return refuse(502, DOWN);
        }
    };
    let res: Response = res.dyn_into().map_err(|_| type_error("The app's answer isn't a Response"))?;
    let authenticated = has(&h, "Cookie") || has(&h, "Authorization");
    let from = format!("{}{path}", origin_of_value(&as_)?);
    let base = PAGES.iter().find(|(_, a, _)| *a == app).map(|(k, _, _)| *k).unwrap_or("undefined");
    answer(res, env, api, method == "HEAD", authenticated, &origin(&url), &from, base)
}

/// The app's answer, with the hub's rules on it
#[allow(clippy::too_many_arguments)]
fn answer(res: Response, env: &Env, api: bool, head: bool, authenticated: bool, here: &str, from: &str, base: &str) -> Js<Response> {
    let h = Headers::new_with_headers(&res.headers())?;
    hdel(&h, "Set-Cookie");
    let cookies: Vec<String> = if api { set_cookies(&res.headers()).into_iter().filter(|c| account_set(c)).collect() } else { Vec::new() };
    if api {
        hdel(&h, "Access-Control-Allow-Origin");
        hdel(&h, "Access-Control-Allow-Credentials");
        hset(&h, "Cross-Origin-Resource-Policy", "same-origin")?;
        if authenticated || !cookies.is_empty() {
            hset(&h, "Cache-Control", "private, no-store")?;
            for n in ["CDN-Cache-Control", "Cloudflare-CDN-Cache-Control", "Surrogate-Control"] {
                hdel(&h, n);
            }
        } else if header(&h, "Vary").as_deref() != Some("*") {
            h.append("Vary", "Cookie, Authorization")?;
        }
    }
    for k in ["Content-Security-Policy", "Content-Security-Policy-Report-Only"] {
        if let Some(v) = header(&h, k).filter(|v| !v.is_empty()) {
            hset(&h, k, &no_beacon(&v))?;
        }
    }
    if !has(&h, "X-Content-Type-Options") {
        hset(&h, "X-Content-Type-Options", "nosniff")?;
    }
    hdel(&h, "Service-Worker-Allowed");
    hdel(&h, "Clear-Site-Data");
    if !api {
        hset(&h, "X-Robots-Tag", "noindex")?;
    }
    if let Some(loc) = header(&h, "Location").filter(|v| !v.is_empty()) {
        hset(&h, "Location", &hub_path(&loc, env, from, here))?;
    }
    let html = !api && header(&h, "Content-Type").is_some_and(|t| html_type(&t));
    if html {
        hdel(&h, "Content-Length");
        hdel(&h, "ETag");
        hset(&h, "Cache-Control", "no-cache, private")?;
    }
    if head {
        cancel_body(&res);
    }
    let body = if head { None } else { res.body() };
    let status_text = res.status_text();
    let out = response(body.clone().map(Body::Stream).unwrap_or(Body::None), res.status(), Some(&status_text), &h)?;
    for c in &cookies {
        out.headers().append("Set-Cookie", c)?;
    }
    let Some(stream) = out.body().filter(|_| html) else {
        return Ok(out);
    };
    let rewritten = rewrite(stream, base.to_string());
    response(Body::Stream(rewritten), out.status(), Some(&out.status_text()), &out.headers())
}

/// `/^\s*(__Secure-)?account=/`
fn account_set(c: &str) -> bool {
    let c = c.trim_start_matches(is_js_space);
    let c = c.strip_prefix("__Secure-").unwrap_or(c);
    c.starts_with("account=")
}

/// `/^text\/html\b/i`
fn html_type(t: &str) -> bool {
    starts_with_ci(t, "text/html") && boundary_after(t, 9)
}

/// The page, as it streams: no outside beacon, the hub's marker, InFlite's manifest and icon (HTMLRewriter's rules)
fn rewrite(stream: web_sys::ReadableStream, base: String) -> web_sys::ReadableStream {
    use lol_html::html_content::ContentType;
    use lol_html::{element, HtmlRewriter, Settings};

    let input = match wasm_streams::ReadableStream::from_raw(stream).try_into_stream() {
        Ok(s) => s,
        Err((e, s)) => {
            // (a body already being read: the runtime's own error, as transform's would be)
            let _ = s;
            return wasm_streams::ReadableStream::from_stream(futures_util::stream::once(async move { Err::<JsValue, JsValue>(e.into()) })).into_raw();
        }
    };
    let out = Rc::new(RefCell::new(Vec::<u8>::new()));
    struct State<S> {
        input: S,
        rewriter: Option<HtmlRewriter<'static, Box<dyn FnMut(&[u8])>>>,
        out: Rc<RefCell<Vec<u8>>>,
        failed: bool,
    }
    // (the sink is boxed so the rewriter's type can be named in the state)
    let sink2 = out.clone();
    let marker = format!("<meta name=\"ifl-hub\" content=\"{base}\">");
    let rewriter: HtmlRewriter<'static, Box<dyn FnMut(&[u8])>> = HtmlRewriter::new(
        Settings::new()
            .append_element_content_handler(element!(r#"script[src*="cloudflareinsights"]"#, |el| {
                el.remove();
                Ok(())
            }))
            .append_element_content_handler(element!(r#"meta[name="ifl-hub"]"#, |el| {
                el.remove();
                Ok(())
            }))
            .append_element_content_handler(element!("head", move |el| {
                el.prepend(&marker, ContentType::Html);
                Ok(())
            }))
            .append_element_content_handler(element!(r#"link[rel="manifest"]"#, |el| {
                el.set_attribute("href", "/manifest.webmanifest")?;
                Ok(())
            }))
            .append_element_content_handler(element!(r#"link[rel="apple-touch-icon"]"#, |el| {
                el.set_attribute("href", "/icon-180.png")?;
                Ok(())
            })),
        Box::new(move |c: &[u8]| sink2.borrow_mut().extend_from_slice(c)) as Box<dyn FnMut(&[u8])>,
    );
    let state = State { input, rewriter: Some(rewriter), out, failed: false };
    let stream = futures_util::stream::unfold(state, |mut st| async move {
        loop {
            let pending = std::mem::take(&mut *st.out.borrow_mut());
            if !pending.is_empty() {
                return Some((Ok(Uint8Array::from(&pending[..]).into()), st));
            }
            if st.failed {
                return None;
            }
            let Some(rw) = st.rewriter.as_mut() else {
                return None;
            };
            match st.input.next().await {
                Some(Ok(chunk)) => {
                    let bytes = if let Some(b) = chunk.dyn_ref::<Uint8Array>() {
                        b.to_vec()
                    } else if chunk.is_instance_of::<js_sys::ArrayBuffer>() {
                        Uint8Array::new(&chunk).to_vec()
                    } else {
                        st.failed = true;
                        return Some((Err(type_error("This TransformStream is being used as a byte stream, but received an object of non-ArrayBuffer/ArrayBufferView type on its writable side.")), st));
                    };
                    if let Err(e) = rw.write(&bytes) {
                        st.failed = true;
                        st.rewriter = None;
                        return Some((Err(type_error(&format!("Parser error: {e}"))), st));
                    }
                }
                Some(Err(e)) => {
                    st.failed = true;
                    st.rewriter = None;
                    return Some((Err(e), st));
                }
                None => {
                    if let Some(rw) = st.rewriter.take() {
                        if let Err(e) = rw.end() {
                            st.failed = true;
                            return Some((Err(type_error(&format!("Parser error: {e}"))), st));
                        }
                    }
                }
            }
        }
    });
    wasm_streams::ReadableStream::from_stream(stream).into_raw()
}

/// `hubPath(href, env, { from, here })`: an address on one of the apps' hosts, as it is at the hub
pub fn hub_path(href: &str, env: &Env, from: &str, here: &str) -> String {
    let Some(u) = Url::parse(from).ok().and_then(|b| b.join(href).ok()) else {
        return href.to_string();
    };
    if !u.username().is_empty() || u.password().is_some() || !matches!(u.scheme(), "http" | "https") {
        return href.to_string();
    }
    let pathname = u.path();
    let rest = format!("{pathname}{}{}", search(&u), hash(&u));
    let mine = origin(&u);
    let is = |o: &JsValue| o.is_truthy() && origin_of_value(o).is_ok_and(|x| x == mine);
    let is_str = |o: &str| !o.is_empty() && Url::parse(o).is_ok_and(|x| origin(&x) == mine);
    for (prefix, app, _) in PAGES {
        if !is(&env.raw(&format!("{app}_ORIGIN"))) && !is(&env.raw(&format!("{app}_VIA"))) {
            continue;
        }
        if pathname.starts_with("/api/") {
            return if APIS.iter().any(|(k, a)| *a == app && pathname.starts_with(k)) { rest } else { href.to_string() };
        }
        if app == "CHAT" && pathname.starts_with("/_hub/") {
            return format!("{prefix}{}", &rest[6..]);
        }
        return format!("{prefix}{}", &rest[1..]);
    }
    if is(&env.raw("MAIL_ORIGIN")) {
        return if pathname.starts_with("/api/") { href.to_string() } else { format!("/mail/{}", &rest[1..]) };
    }
    if is_str(here) || is(&env.raw("TODAY_AS")) {
        // (a path that would read as another site's address, //x or /\x: left whole)
        let b = rest.as_bytes();
        return if b.len() > 1 && (b[1] == b'/' || b[1] == b'\\') { u.as_str().to_string() } else { rest };
    }
    href.to_string()
}

/// what every request to an app carries
fn hub_headers(env: &Env, request: &Request, app: &str) -> Js<Headers> {
    let origin = origin_of_value(&env.raw(&format!("{app}_ORIGIN")))?;
    let h = headers(&[("Origin", &origin), ("Sec-Fetch-Site", "same-origin")]);
    let rh = request.headers();
    for k in PASS {
        if let Some(v) = header(&rh, k).filter(|v| !v.is_empty()) {
            hset(&h, k, &v)?;
        }
    }
    hset(&h, "X-Hub-Key", &env.template("HUB_KEY"))?;
    if let Some(ip) = header(&rh, "CF-Connecting-IP").filter(|v| !v.is_empty()) {
        hset(&h, "X-Hub-IP", &ip)?;
    }
    hset(&h, "X-Hub-Geo", &geo_of(&cf(request)))?;
    Ok(h)
}

/// JS's `s.split(/\s+/)`
fn split_ws(s: &str) -> Vec<&str> {
    let mut parts = Vec::new();
    let mut start = 0;
    let mut in_space = false;
    for (i, c) in s.char_indices() {
        if is_js_space(c) {
            if !in_space {
                parts.push(&s[start..i]);
                in_space = true;
            }
        } else if in_space {
            start = i;
            in_space = false;
        }
    }
    parts.push(if in_space { "" } else { &s[start..] });
    parts
}

/// `/^https:\/\/(static\.)?cloudflareinsights\.com(\/\S*)?$/i`
fn beacon(t: &str) -> bool {
    let l = t.to_ascii_lowercase();
    let Some(r) = l.strip_prefix("https://") else {
        return false;
    };
    let r = r.strip_prefix("static.").unwrap_or(r);
    r.strip_prefix("cloudflareinsights.com").is_some_and(|r| r.is_empty() || r.starts_with('/'))
}

/// `noBeacon(csp)`: the two addresses of Cloudflare's Web Analytics beacon, out of a CSP
fn no_beacon(csp: &str) -> String {
    csp.split(';').map(|d| split_ws(d).into_iter().filter(|t| !beacon(t)).collect::<Vec<_>>().join(" ")).collect::<Vec<_>>().join(";")
}

/// `/\/{2,}/g` → "/"
fn one_slash(p: &str) -> String {
    let mut out = String::with_capacity(p.len());
    for c in p.chars() {
        if !(c == '/' && out.ends_with('/')) {
            out.push(c);
        }
    }
    out
}

/// `plainPath(p)`: an address as the app's host will read it
pub fn plain_path(p: &str) -> String {
    let mut p = p.to_string();
    for _ in 0..4 {
        let Some(d) = decode_uri_component(&p) else { break };
        if d == p {
            break;
        }
        p = d;
    }
    let p = one_slash(&p.replace('\\', "/"));
    let base = Url::parse("http://x").ok();
    match base.and_then(|b| b.join(&p.replace('?', "%3F").replace('#', "%23")).ok()) {
        Some(u) => one_slash(u.path()),
        None => p,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn paths() {
        assert_eq!(plain_path("/weather/..%2Fapi/x"), "/api/x");
        assert_eq!(plain_path("/a\\b//c"), "/a/b/c");
        assert_eq!(plain_path("/a%3Fb"), "/a%3Fb");
        assert_eq!(plain_path("/%E0%A4%A"), "/%E0%A4%A");
        assert!(never("/api/weather/tick"));
        assert!(never("/api/weather/tick/x"));
        assert!(!never("/api/weather/ticks"));
        assert!(is_hub_path("/weather"));
        assert!(!is_hub_path("/weatherx"));
    }

    #[test]
    fn beacons() {
        assert_eq!(no_beacon("default-src 'self'; script-src 'self' https://static.cloudflareinsights.com;  connect-src  https://cloudflareinsights.com/cdn-cgi/rum x"), "default-src 'self'; script-src 'self'; connect-src x");
        assert_eq!(split_ws(" a  b "), vec!["", "a", "b", ""]);
        assert_eq!(split_ws(""), vec![""]);
    }
}
