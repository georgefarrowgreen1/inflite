//! The few string rules of JavaScript the JS Worker relies on, written out: `trim()` and `\s` (JS whitespace, not
//! Rust's), `.length` (UTF-16 code units), `\w`/`\b` (ASCII), `decodeURIComponent`, `Number(string)`, and the
//! character-class tests the JS writes as regular expressions (`/^[A-Za-z0-9_-]{1,80}$/` and the like).

/// JS WhiteSpace and LineTerminator: what `trim()`, `\s` and `Number()` skip.
pub fn is_js_space(c: char) -> bool {
    matches!(
        c,
        '\t' | '\n' | '\u{b}' | '\u{c}' | '\r' | ' ' | '\u{a0}' | '\u{1680}' | '\u{2000}'..='\u{200a}'
            | '\u{2028}' | '\u{2029}' | '\u{202f}' | '\u{205f}' | '\u{3000}' | '\u{feff}'
    )
}

pub fn trim(s: &str) -> &str {
    s.trim_matches(is_js_space)
}

/// `s.length`: UTF-16 code units.
pub fn js_len(s: &str) -> usize {
    s.chars().map(char::len_utf16).sum()
}

/// `\w` without the u flag.
pub fn is_word(b: u8) -> bool {
    b.is_ascii_alphanumeric() || b == b'_'
}

/// `/^[set]{min,max}$/`, the set given as a byte test (ASCII sets only).
pub fn all_in(s: &str, min: usize, max: usize, set: impl Fn(u8) -> bool) -> bool {
    let n = s.len();
    n >= min && n <= max && s.bytes().all(set)
}

pub fn token_char(b: u8) -> bool {
    b.is_ascii_alphanumeric() || b == b'_' || b == b'-'
}

pub fn digits(s: &str, min: usize, max: usize) -> bool {
    all_in(s, min, max, |b| b.is_ascii_digit())
}

pub fn lower_hex(b: u8) -> bool {
    b.is_ascii_digit() || (b'a'..=b'f').contains(&b)
}

/// `/[\u0000-\u001f\u007f]/.test(s)`
pub fn has_control(s: &str) -> bool {
    s.bytes().any(|b| b < 0x20 || b == 0x7f)
}

/// ASCII case-insensitive `startsWith` (a regular expression's `i` flag, for ASCII patterns).
pub fn starts_with_ci(s: &str, prefix: &str) -> bool {
    s.len() >= prefix.len() && s.as_bytes()[..prefix.len()].eq_ignore_ascii_case(prefix.as_bytes())
}

/// `\b` after a matched ASCII prefix that ends in a word character: the next byte is not a word character.
pub fn boundary_after(s: &str, at: usize) -> bool {
    s.as_bytes().get(at).map_or(true, |&b| !is_word(b))
}

/// `decodeURIComponent`: `None` where it throws (a malformed escape, or bytes that aren't UTF-8).
pub fn decode_uri_component(s: &str) -> Option<String> {
    if !s.contains('%') {
        return Some(s.to_string());
    }
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' {
            let hi = b.get(i + 1).and_then(|&c| (c as char).to_digit(16))?;
            let lo = b.get(i + 2).and_then(|&c| (c as char).to_digit(16))?;
            out.push((hi * 16 + lo) as u8);
            i += 3;
        } else {
            out.push(b[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

/// `Number(s)` for a string (StringToNumber): JS whitespace trimmed, "" is 0, 0x/0o/0b integers, Infinity, and
/// decimal literals; anything else is NaN.
pub fn js_number(s: &str) -> f64 {
    let t = trim(s);
    if t.is_empty() {
        return 0.0;
    }
    let radix = match t.get(..2) {
        Some("0x") | Some("0X") => 16,
        Some("0o") | Some("0O") => 8,
        Some("0b") | Some("0B") => 2,
        _ => 0,
    };
    if radix != 0 {
        let rest = &t[2..];
        if rest.is_empty() || !rest.chars().all(|c| c.is_digit(radix)) {
            return f64::NAN;
        }
        return rest.chars().fold(0.0, |acc, c| acc * radix as f64 + c.to_digit(radix).unwrap_or(0) as f64);
    }
    let (sign, body) = match t.as_bytes()[0] {
        b'+' => (1.0, &t[1..]),
        b'-' => (-1.0, &t[1..]),
        _ => (1.0, t),
    };
    if body == "Infinity" {
        return sign * f64::INFINITY;
    }
    // StrUnsignedDecimalLiteral: digits [. digits] [e[+-]digits], or . digits [e…]
    let bytes = body.as_bytes();
    let mut i = 0;
    let int_start = i;
    while i < bytes.len() && bytes[i].is_ascii_digit() {
        i += 1;
    }
    let int_digits = i - int_start;
    let mut frac_digits = 0;
    if i < bytes.len() && bytes[i] == b'.' {
        i += 1;
        let f = i;
        while i < bytes.len() && bytes[i].is_ascii_digit() {
            i += 1;
        }
        frac_digits = i - f;
    }
    if int_digits == 0 && frac_digits == 0 {
        return f64::NAN;
    }
    if i < bytes.len() && (bytes[i] == b'e' || bytes[i] == b'E') {
        i += 1;
        if i < bytes.len() && (bytes[i] == b'+' || bytes[i] == b'-') {
            i += 1;
        }
        let e = i;
        while i < bytes.len() && bytes[i].is_ascii_digit() {
            i += 1;
        }
        if i == e {
            return f64::NAN;
        }
    }
    if i != bytes.len() {
        return f64::NAN;
    }
    // Rust's parser takes exactly this grammar (it would also take "inf"/"nan", excluded above).
    body.parse::<f64>().map(|v| sign * v).unwrap_or(f64::NAN)
}

/// `Number(x).toString()` for a number, as JS writes it.
pub fn js_number_string(n: f64) -> String {
    if n == 0.0 {
        return "0".to_string();
    }
    let mut buf = ryu_js::Buffer::new();
    buf.format(n).to_string()
}

const B64: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/// base64url without padding (`btoa(...).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")`).
pub fn base64url(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let n = chunk.iter().enumerate().fold(0u32, |acc, (i, &b)| acc | (b as u32) << (16 - 8 * i));
        let len = chunk.len() + 1;
        for i in 0..len {
            out.push(B64[((n >> (18 - 6 * i)) & 63) as usize] as char);
        }
    }
    out
}

pub fn push_json_char(out: &mut String, c: char) {
    match c {
        '"' => out.push_str("\\\""),
        '\\' => out.push_str("\\\\"),
        '\u{8}' => out.push_str("\\b"),
        '\u{c}' => out.push_str("\\f"),
        '\n' => out.push_str("\\n"),
        '\r' => out.push_str("\\r"),
        '\t' => out.push_str("\\t"),
        c if (c as u32) < 0x20 => {
            out.push_str("\\u00");
            out.push(HEX[(c as usize) >> 4] as char);
            out.push(HEX[(c as usize) & 15] as char);
        }
        c => out.push(c),
    }
}

pub const HEX: &[u8; 16] = b"0123456789abcdef";

/// One UTF-8 decoder as `new TextDecoder()` is: a leading BOM dropped, malformed bytes as U+FFFD (Rust's lossy
/// decoding replaces the same maximal subparts the WHATWG decoder does), fed in pieces with `stream: true`.
#[derive(Default)]
pub struct Utf8Stream {
    pending: Vec<u8>,
    started: bool,
}

impl Utf8Stream {
    pub fn push(&mut self, bytes: &[u8], out: &mut String) {
        self.pending.extend_from_slice(bytes);
        self.drain(out, false);
    }
    pub fn finish(&mut self, out: &mut String) {
        self.drain(out, true);
    }
    fn drain(&mut self, out: &mut String, last: bool) {
        if !self.started {
            if self.pending.len() < 3 && b"\xEF\xBB\xBF".starts_with(&self.pending) && !last {
                return;
            }
            self.started = true;
            if self.pending.starts_with(b"\xEF\xBB\xBF") {
                self.pending.drain(..3);
            }
        }
        let mut at = 0;
        loop {
            match std::str::from_utf8(&self.pending[at..]) {
                Ok(s) => {
                    out.push_str(s);
                    at = self.pending.len();
                    break;
                }
                Err(e) => {
                    let good = e.valid_up_to();
                    // valid_up_to is a char boundary by definition
                    out.push_str(std::str::from_utf8(&self.pending[at..at + good]).unwrap_or_default());
                    at += good;
                    match e.error_len() {
                        Some(n) => {
                            out.push('\u{fffd}');
                            at += n;
                        }
                        None => {
                            if last {
                                out.push('\u{fffd}');
                                at = self.pending.len();
                            }
                            break;
                        }
                    }
                }
            }
        }
        self.pending.drain(..at);
    }
}

/// A whole body as `TextDecoder().decode(bytes)`.
pub fn decode_utf8(bytes: &[u8]) -> String {
    let mut d = Utf8Stream::default();
    let mut out = String::with_capacity(bytes.len());
    d.push(bytes, &mut out);
    d.finish(&mut out);
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn numbers() {
        assert_eq!(js_number(""), 0.0);
        assert_eq!(js_number(" 0.5 "), 0.5);
        assert!(js_number("inf").is_nan());
        assert!(js_number("1e").is_nan());
        assert_eq!(js_number("0x10"), 16.0);
        assert_eq!(js_number("-Infinity"), f64::NEG_INFINITY);
        assert_eq!(js_number(".5"), 0.5);
        assert_eq!(js_number("5."), 5.0);
        assert!(js_number("-0x10").is_nan());
    }
    #[test]
    fn b64() {
        assert_eq!(base64url(b"{}"), "e30");
        assert_eq!(base64url(b"{\"country\":\"GB\"}"), "eyJjb3VudHJ5IjoiR0IifQ");
    }
    #[test]
    fn utf8() {
        assert_eq!(decode_utf8(&[0xc3, 0xa9, 0xc3]), "é\u{fffd}");
        assert_eq!(decode_utf8(b"\xEF\xBB\xBF{}"), "{}");
        let mut d = Utf8Stream::default();
        let mut s = String::new();
        for b in "é🙂".bytes() {
            d.push(&[b], &mut s);
        }
        d.finish(&mut s);
        assert_eq!(s, "é🙂");
    }
    #[test]
    fn uri() {
        assert_eq!(decode_uri_component("/a%2Fb").as_deref(), Some("/a/b"));
        assert_eq!(decode_uri_component("/bad%ZZ"), None);
        assert_eq!(decode_uri_component("%C3"), None);
    }
}
