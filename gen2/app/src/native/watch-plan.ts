// The next seven days of training, for Apple's Workout app on their Watch: rides by power and runs by pace, in the app's own message
// (`watch.keep`). Off until they turn it on, in This iPhone, on this iPhone only. The app says nothing back of what they did there.
// What a plan is made of is pure; the rest is only loaded in an app that can (../native.ts).
import { signal, type ReadonlySignal } from '@preact/signals';
import type { AnswerOf, Fitness, WorkoutStep } from '@inflite/contract';
import { speedOf, type Used } from '@inflite/fit';
import { KINDS } from '@inflite/ui/more/written.ts';
import { call, kept, me, onLive, state } from '../data.ts';
import { ask, hello, makePass, passHere, plainly, type WatchPart, type WatchPlan } from '../native.ts';
import { farSaid, hardSaid, usedOf } from '../parts/fit/workout.ts';
import { addDays, dayAt, instantOn, weekday } from '../parts/words.ts';
import { linesOf, mondayOf } from '../screens/fitness/week.ts';

type Week = Pick<AnswerOf<'fitness.week'>, 'from' | 'days'>; type Sport = WatchPlan['sport'];
/** As many as Apple keeps for an app, and how much of a name its message takes. */
const MOST = 15, NAME = 100, TITLE = 200;
/** One figure is a line nobody can hold, so it's this much either side. */
const ROOM = .05;

const round = (n: number, to: number) => Math.round(n * to) / to;
function partOf(s: WorkoutStep, sport: Sport, n: Used): WatchPart {
  // (one that says neither how long nor how far is a minute, here as anywhere)
  const long = s.secs ? { secs: s.secs } : s.metres ? { metres: s.metres } : { secs: 60 }, to = s.to ?? s.from, low = Math.min(s.from, to), high = Math.max(s.from, to), asks = s.kind !== 'free' && low > 0;
  const by = low === high ? [low * (1 - ROOM), high * (1 + ROOM)] as const : [low, high] as const, known = sport === 'ride' ? n.ftp : n.run, speed = speedOf(sport, n);
  const target = !asks || !known ? {} : sport === 'ride' ? { watts: by.map((x) => Math.max(1, Math.round(x * known))) as [number, number] } : { speed: by.map((x) => round(x * speed, 1000)) as [number, number] };
  // (what it asks is in its name as well: not every Watch shows a target, and one with no number of theirs to go by has only this)
  const a = hardSaid(sport, s.from, n), b = hardSaid(sport, to, n), hard = !asks ? '' : a === b ? a : `${a.replace(/ (W|a km|a mile)$|%$/, '')} to ${b}`;
  return { kind: s.kind, name: [s.name || (s.kind === 'work' || s.kind === 'steady' ? farSaid(long) : KINDS[s.kind]), hard].filter(Boolean).join(', ').slice(0, NAME), ...long, ...target };
}
/** Today and the six days after it, in order. What's been done or skipped isn't in it, and nor is a swim, strength, or anything with no steps to follow. */
export function plansOf(weeks: Week[], f: Pick<Fitness, 'numbers' | 'settings'>, zone: string, today: string): WatchPlan[] {
  const n = usedOf(f.numbers), last = addDays(today, 6);
  return weeks.flatMap((w) => linesOf(w, zone, today)).filter((d) => d.date >= today && d.date <= last).flatMap(({ date, lines }) => lines.flatMap(({ id, item, it, state: is }): WatchPlan[] => {
    const w = it?.workout, sport = w?.sport; if (is !== 'ahead' || !w || sport !== 'ride' && sport !== 'run') return [];
    const steps = w.steps.flatMap((s): WatchPlan['steps'] => !('repeat' in s) ? [partOf(s, sport, n)] : s.steps.length ? [{ repeat: s.repeat, steps: s.steps.map((x) => partOf(x, sport, n)) }] : []); if (!steps.length) return [];
    // (Apple wants a time. When they haven't given it one, it's when they usually start; and with neither, the app only has the day)
    const usual = f.settings.at[weekday(date) - 1], starts = item.starts ?? (usual ? instantOn(zone, date, usual) : null), whole = { id, title: (item.title || w.name || 'Training').slice(0, TITLE), sport, steps };
    return [starts ? { ...whole, starts: new Date(starts).toISOString() } : { ...whole, day: date }];
  })).slice(0, MOST);
}
/** The one or two weeks those days are in. */
export const weeksFor = (today: string): string[] => [...new Set([mondayOf(today), mondayOf(addDays(today, 6))])];

/* ---- giving them to the app ---- */
/** Kept on this device with what else is this person's, so it goes when they sign out, as what's on the Watch does. */
const KEPT = 'watch', on = signal(false);
export const watchOn: ReadonlySignal<boolean> = on;
/** `turn`: only the last one asked for is sent, and none once it's been turned off */
const EVERY = 6e5; let gave = 0, turn = 0, of = '';
/** Whoever they'd be for: somebody signed in, who isn't a guest, with the app's own pass (without one it lets go of them). */
const whose = () => { const who = me.peek(), h = hello.peek(); return h?.can.watch && state.peek() === 'in' && who && who.role !== 'guest' && passHere(h, who.account) ? who : null; };
async function give(): Promise<void> {
  const who = whose(); if (!who) return; gave = Date.now(); const mine = ++turn;
  try {
    const today = dayAt(who.zone, Date.now()), f = await call('fitness.get', { query: { look: '1' } }), plans = f.home === 'here' ? plansOf(await Promise.all(weeksFor(today).map((from) => call('fitness.week', { query: { from } }))), f, who.zone, today) : [];
    if (mine === turn && whose()?.account === who.account) await ask('watch.keep', { account: who.account, plans });
  } catch (e) { gave = 0; throw e; }
}
/** By itself: nothing's said if it can't. */
const again = () => { if (on.peek()) void give().catch(() => {}); };
/** From the switch. It's only on once the app has them, so iOS's own question, or its no, comes first. */
export async function setWatch(to: boolean): Promise<void> {
  if (!to) { turn++; on.value = false; await kept.set(KEPT, false); return void await plainly(ask('watch.off', {})); }
  if (!whose()) await makePass(); const who = me.peek()?.account; await plainly(give()); if (!who || me.peek()?.account !== who) return;
  on.value = true; await kept.set(KEPT, true);
}
/** As each person comes in with a pass, by ../native.ts: whether they have it on here. */
export async function lookWatch(account: string): Promise<void> { if (of !== account) { of = account; on.value = false; } const was = await kept.get<boolean>(KEPT); if (me.peek()?.account !== account) return; on.value = !!was; again(); }
let begun = false, soon: ReturnType<typeof setTimeout> | undefined; export const AFTER = { ms: 4000 };
/** Once. On coming back it's no more than every ten minutes; when their training's changed, on any device, it's as soon as that's settled. */
export function beginWatch(): void {
  if (begun) return; begun = true;
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - gave >= EVERY) again(); });
  onLive((n) => { if (n.t !== 'changed' || n.kind !== 'fitness' || !on.peek()) return; clearTimeout(soon); soon = setTimeout(again, AFTER.ms); });
}
