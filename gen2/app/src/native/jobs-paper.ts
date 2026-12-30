// The jobs they've set up and what those left, and one job, for the app to draw (../screens/jobs.tsx). Every line somebody says yes to is here whole, in the words the web's page has. Pure.
import { UNSURE, clashSaid, type Clash } from '../parts/checked-said.ts'; import type { Way } from '../parts/getting-in.ts';
import { DAYS, STARTS, calledSaid, cameSaid, clockSaid, everySaid, halves, kept, leftOff, lineFor, missedSaid, ranSaid, standsSaid, whenSaid, type Job, type Run } from '../parts/jobs-said.ts';
import { count, dayAt, dayName, timeAt, within } from '../parts/words.ts'; import { glyphFor, linesOf, type LeftLine } from '../screens/jobs-left.ts';
import type { Plan } from '../screens/ask/records.ts'; import { isVote } from '../screens/ask/votes.ts';
import { list, quietly } from './bits.ts'; import { acts, type Page } from './page-bits.ts'; import type { Act, Part, Row } from './paper.ts';

export const LIST = '/settings/jobs', NEW = '/ask/job/new'; const enc = encodeURIComponent, at = (id: string) => `${LIST}/${enc(id)}`; interface Clock { now: number; zone: string; today: string }
const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'], many = (n: number, one: string) => `${NUMBERS[n] ?? n} ${n === 1 ? one : `${one}s`}`;
const glyphOf = (j: Pick<Job, 'name'>): string => STARTS.find((s) => s.name === j.name)?.glyph ?? 'repeat';
export const AWAY = 'Changing this needs a connection.';

/* ---- what they left ---- */
export interface Left { job: Job; run: Run; open: Plan[]; votes: Plan[]; lines: LeftLine[] }
/** What's still to be answered of what the jobs left, newest first. One that's still being done isn't here: there may be more to come of it. */
export const leftOf = (jobs: readonly Job[], plans: readonly Plan[], clock: Clock): Left[] => jobs.flatMap((job) => job.state === 'waiting' ? [] : job.runs.flatMap((run): Left[] => {
  if (!run.ended) return []; const its = plans.filter((p) => p.run === run.id && p.state === 'proposed'), votes = its.filter(isVote), open = its.filter((p) => !isVote(p)); return its.length ? [{ job, run, open, votes, lines: linesOf(open, clock) }] : [];
})).sort((a, b) => b.run.started.localeCompare(a.run.started));
/** As many lines as are read where they are. More than that, or a vote, and it's answered on its own page. */
const MOST = 4;
export const here = (l: Left | undefined): l is Left => !!l && !l.votes.length && l.lines.length <= MOST;
/** Which lines are ticked, as the web's page has it: none whose time has gone, and none that wasn't there when this was first shown. */
export const ticked = (l: Left, shown: string[] | null, unticked: string[]): LeftLine[] => { const off = leftOff(l.lines, shown, unticked); return l.lines.filter((x) => !x.over && !off.includes(x.id)); };
/** What's unticked once this one is, or isn't. */
export const turned = (l: Left, shown: string[] | null, unticked: string[], id: string, on: boolean): string[] => kept(l.lines.filter((x) => !x.over), leftOff(l.lines, shown, unticked), id, on);
const readySaid = ({ job, run }: Left, { now, zone }: Clock) => { const day = dayAt(zone, run.ended!), today = dayAt(zone, now), since = day === today ? timeAt(zone, run.ended!) : `${within(dayName(day, today))}, ${timeAt(zone, run.ended!)}`; return job.app ? `From ${calledSaid(job.app)}, ready since ${since}` : `Ready since ${since}`; };

export interface Answering { shown: string[] | null; unticked: string[]; /** what each plan runs into that the assistant can't see */ clashes: Record<string, Clash[]>; unsure: boolean; busy: string }
export function leftPart(l: Left, a: Answering, off: boolean, clock: Clock): Part {
  const on = ticked(l, a.shown, a.unticked), whose = l.job.app ? calledSaid(l.job.app) : l.open.find((p) => p.from)?.from?.name ?? 'The assistant', note = l.run.note, no = off || !!a.busy;
  const heeds = [...l.open.flatMap((p) => p.from ? (a.clashes[p.id] ?? []).filter((x) => on.some((y) => y.id === `${p.id}/${x.step}`)).map((x) => clashSaid(x, p.steps, p.from!.name, clock)) : []), ...(a.unsure ? [UNSURE] : [])];
  return { id: `left:${l.run.id}`, k: 'ticks', title: l.job.name, says: readySaid(l, clock), href: `/ask/left/${enc(l.run.id)}`, orb: true, ...(heeds.length ? { heeds } : {}),
    rows: l.lines.map((x) => { const { title, detail } = halves(x.step.say), all = x.over ? `${detail ? `${detail}. ` : ''}The time for this has gone` : detail; return { id: `line:${x.id}`, title, ...(all ? { detail: all } : {}), glyph: glyphFor(x.step), on: on.includes(x), ...(x.over || no ? { off: true as const } : {}) }; }),
    ...(note ? { note: { title: `${whose}’s note`, text: `“${note}”` } } : {}), foot: `InFlite wrote these lines itself, from what each would do.${note ? ` The note is ${whose}’s own words.` : ''}`,
    acts: [{ id: 'keep', label: a.busy === 'keep' ? 'Keeping them' : `Keep ${on.length}`, kind: 'go', ...(no || !on.length ? { off: true } : {}) }, { id: 'none', label: 'Keep none', ...(no ? { off: true } : {}) }] };
}
/** What came of saying yes. */
export interface CameOf { did: number; wrong: string[]; busy: boolean }
const camePart = (c: CameOf, off: boolean): Part[] => [{ id: 'came', k: 'list', rows: [{ id: 'came', title: c.did ? `Kept ${c.did}` : 'Nothing was kept', detail: c.did ? 'They’re done, and in InFlite now.' : 'Nothing has changed.', glyph: c.did ? 'check' : 'close', ...(c.did ? { acts: [{ id: 'back', label: c.busy ? 'Putting it back' : 'Undo', ...(off || c.busy ? { off: true } : {}) }] } : {}) }] }, ...c.wrong.map((text, i): Part => ({ id: `wrong:${i}`, k: 'say', text, tone: 'bad' }))];

/* ---- all of them ---- */
/** Those of each assistant that's connected again. Nothing of its starts until they say so. */
export const backOf = (jobs: readonly Job[]): { id: string; of: Job[] }[] => { const all = jobs.filter((j) => j.state !== 'waiting' && j.back && j.app); return [...new Set(all.map((j) => j.app!.id))].map((id) => ({ id, of: all.filter((j) => j.app!.id === id) })); };
export interface Asked { jobs: readonly Job[]; left: Left[]; answering: Answering; came?: CameOf; /** those of the ones that are back that aren't to go on, and the assistants that were told not now */ stay: readonly string[]; later: readonly string[]; giving: string; off: boolean; clock: Clock; notes: Part[] }
export function jobsPaper(a: Asked): Page {
  const { jobs, left, clock, off } = a, waits = jobs.filter((j) => j.state === 'waiting'), mine = jobs.filter((j) => j.state !== 'waiting'), first = here(left[0]) ? left[0] : undefined, rest = first ? left.slice(1) : left; let go = !!first;
  const back = backOf(jobs).filter((b) => !a.later.includes(b.id)).map(({ id, of }): Part => {
    const app = of[0]!.app!, one = of.length === 1, n = of.filter((j) => !a.stay.includes(j.id)).length, main = !go; go = true;
    return { id: `return:${id}`, k: 'ticks', title: `Let it carry on with ${count(of.length, 'job')}?`, says: `${calledSaid(app)} is back. Its ${one ? 'job' : 'jobs'} stopped while it couldn’t get in.`, rows: of.map((j) => ({ id: `carry:${j.id}`, title: j.name, detail: whenSaid(j), on: !a.stay.includes(j.id), ...(off || a.giving ? { off: true as const } : {}) })), foot: `${one ? 'It’s' : 'They’re'} kept in Jobs either way, and you can give ${one ? 'it' : 'them'} to another assistant.`,
      acts: [{ id: `give:${id}`, label: `Carry on with ${n || 'none'}`, ...(main ? { kind: 'go' as const } : {}), ...(off || a.giving || !n ? { off: true } : {}) }, { id: `later:${id}`, label: 'Not now', ...(a.giving ? { off: true } : {}) }] };
  });
  const starts = STARTS.filter((s) => !mine.some((j) => j.name === s.name));
  return { title: left.length ? `${many(left.length, 'thing')} left for you` : 'Jobs', says: left.length ? 'From the jobs you’ve set up' : 'What assistants do while you’re away', look: 'plain', up: { href: '/settings', label: 'Settings' }, acts: [{ id: 'new', label: 'Write your own', glyph: 'plus', href: NEW }], parts: [
    ...a.notes, ...quietly('away', off && AWAY), ...(a.came ? camePart(a.came, off || !!a.answering.busy) : []), ...(first ? [leftPart(first, a.answering, off, clock)] : []),
    ...list('left', rest.map((l): Row => ({ id: `left:${l.run.id}`, title: l.job.name, detail: `${many(l.lines.length + l.votes.length, 'thing')}, ready to look at`, glyph: glyphOf(l.job), href: `/ask/left/${enc(l.run.id)}` }))), ...back,
    ...list('waits', waits.map((j): Row => ({ id: j.id, title: j.name, detail: `${whenSaid(j)}. ${calledSaid(j.by ?? { name: 'An assistant', known: true })} suggested it. Read it first`, glyph: glyphOf(j), href: `/ask/job/${enc(j.id)}` })), { title: 'Suggested' }),
    ...list('mine', mine.map((j): Row => ({ id: j.id, title: j.name, detail: `${whenSaid(j)}. ${standsSaid(j, clock)}`, glyph: glyphOf(j), href: at(j.id) })), { title: 'Your jobs' }),
    ...list('starts', starts.map((s): Row => ({ id: s.id, title: s.name, detail: s.detail, glyph: s.glyph, href: `${NEW}?start=${s.id}` })), { title: mine.length ? 'More you could add' : 'Some to start from' }),
    ...quietly('whose', 'They run in your assistant, on its plan. Claude needs a paid one for this. InFlite never does them itself, and costs nothing.')] };
}

/* ---- one of them ---- */
export interface AskedOne { job: Job; /** what does it, while it's connected */ way?: Way; /** the days and the time as they're being chosen */ draft?: Pick<Job, 'days' | 'at'>; /** its days were changed just now, so the assistant's to be told */ tell: boolean; busy: boolean; off: boolean; clock: Clock; notes: Part[] }
const SHORT = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
export const isChanged = (j: Pick<Job, 'days' | 'at'>, d: Pick<Job, 'days' | 'at'> | undefined): boolean => !!d && (d.at !== j.at || [...d.days].sort().join() !== [...j.days].sort().join());
export function jobPaper(a: AskedOne): Page {
  const { job: j, way: it, clock: { now, zone } } = a, name = j.app ? calledSaid(j.app) : 'your assistant', on = j.state === 'on', missed = on ? missedSaid(j, now) : null, first = on && !j.runs.length && !missed, theirs = clockSaid(j.zone, zone), line = lineFor(j, zone), off = a.off || a.busy ? { off: true as const } : {};
  const w = a.draft ?? j, changed = isChanged(j, a.draft), access = it && `/settings/access/${enc(it.id)}`, own = it?.reach?.acts === 'own', code = (id: string, label: string, hint?: string): Part => ({ id, k: 'code', label, text: line, ...(hint ? { hint } : {}) }), carry: Act = { id: 'carry', label: `Let ${name} carry on`, ...(changed ? {} : { kind: 'go' as const }), ...off };
  const stop: Act = { id: 'stop', label: 'Stop this job', kind: 'danger', ...off, sure: { title: `Stop “${j.name}”?`, detail: `It’s taken off your list, and ${name} can’t start it again.${on ? ` Turn it off in ${name} too, or it’ll go on trying.` : ''}`, label: 'Stop it' } };
  return { title: j.name, says: first ? `One more step, in ${name}` : !on ? j.app ? `Stopped. It was a job for ${name}` : 'No assistant is doing it yet' : `A job for ${name}`, look: 'plain', up: { href: LIST, label: 'Jobs' }, parts: [
    ...a.notes, ...quietly('away', a.off && AWAY),
    ...(on ? [] : [{ id: 'stopped', k: 'note', text: j.back ? `${name} is connected again. Nothing starts until you say so.` : j.app ? `${name} was disconnected or paused, so this stopped. It’s kept as it was.` : 'Give it to one of your assistants, and it can begin.', acts: [j.back ? carry : { id: 'who', label: 'Choose an assistant' }] } satisfies Part]),
    ...(missed ? [{ id: 'missed', k: 'note', text: `${missed} ${name} starts this, so InFlite can’t. It may have been turned off there, or be waiting for you to answer something.`, bad: true } satisfies Part, code('line', `Copy it for ${name} again`)] : []),
    ...(first ? [code('line', `${name} keeps the clock, so it has to know too. Say this to it, or paste it into a new scheduled task:`, `InFlite shows it as ready once ${name} has run it for the first time.`), { id: 'asking', k: 'note', text: `Let it use InFlite without asking. If ${name} is set to ask before each use of InFlite, the job can stop and wait for you. You choose that in ${name}.` } satisfies Part] : a.tell && on && !missed ? [code('line', `${name} keeps the clock, so tell it about the new time, and turn off the old one there:`)] : []),
    { id: 'rota', k: 'rota', says: w.days.length ? everySaid(w.days) : 'Choose a day', days: DAYS.map((label, i) => ({ id: `day:${i + 1}`, short: SHORT[i]!, label, on: w.days.includes(i + 1) })), at: `${w.at}${theirs ? ` ${theirs}` : ''}`, press: 'time', ...off, ...(changed ? { acts: [{ id: 'save', label: a.busy ? 'Saving it' : 'Save', kind: 'go' as const, ...off, ...(w.days.length ? {} : { off: true as const }) }, { id: 'unsave', label: 'As it was', ...off }] } : {}) },
    { id: 'about', k: 'list', rows: [{ id: 'words', title: 'What to do', detail: j.say, glyph: 'edit', press: 'words' }, ...(on && it ? [{ id: 'sees', title: 'It can see', detail: `What ${it.name} can see now, and no more`, glyph: 'eye', href: access! }] : []), { id: 'who', title: 'Who does it', detail: on ? name : 'Choose an assistant', glyph: 'people', press: 'who' }] },
    ...list('runs', j.runs.map((r): Row => ({ id: r.id, title: ranSaid(r, zone), detail: cameSaid(r), glyph: r.ended ? 'check' : 'clock', ...(r.ended && (r.put || r.note) ? { href: `/ask/left/${enc(r.id)}` } : {}) })), { title: missed ? 'Before that' : 'What came of it' }),
    ...(own ? [{ id: 'nothing', k: 'note', text: `It changes nothing by itself. What it finds is left for you, to keep or not. While it’s doing a job, that’s so even if it may do your own things at once.\n\nInFlite only knows it’s a job if ${it!.name} says so as it starts. To be certain, leave ${it!.name} on “Asks you first” in What can get in.`, acts: [{ id: 'access', label: 'What can get in', href: access! }] } satisfies Part] : []), ...acts('stop', [stop])] };
}
/** These are never written to this device, so with no connection there's nothing to show, and it isn't because they haven't been opened. */
export const unkept = (what: string, them: boolean, up: Page['up']): Page => ({ title: 'You’re offline', says: `${what} ${them ? 'aren’t' : 'isn’t'} kept on this device, for safety. Connect to see ${them ? 'them' : 'it'}.`, look: 'plain', ...(up ? { up } : {}), parts: [] });
