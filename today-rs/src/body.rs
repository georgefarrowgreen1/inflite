//! shared/bounded-body.js `bodyUpTo`: a body read up to `max` actual bytes (chunked bodies and a misstated
//! Content-Length too). `None` means it stopped (and cancelled the body) before reading one byte past the cap.
use crate::js::{cancel_stream, get, header, swallow, Js, OnAbort};
use crate::text::{digits, js_number, Utf8Stream};
use js_sys::Uint8Array;
use wasm_bindgen::JsCast;
use wasm_bindgen_futures::JsFuture;
use web_sys::{AbortSignal, Headers, ReadableStream, ReadableStreamDefaultReader, Request, Response};

pub enum Got {
    Text(String),
    /// raw bytes stay in JS memory: they're only passed on
    Raw(Uint8Array),
}

impl Got {
    pub fn text(self) -> String {
        match self {
            Got::Text(s) => s,
            Got::Raw(b) => crate::text::decode_utf8(&b.to_vec()),
        }
    }
    pub fn raw(self) -> Uint8Array {
        match self {
            Got::Raw(b) => b,
            Got::Text(s) => crate::js::uint8(s.as_bytes()),
        }
    }
}

pub async fn body_up_to(headers: &Headers, body: Option<ReadableStream>, max: f64, signal: Option<&AbortSignal>, raw: bool) -> Js<Option<Got>> {
    if let Some(s) = signal {
        if s.aborted() {
            return Err(s.reason());
        }
    }
    if let Some(length) = header(headers, "Content-Length") {
        if !(digits(&length, 1, usize::MAX) && js_number(&length) <= max) {
            if let Some(b) = &body {
                cancel_stream(b);
            }
            return Ok(None);
        }
    }
    let Some(body) = body else {
        return Ok(Some(if raw { Got::Raw(Uint8Array::new_with_length(0)) } else { Got::Text(String::new()) }));
    };
    let reader: ReadableStreamDefaultReader = body.get_reader().unchecked_into();
    let listener = signal.map(|s| {
        let r = reader.clone();
        let s2 = s.clone();
        OnAbort::new(s, move || swallow(&r.cancel_with_reason(&s2.reason())))
    });
    let mut parts: Vec<Uint8Array> = Vec::new();
    let mut text = String::new();
    let mut decoder = Utf8Stream::default();
    let mut size = 0f64;
    let result: Js<bool> = async {
        loop {
            if let Some(s) = signal {
                if s.aborted() {
                    return Err(s.reason());
                }
            }
            let chunk = JsFuture::from(reader.read()).await?;
            if let Some(s) = signal {
                if s.aborted() {
                    return Err(s.reason());
                }
            }
            if get(&chunk, "done").is_truthy() {
                return Ok(true);
            }
            let value = get(&chunk, "value");
            let value: Uint8Array = match value.dyn_into::<Uint8Array>() {
                Ok(v) => v,
                Err(v) => match v.dyn_into::<js_sys::ArrayBuffer>() {
                    Ok(b) => Uint8Array::new(&b),
                    Err(_) => return Err(crate::js::type_error("The body chunk is not bytes")),
                },
            };
            let n = value.byte_length() as f64;
            size += n;
            if size > max {
                swallow(&reader.cancel());
                return Ok(false);
            }
            if n > 0.0 {
                if raw {
                    parts.push(value);
                } else {
                    decoder.push(&value.to_vec(), &mut text);
                }
            }
        }
    }
    .await;
    drop(listener);
    reader.release_lock();
    if !result? {
        return Ok(None);
    }
    if !raw {
        decoder.finish(&mut text);
        return Ok(Some(Got::Text(text)));
    }
    let bytes = Uint8Array::new_with_length(size as u32);
    let mut offset = 0;
    for p in parts {
        bytes.set(&p, offset);
        offset += p.byte_length();
    }
    Ok(Some(Got::Raw(bytes)))
}

/// `bodyUpTo(request, max, { raw })` with the request's own signal
pub async fn request_up_to(request: &Request, max: f64, raw: bool) -> Js<Option<Got>> {
    let signal = request.signal();
    body_up_to(&request.headers(), request.body(), max, Some(&signal), raw).await
}

/// `bodyUpTo(response, max, { signal })`
pub async fn response_up_to(response: &Response, max: f64, signal: Option<&AbortSignal>) -> Js<Option<String>> {
    Ok(body_up_to(&response.headers(), response.body(), max, signal, false).await?.map(Got::text))
}
