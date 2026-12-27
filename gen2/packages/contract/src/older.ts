// What still lives only in the first generation: one question, asked the safe way round. Not "is anything unfinished?",
// which someone who was never offered a move answers with no rows at all, and so passes; but "for everyone who had an
// account there, and every part of it, is there a row that says it's finished?" No row is `left`. (core/src/older-left.ts
// answers for core; web/src/older.ts asks them all.)
import { z } from 'zod';
import { Id } from './items.ts';

/** Every part of what someone has in the first generation, and which service has it here. */
export const PARTS = { people: 'core', calendar: 'core', notes: 'core', reminders: 'core', rules: 'core', weather: 'core', files: 'core', photo: 'core', markets: 'core', fitness: 'core', routes: 'core', astra: 'core', chat: 'chat', mail: 'mail' } as const;
export const Part = z.enum(Object.keys(PARTS) as [keyof typeof PARTS, ...(keyof typeof PARTS)[]]);
export type Part = z.infer<typeof Part>;
/** here: finished, and counted. none: the first generation was asked, answered, and had nothing. left: anything else. */
export const Stands = z.enum(['here', 'none', 'left']);
export type Stands = z.infer<typeof Stands>;
export const Standing = z.object({ account: Id, part: Part, is: Stands, chose: z.boolean().default(false).describe('here, but they chose to leave some of it behind') });
export type Standing = z.infer<typeof Standing>;

const NAMES: Record<Part, string> = { people: 'People', calendar: 'Calendar', notes: 'Notes', reminders: 'Reminders', rules: 'Rules', weather: 'Weather', files: 'Files', photo: 'Photos', markets: 'Markets', fitness: 'Fitness', routes: 'Routes', astra: 'Astra', chat: 'Chat', mail: 'Mail' };
/** How each of these stands with a part, undefined when nobody said. */
function standing(accounts: string[], said: Standing[]): (part: Part) => { account: string; r: Standing | undefined }[] {
  // (said twice and not the same: the worse of the two stands)
  const is = new Map<string, Standing>(); for (const s of said) { const k = `${s.part} ${s.account}`, had = is.get(k); if (had?.is !== 'left') is.set(k, had?.chose ? { ...s, chose: true } : s); }
  const all = [...new Set(accounts)]; return (part) => all.map((account) => ({ account, r: is.get(`${part} ${account}`) }));
}
const isLeft = (r: Standing | undefined) => !r || r.is === 'left';
/** Whose each part still there is, for whoever can bring it. Only to be asked and answered: how many is all that's ever kept. */
export function whoseThere(accounts: string[], said: Standing[]): Partial<Record<Part, string[]>> {
  const of = standing(accounts, said); return Object.fromEntries(Part.options.flatMap((part) => { const left = of(part).filter((x) => isLeft(x.r)).map((x) => x.account); return left.length ? [[part, left]] : []; }));
}
/** Each part, with how many people's is still there. What a service didn't say is left, and so is everything of a service that didn't answer. */
export function stillThere(accounts: string[], said: Standing[]): { part: Part; n: number; chose: number; say: string }[] {
  const of = standing(accounts, said);
  return Part.options.map((part) => {
    const rows = of(part).map((x) => x.r), n = rows.filter(isLeft).length, chose = rows.filter((r) => r?.is === 'here' && r.chose).length;
    const say = n ? `${NAMES[part]}: ${n === 1 ? 'one person’s is' : `${n} people’s are`} still only in the older InFlite.` : `${NAMES[part]}: nobody’s is only in the older InFlite now${chose ? `, though ${chose === 1 ? 'one person' : `${chose} people`} chose to leave some of it behind` : ''}.`;
    return { part, n, chose, say };
  });
}
