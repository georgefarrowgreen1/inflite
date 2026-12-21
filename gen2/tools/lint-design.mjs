// Keeps every look in one place: node tools/lint-design.mjs
// Colours, sizes, type and raw controls belong to packages/ui, and the app is made only of its parts. A screen that needs something new gets it there.
import { files, lineOf, quoted, report, uncommented, code } from './source.mjs';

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
const MADE = /\b(?:h|createElement)\(\s*['"](button|input|select|textarea|dialog|svg|style|canvas|img)['"]/;

/** What's wrong in these files ({ path: text }), as 'path:line: what'. */
export function lint(all) {
  const found = [];
  for (const [name, text] of Object.entries(all)) {
    const say = (at, what) => found.push(`${name}:${lineOf(text, at)}: ${what} belongs in packages/ui`);
    if (name.endsWith('.css')) { found.push(`${name}: a stylesheet belongs in packages/ui`); continue; }
    if (!name.startsWith('app/')) continue;
    if (/\.(html|webmanifest)$/.test(name)) { for (const [rx, what] of [[/<style\b/, '<style>'], [/\sstyle=/, 'style='], [/\sclass=/, 'class='], [/<(?:button|input|select|textarea|dialog|svg)\b/, 'a raw control'], ...SAID.slice(0, 2)]) { const m = rx.exec(text); if (m) say(m.index, what); } continue; }
    for (const q of quoted(text)) for (const [rx, what] of SAID) { const m = rx.exec(q.text); if (m) say(q.at + m.index, what); }
    const bare = code(text), told = uncommented(text);
    for (const [rx, what] of DONE) for (const m of bare.matchAll(new RegExp(rx, 'g'))) say(m.index, what);
    for (const m of told.matchAll(new RegExp(MADE, 'g'))) say(m.index, `<${m[1]}>`);
    for (const m of told.matchAll(/['"][^'"\n]*\.css['"]/g)) say(m.index, 'a stylesheet');
  }
  return [...new Set(found)];
}

if (import.meta.main) report('Design', lint({ ...files(['app'], /\.(tsx?|m?js|html|webmanifest|css)$/), ...files(['packages/client', 'packages/contract', 'packages/crypto', 'packages/server', 'services', 'connectors', 'tools'], /\.css$/) }));
