// What an assistant may put forward about someone's goals and races. It says a goal in kilometres and hours, as people do, and only what's to
// change of one that's there. All of it waits for their yes, and core says it back to them whole (../../core/src/training.ts).
import { Day, Instant, Matters, Refused, Sport, type Actor, type Plan as PlanOut, type Training } from '@inflite/contract';
import { z } from 'zod';
import { send } from './calls.ts';
import type { World } from './env.ts';

type Step = z.infer<typeof PlanOut>['steps'][number]; type As<K extends Training['what']> = Extract<Training, { what: K }>;
const id = (from: string) => z.string().min(1).max(120).optional().describe(`the one to change or let go, from ${from}. Left out, it’s a new one`), gone = z.literal(true).optional();
export const GoalAsked = z.strictObject({
  id: id('read_fitness'), let_go: gone.describe('to let that one go'), kind: z.enum(['distance', 'time', 'count', 'climb', 'ftp', 'kilo']).optional().describe('ftp: watts for an hour; kilo: those watts for each kilo they weigh'), value: z.number().positive().max(1e6).optional().describe('distance: km; time: hours; climb: metres; count: how many times; ftp: watts; kilo: watts a kilo'),
  sport: Sport.nullable().optional().describe('left out, any sport. Not for ftp or kilo'), per: z.enum(['week', 'month', 'year']).nullable().optional().describe('for one that begins again each week, month or year'), by: Day.nullable().optional().describe('the day to have done it by, in place of `per`'),
}).refine((g) => !g.let_go || !!g.id, 'Say which goal, with its id from read_fitness.').refine((g) => g.id || g.kind && g.value !== undefined, 'Say what kind of goal it is, and how much.').refine((g) => g.let_go || !g.id || g.kind || g.value !== undefined || g.sport !== undefined || g.per !== undefined || g.by !== undefined, 'Say what to change.');
export const RaceAsked = z.strictObject({
  id: id('list_races'), remove: gone.describe('to take that one away'), name: z.string().trim().min(1).max(80).optional(), kind: z.enum(['sportive', 'race', 'tt', 'run', 'tri', 'other']).optional().describe('race: a road race; tt: a time trial'), day: Day.optional(),
  starts: Instant.nullable().optional().describe('when it starts, with its offset, if they know'), matters: Matters.optional().describe('main: the one their training builds to; some: one on the way; fun: for the fun of it. Ask them which'), minutes: z.number().positive().max(14400).nullable().optional().describe('how long they’d like it to take'),
}).refine((r) => !r.remove || !!r.id, 'Say which race, with its id from list_races.').refine((r) => r.id || r.name && r.kind && (r.day || r.starts) && r.matters, 'Say its name, what kind it is, its day, and how much it matters to them.').refine((r) => r.remove || !r.id || Object.keys(r).length > 1, 'Say what to change.');

const one = (training: Training, target?: string): Step[] => [{ id: '1', when: '', say: '', do: 'training', training, ...(target ? { target } : {}) }], EACH: Partial<Record<As<'goal'>['kind'], number>> = { distance: 1000, time: 60 };
export async function goal(w: World, a: Actor, g: z.infer<typeof GoalAsked>): Promise<Step[]> {
  if (g.let_go) return one({ what: 'let-go', of: 'goal' }, g.id); const was = g.id ? (await send(w, 'fitness.get', a)).goals.find((x) => x.id === g.id) : undefined; if (g.id && !was) throw new Refused('not_found', 'That goal isn’t here any more. read_fitness has them.');
  if (was && g.kind && g.kind !== was.kind && g.value === undefined) throw new Refused('bad_request', 'Say how much, as it’s another kind of goal.', { field: 'value' });
  // (another kind, or another way of counting it, isn't what the old one was)
  const kind = (g.kind ?? was?.kind)!, sum = kind !== 'ftp' && kind !== 'kilo', sport = g.sport === undefined ? sum ? was?.sport : undefined : g.sport, per = g.per === undefined ? sum && !g.by ? was?.per : undefined : g.per, by = g.by === undefined ? g.per ? undefined : was?.by : g.by;
  return one({ what: 'goal', kind, value: g.value === undefined ? was!.value : g.value * (EACH[kind] ?? 1), ...(sport ? { sport } : {}), ...(per ? { per } : {}), ...(by ? { by } : {}) }, g.id);
}
export async function race(w: World, a: Actor, r: z.infer<typeof RaceAsked>): Promise<Step[]> {
  if (r.remove) return one({ what: 'let-go', of: 'race' }, r.id); const was = r.id ? (await send(w, 'races.list', a)).races.find((x) => x.id === r.id) : undefined; if (r.id && !was) throw new Refused('not_found', 'That race isn’t here any more. list_races has them.');
  // (on another day with no time said, it isn't known when it starts)
  const starts = r.starts === undefined ? r.day && r.day !== was?.day ? undefined : was?.starts : r.starts, matters = r.matters ?? was?.matters, time = r.minutes === undefined ? was?.target : r.minutes === null ? undefined : Math.round(r.minutes * 60), day = r.day ?? (starts ? new Intl.DateTimeFormat('en-CA', { timeZone: a.zone || 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(Date.parse(starts)) : was!.day);
  return one({ what: 'race', name: (r.name ?? was?.name)!, kind: (r.kind ?? was?.kind)!, day, ...(matters ? { matters } : {}), ...(starts ? { starts } : {}), ...(time ? { time } : {}) }, r.id);
}
