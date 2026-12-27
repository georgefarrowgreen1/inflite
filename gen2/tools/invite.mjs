// The first invitation of all, for an InFlite with nobody in it yet:  node tools/invite.mjs [--env next] [--guest]
//   It prints a link, and the command that makes the link work. Only the link's hash is ever stored. After that, people invite each other.
import { hashText, newId, secret } from '@inflite/server'; import { readFileSync } from 'node:fs'; import { resolve } from 'node:path'; import { jsonc } from './source.mjs';
/** An invitation from InFlite itself, good for fourteen days. */
export async function invitation(role = 'member', email = null, now = Date.now()) { const code = secret(24); return { code, row: { id: newId('inv'), hash: await hashText(code), role, email, created: now, expires: now + 14 * 864e5 } }; }
if (import.meta.main) {
  const next = process.argv.includes('--env'), { code, row: r } = await invitation(process.argv.includes('--guest') ? 'guest' : 'member'), all = jsonc(readFileSync(resolve(import.meta.dirname, '../services/web/wrangler.jsonc'), 'utf8')), { vars } = next ? all.env.next : all;
  // (every value here is one just made above: letters, digits, - and _)
  console.log(`1. In services/identity, run:\n\nnpx wrangler d1 execute DB --remote${next ? ' --env next' : ''} --command "INSERT INTO invites (id, hash, role, created, expires) VALUES ('${r.id}', '${r.hash}', '${r.role}', ${r.created}, ${r.expires})"\n\n2. Then open:\n\n${vars.ORIGIN}/join#${code}`);
}
