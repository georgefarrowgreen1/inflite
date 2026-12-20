//! today/src/not-found.js and shared/not-found.js's `documentRequest`: InFlite's one missing page, from the assets'
//! /404, with its links made absolute; for browser documents only, never for files or machine answers.
use crate::body::response_up_to;
use crate::js::{any, as_response, call_fetch, cancel_body, header, headers, object, request as new_request, response, timeout_signal, type_error, Body, Env, Js};
use crate::text::{decode_uri_component, is_word, js_number, trim};
use crate::upstream::fetch_upstream;
use url::Url;
use wasm_bindgen::prelude::*;
use web_sys::{Request, Response};

/// `documentRequest(request)`: a browser asking for a page
pub fn document_request(request: &Request) -> bool {
    let m = request.method();
    if m != "GET" && m != "HEAD" {
        return false;
    }
    let h = request.headers();
    if header(&h, "Sec-Fetch-Dest").is_some_and(|d| d != "document" && d != "iframe") {
        return false;
    }
    if header(&h, "Sec-Fetch-Mode").is_some_and(|m| m != "navigate") {
        return false;
    }
    let accept = header(&h, "Accept").unwrap_or_default();
    let accepts = accept.split(',').any(|part| {
        let part = trim(part).to_lowercase();
        let mut it = part.split(';');
        let kind = trim(it.next().unwrap_or(""));
        let q = it.map(trim).find(|p| p.starts_with("q="));
        (kind == "text/html" || kind == "application/xhtml+xml") && q.is_none_or(|q| js_number(&q[2..]) > 0.0)
    });
    if !accepts {
        return false;
    }
    let Some(path) = Url::parse(&request.url()).ok().and_then(|u| decode_uri_component(u.path())) else {
        return false;
    };
    // /(?:^|\/)(?:api|roof|parts|body|cdn-cgi|_[^/]*|\.[^/]*)(?:\/|$)/i
    let reserved = path.split('/').any(|seg| {
        ["api", "roof", "parts", "body", "cdn-cgi"].iter().any(|r| seg.eq_ignore_ascii_case(r)) || seg.starts_with('_') || seg.starts_with('.')
    });
    if reserved {
        return false;
    }
    let file = path.rsplit('/').next().unwrap_or("");
    !file.contains('.') || {
        let l = file.len();
        (l >= 5 && file.as_bytes()[l - 5..].eq_ignore_ascii_case(b".html")) || (l >= 4 && file.as_bytes()[l - 4..].eq_ignore_ascii_case(b".htm"))
    }
}

/// `text.replace(/\b(href|src)="\/(?!\/)([^"]*)"/g, (_, attr, path) => `${attr}="${origin}/${path}"`)`
pub fn absolute_links(text: &str, origin: &str) -> String {
    let b = text.as_bytes();
    let mut out = String::with_capacity(text.len() + 256);
    let mut copied = 0;
    let mut i = 0;
    while i < b.len() {
        let mut matched = false;
        if i == 0 || !is_word(b[i - 1]) {
            for attr in ["href", "src"] {
                let open = attr.len() + 3; // attr="/
                if b[i..].starts_with(attr.as_bytes()) && b[i + attr.len()..].starts_with(b"=\"/") && b.get(i + open) != Some(&b'/') {
                    if let Some(close) = text[i + open..].find('"') {
                        out.push_str(&text[copied..i]);
                        out.push_str(attr);
                        out.push_str("=\"");
                        out.push_str(origin);
                        out.push('/');
                        out.push_str(&text[i + open..i + open + close]);
                        out.push('"');
                        i += open + close + 1;
                        copied = i;
                        matched = true;
                        break;
                    }
                }
            }
        }
        if !matched {
            i += 1;
        }
    }
    out.push_str(&text[copied..]);
    out
}

/// `renderNotFound(request, env)`
pub async fn render_not_found(request: &Request, env: &Env) -> Js<Response> {
    let origin = Url::parse(&request.url()).map_err(|_| type_error("Invalid URL"))?.origin().ascii_serialization();
    let signal = any(&[&request.signal(), &timeout_signal(1500)]);
    let assets = env.raw("ASSETS");
    let init = object(&[("method", &JsValue::from_str(&request.method()))]);
    let asset = fetch_upstream(move |u, i| new_request(u, i).and_then(|r| call_fetch(&assets, &r)), format!("{origin}/404"), init, Some(&signal), 1500.0).await?;
    let asset = as_response(asset).ok_or_else(|| type_error("not a Response"))?;
    let html_type = header(&asset.headers(), "Content-Type").is_some_and(|t| t.starts_with("text/html"));
    if !(asset.status() == 200 || asset.status() == 404) || !html_type {
        cancel_body(&asset);
        return Err(type_error("404 asset unavailable"));
    }
    let body = if request.method() == "HEAD" {
        cancel_body(&asset);
        Body::None
    } else {
        let text = response_up_to(&asset, 64.0 * 1024.0, Some(&signal)).await?.ok_or_else(|| type_error("404 asset unavailable"))?;
        Body::Text(absolute_links(&text, &origin))
    };
    let csp = format!("default-src 'none'; script-src 'self' {origin}; style-src 'self' {origin}; img-src 'self' {origin}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'");
    response(
        body,
        404,
        None,
        &headers(&[
            ("Content-Type", "text/html; charset=utf-8"),
            ("Cache-Control", "no-store"),
            ("X-Inflite-Error", "404"),
            ("X-Robots-Tag", "noindex"),
            ("X-Content-Type-Options", "nosniff"),
            ("Referrer-Policy", "strict-origin-when-cross-origin"),
            ("Vary", "Accept, Sec-Fetch-Dest, Sec-Fetch-Mode"),
            ("Content-Security-Policy", &csp),
        ]),
    )
}

/// `withLocalNotFound(request, env, response)`
pub async fn with_local_not_found(request: &Request, env: &Env, res: JsValue) -> JsValue {
    let Some(r) = res.dyn_ref::<Response>() else { return res };
    if r.status() != 404 || header(&r.headers(), "X-Inflite-Error").as_deref() == Some("404") || !document_request(request) {
        return res;
    }
    match render_not_found(request, env).await {
        Ok(replacement) => {
            cancel_body(r);
            replacement.into()
        }
        Err(_) => res,
    }
}

use wasm_bindgen::JsCast;

#[cfg(test)]
mod tests {
    use super::absolute_links;
    #[test]
    fn links() {
        let o = "https://inflite.ai";
        assert_eq!(absolute_links(r#"<a href="/">x</a><img src="/404.js">"#, o), r#"<a href="https://inflite.ai/">x</a><img src="https://inflite.ai/404.js">"#);
        assert_eq!(absolute_links(r#"<a href="//cdn/x"> data-src="/a" xsrc="/b" src="/c"#, o), r#"<a href="//cdn/x"> data-src="https://inflite.ai/a" xsrc="/b" src="/c"#);
        assert_eq!(absolute_links("src=\"/a\"href=\"/b\"", o), "src=\"https://inflite.ai/a\"href=\"https://inflite.ai/b\"");
    }
}
