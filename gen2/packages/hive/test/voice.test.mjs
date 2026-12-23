// The first generation’s own tests of these files, word for word but for where they are and who’s in them.
// Hive 9.4: Your voice, Longer and Translate, and the review that keeps facts out of style examples.
import test from "node:test";
import assert from "node:assert/strict";
import { localPrompt, reviewLocalAnswer, voiceNote, voiceStyle, languages, localCompletionPlan } from "../roof/local-model.js";
import { voiceBook, voiceFor, voiceText, voiceRows } from "../roof/local-voice.js";
import { writingRequest } from "../roof/local-router.js";
import { capabilityRequest } from "../roof/local-capabilities.js";

const memory = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m }; };

test("voice examples are one plain line of the person's own words", () => {
  assert.equal(voiceText("  Hi both,\n\nsee you   there. "), "Hi both, see you there.");
  assert.equal(voiceText("too short"), null);
  assert.equal(voiceText("x".repeat(281)), null);
  assert.equal(voiceText("Cheers, see you\u202e soon then"), "Cheers, see you soon then");
});

test("examples are kept encrypted, at most eight, and can be forgotten", async () => {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const storage = memory();
  const book = voiceBook("owner-1", () => true, { keyFor: async () => key, storage });
  await book.add("Thanks so much, that's brilliant. Speak soon!");
  await book.add("Morning both, quick one: can we move this to Thursday?");
  const rows = await book.list();
  assert.equal(rows.length, 2);
  assert.equal(rows[0].text, "Morning both, quick one: can we move this to Thursday?");
  assert.ok(rows[0].until > Date.now() + 300 * 86400000);
  assert.doesNotMatch([...storage.m.values()].join(""), /brilliant|Thursday/, "nothing readable is stored");
  assert.ok([...storage.m.keys()].every(k => k.startsWith("ifl:hive:voice:1:")));
  for (let i = 0; i < voiceRows - 2; i++) await book.add("Another message I wrote, number " + i);
  await assert.rejects(book.add("One more message I wrote here"), /full/);
  await book.remove(rows[1]);
  assert.equal((await book.list()).length, voiceRows - 1);
  await assert.rejects(book.remove({ id: rows[1].id, text: rows[1].text }), /changed/);
  await assert.rejects(book.add("short"), /invalid/);
  // Another account can't read them.
  assert.deepEqual(await voiceBook("owner-2", () => true, { keyFor: async () => key, storage }).list(), []);
});

test("all the examples are read, the closest first", () => {
  const rows = ["Hi Ada, lunch on me next time!", "Quick update on the budget: all on track.", "Thanks for the invite, I'd love to come.", "Running late, be there in 10."]
    .map((text, i) => ({ id: String(i), text }));
  const picked = voiceFor("thanks for inviting me to the party", rows);
  assert.equal(picked.length, 4);
  assert.equal(picked[0], "Thanks for the invite, I'd love to come.");
  assert.equal(voiceFor("x", [{ text: "x".repeat(400) }]).length, 0);
});

test("the model is told how the person writes, never what they wrote", () => {
  const voice = ["Hi both, all sorted! Cheers", "Hi Ada, can't wait, see you there! Cheers", "Hi, I'll bring the snacks! Cheers"];
  assert.deepEqual(voiceStyle(voice), ["relaxed, with contractions", "short sentences", "exclamation marks", "start with “Hi”", "end with “Cheers”"]);
  assert.deepEqual(voiceStyle(["I would be grateful if you could confirm the arrangements for the conference at your earliest convenience.", "Please find attached the minutes from the meeting held with the board of trustees last month."]),
    ["careful, with few contractions", "medium-length sentences"]);
  assert.ok(voiceStyle(["ok cool see u later then 👍", "yeah sounds good to me 😊"]).includes("all lower case"));
  const prompt = localPrompt("friendly", "Send me the report", { voice });
  assert.match(prompt, /Write it the way this person writes: relaxed, with contractions, short sentences/);
  assert.doesNotMatch(prompt, /snacks|Ada|sorted/, "no words of theirs reach the model");
  assert.ok(prompt.indexOf("Text: ") > prompt.indexOf("this person writes"), "the text comes after the style");
  assert.equal(voiceNote("summary", voice), "", "a summary isn't written in a voice");
  assert.equal(voiceNote("draft", []), "");
  assert.throws(() => voiceNote("draft", Array(9).fill("A message I wrote once")), /invalid/);
  assert.throws(() => voiceNote("draft", ["Hello\nthere friend of mine"]), /invalid/);
  assert.match(localPrompt("draft", "Write a note to Ada about Friday", { voice }), /this person writes[\s\S]*Reply with just the short message/);
});

test("Translate needs one of the offered languages", async () => {
  assert.ok(languages.includes("French"));
  assert.match(localPrompt("translate", "See you on Friday", { language: "French" }), /^Translate the text into French\./);
  assert.equal(localPrompt("translate", "See you on Friday", { language: "Klingon" }), null);
  assert.equal(localPrompt("translate", "See you on Friday"), null);
  const plan = await localCompletionPlan({ task: "translate", text: "See you on Friday", language: "Spanish" }, 1024, async t => Math.ceil(t.length / 4));
  assert.equal(plan.maxTokens, 240);
  assert.match(plan.messages[0].content, /Spanish/);
});

test("the review keeps names from examples out of the answer", () => {
  const voice = ["Hi Maya, all sorted for Tuesday at 3pm. Cheers, Tom"];
  assert.throws(() => reviewLocalAnswer("friendly", "Can you send me the file", "Hi Maya, could you send me the file?", voice), /changed/);
  assert.throws(() => reviewLocalAnswer("friendly", "Can you send me the file", "Could you send me the file by Tuesday?", voice), /changed/);
  assert.throws(() => reviewLocalAnswer("friendly", "Can you send me the file", "Could you send me the file? Cheers, Tom", voice), /changed/);
  // The greeting and sign-off the style asks for are fine.
  assert.doesNotThrow(() => reviewLocalAnswer("friendly", "Can you send me the file", "Hi, could you send me the file, please? Cheers", voice));
  assert.doesNotThrow(() => reviewLocalAnswer("friendly", "Can you send me the file", "Could you send me the file, please?", voice));
});

test("Longer adds words, never names, numbers or cancellations", () => {
  assert.doesNotThrow(() => reviewLocalAnswer("expand", "thanks for lunch, see you soon", "Thank you so much for lunch. It was lovely to catch up, and I hope to see you again soon."));
  assert.throws(() => reviewLocalAnswer("expand", "thanks for lunch", "Thanks for lunch at 1pm."), /changed/);
  assert.throws(() => reviewLocalAnswer("expand", "thanks for lunch", "Thanks for lunch, and say hello to Tom."), /changed/);
  assert.throws(() => reviewLocalAnswer("expand", "the meeting is on", "The meeting is on, not cancelled."), /changed/);
  assert.throws(() => reviewLocalAnswer("translate", "Bonjour", "Bonjour"), /incomplete/);
});

test("Hive reads requests to translate, lengthen and keep a voice", () => {
  assert.deepEqual(writingRequest("Translate into German: Thanks for today"), { task: "translate", text: "Thanks for today", language: "German", previous: false });
  assert.equal(writingRequest("translate that into German", ""), null);
  assert.equal(writingRequest("translate that into German", "Danke").task, "translate");
  assert.equal(writingRequest("Translate into Elvish: hi there"), null);
  assert.equal(writingRequest("Make this longer: see you then").task, "expand");
  assert.equal(capabilityRequest("Show my voice").kind, "voice");
  assert.equal(capabilityRequest("write like me").kind, "voice");
  const sample = capabilityRequest("Learn my voice from: Cheers both, see you on the other side!");
  assert.equal(sample.kind, "voice");
  assert.equal(sample.sample, "Cheers both, see you on the other side!");
  assert.equal(capabilityRequest("Learn my voice from: hi"), undefined);
});
