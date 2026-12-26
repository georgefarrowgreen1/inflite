// What an event in Astra says about itself, and how it stands: every word and order on its screens, worked out with no screen. Pure.
// The rules are the race's own (packages/astra/rules), the same ones that core and the ride judge by.
import type { AstraEntry, AstraEvent, AstraKind, AstraStanding } from '@inflite/contract';
import type { Standing } from '@inflite/ui';
import { eligibleCourse, eventLength } from '@inflite/astra/rules/race-rules.js';
import { DAY, HOUR, MIN, addDays, cap, count, dayAt, dayName, dayShort, daysFrom, distance, height, instantOn, longWay, timeAt, weekday, weekdayName } from '../../parts/words.ts';
import { COURSES, courseOf, type Course } from './courses.ts';

export type Made = Exclude<AstraKind, 'qualifier'>;
/** How long after its start one's still being ridden and may be joined, and how long before it someone gets ready. (OVER is core's: services/core/src/astra/events.ts.) */
export const OVER = 12 * HOUR, READY = 30 * MIN;
/** The most in one, and in each team of a relay. */
export const RIDERS = 100, LEGS = 2;

/* ---- kinds ---- */
/** `say` is for choosing one, and `how` for whoever's in it. */
export const KINDS: Record<AstraKind, { name: string; say: string; how: string }> = {
  group: { name: 'Group ride', say: 'Stay together, no winner', how: 'Everyone stays together, and nobody wins.' },
  race: { name: 'Race', say: 'First over the line', how: 'First over the line wins.' },
  team: { name: 'Team race', say: 'Your team’s second rider counts', how: 'A team’s time is its second rider’s, so nobody’s left behind.' },
  relay: { name: 'Relay', say: 'Two riders, half each', how: 'Two riders in each team, half the way each. The second goes when the first has finished.' },
  tt: { name: 'Time trial', say: 'On your own, against the clock', how: 'On your own, against the clock. Nobody shelters you.' },
  hill: { name: 'Hill climb', say: 'One climb, to the top', how: 'One climb. First to the top wins.' },
  crit: { name: 'Criterium', say: 'Six short laps of the harbour', how: 'Six short laps, close together. First over the line wins.' },
  track: { name: 'Track', say: 'Sixteen laps of the oval', how: 'Sixteen laps of the oval. First over the line wins.' },
  endurance: { name: 'Endurance', say: 'One of the longest courses', how: 'A long day out. First over the line wins.' },
  series: { name: 'Championship', say: 'Four rounds, a day apart', how: 'Qualifying, a criterium, a hill climb and a race, a day apart.' },
  qualifier: { name: 'Qualifying', say: '', how: 'A kilometre, flat out. Your time sets where you start from in the other rounds.' },
};
export const CHOICES = (Object.keys(KINDS) as AstraKind[]).filter((k): k is Made => k !== 'qualifier');
/** The ones that suit it, in the engine's order. Empty when there's nothing to choose. */
export const coursesFor = (kind: AstraKind): Course[] => kind === 'series' || courseOf('lake', kind)?.laps ? [] : COURSES.filter((c) => eligibleCourse(kind, c.id));
/** "32 km, 336 m up"; "6 laps of 1.2 km"; "16 km each" for a relay. */
export const lengthSaid = (kind: AstraKind, c: Course): string => c.laps ? `${c.laps.n} laps of ${c.laps.metres < 1000 ? `${c.laps.metres} m` : distance(c.laps.metres)}` : [`${distance(eventLength(kind, c.metres))}${kind === 'relay' ? ' each' : ''}`, c.climb >= 1 && `${height(c.climb)} up`].filter(Boolean).join(', ');
/** Whether there are two teams. A championship has them in every round. */
export const inTeams = (e: Pick<AstraEvent, 'kind' | 'series'>) => !!e.series || e.kind === 'team' || e.kind === 'relay' || e.kind === 'series';
export const TEAMS = { 1: { name: 'Blue', colour: 'blue' }, 2: { name: 'Orange', colour: 'amber' } } as const;
export const teamOf = (n: number) => TEAMS[n === 2 ? 2 : 1];

/* ---- when ---- */
export type Stage = 'before' | 'soon' | 'on' | 'over';
/** It's over once everyone in it has finished, or half a day has gone by. A group ride has no finish to wait for. */
export function stageOf(e: Pick<AstraEvent, 'starts' | 'kind'>, now: number, rows?: Pick<AstraEntry, 'finish'>[]): Stage {
  const at = Date.parse(e.starts); return now >= at + OVER || now >= at && e.kind !== 'group' && !!rows?.length && rows.every((r) => r.finish !== null) ? 'over' : now >= at ? 'on' : now >= at - READY ? 'soon' : 'before';
}
/** Joining one is still allowed while it's being ridden. */
export const mayJoin = (e: Pick<AstraEvent, 'starts'>, now: number) => now < Date.parse(e.starts) + OVER;
/** How far off: "in 25 min", "in 3 hours", "in 2 days". Nothing for tomorrow, which its day says already. */
export function offSaid(at: number, now: number, zone: string): string {
  const gap = at - now, days = daysFrom(dayAt(zone, now), dayAt(zone, at)); if (gap <= 0) return ''; if (gap < HOUR) return `in ${Math.max(1, Math.round(gap / MIN))} min`; return days === 0 ? `in ${count(Math.round(gap / HOUR), 'hour')}` : days === 1 ? '' : `in ${days} days`;
}
/** Whole, for the event itself. */
export function whenSaid(e: Pick<AstraEvent, 'starts'>, stage: Stage, now: number, zone: string): string {
  const at = Date.parse(e.starts), day = dayName(dayAt(zone, at), dayAt(zone, now)), time = timeAt(zone, at); if (stage === 'on') return `On now. It started at ${time}${day === 'Today' ? '' : ` ${day === 'Yesterday' ? 'yesterday' : `on ${day}`}`}`; const off = stage === 'over' ? '' : offSaid(at, now, zone); return `${day}, ${time}${off && ` (${off})`}`;
}
/** At the end of a row. */
export function whenShort(e: Pick<AstraEvent, 'starts' | 'kind'>, now: number, zone: string): string {
  const at = Date.parse(e.starts); return stageOf(e, now) === 'on' ? 'On now' : `${cap(dayShort(dayAt(zone, at), dayAt(zone, now)))}, ${timeAt(zone, at)}`;
}

/* ---- making one ---- */
/** The next Sunday at ten: when most people could. */
export function firstWhen(now: number, zone: string): { day: string; time: string } { const today = dayAt(zone, now), left = 7 - weekday(today); return { day: addDays(today, left || 7), time: '10:00' }; }
/** "Sunday hill climb", until they call it something else. */
export const nameFor = (kind: AstraKind, day: string) => `${weekdayName(day)} ${KINDS[kind].name.toLowerCase()}`;
/** Why it can't be then, or nothing. Core says the same. */
export function whenWrong(day: string, time: string, now: number, zone: string): string { if (!day || !time) return 'Choose a day and a time.'; const at = Date.parse(instantOn(zone, day, time)); return at < now - 2 * MIN ? 'That time has passed. Choose a later one.' : at > now + 60 * DAY ? 'Choose a time in the next 60 days.' : ''; }

/* ---- the list ---- */
export interface Listed { e: AstraEvent; /** of a championship: which round this is */ round?: number }
/** A championship's one line, by the round that's next, or its last. */
export function together(events: AstraEvent[], now: number): Listed[] {
  const seen = new Set<string>(); return events.flatMap((e): Listed[] => {
    if (!e.series) return [{ e }]; if (seen.has(e.series)) return []; seen.add(e.series); const all = events.filter((x) => x.series === e.series).sort((a, b) => (a.round ?? 0) - (b.round ?? 0)), one = all.find((x) => mayJoin(x, now)) ?? all.at(-1)!; return [{ e: one, round: (one.round ?? 0) + 1 }];
  });
}
/** Theirs first: those they arranged or joined. A championship that's still going isn't among those that have been. */
export function parted(next: AstraEvent[], past: AstraEvent[], now: number): { yours: Listed[]; open: Listed[]; been: Listed[] } {
  const on = new Set(next.map((e) => e.series).filter(Boolean)), all = together(next, now), own = (x: Listed) => x.e.mine || x.e.entered !== null; return { yours: all.filter(own), open: all.filter((x) => !own(x)), been: together(past.filter((e) => !e.series || !on.has(e.series)), now) };
}
/** "Hill climb · Solara, Ember Mesa · with Family". `spaceOf`: a space's name, or nothing for one they aren't in. */
export function detailOf({ e, round }: Listed, spaceOf: (id: string) => string | undefined): string {
  const space = e.space && spaceOf(e.space), what = KINDS[e.kind].name; return [round ? `Championship, round ${round} of 4: ${what.toLowerCase()}` : what, courseOf(e.course, e.kind)?.name, space ? `with ${space}` : !e.mine && `from ${e.host.name}`].filter(Boolean).join(' · ');
}
export const ridersSaid = (e: Pick<AstraEvent, 'riders' | 'entered'>, over = false) => e.entered && e.riders === 1 ? over ? 'Only you' : 'Only you so far' : `${e.riders === 0 ? 'Nobody yet' : over ? count(e.riders, 'rider') : `${e.riders} riding`}`;

/* ---- how it stands ---- */
/** ms as a clock reads: "42:10.3", "1:02:10.3" */
export function clock(ms: number): string { const t = Math.round(ms / 100), s = Math.floor(t / 10), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), two = (n: number) => String(n).padStart(2, '0'); return `${h ? `${h}:${two(m)}` : m}:${two(s % 60)}.${t % 10}`; }
/** Behind the first: "+4.2 s", "+1:04.2" */
export const gapSaid = (ms: number) => ms < 59_950 ? `+${(ms / 1000).toFixed(1)} s` : `+${clock(ms)}`;
/** To a tenth, however far: whoever's ahead has to read as ahead. */
export const gone = (metres: number) => { const { metres: per, one, many } = longWay(); return `${(metres / per).toFixed(1)} ${one === 'km' ? one : many}`; };
/** Why a finish doesn't count, as the host picks it and as everyone reads it. */
export const REASONS = { course: { pick: 'Left the course', said: 'left the course' }, assistance: { pick: 'Had help from outside', said: 'had help from outside' }, equipment: { pick: 'A fault in the equipment', said: 'a fault in the equipment' } } as const;
export type Reason = keyof typeof REASONS;
const reasonSaid = (r: string) => Object.hasOwn(REASONS, r) ? REASONS[r as Reason].said : 'reviewed by whoever arranged it';
const counts = (r: Pick<AstraEntry, 'finish' | 'ruling' | 'sensor'>) => r.finish !== null && !r.ruling && r.sensor !== false;
/** Someone whose name this person may not know has no account here either. */
export const stranger = (account: string) => account.startsWith('rider_');

/** Everyone in it, first to last. Core has them in order already: those who've finished and count, those who don't, then the rest by how far they've got. While it's on, the rest have the place they're riding in. */
export function ranked(e: Pick<AstraEvent, 'kind' | 'series'>, rows: AstraEntry[], stage: Stage): Standing[] {
  // (a group ride is nobody's to win, so it's only how far each has gone)
  if (e.kind === 'group') return rows.map((r) => ({ id: r.account, place: null, name: r.name, gap: r.metres > 0 ? gone(r.metres) : stage === 'over' ? 'Didn’t ride' : 'Not off yet' }));
  // (in a relay it's the teams that win, and each rider's time is their own half's: the second goes when the first has finished)
  const relay = e.kind === 'relay', half = (r: AstraEntry) => r.finish! - Math.max(0, ...rows.flatMap((x) => x.team === r.team && x.finish !== null && x.finish < r.finish! ? [x.finish] : []));
  const best = rows.find(counts)?.finish ?? null; let at = 0, n = 0, last: number | null = null;
  return rows.map((r) => {
    const count_ = counts(r), going = stage === 'on' && r.finish === null && r.metres > 0 && r.sensor !== false; if (count_ || going) { n++; if (going || r.finish !== last) at = n; last = r.finish; }
    const said = [inTeams(e) && `${teamOf(r.team).name} team${r.captain ? ', captain' : ''}`, r.ruling ? `Doesn’t count: ${reasonSaid(r.ruling)}` : r.sensor === false && 'Sensor not seen'].filter(Boolean).join('. ');
    const gap = r.finish !== null ? relay ? clock(half(r)) : count_ && best !== null && r.finish !== best ? gapSaid(r.finish - best) : clock(r.finish) : stage === 'over' ? 'Didn’t finish' : r.metres > 0 ? gone(r.metres) : 'Not off yet';
    return { id: r.account, place: !relay && (count_ || going) ? at : null, name: r.name, gap, ...(inTeams(e) ? { colour: teamOf(r.team).colour } : {}), ...(said ? { note: said } : {}) };
  });
}
/** The two teams, the one in front first. A team race goes by its second rider, and a relay by both halves. */
export function teams(kind: AstraKind, rows: AstraEntry[]): Standing[] {
  const all = ([1, 2] as const).map((team) => { const own = rows.filter((r) => r.team === team && !r.ruling), done = own.flatMap((r) => r.finish === null ? [] : [r.finish]).sort((a, b) => a - b), far = own.map((r) => r.metres).sort((a, b) => b - a); return { team, n: rows.filter((r) => r.team === team).length, time: done[1] ?? null, metres: kind === 'relay' ? far.reduce((n, x) => n + x, 0) : far[1] ?? 0 }; }).filter((t) => t.n);
  all.sort((a, b) => (a.time ?? Infinity) - (b.time ?? Infinity) || b.metres - a.metres || a.team - b.team); const best = all[0]?.time ?? null;
  return all.map((t, i) => ({ id: `team${t.team}`, place: t.time !== null || t.metres > 0 ? i && t.time !== null && t.time === best ? 1 : i + 1 : null, colour: teamOf(t.team).colour, name: `${teamOf(t.team).name} team`, gap: t.time !== null ? t.time === best ? clock(t.time) : gapSaid(t.time - best!) : t.metres > 0 ? gone(t.metres) : '–', note: t.n < 2 ? 'Needs a second rider' : count(t.n, 'rider') }));
}
/** The one who won a round, once anyone has a time that counts. Two who tied are both. */
export const winners = (rows: AstraEntry[] | undefined): string[] => { const first = rows?.find(counts)?.finish; return first === undefined || first === null ? [] : rows!.filter((r) => counts(r) && r.finish === first).map((r) => r.account); };
/** A championship's table. The colours are what cycling's are: yellow leads, green is the fastest in a bunch, which is the criterium's winner, and red the best up a hill. Each is said as well. */
export function tableOf(table: AstraStanding[], sprint: string[], climb: string[]): Standing[] {
  return table.map((t) => {
    const is = [t.rank === 1 && t.points > 0 && 'Leader', sprint.includes(t.account) && 'Best sprinter', climb.includes(t.account) && 'Best climber'].filter((x): x is string => !!x), colour = is[0] && ({ Leader: 'amber', 'Best sprinter': 'green', 'Best climber': 'red' } as const)[is[0]];
    return { id: t.account, place: t.points > 0 ? t.rank : null, name: t.name, gap: t.points === 1 ? '1 point' : `${t.points} points`, ...(colour ? { colour } : {}), note: [...is, `${teamOf(t.team).name} team`, `${t.division}${t.change > 0 ? ', gone up' : t.change < 0 ? ', gone down' : ''}`].join(' · ') };
  });
}
/** What leaving would lose for good, or nothing when they could as well join again. `begun`: its first round has started. */
export function leavingSaid(e: Pick<AstraEvent, 'series'>, me: Pick<AstraEntry, 'metres' | 'captain'>, begun: boolean): string {
  const lost = [(me.metres > 0 || !!e.series && begun) && 'What you’ve ridden goes too, and you won’t be in the results.', me.captain && 'You’re your team’s captain, so its plans go too.'].filter(Boolean); return lost.length ? [e.series && 'You’d leave all four rounds.', ...lost].filter(Boolean).join(' ') : '';
}
/** What cancelling does. Core tells whoever still has some of it to ride, which in a championship is everyone until its last round. */
export function cancellingSaid(e: Pick<AstraEvent, 'series'>, rows: Pick<AstraEntry, 'me' | 'finish' | 'metres'>[], begun: boolean, last: boolean): string {
  const others = rows.filter((r) => !r.me), told = others.filter((r) => r.finish === null || !last).length;
  return [e.series && 'All four rounds go.', (rows.some((r) => r.metres > 0) || !!e.series && begun) && 'What’s been ridden goes too.', told ? `${count(told, 'person', 'people')} will be told.` : others.length ? 'Everyone else has finished, so nobody will be told.' : 'Nobody else is in it.', 'This can’t be undone.'].filter(Boolean).join(' ');
}
/** Their place in a relay, in words. */
export function relaySaid(slot: 'first' | 'waiting' | 'second' | 'full' | undefined, rows: AstraEntry[]): string {
  const me = rows.find((r) => r.me), other = rows.find((r) => !r.me && r.team === me?.team), who = other && (stranger(other.account) ? 'the other rider' : other.name.split(' ')[0]!); if (!me || !slot) return '';
  return slot === 'first' ? me.finish !== null ? who ? `Your half’s done. It’s ${who === 'the other rider' ? 'the other rider' : who}’s turn.` : 'Your half’s done. Nobody has the other half yet.' : who ? `You go first, then ${who}.` : 'You go first. Someone has to join you for the second half.' : slot === 'waiting' ? `You’re second. ${cap(who ?? 'the first rider')} goes first.` : slot === 'second' ? me.finish !== null ? 'You’ve both finished.' : `${cap(who ?? 'the first rider')} has finished, so it’s your turn.` : 'Both halves of your team are taken.';
}
