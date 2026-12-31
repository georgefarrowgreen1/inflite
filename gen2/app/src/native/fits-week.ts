// Week: seven days, easy and hard, done and still to come (packages/fit/src/hard.ts says which is which). What was done is as the server split it: a day it says nothing of is drawn plain, and
// said to be. Every total here is the sum of the days as they're drawn, so the strips, the days and what All says over its picture are always the same. Pure.
import type { Workout } from '@inflite/contract';
import { askedIn, isHard, type Used } from '@inflite/fit';
import { minutesShort } from '@inflite/ui/more/written.ts';
import { drawnOf, usedOf } from '../parts/fit/workout.ts';
import { cap, count, dayShort, daysFrom, listOf, weekdayName } from '../parts/words.ts';
import { minutesOf, type Line } from '../screens/fitness/week.ts';
import type { FitsAsk, FitsMade } from './fits-paper.ts';
import { hrefOf } from './front-bits.ts';
import type { FitsLong, FitsWeek } from './parts-fits.ts';
import type { Bits } from './parts-plan.ts';
import { high, thin } from './plan-bits.ts';

/** A session as bars, coloured as the week counts it: a step that's hard by that is zone 4 at least, and one that doesn't say how hard is 0. (nothing for strength: it has no shape) */
export function fitBits(w: Pick<Workout, 'sport' | 'steps'>, n: Used, most = 48): Bits {
  if (w.sport === 'strength') return []; const all = drawnOf(w, n).map((s): Bits[number] => { const zone = s.open ? 0 : isHard(w.sport, (s.from + s.to) / 2) ? Math.max(4, s.level) : s.level; return [Math.round(s.minutes * 100) / 100, high(s.open ? 2 : zone), zone]; });
  return thin(all, most, (b) => b[0], (b) => b[1], (b, wide): Bits[number] => [Math.round(wide * 100) / 100, b[1], b[2]]);
}

/* ---- minutes in words ---- */
/** "1 h 8", and "0 min" for none. */
export const short = (min: number): string => min ? minutesShort(min) : '0 min';
/** When a thing was done, by itself: "Sunday" for one of the last six days, "24 December" before that. */
export const onDay = (day: string, today: string): string => { const ago = daysFrom(day, today); return ago > 1 && ago < 7 ? weekdayName(day) : cap(dayShort(day, today)); };
/** What the server says of today, with its lengths written as they are here: older apps have “5 h 10 min” of it. */
export const shorter = (s: string): string => s.replace(/(\d+ h \d+) min\b/g, '$1');
/** For whoever's listening: "1 hour 38", "2 hours", "42 minutes". `whole`: "1 hour 38 minutes", where nothing after it says what the 38 are. */
export function aloud(min: number, whole = false): string { const h = Math.floor(min / 60), m = min % 60; return !h || !m ? h ? count(h, 'hour') : count(m, 'minute') : `${count(h, 'hour')} ${whole ? count(m, 'minute') : m}`; }
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const word = (n: number): string => NUMBERS[n] ?? String(n);
/** What a session asks, for whoever can't see its bars: "Three by twelve, 1 hour 8 minutes: 36 of them hard, in three parts". */
export function askedSaid(w: Pick<Workout, 'name' | 'sport' | 'steps'>, n: Used, minutes: number): string {
  const [easy, hard] = longOf(w, minutes, n), what = `${w.name}, ${aloud(minutes, true)}`; if (!hard) return easy && easy >= minutes - 1 ? `${what}, all of it easy` : what; if (hard >= minutes) return `${what}, all of it hard`;
  const zones = fitBits(w, n, 1000).map((b) => b[2] >= 4), parts = zones.filter((is, i) => is && !zones[i - 1]).length; return `${what}: ${hard < 60 && minutes % 60 ? `${hard} of them` : `${aloud(hard, true)} of it`} hard, in ${word(parts)} ${parts === 1 ? 'part' : 'parts'}`;
}

/* ---- a day ---- */
const sum = (l: readonly number[]) => l.reduce((n, x) => n + x, 0), add = (a: FitsLong, b: FitsLong): FitsLong => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], none = (): FitsLong => [0, 0, 0];
/** What a session asks, in whole minutes that come to the length it's said to be. One with no workout, as they've put there themselves, doesn't say how hard. */
function longOf(w: Pick<Workout, 'sport' | 'steps'> | undefined, minutes: number, n: Used): FitsLong { const m = Math.round(minutes); if (!w?.steps.length) return [0, 0, m]; const is = askedIn(w, n), hard = Math.min(m, Math.round(is.hard)), plain = is.easy + is.hard ? Math.min(m - hard, Math.round(is.plain)) : m - hard; return [m - hard - plain, hard, plain]; }
/** Seconds are lost at the ends of a recording, and where it stopped: a few minutes over what has a zone aren't another activity that doesn't say. */
const few = (minutes: number) => Math.max(3, minutes * .05);
function wasOf(minutes: number, split: { hard: number; known: number } | undefined): FitsLong { const m = Math.round(minutes); if (!split?.known) return [0, 0, m]; const known = m - split.known <= few(m) ? m : split.known, hard = Math.min(known, split.hard); return [known - hard, hard, m - known]; }
const strong = (l: Line) => l.item.data.sport === 'strength';
/** "38 min easy and 42 min hard." What doesn't say is said to be that, or what it was: strength is never easy or hard, and what they've planned themselves is only as long as it is. */
function longSaid([easy, hard, plain]: FitsLong, lines: Line[], ahead: boolean): string {
  const some = lines.filter((l) => !strong(l)), lift = lines.filter(strong).reduce((t, l) => t + Math.round(minutesOf(l)), 0), why = !some.length ? '' : ahead ? some.some((l) => l.it?.workout.steps.length) ? 'as hard as you like' : '' : 'with nothing to say how hard';
  if (!(easy + hard)) return !plain ? '' : `${short(plain)}${why && `, ${why}`}.`; if (!plain) return !hard ? `${short(easy)}, all of it easy.` : !easy ? `${short(hard)}, all of it hard.` : `${short(easy)} easy and ${short(hard)} hard.`;
  return `${listOf([...(easy ? [`${short(easy)} easy`] : []), ...(hard ? [`${short(hard)} hard`] : []), `${short(plain)} ${lift === plain ? 'of strength' : why || 'more'}`])}.`;
}
/** "38 minutes easy and 42 hard" */
function longAloud([easy, hard, plain]: FitsLong): string { const more = plain ? easy + hard ? `${aloud(plain, true)} more` : aloud(plain, true) : ''; if (!plain && easy && hard) return `${aloud(easy, true)} easy and ${easy % 60 && hard < 60 ? hard : aloud(hard, true)} hard`; return listOf([...(easy ? [`${aloud(easy, true)} easy`] : []), ...(hard ? [`${aloud(hard, true)} hard`] : []), ...(more ? [more] : [])]); }

type Days = FitsWeek['days'];
/** `end`: how much of it's done, for the heading All has over its picture. "2 h 20 of 7 h" */
export function weekOf(o: FitsAsk): FitsMade & { end?: string } {
  const { a, day } = o, base = { id: 'week', k: 'fitsWeek' as const, label: 'Week' }, does = {}, now = day.moves.length ? { now: day.moves } : {};
  if (!a.week) return a.weekLost ? { does: { 'again:week': 'week' }, part: { ...base, says: 'Week, it couldn’t be opened', none: { title: 'Your week couldn’t be opened', acts: [{ id: 'again:week', label: 'Try again' }] }, ...now } } : { does, part: { ...base, says: 'Week, not here yet', waits: true, ...now } };
  const { today, f } = a, n = usedOf(f.numbers), planned = f.settings.plan.is !== 'none', all = a.week.flatMap((d) => d.lines); if (!all.length) return { does, part: { ...base, says: 'Week, nothing yet', none: planned ? { title: 'Nothing this week yet', acts: [{ id: 'week:open', label: 'Open your week', href: '/fitness/plan' }] } : { title: 'Nothing this week yet', text: 'A plan fits what you do to the days you have.', acts: [{ id: 'week:plan', label: 'Make a plan', kind: 'go', href: '/fitness/plan/new' }] }, ...now } };

  const days = a.week.map(({ date, lines }): Days[number] => {
    const of = (state: Line['state']) => lines.filter((l) => l.state === state), done = of('done'), ahead = of('ahead'), not = [...of('missed'), ...of('skipped')], its = done.length || ahead.length ? [...done, ...ahead] : not, race = f.race?.day === date ? f.race : null, name = weekdayName(date), isToday = date === today, long = (l: Line[]) => l.reduce((t, x) => t + Math.round(minutesOf(x)), 0);
    const was = wasOf(long(done), o.splits?.get(date)), to = ahead.reduce((t, l) => add(t, longOf(l.it?.workout, minutesOf(l), n)), none()), both = sum(was) > 0 && sum(to) > 0;
    const title = race && !done.length ? race.name : its.length ? listOf(its.map((l) => l.item.title)) : date < today || planned ? 'Rest' : 'Nothing planned', missed = !its.some((l) => l.state === 'done' || l.state === 'ahead') && not.some((l) => l.state === 'missed');
    const left = done.length && not.length && date < today ? `${listOf(not.map((l) => l.item.title))} ${not.length > 1 ? 'weren’t' : 'wasn’t'} done.` : '', said = [race && !done.length && 'Race day.', both ? `${short(sum(was))} done, ${short(sum(to))} to come.` : sum(was) ? longSaid(was, done, false) : sum(to) ? longSaid(to, ahead, true) : done.length ? 'Done.' : missed ? 'Not done.' : not.length ? 'Skipped.' : '', left].filter(Boolean).join(' ');
    const heard = both ? `${longAloud(was)}, done, and ${longAloud(to)} still to come` : done.length ? [sum(was) ? longAloud(was) : '', 'done'].filter(Boolean).join(', ') : ahead.length ? [longAloud(to), isToday && 'still to come'].filter(Boolean).join(', ') : missed ? 'not done' : not.length ? 'skipped' : '';
    return { id: date, short: name.slice(0, 1), name, ...(sum(was) + sum(to) ? { time: short(sum(was) + sum(to)) } : {}), title, ...(said ? { text: said } : {}), ...(sum(was) ? { was } : {}), ...(sum(to) ? { ahead: to } : {}), ...(missed ? { missed: true as const } : {}), ...(isToday ? { today: true as const } : {}), href: its.length === 1 ? hrefOf(its[0]!) : '/fitness/plan',
      says: `${isToday ? 'Today' : name}, ${its.length || race ? title : title.charAt(0).toLowerCase() + title.slice(1)}${race && !done.length ? ', race day' : ''}${heard ? `, ${heard}` : ''}` };
  });

  /* what it comes to */
  // (all that's asked of the week, whatever's been done of it: a session that's done still counts as long as it was asked to be, and not as long as it was)
  const askOf = (l: Line): FitsLong => l.state === 'done' && !l.item.data.planned ? l.it ? longOf(l.it.workout, l.it.is.minutes, n) : none() : l.it || l.item.data.planned ? longOf(l.it?.workout, minutesOf(l), n) : none();
  const did = days.reduce((t, d) => add(t, d.was ?? none()), none()), ask = all.reduce((t, l) => add(t, askOf(l)), none()), done = sum(did), asked = sum(ask);
  // (what they've done besides the plan is on both sides of “of”: it's in what's done, so four rides nobody asked for would else look like a plan nearly over, with all of it still to go)
  const own = a.week.reduce((t, { lines }, i) => {
    const its = lines.filter((l) => l.state === 'done'), free = its.filter((l) => !l.it && !l.item.data.planned); if (!free.length) return t; const was = days[i]!.was ?? none(), to = its.reduce((x, l) => add(x, askOf(l)), none()), m = Math.min(sum(was), free.reduce((x, l) => x + Math.round(minutesOf(l)), 0));
    const plain = Math.min(m, Math.max(0, was[2] - to[2])), hard = Math.min(m - plain, Math.max(0, was[1] - to[1])); return add(t, [m - plain - hard, hard, plain]);
  }, none()), whole = asked ? asked + sum(own) : 0, of = (k: 0 | 1) => ask[k] ? ask[k] + own[k] : 0;
  const strip = (id: 'easy' | 'hard' | 'all', label: string, was: number, of: number): FitsWeek['strips'][number] => ({ id, label, value: short(was), ...(of ? { end: `of ${short(of)}`, at: Math.round(Math.min(1, was / of) * 100) / 100 } : {}), says: `${label}, ${aloud(was)}${of ? ` of ${aloud(of)}` : ''}` });
  const known = did[0] + did[1] > 0 || !done, strips = known ? [strip('easy', 'Easy', did[0], of(0)), strip('hard', 'Hard', did[1], of(1))] : [strip('all', 'Done', done, whole)];
  // (strength is never said to be easy or hard, so only what might have been is)
  const unsaid = !known ? 0 : a.week.reduce((t, d, i) => { const its = d.lines.filter((l) => l.state === 'done'), plain = days[i]!.was?.[2] ?? 0; return t + (its.every(strong) ? 0 : Math.max(0, plain - its.filter(strong).reduce((m, l) => m + Math.round(minutesOf(l)), 0))); }, 0);

  const got = all.filter((l) => l.state === 'done').length, to = all.filter((l) => l.state === 'ahead').length, off = all.some((l) => l.state === 'missed' || l.state === 'skipped'), bad = f.today.off?.kind === 'ill' || f.today.off?.kind === 'hurt', /* (what's done besides the plan is good, and isn't keeping to it) */ track = all.some((l) => l.state === 'done' && (l.it || l.item.data.planned)) && !off && !bad && asked > 0, doneSaid = `${cap(word(got))} done`, next = nextUp(a.week, today);
  const title = track ? to ? 'Right on track' : 'That’s this week done' : got && to ? `${doneSaid}, ${word(to)} to go` : to ? `${cap(word(to))} to go` : got ? doneSaid : 'Nothing done yet', since = track && !to ? `${doneSaid}, ${short(done)}.` : !to && done ? asked ? `${short(done)} this week.` : `${short(done)} so far.` : '';
  const text = [track && to && a.week.some((d) => d.date === today && d.lines.some((l) => l.state === 'done')) && `${doneSaid}.`, bad && to && !all.some((l) => l.state === 'ahead' && l.it?.is.hard) ? 'Nothing hard until you’re better.' : next, since, unsaid > 0 && `${short(unsaid)} doesn’t say how hard it was.`].filter(Boolean).join(' ');
  return { does, end: whole > done ? `${short(done)} of ${short(whole)}` : short(done), part: { ...base, says: `Week, ${whole > done ? `${aloud(done)} of ${aloud(whole)}` : aloud(done)} done`, got: { title, ...(text ? { text } : {}), href: '/fitness/plan', days, strips }, ...now } };
}
/** "Hard today, easy on Saturday, and Sunday’s the long one." The next few days there are, each said once. The long one is a good deal longer than the others they've to ride or run; one that's hard is said to be hard, unless it takes the morning. */
function nextUp(week: NonNullable<FitsAsk['a']['week']>, today: string): string {
  const days = week.flatMap((d, i) => { const its = d.date < today ? [] : d.lines.filter((l) => l.state === 'ahead'); return its.length ? [{ its, when: d.date === today ? 'today' : week[i - 1]?.date === today ? 'tomorrow' : weekdayName(d.date) }] : []; }); if (!days.length) return '';
  const hard = (l: Line) => !!l.it?.workout.steps.length && l.it.is.hard, out = days.flatMap((d) => d.its).filter((l) => !strong(l)).sort((x, y) => minutesOf(y) - minutesOf(x)), top = out[1] && minutesOf(out[0]!) >= (hard(out[0]!) ? 120 : 60) && minutesOf(out[0]!) >= minutesOf(out[1]) * 1.25 ? out[0]! : null;
  const long = top && days.find((d) => d.its.includes(top) && d.its.every((l) => l === top || !hard(l))) || null, some = days.length > 3 && long && days.indexOf(long) > 2 ? [days[0]!, days[1]!, long] : days.slice(0, 3);
  // (days of a kind that follow each other are said once: "Easy today and tomorrow")
  const kinds: { what: string; when: string[] }[] = []; for (const d of some) { if (d === long) continue; const what = listOf([...new Set(d.its.map((l) => strong(l) ? 'strength' : !l.it?.workout.steps.length ? l.item.title : hard(l) ? 'hard' : 'easy'))]), last = kinds.at(-1); if (last?.what === what) last.when.push(/^on /.test(last.when.at(-1)!) || !/^[A-Z]/.test(d.when) ? d.when : `on ${d.when}`); else kinds.push({ what, when: [/^[A-Z]/.test(d.when) ? `on ${d.when}` : d.when] }); }
  const said = kinds.map((k) => `${k.what} ${listOf(k.when)}`), end = long && some.includes(long) ? `${long.when}’s the long one` : ''; if (end) said.splice(some.indexOf(long!) === 0 ? 0 : said.length, 0, end);
  return `${cap(said.length > 1 && (end || said.some((x) => / and /.test(x))) ? `${said.slice(0, -1).join(', ')}, and ${said.at(-1)}` : listOf(said))}.`;
}
