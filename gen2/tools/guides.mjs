// The guides that teach an assistant to use InFlite, written out as strings with what each comes to: npm run guides
// Nothing loads .md into a Worker, so they're put in services/web/src/skills-made.ts. It's kept with the rest, and a test fails when it isn't what this would write.
import { createHash } from 'node:crypto'; import { readFileSync, writeFileSync } from 'node:fs'; import { join } from 'node:path'; import { root } from './source.mjs';
const from = join(root, 'services/web/skills'), to = join(root, 'services/web/src/skills-made.ts'), NAMES = ['plan-week', 'find-a-time', 'plan-a-ride', 'do-a-job'];
/** One guide. What's at its head is said again beside it, exactly as it's written, and whoever reads it checks that the two are the same. So it's a name and a line of words, with nothing in them that could be read as anything else. */
function one(name) {
  const text = readFileSync(join(from, `${name}.md`), 'utf8'), m = /^---\nname: ([a-z0-9]+(?:-[a-z0-9]+)*)\ndescription: ([A-Z][^\n:#"'{}[\]&*!|>%@`]+)\n---\n\n# /.exec(text); if (!m || m[1] !== name) throw new Error(`${name}.md doesn’t begin as the others do, with its own name and a line about it`);
  return { name, description: m[2], text, digest: `sha256:${createHash('sha256').update(text).digest('hex')}`, size: Buffer.byteLength(text) };
}
/** What skills-made.ts should be. */
export const made = () => `// Made by tools/guides.mjs from services/web/skills: don't change it here. Run \`npm run guides\`.\nexport const guides = [\n${NAMES.map((n) => `  ${JSON.stringify(one(n))},`).join('\n')}\n];\n`;
if (import.meta.main) { const text = made(); writeFileSync(to, text); console.log(`services/web/src/skills-made.ts: ${NAMES.length} guides, ${Math.round(text.length / 1024)} KB together.`); }
