import PostalMime, { addressParser, decodeWords } from "postal-mime";
import { withoutCss } from "./without-css.js";

// Reading an incoming message: everything that's worked out from the message itself, and
// nothing that needs the database. A pure function of its input, so that the Rust reader (read-rs.js) can be measured
// against it, field by field (../test/readers.test.ts). Throws where the message can't be read (64 KB of headers
// or more, say).
//
// → { subject, references, from: { name, email }, to, cc, replyTo, messageId, inReplyTo, date, text, html,
//     attachments: [{ id, filename, type, size, contentId, disposition, method, content }], snippet, unsub, unsubPost,
//     bulk, ownId, fromName, authResults }

// (64 KB of headers at most: one with more (a To of thousands, say, which takes seconds to read) is shown as one that
// couldn't be read, its original there to download)
const READ_LIMITS = { maxHeadersSize: 64 * 1024 };
// (one line, of so many characters at most: what's decoded of a header can carry line breaks of its own)
export const line = (v, n = 998) => String(v || "").replace(/[\x00-\x1f\x7f]+/g, " ").slice(0, n);

export async function readMessage(raw, { envelopeFrom = "", id, domain, now = Date.now() } = {}) {
  const email = asBefore(await PostalMime.parse(raw, READ_LIMITS));
  const subject = line(email.subject);
  const references = line(email.references, 20000);
  const from = mailbox(email.from) || { name: "", email: envelopeFrom || "" };
  from.email ||= envelopeFrom || "";
  // (fifty of each kept at most, their names 200 characters; any more are in the original)
  const to = addresses(email.to).slice(0, 50);
  const cc = addresses(email.cc).slice(0, 50);
  const replyTo = addresses(email.replyTo)[0]?.email || null;
  const messageId = cleanMessageId(email.messageId) || `${id}@${domain}`;
  const inReplyTo = cleanMessageId(email.inReplyTo);
  const date = parseDate(email.date, now);
  // (at most 30 parts kept apart; any more stay in the original. Each named by the message's id and its place, so a
  // reading stopped partway and read again later writes over what it kept, never leaving it beside: keepUnread)
  const attachments = (email.attachments || []).slice(0, 30).map((a, i) => ({
    id: `${id}-${i}`,
    filename: line(a.filename, 255) || "attachment",
    type: line(a.mimeType, 255) || "application/octet-stream",
    size: byteLength(a.content),
    contentId: cleanMessageId(a.contentId) || null,
    disposition: a.disposition || "attachment",
    // (a calendar invite's method: REQUEST, CANCEL and the like, for spot.js)
    method: a.method || null,
    content: a.content,
  }));
  return {
    subject,
    references,
    from,
    to,
    cc,
    replyTo,
    messageId,
    // (whether the message gave an ID of its own, or was given one here)
    ownId: !!email.messageId,
    inReplyTo,
    date,
    text: email.text || "",
    html: email.html || "",
    attachments,
    snippet: snippet(email.text, email.html),
    unsub: unsubOf(email),
    unsubPost: /one-click/i.test(headerOf(email, "list-unsubscribe-post")) ? 1 : 0,
    bulk: bulkSigns(email, from.email),
    // (the sender's name as written, for spot.js)
    fromName: email.from?.name || "",
    // (what the receiving end found of its sender's authenticity, from the top: ../src/read.ts says how far it's believed)
    authResults: (email.headers || []).filter((h) => h.key === "authentication-results").map((h) => h.value || ""),
  };
}

// The message's own headers as Mail has always read them (postal-mime 2), from what postal-mime 4 gives: each value's
// runs of whitespace one space; "Subject :" the subject (RFC 5322's obsolete syntax lets space come before the colon);
// where a header comes twice, the last one (the one DKIM signs: RFC 6376 §5.4.2; and the one the Rust reader takes),
// and every To, Cc and Reply-To, the last first. postal-mime 4 keeps the whitespace, keys "Subject " apart, takes the
// first and lists in order; what it reads of each value (addresses, encoded words) is its own, and better
function asBefore(email) {
  const headers = (email.headers || []).map((h) => ({ key: h.key.trim(), value: String(h.value ?? "").replace(/\s+/g, " ").trim() }));
  const last = (k) => headers.findLast((h) => h.key === k && h.value)?.value;
  const out = { ...email, headers };
  for (const k of ["from", "sender"]) {
    const v = last(k);
    out[k] = v ? addressParser(v)[0] : undefined;
  }
  for (const [k, name] of [["to", "to"], ["cc", "cc"], ["bcc", "bcc"], ["reply-to", "replyTo"]]) {
    const list = headers.filter((h) => h.key === k && h.value).reverse().flatMap((h) => addressParser(h.value) || []);
    out[name] = list.length ? list : undefined;
  }
  for (const [k, name] of [["subject", "subject"], ["message-id", "messageId"], ["in-reply-to", "inReplyTo"], ["references", "references"]]) {
    const v = last(k);
    out[name] = v ? decodeWords(v) : undefined;
  }
  const date = headers.findLast((h) => h.key === "date")?.value;
  out.date = date === undefined ? undefined : isNaN(new Date(date)) ? date : new Date(date).toISOString();
  return out;
}

// The signs bulk mail carries (an unsubscribe link, a list, "bulk" precedence, an automated sender): Updates, unless a
// rule, its address or its conversation says otherwise (../src/receive.ts)
const BULK_SENDER = /^(no-?reply|do-?not-?reply|notifications?|newsletters?|news|updates?|alerts?|receipts?|billing|invoices?|mailer(-daemon)?|bounces?|marketing|digest)([+._-]|@)/i;

const headerOf = (email, k) => (email.headers || []).find((h) => h.key === k)?.value || "";

function bulkSigns(email, fromEmail) {
  const auto = headerOf(email, "auto-submitted");
  return !!(
    headerOf(email, "list-unsubscribe") ||
    headerOf(email, "list-id") ||
    /^(bulk|list|junk)$/i.test(headerOf(email, "precedence").trim()) ||
    (auto && !/^no$/i.test(auto.trim())) ||
    headerOf(email, "feedback-id") ||
    BULK_SENDER.test(fromEmail || "")
  );
}

// (printable characters alone, never a space or a line break: an ID goes back out in a reply's In-Reply-To and
// References, and one encoded as a word (=?utf-8?Q?…=0D=0A…?=) comes decoded, line breaks and all, as a header of its own)
export function cleanMessageId(id) {
  return (id || "").trim().replace(/^<|>$/g, "").replace(/[^\x21-\x7e]/g, "");
}

// (the ways to stop it the sender gives, kept as they were given, for Unsubscribe)
function unsubOf(email) {
  const v = headerOf(email, "list-unsubscribe").replace(/\s+/g, " ").trim();
  return /<(https:|mailto:)/i.test(v) ? v.slice(0, 2000) : null;
}

function mailbox(a) {
  if (!a) return null;
  if (a.group) return a.group[0] ? mailbox(a.group[0]) : null;
  return a.address ? { name: line(a.name, 200), email: line(a.address, 320) } : null;
}

function addresses(list) {
  return (list || []).flatMap((a) => (a.group ? a.group.map((g) => mailbox(g)) : [mailbox(a)])).filter(Boolean);
}

function parseDate(d, now) {
  const t = d ? Date.parse(d) : NaN;
  // Guard against missing or far-future dates pushing mail to the top forever.
  return Number.isFinite(t) && t < now + 86400000 ? t : now;
}

function byteLength(c) {
  if (typeof c === "string") return new TextEncoder().encode(c).byteLength;
  return c?.byteLength || 0;
}

// (each pattern here goes over the page once: none scans on from every "<" to the end, as one would, thousands of times
// over, for a page of tags that never close. A tag left open at the end goes with the rest of the page)
export function snippet(text, html) {
  let s = text || "";
  if (!s && html) {
    s = withoutBlocks(html.slice(0, 100_000)
      // (stop where the quoted reply starts)
      .split(/<blockquote|<div[^<>]*class="?gmail_quote|<div[^<>]*id="?divRplyFwdMsg/i)[0])
      .replace(/<(br|\/p|\/div)[^>]*(>|$)/gi, "\n")
      .replace(/<[^>]+(>|$)/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&quot;/g, '"');
  }
  // Drop quoted replies (and the "On … wrote:" line before them) so the preview shows what's new.
  const lines = withoutCss(s).split("\n");
  const cut = lines.findIndex((l) => /^\s*>/.test(l) || /^\s*(on\b.+\bwrote:|-{2,}\s*original message\s*-{2,})\s*$/i.test(l));
  return (cut > 0 ? lines.slice(0, cut) : lines.filter((l) => !/^\s*>/.test(l)))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
}

// (what's in a <style>, <script> or <head>, left out: each one's end looked for once from where it starts, and a kind
// that's found with no end isn't looked for again)
function withoutBlocks(html) {
  const open = /<(style|script|head)/gi, ended = new Set();
  let out = "", at = 0;
  for (let m; (m = open.exec(html)); ) {
    const tag = m[1].toLowerCase();
    if (ended.has(tag)) continue;
    const end = new RegExp(`</${tag}>`, "gi");
    end.lastIndex = open.lastIndex;
    if (!end.exec(html)) {
      ended.add(tag);
      continue;
    }
    out += html.slice(at, m.index) + " ";
    at = open.lastIndex = end.lastIndex;
  }
  return out + html.slice(at);
}
