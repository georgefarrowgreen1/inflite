// Bringing the engine over (tools/bring-astra.mjs), tried on an older generation of three small files.
import test from 'node:test'; import assert from 'node:assert/strict'; import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join, resolve } from 'node:path';
import { AWAY, ENGINE, PART, TESTS, bring, drawn, keep, look, merge, moved, pieces } from '../../../../tools/bring-astra.mjs';

const ROAD = `// How far.\nimport {round} from "./sums.js";\nexport const far = n=>round(n)+" m";\n// Asks the old server.\nexport function ask(){\n  return fetch("/api/old");\n}\nexport const a = 1;\nexport const b = 2;\nexport const c = 3;\nexport const hill = 7;\nexport const d = 4;\nexport const e = 5;\nexport const last = 1;\n`;
const engine = () => ({ 'engine/road.js': { from: 'fitness/road.js', without: ['ask'] }, 'engine/sums.js': { from: 'fitness/sums.js' }, 'engine/files.js': { ours: 'export const files = {};' }, 'engine/load.js': { says: "export { DAY } from '@inflite/fit';" }, 'engine/logo.js': { from: 'fitness/logo.svg', picture: true } });
function older(t) {
  const dir = mkdtempSync(join(tmpdir(), 'bring-')), from = join(dir, 'older'), here = join(dir, 'here'); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_AUTHOR_NAME: 'Maya', GIT_AUTHOR_EMAIL: 'maya@day.example', GIT_COMMITTER_NAME: 'Maya', GIT_COMMITTER_EMAIL: 'maya@day.example' }, git = (...a) => execFileSync('git', a, { cwd: from, env, encoding: 'utf8' }).trim();
  const write = (to, all) => { for (const [f, text] of Object.entries(all)) { mkdirSync(dirname(join(to, f)), { recursive: true }); writeFileSync(join(to, f), text); } }, commit = (all) => { write(from, all); git('add', '-A'); git('commit', '-qm', 'On'); return git('rev-parse', 'HEAD'); };
  mkdirSync(from); git('init', '-q'); const first = commit({ 'fitness/road.js': ROAD, 'fitness/sums.js': 'export const round = Math.round;\n', 'fitness/logo.svg': '<svg/>\n', '.tools/tests/unit/road.test.mjs': 'import {far} from "../../../fitness/road.js";\nfar(1);\n', '.tools/tests/unit/part.test.mjs': 'import test from "node:test";\nimport {far} from "../../../fitness/road.js";\nimport {serve} from "../../../functions/_serve.js";\ntest("the road",()=>{ far(2); });\n// the server\ntest("the server",()=>{ serve(); });\n' });
  const how = { from, here, engine: engine(), tests: ['road'], part: { part: { why: 'the old server', without: ['the server'] } }, mac: [] }; return { here, first, commit, how, write: (all) => write(here, all), read: (f) => readFileSync(join(here, f), 'utf8') };
}

test('what’s listed comes as it was, without what’s to be left, and it says where from', (t) => {
  const o = older(t), got = bring(o.how); assert.equal(got.commit, o.first);
  assert.equal(got.files['engine/sums.js'], 'export const round = Math.round;\n'); assert.equal(got.files['engine/road.js'], ROAD.replace(/\/\/ Asks[^]*?\n}\n/, '')); assert.match(got.files['engine/load.js'], /@inflite\/fit/); assert.match(got.files['engine/logo.js'], /^export default "data:image\/svg/);
  assert.equal(got.files['test/engine/road.test.mjs'], 'import {far} from "../../engine/road.js";\nfar(1);\n'); assert.doesNotMatch(got.files['test/engine/part.test.mjs'], /server|serve/); assert.match(got.files['test/engine/part.test.mjs'], /the road/);
  const says = moved(got); assert.ok(says.includes(o.first.slice(0, 12)) && says.includes('“the server”') && says.includes('Without `ask`')); assert.ok(!existsSync(o.here), 'and nothing’s been written');
});
test('its look comes too: the rules for what it draws, and its pictures as they are', (t) => {
  const o = older(t), picture = Buffer.from([0x52, 0xff, 0x00, 0xc3, 0x28]); o.commit({ 'fitness/road.css': 'dialog.rr { color: red }\n.gone { color: blue }\n', 'fitness/all.css': 'body { margin: 0 }\n.rr b { color: red }\n', 'fitness/coast.webp': picture, 'fitness/road.js': `${ROAD}export const way = ".rr";\n` });
  const got = bring({ ...o.how, sheet: { 'css/astra.css': ['fitness/road.css', 'fitness/all.css'] }, pictures: { 'img/coast.webp': 'fitness/coast.webp' } }); assert.equal(got.files['css/astra.css'], '.rr b { color: red }\n\ndialog.rr { color: red }\n'); assert.deepEqual(got.files['img/coast.webp'], picture); assert.match(moved(got), /`css\/astra\.css` \| `fitness\/road\.css`, `fitness\/all\.css`/);
});
test('a change here is kept as a patch, and goes on again over what’s new there', (t) => {
  const o = older(t), got = bring(o.how); o.write(got.files); assert.deepEqual(keep({ base: got.base, here: o.here }), []);
  o.write({ 'engine/road.js': o.read('engine/road.js').replace('" m"', '" metres"') }); assert.deepEqual(keep({ base: got.base, here: o.here }), ['patches/engine/road.js.patch']);
  o.write({ 'patches/engine/road.js.patch': o.read('patches/engine/road.js.patch').replace(/^#.*/, '# Whole words.') }); assert.deepEqual(keep({ base: got.base, here: o.here }), [], 'what a patch says of itself stays');
  assert.match(bring(o.how).files['engine/road.js'], /metres/); assert.match(moved(bring(o.how)), /Whole words\./);
  o.commit({ 'fitness/road.js': ROAD.replace('last = 1', 'last = 2') }); const next = bring(o.how).files['engine/road.js']; assert.ok(next.includes('metres') && next.includes('last = 2'));
  o.write({ 'engine/road.js': got.base['engine/road.js'] }); keep({ base: got.base, here: o.here }); assert.deepEqual(readdirSync(join(o.here, 'patches/engine')), [], 'a change that’s been undone has no patch');
});
test('a patch that no longer fits stops it, names it, and leaves everything as it was; then both sides are put in', (t) => {
  const o = older(t), got = bring(o.how); o.write(got.files); o.write({ 'engine/road.js': got.files['engine/road.js'].replace('" m"', '" metres"') }); keep({ base: got.base, here: o.here });
  o.commit({ 'fitness/road.js': ROAD.replace('" m"', '" yards"').replace('hill = 7', 'hill = 8') }); const before = o.read('engine/road.js'); assert.throws(() => bring(o.how), /road\.js\.patch no longer fits[^]*Nothing was changed/); assert.equal(o.read('engine/road.js'), before);
  const now = bring({ ...o.how, here: '/nowhere' }); assert.deepEqual(merge({ old: got.base, base: now.base, here: o.here }), ['engine/road.js']); const both = o.read('engine/road.js'); assert.ok(both.includes('metres') && both.includes('yards') && both.includes('hill = 8')); assert.throws(() => keep({ base: now.base, here: o.here }), /Settle/);
  o.write({ 'engine/road.js': both.replace(/<{7}[^]*?>{7}.*\n/, 'export const far = n=>round(n)+" metres";\n') }); keep({ base: now.base, here: o.here }); assert.match(bring(o.how).files['engine/road.js'], /metres[^]*hill = 8/);
});
test('a name that’s gone from there stops it: nothing is ever left out by not being found', (t) => {
  const o = older(t); assert.throws(() => bring({ ...o.how, engine: { 'engine/road.js': { from: 'fitness/road.js', without: ['asks'] } } }), /has no asks now/); assert.throws(() => bring({ ...o.how, engine: { 'engine/x.js': { from: 'fitness/x.js' } } }), /isn’t in the first generation/);
  assert.throws(() => bring({ ...o.how, part: { part: { why: '', without: [], through: [['not there', '']] } } }), /has no not there now/);
  assert.deepEqual(pieces('const a=1;\n// of b\nfunction b(){\n  c();\n}\ntest("it’s so",()=>{\n});\n').map((p) => p.name), ['a', 'b', 'it’s so']);
});
// (a machine that tests this may have only 1.0's last commit, or none)
const from = resolve(import.meta.dirname, '../../../../../../georgefarrowgreen'), at = /from its commit `(\w+)`/.exec(readFileSync(resolve(import.meta.dirname, '../../MOVED.md'), 'utf8'))[1];
test('every test of Astra’s there is brought, brought in part, or said to have stayed; and what’s here is what was brought', { skip: spawnSync('git', ['-C', from, 'cat-file', '-e', `${at}^{commit}`]).status !== 0 && 'the first generation isn’t beside this one, or not that far back' }, () => {
  const all = execFileSync('git', ['ls-tree', '--name-only', at, '.tools/tests/unit/'], { cwd: from, encoding: 'utf8' }).split('\n').map((f) => /([^/]+)\.test\.mjs$/.exec(f)?.[1]).filter((f) => /^astra|^ride-hud|^zwift|^fitness-(alpine|bluetooth|recorder)$/.test(f ?? ''));
  const known = new Set([...TESTS, ...Object.keys(PART), ...AWAY]); assert.deepEqual(all.filter((f) => !known.has(f)), []); assert.equal(new Set([...TESTS, ...Object.keys(PART), ...AWAY]).size, TESTS.length + Object.keys(PART).length + AWAY.length); assert.ok(ENGINE['engine/alpine.js']);
  const r = spawnSync(process.execPath, [resolve(import.meta.dirname, '../../../../tools/bring-astra.mjs'), '--check', '--from', from, '--at', at], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout + r.stderr);
});
test('what’s taken from an older stylesheet is what could be drawn, whole', () => {
  const named = (c) => ['rr', 'al-on', 'al-map'].includes(c);
  const css = '/* one */\n.rr .al-on, .rr .al-gone { color: red; }\n.al-gone { a: "}"; }\n@media (x) {\n  .al-map:not(.al-gone) { b: 1 }\n  .al-gone { b: 2 }\n}\n@media (y) { .al-gone { c: 1 } }\n:root[data-glass=off] .rr { d: 1 }\n:is(.al-gone, .rr) .al-map { e: 1 }\n:is(.al-gone, .al-none) { f: 1 }';
  assert.deepEqual(drawn(css, named).map((r) => r.head), ['.rr .al-on', '@media (x)', ':is(.al-gone, .rr) .al-map']); assert.doesNotMatch(drawn(css, named)[1].body, /b: 2/);
  const got = look(['::view-transition-old(root) { animation: none }\n.rr { animation: rise 1s; color: var(--ifl-soft); }\n@keyframes rise { from { opacity: 0 } }\n@keyframes sink { to { opacity: 0 } }', ':root { --ifl-soft: 1; }\n:root { --other: 1; }\n.tab { x: 1 }\n.tab:is(.card, .rr-launch) { x: 2 }\n.rr b { y: 1 }'], ['"dialog.rr tab card"']); assert.match(got, /^:root \{ --ifl-soft: 1; \}\n\.rr b/); assert.match(got, /@keyframes rise/); assert.match(got, /^:root:has\(dialog\.rr\[open\]\)::view-transition-old\(root\)/m); assert.doesNotMatch(got, /sink|--other|\.tab/);
});
