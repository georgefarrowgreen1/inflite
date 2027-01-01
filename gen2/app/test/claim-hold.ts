// What the checks make of an answer by itself, with no model and no page: every right answer there is in every set has to come through untouched, and each wrong one has to be caught. `node app/test/claim-hold.ts` says which.
import { live } from './kind-score.ts';
import type { Q } from './kind-asked.ts';
const { holdFor } = await import('../src/screens/ask/next/hold.ts'), { reads } = await import('../src/screens/ask/reads.ts');
/** What's said to be wrong with it. Null: it's not held to anything. */
export async function heldTo(q: Pick<Q, 'life' | 'say' | 'world'>, a: { title: string; says?: string }): Promise<string[] | null> {
  await live(q.life); const h = await holdFor({ asked: q.say, r: reads(), before: [] }); if (!h) return null; const d = q.world ? { title: a.title, laid: a.says ? [{ world: true, block: { id: 'w', b: 'words' as const, text: a.says } }] : [] } : { title: a.title, ...(a.says ? { says: a.says } : {}), laid: [] }; await h.reach(d); return h.otherwise(d, []);
}
if (import.meta.main) {
  const A = { ...await import('./kind-asked.ts'), ...await import('./kind-broken.ts'), ...await import('./claim-asked.ts') } as unknown as Record<string, (Q & { lie?: { title: string; says?: string }; group?: string })[]>; let n = 0, thrown = 0, lies = 0, through = 0;
  for (const set of (process.argv[2] ?? 'CLAIMS,FIRST,APART,LATER,BROKEN').split(',')) for (const q of A[set]!) { n++; const ok = await heldTo(q, q); if (ok?.length) { thrown++; console.log(`THROWN [${set}] ${q.say} → ${q.title} / ${q.says ?? ''}\n    ${ok.join('\n    ')}`); } if (q.lie) { lies++; const bad = await heldTo(q, q.lie); if (!bad?.length) { through++; console.log(`THROUGH${bad ? '' : ' (not held)'} [${q.group}] ${q.say} → ${q.lie.title} / ${q.lie.says ?? ''}`); } } }
  console.log(`${thrown} right ones thrown away of ${n}, ${through} wrong ones let through of ${lies}`); process.exit(0);
}
