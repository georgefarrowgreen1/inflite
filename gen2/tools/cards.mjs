// The cards an assistant shows in its chat, each made into one file with its style and script inside it: npm run cards
// Nothing loads .html into a Worker, so they're written out as strings, in services/web/src/cards-made.ts. It's kept with the rest, and a test fails when it isn't what this would write.
import { readFileSync, writeFileSync } from 'node:fs'; import { join } from 'node:path'; import { transform } from 'esbuild'; import { root } from './source.mjs';
const from = join(root, 'services/web/cards'), to = join(root, 'services/web/src/cards-made.ts'), read = (f) => readFileSync(join(from, f), 'utf8'), NAMES = ['day', 'yes', 'week', 'times', 'votes', 'route'];
const target = ['es2022', 'chrome111', 'safari16.4', 'firefox114'], small = async (code, loader) => (await transform(code, { loader, minify: true, target, legalComments: 'none', charset: 'utf8' })).code.trim();
/** One card, whole: card.css and card.js are put where its page asks for them, and its own script goes in with the shared one. */
async function one(name) {
  const page = read(`${name}.html`), m = /^([\s\S]*?)<link rel="stylesheet" href="card\.css">([\s\S]*?)<script src="card\.js"><\/script>\s*<script>([\s\S]*?)<\/script>([\s\S]*)$/.exec(page); if (!m) throw new Error(`${name}.html doesn’t ask for card.css and card.js as the others do`);
  const style = await small(read('card.css'), 'css'), script = await small(`(() => {'use strict';\n${read('card.js')}\n${m[3]}\n})();`, 'js'); if (/<\/?(?:script|style)|<!--/i.test(script + style)) throw new Error(`${name}: something in it would end it early`);
  return `${m[1]}<style>${style}</style>${m[2]}<script>${script}</script>${m[4]}`.replace(/\n+/g, '\n').trim();
}
/** What cards-made.ts should be. */
export async function made() {
  const all = await Promise.all(NAMES.map(async (n) => `  ${n}: ${JSON.stringify(await one(n))},`));
  return `// Made by tools/cards.mjs from services/web/cards: don't change it here. Run \`npm run cards\`.\nexport const html = {\n${all.join('\n')}\n};\n`;
}
if (import.meta.main) { const text = await made(); writeFileSync(to, text); console.log(`services/web/src/cards-made.ts: ${NAMES.length} cards, ${Math.round(text.length / 1024)} KB together.`); }
