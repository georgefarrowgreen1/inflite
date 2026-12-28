//! Text worked out of a message: InFlite's snippet (read.js `snippet`), and the conversions postal-mime makes that
//! mail-parser has no exact counterpart for (its text-format.js: `htmlToText`, `textToHtml`, the header block of a
//! forwarded message, and mime-node.js's format=flowed decoding), ported to give the same output for the same input.
//!
//! Every regular expression of the JS is either written out by hand (where it's simple, and where JS's semantics are
//! easier to keep that way: UTF-16 code units, JS's `\s`, `^`/`$` with the m flag) or run with the `regex` crate, whose
//! leftmost-first matching gives the match a backtracking engine gives for patterns without backreferences or
//! lookaround. Case-insensitive parts are ASCII-only (`(?i-u:...)`), as JS's /i is without the u flag; `\s` is JS's set
//! (`WS` below) and `.` stops at JS's line terminators (`DOT`). The `regex` crate runs in linear time, so none of these
//! can be made to run long.

use crate::entities::ENTITIES;
use crate::js::{self, is_ws, is_ws_unit, starts_ci16};
use regex::Regex;
use std::sync::OnceLock;

/// A regular expression failed to compile (never, short of a mistake here: the unit tests compile every one).
#[derive(Debug)]
pub struct BadPattern;

// ---------------------------------------------------------------------------------------------------------------------
// read.js snippet: on UTF-16 code units, as JS has them
// ---------------------------------------------------------------------------------------------------------------------

const MAX_SNIPPET: usize = 240;

/// read.js `snippet(text, html)`: the first 240 code units of what's new in the message, quoted replies left out.
pub fn snippet(text: &str, html: &str) -> Vec<u16> {
    let mut out = Snip::default();
    if !text.is_empty() {
        let mut lines = text.split('\n').map(|l| l.encode_utf16().collect::<Vec<u16>>());
        out.lines(&mut lines);
    } else if !html.is_empty() {
        let h: Vec<u16> = html.encode_utf16().take(100_000).collect();
        let h = h.get(..quote_start(&h)).unwrap_or_default();
        let h = without_blocks(h);
        let h = breaks_to_newlines(&h);
        let h = tags_to_spaces(&h);
        let h = literal(&h, "&nbsp;", " ");
        let h = literal(&h, "&amp;", "&");
        let h = literal(&h, "&lt;", "<");
        let h = literal(&h, "&gt;", ">");
        let h = literal2(&h, "&#39;", "&apos;", "'");
        let h = literal(&h, "&quot;", "\"");
        let mut lines = h.split(|&u| u == 0x0a).map(<[u16]>::to_vec);
        out.lines(&mut lines);
    }
    out.done()
}

/// What's been kept of the snippet: `.join(" ").replace(/\s+/g, " ").trim().slice(0, 240)`, built as it goes (so a long
/// text is read only as far as the snippet needs).
#[derive(Default)]
struct Snip {
    out: Vec<u16>,
    space: bool,
    full: bool,
}

impl Snip {
    fn push(&mut self, l: &[u16]) {
        for &u in l {
            if self.full {
                return;
            }
            if is_ws_unit(u) {
                self.space = !self.out.is_empty();
            } else {
                if self.space {
                    self.out.push(0x20);
                    self.space = false;
                }
                self.out.push(u);
                // (one more than kept: then nothing after can change the first 240, not even trim())
                self.full = self.out.len() > MAX_SNIPPET;
            }
        }
    }

    fn sep(&mut self) {
        self.space = !self.out.is_empty();
    }

    /// `cut > 0 ? lines.slice(0, cut) : lines.filter((l) => !/^\s*>/.test(l))`, joined with " "
    fn lines(&mut self, lines: &mut dyn Iterator<Item = Vec<u16>>) {
        let Some(first) = lines.next() else { return };
        let filtering = quoted(&first) || wrote(&first);
        let mut started = false;
        if !(filtering && quoted(&first)) {
            self.push(&first);
            started = true;
        }
        for l in lines {
            if self.full {
                return;
            }
            if filtering {
                if quoted(&l) {
                    continue;
                }
            } else if quoted(&l) || wrote(&l) {
                return;
            }
            if started {
                self.sep();
            }
            self.push(&l);
            started = true;
        }
    }

    fn done(mut self) -> Vec<u16> {
        self.out.truncate(MAX_SNIPPET);
        self.out
    }
}

fn skip_ws(l: &[u16], mut i: usize) -> usize {
    while l.get(i).is_some_and(|&u| is_ws_unit(u)) {
        i += 1;
    }
    i
}

/// `/^\s*>/`
fn quoted(l: &[u16]) -> bool {
    l.get(skip_ws(l, 0)) == Some(&(b'>' as u16))
}

/// `/^\s*(on\b.+\bwrote:|-{2,}\s*original message\s*-{2,})\s*$/i`
fn wrote(l: &[u16]) -> bool {
    let i = skip_ws(l, 0);
    let rest = l.get(i..).unwrap_or_default();
    // (on\b.+\bwrote:\s*$: "wrote:" ends where the trailing white space starts, the only place it can end)
    if starts_ci16(rest, b"on") && rest.get(2).is_some_and(|&u| !js::is_word16(u)) {
        let mut e = l.len();
        while e > 0 && l.get(e - 1).is_some_and(|&u| is_ws_unit(u)) {
            e -= 1;
        }
        if e >= 6 {
            let p = e - 6;
            if p >= i + 3
                && starts_ci16(l.get(p..e).unwrap_or_default(), b"wrote:")
                && l.get(p - 1).is_some_and(|&u| !js::is_word16(u))
                && l.get(i + 2..p).is_some_and(|dot| !dot.iter().any(|&u| matches!(u, 0x0a | 0x0d | 0x2028 | 0x2029)))
            {
                return true;
            }
        }
    }
    // (-{2,}\s*original message\s*-{2,}\s*$)
    let dashes = |at: usize| l.get(at..).unwrap_or_default().iter().take_while(|&&u| u == b'-' as u16).count();
    let d = dashes(i);
    if d < 2 {
        return false;
    }
    let j = skip_ws(l, i + d);
    if !starts_ci16(l.get(j..).unwrap_or_default(), b"original message") {
        return false;
    }
    let k = skip_ws(l, j + 16);
    let d2 = dashes(k);
    d2 >= 2 && skip_ws(l, k + d2) == l.len()
}

/// Where `/<blockquote|<div[^<>]*class="?gmail_quote|<div[^<>]*id="?divRplyFwdMsg/i` first matches (the end, if not)
fn quote_start(h: &[u16]) -> usize {
    let at = |i: usize| h.get(i..).unwrap_or_default();
    for i in 0..h.len() {
        if h.get(i) != Some(&(b'<' as u16)) {
            continue;
        }
        if starts_ci16(at(i + 1), b"blockquote") {
            return i;
        }
        if starts_ci16(at(i + 1), b"div") {
            let mut j = i + 4;
            while let Some(&u) = h.get(j) {
                if u == b'<' as u16 || u == b'>' as u16 {
                    break;
                }
                for (name, value) in [(&b"class="[..], &b"gmail_quote"[..]), (&b"id="[..], &b"divRplyFwdMsg"[..])] {
                    if starts_ci16(at(j), name) {
                        let mut k = j + name.len();
                        if h.get(k) == Some(&(b'"' as u16)) && !starts_ci16(at(k), value) {
                            k += 1;
                        }
                        if starts_ci16(at(k), value) {
                            return i;
                        }
                    }
                }
                j += 1;
            }
        }
    }
    h.len()
}

/// read.js `withoutBlocks`
fn without_blocks(h: &[u16]) -> Vec<u16> {
    const TAGS: [&[u8]; 3] = [b"style", b"script", b"head"];
    let mut ended = [false; 3];
    let mut out = Vec::with_capacity(h.len());
    let (mut at, mut from) = (0usize, 0usize);
    'open: while from < h.len() {
        // (the next <style, <script or <head from where the last left off)
        let mut found = None;
        for i in from..h.len() {
            if h.get(i) == Some(&(b'<' as u16)) {
                let rest = h.get(i + 1..).unwrap_or_default();
                if let Some(t) = TAGS.iter().position(|t| starts_ci16(rest, t)) {
                    found = Some((i, t));
                    break;
                }
            }
        }
        let Some((i, t)) = found else { break };
        let tag = TAGS.get(t).copied().unwrap_or_default();
        from = i + 1 + tag.len();
        if ended.get(t).copied().unwrap_or(true) {
            continue;
        }
        // (its end, </tag>, from there)
        let mut k = from;
        while k < h.len() {
            let rest = h.get(k..).unwrap_or_default();
            if rest.len() >= tag.len() + 3
                && rest.first() == Some(&(b'<' as u16))
                && rest.get(1) == Some(&(b'/' as u16))
                && starts_ci16(rest.get(2..).unwrap_or_default(), tag)
                && rest.get(2 + tag.len()) == Some(&(b'>' as u16))
            {
                out.extend_from_slice(h.get(at..i).unwrap_or_default());
                out.push(0x20);
                at = k + tag.len() + 3;
                from = at;
                continue 'open;
            }
            k += 1;
        }
        if let Some(e) = ended.get_mut(t) {
            *e = true;
        }
    }
    out.extend_from_slice(h.get(at..).unwrap_or_default());
    out
}

/// `.replace(/<(br|\/p|\/div)[^>]*(>|$)/gi, "\n")`
fn breaks_to_newlines(h: &[u16]) -> Vec<u16> {
    let mut out = Vec::with_capacity(h.len());
    let mut i = 0;
    while let Some(&u) = h.get(i) {
        let rest = h.get(i + 1..).unwrap_or_default();
        if u == b'<' as u16 && (starts_ci16(rest, b"br") || starts_ci16(rest, b"/p") || starts_ci16(rest, b"/div")) {
            out.push(0x0a);
            i = h.get(i..).unwrap_or_default().iter().position(|&u| u == b'>' as u16).map_or(h.len(), |p| i + p + 1);
            continue;
        }
        out.push(u);
        i += 1;
    }
    out
}

/// `.replace(/<[^>]+(>|$)/g, " ")`
fn tags_to_spaces(h: &[u16]) -> Vec<u16> {
    let mut out = Vec::with_capacity(h.len());
    let mut i = 0;
    while let Some(&u) = h.get(i) {
        if u == b'<' as u16 && h.get(i + 1).is_some_and(|&n| n != b'>' as u16) {
            out.push(0x20);
            i = h.get(i + 1..).unwrap_or_default().iter().position(|&u| u == b'>' as u16).map_or(h.len(), |p| i + 1 + p + 1);
            continue;
        }
        out.push(u);
        i += 1;
    }
    out
}

fn literal(h: &[u16], from: &str, to: &str) -> Vec<u16> {
    literal2(h, from, from, to)
}

/// `.replace(/a|b/g, to)` for literal a and b
fn literal2(h: &[u16], a: &str, b: &str, to: &str) -> Vec<u16> {
    let (a, b, to): (Vec<u16>, Vec<u16>, Vec<u16>) = (a.encode_utf16().collect(), b.encode_utf16().collect(), to.encode_utf16().collect());
    let mut out = Vec::with_capacity(h.len());
    let mut i = 0;
    while let Some(&u) = h.get(i) {
        let rest = h.get(i..).unwrap_or_default();
        if rest.starts_with(&a) {
            out.extend_from_slice(&to);
            i += a.len();
        } else if rest.starts_with(&b) {
            out.extend_from_slice(&to);
            i += b.len();
        } else {
            out.push(u);
            i += 1;
        }
    }
    out
}

// ---------------------------------------------------------------------------------------------------------------------
// postal-mime text-format.js
// ---------------------------------------------------------------------------------------------------------------------

const WS: &str = r"\t\n\x0B\x0C\r \x{A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}";
const DOT: &str = r"[^\n\r\x{2028}\x{2029}]";
/// `\b[^>]*>` after a tag name: the next character is no word character (or the tag ends there)
const END: &str = r"(?:[^A-Za-z0-9_>][^>]*)?>";

struct Patterns {
    comment: Regex,
    br: Regex,
    block: Regex,
    script: Regex,
    to_body: Regex,
    to_head_end: Regex,
    to_doctype: Regex,
    from_body_end: Regex,
    from_html_end: Regex,
    link: Regex,
    inline: Regex,
    li: Regex,
    hr: Regex,
    tag: Regex,
    blanks: Regex,
    newlines: Regex,
    lead: Regex,
    trail: Regex,
}

fn patterns() -> Result<&'static Patterns, BadPattern> {
    static P: OnceLock<Option<Patterns>> = OnceLock::new();
    P.get_or_init(|| {
        let r = |p: String| Regex::new(&p).ok();
        Some(Patterns {
            comment: r(format!("<!--{DOT}*?-->"))?,
            br: r(format!("<(?i-u:br){END}"))?,
            block: r(format!("</?(?i-u:p|div|table|tr|td|th){END}"))?,
            script: r(format!("<(?i-u:script){END}{DOT}*?</(?i-u:script){END}"))?,
            to_body: r(format!("^{DOT}*<(?i-u:body){END}"))?,
            to_head_end: r(format!("^{DOT}*</(?i-u:head){END}"))?,
            to_doctype: r(format!("^{DOT}*<!(?i-u:doctype){END}"))?,
            from_body_end: r(format!("</(?i-u:body){END}{DOT}*$"))?,
            from_html_end: r(format!("</(?i-u:html){END}{DOT}*$"))?,
            link: r(format!(r#"<(?i-u:a)[^A-Za-z0-9_>][^>]*(?i-u:href)[{WS}]*=[{WS}]*["']?([^{WS}"']+)[^>]*>"#))?,
            inline: r(format!("</?(?i-u:span|em|i|strong|b|u|a){END}"))?,
            li: r(format!(r"<(?i-u:li){END}[\n\x01{WS}]*"))?,
            hr: r(format!("<hr{END}"))?,
            tag: r("<[^>]*>".to_string())?,
            blanks: r("[ \t]+".to_string())?,
            newlines: r(r"\n\n+".to_string())?,
            lead: r(r"^\n+".to_string())?,
            trail: r(r"\n+$".to_string())?,
        })
    })
    .as_ref()
    .ok_or(BadPattern)
}

/// postal-mime `htmlToText`
pub fn html_to_text(s: &str) -> Result<String, BadPattern> {
    let p = patterns()?;
    let s = s.replace("\r\n", "\u{1}").replace('\n', "\u{1}");
    let s = p.comment.replace_all(&s, " ");
    let s = p.br.replace_all(&s, "\n");
    let s = p.block.replace_all(&s, "\n\n");
    let s = p.script.replace_all(&s, " ");
    let s = p.to_body.replace(&s, "");
    let s = p.to_head_end.replace(&s, "");
    let s = p.to_doctype.replace(&s, "");
    let s = p.from_body_end.replace(&s, "");
    let s = p.from_html_end.replace(&s, "");
    let s = p.link.replace_all(&s, " (${1}) ");
    let s = p.inline.replace_all(&s, "");
    let s = p.li.replace_all(&s, "* ");
    let s = p.hr.replace_all(&s, "\n-------------\n");
    let s = p.tag.replace_all(&s, " ");
    let s = s.replace('\u{1}', "\n");
    let s = p.blanks.replace_all(&s, " ");
    let s = blank_lines(&s);
    let s = p.newlines.replace_all(&s, "\n\n");
    let s = p.lead.replace(&s, "\n");
    let s = p.trail.replace(&s, "\n");
    Ok(decode_entities(&s))
}

/// `.replace(/^\s+$/gm, "")`, with JS's `\s` and line terminators (\n, \r, U+2028, U+2029: the regex crate's (?m)
/// knows only \n)
fn blank_lines(s: &str) -> String {
    let c: Vec<char> = s.chars().collect();
    let mut out = String::with_capacity(s.len());
    let (mut i, mut kept) = (0usize, 0usize);
    while i < c.len() {
        let start = i == 0 || c.get(i - 1).is_some_and(|&p| js::is_lt(p));
        if start && c.get(i).is_some_and(|&x| is_ws(x)) {
            let mut j = i;
            while c.get(j).is_some_and(|&x| is_ws(x)) {
                j += 1;
            }
            // (\s+ backs off to where $ holds: the end, or before a line terminator in the run)
            let end = if j == c.len() { Some(j) } else { (i + 1..j).rev().find(|&k| c.get(k).is_some_and(|&x| js::is_lt(x))) };
            if let Some(k) = end {
                out.extend(c.get(kept..i).unwrap_or_default());
                kept = k;
                i = k;
                continue;
            }
        }
        i += 1;
    }
    out.extend(c.get(kept..).unwrap_or_default());
    out
}

/// postal-mime `decodeHTMLEntities`: `str.replace(/&(#\d+|#x[a-f0-9]+|[a-z]+\d*);?/gi, ...)`
pub fn decode_entities(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = String::with_capacity(s.len());
    let mut kept = 0usize;
    let mut i = 0usize;
    while i < b.len() {
        if b.get(i) != Some(&b'&') {
            i += 1;
            continue;
        }
        let run = |from: usize, f: fn(&u8) -> bool| b.get(from..).unwrap_or_default().iter().take_while(|c| f(c)).count();
        let ent_end = if b.get(i + 1) == Some(&b'#') {
            let d = run(i + 2, u8::is_ascii_digit);
            if d > 0 {
                Some(i + 2 + d)
            } else if matches!(b.get(i + 2), Some(b'x' | b'X')) {
                let h = run(i + 3, u8::is_ascii_hexdigit);
                (h > 0).then_some(i + 3 + h)
            } else {
                None
            }
        } else {
            let l = run(i + 1, u8::is_ascii_alphabetic);
            (l > 0).then(|| {
                let e = i + 1 + l;
                e + run(e, u8::is_ascii_digit)
            })
        };
        let Some(e) = ent_end else {
            i += 1;
            continue;
        };
        let semi = b.get(e) == Some(&b';');
        let end = if semi { e + 1 } else { e };
        let m = s.get(i..end).unwrap_or_default();
        let entity = s.get(i + 1..e).unwrap_or_default();
        let value: Option<String> = if let Ok(k) = ENTITIES.binary_search_by(|(key, _)| (*key).cmp(m)) {
            ENTITIES.get(k).map(|(_, v)| (*v).to_string())
        } else if !entity.starts_with('#') || !semi {
            None
        } else {
            let cp = if entity.as_bytes().get(1) == Some(&b'x') {
                parse_int(entity.get(2..).unwrap_or_default(), 16)
            } else {
                // (parseInt("X41", 10) is NaN, which String.fromCharCode makes U+0000)
                parse_int(entity.get(1..).unwrap_or_default(), 10)
            };
            Some(match cp {
                None => "\0".to_string(),
                Some(cp) if (0xd800..=0xdfff).contains(&cp) || cp > 0x10ffff => "\u{fffd}".to_string(),
                Some(cp) => char::from_u32(cp as u32).map(String::from).unwrap_or_else(|| "\u{fffd}".to_string()),
            })
        };
        if let Some(v) = value {
            out.push_str(s.get(kept..i).unwrap_or_default());
            out.push_str(&v);
            kept = end;
        }
        i = end;
    }
    out.push_str(s.get(kept..).unwrap_or_default());
    out
}

/// `parseInt(s, radix)` for a string that's all digits of the radix, or None (NaN) for one that isn't; saturating far
/// past any code point.
fn parse_int(s: &str, radix: u32) -> Option<u64> {
    let mut n: u64 = 0;
    let mut any = false;
    for c in s.chars() {
        let d = c.to_digit(radix)?;
        n = n.saturating_mul(u64::from(radix)).saturating_add(u64::from(d));
        any = true;
    }
    any.then_some(n)
}

/// postal-mime `escapeHtml`
pub fn escape_html(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in js::trim(s).chars() {
        push_escaped(&mut out, c);
    }
    out
}

fn push_escaped(out: &mut String, c: char) {
    match c {
        '<' => out.push_str("&#x3C;"),
        '>' => out.push_str("&#x3E;"),
        '"' => out.push_str("&#x22;"),
        '\'' => out.push_str("&#x27;"),
        '?' => out.push_str("&#x3F;"),
        '&' => out.push_str("&#x26;"),
        c => out.push(c),
    }
}

/// The most of a plain part that's written as HTML: receive.ts keeps no more than this of a letter's words
const MOST_PLAIN: usize = 2_000_000;

/// postal-mime `textToHtml`
pub fn text_to_html(s: &str) -> String {
    // (no more of it than is ever kept: a letter can grow six times over in being written as HTML)
    let mut end = s.len().min(MOST_PLAIN);
    while !s.is_char_boundary(end) {
        end -= 1;
    }
    let s = js::trim(s.get(..end).unwrap_or_default());
    let mut out = String::with_capacity(s.len() + s.len() / 8 + 16);
    out.push_str("<div>");
    for c in s.chars() {
        match c {
            '\n' => out.push_str("<br />"),
            c => push_escaped(&mut out, c),
        }
    }
    out.push_str("</div>");
    out
}

/// postal-mime 4 `decodeFlowedText` (RFC 3676 §4.1): a line is its quote marks, a space of stuffing and its content; a
/// line whose content ends in a space flows into the next line of the same quote depth (which brings its content only).
/// A fixed line, a change of depth and the signature separator end the paragraph. The first line of a paragraph keeps its
/// quote marks and stuffing when quoted; an unquoted one loses its stuffing.
pub fn decode_flowed(s: &str, del_sp: bool) -> String {
    let mut out = String::with_capacity(s.len());
    let (mut flowed, mut depth) = (false, 0usize);
    for (i, line) in s.split('\n').enumerate() {
        let quote = line.bytes().take_while(|&b| b == b'>').count();
        let rest = line.get(quote..).unwrap_or_default();
        let content = rest.strip_prefix(' ').unwrap_or(rest);
        let signature = content == "-- ";
        if flowed && quote == depth && !signature {
            if del_sp && out.ends_with(' ') {
                out.pop();
            }
            out.push_str(content);
        } else {
            if i > 0 {
                out.push('\n');
            }
            out.push_str(if quote > 0 { line } else { content });
        }
        flowed = !signature && content.ends_with(' ');
        depth = quote;
    }
    out
}

/// `s.split(/\r?\n/)`
fn split_crlf(s: &str) -> impl Iterator<Item = &str> {
    s.split('\n').map(|l| l.strip_suffix('\r').unwrap_or(l))
}

/// A calendar part as postal-mime keeps it: `text.replace(/\r?\n/g, "\n").replace(/\n*$/, "\n")`
pub fn calendar_text(s: &str) -> String {
    let mut t = s.replace("\r\n", "\n");
    while t.ends_with('\n') {
        t.pop();
    }
    t.push('\n');
    t
}

// ---------------------------------------------------------------------------------------------------------------------
// The header block postal-mime writes for a message forwarded inline (message/rfc822): formatTextHeader and
// formatHtmlHeader
// ---------------------------------------------------------------------------------------------------------------------

/// An address as postal-mime's address parser gives it: a mailbox (`address`) or a group (`group`)
#[derive(Debug, Clone)]
pub enum Addr {
    Mailbox { name: String, address: String },
    Group { name: String, group: Vec<Addr> },
}

impl Addr {
    fn name(&self) -> &str {
        match self {
            Addr::Mailbox { name, .. } | Addr::Group { name, .. } => name,
        }
    }

    /// `address.address`, which is undefined for a group (and so written "undefined")
    fn address(&self) -> &str {
        match self {
            Addr::Mailbox { address, .. } => address,
            Addr::Group { .. } => "undefined",
        }
    }
}

/// What a forwarded message's header block shows
#[derive(Debug, Clone, Default)]
pub struct HeaderBlock {
    pub from: Option<Addr>,
    pub subject: String,
    /// milliseconds since the epoch, where its Date reads as one
    pub date: Option<i64>,
    /// its Date as written (unfolded, trimmed), shown as it is where it doesn't read as a date (postal-mime 4
    /// `formatDate`)
    pub raw_date: String,
    pub to: Vec<Addr>,
    pub cc: Vec<Addr>,
    pub bcc: Vec<Addr>,
}

fn text_address(a: &Addr) -> String {
    if a.name().is_empty() {
        a.address().to_string()
    } else {
        format!("{} <{}>", a.name(), a.address())
    }
}

fn text_addresses(list: &[Addr]) -> String {
    fn each(a: &Addr, i: usize, parts: &mut String) {
        if i > 0 {
            parts.push_str(", ");
        }
        match a {
            Addr::Group { name, group } => {
                parts.push_str(name);
                parts.push(':');
                for (i, g) in group.iter().enumerate() {
                    each(g, i, parts);
                }
                parts.push(';');
            }
            a => parts.push_str(&text_address(a)),
        }
    }
    let mut parts = String::new();
    for (i, a) in list.iter().enumerate() {
        each(a, i, &mut parts);
    }
    parts
}

fn html_address(a: &Addr) -> String {
    let shown = if a.name().is_empty() { format!("<{}>", a.address()) } else { a.name().to_string() };
    format!(
        "<a href=\"mailto:{}\" class=\"postal-email-address\">{}</a>",
        escape_html(a.address()),
        escape_html(&shown)
    )
}

fn html_addresses(list: &[Addr]) -> String {
    fn each(a: &Addr, i: usize, parts: &mut Vec<String>) {
        if i > 0 {
            parts.push("<span class=\"postal-email-address-separator\">, </span>".to_string());
        }
        match a {
            Addr::Group { name, group } => {
                parts.push(format!("<span class=\"postal-email-address-group\">{}:</span>", escape_html(name)));
                for (i, g) in group.iter().enumerate() {
                    each(g, i, parts);
                }
                parts.push("<span class=\"postal-email-address-group\">;</span>".to_string());
            }
            a => parts.push(html_address(a)),
        }
    }
    let mut parts = Vec::new();
    for (i, a) in list.iter().enumerate() {
        each(a, i, &mut parts);
    }
    parts.join(" ")
}

/// `new Intl.DateTimeFormat("default", { numeric date and time, hour12: false }).format(date)` in workerd's (and
/// Node's) default locale and zone, en-US and UTC: "7/1/2003, 08:52:37"
fn intl_date(ms: i64) -> String {
    let (y, mo, d, h, mi, s) = civil(ms);
    let year = if y <= 0 { format!("{} BC", 1 - y) } else { y.to_string() };
    format!("{mo}/{d}/{year}, {h:02}:{mi:02}:{s:02}")
}

/// `date.toISOString()`
fn iso_date(ms: i64) -> String {
    let (y, mo, d, h, mi, s) = civil(ms);
    let year = if (0..=9999).contains(&y) {
        format!("{y:04}")
    } else if y < 0 {
        format!("-{:06}", -y)
    } else {
        format!("+{y:06}")
    };
    format!("{year}-{mo:02}-{d:02}T{h:02}:{mi:02}:{s:02}.{:03}Z", ms.rem_euclid(1000))
}

/// UTC calendar date and time of a time in ms (proleptic Gregorian, as JS's Date)
fn civil(ms: i64) -> (i64, u32, u32, u32, u32, u32) {
    let secs = ms.div_euclid(1000);
    let days = secs.div_euclid(86_400);
    let sod = secs.rem_euclid(86_400);
    // (Howard Hinnant's civil_from_days)
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    let y = yoe + era * 400 + i64::from(m <= 2);
    (y, m, d, (sod / 3600) as u32, (sod % 3600 / 60) as u32, (sod % 60) as u32)
}

/// postal-mime `formatTextHeader`
pub fn text_header(m: &HeaderBlock) -> String {
    let mut rows: Vec<(&str, String)> = Vec::new();
    if let Some(from) = &m.from {
        rows.push(("From", text_address(from)));
    }
    if !m.subject.is_empty() {
        rows.push(("Subject", m.subject.clone()));
    }
    if let Some(ms) = m.date {
        rows.push(("Date", intl_date(ms)));
    } else if !m.raw_date.is_empty() {
        rows.push(("Date", m.raw_date.clone()));
    }
    for (key, list) in [("To", &m.to), ("Cc", &m.cc), ("Bcc", &m.bcc)] {
        if !list.is_empty() {
            rows.push((key, text_addresses(list)));
        }
    }
    let width = rows.iter().map(|(k, _)| k.len()).max().unwrap_or(0);
    let mut lines: Vec<String> = Vec::new();
    for (key, val) in &rows {
        let pad = " ".repeat(width - key.len());
        let prefix = format!("{key}: {pad}");
        let empty = format!("{} {pad}", " ".repeat(key.len() + 1));
        let folded = fold_lines(val, 80);
        for (i, l) in split_crlf(&folded).enumerate() {
            lines.push(format!("{}{}", if i > 0 { &empty } else { &prefix }, js::trim(l)));
        }
    }
    let marker = "-".repeat(lines.iter().map(|l| js::len16(l)).max().unwrap_or(0));
    format!("\n{marker}\n{}\n{marker}\n", lines.join("\n"))
}

/// postal-mime `formatHtmlHeader`
pub fn html_header(m: &HeaderBlock) -> String {
    let mut rows: Vec<String> = Vec::new();
    let key = |k: &str| format!("<div class=\"postal-email-header-key\">{k}</div>");
    if let Some(from) = &m.from {
        rows.push(format!("{}<div class=\"postal-email-header-value\">{}</div>", key("From"), html_address(from)));
    }
    if !m.subject.is_empty() {
        rows.push(format!(
            "{}<div class=\"postal-email-header-value postal-email-header-subject\">{}</div>",
            key("Subject"),
            escape_html(&m.subject)
        ));
    }
    if let Some(ms) = m.date {
        rows.push(format!(
            "{}<div class=\"postal-email-header-value postal-email-header-date\" data-date=\"{}\">{}</div>",
            key("Date"),
            escape_html(&iso_date(ms)),
            escape_html(&intl_date(ms))
        ));
    } else if !m.raw_date.is_empty() {
        rows.push(format!(
            "{}<div class=\"postal-email-header-value postal-email-header-date\" data-date=\"{}\">{}</div>",
            key("Date"),
            escape_html(&m.raw_date),
            escape_html(&m.raw_date)
        ));
    }
    for (k, list) in [("To", &m.to), ("Cc", &m.cc), ("Bcc", &m.bcc)] {
        if !list.is_empty() {
            rows.push(format!("{}<div class=\"postal-email-header-value\">{}</div>", key(k), html_addresses(list)));
        }
    }
    if rows.is_empty() {
        return "<div class=\"postal-email-header\"></div>".to_string();
    }
    format!(
        "<div class=\"postal-email-header\"><div class=\"postal-email-header-row\">{}</div></div>",
        rows.join("</div>\n<div class=\"postal-email-header-row\">")
    )
}

/// postal-mime `foldLines(str, lineLength, afterSpace = true)`, on UTF-16 code units as JS's substr counts them
fn fold_lines(s: &str, width: usize) -> String {
    let u: Vec<u16> = s.encode_utf16().collect();
    let is_ws = |x: &u16| is_ws_unit(*x);
    let mut out: Vec<u16> = Vec::with_capacity(u.len() + 8);
    let mut pos = 0usize;
    while pos < u.len() {
        let mut line = u.get(pos..(pos + width).min(u.len())).unwrap_or_default();
        if line.len() < width {
            out.extend_from_slice(line);
            break;
        }
        // (/^[^\n\r]*(\r?\n|\r)/: a line break inside, kept with what's before it)
        if let Some(b) = line.iter().position(|&x| x == 0x0a || x == 0x0d) {
            let end = if line.get(b) == Some(&0x0d) && line.get(b + 1) == Some(&0x0a) { b + 2 } else { b + 1 };
            let l = line.get(..end).unwrap_or_default();
            out.extend_from_slice(l);
            pos += l.len();
            continue;
        }
        // (/(\s+)[^\s]*$/: up to the last white space; afterSpace keeps it on this line)
        let last_ws_run = line.iter().rposition(is_ws).map(|e| {
            let mut s = e;
            while s > 0 && line.get(s - 1).is_some_and(is_ws) {
                s -= 1;
            }
            s
        });
        let mut cut = None;
        if let Some(start) = last_ws_run {
            let run_end = line.get(start..).unwrap_or_default().iter().position(|x| !is_ws(x)).map_or(line.len(), |p| start + p);
            let word = line.len() - run_end;
            if word < line.len() {
                cut = Some(line.len() - word);
            }
        }
        let mut extended: Vec<u16>;
        if let Some(c) = cut {
            line = line.get(..c).unwrap_or_default();
        } else {
            // (/^[^\s]+(\s*)/ on what follows: the rest of the word, and the white space after it)
            let after = u.get(pos + line.len()..).unwrap_or_default();
            let w = after.iter().take_while(|x| !is_ws(x)).count();
            if w > 0 {
                let sp = after.get(w..).unwrap_or_default().iter().take_while(|x| is_ws(x)).count();
                extended = line.to_vec();
                extended.extend_from_slice(after.get(..w + sp).unwrap_or_default());
                out.extend_from_slice(&extended);
                pos += extended.len();
                if pos < u.len() {
                    out.extend_from_slice(&[0x0d, 0x0a]);
                }
                continue;
            }
        }
        out.extend_from_slice(line);
        pos += line.len();
        if pos < u.len() {
            out.extend_from_slice(&[0x0d, 0x0a]);
        }
    }
    String::from_utf16_lossy(&out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn snip(text: &str, html: &str) -> String {
        String::from_utf16_lossy(&snippet(text, html))
    }

    #[test]
    fn patterns_compile() {
        assert!(patterns().is_ok());
    }

    #[test]
    fn snippets() {
        assert_eq!(snip("Hello\n\nOn Mon, Ann wrote:\n> hi", ""), "Hello");
        assert_eq!(snip("> quoted\nnew", ""), "new");
        assert_eq!(snip("", "<p>Hi&nbsp;there</p><blockquote>old</blockquote>"), "Hi there");
        assert_eq!(snip("", "<style>x{}</style><b>Bold</b"), "Bold");
    }

    #[test]
    fn html_text() {
        assert_eq!(html_to_text("<p>a<br>b</p>").ok().as_deref(), Some("\na\nb\n"));
        assert_eq!(decode_entities("&amp; &#x41; &#X41; &copy &bogus; &#55296;"), "& A \0 © &bogus; \u{fffd}");
    }

    #[test]
    fn dates() {
        assert_eq!(iso_date(1_057_049_557_000), "2003-07-01T08:52:37.000Z");
        assert_eq!(intl_date(1_057_049_557_000), "7/1/2003, 08:52:37");
    }
}
