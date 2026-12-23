// Where each tag of a message's HTML ends: at the first ">" that isn't in quotes. A page is read once from start to end:
// going over the same quotes again for each "<" among them has a limit for the whole page that grows with its length, far
// more than any real one needs, and past it a tag is only one that has no quotes.
const AGAIN = 1_000_000;

// tagEnds(html) → end(i): where the ">" is of the tag whose name ends at i, or -1 when another "<" or the page's end is
// first, or a quote is never closed
export function tagEnds(html) {
  const last = { '"': html.lastIndexOf('"'), "'": html.lastIndexOf("'") }, plain = /[^<>"']*/y;
  let left = Math.max(AGAIN, 8 * html.length);
  return (i) => {
    for (let j = i; ; ) {
      plain.lastIndex = j;
      plain.exec(html);
      j = plain.lastIndex;
      const c = html[j];
      if (c === ">") return j;
      if ((c === '"' || c === "'") && left > 0 && j < last[c]) { j = html.indexOf(c, j + 1) + 1; continue; }
      left -= j - i;
      return -1;
    }
  };
}
