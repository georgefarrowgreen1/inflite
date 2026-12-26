// What an assistant may put forward about someone's training. It says efforts as percentages and days by their names, as people do; here that's
// put as InFlite has it. All of it waits for their yes, and core says every interval of it back to them (../../core/src/training.ts).
import { Day, FitSettings, Instant, NumberName, Sport, Training, Went, may, type Actor, type Plan as PlanOut, type Workout, type WorkoutStep } from '@inflite/contract';
import { z } from 'zod';
import { send } from './calls.ts';
import type { World } from './env.ts';

type Step = z.infer<typeof PlanOut>['steps'][number];
const WEEK = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const, KINDS = ['Endurance', 'Recovery', 'Tempo', 'Sweet spot', 'Threshold', 'VO₂ max', 'Anaerobic', 'Test', 'Strength'] as const;
const rpm = z.int().min(20).max(250), percent = z.number().min(0).max(500);
const Part = z.strictObject({
  kind: z.enum(['warmup', 'work', 'steady', 'rest', 'cooldown', 'free']).describe('free: as they like, with no target'), seconds: z.int().min(1).max(86400).optional(), metres: z.number().min(1).max(1e6).optional().describe('in place of seconds'),
  percent: percent.optional().describe('how hard, as a percentage of threshold: of FTP for a ride, of threshold pace for a run or swim. 95 is just under. Needed by all but `free`'), to_percent: percent.optional().describe('to build or ease from `percent` to this'),
  cadence: z.tuple([rpm, rpm]).optional().describe('lowest and highest, in rpm'), name: z.string().max(40).optional(), note: z.string().max(100).optional().describe('a word to read as they do it'),
}).refine((p) => (p.seconds === undefined) !== (p.metres === undefined), 'Give each part its length, in seconds or in metres.').refine((p) => p.kind === 'free' || p.percent !== undefined, 'Say how hard, as a percentage of threshold.');
const Own = z.strictObject({ name: z.string().trim().min(1).max(60), sport: Sport.default('ride'), kind: z.enum(KINDS).default('Endurance'), about: z.string().max(500).optional().describe('what it’s for, in a line'), steps: z.array(z.union([Part, z.strictObject({ repeat: z.int().min(1).max(100), steps: z.array(Part).min(1).max(50) })])).min(1).max(100) });
export const Sessions = z.strictObject({ sessions: z.array(z.strictObject({ day: Day, starts: Instant.optional().describe('when, with its offset. Left out, it’s when they usually start'), workout: z.union([z.string().min(1).max(80).describe('the id of one from list_workouts'), Own.describe('or one you’ve written')]) })).min(1).max(14) });
export const HowItWent = z.strictObject({ session: z.string().min(1).max(120).describe('its id, from read_training_week'), completion: Went.shape.completion.describe('reduced: only some of it'), reason: Went.shape.reason.default('none').describe('why it was cut short or skipped'), effort: z.int().min(1).max(10).optional().describe('how hard it felt, out of ten. Leave it out if they haven’t said') });
const minutes = z.int().min(0).max(360).multipleOf(15);
export const Ground = z.strictObject({
  ftp: z.number().optional().describe('watts'), weight: z.number().optional().describe('kg'), max_heart_rate: z.number().optional(), resting_heart_rate: z.number().optional(), threshold_heart_rate: z.number().optional(),
  days: z.partialRecord(z.enum(WEEK), minutes).optional().describe('how many minutes they have to train on a day, by the quarter hour. 0 is a day off. A day left out stays as it is'),
  aim: FitSettings.shape.aim.optional().describe('what the plan leans towards. balanced: all-round; endurance: long days; threshold: steady and strong; topend: short and hard'), level: FitSettings.shape.level.optional().describe('how much they train now. none: hardly at all; some: once or twice a week; regular: most weeks; lots: a lot'),
}).refine((g) => Object.values(g).some((v) => v !== undefined), 'Say what to change.');

const numbered = (all: { training: Training; target?: string }[]): Step[] => all.map((s, i) => ({ id: String(i + 1), when: '', say: '', do: 'training' as const, ...s }));
const share = (n: number) => Math.round(n * 10) / 1000;
const partOf = (p: z.infer<typeof Part>): WorkoutStep => ({ kind: p.kind, ...(p.seconds !== undefined ? { secs: p.seconds } : { metres: p.metres! }), from: share(p.percent ?? 0), ...(p.to_percent !== undefined ? { to: share(p.to_percent) } : {}), ...(p.cadence ? { cad: p.cadence } : {}), ...(p.name ? { name: p.name } : {}), ...(p.note ? { note: p.note } : {}) });
/** (`session` is the id of any workout that's nobody's but the one session's) */
const ownOf = (w: z.infer<typeof Own>): Workout => ({ id: 'session', sport: w.sport, kind: w.kind, name: w.name, about: w.about ?? '', steps: w.steps.map((s) => 'repeat' in s ? { repeat: s.repeat, steps: s.steps.map(partOf) } : partOf(s)) });
export const sessions = (i: z.infer<typeof Sessions>): Step[] => numbered(i.sessions.map((s) => ({ training: { what: 'session', day: s.day, ...(s.starts ? { starts: s.starts } : {}), workout: typeof s.workout === 'string' ? s.workout : ownOf(s.workout) } })));
export const howItWent = (i: z.infer<typeof HowItWent>): Step[] => numbered([{ target: i.session, training: { what: 'went', completion: i.completion, reason: i.reason, effort: i.effort ?? 0 } }]);
const AS: [keyof z.infer<typeof Ground>, z.infer<typeof NumberName>][] = [['ftp', 'ftp'], ['threshold_heart_rate', 'heart'], ['max_heart_rate', 'max'], ['resting_heart_rate', 'rest'], ['weight', 'weight']];
/** A number is from today, in the place they're in. */
export async function ground(w: World, a: Actor, g: z.infer<typeof Ground>, now = Date.now()): Promise<Step[]> {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: a.zone || 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now), all: { training: Training }[] = AS.flatMap(([k, name]) => g[k] === undefined ? [] : [{ training: { what: 'number' as const, name, value: g[k] as number, day } }]);
  const { days: said, aim, level } = g; if (!said && !aim && !level) return numbered(all); const had = said && may(a, 'rides:read') ? (await send(w, 'fitness.get', a)).settings.days : undefined;
  return numbered([...all, { training: { what: 'settings', ...(had ? { days: had.map((m, i) => said![WEEK[i]!] ?? m) } : {}), ...(aim ? { aim } : {}), ...(level ? { level } : {}) } }]);
}
