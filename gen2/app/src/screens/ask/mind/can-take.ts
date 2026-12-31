// A session that's put in the diary is held to what they can take, as one that InFlite makes is (./coach-session.ts): nothing hard while they're ill or hurt, no hard one beside another,
// and no run far longer than any they've done. The diary's look-ups ask this before anything's put forward (./looks-change.ts). Where InFlite doesn't have their training, there's nothing to go by.
import type { AnswerOf, FitBrief, Fitness, Session, Workout } from '@inflite/contract';
import { addDays, cap } from '../../../parts/words.ts';
import { stopped } from './coach-life.ts';
import { besideHard, canTake, saidToThem } from './coach-session.ts';
import { soon } from './coach-reads.ts';
import type { Ctx } from './types.ts';
import { cutSaid, longestFor, usualOf } from './usual.ts';

const HARD = /\b(?:hard|harder|hardest|intervals?|sprints?|hills?|hilly|climbs?|threshold|tempo|vo ?2(?: ?max)?|max(?:imum)?|efforts?|reps?|repeats?|fast|flat out|all out|race|crit|chaingang|over.?unders?|sweet ?spot|fartlek|test|tough|brutal|gruelling|punishing|killer|savage|speed ?work|full gas|track (?:session|night|work)|anaerobic|hiit|crossfit|tabata|kettlebells?)\b|\d ?[x×] ?\d/i, SOFT = /\b(?:easy|gentle|recovery|steady|social|relaxed|commute|stretch\w*|yoga|pilates)\b/i;
/** A day out that's a thing of its own, as long as it is: it's said to be longer than they're used to, and isn't cut down. */
const FIXED = /\b(?:race|parkrun|park run|marathon|half|triathlon|sportive|event|club|group|charity|10 ?k|5 ?k)\b/i;
export const isHard = (title: string): boolean => HARD.test(title) && !SOFT.test(title);
const WORKOUT = /\b(?:intervals|sprints|hiit|crossfit|tabata|kettlebells?|speed ?work|fartlek|track session|hill (?:reps|repeats)|threshold|training|workout)\b/i;
/** Something in the diary that's plainly training by its name, though it was put in as an event: "Hill sprints on the bike", and not a race that's watched or one that's entered. */
export const isTraining = (title: string, sport: string): boolean => (sport !== 'other' || WORKOUT.test(title)) && isHard(title) && !FIXED.test(title) && !/\b(?:watch\w*|cheer\w*|marshal\w*|volunteer\w*|talk|film|meeting|party|dinner|lunch|drinks|with (?:the )?kids|school|bus|train|shop|test (?:ride|run|drive)|bike fit)\b/i.test(title);
export interface Asks { title: string; sport: string; minutes: number; day: string; /** the one it is already, which isn't beside itself */ id?: string }
export interface Takes { /** not as things are, and why */ stop?: string; minutes: number; /** as hard as it's called, there's a hard one beside it that day: why */ beside?: string; /** two things say that today's an easy one */ ease?: string; notes: string[] }
export interface Taking { of(s: Asks, also?: readonly Asks[]): Takes; /** minutes of running that are as much as is wise in a week. Undefined: nothing to go by */ runs?: number }
/** Null: InFlite doesn't have their training, or can't read it just now. */
export async function taking(c: Ctx): Promise<Taking | null> {
  const today = c.r.clock.today, fit = await soon(c.read('fitness.get', {})) as Fitness | null; if (!fit || fit.home !== 'here') return null;
  const [plan, done] = await Promise.all([soon(c.read('plan.get', { query: { from: addDays(today, -3), to: addDays(today, 15) } })) as Promise<AnswerOf<'plan.get'> | null>, soon(c.read('fitness.activities', { query: { from: addDays(today, -42), to: addDays(today, 1), limit: 100 } }))]), acts: FitBrief[] = done?.activities ?? [], runs = usualOf(acts, 'run', today);
  return { ...(runs.n ? { runs: Math.max(60, Math.round(runs.week * 1.3)) } : {}), of(s, also = []) {
    const hard = isHard(s.title), sport = (s.sport === 'other' ? 'strength' : s.sport) as Workout['sport'], as = { sport, is: { hard, minutes: s.minutes, load: 0, intensity: 0 } }, notes: string[] = [], u = usualOf(acts, s.sport, today); if (stopped(fit.today.off, as)) return { stop: saidToThem(canTake({ hard, sport, day: s.day, today, said: true, fit, plan, done: acts }).stop!), minutes: s.minutes, notes };
    // (those that are only being put forward count too: a week of hard ones is no better for being asked for all at once)
    const mine = also.filter((x) => isHard(x.title)).map((x) => ({ day: x.day, state: 'planned', sport: x.sport, is: { hard: true } } as Session)), all = { ...(plan ?? { sessions: [], weeks: [], changed: [] }), sessions: [...(plan?.sessions ?? []).filter((x) => !s.id || x.id !== s.id), ...mine] } as AnswerOf<'plan.get'>, by = hard ? besideHard({ sport, day: s.day, done: acts, plan: all }) : undefined, can = hard ? canTake({ hard, sport, day: s.day, today, said: true, fit, plan: null, done: [] }) : null;
    let minutes = s.minutes; const most = longestFor(s.sport, u); if (most && s.minutes > most.most && s.day <= addDays(today, 14)) { if (s.sport === 'run' && !FIXED.test(s.title)) { minutes = most.most; notes.push(cutSaid(minutes, s.minutes, most.why)); } else if (u.n) notes.push(`That’s a long one for you: ${most.why}.`); }
    return { minutes, notes, ...(by !== undefined ? { beside: `There’s a hard one ${by < 0 ? 'the day before' : by > 0 ? 'the day after' : 'that day already'}.` } : {}), ...(can?.ease ? { ease: cap(saidToThem(can.ease)) } : {}) };
  } };
}
