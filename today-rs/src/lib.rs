//! InFlite Today's Worker (today/src/index.js and the modules it uses), in Rust. Hive is not part of it: its paths
//! answer as the JS Worker's do with HIVE_ENABLED "0", and the scheduled handler has nothing to do.
//!
//! The handlers are exported as plain functions (not workers-rs's #[event] macros) so a panic can't leave a request
//! hanging: each request's promise is kept in a registry, and the panic hook answers every one still open with the
//! JS Worker's own 500 before the instance aborts (the worker-build shim then starts a fresh one).
#![forbid(unsafe_code)]

// (the worker crate's start function and its reinitialisation state are linked in through it)
extern crate worker;

mod account;
mod api;
mod apps;
mod body;
mod browser_origin;
mod contact;
mod extra_apps;
mod files;
mod hub;
mod identity;
mod js;
mod json;
mod london_weather;
mod mailhost;
mod mailroof;
mod not_found;
mod roof;
mod system;
mod text;
mod upstream;
mod version;
mod workspaces;

use crate::api::{json, refuse, SAFE, WRONG};
use crate::js::{call_fetch, headers, log_error, response, settle, type_error, Body, Ctx, Env, Js};
use js_sys::{Function, Promise};
use std::cell::{Cell, RefCell};
use std::collections::HashMap;
use url::Url;
use wasm_bindgen::prelude::*;
use wasm_bindgen_futures::spawn_local;
use web_sys::Request;

thread_local! {
    /// every request still being answered: its promise's resolve and reject
    static INFLIGHT: RefCell<HashMap<u64, (Function, Function)>> = RefCell::new(HashMap::new());
    static NEXT: Cell<u64> = const { Cell::new(0) };
    static HOOKED: Cell<bool> = const { Cell::new(false) };
}

/// Every open request answered with the JS Worker's 500 (words only: never what went wrong inside). Built from static
/// strings through the runtime's own constructors, so it needs no allocation in Wasm memory: it also runs after the
/// instance ran out of memory.
fn answer_open() {
    INFLIGHT.with(|m| {
        let Ok(mut m) = m.try_borrow_mut() else { return };
        if m.is_empty() {
            return;
        }
        log_error("today request failed");
        for (_, (resolve, _)) in m.drain() {
            let h = web_sys::Headers::new().ok();
            if let Some(h) = &h {
                let _ = h.set("Content-Type", "application/json; charset=utf-8");
                for (k, v) in SAFE {
                    let _ = h.set(k, v);
                }
            }
            let init = web_sys::ResponseInit::new();
            init.set_status(500);
            if let Some(h) = &h {
                init.set_headers(h);
            }
            let res = web_sys::Response::new_with_opt_str_and_init(Some(WRONG_BODY), &init).map(JsValue::from).unwrap_or_else(|e| e);
            let _ = resolve.call1(&JsValue::UNDEFINED, &res);
        }
    });
}

const WRONG_BODY: &str = "{\"error\":\"Something went wrong. Try again.\"}";

// No abort handler: a trap the panic hook doesn't see (out of memory, a stack overflow) can't answer from Wasm,
// because wasm-bindgen guards every JS call to trap once the instance is terminated. The worker crate's own handler
// still asks for a fresh instance, so the next request is served; the trapped one is left to the runtime.

/// A panic answers every open request with the JS Worker's 500, then lets the instance abort.
fn hook() {
    if HOOKED.with(|h| h.replace(true)) {
        return;
    }
    let before = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        answer_open();
        before(info);
    }));
}

/// A request's promise, kept open in the registry until its answer comes (or a panic answers it)
fn answer(work: impl std::future::Future<Output = Js<JsValue>> + 'static) -> Promise {
    hook();
    let id = NEXT.with(|n| {
        n.set(n.get() + 1);
        n.get()
    });
    let promise = Promise::new(&mut |resolve, reject| {
        INFLIGHT.with(|m| m.borrow_mut().insert(id, (resolve, reject)));
    });
    spawn_local(async move {
        let answer = work.await;
        if let Some((resolve, reject)) = INFLIGHT.with(|m| m.borrow_mut().remove(&id)) {
            let _ = match answer {
                Ok(v) => resolve.call1(&JsValue::UNDEFINED, &v),
                Err(e) => reject.call1(&JsValue::UNDEFINED, &e),
            };
        }
    });
    promise
}

/// `export default { fetch }`
#[wasm_bindgen]
pub fn fetch(request: Request, env: JsValue, ctx: JsValue) -> Promise {
    answer(handle(request, Env(env), Ctx(ctx)))
}

/// `export default { scheduled }`: Hive's work only, which isn't part of this Worker
#[wasm_bindgen]
pub fn scheduled(_controller: JsValue, _env: JsValue, _ctx: JsValue) -> Promise {
    Promise::resolve(&JsValue::UNDEFINED)
}

/// (for tests: forget what the hub's probe found)
#[cfg(feature = "test-hooks")]
#[wasm_bindgen(js_name = forgetProbe)]
pub fn forget_probe() {
    hub::forget_probe();
}

/// (for tests: one module's handler, as the JS modules' tests call them: today/src/<module>.js's export of that name)
#[cfg(feature = "test-hooks")]
#[wasm_bindgen(js_name = testModule)]
pub fn test_module(name: String, request: Request, env: JsValue, ctx: JsValue) -> Promise {
    answer(async move {
        let (env, ctx) = (Env(env), Ctx(ctx));
        let url = Url::parse(&request.url()).map_err(|_| type_error("Invalid URL"))?;
        let r = &request;
        Ok(match name.as_str() {
            "hub" => hub::hub(r, &env, &ctx, &url).await?.into(),
            "mailRoof" => mailroof::mail_roof(r, &env, &url).await?.map(JsValue::from).unwrap_or(JsValue::NULL),
            "mailPage" => mailhost::mail_page(r, &env, &url).await?.into(),
            "filesAPI" => files::files_api(r, &env, &url).await?.into(),
            "identity" => identity::identity(r, &env, &url).await?.into(),
            "organisePage" => system::organise_page(r, &env, &url).await?,
            "organiseAPI" => system::organise_api(r, &env, &url).await?.into(),
            "securityAPI" => system::security_api(r, &env, &url).await?.into(),
            "systemAPI" => system::system_api(r, &env, &url).await?.into(),
            "workspacesAPI" => workspaces::workspaces_api(r, &env, &url).await?.into(),
            "extraApp" => extra_apps::extra_app(r, &env, &url).await?.into(),
            "contact" => contact::contact(r, &env, &url).await?.into(),
            "londonWeather" => match london_weather::london_weather(r, &ctx).await {
                Some(v) => js_sys::JSON::parse(&json::stringify(&v))?,
                None => JsValue::NULL,
            },
            "appBuild" => version::app_build(&env, r).await.map(JsValue::from).unwrap_or(JsValue::NULL),
            _ => return Err(type_error("no such module handler")),
        })
    })
}

/// Hive's paths: /hive, /hive/…, /hive.…, and /atlas… (its old name)
fn hive_path(p: &str) -> bool {
    let hive = |p: &str| p.strip_prefix("/hive").is_some_and(|r| r.is_empty() || r.starts_with('/') || r.starts_with('.'));
    p == "/atlas.svg" || p.strip_prefix("/atlas").is_some_and(|r| r.is_empty() || r.starts_with('/')) || hive(p)
}

async fn handle(request: Request, env: Env, ctx: Ctx) -> Js<JsValue> {
    let url = Url::parse(&request.url()).map_err(|_| type_error("Invalid URL"))?;
    if hive_path(url.path()) {
        return Ok(refuse(404, "Not found.")?.into());
    }
    let res = worker(&request, &env, &ctx, &url).await?;
    Ok(not_found::with_local_not_found(&request, &env, res).await)
}

/// `worker.fetch(request, env, ctx)`
async fn worker(request: &Request, env: &Env, ctx: &Ctx, url: &Url) -> Js<JsValue> {
    let p = url.path();
    let method = request.method();
    let read = method == "GET" || method == "HEAD";
    #[cfg(feature = "test-hooks")]
    if p == "/__today-rs/panic" {
        panic!("a forced panic, for tests");
    }
    #[cfg(feature = "test-hooks")]
    if p == "/__today-rs/oom" {
        // (more than a Wasm instance can have: an allocation failure, which aborts without a panic)
        let mut held: Vec<Vec<u8>> = Vec::new();
        for _ in 0..5 {
            held.push(vec![0u8; 1_000_000_000]);
        }
        return Ok(JsValue::from(held.len() as f64));
    }
    if hub::origin(url) == "https://os.inflite.ai" && read {
        let page = ["about", "contact"].into_iter().find(|a| {
            p.strip_prefix('/').and_then(|r| r.strip_prefix(a)).is_some_and(|r| r.is_empty() || r == "/" || r == "/index.html")
        });
        if let Some(page) = page {
            let to = format!("https://inflite.ai/{page}/");
            return Ok(web_sys::Response::redirect_with_status(&to, 301)?.into());
        }
    }
    if p == "/_errors/404" && read {
        return Ok(match not_found::render_not_found(request, env).await {
            Ok(r) => r.into(),
            Err(_) => response(if method == "HEAD" { Body::None } else { Body::Text("Not found.".into()) }, 404, None, &headers(&SAFE))?.into(),
        });
    }
    if roof::uses_local_mail_fixture(env) && (p == "/" || p == "/index.html") && read {
        return Ok(roof::roof_page(request, env).await?.into());
    }
    if p == "/version" && method == "GET" {
        return Ok(version::version(env, request).await?.into());
    }
    if ["calendar", "notes", "people"].iter().any(|a| p.strip_prefix('/').and_then(|r| r.strip_prefix(a)).is_some_and(|r| r.is_empty() || r.starts_with('/'))) {
        return system::organise_page(request, env, url).await;
    }
    if identity::is_identity_path(p) {
        return Ok(identity::identity(request, env, url).await?.into());
    }
    if extra_apps::is_extra_path(p) {
        return Ok(extra_apps::extra_app(request, env, url).await?.into());
    }
    let hubbed = hub::is_hub_path(p);
    let mail = p == "/mail" || p.starts_with("/mail/");
    if !hubbed && !mail && !p.starts_with("/api/") {
        return settle(call_fetch(&env.raw("ASSETS"), request)?).await;
    }
    let answered: Js<web_sys::Response> = async {
        if hubbed {
            return hub::hub(request, env, ctx, url).await;
        }
        if mail {
            return mailhost::mail_page(request, env, url).await;
        }
        match p {
            "/api/contact" => return contact::contact(request, env, url).await,
            "/api/about/weather" => {
                if method != "GET" {
                    return refuse(405, "Use GET to read London weather.");
                }
                return match london_weather::london_weather(request, ctx).await {
                    Some(forecast) => json(&forecast, 200),
                    None => refuse(503, "London weather is unavailable."),
                };
            }
            _ => {}
        }
        if files::is_files_api(p) {
            return files::files_api(request, env, url).await;
        }
        if p.starts_with("/api/security/") {
            return system::security_api(request, env, url).await;
        }
        if p.starts_with("/api/organise/") {
            return system::organise_api(request, env, url).await;
        }
        if p.starts_with("/api/system/") {
            return system::system_api(request, env, url).await;
        }
        match p {
            "/api/workspaces" => workspaces::workspaces_api(request, env, url).await,
            "/api/bugs" => api::bug_report(request, env).await,
            "/api/vitals" => api::vitals(request, env, ctx).await,
            "/api/status-banner" => api::status_banner(request, env, url).await,
            _ => api::api(request, env, url).await,
        }
    }
    .await;
    match answered {
        Ok(r) => Ok(r.into()),
        Err(_) => {
            if request.signal().aborted() {
                return Ok(refuse(499, "Request cancelled.")?.into());
            }
            log_error("today request failed");
            Ok(refuse(500, WRONG)?.into())
        }
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn hive() {
        for p in ["/hive", "/hive/", "/hive.svg", "/atlas", "/atlas/x", "/atlas.svg"] {
            assert!(super::hive_path(p), "{p}");
        }
        for p in ["/hivex", "/atlasx", "/atlas.png", "/"] {
            assert!(!super::hive_path(p), "{p}");
        }
    }
}
