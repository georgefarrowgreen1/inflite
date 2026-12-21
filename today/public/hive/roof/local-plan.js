// Hive 9.2: one request, several steps. "Remind me to book the table tomorrow at 9am and add dinner with Sam on
// Friday at 19:30" becomes two drafts, each reviewed on its own card like any other, with Approve all as a separate
// control.
//
// The owner's typed request is the only source of a step. It's split into clauses before a command word, and each
// clause is read by Hive's own action rules. Only a clause the rules can't read goes to the Writing model, which may
// say what kind of step it is (the schema in local-model.js is enforced while decoding). The title, day and time are
// always the clause's own, never the model's, and the result is read again by the same rules. Nothing here writes:
// each step is a draft.
import { localActionRequest, writtenDates } from "./local-actions.js";

export const maxSteps = 4;
const verbs = "remind|add|put|schedule|book|note|save|write|create|set|make|plan|check|block|pop|jot";
const split = new RegExp(`\\s*[,;]?\\s+(?:and then|then|and also|and|also)\\s+(?=(?:${verbs})\\b)|\\s*;\\s*|,\\s*(?=(?:${verbs})\\b)`, "i");
const dayWord = "today|tonight|tomorrow|the day after tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\\d{1,2} (?:january|february|march|april|may|june|july|august|september|october|november|december) \\d{4}";
const around = new RegExp(`^(?:plan|organi[sz]e|sort out|arrange) (?:my )?(?:this )?(?:on )?(${dayWord}) around (.+)$`, "i");
const dayIn = new RegExp(`\\b(?:on |this )?(${dayWord})\\b`, "i");
const timeIn = /\b(?:at )((?:[01]?\d|2[0-3])(?::[0-5]\d)?(?: ?[ap]\.?m\.?)?|noon|midnight)\b|\b((?:[01]?\d|2[0-3])(?::[0-5]\d)? ?[ap]\.?m\.?|(?:[01]?\d|2[0-3]):[0-5]\d)\b/i;
const kinds = new Set(["reminder", "event", "note", "checklist", "overview"]);
const plain = s => s.trim().replace(/[’]/g, "'").replace(/^(?:please[, ]+)?(?:(?:can|could|would|will) you (?:please )?)?/i, "").replace(/[?!.]+$/, "").trim();
const unsafe = /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069<>`]/;

// The clauses of a request with two to four steps, or null for an ordinary single request.
export function planClauses(raw, now = new Date()) {
  if (typeof raw !== "string" || raw.length > 1200 || unsafe.test(raw)) return null;
  const text = writtenDates(plain(raw), now);
  const plan = around.exec(text);
  if (plan) {
    const items = plan[2].split(/\s*,\s*(?:and\s+)?|\s+and\s+/i).map(s => s.trim()).filter(Boolean);
    return items.length >= 1 && items.length <= maxSteps && items.every(s => s.length <= 200)
      ? items.map(item => ({ text:item, day:plan[1].toLowerCase(), event:true })) : null;
  }
  const parts = text.split(split).map(s => s.trim()).filter(Boolean);
  return parts.length >= 2 && parts.length <= maxSteps && parts.every(s => s.length >= 3 && s.length <= 300) ? parts.map(text => ({ text })) : null;
}

// The day and time as the owner wrote them, as a phrase the action rules read ("on friday at 19:30").
export function whenOf(text, day) {
  const d = day || dayIn.exec(text)?.[1], t = timeIn.exec(text);
  const time = t && (t[1] || t[2]);
  return [d && (/^(?:today|tonight|tomorrow|the day after tomorrow)$/i.test(d) ? d : "on " + d), time && "at " + time]
    .filter(Boolean).join(" ").toLowerCase();
}
const strip = text => text.replace(new RegExp(`\\s*\\b(?:on |this )?(?:${dayWord})\\b`, "ig"), "")
  .replace(/\s*\b(?:at )?(?:(?:[01]?\d|2[0-3])(?::[0-5]\d)? ?[ap]\.?m\.?|(?:[01]?\d|2[0-3]):[0-5]\d|noon|midnight)\b/ig, "")
  .replace(/\s+at\s+\d{1,2}\s*$/i, "").replace(/\s+/g, " ").trim();
const titled = s => { const t = s.replace(/^(?:the|my|a|an) /i, "").trim(); return t && t[0].toUpperCase() + t.slice(1); };

export function command(kind, title, clause, day) {
  const when = whenOf(clause, day);
  if (kind === "reminder") return ("remind me to " + title.replace(/^to /i, "") + " " + when).trim();
  if (kind === "event") {
    const t = timeIn.exec(clause), bare = !t && /\bat (\d{1,2})\b/i.exec(clause)?.[1];
    return ("add event " + title + " " + [when, bare && "at " + bare].filter(Boolean).join(" ")).trim();
  }
  if (kind === "note") return "save a note: " + clause.replace(/^(?:make a |take a |jot down a |add a )?note(?: that| down| of)?[:,]?\s*/i, "");
  return "";
}

// A clause the action rules don't read on its own, but whose shape is plain: "add dinner with Sam on Friday at 19:30"
// (a calendar verb with a day or time) is an event, and "jot down …" is a note. The title is the clause's own words.
const question = /^(?:what|who|whom|whose|when|where|why|how|which|is|are|was|were|do|does|did|can|could|should|would|will)\b/i;
const leading = /^(?:remind me (?:to )?|add |put |pop |schedule |block (?:out )?|note (?:that )?|write down |jot (?:down )?)/i;
const social = /\b(?:with \p{Lu}|coffee|lunch|dinner|breakfast|brunch|drinks|meeting|appointment|party|match|class|session)\b/u;
const eventVerb = /^(?:add|put|schedule|book|block(?: out)?|pencil in|plan)\s+(?:in\s+)?/i;
const noteVerb = /^(?:note|jot(?: down)?|write down)\s+(?:that\s+)?/i;
export function guessed(text, now) {
  if (eventVerb.test(text) && (dayIn.test(text) || timeIn.test(text))) {
    const title = titled(strip(text.replace(eventVerb, "")).replace(/\s+(?:to|in|on) (?:my |the )?calendar$/i, ""));
    const parsed = title && title.length <= 100 ? localActionRequest(command("event", title, text), null, now) : null;
    return parsed?.action === "event" ? parsed : null;
  }
  if (noteVerb.test(text)) {
    const body = text.replace(noteVerb, "").trim();
    const parsed = body.length >= 3 ? localActionRequest("save a note: " + body, null, now) : null;
    return parsed?.action === "note" ? parsed : null;
  }
  // Anything else with a day or time is something to do, or, when it's a meal or a meeting or is with someone,
  // something happening then. (Measured: the Writing model's answers on these matched this rule and no better.)
  if (!question.test(text) && (dayIn.test(text) || timeIn.test(text))) {
    const title = titled(strip(text.replace(leading, "")));
    if (!title || title.length > 100) return null;
    const kind = social.test(text) ? "event" : "reminder";
    const parsed = localActionRequest(command(kind, kind === "event" ? title : title.toLowerCase(), text), null, now);
    return parsed?.action === kind ? parsed : null;
  }
  return null;
}

// The steps for a request: { steps:[{ input, label }], skipped:[clause] } or null when it isn't a plan.
// typed(clause, signal) asks the Writing model what kind of step a clause is; it's only called for a clause the rules
// can't read, and only its kind is used: the title, day and time are the clause's own.
export async function planSteps(raw, { now = new Date(), typed = null, signal } = {}) {
  const clauses = planClauses(raw, now);
  if (!clauses) return null;
  const steps = [], skipped = [];
  for (const clause of clauses) {
    signal?.throwIfAborted();
    let input = null;
    if (clause.event) {
      const title = titled(strip(clause.text));
      if (title) input = localActionRequest(command("event", title, clause.text, clause.day), null, now);
    } else {
      input = localActionRequest(clause.text, null, now);
      if (input && !kinds.has(input.action)) input = null;
      if (!input) input = guessed(clause.text, now);
      if (!input && typed && !question.test(clause.text)) {
        let proposal = null;
        try { proposal = await typed(clause.text, signal); } catch (error) { if (signal?.aborted) throw error; }
        const kind = proposal?.type, title = titled(strip(clause.text.replace(leading, "")));
        if (["reminder", "event", "note"].includes(kind) && title && title.length <= 100) {
          const parsed = localActionRequest(command(kind, kind === "event" ? title : title.toLowerCase(), clause.text), null, now);
          if (parsed && parsed.action === kind) input = parsed;
        }
      }
    }
    if (input && kinds.has(input.action)) steps.push({ input:{ ...input, planned:true }, label:clause.text });
    else skipped.push(clause.text);
  }
  return { steps, skipped };
}

// Read the model's JSON. Anything else is no proposal.
export function proposal(text) {
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" && typeof value.type === "string" ? { type:value.type } : null;
  } catch { return null; }
}
