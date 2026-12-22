// Mail's app.js, in parts (public/app/, each brought in by it; one script again once built: tools/build-assets.mjs).
// Utilities: icons, making elements, avatars, dates, sizes, and addresses and links in text.
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, the list, a conversation and its sheets, which every part here is called from.)
import { DEMO, S } from "./state.js";

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

const NS = "http://www.w3.org/2000/svg";

const ICONS = {
  inbox:
    '<path d="M3.5 13.5h4.6l1.4 2.5h5l1.4-2.5h4.6"/><path d="M6.2 5h11.6a1 1 0 0 1 .95.68L21 13v4.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5V13l2.25-7.32A1 1 0 0 1 6.2 5z"/>',
  sent: '<path d="M20.5 3.5 10.2 13.8"/><path d="M20.5 3.5 14 20.5l-3.8-6.7-6.7-3.8z"/>',
  drafts:
    '<path d="M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8z"/><path d="M14 3.5V8h4.5"/><path d="M9 13h6M9 16.5h4"/>',
  archive:
    '<rect x="3" y="4" width="18" height="4.5" rx="1.2"/><path d="M5 8.5V18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5"/><path d="M10 12.5h4"/>',
  trash:
    '<path d="M4 6.5h16"/><path d="M9 6.5V4.8a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1.7"/><path d="m6 6.5.9 12.6a1.6 1.6 0 0 0 1.6 1.4h7a1.6 1.6 0 0 0 1.6-1.4L18 6.5"/><path d="M10 10.5v6M14 10.5v6"/>',
  flag: '<path d="M5.5 21V4.5"/><path d="M5.5 4.5c4-2 7 2 13 0v9c-6 2-9-2-13 0"/>',
  flagFill: '<path d="M5.5 21V4.5"/><path fill="currentColor" d="M5.5 4.5c4-2 7 2 13 0v9c-6 2-9-2-13 0"/>',
  chevronLeft: '<path d="M15 4.5 7.5 12l7.5 7.5"/>',
  chevronRight: '<path d="m9 4.5 7.5 7.5L9 19.5"/>',
  chevronUp: '<path d="M4.5 15 12 7.5l7.5 7.5"/>',
  chevronDown: '<path d="M4.5 9 12 16.5 19.5 9"/>',
  compose:
    '<path d="M11.5 4h-5A2.5 2.5 0 0 0 4 6.5v11A2.5 2.5 0 0 0 6.5 20h11a2.5 2.5 0 0 0 2.5-2.5v-5"/><path d="M17.6 3.6a2 2 0 0 1 2.8 2.8l-8 8-3.6.9.9-3.6z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.8-4.8"/>',
  reply: '<path d="M9.5 15 4 9.5 9.5 4"/><path d="M4 9.5h10.5a5.5 5.5 0 0 1 5.5 5.5v5"/>',
  replyAll:
    '<path d="M8 15 2.5 9.5 8 4"/><path d="M12.5 15 7 9.5 12.5 4"/><path d="M7 9.5h8a5.5 5.5 0 0 1 5.5 5.5v5"/>',
  forward: '<path d="M14.5 15 20 9.5 14.5 4"/><path d="M20 9.5H9.5A5.5 5.5 0 0 0 4 15v5"/>',
  more:
    '<circle cx="5.5" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.7" fill="currentColor" stroke="none"/>',
  filter: '<path d="M4 7h16M7 12h10M10 17h4"/>',
  x: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>',
  expand: '<path d="M14 4h6v6m0-6-7 7M10 20H4v-6m0 6 7-7"/>',
  arrowUp: '<path d="M12 19.5v-15M5.5 11 12 4.5l6.5 6.5"/>',
  arrowRight: '<path d="M4.5 12h15M13 5.5l6.5 6.5-6.5 6.5"/>',
  clip: '<path d="m20.5 11.2-8.3 8.3a5 5 0 0 1-7.1-7.1l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.4 8.4a1.7 1.7 0 0 1-2.4-2.4l7.7-7.7"/>',
  sidebar: '<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M9.5 4.5v15"/><path d="M5.5 8.5H7M5.5 11.5H7"/>',
  envelope: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/>',
  envelopeBadge:
    '<path d="M14 5H5.5A2.5 2.5 0 0 0 3 7.5v9A2.5 2.5 0 0 0 5.5 19h13a2.5 2.5 0 0 0 2.5-2.5V11"/><path d="m3.5 7.5 8.5 6 3-2.1"/><circle cx="19" cy="5.5" r="2.6" fill="currentColor" stroke="none"/>',
  envelopeOpen: '<path d="M3 10.5 12 4l9 6.5V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="m3.5 11 8.5 6 8.5-6"/>',
  folder:
    '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.6l2 2.2h7.4A2.5 2.5 0 0 1 21 9.7v7.8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/>',
  signout: '<path d="M14.5 4H18a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3.5"/><path d="M10 16.5 14.5 12 10 7.5"/><path d="M14.5 12h-11"/>',
  photo: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="m21 15.5-5-5L5.5 19.5"/>',
  doc: '<path d="M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8z"/><path d="M14 3.5V8h4.5"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  download: '<path d="M12 4v11.5M7 11l5 5 5-5"/><path d="M5 20h14"/>',
  camera: '<path d="M4 8.5h3l1.5-2h7L17 8.5h3v10H4z"/><circle cx="12" cy="13" r="3.2"/>',
  sliders: '<path d="M4 7.5h9M18.5 7.5H20M4 16.5h1.5M11 16.5h9"/><circle cx="15.8" cy="7.5" r="2.4"/><circle cx="8.2" cy="16.5" r="2.4"/>',
  at: '<circle cx="12" cy="12" r="3.5"/><path d="M15.5 12v1.5a2.5 2.5 0 0 0 5 0V12a8.5 8.5 0 1 0-3.4 6.8"/>',
  shield: '<path d="M12 3.5 5 6v6c0 4.5 3 7.5 7 8.5 4-1 7-4 7-8.5V6z"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  star: '<path d="m12 4 2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  share: '<path d="M12 15V3.5M7.5 8 12 3.5 16.5 8"/><path d="M8.5 10.5H7a2 2 0 0 0-2 2V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6.5a2 2 0 0 0-2-2h-1.5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5v-3a4 4 0 0 1 8 0v3"/>',
  person: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c.8-3.8 3.8-6 7.5-6s6.7 2.2 7.5 6"/>',
  news: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M7 9h10M7 12.5h10M7 16h6"/>',
  pin: '<path d="M9 4h6l-1 5 3 3v1.5H7V12l3-3z"/><path d="M12 13.5V20"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  box: '<path d="M3.5 7.5 12 3.5l8.5 4v9L12 20.5l-8.5-4z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v8.5"/>',
  bill: '<path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2z"/><path d="M9 8.5h6M9 12h6"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5"/><circle cx="12" cy="16.5" r=".9" fill="currentColor" stroke="none"/>',
};

function icon(name, cls = "") {
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("class", `i ${cls}`.trim());
  s.setAttribute("aria-hidden", "true");
  s.innerHTML = ICONS[name] || "";
  return s;
}

function h(tag, props, ...kids) {
  const [name, ...classes] = tag.split(".");
  const el = document.createElement(name || "div");
  if (classes.length) el.className = classes.join(" ");
  if (props == null || typeof props !== "object" || props instanceof Node || Array.isArray(props)) {
    kids.unshift(props);
    props = null;
  }
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === "class") el.className = `${el.className} ${v}`.trim();
      else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
      else if (k === "html") el.innerHTML = v;
      else if (k === "value" || k === "disabled" || k === "checked") el[k] = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
  }
  append(el, kids);
  return el;
}

// Like replaceChildren, but skips null/false (which the DOM would print as text).
function setKids(el, ...kids) {
  el.replaceChildren();
  append(el, kids);
}

function append(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}

const escapeHtml = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function hue(str) {
  let x = 0;
  for (const ch of String(str || "")) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
  return x % 360;
}

function initials(name, email) {
  const src = (name || "").replace(/["'()]/g, "").trim() || (email || "?").split("@")[0];
  const parts = src.split(/[\s._-]+/).filter(Boolean);
  const s = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : src.slice(0, 2);
  return s.toUpperCase();
}

// (your own: your account's photo, when it has one, over your initials, which show if it can't be had)
function avatar(person, cls = "") {
  const el = h(`div.avatar${cls ? "." + cls : ""}`, { "aria-hidden": "true" }, initials(person.name, person.email));
  el.style.setProperty("--h", hue(person.email || person.name));
  const src = (person.me || isMine(person.email)) && myPhoto();
  if (src) {
    const img = h("img", { src, alt: "", decoding: "async" });
    img.addEventListener("error", () => img.remove());
    el.append(img);
  }
  return el;
}

const myPhoto = () => (S.me?.account?.photoAt && !DEMO ? `/api/photo?v=${S.me.account.photoAt}` : null);
const isMine = (email) => !!email && (S.me?.identities || []).includes(String(email).toLowerCase());

const displayName = (p) => (p ? p.name || p.email || "" : "");

const locale = navigator.language || "en-GB";
const dayMs = 86400000;
const startOfDay = (t) => new Date(new Date(t).toDateString()).getTime();

function fmtListDate(ts) {
  const today = startOfDay(Date.now());
  if (ts >= today) return new Date(ts).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
  if (ts >= today - dayMs) return "Yesterday";
  if (ts >= today - 6 * dayMs) return new Date(ts).toLocaleDateString(locale, { weekday: "long" });
  return new Date(ts).toLocaleDateString(locale, { day: "numeric", month: "numeric", year: "2-digit" });
}

function fmtLongDate(ts) {
  const d = new Date(ts);
  const today = startOfDay(Date.now());
  const time = d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
  if (ts >= today) return `Today at ${time}`;
  if (ts >= today - dayMs) return `Yesterday at ${time}`;
  return `${d.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" })} at ${time}`;
}

function fmtQuoteDate(ts) {
  const d = new Date(ts);
  return `${d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })} at ${d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })}`;
}

// A file's name cut in the middle when it's long, as in Mail, so its end (and type) still shows
function attName(name) {
  const n = String(name || "");
  const tail = n.length > 10 ? n.slice(-8) : "";
  return h("div.att-name", { title: n }, h("span.att-a", tail ? n.slice(0, -8) : n), tail ? h("span.att-b", tail) : null);
}

function fmtSize(n) {
  if (!n) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

const debounce = (fn, ms) => {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// History can be unavailable in sandboxed frames; navigation still works without it.
function hist(method, state) {
  try {
    history[method](state, "");
  } catch {}
}

// (web addresses, and email addresses, which write a message here: mailtoDraft)
function linkify(escaped) {
  return escaped.replace(/\b(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]])|([\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,8})/g, (all, url, mail) =>
    url ? `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>` : `<a href="mailto:${mail}">${mail}</a>`
  );
}

function textToHtml(text) {
  return linkify(escapeHtml(text || "")).replace(/\r?\n/g, "<br>");
}

function htmlToText(html) {
  const doc = new DOMParser().parseFromString(html || "", "text/html");
  doc.querySelectorAll("script,style,head").forEach((n) => n.remove());
  doc.querySelectorAll("br").forEach((n) => n.replaceWith("\n"));
  doc.querySelectorAll("p,div,tr,li,h1,h2,h3,h4,blockquote").forEach((n) => n.append("\n"));
  return (doc.body.textContent || "").replace(/\n{3,}/g, "\n\n").trim();
}

function parseAddress(s) {
  s = String(s || "")
    .trim()
    .replace(/[,;]+$/, "");
  const m = s.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1].trim(), email: m[2].trim() };
  return { name: "", email: s };
}

const EMAIL_RE = /^[^\s@<>()",;]+@[^\s@<>()",;]+\.[^\s@<>()",;]+$/;

// A mailto: link (RFC 6068) as a message to write: who it's to, with any cc and bcc, its subject and its words. A "+"
// is a plus here, not a space. → null if it isn't one
function mailtoDraft(href) {
  const m = /^mailto:([^?#]*)(?:\?([^#]*))?/i.exec(String(href || "").trim());
  if (!m) return null;
  const dec = (v) => {
    try {
      return decodeURIComponent(v);
    } catch {
      return v;
    }
  };
  const people = (v) => dec(v).split(/[,;]/).map(parseAddress).filter((p) => EMAIL_RE.test(p.email));
  const out = { to: people(m[1]), cc: [], bcc: [], subject: "", text: "" };
  for (const kv of (m[2] || "").split("&")) {
    const i = kv.indexOf("=");
    if (i < 0) continue;
    const k = kv.slice(0, i).toLowerCase(), v = kv.slice(i + 1);
    if (k === "to") out.to.push(...people(v));
    else if (k === "cc" || k === "bcc") out[k].push(...people(v));
    else if (k === "subject") out.subject = dec(v);
    else if (k === "body") out.text = dec(v).replace(/\r\n/g, "\n");
  }
  return out;
}

export { attName, avatar, dayMs, debounce, displayName, EMAIL_RE, escapeHtml, fmtListDate, fmtLongDate, fmtQuoteDate,
  fmtSize, h, hist, htmlToText, icon, linkify, locale, mailtoDraft, parseAddress, setKids, startOfDay, textToHtml,
  wait };
