import { maxInput, languages } from "./local-model.js";

// Select a bounded tool before any model or runtime is fetched. Only the
// explicit user request is routed. Never interpret text returned by a model.
export const modes = Object.freeze({
  auto: "Automatic", rewrite: "Rephrase", shorten: "Shorten", bullets: "Bullet points", friendly: "Make friendlier", formal: "Make professional",
  spelling: "Spelling & grammar", tone: "Check tone",
  highlights: "Key sentences", search: "Search by meaning", dates: "Find dates & times",
  calculate: "Calculate", app: "Find an app", title: "Suggest a title",
  polish: "Proofread", summary: "Summarise", draft: "Write a draft",
});

// Route only self-contained requests or an explicit reference to the last
// visible answer. Never pull private app context or infer a write permission.
const writingIntents = [
  ["expand", /^(?:expand|lengthen|flesh (?:this|it|that) out|make (?:this|it|that|the (?:text|message)) longer|write (?:this|it|that) out in full)$/i],
  ["shorten", /^(?:shorten|make (?:this|it|that|the (?:text|message)) (?:shorter|more concise)|condense)$/i],
  ["bullets", /^(?:(?:turn|put|convert) (?:this|it|that) (?:in)?to (?:a list of )?bullet points|bullet points|bullet list|list (?:the )?key points)$/i],
  ["friendly", /^(?:(?:make|rewrite) (?:this|it|that)(?:(?: to)? sound)? (?:friendlier|warmer|more friendly|more politely|more polite)|rewrite in a friendly tone)$/i],
  ["formal", /^(?:(?:make|rewrite) (?:this|it|that)(?:(?: to)? sound)? (?:more )?(?:formal|professional|professionally)|rewrite in a professional tone)$/i],
  ["summary", /^(?:summari[sz]e|give me a summary of|tldr|tl;dr)$/i],
  ["title", /^(?:(?:suggest|give me|write|create) a (?:title|subject line)(?: for)?|subject line|title)$/i],
  ["polish", /^(?:proofread|polish|fix (?:my |the )?grammar|correct (?:the )?(?:grammar|spelling))$/i],
  ["rewrite", /^(?:rewrite|rephrase|improve (?:this|the wording))$/i],
];

export function writingRequest(source, previous = "") {
  if (!source || source.length > maxInput) return null;
  const request = source.trim().replace(/^(?:(?:can|could|would) you )?(?:please )?/i, "");
  const parts = /^([^:\n]{1,90})[:\n]\s*([\s\S]+)$/.exec(request);
  const direct = /^(proofread|polish|shorten|rephrase|summari[sz]e)\s+(?:this |the following )?["“]([^"”]+)["”][.!?]?$/i.exec(request);
  if (direct && direct[2].trim()) {
    const task = writingIntents.find(([, pattern]) => pattern.test(direct[1]))?.[0];
    if (task) return {task, text:direct[2].trim()};
  }
  const subject = (parts ? parts[1] : request).trim().replace(/[.?!]+$/, "");
  const follow = !parts && /\b(?:this|that|it|your (?:last |previous )?(?:answer|reply|response))\b/i.test(subject);
  // Hive 9.4: "Translate into French: …", or "translate that into Spanish" for the last answer.
  const into = /^translate(?: (?:this|it|that|the following|your (?:last |previous )?(?:answer|reply|response)))? (?:in)?to (\p{L}+)$/iu.exec(subject);
  const language = into && languages.find(l => l.toLowerCase() === into[1].toLowerCase());
  if (language) {
    const text = (parts ? parts[2] : follow && previous.length <= maxInput ? previous : "").trim();
    if (text) return { task:"translate", text, language, previous:!parts };
  }
  const action = subject.replace(/\s+(?:this(?: (?:text|email|message|note|draft))?|the following(?: (?:text|email|message|note|draft))?|it|that|your (?:last |previous )?(?:answer|reply|response))$/i, "");
  if (parts || follow && previous && previous.length <= maxInput) {
    const rule = writingIntents.find(([, pattern]) => pattern.test(action) || pattern.test(subject));
    if (rule) {
      const task = rule[0], text = (parts ? parts[2] : previous).trim();
      if (text) return { task, text, previous: !!follow };
    }
  }
  // Generating a draft is local. Looking things up or sending it still uses
  // the normal review path. Keep the full instruction for the writing model.
  if (/^(?:write|draft|compose) (?:me )?(?:(?:a|an|some) )?(?:(?:short|quick|friendly|polite|professional|brief|formal|thank[- ]you) ){0,3}(?:email|message|note|invitation|reply|apology|text|reminder)\b.{4,}/i.test(request)
    && !/\b(?:and (?:then )?(?:send|post|schedule|save|create|add)|(?:my|the) (?:inbox|calendar|emails?|contacts?|notes|repository|workouts?|rides?)|latest|weather|forecast|attached|above|previous|sources?|search|look up|codebase|github)\b/i.test(request)) {
    return { task:"draft", text:request };
  }
  return null;
}

const instructions = [
  ["tone", /^(?:check (?:the )?tone(?: of)?|tone|sentiment|how does this sound)\b/i],
  ["spelling", /^(?:spell[ -]?check|check (?:my )?(?:grammar|spelling)|fix (?:my )?(?:spelling|typos))\b/i],
  ["highlights", /^(?:key (?:points|sentences)|highlights?|pick out key sentences)\b/i],
  ["summary", /^(?:summari[sz]e|summary|tl;dr)\b/i],
  ["dates", /^(?:(?:find|extract) (?:the )?(?:dates?(?: and times?)?|times?|deadlines?)|dates?|deadlines?)\b/i],
  ["title", /^(?:(?:suggest|give me) a title(?: for)?|title)\b/i],
  ["polish", /^(?:proofread|polish)\b/i],
  ["draft", /^(?:draft|write|rewrite|compose)\b/i],
  ["app", /^(?:open|launch|go to|which app for)\b/i],
];
const apps = [
  ["Fitness", /\b(?:fitness|cycling|ride|workouts?|cadence|power|heart rate)\b/i],
  ["Weather", /\b(?:weather|rain|forecast|snow|temperature)\b/i],
  ["Calendar", /\b(?:calendar|meetings?|appointments?|events?)\b/i],
  ["Mail", /\b(?:mail|emails?|inbox)\b/i], ["Notes", /\b(?:notes?|checklist)\b/i],
  ["Chats", /\b(?:chats?|messages?)\b/i], ["People", /\b(?:people|contacts?)\b/i],
  ["Markets", /\b(?:markets?|stocks?|portfolio)\b/i],
];

export function routeLocal(mode, source, query = "", installed = {}) {
  let task = mode, text = source.trim();
  if (!Object.hasOwn(modes, task)) throw Error("invalid");
  if (mode === "auto") {
    const request = text.replace(/^(?:please|can you|could you)\s+/i, "");
    const writing = writingRequest(request);
    if (writing && (writing.task !== "summary" || installed.writing?.ready))
      return { ...writing, pack:"writing" };
    const search = /^(?:find|search for|search)\s+([^:\n]{1,120})[:\n]\s*([\s\S]+)/i.exec(request);
    const match = instructions.find(([, re]) => re.test(request));
    if (match) {
      task = match[0];
      text = request.replace(match[1], "").replace(/^[\s:?–-]+/, "");
      if (task === "draft") text = request;
    } else if (search) {
      task = "search"; query = search[1]; text = search[2];
    } else if (/^calculate\b/i.test(request) || /^(?:what(?: is|['’]s)[: ]+)?[-+]?\d[\d.]*\s*[+×x*/÷−-]\s*[-+]?\d[\d.]*\??$/i.test(request)) {
      task = "calculate"; text = request;
    } else if (/^(?:when|what|show|is it|find|where|how much|will)\b/i.test(request) && apps.some(([, re]) => re.test(request))) {
      task = "app";
    } else task = installed.writing?.ready && !installed.spelling?.ready ? "polish" : "spelling";
  }
  // For an automatic request prefer an already installed, capable tool.
  if (mode === "auto" && task === "summary" && !installed.writing?.ready) task = "highlights";
  if (task === "highlights" && !/(?<=[.!?])\s+\S|\n\s*\S/.test(text.trim())) return { task, text, pack:null };
  const pack = { spelling:"spelling", tone:"tone", highlights:"meaning", search:"meaning",
    title:"writing", draft:"writing", polish:"writing", summary:"writing",
    rewrite:"writing", shorten:"writing", bullets:"writing", friendly:"writing", formal:"writing" }[task] || null;
  return { task, text: text.trim(), query: query.trim(), pack };
}

function calculate(input) {
  const expression = input.replace(/^(?:what(?: is|['’]s)|calculate)[: ]+/i, "").replaceAll("−","-").replace(/\?$/, "").trim();
  const m = /^([+-]?\d{1,12}(?:\.\d{1,8})?)\s*([+×x*/÷-])\s*([+-]?\d{1,12}(?:\.\d{1,8})?)$/i.exec(expression);
  if (!m) throw Error("calculation");
  const a = Number(m[1]), b = Number(m[3]);
  const value = m[2] === "+" ? a+b : m[2] === "-" ? a-b : /[÷/]/.test(m[2]) ? a/b : a*b;
  if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) throw Error("calculation");
  const answer = Number.isSafeInteger(value) ? value : Number(value.toPrecision(15));
  return { result: expression + " = " + answer, review: "Calculated on this device." };
}

export function builtIn({ task, text }) {
  if (task === "calculate") return calculate(text);
  if (task === "highlights") return { result:text, review:"Already a single passage. Choose Summarise to rewrite it." };
  if (task === "app") {
    const matches = apps.filter(([, re]) => re.test(text));
    if (matches.length !== 1) throw Error("app");
    const app = matches[0][0];
    return { result: app, path: "/" + app.toLowerCase() + "/", review: "Only the app will open. Your text stays here." };
  }
  if (task !== "dates") throw Error("invalid");
  const date = /\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|today|tomorrow|yesterday|noon|midnight|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{1,2}(?:st|nd|rd|th)?\s+(?:january|february|march|april|may|june|july|august|september|october|november|december)|(?:[01]?\d|2[0-3]):[0-5]\d|\d{1,2}\s?[ap]m)\b/i;
  const lines = text.split(/(?<=[.!?])\s+|\n+/).filter(line => date.test(line));
  return { result: lines.join("\n") || "No dates or times found.", review: "Original sentences only. Nothing was added to Calendar." };
}
