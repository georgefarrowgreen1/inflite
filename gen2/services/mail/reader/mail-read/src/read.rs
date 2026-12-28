//! The reading of a message, as email/src/read.js does it with postal-mime, done with mail-parser: the MIME structure,
//! transfer and charset decoding, RFC 2047 words, addresses and dates come from mail-parser; which parts are the text,
//! the HTML and the attachments, and everything InFlite works out from them, follow postal-mime and read.js.

use crate::charset;
use crate::js::{self, JStr, Json};
use crate::text::{self, Addr, HeaderBlock};
use mail_parser::{
    Address, AddressList, Encoding, HeaderForm, HeaderName, Headers, MessageParser, MessagePart, MessageRef,
    PartFlags,
};
use std::borrow::Cow;
use std::collections::HashMap;
use std::sync::OnceLock;

/// postal-mime's limits as read.js sets them: 64 KB of headers in any one part, 256 levels of multipart, 10 levels of
/// messages forwarded inline.
const MAX_HEADERS_SIZE: usize = 64 * 1024;
const MAX_NESTING_DEPTH: usize = 256;
const MAX_RFC822_NESTING_DEPTH: usize = 10;
const MAX_ATTACHMENTS: usize = 30;
const DAY_MS: f64 = 86_400_000.0;

/// Why a message couldn't be read (as postal-mime throws, read.js lets it: store() then keeps it as one that couldn't
/// be read)
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReadError(pub String);

impl std::fmt::Display for ReadError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.0)
    }
}

impl From<text::BadPattern> for ReadError {
    fn from(_: text::BadPattern) -> Self {
        ReadError("a pattern didn't compile".to_string())
    }
}

/// What read.js `readMessage` gives (see there)
#[derive(Debug, Clone, Default)]
pub struct Read {
    pub subject: JStr,
    pub references: JStr,
    pub from: Person,
    pub to: Vec<Person>,
    pub cc: Vec<Person>,
    pub reply_to: Option<JStr>,
    pub message_id: String,
    pub own_id: bool,
    pub in_reply_to: String,
    pub date: f64,
    pub text: String,
    pub html: String,
    pub attachments: Vec<Attachment>,
    pub snippet: Vec<u16>,
    pub unsub: Option<JStr>,
    pub unsub_post: bool,
    pub bulk: bool,
    pub from_name: String,
    pub auth_results: Vec<String>,
    /// How the message is built, as receive.js's shadow reading weighs it (not part of read.js's Read)
    pub shape: Shape,
}

/// The message's build, in the counts that predict what reading it costs postal-mime 4. Its cost goes with the lines
/// it reads, and a message forwarded inline (message/rfc822) is read again by a parser of its own, so its lines count
/// once more for each level it's nested at: `lines` and `bytes` count every reading so.
#[derive(Debug, Clone, Default)]
pub struct Shape {
    /// bytes read, over every reading
    pub bytes: usize,
    /// lines read, over every reading
    pub lines: usize,
    /// MIME parts (of every message read)
    pub parts: usize,
    /// how deep messages forwarded inline are nested
    pub depth: usize,
    /// header fields (of every part)
    pub headers: usize,
    /// the longest line of the message, in bytes
    pub longest_line: usize,
    /// the header size postal-mime 4 holds to its limit (`header_size`), over the message and those forwarded in it,
    /// whose parsers share its counters
    pub header_bytes: usize,
}

/// The most that's read of one message, and of all those forwarded inside it, each counted again
const MAX_READ: usize = 80 * 1024 * 1024;
/// The most lines that could end a part, times the parts each could be the end of
const MAX_TANGLE: usize = 20_000_000;

/// Whether finding where its parts end would take too long: every line that starts with two dashes is held against
/// every multipart that's open there
fn too_tangled(raw: &[u8]) -> bool {
    let mut dashes = 0usize;
    let mut bounds = 0usize;
    let mut start = true;
    for (i, &b) in raw.iter().enumerate() {
        if start && b == b'-' && raw.get(i + 1) == Some(&b'-') {
            dashes += 1;
        }
        if (b == b'b' || b == b'B') && raw.get(i..i + 9).is_some_and(|w| w.eq_ignore_ascii_case(b"boundary=")) {
            bounds += 1;
        }
        start = b == b'\n';
    }
    dashes.saturating_mul(bounds.min(MAX_NESTING_DEPTH + 16)) > MAX_TANGLE
}

impl Shape {
    /// Counts one reading of these bytes
    fn read(&mut self, raw: &[u8]) {
        self.bytes = self.bytes.saturating_add(raw.len());
        let mut lines = 0usize;
        let mut longest = 0usize;
        let mut start = 0usize;
        for (i, &b) in raw.iter().enumerate() {
            if b == b'\n' {
                lines += 1;
                longest = longest.max(i - start);
                start = i + 1;
            }
        }
        if start < raw.len() {
            lines += 1;
            longest = longest.max(raw.len() - start);
        }
        self.lines = self.lines.saturating_add(lines);
        self.longest_line = self.longest_line.max(longest);
    }
}

#[derive(Debug, Clone, Default)]
pub struct Person {
    pub name: JStr,
    pub email: JStr,
}

#[derive(Debug, Clone, Default)]
pub struct Attachment {
    pub id: String,
    pub filename: JStr,
    pub mime_type: JStr,
    pub size: usize,
    pub content_id: Option<String>,
    pub disposition: String,
    pub method: Option<String>,
    pub content: Vec<u8>,
}

pub struct Input<'a> {
    pub raw: &'a [u8],
    pub envelope_from: &'a str,
    pub id: &'a str,
    pub domain: &'a str,
    pub now: f64,
}

fn parser() -> &'static MessageParser {
    static P: OnceLock<MessageParser> = OnceLock::new();
    P.get_or_init(|| {
        MessageParser::new()
            // (postal-mime decodes these as text, and read.js cleans them, db.js cleanMessageId)
            .header(HeaderName::MessageId, HeaderForm::Text)
            .header(HeaderName::InReplyTo, HeaderForm::Text)
            .header(HeaderName::References, HeaderForm::Text)
            // (past postal-mime's limits, so that its limits are the ones met: below)
            .max_depth(MAX_NESTING_DEPTH + 16)
            // (one sent encoded is an attachment, below, so what it holds is never read: nor decoded, eleven times over)
            .max_encoded_nesting(0)
            // (a delimiter is a line of its own, RFC 2046 §5.1.1, as postal-mime 4 reads it: `--b` in the middle of a
            // line, the start of `--bx` and `--b--x` are content; and a line two open multiparts could take is the
            // outer one's)
            .strict_delimiters(true)
            // (`Name <a@b> (comment)` is Name, RFC 5322 §3.4, as postal-mime reads it)
            .comment_in_name(false)
    })
}

/// read.js `readMessage`
pub fn read(input: &Input<'_>) -> Result<Read, ReadError> {
    let raw = end_headers(input.raw);
    // (the message's own header block past the limit: said before mail-parser parses its fields, as postal-mime says it
    // before reading on. A To of a megabyte of encoded words costs mail-parser a tenth of a second.)
    if header_size(&raw) > MAX_HEADERS_SIZE {
        return Err(ReadError(format!("Maximum header size of {MAX_HEADERS_SIZE} bytes exceeded")));
    }
    if too_tangled(&raw) {
        return Err(ReadError("Too many boundaries".to_string()));
    }
    let raw = mend(raw);
    let parsed = parser().parse(raw.as_ref());
    let mut shape = Shape::default();
    shape.read(input.raw);
    let msg = match &parsed {
        Some(m) => read_message(m.root(), 0, &mut shape)?,
        None => Msg::default(),
    };
    let headers = parsed.as_ref().map(|m| m.root().headers());
    let mut read = finish(input, msg, headers);
    read.shape = shape;
    Ok(read)
}

fn finish(input: &Input<'_>, msg: Msg, headers: Option<Headers<'_>>) -> Read {
    let first = |k: &str| headers.and_then(|h| first_value(h, k)).unwrap_or_default();
    let subject = js::line(&msg.head.subject, 998);
    let references = js::line(&msg.references, 20000);
    let mut from = msg.head.from.as_ref().and_then(mailbox).unwrap_or_default();
    if from.email.is_empty() {
        from.email = input.envelope_from.to_string().into();
    }
    let to: Vec<Person> = people(&msg.head.to).into_iter().take(50).collect();
    let cc: Vec<Person> = people(&msg.head.cc).into_iter().take(50).collect();
    let reply_to = people(&msg.reply_to).into_iter().next().map(|p| p.email).filter(|e| !e.is_empty());
    let own = js::clean_message_id(&msg.message_id);
    let message_id = if own.is_empty() { format!("{}@{}", input.id, input.domain) } else { own };
    let date = match msg.head.date {
        Some(t) if (t as f64) < input.now + DAY_MS => t as f64,
        _ => input.now,
    };
    let attachments = msg
        .attachments
        .into_iter()
        .take(MAX_ATTACHMENTS)
        .enumerate()
        .map(|(i, a)| {
            let filename = js::line(a.filename.as_deref().unwrap_or_default(), 255);
            let mime_type = js::line(&a.mime_type, 255);
            Attachment {
                id: format!("{}-{i}", input.id),
                filename: if filename.is_empty() { "attachment".to_string().into() } else { filename },
                mime_type: if mime_type.is_empty() { "application/octet-stream".to_string().into() } else { mime_type },
                size: a.content.len(),
                content_id: a.content_id.as_deref().map(js::clean_message_id).filter(|c| !c.is_empty()),
                disposition: a.disposition.filter(|d| !d.is_empty()).unwrap_or_else(|| "attachment".to_string()),
                method: a.method,
                content: a.content,
            }
        })
        .collect();
    let text = msg.text.unwrap_or_default();
    let html = msg.html.unwrap_or_default();
    let snippet = text::snippet(&text, &html);
    let unsub_v = js::trim(&js::collapse(&first("list-unsubscribe"))).to_string();
    let unsub = (contains_ci(&unsub_v, "<https:") || contains_ci(&unsub_v, "<mailto:")).then(|| js::slice(&unsub_v, 2000));
    let auto = first("auto-submitted");
    let bulk = !first("list-unsubscribe").is_empty()
        || !first("list-id").is_empty()
        || ["bulk", "list", "junk"].iter().any(|p| js::trim(&first("precedence")).eq_ignore_ascii_case(p))
        || (!auto.is_empty() && !js::trim(&auto).eq_ignore_ascii_case("no"))
        || !first("feedback-id").is_empty()
        || bulk_sender(&from.email.s);
    Read {
        subject,
        references,
        from_name: msg.head.from.as_ref().map(|a| match a {
            Addr::Mailbox { name, .. } | Addr::Group { name, .. } => name.clone(),
        }).unwrap_or_default(),
        from,
        to,
        cc,
        reply_to,
        message_id,
        own_id: !msg.message_id.is_empty(),
        in_reply_to: js::clean_message_id(&msg.in_reply_to),
        date,
        text,
        html,
        attachments,
        snippet,
        unsub,
        unsub_post: contains_ci(&first("list-unsubscribe-post"), "one-click"),
        bulk,
        auth_results: headers.map(|h| all_values(h, "authentication-results")).unwrap_or_default(),
        shape: Shape::default(),
    }
}

fn contains_ci(s: &str, needle: &str) -> bool {
    s.as_bytes().windows(needle.len()).any(|w| w.eq_ignore_ascii_case(needle.as_bytes()))
}

/// read.js `BULK_SENDER`
fn bulk_sender(email: &str) -> bool {
    const NAMES: [&str; 26] = [
        "no-reply", "noreply", "do-not-reply", "donotreply", "do-notreply", "donot-reply", "notifications",
        "notification", "newsletters", "newsletter", "news", "updates", "update", "alerts", "alert", "receipts",
        "receipt", "billing", "invoices", "invoice", "mailer-daemon", "mailer", "bounces", "bounce", "marketing",
        "digest",
    ];
    NAMES.iter().any(|n| {
        js::starts_ci(email, n) && matches!(email.as_bytes().get(n.len()), Some(b'+' | b'.' | b'_' | b'-' | b'@'))
    })
}

/// read.js `mailbox`
fn mailbox(a: &Addr) -> Option<Person> {
    match a {
        Addr::Group { group, .. } => group.first().and_then(mailbox),
        Addr::Mailbox { name, address } if !address.is_empty() => {
            Some(Person { name: js::line(name, 200), email: js::line(address, 320) })
        }
        Addr::Mailbox { .. } => None,
    }
}

/// read.js `addresses`
fn people(list: &[Addr]) -> Vec<Person> {
    list.iter()
        .flat_map(|a| match a {
            Addr::Group { group, .. } => group.iter().map(mailbox).collect::<Vec<_>>(),
            a => vec![mailbox(a)],
        })
        .flatten()
        .collect()
}

// ---------------------------------------------------------------------------------------------------------------------
// Header fields
// ---------------------------------------------------------------------------------------------------------------------

/// A field's value as postal-mime keeps it in `headers`: the line, unfolded, every run of white space one space, trimmed
fn value_of(raw: &[u8]) -> String {
    js::trim(&js::collapse(&String::from_utf8_lossy(raw))).to_string()
}

fn named(h: &mail_parser::Header<'_>, key: &str) -> bool {
    js::trim(h.raw_name()).eq_ignore_ascii_case(key)
}

/// read.js `headerOf`: the first field of that name
fn first_value(headers: Headers<'_>, key: &str) -> Option<String> {
    headers.iter().find(|h| named(h, key)).map(|h| value_of(h.raw_value()))
}

fn all_values(headers: Headers<'_>, key: &str) -> Vec<String> {
    headers.iter().filter(|h| named(h, key)).map(|h| value_of(h.raw_value())).collect()
}

fn addr_of(a: Address<'_>) -> Addr {
    match a {
        Address::Mailbox(m) => Addr::Mailbox {
            name: m.name().unwrap_or_default().to_string(),
            address: m.address().unwrap_or_default().to_string(),
        },
        Address::Group(g) => Addr::Group {
            name: g.name().unwrap_or_default().to_string(),
            group: g
                .mailboxes()
                .map(|m| Addr::Mailbox {
                    name: m.name().unwrap_or_default().to_string(),
                    address: m.address().unwrap_or_default().to_string(),
                })
                .collect(),
        },
    }
}

fn list_of(list: Option<AddressList<'_>>) -> Vec<Addr> {
    list.map(|l| l.iter().map(addr_of).collect()).unwrap_or_default()
}

/// postal-mime's To, Cc, Bcc and Reply-To: every field of the name, the last first
fn all_addresses(headers: Headers<'_>, name: HeaderName<'static>) -> Vec<Addr> {
    let fields: Vec<_> = headers.all(name).collect();
    fields.into_iter().rev().flat_map(|h| list_of(h.value().as_address())).collect()
}

/// postal-mime's From, Subject, Message-ID, In-Reply-To, References and Date: the last field of the name
fn last_text(headers: Headers<'_>, name: HeaderName<'static>) -> String {
    headers.get(name).and_then(|h| h.value().as_text()).map(str::to_string).unwrap_or_default()
}

// ---------------------------------------------------------------------------------------------------------------------
// The body: postal-mime's processNodeTree, on mail-parser's parts
// ---------------------------------------------------------------------------------------------------------------------

/// An attachment as postal-mime gives it
#[derive(Debug, Clone, Default)]
struct Att {
    filename: Option<String>,
    mime_type: String,
    disposition: Option<String>,
    content_id: Option<String>,
    method: Option<String>,
    content: Vec<u8>,
}

#[derive(Debug, Clone)]
enum Item {
    Text(String),
    Sub(Box<HeaderBlock>),
}

#[derive(Debug, Clone, Default)]
struct Entry {
    plain: Vec<Item>,
    html: Vec<Item>,
}

/// A message read (postal-mime's parse result, the parts read.js uses)
#[derive(Debug, Clone, Default)]
struct Msg {
    head: HeaderBlock,
    reply_to: Vec<Addr>,
    message_id: String,
    in_reply_to: String,
    references: String,
    text: Option<String>,
    html: Option<String>,
    attachments: Vec<Att>,
    /// postal-mime's textMap: what makes up the text and the HTML, in order (a message forwarded inline brings its own)
    entries: Vec<Entry>,
}

fn lower(s: &str) -> String {
    s.to_lowercase()
}

/// postal-mime's `contentType.parsed.value`
fn type_of(part: &MessagePart<'_>, digest: bool) -> String {
    match part.content_type() {
        Some(ct) => match ct.subtype() {
            Some(sub) => lower(&format!("{}/{}", ct.ctype(), sub)),
            None => lower(ct.ctype()),
        },
        // (RFC 2046 §5.1.5: in a multipart/digest, a part without a type is a message)
        None if digest => "message/rfc822".to_string(),
        None => "text/plain".to_string(),
    }
}

/// postal-mime 4's FIELD_START, `^(?:From |[!-9;-~]*[ \t]*:)`: the line opens a header field (or is an mbox From line)
fn field_start(line: &[u8]) -> bool {
    if line.starts_with(b"From ") {
        return true;
    }
    let name = line.iter().position(|&b| !matches!(b, b'!'..=b'9' | b';'..=b'~')).unwrap_or(line.len());
    let rest = line.get(name..).unwrap_or_default();
    let blank = rest.iter().position(|&b| b != b' ' && b != b'\t').unwrap_or(rest.len());
    rest.get(blank) == Some(&b':')
}

/// The header section ends at the first line that is neither a field nor a fold, as it does for postal-mime 4 (and
/// Python): mail-parser would read on, past it, and take a From or a Content-Type further down as a header. So that it
/// stops there too, an empty line is put in front of that line (which becomes the body's first)
fn end_headers(raw: &[u8]) -> Cow<'_, [u8]> {
    let mut pos = 0;
    while pos < raw.len() {
        let rest = raw.get(pos..).unwrap_or_default();
        let len = rest.iter().position(|&b| b == b'\n').unwrap_or(rest.len());
        let line = rest.get(..len).unwrap_or_default();
        let end = line.iter().rposition(|&b| b != b'\r').map_or(0, |p| p + 1);
        let line = line.get(..end).unwrap_or_default();
        if line.is_empty() {
            break;
        }
        if !matches!(line.first(), Some(b' ' | b'\t')) && !field_start(line) {
            let mut v = Vec::with_capacity(raw.len() + 2);
            v.extend_from_slice(raw.get(..pos).unwrap_or_default());
            v.extend_from_slice(b"\r\n");
            v.extend_from_slice(rest);
            return Cow::Owned(v);
        }
        pos += len + 1;
    }
    Cow::Borrowed(raw)
}

/// A message's bytes made ready for mail-parser to read them as postal-mime 4 does: its header section ended where
/// postal-mime ends it (`end_headers`), then the header blocks of its parts mended (`mend_headers`), as many times as
/// that changes the parts found (a Content-Type taken back can open a multipart, whose parts have header blocks too)
fn prepare(raw: &[u8]) -> Cow<'_, [u8]> {
    mend(end_headers(raw))
}

/// `mend_headers`, as many times as it changes something (a parse each time: only where a header block may need it)
fn mend(mut raw: Cow<'_, [u8]>) -> Cow<'_, [u8]> {
    if !may_need_mending(&raw) {
        return raw;
    }
    for _ in 0..4 {
        let mended = parser().parse(raw.as_ref()).and_then(|m| mend_headers(&m));
        match mended {
            // (nothing's any different: once more would only copy it again)
            Some(v) if v.as_slice() == raw.as_ref() => break,
            Some(v) => raw = Cow::Owned(v),
            None => break,
        }
    }
    raw
}

/// The content fields that postal-mime 4 takes the first of, in a part's header block, where mail-parser takes the last
const FIRST_WINS: [&[u8]; 3] = [b"content-type", b"content-transfer-encoding", b"content-disposition"];

/// The message again, with each part's header block read as postal-mime 4 reads it, or None when every block already is:
/// - postal-mime decodes each header line as UTF-8 if it is that, else as windows-1252 (decodeUtf8OrWindows1252), so a
///   name or subject sent in 8-bit Latin-1 reads as it was meant, where mail-parser would put U+FFFD in its place. Such
///   a line is written out in UTF-8. (Bytes inside an encoded word are left as they are, to be decoded in its own
///   charset, where postal-mime decodes the word's bytes a second time, from its windows-1252 reading:
///   corpus/disagreements.json, 8bit-in-encoded-word.)
/// - of a Content-Type, Content-Transfer-Encoding or Content-Disposition given twice, the first counts (the second is
///   most often the first line of a part whose blank line and delimiter were lost): the later ones are renamed, keeping
///   their length, `X-ontent-…` style, so mail-parser passes them by.
fn mend_headers(m: &mail_parser::Message<'_>) -> Option<Vec<u8>> {
    let src = m.root().source_bytes();
    let mut edits: Vec<(usize, usize)> = m
        .root()
        .parts()
        .map(|p| (p.offset_header() as usize, p.offset_body() as usize))
        .filter(|&(a, b)| {
            src.get(a..b).is_some_and(|h| std::str::from_utf8(h).is_err() || duplicated(h) || ends_early(h))
        })
        .collect();
    if edits.is_empty() {
        return None;
    }
    edits.sort_unstable();
    let mut out = Vec::with_capacity(src.len() + src.len() / 8);
    let mut at = 0;
    for (a, b) in edits {
        if a < at {
            continue;
        }
        out.extend_from_slice(src.get(at..a)?);
        let mut seen = [false; FIRST_WINS.len()];
        let block = src.get(a..b)?;
        let mut line_at = 0;
        for line in block.split_inclusive(|&c| c == b'\n') {
            // (the line that ends the header block, end_headers: the rest is the body)
            if !header_line(line) {
                out.extend_from_slice(b"\r\n");
                out.extend_from_slice(block.get(line_at..)?);
                break;
            }
            line_at += line.len();
            let start = out.len();
            if std::str::from_utf8(line).is_ok() {
                out.extend_from_slice(line);
            } else {
                latin_line(line, &mut out);
            }
            if let Some(k) = content_field(line) {
                if let (Some(true), Some(c)) = (seen.get(k).copied(), out.get_mut(start)) {
                    *c = b'X';
                }
                if let Some(s) = seen.get_mut(k) {
                    *s = true;
                }
            }
        }
        at = b;
    }
    out.extend_from_slice(src.get(at..)?);
    Some(out)
}

/// Whether a line of a header block is a field, a fold or the blank line that ends it (end_headers)
fn header_line(line: &[u8]) -> bool {
    let end = line.iter().rposition(|&b| b != b'\r' && b != b'\n').map_or(0, |p| p + 1);
    let line = line.get(..end).unwrap_or_default();
    line.is_empty() || matches!(line.first(), Some(b' ' | b'\t')) || field_start(line)
}

/// Whether a part's header block, as mail-parser found it, runs past a line that isn't a field or a fold
fn ends_early(block: &[u8]) -> bool {
    block.split_inclusive(|&c| c == b'\n').any(|l| !header_line(l))
}

/// Whether any header block could need `mend_headers`: there's a line that isn't UTF-8, the message has parts (whose
/// header blocks may run past a line that isn't a field), or one of FIRST_WINS comes twice with no blank line between (a
/// quick look at the whole message, so that most mail that isn't multipart is parsed once only)
fn may_need_mending(raw: &[u8]) -> bool {
    if std::str::from_utf8(raw).is_err() || raw.windows(3).any(|w| w == b"\n--") {
        return true;
    }
    let mut seen = [false; FIRST_WINS.len()];
    for line in raw.split(|&c| c == b'\n') {
        if line.iter().all(|&c| c == b'\r') {
            seen = [false; FIRST_WINS.len()];
        } else if let Some(s) = content_field(line).and_then(|k| seen.get_mut(k)) {
            if *s {
                return true;
            }
            *s = true;
        }
    }
    false
}

/// Which of FIRST_WINS the line opens, if any
fn content_field(line: &[u8]) -> Option<usize> {
    let colon = line.iter().position(|&c| c == b':')?;
    let name = line.get(..colon)?;
    let end = name.iter().rposition(|&c| c != b' ' && c != b'\t').map_or(0, |p| p + 1);
    let name = name.get(..end)?;
    FIRST_WINS.iter().position(|f| f.eq_ignore_ascii_case(name))
}

/// Whether a header block gives one of FIRST_WINS more than once
fn duplicated(block: &[u8]) -> bool {
    let mut seen = [0u8; FIRST_WINS.len()];
    for line in block.split(|&c| c == b'\n') {
        if let Some(n) = content_field(line).and_then(|k| seen.get_mut(k)) {
            *n += 1;
            if *n > 1 {
                return true;
            }
        }
    }
    false
}

/// A header line in windows-1252, written out in UTF-8 but for its encoded words (`=?charset?b|q?text?=`) and the text
/// between them that is UTF-8 already
fn latin_line(line: &[u8], out: &mut Vec<u8>) {
    let word_end = |from: usize| -> Option<usize> {
        let rest = line.get(from..)?;
        if !rest.starts_with(b"=?") {
            return None;
        }
        let q1 = from + 2 + rest.get(2..)?.iter().position(|&c| c == b'?')?;
        if !matches!(line.get(q1 + 1), Some(b'b' | b'B' | b'q' | b'Q')) || line.get(q1 + 2) != Some(&b'?') {
            return None;
        }
        let text = q1 + 3;
        let q2 = text + line.get(text..)?.iter().position(|&c| c == b'?')?;
        (line.get(q2 + 1) == Some(&b'=')).then_some(q2 + 2)
    };
    // (text that is UTF-8 already is left so: so that mending a message again, `mend`, changes nothing more)
    let latin = |text: &[u8], out: &mut Vec<u8>| match std::str::from_utf8(text) {
        Ok(_) => out.extend_from_slice(text),
        Err(_) => out.extend_from_slice(encoding_rs::WINDOWS_1252.decode_without_bom_handling(text).0.as_bytes()),
    };
    let (mut i, mut plain) = (0, 0);
    while i < line.len() {
        match word_end(i) {
            Some(end) => {
                latin(line.get(plain..i).unwrap_or_default(), out);
                out.extend_from_slice(line.get(i..end).unwrap_or_default());
                i = end;
                plain = end;
            }
            None => i += 1,
        }
    }
    latin(line.get(plain..).unwrap_or_default(), out);
}

/// The size postal-mime 4 counts for its header limit: the header block's lines, without their line ends, each as at
/// least 64 bytes (HEADER_LINE_MIN_COST), summed over every part of the message (its `counters.headerSize`)
fn header_size(raw: &[u8]) -> usize {
    let mut n: usize = 0;
    for l in raw.split(|&b| b == b'\n') {
        let end = l.iter().rposition(|&b| b != b'\r').map_or(0, |p| p + 1);
        if end == 0 {
            break;
        }
        n = n.saturating_add(end.max(64));
    }
    n
}

/// A part's content as postal-mime 4's decoders give it: the bytes as sent, transfer decoded, without the line break
/// before the delimiter that ends the part (RFC 2046 §5.1.1: it belongs to the delimiter; mail-parser leaves it out too).
/// A part that the end of the message ends instead keeps its last line break, and is given one where the message ends
/// without (postal-mime's readLine), but for base64, which has no lines, and a quoted-printable soft break.
fn part_bytes<'m>(part: &MessagePart<'m>) -> Cow<'m, [u8]> {
    // (on a message/rfc822 part, the flag says that the message in it has no header block: its body is still all there)
    let message = part.content_type().is_some_and(|c| c.ctype().eq_ignore_ascii_case("message"));
    if part.flags().contains(PartFlags::NO_BLANK_LINE) && !message {
        return Cow::Borrowed(&[]);
    }
    let decoded = part.decoded();
    let src = part.message().source_bytes();
    let raw = part.raw_body();
    let at_end = part.offset_end() as usize >= src.len();
    let soft = part.encoding() == Encoding::QuotedPrintable
        && raw.iter().rposition(|&b| b != b' ' && b != b'\t').and_then(|i| raw.get(i)) == Some(&b'=');
    if at_end && !raw.is_empty() && !src.ends_with(b"\n") && part.encoding() != Encoding::Base64 && !soft {
        let mut v = decoded.into_owned();
        v.push(b'\n');
        return Cow::Owned(v);
    }
    decoded
}

/// postal-mime 4 `getTextContent`: decoded (charset.rs), CRLF as LF, format=flowed unfolded (in text/plain only)
fn text_content(part: &MessagePart<'_>, ctype: &str) -> String {
    let ct = part.content_type();
    let param = |k: &str| ct.and_then(|c| c.attribute(k)).unwrap_or_default();
    let s = charset::decode_text(&part_bytes(part), ct.and_then(|c| c.attribute("charset")), ctype == "text/html")
        .replace("\r\n", "\n");
    if ctype == "text/plain" && param("format").eq_ignore_ascii_case("flowed") {
        text::decode_flowed(&s, param("delsp").eq_ignore_ascii_case("yes"))
    } else {
        s
    }
}

/// Reads one message (the top one, or one forwarded inline, `depth` levels down)
fn read_message(m: MessageRef<'_>, depth: usize, shape: &mut Shape) -> Result<Msg, ReadError> {
    shape.depth = shape.depth.max(depth);
    let headers = m.headers();
    let mut msg = Msg {
        head: HeaderBlock {
            from: list_of(headers.get(HeaderName::From).and_then(|h| h.value().as_address())).into_iter().next(),
            subject: last_text(headers, HeaderName::Subject),
            date: headers
                .get(HeaderName::Date)
                .and_then(|h| h.value().as_datetime())
                .map(|d| d.to_timestamp().saturating_mul(1000)),
            raw_date: headers
                .iter()
                .rev()
                .find(|h| named(h, "date"))
                .map(|h| js::trim(&String::from_utf8_lossy(h.raw_value()).replace(['\r', '\n'], "")).to_string())
                .unwrap_or_default(),
            to: all_addresses(headers, HeaderName::To),
            cc: all_addresses(headers, HeaderName::Cc),
            bcc: all_addresses(headers, HeaderName::Bcc),
        },
        reply_to: all_addresses(headers, HeaderName::ReplyTo),
        message_id: last_text(headers, HeaderName::MessageId),
        in_reply_to: last_text(headers, HeaderName::InReplyTo),
        references: js::trim(&js::collapse(&last_text(headers, HeaderName::References))).to_string(),
        ..Msg::default()
    };
    let root = m.root_part();
    let force = forced(&root);
    let (mut plain, mut html) = (false, false);
    let mut index: HashMap<u32, usize> = HashMap::new();
    // (the walk, without recursing: the part, the multipart/alternative it's in, its depth, whether it's in a digest)
    let mut stack: Vec<(MessagePart<'_>, Option<u32>, usize, bool)> = vec![(root, None, 0, false)];
    while let Some((part, alternative, level, digest)) = stack.pop() {
        if level > MAX_NESTING_DEPTH {
            return Err(ReadError(format!("Maximum MIME nesting depth of {MAX_NESTING_DEPTH} levels exceeded")));
        }
        shape.parts += 1;
        shape.headers = shape.headers.saturating_add(part.headers().len());
        shape.header_bytes = shape.header_bytes.saturating_add(header_size(part.raw_headers()));
        if shape.header_bytes > MAX_HEADERS_SIZE {
            return Err(ReadError(format!("Maximum header size of {MAX_HEADERS_SIZE} bytes exceeded")));
        }
        let mut ctype = type_of(&part, digest);
        // (a multipart without a boundary, or with one that isn't ASCII, can't be split: postal-mime 4 reads it as
        // text/plain, so its content is shown rather than lost)
        let boundary = part.content_type().and_then(|c| c.attribute("boundary")).map(|b| b.trim_end());
        if ctype.starts_with("multipart/") && !boundary.is_some_and(|b| !b.is_empty() && b.is_ascii()) {
            ctype = "text/plain".to_string();
        }
        let disposition = part.content_disposition().map(|d| lower(d.ctype()));
        let mut alternative = alternative;
        if let Some(sub) = ctype.strip_prefix("multipart/") {
            if sub == "alternative" {
                alternative = Some(part.id());
            }
            let children: Vec<_> = part.children().collect();
            for child in children.into_iter().rev() {
                stack.push((child, alternative, level + 1, sub == "digest"));
            }
            continue;
        }
        let key: u32 = part.id();
        // (RFC 2046 §5.2.1 allows a message/rfc822 body no encoding but 7bit, 8bit and binary: one sent base64 or
        // quoted-printable is an attachment, as postal-mime 4 has it)
        let encoded = matches!(part.encoding(), Encoding::Base64 | Encoding::QuotedPrintable);
        let inline_rfc822 = ctype == "message/rfc822"
            && !encoded
            && disposition.as_deref().unwrap_or("inline") == "inline"
            && !force;
        let exceeded = inline_rfc822 && depth >= MAX_RFC822_NESTING_DEPTH;
        if inline_rfc822 && !exceeded {
            // (read on its own, from its bytes, as postal-mime's nested parser reads it: so where its parts end is
            // where those bytes end)
            let bytes = part_bytes(&part);
            // (each holds the next, whole: ten of them deep, a big one would be copied ten times)
            if shape.bytes.saturating_add(bytes.len()) > MAX_READ || too_tangled(bytes.as_ref()) {
                return Err(ReadError("Too much forwarded inside itself".to_string()));
            }
            let bytes = prepare(bytes.as_ref());
            shape.read(&bytes);
            let sub = match parser().parse(bytes.as_ref()) {
                Some(n) => read_message(n.root(), depth + 1, shape)?,
                None => Msg::default(),
            };
            let at = *index.entry(key).or_insert_with(|| {
                msg.entries.push(Entry::default());
                msg.entries.len() - 1
            });
            if let Some(entry) = msg.entries.get_mut(at) {
                if sub.text.is_some() || sub.html.is_none() {
                    entry.plain.push(Item::Sub(Box::new(sub.head.clone())));
                    plain = true;
                }
                if sub.html.is_some() {
                    entry.html.push(Item::Sub(Box::new(sub.head.clone())));
                    html = true;
                }
            }
            msg.entries.extend(sub.entries);
            msg.attachments.extend(sub.attachments);
        } else if disposition.as_deref() != Some("attachment") && (ctype == "text/plain" || ctype == "text/html") {
            let at = *index.entry(alternative.unwrap_or(key)).or_insert_with(|| {
                msg.entries.push(Entry::default());
                msg.entries.len() - 1
            });
            let content = text_content(&part, &ctype);
            if let Some(entry) = msg.entries.get_mut(at) {
                if ctype == "text/html" {
                    entry.html.push(Item::Text(content));
                    html = true;
                } else {
                    entry.plain.push(Item::Text(content));
                    plain = true;
                }
            }
        } else {
            let ct = part.content_type();
            let filename = part
                .content_disposition()
                .and_then(|d| d.attribute("filename"))
                .filter(|f| !f.is_empty())
                .or_else(|| ct.and_then(|c| c.attribute("name")).filter(|f| !f.is_empty()))
                .map(str::to_string);
            let content_id = part.headers().iter().find(|h| named(h, "content-id")).map(|h| value_of(h.raw_value())).filter(|c| !c.is_empty());
            let calendar = ctype == "text/calendar" || ctype == "application/ics";
            let content = if calendar {
                text::calendar_text(&text_content(&part, &ctype)).into_bytes()
            } else {
                part_bytes(&part).into_owned()
            };
            msg.attachments.push(Att {
                filename,
                method: if calendar {
                    ct.and_then(|c| c.attribute("method")).map(|m| js::trim(&m.to_uppercase()).to_string())
                } else {
                    None
                },
                mime_type: ctype,
                disposition,
                content_id,
                content,
            });
        }
    }
    // (each entry gives what it has of each kind there is, or makes it from the other kind)
    let mut texts: Vec<String> = Vec::new();
    let mut htmls: Vec<String> = Vec::new();
    for entry in &msg.entries {
        if plain {
            let from = if entry.plain.is_empty() { &entry.html } else { &entry.plain };
            for item in from {
                texts.push(match item {
                    Item::Text(t) if entry.plain.is_empty() => text::html_to_text(t)?,
                    Item::Text(t) => t.clone(),
                    Item::Sub(h) => text::text_header(h),
                });
            }
        }
        if html {
            let from = if entry.html.is_empty() { &entry.plain } else { &entry.html };
            for item in from {
                htmls.push(match item {
                    Item::Text(t) if entry.html.is_empty() => text::text_to_html(t),
                    Item::Text(t) => t.clone(),
                    Item::Sub(h) => text::html_header(h),
                });
            }
        }
    }
    msg.text = Some(texts.join("\n")).filter(|t| plain && !t.is_empty());
    msg.html = Some(htmls.join("\n")).filter(|t| html && !t.is_empty());
    Ok(msg)
}

/// postal-mime `forceRfc822Attachments`: a delivery or feedback report keeps the messages it carries as attachments
fn forced(root: &MessagePart<'_>) -> bool {
    let mut stack = vec![(*root, false)];
    while let Some((part, digest)) = stack.pop() {
        let t = type_of(&part, digest);
        if let Some(sub) = t.strip_prefix("multipart/") {
            stack.extend(part.children().map(|c| (c, sub == "digest")));
        } else if t == "message/delivery-status" || t == "message/feedback-report" {
            return true;
        }
    }
    false
}

// ---------------------------------------------------------------------------------------------------------------------
// Out, as JSON (and the attachments' content beside it)
// ---------------------------------------------------------------------------------------------------------------------

fn person(j: &mut Json, p: &Person) {
    j.raw("{");
    j.key("name");
    j.jstr(&p.name);
    j.key("email");
    j.jstr(&p.email);
    j.raw("}");
}

fn people_json(j: &mut Json, list: &[Person]) {
    j.raw("[");
    for p in list {
        j.comma();
        person(j, p);
    }
    j.raw("]");
}

impl Read {
    /// The Read as JSON, every field but the attachments' content (which crosses on its own, as bytes)
    pub fn to_json(&self) -> String {
        let mut j = Json::new(self.text.len() + self.html.len() + 1024);
        j.raw("{");
        j.key("subject");
        j.jstr(&self.subject);
        j.key("references");
        j.jstr(&self.references);
        j.key("from");
        person(&mut j, &self.from);
        j.key("to");
        people_json(&mut j, &self.to);
        j.key("cc");
        people_json(&mut j, &self.cc);
        j.key("replyTo");
        match &self.reply_to {
            Some(r) => j.jstr(r),
            None => j.raw("null"),
        }
        j.key("messageId");
        j.str(&self.message_id);
        j.key("ownId");
        j.bool(self.own_id);
        j.key("inReplyTo");
        j.str(&self.in_reply_to);
        j.key("date");
        j.num(self.date);
        j.key("text");
        j.str(&self.text);
        j.key("html");
        j.str(&self.html);
        j.key("attachments");
        j.raw("[");
        for a in &self.attachments {
            j.comma();
            j.raw("{");
            j.key("id");
            j.str(&a.id);
            j.key("filename");
            j.jstr(&a.filename);
            j.key("type");
            j.jstr(&a.mime_type);
            j.key("size");
            j.num(a.size as f64);
            j.key("contentId");
            j.opt_str(a.content_id.as_deref());
            j.key("disposition");
            j.str(&a.disposition);
            j.key("method");
            j.opt_str(a.method.as_deref());
            j.raw("}");
        }
        j.raw("]");
        j.key("snippet");
        j.units(&self.snippet);
        j.key("unsub");
        match &self.unsub {
            Some(u) => j.jstr(u),
            None => j.raw("null"),
        }
        j.key("unsubPost");
        j.num(if self.unsub_post { 1.0 } else { 0.0 });
        j.key("bulk");
        j.bool(self.bulk);
        j.key("fromName");
        j.str(&self.from_name);
        j.key("authResults");
        j.raw("[");
        for v in &self.auth_results {
            j.comma();
            j.str(v);
        }
        j.raw("]");
        j.key("shape");
        j.raw("{");
        for (k, v) in [
            ("bytes", self.shape.bytes),
            ("lines", self.shape.lines),
            ("parts", self.shape.parts),
            ("depth", self.shape.depth),
            ("headers", self.shape.headers),
            ("longestLine", self.shape.longest_line),
        ] {
            j.key(k);
            j.num(v as f64);
        }
        j.raw("}");
        j.raw("}");
        j.out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read_str(raw: &str) -> Read {
        read(&Input { raw: raw.as_bytes(), envelope_from: "env@example.com", id: "id1", domain: "inflite.ai", now: 1e12 })
            .unwrap_or_default()
    }

    #[test]
    fn reads_a_simple_message() {
        let r = read_str("From: Ann <ann@example.com>\r\nTo: b@example.com\r\nSubject: Hi\r\nMessage-ID: <x@y>\r\n\r\nHello\r\n");
        assert_eq!(r.subject.s, "Hi");
        assert_eq!(r.from.email.s, "ann@example.com");
        assert_eq!(r.message_id, "x@y");
        assert_eq!(r.text, "Hello\n");
        assert_eq!(String::from_utf16_lossy(&r.snippet), "Hello");
        assert!(!r.bulk);
    }

    #[test]
    fn falls_back_to_the_envelope() {
        let r = read_str("Subject: none\r\n\r\nbody");
        assert_eq!(r.from.email.s, "env@example.com");
        assert_eq!(r.message_id, "id1@inflite.ai");
    }

    #[test]
    fn ends_the_header_block_where_postal_mime_does() {
        assert!(field_start(b"Subject: x") && field_start(b"X-A :y") && field_start(b"From someone"));
        assert!(!field_start(b"Fr om: x") && !field_start(b"no colon") && !field_start(b"F\x0crom: x"));
        assert_eq!(end_headers(b"A: 1\r\n b\r\n\r\nbody").as_ref(), b"A: 1\r\n b\r\n\r\nbody");
        assert_eq!(end_headers(b"A: 1\r\nnot a field\r\nB: 2\r\n\r\nx").as_ref(), b"A: 1\r\n\r\nnot a field\r\nB: 2\r\n\r\nx");
        let r = read_str("Subject: s\r\nFr om: evil@x.com\r\nFrom: a@b.c\r\n\r\nbody\r\n");
        assert_eq!(r.from.email.s, "env@example.com");
        assert_eq!(r.text, "Fr om: evil@x.com\nFrom: a@b.c\n\nbody\n");
    }

    #[test]
    fn reads_8bit_headers_as_windows_1252_and_takes_the_first_content_type() {
        let raw = b"From: Ren\xe9 <r@x.fr>\r\nSubject: caf\xe9 =?iso-8859-1?Q?Fr\xf6sche?=\r\nContent-Type: text/html\r\nContent-Type: text/plain\r\n\r\n<b>x</b>\r\n";
        let r = read(&Input { raw, envelope_from: "", id: "i", domain: "d", now: 1e12 }).unwrap_or_default();
        assert_eq!(r.from.name.s, "René");
        assert_eq!(r.subject.s, "café Frösche");
        assert_eq!(r.html, "<b>x</b>\n");
    }

    #[test]
    fn delimiters_are_lines_of_their_own() {
        // (--bx, --b--x and a --b in the middle of a line are content; the outer boundary wins a line both could take)
        let r = read_str("Content-Type: multipart/mixed; boundary=b\r\n\r\n--b\r\n\r\none --b\r\n--bx\r\n--b--x\r\n--b--\r\n");
        assert_eq!(r.text, "one --b\n--bx\n--b--x");
        let r = read_str(concat!(
            "Content-Type: multipart/mixed; boundary=\"a--\"\r\n\r\n--a--\r\nContent-Type: multipart/mixed; boundary=\"a----\"\r\n\r\n",
            "--a----\r\nContent-Type: text/plain\r\n\r\nbody\r\n--a------\r\n"
        ));
        assert_eq!(r.text, "");
        let r = read_str("From: Art Vandelay <art@vandelay.com> (Vandelay Industries)\r\n\r\nx");
        assert_eq!(r.from.name.s, "Art Vandelay");
    }

    #[test]
    fn counts_the_shape() {
        let fwd = "Subject: in\r\n\r\na\r\nb\r\n";
        let raw = format!("Subject: out\r\nContent-Type: message/rfc822\r\n\r\n{fwd}");
        let r = read_str(&raw);
        assert_eq!(r.shape.depth, 1);
        assert_eq!(r.shape.lines, 7 + 4, "each reading's lines");
        assert_eq!(r.shape.bytes, raw.len() + fwd.len());
        assert_eq!(r.shape.parts, 2);
        assert_eq!(r.shape.longest_line, "Content-Type: message/rfc822\r".len());
        let json = r.to_json();
        let shape = format!(r#""shape":{{"bytes":{},"lines":11,"parts":2,"depth":1,"headers":{},"longestLine":29}}}}"#, r.shape.bytes, r.shape.headers);
        assert!(json.ends_with(&shape), "{json}");
    }

    // (fuzz/main.rs goes much further; this keeps a little of it in cargo test)
    proptest::proptest! {
        #[test]
        fn never_panics_on_any_bytes(raw in proptest::collection::vec(proptest::num::u8::ANY, 0..4096)) {
            let input = Input { raw: &raw, envelope_from: "e@x", id: "i", domain: "d", now: 1e12 };
            if let Ok(r) = read(&input) {
                let _ = r.to_json();
            }
        }

        #[test]
        fn never_panics_on_mime_shaped_text(raw in "(([A-Za-z-]{1,12}: [ -~\\t]{0,40}\\r?\\n)|(--b(--)?\\r?\\n)|(=\\?utf-8\\?[qb]\\?[ -~]{0,12}\\?=)|(\\r?\\n)|( [ -~]{0,20}))*") {
            let raw = format!("Content-Type: multipart/mixed; boundary=b\r\n{raw}");
            let input = Input { raw: raw.as_bytes(), envelope_from: "e@x", id: "i", domain: "d", now: 1e12 };
            if let Ok(r) = read(&input) {
                let _ = r.to_json();
            }
        }
    }
}
