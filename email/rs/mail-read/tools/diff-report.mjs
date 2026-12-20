// Shows where the two readers differ over the corpus: each class, how many messages, one example. With --write, records
// them in corpus/disagreements.json by cause (keeping the causes, and the notes on who's right, already written there),
// which tests/mail-read-diff.test.cjs then holds them to. With --class <name>, lists that class's messages and
// differences in full. From email/rs/mail-read (TZ=UTC, as workerd): TZ=UTC node tools/diff-report.mjs [--write]
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { CORPUS, corpus, readBoth, differences, survey } from "./compare.mjs";

const args = process.argv.slice(2);
const file = CORPUS + "disagreements.json";
const cut = (v, n = 160) => { const s = typeof v === "string" ? v : JSON.stringify(v); return s && s.length > n ? s.slice(0, n) + "…" : s; };

if (args[0] === "--class") {
  for (const { name, raw } of corpus()) {
    const { js, rs } = await readBoth(raw);
    for (const d of differences(js, rs).filter((d) => d.cls === args[1])) console.log(`${name}  ${d.field}\n  js: ${cut(d.js, 400)}\n  rs: ${cut(d.rs, 400)}`);
  }
  process.exit(0);
}

const s = await survey();
console.log(`${s.total} messages: ${s.identical} identical, ${s.eolOnly} differing only in line ends\n`);
for (const [cls, names] of Object.entries(s.classes).sort((a, b) => b[1].length - a[1].length)) {
  const e = s.examples[cls];
  console.log(`${cls}: ${names.length}\n  e.g. ${e.name} ${e.field}\n  js: ${cut(e.js)}\n  rs: ${cut(e.rs)}`);
}
if (args.includes("--write")) {
  // Each cause names the (message, class) pairs it explains. A pair no cause names yet goes under "unexplained", which the
  // test fails on until it's moved by hand to a cause (with who's right and why); pairs that no longer occur are dropped.
  const old = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { causes: {} };
  const owner = new Map();
  for (const [cause, c] of Object.entries(old.causes)) for (const e of c.entries) owner.set(e, cause);
  const causes = {};
  for (const key of Object.keys(s.pairs).sort()) {
    const cause = owner.get(key) ?? "unexplained";
    const o = old.causes[cause] ?? { right: "?", why: "" };
    (causes[cause] ||= { right: o.right, why: o.why, count: 0, example: null, entries: [] }).entries.push(key);
  }
  for (const c of Object.values(causes)) {
    c.count = new Set(c.entries.map((e) => e.slice(0, e.lastIndexOf(" ")))).size;
    const key = c.entries[0], d = s.pairs[key];
    c.example = { message: key.slice(0, key.lastIndexOf(" ")), field: d.field, js: cut(d.js, 300), rust: cut(d.rs, 300) };
  }
  const out = { note: old.note ?? "", total: s.total, identical: s.identical, identicalButLineEnds: s.eolOnly, causes };
  writeFileSync(file, JSON.stringify(out, null, 2) + "\n");
  console.log(`\nwrote ${file}` + (causes.unexplained ? ` — ${causes.unexplained.entries.length} unexplained` : ""));
}
