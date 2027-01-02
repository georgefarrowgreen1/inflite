// A season in words and in places along it: what's drawn, what's under it, and what being ill or hurt comes to. Only sums and words: nothing here asks InFlite for
// anything. What's said about seeing somebody goes by the NHS's own pages: it says where to go and when, and never what's wrong.
import type { AnswerOf, Check, FitSettings, Fitness, Matters, Season, SeasonRace, SeasonWeek, Session, Sport, Stretch } from '@inflite/contract';
import type { BarDay, ComingRow, GlyphName, Height, SeasonAt, SeasonAway, SeasonFlag, SeasonMonth, WhyRow } from '@inflite/ui'; import { hillsOf } from '@inflite/ui/more/land.ts'; import { minutesSaid, minutesShort } from '@inflite/ui/more/written.ts';
import { drawnOf, type Used } from '../../parts/fit/workout.ts'; import { addDays, cap, count, dateName, daysFrom, isDay, listOf, monthName, timeAt, weekdayName } from '../../parts/words.ts';
import { minutesOf, mondayOf, type FullDay, type Planned } from './week.ts';

const within = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v)), KINDS = { away: 'Away', busy: 'Busy', ill: 'Ill', hurt: 'Hurt' } as const, GLYPHS: Record<Stretch['kind'], GlyphName> = { away: 'trip', busy: 'clock', ill: 'doctor', hurt: 'doctor' };
export const nameOf = (b: Pick<Stretch, 'kind' | 'name'>) => b.name ?? KINDS[b.kind];
const span = (s: Season) => daysFrom(s.from, s.to) + 1, along = (s: Season, day: string) => within(daysFrom(s.from, day) / span(s)), endOf = (s: Season, b: Pick<Stretch, 'from' | 'to'>) => b.to ?? (b.from > s.today ? b.from : s.today);

/* ---- the picture ---- */
const PHASES: Record<SeasonWeek['phase'], string> = { base: 'Steady', build: 'Building', easier: 'An easier week', taper: 'Easing off', race: 'Race week' };
/** Fitness from the first of it to the last: each week as it ended or will end, this morning, and the morning of each race. */
export function weeksIn(s: Season): SeasonAt[] {
  const race = (from: string) => s.races.find((r) => r.day >= from && r.day <= addDays(from, 6)), off = (from: string) => s.breaks.find((b) => b.from <= addDays(from, 6) && endOf(s, b) >= from), at = (day: string, value: number, title: string, detail: string): SeasonAt => ({ at: along(s, day), value, title, detail });
  const been = s.past.flatMap((p) => { const r = race(p.from), end = addDays(p.from, 6); return end < s.today ? [at(end, p.fitness, r ? r.name : `Week of ${dateName(p.from, s.today)}`, `${p.minutes ? `${minutesShort(p.minutes)} that week` : 'Nothing that week'}. Fitness ${p.fitness}.`)] : []; });
  const to = s.weeks.flatMap((w) => { const end = addDays(w.from, 6), b = off(w.from); return end > s.today && end <= s.to ? [at(end, w.fitness, `Week of ${dateName(w.from, s.today)}`, `${b ? nameOf(b) : PHASES[w.phase]}, ${w.minutes ? `about ${minutesShort(w.minutes)}` : 'nothing planned'}. Fitness ${w.low === w.high ? `about ${w.fitness}` : `${w.low} to ${w.high}`}.`)] : []; });
  const races = s.races.flatMap((r) => r.day > s.today && r.day <= s.to ? [at(r.day, r.fitness, r.name, `${dateName(r.day, s.today)}. Fitness about ${r.fitness}.`)] : []);
  // (a race stands for the week that ends beside it, so the two don't make a step)
  const ahead = to.filter((w) => !races.some((r) => Math.abs(r.at - w.at) < 3 / span(s)));
  return [...been, at(s.today, s.fitness, s.title, s.say), ...ahead, ...races].sort((a, b) => a.at - b.at);
}
export const heightsIn = (s: Season): Height[] => weeksIn(s).map(({ at, value }) => ({ at, value }));
export const alongIn = along, nowIn = (s: Season) => along(s, s.today);
export function monthsIn(s: Season): SeasonMonth[] {
  const all: SeasonMonth[] = []; for (let d = s.from; d <= s.to;) { const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)), next = `${m === 12 ? y + 1 : y}-${String(m % 12 + 1).padStart(2, '0')}-01`, name = monthName(d); all.push({ of: m, name: name.slice(0, 3), letter: name[0]!, share: daysFrom(d, next <= s.to ? next : addDays(s.to, 1)), ...(s.today >= d && s.today < next ? { now: true } : {}) }); d = next; } return all;
}
/** `asked`: only what's being asked about is said to be. */
export const flagsIn = (s: Season): SeasonFlag[] => s.races.filter((r) => r.day >= s.from && r.day <= s.to).map((r) => ({ at: along(s, r.day), name: r.name, detail: dateName(r.day, s.today), ...(r.matters === 'main' ? { main: true } : {}), ...(r.id === 'new' ? { asked: true } : {}) }));
export const awayIn = (s: Season): SeasonAway[] => s.breaks.filter((b) => b.from <= s.to && endOf(s, b) >= s.from && b.id !== 'new').map((b) => ({ from: along(s, b.from), to: along(s, addDays(endOf(s, b), 1)), name: nameOf(b), glyph: GLYPHS[b.kind] }));
/** All that's in the picture, for whoever can't see it. */
export function pictureSaid(s: Season): string { const ahead = racesAhead(s); return `Your year in fitness, from ${monthName(s.from)} to ${monthName(s.to)}. It’s ${s.fitness} now${ahead.length ? `, and ${listOf(ahead.slice(0, 4).map((r) => `about ${r.fitness} for ${r.name} on ${dateName(r.day, s.today)}`))}` : ''}.`; }

/* ---- under it ---- */
// (`today`: for a season that may be from another day, whose own count of the days is from then)
export const racesAhead = (s: Season, today = s.today): SeasonRace[] => s.races.filter((r) => r.days >= 0 && r.day >= today && r.state !== 'been'), mainNext = (s: Season, today?: string): SeasonRace | null => racesAhead(s, today).find((r) => r.matters === 'main') ?? null;
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen'], words = (n: number, one: string) => `${NUMBERS[n] ?? n} ${one}${n === 1 ? '' : 's'}`;
export const lastsSaid = (days: number) => days % 7 === 0 && days ? days === 7 ? 'a week' : words(days / 7, 'week') : days === 1 ? 'a day' : words(days, 'day');
function raceSaid(r: SeasonRace, first: boolean): string {
  if (r.days === 0) return 'Today. Go and enjoy it'; if (r.matters === 'fun') return 'For the fun of it'; const less = r.matters === 'main' ? cap(words(r.taper, 'lighter day')) : cap(words(r.taper, 'easier day'));
  return r.days <= r.taper ? 'You’re easing off for it now' : r.matters === 'main' && first ? `The big one. ${less} first` : `${less} before it`;
}
function breakSaid(b: Stretch, today: string): { title: string; detail: string } {
  const long = b.to ? daysFrom(b.from, b.to) + 1 : 0, on = b.from <= today;
  if (b.kind === 'ill' || b.kind === 'hurt') return { title: `${nameOf(b)}, since ${dateName(b.from, today)}`, detail: 'Your plan goes round it until you’re better' };
  return { title: `${nameOf(b)}, for ${lastsSaid(long)}`, detail: on && b.to ? `Until ${dateName(b.to, today)}` : b.kind === 'away' && !b.share ? long >= 4 ? 'Nothing planned, and easy days when you’re back' : 'Nothing planned' : 'Shorter sessions while it lasts' };
}
export interface Coming extends Omit<ComingRow, 'href' | 'onOpen'> { race?: SeasonRace; stretch?: Stretch }
/** What's in the way or on the way, soonest first. */
export function comingIn(s: Season, most = 6): Coming[] {
  const day = (d: string) => ({ month: monthName(d).slice(0, 3), n: Number(d.slice(8)), day: dateName(d, s.today) }), first = mainNext(s);
  return [...racesAhead(s).map((race) => ({ on: race.day, row: { key: race.id, ...day(race.day), ...(race.matters === 'main' ? { of: 'main' as const } : {}), title: race.name, detail: raceSaid(race, race.id === first?.id), race } })),
    ...s.breaks.filter((b) => endOf(s, b) >= s.today).map((stretch) => ({ on: stretch.from, row: { key: stretch.id, ...day(stretch.from), of: 'away' as const, ...breakSaid(stretch, s.today), stretch } }))].sort((a, b) => a.on < b.on ? -1 : a.on > b.on ? 1 : 0).slice(0, most).map((x) => x.row);
}
/** Two figures: how fit they are now, and how fit they'll be when it matters. */
export function figuresIn(s: Season): { value: string; name: string }[] {
  const first = s.past[0], by = first ? s.fitness - first.fitness : 0, race = mainNext(s);
  return [{ value: String(s.fitness), name: s.guessed ? 'fitness, as a first guess' : !first ? 'fitness now' : `fitness now, ${by ? `${by > 0 ? 'up' : 'down'} ${Math.abs(by)} since` : 'the same as in'} ${monthName(first.from)}` }, race && race.days > 0 ? { value: String(race.fitness), name: `on the day of ${race.name}, if it goes to plan` } : { value: minutesShort(s.hours), name: 'a week, if it goes to plan' }];
}
/** "Building, 3rd of 4 weeks" */
export function phaseSaid(w: SeasonWeek | undefined): string | undefined { if (!w) return; const n = w.nth && (w.phase === 'build' || w.phase === 'base') ? `, ${['', '1st', '2nd', '3rd'][w.nth] ?? `${w.nth}th`} of 4 weeks` : ''; return `${PHASES[w.phase]}${n}`; }
/** A week as columns: what was asked for, and how much of it's done. */
export function barsOf(days: FullDay[], today: string, race: { name: string; day: string } | null): { days: BarDay[]; foot: string } {
  let all = 0; const out = days.map(({ date, lines }): BarDay => {
    const some = lines.filter((l) => l.state !== 'skipped'), sum = (of: typeof lines) => Math.round(of.reduce((n, l) => n + minutesOf(l), 0)), done = sum(some.filter((l) => l.state === 'done')), todo = done + sum(some.filter((l) => l.state === 'ahead')), missed = sum(some.filter((l) => l.state === 'missed')); all += todo;
    const its = race?.day === date ? race.name : some.map((l) => l.item.title).join(', '), word = todo || missed ? minutesShort(todo || missed) : race?.day === date ? 'Race' : date < today ? 'None' : 'Rest'; return { date, name: weekdayName(date).slice(0, 3), href: `/fitness/plan?day=${date}`, todo: todo || missed, done, word, said: `${weekdayName(date)}: ${its ? `${its}, ` : ''}${word === 'Race' ? 'race day' : word.toLowerCase()}${done ? done >= todo ? ', done' : `, ${minutesShort(done)} of it done` : missed && !todo ? ', not done' : ''}` };
  }); return { days: out, foot: all ? `${minutesShort(all)} this week` : 'Nothing this week yet' };
}

/* ---- today's one answer ---- */
export interface Answer { is: 'hard' | 'easy' | 'rest'; word: string; why?: string; what: string; hills: Height[] }
export const hillsFor = (s: Pick<Planned, 'workout'>, n: Used): Height[] => hillsOf(s.workout.sport === 'strength' ? [] : drawnOf(s.workout, n).map((x) => ({ for: x.minutes, hard: x.open ? .55 : (x.from + x.to) / 2 })));
const full = (say: string) => /[.!?]$/.test(say) ? say : `${say}.`;
/** What there is to do today and why, as one thing: go hard, go easy, or rest. */
export function answerOf(f: Pick<Fitness, 'today' | 'next' | 'numbers' | 'race'>, s: Planned | null, o: { zone: string; today: string; n: Used }): Answer {
  const { off, ready } = f.today, bad = off?.kind === 'ill' || off?.kind === 'hurt' ? off : null;
  // (they come before anything else there is today: a race, or one they put there themselves, which stays theirs and is left where it is)
  if (bad && f.race?.day === o.today && (bad.kind === 'ill' || bad.worse)) return { is: 'rest', word: 'Rest', why: bad.kind === 'ill' ? 'Don’t race while you’re ill. There’ll be another one.' : 'Don’t race on it. There’ll be another one.', what: `Not ${f.race.name}, this time`, hills: hillsOf([]) };
  if (bad && s && (s.is.hard || bad.worse && (!bad.sports?.length || bad.sports.includes(s.sport)))) return { is: 'rest', word: 'Rest', why: bad.kind === 'ill' ? 'Get better first.' : 'Let that mend first.', what: `${s.workout.name} can wait until you’re better`, hills: hillsOf([]) };
  if (f.race?.day === o.today) return { is: 'hard', word: 'Race day', why: 'The work’s done. Go and enjoy it.', what: f.race.name, hills: s ? hillsFor(s, o.n) : hillsOf([{ for: 20, hard: .5 }, { for: 50, hard: .95 }, { for: 10, hard: .4 }]) };
  if (s) { const at = s.starts && timeAt(o.zone, s.starts); return { is: s.is.hard ? 'hard' : 'easy', word: s.is.hard ? 'Go hard' : 'Go easy', why: s.eased ? full(s.eased.say) : bad ? bad.kind === 'ill' ? 'Short and gentle, only if you feel like it.' : 'Short and easy, and stop if it hurts.' : off && s.why ? full(s.why) : s.is.hard && ready ? full(ready.say) : s.why ? full(s.why) : ready ? full(ready.say) : undefined, what: `${s.workout.name}, ${minutesShort(s.is.minutes)}${at ? ` at ${at}` : ''}`, hills: hillsFor(s, o.n) }; }
  const next = f.next && daysFrom(o.today, f.next.day), back = off?.kind === 'ill' || off?.kind === 'hurt' ? 'Nothing planned until you’re better' : f.next && next ? next === 1 ? 'Nothing planned. Back on it tomorrow' : `Nothing planned. Back on it on ${next < 7 ? weekdayName(f.next.day) : dateName(f.next.day, o.today)}` : 'Nothing planned today';
  return { is: 'rest', word: 'Rest', why: off?.kind === 'ill' ? 'Get better first. Your plan waits for you.' : off?.kind === 'hurt' ? 'Let that mend. Your plan waits for you.' : off?.kind === 'away' ? 'You’re away. It’ll be here when you’re back.' : 'This is when the work turns into fitness.', what: back, hills: hillsOf([]) };
}
/** Once today's been made easier: the next day its hard session's on, or the next hard one that's coming. Null: there isn't one yet. */
export function movedTo(s: Session, ahead: Session[]): { key: string; title: string; detail: string; href: string } | null {
  const all = ahead.filter((x) => x.day > s.day && x.state === 'planned' && x.is.hard).sort((x, y) => x.day < y.day ? -1 : x.day > y.day ? 1 : 0), same = all.find((x) => x.workout.name === s.eased?.was), x = same ?? all[0]; if (!x) return null;
  return { key: x.id, title: same ? `${same.workout.name} moves to ${weekdayName(x.day)}` : `Your next hard one’s on ${weekdayName(x.day)}`, detail: same ? minutesSaid(x.is.minutes) : `${x.workout.name}, ${minutesSaid(x.is.minutes)}`, href: `/fitness/session/${x.id}` };
}
type Fact = Fitness['today']['why'][number];
/** Each thing it goes by, beside what's usual for them. The usual part is the middle third or so of its line, whatever it's measured in. */
export function whyOf(all: Fact[]): WhyRow[] {
  const wide = (f: Fact) => { const w = Math.max(f.high - f.low, f.high * .04, 1), from = f.low - w * 1.1, to = f.high + w * 1.1, at = (v: number) => within((v - from) / (to - from), .02, .98); return { at: at(f.now), lo: at(f.low), hi: at(f.high) }; };
  return all.map((f): WhyRow => { const base = { key: f.what, ...wide(f), ...(f.ok ? {} : { off: true }) }; switch (f.what) {
    case 'sleep': return { ...base, glyph: 'moon', name: 'Sleep', value: minutesShort(f.now), usual: `You usually sleep ${minutesShort(f.low)} to ${minutesShort(f.high)}` }; case 'rest': return { ...base, glyph: 'heart', name: 'Resting heart rate', value: String(Math.round(f.now)), usual: `Usually ${f.low} to ${f.high} when you wake` };
    case 'hrv': return { ...base, glyph: 'heart', name: 'Heart rate variability', value: `${Math.round(f.now)} ms`, usual: `Usually ${f.low} to ${f.high} overnight` }; default: return { ...base, glyph: 'gauge', name: 'Your last week', value: f.now > f.high ? f.ok ? 'Harder' : 'Far harder' : f.now < f.low ? 'Easier' : 'As usual', usual: `Load ${f.now}. Usually ${f.low} to ${f.high}` };
  } });
}

/* ---- what if ---- */
/** How much a race matters, as it's asked. */
export const MATTERS: { value: Matters; label: string }[] = [{ value: 'main', label: 'A big one' }, { value: 'some', label: 'On the way' }, { value: 'fun', label: 'For fun' }];
/** A day there's room round: eight weeks after the last of what's coming, or twelve from now. A Saturday, or a Sunday for a run. */
export function likelyDay(s: Season): string { const last = s.races.filter((r) => r.days >= 0).at(-1)?.day, day = addDays(mondayOf(last ? addDays(last, 56) : addDays(s.today, 84)), 5); return day <= s.to ? day : addDays(mondayOf(addDays(s.today, 42)), 5); }
const mains = (s: Season) => racesAhead(s).filter((r) => r.matters === 'main' || r.id === 'new');
export function wouldBe(was: Season, now: Season): { value: string; was?: string; name: string }[] {
  const by = new Map(was.races.map((r) => [r.id, r])), all = mains(now), kept = all.length > 2 ? [...all.filter((r) => r.id === 'new'), ...all.filter((r) => r.id !== 'new')].slice(0, 2).sort((a, b) => a.days - b.days) : all;
  return [...(kept.length ? kept.map((r) => { const b = by.get(r.id); return { value: String(r.fitness), ...(b && b.fitness !== r.fitness ? { was: String(b.fitness) } : {}), name: `fitness for ${r.name}` }; }) : [{ value: String(now.weeks.at(12)?.fitness ?? now.fitness), ...(was.weeks.at(12) && was.weeks.at(12)!.fitness !== now.weeks.at(12)?.fitness ? { was: String(was.weeks.at(12)!.fitness) } : {}), name: 'fitness in three months' }]), { value: minutesShort(now.hours), ...(now.hours !== was.hours ? { was: minutesShort(was.hours) } : {}), name: 'a week, about' }];
}
/** What it does to the next race they've trained for. Null with none. */
export function costSaid(was: Season | undefined, now: Season | undefined): string | null {
  const r = now && mainNext(now), b = r && was?.races.find((x) => x.id === r.id); if (!r || !b) return null; const by = b.fitness - r.fitness; return by <= 0 ? `${r.name} is still on time.` : `It costs you ${by <= 2 ? 'very little' : by <= 6 ? 'a little' : 'some of it'}: ${r.fitness} on the day of ${r.name}, not ${b.fitness}.`;
}

/* ---- ill, or hurt ---- */
type New = Omit<Stretch, 'id' | 'revision'>;
export interface Off { stretch: New; title: string; detail: string; care: string; /** nobody knows how long it'll be, so what it costs isn't said */ open?: true; /** what's pressed */ press: string }
export type Part = 'knee' | 'ankle' | 'hip' | 'back' | 'shoulder' | 'neck' | 'other'; export type Bad = 'some' | 'moves' | 'stops';
export const HURTS: { value: Part; label: string }[] = [{ value: 'knee', label: 'Knee' }, { value: 'ankle', label: 'Ankle' }, { value: 'hip', label: 'Hip' }, { value: 'back', label: 'Back' }, { value: 'shoulder', label: 'Shoulder' }, { value: 'neck', label: 'Neck' }, { value: 'other', label: 'Somewhere else' }];
const LEG = ['knee', 'ankle', 'hip'];
export const badIn = (p: Part): { value: Bad; label: string }[] => [{ value: 'some', label: 'I notice it' }, { value: 'moves', label: 'It changes how I move' }, { value: 'stops', label: LEG.includes(p) ? 'I can’t put weight on it' : p === 'back' || p === 'neck' ? 'I can hardly move' : 'I can’t use it' }];
/** Which of what they do it stops: running for anything from the back down, swimming and weights for what's above. None of theirs is all of it, only less. */
const stopsOf = (p: Part, s: Pick<FitSettings, 'run' | 'swim'>): { sports: Sport[]; name: string } | null => p === 'other' ? null : p === 'shoulder' || p === 'neck' ? s.swim ? { sports: ['swim', 'strength'], name: 'swim' } : null : s.run ? { sports: ['run'], name: 'run' } : null;
export function hurtOf(p: Part, bad: Bad, today: string, s: Pick<FitSettings, 'run' | 'swim'>): Off {
  const name = p === 'other' ? undefined : HURTS.find((x) => x.value === p)!.label, its = stopsOf(p, s), ing = its?.name === 'run' ? 'running' : 'swimming', base = { kind: 'hurt' as const, from: today, ...(name ? { name } : {}) };
  // (a pain in the chest is somewhere else, to whoever's choosing)
  const chest = p === 'other' ? 'Call 999 for sudden chest pain. ' : '';
  if (bad === 'stops') return { stretch: { ...base, worse: true }, open: true, title: 'Stop, and see somebody today', detail: 'Your plan’s on hold until you say you’re better.', press: 'Hold my plan', care: `${chest}NHS 111 can tell you where to go. ${p === 'back' ? 'Call 999 or go to A&E if it came after a serious accident, both your legs are numb or weak, you’ve lost feeling between them, or you can’t pee.' : p === 'neck' ? 'Call 999 or go to A&E if it came after a serious accident, or your arms or legs are numb or weak.' : 'Go to A&E if you heard a crack, it’s changed shape, or it’s numb or tingling.'}` };
  const to = addDays(today, bad === 'some' ? 2 : 6), then = weekdayName(addDays(to, 1)), care = chest + (bad === 'moves' ? `See a physio or a doctor if it ${LEG.includes(p) ? 'swells, gives way or ' : ''}still hurts next ${then}.` : 'Stop if it gets worse as you go. See a physio or a doctor if it’s still there in two weeks.');
  return { stretch: { ...base, asks: to, ...(its ? { sports: its.sports } : {}), ...(bad === 'moves' ? { worse: true } : {}) }, press: 'Change my plan', care, ...(bad === 'some' ? { title: its ? `Short, easy ${its.name === 'run' ? 'runs' : 'swims'} until ${then}` : `Short and easy until ${then}`, detail: `${its ? 'Everything else stays. ' : ''}It asks you again on ${weekdayName(to)}.` } : { title: its ? `No ${ing} for a week` : 'No training for a week', detail: its ? `Short, easy rides take its place, if they don’t hurt. It asks you again on ${weekdayName(to)}.` : `It asks you again on ${weekdayName(to)}.` }) };
}
export type Ill = 'cold' | 'chest' | 'stomach';
export const ILLS: { value: Ill; label: string }[] = [{ value: 'cold', label: 'Just a cold' }, { value: 'chest', label: 'Chest, or a fever' }, { value: 'stomach', label: 'My stomach' }];
export function illOf(is: Ill, from: string, today: string): Off {
  const base = { kind: 'ill' as const, from }, press = 'Change my plan'; if (is === 'cold') return { stretch: { ...base, asks: addDays(today, 1) }, press, title: 'Two easy days, then see', detail: 'Short and gentle, only if you feel like it. The hard ones wait until you’re better.', care: 'If it goes to your chest, or you get a fever, stop altogether, and say so here.' };
  return is === 'chest' ? { stretch: { ...base, worse: true }, open: true, press, title: 'No training until it’s gone', detail: 'Then as many easy days as you were ill.', care: 'Call 999 for sudden chest pain, trouble breathing or coughing up blood. Ask your GP or 111 if you feel very unwell, or you’re no better after a week.' }
    : { stretch: { ...base, worse: true }, press, title: 'Rest until you’re eating again', detail: 'Then a few easy days. Drink more than you think you need.', care: 'Ask your GP or 111 if you can’t keep water down, or you’ve been sick for more than two days. Call 999 if there’s blood in it.' };
}
/** What Fitness's front page says of what they're in the middle of. `asks`: it's the day for it, or past it, so they're asked how it is. `worse`: it could be, and there's a way to say so. */
export function offSaid(b: Stretch, today: string): { title: string; detail?: string; asks: boolean; better: string; still?: string; worse?: true } | null {
  if (b.kind !== 'ill' && b.kind !== 'hurt') return null; const asks = !!b.asks && b.asks <= today, ill = b.kind === 'ill', since = b.from === today ? 'since today' : `since ${daysFrom(b.from, today) < 7 ? weekdayName(b.from) : dateName(b.from, today)}`, part = b.name?.toLowerCase();
  return { asks, ...(b.asks ? { worse: true as const } : {}), better: ill ? 'I’m better' : 'It’s better', title: asks ? ill ? 'How are you now?' : part ? `How’s your ${part} now?` : 'How is it now?' : ill ? `You’re ill, ${since}` : `${b.name ? `Your ${part}` : 'Something hurts'}, ${since}`, ...(asks ? { still: ill ? 'Still ill' : 'Still hurts' } : { detail: b.asks ? `Your plan goes round it. It asks you again on ${weekdayName(b.asks)}.` : 'Your plan waits until you’re better.' }) };
}
/** What they say of themselves in a morning. */
export const FEEL = [{ value: '0', label: 'Poor' }, { value: '1', label: 'Fine' }, { value: '2', label: 'Good' }] as const;
export const toldSaid = (c: Check): string => listOf((['sleep', 'legs', 'mood'] as const).map((k) => `${k} ${FEEL[c[k] as 0 | 1 | 2].label.toLowerCase()}`));
/** What how ready they are goes by. */
export const fromSaid = (night: boolean, told: boolean): string => `It’s from ${listOf([...(night ? ['your night'] : []), ...(told ? ['how you said you feel'] : []), 'how hard your last days were'])}, against what’s usual for you. This is a guide to training, not to your health.`;
/** The dry hours of today to do it in, while there are any left, and when they begin if that's worth moving it to. */
export function bestFor(f: Pick<Fitness, 'today'>, s: Pick<Planned, 'starts'>, zone: string, now: number): { say: string; at?: string } | null {
  const best = f.today.best; if (!best || Date.parse(best.to) <= now) return null; const at = timeAt(zone, best.from); return { say: `${best.say.replace(/\.$/, '')}.`, ...(at !== (s.starts && timeAt(zone, s.starts)) && Date.parse(best.from) >= now - 5 * 6e4 ? { at } : {}) };
}
/** It's over: as of yesterday, or as if it never was if it only began today. */
export const betterOf = (b: Stretch, today: string): New | null => { const { id: _, revision: __, asks: ___, ...was } = b; return b.from < today ? { ...was, to: addDays(today, -1) } : null; };
/** It isn't: a few days more. */
export const stillOf = (b: Stretch, today: string): New => { const { id: _, revision: __, ...was } = b; return { ...was, asks: addDays(today, b.kind === 'ill' ? 1 : b.worse ? 6 : 2) }; };

/* ---- one that's done ---- */
type After = AnswerOf<'fitness.after'>;
export const FELT = [{ value: '2', label: 'Easy' }, { value: '4', label: 'Steady' }, { value: '6', label: 'Hard' }, { value: '8', label: 'Very hard' }, { value: '10', label: 'All out' }], feltAs = (n: number | null | undefined) => n ? String(Math.max(2, Math.ceil(n / 2) * 2)) : '';
export function gainSaid(a: After): { by: string; say: string } | null {
  const n = Math.round(a.gained); if (!a.fitness) return null; return { by: n > 0 ? `+${n}` : a.gained > 0 ? `+${a.gained}` : String(a.fitness), say: `${a.gained > 0 ? `Fitness is ${a.fitness}.` : 'Your fitness now.'}${a.race && a.race.days > 0 ? ` ${count(a.race.days, 'day')} to ${a.race.name}.` : ''}` };
}
export const wrongDays = (from: string, to: string, today: string): { from?: string; to?: string } => !isDay(from) ? { from: 'Choose the day it starts.' } : !isDay(to) ? { to: 'Choose the last day of it.' } : to < from ? { to: 'It ends before it begins. Choose a later day.' } : to < today ? { to: 'That’s been already. Choose a day to come.' } : {};
