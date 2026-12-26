// What the checks share: every source file, and a file's text with its comments (or its strings too) blanked, line for line.
import { readdirSync, readFileSync } from 'node:fs'; import { join, relative, resolve } from 'node:path';
export const root = resolve(import.meta.dirname, '..');
const SKIP = new Set(['node_modules', 'dist', 'test', 'gallery', '.state', '.wrangler', 'migrations']);

/** Every file under a folder of the repository whose name matches, as { 'services/core/src/items.ts': text }. Built files and tests aren't source. */
export function files(folders, wanted, base = root) {
  const all = {}, walk = (dir) => { for (const e of readdirSync(dir, { withFileTypes: true })) {
    const at = join(dir, e.name), name = relative(base, at);
    if (e.isDirectory()) { if (!SKIP.has(e.name) && !/^services\/(web|status)\/(public|\.public-)/.test(name)) walk(at); } else if (wanted.test(e.name)) all[name] = readFileSync(at, 'utf8');
  } };
  for (const f of folders) walk(join(base, f)); return all;
}

const TOKEN = /\/\*[\s\S]*?\*\/|\/\/[^\n]*|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\[\s\S]|[^`\\])*`/g, blank = (s) => s.replace(/[^\n]/g, ' ');
const isComment = (t) => t.startsWith('//') || t.startsWith('/*');
/** The text with its comments blanked, so that what's said about a rule never breaks it. */
export const uncommented = (text) => text.replace(TOKEN, (t, at) => isComment(t) && text[at - 1] !== ':' ? blank(t) : t);
/** …and with what's in quotes blanked too: only the code. */
export const code = (text) => text.replace(TOKEN, (t) => isComment(t) ? blank(t) : t[0] + blank(t.slice(1, -1)) + t[0]);
/** What's in quotes, and where each begins. */
export const quoted = (text) => [...text.matchAll(TOKEN)].filter(([t]) => !isComment(t)).map((m) => ({ text: m[0].slice(1, -1), at: m.index + 1 }));
/** A .jsonc file's text, read. */
export const jsonc = (text) => JSON.parse(uncommented(text).replace(/,(\s*[}\]])/g, '$1'));
export const lineOf = (text, at) => text.slice(0, at).split('\n').length;

/** Runs a check from the command line: what it found, or that there's nothing. */
export function report(what, found) { console.log(found.length ? `${found.join('\n')}\n\n${what}: ${found.length} to put right.` : `${what}: nothing to put right.`); process.exitCode = found.length ? 1 : 0; }
