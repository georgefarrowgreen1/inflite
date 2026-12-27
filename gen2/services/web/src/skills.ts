// The guides that teach an assistant to use InFlite. One that knows the standard's skills reads them as those, and any other asks for the same words with a tool.
// They're the same for everybody, and hold nothing about anyone.
import { z } from 'zod';
import { schema } from './openapi.ts';
import { guides } from './skills-made.ts';

export const SKILLS = 'io.modelcontextprotocol/skills';
const uriOf = (name: string) => `skill://${name}/SKILL.md`;
/** As they're listed: what's at the head of each, and its one file, with what that comes to. */
export const skills = guides.map((g) => ({ uri: uriOf(g.name), frontmatter: { name: g.name, description: g.description }, resources: [{ uri: uriOf(g.name), digest: g.digest, size: g.size }] }));
/** By its address, letter for letter. Nothing's worked out from what's asked for, so there's no way up and out of here. */
export const skillAt = (uri: unknown) => skills.find((s) => s.uri === uri);
export const wordsAt = (uri: unknown) => { const g = guides.find((x) => uriOf(x.name) === uri); return g && { uri: uriOf(g.name), text: g.text }; };

const what = z.enum(guides.map((g) => g.name)).describe(guides.map((g) => `${g.name}: ${g.description}`).join(' '));
export const HOW = { name: 'how_to', title: 'How to use InFlite', description: 'A short guide to doing one thing well here: planning a week, finding a time with other people, planning a ride or their training, or doing a regular job. Read the one you need before you start.', inputSchema: schema(z.object({ what }), 'input'), annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } };
/** The same words, without what's at their head. */
export function howTo(args: unknown) {
  const name = what.safeParse((args as { what?: unknown } | undefined)?.what).data, g = guides.find((x) => x.name === name);
  return g ? { content: [{ type: 'text', text: g.text.replace(/^---\n[\s\S]*?\n---\n\n/, '') }] } : { content: [{ type: 'text', text: `Ask for one of these: ${guides.map((x) => x.name).join(', ')}.` }], isError: true };
}
