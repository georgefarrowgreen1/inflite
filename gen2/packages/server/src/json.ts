// JSON from outside. It's read as it comes, but only so many lists within lists: what's nested thousands deep reads well enough, and can't then be handed to another service.
/** Far more than anything of InFlite's own has. */
const DEEP = 100;
/** What a text says, if it's JSON and no deeper than that. It throws otherwise. */
export function readJson(text: string): unknown {
  let deep = 0; for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    // (to the end of what's in quotes, whatever's in it)
    if (c === 34) { do { i = text.indexOf('"', i + 1); if (i < 0) throw new SyntaxError('no end'); } while (slashes(text, i) % 2); }
    else if (c === 91 || c === 123) { if (++deep > DEEP) throw new SyntaxError('too deep'); } else if (c === 93 || c === 125) deep--;
  }
  return JSON.parse(text);
}
const slashes = (text: string, at: number) => { let n = 0; while (text.charCodeAt(at - 1 - n) === 92) n++; return n; };
