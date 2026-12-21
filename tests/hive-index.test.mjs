// Hive 9.5: the personal index is built in slices, kept encrypted, follows edits and deletions, and finds by meaning.
import test from "node:test";
import assert from "node:assert/strict";
import { personalIndex, itemOf, lineOf, quantize, similarity, hrefOf, indexLimits, sources, recordOf, threadOf, queryLine, findInIndex } from "../today/public/hive/roof/local-index.js";
import { capabilityRequest, memoryProposal } from "../today/public/hive/roof/local-capabilities.js";

const memoryStore = () => {
  const rows = new Map();
  return {
    rows,
    all: async scope => [...rows.values()].filter(r => r.scope === scope).map(r => ({ ...r, sealed: new Uint8Array(r.sealed) })),
    put: async list => { for (const r of list) rows.set(r.key, { ...r, sealed: new Uint8Array(r.sealed) }); },
    remove: async keys => { for (const k of keys) rows.delete(k); },
  };
};
const id = n => n.toString(16).padStart(32, "0");
const uuid = n => "00000000-0000-4000-8000-" + n.toString(16).padStart(12, "0");
// (a pretend meaning: one direction for each topic word, so related lines point the same way)
const topics = ["bike", "dentist", "budget", "holiday", "coach", "lunch"];
const meaning = line => Array.from({ length: indexLimits.dims }, (_, i) => {
  const t = topics.findIndex(w => line.toLowerCase().includes(w));
  return i === (t >= 0 ? t : 50) ? 1 : 0.01;
});

test("each record is read as one short, clean line", () => {
  assert.equal(lineOf({ title: "Bike service", text: "Book the bike in\nfor new brakes" }), "Bike service · Book the bike in for new brakes");
  assert.equal(lineOf({ title: "Same", text: "Same start" }), "Same start");
  assert.ok(lineOf({ title: "x", text: "y".repeat(500) }).length <= indexLimits.line);
  assert.equal(itemOf("notes", { id: "nope", title: "x" }), null);
  assert.equal(itemOf("notes", { id: id(1), title: "x", deleted: true }), null);
  assert.equal(itemOf("mail", { id: id(1), title: "x" }), null);
  assert.equal(itemOf("history", { id: uuid(1), title: "Plan my week" }).ref, uuid(1));
  assert.equal(hrefOf({ app: "notes", ref: id(7) }), "/notes/#item=" + id(7));
  assert.equal(hrefOf({ app: "history", ref: uuid(7) }), null);
  assert.equal(itemOf("notes", { id: id(1), title: "Safe\u202e title" }).title, "Safe title");
});

test("meanings are kept as unit vectors in one byte each", () => {
  const q = quantize(meaning("bike"));
  assert.equal(q.length, 384);
  assert.ok(q instanceof Int8Array);
  assert.ok(similarity(q, quantize(meaning("my bike"))) > 0.99);
  assert.ok(similarity(q, quantize(meaning("dentist"))) < 0.2);
  assert.throws(() => quantize([1, 2, 3]), /invalid/);
  assert.throws(() => quantize(Array(384).fill(NaN)), /invalid/);
});

test("the index is built a slice at a time, encrypted, and finds by meaning", async () => {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const store = memoryStore();
  const index = personalIndex("owner-a", () => true, { keyFor: async () => key, store });
  const notes = Array.from({ length: 30 }, (_, n) => ({ id: id(n + 1), title: n === 3 ? "Bike service" : "Note " + n, text: n === 3 ? "New brake pads before the sportive" : "Something " + n, version: 1 }));
  const data = {
    notes: notes,
    people: [{ id: id(100), title: "Sam Carter", text: "Cycling coach", version: 2 }],
    calendar: [{ id: id(200), title: "Dentist", text: "Check-up at the clinic", version: 1, at: 5 }],
    history: [{ id: uuid(1), title: "Plan a holiday in Wales", text: "Plan a holiday in Wales", at: 9 }],
  };
  const reads = [];
  const readSource = async (app, cursor) => {
    reads.push(app + "@" + cursor);
    const start = cursor ? Number(cursor) : 0, page = data[app].slice(start, start + indexLimits.slice);
    return { records: page, cursor: start + indexLimits.slice < data[app].length ? String(start + indexLimits.slice) : null };
  };
  let embedded = 0;
  const embed = async lines => { embedded += lines.length; assert.ok(lines.length <= indexLimits.batch); return lines.map(meaning); };
  let step, slices = 0;
  do { step = await index.slice({ readSource, embed }); slices++; } while (!step.done);
  assert.deepEqual(reads, ["notes@null", "notes@24", "people@null", "calendar@null", "history@null"]);
  assert.equal(slices, 6);
  assert.equal(embedded, 33);
  const status = await index.status();
  assert.equal(status.count, 33);
  assert.equal(status.complete, true);
  assert.deepEqual(status.counts, { notes: 30, people: 1, calendar: 1, history: 1 });
  // Nothing readable is stored.
  const stored = [...store.rows.values()].map(r => new TextDecoder().decode(r.sealed)).join("");
  assert.doesNotMatch(stored, /Bike|brake|Dentist|Sam Carter|Wales/);
  // Found by meaning, with where each came from.
  const found = await index.search(meaning("when is my bike booked in?"));
  assert.equal(found[0].title, "Bike service");
  assert.equal(found[0].href, "/notes/#item=" + id(4));
  assert.equal(found[0].vec, undefined);
  assert.equal((await index.search(meaning("coach"), { apps: ["people"] }))[0].title, "Sam Carter");
  assert.deepEqual(await index.search(meaning("lunch")), [], "nothing close enough, nothing shown");
  // Another account sees nothing.
  assert.equal((await personalIndex("owner-b", () => true, { keyFor: async () => key, store }).status()).count, 0);
  // A day later, the next pass reads only what changed and drops what's gone.
  data.notes = notes.filter(n => n.title !== "Note 0").map(n => n.title === "Bike service" ? { ...n, text: "Brakes done, collect Friday", version: 2 } : n);
  embedded = 0;
  const later = Date.now() + indexLimits.stale + 1000;
  do { step = await index.slice({ readSource, embed, now: later }); } while (!step.done);
  assert.equal(embedded, 1, "only the changed note is read again");
  const after = await index.status();
  assert.equal(after.counts.notes, 29);
  assert.equal((await index.search(meaning("bike")))[0].line, "Bike service · Brakes done, collect Friday");
  await index.clear();
  assert.equal((await index.status()).count, 0);
  assert.equal(store.rows.size, 0);
});

test("a build stops when the account changes, and never keeps a bad meaning", async () => {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  let live = true;
  const store = memoryStore();
  const index = personalIndex("owner-a", () => live, { keyFor: async () => key, store });
  const readSource = async () => ({ records: [{ id: id(1), title: "A note", version: 1 }], cursor: null });
  await assert.rejects(index.slice({ readSource, embed: async () => [[1, 2]] }), /invalid/);
  await assert.rejects(index.slice({ readSource, embed: async () => [] }), /invalid/);
  live = false;
  await assert.rejects(index.slice({ readSource, embed: async lines => lines.map(meaning) }), /session/);
  assert.equal(store.rows.size, 0);
  assert.deepEqual(sources, ["notes", "people", "calendar", "history"]);
});

test("sources give the index only a title, a little text and a version", () => {
  const note = recordOf("notes", { id: id(1), kind: "notes", title: "Bike", text: "New brakes", version: 3, updatedAt: 5, links: [{ url: "x" }], secret: "no" });
  assert.deepEqual(note, { id: id(1), title: "Bike", version: 3, at: 5, text: "New brakes" });
  assert.equal(recordOf("notes", { id: id(2), title: "Shop", text: "", checklist: [{ text: "Milk" }, { text: "Eggs" }], version: 1 }).text, "Milk, Eggs");
  const person = recordOf("people", { id: id(3), title: "Sam Lee", email: "sam@example.com", phone: "123", organisation: "Coach", details: "Tuesdays", version: 1 });
  assert.equal(person.text, "Coach · Tuesdays");
  assert.ok(!JSON.stringify(person).includes("example.com"));
  const event = recordOf("calendar", { id: id(4), title: "Dentist", start: Date.UTC(2026, 11, 22, 9), description: "Check-up", version: 2 });
  assert.match(event.text, /22 Dec 2026 · Check-up/);
  assert.equal(event.at, Date.UTC(2026, 11, 22, 9));
  for (const row of [{ id: id(5), title: "x", deleted: true }, { id: id(6), title: "x", formDraft: true }, { id: "bad", title: "x" }]) assert.equal(recordOf("notes", row), null);
  assert.equal(recordOf("mail", { id: id(7), title: "x" }), null);
  const thread = threadOf({ id: uuid(1), title: "Holiday", updated: 9, turns: [{ prompt: "Plan the holiday" }, { prompt: "Book a hotel", answer: "secret answer" }] });
  assert.deepEqual(thread, { id: uuid(1), title: "Holiday", text: "Plan the holiday · Book a hotel", at: 9, version: "9" });
  assert.equal(queryLine("hi"), null);
  assert.equal(queryLine("123 456"), null);
  assert.equal(queryLine("x".repeat(400)), null);
  assert.equal(queryLine(" bike\nbrakes "), "bike brakes");
});

test("a search reads the question's meaning once and finds the closest items", async () => {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const store = memoryStore();
  const index = personalIndex("owner-a", () => true, { keyFor: async () => key, store });
  const pages = { notes: [{ id: id(1), title: "Bike service", text: "brakes", version: 1 }, { id: id(2), title: "Budget", text: "rent", version: 1 }], people: [], calendar: [{ id: id(3), title: "Dentist", text: "check-up", version: 1 }], history: [] };
  for (let i = 0; i < 6; i++) await index.slice({ readSource: async app => ({ records: pages[app], cursor: null }), embed: async lines => lines.map(meaning) });
  let asked = [];
  const embedder = { vectors: async lines => { asked.push(lines); return lines.map(meaning); } };
  const rows = await findInIndex(index, embedder, "When is the dentist?", { apps: ["calendar", "notes"] });
  assert.deepEqual(asked, [["When is the dentist?"]]);
  assert.equal(rows[0].ref, id(3));
  assert.equal(rows[0].href, "/calendar/#item=" + id(3));
  assert.deepEqual(await findInIndex(index, embedder, "dentist", { apps: ["notes"] }), []);
  asked = [];
  assert.deepEqual(await findInIndex(index, embedder, "hi"), []);
  assert.deepEqual(asked, []);
  await assert.rejects(index.slice({ readSource: async () => ({ records: Array.from({ length: indexLimits.page + 1 }, (_, n) => ({ id: id(n + 10), title: "x" })), cursor: null }), embed: async l => l.map(meaning), now: Date.now() + indexLimits.stale + 1 }), /invalid/);
});

test("Hive finds by meaning when asked, and offers only personal facts as memories", () => {
  for (const [text, query] of [["What do I have about the Lisbon trip?", "the Lisbon trip"], ["Where did I write about the boiler", "the boiler"],
    ["Find anything about passport renewal", "passport renewal"], ["Search my index for bike brakes", "bike brakes"]]) {
    const step = capabilityRequest(text);
    assert.equal(step?.kind, "find", text);
    assert.equal(step.query, query);
    assert.deepEqual(step.apps, []);
  }
  for (const [text, category] of [["I prefer aisle seats on long flights", "preference"], ["My favourite coffee is a flat white.", "preference"],
    ["I'm allergic to peanuts", "preference"], ["My sister is called Anna", "relationship"], ["My boss's name is Priya Shah", "relationship"],
    ["I promised to send Sam the slides by Friday", "commitment"], ["We decided to go with the blue tiles", "decision"]])
    assert.equal(memoryProposal(text)?.category, category, text);
  for (const text of ["I need to buy milk", "My sister is tired", "Can you remember that I like tea", "Do I prefer tea?", "I think it will rain",
    "Remember preference: tea", "Hi", "I like " + "x".repeat(300)]) assert.equal(memoryProposal(text), null, text);
});
