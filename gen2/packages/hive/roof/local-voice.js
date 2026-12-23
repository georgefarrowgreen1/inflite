// Hive 9.4: Your voice. A few messages the person wrote and chose to keep show Hive how they write. They're kept on
// this device only, encrypted with the browser's device key (encryptedRows), and never sent anywhere. The model never
// sees them: Hive reads them for how the person writes and tells the model only that (voiceStyle in local-model.js).
import { encryptedRows } from "./local-private.js";
import { voiceSample, voiceMax } from "./local-model.js";

export const voicePrefix = "ifl:hive:voice:1:";
export const voiceRows = voiceMax, voiceMin = 12;
const year = 365 * 86400000;

// One line of the person's own words, or null. Whitespace and line breaks become single spaces.
export function voiceText(text) {
  if (typeof text !== "string") return null;
  const line = text.replace(/[\u202a-\u202e\u2066-\u2069]/g, "").replace(/[\u0000-\u001f\u007f\s]+/g, " ").trim();
  return line.length >= voiceMin && line.length <= voiceSample ? line : null;
}

export function voiceBook(owner, current, options = {}) {
  const rows = encryptedRows(voicePrefix, owner, current, options.keyFor, options.storage);
  return {
    list: () => rows.edit(),
    add(text) {
      const line = voiceText(text);
      if (!line) return Promise.reject(Error("invalid"));
      return rows.edit({ mutate(kept, now) {
        const others = kept.filter(r => r.text !== line);
        if (others.length >= voiceRows) throw Error("full");
        return [{ id: crypto.randomUUID(), text: line, until: now + year }, ...others];
      } });
    },
    remove(row) {
      return rows.edit({ mutate(kept) {
        if (!kept.some(r => r.id === row?.id && r.text === row.text)) throw Error("changed");
        return kept.filter(r => r.id !== row.id);
      } });
    },
    clear: () => rows.edit({ clear: true }),
  };
}

// The examples Hive reads for the person's style (voiceStyle in local-model.js): all of them, those that share the most
// words with what's being written first.
const stop = new Set("the and for you your are was this that with have has had not but can will just from they them our out about been were would could should into than then there their what when which who how all any its it's i'm i've i'll".split(" "));
const words = text => new Set((text.toLowerCase().match(/[\p{L}\d']{3,}/gu) || []).filter(w => !stop.has(w)));
export function voiceFor(text, rows) {
  const lines = (rows || []).map(r => r?.text).filter(t => voiceText(t) === t).slice(0, voiceRows);
  const wanted = words(text);
  const score = line => { let n = 0; for (const w of words(line)) if (wanted.has(w)) n++; return n; };
  return lines.map((line, i) => ({ line, i, n: score(line) })).sort((a, b) => b.n - a.n || a.i - b.i).map(r => r.line);
}
