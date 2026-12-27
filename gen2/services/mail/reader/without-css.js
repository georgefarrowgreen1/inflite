// Shared by Mail's two readers (read.js, read-rs.js) for a message's preview.
// A text part made from HTML can keep its stylesheet as words ("*, body, td { margin: 0 }"): each rule goes, with its
// selectors; the words beside it stay. (The Mail module's logic.withoutCss, for mail that came before this.)
// Each pass goes over the words once, however they're written.
export function withoutCss(text) {
  let s = String(text || "");
  if (!/\{[^{}]*[\w-]\s*:/.test(s)) return s;
  s = s.replace(/@[\w-][^{};@]*\{/g, " ");
  for (let i = 0, was = null; i < 4 && s !== was; i++) {
    was = s;
    s = withoutRules(s);
  }
  return s.split("}").map((p, i, all) => {
    let from = 0, to = p.length;
    if (i) while (from < to && (p[from] === " " || p[from] === "\t")) from++;
    if (i < all.length - 1) while (to > from && (p[to - 1] === " " || p[to - 1] === "\t")) to--;
    return p.slice(from, to);
  }).join(" ");
}

// (each "a, b { … }" with nothing nested in it goes: found by its "{", then back over the names before it)
function withoutRules(s) {
  const brace = /[{}]/g, space = (c) => /\s/.test(c), word = (c) => !/[\s,{}]/.test(c);
  let out = "", at = 0;
  for (let b = s.indexOf("{"); b !== -1; b = s.indexOf("{", b + 1)) {
    brace.lastIndex = b + 1;
    const next = brace.exec(s);
    if (next?.[0] === "{") continue;
    const back = (i, ok) => { while (i > at && ok(s[i - 1])) i--; return i; };
    let end = back(b, space), start = back(end, word);
    if (start === end) continue;
    for (;;) {
      const comma = back(start, space);
      if (comma === at || s[comma - 1] !== ",") break;
      end = back(comma - 1, space);
      const w = back(end, word);
      if (w === end) break;
      start = w;
    }
    const to = next ? next.index + 1 : s.length, rule = s.slice(start, to);
    out += s.slice(at, start) + (/[\w-]\s*:/.test(rule) ? " " : rule);
    at = to;
    b = to - 1;
  }
  return out + s.slice(at);
}
