// Shared by Mail's two readers (read.js, read-rs.js) for a message's preview.
// A text part made from HTML can keep its stylesheet as words ("*, body, td { margin: 0 }"): each rule goes, with its
// selectors; the words beside it stay. (The Mail module's logic.withoutCss, for mail that came before this.)
export function withoutCss(text) {
  let s = String(text || "");
  if (!/\{[^{}]*[\w-]+\s*:/.test(s)) return s;
  s = s.replace(/@[\w-]+[^{};]*\{/g, " ");
  for (let i = 0, was = null; i < 4 && s !== was; i++) {
    was = s;
    s = s.replace(/(?:[^\s,{}]+\s*,\s*)*[^\s,{}]+\s*\{[^{}]*(?:\}|$)/g, (m) => (/[\w-]+\s*:/.test(m) ? " " : m));
  }
  return s.replace(/[ \t]*\}[ \t]*/g, " ");
}
