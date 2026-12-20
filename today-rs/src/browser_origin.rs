//! shared/browser-origin.js: what a browser says of where a request came from.
use crate::js::header;
use url::Url;
use web_sys::Request;

/// `sameOriginPost(request)`: a same-origin beacon may omit Origin, or send "null" under no-referrer
pub fn same_origin_post(request: &Request) -> bool {
    let h = request.headers();
    let site = header(&h, "Sec-Fetch-Site");
    let origin = header(&h, "Origin");
    if site.as_deref().is_some_and(|s| s != "same-origin") {
        return false;
    }
    match origin.as_deref() {
        None | Some("null") => site.as_deref() == Some("same-origin"),
        Some(o) => Url::parse(&request.url()).is_ok_and(|u| u.origin().ascii_serialization() == o),
    }
}

/// `sameOriginAPI(request, origin)`: direct browser reads may omit Origin; when given, both signals must agree
pub fn same_origin_api(request: &Request, origin: &str) -> bool {
    let m = request.method();
    let read = m == "GET" || m == "HEAD";
    let h = request.headers();
    let site = header(&h, "Sec-Fetch-Site");
    let source = header(&h, "Origin");
    let site_ok = match site.as_deref() {
        None | Some("same-origin") => true,
        Some("none") => read,
        _ => false,
    };
    site_ok && (source.as_deref() == Some(origin) || (read && source.is_none()))
}
