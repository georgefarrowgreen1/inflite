//! shared/upstream.js `fetchUpstream`: the wait for an upstream's headers, bounded, for a service binding or a fetch.
//! Never a retry (writes must not be repeated). The deadline stops once headers arrive, so bodies stay streamed; the
//! caller's cancellation still reaches them. A late answer, after the deadline or the caller gave up, has its body
//! cancelled.
use crate::js::{any, cancel_body, controller, dom_exception, on_abort, set, settle, tick, Js, Timer};
use futures_util::future::{select, Either};
use js_sys::Object;
use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;
use wasm_bindgen_futures::spawn_local;
use web_sys::{AbortSignal, Response};

/// `send(url, { ...init, signal })` resolved, or the reason it stopped (the caller's, or a TimeoutError).
pub async fn fetch_upstream<F>(send: F, url: String, init: Object, signal: Option<&AbortSignal>, timeout: f64) -> Js<JsValue>
where
    F: FnOnce(&str, &Object) -> Js<JsValue> + 'static,
{
    let deadline = controller();
    let combined = match signal {
        Some(s) => any(&[s, &deadline.signal()]),
        None => deadline.signal(),
    };
    if combined.aborted() {
        return Err(combined.reason());
    }
    let (_listener, stopped) = on_abort(&combined);
    let d = deadline.clone();
    let _timer = Timer::new(timeout, move || {
        d.abort_with_reason(&dom_exception("The upstream took too long", "TimeoutError"));
    });
    let c = combined.clone();
    let sent = Box::pin(async move {
        tick().await;
        if c.aborted() {
            return Err(c.reason());
        }
        let init2 = Object::assign(&Object::new(), &init);
        set(&init2, "signal", &c);
        let res = settle(send(&url, &init2)?).await?;
        if c.aborted() {
            if let Some(r) = res.dyn_ref::<Response>() {
                cancel_body(r);
            }
            return Err(c.reason());
        }
        Ok(res)
    });
    match select(sent, stopped).await {
        Either::Left((res, _)) => res,
        Either::Right((reason, sent)) => {
            // (the binding may still answer: its body is cancelled then, above)
            spawn_local(async move {
                let _ = sent.await;
            });
            Err(reason.unwrap_or_else(|_| combined.reason()))
        }
    }
}
