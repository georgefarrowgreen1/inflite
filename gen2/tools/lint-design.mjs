// Keeps every look in one place: node tools/lint-design.mjs
// Colours, sizes, type and raw controls belong to packages/ui, and the app is made only of its parts. A screen that needs something new gets it there.
import { existsSync } from 'node:fs'; import { join } from 'node:path'; import { files, lineOf, quoted, report, root, uncommented, code } from './source.mjs';

// (looked for in what's in quotes)
const SAID = [
  [/(?:^|[\s:,('"=])#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})(?![\w-])/i, 'a colour'],
  [/\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\(/i, 'a colour'],
  [/(?:^|[\s:(,-])\d*\.?\d+(?:px|r?em|[dsl]?v[hw]|vmin|vmax)\b/i, 'a size'],
  [/font-(?:size|weight|family)|var\(--/i, 'type or a design token used by hand'],
];
// (looked for in the code, with what's in quotes blanked)
const DONE = [
  [/<style\b/, '<style>'], [/(?<=\s)style=[{"'`]/, 'style='], [/(?<=\s)(?:class|className)=[{"'`]/, 'class='],
  [/\.style\b|\.(?:classList|className|cssText|adoptedStyleSheets)\b|\bfont(?:Size|Weight|Family)\b/, 'a look set by hand'],
  [/<(?:button|input|select|textarea|dialog|svg|canvas|img)\b/, 'a raw control: use the one in packages/ui'],
];
// (a screen's own stylesheet in packages/ui/src/more: made of tokens, so that a theme or a text size changes it with the rest)
const OWN = [
  [/#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})(?![\w-])|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|light-dark)\(/gi, 'a colour written down: use a token'],
  [/(?:[\s:])(?:white|black|red|green|blue|gr[ae]y|silver|orange|yellow|purple|pink|brown|navy|teal|lime)\s*[;!}]/gi, 'a colour written down: use a token'],
  [/font(?:-size)?\s*:[^;}]*\d(?:px|pt|em|vw)\b/gi, 'a text size that doesn’t follow the reader’s: use --t1 to --t7'], [/font-family\s*:(?!\s*(?:inherit|var\())/gi, 'a typeface of its own'],
  [/@media[^{]*?\b(?<!height:\s*)(?!(?:700|699\.98|1080|1079\.98)px)\d[\d.]*(?:px|r?em)/gi, 'a width that isn’t one of the three (700px, 1080px)'], [/!important/gi, '!important'],
];
/** The two exemptions. A card that an assistant shows in its chat isn't in the app, and can load nothing: its one stylesheet goes inside it, and gives way to the chat's own colours. And Astra's engine draws a road and, over it, what a rider reads at arm's length while it moves: that isn't made of rows and cards. Its pages in app/src are, like any others. */
const EXEMPT = /^packages\/astra\/|^services\/web\/cards\/card\.css$/;
// (what's drawn here is read for the iPhone app to draw as well: it may look at a look, and still may not set one)
const READS = /^app\/src\/native\/(?:reader|engine)\.ts$/, SETS = /\.style\b[^;\n]{0,40}[^=!<>]=(?!=)|\.classList\.(?!contains\b)|\.(?:className|cssText|adoptedStyleSheets)\b/;
const MADE = /\b(?:h|createElement)\(\s*['"](button|input|select|textarea|dialog|svg|style|canvas|img)['"]/;

// (what a rule with `:has` in it ends with is looked for all over a screen each time anything's drawn: a browser keeps one list of them all. A bare <span>, or a name everything has, is most of the screen)
const COMMON = new Set(['i-glyph', 'i-open', 'i-btn', 'i-round', 'i-sr', 'i-card', 'i-li', 'i-in', 'i-title', 'i-stack', 'i-acts', 'i-tile']);
const cut = (s, on) => { const out = []; let deep = 0, at = 0; for (let i = 0; i < s.length; i++) { if ('(['.includes(s[i])) deep++; else if (')]'.includes(s[i])) deep--; else if (!deep && s[i] === on) { out.push(s.slice(at, i)); at = i + 1; } } return [...out, s.slice(at)].map((x) => x.trim()).filter(Boolean); };
/** The selectors in a stylesheet (its comments blanked) that would have a whole screen looked at again. */
function wide(css) {
  return [...css.matchAll(/([^{};]*:has\([^{};]*)\{/g)].flatMap((m) => cut(m[1], ',').filter((sel) => {
    const parts = cut(sel.replace(/\s*([>+~])\s*(?![^[]*\])/g, ' $1 '), ' '), i = parts.findIndex((x) => /:has\(/.test(x)), end = parts.at(-1); if (i < 0 || i === parts.length - 1 || /:has\(/.test(end) || end === 'main' || i === parts.length - 3 && /[+~]/.test(parts.at(-2))) return false;
    let bare = end, was; do { was = bare; bare = bare.replace(/:not\([^()]*\)/g, ''); } while (bare !== was); const names = [...bare.matchAll(/\.([\w-]+)/g)].map((x) => x[1]); return names.length ? names.every((x) => COMMON.has(x)) : !/\[class~=/.test(bare);
  }).map((sel) => ({ at: m.index + m[1].search(/\S/), sel: sel.replace(/\s+/g, ' ') })));
}

/** What's wrong in these files ({ path: text }), as 'path:line: what'. */
export function lint(all) {
  const found = [];
  for (const [name, text] of Object.entries(all)) {
    if (EXEMPT.test(name)) continue;
    const say = (at, what) => found.push(`${name}:${lineOf(text, at)}: ${what} belongs in packages/ui`);
    const spread = (bare) => { for (const w of wide(bare)) found.push(`${name}:${lineOf(text, w.at)}: ${w.sel}: a rule with :has must end in a name of its own, or the whole screen’s looked at again each time anything’s drawn`); }; if (name === 'packages/ui/src/ui.css') { spread(uncommented(text)); continue; }
    if (/^packages\/ui\/src\/more\//.test(name)) {
      const bare = uncommented(text), told = (at, what) => found.push(`${name}:${lineOf(text, at)}: ${what}`);
      if (name.endsWith('.css')) { for (const [rx, what] of OWN) for (const m of bare.matchAll(rx)) told(m.index, what); spread(bare); for (const m of bare.replace(/\{[^{}]*\}/g, (x) => x.replace(/[^\n]/g, ' ')).matchAll(/\.(?!i-)[a-z][\w-]*/gi)) told(m.index, `${m[0]}: every class here begins with .i-`); }
      else for (const q of quoted(text)) { const m = SAID[0][0].exec(q.text) ?? SAID[1][0].exec(q.text); if (m) told(q.at + m.index, 'a colour written down: use a token'); }
      continue;
    }
    if (name.endsWith('.css')) { found.push(`${name}: a stylesheet belongs in packages/ui`); continue; }
    if (!name.startsWith('app/')) continue;
    if (/\.(html|webmanifest)$/.test(name)) { for (const [rx, what] of [[/<style\b/, '<style>'], [/\sstyle=/, 'style='], [/\sclass=/, 'class='], [/<(?:button|input|select|textarea|dialog|svg)\b/, 'a raw control'], ...SAID.slice(0, 2)]) { const m = rx.exec(text); if (m) say(m.index, what); } continue; }
    const reads = READS.test(name); for (const q of quoted(text)) for (const [rx, what] of reads ? [] : SAID) { const m = rx.exec(q.text); if (m) say(q.at + m.index, what); }
    const bare = code(text), told = uncommented(text);
    for (const [rx, what] of reads ? DONE.map(([rx, what]) => [what === 'a look set by hand' ? SETS : rx, what]) : DONE) for (const m of bare.matchAll(new RegExp(rx, 'g'))) say(m.index, what);
    for (const m of told.matchAll(new RegExp(MADE, 'g'))) say(m.index, `<${m[1]}>`);
    for (const m of told.matchAll(/['"][^'"\n]*\.css['"]/g)) say(m.index, 'a stylesheet');
  }
  return [...new Set(found)];
}

if (import.meta.main) report('Design', lint({ ...files(['app'], /\.(tsx?|m?js|html|webmanifest|css)$/), ...files(['packages/ui/src/more'], /\.(tsx?|css)$/), ...files(['packages/ui/src'], /\/src\/ui\.css$/), ...files(['packages/client', 'packages/contract', 'packages/crypto', 'packages/server', 'services', 'connectors', 'tools', ...['packages/fit', 'packages/astra'].filter((f) => existsSync(join(root, f)))], /\.css$/) }));
