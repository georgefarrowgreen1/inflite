// What still lives only in the first generation, asked the safe way round: is there an answer that says each person's part
// is finished? What nobody mentioned isn't. The switch, and "Stop using it", go by this and nothing else.
import { z } from 'zod';
import { Id } from './items.ts';

/** Every part of what someone has in the first generation, and which service has it here. */
export const PARTS = { people: 'core', calendar: 'core', notes: 'core', reminders: 'core', rules: 'core', weather: 'core', files: 'core', photo: 'core', markets: 'core', fitness: 'core', routes: 'core', astra: 'core', chat: 'chat', mail: 'mail' } as const;
export type Part = keyof typeof PARTS;
export const Part = z.enum(Object.keys(PARTS) as [Part, ...Part[]]);
/** here: finished, and counted. none: the first generation was asked, answered, and had nothing. left: anything else. */
export const Stands = z.enum(['here', 'none', 'left']);
export type Stands = z.infer<typeof Stands>;
export const Standing = z.object({ account: Id, part: Part, is: Stands, chose: z.boolean().default(false).describe('here, but they chose to leave some of it behind') });
export type Standing = z.infer<typeof Standing>;

const NAMES: Record<Part, string> = { people: 'People', calendar: 'Calendars', notes: 'Notes', reminders: 'Reminders', rules: 'Rules', weather: 'Weather places', files: 'Files', photo: 'Photos of themselves', markets: 'Investments', fitness: 'Fitness', routes: 'Routes', astra: 'Astra', chat: 'Chats', mail: 'Mail' }, ONE = new Set<Part>(['fitness', 'astra', 'mail']);
const say = (part: Part, n: number, chose: number) => [`${NAMES[part]}: ${n ? `${n === 1 ? 'one person’s' : `${n} people’s`} ${ONE.has(part) ? 'is' : 'are'} still only in the older InFlite.` : 'nothing is still only in the older InFlite.'}`, ...(chose ? [`${chose === 1 ? 'One person' : `${chose} people`} chose to leave some behind.`] : [])].join(' ');
/** Each account in each part, and every part every time. What a service didn't say is left, and so is everything of a service that didn't answer. */
export function stillThere(accounts: string[], said: Standing[]): { part: Part; n: number; chose: number; say: string }[] {
  const who = new Set(accounts), at = new Map<string, Standing>();
  // (said twice, and not the same: the one that isn't finished is believed)
  for (const s of said) { const k = `${s.part} ${s.account}`, was = at.get(k); at.set(k, !was || s.is === 'left' ? s : was.is === 'left' ? was : { ...s, chose: s.chose || was.chose }); }
  return (Object.keys(PARTS) as Part[]).map((part) => {
    const all = [...who].map((a) => at.get(`${part} ${a}`)), n = all.filter((s) => s?.is !== 'here' && s?.is !== 'none').length, chose = all.filter((s) => s?.is === 'here' && s.chose).length; return { part, n, chose, say: say(part, n, chose) };
  });
}
