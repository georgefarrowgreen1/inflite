// The cache contains only the public weights, shared by this browser profile.
// Never accept a URL, model name or instruction from a message or the model.
export const model = Object.freeze({
  name: "LFM2.5-1.2B-Instruct",
  label: "LFM2.5 · 1.2B Instruct",
  bytes: 730895168,
  sha256: "b1b3de114215d9507409a662a501a631095a479a419584e8a2ded6304b19b4f5",
  url: "https://huggingface.co/LiquidAI/LFM2.5-1.2B-Instruct-GGUF/resolve/8ed288026e23958ad9dfa92d53ed773a8eee7125/LFM2.5-1.2B-Instruct-Q4_K_M.gguf",
});

export const cacheName = "inflite-hive-weights";
export const cacheKey = "/hive/local/model-" + model.sha256;
export const maxInput = 1200;
export const localTasks = Object.freeze({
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
