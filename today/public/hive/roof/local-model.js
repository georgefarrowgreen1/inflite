// The cache contains only the public weights, shared by this browser profile.
// Never accept a URL, model name or instruction from a message or the model.
export const model = Object.freeze({
  id: "writing", title: "Writing", description: "Rewrite, proofread, summarise and draft.",
  name: "LFM2.5-1.2B-Instruct",
  label: "LFM2.5 · 1.2B Instruct",
  bytes: 730895168,
  sha256: "b1b3de114215d9507409a662a501a631095a479a419584e8a2ded6304b19b4f5",
  url: "https://huggingface.co/LiquidAI/LFM2.5-1.2B-Instruct-GGUF/resolve/8ed288026e23958ad9dfa92d53ed773a8eee7125/LFM2.5-1.2B-Instruct-Q4_K_M.gguf",
});

export const runtime = "/assets/hive-local/4.0.0/";
export const packs = Object.freeze({
  spelling: Object.freeze({
    id: "spelling", title: "Spelling", label: "British English · SCOWL",
    description: "Check spelling and common grammar mistakes.", bytes: 605018,
    sha256: "bff370adfd69f413d88d513e7f93104d57f6f812fdc11000805fdb59033fc144",
    url: runtime + "english.json",
  }),
  tone: Object.freeze({
    id: "tone", title: "Tone", label: "VADER · English",
    description: "Check how a message might sound.", bytes: 118665,
    sha256: "2899cb100747940ebf0558abffb35270c942a24376fdaa9ba4530b23fd709841",
    url: runtime + "tone.json",
  }),
  meaning: Object.freeze({
    id: "meaning", title: "Search & highlights", label: "MiniLM L6 v2 · Q4_0",
    description: "Find related passages and pick out key sentences.", bytes: 19699648,
    sha256: "8cb01a79a55e00a936ca17a07886302bbb005680afd4255d570787ba4b8c8c1d",
    url: "https://huggingface.co/second-state/All-MiniLM-L6-v2-Embedding-GGUF/resolve/544f204f2eaa2d71361ffc74d6df7170285b286a/all-MiniLM-L6-v2-Q4_0.gguf",
  }),
  writing: model,
});
export function packFor(id) {
  if (typeof id !== "string" || !Object.hasOwn(packs, id)) throw Error("invalid");
  return packs[id];
}
export const sizeOf = bytes => bytes < 1000000 ? Math.ceil(bytes / 1000) + " KB" :
  Number((bytes / 1000000).toFixed(bytes < 100000000 ? 1 : 0)) + " MB";
export const usesWasm = pack => pack === model || pack === packs.meaning;
export const maxInput = 1200;
export const localTasks = Object.freeze({
  draft: ["Write a short draft for the user to review. Use only stated facts. Never claim to have taken action. Output the draft only.", 148],
  polish: ["Correct spelling, capitalisation and punctuation. Keep the original meaning and wording. Only output the corrected text.", 48],
  summary: ["Summarise this text in one short sentence. Retain the facts, names, times, units and negations. Only output the summary.", 56],
  title: ["Give this note a specific title of at most six words. Output just the title.", 20],
});

export function localPrompt(task, text) {
  if (typeof task !== "string" || !Object.hasOwn(localTasks, task) || typeof text !== "string" || !text.trim() || text.length > maxInput) return null;
  return localTasks[task][0] + "\n\nText: " + JSON.stringify(text.trim()).replaceAll("<", "\\u003c");
}

// Reject obvious fabrications. Matching tokens alone cannot tell whether a
// model has associated a time with the right person, so still require review.
function details(text) {
  return text.toLowerCase().match(/[£$€]?\d+(?:[.,:]\d+)*(?:%|\s?(?:am|pm|km|mph|kg|w)\b)?|\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|yesterday|noon|midnight)\b/g) || [];
}

export function reviewLocalAnswer(task, source, answer) {
  if (task === "title" && answer.trim().split(/\s+/).length > 6) throw Error("incomplete");
  const remaining = details(source);
  const specific = remaining.length > 0;
  for (const value of details(answer)) {
    const i = remaining.indexOf(value);
    if (i === -1) throw Error("changed");
    remaining.splice(i, 1);
  }
  const negatives = text => (text.match(/\b(?:no|not|never|cannot|without|(?:is|are|was|were|do|does|did|has|have|had|ca|could|wo|would|should|must|need)n['’]?t)\b/gi) || []).length;
  if (task === "polish") {
    if (remaining.length || negatives(source) !== negatives(answer)) throw Error("changed");
    // A mid-sentence capitalised word can be a name. A conservative refusal
    // is preferable to silently changing the recipient in a corrected draft.
    const original = new Set(source.toLowerCase().match(/\p{L}+/gu));
    for (const m of answer.matchAll(/\b\p{Lu}\p{L}+\b/gu)) {
      if (m.index && !/[.?!]\s*$/u.test(answer.slice(0, m.index)) && !original.has(m[0].toLowerCase())) throw Error("changed");
    }
  }
  return specific || negatives(source)
    ? "Check who did what and when. Compare dates, numbers and decisions with your text."
    : "Check the wording and facts before using this.";
}
