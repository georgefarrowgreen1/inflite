// Astra's look (css/astra.css, brought over with its engine; css/bridge.css, ours): everything it names is there, and nothing of it reaches the rest of InFlite 2.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { join, resolve } from 'node:path';

const HERE = resolve(import.meta.dirname, '..'), read = (f) => readFileSync(join(HERE, f), 'utf8'), bare = (s) => s.replace(/\/\*[^]*?\*\//g, ''), brought = bare(read('css/astra.css')), bridge = bare(read('css/bridge.css')), tokens = bare(read('../ui/src/tokens.css')), ui = bare(read('../ui/src/ui.css'));
const engine = readdirSync(join(HERE, 'engine'), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => read(join('engine', f))).join('\n'), words = new Set(engine.match(/[\w-]+/g));
const set = (css) => new Set([...css.matchAll(/(?:^|[;{\s])(--[\w-]+)\s*:/g)].map((m) => m[1]));
const rulesOf = (css) => { const all = []; for (let i = 0, at = 0, deep = 0, head; i < css.length; i++) if (css[i] === '{' && !deep++) { head = css.slice(at, i).trim(); at = i + 1; } else if (css[i] === '}' && !--deep) { all.push({ head, body: css.slice(at, i) }); at = i + 1; } return all; };
/** Every rule, with what it's inside. */
const flat = (css, within = []) => rulesOf(css).flatMap((r) => /^@(media|supports|container|starting-style)\b/.test(r.head) ? flat(r.body, [...within, r.head]) : [{ ...r, within }]);
const rules = [...flat(brought), ...flat(bridge)], styles = rules.filter((r) => !r.head.startsWith('@'));

test('every var() is set somewhere, or says what to be without it', () => {
  const known = new Set([...set(brought), ...set(bridge), ...set(tokens), ...set(engine), ...[...engine.matchAll(/["'`](--[\w-]+)["'`]/g)].map((m) => m[1])]), lost = new Set();
  for (const css of [brought, bridge]) for (const [, name, next] of css.matchAll(/var\(\s*(--[\w-]+)\s*([,)])/g)) if (next === ')' && !known.has(name)) lost.add(name); assert.deepEqual([...lost], []);
});
test('it reaches only what the engine draws', () => {
  // (the page behind a ride doesn't scroll, and the engine's times for a movement are said once for all of it)
  const theirs = /\.(rr|rh|ac|ae|ag|aj|al|ar|as|at|aw|ax)(-[\w-]+)?(?![\w-])/, wrong = [];
  for (const { head, body } of styles) if (head === ':root') { for (const name of set(body)) if (!name.startsWith('--ifl-')) wrong.push(`:root ${name}`); } else for (const s of head.replace(/\((?:[^()]|\([^()]*\))*\)/g, (inside) => inside.replaceAll(',', ' ')).split(',')) if (!theirs.test(s)) wrong.push(s.trim());
  assert.deepEqual(wrong, []); assert.doesNotMatch(brought + bridge, /\.i-/); assert.doesNotMatch(brought + bridge, /@(import|font-face|layer|property)|url\(/, 'it’s one file, and asks for no other');
  const moves = (css) => [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]), mine = new Set(moves(ui)); assert.deepEqual(moves(brought + bridge).filter((n) => mine.has(n)), []); assert.deepEqual(moves(brought).filter((n) => brought.split(n).length < 3), [], 'and each of its movements is used');
});
test('there’s no rule for what the engine no longer draws', () => {
  const gone = new Set(); for (const { head } of styles) for (const [, c] of head.replace(/:is\((?:[^()]|\([^()]*\))*\)|:not\((?:[^()]|\([^()]*\))*\)/g, '').matchAll(/\.(-?[a-z_][\w-]*)/gi)) if (!words.has(c)) gone.add(c); assert.deepEqual([...gone], []);
  assert.doesNotMatch(brought, /:root\[data-(glass|theme|midnight)/, 'nor for a setting there isn’t');
});
test('ours has no colour of its own; what’s over the road is always dark, and what’s either side of a ride is as the rest of InFlite is', () => {
  assert.deepEqual([...new Set(bridge.match(/#[0-9a-f]{3,8}\b/gi))].filter((c) => !['#0000', '#fff'].includes(c)), []); assert.doesNotMatch(bridge, /\b(rgba?|hsla?|oklch)\(/); assert.deepEqual([...bridge.matchAll(/font-size:\s*([^;}!]+)/g)].map((m) => m[1].trim()).filter((v) => !/^(var\(--t[1-7]\)|max\(16px, var\(--t3\)\))$/.test(v)), [], 'and only the seven sizes');
  const dark = ['dialog.rr:not(.as-studio)', 'dialog.al-theatre', 'dialog.aj-scout', 'dialog.as-friend-countdown'], light = ['dialog.rr.as-studio', 'dialog.as-route-browser'], all = ['dialog.rr', ...dark.slice(1), light[1]], says = (what) => flat(bridge).findLast((r) => new RegExp(`^\\s*color-scheme:\\s*${what};\\s*$`).test(r.body)).head; for (const d of dark) assert.ok(says('dark').includes(d), d); assert.deepEqual(says('inherit').split(/,\s*/), light);
  // (every dialog the engine makes is one of them, or inside one)
  assert.deepEqual([...new Set([...engine.matchAll(/["'`]dialog\.([\w-]+)/g)].map((m) => `dialog.${m[1]}`))].filter((d) => !all.includes(d)), ['dialog.ax-board']);
});
