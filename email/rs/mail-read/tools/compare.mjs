// Reads messages with both readers (email/src/read.js, postal-mime; email/src/read-rs.js, mail-parser in Wasm) and sorts
// where they differ into classes: what tests/mail-read-diff.test.cjs holds to the recorded set in
// corpus/disagreements.json, and what tools/diff-report.mjs shows and writes.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { readMessage as readJs } from "../../../src/read.js";
import { readMessage as readRs } from "../../../src/read-rs.js";

export const CORPUS = new URL("../corpus/", import.meta.url).pathname;
// (the same for both: a fixed "now", so a date read as missing or in the future reads the same)
export const OPTS = { envelopeFrom: "envelope@sender.example", id: "MSGID", domain: "inflite.ai", now: Date.UTC(2026, 11, 20) };

export function corpus(dir = CORPUS) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...corpus(p));
    else if (name.endsWith(".eml")) out.push({ name: relative(CORPUS, p), raw: new Uint8Array(readFileSync(p)) });
  }
  return out;
}

async function attempt(read, raw) {
  try {
    const r = await read(raw, OPTS);
    for (const a of r.attachments) a.content = new Uint8Array(a.content instanceof ArrayBuffer ? a.content : a.content.buffer.slice(a.content.byteOffset, a.content.byteOffset + a.content.byteLength));
    return r;
  } catch (err) {
    return { error: String(err?.message || err) };
  }
}

export async function readBoth(raw) {
  return { js: await attempt(readJs, raw), rs: await attempt(readRs, raw) };
}

const eolText = (s) => String(s ?? "").replace(/\r/g, "").replace(/\n+$/, "");
const eolBytes = (b) => eolText(Buffer.from(b).toString("latin1"));
const same = (a, b) => isDeepStrictEqual(a, b);

// → [{ cls, field, js, rs }]: every way the two Reads differ, each in its class
export function differences(a, b) {
  const out = [];
  const add = (cls, field, js, rs) => out.push({ cls, field, js, rs });
  if (a.error || b.error) {
    if (a.error && b.error) return out;
    if (a.error) add("throws-js-only", "error", a.error, null);
    else add("throws-rust-only", "error", null, b.error);
    return out;
  }
  const simple = { subject: "subject", references: "references", replyTo: "reply-to", messageId: "message-id", ownId: "own-id",
    inReplyTo: "in-reply-to", date: "date", snippet: "snippet", unsub: "unsub", unsubPost: "unsub-post", bulk: "bulk",
    fromName: "from-name-raw", authResults: "auth-results" };
  for (const [k, cls] of Object.entries(simple)) if (!same(a[k], b[k])) add(cls, k, a[k], b[k]);
  for (const k of ["name", "email"]) if (!same(a.from?.[k], b.from?.[k])) add(`from-${k}`, `from.${k}`, a.from?.[k], b.from?.[k]);
  for (const k of ["to", "cc"]) {
    if (same(a[k], b[k])) continue;
    if (a[k].length !== b[k].length) add(`${k}-count`, k, a[k].length, b[k].length);
    else if (!same(a[k].map((p) => p.email), b[k].map((p) => p.email))) add(`${k}-email`, k, a[k], b[k]);
    else add(`${k}-name`, k, a[k], b[k]);
  }
  for (const k of ["text", "html"]) {
    if (a[k] === b[k]) continue;
    add(eolText(a[k]) === eolText(b[k]) ? `${k}-line-ends` : k, k, a[k], b[k]);
  }
  if (a.attachments.length !== b.attachments.length) add("attachments-count", "attachments", a.attachments.map((x) => x.type), b.attachments.map((x) => x.type));
  const n = Math.min(a.attachments.length, b.attachments.length);
  for (let i = 0; i < n; i++) {
    const x = a.attachments[i], y = b.attachments[i];
    if (!same(x.content, y.content)) {
      const cls = eolBytes(x.content) === eolBytes(y.content) ? "attachment-line-ends" : "attachment-content";
      add(cls, `attachments[${i}].content`, `${x.type} ${x.size} bytes`, `${y.type} ${y.size} bytes`);
    } else if (x.size !== y.size) add("attachment-size", `attachments[${i}].size`, x.size, y.size);
    for (const k of ["filename", "type", "contentId", "disposition", "method", "id"])
      if (!same(x[k], y[k])) add(`attachment-${k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())}`, `attachments[${i}].${k}`, x[k], y[k]);
  }
  const known = new Set([...Object.keys(simple), "from", "to", "cc", "text", "html", "attachments"]);
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!known.has(k)) add("shape", k, a[k], b[k]);
  return out;
}

// → { total, identical, eolOnly, classes: { cls: [names] }, examples: { cls: { name, field, js, rs } },
//     pairs: { "<message> <class>": { field, js, rs } } } (each message's classes, with its first difference in each)
export async function survey(messages = corpus()) {
  const classes = {}, examples = {}, pairs = {};
  let identical = 0, eolOnly = 0;
  for (const { name, raw } of messages) {
    const { js, rs } = await readBoth(raw);
    const diffs = differences(js, rs);
    if (!diffs.length) identical++;
    else if (diffs.every((d) => /line-ends$/.test(d.cls))) eolOnly++;
    for (const d of diffs) {
      (classes[d.cls] ||= new Set()).add(name);
      examples[d.cls] ||= { name, field: d.field, js: d.js, rs: d.rs };
      pairs[`${name} ${d.cls}`] ||= { field: d.field, js: d.js, rs: d.rs };
    }
  }
  for (const k of Object.keys(classes)) classes[k] = [...classes[k]].sort();
  return { total: messages.length, identical, eolOnly, classes, examples, pairs };
}
