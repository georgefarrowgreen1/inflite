//! The Wasm exports (wasm-bindgen --target web), for email/src/read-rs.js

use crate::read::{Input, read};
use js_sys::{Array, Uint8Array};
use wasm_bindgen::prelude::*;

/// → [the Read as JSON (attachments without their content), then each attachment's content, in order]
#[wasm_bindgen]
pub fn read_message(raw: &[u8], envelope_from: &str, id: &str, domain: &str, now: f64) -> Result<Array, JsError> {
    let r = read(&Input { raw, envelope_from, id, domain, now }).map_err(|e| JsError::new(&e.0))?;
    let out = Array::new();
    out.push(&JsValue::from_str(&r.to_json()));
    for a in &r.attachments {
        out.push(&Uint8Array::from(a.content.as_slice()));
    }
    Ok(out)
}

/// The same Read as one object through serde-wasm-bindgen (strings as Rust has them: a lone surrogate a JS slice
/// leaves isn't kept), for measuring the two crossings against each other
#[cfg(feature = "swb")]
#[wasm_bindgen]
pub fn read_message_swb(raw: &[u8], envelope_from: &str, id: &str, domain: &str, now: f64) -> Result<JsValue, JsError> {
    let r = read(&Input { raw, envelope_from, id, domain, now }).map_err(|e| JsError::new(&e.0))?;
    serde_wasm_bindgen::to_value(&swb::Out::from(&r)).map_err(|e| JsError::new(&e.to_string()))
}

/// Reads, and returns nothing of the Read: what the two crossings above cost is each one's time less this one's
#[cfg(feature = "swb")]
#[wasm_bindgen]
pub fn read_message_none(raw: &[u8], envelope_from: &str, id: &str, domain: &str, now: f64) -> Result<u32, JsError> {
    let r = read(&Input { raw, envelope_from, id, domain, now }).map_err(|e| JsError::new(&e.0))?;
    Ok(u32::try_from(r.attachments.len()).unwrap_or(u32::MAX))
}

#[cfg(feature = "swb")]
mod swb {
    use crate::read::Read;
    use serde::Serialize;

    #[derive(Serialize)]
    pub struct Person<'a> {
        name: &'a str,
        email: &'a str,
    }

    #[derive(Serialize)]
    #[serde(rename_all = "camelCase")]
    pub struct Att<'a> {
        id: &'a str,
        filename: &'a str,
        #[serde(rename = "type")]
        mime_type: &'a str,
        size: usize,
        content_id: Option<&'a str>,
        disposition: &'a str,
        method: Option<&'a str>,
        #[serde(with = "serde_bytes")]
        content: &'a [u8],
    }

    #[derive(Serialize)]
    #[serde(rename_all = "camelCase")]
    pub struct Out<'a> {
        subject: &'a str,
        references: &'a str,
        from: Person<'a>,
        to: Vec<Person<'a>>,
        cc: Vec<Person<'a>>,
        reply_to: Option<&'a str>,
        message_id: &'a str,
        own_id: bool,
        in_reply_to: &'a str,
        date: f64,
        text: &'a str,
        html: &'a str,
        attachments: Vec<Att<'a>>,
        snippet: String,
        unsub: Option<&'a str>,
        unsub_post: u8,
        bulk: bool,
        from_name: &'a str,
        auth_results: &'a [String],
    }

    impl<'a> From<&'a Read> for Out<'a> {
        fn from(r: &'a Read) -> Self {
            let p = |p: &'a crate::read::Person| Person { name: &p.name.s, email: &p.email.s };
            Out {
                subject: &r.subject.s,
                references: &r.references.s,
                from: p(&r.from),
                to: r.to.iter().map(p).collect(),
                cc: r.cc.iter().map(p).collect(),
                reply_to: r.reply_to.as_ref().map(|s| s.s.as_str()),
                message_id: &r.message_id,
                own_id: r.own_id,
                in_reply_to: &r.in_reply_to,
                date: r.date,
                text: &r.text,
                html: &r.html,
                attachments: r
                    .attachments
                    .iter()
                    .map(|a| Att {
                        id: &a.id,
                        filename: &a.filename.s,
                        mime_type: &a.mime_type.s,
                        size: a.size,
                        content_id: a.content_id.as_deref(),
                        disposition: &a.disposition,
                        method: a.method.as_deref(),
                        content: &a.content,
                    })
                    .collect(),
                snippet: String::from_utf16_lossy(&r.snippet),
                unsub: r.unsub.as_ref().map(|s| s.s.as_str()),
                unsub_post: u8::from(r.unsub_post),
                bulk: r.bulk,
                from_name: &r.from_name,
                auth_results: &r.auth_results,
            }
        }
    }
}
