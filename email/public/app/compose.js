// Mail's app.js, in parts (public/app/, each brought in by it; one script again once built: tools/build-assets.mjs).
// Compose's own: replies drafted, files, what's unsent kept, sending in the background, and room for the keyboard.
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, the list, a conversation and its sheets, which every part here is called from.)
import { fmtQuoteDate } from "./utils.js";
import { S } from "./state.js";
import { viewH } from "./api.js";

function mine(email) {
  const e = (email || "").toLowerCase();
  return (S.me?.identities || []).includes(e) || e.endsWith(`@${S.me?.domain || "inflite.ai"}`);
}

function dedupe(list) {
  const seen = new Set();
  return list.filter((p) => {
    const k = p.email.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function replyDraft(m, mode) {
  const defaultFrom = S.me?.defaultFrom;
  const from =
    m.folder === "sent" ? m.from.email : m.mailbox && mine(m.mailbox) ? m.mailbox : defaultFrom;
  let to = [];
  let cc = [];
  if (mode !== "forward") {
    if (m.folder === "sent") {
      to = m.to.slice();
      if (mode === "replyAll") cc = (m.cc || []).slice();
    } else {
      const rt = m.replyTo || m.from.email;
      to = [{ name: m.replyTo ? "" : m.from.name, email: rt }];
      if (mode === "replyAll") {
        cc = dedupe([...(m.to || []), ...(m.cc || [])].filter((p) => !mine(p.email) && p.email.toLowerCase() !== rt.toLowerCase()));
      }
    }
  }
  const subj = m.subject || "";
  const subject =
    mode === "forward" ? (/^fwd?:/i.test(subj) ? subj : `Fwd: ${subj}`) : /^re:/i.test(subj) ? subj : `Re: ${subj}`;
  const who = m.from.name ? `${m.from.name} <${m.from.email}>` : m.from.email;
  const header =
    mode === "forward"
      ? `Begin forwarded message:\n\nFrom: ${who}\nSubject: ${subj}\nDate: ${fmtQuoteDate(m.date)}\nTo: ${m.to.map((p) => p.email).join(", ")}`
      : `On ${fmtQuoteDate(m.date)}, ${who} wrote:`;
  return {
    mode,
    from,
    to,
    cc,
    subject,
    text: "",
    quote: { header, html: m.html || "", text: m.text || "", forward: mode === "forward", of: m.id },
    inReplyTo: mode === "forward" ? null : m.messageId,
    references: mode === "forward" ? null : [m.references, m.messageId].filter(Boolean).join(" "),
    // (the conversation it answers: shown again once it's sent, if that's the one open then)
    threadId: mode === "forward" ? null : m.threadId || null,
    attachments:
      mode === "forward"
        ? (m.attachments || []).map((a) => ({ filename: a.filename, type: a.type, size: a.size, url: a.url }))
        : [],
  };
}

function dataBlob(url) {
  const i = url.indexOf(","), head = url.slice(5, i), body = url.slice(i + 1), b64 = /;base64$/i.test(head);
  const type = head.replace(/;base64$/i, "") || "application/octet-stream";
  if (!b64) return new Blob([decodeURIComponent(body)], { type });
  const bin = atob(body), bytes = new Uint8Array(bin.length);
  for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
  return new Blob([bytes], { type });
}

// A message being written, kept on this device every couple of seconds (its words and who it's to, not its attachments),
// till it's sent, saved as a draft or thrown away: so a draft that couldn't be saved, the app closed in the background,
// or a sign-in that's run out, loses nothing. Offered again when Mail next opens
const UNSENT = "mail:unsent";


// Sending waits a few seconds so it can be undone. Each message is a job, in pendingSends from then till Mail has it,
// and in the outbox; its id is its name there and to Mail, the same each time it's asked to go, so one asked again
// (its answer lost, say) is never sent twice (index.js send)
const pendingSends = new Set();

// Keep the compose sheet, the search field as it's typed in, and the reply at a conversation's foot, above the on-screen
// keyboard: iOS lays it over the page's foot, where those are, rather than making the page shorter (--kb, html.kb-up:
// app.css).
if (window.visualViewport) {
  const vv = window.visualViewport;
  let lastKb = -1;
  const onVV = () => {
    const kb = Math.max(0, viewH() - vv.height - vv.offsetTop);
    const v = kb > 60 ? Math.round(kb) : 0;
    if (v === lastKb) return;
    lastKb = v;
    document.documentElement.style.setProperty("--kb", `${v}px`);
    document.documentElement.classList.toggle("kb-up", v > 0);
    document.querySelector(".sheet")?.classList.toggle("kb", v > 0);
  };
  vv.addEventListener("resize", onVV);
  vv.addEventListener("scroll", onVV);
}

export { dataBlob, mine, pendingSends, replyDraft, UNSENT };
