//! The reading of a message, as email/src/read.js does it with postal-mime, done with mail-parser: the MIME structure,
//! transfer and charset decoding, RFC 2047 words, addresses and dates come from mail-parser; which parts are the text,
//! the HTML and the attachments, and everything InFlite works out from them, follow postal-mime and read.js.

use crate::js::{self, JStr, Json};
use crate::text::{self, Addr, HeaderBlock};
use mail_parser::{
    Address, AddressList, Charset, Encoding, HeaderForm, HeaderName, Headers, MessageParser, MessagePart, MessageRef,
    PartFlags, PartKind,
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
            .max_encoded_nesting(MAX_RFC822_NESTING_DEPTH + 1)
    })
}

/// read.js `readMessage`
pub fn read(input: &Input<'_>) -> Result<Read, ReadError> {
    let parsed = parser().parse(input.raw);
    let msg = match &parsed {
        Some(m) => read_message(m.root(), 0)?,
        None => Msg::default(),
    };
    let headers = parsed.as_ref().map(|m| m.root().headers());
    Ok(finish(input, msg, headers))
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

/// The size postal-mime counts for its header limit: the header block's lines, without their line ends
fn header_size(raw: &[u8]) -> usize {
    let mut n = 0;
    for l in raw.split(|&b| b == b'\n') {
        let end = l.iter().rposition(|&b| b != b'\r').map_or(0, |p| p + 1);
        if end == 0 {
            break;
        }
        n += end;
    }
    n
}

/// A text part's content as postal-mime's decoders give it: each line of the body (its line break off), then "\n"
/// (mail-parser keeps the body as written, CRLFs and all, and leaves out the line break before the next delimiter, as
/// RFC 2046 §5.1.1 has it). The text and HTML postal-mime gives, and so what Mail keeps, are made of these; an
/// attachment's content is mail-parser's, as written (see corpus/disagreements.json, attachment-line-ends).
fn text_bytes<'m>(part: &MessagePart<'m>) -> Cow<'m, [u8]> {
    let encoding = part.encoding();
    // (base64 doesn't have lines; and in UTF-16 and UTF-32, a "\n" byte is half a character, which postal-mime's
    // decoders garble: there, mail-parser's bytes as they are)
    let wide = part
        .content_type()
        .and_then(|c| c.attribute("charset"))
        .is_some_and(|c| js::starts_ci(js::trim(c), "utf-16") || js::starts_ci(js::trim(c), "utf-32"));
    if encoding == Encoding::Base64 || wide {
        return part.decoded();
    }
    if part.flags().contains(PartFlags::NO_BLANK_LINE) {
        return Cow::Borrowed(&[]);
    }
    let src = part.message().source_bytes();
    let (start, end) = (part.offset_body() as usize, part.offset_end() as usize);
    let after = src.get(end..).unwrap_or_default();
    let line_end = if after.starts_with(b"\r\n") { 2 } else { usize::from(after.starts_with(b"\n")) };
    let region = src.get(start..end + line_end).unwrap_or_else(|| part.raw_body());
    let mut lines = Vec::with_capacity(region.len() + 1);
    for l in region.split_inclusive(|&b| b == b'\n') {
        let keep = l.iter().rposition(|&b| b != b'\r' && b != b'\n').map_or(0, |p| p + 1);
        lines.extend_from_slice(l.get(..keep).unwrap_or_default());
        lines.push(b'\n');
    }
    match encoding {
        Encoding::QuotedPrintable => Cow::Owned(Encoding::QuotedPrintable.decode(&lines).into_owned()),
        _ => Cow::Owned(lines),
    }
}

fn decode_text(part: &MessagePart<'_>, bytes: &[u8]) -> String {
    let ct = part.content_type();
    let charset = ct.and_then(|c| c.attribute("charset"));
    let cs = charset.and_then(|l| Charset::from_label(js::trim(l).as_bytes())).unwrap_or_default();
    let s = cs.decode(bytes).into_owned();
    let param = |k: &str| ct.and_then(|c| c.attribute(k)).unwrap_or_default();
    if param("format").eq_ignore_ascii_case("flowed") {
        text::decode_flowed(&s, param("delsp").eq_ignore_ascii_case("yes"))
    } else {
        s
    }
}

/// Reads one message (the top one, or one forwarded inline, `depth` levels down)
fn read_message(m: MessageRef<'_>, depth: usize) -> Result<Msg, ReadError> {
    let headers = m.headers();
    let mut msg = Msg {
        head: HeaderBlock {
            from: list_of(headers.get(HeaderName::From).and_then(|h| h.value().as_address())).into_iter().next(),
            subject: last_text(headers, HeaderName::Subject),
            date: headers
                .get(HeaderName::Date)
                .and_then(|h| h.value().as_datetime())
                .map(|d| d.to_timestamp().saturating_mul(1000)),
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
        if header_size(part.raw_headers()) > MAX_HEADERS_SIZE {
            return Err(ReadError(format!("Maximum header size of {MAX_HEADERS_SIZE} bytes exceeded")));
        }
        let ctype = type_of(&part, digest);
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
        let inline_rfc822 = ctype == "message/rfc822" && disposition.as_deref().unwrap_or("inline") == "inline" && !force;
        let exceeded = inline_rfc822 && depth >= MAX_RFC822_NESTING_DEPTH;
        if inline_rfc822 && !exceeded {
            let sub = match part.kind() {
                PartKind::Message(nested) => read_message(nested, depth + 1)?,
                _ => {
                    let bytes = part.decoded();
                    match parser().parse(bytes.as_ref()) {
                        Some(n) => read_message(n.root(), depth + 1)?,
                        None => Msg::default(),
                    }
                }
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
            let content = decode_text(&part, &text_bytes(&part));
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
                text::calendar_text(&decode_text(&part, &text_bytes(&part))).into_bytes()
            } else {
                part.decoded().into_owned()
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
