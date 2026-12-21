// Hive 9.4: one on-device model for every app, and Rewrite with Hive.
//   generate({ task, text, language, voice, signal, report }) → { text, review }: the page's one Writing engine
//     (sharedLocalChat in /hive/roof/local-tool.js), the same one Hive answers with, so a loaded model serves every
//     app and two copies never load. Only writing tasks; never chat, lookups or anything that reads app data.
//   openRewrite(F, picked, { owner, downloads }): the sheet for text selected in any app (picked comes from Search,
//     roof/search.js). The rewrite is shown to check and edit; nothing in the app changes until Replace.
// The selected text and the rewrite stay in this page: they go to the engine (a worker on this device) and nowhere else.
import { el, btn, chip } from "./ui.js";

const hive = path => import("/hive/roof/" + path);
export const TASKS = Object.freeze([
  ["rewrite", "Clearer"], ["shorten", "Shorter"], ["expand", "Longer"], ["friendly", "Friendlier"], ["formal", "More formal"],
  ["bullets", "Checklist"], ["polish", "Fix spelling"], ["summary", "Summarise"], ["translate", "Translate"],
]);
const ALLOWED = new Set([...TASKS.map(([task]) => task), "title", "draft", "reply"]);
// (for words that aren't the person's own, only these: their voice doesn't apply to text they're reading)
const READING = new Set(["rewrite", "shorten", "bullets", "summary", "translate"]);
export const maxText = 1200;

export async function available() {
  const storage = await hive("local-storage.js");
  return storage.preferences().enabled && !!await storage.anyWriting();
}

export async function generate({ task, text, language, voice, signal, report } = {}) {
  if (!ALLOWED.has(task) || typeof text !== "string" || !text.trim() || text.length > maxText || /[\u202a-\u202e\u2066-\u2069]/.test(text)) throw Error("invalid");
  if (signal && !(signal instanceof AbortSignal)) throw Error("invalid");
  const { sharedLocalChat } = await hive("local-tool.js");
  const input = { task, text, ...(task === "translate" ? { language } : {}), ...(voice?.length ? { voice } : {}) };
  const result = await sharedLocalChat().run(input, signal || new AbortController().signal, report || (() => {}));
  return { text: result.text, review: result.review || "" };
}
export async function explain(error) {
  const { errors } = await hive("local-tool.js");
  return errors[error?.message] || errors.engine;
}

// The selection is still where it was, unchanged.
export function stillThere(p) {
  if (!p) return false;
  if (p.kind === "field") return p.el.isConnected && p.el.value.slice(p.start, p.end) === p.text;
  return p.host?.isConnected && p.range?.toString() === p.text;
}

function replace(p, text) {
  if (!stillThere(p)) return false;
  if (p.kind === "field") {
    const a = p.el;
    a.focus({ preventScroll: true });
    a.setSelectionRange(p.start, p.end);
    // (insertText keeps the field's own Undo; setRangeText is the fallback)
    if (!document.execCommand?.("insertText", false, text) || a.value.slice(p.start, p.start + text.length) !== text) {
      a.setRangeText(text, p.start, p.end, "end");
      a.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertReplacementText" }));
    }
    return a.value.slice(p.start, p.start + text.length) === text;
  }
  if (p.kind !== "rich") return false;
  p.host.focus?.({ preventScroll: true });
  const selection = getSelection();
  selection.removeAllRanges();
  selection.addRange(p.range);
  if (!document.execCommand?.("insertText", false, text)) {
    p.range.deleteContents();
    p.range.insertNode(document.createTextNode(text));
    p.host.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertReplacementText" }));
  }
  return true;
}

export async function openRewrite(F, picked, { owner, downloads } = {}) {
  const editable = picked.kind === "field" || picked.kind === "rich";
  const current = () => F.session?.view?.user?.id === owner && !F.signal?.aborted;
  let run = null, pending = null, h = null, kept = false;
  const source = el("blockquote", { class: "hw-source", text: picked.text });
  const say = el("p", { class: "hw-say", role: "status", "aria-live": "polite" });
  const result = el("textarea", { class: "hw-result", rows: "6", "aria-label": "Hive’s rewrite · check it before you use it", hidden: "" });
  const note = el("small", { class: "hw-note" });
  const language = el("select", { class: "hw-language", "aria-label": "Translate into", hidden: "" });
  const replaceBtn = btn("Replace selection", { primary: true, run: () => { pending = result.value; h?.close(); } });
  const copyBtn = btn("Copy", { run: async () => {
    try { await navigator.clipboard.writeText(result.value); F.toast?.("Copied."); } catch (_) { F.toast?.("Couldn’t copy. Select the text and copy it."); }
  } });
  const voiceBtn = btn("Keep my original as my voice", { small: true, run: async () => {
    if (kept || !owner || !current()) return;
    try {
      const { voiceBook } = await hive("local-voice.js");
      await voiceBook(owner, current).add(picked.text);
      kept = true; voiceBtn.hidden = true;
      say.textContent = "Kept on this device. Hive will write more like you.";
    } catch (error) { say.textContent = error?.message === "full" ? "Hive keeps 8 examples. Ask Hive to show your voice to forget one." : "Hive couldn’t keep that one. It needs 12 to 280 characters."; }
  } });
  const controls = el("div", { class: "hw-acts" }, ...(editable ? [replaceBtn] : []), copyBtn);
  controls.hidden = true;
  const voiceRow = el("div", { class: "hw-voice" }, voiceBtn);
  voiceRow.hidden = !editable || picked.text.trim().length < 12 || picked.text.length > 280;

  const write = async (task) => {
    if (task === "translate" && !language.value) {
      run?.abort(); run = null;
      for (const c of chips.querySelectorAll(".ifl-chip")) c.setAttribute("aria-pressed", String(c.dataset.task === task));
      controls.hidden = true; result.hidden = true; note.textContent = "";
      language.hidden = false; language.focus({ preventScroll: true });
      say.textContent = "Choose a language.";
      return;
    }
    run?.abort();
    const controller = run = new AbortController();
    controls.hidden = true; result.hidden = true; note.textContent = "";
    for (const c of chips.querySelectorAll(".ifl-chip")) c.setAttribute("aria-pressed", String(c.dataset.task === task));
    language.hidden = task !== "translate";
    say.textContent = "Writing on this device…";
    try {
      if (!await available()) {
        say.textContent = "Install Writing in Hive’s Downloads to rewrite on this device.";
        if (downloads) controls.replaceChildren(btn("Open Downloads", { primary: true, run: () => { h?.close(); downloads(); } }));
        controls.hidden = false;
        return;
      }
      let voice = [];
      if (editable && owner && !READING.has(task)) {
        const { voiceExamples } = await hive("local-tool.js");
        voice = await voiceExamples(owner, current, picked.text, controller.signal);
      }
      const answer = await generate({ task, text: picked.text, language: language.value, voice, signal: controller.signal, report: text => { if (run === controller) say.textContent = text; } });
      if (run !== controller || !current()) return;
      result.value = answer.text; result.hidden = false;
      note.textContent = answer.review;
      say.textContent = "Check it, and change anything, before you use it.";
      controls.replaceChildren(...(editable ? [replaceBtn] : []), copyBtn);
      controls.hidden = false;
    } catch (error) {
      if (run !== controller || controller.signal.aborted) return;
      say.textContent = error?.message === "changed" ? "Hive’s version changed a name, number or date, so it isn’t shown. Try another way." : await explain(error);
    }
  };
  language.add(new Option("Choose a language", ""));
  for (const lang of (await hive("local-model.js")).languages) language.add(new Option(lang, lang));
  language.addEventListener("change", () => { if (language.value) write("translate"); });
  const chips = el("div", { class: "hw-tasks", role: "group", "aria-label": "How should Hive rewrite it?" },
    ...TASKS.filter(([task]) => editable || READING.has(task)).map(([task, label]) => {
      const c = chip(label, { kind: "action", run: () => write(task) });
      c.dataset.task = task; c.setAttribute("aria-pressed", "false");
      return c;
    }));
  h = F.sheet.open({ sheet: "hive-rewrite", title: "Rewrite with Hive", app: "hive",
    body: el("div", { class: "hw" }, source, chips, language, say, result, note, controls, voiceRow),
    onClose: () => {
      run?.abort(); run = null;
      const text = pending; pending = null;
      if (text == null || !current()) return;
      // (after the sheet has gone, so the page behind it takes the focus and the change)
      requestAnimationFrame(() => F.toast?.(replace(picked, text) ? "Replaced with Hive’s rewrite." : "The text changed, so nothing was replaced. Select it again."));
    } });
  return h;
}
