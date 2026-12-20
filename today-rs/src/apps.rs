//! today/src/apps.js: InFlite's apps' own addresses are asked through the APPS service binding (a Worker's fetch to
//! its own zone skips the zone's Worker routes); anything else, and anywhere there's no APPS, is a plain fetch.
use crate::js::{call_fetch, fetch_global, request, type_error, Env, Js};
use js_sys::Object;
use url::Url;
use wasm_bindgen::prelude::*;

const APP_HOSTS: [&str; 7] = ["account", "auth", "chat", "weather", "fitness", "finance", "status"];

fn app_host(host: &str) -> bool {
    host.strip_suffix(".inflite.ai").is_some_and(|h| APP_HOSTS.contains(&h))
}

/// `appFetch(env, url, init)`
pub fn app_fetch(env: &Env, url: &str, init: &Object) -> Js<JsValue> {
    let u = Url::parse(url).map_err(|_| type_error("Invalid URL"))?;
    if let Some(apps) = env.fetcher("APPS") {
        if u.scheme() == "https" && u.host_str().is_some_and(app_host) {
            let r = request(u.as_str(), init)?;
            return call_fetch(&apps, &r);
        }
    }
    fetch_global(&JsValue::from_str(u.as_str()), init)
}
