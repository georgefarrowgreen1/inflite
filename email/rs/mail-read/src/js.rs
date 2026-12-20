//! JavaScript string semantics, where the output has to match what the JS reader (email/src/read.js) gives: JS's
//! whitespace (`\s`, `trim()`), lengths and `slice()` counted in UTF-16 code units, and the JSON the Wasm hands back.
//!
//! A JS `slice(0, n)` can cut a surrogate pair in half and keep a lone high surrogate, which a Rust `String` can't
//! hold; [`JStr`] carries it beside the string, and the JSON writer writes it as the `\uD8xx` escape JSON.parse makes
//! it back into.

/// JS's `\s` (and what `trim()` takes off): WhiteSpace and LineTerminator, ECMA-262 §12.2 and §12.3.
pub fn is_ws(c: char) -> bool {
    matches!(
        c,
        '\t' | '\n' | '\u{b}' | '\u{c}' | '\r' | ' ' | '\u{a0}' | '\u{1680}' | '\u{2000}'..='\u{200a}'
            | '\u{2028}' | '\u{2029}' | '\u{202f}' | '\u{205f}' | '\u{3000}' | '\u{feff}'
    )
}

/// The same, on a UTF-16 code unit.
pub fn is_ws_unit(u: u16) -> bool {
    matches!(
        u,
        0x09..=0x0d | 0x20 | 0xa0 | 0x1680 | 0x2000..=0x200a | 0x2028 | 0x2029 | 0x202f | 0x205f | 0x3000 | 0xfeff
    )
}

/// A JS line terminator (where `.` stops, and `^`/`$` match with the m flag).
pub fn is_lt(c: char) -> bool {
    matches!(c, '\n' | '\r' | '\u{2028}' | '\u{2029}')
}

/// `s.trim()`
pub fn trim(s: &str) -> &str {
    s.trim_matches(is_ws)
}

/// `s.replace(/\s+/g, " ")`
pub fn collapse(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut in_ws = false;
    for c in s.chars() {
        if is_ws(c) {
            if !in_ws {
                out.push(' ');
            }
            in_ws = true;
        } else {
            out.push(c);
            in_ws = false;
        }
    }
    out
}

/// A string as JS has it: `s`, then (rarely) a lone high surrogate a `slice()` left at its end.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct JStr {
    pub s: String,
    pub tail: Option<u16>,
}

impl JStr {
    pub fn is_empty(&self) -> bool {
        self.s.is_empty() && self.tail.is_none()
    }
}

impl From<String> for JStr {
    fn from(s: String) -> Self {
        JStr { s, tail: None }
    }
}

/// `s.slice(0, n)`, n in UTF-16 code units.
pub fn slice(s: &str, n: usize) -> JStr {
    let mut units = 0usize;
    for (i, c) in s.char_indices() {
        let w = c.len_utf16();
        if units + w > n {
            let mut out = String::with_capacity(i);
            out.push_str(s.get(..i).unwrap_or_default());
            let tail = if w == 2 && units + 1 == n {
                let mut buf = [0u16; 2];
                c.encode_utf16(&mut buf).first().copied()
            } else {
                None
            };
            return JStr { s: out, tail };
        }
        units += w;
    }
    JStr { s: s.to_string(), tail: None }
}

/// The length of `s` in UTF-16 code units (`s.length`).
pub fn len16(s: &str) -> usize {
    s.chars().map(char::len_utf16).sum()
}

/// `String(v || "").replace(/[\x00-\x1f\x7f]+/g, " ").slice(0, n)`: read.js `line`.
pub fn line(v: &str, n: usize) -> JStr {
    let mut out = String::with_capacity(v.len().min(n.saturating_mul(4)));
    let mut units = 0usize;
    let mut in_ctl = false;
    for c in v.chars() {
        let ctl = c <= '\u{1f}' || c == '\u{7f}';
        if ctl && in_ctl {
            continue;
        }
        in_ctl = ctl;
        let c = if ctl { ' ' } else { c };
        let w = c.len_utf16();
        if units + w > n {
            let tail = if w == 2 && units + 1 == n {
                let mut buf = [0u16; 2];
                c.encode_utf16(&mut buf).first().copied()
            } else {
                None
            };
            return JStr { s: out, tail };
        }
        units += w;
        out.push(c);
    }
    JStr { s: out, tail: None }
}

/// db.js `cleanMessageId`: `(id || "").trim().replace(/^<|>$/g, "").replace(/[^\x21-\x7e]/g, "")`
pub fn clean_message_id(id: &str) -> String {
    let t = trim(id);
    let t = t.strip_prefix('<').unwrap_or(t);
    let t = t.strip_suffix('>').unwrap_or(t);
    t.chars().filter(|c| ('\x21'..='\x7e').contains(c)).collect()
}

/// ASCII case-insensitive `starts_with`, as JS's /i compares ASCII letters (non-unicode mode never folds a non-ASCII
/// character onto an ASCII one).
pub fn starts_ci(s: &str, prefix: &str) -> bool {
    s.len() >= prefix.len() && s.as_bytes().get(..prefix.len()).is_some_and(|b| b.eq_ignore_ascii_case(prefix.as_bytes()))
}

/// The same on code units.
pub fn starts_ci16(s: &[u16], prefix: &[u8]) -> bool {
    s.len() >= prefix.len()
        && s.iter().zip(prefix).all(|(&u, &p)| u < 0x80 && (u as u8).eq_ignore_ascii_case(&p))
}

/// JS's `\w` (ASCII), for `\b`.
pub fn is_word16(u: u16) -> bool {
    u < 0x80 && ((u as u8).is_ascii_alphanumeric() || u == b'_' as u16)
}

// ---------------------------------------------------------------------------------------------------------------------
// JSON, as JSON.parse reads it back
// ---------------------------------------------------------------------------------------------------------------------

pub struct Json {
    pub out: String,
}

impl Json {
    pub fn new(capacity: usize) -> Self {
        Json { out: String::with_capacity(capacity) }
    }

    pub fn raw(&mut self, s: &str) {
        self.out.push_str(s);
    }

    pub fn key(&mut self, k: &str) {
        let last = self.out.as_bytes().last().copied();
        if !matches!(last, Some(b'{') | Some(b'[') | None) {
            self.out.push(',');
        }
        self.out.push('"');
        self.out.push_str(k);
        self.out.push_str("\":");
    }

    pub fn comma(&mut self) {
        let last = self.out.as_bytes().last().copied();
        if !matches!(last, Some(b'{') | Some(b'[') | None) {
            self.out.push(',');
        }
    }

    pub fn str(&mut self, s: &str) {
        self.out.push('"');
        self.escaped(s);
        self.out.push('"');
    }

    pub fn jstr(&mut self, s: &JStr) {
        self.out.push('"');
        self.escaped(&s.s);
        if let Some(u) = s.tail {
            self.unit(u);
        }
        self.out.push('"');
    }

    /// A string that's code units: lone surrogates written as escapes.
    pub fn units(&mut self, s: &[u16]) {
        self.out.push('"');
        for r in char::decode_utf16(s.iter().copied()) {
            match r {
                Ok(c) => self.char(c),
                Err(e) => self.unit(e.unpaired_surrogate()),
            }
        }
        self.out.push('"');
    }

    pub fn opt_str(&mut self, s: Option<&str>) {
        match s {
            Some(s) => self.str(s),
            None => self.out.push_str("null"),
        }
    }

    pub fn num(&mut self, n: f64) {
        if n.is_finite() {
            if n.fract() == 0.0 && n.abs() < 9.0e15 {
                self.out.push_str(&(n as i64).to_string());
            } else {
                self.out.push_str(&n.to_string());
            }
        } else {
            self.out.push_str("null");
        }
    }

    pub fn bool(&mut self, b: bool) {
        self.out.push_str(if b { "true" } else { "false" });
    }

    fn unit(&mut self, u: u16) {
        // (no format!: a message of control characters writes one of these per character)
        const HEX: &[u8; 16] = b"0123456789abcdef";
        self.out.push_str("\\u");
        for shift in [12, 8, 4, 0] {
            self.out.push(char::from(HEX.get(usize::from((u >> shift) & 0xf)).copied().unwrap_or(b'0')));
        }
    }

    fn char(&mut self, c: char) {
        match c {
            '"' => self.out.push_str("\\\""),
            '\\' => self.out.push_str("\\\\"),
            '\n' => self.out.push_str("\\n"),
            '\r' => self.out.push_str("\\r"),
            '\t' => self.out.push_str("\\t"),
            c if c < ' ' => self.unit(c as u16),
            c => self.out.push(c),
        }
    }

    fn escaped(&mut self, s: &str) {
        let mut from = 0;
        for (i, b) in s.bytes().enumerate() {
            if b < 0x20 || b == b'"' || b == b'\\' {
                self.out.push_str(s.get(from..i).unwrap_or_default());
                self.char(b as char);
                from = i + 1;
            }
        }
        self.out.push_str(s.get(from..).unwrap_or_default());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slices_like_js() {
        assert_eq!(slice("ab😀", 3), JStr { s: "ab".into(), tail: Some(0xd83d) });
        assert_eq!(slice("ab😀", 4).s, "ab😀");
        assert_eq!(line("a\r\n\tb\u{7f}c", 998).s, "a b c");
        assert_eq!(clean_message_id("  <a b@c> "), "ab@c");
        assert_eq!(clean_message_id("<a@b> <c@d>"), "a@b><c@d");
        assert_eq!(collapse(" a \u{feff} b\u{85}"), " a b\u{85}");
    }
}
