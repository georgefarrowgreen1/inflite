//! today/src/mailhost.js: /mail/, a small page of this site's that frames Mail at its own address (untrusted mail
//! never shares an origin with Chat's key), and its stylesheet. Mail under the roof (mailroof.rs) is asked first.
use crate::api::SAFE;
use crate::js::{header, headers, response, Body, Env, Js};
use crate::mailroof::{mail_roof, origin_of, said};
use crate::text::is_js_space;
use url::Url;
use web_sys::{Request, Response};

/// `attr(s)`: &, <, >, " and ' as entities
fn attr(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            c => out.push(c),
        }
    }
    out
}

/// `pageHeaders(mail)`
pub fn page_headers(mail: &str) -> web_sys::Headers {
    let csp = format!("default-src 'self'; script-src 'self'; style-src 'self'; frame-src {mail}; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    headers(&[
        ("Content-Type", "text/html; charset=utf-8"),
        ("Content-Security-Policy", &csp),
        ("Strict-Transport-Security", "max-age=63072000; includeSubDomains"),
        ("X-Content-Type-Options", "nosniff"),
        ("Cross-Origin-Opener-Policy", "same-origin"),
        ("Referrer-Policy", "no-referrer"),
        ("X-Robots-Tag", "noindex"),
        ("Cache-Control", "no-cache, private"),
    ])
}

const HEAD: &str = r##"<!doctype html>
<html lang="en-GB" data-mail="{MAIL}" data-auth="{AUTH}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="color-scheme" content="light dark">
  <meta name="theme-color" content="#dde3fb" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#1b2860" media="(prefers-color-scheme: dark)">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
  <meta name="apple-mobile-web-app-title" content="InFlite">
  <meta name="format-detection" content="telephone=no">
  <title>Mail</title>
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="icon" href="/icon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/icon-180.png">
  <script src="/theme.js"></script>
  <link rel="stylesheet" href="/mail/host.css">
  <script src="/mailhost.js"></script>
</head>
<body>
  <header class="mh-bar">
    <button type="button" class="mh-back" aria-label="Back to Apps"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 4.5 7.5 12l7.5 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Apps</span></button>
"##;
const OWN: &str = r##"    <a class="mh-own" href="{PUBLIC}" target="_blank" rel="noopener">Open Mail on Its Own<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M14 4.5h5.5V10M19.5 4.5 11 13M17 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 4 18.5v-10A1.5 1.5 0 0 1 5.5 7H10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></a>"##;
const TAIL: &str = r##"  </header>
  <iframe class="mh-frame" name="ifl-mail" title="Mail" allow="clipboard-write; web-share"></iframe>
</body>
</html>
"##;

/// `hostPage(mail, auth, standalone)`
pub fn host_page(mail: &str, auth: &str, standalone: bool) -> String {
    let public_mail = if mail == "https://email.inflite.ai" { "https://inflite.ai/mail/standalone/".to_string() } else { format!("{mail}/") };
    // (the two attributes are filled in one at a time, so an address that itself says {AUTH} isn't filled twice)
    let (before, after) = HEAD.split_once("{MAIL}").unwrap_or((HEAD, ""));
    let (between, rest) = after.split_once("{AUTH}").unwrap_or((after, ""));
    let mut out = format!("{before}{}{between}{}{rest}", attr(mail), attr(auth));
    out.push_str("    <h1 class=\"mh-t\">Mail</h1>\n    ");
    if !standalone {
        let (a, b) = OWN.trim_start().split_once("{PUBLIC}").unwrap_or((OWN, ""));
        out.push_str(a);
        out.push_str(&attr(&public_mail));
        out.push_str(b);
    }
    out.push('\n');
    out.push_str(TAIL);
    out
}

/// The page's look
pub const HOST_CSS: &str = r##"@view-transition { navigation: auto; }
:root { color-scheme: light dark; --mh-bg: #dde3fb; --mh-ink: #11131c; --mh-ink-2: rgba(60, 60, 67, 0.62); --mh-tint: #086b5c; --mh-panel: rgba(255, 255, 255, 0.9);
  --mh-line: rgba(60, 60, 67, 0.14); --mh-font: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", system-ui, sans-serif; }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { --mh-bg: #1b2860; --mh-ink: #f4f5fa; --mh-ink-2: rgba(235, 235, 245, 0.62); --mh-tint: #5fe0c9; --mh-panel: rgba(56, 58, 74, 0.72); --mh-line: rgba(235, 235, 245, 0.12); }
}
:root[data-theme="dark"] { color-scheme: dark; --mh-bg: #1b2860; --mh-ink: #f4f5fa; --mh-ink-2: rgba(235, 235, 245, 0.62); --mh-tint: #5fe0c9; --mh-panel: rgba(56, 58, 74, 0.72); --mh-line: rgba(235, 235, 245, 0.12); }
:root[data-theme="light"] { color-scheme: light; }
html { height: 100%; touch-action: manipulation; -webkit-text-size-adjust: 100%; }
*, *::before, *::after { box-sizing: border-box; }
body { display: flex; flex-direction: column; height: 100%; margin: 0; overflow: hidden; background: var(--mh-bg); color: var(--mh-ink); font: 16px/1.25 var(--mh-font); -webkit-font-smoothing: antialiased; }
.mh-bar { flex: none; display: flex; align-items: center; gap: 8px; min-height: 52px;
  padding: calc(env(safe-area-inset-top, 0px) + 4px) max(12px, env(safe-area-inset-right, 0px)) 4px max(12px, env(safe-area-inset-left, 0px)); }
.mh-back, .mh-own { display: inline-flex; align-items: center; gap: 2px; min-height: 44px; margin: 0; border: 0; border-radius: 999px; font: 600 16px/1 var(--mh-font);
  color: var(--mh-tint); cursor: pointer; text-decoration: none; -webkit-tap-highlight-color: transparent; transition: transform 0.2s; }
.mh-back { flex: none; padding: 0 14px 0 8px; background: var(--mh-panel); box-shadow: 0 0 0 0.5px var(--mh-line), 0 6px 14px -8px rgba(20, 30, 70, 0.35); }
.mh-own { flex: none; gap: 5px; padding: 0 4px; font-size: 15px; white-space: nowrap; }
.mh-back svg { width: 20px; height: 20px; }
.mh-own svg { flex: none; width: 17px; height: 17px; }
.mh-back:active, .mh-own:active { transform: scale(0.94); }
.mh-back:focus-visible, .mh-own:focus-visible { outline: 2px solid var(--mh-tint); outline-offset: 2px; }
.mh-t { flex: 1 1 auto; min-width: 0; margin: 0; overflow: hidden; font-size: 17px; font-weight: 700; letter-spacing: -0.2px; text-align: center; text-overflow: ellipsis; white-space: nowrap; }
.mh-frame { display: block; flex: 1 1 auto; width: 100%; min-height: 0; margin: 0 0 env(safe-area-inset-bottom, 0px); border: 0; background: transparent; color-scheme: normal; }
@media (max-width: 359px) { .mh-t { visibility: hidden; } .mh-back { padding-right: 12px; } .mh-own { font-size: 14px; } }
@media (prefers-reduced-motion: reduce) { .mh-back, .mh-own { transition: none; } }
"##;

/// (a short fingerprint of the look, for If-None-Match: it changes only with a deploy)
fn tag() -> String {
    let mut h: u32 = 7;
    for c in HOST_CSS.chars() {
        let mut units = [0u16; 2];
        h = h.wrapping_mul(31).wrapping_add(c.encode_utf16(&mut units)[0] as u32);
    }
    let mut digits = Vec::new();
    loop {
        let d = (h % 36) as u8;
        digits.push(if d < 10 { b'0' + d } else { b'a' + d - 10 });
        h /= 36;
        if h == 0 {
            break;
        }
    }
    digits.reverse();
    format!("\"mh-{}\"", String::from_utf8_lossy(&digits))
}

/// `mailPage(request, env)`
pub async fn mail_page(request: &Request, env: &Env, url: &Url) -> Js<Response> {
    if let Some(roofed) = mail_roof(request, env, url).await? {
        return Ok(roofed);
    }
    let method = request.method();
    let p = url.path();
    if !matches!(p, "/mail" | "/mail/" | "/mail/standalone/" | "/mail/host.css") {
        return said(404, "Not found.", &[]);
    }
    if method != "GET" && method != "HEAD" {
        return said(405, "Mail’s page doesn’t do that.", &[("Allow", "GET, HEAD")]);
    }
    if p == "/mail" {
        let location = format!("/mail/{}", crate::hub::search(url));
        let mut pairs = vec![("Location", location.as_str())];
        pairs.extend(SAFE);
        return response(Body::None, 301, None, &headers(&pairs));
    }
    if p == "/mail/host.css" {
        let tag = tag();
        let weak = format!("W/{tag}");
        let h = headers(&[("Content-Type", "text/css; charset=utf-8"), ("Cache-Control", "no-cache"), ("ETag", &tag), ("X-Content-Type-Options", "nosniff")]);
        // Compression can turn the origin ETag into a weak validator. GET and HEAD use weak comparison.
        if let Some(v) = header(&request.headers(), "If-None-Match") {
            // validators.split(/\s*,\s*/)
            if v == "*" || v.split(',').enumerate().any(|(i, t)| {
                // (the first part keeps its leading space and the last its trailing space: only the spaces around
                // commas are split off)
                let n = v.matches(',').count();
                let t = if i > 0 { t.trim_start_matches(is_js_space) } else { t };
                let t = if i < n { t.trim_end_matches(is_js_space) } else { t };
                t == tag || t == weak
            }) {
                return response(Body::None, 304, None, &h);
            }
        }
        return response(if method == "HEAD" { Body::None } else { Body::Text(HOST_CSS.to_string()) }, 200, None, &h);
    }
    let (Some(mail), Some(auth)) = (origin_of(env.str("MAIL_ORIGIN")), origin_of(env.str("AUTH_ORIGIN"))) else {
        return said(503, "Mail isn’t ready here yet.", &[]);
    };
    // /^\/mail\/standalone\/?$/ (here always with its slash)
    let standalone = p == "/mail/standalone/";
    let body = if method == "HEAD" { Body::None } else { Body::Text(host_page(&mail, &auth, standalone)) };
    response(body, 200, None, &page_headers(&mail))
}

#[cfg(test)]
mod tests {
    #[test]
    fn tag() {
        assert_eq!(super::tag(), "\"mh-17f2idd\"");
    }
}
