//! The platform as the JS Worker uses it. Globals are looked up when they're called (`setTimeout`, `fetch`,
//! `caches`, `AbortSignal.timeout`, `Date.now`), as the JS's are, so the tests' stand-ins for them apply to both.
//! Headers, requests, responses, streams and signals stay the runtime's own objects: the Worker passes bodies through
//! without copying them into Wasm, and the runtime keeps its header and body rules.
use futures_channel::oneshot;
use js_sys::{Array, Function, Object, Promise, Reflect};
use std::cell::RefCell;
use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;
use wasm_bindgen_futures::JsFuture;
use web_sys::{AbortController, AbortSignal, AddEventListenerOptions, DomException, Headers, ReadableStream, Request, Response};

pub type Js<T> = Result<T, JsValue>;

#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_name = setTimeout)]
    fn set_timeout(handler: &Function, timeout: f64) -> JsValue;
    #[wasm_bindgen(js_name = clearTimeout)]
    fn clear_timeout(handle: &JsValue);
    #[wasm_bindgen(catch, js_name = fetch)]
    fn global_fetch(input: &JsValue, init: &JsValue) -> Js<JsValue>;
    #[wasm_bindgen(js_namespace = Date, js_name = now)]
    pub fn date_now() -> f64;

    #[wasm_bindgen(js_name = Request)]
    type JsRequest;
    #[wasm_bindgen(catch, constructor, js_class = "Request")]
    fn new_request(input: &JsValue, init: &JsValue) -> Js<JsRequest>;
    #[wasm_bindgen(js_name = Response)]
    type JsResponse;
    #[wasm_bindgen(catch, constructor, js_class = "Response")]
    fn new_response(body: &JsValue, init: &JsValue) -> Js<JsResponse>;

}

pub fn type_error(message: &str) -> JsValue {
    js_sys::TypeError::new(message).into()
}

pub fn dom_exception(message: &str, name: &str) -> JsValue {
    DomException::new_with_message_and_name(message, name).map(Into::into).unwrap_or_else(|e| e)
}

/// `obj[key]`, or undefined (also for a target that isn't an object, where JS would throw: only env and request.cf
/// are read this way, and an absent one reads as nothing, as `env?.X`)
pub fn get(obj: &JsValue, key: &str) -> JsValue {
    if !obj.is_object() && !obj.is_function() {
        return JsValue::UNDEFINED;
    }
    Reflect::get(obj, &JsValue::from_str(key)).unwrap_or(JsValue::UNDEFINED)
}

pub fn set(obj: &Object, key: &str, value: &JsValue) {
    let _ = Reflect::set(obj, &JsValue::from_str(key), value);
}

/// `String(v)`
pub fn js_string(v: &JsValue) -> String {
    match v.as_string() {
        Some(s) => s,
        None => js_sys::JsString::from(v.clone()).as_string().unwrap_or_else(|| {
            // (String() of anything: numbers, booleans, undefined, objects' toString)
            let f: Function = get(&js_sys::global().into(), "String").unchecked_into();
            f.call1(&JsValue::UNDEFINED, v).ok().and_then(|s| s.as_string()).unwrap_or_default()
        }),
    }
}

/// The Worker's bindings and vars, read as the JS reads `env.X`.
#[derive(Clone)]
pub struct Env(pub JsValue);

impl Env {
    pub fn raw(&self, key: &str) -> JsValue {
        get(&self.0, key)
    }
    /// the value if it's a string
    pub fn str(&self, key: &str) -> Option<String> {
        self.raw(key).as_string()
    }
    /// `env.X === "v"`
    pub fn is(&self, key: &str, v: &str) -> bool {
        self.str(key).as_deref() == Some(v)
    }
    /// `!!env.X`
    pub fn truthy(&self, key: &str) -> bool {
        self.raw(key).is_truthy()
    }
    /// `` `${env.X}` ``
    pub fn template(&self, key: &str) -> String {
        js_string(&self.raw(key))
    }
    /// `env.X` when `typeof env.X?.fetch === "function"`
    pub fn fetcher(&self, key: &str) -> Option<JsValue> {
        let b = self.raw(key);
        get(&b, "fetch").is_function().then_some(b)
    }
}

/// The handler's ctx: `ctx?.waitUntil` where there is one.
#[derive(Clone)]
pub struct Ctx(pub JsValue);

impl Ctx {
    pub fn can_wait(&self) -> bool {
        get(&self.0, "waitUntil").is_function()
    }
    pub fn wait_until(&self, p: &Promise) -> Js<()> {
        let f: Function = get(&self.0, "waitUntil").dyn_into().map_err(|_| type_error("ctx.waitUntil is not a function"))?;
        f.call1(&self.0, p).map(|_| ())
    }
}

/// `binding.fetch(arg)` (TypeError where it has none), as a value to await
pub fn call_fetch(binding: &JsValue, arg: &JsValue) -> Js<JsValue> {
    let f = get(binding, "fetch");
    let f: Function = f.dyn_into().map_err(|_| type_error("binding.fetch is not a function"))?;
    f.call1(binding, arg)
}

/// the global `fetch(input, init)`
pub fn fetch_global(input: &JsValue, init: &JsValue) -> Js<JsValue> {
    global_fetch(input, init)
}

/// `await v` (a value, a promise or a thenable)
pub async fn settle(v: JsValue) -> Js<JsValue> {
    JsFuture::from(Promise::resolve(&v)).await
}

/// one turn of the microtask queue (`Promise.resolve().then(…)`)
pub async fn tick() {
    let _ = JsFuture::from(Promise::resolve(&JsValue::UNDEFINED)).await;
}

/// `new Request(input, init)`
pub fn request(input: &str, init: &JsValue) -> Js<Request> {
    JsRequest::new_request(&JsValue::from_str(input), init).map(JsCast::unchecked_into)
}

/// A response body: `null`, a string or a stream.
pub enum Body {
    None,
    Text(String),
    Stream(ReadableStream),
}

/// `new Response(body, { status, statusText, headers })`
pub fn response(body: Body, status: u16, status_text: Option<&str>, headers: &Headers) -> Js<Response> {
    let init = Object::new();
    set(&init, "status", &JsValue::from(status));
    if let Some(t) = status_text {
        set(&init, "statusText", &JsValue::from_str(t));
    }
    set(&init, "headers", headers);
    let body = match body {
        Body::None => JsValue::NULL,
        Body::Text(s) => JsValue::from(s),
        Body::Stream(s) => s.into(),
    };
    JsResponse::new_response(&body, &init).map(JsCast::unchecked_into)
}

/// Headers from name/value pairs (later pairs replace earlier ones, as an object literal's spread does)
pub fn headers(pairs: &[(&str, &str)]) -> Headers {
    let h = Headers::new().unwrap_or_else(|_| JsValue::from(Object::new()).unchecked_into());
    for (k, v) in pairs {
        let _ = h.set(k, v);
    }
    h
}

pub fn header(h: &Headers, name: &str) -> Option<String> {
    h.get(name).ok().flatten()
}

pub fn has(h: &Headers, name: &str) -> bool {
    h.has(name).unwrap_or(false)
}

pub fn hset(h: &Headers, name: &str, value: &str) -> Js<()> {
    h.set(name, value)
}

pub fn hdel(h: &Headers, name: &str) {
    let _ = h.delete(name);
}

/// `new Headers(other)`
pub fn copy_headers(h: &Headers) -> Js<Headers> {
    Headers::new_with_headers(h)
}

/// `headers.getSetCookie ? headers.getSetCookie() : [headers.get("Set-Cookie")].filter(Boolean)`
pub fn set_cookies(h: &Headers) -> Vec<String> {
    if let Ok(f) = get(h, "getSetCookie").dyn_into::<Function>() {
        let all: Array = f.call0(h).map(JsCast::unchecked_into).unwrap_or_default();
        all.iter().filter_map(|v| v.as_string()).collect()
    } else {
        header(h, "Set-Cookie").filter(|s| !s.is_empty()).into_iter().collect()
    }
}

thread_local! {
    static NOOP: Closure<dyn FnMut(JsValue)> = Closure::new(|_| {});
}

/// `promise.catch(() => {})`
pub fn swallow(p: &Promise) {
    NOOP.with(|f| {
        let _ = p.catch(f);
    });
}

/// `res?.body?.cancel().catch(() => {})`
pub fn cancel_body(res: &Response) {
    if let Some(b) = res.body() {
        swallow(&b.cancel());
    }
}

pub fn cancel_stream(s: &ReadableStream) {
    swallow(&s.cancel());
}

/// `AbortSignal.any(signals)`
pub fn any(signals: &[&AbortSignal]) -> AbortSignal {
    let a = Array::new();
    for s in signals {
        a.push(s);
    }
    AbortSignal::any(&a)
}

/// `AbortSignal.timeout(ms)`
pub fn timeout_signal(ms: u32) -> AbortSignal {
    AbortSignal::timeout_with_u32(ms)
}

pub fn controller() -> AbortController {
    AbortController::new().unwrap_or_else(|_| JsValue::from(Object::new()).unchecked_into())
}

/// `setTimeout(f, ms)`, cleared when dropped (the JS's `finally { clearTimeout(timer) }`).
pub struct Timer {
    handle: JsValue,
    _f: Closure<dyn FnMut()>,
}

impl Timer {
    pub fn new(ms: f64, f: impl FnMut() + 'static) -> Timer {
        let f = Closure::<dyn FnMut()>::new(f);
        let handle = set_timeout(f.as_ref().unchecked_ref(), ms);
        Timer { handle, _f: f }
    }
}

impl Drop for Timer {
    fn drop(&mut self) {
        clear_timeout(&self.handle);
    }
}

/// `signal.addEventListener("abort", f, { once: true })`, removed when dropped.
pub struct OnAbort {
    signal: AbortSignal,
    f: Closure<dyn FnMut(JsValue)>,
}

impl OnAbort {
    pub fn new(signal: &AbortSignal, mut f: impl FnMut() + 'static) -> OnAbort {
        let f = Closure::<dyn FnMut(JsValue)>::new(move |_| f());
        let opts = AddEventListenerOptions::new();
        opts.set_once(true);
        let _ = signal.add_event_listener_with_callback_and_add_event_listener_options("abort", f.as_ref().unchecked_ref(), &opts);
        OnAbort { signal: signal.clone(), f }
    }
}

impl Drop for OnAbort {
    fn drop(&mut self) {
        let _ = self.signal.remove_event_listener_with_callback("abort", self.f.as_ref().unchecked_ref());
    }
}

/// A listener that resolves a future when the signal aborts (with its reason).
pub fn on_abort(signal: &AbortSignal) -> (OnAbort, oneshot::Receiver<JsValue>) {
    let (tx, rx) = oneshot::channel();
    let tx = RefCell::new(Some(tx));
    let s = signal.clone();
    let listener = OnAbort::new(signal, move || {
        if let Some(tx) = tx.borrow_mut().take() {
            let _ = tx.send(s.reason());
        }
    });
    (listener, rx)
}

pub fn global() -> JsValue {
    js_sys::global().into()
}

/// A plain object from members (the JS's object literals passed to `fetch` and `new Request`)
pub fn object(members: &[(&str, &JsValue)]) -> Object {
    let o = Object::new();
    for (k, v) in members {
        set(&o, k, v);
    }
    o
}

pub fn uint8(bytes: &[u8]) -> js_sys::Uint8Array {
    js_sys::Uint8Array::from(bytes)
}

pub fn log_error(message: &str) {
    web_sys::console::error_1(&JsValue::from_str(message));
}

/// `request.cf`
pub fn cf(req: &Request) -> JsValue {
    get(req, "cf")
}

/// `instanceof Response`
pub fn as_response(v: JsValue) -> Option<Response> {
    v.dyn_into::<Response>().ok()
}
