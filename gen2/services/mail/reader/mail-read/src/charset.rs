//! Text decoding as postal-mime 4 does it (its decode-strings.js: resolveLabel, decodeCharset, decodeText,
//! decodeUtf8OrWindows1252), on encoding_rs, which implements the same WHATWG Encoding Standard TextDecoder does.

use encoding_rs::{Encoding, REPLACEMENT, UTF_16BE, UTF_16LE, UTF_8, WINDOWS_1252, X_USER_DEFINED};

/// What a charset label resolves to
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Label {
    Enc(&'static Encoding),
    /// `utf-16`, which leaves the byte order to a byte order mark (little endian without one)
    Utf16,
}

const CHARSET_ALIASES: &[(&str, &str)] = &[
    ("iso88598i", "iso-8859-8"),
    ("iso88598e", "iso-8859-8"),
    ("shiftjis", "shift_jis"),
    ("windows31j", "shift_jis"),
    ("mskanji", "shift_jis"),
    ("eucjp", "euc-jp"),
    ("iso2022jp", "iso-2022-jp"),
    ("iso2022jp1", "iso-2022-jp"),
    ("iso2022jp2", "iso-2022-jp"),
    ("junet", "iso-2022-jp"),
    ("euckr", "euc-kr"),
    ("uhc", "euc-kr"),
    ("tis620", "windows-874"),
];

const CODE_PAGES: &[(&str, &str)] = &[
    ("932", "shift_jis"),
    ("936", "gbk"),
    ("949", "euc-kr"),
    ("950", "big5"),
    ("874", "windows-874"),
    ("51932", "euc-jp"),
    ("50220", "iso-2022-jp"),
    ("50221", "iso-2022-jp"),
    ("50222", "iso-2022-jp"),
];

fn lookup(table: &[(&str, &'static str)], key: &str) -> Option<&'static str> {
    table.iter().find(|(k, _)| *k == key).map(|(_, v)| *v)
}

/// A label of the Encoding Standard, but for the UTF-16 family (postal-mime's ENCODING_LABELS)
fn standard(label: &str) -> Option<&'static Encoding> {
    // (encoding_rs trims and folds case itself; the labels here are trimmed and lower case already)
    let e = Encoding::for_label(label.as_bytes())?;
    (e != UTF_16LE && e != UTF_16BE).then_some(e)
}

/// postal-mime `normalizeCharset`: an x-, x-ms- or cs- prefix off, and every separator
fn normalize(label: &str) -> String {
    let rest = label
        .strip_prefix("x-ms-")
        .or_else(|| label.strip_prefix("x-"))
        .or_else(|| label.strip_prefix("cs"))
        .unwrap_or(label);
    rest.chars().filter(|&c| !(crate::js::is_ws(c) || c == '.' || c == '_' || c == '-')).collect()
}

/// postal-mime `resolveLabel` (a missing label is utf8)
pub fn resolve(charset: Option<&str>) -> Option<Label> {
    let label = crate::js::trim(charset.unwrap_or("utf8")).to_lowercase();
    if let Some(e) = standard(&label) {
        return Some(Label::Enc(e));
    }
    match label.as_str() {
        "utf-16" | "utf16" | "utf_16" => return Some(Label::Utf16),
        "utf-16le" => return Some(Label::Enc(UTF_16LE)),
        "utf-16be" => return Some(Label::Enc(UTF_16BE)),
        _ => {}
    }
    let n = normalize(&label);
    let code_page = ["cp", "windows", "ms", "ibm"]
        .iter()
        .find_map(|p| n.strip_prefix(p))
        .filter(|d| !d.is_empty() && d.bytes().all(|b| b.is_ascii_digit()))
        .and_then(|d| lookup(CODE_PAGES, d));
    let alias = code_page.or_else(|| lookup(CHARSET_ALIASES, &n)).unwrap_or(&n);
    standard(alias).map(Label::Enc)
}

/// TextDecoder's decode: the encoding's own byte order mark, if the bytes start with one, left out
fn decode_with(e: &'static Encoding, bytes: &[u8]) -> String {
    if e == REPLACEMENT {
        // (the replacement encoding: one U+FFFD for any bytes at all)
        return if bytes.is_empty() { String::new() } else { "\u{FFFD}".to_string() };
    }
    e.decode_with_bom_removal(bytes).0.into_owned()
}

/// postal-mime `decodeUtf8OrWindows1252`: UTF-8 where the bytes are well formed UTF-8, windows-1252 otherwise.
/// `keep_bom`: a header line's decoder keeps a UTF-8 byte order mark
pub fn utf8_or_1252(bytes: &[u8], keep_bom: bool) -> String {
    match std::str::from_utf8(bytes) {
        Ok(s) if keep_bom => s.to_string(),
        Ok(s) => s.strip_prefix('\u{FEFF}').unwrap_or(s).to_string(),
        Err(_) => decode_with(WINDOWS_1252, bytes),
    }
}

/// postal-mime `decodeCharset`: in the named charset, or, for a label it doesn't know, as `utf8_or_1252`
pub fn decode_charset(bytes: &[u8], charset: &str) -> String {
    match resolve(Some(charset)) {
        Some(Label::Enc(e)) => decode_with(e, bytes),
        Some(Label::Utf16) => {
            let e = if bytes.starts_with(&[0xfe, 0xff]) { UTF_16BE } else { UTF_16LE };
            decode_with(e, bytes)
        }
        None => utf8_or_1252(bytes, false),
    }
}

/// postal-mime `sniffHtmlCharset`: the charset an html document names in a `<meta>` in its first 1024 bytes
fn sniff_html(bytes: &[u8]) -> Option<String> {
    let head = UTF_8.decode_without_bom_handling(bytes.get(..1024).unwrap_or(bytes)).0.to_lowercase();
    let mut pos = 0;
    while let Some(found) = head.get(pos..).and_then(|h| h.find("<meta")) {
        let start = pos + found;
        let end = head.get(start..).and_then(|h| h.find('>')).map_or(head.len(), |e| start + e);
        if let Some(v) = head.get(start..end).and_then(charset_attribute) {
            return Some(v);
        }
        pos = end;
    }
    None
}

/// `/charset\s*=\s*["']?\s*([^\s"';>]+)/` in a tag
fn charset_attribute(tag: &str) -> Option<String> {
    let mut from = 0;
    while let Some(i) = tag.get(from..).and_then(|t| t.find("charset")) {
        let at = from + i + "charset".len();
        let rest = tag.get(at..).unwrap_or_default();
        let rest = rest.trim_start_matches(crate::js::is_ws);
        if let Some(rest) = rest.strip_prefix('=') {
            let rest = rest.trim_start_matches(crate::js::is_ws);
            let rest = rest.strip_prefix(['"', '\'']).unwrap_or(rest);
            let rest = rest.trim_start_matches(crate::js::is_ws);
            let value: String = rest.chars().take_while(|&c| !(crate::js::is_ws(c) || "\"';>".contains(c))).collect();
            if !value.is_empty() {
                return Some(value);
            }
        }
        from = at;
    }
    None
}

/// postal-mime `decodeText`: a text part's bytes, in its declared charset, else the one an html part names for itself,
/// else UTF-8 or windows-1252 by what the bytes are
pub fn decode_text(bytes: &[u8], charset: Option<&str>, html: bool) -> String {
    if let Some(cs) = charset.filter(|c| !c.is_empty()) {
        return decode_charset(bytes, cs);
    }
    let sniffed = if html { sniff_html(bytes).and_then(|s| resolve(Some(&s))) } else { None };
    match sniffed {
        Some(Label::Enc(e)) if e != UTF_16LE && e != UTF_16BE => {
            decode_with(if e == X_USER_DEFINED { WINDOWS_1252 } else { e }, bytes)
        }
        _ => utf8_or_1252(bytes, false),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn labels() {
        assert!(resolve(Some("x-unknown")).is_none());
        assert!(resolve(Some("UTF-8")) == Some(Label::Enc(UTF_8)));
        assert!(resolve(Some("utf-16")) == Some(Label::Utf16));
        assert!(resolve(Some("ucs-2")).is_none());
        assert!(resolve(Some("cp932")) == Some(Label::Enc(encoding_rs::SHIFT_JIS)));
        assert!(resolve(Some("x-sjis")) == Some(Label::Enc(encoding_rs::SHIFT_JIS)));
        assert!(resolve(Some("latin1")) == Some(Label::Enc(WINDOWS_1252)));
    }

    #[test]
    fn decodes() {
        assert_eq!(decode_text(b"caf\xe9", None, false), "café");
        assert_eq!(decode_text("café".as_bytes(), None, false), "café");
        assert_eq!(decode_text(b"\xef\xbb\xbfBOM", Some("utf-8"), false), "BOM");
        assert_eq!(decode_text(b"caf\xe9", Some("x-unknown"), false), "café");
        assert_eq!(decode_text(b"x", Some("iso-2022-kr"), false), "\u{FFFD}");
        assert_eq!(decode_text(b"\xfe\xff\x00a", Some("utf-16"), false), "a");
        assert_eq!(decode_text(b"<meta charset=\"iso-8859-2\">\xb1", None, true), "<meta charset=\"iso-8859-2\">ą");
    }
}
